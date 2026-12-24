// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package accounting

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// AccountBalanceView representa o retorno de get_balance(conta, at).
type AccountBalanceView struct {
	PostedCents    int64  `json:"posted_cents"`
	HeldCents      int64  `json:"held_cents"`
	AvailableCents int64  `json:"available_cents"`
	AccountSeq     int64  `json:"account_seq"`
	LastHash       []byte `json:"last_hash"`
}

// StatementEntry representa uma linha do extrato com paginação por cursor em account_seq e saldo corrente.
type StatementEntry struct {
	JournalID          string    `json:"journal_id"`
	JournalType        string    `json:"journal_type"`
	Direction          string    `json:"direction"`
	AmountCents        int64     `json:"amount_cents"`
	RunningPostedCents int64     `json:"running_posted_cents"`
	Currency           string    `json:"currency"`
	AccountSeq         int64     `json:"account_seq"`
	CreatedAt          time.Time `json:"created_at"`
}

// TrialBalanceReport representa o resultado de verify_trial_balance.
type TrialBalanceReport struct {
	Currency        string `json:"currency"`
	TotalDebits     int64  `json:"total_debits_cents"`
	TotalCredits    int64  `json:"total_credits_cents"`
	TotalDebitsStr  string `json:"total_debits_str"`
	TotalCreditsStr string `json:"total_credits_str"`
	IsBalanced      bool   `json:"is_balanced"`
}

// CustodyReport representa o resultado de verify_custody.
type CustodyReport struct {
	Currency             string `json:"currency"`
	ExternalCustodyCents int64  `json:"external_custody_cents"`
	WalletBalancesCents  int64  `json:"wallet_balances_cents"`
	ActiveVouchersCents  int64  `json:"active_vouchers_cents"`
	ActiveHoldsCents     int64  `json:"active_holds_cents"`
	IsSolvent            bool   `json:"is_solvent"`
}

