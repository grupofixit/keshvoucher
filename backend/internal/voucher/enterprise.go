// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	pinMaxFailedAttempts = 3
	pinLockDuration      = 15 * time.Minute
	maxSyncBatchQuantity = 500
)

// RecordFailedPinAttempt regista uma tentativa falhada de introdução de KeshPin no Redis.
// Após 3 tentativas falhadas, bloqueia a chave por 15 minutos.
func (s *VoucherService) RecordFailedPinAttempt(ctx context.Context, key string) (locked bool, count int64) {
	if s.redis == nil || key == "" {
		return false, 0
	}

	failKey := fmt.Sprintf("pin:fail:%s", key)
	lockKey := fmt.Sprintf("pin:lock:%s", key)

	count, err := s.redis.Incr(ctx, failKey).Result()
	if err != nil {
		return false, 0
	}
	if count == 1 {
		_ = s.redis.Expire(ctx, failKey, pinLockDuration).Err()
	}

	if count >= pinMaxFailedAttempts {
		_ = s.redis.Set(ctx, lockKey, "1", pinLockDuration).Err()
		return true, count
	}
	return false, count
}

// IsPinAttemptLocked verifica se a chave está temporariamente bloqueada por excesso de tentativas inválidas.
func (s *VoucherService) IsPinAttemptLocked(ctx context.Context, key string) bool {
	if s.redis == nil || key == "" {
		return false
	}
	lockKey := fmt.Sprintf("pin:lock:%s", key)
	exists, err := s.redis.Exists(ctx, lockKey).Result()
	return err == nil && exists > 0
}

// HoldVoucherParams contém os parâmetros para reserva Two-Phase Commit (2PC) de um voucher.
type HoldVoucherParams struct {
	Pin              string
	MerchantWalletID string
	AmountCents      int64
	TTLMinutes       int
	IdempotencyKey   string
}

// HoldVoucherResult descreve a reserva ativa criada na primeira fase (Prepare/Hold) do 2PC.
type HoldVoucherResult struct {
	HoldID        string    `json:"hold_id"`
	VoucherSerial string    `json:"voucher_serial"`
	AmountCents   int64     `json:"amount_cents"`
	Status        string    `json:"status"`
	ExpiresAt     time.Time `json:"expires_at"`
}

// HoldVoucher executa a fase PREPARE (bloqueio pessimista e congelamento temporário) de um voucher.
func (s *VoucherService) HoldVoucher(ctx context.Context, p HoldVoucherParams) (*HoldVoucherResult, error) {
	if p.AmountCents <= 0 {
		return nil, errors.New("o valor da reserva deve ser superior a zero centavos")
	}
	if p.MerchantWalletID == "" {
		return nil, errors.New("merchant_wallet_id é obrigatório")
	}
	if p.IdempotencyKey == "" {
		return nil, errors.New("X-Idempotency-Key é obrigatório para reserva de voucher")
	}

	attemptKey := p.MerchantWalletID
	if s.IsPinAttemptLocked(ctx, attemptKey) {
		return nil, errors.New("bloqueio de segurança ativo por 15 minutos devido a 3 tentativas falhadas de KeshPin")
	}

	cleanPin, isValid := s.generator.CleanAndValidatePin(p.Pin)
	if !isValid {
		locked, count := s.RecordFailedPinAttempt(ctx, attemptKey)
		if locked {
			return nil, fmt.Errorf("KeshPin inválido (%dª tentativa); conta temporariamente bloqueada por 15 minutos", count)
		}
		return nil, errors.New("o KeshPin introduzido é inválido (falha no checksum de Luhn)")
	}

	// Idempotência: retornar reserva existente caso já tenha sido criada
	var existing HoldVoucherResult
	err := s.pool.QueryRow(ctx, `
		SELECT h.id, v.serial_number, h.amount_cents, h.status, h.expires_at
		FROM voucher_holds h
		JOIN vouchers v ON v.id = h.voucher_id
		WHERE h.idempotency_key = $1
	`, p.IdempotencyKey).Scan(
		&existing.HoldID, &existing.VoucherSerial, &existing.AmountCents, &existing.Status, &existing.ExpiresAt,
	)
	if err == nil {
		return &existing, nil
	}

	ttlMinutes := p.TTLMinutes
	if ttlMinutes <= 0 {
		ttlMinutes = 10
	}
	if ttlMinutes > 60 {
		ttlMinutes = 60
	}
	expiresAt := time.Now().Add(time.Duration(ttlMinutes) * time.Minute)

	pinHash := s.generator.HashPin(cleanPin)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de reserva: %w", err)
	}
	defer tx.Rollback(ctx)

	var (
		voucherID            string
		serialNumber         string
		remainingAmountCents int64
		status               string
		voucherExpiresAt     time.Time
		lockedMerchantID     *string
	)
	err = tx.QueryRow(ctx, `
		SELECT id, serial_number, remaining_amount_cents, status, expires_at, locked_merchant_wallet_id
		FROM vouchers
		WHERE pin_hash = $1
		FOR UPDATE NOWAIT
	`, pinHash).Scan(&voucherID, &serialNumber, &remainingAmountCents, &status, &voucherExpiresAt, &lockedMerchantID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			locked, count := s.RecordFailedPinAttempt(ctx, attemptKey)
			if locked {
				return nil, fmt.Errorf("KeshPin não encontrado (%dª tentativa); bloqueado por 15 minutos", count)
			}
			return nil, errors.New("KeshPin não encontrado ou inválido")
		}
		return nil, fmt.Errorf("erro ao bloquear voucher para reserva: %w", err)
	}

	if status != "ACTIVE" {
		return nil, fmt.Errorf("o voucher não está ativo para reserva (estado atual: %s)", status)
	}
	if time.Now().After(voucherExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE id = $1", voucherID)
		_ = tx.Commit(ctx)
		return nil, errors.New("o KeshPin introduzido expirou")
	}
	if lockedMerchantID != nil && *lockedMerchantID != "" && *lockedMerchantID != p.MerchantWalletID {
		return nil, errors.New("este KeshPin está restrito a outro comerciante autorizado")
	}
	if remainingAmountCents < p.AmountCents {
		return nil, fmt.Errorf("saldo insuficiente no voucher (Disponível: %d centavos, Reserva: %d centavos)", remainingAmountCents, p.AmountCents)
	}

	_, err = tx.Exec(ctx, "UPDATE vouchers SET status = 'FROZEN' WHERE id = $1", voucherID)
	if err != nil {
		return nil, fmt.Errorf("falha ao congelar voucher: %w", err)
	}

	var holdID string
	err = tx.QueryRow(ctx, `
		INSERT INTO voucher_holds (
			voucher_id, merchant_wallet_id, amount_cents, status, idempotency_key, expires_at
		) VALUES ($1, $2, $3, 'HELD', $4, $5)
		RETURNING id
	`, voucherID, p.MerchantWalletID, p.AmountCents, p.IdempotencyKey, expiresAt).Scan(&holdID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar reserva do voucher: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao confirmar reserva 2PC: %w", err)
	}

	return &HoldVoucherResult{
		HoldID:        holdID,
		VoucherSerial: serialNumber,
		AmountCents:   p.AmountCents,
		Status:        "HELD",
		ExpiresAt:     expiresAt,
	}, nil
}

