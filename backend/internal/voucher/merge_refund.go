// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// MergeVouchersParams define os parâmetros para fusão (merge) de 2 a 10 KeshPins.
type MergeVouchersParams struct {
	Pins           []string `json:"pins"`
	TargetWalletID string   `json:"target_wallet_id,omitempty"`
	CreditToWallet bool     `json:"credit_to_wallet"`
	RecipientPhone string   `json:"recipient_phone,omitempty"`
	IdempotencyKey string   `json:"idempotency_key,omitempty"`
}

// MergeVouchersResult contém o resultado da fusão de KeshPins.
type MergeVouchersResult struct {
	MergedCount      int                  `json:"merged_count"`
	SourceSerials    []string             `json:"source_serials"`
	TotalAmountCents int64                `json:"total_amount_cents"`
	CreditedToWallet bool                 `json:"credited_to_wallet"`
	NewBalanceCents  int64                `json:"new_balance_cents,omitempty"`
	NewVoucher       *IssuedVoucherResult `json:"new_voucher,omitempty"`
}

// RefundVoucherParams define os parâmetros para reembolso parcial ou total de um resgate de comerciante.
type RefundVoucherParams struct {
	OriginalTransactionID string `json:"original_transaction_id"`
	MerchantWalletID      string `json:"merchant_wallet_id"`
	AmountCents           int64  `json:"amount_cents"`
	Reason                string `json:"reason,omitempty"`
	RecipientPhone        string `json:"recipient_phone,omitempty"`
	Mode                  string `json:"mode"` // NEW_VOUCHER | CREDIT_CUSTOMER_WALLET
	IdempotencyKey        string `json:"idempotency_key,omitempty"`
}

// RefundVoucherResult contém o resultado de um reembolso de voucher.
type RefundVoucherResult struct {
	RefundID              string               `json:"refund_id"`
	OriginalTransactionID string               `json:"original_transaction_id"`
	AmountCents           int64                `json:"amount_cents"`
	Mode                  string               `json:"mode"`
	ReplacementVoucher    *IssuedVoucherResult `json:"replacement_voucher,omitempty"`
	Status                string               `json:"status"`
}

