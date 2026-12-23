// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package depositcode

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/grupofixit/keshvoucher/internal/webhooks"
)

type DepositCode struct {
	ID                string     `json:"id"`
	Code              string     `json:"code"` // Formato 123456 (exibição 123 456)
	FormattedCode     string     `json:"formatted_code"`
	MerchantName      string     `json:"merchant_name"`
	CustomerReference string     `json:"customer_reference"`
	CustomerPhone     string     `json:"customer_phone"`
	AmountCents       int64      `json:"amount_cents"` // Se 0, o agente define no balcão
	Status            string     `json:"status"`       // PENDING, FULFILLED, EXPIRED, CANCELLED
	ExpiresAt         time.Time  `json:"expires_at"`
	FulfilledAt       *time.Time `json:"fulfilled_at,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
}

type CreateCodeParams struct {
	CredentialID      string
	MerchantName      string
	CustomerReference string
	CustomerPhone     string
	AmountCents       int64
	ExpiresMinutes    int
}

type FulfillCodeParams struct {
	Code           string
	AgentWalletID  string
	AmountCents    int64
	IdempotencyKey string
}

type FulfillResult struct {
	Code              string    `json:"code"`
	MerchantName      string    `json:"merchant_name"`
	CustomerReference string    `json:"customer_reference"`
	CustomerPhone     string    `json:"customer_phone"`
	AmountCents       int64     `json:"amount_cents"`
	AgentWalletID     string    `json:"agent_wallet_id"`
	TransactionID     string    `json:"transaction_id"`
	FulfilledAt       time.Time `json:"fulfilled_at"`
}

type DepositCodeService struct {
	pool        *pgxpool.Pool
	webhookDisp *webhooks.WebhookDispatcher
}

func NewDepositCodeService(pool *pgxpool.Pool, wd *webhooks.WebhookDispatcher) *DepositCodeService {
	return &DepositCodeService{
		pool:        pool,
		webhookDisp: wd,
	}
}

// CreateDepositCode gera um código numérico de 6 dígitos válido por 1 hora
func (s *DepositCodeService) CreateDepositCode(ctx context.Context, p CreateCodeParams) (*DepositCode, error) {
	if p.CustomerReference == "" {
		return nil, errors.New("customer_reference é obrigatório")
	}
	if p.MerchantName == "" {
		p.MerchantName = "Parceiro KeshVoucher"
	}

	expMin := p.ExpiresMinutes
	if expMin <= 0 {
		expMin = 60 // 1 hora
	}
	expiresAt := time.Now().Add(time.Duration(expMin) * time.Minute)

	// Gerar código único de 6 dígitos numéricos (100000 a 999999)
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		return nil, err
	}
	rawCode := fmt.Sprintf("%06d", n.Int64()+100000)
	formatted := fmt.Sprintf("%s %s", rawCode[0:3], rawCode[3:6])

	var id string
	var createdAt time.Time
	query := `
		INSERT INTO deposit_codes (
			code, credential_id, merchant_name, customer_reference, customer_phone, amount_cents, status, expires_at
		) VALUES ($1, NULLIF($2, '')::UUID, $3, $4, $5, $6, 'PENDING', $7)
		RETURNING id, created_at
	`
	err = s.pool.QueryRow(ctx, query, rawCode, p.CredentialID, p.MerchantName, p.CustomerReference, p.CustomerPhone, p.AmountCents, expiresAt).Scan(&id, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar código de depósito: %w", err)
	}

	return &DepositCode{
		ID:                id,
		Code:              rawCode,
		FormattedCode:     formatted,
		MerchantName:      p.MerchantName,
		CustomerReference: p.CustomerReference,
		CustomerPhone:     p.CustomerPhone,
		AmountCents:       p.AmountCents,
		Status:            "PENDING",
		ExpiresAt:         expiresAt,
		CreatedAt:         createdAt,
	}, nil
}

// GetDepositCode consulta o código de 6 dígitos para o terminal do agente
func (s *DepositCodeService) GetDepositCode(ctx context.Context, codeInput string) (*DepositCode, error) {
	clean := strings.ReplaceAll(codeInput, " ", "")
	clean = strings.ReplaceAll(clean, "-", "")

	var d DepositCode
	var phone, ref *string
	var fulfilledAt *time.Time
	query := `
		SELECT id, code, merchant_name, customer_reference, COALESCE(customer_phone, ''), amount_cents, status, expires_at, fulfilled_at, created_at
		FROM deposit_codes
		WHERE code = $1
	`
	err := s.pool.QueryRow(ctx, query, clean).Scan(
		&d.ID, &d.Code, &d.MerchantName, &d.CustomerReference, &d.CustomerPhone,
		&d.AmountCents, &d.Status, &d.ExpiresAt, &fulfilledAt, &d.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("código de depósito não encontrado ou expirado")
		}
		return nil, err
	}

	if d.Status == "PENDING" && time.Now().After(d.ExpiresAt) {
		_, _ = s.pool.Exec(ctx, "UPDATE deposit_codes SET status = 'EXPIRED' WHERE id = $1", d.ID)
		d.Status = "EXPIRED"
		return nil, errors.New("este código temporário expirou (validade de 1 hora excedida)")
	}

	d.FormattedCode = fmt.Sprintf("%s %s", d.Code[0:3], d.Code[3:6])
	d.FulfilledAt = fulfilledAt
	_ = phone
	_ = ref
	return &d, nil
}

// FulfillDepositCode processa o carregamento pelo agente
func (s *DepositCodeService) FulfillDepositCode(ctx context.Context, p FulfillCodeParams) (*FulfillResult, error) {
	clean := strings.ReplaceAll(p.Code, " ", "")
	clean = strings.ReplaceAll(clean, "-", "")

	if p.AmountCents <= 0 {
		return nil, errors.New("o montante deve ser superior a zero")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// 1. Bloquear o código de depósito
	var dep DepositCode
	var credID *string
	err = tx.QueryRow(ctx, `
		SELECT id, code, credential_id, merchant_name, customer_reference, COALESCE(customer_phone, ''), amount_cents, status, expires_at
		FROM deposit_codes
		WHERE code = $1
		FOR UPDATE
	`, clean).Scan(
		&dep.ID, &dep.Code, &credID, &dep.MerchantName, &dep.CustomerReference, &dep.CustomerPhone,
		&dep.AmountCents, &dep.Status, &dep.ExpiresAt,
	)
	if err != nil {
		return nil, errors.New("código de depósito não encontrado")
	}

	if dep.Status != "PENDING" {
		return nil, fmt.Errorf("código já utilizado ou com estado: %s", dep.Status)
	}

	if time.Now().After(dep.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE deposit_codes SET status = 'EXPIRED' WHERE id = $1", dep.ID)
		_ = tx.Commit(ctx)
		return nil, errors.New("o código expirou")
	}

	finalAmount := p.AmountCents
	if dep.AmountCents > 0 {
		finalAmount = dep.AmountCents
	}

	// 2. Bloquear e debitar o float do agente
	var agentBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", p.AgentWalletID).Scan(&agentBalance)
	if err != nil {
		return nil, fmt.Errorf("carteira do agente não encontrada")
	}

	if agentBalance < finalAmount {
		return nil, fmt.Errorf("saldo de float insuficiente no terminal (Saldo: %d MT, Necessário: %d MT)", agentBalance/100, finalAmount/100)
	}

	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", finalAmount, p.AgentWalletID)
	if err != nil {
		return nil, err
	}

	// 3. Atualizar código para FULFILLED
	now := time.Now()
	_, err = tx.Exec(ctx, `
		UPDATE deposit_codes
		SET status = 'FULFILLED', amount_cents = $1, fulfilled_by_wallet_id = $2, fulfilled_at = $3
		WHERE id = $4
	`, finalAmount, p.AgentWalletID, now, dep.ID)
	if err != nil {
		return nil, err
	}

	// 4. Creditar custódia central SYSTEM_ESCROW e registar no Livro-Razão (partidas dobradas)
	var txID string
	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID)
	if err != nil || escrowID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowID != p.AgentWalletID {
		_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", finalAmount, escrowID)
		if err != nil {
			return nil, fmt.Errorf("falha ao creditar custódia central: %w", err)
		}
	}

	idemp := p.IdempotencyKey
	if idemp == "" {
		idemp = fmt.Sprintf("depcode_%s_%d", dep.ID, now.UnixNano())
	}

	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, amount_cents, external_provider, external_reference
		) VALUES ($1, 'VOUCHER_TO_MOBILE_MONEY', $2, $3, $4, 'INTERNAL', $5)
		RETURNING id
	`, idemp, p.AgentWalletID, escrowID, finalAmount, fmt.Sprintf("CODE_%s_%s", dep.Code, dep.CustomerReference)).Scan(&txID)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	// Notificar o comerciante apenas quando houver UUID de credencial válido
	if credID != nil && *credID != "" {
		s.webhookDisp.QueueAndSend(ctx, *credID, "deposit.fulfilled", map[string]interface{}{
			"code":               dep.Code,
			"merchant_name":      dep.MerchantName,
			"customer_reference": dep.CustomerReference,
			"customer_phone":     dep.CustomerPhone,
			"amount_cents":       finalAmount,
			"transaction_id":     txID,
		})
	}

	return &FulfillResult{
		Code:              dep.Code,
		MerchantName:      dep.MerchantName,
		CustomerReference: dep.CustomerReference,
		CustomerPhone:     dep.CustomerPhone,
		AmountCents:       finalAmount,
		AgentWalletID:     p.AgentWalletID,
		TransactionID:     txID,
		FulfilledAt:       now,
	}, nil
}

