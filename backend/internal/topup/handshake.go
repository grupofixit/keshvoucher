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

// TrackingEvent representa um passo auditável na linha do tempo de uma transação.
type TrackingEvent struct {
	StepOrder int       `json:"step_order"`
	StepCode  string    `json:"step_code"`
	Title     string    `json:"title"`
	Detail    string    `json:"detail"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}

// HandshakeTransferResult devolve o resultado completo e rastreável de uma transferência por Handshake.
type HandshakeTransferResult struct {
	HandshakeID        string          `json:"handshake_id"`
	TransactionID      string          `json:"transaction_id"`
	Fingerprint        string          `json:"fingerprint"`
	SenderName         string          `json:"sender_name"`
	ReceiverName       string          `json:"receiver_name"`
	ReceiverRole       string          `json:"receiver_role"`
	Purpose            string          `json:"purpose"`
	AmountCents        int64           `json:"amount_cents"`
	NewBalanceCents    int64           `json:"new_balance_cents"`
	NewSenderBalance   int64           `json:"new_sender_balance_cents"`
	NewReceiverBalance int64           `json:"new_receiver_balance_cents"`
	Status             string          `json:"status"`
	Timeline           []TrackingEvent `json:"timeline"`
	CreatedAt          time.Time       `json:"created_at"`
}

// ProximitySession representa uma sessão efémera de pagamento/recebimento por aproximação.
type ProximitySession struct {
	ID                  string    `json:"id"`
	SessionCode         string    `json:"session_code"`
	UserID              string    `json:"user_id"`
	WalletID            string    `json:"wallet_id"`
	DisplayName         string    `json:"display_name"`
	OperatorName        string    `json:"operator_name,omitempty"`
	Role                string    `json:"role"`
	Mode                string    `json:"mode"`
	AmountCents         int64     `json:"amount_cents"`
	Purpose             string    `json:"purpose"`
	Status              string    `json:"status"`
	MatchedTxID         *string   `json:"matched_tx_id,omitempty"`
	SenderName          string    `json:"sender_name,omitempty"`
	ReceivedAmountCents int64     `json:"received_amount_cents,omitempty"`
	Fingerprint         string    `json:"fingerprint,omitempty"`
	ExpiresAt           time.Time `json:"expires_at"`
	CreatedAt           time.Time `json:"created_at"`
}

// formatMZN formata centavos (int64) para string decimal sem usar ponto flutuante.
func formatMZN(cents int64) string {
	neg := ""
	if cents < 0 {
		neg = "-"
		cents = -cents
	}
	return fmt.Sprintf("%s%d.%02d", neg, cents/100, cents%100)
}

func normalizeIdentifierVariations(cleanIdent string) []string {
	cleanDigits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(cleanIdent, " ", ""), "-", ""), "+", "")
	if strings.HasPrefix(cleanDigits, "258") && len(cleanDigits) == 12 {
		return []string{"+" + cleanDigits, cleanDigits, cleanDigits[3:]}
	}
	if len(cleanDigits) == 9 && strings.HasPrefix(cleanDigits, "8") {
		return []string{"+258" + cleanDigits, "258" + cleanDigits, cleanDigits}
	}
	return []string{cleanIdent}
}

func generateProximitySessionCode() string {
	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	return fmt.Sprintf("PX-%06d", n.Int64()+100000)
}

func (s *TopupService) recordAbortedHandshake(ctx context.Context, idempKey, payerWalletID, receiverWalletID string, amountCents int64, purpose, channel, reason, notifyUserID string) {
	if strings.TrimSpace(idempKey) != "" && amountCents > 0 {
		_, _ = s.pool.Exec(ctx, `
			INSERT INTO tx_handshakes (
				idempotency_key, payer_wallet_id, receiver_wallet_id,
				amount_cents, purpose, channel, status, failure_reason
			) VALUES (
				$1, NULLIF($2,'')::UUID, NULLIF($3,'')::UUID,
				$4, $5, $6, 'ABORTED', $7
			)
			ON CONFLICT (idempotency_key) DO NOTHING
		`, idempKey, payerWalletID, receiverWalletID, amountCents, purpose, channel, reason)
	}
	if strings.TrimSpace(notifyUserID) != "" {
		s.CreateNotification(ctx, notifyUserID, "Transação não efetuada", reason, "TRANSACTION")
	}
}

// ExecuteHandshakeTransfer executa uma transferência em duas fases (Handshake + Liquidação Atómica).
// Fase 1 valida remetente, saldo e destinatário ANTES de qualquer débito.
// Fase 2 bloqueia ambas as carteiras em ordem determinística (FOR UPDATE NOWAIT), movimenta os fundos,
// grava tx_handshakes (COMMITTED), ledger_transactions (HANDSHAKE_TRANSFER) e toda a timeline em tx_tracking_events.
func (s *TopupService) ExecuteHandshakeTransfer(ctx context.Context, payerUserID, payerWalletID, receiverIdentifier, purpose, channel, idempKey string, amountCents int64) (*HandshakeTransferResult, error) {
	return s.ExecuteHandshakeTransferWithPrivacy(ctx, payerUserID, payerWalletID, receiverIdentifier, purpose, channel, idempKey, amountCents, false)
}

// ExecuteHandshakeTransferWithPrivacy executa transferência em 2 fases com suporte a Pagamento Privado (emissor oculto no frontend).
func (s *TopupService) ExecuteHandshakeTransferWithPrivacy(ctx context.Context, payerUserID, payerWalletID, receiverIdentifier, purpose, channel, idempKey string, amountCents int64, isPrivate bool) (*HandshakeTransferResult, error) {
	idempKey = strings.TrimSpace(idempKey)
	payerWalletID = strings.TrimSpace(payerWalletID)
	payerUserID = strings.TrimSpace(payerUserID)
	cleanIdent := strings.TrimSpace(receiverIdentifier)
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Transferência KeshVoucher"
	}
	channel = strings.ToUpper(strings.TrimSpace(channel))
	if channel == "" {
		channel = "WEB"
	}

	if amountCents <= 0 {
		reason := "o valor da transferência deve ser superior a zero"
		s.CreateNotification(ctx, payerUserID, "Transação não efetuada", reason, "TRANSACTION")
		return nil, errors.New(reason)
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}
	if payerWalletID == "" {
		return nil, errors.New("carteira de origem não especificada")
	}
	if cleanIdent == "" {
		reason := "identificador do destinatário é obrigatório"
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, "", amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}

	// --- FASE 1: Verificação Handshake (ZERO débito em caso de falha) ---
	var senderName, senderUserIDDB string
	var senderBal int64
	var senderActive bool
	err := s.pool.QueryRow(ctx, `
		SELECT COALESCE(u.full_name, w.owner_name), COALESCE(w.user_id::TEXT, ''), w.balance_cents, w.is_active
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE w.id = $1
		LIMIT 1
	`, payerWalletID).Scan(&senderName, &senderUserIDDB, &senderBal, &senderActive)
	if err != nil {
		reason := "carteira de origem não encontrada"
		s.recordAbortedHandshake(ctx, idempKey, "", "", amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}
	if payerUserID == "" {
		payerUserID = senderUserIDDB
	}
	if !senderActive {
		reason := "a sua carteira está inativa ou suspensa"
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, "", amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}
	if senderBal < amountCents {
		reason := fmt.Sprintf("saldo insuficiente (%s MT disponível para enviar %s MT)", formatMZN(senderBal), formatMZN(amountCents))
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, "", amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}

	// Se o identificador for um token de QR Dinâmico (KQR-... / KESH_DYN:...), resolve-o automaticamente
	if resolvedQRIdent, isDynQR, qrErr := s.tryResolveDynamicQRIdentifier(ctx, cleanIdent); isDynQR {
		if qrErr != nil {
			reason := qrErr.Error()
			s.recordAbortedHandshake(ctx, idempKey, payerWalletID, "", amountCents, purpose, channel, reason, payerUserID)
			return nil, errors.New(reason)
		}
		cleanIdent = resolvedQRIdent
	}

	cleanIdent = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(cleanIdent), "@"))
	variations := normalizeIdentifierVariations(cleanIdent)
	var keshIDCandidates []string
	keshIDDigits := strings.ReplaceAll(strings.ReplaceAll(cleanIdent, " ", ""), "-", "")
	if len(keshIDDigits) == 6 && isAllDigits(keshIDDigits) {
		keshIDCandidates = []string{
			"KSH-CUST-" + keshIDDigits,
			"KSH-AGENT-" + keshIDDigits,
			"KSH-MERCH-" + keshIDDigits,
			"KSH-ADM-" + keshIDDigits,
		}
	}
	var receiverWalletID, receiverUserID, receiverName, receiverRole string
	var receiverActive bool
	err = s.pool.QueryRow(ctx, `
		SELECT w.id, COALESCE(w.user_id::TEXT, ''), COALESCE(u.full_name, w.owner_name),
		       COALESCE(u.role, w.owner_type), w.is_active
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE (
			LOWER(COALESCE(u.kesh_id, '')) = LOWER($2)
			OR UPPER(COALESCE(u.kesh_id, '')) = ANY($3)
			OR LOWER(COALESCE(u.username, '')) = LOWER($2)
			OR w.phone_number = ANY($1)
			OR u.phone_number = ANY($1)
			OR w.id::TEXT = $2
		)
		AND w.owner_type IN ('CONSUMER', 'AGENT', 'MERCHANT')
		LIMIT 1
	`, variations, cleanIdent, keshIDCandidates).Scan(&receiverWalletID, &receiverUserID, &receiverName, &receiverRole, &receiverActive)
	if err != nil {
		reason := "destinatário não encontrado (verifique Código Kesh, username ou telefone)"
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, "", amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}
	if !receiverActive {
		reason := fmt.Sprintf("a carteira de %s está inativa ou suspensa", receiverName)
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, receiverWalletID, amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}
	if receiverWalletID == payerWalletID {
		reason := "não pode transferir fundos para a sua própria carteira"
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, receiverWalletID, amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}

	// --- FASE 2: Liquidação Atómica BEGIN ... COMMIT ---
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("erro ao iniciar transação SQL: %w", err)
	}
	defer tx.Rollback(ctx)

	var handshakeID string
	err = tx.QueryRow(ctx, `
		INSERT INTO tx_handshakes (
			idempotency_key, payer_wallet_id, receiver_wallet_id,
			amount_cents, purpose, channel, status
		) VALUES ($1, $2, $3, $4, $5, $6, 'BOTH_VERIFIED')
		RETURNING id
	`, idempKey, payerWalletID, receiverWalletID, amountCents, purpose, channel).Scan(&handshakeID)
	if err != nil {
		return nil, fmt.Errorf("chave de idempotência já utilizada ou falha ao registar handshake: %w", err)
	}

	// Lock determinístico por UUID para evitar deadlocks
	firstID, secondID := payerWalletID, receiverWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada, tente novamente: %w", err)
	}
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada, tente novamente: %w", err)
	}

	lockedSenderBal, lockedReceiverBal := bal1, bal2
	if firstID != payerWalletID {
		lockedSenderBal, lockedReceiverBal = bal2, bal1
	}

	if lockedSenderBal < amountCents {
		_ = tx.Rollback(ctx)
		reason := fmt.Sprintf("saldo insuficiente na liquidação (%s MT disponível)", formatMZN(lockedSenderBal))
		s.recordAbortedHandshake(ctx, idempKey, payerWalletID, receiverWalletID, amountCents, purpose, channel, reason, payerUserID)
		return nil, errors.New(reason)
	}

	newSenderBal := lockedSenderBal - amountCents
	newReceiverBal := lockedReceiverBal + amountCents

	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newSenderBal, payerWalletID); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newReceiverBal, receiverWalletID); err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	fingerprint := computeTxFingerprint(handshakeID, "HANDSHAKE_TRANSFER", amountCents, now)
	privateSeal := ""
	if isPrivate {
		// Selo criptográfico interno para auditoria/compliance (nunca exposto ao frontend do destinatário)
		privateSeal = computeTxFingerprint(handshakeID+"|"+payerUserID+"|"+payerWalletID, "PRIVATE_AUDIT", amountCents, now)
	}

	var ledgerTxID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, is_private, private_audit_seal, created_at
		) VALUES ($1, 'HANDSHAKE_TRANSFER', $2, $3, $4, 0, 'INTERNAL', $5, $6, $7, $8, $9, $10, $11)
		RETURNING id
	`, idempKey, payerWalletID, receiverWalletID, amountCents, fingerprint, purpose, channel, fingerprint, isPrivate, privateSeal, now).Scan(&ledgerTxID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar transferência no livro-razão: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		UPDATE tx_handshakes
		SET status = 'COMMITTED', tx_fingerprint = $2, ledger_tx_id = $3, committed_at = $4
		WHERE id = $1
	`, handshakeID, fingerprint, ledgerTxID, now); err != nil {
		return nil, fmt.Errorf("falha ao confirmar handshake: %w", err)
	}

	amountText := formatMZN(amountCents)
	timeline := []TrackingEvent{
		{
			StepOrder: 1,
			StepCode:  "INITIATED",
			Title:     "Pedido iniciado",
			Detail:    fmt.Sprintf("Solicitação de %s MT via %s", amountText, channel),
			Status:    "DONE",
			CreatedAt: now,
		},
		{
			StepOrder: 2,
			StepCode:  "SENDER_VERIFIED",
			Title:     "Remetente verificado",
			Detail:    fmt.Sprintf("Carteira de %s validada com saldo suficiente", senderName),
			Status:    "DONE",
			CreatedAt: now,
		},
		{
			StepOrder: 3,
			StepCode:  "RECEIVER_VERIFIED",
			Title:     "Destinatário verificado",
			Detail:    fmt.Sprintf("Carteira de %s (%s) pronta a receber", receiverName, receiverRole),
			Status:    "DONE",
			CreatedAt: now,
		},
		{
			StepOrder: 4,
			StepCode:  "HANDSHAKE_OK",
			Title:     "Handshake confirmado",
			Detail:    "Ambas as partes verificadas antes de qualquer débito",
			Status:    "DONE",
			CreatedAt: now,
		},
		{
			StepOrder: 5,
			StepCode:  "DEBIT_CONFIRMED",
			Title:     "Débito confirmado",
			Detail:    fmt.Sprintf("-%s MT debitados de %s", amountText, senderName),
			Status:    "DONE",
			CreatedAt: now,
		},
		{
			StepOrder: 6,
			StepCode:  "CREDIT_CONFIRMED",
			Title:     "Crédito confirmado",
			Detail:    fmt.Sprintf("+%s MT creditados em %s", amountText, receiverName),
			Status:    "DONE",
			CreatedAt: now,
		},
		{
			StepOrder: 7,
			StepCode:  "COMPLETED",
			Title:     "Transação concluída",
			Detail:    fmt.Sprintf("Comprovativo %s registado no ledger imutável", fingerprint),
			Status:    "DONE",
			CreatedAt: now,
		},
	}

	for _, ev := range timeline {
		if _, err := tx.Exec(ctx, `
			INSERT INTO tx_tracking_events (
				transaction_id, handshake_id, step_order, step_code, title, detail, status, created_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		`, ledgerTxID, handshakeID, ev.StepOrder, ev.StepCode, ev.Title, ev.Detail, ev.Status, ev.CreatedAt); err != nil {
			return nil, fmt.Errorf("falha ao gravar evento de rastreio %s: %w", ev.StepCode, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao confirmar commit SQL: %w", err)
	}

	// Notificações para ambos os lados (best-effort)
	s.CreateNotification(
		ctx,
		payerUserID,
		"Transferência enviada",
		fmt.Sprintf("Enviaste %s MT para %s (%s)", amountText, receiverName, fingerprint),
		"TRANSACTION_SENT",
	)
	if receiverUserID != "" {
		if isPrivate {
			s.CreateNotification(
				ctx,
				receiverUserID,
				"Pagamento Privado recebido",
				fmt.Sprintf("Recebeste %s MT (Pagamento Privado • %s)", amountText, fingerprint),
				"TRANSACTION_RECEIVED",
			)
		} else {
			s.CreateNotification(
				ctx,
				receiverUserID,
				"Transferência recebida",
				fmt.Sprintf("Recebeste %s MT de %s (%s)", amountText, senderName, fingerprint),
				"TRANSACTION_RECEIVED",
			)
		}
	}

	return &HandshakeTransferResult{
		HandshakeID:        handshakeID,
		TransactionID:      ledgerTxID,
		Fingerprint:        fingerprint,
		SenderName:         senderName,
		ReceiverName:       receiverName,
		ReceiverRole:       receiverRole,
		Purpose:            purpose,
		AmountCents:        amountCents,
		NewBalanceCents:    newSenderBal,
		NewSenderBalance:   newSenderBal,
		NewReceiverBalance: newReceiverBal,
		Status:             "COMMITTED",
		Timeline:           timeline,
		CreatedAt:          now,
	}, nil
}

// GetTransactionTracking devolve a linha do tempo detalhada de uma transação.
// Para registos antigos sem eventos em tx_tracking_events, sintetiza 4 passos a partir do ledger_transactions.
func (s *TopupService) GetTransactionTracking(ctx context.Context, txID string) ([]TrackingEvent, error) {
	txID = strings.TrimSpace(txID)
	if txID == "" {
		return nil, errors.New("transaction_id obrigatório")
	}

	rows, err := s.pool.Query(ctx, `
		SELECT step_order, step_code, title, COALESCE(detail, ''), status, created_at
		FROM tx_tracking_events
		WHERE transaction_id = $1::UUID
		ORDER BY step_order ASC
	`, txID)
	if err == nil {
		defer rows.Close()
		events := make([]TrackingEvent, 0)
		for rows.Next() {
			var ev TrackingEvent
			if scanErr := rows.Scan(&ev.StepOrder, &ev.StepCode, &ev.Title, &ev.Detail, &ev.Status, &ev.CreatedAt); scanErr == nil {
				events = append(events, ev)
			}
		}
		if len(events) > 0 {
			return events, nil
		}
	}

	// Fallback: sintetizar timeline limpa a partir de ledger_transactions
	var txType, debitName, creditName, purpose, fingerprint string
	var amountCents int64
	var createdAt time.Time
	err = s.pool.QueryRow(ctx, `
		SELECT lt.tx_type, dw.owner_name, cw.owner_name, COALESCE(lt.purpose, ''),
		       COALESCE(lt.tx_fingerprint, ''), lt.amount_cents, lt.created_at
		FROM ledger_transactions lt
		JOIN wallets dw ON dw.id = lt.debit_wallet_id
		JOIN wallets cw ON cw.id = lt.credit_wallet_id
		WHERE lt.id = $1::UUID
	`, txID).Scan(&txType, &debitName, &creditName, &purpose, &fingerprint, &amountCents, &createdAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("transação não encontrada")
		}
		return nil, err
	}
	if strings.TrimSpace(fingerprint) == "" {
		fingerprint = computeTxFingerprint(txID, txType, amountCents, createdAt)
	}
	amountText := formatMZN(amountCents)
	return []TrackingEvent{
		{
			StepOrder: 1,
			StepCode:  "INITIATED",
			Title:     "Pedido iniciado",
			Detail:    fmt.Sprintf("Operação %s de %s MT", txType, amountText),
			Status:    "DONE",
			CreatedAt: createdAt,
		},
		{
			StepOrder: 2,
			StepCode:  "DEBIT_CONFIRMED",
			Title:     "Débito confirmado",
			Detail:    fmt.Sprintf("-%s MT debitados de %s", amountText, debitName),
			Status:    "DONE",
			CreatedAt: createdAt,
		},
		{
			StepOrder: 3,
			StepCode:  "CREDIT_CONFIRMED",
			Title:     "Crédito confirmado",
			Detail:    fmt.Sprintf("+%s MT creditados em %s", amountText, creditName),
			Status:    "DONE",
			CreatedAt: createdAt,
		},
		{
			StepOrder: 4,
			StepCode:  "COMPLETED",
			Title:     "Transação concluída",
			Detail:    fmt.Sprintf("Registo imutável %s", fingerprint),
			Status:    "DONE",
			CreatedAt: createdAt,
		},
	}, nil
}

// StartProximityReceive cancela sessões WAITING antigas do mesmo utilizador e cria uma nova sessão RECEIVE de 3 minutos.
func (s *TopupService) StartProximityReceive(ctx context.Context, userID, walletID, displayName, role, purpose string, amountCents int64) (*ProximitySession, error) {
	if strings.TrimSpace(userID) == "" || strings.TrimSpace(walletID) == "" {
		return nil, errors.New("user_id e wallet_id são obrigatórios")
	}
	if amountCents < 0 {
		return nil, errors.New("o valor sugerido não pode ser negativo")
	}
	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		displayName = "Utilizador Kesh"
	}
	role = strings.ToUpper(strings.TrimSpace(role))
	if role == "" {
		role = "CONSUMER"
	}
	purpose = strings.TrimSpace(purpose)

	// Cancelar sessões RECEIVE WAITING anteriores do mesmo utilizador (não afeta cobranças CHARGE/SEND)
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE user_id = $1 AND mode = 'RECEIVE' AND status = 'WAITING'
	`, userID)

	expiresAt := time.Now().UTC().Add(3 * time.Minute)
	var ps ProximitySession
	var err error
	for attempt := 0; attempt < 5; attempt++ {
		code := generateProximitySessionCode()
		err = s.pool.QueryRow(ctx, `
			INSERT INTO proximity_sessions (
				session_code, user_id, wallet_id, display_name, role, mode, amount_cents, purpose, status, expires_at
			) VALUES ($1, $2, $3, $4, $5, 'RECEIVE', $6, $7, 'WAITING', $8)
			RETURNING id, session_code, user_id, wallet_id, display_name, role, mode, amount_cents, COALESCE(purpose,''), status, matched_tx_id, expires_at, created_at
		`, code, userID, walletID, displayName, role, amountCents, purpose, expiresAt).Scan(
			&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status,
			&ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar sessão de aproximação: %w", err)
	}

	s.CreateNotification(
		ctx,
		userID,
		"Aproximação (Receber) ativa",
		fmt.Sprintf("A tua sessão %s está visível por 3 minutos para receber pagamentos.", ps.SessionCode),
		"PROXIMITY",
	)

	return &ps, nil
}

// ListActiveProximityReceivers expira sessões antigas e devolve sessões RECEIVE ativas próximas.
func (s *TopupService) ListActiveProximityReceivers(ctx context.Context, excludeWalletID string) ([]ProximitySession, error) {
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'EXPIRED'
		WHERE status = 'WAITING' AND expires_at <= NOW()
	`)

	rows, err := s.pool.Query(ctx, `
		SELECT ps.id, ps.session_code, ps.user_id, ps.wallet_id, ps.display_name, COALESCE(ps.operator_name, ''),
		       ps.role, ps.mode, ps.amount_cents, COALESCE(ps.purpose,''), ps.status, ps.matched_tx_id, ps.expires_at, ps.created_at
		FROM proximity_sessions ps
		JOIN users u ON u.id = ps.user_id
		WHERE ps.status = 'WAITING'
		  AND ps.mode IN ('RECEIVE', 'CHARGE')
		  AND ps.expires_at > NOW()
		  AND COALESCE(u.nfc_tap_enabled, TRUE) = TRUE
		  AND ($1 = '' OR ps.wallet_id::TEXT <> $1)
		ORDER BY ps.created_at DESC
		LIMIT 20
	`, strings.TrimSpace(excludeWalletID))
	if err != nil {
		return nil, fmt.Errorf("erro ao listar recetores por aproximação: %w", err)
	}
	defer rows.Close()

	list := make([]ProximitySession, 0)
	for rows.Next() {
		var ps ProximitySession
		if err := rows.Scan(
			&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName, &ps.OperatorName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status,
			&ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, ps)
	}
	return list, rows.Err()
}

// GetProximitySessionStatus devolve o estado atual de uma sessão de aproximação,
// incluindo os dados da transação (remetente, valor recebido e fingerprint) quando concluída.
func (s *TopupService) GetProximitySessionStatus(ctx context.Context, sessionID string) (*ProximitySession, error) {
	sessionID = strings.TrimSpace(sessionID)
	if sessionID == "" {
		return nil, errors.New("session_id obrigatório")
	}

	var ps ProximitySession
	err := s.pool.QueryRow(ctx, `
		SELECT ps.id, ps.session_code, ps.user_id, ps.wallet_id, ps.display_name, ps.role, ps.mode,
		       ps.amount_cents, COALESCE(ps.purpose,''), ps.status, ps.matched_tx_id,
		       CASE
		           WHEN ps.status = 'COMPLETED' AND COALESCE(lt.is_private, FALSE) = TRUE THEN 'Pagamento Privado'
		           WHEN ps.status = 'COMPLETED' THEN COALESCE(dw.owner_name, '')
		           ELSE ''
		       END AS sender_name,
		       COALESCE(lt.amount_cents, 0) AS received_amount_cents,
		       COALESCE(lt.tx_fingerprint, '') AS fingerprint,
		       ps.expires_at, ps.created_at
		FROM proximity_sessions ps
		LEFT JOIN ledger_transactions lt ON lt.id = ps.matched_tx_id
		LEFT JOIN wallets dw ON dw.id = lt.debit_wallet_id
		WHERE ps.id::TEXT = $1 OR UPPER(ps.session_code) = UPPER($1)
		LIMIT 1
	`, sessionID).Scan(
		&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName,
		&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status,
		&ps.MatchedTxID, &ps.SenderName, &ps.ReceivedAmountCents, &ps.Fingerprint,
		&ps.ExpiresAt, &ps.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("sessão de aproximação não encontrada")
		}
		return nil, err
	}

	if ps.Status == "WAITING" && time.Now().After(ps.ExpiresAt) {
		_, _ = s.pool.Exec(ctx, "UPDATE proximity_sessions SET status = 'EXPIRED' WHERE id = $1", ps.ID)
		ps.Status = "EXPIRED"
	}

	return &ps, nil
}

// CancelProximitySession cancela explicitamente uma sessão WAITING do utilizador.
func (s *TopupService) CancelProximitySession(ctx context.Context, userID, sessionID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE id = $1::UUID AND user_id = $2::UUID AND status = 'WAITING'
	`, strings.TrimSpace(sessionID), strings.TrimSpace(userID))
	return err
}