// MergeVouchers funde de 2 a 10 KeshPins únicos numa única carteira ou num novo KeshPin
// herdando a data de expiração mais antiga dos vouchers de origem.
func (s *VoucherService) MergeVouchers(ctx context.Context, p MergeVouchersParams) (*MergeVouchersResult, error) {
	if len(p.Pins) < 2 || len(p.Pins) > 10 {
		return nil, errors.New("a fusão requer entre 2 e 10 KeshPins")
	}
	if p.CreditToWallet && strings.TrimSpace(p.TargetWalletID) == "" {
		return nil, errors.New("carteira de destino obrigatória quando credit_to_wallet é verdadeiro")
	}

	// Validar e deduplicar todos os PINs com algoritmo de Luhn antes de tocar na base de dados
	seen := make(map[string]struct{}, len(p.Pins))
	pinHashes := make([]string, 0, len(p.Pins))
	for i, rawPin := range p.Pins {
		cleanPin, valid := s.generator.CleanAndValidatePin(rawPin)
		if !valid {
			return nil, fmt.Errorf("o KeshPin #%d é inválido (falha no checksum de Luhn)", i+1)
		}
		pinHash := s.generator.HashPin(cleanPin)
		if _, exists := seen[pinHash]; exists {
			return nil, fmt.Errorf("KeshPin duplicado detetado na posição #%d", i+1)
		}
		seen[pinHash] = struct{}{}
		pinHashes = append(pinHashes, pinHash)
	}
	// Ordenação determinística dos hashes para evitar deadlocks em transações concorrentes
	sort.Strings(pinHashes)

	// Verificar idempotência no Redis com lock atómico SET NX EX
	if s.redis != nil && p.IdempotencyKey != "" {
		idempKey := fmt.Sprintf("idemp:merge:%s", p.IdempotencyKey)
		lockKey := fmt.Sprintf("idemp:lock:merge:%s", p.IdempotencyKey)
		if cached, err := s.redis.Get(ctx, idempKey).Result(); err == nil && cached != "" {
			var cachedRes MergeVouchersResult
			if err := json.Unmarshal([]byte(cached), &cachedRes); err == nil {
				return &cachedRes, nil
			}
		}
		if acquired, err := s.redis.SetNX(ctx, lockKey, "1", 30*time.Second).Result(); err == nil && !acquired {
			return nil, errors.New("operação de fusão idêntica já está em processamento; aguarde")
		} else if err == nil && acquired {
			defer s.redis.Del(context.Background(), lockKey)
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de fusão: %w", err)
	}
	defer tx.Rollback(ctx)

	type lockedVoucher struct {
		ID                   string
		SerialNumber         string
		RemainingAmountCents int64
		Status               string
		ExpiresAt            time.Time
		IssuedByWalletID     *string
	}

	// Bloquear todos os vouchers em ordem determinística com FOR UPDATE
	rows, err := tx.Query(ctx, `
		SELECT id, serial_number, remaining_amount_cents, status, expires_at, issued_by_wallet_id
		FROM vouchers
		WHERE pin_hash = ANY($1)
		ORDER BY pin_hash ASC
		FOR UPDATE
	`, pinHashes)
	if err != nil {
		return nil, fmt.Errorf("falha ao bloquear vouchers para fusão: %w", err)
	}

	locked := make([]lockedVoucher, 0, len(pinHashes))
	for rows.Next() {
		var lv lockedVoucher
		if err := rows.Scan(&lv.ID, &lv.SerialNumber, &lv.RemainingAmountCents, &lv.Status, &lv.ExpiresAt, &lv.IssuedByWalletID); err != nil {
			rows.Close()
			return nil, fmt.Errorf("falha ao ler voucher bloqueado: %w", err)
		}
		locked = append(locked, lv)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("erro durante leitura de vouchers para fusão: %w", err)
	}

	if len(locked) != len(pinHashes) {
		return nil, fmt.Errorf("apenas %d de %d KeshPins foram encontrados no sistema", len(locked), len(pinHashes))
	}

	now := time.Now()
	var totalAmountCents int64
	var earliestExpiresAt time.Time
	sourceSerials := make([]string, 0, len(locked))
	voucherIDs := make([]string, 0, len(locked))
	var originalIssuerWalletID string

	for i, lv := range locked {
		if lv.Status != "ACTIVE" {
			return nil, fmt.Errorf("o KeshPin %s não está ativo (estado atual: %s)", lv.SerialNumber, lv.Status)
		}
		if now.After(lv.ExpiresAt) {
			return nil, fmt.Errorf("o KeshPin %s está expirado", lv.SerialNumber)
		}
		if lv.RemainingAmountCents <= 0 {
			return nil, fmt.Errorf("o KeshPin %s não possui saldo disponível", lv.SerialNumber)
		}
		totalAmountCents += lv.RemainingAmountCents
		sourceSerials = append(sourceSerials, lv.SerialNumber)
		voucherIDs = append(voucherIDs, lv.ID)
		if i == 0 || lv.ExpiresAt.Before(earliestExpiresAt) {
			earliestExpiresAt = lv.ExpiresAt
		}
		if originalIssuerWalletID == "" && lv.IssuedByWalletID != nil && *lv.IssuedByWalletID != "" {
			originalIssuerWalletID = *lv.IssuedByWalletID
		}
	}

	// Marcar todos os vouchers de origem como SPLIT (saldo zerado)
	tag, err := tx.Exec(ctx, `
		UPDATE vouchers
		SET status = 'SPLIT',
		    split_to_change_cents = split_to_change_cents + remaining_amount_cents,
		    remaining_amount_cents = 0,
		    redeemed_at = $1
		WHERE id = ANY($2)
	`, now, voucherIDs)
	if err != nil {
		return nil, fmt.Errorf("falha ao marcar vouchers de origem como SPLIT: %w", err)
	}
	if tag.RowsAffected() != int64(len(voucherIDs)) {
		return nil, errors.New("nem todos os vouchers de origem puderam ser atualizados")
	}

	// Bloquear carteira central de custódia (SYSTEM_ESCROW)
	var escrowWalletID string
	var escrowBalance int64
	err = tx.QueryRow(ctx, `
		SELECT id, balance_cents
		FROM wallets
		WHERE owner_type = 'SYSTEM_ESCROW'
		LIMIT 1
		FOR UPDATE
	`).Scan(&escrowWalletID, &escrowBalance)
	if err != nil || escrowWalletID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}

	idempKey := p.IdempotencyKey
	if idempKey == "" {
		idempKey = fmt.Sprintf("merge_%s_%d", voucherIDs[0], now.UnixNano())
	}

	result := &MergeVouchersResult{
		MergedCount:      len(locked),
		SourceSerials:    sourceSerials,
		TotalAmountCents: totalAmountCents,
		CreditedToWallet: p.CreditToWallet,
	}

	if p.CreditToWallet {
		if escrowBalance < totalAmountCents {
			return nil, errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para crédito da fusão")
		}

		// Bloquear carteira de destino
		var targetBalance int64
		err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", p.TargetWalletID).Scan(&targetBalance)
		if err != nil {
			return nil, fmt.Errorf("carteira de destino não encontrada: %w", err)
		}

		if escrowWalletID != p.TargetWalletID {
			_, err = tx.Exec(ctx, `
				UPDATE wallets
				SET balance_cents = balance_cents - $1, updated_at = NOW()
				WHERE id = $2
			`, totalAmountCents, escrowWalletID)
			if err != nil {
				return nil, fmt.Errorf("falha ao debitar custódia central: %w", err)
			}

			_, err = tx.Exec(ctx, `
				UPDATE wallets
				SET balance_cents = balance_cents + $1, updated_at = NOW()
				WHERE id = $2
			`, totalAmountCents, p.TargetWalletID)
			if err != nil {
				return nil, fmt.Errorf("falha ao creditar carteira de destino: %w", err)
			}
			result.NewBalanceCents = targetBalance + totalAmountCents
		} else {
			result.NewBalanceCents = targetBalance
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'VOUCHER_MERGE_TO_WALLET', $2, $3, $4, $5, 0, 'INTERNAL', $6)
		`, idempKey, escrowWalletID, p.TargetWalletID, voucherIDs[0], totalAmountCents, strings.Join(sourceSerials, ","))
		if err != nil {
			return nil, fmt.Errorf("falha ao registrar fusão para carteira no livro-razão: %w", err)
		}
	} else {
		// Emitir 1 novo KeshPin consolidado herdando a validade mais antiga
		newPinData, err := s.generator.GeneratePin()
		if err != nil {
			return nil, fmt.Errorf("falha ao gerar novo KeshPin consolidado: %w", err)
		}

		if originalIssuerWalletID == "" {
			originalIssuerWalletID = escrowWalletID
		}

		metaJSON, _ := json.Marshal(map[string]interface{}{
			"merged_from_serials": sourceSerials,
			"merged_count":        len(sourceSerials),
		})

		var newVoucherID string
		var createdAt time.Time
		err = tx.QueryRow(ctx, `
			INSERT INTO vouchers (
				serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
				remaining_amount_cents, status, issued_by_wallet_id, parent_voucher_id,
				recipient_phone, metadata, expires_at
			) VALUES ($1, $2, $3, 'STANDARD_KESH', $4, $4, 'ACTIVE', $5, $6, $7, $8, $9)
			RETURNING id, created_at
		`, newPinData.SerialNumber, newPinData.PinHash, newPinData.MaskedPin,
			totalAmountCents, originalIssuerWalletID, voucherIDs[0],
			p.RecipientPhone, metaJSON, earliestExpiresAt).Scan(&newVoucherID, &createdAt)
		if err != nil {
			return nil, fmt.Errorf("falha ao criar novo KeshPin consolidado: %w", err)
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'VOUCHER_MERGE', $2, $2, $3, $4, 0, 'INTERNAL', $5)
		`, idempKey, escrowWalletID, newVoucherID, totalAmountCents, strings.Join(sourceSerials, ","))
		if err != nil {
			return nil, fmt.Errorf("falha ao registrar fusão no livro-razão: %w", err)
		}

		result.NewVoucher = &IssuedVoucherResult{
			ID:             newVoucherID,
			SerialNumber:   newPinData.SerialNumber,
			Pin:            newPinData.FormattedPin,
			MaskedPin:      newPinData.MaskedPin,
			AmountCents:    totalAmountCents,
			VoucherType:    "STANDARD_KESH",
			Status:         "ACTIVE",
			ExpiresAt:      earliestExpiresAt,
			CreatedAt:      createdAt,
			RecipientPhone: p.RecipientPhone,
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao concluir transação de fusão: %w", err)
	}

	if s.redis != nil && p.IdempotencyKey != "" {
		resBytes, _ := json.Marshal(result)
		s.redis.Set(ctx, fmt.Sprintf("idemp:merge:%s", p.IdempotencyKey), string(resBytes), 24*time.Hour)
	}

	return result, nil
}

