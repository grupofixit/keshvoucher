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

	"github.com/jackc/pgx/v5"
)

type VirtualCard struct {
	ID             string    `json:"id"`
	UserID         string    `json:"user_id"`
	WalletID       string    `json:"wallet_id"`
	CardNumber     string    `json:"card_number"`
	FormattedNum   string    `json:"formatted_number"`
	BarcodeValue   string    `json:"barcode_value"`
	CardholderName string    `json:"cardholder_name"`
	NFCTag         string    `json:"nfc_tag"`
	Status         string    `json:"status"` // ACTIVE | FROZEN | BLOCKED
	CreatedAt      time.Time `json:"created_at"`
}

type CardPaymentRequest struct {
	ID               string     `json:"id"`
	CardID           string     `json:"card_id"`
	PayerWalletID    string     `json:"payer_wallet_id"`
	MerchantWalletID string     `json:"merchant_wallet_id"`
	MerchantName     string     `json:"merchant_name"`
	AmountCents      int64      `json:"amount_cents"`
	Purpose          string     `json:"purpose"`
	Status           string     `json:"status"` // PENDING | APPROVED | DECLINED | EXPIRED
	ResolvedAt       *time.Time `json:"resolved_at,omitempty"`
	ExpiresAt        time.Time  `json:"expires_at"`
	CreatedAt        time.Time  `json:"created_at"`
}

func formatCardNumber(num string) string {
	clean := strings.ReplaceAll(num, " ", "")
	if len(clean) != 16 {
		return num
	}
	return clean[0:4] + " " + clean[4:8] + " " + clean[8:12] + " " + clean[12:16]
}

func generateCardNumberLuhn() string {
	digits := make([]int, 16)
	digits[0], digits[1], digits[2], digits[3] = 5, 0, 7, 7 // Prefixo exclusivo KeshVoucher
	for i := 4; i < 15; i++ {
		n, _ := rand.Int(rand.Reader, big.NewInt(10))
		digits[i] = int(n.Int64())
	}
	// Luhn check digit
	sum := 0
	for i := 14; i >= 0; i-- {
		d := digits[i]
		if (14-i)%2 == 0 {
			d *= 2
			if d > 9 {
				d -= 9
			}
		}
		sum += d
	}
	digits[15] = (10 - (sum % 10)) % 10
	var b strings.Builder
	for _, d := range digits {
		b.WriteByte(byte('0' + d))
	}
	return b.String()
}

// GetUserVirtualCard devolve o cartão virtual do utilizador sem criar automaticamente.
func (s *TopupService) GetUserVirtualCard(ctx context.Context, userID string) (*VirtualCard, error) {
	var c VirtualCard
	err := s.pool.QueryRow(ctx, `
		SELECT id, user_id, wallet_id, card_number, barcode_value, cardholder_name, nfc_tag, status, created_at
		FROM virtual_cards
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 1
	`, userID).Scan(&c.ID, &c.UserID, &c.WalletID, &c.CardNumber, &c.BarcodeValue, &c.CardholderName, &c.NFCTag, &c.Status, &c.CreatedAt)
	if err != nil {
		return nil, nil
	}
	c.FormattedNum = formatCardNumber(c.CardNumber)
	return &c, nil
}

// CheckCardKYCEligibility verifica se o utilizador completou o KYC obrigatório para pedir um cartão virtual.
func (s *TopupService) CheckCardKYCEligibility(ctx context.Context, userID string) (bool, []string, error) {
	var fullName, biNumber, birthDate, role, badge string
	err := s.pool.QueryRow(ctx, `
		SELECT COALESCE(full_name, ''), COALESCE(bi_number, ''), COALESCE(birth_date, ''),
		       COALESCE(role, 'CONSUMER'), COALESCE(verification_badge, 'NONE')
		FROM users
		WHERE id = $1
	`, userID).Scan(&fullName, &biNumber, &birthDate, &role, &badge)
	if err != nil {
		return false, nil, errors.New("utilizador não encontrado")
	}

	if role == "SUPER_ADMIN" || (badge != "" && badge != "NONE") {
		return true, []string{}, nil
	}

	var missing []string
	if strings.TrimSpace(fullName) == "" {
		missing = append(missing, "Nome Completo")
	}
	if strings.TrimSpace(biNumber) == "" {
		missing = append(missing, "BI / Documento de Identificação")
	}
	if strings.TrimSpace(birthDate) == "" {
		missing = append(missing, "Data de Nascimento")
	}
	return len(missing) == 0, missing, nil
}

