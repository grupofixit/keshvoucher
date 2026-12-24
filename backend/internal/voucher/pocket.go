// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// PocketVoucher representa um item guardado no KeshPocket do utilizador (vouchers, gift cards, bilhetes e cupões).
type PocketVoucher struct {
	ID                   string    `json:"id"`
	SerialNumber         string    `json:"serial_number"`
	MaskedPin            string    `json:"masked_pin"`
	VoucherType          string    `json:"voucher_type"`
	InitialAmountCents   int64     `json:"initial_amount_cents"`
	RemainingAmountCents int64     `json:"remaining_amount_cents"`
	Status               string    `json:"status"`
	ExpiresAt            time.Time `json:"expires_at"`
	CreatedAt            time.Time `json:"created_at"`
	ExpiringSoon         bool      `json:"expiring_soon"`
}

// PocketResponse agrupa os vouchers do utilizador em Ativos, Usados e Expirados.
type PocketResponse struct {
	Active  []PocketVoucher `json:"active"`
	Used    []PocketVoucher `json:"used"`
	Expired []PocketVoucher `json:"expired"`
}

// normalizePocketPhones devolve variações não-vazias do número moçambicano (+258..., 258..., 8...).
// Nunca devolve strings vazias para prevenir colisões com campos buyer_phone/recipient_phone vazios (anti-IDOR).
func normalizePocketPhones(raw string) []string {
	clean := strings.TrimSpace(raw)
	clean = strings.ReplaceAll(clean, " ", "")
	clean = strings.ReplaceAll(clean, "-", "")
	clean = strings.ReplaceAll(clean, "(", "")
	clean = strings.ReplaceAll(clean, ")", "")
	if clean == "" {
		return []string{}
	}

	digits := strings.TrimPrefix(clean, "+")
	if strings.HasPrefix(digits, "258") && len(digits) == 12 {
		local := digits[3:]
		return []string{"+258" + local, digits, local}
	}
	if len(digits) == 9 && strings.HasPrefix(digits, "8") {
		return []string{"+258" + digits, "258" + digits, digits}
	}
	return []string{clean}
}

// GetUserPocket consulta todos os vouchers emitidos pela carteira do utilizador ou associados ao seu telefone
// (buyer_phone / recipient_phone), classificando-os em Active, Used e Expired.
func (s *VoucherService) GetUserPocket(ctx context.Context, walletID, userPhone string) (*PocketResponse, error) {
	walletID = strings.TrimSpace(walletID)
	phoneVars := normalizePocketPhones(userPhone)

	if walletID == "" && len(phoneVars) == 0 {
		return nil, errors.New("identificação da carteira ou telefone obrigatória")
	}

	rows, err := s.pool.Query(ctx, `
		SELECT
			id::text,
			serial_number,
			masked_pin,
			voucher_type,
			initial_amount_cents,
			remaining_amount_cents,
			status,
			expires_at,
			created_at
		FROM vouchers
		WHERE ($1 <> '' AND issued_by_wallet_id::text = $1)
		   OR (cardinality($2::text[]) > 0 AND (buyer_phone = ANY($2) OR recipient_phone = ANY($2)))
		ORDER BY created_at DESC
		LIMIT 200
	`, walletID, phoneVars)
	if err != nil {
		return nil, fmt.Errorf("erro ao consultar KeshPocket: %w", err)
	}
	defer rows.Close()

	resp := &PocketResponse{
		Active:  make([]PocketVoucher, 0),
		Used:    make([]PocketVoucher, 0),
		Expired: make([]PocketVoucher, 0),
	}

	now := time.Now()
	soonCutoff := now.Add(7 * 24 * time.Hour)

	for rows.Next() {
		var v PocketVoucher
		if err := rows.Scan(
			&v.ID,
			&v.SerialNumber,
			&v.MaskedPin,
			&v.VoucherType,
			&v.InitialAmountCents,
			&v.RemainingAmountCents,
			&v.Status,
			&v.ExpiresAt,
			&v.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("erro ao ler voucher do KeshPocket: %w", err)
		}

		// Se estiver ACTIVE mas a validade já passou no relógio, classificar como EXPIRED
		if v.Status == "ACTIVE" && !v.ExpiresAt.After(now) {
			v.Status = "EXPIRED"
		}

		if v.Status == "ACTIVE" && !v.ExpiresAt.After(soonCutoff) {
			v.ExpiringSoon = true
		}

		switch v.Status {
		case "ACTIVE", "FROZEN":
			resp.Active = append(resp.Active, v)
		case "REDEEMED", "SPLIT":
			resp.Used = append(resp.Used, v)
		default: // EXPIRED, CANCELLED
			resp.Expired = append(resp.Expired, v)
		}
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}
	return resp, nil
}

