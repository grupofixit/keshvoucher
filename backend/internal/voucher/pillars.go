// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const statusCheckAttemptKey = "pin_status_check"

// CheckVoucherStatusResult representa a resposta pública de consulta de estado sem consumo do voucher.
type CheckVoucherStatusResult struct {
	Valid                bool      `json:"valid"`
	SerialNumber         string    `json:"serial_number"`
	MaskedPin            string    `json:"masked_pin"`
	Status               string    `json:"status"`
	RemainingAmountCents int64     `json:"remaining_amount_cents"`
	ExpiresAt            time.Time `json:"expires_at"`
	Message              string    `json:"message"`
}

// CheckVoucherStatus valida um KeshPin (Luhn + auto-lock) e consulta o seu estado real
// na base de dados sem consumir ou reservar o saldo.
func (s *VoucherService) CheckVoucherStatus(ctx context.Context, pin string) (*CheckVoucherStatusResult, error) {
	if s.IsPinAttemptLocked(ctx, statusCheckAttemptKey) {
		return nil, errors.New("bloqueio temporário de segurança ativo por 15 minutos devido a excesso de tentativas inválidas")
	}

	cleanPin, isValid := s.generator.CleanAndValidatePin(pin)
	if !isValid {
		locked, count := s.RecordFailedPinAttempt(ctx, statusCheckAttemptKey)
		if locked {
			return nil, fmt.Errorf("KeshPin inválido (%dª tentativa); consulta bloqueada por 15 minutos", count)
		}
		return nil, errors.New("o KeshPin introduzido é inválido (falha no checksum de Luhn)")
	}

	pinHash := s.generator.HashPin(cleanPin)

	var (
		voucherID            string
		serialNumber         string
		maskedPin            string
		remainingAmountCents int64
		status               string
		expiresAt            time.Time
	)
	err := s.pool.QueryRow(ctx, `
		SELECT id, serial_number, masked_pin, remaining_amount_cents, status, expires_at
		FROM vouchers
		WHERE pin_hash = $1
	`, pinHash).Scan(&voucherID, &serialNumber, &maskedPin, &remainingAmountCents, &status, &expiresAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			locked, count := s.RecordFailedPinAttempt(ctx, statusCheckAttemptKey)
			if locked {
				return nil, fmt.Errorf("KeshPin não encontrado (%dª tentativa); consulta bloqueada por 15 minutos", count)
			}
			return nil, errors.New("KeshPin não encontrado")
		}
		return nil, fmt.Errorf("erro ao consultar estado do voucher: %w", err)
	}

	if status == "ACTIVE" && time.Now().After(expiresAt) {
		_, _ = s.pool.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE id = $1 AND status = 'ACTIVE'", voucherID)
		status = "EXPIRED"
	}

	var message string
	valid := false
	switch status {
	case "ACTIVE":
		if remainingAmountCents > 0 {
			valid = true
			message = fmt.Sprintf("KeshPin válido e ativo com saldo disponível de %d.%02d MT.", remainingAmountCents/100, remainingAmountCents%100)
		} else {
			message = "KeshPin sem saldo disponível (0.00 MT)."
		}
	case "REDEEMED":
		message = "Este KeshPin já foi totalmente resgatado e possui saldo zero (0.00 MT)."
	case "SPLIT":
		message = "Este KeshPin já foi dividido/utilizado para troco e foi substituído por um novo PIN."
	case "FROZEN":
		message = "Este KeshPin está temporariamente congelado por segurança."
	case "CANCELLED":
		message = "Este KeshPin foi cancelado e não pode ser utilizado."
	case "EXPIRED":
		message = "Este KeshPin expirou a sua data de validade."
	default:
		message = fmt.Sprintf("Estado atual do voucher: %s.", status)
	}

	return &CheckVoucherStatusResult{
		Valid:                valid,
		SerialNumber:         serialNumber,
		MaskedPin:            maskedPin,
		Status:               status,
		RemainingAmountCents: remainingAmountCents,
		ExpiresAt:            expiresAt,
		Message:              message,
	}, nil
}

// GiftVoucherParams define os parâmetros para emissão de um KeshVoucher de oferta (Gift Card).
type GiftVoucherParams struct {
	IssuerWalletID string `json:"issuer_wallet_id"`
	AmountCents    int64  `json:"amount_cents"`
	SenderName     string `json:"sender_name"`
	RecipientName  string `json:"recipient_name"`
	RecipientPhone string `json:"recipient_phone"`
	Message        string `json:"message"`
	ExpiresInDays  int    `json:"expires_in_days"`
	BaseOrigin     string `json:"base_origin"`
	IdempotencyKey string `json:"idempotency_key"`
}

