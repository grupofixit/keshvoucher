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
)

// RegistrationReview representa um pedido de registo de conta (customer, agente ou merchant)
// sujeito a verificação e confirmação por um administrador.
type RegistrationReview struct {
	UserID            string     `json:"user_id"`
	FullName          string     `json:"full_name"`
	Username          string     `json:"username"`
	Email             string     `json:"email"`
	PhoneNumber       string     `json:"phone_number"`
	Role              string     `json:"role"`
	KeshID            string     `json:"kesh_id"`
	BINumber          string     `json:"bi_number"`
	BirthDate         string     `json:"birth_date"`
	KYCComplete       bool       `json:"kyc_complete"`
	AccountStatus     string     `json:"account_status"`
	ReviewStatus      string     `json:"review_status"`
	ReviewNote        string     `json:"review_note"`
	VerificationBadge string     `json:"verification_badge"`
	CreatedAt         time.Time  `json:"created_at"`
	RequestedAt       *time.Time `json:"review_requested_at,omitempty"`
	ReviewedAt        *time.Time `json:"reviewed_at,omitempty"`
}

// RegistrationReviewList agrupa a lista filtrada e os contadores por estado de revisão.
type RegistrationReviewList struct {
	Items  []RegistrationReview `json:"items"`
	Counts map[string]int       `json:"counts"`
}

type rowScanner interface {
	Scan(dest ...any) error
}

const registrationReviewColumns = `
	u.id::TEXT, u.full_name, COALESCE(u.username, ''), COALESCE(u.email, ''), u.phone_number,
	u.role, COALESCE(u.kesh_id, ''), COALESCE(u.bi_number, ''), COALESCE(u.birth_date, ''),
	u.status, COALESCE(u.review_status, 'APPROVED'), COALESCE(u.review_note, ''),
	COALESCE(u.verification_badge, 'NONE'), u.created_at, u.review_requested_at, u.reviewed_at`

func scanRegistrationReview(row rowScanner) (RegistrationReview, error) {
	var r RegistrationReview
	err := row.Scan(
		&r.UserID, &r.FullName, &r.Username, &r.Email, &r.PhoneNumber,
		&r.Role, &r.KeshID, &r.BINumber, &r.BirthDate,
		&r.AccountStatus, &r.ReviewStatus, &r.ReviewNote,
		&r.VerificationBadge, &r.CreatedAt, &r.RequestedAt, &r.ReviewedAt,
	)
	if err != nil {
		return r, err
	}
	r.KYCComplete = strings.TrimSpace(r.BINumber) != "" && strings.TrimSpace(r.BirthDate) != ""
	return r, nil
}

