// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// proximityHeartbeatWindow define o lease máximo sem heartbeat antes de descartar uma sessão NFC (anti-fantasma).
const proximityHeartbeatSQLInterval = "18 seconds"

func generateEphemeralTapToken() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return "KTP-" + strings.ToUpper(hex.EncodeToString(b))
}

func (s *TopupService) generateUniqueTapCode4D(ctx context.Context) string {
	for i := 0; i < 12; i++ {
		n, _ := rand.Int(rand.Reader, big.NewInt(9000))
		candidate := fmt.Sprintf("%04d", n.Int64()+1000)
		var exists bool
		_ = s.pool.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM proximity_sessions
				WHERE tap_code = $1
				  AND status IN ('WAITING', 'PAIRED')
				  AND expires_at > NOW()
				  AND last_heartbeat_at > NOW() - INTERVAL '18 seconds'
			)
		`, candidate).Scan(&exists)
		if !exists {
			return candidate
		}
	}
	n, _ := rand.Int(rand.Reader, big.NewInt(9000))
	return fmt.Sprintf("%04d", n.Int64()+1000)
}

func normalizeTapCodeInput(raw string) string {
	s := strings.TrimSpace(raw)
	if idx := strings.Index(strings.ToLower(s), "tap="); idx >= 0 {
		sub := s[idx+len("tap="):]
		if amp := strings.IndexByte(sub, '&'); amp >= 0 {
			sub = sub[:amp]
		}
		s = strings.TrimSpace(sub)
	}
	if strings.HasPrefix(strings.ToUpper(s), "KESH://TAP/") {
		s = strings.TrimSpace(s[len("KESH://TAP/"):])
	}
	return strings.ToUpper(strings.ReplaceAll(strings.ReplaceAll(s, " ", ""), "-", ""))
}

func (s *TopupService) expireStaleProximitySessions(ctx context.Context) {
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'EXPIRED'
		WHERE status IN ('WAITING', 'PAIRED')
		  AND (
		      expires_at <= NOW()
		      OR (mode <> 'CHARGE' AND last_heartbeat_at <= NOW() - INTERVAL '18 seconds')
		      OR (mode = 'CHARGE' AND status = 'WAITING' AND last_heartbeat_at <= NOW() - INTERVAL '18 seconds')
		  )
	`)
}

// TouchProximityHeartbeat renova o lease de presença da sessão ativa (enquanto a tela está visível).
func (s *TopupService) TouchProximityHeartbeat(ctx context.Context, userID, sessionID string) {
	sessionID = strings.TrimSpace(sessionID)
	userID = strings.TrimSpace(userID)
	if sessionID == "" || userID == "" {
		return
	}
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET last_heartbeat_at = NOW()
		WHERE id::TEXT = $1
		  AND (user_id::TEXT = $2 OR target_user_id::TEXT = $2)
		  AND status IN ('WAITING', 'PAIRED')
	`, sessionID, userID)
}

// CancelAllUserWaitingProximitySessions descarta instantaneamente todas as sessões NFC abertas pelo utilizador.
func (s *TopupService) CancelAllUserWaitingProximitySessions(ctx context.Context, userID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE user_id = $1::UUID AND status IN ('WAITING', 'PAIRED')
	`, strings.TrimSpace(userID))
	return err
}

