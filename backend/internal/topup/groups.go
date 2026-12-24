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

// WalletGroup representa uma Carteira de Grupo (Família, Amigos, Trabalho, Xitique) — N-02.
type WalletGroup struct {
	ID            string    `json:"id"`
	WalletID      string    `json:"wallet_id"`
	Name          string    `json:"name"`
	GroupType     string    `json:"group_type"`
	WithdrawRule  string    `json:"withdraw_rule"`
	InviteCode    string    `json:"invite_code"`
	CreatorUserID string    `json:"creator_user_id"`
	MemberRole    string    `json:"member_role,omitempty"`
	MemberCount   int       `json:"member_count"`
	BalanceCents  int64     `json:"balance_cents"`
	Currency      string    `json:"currency"`
	CreatedAt     time.Time `json:"created_at"`
}

// WalletGroupMember representa um participante de uma Carteira de Grupo.
type WalletGroupMember struct {
	UserID       string    `json:"user_id"`
	FullName     string    `json:"full_name"`
	MaskedName   string    `json:"masked_name"`
	Handle       string    `json:"handle"`
	KeshIDDigits string    `json:"kesh_id_digits"`
	Role         string    `json:"role"` // OWNER | ADMIN | MEMBER
	JoinedAt     time.Time `json:"joined_at"`
}

