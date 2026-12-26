// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/grupofixit/keshvoucher/internal/auth"
	"github.com/grupofixit/keshvoucher/internal/compliance"
	"github.com/grupofixit/keshvoucher/internal/config"
	"github.com/grupofixit/keshvoucher/internal/database"
	"github.com/grupofixit/keshvoucher/internal/depositcode"
	"github.com/grupofixit/keshvoucher/internal/fees"
	"github.com/grupofixit/keshvoucher/internal/httputil"
	"github.com/grupofixit/keshvoucher/internal/providers"
	"github.com/grupofixit/keshvoucher/internal/topup"
	"github.com/grupofixit/keshvoucher/internal/ussd"
	"github.com/grupofixit/keshvoucher/internal/vas"
	"github.com/grupofixit/keshvoucher/internal/voucher"
	"github.com/grupofixit/keshvoucher/internal/webhooks"
)

func writeJSONError(w http.ResponseWriter, status int, msg string) {
	code := httputil.CodeValidation
	if status == http.StatusUnauthorized {
		code = httputil.CodeUnauthorized
	} else if status == http.StatusForbidden {
		code = httputil.CodeForbidden
	} else if status == http.StatusNotFound {
		code = httputil.CodeNotFound
	} else if status == http.StatusTooManyRequests {
		code = httputil.CodeRateLimited
	} else if strings.Contains(strings.ToLower(msg), "saldo insuficiente") {
		code = httputil.CodeInsufficientFunds
	} else if strings.Contains(strings.ToLower(msg), "expir") {
		code = httputil.CodeVoucherExpired
	}
	httputil.WriteError(w, status, code, msg)
}

func writePinCheckError(w http.ResponseWriter, err error) {
	var pinErr *topup.PinCheckError
	if errors.As(err, &pinErr) && pinErr != nil {
		status := http.StatusBadRequest
		if pinErr.Code == httputil.CodePinInvalid {
			status = http.StatusUnauthorized
		} else if pinErr.Code == httputil.CodePinLocked {
			status = http.StatusTooManyRequests
		}
		httputil.WriteError(w, status, pinErr.Code, pinErr.Message)
		return
	}
	writeJSONError(w, http.StatusBadRequest, err.Error())
}

