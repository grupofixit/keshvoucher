// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/grupofixit/keshvoucher/internal/compliance"
	"github.com/jackc/pgx/v5"
)

// CashOutResult representa o resultado de um levantamento da Carteira Kesh para Mobile Money (B2C).
type CashOutResult struct {
	TransactionID    string    `json:"transaction_id"`
	Provider         string    `json:"provider"`
	DestPhone        string    `json:"dest_phone"`
	GrossAmountCents int64     `json:"gross_amount_cents"`
	FeeCents         int64     `json:"fee_cents"`
	VATCents         int64     `json:"vat_cents"`
	NetPayoutCents   int64     `json:"net_payout_cents"`
	NewBalanceCents  int64     `json:"new_balance_cents"`
	FreeQuotaApplied bool      `json:"free_quota_applied"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"created_at"`
}

// CashoutQuotaInfo informa a quota mensal de levantamentos gratuitos do utilizador (N-11).
type CashoutQuotaInfo struct {
	MonthlyFreeLimit   int   `json:"monthly_free_limit"`
	UsedThisMonth      int   `json:"used_this_month"`
	RemainingFree      int   `json:"remaining_free"`
	MaxFreeAmountCents int64 `json:"max_free_amount_cents"`
	KYCVerified        bool  `json:"kyc_verified"`
}

const (
	monthlyFreeCashoutLimit      = 2
	maxFreeCashoutAmountCents    = int64(100000) // 1.000,00 MT
	maxConsumerPaymentLinkCents  = int64(500000) // 5.000,00 MT
)

// GetMonthlyCashoutQuota devolve a quota mensal de levantamentos gratuitos para utilizadores com KYC verificado
// (2 levantamentos grátis por mês civil para valores <= 1.000,00 MT = 100000 centavos).
func (s *TopupService) GetMonthlyCashoutQuota(ctx context.Context, userID, walletID string) (*CashoutQuotaInfo, error) {
	userID = strings.TrimSpace(userID)
	walletID = strings.TrimSpace(walletID)
	if userID == "" && walletID == "" {
		return nil, errors.New("user_id ou wallet_id é obrigatório")
	}

	if walletID == "" {
		_ = s.pool.QueryRow(ctx, `
			SELECT id::TEXT FROM wallets WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1
		`, userID).Scan(&walletID)
	}
	if userID == "" && walletID != "" {
		_ = s.pool.QueryRow(ctx, `
			SELECT COALESCE(user_id::TEXT, '') FROM wallets WHERE id = $1
		`, walletID).Scan(&userID)
	}

	var badge string
	if userID != "" {
		err := s.pool.QueryRow(ctx, `
			SELECT COALESCE(verification_badge, 'NONE')
			FROM users
			WHERE id = $1
		`, userID).Scan(&badge)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("erro ao verificar estado KYC para quota de cash-out: %w", err)
		}
	}

	badge = strings.ToUpper(strings.TrimSpace(badge))
	kycVerified := badge != "" && badge != "NONE"

	limit := 0
	if kycVerified {
		limit = monthlyFreeCashoutLimit
	}

	used := 0
	if walletID != "" && kycVerified {
		if err := s.pool.QueryRow(ctx, `
			SELECT COUNT(*)
			FROM ledger_transactions
			WHERE debit_wallet_id = $1
			  AND tx_type = 'WALLET_CASHOUT'
			  AND fee_cents = 0
			  AND created_at >= date_trunc('month', NOW())
		`, walletID).Scan(&used); err != nil {
			return nil, fmt.Errorf("erro ao contabilizar levantamentos gratuitos do mês: %w", err)
		}
	}

	remaining := limit - used
	if remaining < 0 {
		remaining = 0
	}

	return &CashoutQuotaInfo{
		MonthlyFreeLimit:   limit,
		UsedThisMonth:      used,
		RemainingFree:      remaining,
		MaxFreeAmountCents: maxFreeCashoutAmountCents,
		KYCVerified:        kycVerified,
	}, nil
}