// GetActiveProximityReceiveSession devolve a sessão RECEIVE WAITING ativa do utilizador (se existir).
func (s *TopupService) GetActiveProximityReceiveSession(ctx context.Context, userID string) (*ProximitySession, error) {
	var ps ProximitySession
	err := s.pool.QueryRow(ctx, `
		SELECT id, session_code, user_id, wallet_id, display_name, role, mode, amount_cents, COALESCE(purpose,''), status, matched_tx_id, expires_at, created_at
		FROM proximity_sessions
		WHERE user_id = $1::UUID
		  AND mode = 'RECEIVE'
		  AND status = 'WAITING'
		  AND expires_at > NOW()
		ORDER BY created_at DESC
		LIMIT 1
	`, strings.TrimSpace(userID)).Scan(
		&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName,
		&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status,
		&ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &ps, nil
}

// SendProximityPayment executa o Handshake completo para uma sessão RECEIVE ativa e marca-a como COMPLETED.
func (s *TopupService) SendProximityPayment(ctx context.Context, payerUserID, payerWalletID, receiverSessionID, purpose, idempKey string, amountCents int64) (*HandshakeTransferResult, error) {
	ps, err := s.GetProximitySessionStatus(ctx, receiverSessionID)
	if err != nil {
		return nil, err
	}
	if ps.Status != "WAITING" {
		return nil, fmt.Errorf("esta sessão de aproximação já não está disponível (estado: %s)", ps.Status)
	}
	if ps.Mode != "RECEIVE" && ps.Mode != "CHARGE" {
		return nil, errors.New("esta sessão não está em modo de recebimento ou cobrança")
	}
	if ps.Mode == "CHARGE" && ps.AmountCents > 0 {
		amountCents = ps.AmountCents
	} else if amountCents <= 0 {
		amountCents = ps.AmountCents
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		if strings.TrimSpace(ps.Purpose) != "" {
			purpose = ps.Purpose
		} else {
			purpose = "Pagamento por aproximação Kesh"
		}
	}

	res, err := s.ExecuteHandshakeTransfer(ctx, payerUserID, payerWalletID, ps.WalletID, purpose, "PROXIMITY", idempKey, amountCents)
	if err != nil {
		return nil, err
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'COMPLETED', matched_tx_id = $2::UUID
		WHERE id = $1
	`, ps.ID, res.TransactionID)

	return res, nil
}

// StartProximitySend cria uma sessão ativa de envio (mode='SEND') visível para quem está no modo Receber.
func (s *TopupService) StartProximitySend(ctx context.Context, userID, walletID, displayName, role, purpose string, amountCents int64) (*ProximitySession, error) {
	if strings.TrimSpace(userID) == "" || strings.TrimSpace(walletID) == "" {
		return nil, errors.New("user_id e wallet_id são obrigatórios")
	}
	if amountCents <= 0 {
		return nil, errors.New("o valor a enviar deve ser maior que zero")
	}
	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		displayName = "Utilizador Kesh"
	}
	role = strings.ToUpper(strings.TrimSpace(role))
	if role == "" {
		role = "CONSUMER"
	}
	purpose = strings.TrimSpace(purpose)
	if purpose == "" {
		purpose = "Pagamento por aproximação Kesh"
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'CANCELLED'
		WHERE user_id = $1 AND mode = 'SEND' AND status = 'WAITING'
	`, userID)

	expiresAt := time.Now().UTC().Add(3 * time.Minute)
	var ps ProximitySession
	var err error
	for attempt := 0; attempt < 5; attempt++ {
		code := generateProximitySessionCode()
		err = s.pool.QueryRow(ctx, `
			INSERT INTO proximity_sessions (
				session_code, user_id, wallet_id, display_name, role, mode, amount_cents, purpose, status, expires_at
			) VALUES ($1, $2, $3, $4, $5, 'SEND', $6, $7, 'WAITING', $8)
			RETURNING id, session_code, user_id, wallet_id, display_name, role, mode, amount_cents, COALESCE(purpose,''), status, matched_tx_id, expires_at, created_at
		`, code, userID, walletID, displayName, role, amountCents, purpose, expiresAt).Scan(
			&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status,
			&ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar envio por aproximação: %w", err)
	}
	return &ps, nil
}

// ListActiveProximitySenders lista sessões SEND ativas para exibição imediata na tela de Receber.
func (s *TopupService) ListActiveProximitySenders(ctx context.Context, excludeWalletID string) ([]ProximitySession, error) {
	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'EXPIRED'
		WHERE status = 'WAITING' AND expires_at <= NOW()
	`)

	rows, err := s.pool.Query(ctx, `
		SELECT ps.id, ps.session_code, ps.user_id, ps.wallet_id, ps.display_name, ps.role, ps.mode,
		       ps.amount_cents, COALESCE(ps.purpose,''), ps.status, ps.matched_tx_id, ps.expires_at, ps.created_at
		FROM proximity_sessions ps
		JOIN users u ON u.id = ps.user_id
		WHERE ps.status = 'WAITING'
		  AND ps.mode = 'SEND'
		  AND ps.amount_cents > 0
		  AND ps.expires_at > NOW()
		  AND COALESCE(u.nfc_tap_enabled, TRUE) = TRUE
		  AND ($1 = '' OR ps.wallet_id::TEXT <> $1)
		ORDER BY ps.created_at DESC
		LIMIT 20
	`, strings.TrimSpace(excludeWalletID))
	if err != nil {
		return nil, fmt.Errorf("erro ao listar emissores por aproximação: %w", err)
	}
	defer rows.Close()

	list := make([]ProximitySession, 0)
	for rows.Next() {
		var ps ProximitySession
		if err := rows.Scan(
			&ps.ID, &ps.SessionCode, &ps.UserID, &ps.WalletID, &ps.DisplayName,
			&ps.Role, &ps.Mode, &ps.AmountCents, &ps.Purpose, &ps.Status,
			&ps.MatchedTxID, &ps.ExpiresAt, &ps.CreatedAt,
		); err != nil {
			return nil, err
		}
		list = append(list, ps)
	}
	return list, rows.Err()
}

// AcceptProximitySend permite que o recetor aceite uma sessão SEND ativa, concluindo o Handshake.
func (s *TopupService) AcceptProximitySend(ctx context.Context, receiverUserID, receiverWalletID, sendSessionID, idempKey string) (*HandshakeTransferResult, error) {
	ps, err := s.GetProximitySessionStatus(ctx, sendSessionID)
	if err != nil {
		return nil, err
	}
	if ps.Status != "WAITING" {
		return nil, fmt.Errorf("esta oferta de envio já não está disponível (estado: %s)", ps.Status)
	}
	if ps.Mode != "SEND" {
		return nil, errors.New("esta sessão não é uma oferta de envio")
	}
	if ps.WalletID == receiverWalletID {
		return nil, errors.New("não pode aceitar o seu próprio envio")
	}

	purpose := strings.TrimSpace(ps.Purpose)
	if purpose == "" {
		purpose = "Pagamento por aproximação Kesh"
	}

	res, err := s.ExecuteHandshakeTransfer(ctx, ps.UserID, ps.WalletID, receiverWalletID, purpose, "PROXIMITY", idempKey, ps.AmountCents)
	if err != nil {
		return nil, err
	}

	_, _ = s.pool.Exec(ctx, `
		UPDATE proximity_sessions
		SET status = 'COMPLETED', matched_tx_id = $2::UUID
		WHERE id = $1
	`, ps.ID, res.TransactionID)

	return res, nil
}

// CancelAndRefundStoreToken cancela um token de loja PENDING originado de WALLET e devolve integralmente o saldo ao pagador.
func (s *TopupService) CancelAndRefundStoreToken(ctx context.Context, rawCode, payerWalletID string) (int64, error) {
	clean := strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(rawCode), " ", ""), "-", "")
	if strings.HasPrefix(strings.ToUpper(clean), "KESH:") {
		parts := strings.Split(clean, ":")
		if len(parts) >= 2 {
			clean = parts[1]
		}
	}
	if clean == "" || strings.TrimSpace(payerWalletID) == "" {
		return 0, errors.New("código do token e carteira do pagador são obrigatórios")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)

	var tokID, tokStatus, sourceType string
	var tokPayerWalletID *string
	var amountCents int64
	err = tx.QueryRow(ctx, `
		SELECT id, status, source_type, payer_wallet_id, amount_cents
		FROM payment_tokens
		WHERE token_code = $1
		FOR UPDATE NOWAIT
	`, clean).Scan(&tokID, &tokStatus, &sourceType, &tokPayerWalletID, &amountCents)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, errors.New("token de pagamento não encontrado")
		}
		return 0, err
	}
	if tokStatus != "PENDING" {
		return 0, fmt.Errorf("apenas tokens pendentes podem ser cancelados (estado: %s)", tokStatus)
	}
	if sourceType != "WALLET" {
		return 0, errors.New("apenas tokens gerados a partir de carteira suportam reembolso automático")
	}
	if tokPayerWalletID == nil || *tokPayerWalletID != payerWalletID {
		return 0, errors.New("este token não pertence à sua carteira")
	}

	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowID)
	if err != nil || escrowID == "" {
		return 0, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}

	// Lock determinístico das carteiras
	firstID, secondID := payerWalletID, escrowID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return 0, err
	}
	if firstID != secondID {
		if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
			return 0, err
		}
	} else {
		bal2 = bal1
	}

	payerBal := bal1
	escrowBal := bal2
	if firstID != payerWalletID {
		payerBal = bal2
		escrowBal = bal1
	}

	if escrowID != payerWalletID {
		if escrowBal < amountCents {
			return 0, errors.New("custódia central com saldo insuficiente para reembolso")
		}
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2", amountCents, escrowID); err != nil {
			return 0, err
		}
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", amountCents, payerWalletID); err != nil {
			return 0, err
		}
		payerBal += amountCents
	}

	if _, err := tx.Exec(ctx, "UPDATE payment_tokens SET status = 'CANCELLED' WHERE id = $1", tokID); err != nil {
		return 0, err
	}

	refundIdemp := fmt.Sprintf("store_token_refund_%s", tokID)
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference, purpose
		) VALUES ($1, 'STORE_TOKEN_REFUND', $2, $3, $4, 0, 'INTERNAL', $5, $6)
	`, refundIdemp, escrowID, payerWalletID, amountCents, "REFUND_"+clean, "Reembolso automático de token de loja cancelado"); err != nil {
		return 0, fmt.Errorf("falha ao registar reembolso no livro-razão: %w", err)
	}

	var payerUserID string
	_ = tx.QueryRow(ctx, "SELECT COALESCE(user_id::TEXT, '') FROM wallets WHERE id = $1", payerWalletID).Scan(&payerUserID)

	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}

	if payerUserID != "" {
		s.CreateNotification(
			ctx,
			payerUserID,
			"Token cancelado — saldo devolvido",
			fmt.Sprintf("O token %s foi cancelado e %s MT foram devolvidos à tua carteira.", formatSixDigit(clean), formatMZN(amountCents)),
			"TRANSACTION",
		)
	}

	return payerBal, nil
}