// GroupWithdrawRequest representa um pedido de levantamento pendente de aprovação num grupo com regra restrita.
type GroupWithdrawRequest struct {
	ID                string     `json:"id"`
	GroupID           string     `json:"group_id"`
	RequesterUserID   string     `json:"requester_user_id"`
	RequesterWalletID string     `json:"requester_wallet_id"`
	RequesterName     string     `json:"requester_name"`
	AmountCents       int64      `json:"amount_cents"`
	Purpose           string     `json:"purpose"`
	Status            string     `json:"status"` // PENDING | APPROVED | REJECTED
	ApproverUserID    *string    `json:"approver_user_id,omitempty"`
	DecidedAt         *time.Time `json:"decided_at,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
}

// WalletGroupDetail agrega o resumo do grupo, membros e pedidos recentes de levantamento.
type WalletGroupDetail struct {
	Group            WalletGroup            `json:"group"`
	Members          []WalletGroupMember    `json:"members"`
	WithdrawRequests []GroupWithdrawRequest `json:"withdraw_requests"`
}

// GroupTxResult devolve o comprovativo de depósito, levantamento imediato ou pedido pendente no grupo.
type GroupTxResult struct {
	GroupID              string    `json:"group_id"`
	TransactionID        string    `json:"transaction_id,omitempty"`
	RequestID            string    `json:"request_id,omitempty"`
	AmountCents          int64     `json:"amount_cents"`
	NewGroupBalanceCents int64     `json:"new_group_balance_cents"`
	NewUserBalanceCents  int64     `json:"new_user_balance_cents"`
	Purpose              string    `json:"purpose"`
	Status               string    `json:"status"` // COMPLETED | PENDING_APPROVAL | REJECTED
	CreatedAt            time.Time `json:"created_at"`
}

const groupInviteAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

func generateGroupInviteCode() (string, error) {
	var b strings.Builder
	b.WriteString("GRP-")
	max := big.NewInt(int64(len(groupInviteAlphabet)))
	for i := 0; i < 6; i++ {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		b.WriteByte(groupInviteAlphabet[n.Int64()])
	}
	return b.String(), nil
}

func normalizeGroupType(raw string) (string, error) {
	g := strings.ToUpper(strings.TrimSpace(raw))
	switch g {
	case "", "FRIENDS", "AMIGOS":
		return "FRIENDS", nil
	case "FAMILY", "FAMILIA", "FAMÍLIA":
		return "FAMILY", nil
	case "WORK", "TRABALHO":
		return "WORK", nil
	case "XITIQUE", "SAVINGS", "POUPANCA":
		return "XITIQUE", nil
	case "OTHER", "OUTRO":
		return "OTHER", nil
	default:
		return "", fmt.Errorf("tipo de grupo inválido: %s (use FAMILY, FRIENDS, WORK ou XITIQUE)", raw)
	}
}

func normalizeGroupWithdrawRule(raw string) (string, error) {
	r := strings.ToUpper(strings.TrimSpace(raw))
	switch r {
	case "ALL", "TODOS":
		return "ALL", nil
	case "", "APPROVAL_REQUIRED", "APPROVAL", "LIMITED", "LIMITADO", "OWNER_APPROVAL", "ADMIN_APPROVAL":
		return "APPROVAL_REQUIRED", nil
	default:
		return "", fmt.Errorf("regra de levantamento inválida: %s (use ALL ou APPROVAL_REQUIRED)", raw)
	}
}

// CreateWalletGroup cria uma nova carteira partilhada (owner_type = 'GROUP'), o registo em wallet_groups
// com invite_code GRP-XXXXXX e adiciona o criador como OWNER em wallet_group_members (N-02).
func (s *TopupService) CreateWalletGroup(ctx context.Context, creatorUserID, name, groupType, withdrawRule string) (*WalletGroupDetail, error) {
	creatorUserID = strings.TrimSpace(creatorUserID)
	name = strings.TrimSpace(name)
	if creatorUserID == "" {
		return nil, errors.New("creator_user_id obrigatório")
	}
	if len(name) < 2 || len(name) > 100 {
		return nil, errors.New("o nome do grupo deve ter entre 2 e 100 caracteres")
	}

	normType, err := normalizeGroupType(groupType)
	if err != nil {
		return nil, err
	}
	normRule, err := normalizeGroupWithdrawRule(withdrawRule)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	ownerName := "Grupo: " + name
	if len(ownerName) > 150 {
		ownerName = ownerName[:150]
	}

	var groupWalletID string
	err = tx.QueryRow(ctx, `
		INSERT INTO wallets (user_id, owner_name, owner_type, balance_cents, currency, is_active)
		VALUES (NULL, $1, 'GROUP', 0, 'MZN', TRUE)
		RETURNING id::TEXT
	`, ownerName).Scan(&groupWalletID)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar carteira do grupo: %w", err)
	}

	var grp WalletGroup
	for attempt := 0; attempt < 6; attempt++ {
		code, codeErr := generateGroupInviteCode()
		if codeErr != nil {
			return nil, fmt.Errorf("falha ao gerar código de convite: %w", codeErr)
		}
		err = tx.QueryRow(ctx, `
			INSERT INTO wallet_groups (
				wallet_id, name, group_type, withdraw_rule, invite_code, creator_user_id
			) VALUES ($1::UUID, $2, $3, $4, $5, $6::UUID)
			RETURNING id::TEXT, wallet_id::TEXT, name, group_type, withdraw_rule, invite_code, creator_user_id::TEXT, created_at
		`, groupWalletID, name, normType, normRule, code, creatorUserID).Scan(
			&grp.ID, &grp.WalletID, &grp.Name, &grp.GroupType, &grp.WithdrawRule, &grp.InviteCode, &grp.CreatorUserID, &grp.CreatedAt,
		)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, fmt.Errorf("falha ao registar carteira de grupo: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO wallet_group_members (group_id, user_id, role)
		VALUES ($1::UUID, $2::UUID, 'OWNER')
	`, grp.ID, creatorUserID); err != nil {
		return nil, fmt.Errorf("falha ao adicionar criador ao grupo: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.CreateNotification(
		ctx,
		creatorUserID,
		"Carteira de Grupo criada",
		fmt.Sprintf("Criaste o grupo \"%s\" (Convite: %s).", grp.Name, grp.InviteCode),
		"TRANSACTION_GROUP",
	)

	return s.GetGroupDetail(ctx, creatorUserID, grp.ID)
}

