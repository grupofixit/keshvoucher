// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package accounting

import (
	"context"
	crand "crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"hash/fnv"
	"math/rand"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrIdempotencyConflict = errors.New("chave de idempotência reutilizada com payload diferente")
	ErrAccountFrozen       = errors.New("conta bloqueada por suspeita de adulteração")
)

// PostingLeg descreve uma perna contabilística antes da assinatura HMAC.
type PostingLeg struct {
	AccountID   string
	Direction   string // "DEBIT" ou "CREDIT"
	AmountCents int64
}

// PostJournalRequest representa uma operação atómica completa de partidas dobradas.
type PostJournalRequest struct {
	ClientID          string
	Operation         string
	IdempotencyKey    string
	RequestPayload    any
	JournalType       string
	Currency          string
	ReversalOfID      *string
	ExternalProvider  string
	ExternalReference string
	Metadata          map[string]any
	Legs              []PostingLeg
}

// PostJournalResult devolve o journal criado e o estado atualizado das contas tocadas.
type PostJournalResult struct {
	JournalID string `json:"journal_id"`
	Reused    bool   `json:"reused"`
}

// LedgerService executa lançamentos imutáveis, verificação de MAC e retry controlado de concorrência.
type LedgerService struct {
	pool    *pgxpool.Pool
	keyRing *KeyRing
}

func NewLedgerService(pool *pgxpool.Pool, keyRing *KeyRing) *LedgerService {
	return &LedgerService{pool: pool, keyRing: keyRing}
}

func newUUIDv4() string {
	var b [16]byte
	_, _ = crand.Read(b[:])
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

func hashRequestPayload(payload any) (string, error) {
	b, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:]), nil
}

// isRetryablePgErr trata apenas SQLSTATEs transitórios de concorrência (40001, 40P01, 55P03).
// Nunca repete às cegas P0001, 23505 ou 23514.
func isRetryablePgErr(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	switch pgErr.Code {
	case "40001", "40P01", "55P03":
		return true
	default:
		return false
	}
}

// PostJournal executa o posting atómico com idempotência escopada, lock ordenado por UUID,
// verificação de cadeia HMAC e retry com backoff em erros transitórios de concorrência.
func (s *LedgerService) PostJournal(ctx context.Context, req PostJournalRequest) (*PostJournalResult, error) {
	if len(req.Legs) < 2 {
		return nil, errors.New("journal requer pelo menos 2 postings")
	}
	if req.ClientID == "" || req.Operation == "" || req.IdempotencyKey == "" {
		return nil, errors.New("client_id, operation e idempotency_key são obrigatórios")
	}
	currency := req.Currency
	if currency == "" {
		currency = "MZN"
	}

	reqHash, err := hashRequestPayload(req.RequestPayload)
	if err != nil {
		return nil, err
	}

	const maxAttempts = 5
	for attempt := 0; attempt < maxAttempts; attempt++ {
		res, err := s.postJournalOnce(ctx, req, currency, reqHash)
		if err == nil {
			return res, nil
		}
		if !isRetryablePgErr(err) || attempt == maxAttempts-1 {
			return nil, err
		}
		backoff := time.Duration(15*(1<<attempt)+rand.Intn(20)) * time.Millisecond
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(backoff):
		}
	}
	return nil, errors.New("excedido limite de tentativas por contenção")
}