// RefundVoucher processa um reembolso total ou parcial a partir de um resgate de comerciante
// (`VOUCHER_REDEEM_MERCHANT`), emitindo um novo KeshPin ou creditando a carteira do cliente.
func (s *VoucherService) RefundVoucher(ctx context.Context, p RefundVoucherParams) (*RefundVoucherResult, error) {
	p.OriginalTransactionID = strings.TrimSpace(p.OriginalTransactionID)
	p.MerchantWalletID = strings.TrimSpace(p.MerchantWalletID)
	p.Mode = strings.ToUpper(strings.TrimSpace(p.Mode))
	p.RecipientPhone = strings.TrimSpace(p.RecipientPhone)

	if p.OriginalTransactionID == "" {
		return nil, errors.New("o identificador da transação original é obrigatório")
	}
	if p.MerchantWalletID == "" {
		return nil, errors.New("a carteira do comerciante é obrigatória")
	}
	if p.Mode != "NEW_VOUCHER" && p.Mode != "CREDIT_CUSTOMER_WALLET" {
		return nil, fmt.Errorf("modo de reembolso inválido: %s (use NEW_VOUCHER ou CREDIT_CUSTOMER_WALLET)", p.Mode)
	}
	if p.Mode == "CREDIT_CUSTOMER_WALLET" && p.RecipientPhone == "" {
		return nil, errors.New("o telefone do cliente é obrigatório para reembolso em carteira")
	}

	// Verificar idempotência no Redis com lock atómico SET NX EX
	if s.redis != nil && p.IdempotencyKey != "" {
		idempKey := fmt.Sprintf("idemp:refund:%s", p.IdempotencyKey)
		lockKey := fmt.Sprintf("idemp:lock:refund:%s", p.IdempotencyKey)
		if cached, err := s.redis.Get(ctx, idempKey).Result(); err == nil && cached != "" {
			var cachedRes RefundVoucherResult
			if err := json.Unmarshal([]byte(cached), &cachedRes); err == nil {
				return &cachedRes, nil
			}
		}
		if acquired, err := s.redis.SetNX(ctx, lockKey, "1", 30*time.Second).Result(); err == nil && !acquired {
			return nil, errors.New("reembolso idêntico já está em processamento; aguarde")
		} else if err == nil && acquired {
			defer s.redis.Del(context.Background(), lockKey)
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação de reembolso: %w", err)
	}
	defer tx.Rollback(ctx)

	// 1. Validar que a transação original VOUCHER_REDEEM_MERCHANT pertence à carteira do comerciante
	var origTx struct {
		ID             string
		CreditWalletID string
		VoucherID      *string
		AmountCents    int64
	}
	err = tx.QueryRow(ctx, `
		SELECT id, credit_wallet_id, voucher_id, amount_cents
		FROM ledger_transactions
		WHERE id = $1
		  AND tx_type = 'VOUCHER_REDEEM_MERCHANT'
		  AND credit_wallet_id = $2
	`, p.OriginalTransactionID, p.MerchantWalletID).Scan(
		&origTx.ID, &origTx.CreditWalletID, &origTx.VoucherID, &origTx.AmountCents,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("transação original de resgate não encontrada para esta carteira de comerciante")
		}
		return nil, fmt.Errorf("erro ao validar transação original: %w", err)
	}

	refundAmount := p.AmountCents
	if refundAmount <= 0 {
		refundAmount = origTx.AmountCents
	}
	if refundAmount <= 0 || refundAmount > origTx.AmountCents {
		return nil, fmt.Errorf("valor de reembolso inválido (original: %d centavos, solicitado: %d centavos)", origTx.AmountCents, refundAmount)
	}

	// Prevenir sobre-reembolso verificando reembolsos anteriores para esta mesma transação
	var alreadyRefunded int64
	err = tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(amount_cents), 0)
		FROM ledger_transactions
		WHERE tx_type = 'VOUCHER_REFUND'
		  AND external_reference = $1
	`, p.OriginalTransactionID).Scan(&alreadyRefunded)
	if err != nil {
		return nil, fmt.Errorf("falha ao verificar histórico de reembolsos: %w", err)
	}
	if alreadyRefunded+refundAmount > origTx.AmountCents {
		return nil, fmt.Errorf("valor excede o saldo reembolsável da transação (já reembolsado: %d, disponível: %d centavos)",
			alreadyRefunded, origTx.AmountCents-alreadyRefunded)
	}

	// 2. Bloquear carteira do comerciante e verificar saldo suficiente
	var merchantBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", p.MerchantWalletID).Scan(&merchantBalance)
	if err != nil {
		return nil, fmt.Errorf("carteira do comerciante não encontrada: %w", err)
	}
	if merchantBalance < refundAmount {
		return nil, fmt.Errorf("saldo insuficiente na carteira do comerciante para reembolso (disponível: %d, solicitado: %d centavos)",
			merchantBalance, refundAmount)
	}

	// 3. Bloquear SYSTEM_ESCROW
	var escrowWalletID string
	err = tx.QueryRow(ctx, `
		SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE
	`).Scan(&escrowWalletID)
	if err != nil || escrowWalletID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}

	// 4. Debitar carteira do comerciante
	_, err = tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = balance_cents - $1, updated_at = NOW()
		WHERE id = $2
	`, refundAmount, p.MerchantWalletID)
	if err != nil {
		return nil, fmt.Errorf("falha ao debitar carteira do comerciante: %w", err)
	}

	now := time.Now()
	idempKey := p.IdempotencyKey
	if idempKey == "" {
		idempKey = fmt.Sprintf("refund_%s_%d", p.OriginalTransactionID, now.UnixNano())
	}

	res := &RefundVoucherResult{
		OriginalTransactionID: p.OriginalTransactionID,
		AmountCents:           refundAmount,
		Mode:                  p.Mode,
		Status:                "COMPLETED",
	}

	if p.Mode == "NEW_VOUCHER" {
		// Creditar custódia central para lastrear o novo KeshPin de reembolso
		if escrowWalletID != p.MerchantWalletID {
			_, err = tx.Exec(ctx, `
				UPDATE wallets
				SET balance_cents = balance_cents + $1, updated_at = NOW()
				WHERE id = $2
			`, refundAmount, escrowWalletID)
			if err != nil {
				return nil, fmt.Errorf("falha ao creditar custódia central SYSTEM_ESCROW: %w", err)
			}
		}

		pinData, err := s.generator.GeneratePin()
		if err != nil {
			return nil, fmt.Errorf("falha ao gerar KeshPin de reembolso: %w", err)
		}

		expiresAt := now.AddDate(1, 0, 0)
		metaJSON, _ := json.Marshal(map[string]interface{}{
			"refund_of_tx": p.OriginalTransactionID,
			"reason":       p.Reason,
		})

		var newVoucherID string
		var createdAt time.Time
		err = tx.QueryRow(ctx, `
			INSERT INTO vouchers (
				serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
				remaining_amount_cents, status, issued_by_wallet_id, parent_voucher_id,
				recipient_phone, metadata, expires_at
			) VALUES ($1, $2, $3, 'STANDARD_KESH', $4, $4, 'ACTIVE', $5, $6, $7, $8, $9)
			RETURNING id, created_at
		`, pinData.SerialNumber, pinData.PinHash, pinData.MaskedPin,
			refundAmount, p.MerchantWalletID, origTx.VoucherID,
			p.RecipientPhone, metaJSON, expiresAt).Scan(&newVoucherID, &createdAt)
		if err != nil {
			return nil, fmt.Errorf("falha ao emitir KeshPin de reembolso: %w", err)
		}

		err = tx.QueryRow(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'VOUCHER_REFUND', $2, $3, $4, $5, 0, 'INTERNAL', $6)
			RETURNING id
		`, idempKey, p.MerchantWalletID, escrowWalletID, newVoucherID, refundAmount, p.OriginalTransactionID).Scan(&res.RefundID)
		if err != nil {
			return nil, fmt.Errorf("falha ao registrar reembolso no livro-razão: %w", err)
		}

		res.ReplacementVoucher = &IssuedVoucherResult{
			ID:             newVoucherID,
			SerialNumber:   pinData.SerialNumber,
			Pin:            pinData.FormattedPin,
			MaskedPin:      pinData.MaskedPin,
			AmountCents:    refundAmount,
			VoucherType:    "STANDARD_KESH",
			Status:         "ACTIVE",
			ExpiresAt:      expiresAt,
			CreatedAt:      createdAt,
			RecipientPhone: p.RecipientPhone,
		}
	} else {
		// CREDIT_CUSTOMER_WALLET: localizar carteira ativa do cliente pelo telefone
		variations := phoneVariationsForLookup(p.RecipientPhone)
		var customerWalletID string
		err = tx.QueryRow(ctx, `
			SELECT w.id
			FROM wallets w
			LEFT JOIN users u ON u.id = w.user_id
			WHERE (w.phone_number = ANY($1) OR u.phone_number = ANY($1))
			  AND w.owner_type = 'CONSUMER'
			ORDER BY w.created_at ASC
			LIMIT 1
			FOR UPDATE OF w
		`, variations).Scan(&customerWalletID)
		if err != nil {
			return nil, errors.New("carteira de cliente não encontrada para o telefone informado")
		}

		_, err = tx.Exec(ctx, `
			UPDATE wallets
			SET balance_cents = balance_cents + $1, updated_at = NOW()
			WHERE id = $2
		`, refundAmount, customerWalletID)
		if err != nil {
			return nil, fmt.Errorf("falha ao creditar carteira do cliente: %w", err)
		}

		err = tx.QueryRow(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'VOUCHER_REFUND', $2, $3, $4, $5, 0, 'INTERNAL', $6)
			RETURNING id
		`, idempKey, p.MerchantWalletID, customerWalletID, origTx.VoucherID, refundAmount, p.OriginalTransactionID).Scan(&res.RefundID)
		if err != nil {
			return nil, fmt.Errorf("falha ao registrar reembolso no livro-razão: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao efetivar reembolso: %w", err)
	}

	if s.redis != nil && p.IdempotencyKey != "" {
		resBytes, _ := json.Marshal(res)
		s.redis.Set(ctx, fmt.Sprintf("idemp:refund:%s", p.IdempotencyKey), string(resBytes), 24*time.Hour)
	}

	return res, nil
}