// ListUserGroups lista todas as Carteiras de Grupo às quais o utilizador pertence (N-02).
func (s *TopupService) ListUserGroups(ctx context.Context, userID string) ([]WalletGroup, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	rows, err := s.pool.Query(ctx, `
		SELECT g.id::TEXT,
		       g.wallet_id::TEXT,
		       g.name,
		       g.group_type,
		       g.withdraw_rule,
		       g.invite_code,
		       g.creator_user_id::TEXT,
		       m.role,
		       (SELECT COUNT(*) FROM wallet_group_members gm WHERE gm.group_id = g.id) AS member_count,
		       w.balance_cents,
		       w.currency,
		       g.created_at
		FROM wallet_group_members m
		JOIN wallet_groups g ON g.id = m.group_id
		JOIN wallets w ON w.id = g.wallet_id
		WHERE m.user_id = $1::UUID
		ORDER BY g.created_at DESC
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar grupos do utilizador: %w", err)
	}
	defer rows.Close()

	groups := make([]WalletGroup, 0)
	for rows.Next() {
		var g WalletGroup
		if err := rows.Scan(
			&g.ID,
			&g.WalletID,
			&g.Name,
			&g.GroupType,
			&g.WithdrawRule,
			&g.InviteCode,
			&g.CreatorUserID,
			&g.MemberRole,
			&g.MemberCount,
			&g.BalanceCents,
			&g.Currency,
			&g.CreatedAt,
		); err != nil {
			return nil, err
		}
		groups = append(groups, g)
	}
	return groups, rows.Err()
}

// GetGroupDetail devolve os detalhes completos de uma Carteira de Grupo (saldo, membros e pedidos de levantamento).
func (s *TopupService) GetGroupDetail(ctx context.Context, userID, groupID string) (*WalletGroupDetail, error) {
	userID = strings.TrimSpace(userID)
	groupID = strings.TrimSpace(groupID)
	if userID == "" || groupID == "" {
		return nil, errors.New("user_id e group_id são obrigatórios")
	}

	var detail WalletGroupDetail
	err := s.pool.QueryRow(ctx, `
		SELECT g.id::TEXT,
		       g.wallet_id::TEXT,
		       g.name,
		       g.group_type,
		       g.withdraw_rule,
		       g.invite_code,
		       g.creator_user_id::TEXT,
		       m.role,
		       w.balance_cents,
		       w.currency,
		       g.created_at
		FROM wallet_groups g
		JOIN wallet_group_members m ON m.group_id = g.id AND m.user_id = $2::UUID
		JOIN wallets w ON w.id = g.wallet_id
		WHERE g.id = $1::UUID
	`, groupID, userID).Scan(
		&detail.Group.ID,
		&detail.Group.WalletID,
		&detail.Group.Name,
		&detail.Group.GroupType,
		&detail.Group.WithdrawRule,
		&detail.Group.InviteCode,
		&detail.Group.CreatorUserID,
		&detail.Group.MemberRole,
		&detail.Group.BalanceCents,
		&detail.Group.Currency,
		&detail.Group.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("grupo não encontrado ou não tem permissão para aceder")
		}
		return nil, fmt.Errorf("erro ao obter detalhes do grupo: %w", err)
	}

	mRows, err := s.pool.Query(ctx, `
		SELECT m.user_id::TEXT,
		       u.full_name,
		       COALESCE(u.username, ''),
		       COALESCE(u.username_customized, FALSE),
		       COALESCE(u.kesh_id, ''),
		       m.role,
		       m.joined_at
		FROM wallet_group_members m
		JOIN users u ON u.id = m.user_id
		WHERE m.group_id = $1::UUID
		ORDER BY CASE m.role WHEN 'OWNER' THEN 0 WHEN 'ADMIN' THEN 1 ELSE 2 END, m.joined_at ASC
	`, groupID)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar membros do grupo: %w", err)
	}
	defer mRows.Close()

	detail.Members = make([]WalletGroupMember, 0)
	for mRows.Next() {
		var (
			mem             WalletGroupMember
			username        string
			usernameCust    bool
			rawKeshID       string
		)
		if err := mRows.Scan(
			&mem.UserID,
			&mem.FullName,
			&username,
			&usernameCust,
			&rawKeshID,
			&mem.Role,
			&mem.JoinedAt,
		); err != nil {
			return nil, err
		}
		mem.FullName = strings.TrimSpace(mem.FullName)
		mem.MaskedName = MaskFullName(mem.FullName)
		mem.KeshIDDigits = DigitsOnlyKeshID(rawKeshID)
		mem.Handle = buildUserHandle(username, usernameCust, rawKeshID)
		detail.Members = append(detail.Members, mem)
	}
	if err := mRows.Err(); err != nil {
		return nil, err
	}
	detail.Group.MemberCount = len(detail.Members)

	rRows, err := s.pool.Query(ctx, `
		SELECT r.id::TEXT,
		       r.group_id::TEXT,
		       r.requester_user_id::TEXT,
		       r.requester_wallet_id::TEXT,
		       u.full_name,
		       r.amount_cents,
		       COALESCE(r.purpose, ''),
		       r.status,
		       r.approver_user_id::TEXT,
		       r.decided_at,
		       r.created_at
		FROM group_withdraw_requests r
		JOIN users u ON u.id = r.requester_user_id
		WHERE r.group_id = $1::UUID
		ORDER BY r.created_at DESC
		LIMIT 20
	`, groupID)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar pedidos de levantamento do grupo: %w", err)
	}
	defer rRows.Close()

	detail.WithdrawRequests = make([]GroupWithdrawRequest, 0)
	for rRows.Next() {
		var req GroupWithdrawRequest
		var reqFullName string
		if err := rRows.Scan(
			&req.ID,
			&req.GroupID,
			&req.RequesterUserID,
			&req.RequesterWalletID,
			&reqFullName,
			&req.AmountCents,
			&req.Purpose,
			&req.Status,
			&req.ApproverUserID,
			&req.DecidedAt,
			&req.CreatedAt,
		); err != nil {
			return nil, err
		}
		req.RequesterName = MaskFullName(reqFullName)
		detail.WithdrawRequests = append(detail.WithdrawRequests, req)
	}
	if err := rRows.Err(); err != nil {
		return nil, err
	}

	return &detail, nil
}

// JoinGroupByInvite adiciona um utilizador a uma Carteira de Grupo através do código GRP-XXXXXX (N-02).
func (s *TopupService) JoinGroupByInvite(ctx context.Context, userID, inviteCode string) (*WalletGroupDetail, error) {
	userID = strings.TrimSpace(userID)
	code := strings.ToUpper(strings.TrimSpace(inviteCode))
	if userID == "" || code == "" {
		return nil, errors.New("user_id e invite_code são obrigatórios")
	}

	var groupID, groupName, ownerUserID string
	err := s.pool.QueryRow(ctx, `
		SELECT id::TEXT, name, creator_user_id::TEXT
		FROM wallet_groups
		WHERE UPPER(invite_code) = $1
	`, code).Scan(&groupID, &groupName, &ownerUserID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("código de convite de grupo inválido ou não encontrado")
		}
		return nil, fmt.Errorf("erro ao validar convite de grupo: %w", err)
	}

	tag, err := s.pool.Exec(ctx, `
		INSERT INTO wallet_group_members (group_id, user_id, role)
		VALUES ($1::UUID, $2::UUID, 'MEMBER')
		ON CONFLICT (group_id, user_id) DO NOTHING
	`, groupID, userID)
	if err != nil {
		return nil, fmt.Errorf("falha ao entrar no grupo: %w", err)
	}

	if tag.RowsAffected() > 0 {
		var memberName string
		_ = s.pool.QueryRow(ctx, "SELECT full_name FROM users WHERE id = $1::UUID", userID).Scan(&memberName)
		s.CreateNotification(
			ctx,
			userID,
			"Entraste no grupo",
			fmt.Sprintf("Agora fazes parte da carteira partilhada \"%s\".", groupName),
			"TRANSACTION_GROUP",
		)
		if ownerUserID != "" && ownerUserID != userID {
			s.CreateNotification(
				ctx,
				ownerUserID,
				"Novo membro no grupo",
				fmt.Sprintf("%s entrou no grupo \"%s\".", MaskFullName(memberName), groupName),
				"TRANSACTION_GROUP",
			)
		}
	}

	return s.GetGroupDetail(ctx, userID, groupID)
}

func (s *TopupService) verifyPersonalWalletOwnership(ctx context.Context, userID, walletID string) (string, error) {
	var fullName string
	err := s.pool.QueryRow(ctx, `
		SELECT COALESCE(u.full_name, w.owner_name)
		FROM wallets w
		JOIN users u ON u.id = w.user_id
		WHERE w.id = $1::UUID AND w.user_id = $2::UUID AND w.is_active = TRUE
	`, walletID, userID).Scan(&fullName)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", errors.New("carteira pessoal inválida ou não pertence ao utilizador autenticado")
		}
		return "", err
	}
	return strings.TrimSpace(fullName), nil
}

// DepositToGroup transfere fundos atomicamente da carteira pessoal do membro para a Carteira de Grupo (N-02).
func (s *TopupService) DepositToGroup(ctx context.Context, userID, userWalletID, groupID string, amountCents int64, purpose, idempKey string) (*GroupTxResult, error) {
	userID = strings.TrimSpace(userID)
	userWalletID = strings.TrimSpace(userWalletID)
	groupID = strings.TrimSpace(groupID)
	idempKey = strings.TrimSpace(idempKey)
	purpose = strings.TrimSpace(purpose)

	if userID == "" || userWalletID == "" || groupID == "" {
		return nil, errors.New("user_id, user_wallet_id e group_id são obrigatórios")
	}
	if amountCents <= 0 {
		return nil, errors.New("o montante do depósito no grupo deve ser superior a zero")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	memberName, err := s.verifyPersonalWalletOwnership(ctx, userID, userWalletID)
	if err != nil {
		return nil, err
	}

	var groupWalletID, groupName, ownerUserID string
	err = s.pool.QueryRow(ctx, `
		SELECT g.wallet_id::TEXT, g.name, g.creator_user_id::TEXT
		FROM wallet_groups g
		JOIN wallet_group_members m ON m.group_id = g.id AND m.user_id = $2::UUID
		WHERE g.id = $1::UUID
	`, groupID, userID).Scan(&groupWalletID, &groupName, &ownerUserID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("grupo não encontrado ou não é membro deste grupo")
		}
		return nil, err
	}
	if groupWalletID == userWalletID {
		return nil, errors.New("carteira de origem e carteira de grupo não podem ser iguais")
	}
	if purpose == "" {
		purpose = fmt.Sprintf("Contribuição para o grupo %s", groupName)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Bloqueio determinístico por UUID com FOR UPDATE NOWAIT
	firstID, secondID := userWalletID, groupWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
		return nil, fmt.Errorf("carteira do grupo temporariamente ocupada: %w", err)
	}

	userBal, groupBal := bal1, bal2
	if firstID != userWalletID {
		userBal, groupBal = bal2, bal1
	}
	if userBal < amountCents {
		return nil, fmt.Errorf("saldo insuficiente na tua carteira (%s MT disponível)", formatMZN(userBal))
	}

	newUserBal := userBal - amountCents
	newGroupBal := groupBal + amountCents

	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newUserBal, userWalletID); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newGroupBal, groupWalletID); err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	fp := computeTxFingerprint(idempKey, "GROUP_DEPOSIT", amountCents, now)
	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'GROUP_DEPOSIT', $2::UUID, $3::UUID, $4, 0, 'INTERNAL', $5, $6, 'WEB', $7, $8)
		RETURNING id::TEXT
	`, idempKey, userWalletID, groupWalletID, amountCents, "GRP_"+groupID[:8], purpose, fp, now).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar depósito no grupo (verifique X-Idempotency-Key): %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	amtStr := formatMZN(amountCents)
	s.CreateNotification(
		ctx,
		userID,
		"Contribuição enviada ao grupo",
		fmt.Sprintf("Depositaste %s MT no grupo \"%s\".", amtStr, groupName),
		"TRANSACTION_GROUP",
	)
	if ownerUserID != "" && ownerUserID != userID {
		s.CreateNotification(
			ctx,
			ownerUserID,
			"Novo depósito no grupo",
			fmt.Sprintf("%s depositou %s MT no grupo \"%s\".", MaskFullName(memberName), amtStr, groupName),
			"TRANSACTION_GROUP",
		)
	}

	return &GroupTxResult{
		GroupID:              groupID,
		TransactionID:        txID,
		AmountCents:          amountCents,
		NewGroupBalanceCents: newGroupBal,
		NewUserBalanceCents:  newUserBal,
		Purpose:              purpose,
		Status:               "COMPLETED",
		CreatedAt:            now,
	}, nil
}