func (s *LedgerService) postJournalOnce(ctx context.Context, req PostJournalRequest, currency, reqHash string) (*PostJournalResult, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// 1. Idempotência escopada via função SECURITY DEFINER (compatível com kesh_app)
	var existingHash, existingStatus string
	var existingJournalID *string
	err = tx.QueryRow(ctx, `
		SELECT request_hash, status, journal_id::TEXT
		FROM fn_claim_idempotency($1, $2, $3, $4)
	`, req.ClientID, req.Operation, req.IdempotencyKey, reqHash).Scan(&existingHash, &existingStatus, &existingJournalID)
	if err != nil {
		return nil, err
	}
	if existingHash != reqHash {
		return nil, ErrIdempotencyConflict
	}
	if existingStatus == "COMPLETED" && existingJournalID != nil {
		return &PostJournalResult{JournalID: *existingJournalID, Reused: true}, nil
	}

	// 2. Ordenar contas únicas por UUID normalizado (lowercase) para lock determinístico
	accSet := make(map[string]struct{}, len(req.Legs))
	normalizedLegs := make([]PostingLeg, len(req.Legs))
	for i, leg := range req.Legs {
		if leg.AmountCents <= 0 {
			return nil, errors.New("amount_cents deve ser positivo")
		}
		aid := strings.ToLower(strings.TrimSpace(leg.AccountID))
		normalizedLegs[i] = PostingLeg{AccountID: aid, Direction: leg.Direction, AmountCents: leg.AmountCents}
		accSet[aid] = struct{}{}
	}
	sortedAccs := make([]string, 0, len(accSet))
	for id := range accSet {
		sortedAccs = append(sortedAccs, id)
	}
	sort.Strings(sortedAccs)

	type accState struct {
		status       string
		allowNeg     bool
		normalSide   string
		postedCents  int64
		heldCents    int64
		availCents   int64
		lastSeq      int64
		lastHash     []byte
		keyID        string
	}
	states := make(map[string]*accState, len(sortedAccs))

	// 3. SELECT ... FOR UPDATE em ordem crescente de UUID
	for _, accID := range sortedAccs {
		st := &accState{}
		err := tx.QueryRow(ctx, `
			SELECT a.status, a.allow_negative, a.normal_side,
			       b.posted_cents, b.held_cents, b.available_cents,
			       b.last_seq, b.last_hash, b.key_id
			FROM ledger_accounts a
			JOIN ledger_account_balances b ON b.account_id = a.id
			WHERE a.id = $1::UUID
			FOR UPDATE OF a, b
		`, accID).Scan(
			&st.status, &st.allowNeg, &st.normalSide,
			&st.postedCents, &st.heldCents, &st.availCents,
			&st.lastSeq, &st.lastHash, &st.keyID,
		)
		if err != nil {
			return nil, fmt.Errorf("conta %s inacessível: %w", accID, err)
		}
		if st.status == "FROZEN_TAMPER" {
			return nil, fmt.Errorf("%w: %s", ErrAccountFrozen, accID)
		}
		if st.status != "ACTIVE" {
			return nil, fmt.Errorf("conta %s inativa (%s)", accID, st.status)
		}

		// 4. Verificar consistência do último posting se lastSeq > 0 (deteção de adulteração)
		if st.lastSeq > 0 {
			var pJournal, pDir, pCurr, pKey string
			var pAmt int64
			var pPrev, pEntry []byte
			err = tx.QueryRow(ctx, `
				SELECT journal_id::TEXT, direction, amount_cents, currency, prev_hash, entry_hash, key_id
				FROM ledger_postings
				WHERE account_id = $1::UUID AND account_seq = $2
			`, accID, st.lastSeq).Scan(&pJournal, &pDir, &pAmt, &pCurr, &pPrev, &pEntry, &pKey)
			if err != nil {
				_, _ = tx.Exec(ctx, `SELECT fn_freeze_account_tamper($1::UUID, NULL, $2, $3)`,
					accID, "último posting ausente na sequência", map[string]any{"last_seq": st.lastSeq})
				_ = tx.Commit(ctx)
				return nil, ErrTamperDetected
			}
			if err := s.keyRing.VerifyPostingMAC(PostingMACInput{
				AccountID:   accID,
				JournalID:   pJournal,
				Direction:   pDir,
				AmountCents: pAmt,
				Currency:    pCurr,
				AccountSeq:  st.lastSeq,
				PrevHash:    pPrev,
				KeyID:       pKey,
			}, pEntry); err != nil {
				_, _ = tx.Exec(ctx, `SELECT fn_freeze_account_tamper($1::UUID, $2::UUID, $3, $4)`,
					accID, pJournal, "falha de verificação HMAC-SHA256", map[string]any{"seq": st.lastSeq})
				_ = tx.Commit(ctx)
				return nil, ErrTamperDetected
			}
		}

		states[accID] = st
	}

	// 5. Calcular novos hashes encadeados por conta e validar saldo disponível
	journalID := newUUIDv4()
	type postingRow struct {
		AccountID   string `db:"account_id"`
		Direction   string `db:"direction"`
		AmountCents int64  `db:"amount_cents"`
		AccountSeq  int64  `db:"account_seq"`
		PrevHash    []byte `db:"prev_hash"`
		EntryHash   []byte `db:"entry_hash"`
		KeyID       string `db:"key_id"`
	}

	postings := make([]postingRow, 0, len(normalizedLegs))
	for _, leg := range normalizedLegs {
		st := states[leg.AccountID]
		if leg.Direction != "DEBIT" && leg.Direction != "CREDIT" {
			return nil, fmt.Errorf("direção inválida: %s", leg.Direction)
		}

		var delta int64
		if leg.Direction == st.normalSide {
			delta = leg.AmountCents
		} else {
			delta = -leg.AmountCents
		}
		if !st.allowNeg && (st.availCents+delta) < 0 {
			return nil, fmt.Errorf("saldo disponível insuficiente na conta %s", leg.AccountID)
		}

		nextSeq := st.lastSeq + 1
		entryHash, err := s.keyRing.ComputePostingMAC(PostingMACInput{
			AccountID:   leg.AccountID,
			JournalID:   journalID,
			Direction:   leg.Direction,
			AmountCents: leg.AmountCents,
			Currency:    currency,
			AccountSeq:  nextSeq,
			PrevHash:    st.lastHash,
			KeyID:       s.keyRing.ActiveKeyID,
		})
		if err != nil {
			return nil, err
		}

		postings = append(postings, postingRow{
			AccountID:   leg.AccountID,
			Direction:   leg.Direction,
			AmountCents: leg.AmountCents,
			AccountSeq:  nextSeq,
			PrevHash:    st.lastHash,
			EntryHash:   entryHash,
			KeyID:       s.keyRing.ActiveKeyID,
		})

		st.lastSeq = nextSeq
		st.lastHash = entryHash
		st.postedCents += delta
		st.availCents += delta
	}

	// 6. Chamar função SECURITY DEFINER fn_post_journal (sem escrita direta nas tabelas)
	metaJSON, _ := json.Marshal(req.Metadata)
	// Constrói o array de posting_input via UNNEST tipado no PostgreSQL
	accIDs := make([]string, len(postings))
	dirs := make([]string, len(postings))
	amts := make([]int64, len(postings))
	seqs := make([]int64, len(postings))
	prevs := make([][]byte, len(postings))
	entries := make([][]byte, len(postings))
	keyIDs := make([]string, len(postings))
	for i, p := range postings {
		accIDs[i] = p.AccountID
		dirs[i] = p.Direction
		amts[i] = p.AmountCents
		seqs[i] = p.AccountSeq
		prevs[i] = p.PrevHash
		entries[i] = p.EntryHash
		keyIDs[i] = p.KeyID
	}

	_, err = tx.Exec(ctx, `
		SELECT fn_post_journal(
			$1::UUID, $2, $3, $4, $5::UUID, $6, $7, $8, $9, $10::JSONB,
			ARRAY(
				SELECT ROW(u.aid, u.dir, u.amt, u.seq, u.ph, u.eh, u.kid)::posting_input
				FROM UNNEST(
					$11::UUID[], $12::VARCHAR[], $13::BIGINT[], $14::BIGINT[],
					$15::BYTEA[], $16::BYTEA[], $17::VARCHAR[]
				) AS u(aid, dir, amt, seq, ph, eh, kid)
			)
		)
	`,
		journalID, req.JournalType, currency, RoundingPolicyVersion, req.ReversalOfID,
		req.ClientID, req.IdempotencyKey, req.ExternalProvider, req.ExternalReference, string(metaJSON),
		accIDs, dirs, amts, seqs, prevs, entries, keyIDs,
	)
	if err != nil {
		return nil, err
	}

	_, err = tx.Exec(ctx, `
		SELECT fn_complete_idempotency($1, $2, $3, $4::UUID)
	`, req.ClientID, req.Operation, req.IdempotencyKey, journalID)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &PostJournalResult{JournalID: journalID, Reused: false}, nil
}