// ListRegistrationReviews lista pedidos de registo (customer, agente, merchant) por estado de revisão.
// Os pedidos PENDING aparecem primeiro.
func (s *TopupService) ListRegistrationReviews(ctx context.Context, status, role, search string, limit int) (*RegistrationReviewList, error) {
	status = strings.ToUpper(strings.TrimSpace(status))
	role = strings.ToUpper(strings.TrimSpace(role))
	search = strings.TrimSpace(search)
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if status != "" && status != "PENDING" && status != "APPROVED" && status != "REJECTED" {
		return nil, errors.New("estado inválido (use PENDING, APPROVED ou REJECTED)")
	}
	if role != "" && role != "CONSUMER" && role != "AGENT_POS" && role != "MERCHANT_ADMIN" {
		return nil, errors.New("perfil inválido (use CONSUMER, AGENT_POS ou MERCHANT_ADMIN)")
	}

	rows, err := s.pool.Query(ctx, `
		SELECT `+registrationReviewColumns+`
		FROM users u
		WHERE u.role IN ('CONSUMER', 'AGENT_POS', 'MERCHANT_ADMIN')
		  AND ($1 = '' OR COALESCE(u.review_status, 'APPROVED') = $1)
		  AND ($2 = '' OR u.role = $2)
		  AND ($3 = '' OR u.full_name ILIKE '%' || $3 || '%'
		       OR u.phone_number ILIKE '%' || $3 || '%'
		       OR COALESCE(u.email, '') ILIKE '%' || $3 || '%'
		       OR COALESCE(u.username, '') ILIKE '%' || $3 || '%')
		ORDER BY (CASE WHEN COALESCE(u.review_status, 'APPROVED') = 'PENDING' THEN 0 ELSE 1 END),
		         COALESCE(u.review_requested_at, u.created_at) DESC
		LIMIT $4
	`, status, role, search, limit)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar pedidos de registo: %w", err)
	}
	defer rows.Close()

	out := &RegistrationReviewList{Items: make([]RegistrationReview, 0), Counts: map[string]int{"PENDING": 0, "APPROVED": 0, "REJECTED": 0}}
	for rows.Next() {
		item, err := scanRegistrationReview(rows)
		if err != nil {
			return nil, err
		}
		out.Items = append(out.Items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	countRows, err := s.pool.Query(ctx, `
		SELECT COALESCE(review_status, 'APPROVED'), COUNT(*)::INT
		FROM users
		WHERE role IN ('CONSUMER', 'AGENT_POS', 'MERCHANT_ADMIN')
		GROUP BY 1
	`)
	if err == nil {
		defer countRows.Close()
		for countRows.Next() {
			var st string
			var n int
			if scanErr := countRows.Scan(&st, &n); scanErr == nil {
				out.Counts[st] = n
			}
		}
	}
	return out, nil
}

// DecideRegistrationReview aprova ou recusa um pedido de registo.
// APPROVED ativa a conta e atribui o selo de verificação padrão do perfil (ou o selo indicado pelo admin).
// REJECTED exige motivo, suspende a conta e revoga as sessões ativas.
func (s *TopupService) DecideRegistrationReview(ctx context.Context, adminUserID, targetUserID, decision, note, accountType, badge string) (*RegistrationReview, error) {
	targetUserID = strings.TrimSpace(targetUserID)
	decision = strings.ToUpper(strings.TrimSpace(decision))
	note = strings.TrimSpace(note)
	if targetUserID == "" {
		return nil, errors.New("user_id obrigatório")
	}
	if decision != "APPROVED" && decision != "REJECTED" {
		return nil, errors.New("decisão inválida (use APPROVED ou REJECTED)")
	}
	if decision == "REJECTED" && note == "" {
		return nil, errors.New("indique o motivo da recusa")
	}

	var tag int64
	if decision == "APPROVED" {
		res, err := s.pool.Exec(ctx, `
			UPDATE users
			SET review_status = 'APPROVED',
			    review_note = NULLIF($2, ''),
			    reviewed_by = $3::UUID,
			    reviewed_at = NOW(),
			    status = 'ACTIVE',
			    verification_badge = CASE
			        WHEN COALESCE(verification_badge, 'NONE') <> 'NONE' THEN verification_badge
			        WHEN role = 'MERCHANT_ADMIN' THEN 'BUSINESS_VERIFIED'
			        WHEN role = 'AGENT_POS' THEN 'PRO_VERIFIED'
			        ELSE 'IDENTITY_VERIFIED'
			    END,
			    verified_at = COALESCE(verified_at, NOW()),
			    updated_at = NOW()
			WHERE id = $1::UUID AND role IN ('CONSUMER', 'AGENT_POS', 'MERCHANT_ADMIN')
		`, targetUserID, note, adminUserID)
		if err != nil {
			return nil, fmt.Errorf("erro ao aprovar registo: %w", err)
		}
		tag = res.RowsAffected()
	} else {
		res, err := s.pool.Exec(ctx, `
			UPDATE users
			SET review_status = 'REJECTED',
			    review_note = $2,
			    reviewed_by = $3::UUID,
			    reviewed_at = NOW(),
			    status = 'SUSPENDED',
			    updated_at = NOW()
			WHERE id = $1::UUID AND role IN ('CONSUMER', 'AGENT_POS', 'MERCHANT_ADMIN')
		`, targetUserID, note, adminUserID)
		if err != nil {
			return nil, fmt.Errorf("erro ao recusar registo: %w", err)
		}
		tag = res.RowsAffected()
		if tag > 0 {
			_, _ = s.pool.Exec(ctx, `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1::UUID AND revoked_at IS NULL`, targetUserID)
		}
	}
	if tag == 0 {
		return nil, errors.New("utilizador não encontrado ou perfil não sujeito a revisão")
	}

	// Tipo de conta/selo explícitos escolhidos pelo administrador (opcional)
	if decision == "APPROVED" && strings.TrimSpace(accountType) != "" && strings.TrimSpace(badge) != "" {
		if _, err := s.AdminApproveVerification(ctx, targetUserID, accountType, badge); err != nil {
			return nil, err
		}
	}

	if decision == "APPROVED" {
		s.CreateNotification(ctx, targetUserID, "Conta aprovada",
			"O seu registo foi verificado e aprovado. Já pode usar todas as funcionalidades da sua conta.", "VERIFICATION")
	} else {
		s.CreateNotification(ctx, targetUserID, "Registo recusado",
			fmt.Sprintf("O seu pedido de registo foi recusado: %s", note), "VERIFICATION")
	}

	details, _ := json.Marshal(map[string]string{"decision": decision, "note": note, "reviewed_by": adminUserID})
	_, _ = s.pool.Exec(ctx, `
		INSERT INTO auth_audit_logs (user_id, identifier, event_type, details)
		VALUES ($1::UUID, $2, 'ADMIN_REGISTRATION_DECISION', $3::JSONB)
	`, targetUserID, adminUserID, string(details))

	row := s.pool.QueryRow(ctx, `SELECT `+registrationReviewColumns+` FROM users u WHERE u.id = $1::UUID`, targetUserID)
	review, err := scanRegistrationReview(row)
	if err != nil {
		return nil, err
	}
	return &review, nil
}
