// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

type AuthService struct {
	pool      *pgxpool.Pool
	jwtSecret []byte
}

func NewAuthService(pool *pgxpool.Pool, jwtSecret string) *AuthService {
	return &AuthService{
		pool:      pool,
		jwtSecret: []byte(jwtSecret),
	}
}

type TokenClaims struct {
	UserID    string `json:"sub"`
	WalletID  string `json:"wallet_id"`
	Role      string `json:"role"`
	SessionID string `json:"session_id"`
	jwt.RegisteredClaims
}

type UserProfile struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	KeshID      string `json:"kesh_id"`
	FullName    string `json:"full_name"`
	Email       string `json:"email"`
	PhoneNumber string `json:"phone_number"`
	Role        string `json:"role"`
	Status      string `json:"status"`
	WalletID    string `json:"wallet_id"`
	MFAEnabled  bool   `json:"mfa_enabled"`
}

type ExtendedUserProfile struct {
	UserProfile
	UsernameCustomized  bool       `json:"username_customized"`
	BINumber            string     `json:"bi_number"`
	BirthDate           string     `json:"birth_date"`
	HasUSSDPin          bool       `json:"has_ussd_pin"`
	WalletBalanceCents  int64      `json:"wallet_balance_cents"`
	WalletOwnerType     string     `json:"wallet_owner_type"`
	FailedLoginAttempts int        `json:"failed_login_attempts"`
	LockedUntil         *time.Time `json:"locked_until,omitempty"`
	LastLoginAt         *time.Time `json:"last_login_at,omitempty"`
	LastLoginIP         string     `json:"last_login_ip"`
	CreatedAt           time.Time  `json:"created_at"`
}

type LoginResult struct {
	AccessToken  string      `json:"access_token"`
	RefreshToken string      `json:"refresh_token"`
	ExpiresAt    time.Time   `json:"expires_at"`
	User         UserProfile `json:"user"`
}

type AuditLogEntry struct {
	ID                string    `json:"id"`
	UserID            *string   `json:"user_id,omitempty"`
	Identifier        string    `json:"identifier"`
	EventType         string    `json:"event_type"`
	IPAddress         string    `json:"ip_address"`
	UserAgent         string    `json:"user_agent"`
	DeviceFingerprint string    `json:"device_fingerprint"`
	Details           string    `json:"details"`
	CreatedAt         time.Time `json:"created_at"`
}

type UserSessionInfo struct {
	ID                string     `json:"id"`
	DeviceFingerprint string     `json:"device_fingerprint"`
	IPAddress         string     `json:"ip_address"`
	UserAgent         string     `json:"user_agent"`
	ExpiresAt         time.Time  `json:"expires_at"`
	RevokedAt         *time.Time `json:"revoked_at,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	IsCurrent         bool       `json:"is_current"`
}

type RegisterUserParams struct {
	FullName    string `json:"full_name"`
	Username    string `json:"username"`
	Email       string `json:"email"`
	PhoneNumber string `json:"phone_number"`
	Password    string `json:"password"`
	Pin         string `json:"pin"`
	BINumber    string `json:"bi_number"`
	BirthDate   string `json:"birth_date"`
	Role        string `json:"role"` // CONSUMER, MERCHANT_ADMIN, AGENT_POS
}

// VerifyUSSDPin verifica um PIN USSD suportando hashes bcrypt ($2...) e legado SHA-256 hex.
func VerifyUSSDPin(storedHash, plainPin string) bool {
	if storedHash == "" || plainPin == "" {
		return false
	}
	if strings.HasPrefix(storedHash, "$2") {
		return bcrypt.CompareHashAndPassword([]byte(storedHash), []byte(plainPin)) == nil
	}
	h := sha256.Sum256([]byte(plainPin))
	computed := hex.EncodeToString(h[:])
	return subtle.ConstantTimeCompare([]byte(strings.ToLower(storedHash)), []byte(computed)) == 1
}

// RecordAuditLog insere um registo imutável de evento de segurança
func (s *AuthService) RecordAuditLog(ctx context.Context, userID *string, identifier, eventType, ip, userAgent, fingerprint string, details map[string]interface{}) {
	detailsJSON, _ := json.Marshal(details)
	_, _ = s.pool.Exec(ctx, `
		INSERT INTO auth_audit_logs (user_id, identifier, event_type, ip_address, user_agent, device_fingerprint, details)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, userID, identifier, eventType, ip, userAgent, fingerprint, detailsJSON)
}

