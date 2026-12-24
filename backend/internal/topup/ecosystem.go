// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

type NotificationItem struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Title     string    `json:"title"`
	Message   string    `json:"message"`
	Category  string    `json:"category"`
	IsRead    bool      `json:"is_read"`
	CreatedAt time.Time `json:"created_at"`
}

type AccountVerificationStatus struct {
	UserID            string     `json:"user_id"`
	AccountType       string     `json:"account_type"`
	VerificationBadge string     `json:"verification_badge"`
	BINumber          string     `json:"bi_number"`
	Role              string     `json:"role"`
	VerifiedAt        *time.Time `json:"verified_at,omitempty"`
}

type DetailedTransaction struct {
	ID                string    `json:"id"`
	TxType            string    `json:"tx_type"`
	Direction         string    `json:"direction"`
	Counterparty      string    `json:"counterparty"`
	CounterpartyRole  string    `json:"counterparty_role"`
	Purpose           string    `json:"purpose"`
	ExternalProvider  string    `json:"external_provider"`
	ExternalReference string    `json:"external_reference"`
	Channel           string    `json:"channel"`
	LocationHint      string    `json:"location_hint"`
	Fingerprint       string    `json:"fingerprint"`
	IsPrivate         bool      `json:"is_private"`
	AmountCents       int64     `json:"amount_cents"`
	FeeCents          int64     `json:"fee_cents"`
	CreatedAt         time.Time `json:"created_at"`
}

// RecentRecipient representa um destinatário pessoal recente (exclusivamente CONSUMER) para Quick Send.
type RecentRecipient struct {
	UserID       string    `json:"user_id"`
	FullName     string    `json:"full_name"`
	MaskedName   string    `json:"masked_name"`
	Handle       string    `json:"handle"`
	KeshIDDigits string    `json:"kesh_id_digits"`
	PhoneLocal   string    `json:"phone_local"`
	LastTxAt     time.Time `json:"last_tx_at"`
}

var allowedAccountTypes = map[string]bool{
	"PERSONAL":          true,
	"PRO":               true,
	"BUSINESS":          true,
	"VERIFIED_BUSINESS": true,
	"AGENT":             true,
	"ENTERPRISE":        true,
}

var allowedVerificationBadges = map[string]bool{
	"IDENTITY_VERIFIED": true,
	"PRO_VERIFIED":      true,
	"BUSINESS_VERIFIED": true,
}

// CreateNotification grava uma notificação de forma best-effort (não interrompe o fluxo principal).
func (s *TopupService) CreateNotification(ctx context.Context, userID, title, message, category string) {
	if strings.TrimSpace(userID) == "" || strings.TrimSpace(title) == "" {
		return
	}
	if strings.TrimSpace(category) == "" {
		category = "TRANSACTION"
	}
	_, _ = s.pool.Exec(ctx, `
		INSERT INTO notifications (user_id, title, message, category)
		VALUES ($1, $2, $3, $4)
	`, userID, strings.TrimSpace(title), strings.TrimSpace(message), strings.ToUpper(strings.TrimSpace(category)))
}

// ListUserNotifications devolve as notificações recentes do utilizador e o total de não lidas.
func (s *TopupService) ListUserNotifications(ctx context.Context, userID string, limit int) ([]NotificationItem, int, error) {
	return s.ListUserNotificationsByCategory(ctx, userID, "", limit)
}