// GiftVoucherResult devolve o voucher de oferta emitido (aninhado e achatado) e o link pronto para partilha no WhatsApp.
type GiftVoucherResult struct {
	Voucher          *IssuedVoucherResult `json:"voucher"`
	ID               string               `json:"id"`
	Pin              string               `json:"pin"`
	MaskedPin        string               `json:"masked_pin"`
	SerialNumber     string               `json:"serial_number"`
	AmountCents      int64                `json:"amount_cents"`
	ExpiresAt        time.Time            `json:"expires_at"`
	SenderName       string               `json:"sender_name"`
	RecipientName    string               `json:"recipient_name,omitempty"`
	Message          string               `json:"message"`
	RedeemURL        string               `json:"redeem_url"`
	WhatsAppShareURL string               `json:"whatsapp_share_url"`
	WhatsAppURL      string               `json:"whatsapp_url"`
}

// IssueGiftVoucher emite um voucher do tipo GIFT_CARD com metadados de oferta e gera URL wa.me
// com o KeshPin completo, link direto de resgate e aviso explícito de segurança Anti-Phishing.
func (s *VoucherService) IssueGiftVoucher(ctx context.Context, p GiftVoucherParams) (*GiftVoucherResult, error) {
	if p.AmountCents <= 0 {
		return nil, errors.New("o valor do gift voucher deve ser superior a zero centavos")
	}

	senderName := strings.TrimSpace(p.SenderName)
	if senderName == "" {
		senderName = "Um amigo Kesh"
	}
	recipientName := strings.TrimSpace(p.RecipientName)
	giftMessage := strings.TrimSpace(p.Message)

	metadata := map[string]interface{}{
		"sender_name":    senderName,
		"recipient_name": recipientName,
		"gift_message":   giftMessage,
		"occasion":       "GIFT",
	}

	issued, err := s.IssueVoucher(ctx, IssueVoucherParams{
		IssuerWalletID: p.IssuerWalletID,
		AmountCents:    p.AmountCents,
		VoucherType:    "GIFT_CARD",
		RecipientPhone: strings.TrimSpace(p.RecipientPhone),
		Metadata:       metadata,
		ExpiresInDays:  p.ExpiresInDays,
		IdempotencyKey: p.IdempotencyKey,
	})
	if err != nil {
		return nil, err
	}

	baseOrigin := strings.TrimRight(strings.TrimSpace(p.BaseOrigin), "/")
	if baseOrigin == "" {
		baseOrigin = "https://kesh.grupofixit.co.mz"
	}
	redeemURL := fmt.Sprintf("%s/?redeem_pin=%s", baseOrigin, url.QueryEscape(issued.Pin))

	amountText := fmt.Sprintf("%d,%02d MT", issued.AmountCents/100, issued.AmountCents%100)
	var msgBuilder strings.Builder
	if recipientName != "" {
		msgBuilder.WriteString(fmt.Sprintf("Olá %s! %s enviou-lhe um Gift KeshVoucher no valor de %s.\n", recipientName, senderName, amountText))
	} else {
		msgBuilder.WriteString(fmt.Sprintf("Olá! %s enviou-lhe um Gift KeshVoucher no valor de %s.\n", senderName, amountText))
	}
	if giftMessage != "" {
		msgBuilder.WriteString(fmt.Sprintf("Dedicatória: \"%s\"\n", giftMessage))
	}
	msgBuilder.WriteString(fmt.Sprintf("\nKeshPin (16 dígitos): %s\n", issued.Pin))
	msgBuilder.WriteString(fmt.Sprintf("Série: %s\n", issued.SerialNumber))
	msgBuilder.WriteString(fmt.Sprintf("Validade: %s\n", issued.ExpiresAt.Format("02/01/2006")))
	msgBuilder.WriteString(fmt.Sprintf("\nResgatar ou dividir na Carteira Kesh:\n%s\n(ou marque *777# no telemóvel)\n\n", redeemURL))
	msgBuilder.WriteString("AVISO ANTI-PHISHING: A equipa KeshVoucher nunca pede o seu PIN por chamada ou SMS. Não partilhe este código com desconhecidos.")

	encodedText := strings.ReplaceAll(url.QueryEscape(msgBuilder.String()), "+", "%20")
	phoneDigits := pinCleanRegex.ReplaceAllString(p.RecipientPhone, "")
	if len(phoneDigits) == 9 && strings.HasPrefix(phoneDigits, "8") {
		phoneDigits = "258" + phoneDigits
	}
	var shareURL string
	if phoneDigits != "" {
		shareURL = fmt.Sprintf("https://wa.me/%s?text=%s", phoneDigits, encodedText)
	} else {
		shareURL = fmt.Sprintf("https://wa.me/?text=%s", encodedText)
	}

	return &GiftVoucherResult{
		Voucher:          issued,
		ID:               issued.ID,
		Pin:              issued.Pin,
		MaskedPin:        issued.MaskedPin,
		SerialNumber:     issued.SerialNumber,
		AmountCents:      issued.AmountCents,
		ExpiresAt:        issued.ExpiresAt,
		SenderName:       senderName,
		RecipientName:    recipientName,
		Message:          giftMessage,
		RedeemURL:        redeemURL,
		WhatsAppShareURL: shareURL,
		WhatsAppURL:      shareURL,
	}, nil
}