// CommitHold executa a fase COMMIT do 2PC: descongela o voucher, liquida Escrow -> Merchant
// (suportando troco/split se o saldo for superior) e marca a reserva como COMMITTED.
func (s *VoucherService) CommitHold(ctx context.Context, holdID, merchantWalletID, idempKey string) (*RedeemVoucherResult, error) {
	if holdID == "" || merchantWalletID == "" {
		return nil, errors.New("hold_id e merchant_wallet_id são obrigatórios")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de commit 2PC: %w", err)
	}
	defer tx.Rollback(ctx)

	var (
		voucherID        string
		holdMerchantID   string
		holdAmountCents  int64
		holdStatus       string
		holdExpiresAt    time.Time
		holdIdempKey     string
	)
	err = tx.QueryRow(ctx, `
		SELECT voucher_id, merchant_wallet_id, amount_cents, status, expires_at, idempotency_key
		FROM voucher_holds
		WHERE id = $1
		FOR UPDATE NOWAIT
	`, holdID).Scan(&voucherID, &holdMerchantID, &holdAmountCents, &holdStatus, &holdExpiresAt, &holdIdempKey)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("reserva 2PC não encontrada")
		}
		return nil, fmt.Errorf("erro ao bloquear reserva 2PC: %w", err)
	}

	if holdMerchantID != merchantWalletID {
		return nil, errors.New("a reserva não pertence a este comerciante")
	}
	if holdStatus != "HELD" {
		return nil, fmt.Errorf("reserva não pode ser liquidada no estado atual: %s", holdStatus)
	}
	if time.Now().After(holdExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE voucher_holds SET status = 'EXPIRED', resolved_at = NOW() WHERE id = $1", holdID)
		_, _ = tx.Exec(ctx, "UPDATE vouchers SET status = 'ACTIVE' WHERE id = $1 AND status = 'FROZEN'", voucherID)
		_ = tx.Commit(ctx)
		return nil, errors.New("a reserva 2PC expirou e o voucher foi libertado")
	}

	// Bloquear voucher e descongelar dentro da mesma transação
	var v struct {
		SerialNumber         string
		MaskedPin            string
		InitialAmountCents   int64
		RemainingAmountCents int64
		Status               string
		ExpiresAt            time.Time
		BuyerPhone           *string
		IssuedByWalletID     *string
	}
	err = tx.QueryRow(ctx, `
		SELECT serial_number, masked_pin, initial_amount_cents, remaining_amount_cents, status, expires_at, buyer_phone, issued_by_wallet_id
		FROM vouchers
		WHERE id = $1
		FOR UPDATE NOWAIT
	`, voucherID).Scan(
		&v.SerialNumber, &v.MaskedPin, &v.InitialAmountCents, &v.RemainingAmountCents,
		&v.Status, &v.ExpiresAt, &v.BuyerPhone, &v.IssuedByWalletID,
	)
	if err != nil {
		return nil, fmt.Errorf("erro ao bloquear voucher da reserva: %w", err)
	}
	if v.Status != "FROZEN" {
		return nil, fmt.Errorf("estado inesperado do voucher associado à reserva: %s", v.Status)
	}
	if v.RemainingAmountCents < holdAmountCents {
		return nil, errors.New("saldo do voucher insuficiente para concluir a reserva")
	}

	// Descongelar dentro da transação antes da liquidação
	if _, err = tx.Exec(ctx, "UPDATE vouchers SET status = 'ACTIVE' WHERE id = $1", voucherID); err != nil {
		return nil, fmt.Errorf("falha ao descongelar voucher: %w", err)
	}

	// Liquidação atómica: debitar SYSTEM_ESCROW e creditar Merchant
	var escrowWalletID string
	var escrowBalance int64
	err = tx.QueryRow(ctx, "SELECT id, balance_cents FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowWalletID, &escrowBalance)
	if err != nil || escrowWalletID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowBalance < holdAmountCents {
		return nil, errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para liquidar reserva")
	}

	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", holdAmountCents, escrowWalletID); err != nil {
		return nil, fmt.Errorf("falha ao debitar custódia central: %w", err)
	}

	var merchantBalance int64
	if err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", merchantWalletID).Scan(&merchantBalance); err != nil {
		return nil, fmt.Errorf("carteira do comerciante não encontrada: %w", err)
	}
	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", holdAmountCents, merchantWalletID); err != nil {
		return nil, fmt.Errorf("falha ao creditar carteira do comerciante: %w", err)
	}

	now := time.Now()
	wasSplit := false
	var changeInfo *ChangeVoucherInfo

	if v.RemainingAmountCents == holdAmountCents {
		_, err = tx.Exec(ctx, `
			UPDATE vouchers
			SET status = 'REDEEMED',
			    redeemed_cents = redeemed_cents + remaining_amount_cents,
			    remaining_amount_cents = 0,
			    redeemed_at = $1
			WHERE id = $2
		`, now, voucherID)
		if err != nil {
			return nil, fmt.Errorf("falha ao queimar voucher na liquidação 2PC: %w", err)
		}
	} else {
		wasSplit = true
		changeAmountCents := v.RemainingAmountCents - holdAmountCents

		_, err = tx.Exec(ctx, `
			UPDATE vouchers
			SET status = 'SPLIT',
			    redeemed_cents = redeemed_cents + $1,
			    split_to_change_cents = split_to_change_cents + $2,
			    remaining_amount_cents = 0,
			    redeemed_at = $3
			WHERE id = $4
		`, holdAmountCents, changeAmountCents, now, voucherID)
		if err != nil {
			return nil, fmt.Errorf("falha ao marcar voucher como SPLIT na liquidação 2PC: %w", err)
		}

		changePinData, err := s.generator.GeneratePin()
		if err != nil {
			return nil, fmt.Errorf("falha ao gerar KeshPin de troco: %w", err)
		}

		recipientPhone := ""
		if v.BuyerPhone != nil {
			recipientPhone = *v.BuyerPhone
		}
		originalIssuerWalletID := escrowWalletID
		if v.IssuedByWalletID != nil && *v.IssuedByWalletID != "" {
			originalIssuerWalletID = *v.IssuedByWalletID
		}

		var changeVoucherID string
		err = tx.QueryRow(ctx, `
			INSERT INTO vouchers (
				serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
				remaining_amount_cents, status, issued_by_wallet_id, parent_voucher_id,
				recipient_phone, expires_at
			) VALUES ($1, $2, $3, 'STANDARD_KESH', $4, $4, 'ACTIVE', $5, $6, $7, $8)
			RETURNING id
		`, changePinData.SerialNumber, changePinData.PinHash, changePinData.MaskedPin,
			changeAmountCents, originalIssuerWalletID, voucherID, recipientPhone, v.ExpiresAt).Scan(&changeVoucherID)
		if err != nil {
			return nil, fmt.Errorf("falha ao emitir voucher de troco: %w", err)
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, purpose
			) VALUES ($1, 'VOUCHER_SPLIT', $2, $2, $3, $4, 0, 'INTERNAL', 'Troco automático 2PC')
		`, fmt.Sprintf("split_hold_%s", changeVoucherID), escrowWalletID, changeVoucherID, changeAmountCents)
		if err != nil {
			return nil, fmt.Errorf("falha ao registar split no livro-razão: %w", err)
		}

		changeInfo = &ChangeVoucherInfo{
			Issued:       true,
			Pin:          changePinData.FormattedPin,
			SerialNumber: changePinData.SerialNumber,
			AmountCents:  changeAmountCents,
			SentToPhone:  recipientPhone,
		}
	}

	effectiveIdemp := idempKey
	if effectiveIdemp == "" {
		effectiveIdemp = fmt.Sprintf("commit_hold_%s", holdID)
	}

	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'VOUCHER_REDEEM_MERCHANT', $2, $3, $4, $5, 0, 'INTERNAL', $6, 'Liquidação 2PC de reserva')
		RETURNING id
	`, effectiveIdemp, escrowWalletID, merchantWalletID, voucherID, holdAmountCents, holdID).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar liquidação 2PC no livro-razão: %w", err)
	}

	if _, err = tx.Exec(ctx, `
		UPDATE voucher_holds
		SET status = 'COMMITTED', resolved_at = NOW()
		WHERE id = $1
	`, holdID); err != nil {
		return nil, fmt.Errorf("falha ao marcar reserva como COMMITTED: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao efetivar liquidação 2PC: %w", err)
	}

	return &RedeemVoucherResult{
		TransactionID:             txID,
		MerchantReference:         holdID,
		VoucherSerial:             v.SerialNumber,
		MaskedPin:                 v.MaskedPin,
		VoucherInitialAmountCents: v.InitialAmountCents,
		AmountRedeemedCents:       holdAmountCents,
		FeeCents:                  0,
		NetCreditedCents:          holdAmountCents,
		Currency:                  "MZN",
		WasSplit:                  wasSplit,
		ChangeVoucher:             changeInfo,
		RedeemedAt:                now,
	}, nil
}

