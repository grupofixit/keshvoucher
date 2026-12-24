// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// EscrowOrder representa uma transação P2P com retenção em custódia até confirmação de entrega (N-03).
type EscrowOrder struct {
	ID               string     `json:"id"`
	BuyerUserID      string     `json:"buyer_user_id"`
	BuyerWalletID    string     `json:"buyer_wallet_id"`
	BuyerName        string     `json:"buyer_name"`
	BuyerMaskedName  string     `json:"buyer_masked_name"`
	SellerUserID     string     `json:"seller_user_id"`
	SellerWalletID   string     `json:"seller_wallet_id"`
	SellerName       string     `json:"seller_name"`
	SellerMaskedName string     `json:"seller_masked_name"`
	Title            string     `json:"title"`
	Conditions       string     `json:"conditions"`
	AmountCents      int64      `json:"amount_cents"`
	Status           string     `json:"status"` // FUNDED | RELEASED | DISPUTED | REFUNDED
	DisputeReason    string     `json:"dispute_reason,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
	ResolvedAt       *time.Time `json:"resolved_at,omitempty"`
}

func (s *TopupService) getSystemEscrowWalletID(ctx context.Context) (string, error) {
	var escrowID string
	err := s.pool.QueryRow(ctx, `
		SELECT id::TEXT
		FROM wallets
		WHERE owner_type = 'SYSTEM_ESCROW'
		ORDER BY created_at ASC
		LIMIT 1
	`).Scan(&escrowID)
	if err != nil || strings.TrimSpace(escrowID) == "" {
		return "", errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	return escrowID, nil
}

// CreateAndFundEscrow resolve o vendedor, retém atomicamente os fundos do comprador em SYSTEM_ESCROW
// (FOR UPDATE NOWAIT ordenado por UUID, tx_type = 'ESCROW_LOCK'), cria a ordem FUNDED e notifica ambas as partes (N-03).
func (s *TopupService) CreateAndFundEscrow(
	ctx context.Context,
	buyerUserID, buyerWalletID, sellerIdentifier, title, conditions string,
	amountCents int64,
	idempKey string,
) (*EscrowOrder, error) {
	buyerUserID = strings.TrimSpace(buyerUserID)
	buyerWalletID = strings.TrimSpace(buyerWalletID)
	sellerIdentifier = strings.TrimSpace(sellerIdentifier)
	title = strings.TrimSpace(title)
	conditions = strings.TrimSpace(conditions)
	idempKey = strings.TrimSpace(idempKey)

	if buyerUserID == "" || buyerWalletID == "" {
		return nil, errors.New("buyer_user_id e buyer_wallet_id são obrigatórios")
	}
	if sellerIdentifier == "" {
		return nil, errors.New("informe o @username, ID Mãe de 6 dígitos ou telemóvel do vendedor")
	}
	if len(title) < 3 || len(title) > 150 {
		return nil, errors.New("o título do acordo Escrow deve ter entre 3 e 150 caracteres")
	}
	if amountCents <= 0 {
		return nil, errors.New("o valor do Escrow deve ser superior a zero")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	buyerName, err := s.verifyPersonalWalletOwnership(ctx, buyerUserID, buyerWalletID)
	if err != nil {
		return nil, err
	}

	seller, err := s.resolveKeshUserByIdentifier(ctx, sellerIdentifier)
	if err != nil {
		return nil, errors.New("vendedor não encontrado (verifique @username, ID Mãe de 6 dígitos ou telemóvel)")
	}
	if seller.UserID == buyerUserID || seller.WalletID == buyerWalletID {
		return nil, errors.New("não pode criar uma custódia Escrow consigo próprio")
	}
	if seller.WalletID == "" {
		return nil, errors.New("o vendedor selecionado não possui carteira ativa para receber pagamentos")
	}

	systemEscrowID, err := s.getSystemEscrowWalletID(ctx)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Bloqueio determinístico por UUID com FOR UPDATE NOWAIT
	firstID, secondID := buyerWalletID, systemEscrowID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}
	if firstID != secondID {
		if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
			return nil, fmt.Errorf("custódia central temporariamente ocupada: %w", err)
		}
	} else {
		bal2 = bal1
	}

	buyerBal := bal1
	if firstID != buyerWalletID {
		buyerBal = bal2
	}
	if buyerBal < amountCents {
		return nil, fmt.Errorf("saldo insuficiente para financiar o Escrow (%s MT disponível)", formatMZN(buyerBal))
	}

	if buyerWalletID != systemEscrowID {
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2::UUID", amountCents, buyerWalletID); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2::UUID", amountCents, systemEscrowID); err != nil {
			return nil, err
		}
	}

	now := time.Now().UTC()
	fp := computeTxFingerprint(idempKey, "ESCROW_LOCK", amountCents, now)
	purpose := fmt.Sprintf("Escrow P2P retido: %s", title)

	var lockTxID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'ESCROW_LOCK', $2::UUID, $3::UUID, $4, 0, 'INTERNAL', $5, $6, 'WEB', $7, $8)
		RETURNING id::TEXT
	`, idempKey, buyerWalletID, systemEscrowID, amountCents, fp, purpose, fp, now).Scan(&lockTxID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar retenção Escrow no livro-razão (verifique X-Idempotency-Key): %w", err)
	}

	var order EscrowOrder
	err = tx.QueryRow(ctx, `
		INSERT INTO escrow_orders (
			buyer_user_id, buyer_wallet_id, seller_user_id, seller_wallet_id,
			title, conditions, amount_cents, status
		) VALUES ($1::UUID, $2::UUID, $3::UUID, $4::UUID, $5, $6, $7, 'FUNDED')
		RETURNING id::TEXT, buyer_user_id::TEXT, buyer_wallet_id::TEXT,
		          seller_user_id::TEXT, seller_wallet_id::TEXT,
		          title, COALESCE(conditions, ''), amount_cents, status,
		          COALESCE(dispute_reason, ''), created_at, updated_at, resolved_at
	`, buyerUserID, buyerWalletID, seller.UserID, seller.WalletID, title, conditions, amountCents).Scan(
		&order.ID, &order.BuyerUserID, &order.BuyerWalletID,
		&order.SellerUserID, &order.SellerWalletID,
		&order.Title, &order.Conditions, &order.AmountCents, &order.Status,
		&order.DisputeReason, &order.CreatedAt, &order.UpdatedAt, &order.ResolvedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar ordem Escrow P2P: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	order.BuyerName = buyerName
	order.BuyerMaskedName = MaskFullName(buyerName)
	order.SellerName = seller.FullName
	order.SellerMaskedName = MaskFullName(seller.FullName)

	amtStr := formatMZN(amountCents)
	s.CreateNotification(
		ctx,
		buyerUserID,
		"Escrow P2P financiado",
		fmt.Sprintf("%s MT ficaram protegidos em custódia para \"%s\" com %s. Liberta os fundos apenas após receberes a entrega.", amtStr, title, order.SellerMaskedName),
		"TRANSACTION_ESCROW",
	)
	s.CreateNotification(
		ctx,
		seller.UserID,
		"Novo pagamento em Escrow garantido",
		fmt.Sprintf("%s depositou %s MT em custódia Kesh para \"%s\". Podes avançar com a entrega em segurança.", order.BuyerMaskedName, amtStr, title),
		"TRANSACTION_ESCROW",
	)

	return &order, nil
}

