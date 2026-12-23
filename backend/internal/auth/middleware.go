// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package auth

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

type contextKey string

const (
	UserClaimsContextKey     contextKey = "user_claims"
	PartnerContextKey        contextKey = "partner_auth"
	IdempotencyKeyContextKey contextKey = "idempotency_key"
	maxSDKBodyBytes          int64      = 1 << 20 // 1 MB
)

type PartnerAuthData struct {
	CredentialID string
	WalletID     string
	Environment  string
	PublicKey    string
	Scopes       []string
	WebhookURL   string
	WebhookSec   string
}

type AuthMiddleware struct {
	pool             *pgxpool.Pool
	redis            *redis.Client
	authService      *AuthService
	voucherSecretKey string
}

func NewAuthMiddleware(pool *pgxpool.Pool, authService *AuthService, voucherSecretKey string) *AuthMiddleware {
	return &AuthMiddleware{
		pool:             pool,
		authService:      authService,
		voucherSecretKey: voucherSecretKey,
	}
}

func (m *AuthMiddleware) SetRedis(rdb *redis.Client) {
	m.redis = rdb
}

func writeAuthError(w http.ResponseWriter, status int, code, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"error": msg,
		"code":  code,
	})
}

func extractClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[0])
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

// RateLimit cria um middleware simples de rate limiting apoiado em Redis (fail-open se Redis estiver indisponível).
func (m *AuthMiddleware) RateLimit(prefix string, maxRequests int64, window time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if m.redis == nil || maxRequests <= 0 {
				next.ServeHTTP(w, r)
				return
			}
			ip := extractClientIP(r)
			key := fmt.Sprintf("rl:%s:%s", prefix, ip)
			count, err := m.redis.Incr(r.Context(), key).Result()
			if err == nil {
				if count == 1 {
					_ = m.redis.Expire(r.Context(), key, window).Err()
				}
				if count > maxRequests {
					writeAuthError(w, http.StatusTooManyRequests, "RATE_LIMIT_EXCEEDED", "Demasiadas requisições. Por favor, aguarde alguns instantes e tente novamente.")
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// UserAuthMiddleware protege rotas de utilizadores/operadores usando Bearer JWT validado e sessão não revogada.
func (m *AuthMiddleware) UserAuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
			writeAuthError(w, http.StatusUnauthorized, "MISSING_TOKEN", "Cabeçalho Authorization Bearer ausente")
			return
		}

		tokenStr := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
		if tokenStr == "" {
			writeAuthError(w, http.StatusUnauthorized, "INVALID_TOKEN", "Token de acesso vazio")
			return
		}

		claims, err := m.authService.ValidateAccessToken(tokenStr)
		if err != nil {
			writeAuthError(w, http.StatusUnauthorized, "INVALID_TOKEN", "Token de acesso inválido ou expirado")
			return
		}

		// Verificar se a sessão ainda está ativa (não revogada e não expirada)
		if claims.SessionID != "" {
			var revokedAt *time.Time
			var expiresAt time.Time
			err := m.pool.QueryRow(r.Context(), `
				SELECT revoked_at, expires_at
				FROM user_sessions
				WHERE id = $1 AND user_id = $2
			`, claims.SessionID, claims.UserID).Scan(&revokedAt, &expiresAt)
			if err != nil || revokedAt != nil || time.Now().After(expiresAt) {
				writeAuthError(w, http.StatusUnauthorized, "SESSION_REVOKED", "Sessão revogada ou expirada. Inicie sessão novamente.")
				return
			}
		}

		ctx := context.WithValue(r.Context(), UserClaimsContextKey, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RequireRole restringe o acesso a uma lista explícita de papéis (RBAC).
func RequireRole(roles ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]bool, len(roles))
	for _, role := range roles {
		allowed[role] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := r.Context().Value(UserClaimsContextKey).(*TokenClaims)
			if !ok || claims == nil {
				writeAuthError(w, http.StatusUnauthorized, "UNAUTHORIZED", "Autenticação necessária")
				return
			}
			if !allowed[claims.Role] {
				writeAuthError(w, http.StatusForbidden, "FORBIDDEN", "Não tem permissão para aceder a este recurso")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// PartnerSDKAuthMiddleware valida requisições M2M da SDK de Parceiros usando HMAC-SHA256 estrito.
func (m *AuthMiddleware) PartnerSDKAuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		publicKey := strings.TrimSpace(r.Header.Get("X-Kesh-Public-Key"))
		timestampStr := strings.TrimSpace(r.Header.Get("X-Kesh-Timestamp"))
		signature := strings.TrimSpace(r.Header.Get("X-Kesh-Signature"))
		idempotencyKey := strings.TrimSpace(r.Header.Get("X-Idempotency-Key"))

		if publicKey == "" || timestampStr == "" || signature == "" {
			writeAuthError(w, http.StatusUnauthorized, "MISSING_SDK_HEADERS", "Cabeçalhos X-Kesh-Public-Key, X-Kesh-Timestamp e X-Kesh-Signature são obrigatórios")
			return
		}

		// 1. Verificação de Replay Attack (Janela de 300 segundos / 5 minutos)
		reqTimestamp, err := strconv.ParseInt(timestampStr, 10, 64)
		if err != nil {
			writeAuthError(w, http.StatusBadRequest, "INVALID_TIMESTAMP", "X-Kesh-Timestamp deve ser um timestamp Unix válido")
			return
		}

		nowSec := time.Now().Unix()
		if math.Abs(float64(nowSec-reqTimestamp)) > 300 {
			writeAuthError(w, http.StatusUnauthorized, "REQUEST_EXPIRED", "Requisição expirada (diferença de tempo superior a 300s)")
			return
		}

		// 2. Ler o Body com limite de tamanho (previne OOM/DoS)
		r.Body = http.MaxBytesReader(w, r.Body, maxSDKBodyBytes)
		bodyBytes, err := io.ReadAll(r.Body)
		if err != nil {
			writeAuthError(w, http.StatusRequestEntityTooLarge, "BODY_TOO_LARGE", "Erro ao ler corpo da requisição ou payload excede 1 MB")
			return
		}
		r.Body = io.NopCloser(bytes.NewBuffer(bodyBytes))

		// 3. Buscar credenciais da base de dados
		var partner PartnerAuthData
		var secretKeyHash string
		var isCredActive bool

		query := `
			SELECT id, wallet_id, environment, public_key, secret_key_hash, webhook_secret, COALESCE(webhook_url, ''), scopes, is_active
			FROM api_credentials
			WHERE public_key = $1
		`
		err = m.pool.QueryRow(r.Context(), query, publicKey).Scan(
			&partner.CredentialID,
			&partner.WalletID,
			&partner.Environment,
			&partner.PublicKey,
			&secretKeyHash,
			&partner.WebhookSec,
			&partner.WebhookURL,
			&partner.Scopes,
			&isCredActive,
		)
		if err != nil || !isCredActive {
			writeAuthError(w, http.StatusUnauthorized, "INVALID_CREDENTIAL", "Credencial de API inválida ou inativa")
			return
		}

		// 4. Validar Assinatura HMAC-SHA256 estrita (sem bypass nem fallback para chave mestra!)
		// Canonical: Timestamp + "." + Method + "." + Path + "." + RawBody
		canonical := fmt.Sprintf("%s.%s.%s.%s", timestampStr, r.Method, r.URL.Path, string(bodyBytes))
		mac := hmac.New(sha256.New, []byte(secretKeyHash))
		mac.Write([]byte(canonical))
		expectedSig := hex.EncodeToString(mac.Sum(nil))

		if !hmac.Equal([]byte(signature), []byte(expectedSig)) {
			writeAuthError(w, http.StatusUnauthorized, "INVALID_SIGNATURE", "Assinatura HMAC-SHA256 inválida")
			return
		}

		// Atualizar last_used_at de forma assíncrona com timeout curto
		go func(credID string) {
			ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			defer cancel()
			_, _ = m.pool.Exec(ctx, "UPDATE api_credentials SET last_used_at = NOW() WHERE id = $1", credID)
		}(partner.CredentialID)

		ctx := context.WithValue(r.Context(), PartnerContextKey, &partner)
		if idempotencyKey != "" {
			ctx = context.WithValue(ctx, IdempotencyKeyContextKey, idempotencyKey)
		}

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RequireScope verifica se o parceiro autenticado possui o escopo solicitado
func RequireScope(scope string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		partner, ok := r.Context().Value(PartnerContextKey).(*PartnerAuthData)
		if !ok {
			writeAuthError(w, http.StatusForbidden, "MISSING_PARTNER_CONTEXT", "Contexto de autenticação não encontrado")
			return
		}

		hasScope := false
		for _, s := range partner.Scopes {
			if s == scope || s == "*" {
				hasScope = true
				break
			}
		}

		if !hasScope {
			writeAuthError(w, http.StatusForbidden, "INSUFFICIENT_SCOPE", fmt.Sprintf("Escopo '%s' não concedido para esta credencial", scope))
			return
		}

		next(w, r)
	}
}