// GetBalance consulta o saldo calculado a partir de checkpoint + postings posteriores.
func (s *LedgerService) GetBalance(ctx context.Context, accountID string, at time.Time) (*AccountBalanceView, error) {
	if at.IsZero() {
		at = time.Now().UTC()
	}
	var out AccountBalanceView
	err := s.pool.QueryRow(ctx, `
		SELECT posted_cents, held_cents, available_cents, account_seq, last_hash
		FROM get_balance($1::UUID, $2)
	`, accountID, at).Scan(&out.PostedCents, &out.HeldCents, &out.AvailableCents, &out.AccountSeq, &out.LastHash)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// GetStatement devolve o extrato paginado por cursor em account_seq com saldo corrente exato.
func (s *LedgerService) GetStatement(ctx context.Context, accountID string, beforeSeq int64, limit int) ([]StatementEntry, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if beforeSeq <= 0 {
		beforeSeq = 1<<62 - 1
	}

	rows, err := s.pool.Query(ctx, `
		WITH acc AS (SELECT normal_side FROM ledger_accounts WHERE id = $1::UUID),
		running AS (
			SELECT
				p.journal_id::TEXT,
				j.journal_type,
				p.direction,
				p.amount_cents,
				SUM(CASE WHEN p.direction = a.normal_side THEN p.amount_cents ELSE -p.amount_cents END)
					OVER (ORDER BY p.account_seq ASC)::BIGINT AS running_posted_cents,
				p.currency,
				p.account_seq,
				p.created_at
			FROM ledger_postings p
			JOIN ledger_journals j ON j.id = p.journal_id
			CROSS JOIN acc a
			WHERE p.account_id = $1::UUID
		)
		SELECT journal_id, journal_type, direction, amount_cents, running_posted_cents, currency, account_seq, created_at
		FROM running
		WHERE account_seq < $2
		ORDER BY account_seq DESC
		LIMIT $3
	`, accountID, beforeSeq, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var entries []StatementEntry
	for rows.Next() {
		var e StatementEntry
		if err := rows.Scan(
			&e.JournalID, &e.JournalType, &e.Direction, &e.AmountCents,
			&e.RunningPostedCents, &e.Currency, &e.AccountSeq, &e.CreatedAt,
		); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}

// VerifyAccount valida toda a cadeia HMAC-SHA256, sequência contínua e correspondência com a projeção.
// Em caso de adulteração detetada, bloqueia débitos da conta e nunca corrige automaticamente.
func (s *LedgerService) VerifyAccount(ctx context.Context, accountID string) error {
	var normalSide string
	var projPosted, projLastSeq int64
	var projLastHash []byte
	err := s.pool.QueryRow(ctx, `
		SELECT a.normal_side, b.posted_cents, b.last_seq, b.last_hash
		FROM ledger_accounts a
		JOIN ledger_account_balances b ON b.account_id = a.id
		WHERE a.id = $1::UUID
	`, accountID).Scan(&normalSide, &projPosted, &projLastSeq, &projLastHash)
	if err != nil {
		return err
	}

	rows, err := s.pool.Query(ctx, `
		SELECT journal_id::TEXT, direction, amount_cents, currency, account_seq, prev_hash, entry_hash, key_id
		FROM ledger_postings
		WHERE account_id = $1::UUID
		ORDER BY account_seq ASC
	`, accountID)
	if err != nil {
		return err
	}
	defer rows.Close()

	expectedSeq := int64(1)
	expectedPrev := make([]byte, 32)
	var computedPosted int64

	for rows.Next() {
		var jID, dir, curr, keyID string
		var amt, seq int64
		var prevH, entryH []byte
		if err := rows.Scan(&jID, &dir, &amt, &curr, &seq, &prevH, &entryH, &keyID); err != nil {
			return err
		}
		if seq != expectedSeq || !bytes.Equal(prevH, expectedPrev) {
			_, _ = s.pool.Exec(ctx, `SELECT fn_freeze_account_tamper($1::UUID, $2::UUID, $3, $4)`,
				accountID, jID, "quebra de sequência ou prev_hash", map[string]any{"expected_seq": expectedSeq, "got_seq": seq})
			return ErrTamperDetected
		}
		if err := s.keyRing.VerifyPostingMAC(PostingMACInput{
			AccountID:   accountID,
			JournalID:   jID,
			Direction:   dir,
			AmountCents: amt,
			Currency:    curr,
			AccountSeq:  seq,
			PrevHash:    prevH,
			KeyID:       keyID,
		}, entryH); err != nil {
			_, _ = s.pool.Exec(ctx, `SELECT fn_freeze_account_tamper($1::UUID, $2::UUID, $3, $4)`,
				accountID, jID, "MAC inválido na verificação da conta", map[string]any{"seq": seq})
			return ErrTamperDetected
		}
		if dir == normalSide {
			computedPosted += amt
		} else {
			computedPosted -= amt
		}
		expectedSeq++
		expectedPrev = entryH
	}
	if err := rows.Err(); err != nil {
		return err
	}

	actualLastSeq := expectedSeq - 1
	if computedPosted != projPosted || actualLastSeq != projLastSeq || !bytes.Equal(expectedPrev, projLastHash) {
		_, _ = s.pool.Exec(ctx, `SELECT fn_freeze_account_tamper($1::UUID, NULL, $2, $3)`,
			accountID, "projeção de saldo divergente dos postings", map[string]any{
				"computed_posted": computedPosted,
				"proj_posted":     projPosted,
				"actual_seq":      actualLastSeq,
				"proj_seq":        projLastSeq,
			})
		return ErrTamperDetected
	}
	return nil
}

// VerifyJournal valida que um journal tem >= 2 postings, mesma moeda e Σ débitos == Σ créditos.
func VerifyJournal(ctx context.Context, pool *pgxpool.Pool, journalID string) error {
	var debits, credits int64
	var cnt int
	var mismatch int
	err := pool.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(CASE WHEN p.direction = 'DEBIT'  THEN p.amount_cents ELSE 0 END), 0)::BIGINT,
			COALESCE(SUM(CASE WHEN p.direction = 'CREDIT' THEN p.amount_cents ELSE 0 END), 0)::BIGINT,
			COUNT(*)::INT,
			COUNT(*) FILTER (WHERE p.currency <> j.currency)::INT
		FROM ledger_journals j
		LEFT JOIN ledger_postings p ON p.journal_id = j.id
		WHERE j.id = $1::UUID
		GROUP BY j.id
	`, journalID).Scan(&debits, &credits, &cnt, &mismatch)
	if err != nil {
		return err
	}
	if cnt < 2 || mismatch > 0 || debits != credits {
		return fmt.Errorf("journal %s inválido (cnt=%d, mismatch=%d, debits=%d, credits=%d)",
			journalID, cnt, mismatch, debits, credits)
	}
	return nil
}

// VerifyTrialBalance executa verify_trial_balance(currency) sem risco de overflow em volumes > MaxInt64.
func VerifyTrialBalance(ctx context.Context, pool *pgxpool.Pool, currency string) (*TrialBalanceReport, error) {
	if currency == "" {
		currency = "MZN"
	}
	var tdStr, tcStr string
	var balanced bool
	err := pool.QueryRow(ctx, `
		SELECT total_debits::TEXT, total_credits::TEXT, is_balanced
		FROM verify_trial_balance($1)
	`, currency).Scan(&tdStr, &tcStr, &balanced)
	if err != nil {
		return nil, err
	}
	rep := &TrialBalanceReport{
		Currency:        currency,
		TotalDebitsStr:  tdStr,
		TotalCreditsStr: tcStr,
		IsBalanced:      balanced,
	}
	if dBig, ok := new(big.Int).SetString(tdStr, 10); ok && dBig.IsInt64() {
		rep.TotalDebits = dBig.Int64()
	}
	if cBig, ok := new(big.Int).SetString(tcStr, 10); ok && cBig.IsInt64() {
		rep.TotalCredits = cBig.Int64()
	}
	return rep, nil
}

// VerifyCustody executa verify_custody(currency).
func VerifyCustody(ctx context.Context, pool *pgxpool.Pool, currency string) (*CustodyReport, error) {
	if currency == "" {
		currency = "MZN"
	}
	out := &CustodyReport{Currency: currency}
	err := pool.QueryRow(ctx, `
		SELECT external_custody_cents, wallet_balances_cents, active_vouchers_cents, active_holds_cents, is_solvent
		FROM verify_custody($1)
	`, currency).Scan(&out.ExternalCustodyCents, &out.WalletBalancesCents, &out.ActiveVouchersCents, &out.ActiveHoldsCents, &out.IsSolvent)
	if err != nil {
		return nil, err
	}
	return out, nil
}

// AnchorMerkleBatch gera uma Árvore de Merkle de Somas das contas de passivo, assina com Ed25519
// e persiste o lote + referência da âncora WORM externa.
func AnchorMerkleBatch(ctx context.Context, pool *pgxpool.Pool, currency string, priv ed25519.PrivateKey, signingKeyID, wormAnchorRef string) (string, *SumMerkleTree, error) {
	if currency == "" {
		currency = "MZN"
	}
	if len(priv) != ed25519.PrivateKeySize {
		return "", nil, errors.New("chave Ed25519 inválida")
	}

	rows, err := pool.Query(ctx, `
		SELECT b.account_id::TEXT, b.posted_cents, b.last_hash
		FROM ledger_account_balances b
		JOIN ledger_accounts a ON a.id = b.account_id
		WHERE a.currency = $1
		  AND a.account_type IN ('CONSUMER_WALLET','AGENT_WALLET','MERCHANT_WALLET','GROUP_WALLET','VOUCHER_LIABILITY','HOLD_LIABILITY','ESCROW_LIABILITY')
		ORDER BY b.account_id ASC
	`, currency)
	if err != nil {
		return "", nil, err
	}
	defer rows.Close()

	var leaves []MerkleLeaf
	for rows.Next() {
		var l MerkleLeaf
		if err := rows.Scan(&l.AccountID, &l.PostedCents, &l.LastHash); err != nil {
			return "", nil, err
		}
		leaves = append(leaves, l)
	}
	if err := rows.Err(); err != nil {
		return "", nil, err
	}

	tree, err := BuildSumMerkleTree(leaves)
	if err != nil {
		return "", nil, err
	}
	sig := SignMerkleRoot(priv, tree.RootHash, tree.TotalLiabilityCents)

	batchID := newUUIDv4()
	levels := make([]int, len(tree.Nodes))
	nodeIdx := make([]int, len(tree.Nodes))
	accIDs := make([]*string, len(tree.Nodes))
	sums := make([]int64, len(tree.Nodes))
	hashes := make([][]byte, len(tree.Nodes))
	for i, n := range tree.Nodes {
		levels[i] = n.Level
		nodeIdx[i] = n.NodeIndex
		if n.AccountID != "" {
			aid := n.AccountID
			accIDs[i] = &aid
		}
		sums[i] = n.SumCents
		hashes[i] = n.Hash
	}

	_, err = pool.Exec(ctx, `
		SELECT fn_save_merkle_batch(
			$1::UUID, $2, $3, $4, $5, $6, $7, $8,
			ARRAY(
				SELECT ROW(u.lvl, u.idx, u.aid, u.sm, u.nh)::merkle_node_input
				FROM UNNEST($9::INT[], $10::INT[], $11::UUID[], $12::BIGINT[], $13::BYTEA[])
					AS u(lvl, idx, aid, sm, nh)
			)
		)
	`, batchID, currency, len(leaves), tree.TotalLiabilityCents, tree.RootHash, sig, signingKeyID, wormAnchorRef,
		levels, nodeIdx, accIDs, sums, hashes)
	if err != nil {
		return "", nil, err
	}
	return batchID, tree, nil
}