// PaymentLink representa um link de pagamento rápido reutilizável uma única vez (Payment Link).
type PaymentLink struct {
	ID               string     `json:"id"`
	Slug             string     `json:"slug"`
	MerchantWalletID string     `json:"merchant_wallet_id"`
	Title            string     `json:"title"`
	Description      string     `json:"description"`
	AmountCents      int64      `json:"amount_cents"`
	Status           string     `json:"status"`
	ExpiresAt        time.Time  `json:"expires_at"`
	CreatedAt        time.Time  `json:"created_at"`
	PaidAt           *time.Time `json:"paid_at,omitempty"`
}

// MakerCheckerRequest representa um pedido de aprovação dupla (4-olhos) para operações críticas.
type MakerCheckerRequest struct {
	ID            string          `json:"id"`
	ActionType    string          `json:"action_type"`
	Reason        string          `json:"reason"`
	MakerUserID   string          `json:"maker_user_id"`
	Status        string          `json:"status"`
	CheckerNote   string          `json:"checker_note"`
	CheckerUserID *string         `json:"checker_user_id,omitempty"`
	Payload       json.RawMessage `json:"payload"`
	CreatedAt     time.Time       `json:"created_at"`
	DecidedAt     *time.Time      `json:"decided_at,omitempty"`
}

// generatePaymentLinkSlug gera um slug aleatório único para payment links (ex.: "ksh-a1b2c3d4").
func generatePaymentLinkSlug() (string, error) {
	b := make([]byte, 4)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "ksh-" + hex.EncodeToString(b), nil
}