// StartProximityTapReady inicia uma sessão efémera de presença 1:1 (Cartão Virtual ou Smart NFC)
// com Código Tap de 4 dígitos + token Web NFC e lease curto de 18s renovado por heartbeat.
func (s *TopupService) StartProximityTapReady(ctx context.Context, userID, walletID, displayName, role string, autoEnableNfc bool) (*ProximitySession, error) {
	userID = strings.TrimSpace(userID)
	walletID = strings.TrimSpace(walletID)
	if userID == "" || walletID == "" {
		return nil, errors.New("user_id e wallet_id são obrigatórios")
	}

	if autoEnableNfc {
		_, _ = s.pool.Exec(ctx, `UPDATE users SET nfc_tap_enabled = TRUE WHERE id = $1::UUID`, userID)
	} else {
		var nfcEnabled bool
		_ = s.pool.QueryRow(ctx, `SELECT COALESCE(nfc_tap_enabled, TRUE) FROM users WHERE id = $1::UUID`, userID).Scan(&nfcEnabled)
		if !nfcEnabled {
			return nil, errors.New("NFC Tap está desativado nas definições do perfil")
		}
	}

	s.expireStaleProximitySessions(ctx)
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE user_id = $1::UUID AND mode IN ('CARD_TAP', 'RECEIVE') AND status IN ('WAITING', 'PAIRED')
	`, userID)

	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		displayName = "Cliente Kesh"
	}
	role = strings.ToUpper(strings.TrimSpace(role))
	if role == "" {
		role = "CONSUMER"
	}

	expiresAt := time.Now().UTC().Add(90 * time.Second)
	var ps ProximitySession
	var err error
	for attempt := 0; attempt < 8; attempt++ {
		code := generateProximitySessionCode()
		tapCode := s.generateUniqueTapCode4D(ctx)
		ephem := generateEphemeralTapToken()
		err = s.pool.QueryRow(ctx, `
			INSERT INTO proximity_sessions (
				session_code, tap_code, ephemeral_token, user_id, wallet_id, display_name,
				role, mode, amount_cents, purpose, status, last_heartbeat_at, expires_at
			) VALUES ($1, $2, $3, $4::UUID, $5::UUID, $6, $7, 'CARD_TAP', 0, 'Tap NFC Ativo', 'WAITING', NOW(), $8)
			RETURNING id, session_code, COALESCE(tap_code,''), COALESCE(ephemeral_token,''),
			          user_id, wallet_id, display_name, role, mode, amount_cents, COALESCE(purpose,''),
			          status, expires_at, created_at
		`, code, tapCode, ephem, userID, walletID, displayName, role, expiresAt).Scan(
			&ps.ID, &ps.SessionCode, &ps.TapCode, &ps.EphemeralToken,
			&ps.UserID, &ps.WalletID, &ps.DisplayName, &ps.Role, &ps.Mode,
			&ps.AmountCents, &ps.Purpose, &ps.Status, &ps.ExpiresAt, &ps.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar modo Tap NFC: %w", err)
	}
	return &ps, nil
}

// StartProximityCharge cria uma cobrança por aproximação (C2C, B2C, C2B, B2B).
// - Se targetCode for informado (Código Tap 4D / Web NFC token do cliente), vincula 1-para-1 a esse cliente (PAIRED).
// - Se targetCode for vazio, gera um Código Tap 4D de balcão que apenas o cliente em frente pode emparelhar via Claim.
// NUNCA faz broadcast global para estranhos num mercado denso.
func (s *TopupService) StartProximityCharge(ctx context.Context, userID, walletID, establishmentName, operatorName, role, purpose, targetCode string, amountCents int64) (*ProximitySession, error) {
	if strings.TrimSpace(userID) == "" || strings.TrimSpace(walletID) == "" {
		return nil, errors.New("user_id e wallet_id são obrigatórios")
	}
	if amountCents <= 0 {
		return nil, errors.New("o valor da cobrança deve ser superior a zero")
	}
	s.expireStaleProximitySessions(ctx)

	establishmentName = strings.TrimSpace(establishmentName)
	operatorName = strings.TrimSpace(operatorName)
	role = strings.ToUpper(strings.TrimSpace(role))
	if role == "" {
		role = "CONSUMER"
	}
	if establishmentName == "" {
		if operatorName != "" {
			establishmentName = operatorName
		} else {
			establishmentName = "Utilizador Kesh"
		}
	}
	// Mascarar nome pessoal se for C2C (CONSUMER), manter completo se for loja/agente
	if role == "CONSUMER" {
		establishmentName = MaskFullName(establishmentName)
		operatorName = ""
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Pagamento por aproximação Kesh"
	}

	var targetUID, targetWID *string
	initialStatus := "WAITING"
	if strings.TrimSpace(targetCode) != "" {
		norm := normalizeTapCodeInput(targetCode)
		rawTrim := strings.TrimSpace(targetCode)
		var tUID, tWID string
		err := s.pool.QueryRow(ctx, `
			SELECT ps.user_id::TEXT, ps.wallet_id::TEXT
			FROM proximity_sessions ps
			JOIN users u ON u.id = ps.user_id
			WHERE ps.mode IN ('CARD_TAP', 'RECEIVE')
			  AND ps.status = 'WAITING'
			  AND ps.expires_at > NOW()
			  AND ps.last_heartbeat_at > NOW() - INTERVAL '18 seconds'
			  AND COALESCE(u.nfc_tap_enabled, TRUE) = TRUE
			  AND (
			      ps.tap_code = $1
			      OR REPLACE(UPPER(COALESCE(ps.ephemeral_token, '')), '-', '') = $1
			      OR UPPER(COALESCE(ps.ephemeral_token, '')) = UPPER($2)
			      OR UPPER(ps.session_code) = UPPER($2)
			  )
			ORDER BY ps.created_at DESC
			LIMIT 1
		`, norm, rawTrim).Scan(&tUID, &tWID)
		if err != nil {
			return nil, errors.New("código Tap do cliente não encontrado ou já expirou (peça ao cliente para manter o Cartão/NFC aberto)")
		}
		if tWID == walletID {
			return nil, errors.New("não pode cobrar a sua própria carteira")
		}
		targetUID = &tUID
		targetWID = &tWID
		initialStatus = "PAIRED"
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE user_id = $1::UUID AND mode = 'CHARGE' AND status IN ('WAITING', 'PAIRED')
	`, userID)

	expiresAt := time.Now().UTC().Add(90 * time.Second)
	var ps ProximitySession
	var err error
	for attempt := 0; attempt < 8; attempt++ {
		code := generateProximitySessionCode()
		tapCode := s.generateUniqueTapCode4D(ctx)
		ephem := generateEphemeralTapToken()
		err = s.pool.QueryRow(ctx, `
			INSERT INTO proximity_sessions (
				session_code, tap_code, ephemeral_token, user_id, wallet_id,
				target_user_id, target_wallet_id, display_name, operator_name, role, mode,
				amount_cents, purpose, status, last_heartbeat_at, expires_at
			) VALUES ($1, $2, $3, $4::UUID, $5::UUID, $6::UUID, $7::UUID, $8, $9, $10, 'CHARGE', $11, $12, $13, NOW(), $14)
			RETURNING id, session_code, COALESCE(tap_code,''), COALESCE(ephemeral_token,''),
			          user_id, wallet_id, target_user_id::TEXT, target_wallet_id::TEXT,
			          display_name, COALESCE(operator_name, ''),
			          role, mode, amount_cents, COALESCE(purpose, ''), status, matched_tx_id, expires_at, created_at
		`, code, tapCode, ephem, userID, walletID, targetUID, targetWID, establishmentName, operatorName, role, amountCents, purpose, initialStatus, expiresAt).Scan(
			&ps.ID, &ps.SessionCode, &ps.TapCode, &ps.EphemeralToken,
			&ps.UserID, &ps.WalletID, &ps.TargetUserID, &ps.TargetWalletID,
			&ps.DisplayName, &ps.OperatorName,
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

// ClaimProximitySessionByCode emparelha atomicamente (1-para-1) uma cobrança de balcão aberta (CHARGE)
// ou consulta uma sessão RECEIVE usando o Código Tap de 4 dígitos, token Web NFC ou QR Tap.
func (s *TopupService) ClaimProximitySessionByCode(ctx context.Context, userID, walletID, rawCode string) (*ProximitySession, error) {
	s.expireStaleProximitySessions(ctx)
	norm := normalizeTapCodeInput(rawCode)
	rawTrim := strings.TrimSpace(rawCode)
	if norm == "" {
		return nil, errors.New("informe o código Tap de 4 dígitos ou aproxime o dispositivo")
	}

	// 1. Tentar emparelhar atomicamente uma cobrança CHARGE aberta (WAITING -> PAIRED exclusivo 1:1)
	var ps ProximitySession
	err := s.pool.QueryRow(ctx, `
		UPDATE proximity_sessions
		SET status = 'PAIRED',
		    target_user_id = $1::UUID,
		    target_wallet_id = $2::UUID,
		    last_heartbeat_at = NOW()
		WHERE id = (
			SELECT c.id FROM proximity_sessions c
			WHERE c.mode = 'CHARGE'
			  AND c.status = 'WAITING'
			  AND c.target_wallet_id IS NULL
			  AND c.wallet_id <> $2::UUID
			  AND c.expires_at > NOW()
			  AND c.last_heartbeat_at > NOW() - INTERVAL '18 seconds'
			  AND (
			      c.tap_code = $3
			      OR REPLACE(UPPER(COALESCE(c.ephemeral_token, '')), '-', '') = $3
			      OR UPPER(COALESCE(c.ephemeral_token, '')) = UPPER($4)
			      OR UPPER(c.session_code) = UPPER($4)
			  )
			ORDER BY c.created_at DESC
			LIMIT 1
			FOR UPDATE SKIP LOCKED
		)
		RETURNING id, session_code, COALESCE(tap_code,''), COALESCE(ephemeral_token,''),
		          user_id, wallet_id, target_user_id::TEXT, target_wallet_id::TEXT,
		          display_name, COALESCE(operator_name,''), role, mode,
		          amount_cents, COALESCE(purpose,''), status, matched_tx_id, expires_at, created_at
	`, strings.TrimSpace(userID), strings.TrimSpace(walletID), norm, rawTrim).Scan(
		&ps.ID, &ps.SessionCode, &ps.TapCode, &ps.EphemeralToken,
		&ps.UserID, &ps.WalletID, &ps.TargetUserID, &ps.TargetWalletID,
		&ps.DisplayName, &ps.OperatorName, &ps.Role, &ps.Mode,
		&ps.AmountCents, &ps.Purpose, &ps.Status, &ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
	)
	if err == nil {
		return &ps, nil
	}

	// 2. Caso seja uma sessão RECEIVE / CARD_TAP (onde o pagador define o valor), devolver para pagamento 1:1
	err = s.pool.QueryRow(ctx, `
		SELECT id, session_code, COALESCE(tap_code,''), COALESCE(ephemeral_token,''),
		       user_id, wallet_id, target_user_id::TEXT, target_wallet_id::TEXT,
		       display_name, COALESCE(operator_name,''), role, mode,
		       amount_cents, COALESCE(purpose,''), status, matched_tx_id, expires_at, created_at
		FROM proximity_sessions
		WHERE mode IN ('RECEIVE', 'CARD_TAP')
		  AND status = 'WAITING'
		  AND wallet_id <> $1::UUID
		  AND expires_at > NOW()
		  AND last_heartbeat_at > NOW() - INTERVAL '18 seconds'
		  AND (
		      tap_code = $2
		      OR REPLACE(UPPER(COALESCE(ephemeral_token, '')), '-', '') = $2
		      OR UPPER(COALESCE(ephemeral_token, '')) = UPPER($3)
		      OR UPPER(session_code) = UPPER($3)
		  )
		ORDER BY created_at DESC
		LIMIT 1
	`, strings.TrimSpace(walletID), norm, rawTrim).Scan(
		&ps.ID, &ps.SessionCode, &ps.TapCode, &ps.EphemeralToken,
		&ps.UserID, &ps.WalletID, &ps.TargetUserID, &ps.TargetWalletID,
		&ps.DisplayName, &ps.OperatorName, &ps.Role, &ps.Mode,
		&ps.AmountCents, &ps.Purpose, &ps.Status, &ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
	)
	if err != nil {
		return nil, errors.New("código Tap não encontrado, já emparelhado com outra pessoa ou expirado")
	}
	return &ps, nil
}

// ListPendingProximityCharges devolve EXCLUSIVAMENTE cobranças emparelhadas 1-para-1 com a carteira deste utilizador.
// Zero broadcast global: num mercado com 20 agentes e 60 clientes, o Cliente A nunca vê cobranças da Loja B ou do Cliente C.
func (s *TopupService) ListPendingProximityCharges(ctx context.Context, userID, walletID string) ([]ProximitySession, error) {
	s.expireStaleProximitySessions(ctx)

	rows, err := s.pool.Query(ctx, `
		SELECT ps.id, ps.session_code, COALESCE(ps.tap_code,''), COALESCE(ps.ephemeral_token,''),
		       ps.user_id, ps.wallet_id, ps.target_user_id::TEXT, ps.target_wallet_id::TEXT,
		       ps.display_name, COALESCE(ps.operator_name, ''),
		       ps.role, ps.mode, ps.amount_cents, COALESCE(ps.purpose, ''), ps.status, ps.matched_tx_id,
		       ps.expires_at, ps.created_at
		FROM proximity_sessions ps
		WHERE ps.mode = 'CHARGE'
		  AND ps.status IN ('WAITING', 'PAIRED')
		  AND ps.target_wallet_id = $2::UUID
		  AND ps.wallet_id <> $2::UUID
		  AND ps.expires_at > NOW()
		  AND EXISTS (
		      SELECT 1 FROM users u WHERE u.id = $1::UUID AND COALESCE(u.nfc_tap_enabled, TRUE) = TRUE
		  )
		ORDER BY ps.created_at DESC
		LIMIT 3
	`, strings.TrimSpace(userID), strings.TrimSpace(walletID))
	if err != nil {
		return nil, fmt.Errorf("erro ao listar cobranças por aproximação: %w", err)
	}
	defer rows.Close()

	list := make([]ProximitySession, 0)
	for rows.Next() {
		var ps ProximitySession
		if err := rows.Scan(
			&ps.ID, &ps.SessionCode, &ps.TapCode, &ps.EphemeralToken,
			&ps.UserID, &ps.WalletID, &ps.TargetUserID, &ps.TargetWalletID,
			&ps.DisplayName, &ps.OperatorName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status, &ps.MatchedTxID,
			&ps.ExpiresAt, &ps.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, ps)
	}
	return list, rows.Err()
}

// AcceptProximityCharge paga uma cobrança emparelhada 1:1 com esta carteira (PAIRED -> PROCESSING -> COMPLETED).
func (s *TopupService) AcceptProximityCharge(ctx context.Context, payerUserID, payerWalletID, sessionID, idempKey string) (*HandshakeTransferResult, error) {
	sessionID = strings.TrimSpace(sessionID)
	if sessionID == "" {
		return nil, errors.New("session_id obrigatório")
	}

	var merchantWalletID, purpose, prevStatus string
	var amountCents int64
	err := s.pool.QueryRow(ctx, `
		UPDATE proximity_sessions
		SET status = 'PROCESSING'
		WHERE id = $1::UUID
		  AND mode = 'CHARGE'
		  AND status IN ('WAITING', 'PAIRED')
		  AND (target_wallet_id IS NULL OR target_wallet_id = $2::UUID)
		  AND expires_at > NOW()
		  AND wallet_id <> $2::UUID
		RETURNING wallet_id::TEXT, amount_cents, COALESCE(purpose, ''), 'PAIRED'
	`, sessionID, strings.TrimSpace(payerWalletID)).Scan(&merchantWalletID, &amountCents, &purpose, &prevStatus)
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
		_, _ = s.pool.Exec(ctx, `UPDATE proximity_sessions SET status = $2 WHERE id = $1::UUID AND status = 'PROCESSING'`, sessionID, prevStatus)
		return nil, err
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'COMPLETED', matched_tx_id = $2::UUID
		WHERE id = $1::UUID
	`, sessionID, res.TransactionID)
	return res, nil
}

// RejectProximityCharge cancela a cobrança 1:1 recusada pelo cliente e notifica quem cobrou.
func (s *TopupService) RejectProximityCharge(ctx context.Context, payerUserID, sessionID string) error {
	var merchantUserID, establishment string
	var amountCents int64
	err := s.pool.QueryRow(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE id = $1::UUID
		  AND mode = 'CHARGE'
		  AND status IN ('WAITING', 'PAIRED')
		  AND (target_user_id IS NULL OR target_user_id = $2::UUID)
		RETURNING user_id::TEXT, display_name, amount_cents
	`, strings.TrimSpace(sessionID), strings.TrimSpace(payerUserID)).Scan(&merchantUserID, &establishment, &amountCents)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return err
	}

	var payerName string
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(full_name, '') FROM users WHERE id = $1::UUID`, strings.TrimSpace(payerUserID)).Scan(&payerName)
	firstName := "O destinatário"
	if parts := strings.Fields(payerName); len(parts) > 0 {
		firstName = parts[0]
	}

	s.CreateNotification(
		ctx,
		merchantUserID,
		"Cobrança por aproximação recusada",
		fmt.Sprintf("%s recusou a cobrança de %s MT.", firstName, formatMZN(amountCents)),
		"PROXIMITY",
	)
	return nil
}
