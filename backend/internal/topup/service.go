// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/grupofixit/keshvoucher/internal/fees"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

type TopupOrder struct {
	ID                string     `json:"id"`
	IdempotencyKey    string     `json:"idempotency_key"`
	WalletID          string     `json:"wallet_id"`
	UserID            *string    `json:"user_id,omitempty"`
	Provider          string     `json:"provider"`
	SourcePhone       string     `json:"source_phone"`
	PaymentReference  string     `json:"payment_reference"`
	ExternalReference string     `json:"external_reference,omitempty"`
	AmountCents       int64      `json:"amount_cents"`
	FeeCents          int64      `json:"fee_cents"`
	NetCreditedCents  int64      `json:"net_credited_cents"`
	Currency          string     `json:"currency"`
	Status            string     `json:"status"` // PENDING, CONFIRMED, FAILED, EXPIRED
	FailureReason     string     `json:"failure_reason,omitempty"`
	ConfirmedAt       *time.Time `json:"confirmed_at,omitempty"`
	ExpiresAt         time.Time  `json:"expires_at"`
	CreatedAt         time.Time  `json:"created_at"`
}

type WalletTransaction struct {
	ID                string    `json:"id"`
	TxType            string    `json:"tx_type"`
	Direction         string    `json:"direction"` // CREDIT | DEBIT
	AmountCents       int64     `json:"amount_cents"`
	FeeCents          int64     `json:"fee_cents"`
	ExternalProvider  string    `json:"external_provider"`
	ExternalReference string    `json:"external_reference"`
	Purpose           string    `json:"purpose"`
	Counterparty      string    `json:"counterparty"`
	CreatedAt         time.Time `json:"created_at"`
}

type ReconciliationReport struct {
	CheckedAt             time.Time `json:"checked_at"`
	EscrowBalanceCents    int64     `json:"escrow_balance_cents"`
	ActiveVouchersCents   int64     `json:"active_vouchers_cents"`
	RevenueBalanceCents   int64     `json:"revenue_balance_cents"`
	TotalWalletSumCents   int64     `json:"total_wallet_sum_cents"`
	EscrowDifferenceCents int64     `json:"escrow_difference_cents"`
	IsBalanced            bool      `json:"is_balanced"`
}

type TopupService struct {
	pool       *pgxpool.Pool
	redis      *redis.Client
	feeService *fees.FeeService
}

func NewTopupService(pool *pgxpool.Pool, rdb *redis.Client, feeService *fees.FeeService) *TopupService {
	return &TopupService{
		pool:       pool,
		redis:      rdb,
		feeService: feeService,
	}
}

func generateRef(prefix string) string {
	n, _ := rand.Int(rand.Reader, big.NewInt(90000000))
	return fmt.Sprintf("%s-%d-%08d", prefix, time.Now().Year(), n.Int64()+10000000)
}