// ReleaseHold liberta uma reserva 2PC ativa, restaurando o voucher para ACTIVE.
func (s *VoucherService) ReleaseHold(ctx context.Context, holdID, merchantWalletID string) error {
	if holdID == "" || merchantWalletID == "" {
		return errors.New("hold_id e merchant_wallet_id são obrigatórios")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("falha ao iniciar transação de libertação 2PC: %w", err)
	}
	defer tx.Rollback(ctx)

	var (
		voucherID      string
		holdMerchantID string
		holdStatus     string
	)
	err = tx.QueryRow(ctx, `
		SELECT voucher_id, merchant_wallet_id, status
		FROM voucher_holds
		WHERE id = $1
		FOR UPDATE NOWAIT
	`, holdID).Scan(&voucherID, &holdMerchantID, &holdStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("reserva 2PC não encontrada")
		}
		return fmt.Errorf("erro ao bloquear reserva 2PC: %w", err)
	}

	if holdMerchantID != merchantWalletID {
		return errors.New("a reserva não pertence a este comerciante")
	}
	if holdStatus != "HELD" {
		return fmt.Errorf("reserva não está ativa para libertação (estado atual: %s)", holdStatus)
	}

	if _, err = tx.Exec(ctx, "UPDATE vouchers SET status = 'ACTIVE' WHERE id = $1 AND status = 'FROZEN'", voucherID); err != nil {
		return fmt.Errorf("falha ao restaurar estado do voucher: %w", err)
	}
	if _, err = tx.Exec(ctx, "UPDATE voucher_holds SET status = 'RELEASED', resolved_at = NOW() WHERE id = $1", holdID); err != nil {
		return fmt.Errorf("falha ao atualizar estado da reserva: %w", err)
	}

	return tx.Commit(ctx)
}