// Login autentica utilizadores com múltiplas camadas de proteção FinTech
func (s *AuthService) Login(ctx context.Context, identifier, password, ipAddress, userAgent string) (*LoginResult, error) {
	cleanIdentifier := strings.TrimSpace(identifier)
	if cleanIdentifier == "" || password == "" {
		return nil, errors.New("identificador e palavra-passe são obrigatórios")
	}

	var user struct {
		ID                  string
		Username            *string
		KeshID              *string
		FullName            string
		Email               *string
		PhoneNumber         string
		PasswordHash        *string
		Role                string
		Status              string
		MFAEnabled          bool
		FailedLoginAttempts int
		LockedUntil         *time.Time
	}

	// 1. Busca por Username, Email, Telefone ou KeshID
	query := `
		SELECT id, username, kesh_id, full_name, email, phone_number, password_hash, role, status, mfa_enabled, failed_login_attempts, locked_until
		FROM users
		WHERE username = $1 
		   OR email = $1 
		   OR phone_number = $1 
		   OR kesh_id = $1
		LIMIT 1
	`
	err := s.pool.QueryRow(ctx, query, cleanIdentifier).Scan(
		&user.ID, &user.Username, &user.KeshID, &user.FullName, &user.Email,
		&user.PhoneNumber, &user.PasswordHash, &user.Role, &user.Status,
		&user.MFAEnabled, &user.FailedLoginAttempts, &user.LockedUntil,
	)
	if err != nil {
		s.RecordAuditLog(ctx, nil, cleanIdentifier, "LOGIN_FAILED", ipAddress, userAgent, "", map[string]interface{}{"reason": "utilizador não encontrado"})
		return nil, errors.New("credenciais inválidas")
	}

	// 2. Verificação de Bloqueio por Força Bruta
	now := time.Now()
	if user.LockedUntil != nil && user.LockedUntil.After(now) {
		waitMin := int(time.Until(*user.LockedUntil).Minutes()) + 1
		s.RecordAuditLog(ctx, &user.ID, cleanIdentifier, "LOGIN_BLOCKED_LOCKOUT", ipAddress, userAgent, "", map[string]interface{}{"locked_until": user.LockedUntil})
		return nil, fmt.Errorf("conta bloqueada preventivamente devido a múltiplas tentativas falhadas. Tente novamente em %d minutos", waitMin)
	}

	// 3. Verificação de Estado da Conta
	if user.Status != "ACTIVE" {
		s.RecordAuditLog(ctx, &user.ID, cleanIdentifier, "LOGIN_FAILED_INACTIVE", ipAddress, userAgent, "", map[string]interface{}{"status": user.Status})
		return nil, fmt.Errorf("conta indisponível (estado atual: %s)", user.Status)
	}

	if user.PasswordHash == nil || *user.PasswordHash == "" {
		return nil, errors.New("conta sem palavra-passe configurada. Contacte o suporte")
	}

	// 4. Comparação de Hash da Palavra-passe
	if err := bcrypt.CompareHashAndPassword([]byte(*user.PasswordHash), []byte(password)); err != nil {
		newAttempts := user.FailedLoginAttempts + 1
		var lockTime *time.Time
		eventType := "LOGIN_FAILED"

		if newAttempts >= 5 {
			// Bloqueio por 15 minutos após 5 tentativas
			t := now.Add(15 * time.Minute)
			lockTime = &t
			eventType = "ACCOUNT_LOCKED"
		}

		_, _ = s.pool.Exec(ctx, `
			UPDATE users 
			SET failed_login_attempts = $1, locked_until = $2, updated_at = NOW()
			WHERE id = $3
		`, newAttempts, lockTime, user.ID)

		s.RecordAuditLog(ctx, &user.ID, cleanIdentifier, eventType, ipAddress, userAgent, "", map[string]interface{}{
			"failed_attempts": newAttempts,
			"locked":          lockTime != nil,
		})

		if lockTime != nil {
			return nil, errors.New("limite de tentativas excedido. A sua conta foi bloqueada preventivamente por 15 minutos")
		}
		return nil, errors.New("credenciais inválidas")
	}

	// 5. Login com Sucesso: Reset de tentativas e registo de acesso
	_, _ = s.pool.Exec(ctx, `
		UPDATE users 
		SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW(), last_login_ip = $1, updated_at = NOW()
		WHERE id = $2
	`, ipAddress, user.ID)

	// Buscar WalletID associada
	var walletID string
	_ = s.pool.QueryRow(ctx, "SELECT id FROM wallets WHERE user_id = $1 LIMIT 1", user.ID).Scan(&walletID)

	// 6. Gerar Refresh Token Criptográfico (32 bytes aleatórios)
	refreshTokenBytes := make([]byte, 32)
	_, _ = rand.Read(refreshTokenBytes)
	refreshToken := hex.EncodeToString(refreshTokenBytes)

	rtHash := sha256.Sum256([]byte(refreshToken))
	rtHashHex := hex.EncodeToString(rtHash[:])

	sessionExpires := now.Add(7 * 24 * time.Hour)
	var sessionID string
	err = s.pool.QueryRow(ctx, `
		INSERT INTO user_sessions (user_id, refresh_token_hash, ip_address, user_agent, expires_at)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id
	`, user.ID, rtHashHex, ipAddress, userAgent, sessionExpires).Scan(&sessionID)
	if err != nil {
		return nil, fmt.Errorf("erro ao registrar sessão segura: %w", err)
	}

	// 7. Gerar Access Token (JWT) com validade curta de 15 minutos
	accessTokenExpires := now.Add(15 * time.Minute)
	claims := TokenClaims{
		UserID:    user.ID,
		WalletID:  walletID,
		Role:      user.Role,
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(accessTokenExpires),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "keshvoucher.grupofixit.co.mz",
			Subject:   user.ID,
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString(s.jwtSecret)
	if err != nil {
		return nil, fmt.Errorf("erro ao assinar token de acesso: %w", err)
	}

	s.RecordAuditLog(ctx, &user.ID, cleanIdentifier, "LOGIN_SUCCESS", ipAddress, userAgent, "", map[string]interface{}{
		"session_id": sessionID,
		"role":       user.Role,
	})

	usernameStr := ""
	if user.Username != nil {
		usernameStr = *user.Username
	}
	keshIDStr := ""
	if user.KeshID != nil {
		keshIDStr = *user.KeshID
	}
	emailStr := ""
	if user.Email != nil {
		emailStr = *user.Email
	}

	res := &LoginResult{
		AccessToken:  tokenStr,
		RefreshToken: refreshToken,
		ExpiresAt:    accessTokenExpires,
		User: UserProfile{
			ID:          user.ID,
			Username:    usernameStr,
			KeshID:      keshIDStr,
			FullName:    user.FullName,
			Email:       emailStr,
			PhoneNumber: user.PhoneNumber,
			Role:        user.Role,
			Status:      user.Status,
			WalletID:    walletID,
			MFAEnabled:  user.MFAEnabled,
		},
	}

	return res, nil
}

// RefreshToken implementa rotação obrigatória com deteção de reuso (Anti-Theft)
func (s *AuthService) RefreshToken(ctx context.Context, oldRefreshToken, ipAddress, userAgent string) (*LoginResult, error) {
	if oldRefreshToken == "" {
		return nil, errors.New("refresh token ausente")
	}

	oldHash := sha256.Sum256([]byte(oldRefreshToken))
	oldHashHex := hex.EncodeToString(oldHash[:])

	var session struct {
		ID        string
		UserID    string
		ExpiresAt time.Time
		RevokedAt *time.Time
	}

	err := s.pool.QueryRow(ctx, `
		SELECT id, user_id, expires_at, revoked_at
		FROM user_sessions
		WHERE refresh_token_hash = $1
	`, oldHashHex).Scan(&session.ID, &session.UserID, &session.ExpiresAt, &session.RevokedAt)
	if err != nil {
		return nil, errors.New("sessão inválida ou não encontrada")
	}

	// 1. Deteção de Reuso de Refresh Token (Alerta FinTech de Invasão)
	if session.RevokedAt != nil {
		// Revogar IMEDIATAMENTE todas as sessões ativas deste utilizador
		_, _ = s.pool.Exec(ctx, "UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL", session.UserID)
		s.RecordAuditLog(ctx, &session.UserID, session.UserID, "REFRESH_TOKEN_REUSE_DETECTED", ipAddress, userAgent, "", map[string]interface{}{
			"compromised_session_id": session.ID,
			"action":                 "all_sessions_revoked",
		})
		return nil, errors.New("atividade de segurança suspeita detectada. Todas as sessões foram encerradas por proteção")
	}

	if time.Now().After(session.ExpiresAt) {
		return nil, errors.New("sessão expirada. Faça login novamente")
	}

	// 2. Revogar sessão anterior
	now := time.Now()
	_, _ = s.pool.Exec(ctx, "UPDATE user_sessions SET revoked_at = $1 WHERE id = $2", now, session.ID)

	// 3. Buscar utilizador ativo
	var user struct {
		ID          string
		Username    *string
		KeshID      *string
		FullName    string
		Email       *string
		PhoneNumber string
		Role        string
		Status      string
		MFAEnabled  bool
	}
	err = s.pool.QueryRow(ctx, `
		SELECT id, username, kesh_id, full_name, email, phone_number, role, status, mfa_enabled
		FROM users 
		WHERE id = $1 AND status = 'ACTIVE'
	`, session.UserID).Scan(&user.ID, &user.Username, &user.KeshID, &user.FullName, &user.Email, &user.PhoneNumber, &user.Role, &user.Status, &user.MFAEnabled)
	if err != nil {
		return nil, errors.New("utilizador inativo ou não encontrado")
	}

	var walletID string
	_ = s.pool.QueryRow(ctx, "SELECT id FROM wallets WHERE user_id = $1 LIMIT 1", user.ID).Scan(&walletID)

	// 4. Emitir novo Refresh Token
	newRtBytes := make([]byte, 32)
	_, _ = rand.Read(newRtBytes)
	newRefreshToken := hex.EncodeToString(newRtBytes)

	newRtHash := sha256.Sum256([]byte(newRefreshToken))
	newRtHashHex := hex.EncodeToString(newRtHash[:])

	newExpires := now.Add(7 * 24 * time.Hour)
	var newSessionID string
	err = s.pool.QueryRow(ctx, `
		INSERT INTO user_sessions (user_id, refresh_token_hash, ip_address, user_agent, expires_at)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id
	`, user.ID, newRtHashHex, ipAddress, userAgent, newExpires).Scan(&newSessionID)
	if err != nil {
		return nil, errors.New("erro ao renovar sessão")
	}

	// 5. Emitir novo Access Token
	accessTokenExpires := now.Add(15 * time.Minute)
	claims := TokenClaims{
		UserID:    user.ID,
		WalletID:  walletID,
		Role:      user.Role,
		SessionID: newSessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(accessTokenExpires),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "keshvoucher.grupofixit.co.mz",
			Subject:   user.ID,
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, _ := token.SignedString(s.jwtSecret)

	s.RecordAuditLog(ctx, &user.ID, user.ID, "TOKEN_ROTATED", ipAddress, userAgent, "", map[string]interface{}{
		"old_session_id": session.ID,
		"new_session_id": newSessionID,
	})

	usernameStr := ""
	if user.Username != nil {
		usernameStr = *user.Username
	}
	keshIDStr := ""
	if user.KeshID != nil {
		keshIDStr = *user.KeshID
	}
	emailStr := ""
	if user.Email != nil {
		emailStr = *user.Email
	}

	return &LoginResult{
		AccessToken:  tokenStr,
		RefreshToken: newRefreshToken,
		ExpiresAt:    accessTokenExpires,
		User: UserProfile{
			ID:          user.ID,
			Username:    usernameStr,
			KeshID:      keshIDStr,
			FullName:    user.FullName,
			Email:       emailStr,
			PhoneNumber: user.PhoneNumber,
			Role:        user.Role,
			Status:      user.Status,
			WalletID:    walletID,
			MFAEnabled:  user.MFAEnabled,
		},
	}, nil
}

// RegisterUser realiza onboarding de utilizadores com criação automática de Carteira Kesh
func (s *AuthService) RegisterUser(ctx context.Context, p RegisterUserParams, ipAddress, userAgent string) (*LoginResult, error) {
	p.FullName = strings.TrimSpace(p.FullName)
	p.Username = strings.ToLower(strings.TrimSpace(p.Username))
	p.Email = strings.ToLower(strings.TrimSpace(p.Email))
	p.PhoneNumber = strings.TrimSpace(p.PhoneNumber)

	if p.FullName == "" || p.PhoneNumber == "" || p.Password == "" {
		return nil, errors.New("nome completo, telefone e palavra-passe são obrigatórios")
	}

	if len(p.Password) < 8 {
		return nil, errors.New("a palavra-passe deve conter pelo menos 8 caracteres")
	}

	// Whitelist estrita de papéis no auto-registo (previne escalação de privilégios para SUPER_ADMIN/DEVELOPER/AUDITOR)
	switch strings.ToUpper(strings.TrimSpace(p.Role)) {
	case "AGENT_POS":
		p.Role = "AGENT_POS"
	case "MERCHANT_ADMIN":
		p.Role = "MERCHANT_ADMIN"
	default:
		p.Role = "CONSUMER"
	}

	// Gerar KeshID único
	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	keshID := fmt.Sprintf("KSH-CUST-%06d", n.Int64()+100000)
	if p.Role == "MERCHANT_ADMIN" {
		keshID = fmt.Sprintf("KSH-MERCH-%06d", n.Int64()+100000)
	} else if p.Role == "AGENT_POS" {
		keshID = fmt.Sprintf("KSH-AGENT-%06d", n.Int64()+100000)
	}

	hashPw, err := bcrypt.GenerateFromPassword([]byte(p.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	var txPinHash string
	cleanPin := strings.TrimSpace(p.Pin)
	if len(cleanPin) == 4 && cleanPin[0] >= '0' && cleanPin[0] <= '9' && cleanPin[1] >= '0' && cleanPin[1] <= '9' && cleanPin[2] >= '0' && cleanPin[2] <= '9' && cleanPin[3] >= '0' && cleanPin[3] <= '9' {
		if hp, pinErr := bcrypt.GenerateFromPassword([]byte(cleanPin), bcrypt.DefaultCost); pinErr == nil {
			txPinHash = string(hp)
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var newUserID string
	err = tx.QueryRow(ctx, `
		INSERT INTO users (username, kesh_id, full_name, email, phone_number, password_hash, tx_pin_hash, bi_number, birth_date, role, status, review_status, review_requested_at)
		VALUES (NULLIF($1, ''), $2, $3, NULLIF($4, ''), $5, $6, NULLIF($7, ''), NULLIF($8, ''), NULLIF($9, ''), $10, 'ACTIVE', 'PENDING', NOW())
		RETURNING id
	`, p.Username, keshID, p.FullName, p.Email, p.PhoneNumber, string(hashPw), txPinHash, p.BINumber, p.BirthDate, p.Role).Scan(&newUserID)
	if err != nil {
		if strings.Contains(err.Error(), "users_email_key") {
			return nil, errors.New("este email já se encontra registado")
		}
		if strings.Contains(err.Error(), "users_phone_number_key") {
			return nil, errors.New("este número de telefone já se encontra registado")
		}
		if strings.Contains(err.Error(), "users_username_key") {
			return nil, errors.New("este nome de utilizador já está em uso")
		}
		return nil, fmt.Errorf("erro ao registrar utilizador: %w", err)
	}

	// Criar Carteira FinTech associada
	ownerType := "CONSUMER"
	if p.Role == "AGENT_POS" {
		ownerType = "AGENT"
	} else if p.Role == "MERCHANT_ADMIN" {
		ownerType = "MERCHANT"
	}

	var walletID string
	err = tx.QueryRow(ctx, `
		INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ($1, $2, $3, $4, 0, 'MZN')
		RETURNING id
	`, newUserID, p.FullName, ownerType, p.PhoneNumber).Scan(&walletID)
	if err != nil {
		return nil, fmt.Errorf("erro ao criar carteira: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.RecordAuditLog(ctx, &newUserID, p.PhoneNumber, "REGISTER", ipAddress, userAgent, "", map[string]interface{}{
		"kesh_id": keshID,
		"role":    p.Role,
	})

	// Realizar login automático do utilizador recém-criado
	return s.Login(ctx, p.PhoneNumber, p.Password, ipAddress, userAgent)
}

// Logout encerra a sessão ativa do utilizador
func (s *AuthService) Logout(ctx context.Context, sessionID, userID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE user_sessions 
		SET revoked_at = NOW() 
		WHERE id = $1 AND user_id = $2
	`, sessionID, userID)
	s.RecordAuditLog(ctx, &userID, userID, "LOGOUT", "", "", "", map[string]interface{}{
		"session_id": sessionID,
	})
	return err
}

// GetUserSessions lista todas as sessões ativas do utilizador
func (s *AuthService) GetUserSessions(ctx context.Context, userID, currentSessionID string) ([]UserSessionInfo, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, COALESCE(device_fingerprint, 'Navegador Web'), COALESCE(ip_address, 'Desconhecido'), COALESCE(user_agent, ''), expires_at, revoked_at, created_at
		FROM user_sessions
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 20
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []UserSessionInfo
	for rows.Next() {
		var sess UserSessionInfo
		if err := rows.Scan(&sess.ID, &sess.DeviceFingerprint, &sess.IPAddress, &sess.UserAgent, &sess.ExpiresAt, &sess.RevokedAt, &sess.CreatedAt); err == nil {
			sess.IsCurrent = (sess.ID == currentSessionID)
			sessions = append(sessions, sess)
		}
	}
	return sessions, nil
}

// GetAuditLogs retorna o histórico de segurança
func (s *AuthService) GetAuditLogs(ctx context.Context, userID *string, limit int) ([]AuditLogEntry, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	var query string
	var args []interface{}

	if userID != nil && *userID != "" {
		query = `
			SELECT id, user_id, identifier, event_type, COALESCE(ip_address, ''), COALESCE(user_agent, ''), COALESCE(device_fingerprint, ''), details::text, created_at
			FROM auth_audit_logs
			WHERE user_id = $1
			ORDER BY created_at DESC
			LIMIT $2
		`
		args = []interface{}{*userID, limit}
	} else {
		query = `
			SELECT id, user_id, identifier, event_type, COALESCE(ip_address, ''), COALESCE(user_agent, ''), COALESCE(device_fingerprint, ''), details::text, created_at
			FROM auth_audit_logs
			ORDER BY created_at DESC
			LIMIT $1
		`
		args = []interface{}{limit}
	}

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var logs []AuditLogEntry
	for rows.Next() {
		var l AuditLogEntry
		if err := rows.Scan(&l.ID, &l.UserID, &l.Identifier, &l.EventType, &l.IPAddress, &l.UserAgent, &l.DeviceFingerprint, &l.Details, &l.CreatedAt); err == nil {
			logs = append(logs, l)
		}
	}
	return logs, nil
}

// ValidateAccessToken valida a assinatura e expiração do JWT
func (s *AuthService) ValidateAccessToken(tokenStr string) (*TokenClaims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &TokenClaims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("método de assinatura inesperado: %v", token.Header["alg"])
		}
		return s.jwtSecret, nil
	})
	if err != nil {
		return nil, err
	}
	if claims, ok := token.Claims.(*TokenClaims); ok && token.Valid {
		return claims, nil
	}
	return nil, errors.New("token inválido")
}

// ActivateUSSDAccount valida o PIN USSD de 4 dígitos de um utilizador e cria a sua senha para acesso Web/App
func (s *AuthService) ActivateUSSDAccount(ctx context.Context, identifier, ussdPin, newPassword, ipAddress, userAgent string) (*LoginResult, error) {
	cleanIdentifier := strings.TrimSpace(identifier)
	ussdPin = strings.TrimSpace(ussdPin)
	newPassword = strings.TrimSpace(newPassword)

	if len(ussdPin) != 4 {
		return nil, errors.New("o PIN USSD deve conter exatamente 4 dígitos numéricos")
	}
	if len(newPassword) < 8 {
		return nil, errors.New("a nova senha de acesso web deve ter pelo menos 8 caracteres")
	}

	cleanDigits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(cleanIdentifier, " ", ""), "-", ""), "+", "")
	var variations []string
	if strings.HasPrefix(cleanDigits, "258") && len(cleanDigits) == 12 {
		variations = []string{"+" + cleanDigits, cleanDigits, cleanDigits[3:]}
	} else if len(cleanDigits) == 9 && strings.HasPrefix(cleanDigits, "8") {
		variations = []string{"+258" + cleanDigits, "258" + cleanDigits, cleanDigits}
	} else {
		variations = []string{cleanIdentifier}
	}

	keshIDAlt := cleanIdentifier
	if !strings.HasPrefix(strings.ToUpper(cleanIdentifier), "KSH-") && len(cleanDigits) >= 5 {
		keshIDAlt = "KSH-CUST-" + cleanDigits
	}

	var user struct {
		ID          string
		Username    *string
		KeshID      *string
		FullName    string
		Email       *string
		PhoneNumber string
		Role        string
		Status      string
		MFAEnabled  bool
		USSDPinHash *string
		WalletID    *string
	}

	query := `
		SELECT u.id, u.username, u.kesh_id, u.full_name, u.email, u.phone_number,
		       u.role, u.status, u.mfa_enabled, u.ussd_pin_hash, w.id
		FROM users u
		LEFT JOIN wallets w ON w.user_id = u.id
		WHERE (u.phone_number = ANY($1) OR u.kesh_id = $2 OR u.kesh_id = $3 OR u.username = $2)
		  AND u.status = 'ACTIVE'
		ORDER BY u.created_at ASC
		LIMIT 1
	`
	err := s.pool.QueryRow(ctx, query, variations, cleanIdentifier, keshIDAlt).Scan(
		&user.ID, &user.Username, &user.KeshID, &user.FullName, &user.Email,
		&user.PhoneNumber, &user.Role, &user.Status, &user.MFAEnabled, &user.USSDPinHash, &user.WalletID,
	)
	if err != nil {
		return nil, errors.New("conta USSD não encontrada. Verifique o número de telefone ou ID Mãe e tente novamente.")
	}

	if user.USSDPinHash == nil || *user.USSDPinHash == "" {
		return nil, errors.New("esta conta ainda não possui PIN USSD ativo. Marque *777# para definir o seu PIN primeiro.")
	}

	// Validar PIN USSD (suporta bcrypt e fallback legado SHA-256)
	if !VerifyUSSDPin(*user.USSDPinHash, ussdPin) {
		s.RecordAuditLog(ctx, &user.ID, cleanIdentifier, "USSD_ACTIVATION_FAILED", ipAddress, userAgent, "", map[string]interface{}{
			"reason": "invalid_ussd_pin",
		})
		return nil, errors.New("o PIN USSD de 4 dígitos fornecido está incorreto")
	}

	// Gerar Bcrypt para a nova senha web
	hashPw, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	// Atualizar hash legado SHA-256 do PIN USSD para bcrypt automaticamente
	newPinHash := *user.USSDPinHash
	if !strings.HasPrefix(newPinHash, "$2") {
		if bp, err := bcrypt.GenerateFromPassword([]byte(ussdPin), bcrypt.DefaultCost); err == nil {
			newPinHash = string(bp)
		}
	}

	_, err = s.pool.Exec(ctx, `
		UPDATE users
		SET password_hash = $1, ussd_pin_hash = $2, status = 'ACTIVE', updated_at = NOW()
		WHERE id = $3
	`, string(hashPw), newPinHash, user.ID)
	if err != nil {
		return nil, fmt.Errorf("falha ao ativar acesso web: %w", err)
	}

	s.RecordAuditLog(ctx, &user.ID, user.PhoneNumber, "USSD_WEB_ACTIVATED", ipAddress, userAgent, "", map[string]interface{}{
		"kesh_id": user.KeshID,
	})

	walletID := ""
	if user.WalletID != nil {
		walletID = *user.WalletID
	}

	return s.createSessionAndTokens(ctx, user.ID, walletID, user.Role, user.FullName, user.Username, user.KeshID, user.Email, user.PhoneNumber, user.Status, user.MFAEnabled, ipAddress, userAgent)
}

// GetFullProfile retorna o perfil ampliado com KYC, carteira e estado de segurança
func (s *AuthService) GetFullProfile(ctx context.Context, userID string) (*ExtendedUserProfile, error) {
	query := `
		SELECT u.id, COALESCE(u.username, ''), COALESCE(u.kesh_id, ''), u.full_name,
		       COALESCE(u.email, ''), u.phone_number, u.role, u.status, u.mfa_enabled,
		       COALESCE(u.username_customized, FALSE),
		       COALESCE(u.bi_number, ''), COALESCE(u.birth_date, ''),
		       (u.ussd_pin_hash IS NOT NULL AND u.ussd_pin_hash != '') AS has_ussd_pin,
		       COALESCE(w.id, '00000000-0000-0000-0000-000000000000') AS wallet_id,
		       COALESCE(w.balance_cents, 0) AS balance_cents,
		       COALESCE(w.owner_type, 'CONSUMER') AS wallet_owner_type,
		       u.failed_login_attempts, u.locked_until, u.last_login_at,
		       COALESCE(u.last_login_ip, ''), u.created_at
		FROM users u
		LEFT JOIN wallets w ON w.user_id = u.id
		WHERE u.id = $1
		LIMIT 1
	`
	var p ExtendedUserProfile
	err := s.pool.QueryRow(ctx, query, userID).Scan(
		&p.ID, &p.Username, &p.KeshID, &p.FullName,
		&p.Email, &p.PhoneNumber, &p.Role, &p.Status, &p.MFAEnabled,
		&p.UsernameCustomized,
		&p.BINumber, &p.BirthDate, &p.HasUSSDPin,
		&p.WalletID, &p.WalletBalanceCents, &p.WalletOwnerType,
		&p.FailedLoginAttempts, &p.LockedUntil, &p.LastLoginAt,
		&p.LastLoginIP, &p.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("utilizador não encontrado: %w", err)
	}
	return &p, nil
}

// UpdateProfile atualiza os dados cadastrais e de identificação KYC respeitando regras antifraude
func (s *AuthService) UpdateProfile(ctx context.Context, userID, requestingRole, fullName, email, phone, bi, birthDate string) error {
	fullName = strings.TrimSpace(fullName)
	email = strings.TrimSpace(email)
	phone = strings.TrimSpace(phone)
	bi = strings.TrimSpace(bi)
	birthDate = strings.TrimSpace(birthDate)

	if phone == "" {
		return errors.New("o número de telefone é obrigatório")
	}
	// Normalização automática para Moçambique (+258)
	cleanDigits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(phone, " ", ""), "-", ""), "+", "")
	if len(cleanDigits) == 9 && strings.HasPrefix(cleanDigits, "8") {
		phone = "+258" + cleanDigits
	} else if len(cleanDigits) == 12 && strings.HasPrefix(cleanDigits, "258") {
		phone = "+" + cleanDigits
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Regra de Segurança FinTech: Nome Completo e BI/NUIT apenas podem ser alterados por SUPER_ADMIN
	if requestingRole != "SUPER_ADMIN" {
		_, err = tx.Exec(ctx, `
			UPDATE users
			SET email = NULLIF($1, ''), phone_number = $2, birth_date = NULLIF($3, ''), updated_at = NOW()
			WHERE id = $4
		`, email, phone, birthDate, userID)
	} else {
		if fullName == "" {
			return errors.New("nome completo é obrigatório")
		}
		_, err = tx.Exec(ctx, `
			UPDATE users
			SET full_name = $1, email = NULLIF($2, ''), phone_number = $3,
			    bi_number = NULLIF($4, ''), birth_date = NULLIF($5, ''), updated_at = NOW()
			WHERE id = $6
		`, fullName, email, phone, bi, birthDate, userID)
		// Sincronizar titular na carteira se alterado por admin
		_, _ = tx.Exec(ctx, "UPDATE wallets SET owner_name = $1 WHERE user_id = $2", fullName, userID)
	}
	if err != nil {
		return fmt.Errorf("falha ao atualizar perfil: %w", err)
	}

	_, _ = tx.Exec(ctx, "UPDATE wallets SET phone_number = $1, updated_at = NOW() WHERE user_id = $2", phone, userID)

	if err := tx.Commit(ctx); err != nil {
		return err
	}

	s.RecordAuditLog(ctx, &userID, phone, "PROFILE_UPDATE", "", "", "", map[string]interface{}{
		"role": requestingRole,
	})
	return nil
}

// SetCustomUsername permite ao utilizador escolher um @username personalizado uma única vez.
func (s *AuthService) SetCustomUsername(ctx context.Context, userID, rawUsername string) (string, error) {
	clean := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(rawUsername), "@")))
	if len(clean) < 3 || len(clean) > 24 {
		return "", errors.New("o @username deve ter entre 3 e 24 caracteres")
	}
	allDigits := true
	for _, r := range clean {
		isLower := r >= 'a' && r <= 'z'
		isDigit := r >= '0' && r <= '9'
		if !isLower && !isDigit && r != '_' {
			return "", errors.New("use apenas letras minúsculas, números e underscore (_)")
		}
		if !isDigit {
			allDigits = false
		}
	}
	if allDigits {
		return "", errors.New("o @username personalizado deve conter pelo menos uma letra (números puros são reservados para ID Mãe e telefone)")
	}

	var alreadyCustomized bool
	err := s.pool.QueryRow(ctx, "SELECT COALESCE(username_customized, FALSE) FROM users WHERE id = $1", userID).Scan(&alreadyCustomized)
	if err != nil {
		return "", errors.New("utilizador não encontrado")
	}
	if alreadyCustomized {
		return "", errors.New("o @username personalizado só pode ser escolhido uma única vez")
	}

	var exists bool
	_ = s.pool.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM users WHERE LOWER(username) = $1 AND id <> $2)", clean, userID).Scan(&exists)
	if exists {
		return "", errors.New("este @username já está em uso; escolha outro")
	}

	_, err = s.pool.Exec(ctx, `
		UPDATE users
		SET username = $1, username_customized = TRUE, updated_at = NOW()
		WHERE id = $2
	`, clean, userID)
	if err != nil {
		return "", fmt.Errorf("falha ao definir @username: %w", err)
	}
	return clean, nil
}

// ChangePassword altera a senha do portal após validação da senha atual
func (s *AuthService) ChangePassword(ctx context.Context, userID, oldPassword, newPassword string) error {
	if len(newPassword) < 8 {
		return errors.New("a nova senha deve ter no mínimo 8 caracteres")
	}

	var currentPwHash *string
	err := s.pool.QueryRow(ctx, "SELECT password_hash FROM users WHERE id = $1", userID).Scan(&currentPwHash)
	if err != nil {
		return errors.New("utilizador não encontrado")
	}

	if currentPwHash != nil && *currentPwHash != "" {
		if oldPassword == "" {
			return errors.New("a senha atual é obrigatória para alterar a palavra-passe")
		}
		if err := bcrypt.CompareHashAndPassword([]byte(*currentPwHash), []byte(oldPassword)); err != nil {
			return errors.New("a senha atual fornecida está incorreta")
		}
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	_, err = s.pool.Exec(ctx, "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2", string(newHash), userID)
	if err != nil {
		return err
	}

	s.RecordAuditLog(ctx, &userID, userID, "PASSWORD_CHANGE", "", "", "", map[string]interface{}{
		"action": "password_changed",
	})
	return nil
}

// SetUSSDPin define ou atualiza o PIN de 4 dígitos para acesso USSD (*777#)
func (s *AuthService) SetUSSDPin(ctx context.Context, userID, pin string) error {
	pin = strings.TrimSpace(pin)
	if len(pin) != 4 {
		return errors.New("o PIN USSD deve conter exatamente 4 dígitos numéricos")
	}
	for _, ch := range pin {
		if ch < '0' || ch > '9' {
			return errors.New("o PIN USSD deve conter apenas números (0-9)")
		}
	}

	pinHashBytes, err := bcrypt.GenerateFromPassword([]byte(pin), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("falha ao cifrar PIN USSD: %w", err)
	}
	pinHash := string(pinHashBytes)

	_, err = s.pool.Exec(ctx, "UPDATE users SET ussd_pin_hash = $1, updated_at = NOW() WHERE id = $2", pinHash, userID)
	if err != nil {
		return err
	}

	s.RecordAuditLog(ctx, &userID, userID, "USSD_PIN_CHANGE", "", "", "", map[string]interface{}{
		"action": "ussd_pin_updated",
	})
	return nil
}

// ToggleMFA ativa ou desativa o segundo fator de autenticação
func (s *AuthService) ToggleMFA(ctx context.Context, userID string) (bool, error) {
	var newState bool
	err := s.pool.QueryRow(ctx, `
		UPDATE users
		SET mfa_enabled = NOT mfa_enabled, updated_at = NOW()
		WHERE id = $1
		RETURNING mfa_enabled
	`, userID).Scan(&newState)
	if err != nil {
		return false, err
	}

	s.RecordAuditLog(ctx, &userID, userID, "MFA_TOGGLE", "", "", "", map[string]interface{}{
		"mfa_enabled": newState,
	})
	return newState, nil
}

func (s *AuthService) createSessionAndTokens(
	ctx context.Context,
	userID, walletID, role, fullName string,
	username, keshID, email *string,
	phone, status string,
	mfaEnabled bool,
	ipAddress, userAgent string,
) (*LoginResult, error) {
	now := time.Now()

	refreshTokenBytes := make([]byte, 32)
	_, _ = rand.Read(refreshTokenBytes)
	refreshToken := hex.EncodeToString(refreshTokenBytes)

	rtHash := sha256.Sum256([]byte(refreshToken))
	rtHashHex := hex.EncodeToString(rtHash[:])

	sessionExpires := now.Add(7 * 24 * time.Hour)
	var sessionID string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO user_sessions (user_id, refresh_token_hash, ip_address, user_agent, expires_at)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id
	`, userID, rtHashHex, ipAddress, userAgent, sessionExpires).Scan(&sessionID)
	if err != nil {
		return nil, fmt.Errorf("erro ao registrar sessão segura: %w", err)
	}

	accessTokenExpires := now.Add(15 * time.Minute)
	claims := TokenClaims{
		UserID:    userID,
		WalletID:  walletID,
		Role:      role,
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(accessTokenExpires),
			IssuedAt:  jwt.NewNumericDate(now),
			Issuer:    "keshvoucher.grupofixit.co.mz",
			Subject:   userID,
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString(s.jwtSecret)
	if err != nil {
		return nil, fmt.Errorf("erro ao assinar token de acesso: %w", err)
	}

	usernameStr := ""
	if username != nil {
		usernameStr = *username
	}
	keshIDStr := ""
	if keshID != nil {
		keshIDStr = *keshID
	}
	emailStr := ""
	if email != nil {
		emailStr = *email
	}

	return &LoginResult{
		AccessToken:  tokenStr,
		RefreshToken: refreshToken,
		ExpiresAt:    accessTokenExpires,
		User: UserProfile{
			ID:          userID,
			Username:    usernameStr,
			KeshID:      keshIDStr,
			FullName:    fullName,
			Email:       emailStr,
			PhoneNumber: phone,
			Role:        role,
			Status:      status,
			WalletID:    walletID,
			MFAEnabled:  mfaEnabled,
		},
	}, nil
}

// SwitchPersona permite alternar instantaneamente entre perfis para testes rápidos em desenvolvimento
func (s *AuthService) SwitchPersona(ctx context.Context, role, ipAddress, userAgent string) (*LoginResult, error) {
	var targetIdentifier string
	switch strings.ToUpper(role) {
	case "SUPER_ADMIN":
		targetIdentifier = "dev"
	case "MERCHANT_ADMIN":
		targetIdentifier = "dev@elephantbet.co.mz"
	case "AGENT_POS":
		targetIdentifier = "agente.maxixe@keshvoucher.co.mz"
	case "CONSUMER":
		targetIdentifier = "+258841234567"
	default:
		return nil, fmt.Errorf("persona '%s' desconhecida", role)
	}

	var user struct {
		ID          string
		Username    *string
		KeshID      *string
		FullName    string
		Email       *string
		PhoneNumber string
		Role        string
		Status      string
		MFAEnabled  bool
		WalletID    *string
	}

	query := `
		SELECT u.id, u.username, u.kesh_id, u.full_name, u.email, u.phone_number,
		       u.role, u.status, u.mfa_enabled, w.id
		FROM users u
		LEFT JOIN wallets w ON w.user_id = u.id
		WHERE u.username = $1 OR u.email = $1 OR u.phone_number = $1
		ORDER BY u.created_at ASC
		LIMIT 1
	`
	err := s.pool.QueryRow(ctx, query, targetIdentifier).Scan(
		&user.ID, &user.Username, &user.KeshID, &user.FullName, &user.Email,
		&user.PhoneNumber, &user.Role, &user.Status, &user.MFAEnabled, &user.WalletID,
	)
	if err != nil {
		return nil, fmt.Errorf("persona %s (%s) não encontrada no banco: %w", role, targetIdentifier, err)
	}

	walletID := ""
	if user.WalletID != nil {
		walletID = *user.WalletID
	}

	// Criar sessão direta
	return s.createSessionAndTokens(ctx, user.ID, walletID, user.Role, user.FullName, user.Username, user.KeshID, user.Email, user.PhoneNumber, user.Status, user.MFAEnabled, ipAddress, userAgent)
}