// InitiateTopup cria um pedido persistente de Cash-In (M-Pesa, e-Mola, mKesh, SIMOrede) com idempotência.
func (s *TopupService) InitiateTopup(ctx context.Context, walletID, userID, provider, sourcePhone string, amountCents int64, idempotencyKey string) (*TopupOrder, error) {
	if amountCents < 1000 { // Mínimo 10.00 MT
		return nil, errors.New("o valor mínimo de depósito é 10.00 MT (1000 centavos)")
	}
	if amountCents > 50000000 { // Máximo 500.000 MT por transação
		return nil, errors.New("o valor máximo por depósito é 500.000,00 MT")
	}

	provider = strings.ToUpper(strings.TrimSpace(provider))
	switch provider {
	case "MPESA", "EMOLA", "MKESH", "SIMOREDE":
	default:
		return nil, fmt.Errorf("provedor inválido: %s (use MPESA, EMOLA, MKESH ou SIMOREDE)", provider)
	}

	if strings.TrimSpace(idempotencyKey) == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório para iniciar depósito")
	}

	// Idempotência via consulta direta na base de dados (fonte de verdade)
	var existing TopupOrder
	err := s.pool.QueryRow(ctx, `
		SELECT id, idempotency_key, wallet_id, user_id, provider, COALESCE(source_phone,''),
		       COALESCE(payment_reference,''), COALESCE(external_reference,''),
		       amount_cents, fee_cents, net_credited_cents, currency, status,
		       COALESCE(failure_reason,''), confirmed_at, expires_at, created_at
		FROM topup_orders
		WHERE idempotency_key = $1
	`, idempotencyKey).Scan(
		&existing.ID, &existing.IdempotencyKey, &existing.WalletID, &existing.UserID, &existing.Provider,
		&existing.SourcePhone, &existing.PaymentReference, &existing.ExternalReference,
		&existing.AmountCents, &existing.FeeCents, &existing.NetCreditedCents, &existing.Currency,
		&existing.Status, &existing.FailureReason, &existing.ConfirmedAt, &existing.ExpiresAt, &existing.CreatedAt,
	)
	if err == nil {
		return &existing, nil
	}

	// Calcular taxa exata em centavos inteiros (sem float64!)
	feeCents := int64(0)
	netCents := amountCents
	if s.feeService != nil {
		if calc, err := s.feeService.CalculateFee(ctx, provider, amountCents); err == nil {
			feeCents = calc.FeeAmount
			netCents = calc.NetAmount
		}
	}
	if netCents <= 0 {
		return nil, errors.New("o valor líquido após taxas deve ser superior a zero")
	}

	payRef := generateRef("KSH-TOP")
	expiresAt := time.Now().Add(30 * time.Minute)

	var order TopupOrder
	err = s.pool.QueryRow(ctx, `
		INSERT INTO topup_orders (
			idempotency_key, wallet_id, user_id, provider, source_phone, payment_reference,
			amount_cents, fee_cents, net_credited_cents, currency, status, expires_at
		) VALUES ($1, $2, NULLIF($3,'')::UUID, $4, $5, $6, $7, $8, $9, 'MZN', 'PENDING', $10)
		RETURNING id, idempotency_key, wallet_id, user_id, provider, COALESCE(source_phone,''),
		          COALESCE(payment_reference,''), COALESCE(external_reference,''),
		          amount_cents, fee_cents, net_credited_cents, currency, status,
		          COALESCE(failure_reason,''), confirmed_at, expires_at, created_at
	`, idempotencyKey, walletID, userID, provider, strings.TrimSpace(sourcePhone), payRef,
		amountCents, feeCents, netCents, expiresAt).Scan(
		&order.ID, &order.IdempotencyKey, &order.WalletID, &order.UserID, &order.Provider,
		&order.SourcePhone, &order.PaymentReference, &order.ExternalReference,
		&order.AmountCents, &order.FeeCents, &order.NetCreditedCents, &order.Currency,
		&order.Status, &order.FailureReason, &order.ConfirmedAt, &order.ExpiresAt, &order.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar pedido de depósito: %w", err)
	}

	return &order, nil
}