// BatchIssueParams define os parâmetros para emissão de vouchers em lote (Batch Minting).
type BatchIssueParams struct {
	BatchName       string
	IssuerWalletID  string
	VoucherType     string
	Quantity        int
	UnitAmountCents int64
	IdempotencyKey  string
}

// BatchIssueResult resume o resultado da emissão de um lote de vouchers.
type BatchIssueResult struct {
	BatchID                 string    `json:"batch_id"`
	BatchName               string    `json:"batch_name"`
	Quantity                int       `json:"quantity"`
	UnitAmountCents         int64     `json:"unit_amount_cents"`
	TotalAmountCents        int64     `json:"total_amount_cents"`
	Status                  string    `json:"status"`
	Serials                 []string  `json:"serials"`
	EncryptedPayloadPreview string    `json:"encrypted_payload_preview"`
	CreatedAt               time.Time `json:"created_at"`
}

func encryptAES256GCM(plaintext []byte, secret []byte) (string, error) {
	key := sha256.Sum256(secret)
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	ciphertext := gcm.Seal(nonce, nonce, plaintext, nil)
	return base64.StdEncoding.EncodeToString(ciphertext), nil
}

// BatchIssueVouchers emite até 500 vouchers de forma atómica, armazenando o CSV encriptado com AES-256-GCM.
func (s *VoucherService) BatchIssueVouchers(ctx context.Context, p BatchIssueParams) (*BatchIssueResult, error) {
	if strings.TrimSpace(p.BatchName) == "" {
		return nil, errors.New("batch_name é obrigatório")
	}
	if p.Quantity <= 0 || p.Quantity > maxSyncBatchQuantity {
		return nil, fmt.Errorf("a quantidade do lote deve estar entre 1 e %d", maxSyncBatchQuantity)
	}
	if p.UnitAmountCents <= 0 {
		return nil, errors.New("unit_amount_cents deve ser superior a zero")
	}
	if p.VoucherType == "" {
		p.VoucherType = "STANDARD_KESH"
	}
	switch p.VoucherType {
	case "STANDARD_KESH", "GIFT_CARD", "BET_PAYOUT", "PROMO_REWARD":
	default:
		return nil, fmt.Errorf("tipo de voucher inválido: %s", p.VoucherType)
	}

	totalAmountCents := p.UnitAmountCents * int64(p.Quantity)
	if totalAmountCents/int64(p.Quantity) != p.UnitAmountCents {
		return nil, errors.New("overflow no cálculo do valor total do lote")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de lote: %w", err)
	}
	defer tx.Rollback(ctx)

	issuerWalletID := p.IssuerWalletID
	if issuerWalletID == "" {
		_ = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&issuerWalletID)
		if issuerWalletID == "" {
			return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
		}
	}

	var issuerBalance int64
	var issuerOwnerType string
	err = tx.QueryRow(ctx, "SELECT balance_cents, owner_type FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", issuerWalletID).Scan(&issuerBalance, &issuerOwnerType)
	if err != nil {
		return nil, fmt.Errorf("carteira emissora não encontrada: %w", err)
	}

	var escrowWalletID string
	if err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowWalletID); err != nil || escrowWalletID == "" {
		escrowWalletID = issuerWalletID
	}

	if issuerOwnerType != "SYSTEM_ESCROW" {
		if issuerBalance < totalAmountCents {
			return nil, fmt.Errorf("saldo insuficiente para emitir lote (Saldo: %d centavos, Total: %d centavos)", issuerBalance, totalAmountCents)
		}
		if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", totalAmountCents, issuerWalletID); err != nil {
			return nil, fmt.Errorf("falha ao debitar carteira emissora: %w", err)
		}
		if escrowWalletID != issuerWalletID {
			if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", totalAmountCents, escrowWalletID); err != nil {
				return nil, fmt.Errorf("falha ao creditar SYSTEM_ESCROW: %w", err)
			}
		}
	}

	// Criar registo inicial do lote
	var batchID string
	var createdAt time.Time
	err = tx.QueryRow(ctx, `
		INSERT INTO voucher_batches (
			batch_name, issuer_wallet_id, voucher_type, quantity, unit_amount_cents, total_amount_cents, status
		) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED')
		RETURNING id, created_at
	`, p.BatchName, issuerWalletID, p.VoucherType, p.Quantity, p.UnitAmountCents, totalAmountCents).Scan(&batchID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar registo do lote: %w", err)
	}

	expiresAt := time.Now().AddDate(1, 0, 0)
	serials := make([]string, 0, p.Quantity)
	var csvBuilder strings.Builder
	csvBuilder.WriteString("serial,pin,amount_cents\n")

	for i := 0; i < p.Quantity; i++ {
		pinData, err := s.generator.GeneratePin()
		if err != nil {
			return nil, fmt.Errorf("falha ao gerar KeshPin %d do lote: %w", i+1, err)
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO vouchers (
				serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
				remaining_amount_cents, status, issued_by_wallet_id, batch_id, expires_at
			) VALUES ($1, $2, $3, $4, $5, $5, 'ACTIVE', $6, $7, $8)
		`, pinData.SerialNumber, pinData.PinHash, pinData.MaskedPin, p.VoucherType,
			p.UnitAmountCents, issuerWalletID, batchID, expiresAt)
		if err != nil {
			return nil, fmt.Errorf("falha ao persistir voucher %d do lote: %w", i+1, err)
		}

		serials = append(serials, pinData.SerialNumber)
		csvBuilder.WriteString(fmt.Sprintf("%s,%s,%d\n", pinData.SerialNumber, pinData.FormattedPin, p.UnitAmountCents))
	}

	encryptedPayload, err := encryptAES256GCM([]byte(csvBuilder.String()), s.generator.secretKey)
	if err != nil {
		return nil, fmt.Errorf("falha ao encriptar payload do lote: %w", err)
	}

	if _, err = tx.Exec(ctx, "UPDATE voucher_batches SET encrypted_payload = $1 WHERE id = $2", encryptedPayload, batchID); err != nil {
		return nil, fmt.Errorf("falha ao guardar payload encriptado do lote: %w", err)
	}

	idempKey := p.IdempotencyKey
	if idempKey == "" {
		idempKey = fmt.Sprintf("batch_issue_%s", batchID)
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'BATCH_VOUCHER_ISSUE', $2, $3, $4, 0, 'INTERNAL', $5, $6)
	`, idempKey, issuerWalletID, escrowWalletID, totalAmountCents, batchID, fmt.Sprintf("Lote %s (%d vouchers)", p.BatchName, p.Quantity))
	if err != nil {
		return nil, fmt.Errorf("falha ao registar lote no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao confirmar lote de vouchers: %w", err)
	}

	preview := encryptedPayload
	if len(preview) > 64 {
		preview = preview[:64] + "..."
	}

	return &BatchIssueResult{
		BatchID:                 batchID,
		BatchName:               p.BatchName,
		Quantity:                p.Quantity,
		UnitAmountCents:         p.UnitAmountCents,
		TotalAmountCents:        totalAmountCents,
		Status:                  "COMPLETED",
		Serials:                 serials,
		EncryptedPayloadPreview: preview,
		CreatedAt:               createdAt,
	}, nil
}