// HoldFunds cria uma retenção atómica sobre available_cents via fn_hold_funds (SECURITY DEFINER).
func (s *LedgerService) HoldFunds(ctx context.Context, accountID string, amountCents int64, currency, reason, referenceID, idempotencyKey string, expiresAt *time.Time) (string, error) {
	if currency == "" {
		currency = "MZN"
	}
	holdID := newUUIDv4()
	var returnedID string
	err := s.pool.QueryRow(ctx, `
		SELECT fn_hold_funds($1::UUID, $2::UUID, $3, $4, $5, $6, $7, $8)::TEXT
	`, holdID, strings.ToLower(strings.TrimSpace(accountID)), amountCents, currency, reason, referenceID, idempotencyKey, expiresAt).Scan(&returnedID)
	if err != nil {
		return "", err
	}
	return returnedID, nil
}

// ReleaseHold liberta uma retenção ativa devolvendo o saldo ao available_cents.
func (s *LedgerService) ReleaseHold(ctx context.Context, holdID string) error {
	_, err := s.pool.Exec(ctx, `SELECT fn_release_hold($1::UUID)`, strings.ToLower(strings.TrimSpace(holdID)))
	return err
}

// CommitHold confirma uma retenção ativa (liberta held_cents para captura imediata em journal).
func (s *LedgerService) CommitHold(ctx context.Context, holdID string) (accountID string, amountCents int64, currency string, err error) {
	err = s.pool.QueryRow(ctx, `
		SELECT account_id::TEXT, amount_cents, currency FROM fn_commit_hold($1::UUID)
	`, strings.ToLower(strings.TrimSpace(holdID))).Scan(&accountID, &amountCents, &currency)
	return accountID, amountCents, currency, err
}