// WalletCashOut debita atomicamente uma carteira, calcula a taxa B2C e o IVA incluído (16%),
// credita a taxa na carteira SYSTEM_REVENUE e regista WALLET_CASHOUT + FEE_REVENUE no livro-razão.
func (s *TopupService) WalletCashOut(ctx context.Context, walletID, provider, destPhone string, amountCents int64, idempKey string) (*CashOutResult, error) {
	walletID = strings.TrimSpace(walletID)
	destPhone = strings.TrimSpace(destPhone)
	idempKey = strings.TrimSpace(idempKey)
	provider = strings.ToUpper(strings.TrimSpace(provider))

	if walletID == "" {
		return nil, errors.New("carteira de origem é obrigatória")
	}
	if destPhone == "" {
		return nil, errors.New("número de telefone de destino é obrigatório")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório para levantamentos")
	}
	if amountCents < 1000 { // Mínimo 10.00 MT
		return nil, errors.New("o valor mínimo de levantamento é 10.00 MT (1000 centavos)")
	}
	if amountCents > 50000000 { // Máximo 500.000,00 MT
		return nil, errors.New("o valor máximo por levantamento é 500.000,00 MT")
	}

	switch provider {
	case "MPESA", "EMOLA", "MKESH", "CONTAMOVEL", "SIMOREDE", "MPESA_B2C", "EMOLA_B2C", "MKESH_B2C", "CONTAMOVEL_B2C":
	default:
		return nil, fmt.Errorf("provedor inválido para cash-out: %s (use MPESA, EMOLA, MKESH ou CONTAMOVEL)", provider)
	}

	feeProvider := provider
	if !strings.HasSuffix(feeProvider, "_B2C") {
		if feeProvider == "SIMOREDE" {
			feeProvider = "CONTAMOVEL_B2C"
		} else {
			feeProvider = feeProvider + "_B2C"
		}
	}

	// Calcular taxa em centavos inteiros usando FeeService (fallback 300 bps M-Pesa)
	var feeCents int64 = (amountCents*300 + 5000) / 10000
	if s.feeService != nil {
		if calc, err := s.feeService.CalculateFee(ctx, feeProvider, amountCents); err == nil {
			feeCents = calc.FeeAmount
		}
	}
	if feeCents < 0 {
		feeCents = 0
	}
	netPayoutCents := amountCents - feeCents
	if netPayoutCents <= 0 {
		return nil, errors.New("o valor líquido de levantamento após taxas deve ser superior a zero")
	}

	// Decompor IVA incluído (16%) exclusivamente sobre a taxa em aritmética inteira
	_, vatCents := compliance.CalculateVATInclusive(feeCents)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Bloqueio pessimista com NOWAIT na carteira de origem
	var curBalance int64
	var walletUserID string
	err = tx.QueryRow(ctx, `
		SELECT balance_cents, COALESCE(user_id::TEXT, '')
		FROM wallets
		WHERE id = $1
		FOR UPDATE NOWAIT
	`, walletID).Scan(&curBalance, &walletUserID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("carteira de origem não encontrada")
		}
		return nil, fmt.Errorf("falha ao bloquear carteira de origem: %w", err)
	}
	if curBalance < amountCents {
		return nil, errors.New("saldo insuficiente na carteira para efetuar levantamento")
	}

	// Quota mensal gratuita (N-11): utilizadores com KYC verificado têm 2 levantamentos grátis/mês até 1.000,00 MT
	freeQuotaApplied := false
	if amountCents <= maxFreeCashoutAmountCents && walletUserID != "" {
		var badge string
		_ = tx.QueryRow(ctx, `
			SELECT COALESCE(verification_badge, 'NONE')
			FROM users
			WHERE id = $1::UUID
		`, walletUserID).Scan(&badge)
		badge = strings.ToUpper(strings.TrimSpace(badge))
		if badge != "" && badge != "NONE" {
			var usedThisMonth int
			if qErr := tx.QueryRow(ctx, `
				SELECT COUNT(*)
				FROM ledger_transactions
				WHERE debit_wallet_id = $1
				  AND tx_type = 'WALLET_CASHOUT'
				  AND fee_cents = 0
				  AND created_at >= date_trunc('month', NOW())
			`, walletID).Scan(&usedThisMonth); qErr == nil && usedThisMonth < monthlyFreeCashoutLimit {
				feeCents = 0
				vatCents = 0
				netPayoutCents = amountCents
				freeQuotaApplied = true
			}
		}
	}

	// Bloquear carteira SYSTEM_ESCROW (contrapartida do valor líquido pago externamente)
	var escrowID string
	err = tx.QueryRow(ctx, `
		SELECT id
		FROM wallets
		WHERE owner_type = 'SYSTEM_ESCROW'
		LIMIT 1
		FOR UPDATE NOWAIT
	`).Scan(&escrowID)
	if err != nil || escrowID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}

	// Bloquear carteira SYSTEM_REVENUE (receita de taxas)
	var revID string
	if feeCents > 0 {
		err = tx.QueryRow(ctx, `
			SELECT id
			FROM wallets
			WHERE owner_type = 'SYSTEM_REVENUE'
			LIMIT 1
			FOR UPDATE NOWAIT
		`).Scan(&revID)
		if err != nil || revID == "" {
			return nil, errors.New("carteira de receita SYSTEM_REVENUE não configurada")
		}
	}

	newBalance := curBalance - amountCents
	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newBalance, walletID); err != nil {
		return nil, fmt.Errorf("falha ao debitar carteira: %w", err)
	}
	if escrowID != walletID {
		if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", netPayoutCents, escrowID); err != nil {
			return nil, fmt.Errorf("falha ao creditar custódia central: %w", err)
		}
	}
	if feeCents > 0 && revID != walletID {
		if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", feeCents, revID); err != nil {
			return nil, fmt.Errorf("falha ao creditar receita de taxas: %w", err)
		}
	}

	// Registar partida dobrada WALLET_CASHOUT no livro-razão
	var txID string
	var createdAt time.Time
	cashoutPurpose := fmt.Sprintf("Cash-Out %s para %s (IVA: %d centavos)", provider, destPhone, vatCents)
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'WALLET_CASHOUT', $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at
	`, idempKey, walletID, escrowID, netPayoutCents, feeCents, provider, destPhone, cashoutPurpose).Scan(&txID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar cash-out no livro-razão (verifique X-Idempotency-Key): %w", err)
	}

	// Registar partida dobrada FEE_REVENUE para a taxa (com IVA incluído)
	if feeCents > 0 {
		feePurpose := fmt.Sprintf("Taxa Cash-Out %s (IVA incluido: %d centavos)", provider, vatCents)
		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
				amount_cents, fee_cents, external_provider, external_reference, purpose
			) VALUES ($1, 'FEE_REVENUE', $2, $3, $4, 0, $5, $6, $7)
		`, idempKey+"_fee", walletID, revID, feeCents, provider, destPhone, feePurpose)
		if err != nil {
			return nil, fmt.Errorf("falha ao registar taxa de cash-out no livro-razão: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &CashOutResult{
		TransactionID:    txID,
		Provider:         provider,
		DestPhone:        destPhone,
		GrossAmountCents: amountCents,
		FeeCents:         feeCents,
		VATCents:         vatCents,
		NetPayoutCents:   netPayoutCents,
		NewBalanceCents:  newBalance,
		FreeQuotaApplied: freeQuotaApplied,
		Status:           "COMPLETED",
		CreatedAt:        createdAt,
	}, nil
}

