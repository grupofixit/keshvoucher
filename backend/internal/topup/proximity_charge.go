// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// StartProximityCharge cria uma cobrança POS por aproximação (mode='CHARGE', 3 minutos).
// O estabelecimento/agente define o valor; o cliente com NFC ativo vê o pedido e confirma com PIN.
func (s *TopupService) StartProximityCharge(ctx context.Context, userID, walletID, establishmentName, operatorName, role, purpose string, amountCents int64) (*ProximitySession, error) {
	if strings.TrimSpace(userID) == "" || strings.TrimSpace(walletID) == "" {
		return nil, errors.New("user_id e wallet_id são obrigatórios")
	}
	if amountCents <= 0 {
		return nil, errors.New("o valor da cobrança deve ser superior a zero")
	}
	establishmentName = strings.TrimSpace(establishmentName)
	if establishmentName == "" {
		establishmentName = "Estabelecimento Kesh"
	}
	operatorName = strings.TrimSpace(operatorName)
	role = strings.ToUpper(strings.TrimSpace(role))
	if role == "" {
		role = "MERCHANT_ADMIN"
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Pagamento por aproximação Kesh"
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE user_id = $1::UUID AND mode = 'CHARGE' AND status = 'WAITING'
	`, userID)

	expiresAt := time.Now().UTC().Add(3 * time.Minute)
	var ps ProximitySession
	var err error
	for attempt := 0; attempt < 5; attempt++ {
		code := generateProximitySessionCode()
		err = s.pool.QueryRow(ctx, `
			INSERT INTO proximity_sessions (
				session_code, user_id, wallet_id, display_name, operator_name, role, mode,
				amount_cents, purpose, status, expires_at
			) VALUES ($1, $2::UUID, $3::UUID, $4, $5, $6, 'CHARGE', $7, $8, 'WAITING', $9)
			RETURNING id, session_code, user_id, wallet_id, display_name, COALESCE(operator_name, ''),
			          role, mode, amount_cents, COALESCE(purpose, ''), status, matched_tx_id, expires_at, created_at
		`, code, userID, walletID, establishmentName, operatorName, role, amountCents, purpose, expiresAt).Scan(
			&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName, &ps.OperatorName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status, &ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar cobrança por aproximação: %w", err)
	}
	return &ps, nil
}

// ListPendingProximityCharges devolve as cobranças POS ativas visíveis para um utilizador.
// São devolvidas quando o utilizador tem NFC ativo (sessão RECEIVE/SEND em espera ou radar ativo) e nfc_tap_enabled.
func (s *TopupService) ListPendingProximityCharges(ctx context.Context, userID, walletID string, radarActive bool) ([]ProximitySession, error) {
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'EXPIRED'
		WHERE status = 'WAITING' AND expires_at <= NOW()
	`)

	rows, err := s.pool.Query(ctx, `
		SELECT ps.id, ps.session_code, ps.user_id, ps.wallet_id, ps.display_name, COALESCE(ps.operator_name, ''),
		       ps.role, ps.mode, ps.amount_cents, COALESCE(ps.purpose, ''), ps.status, ps.matched_tx_id,
		       ps.expires_at, ps.created_at
		FROM proximity_sessions ps
		WHERE ps.mode = 'CHARGE'
		  AND ps.status = 'WAITING'
		  AND ps.expires_at > NOW()
		  AND ps.wallet_id::TEXT <> $2
		  AND (
		      $3 = TRUE
		      OR EXISTS (
		          SELECT 1 FROM proximity_sessions me
		          WHERE me.user_id = $1::UUID AND me.mode IN ('RECEIVE', 'SEND')
		            AND me.status = 'WAITING' AND me.expires_at > NOW()
		      )
		  )
		  AND EXISTS (
		      SELECT 1 FROM users u WHERE u.id = $1::UUID AND COALESCE(u.nfc_tap_enabled, TRUE) = TRUE
		  )
		ORDER BY ps.created_at DESC
		LIMIT 5
	`, strings.TrimSpace(userID), strings.TrimSpace(walletID), radarActive)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar cobranças por aproximação: %w", err)
	}
	defer rows.Close()

	list := make([]ProximitySession, 0)
	for rows.Next() {
		var ps ProximitySession
		if err := rows.Scan(
			&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName, &ps.OperatorName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status, &ps.MatchedTxID,
			&ps.ExpiresAt, &ps.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, ps)
	}
	return list, rows.Err()
}

// AcceptProximityCharge paga uma cobrança POS. A cobrança é reservada atomicamente (WAITING -> PROCESSING)
// para impedir pagamento duplicado por dois clientes; em caso de falha volta a WAITING.
func (s *TopupService) AcceptProximityCharge(ctx context.Context, payerUserID, payerWalletID, sessionID, idempKey string) (*HandshakeTransferResult, error) {
	sessionID = strings.TrimSpace(sessionID)
	if sessionID == "" {
		return nil, errors.New("session_id obrigatório")
	}

	var merchantWalletID, purpose string
	var amountCents int64
	err := s.pool.QueryRow(ctx, `
		UPDATE proximity_sessions
		SET status = 'PROCESSING'
		WHERE id = $1::UUID
		  AND mode = 'CHARGE'
		  AND status = 'WAITING'
		  AND expires_at > NOW()
		  AND wallet_id::TEXT <> $2
		RETURNING wallet_id::TEXT, amount_cents, COALESCE(purpose, '')
	`, sessionID, strings.TrimSpace(payerWalletID)).Scan(&merchantWalletID, &amountCents, &purpose)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("esta cobrança já não está disponível (expirou, foi paga ou cancelada)")
		}
		return nil, err
	}
	if strings.TrimSpace(purpose) == "" {
		purpose = "Pagamento por aproximação Kesh"
	}

	res, err := s.ExecuteHandshakeTransfer(ctx, payerUserID, payerWalletID, merchantWalletID, purpose, "PROXIMITY", idempKey, amountCents)
	if err != nil {
		_, _ = s.pool.Exec(ctx, `UPDATE proximity_sessions SET status = 'WAITING' WHERE id = $1::UUID AND status = 'PROCESSING'`, sessionID)
		return nil, err
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'COMPLETED', matched_tx_id = $2::UUID
		WHERE id = $1::UUID
	`, sessionID, res.TransactionID)
	return res, nil
}

// RejectProximityCharge regista a recusa de um cliente e notifica o estabelecimento.
// A cobrança continua disponível para outros clientes até expirar ou ser cancelada pelo estabelecimento.
func (s *TopupService) RejectProximityCharge(ctx context.Context, payerUserID, sessionID string) error {
	var merchantUserID, establishment string
	var amountCents int64
	err := s.pool.QueryRow(ctx, `
		SELECT user_id::TEXT, display_name, amount_cents
		FROM proximity_sessions
		WHERE id = $1::UUID AND mode = 'CHARGE' AND status = 'WAITING'
	`, strings.TrimSpace(sessionID)).Scan(&merchantUserID, &establishment, &amountCents)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return err
	}

	var payerName string
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(full_name, '') FROM users WHERE id = $1::UUID`, strings.TrimSpace(payerUserID)).Scan(&payerName)
	firstName := "Um cliente"
	if parts := strings.Fields(payerName); len(parts) > 0 {
		firstName = parts[0]
	}

	s.CreateNotification(
		ctx,
		merchantUserID,
		"Cobrança por aproximação recusada",
		fmt.Sprintf("%s recusou a cobrança de %s MT em %s.", firstName, formatMZN(amountCents), establishment),
		"PROXIMITY",
	)
	return nil
}