// EnsureWalletAccount garante a conta no ledger para uma carteira existente (via SECURITY DEFINER).
func (s *LedgerService) EnsureWalletAccount(ctx context.Context, walletID, ownerType, currency string) (string, error) {
	if currency == "" {
		currency = "MZN"
	}
	code, accType := "2010", "CONSUMER_WALLET"
	switch strings.ToUpper(strings.TrimSpace(ownerType)) {
	case "AGENT":
		code, accType = "2020", "AGENT_WALLET"
	case "MERCHANT":
		code, accType = "2030", "MERCHANT_WALLET"
	case "GROUP":
		code, accType = "2040", "GROUP_WALLET"
	}
	var accID string
	err := s.pool.QueryRow(ctx, `
		SELECT fn_ensure_wallet_account($1::UUID, $2, $3, $4)::TEXT
	`, walletID, code, accType, currency).Scan(&accID)
	return accID, err
}

// EnsureSystemAccounts provisiona de forma idempotente os shards do Plano de Contas (1010..4020).
func (s *LedgerService) EnsureSystemAccounts(ctx context.Context, currency string, numShards int) error {
	if currency == "" {
		currency = "MZN"
	}
	if numShards <= 0 {
		numShards = 16
	}
	sharded := []struct {
		code, typ, side string
	}{
		{"1010", "CUSTODY_BANK", "DEBIT"},
		{"1010", "CUSTODY_MPESA", "DEBIT"},
		{"1010", "CUSTODY_EMOLA", "DEBIT"},
		{"1010", "CUSTODY_MKESH", "DEBIT"},
		{"1010", "CUSTODY_SIMOREDE", "DEBIT"},
		{"2100", "VOUCHER_LIABILITY", "CREDIT"},
		{"2200", "HOLD_LIABILITY", "CREDIT"},
		{"2200", "ESCROW_LIABILITY", "CREDIT"},
		{"4010", "FEE_REVENUE", "CREDIT"},
	}
	for _, def := range sharded {
		for shard := 0; shard < numShards; shard++ {
			if _, err := s.pool.Exec(ctx, `
				SELECT fn_ensure_system_shard($1, $2, $3, $4::SMALLINT, $5)
			`, def.code, def.typ, def.side, shard, currency); err != nil {
				return err
			}
		}
	}
	singles := []struct {
		code, typ, side string
	}{
		{"2300", "VAT_PAYABLE", "CREDIT"},
		{"4020", "BREAKAGE_REVENUE", "CREDIT"},
		{"3010", "OPENING_EQUITY", "CREDIT"},
	}
	for _, def := range singles {
		if _, err := s.pool.Exec(ctx, `
			SELECT fn_ensure_system_shard($1, $2, $3, 0::SMALLINT, $4)
		`, def.code, def.typ, def.side, currency); err != nil {
			return err
		}
	}
	return nil
}

// PickShardIndex escolhe deterministicamente um shard (0..numShards-1) para contas quentes
// (custódia, receita de taxas, passivo de vouchers) reduzindo contenção de locks.
func PickShardIndex(seed string, numShards int) int {
	if numShards <= 1 {
		return 0
	}
	h := fnv.New32a()
	_, _ = h.Write([]byte(seed))
	return int(h.Sum32() % uint32(numShards))
}