// RequestVirtualCard emite um cartão virtual apenas após validação do KYC completo.
func (s *TopupService) RequestVirtualCard(ctx context.Context, userID, walletID, fullName string) (*VirtualCard, error) {
	existing, _ := s.GetUserVirtualCard(ctx, userID)
	if existing != nil {
		return existing, nil
	}

	ok, missing, err := s.CheckCardKYCEligibility(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("KYC incompleto: preencha %s no seu Perfil antes de pedir um cartão virtual", strings.Join(missing, ", "))
	}

	card, err := s.GetOrCreateVirtualCard(ctx, userID, walletID, fullName)
	if err != nil {
		return nil, err
	}
	s.CreateNotification(
		ctx,
		userID,
		"Cartão Virtual emitido",
		fmt.Sprintf("O teu Cartão Virtual Kesh (%s) foi ativado com sucesso.", card.BarcodeValue),
		"CARD",
	)
	return card, nil
}

// GetOrCreateVirtualCard devolve o cartão virtual exclusivo do utilizador, criando-o se ainda não existir.
func (s *TopupService) GetOrCreateVirtualCard(ctx context.Context, userID, walletID, fullName string) (*VirtualCard, error) {
	var c VirtualCard
	err := s.pool.QueryRow(ctx, `
		SELECT id, user_id, wallet_id, card_number, barcode_value, cardholder_name, nfc_tag, status, created_at
		FROM virtual_cards
		WHERE user_id = $1
	`, userID).Scan(&c.ID, &c.UserID, &c.WalletID, &c.CardNumber, &c.BarcodeValue, &c.CardholderName, &c.NFCTag, &c.Status, &c.CreatedAt)
	if err == nil {
		c.FormattedNum = formatCardNumber(c.CardNumber)
		return &c, nil
	}

	if fullName == "" {
		fullName = "Utilizador Kesh"
	}

	for attempt := 0; attempt < 5; attempt++ {
		cardNum := generateCardNumberLuhn()
		randBar, _ := rand.Int(rand.Reader, big.NewInt(90000000))
		barVal := fmt.Sprintf("KVC-%08d", randBar.Int64()+10000000)
		nfcTag := fmt.Sprintf("KESH_CARD:%s", cardNum)

		err = s.pool.QueryRow(ctx, `
			INSERT INTO virtual_cards (user_id, wallet_id, card_number, barcode_value, cardholder_name, nfc_tag, status)
			VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
			RETURNING id, user_id, wallet_id, card_number, barcode_value, cardholder_name, nfc_tag, status, created_at
		`, userID, walletID, cardNum, barVal, fullName, nfcTag).Scan(
			&c.ID, &c.UserID, &c.WalletID, &c.CardNumber, &c.BarcodeValue, &c.CardholderName, &c.NFCTag, &c.Status, &c.CreatedAt,
		)
		if err == nil {
			c.FormattedNum = formatCardNumber(c.CardNumber)
			return &c, nil
		}
	}
	return nil, fmt.Errorf("falha ao emitir cartão virtual: %w", err)
}

// ToggleVirtualCardFreeze congela ou descongela o cartão virtual do utilizador.
func (s *TopupService) ToggleVirtualCardFreeze(ctx context.Context, userID string) (*VirtualCard, error) {
	var c VirtualCard
	err := s.pool.QueryRow(ctx, `
		UPDATE virtual_cards
		SET status = CASE WHEN status = 'ACTIVE' THEN 'FROZEN' ELSE 'ACTIVE' END,
		    updated_at = NOW()
		WHERE user_id = $1 AND status IN ('ACTIVE', 'FROZEN')
		RETURNING id, user_id, wallet_id, card_number, barcode_value, cardholder_name, nfc_tag, status, created_at
	`, userID).Scan(&c.ID, &c.UserID, &c.WalletID, &c.CardNumber, &c.BarcodeValue, &c.CardholderName, &c.NFCTag, &c.Status, &c.CreatedAt)
	if err != nil {
		return nil, errors.New("cartão virtual não encontrado ou bloqueado")
	}
	c.FormattedNum = formatCardNumber(c.CardNumber)
	return &c, nil
}