// CreatePaymentLink cria um link de pagamento rápido para comerciante, agente ou consumidor com KYC verificado (até 5.000,00 MT).
func (s *TopupService) CreatePaymentLink(ctx context.Context, merchantWalletID, title, description string, amountCents int64, expiresHours int) (*PaymentLink, error) {
	merchantWalletID = strings.TrimSpace(merchantWalletID)
	title = strings.TrimSpace(title)
	description = strings.TrimSpace(description)

	if merchantWalletID == "" {
		return nil, errors.New("carteira de destino é obrigatória")
	}
	if title == "" {
		return nil, errors.New("título do link de pagamento é obrigatório")
	}
	if amountCents <= 0 {
		return nil, errors.New("o montante do link de pagamento deve ser superior a zero")
	}
	if expiresHours <= 0 {
		expiresHours = 24
	}
	if expiresHours > 720 {
		expiresHours = 720
	}

	var ownerType, badge, role string
	err := s.pool.QueryRow(ctx, `
		SELECT w.owner_type,
		       COALESCE(u.verification_badge, 'NONE'),
		       COALESCE(u.role, 'CONSUMER')
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE w.id = $1 AND w.is_active = TRUE
	`, merchantWalletID).Scan(&ownerType, &badge, &role)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("carteira de destino não encontrada ou inativa")
		}
		return nil, fmt.Errorf("erro ao validar carteira do link de pagamento: %w", err)
	}

	if strings.ToUpper(strings.TrimSpace(ownerType)) == "CONSUMER" {
		normBadge := strings.ToUpper(strings.TrimSpace(badge))
		if (normBadge == "" || normBadge == "NONE") && strings.ToUpper(strings.TrimSpace(role)) != "SUPER_ADMIN" {
			return nil, errors.New("verificação KYC obrigatória para criar links de pagamento em conta pessoal")
		}
		if amountCents > maxConsumerPaymentLinkCents {
			return nil, errors.New("contas pessoais (CONSUMER) podem criar links de pagamento até 5.000,00 MT (500000 centavos)")
		}
	}

	expiresAt := time.Now().Add(time.Duration(expiresHours) * time.Hour)
	var link PaymentLink
	for attempt := 0; attempt < 5; attempt++ {
		slug, slugErr := generatePaymentLinkSlug()
		if slugErr != nil {
			return nil, fmt.Errorf("falha ao gerar slug do payment link: %w", slugErr)
		}
		err = s.pool.QueryRow(ctx, `
			INSERT INTO payment_links (
				slug, merchant_wallet_id, title, description, amount_cents, status, expires_at
			) VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6)
			RETURNING id, slug, merchant_wallet_id, title, COALESCE(description, ''),
			          amount_cents, status, expires_at, created_at, paid_at
		`, slug, merchantWalletID, title, description, amountCents, expiresAt).Scan(
			&link.ID, &link.Slug, &link.MerchantWalletID, &link.Title, &link.Description,
			&link.AmountCents, &link.Status, &link.ExpiresAt, &link.CreatedAt, &link.PaidAt,
		)
		if err == nil {
			return &link, nil
		}
	}
	return nil, fmt.Errorf("falha ao criar link de pagamento: %w", err)
}

