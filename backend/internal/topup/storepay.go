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

type StorePaymentToken struct {
	ID                  string     `json:"id"`
	TokenCode           string     `json:"token_code"`
	FormattedCode       string     `json:"formatted_code"`
	QRPayload           string     `json:"qr_payload"`
	PayerWalletID       *string    `json:"payer_wallet_id,omitempty"`
	MerchantWalletID    *string    `json:"merchant_wallet_id,omitempty"`
	MerchantName        string     `json:"merchant_name,omitempty"`
	AmountCents         int64      `json:"amount_cents"`
	FeeCents            int64      `json:"fee_cents"`
	NetCreditedCents    int64      `json:"net_credited_cents"`
	Purpose             string     `json:"purpose"`
	SourceType          string     `json:"source_type"`
	SourceVoucherSerial string     `json:"source_voucher_serial,omitempty"`
	Status              string     `json:"status"`
	ConsumedAt          *time.Time `json:"consumed_at,omitempty"`
	ExpiresAt           time.Time  `json:"expires_at"`
	CreatedAt           time.Time  `json:"created_at"`
}

type ConsumeTokenResult struct {
	Token                   *StorePaymentToken `json:"token"`
	NewMerchantBalanceCents int64              `json:"new_merchant_balance_cents"`
	TransactionID           string             `json:"transaction_id"`
}

type MerchantTopupResult struct {
	TransactionID       string    `json:"transaction_id"`
	RecipientName       string    `json:"recipient_name"`
	RecipientRole       string    `json:"recipient_role"`
	RecipientWalletType string    `json:"recipient_wallet_type"`
	RecipientPhone      string    `json:"recipient_phone"`
	AmountCents         int64     `json:"amount_cents"`
	Purpose             string    `json:"purpose"`
	NewSenderBalance    int64     `json:"new_sender_balance_cents"`
	NewRecipientBalance int64     `json:"new_recipient_balance_cents"`
	CreatedAt           time.Time `json:"created_at"`
}

func generateSixDigitToken() string {
	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	return fmt.Sprintf("%06d", n.Int64()+100000)
}

func formatSixDigit(code string) string {
	if len(code) == 6 {
		return code[:3] + " " + code[3:]
	}
	return code
}