// MarkVoucherUsed permite ao titular marcar um EVENT_TICKET ou COUPON ativo no seu KeshPocket como REDEEMED,
// com validação estrita de propriedade (anti-IDOR), bloqueio pessimista FOR UPDATE NOWAIT e liquidação contábil.
func (s *VoucherService) MarkVoucherUsed(ctx context.Context, walletID, userPhone, serial string) error {
	walletID = strings.TrimSpace(walletID)
	serial = strings.TrimSpace(serial)
	phoneVars := normalizePocketPhones(userPhone)

	if serial == "" {
		return errors.New("serial_number obrigatório")
	}
	if walletID == "" && len(phoneVars) == 0 {
		return errors.New("identificação do titular obrigatória")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("falha ao iniciar transação: %w", err)
	}
	defer tx.Rollback(ctx)

	var v struct {
		ID                     string
		VoucherType            string
		Status                 string
		RemainingAmountCents   int64
		ExpiresAt              time.Time
		LockedMerchantWalletID *string
	}

	err = tx.QueryRow(ctx, `
		SELECT
			id::text,
			voucher_type,
			status,
			remaining_amount_cents,
			expires_at,
			locked_merchant_wallet_id::text
		FROM vouchers
		WHERE serial_number = $1
		  AND (
		      ($2 <> '' AND issued_by_wallet_id::text = $2)
		      OR (cardinality($3::text[]) > 0 AND (buyer_phone = ANY($3) OR recipient_phone = ANY($3)))
		  )
		FOR UPDATE NOWAIT
	`, serial, walletID, phoneVars).Scan(
		&v.ID,
		&v.VoucherType,
		&v.Status,
		&v.RemainingAmountCents,
		&v.ExpiresAt,
		&v.LockedMerchantWalletID,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("bilhete ou cupão não encontrado na sua carteira KeshPocket")
		}
		return fmt.Errorf("erro ao bloquear bilhete/cupão: %w", err)
	}

	if v.VoucherType != "EVENT_TICKET" && v.VoucherType != "COUPON" {
		return errors.New("apenas bilhetes de evento (EVENT_TICKET) ou cupões (COUPON) podem ser marcados diretamente como utilizados")
	}

	if v.Status == "ACTIVE" && !v.ExpiresAt.After(time.Now()) {
		_, _ = tx.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE id = $1", v.ID)
		_ = tx.Commit(ctx)
		return errors.New("este bilhete ou cupão já expirou")
	}

	if v.Status != "ACTIVE" {
		return fmt.Errorf("este bilhete ou cupão não está ativo (estado atual: %s)", v.Status)
	}

	now := time.Now()
	if _, err := tx.Exec(ctx, `
		UPDATE vouchers
		SET status = 'REDEEMED',
		    redeemed_cents = redeemed_cents + remaining_amount_cents,
		    remaining_amount_cents = 0,
		    redeemed_at = $1
		WHERE id = $2
	`, now, v.ID); err != nil {
		return fmt.Errorf("falha ao marcar bilhete/cupão como utilizado: %w", err)
	}

	// Liquidação contábil em partidas dobradas do valor custodiado no SYSTEM_ESCROW
	if v.RemainingAmountCents > 0 {
		var escrowWalletID string
		_ = tx.QueryRow(ctx, "SELECT id::text FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowWalletID)

		creditWalletID := ""
		if v.LockedMerchantWalletID != nil && *v.LockedMerchantWalletID != "" {
			creditWalletID = *v.LockedMerchantWalletID
		} else {
			_ = tx.QueryRow(ctx, "SELECT id::text FROM wallets WHERE owner_type = 'SYSTEM_REVENUE' LIMIT 1").Scan(&creditWalletID)
		}

		if escrowWalletID != "" && creditWalletID != "" && escrowWalletID != creditWalletID {
			firstLock, secondLock := escrowWalletID, creditWalletID
			if firstLock > secondLock {
				firstLock, secondLock = secondLock, firstLock
			}
			var dummy int64
			if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", firstLock).Scan(&dummy); err != nil {
				return fmt.Errorf("falha ao bloquear carteira contábil: %w", err)
			}
			if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", secondLock).Scan(&dummy); err != nil {
				return fmt.Errorf("falha ao bloquear carteira de destino: %w", err)
			}

			var escrowBal int64
			_ = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1", escrowWalletID).Scan(&escrowBal)
			if escrowBal < v.RemainingAmountCents {
				return errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para liquidar este bilhete/cupão")
			}

			if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", v.RemainingAmountCents, escrowWalletID); err != nil {
				return fmt.Errorf("falha ao debitar custódia central: %w", err)
			}
			if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", v.RemainingAmountCents, creditWalletID); err != nil {
				return fmt.Errorf("falha ao creditar carteira de destino: %w", err)
			}

			if _, err := tx.Exec(ctx, `
				INSERT INTO ledger_transactions (
					idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
					amount_cents, fee_cents, external_provider, external_reference, purpose
				) VALUES ($1, 'VOUCHER_REDEEM_MERCHANT', $2, $3, $4, $5, 0, 'INTERNAL', $6, $7)
			`, fmt.Sprintf("pocket_use_%s", v.ID), escrowWalletID, creditWalletID, v.ID, v.RemainingAmountCents, serial, "Utilização de bilhete/cupão KeshPocket"); err != nil {
				return fmt.Errorf("falha ao registar liquidação no livro-razão: %w", err)
			}
		}
	}

	return tx.Commit(ctx)
}