// GetPaymentLink consulta um link de pagamento pelo slug público e marca como EXPIRED se tiver passado do prazo.
func (s *TopupService) GetPaymentLink(ctx context.Context, slug string) (*PaymentLink, error) {
	slug = strings.TrimSpace(slug)
	if slug == "" {
		return nil, errors.New("slug inválido")
	}

	var link PaymentLink
	err := s.pool.QueryRow(ctx, `
		SELECT id, slug, merchant_wallet_id, title, COALESCE(description, ''),
		       amount_cents, status, expires_at, created_at, paid_at
		FROM payment_links
		WHERE slug = $1
	`, slug).Scan(
		&link.ID, &link.Slug, &link.MerchantWalletID, &link.Title, &link.Description,
		&link.AmountCents, &link.Status, &link.ExpiresAt, &link.CreatedAt, &link.PaidAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("link de pagamento não encontrado")
		}
		return nil, err
	}

	if link.Status == "ACTIVE" && time.Now().After(link.ExpiresAt) {
		_, _ = s.pool.Exec(ctx, "UPDATE payment_links SET status = 'EXPIRED' WHERE id = $1", link.ID)
		link.Status = "EXPIRED"
	}

	return &link, nil
}

// PayPaymentLink liquida atomicamente um Payment Link debitando o pagador, creditando o comerciante,
// marcando o link como PAID e registando VOUCHER_REDEEM_MERCHANT com purpose = title.
func (s *TopupService) PayPaymentLink(ctx context.Context, slug, payerWalletID, idempKey string) (*PaymentLink, int64, error) {
	slug = strings.TrimSpace(slug)
	payerWalletID = strings.TrimSpace(payerWalletID)
	idempKey = strings.TrimSpace(idempKey)

	if slug == "" {
		return nil, 0, errors.New("slug inválido")
	}
	if payerWalletID == "" {
		return nil, 0, errors.New("carteira do pagador é obrigatória")
	}
	if idempKey == "" {
		return nil, 0, errors.New("cabeçalho X-Idempotency-Key é obrigatório para pagar link")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback(ctx)

	var link PaymentLink
	err = tx.QueryRow(ctx, `
		SELECT id, slug, merchant_wallet_id, title, COALESCE(description, ''),
		       amount_cents, status, expires_at, created_at, paid_at
		FROM payment_links
		WHERE slug = $1
		FOR UPDATE NOWAIT
	`, slug).Scan(
		&link.ID, &link.Slug, &link.MerchantWalletID, &link.Title, &link.Description,
		&link.AmountCents, &link.Status, &link.ExpiresAt, &link.CreatedAt, &link.PaidAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, 0, errors.New("link de pagamento não encontrado")
		}
		return nil, 0, fmt.Errorf("falha ao bloquear link de pagamento: %w", err)
	}

	if link.Status != "ACTIVE" {
		return nil, 0, fmt.Errorf("este link de pagamento já não está ativo (estado: %s)", link.Status)
	}
	if time.Now().After(link.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE payment_links SET status = 'EXPIRED' WHERE id = $1", link.ID)
		_ = tx.Commit(ctx)
		return nil, 0, errors.New("este link de pagamento expirou")
	}
	if payerWalletID == link.MerchantWalletID {
		return nil, 0, errors.New("não pode pagar o seu próprio link de pagamento")
	}

	// Bloquear carteiras em ordem determinística para evitar deadlocks
	firstID, secondID := payerWalletID, link.MerchantWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var balFirst, balSecond int64
	if err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", firstID).Scan(&balFirst); err != nil {
		return nil, 0, fmt.Errorf("falha ao bloquear carteira: %w", err)
	}
	if err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", secondID).Scan(&balSecond); err != nil {
		return nil, 0, fmt.Errorf("falha ao bloquear carteira: %w", err)
	}

	payerBal := balFirst
	if payerWalletID == secondID {
		payerBal = balSecond
	}
	if payerBal < link.AmountCents {
		return nil, 0, errors.New("saldo insuficiente na carteira para pagar este link")
	}

	newPayerBal := payerBal - link.AmountCents
	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", link.AmountCents, payerWalletID); err != nil {
		return nil, 0, fmt.Errorf("falha ao debitar carteira do pagador: %w", err)
	}
	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", link.AmountCents, link.MerchantWalletID); err != nil {
		return nil, 0, fmt.Errorf("falha ao creditar carteira do comerciante: %w", err)
	}

	now := time.Now()
	if _, err = tx.Exec(ctx, "UPDATE payment_links SET status = 'PAID', paid_at = $1 WHERE id = $2", now, link.ID); err != nil {
		return nil, 0, err
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'VOUCHER_REDEEM_MERCHANT', $2, $3, $4, 0, 'PAYMENT_LINK', $5, $6)
	`, idempKey, payerWalletID, link.MerchantWalletID, link.AmountCents, link.Slug, link.Title)
	if err != nil {
		return nil, 0, fmt.Errorf("falha ao registar pagamento no livro-razão (verifique X-Idempotency-Key): %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, 0, err
	}

	link.Status = "PAID"
	link.PaidAt = &now
	return &link, newPayerBal, nil
}

// CreateMakerCheckerRequest cria um pedido de aprovação dupla (4-olhos) pendente de decisão.
func (s *TopupService) CreateMakerCheckerRequest(ctx context.Context, actionType, reason, makerUserID string, payload json.RawMessage) (*MakerCheckerRequest, error) {
	actionType = strings.ToUpper(strings.TrimSpace(actionType))
	reason = strings.TrimSpace(reason)
	makerUserID = strings.TrimSpace(makerUserID)

	if actionType == "" {
		return nil, errors.New("action_type é obrigatório")
	}
	if reason == "" {
		return nil, errors.New("justificação (reason) é obrigatória")
	}
	if makerUserID == "" {
		return nil, errors.New("identificador do criador (maker) é obrigatório")
	}
	if len(payload) == 0 {
		payload = json.RawMessage(`{}`)
	}

	var req MakerCheckerRequest
	err := s.pool.QueryRow(ctx, `
		INSERT INTO maker_checker_requests (
			action_type, payload, reason, maker_user_id, status
		) VALUES ($1, $2::jsonb, $3, $4, 'PENDING')
		RETURNING id, action_type, reason, maker_user_id, status, COALESCE(checker_note, ''),
		          checker_user_id, payload, created_at, decided_at
	`, actionType, string(payload), reason, makerUserID).Scan(
		&req.ID, &req.ActionType, &req.Reason, &req.MakerUserID, &req.Status,
		&req.CheckerNote, &req.CheckerUserID, &req.Payload, &req.CreatedAt, &req.DecidedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar pedido maker-checker: %w", err)
	}

	return &req, nil
}

// ListMakerCheckerRequests lista os pedidos maker-checker ordenados do mais recente para o mais antigo.
func (s *TopupService) ListMakerCheckerRequests(ctx context.Context, status string, limit int) ([]MakerCheckerRequest, error) {
	status = strings.ToUpper(strings.TrimSpace(status))
	if limit <= 0 || limit > 200 {
		limit = 50
	}

	var rows pgx.Rows
	var err error
	if status != "" {
		rows, err = s.pool.Query(ctx, `
			SELECT id, action_type, reason, maker_user_id, status, COALESCE(checker_note, ''),
			       checker_user_id, payload, created_at, decided_at
			FROM maker_checker_requests
			WHERE status = $1
			ORDER BY created_at DESC
			LIMIT $2
		`, status, limit)
	} else {
		rows, err = s.pool.Query(ctx, `
			SELECT id, action_type, reason, maker_user_id, status, COALESCE(checker_note, ''),
			       checker_user_id, payload, created_at, decided_at
			FROM maker_checker_requests
			ORDER BY created_at DESC
			LIMIT $1
		`, limit)
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao listar pedidos maker-checker: %w", err)
	}
	defer rows.Close()

	list := make([]MakerCheckerRequest, 0)
	for rows.Next() {
		var r MakerCheckerRequest
		if err := rows.Scan(
			&r.ID, &r.ActionType, &r.Reason, &r.MakerUserID, &r.Status,
			&r.CheckerNote, &r.CheckerUserID, &r.Payload, &r.CreatedAt, &r.DecidedAt,
		); err != nil {
			return nil, fmt.Errorf("falha ao ler pedido maker-checker: %w", err)
		}
		list = append(list, r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return list, nil
}

// DecideMakerCheckerRequest aprova ou rejeita um pedido pendente aplicando a regra estrita de 4 olhos:
// o utilizador checker NUNCA pode ser o mesmo utilizador maker que criou o pedido.
func (s *TopupService) DecideMakerCheckerRequest(ctx context.Context, reqID, checkerUserID, decision, note string) (*MakerCheckerRequest, error) {
	reqID = strings.TrimSpace(reqID)
	checkerUserID = strings.TrimSpace(checkerUserID)
	decision = strings.ToUpper(strings.TrimSpace(decision))
	note = strings.TrimSpace(note)

	if reqID == "" {
		return nil, errors.New("ID do pedido é obrigatório")
	}
	if checkerUserID == "" {
		return nil, errors.New("identificador do aprovador (checker) é obrigatório")
	}
	switch decision {
	case "APPROVE", "APPROVED":
		decision = "APPROVED"
	case "REJECT", "REJECTED":
		decision = "REJECTED"
	default:
		return nil, fmt.Errorf("decisão inválida: %s (use APPROVED ou REJECTED)", decision)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var req MakerCheckerRequest
	err = tx.QueryRow(ctx, `
		SELECT id, action_type, reason, maker_user_id, status, COALESCE(checker_note, ''),
		       checker_user_id, payload, created_at, decided_at
		FROM maker_checker_requests
		WHERE id = $1
		FOR UPDATE NOWAIT
	`, reqID).Scan(
		&req.ID, &req.ActionType, &req.Reason, &req.MakerUserID, &req.Status,
		&req.CheckerNote, &req.CheckerUserID, &req.Payload, &req.CreatedAt, &req.DecidedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("pedido maker-checker não encontrado")
		}
		return nil, fmt.Errorf("falha ao bloquear pedido maker-checker: %w", err)
	}

	if req.Status != "PENDING" {
		return nil, fmt.Errorf("pedido já foi decidido anteriormente (estado: %s)", req.Status)
	}
	if checkerUserID == req.MakerUserID {
		return nil, errors.New("violação da regra Maker-Checker (4 olhos): o aprovador não pode ser o mesmo utilizador que criou o pedido")
	}

	now := time.Now()
	_, err = tx.Exec(ctx, `
		UPDATE maker_checker_requests
		SET status = $1, checker_user_id = $2, checker_note = $3, decided_at = $4
		WHERE id = $5
	`, decision, checkerUserID, note, now, req.ID)
	if err != nil {
		return nil, fmt.Errorf("falha ao atualizar decisão maker-checker: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	req.Status = decision
	req.CheckerUserID = &checkerUserID
	req.CheckerNote = note
	req.DecidedAt = &now
	return &req, nil
}