// CreateStorePaymentTokenFromWallet reserva fundos da carteira do utilizador e cria um QR/Token minimalista de 6 dígitos
// para ser apresentado e consumido pelo vendedor/loja em tempo real.
func (s *TopupService) CreateStorePaymentTokenFromWallet(ctx context.Context, payerWalletID string, amountCents int64, purpose, idempotencyKey string) (*StorePaymentToken, error) {
	if amountCents <= 0 {
		return nil, errors.New("o valor do pagamento deve ser superior a zero")
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Pagamento de produtos/serviços em loja"
	}
	if strings.TrimSpace(idempotencyKey) == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID)
	if err != nil || escrowID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}

	var payerBal int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", payerWalletID).Scan(&payerBal)
	if err != nil {
		return nil, errors.New("carteira do pagador não encontrada")
	}
	if payerBal < amountCents {
		return nil, errors.New("saldo insuficiente na carteira para gerar token de pagamento")
	}

	// Debitar carteira do pagador e segurar no SYSTEM_ESCROW até a loja consumir
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", amountCents, payerWalletID)
	if err != nil {
		return nil, err
	}
	if escrowID != payerWalletID {
		_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", amountCents, escrowID)
		if err != nil {
			return nil, err
		}
	}

	// Gerar token único de 6 dígitos (com retry simples para evitar colisão)
	var tokenCode string
	var tok StorePaymentToken
	expiresAt := time.Now().Add(30 * time.Minute)
	for attempt := 0; attempt < 5; attempt++ {
		tokenCode = generateSixDigitToken()
		qrPayload := fmt.Sprintf("KESH:%s:%d", tokenCode, amountCents)
		err = tx.QueryRow(ctx, `
			INSERT INTO payment_tokens (
				token_code, qr_payload, payer_wallet_id, amount_cents, purpose, source_type, status, expires_at
			) VALUES ($1, $2, $3, $4, $5, 'WALLET', 'PENDING', $6)
			RETURNING id, token_code, qr_payload, payer_wallet_id, amount_cents, fee_cents, net_credited_cents,
			          purpose, source_type, status, expires_at, created_at
		`, tokenCode, qrPayload, payerWalletID, amountCents, purpose, expiresAt).Scan(
			&tok.ID, &tok.TokenCode, &tok.QRPayload, &tok.PayerWalletID, &tok.AmountCents,
			&tok.FeeCents, &tok.NetCreditedCents, &tok.Purpose, &tok.SourceType, &tok.Status,
			&tok.ExpiresAt, &tok.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao gerar token de pagamento: %w", err)
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'STORE_PAYMENT_TOKEN', $2, $3, $4, 0, 'INTERNAL', $5, $6)
	`, idempotencyKey, payerWalletID, escrowID, amountCents, "TOKEN_"+tok.TokenCode, purpose)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar reserva no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	tok.FormattedCode = formatSixDigit(tok.TokenCode)
	return &tok, nil
}

// CreateStorePaymentTokenFromVoucher regista um QR/Token minimalista logo após um voucher ter sido queimado/dividido em loja.
func (s *TopupService) CreateStorePaymentTokenFromVoucher(ctx context.Context, payerWalletID, sourceSerial string, amountCents int64, purpose string) (*StorePaymentToken, error) {
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Pagamento em loja com KeshPin"
	}
	expiresAt := time.Now().Add(30 * time.Minute)
	var tok StorePaymentToken
	var err error
	for attempt := 0; attempt < 5; attempt++ {
		tokenCode := generateSixDigitToken()
		qrPayload := fmt.Sprintf("KESH:%s:%d", tokenCode, amountCents)
		err = s.pool.QueryRow(ctx, `
			INSERT INTO payment_tokens (
				token_code, qr_payload, payer_wallet_id, amount_cents, purpose, source_type, source_voucher_serial, status, expires_at
			) VALUES ($1, $2, NULLIF($3,'')::UUID, $4, $5, 'VOUCHER', NULLIF($6,''), 'PENDING', $7)
			RETURNING id, token_code, qr_payload, payer_wallet_id, amount_cents, fee_cents, net_credited_cents,
			          purpose, source_type, COALESCE(source_voucher_serial,''), status, expires_at, created_at
		`, tokenCode, qrPayload, payerWalletID, amountCents, purpose, sourceSerial, expiresAt).Scan(
			&tok.ID, &tok.TokenCode, &tok.QRPayload, &tok.PayerWalletID, &tok.AmountCents,
			&tok.FeeCents, &tok.NetCreditedCents, &tok.Purpose, &tok.SourceType,
			&tok.SourceVoucherSerial, &tok.Status, &tok.ExpiresAt, &tok.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, err
	}
	tok.FormattedCode = formatSixDigit(tok.TokenCode)
	return &tok, nil
}

// GetStorePaymentToken consulta o estado em tempo real de um token/QR (para polling da tela minimalista do cliente).
func (s *TopupService) GetStorePaymentToken(ctx context.Context, rawCode string) (*StorePaymentToken, error) {
	clean := strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(rawCode), " ", ""), "-", "")
	if strings.HasPrefix(strings.ToUpper(clean), "KESH:") {
		parts := strings.Split(clean, ":")
		if len(parts) >= 2 {
			clean = parts[1]
		}
	}

	var tok StorePaymentToken
	err := s.pool.QueryRow(ctx, `
		SELECT p.id, p.token_code, p.qr_payload, p.payer_wallet_id, p.merchant_wallet_id,
		       COALESCE(w.owner_name, ''), p.amount_cents, p.fee_cents, p.net_credited_cents,
		       p.purpose, p.source_type, COALESCE(p.source_voucher_serial, ''), p.status,
		       p.consumed_at, p.expires_at, p.created_at
		FROM payment_tokens p
		LEFT JOIN wallets w ON w.id = p.merchant_wallet_id
		WHERE p.token_code = $1
	`, clean).Scan(
		&tok.ID, &tok.TokenCode, &tok.QRPayload, &tok.PayerWalletID, &tok.MerchantWalletID,
		&tok.MerchantName, &tok.AmountCents, &tok.FeeCents, &tok.NetCreditedCents,
		&tok.Purpose, &tok.SourceType, &tok.SourceVoucherSerial, &tok.Status,
		&tok.ConsumedAt, &tok.ExpiresAt, &tok.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("token de pagamento não encontrado")
		}
		return nil, err
	}

	if tok.Status == "PENDING" && time.Now().After(tok.ExpiresAt) {
		_, _ = s.pool.Exec(ctx, "UPDATE payment_tokens SET status = 'EXPIRED' WHERE id = $1", tok.ID)
		tok.Status = "EXPIRED"
	}

	tok.FormattedCode = formatSixDigit(tok.TokenCode)
	return &tok, nil
}

// ConsumeStorePaymentToken permite ao comerciante/loja consumir o token/QR e receber o saldo imediatamente.
func (s *TopupService) ConsumeStorePaymentToken(ctx context.Context, rawCode, merchantWalletID, idempotencyKey string) (*ConsumeTokenResult, error) {
	clean := strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(rawCode), " ", ""), "-", "")
	if strings.HasPrefix(strings.ToUpper(clean), "KESH:") {
		parts := strings.Split(clean, ":")
		if len(parts) >= 2 {
			clean = parts[1]
		}
	}
	if strings.TrimSpace(idempotencyKey) == "" {
		idempotencyKey = fmt.Sprintf("consume_%s_%d", clean, time.Now().UnixNano())
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var tok StorePaymentToken
	err = tx.QueryRow(ctx, `
		SELECT id, token_code, qr_payload, payer_wallet_id, amount_cents, purpose, source_type,
		       COALESCE(source_voucher_serial, ''), status, expires_at, created_at
		FROM payment_tokens
		WHERE token_code = $1
		FOR UPDATE
	`, clean).Scan(
		&tok.ID, &tok.TokenCode, &tok.QRPayload, &tok.PayerWalletID, &tok.AmountCents,
		&tok.Purpose, &tok.SourceType, &tok.SourceVoucherSerial, &tok.Status,
		&tok.ExpiresAt, &tok.CreatedAt,
	)
	if err != nil {
		return nil, errors.New("token de pagamento não encontrado")
	}
	if tok.Status != "PENDING" {
		return nil, fmt.Errorf("este token já não está disponível (estado: %s)", tok.Status)
	}
	if time.Now().After(tok.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE payment_tokens SET status = 'EXPIRED' WHERE id = $1", tok.ID)
		_ = tx.Commit(ctx)
		return nil, errors.New("este token de pagamento expirou")
	}

	var escrowID string
	var escrowBal int64
	err = tx.QueryRow(ctx, "SELECT id, balance_cents FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID, &escrowBal)
	if err != nil || escrowID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowBal < tok.AmountCents {
		return nil, errors.New("custódia central com saldo insuficiente para liquidar token")
	}

	var merchantBal int64
	var merchantName string
	err = tx.QueryRow(ctx, "SELECT balance_cents, owner_name FROM wallets WHERE id = $1 FOR UPDATE", merchantWalletID).Scan(&merchantBal, &merchantName)
	if err != nil {
		return nil, errors.New("carteira da loja/comerciante não encontrada")
	}

	// Taxa de 0% no consumo interno de loja (pode ser ajustada via FeeService se desejado)
	feeCents := int64(0)
	netCents := tok.AmountCents - feeCents
	newMerchantBal := merchantBal + netCents

	if escrowID != merchantWalletID {
		_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", tok.AmountCents, escrowID)
		if err != nil {
			return nil, err
		}
		_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newMerchantBal, merchantWalletID)
		if err != nil {
			return nil, err
		}
	}

	now := time.Now()
	_, err = tx.Exec(ctx, `
		UPDATE payment_tokens
		SET status = 'CONSUMED', merchant_wallet_id = $1, fee_cents = $2, net_credited_cents = $3, consumed_at = $4
		WHERE id = $5
	`, merchantWalletID, feeCents, netCents, now, tok.ID)
	if err != nil {
		return nil, err
	}

	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'VOUCHER_REDEEM_MERCHANT', $2, $3, $4, $5, 'INTERNAL', $6, $7)
		RETURNING id
	`, idempotencyKey, escrowID, merchantWalletID, netCents, feeCents, "TOKEN_"+tok.TokenCode, tok.Purpose).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar consumo no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	tok.Status = "CONSUMED"
	tok.MerchantWalletID = &merchantWalletID
	tok.MerchantName = merchantName
	tok.FeeCents = feeCents
	tok.NetCreditedCents = netCents
	tok.ConsumedAt = &now
	tok.FormattedCode = formatSixDigit(tok.TokenCode)

	return &ConsumeTokenResult{
		Token:                   &tok,
		NewMerchantBalanceCents: newMerchantBal,
		TransactionID:           txID,
	}, nil
}