func main() {
	log.Println("==================================================================")
	log.Println("   KESHVOUCHER — CORE API & SWITCH FINANCEIRO EM GO (GOLANG)      ")
	log.Println("       Propriedade Exclusiva: Grupo FixIT, Limitada               ")
	log.Println("       Contacto: dev@grupofixit.co.mz | Moçambique                ")
	log.Println("==================================================================")

	cfg := config.LoadConfig()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// 1. Conexão Base de Dados & Redis
	db, err := database.NewDatabase(ctx, cfg)
	if err != nil {
		log.Fatalf("[ERRO FATAL] Falha de conexão: %v", err)
	}
	defer db.Close()

	// 2. Executar Migrações (seeds demo apenas em desenvolvimento)
	if err := database.RunMigrationsWithEnv(ctx, db.Pool, cfg.VoucherSecretKey, cfg.IsDevelopment()); err != nil {
		log.Printf("[MIGRAÇÃO] Erro ao aplicar migrações: %v", err)
	}

	// 3. Inicializar Serviços Core
	gen := voucher.NewGenerator(cfg.VoucherSecretKey)
	authSvc := auth.NewAuthService(db.Pool, cfg.JWTSecret)
	authMid := auth.NewAuthMiddleware(db.Pool, authSvc, cfg.VoucherSecretKey)
	authMid.SetRedis(db.Redis)
	voucherSvc := voucher.NewVoucherService(db.Pool, db.Redis, gen)
	checkoutSvc := voucher.NewCheckoutService(db.Pool, voucherSvc)
	webhookDisp := webhooks.NewWebhookDispatcher(db.Pool)
	go webhookDisp.StartRetryWorker(ctx)
	voucherHandler := voucher.NewVoucherHandler(voucherSvc, checkoutSvc, webhookDisp)
	paymentMgr := providers.NewMozPaymentManager(!cfg.IsProduction())
	ussdGateway := ussd.NewUSSDGateway(db.Pool, voucherSvc)
	vasSvc := vas.NewVASService()
	depCodeSvc := depositcode.NewDepositCodeService(db.Pool, webhookDisp)
	feeSvc := fees.NewFeeService(db.Pool)
	topupSvc := topup.NewTopupService(db.Pool, db.Redis, feeSvc)

	// requireApprovedAccount bloqueia operações de agente/merchant enquanto o registo não for aprovado pelo administrador.
	requireApprovedAccount := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
			if !ok || claims == nil {
				writeJSONError(w, http.StatusUnauthorized, "Autenticação necessária")
				return
			}
			if claims.Role == "AGENT_POS" || claims.Role == "MERCHANT_ADMIN" {
				var reviewStatus string
				_ = db.Pool.QueryRow(r.Context(), `SELECT COALESCE(review_status, 'APPROVED') FROM users WHERE id = $1`, claims.UserID).Scan(&reviewStatus)
				if reviewStatus != "APPROVED" {
					writeJSONError(w, http.StatusForbidden, "A sua conta de agente/comerciante está em análise. Aguarde a aprovação do administrador para usar esta função.")
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}

	lookupUserIDByWallet := func(c context.Context, walletID string) string {
		if walletID == "" {
			return ""
		}
		var uid string
		_ = db.Pool.QueryRow(c, "SELECT COALESCE(user_id::text, '') FROM wallets WHERE id = $1", walletID).Scan(&uid)
		return uid
	}
	lookupUserIDByPhone := func(c context.Context, phone string) string {
		clean := strings.TrimSpace(phone)
		if clean == "" {
			return ""
		}
		var uid string
		_ = db.Pool.QueryRow(c, "SELECT id::text FROM users WHERE phone_number = $1 LIMIT 1", clean).Scan(&uid)
		return uid
	}
	lookupUserIDByPhoneOrIdent := func(c context.Context, ident string) string {
		if ident == "" {
			return ""
		}
		var uid string
		_ = db.Pool.QueryRow(c, `
			SELECT COALESCE(u.id::text, '')
			FROM wallets w
			LEFT JOIN users u ON u.id = w.user_id
			WHERE (w.phone_number = $1 OR u.phone_number = $1 OR u.kesh_id = $1 OR u.username = $1 OR w.id::text = $1)
			LIMIT 1
		`, ident).Scan(&uid)
		return uid
	}

	// Worker de expiração periódica (vouchers, deposit_codes, topup_orders)
	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if n, err := voucherSvc.ExpireStaleRecords(ctx); err == nil && n > 0 {
					log.Printf("[EXPIRATION] %d registos expirados atualizados automaticamente", n)
				}
			}
		}
	}()

	// 4. Configurar Roteador HTTP
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(20 * time.Second))

	// CORS restrito às origens configuradas
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.AllowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "X-Kesh-Public-Key", "X-Kesh-Timestamp", "X-Kesh-Signature", "X-Idempotency-Key"},
		ExposedHeaders:   []string{"Link", "X-Kesh-Signature", "X-Idempotency-Key"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Health Check
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":    "healthy",
			"timestamp": time.Now(),
			"version":   "2.0.0-production-ready",
			"system":    "KeshVoucher Mozambique",
		})
	})

	// API v1
	r.Route("/api/v1", func(v1 chi.Router) {
		// --- CONFORMIDADE E LIMITES KYC (PÚBLICO / READ-ONLY) ---
		v1.Get("/compliance/tiers", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"currency":             "MT",
				"anti_phishing_notice": compliance.AntiPhishingNotice,
				"tiers":                compliance.GetAllTiers(),
			})
		})

		// --- AUTENTICAÇÃO E SEGURANÇA FINTECH ---
		v1.Route("/auth", func(a chi.Router) {
			a.With(authMid.RateLimit("auth_login", 10, time.Minute)).Post("/login", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Identifier string `json:"identifier"`
					Password   string `json:"password"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := authSvc.Login(r.Context(), req.Identifier, req.Password, r.RemoteAddr, r.UserAgent())
				if err != nil {
					writeJSONError(w, http.StatusUnauthorized, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			a.Post("/register", func(w http.ResponseWriter, r *http.Request) {
				var req auth.RegisterUserParams
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
					return
				}
				res, err := authSvc.RegisterUser(r.Context(), req, r.RemoteAddr, r.UserAgent())
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(res)
			})

			a.Post("/refresh", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					RefreshToken string `json:"refresh_token"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
					return
				}
				res, err := authSvc.RefreshToken(r.Context(), req.RefreshToken, r.RemoteAddr, r.UserAgent())
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusUnauthorized)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Rotas Protegidas de Gestão de Identidade e Sessões
			a.Group(func(prot chi.Router) {
				prot.Use(authMid.UserAuthMiddleware)

				prot.Get("/me", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var user struct {
						ID          string  `json:"id"`
						Username    *string `json:"username"`
						KeshID      *string `json:"kesh_id"`
						FullName    string  `json:"full_name"`
						Email       *string `json:"email"`
						PhoneNumber string  `json:"phone_number"`
						Role        string  `json:"role"`
						Status      string  `json:"status"`
						MFAEnabled  bool    `json:"mfa_enabled"`
						ReviewStatus string `json:"review_status"`
						ReviewNote   string `json:"review_note"`
					}
					err := db.Pool.QueryRow(r.Context(), `
						SELECT id, username, kesh_id, full_name, email, phone_number, role, status, mfa_enabled,
						       COALESCE(review_status, 'APPROVED'), COALESCE(review_note, '')
						FROM users WHERE id = $1
					`, claims.UserID).Scan(&user.ID, &user.Username, &user.KeshID, &user.FullName, &user.Email, &user.PhoneNumber, &user.Role, &user.Status, &user.MFAEnabled, &user.ReviewStatus, &user.ReviewNote)
					if err != nil {
						http.Error(w, `{"error":"Utilizador não encontrado"}`, http.StatusNotFound)
						return
					}

					var balance int64
					_ = db.Pool.QueryRow(r.Context(), "SELECT balance_cents FROM wallets WHERE id = $1", claims.WalletID).Scan(&balance)

					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]interface{}{
						"user":          user,
						"wallet_id":     claims.WalletID,
						"balance_cents": balance,
						"currency":      "MZN",
						"session_id":    claims.SessionID,
					})
				})

				prot.Post("/logout", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					_ = authSvc.Logout(r.Context(), claims.SessionID, claims.UserID)
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]interface{}{
						"status":  "success",
						"message": "Sessão encerrada com sucesso",
					})
				})

				prot.Get("/sessions", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					sessions, err := authSvc.GetUserSessions(r.Context(), claims.UserID, claims.SessionID)
					if err != nil {
						http.Error(w, `{"error":"Erro ao listar sessões"}`, http.StatusInternalServerError)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(sessions)
				})

				prot.Delete("/sessions/{id}", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					sessID := chi.URLParam(r, "id")
					_ = authSvc.Logout(r.Context(), sessID, claims.UserID)
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]interface{}{
						"status":  "success",
						"message": "Sessão revogada com sucesso",
					})
				})

				prot.Get("/audit-logs", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var targetUser *string
					if claims.Role != "SUPER_ADMIN" && claims.Role != "AUDITOR" {
						targetUser = &claims.UserID
					}
					logs, err := authSvc.GetAuditLogs(r.Context(), targetUser, 50)
					if err != nil {
						http.Error(w, `{"error":"Erro ao buscar logs de auditoria"}`, http.StatusInternalServerError)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(logs)
				})

				// Perfil Completo com KYC, Carteira e Estado de Segurança
				prot.Get("/profile", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					prof, err := authSvc.GetFullProfile(r.Context(), claims.UserID)
					if err != nil {
						http.Error(w, fmt.Sprintf(`{"error":"%s"}`, err.Error()), http.StatusNotFound)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(prof)
				})

				// Atualização de Perfil Cadastral e Documento de Identificação (KYC)
				prot.Put("/profile", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						FullName  string `json:"full_name"`
						Email     string `json:"email"`
						Phone     string `json:"phone_number"`
						BINumber  string `json:"bi_number"`
						BirthDate string `json:"birth_date"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
						return
					}
					if err := authSvc.UpdateProfile(r.Context(), claims.UserID, claims.Role, req.FullName, req.Email, req.Phone, req.BINumber, req.BirthDate); err != nil {
						http.Error(w, fmt.Sprintf(`{"error":"%s"}`, err.Error()), http.StatusBadRequest)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "Perfil atualizado com sucesso"})
				})

				// Escolha única (1x) de @username personalizado
				prot.Put("/username", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						Username string `json:"username"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					saved, err := authSvc.SetCustomUsername(r.Context(), claims.UserID, req.Username)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]interface{}{
						"status":              "success",
						"username":            saved,
						"username_customized": true,
						"message":             fmt.Sprintf("@%s definido com sucesso!", saved),
					})
				})

				// Alteração de Senha do Portal Web
				prot.Post("/change-password", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						OldPassword string `json:"old_password"`
						NewPassword string `json:"new_password"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
						return
					}
					if err := authSvc.ChangePassword(r.Context(), claims.UserID, req.OldPassword, req.NewPassword); err != nil {
						http.Error(w, fmt.Sprintf(`{"error":"%s"}`, err.Error()), http.StatusBadRequest)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "Senha alterada com sucesso"})
				})

				// Configuração / Alteração de PIN USSD (*777#)
				prot.Post("/set-ussd-pin", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						Pin string `json:"pin"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
						return
					}
					if err := authSvc.SetUSSDPin(r.Context(), claims.UserID, req.Pin); err != nil {
						http.Error(w, fmt.Sprintf(`{"error":"%s"}`, err.Error()), http.StatusBadRequest)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "PIN USSD configurado com sucesso"})
				})

				// Ativar / Desativar MFA
				prot.Post("/toggle-mfa", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					state, err := authSvc.ToggleMFA(r.Context(), claims.UserID)
					if err != nil {
						http.Error(w, fmt.Sprintf(`{"error":"%s"}`, err.Error()), http.StatusInternalServerError)
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]interface{}{"status": "success", "mfa_enabled": state})
				})
			})

			// Troca rápida de Persona para testes locais (ESTRATÉGIA: apenas development!)
			a.Post("/switch-persona", func(w http.ResponseWriter, r *http.Request) {
				if !cfg.IsDevelopment() {
					writeJSONError(w, http.StatusForbidden, "Endpoint switch-persona desativado em produção")
					return
				}
				var req struct {
					Role string `json:"role"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				ip := r.RemoteAddr
				ua := r.UserAgent()
				res, err := authSvc.SwitchPersona(r.Context(), req.Role, ip, ua)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Ativação de Acesso Web para Utilizadores USSD (*777#)
			a.With(authMid.RateLimit("auth_ussd_activate", 5, time.Minute)).Post("/ussd-activate", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Identifier  string `json:"identifier"`
					USSDPin     string `json:"ussd_pin"`
					NewPassword string `json:"new_password"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := authSvc.ActivateUSSDAccount(r.Context(), req.Identifier, req.USSDPin, req.NewPassword, r.RemoteAddr, r.UserAgent())
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- VOUCHERS (SESSÃO DO AGENTE / ADMIN / CLIENTE) ---
		v1.Route("/vouchers", func(v chi.Router) {
			v.Get("/{serial}", voucherHandler.GetBySerialHandler)

			// Verificação pública de estado de voucher (rate limit agressivo anti-brute-force)
			v.With(authMid.RateLimit("check_status", 10, time.Minute)).Post("/check-status", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Pin string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := voucherSvc.CheckVoucherStatus(r.Context(), req.Pin)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Split / Troco Independente (Exclusivo para utilizadores com Conta Kesh e Carteira Ativa)
			v.With(authMid.RateLimit("vouchers_split_ind", 15, time.Minute)).Post("/split-independent", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Pin              string `json:"pin"`
					SpendAmountCents int64  `json:"spend_amount_cents"`
					CustomerPhone    string `json:"customer_phone"`
					ServiceName      string `json:"service_name"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := voucherSvc.SplitVoucherIndependent(r.Context(), voucher.IndependentSplitParams{
					Pin:              req.Pin,
					SpendAmountCents: req.SpendAmountCents,
					CustomerPhone:    req.CustomerPhone,
					ServiceName:      req.ServiceName,
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Rotas Protegidas por JWT + RBAC
			v.Group(func(prot chi.Router) {
				prot.Use(authMid.UserAuthMiddleware)

				// N-07: My Pocket (Ativos, Usados, Expirados)
				prot.Get("/pocket", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var phone string
					_ = db.Pool.QueryRow(r.Context(), "SELECT COALESCE(phone_number, '') FROM users WHERE id = $1", claims.UserID).Scan(&phone)
					pocket, err := voucherSvc.GetUserPocket(r.Context(), claims.WalletID, phone)
					if err != nil {
						writeJSONError(w, http.StatusInternalServerError, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(pocket)
				})

				prot.Post("/{serial}/mark-used", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					serial := chi.URLParam(r, "serial")
					var phone string
					_ = db.Pool.QueryRow(r.Context(), "SELECT COALESCE(phone_number, '') FROM users WHERE id = $1", claims.UserID).Scan(&phone)
					if err := voucherSvc.MarkVoucherUsed(r.Context(), claims.WalletID, phone, serial); err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{"status": "REDEEMED", "serial_number": serial})
				})

				// N-08: Pedido de bloqueio (Hot-Cancel) pelo utilizador via Maker-Checker
				prot.Post("/{serial}/hot-cancel-request", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					serial := chi.URLParam(r, "serial")
					var body struct {
						Reason string `json:"reason"`
					}
					_ = json.NewDecoder(r.Body).Decode(&body)
					if strings.TrimSpace(body.Reason) == "" {
						body.Reason = "Pedido de bloqueio de KeshPin perdido/comprometido pelo utilizador"
					}
					payloadBytes, _ := json.Marshal(map[string]string{"serial_number": serial, "requester_user_id": claims.UserID})
					mcReq, err := topupSvc.CreateMakerCheckerRequest(r.Context(), "USER_HOT_CANCEL", body.Reason, claims.UserID, payloadBytes)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					topupSvc.CreateNotification(r.Context(), claims.UserID, "Pedido de bloqueio registado", fmt.Sprintf("O pedido de bloqueio para %s foi enviado para análise.", serial), "SECURITY")
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusCreated)
					_ = json.NewEncoder(w).Encode(mcReq)
				})

				prot.Post("/issue", voucherHandler.IssueHandler)
				prot.Post("/gift", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						IssuerWalletID string `json:"issuer_wallet_id"`
						AmountCents    int64  `json:"amount_cents"`
						SenderName     string `json:"sender_name"`
						RecipientName  string `json:"recipient_name"`
						RecipientPhone string `json:"recipient_phone"`
						Message        string `json:"message"`
						ExpiresInDays  int    `json:"expires_in_days"`
						BaseOrigin     string `json:"base_origin"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					// P0 Fix: Prevenir IDOR — só SUPER_ADMIN pode especificar carteira de outro emissor
					issuerWalletID := claims.WalletID
					if claims.Role == "SUPER_ADMIN" && req.IssuerWalletID != "" {
						issuerWalletID = req.IssuerWalletID
					}
					senderName := strings.TrimSpace(req.SenderName)
					if senderName == "" {
						_ = db.Pool.QueryRow(r.Context(), `SELECT COALESCE(full_name, '') FROM users WHERE id = $1`, claims.UserID).Scan(&senderName)
					}
					origin := strings.TrimSpace(req.BaseOrigin)
					if origin == "" {
						origin = strings.TrimSpace(r.Header.Get("Origin"))
					}
					res, err := voucherSvc.IssueGiftVoucher(r.Context(), voucher.GiftVoucherParams{
						IssuerWalletID: issuerWalletID,
						AmountCents:    req.AmountCents,
						SenderName:     senderName,
						RecipientName:  req.RecipientName,
						RecipientPhone: req.RecipientPhone,
						Message:        req.Message,
						ExpiresInDays:  req.ExpiresInDays,
						BaseOrigin:     origin,
						IdempotencyKey: r.Header.Get("X-Idempotency-Key"),
					})
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Gift Voucher emitido",
						fmt.Sprintf("Emitiste um Gift Voucher de %.2f MT (Série %s).", float64(req.AmountCents)/100, res.Voucher.SerialNumber),
						"DEBIT",
					)
					if recUID := lookupUserIDByPhone(r.Context(), req.RecipientPhone); recUID != "" && recUID != claims.UserID {
						topupSvc.CreateNotification(
							r.Context(),
							recUID,
							"Gift Voucher recebido",
							fmt.Sprintf("Recebeste um Gift Voucher de %.2f MT (Série %s).", float64(req.AmountCents)/100, res.Voucher.SerialNumber),
							"CREDIT",
						)
					}
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusCreated)
					_ = json.NewEncoder(w).Encode(res)
				})
				prot.With(authMid.RateLimit("vouchers_redeem", 20, time.Minute)).Post("/redeem", voucherHandler.RedeemHandler)
				prot.Post("/merge", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						Pins           []string `json:"pins"`
						CreditToWallet bool     `json:"credit_to_wallet"`
						RecipientPhone string   `json:"recipient_phone"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					res, err := voucherSvc.MergeVouchers(r.Context(), voucher.MergeVouchersParams{
						Pins:           req.Pins,
						TargetWalletID: claims.WalletID,
						CreditToWallet: req.CreditToWallet,
						RecipientPhone: req.RecipientPhone,
						IdempotencyKey: r.Header.Get("X-Idempotency-Key"),
					})
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"KeshPins combinados (Merge)",
						fmt.Sprintf("Combinaste %d KeshPins num total de %.2f MT.", len(req.Pins), float64(res.TotalAmountCents)/100),
						"CREDIT",
					)
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(res)
				})
				prot.With(auth.RequireRole("SUPER_ADMIN", "AGENT_POS", "MERCHANT_ADMIN")).Post("/cancel", voucherHandler.CancelHandler)
				prot.With(auth.RequireRole("SUPER_ADMIN")).Post("/{serial}/freeze", func(w http.ResponseWriter, r *http.Request) {
					serial := chi.URLParam(r, "serial")
					if err := voucherSvc.FreezeVoucher(r.Context(), serial, true); err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{"status": "FROZEN", "serial_number": serial})
				})
				prot.With(auth.RequireRole("SUPER_ADMIN")).Post("/{serial}/unfreeze", func(w http.ResponseWriter, r *http.Request) {
					serial := chi.URLParam(r, "serial")
					if err := voucherSvc.FreezeVoucher(r.Context(), serial, false); err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{"status": "ACTIVE", "serial_number": serial})
				})
				prot.With(auth.RequireRole("SUPER_ADMIN", "MERCHANT_ADMIN")).Post("/issue-locked", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						IssuerWalletID         string `json:"issuer_wallet_id"`
						AmountCents            int64  `json:"amount_cents"`
						LockedMerchantWalletID string `json:"locked_merchant_wallet_id"`
						AllowedCategory        string `json:"allowed_category"`
						RecipientPhone         string `json:"recipient_phone"`
						ExpiresInDays          int    `json:"expires_in_days"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					// P0 Fix: Prevenir IDOR — só SUPER_ADMIN pode especificar outra carteira emissora
					issuerWalletID := claims.WalletID
					if claims.Role == "SUPER_ADMIN" && req.IssuerWalletID != "" {
						issuerWalletID = req.IssuerWalletID
					}
					lockedMerchantWalletID := req.LockedMerchantWalletID
					if lockedMerchantWalletID == "" && claims.Role == "MERCHANT_ADMIN" {
						lockedMerchantWalletID = claims.WalletID
					}
					res, err := voucherSvc.IssueMerchantLockedVoucher(r.Context(), voucher.LockedVoucherParams{
						IssuerWalletID:         issuerWalletID,
						AmountCents:            req.AmountCents,
						LockedMerchantWalletID: lockedMerchantWalletID,
						AllowedCategory:        req.AllowedCategory,
						RecipientPhone:         req.RecipientPhone,
						ExpiresInDays:          req.ExpiresInDays,
						IdempotencyKey:         r.Header.Get("X-Idempotency-Key"),
					})
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusCreated)
					_ = json.NewEncoder(w).Encode(res)
				})
			})
		})

		// --- OPERAÇÕES DO AGENTE (MASTER → SUB-AGENTE FLOAT) ---
		v1.Route("/agent", func(ag chi.Router) {
			ag.Use(authMid.UserAuthMiddleware, auth.RequireRole("AGENT_POS", "SUPER_ADMIN"), requireApprovedAccount)

			ag.Post("/sub-agents/float-transfer", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					MasterWalletID     string `json:"master_wallet_id"`
					SubAgentIdentifier string `json:"sub_agent_identifier"`
					AmountCents        int64  `json:"amount_cents"`
					CommissionBps      int64  `json:"commission_bps"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				// P0 Fix: Prevenir IDOR — só SUPER_ADMIN pode especificar carteira mestre de outro agente
				masterWalletID := claims.WalletID
				if claims.Role == "SUPER_ADMIN" && req.MasterWalletID != "" {
					masterWalletID = req.MasterWalletID
				}
				if masterWalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira do agente mestre não encontrada")
					return
				}
				res, err := voucherSvc.TransferSubAgentFloat(r.Context(), masterWalletID, req.SubAgentIdentifier, req.AmountCents, req.CommissionBps, r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- CARTEIRA DO UTILIZADOR: CASH-IN / TOP-UP & EXTRATO ---
		v1.Route("/wallet", func(wal chi.Router) {
			wal.Use(authMid.UserAuthMiddleware)

			// Converter saldo da carteira em KeshPin do montante escolhido pelo utilizador
			wal.Post("/convert-to-pin", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira do utilizador não encontrada")
					return
				}
				var req struct {
					AmountCents    int64  `json:"amount_cents"`
					RecipientPhone string `json:"recipient_phone"`
					ExpiresInDays  int    `json:"expires_in_days"`
					IsPrivate      bool   `json:"is_private"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if req.AmountCents <= 0 {
					writeJSONError(w, http.StatusBadRequest, "o montante deve ser superior a zero")
					return
				}
				var userPhone string
				_ = db.Pool.QueryRow(r.Context(), "SELECT COALESCE(phone_number, '') FROM users WHERE id = $1", claims.UserID).Scan(&userPhone)
				recPhone := strings.TrimSpace(req.RecipientPhone)
				if recPhone == "" {
					recPhone = userPhone
				}
				res, err := voucherSvc.IssueVoucher(r.Context(), voucher.IssueVoucherParams{
					IssuerWalletID: claims.WalletID,
					AmountCents:    req.AmountCents,
					VoucherType:    "STANDARD_KESH",
					BuyerPhone:     userPhone,
					RecipientPhone: recPhone,
					ExpiresInDays:  req.ExpiresInDays,
					IsPrivate:      req.IsPrivate,
					IdempotencyKey: r.Header.Get("X-Idempotency-Key"),
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Saldo convertido em KeshPin",
					fmt.Sprintf("Converteste %.2f MT da carteira em KeshPin (Série %s).", float64(req.AmountCents)/100, res.SerialNumber),
					"DEBIT",
				)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(res)
			})

			// Depósito via KeshPin na Carteira Virtual
			wal.Post("/topup/voucher", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				var req struct {
					Pin string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := voucherSvc.DepositVoucherToWallet(r.Context(), req.Pin, claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Saldo creditado (KeshPin)",
					fmt.Sprintf("Depósito de %.2f MT do voucher %s creditado na tua carteira.", float64(res.AmountCents)/100, res.VoucherSerial),
					"TRANSACTION",
				)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Iniciar Depósito / Cash-In via M-Pesa, e-Mola, mKesh ou SIMOrede (com Idempotência)
			wal.Post("/topup/initiate", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório para depósitos")
					return
				}
				var req struct {
					Provider    string `json:"provider"`
					SourcePhone string `json:"source_phone"`
					AmountCents int64  `json:"amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				order, err := topupSvc.InitiateTopup(r.Context(), claims.WalletID, claims.UserID, req.Provider, req.SourcePhone, req.AmountCents, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(order)
			})

			// Confirmar Depósito PENDING (em dev ou por SUPER_ADMIN / callback verificado)
			wal.Post("/topup/{id}/confirm", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if !cfg.IsDevelopment() && claims.Role != "SUPER_ADMIN" {
					writeJSONError(w, http.StatusForbidden, "confirmação manual permitida apenas em desenvolvimento ou por SUPER_ADMIN")
					return
				}
				orderID := chi.URLParam(r, "id")
				var req struct {
					ExternalReference string `json:"external_reference"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				order, newBal, err := topupSvc.ConfirmTopup(r.Context(), orderID, req.ExternalReference)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				targetUserID := ""
				if order.UserID != nil && *order.UserID != "" {
					targetUserID = *order.UserID
				} else {
					targetUserID = lookupUserIDByWallet(r.Context(), order.WalletID)
				}
				if targetUserID == "" {
					targetUserID = claims.UserID
				}
				topupSvc.CreateNotification(
					r.Context(),
					targetUserID,
					"Depósito confirmado",
					fmt.Sprintf("Depósito de %.2f MT via %s confirmado e creditado na tua carteira.", float64(order.NetCreditedCents)/100, order.Provider),
					"TRANSACTION",
				)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"order":             order,
					"new_balance_cents": newBal,
				})
			})

			// Listar pedidos de depósito da carteira autenticada
			wal.Get("/topups", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListUserTopups(r.Context(), claims.WalletID, 30)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao listar pedidos de depósito")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			// Extrato paginado da carteira autenticada
			wal.Get("/transactions", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListWalletTransactions(r.Context(), claims.WalletID, 50, 0)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao carregar extrato da carteira")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			// Extrato detalhado e rastreável da carteira autenticada
			wal.Get("/transactions/detailed", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				limit := 50
				if q := r.URL.Query().Get("limit"); q != "" {
					if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 {
						limit = parsed
					}
				}
				list, err := topupSvc.ListDetailedTransactions(r.Context(), claims.WalletID, limit)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao carregar extrato detalhado da carteira")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			// 6 últimos destinatários PESSOAIS (CONSUMER) do histórico (exclui Agentes e Merchants)
			wal.Get("/recent-recipients", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada")
					return
				}
				list, err := topupSvc.GetRecentPersonalRecipients(r.Context(), claims.WalletID, 6)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			// Quota mensal de levantamentos gratuitos (N-11)
			wal.Get("/cashout/quota", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				quota, err := topupSvc.GetMonthlyCashoutQuota(r.Context(), claims.UserID, claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(quota)
			})

			// Timeline de rastreamento de uma transação específica (P0 Fix: ownership check)
			wal.Get("/transactions/{id}/tracking", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				txID := chi.URLParam(r, "id")
				if txID == "" {
					writeJSONError(w, http.StatusBadRequest, "identificador da transação é obrigatório")
					return
				}
				if claims.Role != "SUPER_ADMIN" && claims.Role != "AUDITOR" {
					var allowed bool
					_ = db.Pool.QueryRow(r.Context(), `
						SELECT EXISTS(
							SELECT 1 FROM ledger_transactions
							WHERE id::text = $1 AND (debit_wallet_id::text = $2 OR credit_wallet_id::text = $2)
						)
					`, txID, claims.WalletID).Scan(&allowed)
					if !allowed {
						httputil.WriteError(w, http.StatusForbidden, httputil.CodeForbidden, "não tem permissão para consultar esta transação")
						return
					}
				}
				events, err := topupSvc.GetTransactionTracking(r.Context(), txID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(events)
			})

			// Cash-Out (Levantamento da Carteira para Mobile Money B2C com taxa e IVA incluído)
			wal.Post("/cashout", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório para levantamentos")
					return
				}
				var req struct {
					Provider    string `json:"provider"`
					DestPhone   string `json:"dest_phone"`
					PhoneNumber string `json:"phone_number"`
					AmountCents int64  `json:"amount_cents"`
					Pin         string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				destPhone := strings.TrimSpace(req.DestPhone)
				if destPhone == "" {
					destPhone = strings.TrimSpace(req.PhoneNumber)
				}
				if req.Pin != "" || req.AmountCents > topup.MandatoryPinThresholdCents {
					if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", req.AmountCents, req.Pin); err != nil {
						writePinCheckError(w, err)
						return
					}
				}
				res, err := topupSvc.WalletCashOut(r.Context(), claims.WalletID, req.Provider, destPhone, req.AmountCents, idempKey)
				if err != nil {
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Levantamento não efetuado",
						fmt.Sprintf("O levantamento de %.2f MT via %s falhou: %s", float64(req.AmountCents)/100, req.Provider, err.Error()),
						"TRANSACTION",
					)
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Levantamento concluído",
					fmt.Sprintf("Levantamento de %.2f MT para %s (%s) efetuado com sucesso. Líquido: %.2f MT.", float64(res.GrossAmountCents)/100, res.DestPhone, res.Provider, float64(res.NetPayoutCents)/100),
					"TRANSACTION",
				)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- NOTIFICAÇÕES IN-APP DO UTILIZADOR ---
		v1.Route("/notifications", func(n chi.Router) {
			n.Use(authMid.UserAuthMiddleware)

			n.Get("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				limit := 30
				if q := r.URL.Query().Get("limit"); q != "" {
					if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 {
						limit = parsed
					}
				}
				category := r.URL.Query().Get("category")
				list, unread, err := topupSvc.ListUserNotificationsByCategory(r.Context(), claims.UserID, category, limit)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao listar notificações")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"items":        list,
					"unread_count": unread,
				})
			})

			n.Post("/{id}/read", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				notifID := chi.URLParam(r, "id")
				if err := topupSvc.MarkNotificationRead(r.Context(), claims.UserID, notifID); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{
					"status": "READ",
					"id":     notifID,
				})
			})

			n.Post("/read-all", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if err := topupSvc.MarkAllNotificationsRead(r.Context(), claims.UserID); err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{
					"status": "ALL_READ",
				})
			})
		})

		// --- VERIFICAÇÃO E UPGRADE DE CONTA ---
		v1.Route("/account", func(acc chi.Router) {
			acc.Use(authMid.UserAuthMiddleware)

			acc.Get("/status", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				status, err := topupSvc.GetAccountVerificationStatus(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(status)
			})

			// Verificação de Perfil KYC (BI + Data de Nascimento)
			acc.Post("/verify-kyc", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					BINumber  string `json:"bi_number"`
					BirthDate string `json:"birth_date"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				st, err := topupSvc.VerifyUserProfileKYC(r.Context(), claims.UserID, req.BINumber, req.BirthDate)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(st)
			})

			acc.Post("/upgrade-request", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					TargetAccountType string `json:"target_account_type"`
					BIOrNUIT          string `json:"bi_or_nuit"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				status, err := topupSvc.RequestAccountUpgrade(r.Context(), claims.UserID, req.TargetAccountType, req.BIOrNUIT)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(status)
			})

			acc.Get("/visibility", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				vis, err := topupSvc.GetVisibilitySetting(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]bool{"public_discoverable": vis})
			})

			acc.Put("/visibility", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					PublicDiscoverable bool `json:"public_discoverable"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				vis, err := topupSvc.UpdateVisibilitySetting(r.Context(), claims.UserID, req.PublicDiscoverable)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]bool{"public_discoverable": vis})
			})
		})

		// --- LINKS DE PAGAMENTO RÁPIDO (PAYMENT LINKS — TAMBÉM PARA CONSUMER KYC VERIFICADO ATÉ 5.000 MT) ---
		v1.Route("/payment-links", func(pl chi.Router) {
			pl.With(authMid.UserAuthMiddleware).Post("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira do comerciante não encontrada")
					return
				}
				var req struct {
					Title        string `json:"title"`
					Description  string `json:"description"`
					AmountCents  int64  `json:"amount_cents"`
					ExpiresHours int    `json:"expires_hours"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				link, err := topupSvc.CreatePaymentLink(r.Context(), claims.WalletID, req.Title, req.Description, req.AmountCents, req.ExpiresHours)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(link)
			})

			pl.Get("/{slug}", func(w http.ResponseWriter, r *http.Request) {
				slug := chi.URLParam(r, "slug")
				link, err := topupSvc.GetPaymentLink(r.Context(), slug)
				if err != nil {
					writeJSONError(w, http.StatusNotFound, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(link)
			})

			pl.With(authMid.UserAuthMiddleware).Post("/{slug}/pay", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira do pagador não encontrada")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				slug := chi.URLParam(r, "slug")
				link, newBal, err := topupSvc.PayPaymentLink(r.Context(), slug, claims.WalletID, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Payment Link pago",
					fmt.Sprintf("Pagaste %.2f MT para '%s'.", float64(link.AmountCents)/100, link.Title),
					"DEBIT",
				)
				if creatorUID := lookupUserIDByWallet(r.Context(), link.MerchantWalletID); creatorUID != "" && creatorUID != claims.UserID {
					topupSvc.CreateNotification(
						r.Context(),
						creatorUID,
						"Payment Link recebido",
						fmt.Sprintf("Recebeste %.2f MT pelo link '%s'.", float64(link.AmountCents)/100, link.Title),
						"CREDIT",
					)
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"payment_link":      link,
					"new_balance_cents": newBal,
				})
			})
		})

		// --- PAGAMENTO MINIMALISTA EM LOJA (QR / TOKEN 6 DÍGITOS) ---
		v1.Route("/store-pay", func(sp chi.Router) {
			sp.Use(authMid.UserAuthMiddleware)

			// Cliente gera token/QR a partir da Carteira ou de um KeshPin (com Split/troco automático)
			sp.Post("/create", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				var req struct {
					SourceType  string `json:"source_type"` // WALLET | VOUCHER
					Pin         string `json:"pin"`
					AmountCents int64  `json:"amount_cents"`
					Purpose     string `json:"purpose"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if req.AmountCents <= 0 {
					writeJSONError(w, http.StatusBadRequest, "o valor deve ser superior a zero")
					return
				}

				if req.SourceType == "VOUCHER" {
					// Resgatar / Dividir KeshPin contra SYSTEM_ESCROW e emitir token minimalista
					var escrowID string
					_ = db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowID)
					if escrowID == "" {
						writeJSONError(w, http.StatusInternalServerError, "carteira de custódia central não configurada")
						return
					}
					redeemRes, err := voucherSvc.RedeemVoucher(r.Context(), voucher.RedeemVoucherParams{
						MerchantWalletID:  escrowID,
						Pin:               req.Pin,
						AmountCents:       req.AmountCents,
						AllowSplitChange:  true,
						MerchantReference: req.Purpose,
						IdempotencyKey:    idempKey,
						FeeBps:            0,
					})
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					tok, err := topupSvc.CreateStorePaymentTokenFromVoucher(r.Context(), claims.WalletID, redeemRes.VoucherSerial, req.AmountCents, req.Purpose)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusCreated)
					_ = json.NewEncoder(w).Encode(map[string]interface{}{
						"token":          tok,
						"was_split":      redeemRes.WasSplit,
						"change_voucher": redeemRes.ChangeVoucher,
					})
					return
				}

				// Origem: Carteira Kesh do utilizador
				tok, err := topupSvc.CreateStorePaymentTokenFromWallet(r.Context(), claims.WalletID, req.AmountCents, req.Purpose, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"token":     tok,
					"was_split": false,
				})
			})

			// Consultar loja, agente ou vendedor informal pelo código Kesh/telefone (estilo $cashtag)
			sp.Get("/lookup/{code}", func(w http.ResponseWriter, r *http.Request) {
				code := chi.URLParam(r, "code")
				res, err := topupSvc.LookupSellerByCode(r.Context(), code)
				if err != nil {
					writeJSONError(w, http.StatusNotFound, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Pagar diretamente uma loja, agente ou vendedor informal pelo código Kesh/telefone
			sp.Post("/pay-code", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				var req struct {
					SellerCode  string `json:"seller_code"`
					AmountCents int64  `json:"amount_cents"`
					Purpose     string `json:"purpose"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := topupSvc.PayBySellerCode(r.Context(), claims.WalletID, req.SellerCode, req.Purpose, req.AmountCents, idempKey)
				if err != nil {
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Transação não efetuada",
						fmt.Sprintf("O pagamento para %s falhou: %s", req.SellerCode, err.Error()),
						"TRANSACTION",
					)
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Pagamento concluído",
					fmt.Sprintf("Pagaste %.2f MT a %s (%s).", float64(res.AmountCents)/100, res.RecipientName, res.Purpose),
					"TRANSACTION",
				)
				if recipUserID := lookupUserIDByPhoneOrIdent(r.Context(), res.RecipientPhone); recipUserID != "" {
					topupSvc.CreateNotification(
						r.Context(),
						recipUserID,
						"Recebeste um pagamento",
						fmt.Sprintf("Recebeste %.2f MT (%s).", float64(res.AmountCents)/100, res.Purpose),
						"TRANSACTION",
					)
				} else if recipUserID := lookupUserIDByPhoneOrIdent(r.Context(), req.SellerCode); recipUserID != "" {
					topupSvc.CreateNotification(
						r.Context(),
						recipUserID,
						"Recebeste um pagamento",
						fmt.Sprintf("Recebeste %.2f MT (%s).", float64(res.AmountCents)/100, res.Purpose),
						"TRANSACTION",
					)
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Consultar estado ao vivo do Token/QR (usado no polling da tela minimalista do cliente)
			sp.Get("/{code}", func(w http.ResponseWriter, r *http.Request) {
				code := chi.URLParam(r, "code")
				tok, err := topupSvc.GetStorePaymentToken(r.Context(), code)
				if err != nil {
					writeJSONError(w, http.StatusNotFound, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(tok)
			})

			// Cancelar e reembolsar Token/QR de pagamento em loja ainda pendente
			sp.Post("/{code}/cancel", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				code := chi.URLParam(r, "code")
				newBal, err := topupSvc.CancelAndRefundStoreToken(r.Context(), code, claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Token cancelado e reembolsado",
					fmt.Sprintf("O token de pagamento %s foi cancelado e o valor devolvido à tua carteira.", code),
					"TRANSACTION",
				)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"status":            "CANCELLED",
					"code":              code,
					"new_balance_cents": newBal,
				})
			})

			// Comerciante/Loja consome o Token/QR e recebe saldo imediato
			sp.With(auth.RequireRole("MERCHANT_ADMIN", "AGENT_POS", "SUPER_ADMIN")).Post("/consume", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				idempKey := r.Header.Get("X-Idempotency-Key")
				var req struct {
					TokenCode string `json:"token_code"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := topupSvc.ConsumeStorePaymentToken(r.Context(), req.TokenCode, claims.WalletID, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				if res.Token != nil {
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Recebeste valor na loja",
						fmt.Sprintf("Recebeste %.2f MT pelo token %s (%s).", float64(res.Token.NetCreditedCents)/100, res.Token.FormattedCode, res.Token.Purpose),
						"TRANSACTION",
					)
					if res.Token.PayerWalletID != nil && *res.Token.PayerWalletID != "" {
						if payerUserID := lookupUserIDByWallet(r.Context(), *res.Token.PayerWalletID); payerUserID != "" {
							topupSvc.CreateNotification(
								r.Context(),
								payerUserID,
								"Pagamento concluído",
								fmt.Sprintf("O teu pagamento de %.2f MT em %s foi concluído (Token %s).", float64(res.Token.AmountCents)/100, res.Token.MerchantName, res.Token.FormattedCode),
								"TRANSACTION",
							)
						}
					}
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			// Pagamentos recebidos recentemente pela loja
			sp.With(auth.RequireRole("MERCHANT_ADMIN", "AGENT_POS", "SUPER_ADMIN")).Get("/recent", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListRecentMerchantTokens(r.Context(), claims.WalletID, 20)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao listar recebimentos")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})
		})

		// --- REVENDEDOR / MERCHANT: RECARREGAR CLIENTES, OUTROS AGENTES E LOJAS ---
		v1.Route("/merchant", func(mer chi.Router) {
			mer.Use(authMid.UserAuthMiddleware, auth.RequireRole("MERCHANT_ADMIN", "AGENT_POS", "SUPER_ADMIN"), requireApprovedAccount)
			mer.Post("/topup", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				idempKey := r.Header.Get("X-Idempotency-Key")
				var req struct {
					RecipientIdentifier string `json:"recipient_identifier"`
					AmountCents         int64  `json:"amount_cents"`
					Purpose             string `json:"purpose"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := topupSvc.MerchantDirectTopup(r.Context(), claims.WalletID, req.RecipientIdentifier, req.Purpose, req.AmountCents, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					"Recarga enviada",
					fmt.Sprintf("Recarregaste %.2f MT para %s (%s).", float64(res.AmountCents)/100, res.RecipientName, res.Purpose),
					"TRANSACTION",
				)
				if recipUserID := lookupUserIDByPhoneOrIdent(r.Context(), res.RecipientPhone); recipUserID != "" {
					topupSvc.CreateNotification(
						r.Context(),
						recipUserID,
						"Conta recarregada",
						fmt.Sprintf("Recebeste uma recarga de %.2f MT (%s).", float64(res.AmountCents)/100, res.Purpose),
						"TRANSACTION",
					)
				} else if recipUserID := lookupUserIDByPhoneOrIdent(r.Context(), req.RecipientIdentifier); recipUserID != "" {
					topupSvc.CreateNotification(
						r.Context(),
						recipUserID,
						"Conta recarregada",
						fmt.Sprintf("Recebeste uma recarga de %.2f MT (%s).", float64(res.AmountCents)/100, res.Purpose),
						"TRANSACTION",
					)
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- HANDSHAKE TRANSFER (TRANSFERÊNCIA ATÓMICA COM RASTREAMENTO) ---
		v1.Route("/handshake", func(hs chi.Router) {
			hs.Use(authMid.UserAuthMiddleware)

			hs.Post("/transfer", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				var req struct {
					ReceiverIdentifier  string `json:"receiver_identifier"`
					RecipientIdentifier string `json:"recipient_identifier"`
					Purpose             string `json:"purpose"`
					Channel             string `json:"channel"`
					AmountCents         int64  `json:"amount_cents"`
					Pin                 string `json:"pin"`
					IsPrivate           bool   `json:"is_private"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				targetIdent := strings.TrimSpace(req.ReceiverIdentifier)
				if targetIdent == "" {
					targetIdent = strings.TrimSpace(req.RecipientIdentifier)
				}
				if resolvedIdent, qrErr := topupSvc.ResolveQRTokenIfDynamic(r.Context(), db.Redis, targetIdent); qrErr == nil && resolvedIdent != "" {
					targetIdent = resolvedIdent
				} else if qrErr != nil {
					writeJSONError(w, http.StatusBadRequest, qrErr.Error())
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", req.AmountCents, req.Pin); err != nil {
					writePinCheckError(w, err)
					return
				}
				res, err := topupSvc.ExecuteHandshakeTransferWithPrivacy(
					r.Context(),
					claims.UserID,
					claims.WalletID,
					targetIdent,
					req.Purpose,
					req.Channel,
					idempKey,
					req.AmountCents,
					req.IsPrivate,
				)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- PAGAMENTOS POR PROXIMIDADE (KESH NEARBY / RADAR) ---
		v1.Route("/proximity", func(px chi.Router) {
			px.Use(authMid.UserAuthMiddleware)

			px.Post("/receive", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				var req struct {
					Purpose     string `json:"purpose"`
					AmountCents int64  `json:"amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				var displayName string
				_ = db.Pool.QueryRow(r.Context(), "SELECT full_name FROM users WHERE id = $1", claims.UserID).Scan(&displayName)
				session, err := topupSvc.StartProximityReceive(r.Context(), claims.UserID, claims.WalletID, displayName, claims.Role, req.Purpose, req.AmountCents)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(session)
			})

			px.Get("/receivers", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListActiveProximityReceivers(r.Context(), claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			// --- SMART NFC 1:1 ANTI-COLISÃO (C2C, C2B, B2C, B2B + Cartão Virtual) ---
			px.Post("/tap-ready", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				var req struct {
					AutoEnable bool `json:"auto_enable"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				var displayName string
				_ = db.Pool.QueryRow(r.Context(), "SELECT COALESCE(full_name, '') FROM users WHERE id = $1", claims.UserID).Scan(&displayName)
				session, err := topupSvc.StartProximityTapReady(r.Context(), claims.UserID, claims.WalletID, displayName, claims.Role, req.AutoEnable)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(session)
			})

			px.With(requireApprovedAccount).Post("/charge", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				var req struct {
					AmountCents int64  `json:"amount_cents"`
					Purpose     string `json:"purpose"`
					TargetCode  string `json:"target_code"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				var establishment, operator string
				_ = db.Pool.QueryRow(r.Context(), `
					SELECT COALESCE(w.owner_name, ''), COALESCE(u.full_name, '')
					FROM wallets w
					LEFT JOIN users u ON u.id = $2::UUID
					WHERE w.id = $1::UUID
				`, claims.WalletID, claims.UserID).Scan(&establishment, &operator)
				session, err := topupSvc.StartProximityCharge(r.Context(), claims.UserID, claims.WalletID, establishment, operator, claims.Role, req.Purpose, req.TargetCode, req.AmountCents)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(session)
			})

			px.Post("/claim", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				var req struct {
					Code string `json:"code"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				ps, err := topupSvc.ClaimProximitySessionByCode(r.Context(), claims.UserID, claims.WalletID, req.Code)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(ps)
			})

			px.Post("/cancel-all", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				_ = topupSvc.CancelAllUserWaitingProximitySessions(r.Context(), claims.UserID)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{"status": "CANCELLED"})
			})

			px.Get("/charges", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if hb := strings.TrimSpace(r.URL.Query().Get("hb_session")); hb != "" {
					topupSvc.TouchProximityHeartbeat(r.Context(), claims.UserID, hb)
				}
				list, err := topupSvc.ListPendingProximityCharges(r.Context(), claims.UserID, claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			px.Post("/charges/{id}/accept", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				var req struct {
					Pin string `json:"pin"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				pin := strings.TrimSpace(req.Pin)
				if pin == "" {
					writeJSONError(w, http.StatusBadRequest, "PIN de segurança obrigatório para confirmar o pagamento")
					return
				}
				sessionID := chi.URLParam(r, "id")
				charge, err := topupSvc.GetProximitySessionStatus(r.Context(), sessionID)
				if err != nil || charge.Mode != "CHARGE" {
					writeJSONError(w, http.StatusNotFound, "cobrança não encontrada")
					return
				}
				pinSettings, _ := topupSvc.GetTxPinSettings(r.Context(), claims.UserID)
				if pinSettings != nil && !pinSettings.HasTxPin && !pinSettings.HasSendPin && !pinSettings.HasCardPin && !pinSettings.HasUSSDPin {
					writeJSONError(w, http.StatusForbidden, "Configure primeiro o seu PIN de segurança de 4 dígitos no botão Segurança")
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NFC", charge.AmountCents, pin); err != nil {
					writePinCheckError(w, err)
					return
				}
				okPin, pinErr := topupSvc.VerifyTxPin(r.Context(), claims.UserID, "SEND", pin)
				if pinErr != nil {
					writeJSONError(w, http.StatusForbidden, pinErr.Error())
					return
				}
				if !okPin {
					writeJSONError(w, http.StatusForbidden, "PIN de segurança inválido")
					return
				}
				res, err := topupSvc.AcceptProximityCharge(r.Context(), claims.UserID, claims.WalletID, sessionID, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			px.Post("/charges/{id}/reject", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if err := topupSvc.RejectProximityCharge(r.Context(), claims.UserID, chi.URLParam(r, "id")); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{"status": "REJECTED"})
			})

			px.Get("/receive/active", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				session, err := topupSvc.GetActiveProximityReceiveSession(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]any{"session": session})
			})

			px.Get("/sessions/{id}", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				sessionID := chi.URLParam(r, "id")
				if r.URL.Query().Get("hb") == "1" {
					topupSvc.TouchProximityHeartbeat(r.Context(), claims.UserID, sessionID)
				}
				session, err := topupSvc.GetProximitySessionStatus(r.Context(), sessionID)
				if err != nil {
					writeJSONError(w, http.StatusNotFound, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(session)
			})

			px.Post("/sessions/{id}/cancel", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				sessionID := chi.URLParam(r, "id")
				if err := topupSvc.CancelProximitySession(r.Context(), claims.UserID, sessionID); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{"status": "CANCELLED"})
			})

			px.Post("/send-offer", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				var req struct {
					Purpose     string `json:"purpose"`
					AmountCents int64  `json:"amount_cents"`
					Pin         string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NFC", req.AmountCents, req.Pin); err != nil {
					writePinCheckError(w, err)
					return
				}
				var displayName string
				_ = db.Pool.QueryRow(r.Context(), "SELECT full_name FROM users WHERE id = $1", claims.UserID).Scan(&displayName)
				session, err := topupSvc.StartProximitySend(r.Context(), claims.UserID, claims.WalletID, displayName, claims.Role, req.Purpose, req.AmountCents)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(session)
			})

			px.Get("/senders", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListActiveProximitySenders(r.Context(), claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			px.Post("/accept-send", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				var req struct {
					SendSessionID string `json:"send_session_id"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := topupSvc.AcceptProximitySend(r.Context(), claims.UserID, claims.WalletID, req.SendSessionID, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			px.Post("/send", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if claims.WalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira não encontrada para esta conta")
					return
				}
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				var req struct {
					ReceiverSessionID string `json:"receiver_session_id"`
					Purpose           string `json:"purpose"`
					AmountCents       int64  `json:"amount_cents"`
					Pin               string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NFC", req.AmountCents, req.Pin); err != nil {
					writePinCheckError(w, err)
					return
				}
				res, err := topupSvc.SendProximityPayment(r.Context(), claims.UserID, claims.WalletID, req.ReceiverSessionID, req.Purpose, idempKey, req.AmountCents)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- CARTÃO VIRTUAL EXCLUSIVO KESHVOUCHER & APROVAÇÃO IN-APP (ESTILO CAPITEC) ---
		v1.Route("/card", func(vc chi.Router) {
			vc.Use(authMid.UserAuthMiddleware)

			vc.Get("/me", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				card, err := topupSvc.GetUserVirtualCard(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				kycComplete, missingFields, _ := topupSvc.CheckCardKYCEligibility(r.Context(), claims.UserID)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"has_card":           card != nil,
					"card":               card,
					"kyc_complete":       kycComplete,
					"missing_kyc_fields": missingFields,
				})
			})

			vc.Post("/request", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var fullName string
				_ = db.Pool.QueryRow(r.Context(), "SELECT full_name FROM users WHERE id = $1", claims.UserID).Scan(&fullName)
				card, err := topupSvc.RequestVirtualCard(r.Context(), claims.UserID, claims.WalletID, fullName)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(card)
			})

			vc.Post("/toggle-freeze", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				card, err := topupSvc.ToggleVirtualCardFreeze(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(card)
			})

			vc.Get("/approvals/pending", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListPendingApprovalsForWallet(r.Context(), claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao consultar pedidos pendentes")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			vc.Get("/nearby-nfc", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListNearbyNFCCards(r.Context(), claims.WalletID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			vc.Post("/approvals/{id}/decide", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				reqID := chi.URLParam(r, "id")
				var req struct {
					Decision string `json:"decision"` // APPROVED | DECLINED
					Pin      string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if req.Decision == "APPROVED" {
					if strings.TrimSpace(req.Pin) == "" {
						writeJSONError(w, http.StatusBadRequest, "PIN de 4 dígitos obrigatório para aprovar pagamento com cartão virtual")
						return
					}
					valid, err := topupSvc.VerifyTxPin(r.Context(), claims.UserID, "CARD", req.Pin)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					if !valid {
						writeJSONError(w, http.StatusUnauthorized, "PIN de cartão inválido")
						return
					}
				}
				updated, newBal, err := topupSvc.DecideCardPaymentRequest(r.Context(), reqID, claims.WalletID, req.Decision)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				merchantUserID := lookupUserIDByWallet(r.Context(), updated.MerchantWalletID)
				if updated.Status == "APPROVED" {
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Pagamento Kesh Card aprovado",
						fmt.Sprintf("Aprovaste %.2f MT para %s (%s).", float64(updated.AmountCents)/100, updated.MerchantName, updated.Purpose),
						"CARD_APPROVAL",
					)
					if merchantUserID != "" {
						topupSvc.CreateNotification(
							r.Context(),
							merchantUserID,
							"Pagamento Kesh Card recebido",
							fmt.Sprintf("O cliente aprovou o pagamento de %.2f MT (%s).", float64(updated.AmountCents)/100, updated.Purpose),
							"CARD_APPROVAL",
						)
					}
				} else {
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Pagamento Kesh Card recusado",
						fmt.Sprintf("Recusaste o pedido de %.2f MT de %s (%s).", float64(updated.AmountCents)/100, updated.MerchantName, updated.Purpose),
						"CARD_APPROVAL",
					)
					if merchantUserID != "" {
						topupSvc.CreateNotification(
							r.Context(),
							merchantUserID,
							"Pagamento Kesh Card recusado",
							fmt.Sprintf("O cliente recusou o pedido de %.2f MT (%s).", float64(updated.AmountCents)/100, updated.Purpose),
							"CARD_APPROVAL",
						)
					}
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"request":           updated,
					"new_balance_cents": newBal,
				})
			})

			// Disponível para todos os perfis autenticados (B2B, B2C, C2B, C2C via Cartão/NFC)
			vc.Post("/request-payment", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					CardIdentifier string `json:"card_identifier"`
					AmountCents    int64  `json:"amount_cents"`
					Purpose        string `json:"purpose"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				var mName string
				_ = db.Pool.QueryRow(r.Context(), "SELECT owner_name FROM wallets WHERE id = $1", claims.WalletID).Scan(&mName)
				created, err := topupSvc.CreateCardPaymentRequest(r.Context(), claims.WalletID, mName, req.CardIdentifier, req.Purpose, req.AmountCents)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				var payerUserID string
				_ = db.Pool.QueryRow(r.Context(), "SELECT COALESCE(user_id::text, '') FROM wallets WHERE id = $1", created.PayerWalletID).Scan(&payerUserID)
				if payerUserID != "" {
					topupSvc.CreateNotification(r.Context(), payerUserID, "Pedido de Pagamento Kesh Card", fmt.Sprintf("%s solicitou %.2f MT (%s)", mName, float64(req.AmountCents)/100, req.Purpose), "CARD_APPROVAL")
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(created)
			})

			vc.Get("/requests/merchant", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListMerchantCardRequests(r.Context(), claims.WalletID, 20)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao listar pedidos da loja")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})
		})

		// --- SEGURANÇA: PINs DE TRANSAÇÃO & NFC TAP ---
		v1.Route("/security/tx-pin", func(tp chi.Router) {
			tp.Use(authMid.UserAuthMiddleware)

			tp.Get("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				settings, err := topupSvc.GetTxPinSettings(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(settings)
			})

			tp.Post("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					PinType         string `json:"pin_type"`
					Pin             string `json:"pin"`
					NFCTapEnabled   *bool  `json:"nfc_tap_enabled"`
					RequirePinOnTap *bool  `json:"require_pin_on_tap"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				settings, err := topupSvc.SaveTxPinSettings(r.Context(), claims.UserID, req.PinType, req.Pin, req.NFCTapEnabled, req.RequirePinOnTap)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(settings)
			})

			tp.Put("/limits", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req topup.TxPinLimitsUpdate
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				settings, err := topupSvc.UpdateTxPinLimitsAndPrefs(r.Context(), claims.UserID, req)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(settings)
			})

			tp.With(authMid.RateLimit("tx_pin_verify", 10, time.Minute)).Post("/verify", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					PinType string `json:"pin_type"`
					Pin     string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				valid, err := topupSvc.VerifyTxPin(r.Context(), claims.UserID, req.PinType, req.Pin)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				if !valid {
					writeJSONError(w, http.StatusUnauthorized, "PIN inválido")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]bool{"valid": true})
			})
		})

		// --- TAXAS DE OPERADORAS (B2C & C2B: M-PESA, E-MOLA, TMCEL, SIMOREDE) ---
		v1.Route("/fees", func(f chi.Router) {
			f.Get("/", func(w http.ResponseWriter, r *http.Request) {
				list, err := feeSvc.GetFees(r.Context())
				if err != nil {
					http.Error(w, `{"error":"Erro ao listar taxas"}`, http.StatusInternalServerError)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			f.With(authMid.UserAuthMiddleware, auth.RequireRole("SUPER_ADMIN")).Put("/{provider}", func(w http.ResponseWriter, r *http.Request) {
				provider := chi.URLParam(r, "provider")
				var req struct {
					FeeBps        *int64 `json:"fee_bps"`
					FeePercentage string `json:"fee_percentage"`
					FixedFeeCents int64  `json:"fixed_fee_cents"`
					IsActive      bool   `json:"is_active"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				var bps int64 = 300
				if req.FeeBps != nil {
					bps = *req.FeeBps
				} else if req.FeePercentage != "" {
					var whole, frac int64
					_, _ = fmt.Sscanf(req.FeePercentage, "%d.%d", &whole, &frac)
					bps = whole*100 + frac
				}
				if err := feeSvc.UpdateFeeBps(r.Context(), provider, bps, req.FixedFeeCents, req.IsActive); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Erro ao atualizar taxa: "+err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"status":   "success",
					"message":  "Taxa atualizada com sucesso para " + provider,
					"provider": provider,
					"fee_bps":  bps,
				})
			})

			f.Post("/calculate", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Provider         string `json:"provider"`
					GrossAmountCents int64  `json:"gross_amount_cents"`
					AmountCents      int64  `json:"amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				amt := req.GrossAmountCents
				if amt <= 0 {
					amt = req.AmountCents
				}
				calc, err := feeSvc.CalculateFee(r.Context(), req.Provider, amt)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao calcular taxa")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(calc)
			})
		})

		// --- N-10: QR DINÂMICO 120s ---
		v1.With(authMid.UserAuthMiddleware).Get("/users/me/payment-qr", func(w http.ResponseWriter, r *http.Request) {
			claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
			qr, err := topupSvc.GenerateDynamicPaymentQR(r.Context(), db.Redis, claims.UserID)
			if err != nil {
				writeJSONError(w, http.StatusInternalServerError, err.Error())
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(qr)
		})

		v1.With(authMid.UserAuthMiddleware).Get("/users/resolve-qr", func(w http.ResponseWriter, r *http.Request) {
			tok := strings.TrimSpace(r.URL.Query().Get("token"))
			if tok == "" {
				writeJSONError(w, http.StatusBadRequest, "token obrigatório")
				return
			}
			resolved, err := topupSvc.ResolveDynamicPaymentQR(r.Context(), db.Redis, tok)
			if err != nil {
				writeJSONError(w, http.StatusBadRequest, err.Error())
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(resolved)
		})

		// --- N-04: CONTACTOS & FAVORITOS ---
		v1.Route("/contacts", func(ct chi.Router) {
			ct.Use(authMid.UserAuthMiddleware)

			ct.Get("/suggest", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				q := r.URL.Query().Get("q")
				list, err := topupSvc.SuggestRecipients(r.Context(), claims.UserID, claims.WalletID, q)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			ct.Get("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListContacts(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			ct.Post("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Identifier  string `json:"identifier"`
					DisplayName string `json:"display_name"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				item, err := topupSvc.AddContact(r.Context(), claims.UserID, req.Identifier, req.DisplayName)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(item)
			})

			ct.Post("/{id}/favorite", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				item, err := topupSvc.ToggleContactFavorite(r.Context(), claims.UserID, chi.URLParam(r, "id"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(item)
			})

			ct.Delete("/{id}", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				if err := topupSvc.DeleteContact(r.Context(), claims.UserID, chi.URLParam(r, "id")); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{"status": "DELETED"})
			})
		})

		// --- N-02: CARTEIRAS DE GRUPO ---
		v1.Route("/groups", func(gp chi.Router) {
			gp.Use(authMid.UserAuthMiddleware)

			gp.Get("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListUserGroups(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			gp.Post("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Name         string `json:"name"`
					GroupType    string `json:"group_type"`
					WithdrawRule string `json:"withdraw_rule"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				grp, err := topupSvc.CreateWalletGroup(r.Context(), claims.UserID, req.Name, req.GroupType, req.WithdrawRule)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(grp)
			})

			gp.Post("/join", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					InviteCode string `json:"invite_code"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				grp, err := topupSvc.JoinGroupByInvite(r.Context(), claims.UserID, req.InviteCode)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(grp)
			})

			gp.Get("/{id}", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				grp, err := topupSvc.GetGroupDetail(r.Context(), claims.UserID, chi.URLParam(r, "id"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(grp)
			})

			gp.Post("/{id}/deposit", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				groupID := chi.URLParam(r, "id")
				var req struct {
					AmountCents     int64  `json:"amount_cents"`
					Purpose         string `json:"purpose"`
					Pin             string `json:"pin"`
					ForMemberUserID string `json:"for_member_user_id"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if strings.TrimSpace(req.Pin) == "" {
					writeJSONError(w, http.StatusBadRequest, "PIN de segurança de 4 dígitos obrigatório para depositar no grupo")
					return
				}
				okPin, pinErr := topupSvc.VerifyTxPin(r.Context(), claims.UserID, "SEND", strings.TrimSpace(req.Pin))
				if pinErr != nil {
					writeJSONError(w, http.StatusForbidden, pinErr.Error())
					return
				}
				if !okPin {
					writeJSONError(w, http.StatusForbidden, "PIN de segurança inválido")
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", req.AmountCents, req.Pin); err != nil {
					writePinCheckError(w, err)
					return
				}

				purpose := strings.TrimSpace(req.Purpose)
				forMemberID := strings.TrimSpace(req.ForMemberUserID)
				var forMemberName string
				if forMemberID != "" && forMemberID != claims.UserID {
					if err := db.Pool.QueryRow(r.Context(), `
						SELECT COALESCE(NULLIF(u.full_name, ''), u.phone_number, 'Membro')
						FROM wallet_group_members gm
						JOIN users u ON u.id = gm.user_id
						WHERE gm.group_id = $1 AND gm.user_id = $2
					`, groupID, forMemberID).Scan(&forMemberName); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Membro beneficiário não encontrado neste grupo")
						return
					}
					if purpose == "" {
						purpose = fmt.Sprintf("Contribuição para %s", forMemberName)
					} else {
						purpose = fmt.Sprintf("Contribuição para %s: %s", forMemberName, purpose)
					}
				}

				res, err := topupSvc.DepositToGroup(r.Context(), claims.UserID, claims.WalletID, groupID, req.AmountCents, purpose, r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				if forMemberID != "" && forMemberID != claims.UserID {
					topupSvc.CreateNotification(
						r.Context(),
						forMemberID,
						"Contribuição recebida no grupo",
						fmt.Sprintf("Um membro contribuiu %d,%02d MT em seu nome (%s).", req.AmountCents/100, req.AmountCents%100, purpose),
						"GROUP",
					)
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			gp.Post("/{id}/deposit-voucher", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				groupID := chi.URLParam(r, "id")
				var req struct {
					KeshPin         string `json:"kesh_pin"`
					AmountCents     int64  `json:"amount_cents"`
					Purpose         string `json:"purpose"`
					ForMemberUserID string `json:"for_member_user_id"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if strings.TrimSpace(req.KeshPin) == "" {
					writeJSONError(w, http.StatusBadRequest, "Informe o KeshPin de 16 dígitos")
					return
				}
				if req.AmountCents <= 0 {
					writeJSONError(w, http.StatusBadRequest, "Valor a depositar deve ser maior que zero")
					return
				}

				var groupWalletID, groupName, ownerUserID string
				if err := db.Pool.QueryRow(r.Context(), `
					SELECT g.wallet_id::TEXT, g.name, g.creator_user_id::TEXT
					FROM wallet_groups g
					JOIN wallet_group_members gm ON gm.group_id = g.id AND gm.user_id = $2::UUID
					WHERE g.id = $1::UUID
				`, groupID, claims.UserID).Scan(&groupWalletID, &groupName, &ownerUserID); err != nil {
					writeJSONError(w, http.StatusForbidden, "Grupo não encontrado ou sem permissão")
					return
				}

				forMemberID := strings.TrimSpace(req.ForMemberUserID)
				var forMemberName string
				if forMemberID != "" && forMemberID != claims.UserID {
					if err := db.Pool.QueryRow(r.Context(), `
						SELECT COALESCE(NULLIF(u.full_name, ''), u.phone_number, 'Membro')
						FROM wallet_group_members gm
						JOIN users u ON u.id = gm.user_id
						WHERE gm.group_id = $1::UUID AND gm.user_id = $2::UUID
					`, groupID, forMemberID).Scan(&forMemberName); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Membro beneficiário não encontrado neste grupo")
						return
					}
				}

				var callerPhone string
				_ = db.Pool.QueryRow(r.Context(), `SELECT COALESCE(phone_number, '') FROM users WHERE id = $1`, claims.UserID).Scan(&callerPhone)

				ref := "GRP_" + groupID
				if len(groupID) > 8 {
					ref = "GRP_" + groupID[:8]
				}

				redeemRes, err := voucherSvc.RedeemVoucher(r.Context(), voucher.RedeemVoucherParams{
					MerchantWalletID:  groupWalletID,
					Pin:               strings.TrimSpace(req.KeshPin),
					AmountCents:       req.AmountCents,
					AllowSplitChange:  true,
					CustomerPhone:     callerPhone,
					MerchantReference: ref,
					IdempotencyKey:    r.Header.Get("X-Idempotency-Key"),
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}

				var newGroupBalance int64
				_ = db.Pool.QueryRow(r.Context(), `SELECT balance_cents FROM wallets WHERE id = $1`, groupWalletID).Scan(&newGroupBalance)

				amtFormatted := fmt.Sprintf("%d,%02d MT", req.AmountCents/100, req.AmountCents%100)
				topupSvc.CreateNotification(
					r.Context(),
					claims.UserID,
					fmt.Sprintf("Depósito KeshPin em %s", groupName),
					fmt.Sprintf("Depositou %s no grupo %s usando KeshPin.", amtFormatted, groupName),
					"GROUP",
				)
				if ownerUserID != "" && ownerUserID != claims.UserID {
					topupSvc.CreateNotification(
						r.Context(),
						ownerUserID,
						fmt.Sprintf("Depósito KeshPin em %s", groupName),
						fmt.Sprintf("Um membro depositou %s no grupo %s via KeshPin.", amtFormatted, groupName),
						"GROUP",
					)
				}
				if forMemberID != "" && forMemberID != claims.UserID {
					topupSvc.CreateNotification(
						r.Context(),
						forMemberID,
						fmt.Sprintf("Contribuição KeshPin em %s", groupName),
						fmt.Sprintf("Um membro contribuiu %s em seu nome no grupo %s.", amtFormatted, groupName),
						"GROUP",
					)
				}

				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]any{
					"status":                  "SUCCESS",
					"transaction_id":          redeemRes.TransactionID,
					"debited_cents":           redeemRes.AmountRedeemedCents,
					"net_credited_cents":      redeemRes.NetCreditedCents,
					"new_group_balance_cents": newGroupBalance,
					"original_voucher_serial": redeemRes.VoucherSerial,
					"was_split":               redeemRes.WasSplit,
					"change_voucher":          redeemRes.ChangeVoucher,
					"for_member_name":         forMemberName,
				})
			})

			gp.Post("/{id}/withdraw", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					AmountCents int64  `json:"amount_cents"`
					Purpose     string `json:"purpose"`
					Pin         string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", req.AmountCents, req.Pin); err != nil {
					writePinCheckError(w, err)
					return
				}
				res, err := topupSvc.WithdrawOrRequestFromGroup(r.Context(), claims.UserID, claims.WalletID, chi.URLParam(r, "id"), req.AmountCents, req.Purpose, r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			gp.Post("/requests/{reqId}/decide", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Decision string `json:"decision"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := topupSvc.DecideGroupWithdrawRequest(r.Context(), claims.UserID, chi.URLParam(r, "reqId"), req.Decision, r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- N-03: ESCROW P2P ---
		v1.Route("/escrows", func(es chi.Router) {
			es.Use(authMid.UserAuthMiddleware)

			es.Get("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				list, err := topupSvc.ListUserEscrows(r.Context(), claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			es.Post("/", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					SellerIdentifier string `json:"seller_identifier"`
					Title            string `json:"title"`
					Conditions       string `json:"conditions"`
					AmountCents      int64  `json:"amount_cents"`
					Pin              string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", req.AmountCents, req.Pin); err != nil {
					writePinCheckError(w, err)
					return
				}
				order, err := topupSvc.CreateAndFundEscrow(r.Context(), claims.UserID, claims.WalletID, req.SellerIdentifier, req.Title, req.Conditions, req.AmountCents, r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(order)
			})

			es.Post("/{id}/release", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Pin string `json:"pin"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				if req.Pin != "" {
					if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", 100, req.Pin); err != nil {
						writePinCheckError(w, err)
						return
					}
				}
				order, err := topupSvc.ReleaseEscrow(r.Context(), claims.UserID, chi.URLParam(r, "id"), r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(order)
			})

			es.Post("/{id}/dispute", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Reason string `json:"reason"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				order, err := topupSvc.DisputeEscrow(r.Context(), claims.UserID, chi.URLParam(r, "id"), req.Reason)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(order)
			})

			es.Post("/{id}/refund", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				order, err := topupSvc.RefundEscrow(r.Context(), claims.UserID, claims.Role == "SUPER_ADMIN", chi.URLParam(r, "id"), r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(order)
			})
		})

		// --- N-05: PAY BILL EM MODO DEMO (CREDELEC, FIPAG, DSTV, RECARGAS) ---
		v1.Route("/bills", func(bl chi.Router) {
			bl.Get("/providers", func(w http.ResponseWriter, r *http.Request) {
				list, err := topupSvc.ListBillProviders(r.Context())
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			bl.Group(func(bp chi.Router) {
				bp.Use(authMid.UserAuthMiddleware)

				bp.Post("/lookup", func(w http.ResponseWriter, r *http.Request) {
					var req struct {
						ProviderCode  string `json:"provider_code"`
						AccountNumber string `json:"account_number"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					info, err := topupSvc.LookupBillAccountDemo(r.Context(), req.ProviderCode, req.AccountNumber)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(info)
				})

				bp.Post("/pay", func(w http.ResponseWriter, r *http.Request) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					var req struct {
						ProviderCode  string `json:"provider_code"`
						AccountNumber string `json:"account_number"`
						AmountCents   int64  `json:"amount_cents"`
						Pin           string `json:"pin"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					if err := topupSvc.EnforceOperationPinAndLimit(r.Context(), db.Redis, claims.UserID, "NORMAL", req.AmountCents, req.Pin); err != nil {
						writePinCheckError(w, err)
						return
					}
					receipt, err := topupSvc.PayBillDemo(r.Context(), claims.UserID, claims.WalletID, req.ProviderCode, req.AccountNumber, req.AmountCents, r.Header.Get("X-Idempotency-Key"))
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(receipt)
				})
			})
		})

		// --- TERMINAL POS DO AGENTE ---
		v1.Route("/pos", func(pos chi.Router) {
			pos.With(authMid.UserAuthMiddleware, auth.RequireRole("AGENT_POS", "SUPER_ADMIN")).Get("/float", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var balance int64
				var ownerName string
				_ = db.Pool.QueryRow(r.Context(), "SELECT balance_cents, owner_name FROM wallets WHERE id = $1", claims.WalletID).Scan(&balance, &ownerName)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"agent_name":    ownerName,
					"balance_cents": balance,
					"currency":      "MZN",
				})
			})

			pos.Group(func(prot chi.Router) {
				prot.Use(authMid.UserAuthMiddleware, auth.RequireRole("AGENT_POS", "SUPER_ADMIN"))

				resolveAgentWallet := func(r *http.Request) (string, error) {
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					if claims.WalletID != "" {
						return claims.WalletID, nil
					}
					var agentWalletID string
					err := db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type='AGENT' LIMIT 1").Scan(&agentWalletID)
					if err != nil || agentWalletID == "" {
						return "", fmt.Errorf("carteira de agente não encontrada")
					}
					return agentWalletID, nil
				}

				prot.Post("/issue", func(w http.ResponseWriter, r *http.Request) {
					var req struct {
						AmountCents    int64  `json:"amount_cents"`
						BuyerPhone     string `json:"buyer_phone"`
						RecipientPhone string `json:"recipient_phone"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					agentWalletID, err := resolveAgentWallet(r)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}

					res, err := voucherSvc.IssueVoucher(r.Context(), voucher.IssueVoucherParams{
						IssuerWalletID: agentWalletID,
						AmountCents:    req.AmountCents,
						VoucherType:    "STANDARD_KESH",
						BuyerPhone:     req.BuyerPhone,
						RecipientPhone: req.RecipientPhone,
					})
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"KeshPin emitido no POS",
						fmt.Sprintf("Emitiste um KeshPin de %.2f MT (Série %s).", float64(req.AmountCents)/100, res.SerialNumber),
						"DEBIT",
					)
					targetPhone := req.RecipientPhone
					if targetPhone == "" {
						targetPhone = req.BuyerPhone
					}
					if recUID := lookupUserIDByPhone(r.Context(), targetPhone); recUID != "" && recUID != claims.UserID {
						topupSvc.CreateNotification(
							r.Context(),
							recUID,
							"KeshPin recebido",
							fmt.Sprintf("Recebeste um KeshPin de %.2f MT emitido pelo agente (Série %s).", float64(req.AmountCents)/100, res.SerialNumber),
							"CREDIT",
						)
					}
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusCreated)
					_ = json.NewEncoder(w).Encode(res)
				})

				prot.Post("/direct-topup", func(w http.ResponseWriter, r *http.Request) {
					var req struct {
						CustomerIdentifier string `json:"customer_identifier"`
						AmountCents        int64  `json:"amount_cents"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					agentWalletID, err := resolveAgentWallet(r)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}

					res, err := voucherSvc.DirectWalletRecharge(r.Context(), agentWalletID, req.CustomerIdentifier, req.AmountCents)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
					topupSvc.CreateNotification(
						r.Context(),
						claims.UserID,
						"Recarga direta POS efetuada",
						fmt.Sprintf("Recarregaste %.2f MT para %s (%s).", float64(req.AmountCents)/100, res.CustomerName, res.CustomerKeshID),
						"DEBIT",
					)
					var custUID string
					_ = db.Pool.QueryRow(r.Context(), "SELECT id::text FROM users WHERE kesh_id = $1 LIMIT 1", res.CustomerKeshID).Scan(&custUID)
					if custUID != "" && custUID != claims.UserID {
						topupSvc.CreateNotification(
							r.Context(),
							custUID,
							"Saldo recebido via Agente POS",
							fmt.Sprintf("Recebeste %.2f MT na tua carteira Kesh.", float64(req.AmountCents)/100),
							"CREDIT",
						)
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(res)
				})

				prot.Post("/void", func(w http.ResponseWriter, r *http.Request) {
					var req struct {
						SerialNumber string `json:"serial_number"`
						Reason       string `json:"reason"`
					}
					if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
						writeJSONError(w, http.StatusBadRequest, "Payload inválido")
						return
					}
					agentWalletID, err := resolveAgentWallet(r)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					if err := voucherSvc.VoidAgentVoucher(r.Context(), agentWalletID, req.SerialNumber, req.Reason); err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(map[string]string{
						"status":        "VOIDED",
						"serial_number": req.SerialNumber,
					})
				})

				prot.Get("/reprint/{serial}", func(w http.ResponseWriter, r *http.Request) {
					serial := chi.URLParam(r, "serial")
					agentWalletID, err := resolveAgentWallet(r)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					info, err := voucherSvc.ReprintAgentVoucher(r.Context(), agentWalletID, serial)
					if err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
					w.Header().Set("Content-Type", "application/json")
					_ = json.NewEncoder(w).Encode(info)
				})
			})
		})

		// --- CÓDIGOS TEMPORÁRIOS DE DEPÓSITO (6 DÍGITOS - 1 HORA) ---
		v1.Route("/deposit-codes", func(dc chi.Router) {
			dc.Post("/create", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					MerchantName      string `json:"merchant_name"`
					CustomerReference string `json:"customer_reference"`
					CustomerPhone     string `json:"customer_phone"`
					AmountCents       int64  `json:"amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
					return
				}
				code, err := depCodeSvc.CreateDepositCode(r.Context(), depositcode.CreateCodeParams{
					MerchantName:      req.MerchantName,
					CustomerReference: req.CustomerReference,
					CustomerPhone:     req.CustomerPhone,
					AmountCents:       req.AmountCents,
					ExpiresMinutes:    60,
				})
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(code)
			})

			dc.Get("/{code}", func(w http.ResponseWriter, r *http.Request) {
				codeParam := chi.URLParam(r, "code")
				code, err := depCodeSvc.GetDepositCode(r.Context(), codeParam)
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusNotFound)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(code)
			})

			dc.With(authMid.UserAuthMiddleware, auth.RequireRole("AGENT_POS", "SUPER_ADMIN")).Post("/fulfill", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Code        string `json:"code"`
					AmountCents int64  `json:"amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				agentWalletID := claims.WalletID
				if agentWalletID == "" {
					_ = db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type='AGENT' LIMIT 1").Scan(&agentWalletID)
				}
				if agentWalletID == "" {
					writeJSONError(w, http.StatusBadRequest, "carteira de agente não encontrada")
					return
				}

				res, err := depCodeSvc.FulfillDepositCode(r.Context(), depositcode.FulfillCodeParams{
					Code:          req.Code,
					AgentWalletID: agentWalletID,
					AmountCents:   req.AmountCents,
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})
		})

		// --- SERVIÇOS DE VALOR ACRESCENTADO (VAS: RECARGAS, BUNDLES, CREDELEC, GIFT CARDS) ---
		v1.Route("/vas", func(vasR chi.Router) {
			vasR.Get("/bundles", func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(vasSvc.GetTelecomBundles())
			})

			// P0 Fix: Exigir KeshPin obrigatório + Rate Limit
			vasR.With(authMid.RateLimit("vas_purchase", 15, time.Minute)).Post("/bundles/purchase", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					BundleID      string `json:"bundle_id"`
					CustomerPhone string `json:"customer_phone"`
					Pin           string `json:"pin"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if strings.TrimSpace(req.Pin) == "" {
					writeJSONError(w, http.StatusBadRequest, "o KeshPin de 16 dígitos é obrigatório para comprar pacote")
					return
				}

				if req.Pin != "" {
					bundles := vasSvc.GetTelecomBundles()
					var bundlePrice int64
					found := false
					for _, b := range bundles {
						if b.ID == req.BundleID {
							bundlePrice = b.PriceCents
							found = true
							break
						}
					}
					if !found || bundlePrice <= 0 {
						writeJSONError(w, http.StatusBadRequest, "pacote não encontrado")
						return
					}
					var systemWalletID string
					_ = db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type='SYSTEM_REVENUE' LIMIT 1").Scan(&systemWalletID)
					if systemWalletID == "" {
						_ = db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type='SYSTEM_ESCROW' LIMIT 1").Scan(&systemWalletID)
					}
					if systemWalletID == "" {
						writeJSONError(w, http.StatusInternalServerError, "carteira de destino VAS não configurada")
						return
					}
					if _, err := voucherSvc.RedeemVoucher(r.Context(), voucher.RedeemVoucherParams{
						MerchantWalletID:  systemWalletID,
						Pin:               req.Pin,
						AmountCents:       bundlePrice,
						AllowSplitChange:  true,
						CustomerPhone:     req.CustomerPhone,
						MerchantReference: "VAS-" + req.BundleID,
						IdempotencyKey:    r.Header.Get("X-Idempotency-Key"),
					}); err != nil {
						writeJSONError(w, http.StatusBadRequest, err.Error())
						return
					}
				}

				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"status":         "DELIVERED",
					"bundle_id":      req.BundleID,
					"customer_phone": req.CustomerPhone,
					"message":        "Pacote ativado com sucesso no número " + req.CustomerPhone,
					"timestamp":      time.Now(),
				})
			})

			vasR.Post("/credelec/quote", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					MeterNumber string `json:"meter_number"`
					AmountCents int64  `json:"amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
					return
				}
				quote, err := vasSvc.GenerateCredelecToken(req.MeterNumber, req.AmountCents)
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(quote)
			})

			vasR.Get("/giftcards", func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(vasSvc.GetGiftCardCatalog())
			})
		})

		// --- KESH ARCADE & RECOMPENSAS GAMIFICADAS ---
		v1.Route("/arcade", func(arc chi.Router) {
			arc.Get("/status", func(w http.ResponseWriter, r *http.Request) {
				phone := r.URL.Query().Get("phone")
				if phone == "" {
					phone = "+258840000000"
				}
				status, err := vasSvc.GetUserSpinStatus(r.Context(), db.Pool, phone)
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusInternalServerError)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(status)
			})

			arc.Get("/prizes", func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(vasSvc.GetDailyPrizes())
			})

			arc.With(authMid.UserAuthMiddleware, auth.RequireRole("SUPER_ADMIN")).Put("/prizes", func(w http.ResponseWriter, r *http.Request) {
				var req []vas.PrizeSlot
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if err := vasSvc.UpdateDailyPrizes(req); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"status":  "success",
					"message": "Configuração dos 6 prémios do dia atualizada com sucesso",
				})
			})

			// P0 Fix: Exigir utilizador autenticado + Rate Limit para impedir dreno de SYSTEM_ESCROW
			arc.With(authMid.UserAuthMiddleware, authMid.RateLimit("arcade_spin", 10, time.Minute)).Post("/spin", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var userPhone string
				_ = db.Pool.QueryRow(r.Context(), "SELECT COALESCE(phone_number, '') FROM users WHERE id = $1", claims.UserID).Scan(&userPhone)
				if userPhone == "" {
					writeJSONError(w, http.StatusBadRequest, "telefone do utilizador não encontrado")
					return
				}

				res, err := vasSvc.PlaySpinAndWin(r.Context(), db.Pool, userPhone)
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
					return
				}

				// Se ganhou prémio em Kesh, emite um voucher real promocional
				if res.Won && res.PrizeCents > 0 {
					var escrowID string
					_ = db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type='SYSTEM_ESCROW' LIMIT 1").Scan(&escrowID)
					voucherRes, err := voucherSvc.IssueVoucher(r.Context(), voucher.IssueVoucherParams{
						IssuerWalletID: escrowID,
						AmountCents:    res.PrizeCents,
						VoucherType:    "PROMO_REWARD",
						RecipientPhone: userPhone,
					})
					if err == nil {
						res.VoucherPin = voucherRes.Pin
						res.VoucherSerial = voucherRes.SerialNumber
					}
				}

				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			arc.Get("/quiz", func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(vasSvc.GetQuizQuestions())
			})
		})

		// --- DASHBOARD ADMIN, RECONCILIAÇÃO & FLOAT ---
		v1.Route("/admin", func(adm chi.Router) {
			adm.Use(authMid.UserAuthMiddleware, auth.RequireRole("SUPER_ADMIN", "AUDITOR"))

			adm.Get("/reconciliation", func(w http.ResponseWriter, r *http.Request) {
				rep, err := topupSvc.RunReconciliation(r.Context())
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao executar reconciliação")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(rep)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/settlement/run", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Date string `json:"date"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				batch, err := topupSvc.RunDailySettlement(r.Context(), req.Date, claims.UserID)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(batch)
			})

			adm.Get("/settlements", func(w http.ResponseWriter, r *http.Request) {
				batches, err := topupSvc.ListSettlementBatches(r.Context(), 30)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao listar lotes de liquidação")
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(batches)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/breakage/recognize", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				idempKey := r.Header.Get("X-Idempotency-Key")
				if idempKey == "" {
					writeJSONError(w, http.StatusBadRequest, "cabeçalho X-Idempotency-Key é obrigatório")
					return
				}
				report, err := voucherSvc.RecognizeBreakage(r.Context(), claims.UserID, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(report)
			})

			adm.Get("/approvals", func(w http.ResponseWriter, r *http.Request) {
				status := r.URL.Query().Get("status")
				limit := 50
				if q := r.URL.Query().Get("limit"); q != "" {
					if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 {
						limit = parsed
					}
				}
				list, err := topupSvc.ListMakerCheckerRequests(r.Context(), status, limit)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			adm.Post("/approvals", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					ActionType string          `json:"action_type"`
					Reason     string          `json:"reason"`
					Payload    json.RawMessage `json:"payload"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				created, err := topupSvc.CreateMakerCheckerRequest(r.Context(), req.ActionType, req.Reason, claims.UserID, req.Payload)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(created)
			})

			// Verificação e confirmação de pedidos de registo (customer, agente, merchant)
			adm.Get("/registrations", func(w http.ResponseWriter, r *http.Request) {
				q := r.URL.Query()
				limit := 50
				if v := q.Get("limit"); v != "" {
					if parsed, err := strconv.Atoi(v); err == nil && parsed > 0 {
						limit = parsed
					}
				}
				list, err := topupSvc.ListRegistrationReviews(r.Context(), q.Get("status"), q.Get("role"), q.Get("q"), limit)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(list)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/registrations/{userId}/decide", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					Decision    string `json:"decision"`
					Note        string `json:"note"`
					AccountType string `json:"account_type"`
					Badge       string `json:"badge"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				review, err := topupSvc.DecideRegistrationReview(r.Context(), claims.UserID, chi.URLParam(r, "userId"), req.Decision, req.Note, req.AccountType, req.Badge)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(review)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/verifications/{userId}/approve", func(w http.ResponseWriter, r *http.Request) {
				targetUserID := chi.URLParam(r, "userId")
				var req struct {
					AccountType string `json:"account_type"`
					Badge       string `json:"badge"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				status, err := topupSvc.AdminApproveVerification(r.Context(), targetUserID, req.AccountType, req.Badge)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(status)
			})

			// Gestão de Utilizadores & Roles (RBAC)
			adm.Get("/users", func(w http.ResponseWriter, r *http.Request) {
				q := r.URL.Query()
				roleFilter := strings.ToUpper(strings.TrimSpace(q.Get("role")))
				statusFilter := strings.ToUpper(strings.TrimSpace(q.Get("status")))
				searchQ := strings.TrimSpace(q.Get("q"))
				limit := 50
				if v := q.Get("limit"); v != "" {
					if parsed, err := strconv.Atoi(v); err == nil && parsed > 0 && parsed <= 200 {
						limit = parsed
					}
				}

				rows, err := db.Pool.Query(r.Context(), `
					SELECT
						u.id::TEXT,
						COALESCE(u.full_name, ''),
						COALESCE(u.username, ''),
						COALESCE(u.email, ''),
						COALESCE(u.phone_number, ''),
						COALESCE(u.kesh_id, ''),
						COALESCE(u.role, 'CONSUMER'),
						COALESCE(u.status, 'ACTIVE'),
						COALESCE(u.review_status, 'APPROVED'),
						COALESCE(w.balance_cents, 0),
						u.created_at
					FROM users u
					LEFT JOIN wallets w ON w.user_id = u.id
					WHERE ($1 = '' OR UPPER(COALESCE(u.role, '')) = $1)
					  AND ($2 = '' OR UPPER(COALESCE(u.status, '')) = $2)
					  AND ($3 = '' OR
					       u.full_name ILIKE '%' || $3 || '%' OR
					       COALESCE(u.username, '') ILIKE '%' || $3 || '%' OR
					       COALESCE(u.phone_number, '') ILIKE '%' || $3 || '%' OR
					       COALESCE(u.kesh_id, '') ILIKE '%' || $3 || '%')
					ORDER BY u.created_at DESC
					LIMIT $4
				`, roleFilter, statusFilter, searchQ, limit)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, "Erro ao listar utilizadores")
					return
				}
				defer rows.Close()

				type adminUserRow struct {
					ID           string    `json:"id"`
					FullName     string    `json:"full_name"`
					Username     string    `json:"username"`
					Email        string    `json:"email"`
					PhoneNumber  string    `json:"phone_number"`
					KeshID       string    `json:"kesh_id"`
					Role         string    `json:"role"`
					Status       string    `json:"status"`
					ReviewStatus string    `json:"review_status"`
					BalanceCents int64     `json:"balance_cents"`
					CreatedAt    time.Time `json:"created_at"`
				}
				items := make([]adminUserRow, 0)
				for rows.Next() {
					var it adminUserRow
					if err := rows.Scan(&it.ID, &it.FullName, &it.Username, &it.Email, &it.PhoneNumber, &it.KeshID, &it.Role, &it.Status, &it.ReviewStatus, &it.BalanceCents, &it.CreatedAt); err != nil {
						continue
					}
					items = append(items, it)
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(items)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Put("/users/{userId}/role", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				targetUserID := strings.TrimSpace(chi.URLParam(r, "userId"))
				var req struct {
					Role   string `json:"role"`
					Status string `json:"status"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}

				nextRole := strings.ToUpper(strings.TrimSpace(req.Role))
				switch nextRole {
				case "CONSUMER", "AGENT_POS", "MERCHANT_ADMIN", "AUDITOR", "SUPER_ADMIN":
				default:
					writeJSONError(w, http.StatusBadRequest, "Role inválida (use CONSUMER, AGENT_POS, MERCHANT_ADMIN, AUDITOR ou SUPER_ADMIN)")
					return
				}

				nextStatus := strings.ToUpper(strings.TrimSpace(req.Status))
				if nextStatus != "" && nextStatus != "ACTIVE" && nextStatus != "SUSPENDED" {
					writeJSONError(w, http.StatusBadRequest, "Status inválido (use ACTIVE ou SUSPENDED)")
					return
				}

				if targetUserID == claims.UserID && (nextRole != "SUPER_ADMIN" || nextStatus == "SUSPENDED") {
					writeJSONError(w, http.StatusBadRequest, "Não pode remover o próprio papel de SUPER_ADMIN nem suspender a sua própria conta")
					return
				}

				ownerType := "CONSUMER"
				if nextRole == "AGENT_POS" {
					ownerType = "AGENT"
				} else if nextRole == "MERCHANT_ADMIN" {
					ownerType = "MERCHANT"
				} else if nextRole == "SUPER_ADMIN" {
					ownerType = "SYSTEM"
				}

				var updatedID, updatedRole, updatedStatus string
				err := db.Pool.QueryRow(r.Context(), `
					UPDATE users
					SET role = $2,
					    status = COALESCE(NULLIF($3, ''), status),
					    updated_at = NOW()
					WHERE id = $1::UUID
					RETURNING id::TEXT, role, status
				`, targetUserID, nextRole, nextStatus).Scan(&updatedID, &updatedRole, &updatedStatus)
				if err != nil {
					writeJSONError(w, http.StatusNotFound, "Utilizador não encontrado")
					return
				}

				_, _ = db.Pool.Exec(r.Context(), `
					UPDATE wallets
					SET owner_type = $2
					WHERE user_id = $1::UUID AND owner_type IN ('CONSUMER', 'AGENT', 'MERCHANT')
				`, targetUserID, ownerType)

				authSvc.RecordAuditLog(r.Context(), &claims.UserID, targetUserID, "ADMIN_ROLE_UPDATED", r.RemoteAddr, r.UserAgent(), "", map[string]interface{}{
					"target_user_id": targetUserID,
					"new_role":       updatedRole,
					"new_status":     updatedStatus,
				})

				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{
					"user_id": updatedID,
					"role":    updatedRole,
					"status":  updatedStatus,
				})
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/approvals/{id}/decide", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				reqID := chi.URLParam(r, "id")
				var req struct {
					Decision string `json:"decision"`
					Note     string `json:"note"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				decided, err := topupSvc.DecideMakerCheckerRequest(r.Context(), reqID, claims.UserID, req.Decision, req.Note)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(decided)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/agents/float-topup", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				idempKey := r.Header.Get("X-Idempotency-Key")
				var req struct {
					AgentWalletID     string `json:"agent_wallet_id"`
					AmountCents       int64  `json:"amount_cents"`
					ExternalReference string `json:"external_reference"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				newBal, txID, err := topupSvc.AgentFloatTopup(r.Context(), req.AgentWalletID, claims.UserID, req.ExternalReference, req.AmountCents, idempKey)
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				if agentUID := lookupUserIDByWallet(r.Context(), req.AgentWalletID); agentUID != "" {
					topupSvc.CreateNotification(
						r.Context(),
						agentUID,
						"Float de Agente carregado",
						fmt.Sprintf("A tua carteira de agente recebeu %.2f MT de float.", float64(req.AmountCents)/100),
						"CREDIT",
					)
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"status":            "success",
					"transaction_id":    txID,
					"new_balance_cents": newBal,
				})
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/batches/issue", func(w http.ResponseWriter, r *http.Request) {
				claims := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
				var req struct {
					BatchName       string `json:"batch_name"`
					IssuerWalletID  string `json:"issuer_wallet_id"`
					VoucherType     string `json:"voucher_type"`
					Quantity        int    `json:"quantity"`
					UnitAmountCents int64  `json:"unit_amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				issuerWalletID := req.IssuerWalletID
				if issuerWalletID == "" {
					issuerWalletID = claims.WalletID
				}
				if issuerWalletID == "" {
					_ = db.Pool.QueryRow(r.Context(), "SELECT id FROM wallets WHERE owner_type='SYSTEM_ESCROW' LIMIT 1").Scan(&issuerWalletID)
				}
				voucherType := req.VoucherType
				if voucherType == "" {
					voucherType = "STANDARD_KESH"
				}
				res, err := voucherSvc.BatchIssueVouchers(r.Context(), voucher.BatchIssueParams{
					BatchName:       req.BatchName,
					IssuerWalletID:  issuerWalletID,
					VoucherType:     voucherType,
					Quantity:        req.Quantity,
					UnitAmountCents: req.UnitAmountCents,
					IdempotencyKey:  r.Header.Get("X-Idempotency-Key"),
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(res)
			})

			adm.Get("/webhooks/dlq", func(w http.ResponseWriter, r *http.Request) {
				limit := 50
				if q := r.URL.Query().Get("limit"); q != "" {
					if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 {
						limit = parsed
					}
				}
				items, err := webhookDisp.ListDeadLetterWebhooks(r.Context(), limit)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(items)
			})

			adm.With(auth.RequireRole("SUPER_ADMIN")).Post("/webhooks/{id}/replay", func(w http.ResponseWriter, r *http.Request) {
				deliveryID := chi.URLParam(r, "id")
				if err := webhookDisp.ReplayDeadLetterWebhook(r.Context(), deliveryID); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{
					"status":      "REQUEUED",
					"delivery_id": deliveryID,
				})
			})

			adm.Get("/vouchers/expiring", func(w http.ResponseWriter, r *http.Request) {
				daysAhead := 7
				if q := r.URL.Query().Get("days_ahead"); q != "" {
					if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 {
						daysAhead = parsed
					}
				}
				alerts, err := voucherSvc.GetExpiringVouchersForAlert(r.Context(), daysAhead)
				if err != nil {
					writeJSONError(w, http.StatusInternalServerError, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(alerts)
			})

			adm.Get("/dashboard", func(w http.ResponseWriter, r *http.Request) {
				var escrowBalance int64
				_ = db.Pool.QueryRow(r.Context(), "SELECT balance_cents FROM wallets WHERE owner_type='SYSTEM_ESCROW' LIMIT 1").Scan(&escrowBalance)

				var activeCount int64
				var activeVolume int64
				_ = db.Pool.QueryRow(r.Context(), "SELECT COUNT(*), COALESCE(SUM(remaining_amount_cents), 0) FROM vouchers WHERE status='ACTIVE'").Scan(&activeCount, &activeVolume)

				var redeemedCount int64
				var redeemedVolume int64
				_ = db.Pool.QueryRow(r.Context(), "SELECT COUNT(*), COALESCE(SUM(initial_amount_cents), 0) FROM vouchers WHERE status IN ('REDEEMED', 'SPLIT')").Scan(&redeemedCount, &redeemedVolume)

				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"escrow_balance_cents":  escrowBalance,
					"active_vouchers_count": activeCount,
					"active_volume_cents":   activeVolume,
					"redeemed_count":        redeemedCount,
					"redeemed_volume_cents": redeemedVolume,
					"currency":              "MZN",
				})
			})

			adm.Get("/transactions", func(w http.ResponseWriter, r *http.Request) {
				rows, err := db.Pool.Query(r.Context(), `
					SELECT id, idempotency_key, tx_type, amount_cents, fee_cents, external_provider, COALESCE(external_reference, ''), created_at
					FROM ledger_transactions
					ORDER BY created_at DESC
					LIMIT 50
				`)
				if err != nil {
					http.Error(w, `{"error":"Erro ao buscar transações"}`, http.StatusInternalServerError)
					return
				}
				defer rows.Close()

				var txs []map[string]interface{}
				for rows.Next() {
					var id, idemp, txType, provider, ref string
					var amount, fee int64
					var createdAt time.Time
					if err := rows.Scan(&id, &idemp, &txType, &amount, &fee, &provider, &ref, &createdAt); err == nil {
						txs = append(txs, map[string]interface{}{
							"id":              id,
							"idempotency_key": idemp,
							"tx_type":         txType,
							"amount_cents":    amount,
							"fee_cents":       fee,
							"provider":        provider,
							"reference":       ref,
							"created_at":      createdAt,
						})
					}
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(txs)
			})
		})

		// --- ROTAS DO SDK SERVER-TO-SERVER (HMAC-SHA256 M2M) ---
		v1.Route("/sdk", func(s chi.Router) {
			s.Use(authMid.PartnerSDKAuthMiddleware)

			s.Post("/checkout/sessions", auth.RequireScope("voucher:redeem", voucherHandler.SDKCreateCheckoutSessionHandler))
			s.Post("/vouchers/redeem", auth.RequireScope("voucher:redeem", voucherHandler.SDKRedeemHandler))
			s.Post("/vouchers/refund", auth.RequireScope("voucher:redeem", func(w http.ResponseWriter, r *http.Request) {
				partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)
				var req struct {
					OriginalTransactionID string `json:"original_transaction_id"`
					AmountCents           int64  `json:"amount_cents"`
					Reason                string `json:"reason"`
					RecipientPhone        string `json:"recipient_phone"`
					Mode                  string `json:"mode"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := voucherSvc.RefundVoucher(r.Context(), voucher.RefundVoucherParams{
					OriginalTransactionID: req.OriginalTransactionID,
					MerchantWalletID:      partner.WalletID,
					AmountCents:           req.AmountCents,
					Reason:                req.Reason,
					RecipientPhone:        req.RecipientPhone,
					Mode:                  req.Mode,
					IdempotencyKey:        r.Header.Get("X-Idempotency-Key"),
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			}))
			s.Post("/vouchers/hold", auth.RequireScope("voucher:redeem", func(w http.ResponseWriter, r *http.Request) {
				partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)
				var req struct {
					Pin         string `json:"pin"`
					AmountCents int64  `json:"amount_cents"`
					TTLMinutes  int    `json:"ttl_minutes"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := voucherSvc.HoldVoucher(r.Context(), voucher.HoldVoucherParams{
					Pin:              req.Pin,
					MerchantWalletID: partner.WalletID,
					AmountCents:      req.AmountCents,
					TTLMinutes:       req.TTLMinutes,
					IdempotencyKey:   r.Header.Get("X-Idempotency-Key"),
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(res)
			}))

			s.Post("/vouchers/commit", auth.RequireScope("voucher:redeem", func(w http.ResponseWriter, r *http.Request) {
				partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)
				var req struct {
					HoldID string `json:"hold_id"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				res, err := voucherSvc.CommitHold(r.Context(), req.HoldID, partner.WalletID, r.Header.Get("X-Idempotency-Key"))
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			}))

			s.Post("/vouchers/release", auth.RequireScope("voucher:redeem", func(w http.ResponseWriter, r *http.Request) {
				partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)
				var req struct {
					HoldID string `json:"hold_id"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				if err := voucherSvc.ReleaseHold(r.Context(), req.HoldID, partner.WalletID); err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]string{
					"status":  "RELEASED",
					"hold_id": req.HoldID,
				})
			}))

			s.Post("/vouchers/batch-issue", auth.RequireScope("voucher:issue", func(w http.ResponseWriter, r *http.Request) {
				partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)
				var req struct {
					BatchName       string `json:"batch_name"`
					VoucherType     string `json:"voucher_type"`
					Quantity        int    `json:"quantity"`
					UnitAmountCents int64  `json:"unit_amount_cents"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					writeJSONError(w, http.StatusBadRequest, "Payload inválido")
					return
				}
				voucherType := req.VoucherType
				if voucherType == "" {
					voucherType = "STANDARD_KESH"
				}
				res, err := voucherSvc.BatchIssueVouchers(r.Context(), voucher.BatchIssueParams{
					BatchName:       req.BatchName,
					IssuerWalletID:  partner.WalletID,
					VoucherType:     voucherType,
					Quantity:        req.Quantity,
					UnitAmountCents: req.UnitAmountCents,
					IdempotencyKey:  r.Header.Get("X-Idempotency-Key"),
				})
				if err != nil {
					writeJSONError(w, http.StatusBadRequest, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusCreated)
				_ = json.NewEncoder(w).Encode(res)
			}))

			s.Get("/vouchers/batches/{id}", auth.RequireScope("voucher:read", func(w http.ResponseWriter, r *http.Request) {
				batchID := chi.URLParam(r, "id")
				res, err := voucherSvc.GetBatchStatus(r.Context(), batchID)
				if err != nil {
					writeJSONError(w, http.StatusNotFound, err.Error())
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			}))

			s.Post("/vouchers/issue", auth.RequireScope("voucher:issue", voucherHandler.SDKIssueHandler))
			s.Post("/payouts/voucher", auth.RequireScope("payout:create", voucherHandler.SDKPayoutVoucherHandler))
			s.Get("/vouchers/{serial}", auth.RequireScope("voucher:read", voucherHandler.GetBySerialHandler))

			s.Get("/wallet/balance", auth.RequireScope("voucher:read", func(w http.ResponseWriter, r *http.Request) {
				partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)
				var balance int64
				_ = db.Pool.QueryRow(r.Context(), "SELECT balance_cents FROM wallets WHERE id = $1", partner.WalletID).Scan(&balance)
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]interface{}{
					"wallet_id":     partner.WalletID,
					"balance_cents": balance,
					"currency":      "MZN",
				})
			}))
		})

		// --- CHECKOUT PÚBLICO (MODAL / APP / WEBVIEW) ---
		v1.Route("/checkout", func(c chi.Router) {
			c.Get("/sessions/{token}", voucherHandler.PublicCheckoutGetSessionHandler)
			c.With(authMid.RateLimit("checkout_pay", 15, time.Minute)).Post("/pay", voucherHandler.PublicCheckoutPayHandler)
		})

		// --- GATEWAY USSD (*777#) ---
		v1.Post("/ussd/callback", func(w http.ResponseWriter, r *http.Request) {
			var req ussd.USSDRequest
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				// Também suporta form-urlencoded
				req.SessionID = r.FormValue("sessionId")
				req.PhoneNumber = r.FormValue("phoneNumber")
				req.NetworkCode = r.FormValue("networkCode")
				req.ServiceCode = r.FormValue("serviceCode")
				req.Text = r.FormValue("text")
			}

			responseString := ussdGateway.Process(r.Context(), req)
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(responseString))
		})

		// --- PROVEDORES MOÇAMBICANOS (M-Pesa, e-Mola, mKesh, Conta Móvel) ---
		v1.Route("/payments", func(p chi.Router) {
			p.Post("/c2b", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					Phone       string `json:"phone"`
					AmountCents int64  `json:"amount_cents"`
					Reference   string `json:"reference"`
				}
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					http.Error(w, `{"error":"Payload inválido"}`, http.StatusBadRequest)
					return
				}
				prov := providers.DetectProviderByPhone(req.Phone)
				res, err := paymentMgr.InitiateC2B(r.Context(), prov, providers.PaymentRequest{
					CustomerPhone: req.Phone,
					AmountCents:   req.AmountCents,
					Reference:     req.Reference,
				})
				if err != nil {
					http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(res)
			})

			p.Post("/reference", func(w http.ResponseWriter, r *http.Request) {
				var req struct {
					AmountCents int64 `json:"amount_cents"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				ref, err := paymentMgr.GenerateReference(r.Context(), providers.PaymentRequest{
					AmountCents: req.AmountCents,
				})
				if err != nil {
					http.Error(w, `{"error":"Erro ao gerar referência"}`, http.StatusBadRequest)
					return
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(ref)
			})
		})
	})

	// 5. Iniciar Servidor HTTP com Graceful Shutdown (Calibração FinTech)
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Printf("[SERVER] KeshVoucher Core API escutando em http://localhost:%s", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("[ERRO] Erro no servidor HTTP: %v", err)
		}
	}()

	// Graceful Shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit
	log.Println("[SHUTDOWN] Desligando servidor com segurança...")

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("[SHUTDOWN] Forçando desligamento: %v", err)
	}
	webhookDisp.Wait()
	log.Println("[SHUTDOWN] Servidor finalizado com sucesso.")
}