// CreateCardPaymentRequest é chamado pelo Agente/Loja após scan de código de barras/NFC ou digitação do código do cartão.
// Cria um pedido PENDING (expira em 5 min) para o cliente aprovar no app (fluxo estilo Capitec).
func (s *TopupService) CreateCardPaymentRequest(ctx context.Context, merchantWalletID, merchantName, cardIdentifier, purpose string, amountCents int64) (*CardPaymentRequest, error) {
	if amountCents <= 0 {
		return nil, errors.New("o montante deve ser superior a zero")
	}
	clean := strings.TrimSpace(cardIdentifier)
	clean = strings.TrimPrefix(strings.ToUpper(clean), "KESH_CARD:")
	cleanNoSpace := strings.ReplaceAll(strings.ReplaceAll(clean, " ", ""), "-", "")
	if clean == "" {
		return nil, errors.New("informe o número do cartão, código de barras ou tag NFC")
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Pagamento presencial com Cartão Virtual Kesh"
	}
	if merchantName == "" {
		_ = s.pool.QueryRow(ctx, "SELECT owner_name FROM wallets WHERE id = $1", merchantWalletID).Scan(&merchantName)
		if merchantName == "" {
			merchantName = "Loja / Agente Kesh"
		}
	}

	barcodeCandidate := strings.ToUpper(clean)
	if len(cleanNoSpace) == 8 && isAllDigits(cleanNoSpace) {
		barcodeCandidate = "KVC-" + cleanNoSpace
	}

	var cardID, payerWalletID, cardStatus string
	err := s.pool.QueryRow(ctx, `
		SELECT id, wallet_id, status
		FROM virtual_cards
		WHERE card_number = $1 OR UPPER(barcode_value) = $2 OR UPPER(nfc_tag) = $3
		LIMIT 1
	`, cleanNoSpace, barcodeCandidate, "KESH_CARD:"+cleanNoSpace).Scan(&cardID, &payerWalletID, &cardStatus)
	if err != nil {
		return nil, errors.New("cartão virtual KeshVoucher não encontrado")
	}
	if cardStatus != "ACTIVE" {
		return nil, fmt.Errorf("este cartão está temporariamente %s e não pode receber cobranças", cardStatus)
	}
	if payerWalletID == merchantWalletID {
		return nil, errors.New("não pode cobrar o seu próprio cartão virtual")
	}

	expiresAt := time.Now().Add(5 * time.Minute)
	var req CardPaymentRequest
	err = s.pool.QueryRow(ctx, `
		INSERT INTO card_payment_requests (card_id, payer_wallet_id, merchant_wallet_id, merchant_name, amount_cents, purpose, status, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)
		RETURNING id, card_id, payer_wallet_id, merchant_wallet_id, merchant_name, amount_cents, purpose, status, expires_at, created_at
	`, cardID, payerWalletID, merchantWalletID, merchantName, amountCents, purpose, expiresAt).Scan(
		&req.ID, &req.CardID, &req.PayerWalletID, &req.MerchantWalletID, &req.MerchantName,
		&req.AmountCents, &req.Purpose, &req.Status, &req.ExpiresAt, &req.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("falha ao enviar pedido de aprovação: %w", err)
	}
	return &req, nil
}