// ListRecentMerchantTokens lista os pagamentos via QR/Token recebidos recentemente pela loja/comerciante.
func (s *TopupService) ListRecentMerchantTokens(ctx context.Context, merchantWalletID string, limit int) ([]StorePaymentToken, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, token_code, qr_payload, payer_wallet_id, merchant_wallet_id,
		       amount_cents, fee_cents, net_credited_cents, purpose, source_type,
		       COALESCE(source_voucher_serial, ''), status, consumed_at, expires_at, created_at
		FROM payment_tokens
		WHERE merchant_wallet_id = $1 AND status = 'CONSUMED'
		ORDER BY consumed_at DESC
		LIMIT $2
	`, merchantWalletID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []StorePaymentToken{}
	for rows.Next() {
		var t StorePaymentToken
		if err := rows.Scan(
			&t.ID, &t.TokenCode, &t.QRPayload, &t.PayerWalletID, &t.MerchantWalletID,
			&t.AmountCents, &t.FeeCents, &t.NetCreditedCents, &t.Purpose, &t.SourceType,
			&t.SourceVoucherSerial, &t.Status, &t.ConsumedAt, &t.ExpiresAt, &t.CreatedAt,
		); err == nil {
			t.FormattedCode = formatSixDigit(t.TokenCode)
			list = append(list, t)
		}
	}
	return list, nil
}

// MerchantDirectTopup permite a um revendedor autorizado (MERCHANT_ADMIN / AGENT_POS / SUPER_ADMIN)
// recarregar diretamente contas de CLIENTES, outros AGENTES ou LOJAS/COMERCIANTES.
func (s *TopupService) MerchantDirectTopup(ctx context.Context, senderWalletID, recipientIdentifier, purpose string, amountCents int64, idempotencyKey string) (*MerchantTopupResult, error) {
	if amountCents <= 0 {
		return nil, errors.New("o montante da recarga deve ser superior a zero")
	}
	if strings.TrimSpace(idempotencyKey) == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}
	cleanIdent := strings.TrimSpace(recipientIdentifier)
	if cleanIdent == "" {
		return nil, errors.New("identificador do destinatário (telefone, Código Mãe ou username) é obrigatório")
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Recarga direta por revendedor autorizado"
	}

	cleanDigits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(cleanIdent, " ", ""), "-", ""), "+", "")
	var variations []string
	if strings.HasPrefix(cleanDigits, "258") && len(cleanDigits) == 12 {
		variations = []string{"+" + cleanDigits, cleanDigits, cleanDigits[3:]}
	} else if len(cleanDigits) == 9 && strings.HasPrefix(cleanDigits, "8") {
		variations = []string{"+258" + cleanDigits, "258" + cleanDigits, cleanDigits}
	} else {
		variations = []string{cleanIdent}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var senderBal int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", senderWalletID).Scan(&senderBal)
	if err != nil {
		return nil, errors.New("carteira de origem não encontrada")
	}
	if senderBal < amountCents {
		return nil, errors.New("saldo insuficiente na carteira do revendedor")
	}

	var recipWalletID, recipName, recipRole, recipOwnerType, recipPhone string
	var recipBal int64
	err = tx.QueryRow(ctx, `
		SELECT w.id, COALESCE(u.full_name, w.owner_name), COALESCE(u.role, w.owner_type),
		       w.owner_type, COALESCE(u.phone_number, w.phone_number, ''), w.balance_cents
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE (w.phone_number = ANY($1) OR u.phone_number = ANY($1) OR u.kesh_id = $2 OR u.username = $2 OR w.id::TEXT = $2)
		  AND w.owner_type IN ('CONSUMER', 'AGENT', 'MERCHANT')
		LIMIT 1
		FOR UPDATE OF w
	`, variations, cleanIdent).Scan(
		&recipWalletID, &recipName, &recipRole, &recipOwnerType, &recipPhone, &recipBal,
	)
	if err != nil {
		return nil, errors.New("destinatário não encontrado (verifique telefone, Código Mãe ou username)")
	}
	if recipWalletID == senderWalletID {
		return nil, errors.New("não pode recarregar a sua própria carteira por esta opção")
	}

	newSenderBal := senderBal - amountCents
	newRecipBal := recipBal + amountCents

	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newSenderBal, senderWalletID)
	if err != nil {
		return nil, err
	}
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newRecipBal, recipWalletID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'MERCHANT_TOPUP_PARTNER', $2, $3, $4, 0, 'INTERNAL', $5, $6)
		RETURNING id
	`, idempotencyKey, senderWalletID, recipWalletID, amountCents, recipPhone, purpose).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar recarga no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &MerchantTopupResult{
		TransactionID:       txID,
		RecipientName:       recipName,
		RecipientRole:       recipRole,
		RecipientWalletType: recipOwnerType,
		RecipientPhone:      recipPhone,
		AmountCents:         amountCents,
		Purpose:             purpose,
		NewSenderBalance:    newSenderBal,
		NewRecipientBalance: newRecipBal,
		CreatedAt:           now,
	}, nil
}