// WithdrawOrRequestFromGroup executa levantamento imediato quando withdraw_rule == 'ALL' ou o utilizador é 'OWNER';
// caso contrário cria um pedido PENDING em group_withdraw_requests e notifica OWNER/ADMIN (N-02).
func (s *TopupService) WithdrawOrRequestFromGroup(ctx context.Context, userID, userWalletID, groupID string, amountCents int64, purpose, idempKey string) (*GroupTxResult, error) {
	userID = strings.TrimSpace(userID)
	userWalletID = strings.TrimSpace(userWalletID)
	groupID = strings.TrimSpace(groupID)
	idempKey = strings.TrimSpace(idempKey)
	purpose = strings.TrimSpace(purpose)

	if userID == "" || userWalletID == "" || groupID == "" {
		return nil, errors.New("user_id, user_wallet_id e group_id são obrigatórios")
	}
	if amountCents <= 0 {
		return nil, errors.New("o montante a levantar do grupo deve ser superior a zero")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	memberName, err := s.verifyPersonalWalletOwnership(ctx, userID, userWalletID)
	if err != nil {
		return nil, err
	}

	var (
		groupWalletID string
		groupName     string
		withdrawRule  string
		ownerUserID   string
		memberRole    string
		curGroupBal   int64
		curUserBal    int64
	)
	err = s.pool.QueryRow(ctx, `
		SELECT g.wallet_id::TEXT, g.name, g.withdraw_rule, g.creator_user_id::TEXT, m.role, w.balance_cents
		FROM wallet_groups g
		JOIN wallet_group_members m ON m.group_id = g.id AND m.user_id = $2::UUID
		JOIN wallets w ON w.id = g.wallet_id
		WHERE g.id = $1::UUID
	`, groupID, userID).Scan(&groupWalletID, &groupName, &withdrawRule, &ownerUserID, &memberRole, &curGroupBal)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("grupo não encontrado ou não pertence a este grupo")
		}
		return nil, err
	}
	if purpose == "" {
		purpose = fmt.Sprintf("Levantamento da carteira do grupo %s", groupName)
	}

	if strings.ToUpper(withdrawRule) == "ALL" || strings.ToUpper(memberRole) == "OWNER" {
		return s.executeAtomicGroupWithdrawal(ctx, groupID, groupName, groupWalletID, ownerUserID, userID, userWalletID, memberName, amountCents, purpose, idempKey)
	}

	if curGroupBal < amountCents {
		return nil, fmt.Errorf("saldo insuficiente no grupo (%s MT disponível)", formatMZN(curGroupBal))
	}
	_ = s.pool.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID", userWalletID).Scan(&curUserBal)

	var reqID string
	var createdAt time.Time
	err = s.pool.QueryRow(ctx, `
		INSERT INTO group_withdraw_requests (
			group_id, requester_user_id, requester_wallet_id, amount_cents, purpose, status
		) VALUES ($1::UUID, $2::UUID, $3::UUID, $4, $5, 'PENDING')
		RETURNING id::TEXT, created_at
	`, groupID, userID, userWalletID, amountCents, purpose).Scan(&reqID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar pedido de levantamento no grupo: %w", err)
	}

	amtStr := formatMZN(amountCents)
	s.CreateNotification(
		ctx,
		userID,
		"Pedido de levantamento registado",
		fmt.Sprintf("O teu pedido de %s MT no grupo \"%s\" aguarda aprovação do responsável.", amtStr, groupName),
		"TRANSACTION_GROUP",
	)

	// Notificar todos os OWNER / ADMIN do grupo (exceto o próprio requerente)
	aRows, aErr := s.pool.Query(ctx, `
		SELECT user_id::TEXT
		FROM wallet_group_members
		WHERE group_id = $1::UUID AND role IN ('OWNER', 'ADMIN') AND user_id <> $2::UUID
	`, groupID, userID)
	if aErr == nil {
		defer aRows.Close()
		for aRows.Next() {
			var adminID string
			if aRows.Scan(&adminID) == nil && adminID != "" {
				s.CreateNotification(
					ctx,
					adminID,
					"Aprovação pendente no grupo",
					fmt.Sprintf("%s pediu para levantar %s MT do grupo \"%s\" (%s).", MaskFullName(memberName), amtStr, groupName, purpose),
					"TRANSACTION_GROUP",
				)
			}
		}
	}

	return &GroupTxResult{
		GroupID:              groupID,
		RequestID:            reqID,
		AmountCents:          amountCents,
		NewGroupBalanceCents: curGroupBal,
		NewUserBalanceCents:  curUserBal,
		Purpose:              purpose,
		Status:               "PENDING_APPROVAL",
		CreatedAt:            createdAt,
	}, nil
}