// GetBatchStatus devolve o resumo e os números de série de um lote de vouchers.
func (s *VoucherService) GetBatchStatus(ctx context.Context, batchID string) (*BatchIssueResult, error) {
	var res BatchIssueResult
	var encryptedPayload *string
	err := s.pool.QueryRow(ctx, `
		SELECT id, batch_name, quantity, unit_amount_cents, total_amount_cents, status, encrypted_payload, created_at
		FROM voucher_batches
		WHERE id = $1
	`, batchID).Scan(
		&res.BatchID, &res.BatchName, &res.Quantity, &res.UnitAmountCents,
		&res.TotalAmountCents, &res.Status, &encryptedPayload, &res.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("lote de vouchers não encontrado")
		}
		return nil, err
	}

	if encryptedPayload != nil {
		preview := *encryptedPayload
		if len(preview) > 64 {
			preview = preview[:64] + "..."
		}
		res.EncryptedPayloadPreview = preview
	}

	rows, err := s.pool.Query(ctx, "SELECT serial_number FROM vouchers WHERE batch_id = $1 ORDER BY created_at ASC", batchID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var serial string
			if err := rows.Scan(&serial); err == nil {
				res.Serials = append(res.Serials, serial)
			}
		}
	}
	if res.Serials == nil {
		res.Serials = []string{}
	}

	return &res, nil
}