// ConfirmTopup confirma atomicamente um depósito PENDING, credita a carteira do utilizador e a receita de taxas, e regista partidas dobradas.
func (s *TopupService) ConfirmTopup(ctx context.Context, orderID, externalRef string) (*TopupOrder, int64, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback(ctx)

	var order TopupOrder
	err = tx.QueryRow(ctx, `
		SELECT id, idempotency_key, wallet_id, user_id, provider, COALESCE(source_phone,''),
		       COALESCE(payment_reference,''), COALESCE(external_reference,''),
		       amount_cents, fee_cents, net_credited_cents, currency, status,
		       COALESCE(failure_reason,''), confirmed_at, expires_at, created_at
		FROM topup_orders
		WHERE id = $1
		FOR UPDATE
	`, orderID).Scan(
		&order.ID, &order.IdempotencyKey, &order.WalletID, &order.UserID, &order.Provider,
		&order.SourcePhone, &order.PaymentReference, &order.ExternalReference,
		&order.AmountCents, &order.FeeCents, &order.NetCreditedCents, &order.Currency,
		&order.Status, &order.FailureReason, &order.ConfirmedAt, &order.ExpiresAt, &order.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, 0, errors.New("pedido de depósito não encontrado")
		}
		return nil, 0, err
	}

	// Idempotência: se já estiver CONFIRMED, devolve sucesso com saldo atual
	if order.Status == "CONFIRMED" {
		var curBal int64
		_ = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1", order.WalletID).Scan(&curBal)
		return &order, curBal, nil
	}
	if order.Status != "PENDING" {
		return nil, 0, fmt.Errorf("pedido de depósito não pode ser confirmado (estado: %s)", order.Status)
	}
	if time.Now().After(order.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE topup_orders SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1", order.ID)
		_ = tx.Commit(ctx)
		return nil, 0, errors.New("o pedido de depósito expirou")
	}

	// Bloquear carteiras envolvidas
	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID)
	if err != nil || escrowID == "" {
		return nil, 0, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}

	var curBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", order.WalletID).Scan(&curBalance)
	if err != nil {
		return nil, 0, errors.New("carteira de destino não encontrada")
	}

	newBalance := curBalance + order.NetCreditedCents
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newBalance, order.WalletID)
	if err != nil {
		return nil, 0, fmt.Errorf("falha ao creditar carteira: %w", err)
	}

	if externalRef == "" {
		externalRef = order.PaymentReference
	}
	now := time.Now()

	// Partida dobrada no livro-razão (Escrow -> Carteira do Utilizador)
	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference
		) VALUES ($1, 'WALLET_TOPUP_PROVIDER', $2, $3, $4, $5, $6, $7)
	`, fmt.Sprintf("topup_conf_%s", order.ID), escrowID, order.WalletID, order.NetCreditedCents, order.FeeCents, order.Provider, externalRef)
	if err != nil {
		return nil, 0, fmt.Errorf("falha ao registrar depósito no livro-razão: %w", err)
	}

	// Se houver taxa, creditar SYSTEM_REVENUE e registar linha própria
	if order.FeeCents > 0 {
		var revID string
		err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_REVENUE' LIMIT 1 FOR UPDATE").Scan(&revID)
		if err == nil && revID != "" {
			_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", order.FeeCents, revID)
			if err != nil {
				return nil, 0, fmt.Errorf("falha ao creditar receita de taxa: %w", err)
			}
			_, err = tx.Exec(ctx, `
				INSERT INTO ledger_transactions (
					idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
					amount_cents, fee_cents, external_provider, external_reference
				) VALUES ($1, 'FEE_REVENUE', $2, $3, $4, 0, $5, $6)
			`, fmt.Sprintf("topup_fee_%s", order.ID), escrowID, revID, order.FeeCents, order.Provider, externalRef)
			if err != nil {
				return nil, 0, fmt.Errorf("falha ao registrar receita no livro-razão: %w", err)
			}
		}
	}

	_, err = tx.Exec(ctx, `
		UPDATE topup_orders
		SET status = 'CONFIRMED', external_reference = $1, confirmed_at = $2, updated_at = NOW()
		WHERE id = $3
	`, externalRef, now, order.ID)
	if err != nil {
		return nil, 0, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, 0, err
	}

	order.Status = "CONFIRMED"
	order.ExternalReference = externalRef
	order.ConfirmedAt = &now
	return &order, newBalance, nil
}

// AgentFloatTopup permite ao SUPER_ADMIN reforçar o float de uma carteira AGENT com registo formal AGENT_FLOAT_TOPUP.
func (s *TopupService) AgentFloatTopup(ctx context.Context, agentWalletID, adminUserID, externalRef string, amountCents int64, idempotencyKey string) (int64, string, error) {
	if amountCents <= 0 {
		return 0, "", errors.New("o valor do reforço de float deve ser superior a zero")
	}
	if strings.TrimSpace(idempotencyKey) == "" {
		return 0, "", errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, "", err
	}
	defer tx.Rollback(ctx)

	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID)
	if err != nil || escrowID == "" {
		return 0, "", errors.New("carteira SYSTEM_ESCROW não configurada")
	}

	var curBal int64
	var ownerType string
	err = tx.QueryRow(ctx, "SELECT balance_cents, owner_type FROM wallets WHERE id = $1 FOR UPDATE", agentWalletID).Scan(&curBal, &ownerType)
	if err != nil {
		return 0, "", errors.New("carteira do agente não encontrada")
	}
	if ownerType != "AGENT" {
		return 0, "", errors.New("a carteira selecionada não pertence a um Agente POS")
	}

	newBal := curBal + amountCents
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newBal, agentWalletID)
	if err != nil {
		return 0, "", err
	}

	if externalRef == "" {
		externalRef = fmt.Sprintf("ADMIN_%s", adminUserID)
	}

	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference
		) VALUES ($1, 'AGENT_FLOAT_TOPUP', $2, $3, $4, 0, 'INTERNAL', $5)
		RETURNING id
	`, idempotencyKey, escrowID, agentWalletID, amountCents, externalRef).Scan(&txID)
	if err != nil {
		return 0, "", fmt.Errorf("falha ao registrar reforço de float (verifique idempotency_key): %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, "", err
	}

	return newBal, txID, nil
}