// ListUserEscrows lista todas as ordens Escrow P2P em que o utilizador é comprador ou vendedor (N-03).
func (s *TopupService) ListUserEscrows(ctx context.Context, userID string) ([]EscrowOrder, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	rows, err := s.pool.Query(ctx, `
		SELECT e.id::TEXT,
		       e.buyer_user_id::TEXT,
		       e.buyer_wallet_id::TEXT,
		       bu.full_name,
		       e.seller_user_id::TEXT,
		       e.seller_wallet_id::TEXT,
		       su.full_name,
		       e.title,
		       COALESCE(e.conditions, ''),
		       e.amount_cents,
		       e.status,
		       COALESCE(e.dispute_reason, ''),
		       e.created_at,
		       e.updated_at,
		       e.resolved_at
		FROM escrow_orders e
		JOIN users bu ON bu.id = e.buyer_user_id
		JOIN users su ON su.id = e.seller_user_id
		WHERE e.buyer_user_id = $1::UUID OR e.seller_user_id = $1::UUID
		ORDER BY e.created_at DESC
		LIMIT 100
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar ordens Escrow: %w", err)
	}
	defer rows.Close()

	list := make([]EscrowOrder, 0)
	for rows.Next() {
		var o EscrowOrder
		if err := rows.Scan(
			&o.ID,
			&o.BuyerUserID,
			&o.BuyerWalletID,
			&o.BuyerName,
			&o.SellerUserID,
			&o.SellerWalletID,
			&o.SellerName,
			&o.Title,
			&o.Conditions,
			&o.AmountCents,
			&o.Status,
			&o.DisputeReason,
			&o.CreatedAt,
			&o.UpdatedAt,
			&o.ResolvedAt,
		); err != nil {
			return nil, err
		}
		o.BuyerName = strings.TrimSpace(o.BuyerName)
		o.SellerName = strings.TrimSpace(o.SellerName)
		o.BuyerMaskedName = MaskFullName(o.BuyerName)
		o.SellerMaskedName = MaskFullName(o.SellerName)
		list = append(list, o)
	}
	return list, rows.Err()
}

// ReleaseEscrow permite exclusivamente ao comprador libertar os fundos de um Escrow FUNDED
// de SYSTEM_ESCROW para a carteira do vendedor (tx_type = 'ESCROW_RELEASE') (N-03).
func (s *TopupService) ReleaseEscrow(ctx context.Context, buyerUserID, escrowID, idempKey string) (*EscrowOrder, error) {
	buyerUserID = strings.TrimSpace(buyerUserID)
	escrowID = strings.TrimSpace(escrowID)
	idempKey = strings.TrimSpace(idempKey)

	if buyerUserID == "" || escrowID == "" {
		return nil, errors.New("buyer_user_id e escrow_id são obrigatórios")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	systemEscrowID, err := s.getSystemEscrowWalletID(ctx)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var o EscrowOrder
	err = tx.QueryRow(ctx, `
		SELECT id::TEXT, buyer_user_id::TEXT, buyer_wallet_id::TEXT,
		       seller_user_id::TEXT, seller_wallet_id::TEXT,
		       title, COALESCE(conditions, ''), amount_cents, status,
		       COALESCE(dispute_reason, ''), created_at, updated_at, resolved_at
		FROM escrow_orders
		WHERE id = $1::UUID
		FOR UPDATE NOWAIT
	`, escrowID).Scan(
		&o.ID, &o.BuyerUserID, &o.BuyerWalletID,
		&o.SellerUserID, &o.SellerWalletID,
		&o.Title, &o.Conditions, &o.AmountCents, &o.Status,
		&o.DisputeReason, &o.CreatedAt, &o.UpdatedAt, &o.ResolvedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("ordem Escrow não encontrada")
		}
		return nil, fmt.Errorf("falha ao bloquear ordem Escrow: %w", err)
	}
	if o.BuyerUserID != buyerUserID {
		return nil, errors.New("apenas o comprador pode confirmar a entrega e libertar os fundos do Escrow")
	}
	if o.Status != "FUNDED" {
		return nil, fmt.Errorf("apenas ordens Escrow em estado FUNDED podem ser libertadas (estado atual: %s)", o.Status)
	}

	// Bloqueio determinístico por UUID com FOR UPDATE NOWAIT
	firstID, secondID := systemEscrowID, o.SellerWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}
	if firstID != secondID {
		if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
			return nil, fmt.Errorf("carteira do vendedor temporariamente ocupada: %w", err)
		}
	} else {
		bal2 = bal1
	}

	escrowBal := bal1
	if firstID != systemEscrowID {
		escrowBal = bal2
	}
	if escrowBal < o.AmountCents {
		return nil, errors.New("custódia central com saldo insuficiente para liquidar Escrow")
	}

	if systemEscrowID != o.SellerWalletID {
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2::UUID", o.AmountCents, systemEscrowID); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2::UUID", o.AmountCents, o.SellerWalletID); err != nil {
			return nil, err
		}
	}

	now := time.Now().UTC()
	fp := computeTxFingerprint(idempKey, "ESCROW_RELEASE", o.AmountCents, now)
	purpose := fmt.Sprintf("Escrow P2P libertado: %s", o.Title)
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'ESCROW_RELEASE', $2::UUID, $3::UUID, $4, 0, 'INTERNAL', $5, $6, 'WEB', $7, $8)
	`, idempKey, systemEscrowID, o.SellerWalletID, o.AmountCents, "ESC_"+o.ID[:8], purpose, fp, now); err != nil {
		return nil, fmt.Errorf("falha ao registar libertação Escrow no ledger: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		UPDATE escrow_orders
		SET status = 'RELEASED', updated_at = $2, resolved_at = $2
		WHERE id = $1::UUID
	`, o.ID, now); err != nil {
		return nil, err
	}

	_ = tx.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", o.BuyerUserID).Scan(&o.BuyerName)
	_ = tx.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", o.SellerUserID).Scan(&o.SellerName)

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	o.Status = "RELEASED"
	o.UpdatedAt = now
	o.ResolvedAt = &now
	o.BuyerMaskedName = MaskFullName(o.BuyerName)
	o.SellerMaskedName = MaskFullName(o.SellerName)

	amtStr := formatMZN(o.AmountCents)
	s.CreateNotification(
		ctx,
		o.BuyerUserID,
		"Escrow libertado com sucesso",
		fmt.Sprintf("Confirmaste a entrega de \"%s\" e %s MT foram libertados para %s.", o.Title, amtStr, o.SellerMaskedName),
		"TRANSACTION_ESCROW",
	)
	s.CreateNotification(
		ctx,
		o.SellerUserID,
		"Fundos de Escrow recebidos!",
		fmt.Sprintf("%s confirmou a entrega de \"%s\"! +%s MT foram creditados na tua carteira.", o.BuyerMaskedName, o.Title, amtStr),
		"TRANSACTION_ESCROW",
	)

	return &o, nil
}

// DisputeEscrow permite ao comprador ou vendedor abrir uma disputa sobre um Escrow FUNDED,
// alterando o estado para DISPUTED, registando em maker_checker_requests (ESCROW_DISPUTE) e notificando ambos (N-03).
func (s *TopupService) DisputeEscrow(ctx context.Context, actorUserID, escrowID, reason string) (*EscrowOrder, error) {
	actorUserID = strings.TrimSpace(actorUserID)
	escrowID = strings.TrimSpace(escrowID)
	reason = strings.TrimSpace(reason)

	if actorUserID == "" || escrowID == "" {
		return nil, errors.New("actor_user_id e escrow_id são obrigatórios")
	}
	if len(reason) < 5 {
		return nil, errors.New("descreva o motivo da disputa (mínimo 5 caracteres)")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var o EscrowOrder
	err = tx.QueryRow(ctx, `
		SELECT id::TEXT, buyer_user_id::TEXT, buyer_wallet_id::TEXT,
		       seller_user_id::TEXT, seller_wallet_id::TEXT,
		       title, COALESCE(conditions, ''), amount_cents, status,
		       COALESCE(dispute_reason, ''), created_at, updated_at, resolved_at
		FROM escrow_orders
		WHERE id = $1::UUID
		FOR UPDATE NOWAIT
	`, escrowID).Scan(
		&o.ID, &o.BuyerUserID, &o.BuyerWalletID,
		&o.SellerUserID, &o.SellerWalletID,
		&o.Title, &o.Conditions, &o.AmountCents, &o.Status,
		&o.DisputeReason, &o.CreatedAt, &o.UpdatedAt, &o.ResolvedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("ordem Escrow não encontrada")
		}
		return nil, fmt.Errorf("falha ao bloquear ordem Escrow: %w", err)
	}
	if actorUserID != o.BuyerUserID && actorUserID != o.SellerUserID {
		return nil, errors.New("apenas o comprador ou o vendedor deste Escrow podem abrir uma disputa")
	}
	if o.Status != "FUNDED" {
		return nil, fmt.Errorf("apenas ordens Escrow em estado FUNDED podem entrar em disputa (estado atual: %s)", o.Status)
	}

	now := time.Now().UTC()
	if _, err := tx.Exec(ctx, `
		UPDATE escrow_orders
		SET status = 'DISPUTED', dispute_reason = $2, updated_at = $3
		WHERE id = $1::UUID
	`, o.ID, reason, now); err != nil {
		return nil, err
	}

	payloadBytes, _ := json.Marshal(map[string]any{
		"escrow_id":      o.ID,
		"buyer_user_id":  o.BuyerUserID,
		"seller_user_id": o.SellerUserID,
		"amount_cents":   o.AmountCents,
		"title":          o.Title,
		"disputed_by":    actorUserID,
	})
	if _, err := tx.Exec(ctx, `
		INSERT INTO maker_checker_requests (
			action_type, payload, reason, maker_user_id, status
		) VALUES ('ESCROW_DISPUTE', $1::jsonb, $2, $3::UUID, 'PENDING')
	`, string(payloadBytes), reason, actorUserID); err != nil {
		return nil, fmt.Errorf("falha ao encaminhar disputa Escrow para Maker-Checker: %w", err)
	}

	_ = tx.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", o.BuyerUserID).Scan(&o.BuyerName)
	_ = tx.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", o.SellerUserID).Scan(&o.SellerName)

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	o.Status = "DISPUTED"
	o.DisputeReason = reason
	o.UpdatedAt = now
	o.BuyerMaskedName = MaskFullName(o.BuyerName)
	o.SellerMaskedName = MaskFullName(o.SellerName)

	msg := fmt.Sprintf("O Escrow \"%s\" (%s MT) foi colocado em disputa para mediação da equipa KeshVoucher. Motivo: %s", o.Title, formatMZN(o.AmountCents), reason)
	s.CreateNotification(ctx, o.BuyerUserID, "Disputa aberta no Escrow", msg, "TRANSACTION_ESCROW")
	s.CreateNotification(ctx, o.SellerUserID, "Disputa aberta no Escrow", msg, "TRANSACTION_ESCROW")

	return &o, nil
}

// RefundEscrow permite ao vendedor (cancelamento voluntário) ou ao SUPER_ADMIN (resolução de disputa)
// devolver os fundos retidos em SYSTEM_ESCROW para a carteira do comprador (tx_type = 'ESCROW_REFUND') (N-03).
func (s *TopupService) RefundEscrow(ctx context.Context, actorUserID string, isAdmin bool, escrowID, idempKey string) (*EscrowOrder, error) {
	actorUserID = strings.TrimSpace(actorUserID)
	escrowID = strings.TrimSpace(escrowID)
	idempKey = strings.TrimSpace(idempKey)

	if actorUserID == "" || escrowID == "" {
		return nil, errors.New("actor_user_id e escrow_id são obrigatórios")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	systemEscrowID, err := s.getSystemEscrowWalletID(ctx)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var o EscrowOrder
	err = tx.QueryRow(ctx, `
		SELECT id::TEXT, buyer_user_id::TEXT, buyer_wallet_id::TEXT,
		       seller_user_id::TEXT, seller_wallet_id::TEXT,
		       title, COALESCE(conditions, ''), amount_cents, status,
		       COALESCE(dispute_reason, ''), created_at, updated_at, resolved_at
		FROM escrow_orders
		WHERE id = $1::UUID
		FOR UPDATE NOWAIT
	`, escrowID).Scan(
		&o.ID, &o.BuyerUserID, &o.BuyerWalletID,
		&o.SellerUserID, &o.SellerWalletID,
		&o.Title, &o.Conditions, &o.AmountCents, &o.Status,
		&o.DisputeReason, &o.CreatedAt, &o.UpdatedAt, &o.ResolvedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("ordem Escrow não encontrada")
		}
		return nil, fmt.Errorf("falha ao bloquear ordem Escrow: %w", err)
	}
	if o.Status != "FUNDED" && o.Status != "DISPUTED" {
		return nil, fmt.Errorf("apenas ordens Escrow FUNDED ou DISPUTED podem ser reembolsadas (estado atual: %s)", o.Status)
	}
	if !isAdmin && actorUserID != o.SellerUserID {
		return nil, errors.New("apenas o vendedor (desistência voluntária) ou um administrador (resolução de disputa) podem reembolsar o Escrow ao comprador")
	}

	// Bloqueio determinístico por UUID com FOR UPDATE NOWAIT
	firstID, secondID := systemEscrowID, o.BuyerWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}
	if firstID != secondID {
		if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
			return nil, fmt.Errorf("carteira do comprador temporariamente ocupada: %w", err)
		}
	} else {
		bal2 = bal1
	}

	escrowBal := bal1
	if firstID != systemEscrowID {
		escrowBal = bal2
	}
	if escrowBal < o.AmountCents {
		return nil, errors.New("custódia central com saldo insuficiente para reembolsar Escrow")
	}

	if systemEscrowID != o.BuyerWalletID {
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2::UUID", o.AmountCents, systemEscrowID); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2::UUID", o.AmountCents, o.BuyerWalletID); err != nil {
			return nil, err
		}
	}

	now := time.Now().UTC()
	fp := computeTxFingerprint(idempKey, "ESCROW_REFUND", o.AmountCents, now)
	purpose := fmt.Sprintf("Reembolso de Escrow P2P: %s", o.Title)
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'ESCROW_REFUND', $2::UUID, $3::UUID, $4, 0, 'INTERNAL', $5, $6, 'WEB', $7, $8)
	`, idempKey, systemEscrowID, o.BuyerWalletID, o.AmountCents, "ESCREF_"+o.ID[:8], purpose, fp, now); err != nil {
		return nil, fmt.Errorf("falha ao registar reembolso Escrow no ledger: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		UPDATE escrow_orders
		SET status = 'REFUNDED', updated_at = $2, resolved_at = $2
		WHERE id = $1::UUID
	`, o.ID, now); err != nil {
		return nil, err
	}

	_ = tx.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", o.BuyerUserID).Scan(&o.BuyerName)
	_ = tx.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", o.SellerUserID).Scan(&o.SellerName)

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	o.Status = "REFUNDED"
	o.UpdatedAt = now
	o.ResolvedAt = &now
	o.BuyerMaskedName = MaskFullName(o.BuyerName)
	o.SellerMaskedName = MaskFullName(o.SellerName)

	amtStr := formatMZN(o.AmountCents)
	s.CreateNotification(
		ctx,
		o.BuyerUserID,
		"Escrow reembolsado na tua carteira",
		fmt.Sprintf("O acordo \"%s\" foi cancelado/reembolsado e +%s MT voltaram para a tua carteira.", o.Title, amtStr),
		"TRANSACTION_ESCROW",
	)
	s.CreateNotification(
		ctx,
		o.SellerUserID,
		"Escrow cancelado e devolvido",
		fmt.Sprintf("Os fundos de \"%s\" (%s MT) foram devolvidos ao comprador %s.", o.Title, amtStr, o.BuyerMaskedName),
		"TRANSACTION_ESCROW",
	)

	return &o, nil
}