func (s *TopupService) executeAtomicGroupWithdrawal(
	ctx context.Context,
	groupID, groupName, groupWalletID, ownerUserID,
	recipientUserID, recipientWalletID, recipientName string,
	amountCents int64,
	purpose, idempKey string,
) (*GroupTxResult, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	firstID, secondID := groupWalletID, recipientWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}

	groupBal, userBal := bal1, bal2
	if firstID != groupWalletID {
		groupBal, userBal = bal2, bal1
	}
	if groupBal < amountCents {
		return nil, fmt.Errorf("saldo insuficiente na carteira do grupo (%s MT disponível)", formatMZN(groupBal))
	}

	newGroupBal := groupBal - amountCents
	newUserBal := userBal + amountCents

	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newGroupBal, groupWalletID); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newUserBal, recipientWalletID); err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	fp := computeTxFingerprint(idempKey, "GROUP_WITHDRAWAL", amountCents, now)
	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'GROUP_WITHDRAWAL', $2::UUID, $3::UUID, $4, 0, 'INTERNAL', $5, $6, 'WEB', $7, $8)
		RETURNING id::TEXT
	`, idempKey, groupWalletID, recipientWalletID, amountCents, "GRP_"+groupID[:8], purpose, fp, now).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar levantamento de grupo (verifique X-Idempotency-Key): %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	amtStr := formatMZN(amountCents)
	s.CreateNotification(
		ctx,
		recipientUserID,
		"Levantamento de grupo concluído",
		fmt.Sprintf("Recebeste %s MT da carteira do grupo \"%s\".", amtStr, groupName),
		"TRANSACTION_GROUP",
	)
	if ownerUserID != "" && ownerUserID != recipientUserID {
		s.CreateNotification(
			ctx,
			ownerUserID,
			"Saída na carteira do grupo",
			fmt.Sprintf("%s levantou %s MT do grupo \"%s\".", MaskFullName(recipientName), amtStr, groupName),
			"TRANSACTION_GROUP",
		)
	}

	return &GroupTxResult{
		GroupID:              groupID,
		TransactionID:        txID,
		AmountCents:          amountCents,
		NewGroupBalanceCents: newGroupBal,
		NewUserBalanceCents:  newUserBal,
		Purpose:              purpose,
		Status:               "COMPLETED",
		CreatedAt:            now,
	}, nil
}

// DecideGroupWithdrawRequest aprova ou rejeita um pedido pendente de levantamento num grupo,
// aplicando segregação 4-olhos (approverUserID != requester_user_id) e transferindo fundos atomicamente se APPROVED (N-02).
func (s *TopupService) DecideGroupWithdrawRequest(ctx context.Context, approverUserID, requestID, decision, idempKey string) (*GroupTxResult, error) {
	approverUserID = strings.TrimSpace(approverUserID)
	requestID = strings.TrimSpace(requestID)
	decision = strings.ToUpper(strings.TrimSpace(decision))
	idempKey = strings.TrimSpace(idempKey)

	if approverUserID == "" || requestID == "" {
		return nil, errors.New("approver_user_id e request_id são obrigatórios")
	}
	switch decision {
	case "APPROVE", "APPROVED":
		decision = "APPROVED"
	case "REJECT", "REJECTED", "DECLINE", "DECLINED":
		decision = "REJECTED"
	default:
		return nil, fmt.Errorf("decisão inválida: %s (use APPROVED ou REJECTED)", decision)
	}
	if decision == "APPROVED" && idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório para aprovar levantamento de grupo")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var (
		groupID           string
		requesterUserID   string
		requesterWalletID string
		amountCents       int64
		purpose           string
		status            string
	)
	err = tx.QueryRow(ctx, `
		SELECT group_id::TEXT, requester_user_id::TEXT, requester_wallet_id::TEXT,
		       amount_cents, COALESCE(purpose, ''), status
		FROM group_withdraw_requests
		WHERE id = $1::UUID
		FOR UPDATE NOWAIT
	`, requestID).Scan(&groupID, &requesterUserID, &requesterWalletID, &amountCents, &purpose, &status)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("pedido de levantamento não encontrado")
		}
		return nil, fmt.Errorf("falha ao bloquear pedido de levantamento: %w", err)
	}
	if status != "PENDING" {
		return nil, fmt.Errorf("este pedido já foi decidido anteriormente (estado: %s)", status)
	}

	var (
		groupWalletID string
		groupName     string
		approverRole  string
	)
	err = tx.QueryRow(ctx, `
		SELECT g.wallet_id::TEXT, g.name, m.role
		FROM wallet_groups g
		JOIN wallet_group_members m ON m.group_id = g.id AND m.user_id = $2::UUID
		WHERE g.id = $1::UUID
	`, groupID, approverUserID).Scan(&groupWalletID, &groupName, &approverRole)
	if err != nil {
		return nil, errors.New("não tem permissão neste grupo para decidir pedidos")
	}
	if approverRole != "OWNER" && approverRole != "ADMIN" {
		return nil, errors.New("apenas o OWNER ou ADMIN do grupo pode aprovar ou rejeitar levantamentos")
	}
	if approverUserID == requesterUserID {
		return nil, errors.New("regra de 4 olhos: não pode aprovar o seu próprio pedido de levantamento")
	}

	now := time.Now().UTC()
	if decision == "REJECTED" {
		if _, err := tx.Exec(ctx, `
			UPDATE group_withdraw_requests
			SET status = 'REJECTED', approver_user_id = $2::UUID, decided_at = $3
			WHERE id = $1::UUID
		`, requestID, approverUserID, now); err != nil {
			return nil, err
		}
		var curGroupBal int64
		_ = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID", groupWalletID).Scan(&curGroupBal)
		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}
		s.CreateNotification(
			ctx,
			requesterUserID,
			"Pedido de levantamento recusado",
			fmt.Sprintf("O pedido de %s MT no grupo \"%s\" foi recusado.", formatMZN(amountCents), groupName),
			"TRANSACTION_GROUP",
		)
		return &GroupTxResult{
			GroupID:              groupID,
			RequestID:            requestID,
			AmountCents:          amountCents,
			NewGroupBalanceCents: curGroupBal,
			Purpose:              purpose,
			Status:               "REJECTED",
			CreatedAt:            now,
		}, nil
	}

	// Decisão APPROVED: bloquear carteiras ordenadas por UUID com FOR UPDATE NOWAIT
	firstID, secondID := groupWalletID, requesterWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var bal1, bal2 int64
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", firstID).Scan(&bal1); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}
	if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", secondID).Scan(&bal2); err != nil {
		return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
	}

	groupBal, reqUserBal := bal1, bal2
	if firstID != groupWalletID {
		groupBal, reqUserBal = bal2, bal1
	}
	if groupBal < amountCents {
		return nil, fmt.Errorf("saldo insuficiente na carteira do grupo (%s MT disponível)", formatMZN(groupBal))
	}

	newGroupBal := groupBal - amountCents
	newReqUserBal := reqUserBal + amountCents

	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newGroupBal, groupWalletID); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newReqUserBal, requesterWalletID); err != nil {
		return nil, err
	}

	if purpose == "" {
		purpose = fmt.Sprintf("Levantamento aprovado do grupo %s", groupName)
	}
	fp := computeTxFingerprint(idempKey, "GROUP_WITHDRAWAL", amountCents, now)
	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'GROUP_WITHDRAWAL', $2::UUID, $3::UUID, $4, 0, 'INTERNAL', $5, $6, 'WEB', $7, $8)
		RETURNING id::TEXT
	`, idempKey, groupWalletID, requesterWalletID, amountCents, "GRPREQ_"+requestID[:8], purpose, fp, now).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar levantamento aprovado no ledger: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		UPDATE group_withdraw_requests
		SET status = 'APPROVED', approver_user_id = $2::UUID, decided_at = $3
		WHERE id = $1::UUID
	`, requestID, approverUserID, now); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	amtStr := formatMZN(amountCents)
	s.CreateNotification(
		ctx,
		requesterUserID,
		"Levantamento do grupo aprovado!",
		fmt.Sprintf("O teu levantamento de %s MT do grupo \"%s\" foi aprovado e creditado na tua carteira.", amtStr, groupName),
		"TRANSACTION_GROUP",
	)
	s.CreateNotification(
		ctx,
		approverUserID,
		"Levantamento de grupo autorizado",
		fmt.Sprintf("Aprovaste o levantamento de %s MT no grupo \"%s\".", amtStr, groupName),
		"TRANSACTION_GROUP",
	)

	return &GroupTxResult{
		GroupID:              groupID,
		TransactionID:        txID,
		RequestID:            requestID,
		AmountCents:          amountCents,
		NewGroupBalanceCents: newGroupBal,
		NewUserBalanceCents:  newReqUserBal,
		Purpose:              purpose,
		Status:               "COMPLETED",
		CreatedAt:            now,
	}, nil
}