// ListPendingApprovalsForWallet devolve pedidos PENDING para o utilizador aprovar (estilo push Capitec).
func (s *TopupService) ListPendingApprovalsForWallet(ctx context.Context, payerWalletID string) ([]CardPaymentRequest, error) {
	_, _ = s.pool.Exec(ctx, "UPDATE card_payment_requests SET status = 'EXPIRED' WHERE payer_wallet_id = $1 AND status = 'PENDING' AND expires_at <= NOW()", payerWalletID)

	rows, err := s.pool.Query(ctx, `
		SELECT id, card_id, payer_wallet_id, merchant_wallet_id, merchant_name, amount_cents, purpose, status, resolved_at, expires_at, created_at
		FROM card_payment_requests
		WHERE payer_wallet_id = $1 AND status = 'PENDING' AND expires_at > NOW()
		ORDER BY created_at DESC
		LIMIT 10
	`, payerWalletID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []CardPaymentRequest{}
	for rows.Next() {
		var r CardPaymentRequest
		if err := rows.Scan(
			&r.ID, &r.CardID, &r.PayerWalletID, &r.MerchantWalletID, &r.MerchantName,
			&r.AmountCents, &r.Purpose, &r.Status, &r.ResolvedAt, &r.ExpiresAt, &r.CreatedAt,
		); err == nil {
			list = append(list, r)
		}
	}
	return list, nil
}

// ListMerchantCardRequests mostra o estado em tempo real dos pedidos enviados pelo agente/loja.
func (s *TopupService) ListMerchantCardRequests(ctx context.Context, merchantWalletID string, limit int) ([]CardPaymentRequest, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, card_id, payer_wallet_id, merchant_wallet_id, merchant_name, amount_cents, purpose, status, resolved_at, expires_at, created_at
		FROM card_payment_requests
		WHERE merchant_wallet_id = $1
		ORDER BY created_at DESC
		LIMIT $2
	`, merchantWalletID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []CardPaymentRequest{}
	for rows.Next() {
		var r CardPaymentRequest
		if err := rows.Scan(
			&r.ID, &r.CardID, &r.PayerWalletID, &r.MerchantWalletID, &r.MerchantName,
			&r.AmountCents, &r.Purpose, &r.Status, &r.ResolvedAt, &r.ExpiresAt, &r.CreatedAt,
		); err == nil {
			list = append(list, r)
		}
	}
	return list, nil
}

// DecideCardPaymentRequest permite ao titular do cartão aprovar ou recusar o pedido de pagamento (estilo Capitec).
func (s *TopupService) DecideCardPaymentRequest(ctx context.Context, requestID, payerWalletID, decision string) (*CardPaymentRequest, int64, error) {
	decision = strings.ToUpper(strings.TrimSpace(decision))
	if decision != "APPROVED" && decision != "DECLINED" {
		return nil, 0, errors.New("decisão inválida (use APPROVED ou DECLINED)")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback(ctx)

	var req CardPaymentRequest
	err = tx.QueryRow(ctx, `
		SELECT id, card_id, payer_wallet_id, merchant_wallet_id, merchant_name, amount_cents, purpose, status, expires_at, created_at
		FROM card_payment_requests
		WHERE id = $1 AND payer_wallet_id = $2
		FOR UPDATE NOWAIT
	`, requestID, payerWalletID).Scan(
		&req.ID, &req.CardID, &req.PayerWalletID, &req.MerchantWalletID, &req.MerchantName,
		&req.AmountCents, &req.Purpose, &req.Status, &req.ExpiresAt, &req.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, 0, errors.New("pedido de pagamento não encontrado")
		}
		return nil, 0, err
	}
	if req.Status != "PENDING" {
		return nil, 0, fmt.Errorf("este pedido já foi resolvido (estado: %s)", req.Status)
	}
	if time.Now().After(req.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE card_payment_requests SET status = 'EXPIRED' WHERE id = $1", req.ID)
		_ = tx.Commit(ctx)
		return nil, 0, errors.New("este pedido de aprovação expirou")
	}

	now := time.Now()
	if decision == "DECLINED" {
		_, err = tx.Exec(ctx, "UPDATE card_payment_requests SET status = 'DECLINED', resolved_at = $1 WHERE id = $2", now, req.ID)
		if err != nil {
			return nil, 0, err
		}
		var bal int64
		_ = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1", payerWalletID).Scan(&bal)
		if err := tx.Commit(ctx); err != nil {
			return nil, 0, err
		}
		req.Status = "DECLINED"
		req.ResolvedAt = &now
		return &req, bal, nil
	}

	// Lock determinístico de UUIDs para evitar deadlocks
	firstID, secondID := req.PayerWalletID, req.MerchantWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, 0, err
	}
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
		return nil, 0, err
	}
	payerBal := bal1
	if firstID != req.PayerWalletID {
		payerBal = bal2
	}
	if payerBal < req.AmountCents {
		return nil, 0, errors.New("saldo insuficiente na carteira para aprovar este pagamento")
	}

	newPayerBal := payerBal - req.AmountCents
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", req.AmountCents, req.PayerWalletID); err != nil {
		return nil, 0, err
	}
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", req.AmountCents, req.MerchantWalletID); err != nil {
		return nil, 0, err
	}
	if _, err := tx.Exec(ctx, "UPDATE card_payment_requests SET status = 'APPROVED', resolved_at = $1 WHERE id = $2", now, req.ID); err != nil {
		return nil, 0, err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'CARD_PAYMENT_APPROVED', $2, $3, $4, 0, 'INTERNAL', $5, $6)
	`, "card_req_"+req.ID, req.PayerWalletID, req.MerchantWalletID, req.AmountCents, "CARD_"+req.ID[:8], req.Purpose); err != nil {
		return nil, 0, fmt.Errorf("falha ao registar pagamento por cartão no ledger: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, 0, err
	}
	req.Status = "APPROVED"
	req.ResolvedAt = &now
	return &req, newPayerBal, nil
}