// ListUserTopups retorna o histórico de pedidos de depósito de uma carteira.
func (s *TopupService) ListUserTopups(ctx context.Context, walletID string, limit int) ([]TopupOrder, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, idempotency_key, wallet_id, user_id, provider, COALESCE(source_phone,''),
		       COALESCE(payment_reference,''), COALESCE(external_reference,''),
		       amount_cents, fee_cents, net_credited_cents, currency, status,
		       COALESCE(failure_reason,''), confirmed_at, expires_at, created_at
		FROM topup_orders
		WHERE wallet_id = $1
		ORDER BY created_at DESC
		LIMIT $2
	`, walletID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []TopupOrder{}
	for rows.Next() {
		var o TopupOrder
		if err := rows.Scan(
			&o.ID, &o.IdempotencyKey, &o.WalletID, &o.UserID, &o.Provider,
			&o.SourcePhone, &o.PaymentReference, &o.ExternalReference,
			&o.AmountCents, &o.FeeCents, &o.NetCreditedCents, &o.Currency,
			&o.Status, &o.FailureReason, &o.ConfirmedAt, &o.ExpiresAt, &o.CreatedAt,
		); err == nil {
			list = append(list, o)
		}
	}
	return list, nil
}

// ListWalletTransactions retorna o extrato paginado (débitos e créditos) de uma carteira específica.
func (s *TopupService) ListWalletTransactions(ctx context.Context, walletID string, limit, offset int) ([]WalletTransaction, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	if offset < 0 {
		offset = 0
	}
	rows, err := s.pool.Query(ctx, `
		SELECT l.id, l.tx_type,
		       CASE WHEN l.credit_wallet_id = $1 THEN 'CREDIT' ELSE 'DEBIT' END AS direction,
		       l.amount_cents, l.fee_cents,
		       COALESCE(l.external_provider, 'INTERNAL'),
		       COALESCE(l.external_reference, ''),
		       COALESCE(NULLIF(l.purpose, ''), NULLIF(l.external_reference, ''), l.tx_type),
		       CASE WHEN l.credit_wallet_id = $1 THEN COALESCE(dw.owner_name, 'Sistema') ELSE COALESCE(cw.owner_name, 'Sistema') END AS counterparty,
		       l.created_at
		FROM ledger_transactions l
		LEFT JOIN wallets dw ON dw.id = l.debit_wallet_id
		LEFT JOIN wallets cw ON cw.id = l.credit_wallet_id
		WHERE l.debit_wallet_id = $1 OR l.credit_wallet_id = $1
		ORDER BY l.created_at DESC
		LIMIT $2 OFFSET $3
	`, walletID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []WalletTransaction{}
	for rows.Next() {
		var t WalletTransaction
		if err := rows.Scan(
			&t.ID, &t.TxType, &t.Direction, &t.AmountCents, &t.FeeCents,
			&t.ExternalProvider, &t.ExternalReference, &t.Purpose, &t.Counterparty, &t.CreatedAt,
		); err == nil {
			list = append(list, t)
		}
	}
	return list, nil
}

// RunReconciliation verifica a integridade global entre custódia central, vouchers ativos e receita.
func (s *TopupService) RunReconciliation(ctx context.Context) (*ReconciliationReport, error) {
	r := &ReconciliationReport{CheckedAt: time.Now()}
	_ = s.pool.QueryRow(ctx, "SELECT COALESCE(SUM(balance_cents), 0) FROM wallets WHERE owner_type = 'SYSTEM_ESCROW'").Scan(&r.EscrowBalanceCents)
	_ = s.pool.QueryRow(ctx, "SELECT COALESCE(SUM(remaining_amount_cents), 0) FROM vouchers WHERE status IN ('ACTIVE', 'FROZEN')").Scan(&r.ActiveVouchersCents)
	_ = s.pool.QueryRow(ctx, "SELECT COALESCE(SUM(balance_cents), 0) FROM wallets WHERE owner_type = 'SYSTEM_REVENUE'").Scan(&r.RevenueBalanceCents)
	_ = s.pool.QueryRow(ctx, "SELECT COALESCE(SUM(balance_cents), 0) FROM wallets").Scan(&r.TotalWalletSumCents)
	r.EscrowDifferenceCents = r.EscrowBalanceCents - r.ActiveVouchersCents
	r.IsBalanced = r.EscrowBalanceCents >= r.ActiveVouchersCents
	return r, nil
}