// LockedVoucherParams define os parâmetros para emissão de vouchers promocionais bloqueados a comerciante/categoria.
type LockedVoucherParams struct {
	IssuerWalletID         string
	AmountCents            int64
	LockedMerchantWalletID string
	AllowedCategory        string
	RecipientPhone         string
	ExpiresInDays          int
	IdempotencyKey         string
}

// IssueMerchantLockedVoucher cria um voucher PROMO_REWARD restrito a um comerciante e/ou categoria.
func (s *VoucherService) IssueMerchantLockedVoucher(ctx context.Context, p LockedVoucherParams) (*IssuedVoucherResult, error) {
	if p.AmountCents <= 0 {
		return nil, errors.New("o valor do voucher deve ser superior a zero centavos")
	}
	if p.LockedMerchantWalletID == "" && p.AllowedCategory == "" {
		return nil, errors.New("especifique locked_merchant_wallet_id ou allowed_category")
	}

	pinData, err := s.generator.GeneratePin()
	if err != nil {
		return nil, fmt.Errorf("falha ao gerar KeshPin: %w", err)
	}

	expiresInDays := p.ExpiresInDays
	if expiresInDays <= 0 {
		expiresInDays = 90
	}
	if expiresInDays > 3650 {
		expiresInDays = 3650
	}
	expiresAt := time.Now().AddDate(0, 0, expiresInDays)

	meta := map[string]interface{}{
		"locked_merchant_wallet_id": p.LockedMerchantWalletID,
		"allowed_category":          p.AllowedCategory,
		"restricted":                true,
	}
	metaJSON, _ := json.Marshal(meta)

	var lockedMerchantPtr *string
	if p.LockedMerchantWalletID != "" {
		lockedMerchantPtr = &p.LockedMerchantWalletID
	}
	var allowedCategoryPtr *string
	if p.AllowedCategory != "" {
		allowedCategoryPtr = &p.AllowedCategory
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação: %w", err)
	}
	defer tx.Rollback(ctx)

	issuerWalletID := p.IssuerWalletID
	if issuerWalletID == "" {
		_ = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&issuerWalletID)
		if issuerWalletID == "" {
			return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
		}
	}

	var issuerBalance int64
	var issuerOwnerType string
	if err = tx.QueryRow(ctx, "SELECT balance_cents, owner_type FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", issuerWalletID).Scan(&issuerBalance, &issuerOwnerType); err != nil {
		return nil, fmt.Errorf("carteira emissora não encontrada: %w", err)
	}

	var escrowWalletID string
	_ = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowWalletID)
	if escrowWalletID == "" {
		escrowWalletID = issuerWalletID
	}

	if issuerOwnerType != "SYSTEM_ESCROW" {
		if issuerBalance < p.AmountCents {
			return nil, fmt.Errorf("saldo insuficiente na carteira emissora (Saldo: %d centavos, Solicitado: %d centavos)", issuerBalance, p.AmountCents)
		}
		if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", p.AmountCents, issuerWalletID); err != nil {
			return nil, fmt.Errorf("falha ao debitar carteira emissora: %w", err)
		}
		if escrowWalletID != issuerWalletID {
			if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", p.AmountCents, escrowWalletID); err != nil {
				return nil, fmt.Errorf("falha ao creditar SYSTEM_ESCROW: %w", err)
			}
		}
	}

	var voucherID string
	var createdAt time.Time
	err = tx.QueryRow(ctx, `
		INSERT INTO vouchers (
			serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
			remaining_amount_cents, status, issued_by_wallet_id, locked_merchant_wallet_id,
			allowed_category, recipient_phone, metadata, expires_at
		) VALUES ($1, $2, $3, 'PROMO_REWARD', $4, $4, 'ACTIVE', $5, $6, $7, $8, $9, $10)
		RETURNING id, created_at
	`, pinData.SerialNumber, pinData.PinHash, pinData.MaskedPin, p.AmountCents,
		issuerWalletID, lockedMerchantPtr, allowedCategoryPtr, p.RecipientPhone, metaJSON, expiresAt).Scan(&voucherID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao persistir voucher restrito: %w", err)
	}

	idempKey := p.IdempotencyKey
	if idempKey == "" {
		idempKey = fmt.Sprintf("tx_locked_issue_%s", voucherID)
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, fee_cents, external_provider, purpose
		) VALUES ($1, 'VOUCHER_ISSUE', $2, $3, $4, $5, 0, 'INTERNAL', 'Emissão de voucher restrito')
	`, idempKey, issuerWalletID, escrowWalletID, voucherID, p.AmountCents)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar voucher restrito no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao confirmar emissão de voucher restrito: %w", err)
	}

	return &IssuedVoucherResult{
		ID:             voucherID,
		SerialNumber:   pinData.SerialNumber,
		Pin:            pinData.FormattedPin,
		MaskedPin:      pinData.MaskedPin,
		AmountCents:    p.AmountCents,
		VoucherType:    "PROMO_REWARD",
		Status:         "ACTIVE",
		ExpiresAt:      expiresAt,
		CreatedAt:      createdAt,
		RecipientPhone: p.RecipientPhone,
	}, nil
}

// SubAgentTransferResult descreve o resultado de uma transferência de float Master-Agente -> Sub-Agente.
type SubAgentTransferResult struct {
	TransactionID          string    `json:"transaction_id"`
	SubAgentName           string    `json:"sub_agent_name"`
	SubAgentPhone          string    `json:"sub_agent_phone"`
	AmountCents            int64     `json:"amount_cents"`
	CommissionCents        int64     `json:"commission_cents"`
	NewMasterBalanceCents  int64     `json:"new_master_balance_cents"`
	NewSubAgentBalanceCents int64    `json:"new_sub_agent_balance_cents"`
	CreatedAt              time.Time `json:"created_at"`
}

// TransferSubAgentFloat transfere float de um Master-Agente para um Sub-Agente com bloqueio ordenado anti-deadlock.
func (s *VoucherService) TransferSubAgentFloat(ctx context.Context, masterWalletID, subAgentIdentifier string, amountCents, commissionBps int64, idempKey string) (*SubAgentTransferResult, error) {
	if masterWalletID == "" || strings.TrimSpace(subAgentIdentifier) == "" {
		return nil, errors.New("masterWalletID e subAgentIdentifier são obrigatórios")
	}
	if amountCents <= 0 {
		return nil, errors.New("o valor da transferência deve ser superior a zero centavos")
	}
	if commissionBps < 0 || commissionBps > 5000 {
		return nil, errors.New("commission_bps deve estar entre 0 e 5000")
	}

	// Resolver carteira do Sub-Agente por ID, telefone ou kesh_id/email
	var subAgentWalletID, subAgentName, subAgentPhone string
	err := s.pool.QueryRow(ctx, `
		SELECT w.id, w.owner_name, COALESCE(w.phone_number, '')
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE w.id::text = $1
		   OR w.phone_number = $1
		   OR u.kesh_id = $1
		   OR LOWER(u.email) = LOWER($1)
		LIMIT 1
	`, strings.TrimSpace(subAgentIdentifier)).Scan(&subAgentWalletID, &subAgentName, &subAgentPhone)
	if err != nil {
		return nil, errors.New("sub-agente não encontrado pelo identificador fornecido")
	}
	if subAgentWalletID == masterWalletID {
		return nil, errors.New("não é possível transferir float para a própria carteira")
	}

	// Comissão inteira (half-up) sem uso de float
	commissionCents := (amountCents*commissionBps + 5000) / 10000

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de float: %w", err)
	}
	defer tx.Rollback(ctx)

	// Bloqueio pessimista em ordem determinística de UUID para evitar deadlocks
	firstID, secondID := masterWalletID, subAgentWalletID
	if secondID < firstID {
		firstID, secondID = secondID, firstID
	}

	balances := make(map[string]int64, 2)
	rows, err := tx.Query(ctx, `
		SELECT id, balance_cents
		FROM wallets
		WHERE id IN ($1, $2)
		ORDER BY id ASC
		FOR UPDATE NOWAIT
	`, firstID, secondID)
	if err != nil {
		return nil, fmt.Errorf("falha ao bloquear carteiras para transferência de float: %w", err)
	}
	for rows.Next() {
		var id string
		var bal int64
		if err := rows.Scan(&id, &bal); err != nil {
			rows.Close()
			return nil, err
		}
		balances[id] = bal
	}
	rows.Close()

	masterBalance, okMaster := balances[masterWalletID]
	subBalance, okSub := balances[subAgentWalletID]
	if !okMaster || !okSub {
		return nil, errors.New("uma ou ambas as carteiras não foram encontradas")
	}
	if masterBalance < amountCents {
		return nil, fmt.Errorf("saldo insuficiente no Master-Agente (Saldo: %d centavos, Solicitado: %d centavos)", masterBalance, amountCents)
	}

	newMasterBalance := masterBalance - amountCents
	newSubBalance := subBalance + amountCents

	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newMasterBalance, masterWalletID); err != nil {
		return nil, fmt.Errorf("falha ao debitar Master-Agente: %w", err)
	}
	if _, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newSubBalance, subAgentWalletID); err != nil {
		return nil, fmt.Errorf("falha ao creditar Sub-Agente: %w", err)
	}

	effectiveIdemp := idempKey
	if effectiveIdemp == "" {
		effectiveIdemp = fmt.Sprintf("subagent_float_%d_%s", time.Now().UnixNano(), subAgentWalletID[:8])
	}

	var txID string
	var createdAt time.Time
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, purpose
		) VALUES ($1, 'SUBAGENT_FLOAT_TRANSFER', $2, $3, $4, $5, 'INTERNAL', $6)
		RETURNING id, created_at
	`, effectiveIdemp, masterWalletID, subAgentWalletID, amountCents, commissionCents,
		fmt.Sprintf("Distribuição de float para %s", subAgentName)).Scan(&txID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar transferência de float no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao confirmar transferência de float: %w", err)
	}

	return &SubAgentTransferResult{
		TransactionID:           txID,
		SubAgentName:            subAgentName,
		SubAgentPhone:           subAgentPhone,
		AmountCents:             amountCents,
		CommissionCents:         commissionCents,
		NewMasterBalanceCents:   newMasterBalance,
		NewSubAgentBalanceCents: newSubBalance,
		CreatedAt:               createdAt,
	}, nil
}