type SellerLookupResult struct {
	WalletID   string `json:"wallet_id"`
	Name       string `json:"name"`
	Role       string `json:"role"`
	OwnerType  string `json:"owner_type"`
	KeshID     string `json:"kesh_id"`
	PhoneMask  string `json:"phone_mask"`
	IsVerified bool   `json:"is_verified"`
}

// LookupSellerByCode resolve o código de uma loja, agente ou vendedor informal (estilo $cashtag do Cash App)
// antes da confirmação do pagamento, mascarando parcialmente o telefone.
func (s *TopupService) LookupSellerByCode(ctx context.Context, rawCode string) (*SellerLookupResult, error) {
	trimmed := strings.TrimSpace(rawCode)
	if strings.HasPrefix(strings.ToUpper(trimmed), "KESH_SELLER:") {
		trimmed = strings.TrimSpace(trimmed[len("KESH_SELLER:"):])
	}
	if resolvedQR, isDyn, qrErr := s.tryResolveDynamicQRIdentifier(ctx, trimmed); isDyn {
		if qrErr != nil {
			return nil, qrErr
		}
		trimmed = resolvedQR
	}
	clean := strings.TrimSpace(strings.TrimPrefix(trimmed, "@"))
	if clean == "" {
		return nil, errors.New("informe o código da loja, agente, username ou telefone")
	}

	digits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(clean, " ", ""), "-", ""), "+", "")
	var variations []string
	if strings.HasPrefix(digits, "258") && len(digits) == 12 {
		variations = []string{"+" + digits, digits, digits[3:]}
	} else if len(digits) == 9 && strings.HasPrefix(digits, "8") {
		variations = []string{"+258" + digits, "258" + digits, digits}
	} else {
		variations = []string{clean}
	}

	var keshIDCandidates []string
	if len(digits) == 6 && isAllDigits(digits) {
		keshIDCandidates = []string{
			"KSH-CUST-" + digits,
			"KSH-AGENT-" + digits,
			"KSH-MERCH-" + digits,
			"KSH-ADM-" + digits,
		}
	}

	var res SellerLookupResult
	var rawPhone string
	err := s.pool.QueryRow(ctx, `
		SELECT w.id, COALESCE(u.full_name, w.owner_name), COALESCE(u.role, w.owner_type),
		       w.owner_type, COALESCE(u.kesh_id, ''), COALESCE(u.phone_number, w.phone_number, ''),
		       COALESCE(u.status = 'ACTIVE', TRUE)
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE (
			LOWER(COALESCE(u.kesh_id, '')) = LOWER($2)
			OR UPPER(COALESCE(u.kesh_id, '')) = ANY($3)
			OR LOWER(COALESCE(u.username, '')) = LOWER($2)
			OR w.phone_number = ANY($1)
			OR u.phone_number = ANY($1)
		)
		  AND w.owner_type IN ('CONSUMER', 'AGENT', 'MERCHANT')
		  AND w.is_active = TRUE
		LIMIT 1
	`, variations, clean, keshIDCandidates).Scan(
		&res.WalletID, &res.Name, &res.Role, &res.OwnerType, &res.KeshID, &rawPhone, &res.IsVerified,
	)
	if err != nil {
		return nil, errors.New("nenhuma loja, agente ou vendedor encontrado com este código")
	}

	if len(rawPhone) >= 4 {
		res.PhoneMask = "*****" + rawPhone[len(rawPhone)-4:]
	} else {
		res.PhoneMask = rawPhone
	}
	return &res, nil
}

// PayBySellerCode permite a qualquer utilizador pagar diretamente uma loja, agente ou vendedor informal
// usando o seu Código Kesh / username / telefone (com suporte a partidas dobradas e idempotência).
func (s *TopupService) PayBySellerCode(ctx context.Context, payerWalletID, sellerCode, purpose string, amountCents int64, idempotencyKey string) (*MerchantTopupResult, error) {
	if strings.TrimSpace(purpose) == "" {
		purpose = "Pagamento rápido por código Kesh"
	}
	return s.MerchantDirectTopup(ctx, payerWalletID, sellerCode, purpose, amountCents, idempotencyKey)
}