// BreakageReport resume o reconhecimento contabilístico de saldo de vouchers expirados (Breakage).
type BreakageReport struct {
	VouchersProcessed  int64     `json:"vouchers_processed"`
	TotalBreakageCents int64     `json:"total_breakage_cents"`
	TransactionID      string    `json:"transaction_id"`
	RecognizedAt       time.Time `json:"recognized_at"`
}

// RecognizeBreakage transfere atomicamente o saldo remanescente de vouchers EXPIRED
// da custódia central (SYSTEM_ESCROW) para a receita operacional (SYSTEM_REVENUE).
func (s *VoucherService) RecognizeBreakage(ctx context.Context, executedBy, idempKey string) (*BreakageReport, error) {
	now := time.Now()

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de breakage: %w", err)
	}
	defer tx.Rollback(ctx)

	rows, err := tx.Query(ctx, `
		SELECT id, remaining_amount_cents
		FROM vouchers
		WHERE status = 'EXPIRED' AND remaining_amount_cents > 0
		FOR UPDATE
	`)
	if err != nil {
		return nil, fmt.Errorf("falha ao selecionar vouchers expirados: %w", err)
	}

	var (
		voucherIDs         []string
		totalBreakageCents int64
	)
	for rows.Next() {
		var (
			id  string
			rem int64
		)
		if err := rows.Scan(&id, &rem); err != nil {
			rows.Close()
			return nil, fmt.Errorf("falha ao ler voucher expirado: %w", err)
		}
		voucherIDs = append(voucherIDs, id)
		totalBreakageCents += rem
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, fmt.Errorf("erro durante iteração de vouchers expirados: %w", err)
	}
	rows.Close()

	if len(voucherIDs) == 0 || totalBreakageCents == 0 {
		if err := tx.Commit(ctx); err != nil {
			return nil, fmt.Errorf("falha ao concluir verificação de breakage: %w", err)
		}
		return &BreakageReport{
			VouchersProcessed:  0,
			TotalBreakageCents: 0,
			RecognizedAt:       now,
		}, nil
	}

	if _, err := tx.Exec(ctx, `
		UPDATE vouchers
		SET split_to_change_cents = split_to_change_cents + remaining_amount_cents,
		    remaining_amount_cents = 0
		WHERE id = ANY($1)
	`, voucherIDs); err != nil {
		return nil, fmt.Errorf("falha ao zerar saldo dos vouchers expirados: %w", err)
	}

	var (
		escrowWalletID string
		escrowBalance  int64
	)
	if err := tx.QueryRow(ctx, `
		SELECT id, balance_cents
		FROM wallets
		WHERE owner_type = 'SYSTEM_ESCROW'
		LIMIT 1
		FOR UPDATE
	`).Scan(&escrowWalletID, &escrowBalance); err != nil || escrowWalletID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowBalance < totalBreakageCents {
		return nil, fmt.Errorf("saldo insuficiente em SYSTEM_ESCROW para reconhecer breakage (Saldo: %d centavos, Necessário: %d centavos)", escrowBalance, totalBreakageCents)
	}

	if _, err := tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = balance_cents - $1, updated_at = NOW()
		WHERE id = $2
	`, totalBreakageCents, escrowWalletID); err != nil {
		return nil, fmt.Errorf("falha ao debitar custódia central SYSTEM_ESCROW: %w", err)
	}

	var revenueWalletID string
	if err := tx.QueryRow(ctx, `
		SELECT id
		FROM wallets
		WHERE owner_type = 'SYSTEM_REVENUE'
		LIMIT 1
		FOR UPDATE
	`).Scan(&revenueWalletID); err != nil || revenueWalletID == "" {
		return nil, errors.New("carteira de receita operacional SYSTEM_REVENUE não configurada")
	}

	if _, err := tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = balance_cents + $1, updated_at = NOW()
		WHERE id = $2
	`, totalBreakageCents, revenueWalletID); err != nil {
		return nil, fmt.Errorf("falha ao creditar receita operacional SYSTEM_REVENUE: %w", err)
	}

	effectiveIdemp := strings.TrimSpace(idempKey)
	if effectiveIdemp == "" {
		effectiveIdemp = fmt.Sprintf("breakage_%d", now.UnixNano())
	}

	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'BREAKAGE_REVENUE', $2, $3, $4, 0, 'INTERNAL', $5, $6)
		RETURNING id
	`, effectiveIdemp, escrowWalletID, revenueWalletID, totalBreakageCents, executedBy,
		fmt.Sprintf("Reconhecimento de breakage (%d vouchers expirados)", len(voucherIDs))).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar BREAKAGE_REVENUE no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao efetivar reconhecimento de breakage: %w", err)
	}

	return &BreakageReport{
		VouchersProcessed:  int64(len(voucherIDs)),
		TotalBreakageCents: totalBreakageCents,
		TransactionID:      txID,
		RecognizedAt:       now,
	}, nil
}