// GetExpiringVouchersForAlert devolve vouchers ACTIVE prestes a expirar dentro de daysAhead dias (máx 100).
func (s *VoucherService) GetExpiringVouchersForAlert(ctx context.Context, daysAhead int) ([]VoucherPublicInfo, error) {
	if daysAhead <= 0 {
		daysAhead = 7
	}
	if daysAhead > 365 {
		daysAhead = 365
	}

	rows, err := s.pool.Query(ctx, `
		SELECT serial_number, masked_pin, voucher_type, initial_amount_cents,
		       remaining_amount_cents, status, expires_at, created_at
		FROM vouchers
		WHERE status = 'ACTIVE'
		  AND expires_at > NOW()
		  AND expires_at <= NOW() + make_interval(days => $1)
		ORDER BY expires_at ASC
		LIMIT 100
	`, daysAhead)
	if err != nil {
		return nil, fmt.Errorf("falha ao consultar vouchers prestes a expirar: %w", err)
	}
	defer rows.Close()

	var list []VoucherPublicInfo
	for rows.Next() {
		var v VoucherPublicInfo
		if err := rows.Scan(
			&v.SerialNumber, &v.MaskedPin, &v.VoucherType, &v.InitialAmountCents,
			&v.RemainingAmountCents, &v.Status, &v.ExpiresAt, &v.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, v)
	}
	if list == nil {
		list = []VoucherPublicInfo{}
	}
	return list, nil
}