// VoidAgentVoucher permite ao agente POS anular (Hot-Cancel) um voucher ATIVO emitido
// pela mesma carteira dentro da janela de 30 minutos após emissão, reembolsando o float.
func (s *VoucherService) VoidAgentVoucher(ctx context.Context, agentWalletID, serial, reason string) error {
	agentWalletID = strings.TrimSpace(agentWalletID)
	serial = strings.TrimSpace(serial)
	reason = strings.TrimSpace(reason)

	if agentWalletID == "" || serial == "" {
		return errors.New("carteira do agente e número de série são obrigatórios")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("falha ao iniciar transação de anulação: %w", err)
	}
	defer tx.Rollback(ctx)

	var v struct {
		ID                   string
		RemainingAmountCents int64
		Status               string
		IssuedByWalletID     *string
		CreatedAt            time.Time
	}

	err = tx.QueryRow(ctx, `
		SELECT id, remaining_amount_cents, status, issued_by_wallet_id, created_at
		FROM vouchers
		WHERE serial_number = $1
		FOR UPDATE
	`, serial).Scan(&v.ID, &v.RemainingAmountCents, &v.Status, &v.IssuedByWalletID, &v.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("voucher não encontrado")
		}
		return fmt.Errorf("erro ao consultar voucher para anulação: %w", err)
	}

	if v.IssuedByWalletID == nil || *v.IssuedByWalletID != agentWalletID {
		return errors.New("não autorizado: este voucher não foi emitido por esta carteira de agente")
	}
	if v.Status != "ACTIVE" {
		return fmt.Errorf("apenas vouchers no estado ACTIVE podem ser anulados pelo agente (estado atual: %s)", v.Status)
	}
	if time.Since(v.CreatedAt) > 30*time.Minute {
		return errors.New("janela de anulação expirada: vouchers só podem ser anulados até 30 minutos após a emissão")
	}

	_, err = tx.Exec(ctx, `
		UPDATE vouchers
		SET status = 'CANCELLED',
		    refunded_cents = refunded_cents + remaining_amount_cents,
		    remaining_amount_cents = 0,
		    redeemed_at = NOW()
		WHERE id = $1
	`, v.ID)
	if err != nil {
		return fmt.Errorf("falha ao cancelar voucher: %w", err)
	}

	if v.RemainingAmountCents > 0 {
		var escrowID string
		var escrowBal int64
		err = tx.QueryRow(ctx, `
			SELECT id, balance_cents
			FROM wallets
			WHERE owner_type = 'SYSTEM_ESCROW'
			LIMIT 1
			FOR UPDATE
		`).Scan(&escrowID, &escrowBal)
		if err != nil || escrowID == "" {
			return errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
		}

		if agentWalletID != escrowID {
			if escrowBal < v.RemainingAmountCents {
				return errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para reembolso")
			}

			_, err = tx.Exec(ctx, `
				UPDATE wallets
				SET balance_cents = balance_cents - $1, updated_at = NOW()
				WHERE id = $2
			`, v.RemainingAmountCents, escrowID)
			if err != nil {
				return fmt.Errorf("falha ao debitar custódia central: %w", err)
			}

			_, err = tx.Exec(ctx, `
				UPDATE wallets
				SET balance_cents = balance_cents + $1, updated_at = NOW()
				WHERE id = $2
			`, v.RemainingAmountCents, agentWalletID)
			if err != nil {
				return fmt.Errorf("falha ao reembolsar carteira do agente: %w", err)
			}
		}

		extRef := "AGENT_VOID"
		if reason != "" {
			extRef = fmt.Sprintf("AGENT_VOID: %s", reason)
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'HOT_CANCEL_REFUND', $2, $3, $4, $5, 0, 'INTERNAL', $6)
		`, fmt.Sprintf("agent_void_%s", v.ID), escrowID, agentWalletID, v.ID, v.RemainingAmountCents, extRef)
		if err != nil {
			return fmt.Errorf("falha ao registrar anulação no livro-razão: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("falha ao efetivar anulação do agente: %w", err)
	}
	return nil
}

// ReprintAgentVoucher devolve os metadados públicos de um voucher emitido pela carteira do agente
// para segunda via de recibo, sem gerar um novo PIN.
func (s *VoucherService) ReprintAgentVoucher(ctx context.Context, agentWalletID, serial string) (*VoucherPublicInfo, error) {
	agentWalletID = strings.TrimSpace(agentWalletID)
	serial = strings.TrimSpace(serial)
	if agentWalletID == "" || serial == "" {
		return nil, errors.New("voucher não encontrado")
	}

	var v VoucherPublicInfo
	err := s.pool.QueryRow(ctx, `
		SELECT serial_number, masked_pin, voucher_type, initial_amount_cents,
		       remaining_amount_cents, status, expires_at, created_at
		FROM vouchers
		WHERE serial_number = $1 AND issued_by_wallet_id = $2
	`, serial, agentWalletID).Scan(
		&v.SerialNumber, &v.MaskedPin, &v.VoucherType, &v.InitialAmountCents,
		&v.RemainingAmountCents, &v.Status, &v.ExpiresAt, &v.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("voucher não encontrado para esta carteira de agente")
		}
		return nil, err
	}
	return &v, nil
}

func phoneVariationsForLookup(raw string) []string {
	clean := strings.TrimSpace(raw)
	digits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(clean, " ", ""), "-", ""), "+", "")
	if strings.HasPrefix(digits, "258") && len(digits) == 12 {
		return []string{"+" + digits, digits, digits[3:]}
	}
	if len(digits) == 9 && strings.HasPrefix(digits, "8") {
		return []string{"+258" + digits, "258" + digits, digits}
	}
	return []string{clean}
}