// ListUserNotificationsByCategory devolve as notificações do utilizador filtradas por categoria
// ("", "ALL", "TRANSACTION", "SECURITY", "PROMO") e o total global de não lidas.
func (s *TopupService) ListUserNotificationsByCategory(ctx context.Context, userID, category string, limit int) ([]NotificationItem, int, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, 0, errors.New("user_id obrigatório")
	}
	if limit <= 0 || limit > 100 {
		limit = 30
	}

	var unreadCount int
	if err := s.pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM notifications
		WHERE user_id = $1 AND is_read = FALSE
	`, userID).Scan(&unreadCount); err != nil {
		return nil, 0, fmt.Errorf("erro ao contar notificações não lidas: %w", err)
	}

	cat := strings.ToUpper(strings.TrimSpace(category))
	var (
		query string
		args  []any
	)
	switch cat {
	case "", "ALL":
		query = `
			SELECT id, user_id, title, message, category, is_read, created_at
			FROM notifications
			WHERE user_id = $1
			ORDER BY created_at DESC
			LIMIT $2
		`
		args = []any{userID, limit}
	case "TRANSACTION":
		query = `
			SELECT id, user_id, title, message, category, is_read, created_at
			FROM notifications
			WHERE user_id = $1
			  AND (
			      UPPER(category) LIKE 'TRANSACTION%'
			      OR UPPER(category) IN ('CREDIT', 'DEBIT')
			      OR UPPER(category) LIKE 'CARD%'
			      OR UPPER(category) LIKE 'HANDSHAKE%'
			      OR UPPER(category) LIKE 'PROXIMITY%'
			      OR UPPER(category) LIKE 'GROUP%'
			      OR UPPER(category) LIKE 'ESCROW%'
			      OR UPPER(category) LIKE 'BILL%'
			  )
			ORDER BY created_at DESC
			LIMIT $2
		`
		args = []any{userID, limit}
	case "SECURITY":
		query = `
			SELECT id, user_id, title, message, category, is_read, created_at
			FROM notifications
			WHERE user_id = $1
			  AND (
			      UPPER(category) LIKE 'SEC%'
			      OR UPPER(category) LIKE 'AUTH%'
			      OR UPPER(category) LIKE 'KYC%'
			      OR UPPER(category) LIKE 'VERIF%'
			  )
			ORDER BY created_at DESC
			LIMIT $2
		`
		args = []any{userID, limit}
	case "PROMO":
		query = `
			SELECT id, user_id, title, message, category, is_read, created_at
			FROM notifications
			WHERE user_id = $1
			  AND (
			      UPPER(category) LIKE 'PROMO%'
			      OR UPPER(category) LIKE 'NEWS%'
			      OR UPPER(category) LIKE 'UPGRADE%'
			  )
			ORDER BY created_at DESC
			LIMIT $2
		`
		args = []any{userID, limit}
	default:
		query = `
			SELECT id, user_id, title, message, category, is_read, created_at
			FROM notifications
			WHERE user_id = $1 AND UPPER(category) = $2
			ORDER BY created_at DESC
			LIMIT $3
		`
		args = []any{userID, cat, limit}
	}

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("erro ao listar notificações: %w", err)
	}
	defer rows.Close()

	items := make([]NotificationItem, 0)
	for rows.Next() {
		var n NotificationItem
		if err := rows.Scan(&n.ID, &n.UserID, &n.Title, &n.Message, &n.Category, &n.IsRead, &n.CreatedAt); err != nil {
			return nil, 0, err
		}
		items = append(items, n)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return items, unreadCount, nil
}

// MarkNotificationRead marca uma notificação específica como lida para o utilizador.
func (s *TopupService) MarkNotificationRead(ctx context.Context, userID, notifID string) error {
	if strings.TrimSpace(userID) == "" || strings.TrimSpace(notifID) == "" {
		return errors.New("user_id e notif_id são obrigatórios")
	}
	_, err := s.pool.Exec(ctx, `
		UPDATE notifications
		SET is_read = TRUE
		WHERE id = $1 AND user_id = $2
	`, notifID, userID)
	return err
}

// MarkAllNotificationsRead marca todas as notificações do utilizador como lidas.
func (s *TopupService) MarkAllNotificationsRead(ctx context.Context, userID string) error {
	if strings.TrimSpace(userID) == "" {
		return errors.New("user_id obrigatório")
	}
	_, err := s.pool.Exec(ctx, `
		UPDATE notifications
		SET is_read = TRUE
		WHERE user_id = $1 AND is_read = FALSE
	`, userID)
	return err
}

// GetAccountVerificationStatus consulta o tipo de conta, selo de verificação e metadados KYC do utilizador.
func (s *TopupService) GetAccountVerificationStatus(ctx context.Context, userID string) (*AccountVerificationStatus, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, errors.New("user_id obrigatório")
	}
	var st AccountVerificationStatus
	err := s.pool.QueryRow(ctx, `
		SELECT id,
		       COALESCE(account_type, 'PERSONAL'),
		       COALESCE(verification_badge, 'NONE'),
		       COALESCE(bi_number, ''),
		       COALESCE(role, 'CONSUMER'),
		       verified_at
		FROM users
		WHERE id = $1
	`, userID).Scan(&st.UserID, &st.AccountType, &st.VerificationBadge, &st.BINumber, &st.Role, &st.VerifiedAt)
	if err != nil {
		return nil, fmt.Errorf("erro ao obter estado de verificação da conta: %w", err)
	}
	return &st, nil
}

// RequestAccountUpgrade regista um pedido de evolução de conta e notifica o utilizador.
func (s *TopupService) RequestAccountUpgrade(ctx context.Context, userID, targetAccountType, biOrNuit string) (*AccountVerificationStatus, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, errors.New("user_id obrigatório")
	}
	target := strings.ToUpper(strings.TrimSpace(targetAccountType))
	if !allowedAccountTypes[target] {
		return nil, fmt.Errorf("tipo de conta inválido: %s", targetAccountType)
	}

	doc := strings.TrimSpace(biOrNuit)
	if doc != "" {
		_, err := s.pool.Exec(ctx, `
			UPDATE users
			SET bi_number = $2,
			    updated_at = NOW()
			WHERE id = $1
		`, userID, doc)
		if err != nil {
			return nil, fmt.Errorf("erro ao atualizar documento de identificação: %w", err)
		}
	}

	s.CreateNotification(
		ctx,
		userID,
		"Pedido de Upgrade em Análise",
		fmt.Sprintf("Recebemos o seu pedido de evolução para conta %s. A equipa de conformidade irá validar os seus dados.", target),
		"VERIFICATION",
	)

	return s.GetAccountVerificationStatus(ctx, userID)
}

// AdminApproveVerification aprova e atribui tipo de conta e selo oficial de verificação.
func (s *TopupService) AdminApproveVerification(ctx context.Context, targetUserID, accountType, badge string) (*AccountVerificationStatus, error) {
	if strings.TrimSpace(targetUserID) == "" {
		return nil, errors.New("target_user_id obrigatório")
	}
	accType := strings.ToUpper(strings.TrimSpace(accountType))
	if !allowedAccountTypes[accType] {
		return nil, fmt.Errorf("tipo de conta inválido: %s", accountType)
	}
	normBadge := strings.ToUpper(strings.TrimSpace(badge))
	if !allowedVerificationBadges[normBadge] {
		return nil, fmt.Errorf("selo de verificação inválido: %s (use IDENTITY_VERIFIED, PRO_VERIFIED ou BUSINESS_VERIFIED)", badge)
	}

	var st AccountVerificationStatus
	err := s.pool.QueryRow(ctx, `
		UPDATE users
		SET account_type = $2,
		    verification_badge = $3,
		    verified_at = NOW(),
		    updated_at = NOW()
		WHERE id = $1
		RETURNING id, account_type, verification_badge, COALESCE(bi_number, ''), COALESCE(role, 'CONSUMER'), verified_at
	`, targetUserID, accType, normBadge).Scan(
		&st.UserID, &st.AccountType, &st.VerificationBadge, &st.BINumber, &st.Role, &st.VerifiedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("erro ao aprovar verificação da conta: %w", err)
	}

	s.CreateNotification(
		ctx,
		targetUserID,
		"Conta Verificada com Sucesso",
		fmt.Sprintf("A sua conta foi atualizada para %s com o selo %s.", accType, normBadge),
		"VERIFICATION",
	)

	return &st, nil
}

// VerifyUserProfileKYC valida e conclui a verificação KYC do perfil do utilizador (BI + Data de Nascimento).
func (s *TopupService) VerifyUserProfileKYC(ctx context.Context, userID, biNumber, birthDate string) (*AccountVerificationStatus, error) {
	if strings.TrimSpace(userID) == "" {
		return nil, errors.New("user_id obrigatório")
	}
	bi := strings.TrimSpace(biNumber)
	bd := strings.TrimSpace(birthDate)
	if len(bi) < 6 {
		return nil, errors.New("informe um número de BI / documento válido (mínimo 6 caracteres)")
	}
	if bd == "" {
		return nil, errors.New("informe a sua data de nascimento (ex: DD/MM/AAAA)")
	}

	var st AccountVerificationStatus
	err := s.pool.QueryRow(ctx, `
		UPDATE users
		SET bi_number = $2,
		    birth_date = $3,
		    verification_badge = CASE
		        WHEN role IN ('SUPER_ADMIN', 'MERCHANT_ADMIN') THEN 'BUSINESS_VERIFIED'
		        WHEN role = 'AGENT_POS' THEN 'PRO_VERIFIED'
		        ELSE 'IDENTITY_VERIFIED'
		    END,
		    verified_at = COALESCE(verified_at, NOW()),
		    status = 'ACTIVE',
		    updated_at = NOW()
		WHERE id = $1
		RETURNING id, COALESCE(account_type, 'PERSONAL'), COALESCE(verification_badge, 'IDENTITY_VERIFIED'),
		          COALESCE(bi_number, ''), COALESCE(role, 'CONSUMER'), verified_at
	`, userID, bi, bd).Scan(
		&st.UserID, &st.AccountType, &st.VerificationBadge, &st.BINumber, &st.Role, &st.VerifiedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("erro ao verificar KYC do perfil: %w", err)
	}

	s.CreateNotification(
		ctx,
		userID,
		"Perfil KYC Verificado",
		"A sua identidade foi verificada com sucesso. Já pode requisitar o seu Cartão Virtual Kesh.",
		"KYC",
	)
	return &st, nil
}

func computeTxFingerprint(id, txType string, amountCents int64, createdAt time.Time) string {
	payload := fmt.Sprintf("%s|%s|%d|%s", id, txType, amountCents, createdAt.UTC().Format(time.RFC3339Nano))
	sum := sha256.Sum256([]byte(payload))
	return "KSH-" + strings.ToUpper(hex.EncodeToString(sum[:]))[:16]
}

// ListDetailedTransactions devolve o histórico auditável completo com contraparte, canal, localização e fingerprint criptográfico.
func (s *TopupService) ListDetailedTransactions(ctx context.Context, walletID string, limit int) ([]DetailedTransaction, error) {
	if strings.TrimSpace(walletID) == "" {
		return nil, errors.New("wallet_id obrigatório")
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	rows, err := s.pool.Query(ctx, `
		SELECT lt.id,
		       lt.tx_type,
		       CASE WHEN lt.credit_wallet_id = $1 THEN 'CREDIT' ELSE 'DEBIT' END AS direction,
		       CASE WHEN lt.credit_wallet_id = $1 THEN dw.owner_name ELSE cw.owner_name END AS counterparty,
		       CASE WHEN lt.credit_wallet_id = $1 THEN dw.owner_type ELSE cw.owner_type END AS counterparty_role,
		       COALESCE(lt.purpose, ''),
		       COALESCE(lt.external_provider, ''),
		       COALESCE(lt.external_reference, ''),
		       COALESCE(lt.channel, 'WEB'),
		       COALESCE(lt.location_hint, 'Moçambique'),
		       COALESCE(lt.tx_fingerprint, ''),
		       COALESCE(lt.is_private, FALSE),
		       lt.amount_cents,
		       lt.fee_cents,
		       lt.created_at
		FROM ledger_transactions lt
		JOIN wallets dw ON dw.id = lt.debit_wallet_id
		JOIN wallets cw ON cw.id = lt.credit_wallet_id
		WHERE lt.credit_wallet_id = $1 OR lt.debit_wallet_id = $1
		ORDER BY lt.created_at DESC
		LIMIT $2
	`, walletID, limit)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar transações detalhadas: %w", err)
	}
	defer rows.Close()

	list := make([]DetailedTransaction, 0)
	for rows.Next() {
		var tx DetailedTransaction
		if err := rows.Scan(
			&tx.ID,
			&tx.TxType,
			&tx.Direction,
			&tx.Counterparty,
			&tx.CounterpartyRole,
			&tx.Purpose,
			&tx.ExternalProvider,
			&tx.ExternalReference,
			&tx.Channel,
			&tx.LocationHint,
			&tx.Fingerprint,
			&tx.IsPrivate,
			&tx.AmountCents,
			&tx.FeeCents,
			&tx.CreatedAt,
		); err != nil {
			return nil, err
		}
		if tx.IsPrivate && tx.Direction == "CREDIT" {
			tx.Counterparty = "Pagamento Privado"
			tx.CounterpartyRole = "PRIVATE"
		}
		if strings.TrimSpace(tx.Fingerprint) == "" {
			tx.Fingerprint = computeTxFingerprint(tx.ID, tx.TxType, tx.AmountCents, tx.CreatedAt)
		}
		list = append(list, tx)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return list, nil
}

func formatLocalMozPhone(raw string) string {
	clean := strings.TrimSpace(raw)
	clean = strings.ReplaceAll(strings.ReplaceAll(clean, " ", ""), "-", "")
	if strings.HasPrefix(clean, "+258") && len(clean) == 13 {
		return clean[4:]
	}
	if strings.HasPrefix(clean, "258") && len(clean) == 12 {
		return clean[3:]
	}
	return clean
}

func buildUserHandle(username string, usernameCustomized bool, keshID string) string {
	u := strings.TrimSpace(username)
	digits := DigitsOnlyKeshID(keshID)
	if usernameCustomized && u != "" {
		return "@" + strings.TrimPrefix(u, "@")
	}
	if digits != "" {
		return "@" + digits
	}
	if u != "" && !strings.HasPrefix(u, "+") {
		return "@" + strings.TrimPrefix(u, "@")
	}
	return ""
}

// GetRecentPersonalRecipients devolve os últimos destinatários pessoais (estritamente CONSUMER)
// pagos ou transferidos a partir de walletID. NUNCA inclui Agentes, Comerciantes, Grupos ou carteiras de sistema.
func (s *TopupService) GetRecentPersonalRecipients(ctx context.Context, walletID string, limit int) ([]RecentRecipient, error) {
	walletID = strings.TrimSpace(walletID)
	if walletID == "" {
		return nil, errors.New("wallet_id obrigatório")
	}
	if limit <= 0 {
		limit = 6
	}
	if limit > 30 {
		limit = 30
	}

	rows, err := s.pool.Query(ctx, `
		SELECT u.id::TEXT,
		       u.full_name,
		       COALESCE(u.username, ''),
		       COALESCE(u.username_customized, FALSE),
		       COALESCE(u.kesh_id, ''),
		       COALESCE(u.phone_number, ''),
		       MAX(lt.created_at) AS last_tx_at
		FROM ledger_transactions lt
		JOIN wallets cw ON cw.id = lt.credit_wallet_id
		JOIN users u ON u.id = cw.user_id
		WHERE lt.debit_wallet_id = $1
		  AND lt.credit_wallet_id <> $1
		  AND cw.owner_type = 'CONSUMER'
		  AND u.role = 'CONSUMER'
		  AND cw.is_active = TRUE
		  AND u.status = 'ACTIVE'
		GROUP BY u.id, u.full_name, u.username, u.username_customized, u.kesh_id, u.phone_number
		ORDER BY last_tx_at DESC
		LIMIT $2
	`, walletID, limit)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar destinatários pessoais recentes: %w", err)
	}
	defer rows.Close()

	recipients := make([]RecentRecipient, 0)
	for rows.Next() {
		var (
			r                  RecentRecipient
			username           string
			usernameCustomized bool
			rawKeshID          string
			rawPhone           string
		)
		if err := rows.Scan(
			&r.UserID,
			&r.FullName,
			&username,
			&usernameCustomized,
			&rawKeshID,
			&rawPhone,
			&r.LastTxAt,
		); err != nil {
			return nil, err
		}
		r.FullName = strings.TrimSpace(r.FullName)
		r.MaskedName = MaskFullName(r.FullName)
		r.KeshIDDigits = DigitsOnlyKeshID(rawKeshID)
		r.Handle = buildUserHandle(username, usernameCustomized, rawKeshID)
		r.PhoneLocal = formatLocalMozPhone(rawPhone)
		recipients = append(recipients, r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return recipients, nil
}
