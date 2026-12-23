// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/grupofixit/keshvoucher/internal/auth"
	"github.com/grupofixit/keshvoucher/internal/webhooks"
)

type VoucherHandler struct {
	voucherService  *VoucherService
	checkoutService *CheckoutService
	webhookDisp     *webhooks.WebhookDispatcher
}

func NewVoucherHandler(vs *VoucherService, cs *CheckoutService, wd *webhooks.WebhookDispatcher) *VoucherHandler {
	return &VoucherHandler{
		voucherService:  vs,
		checkoutService: cs,
		webhookDisp:     wd,
	}
}

// IssueHandler lida com a emissão autenticada via Agente ou Admin
func (h *VoucherHandler) IssueHandler(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
	if !ok {
		http.Error(w, `{"error":"Não autorizado"}`, http.StatusUnauthorized)
		return
	}

	var req struct {
		AmountCents    int64                  `json:"amount_cents"`
		VoucherType    string                 `json:"voucher_type"`
		BuyerPhone     string                 `json:"buyer_phone"`
		RecipientPhone string                 `json:"recipient_phone"`
		Metadata       map[string]interface{} `json:"metadata"`
		ExpiresInDays  int                    `json:"expires_in_days"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	idemp := r.Header.Get("X-Idempotency-Key")

	result, err := h.voucherService.IssueVoucher(r.Context(), IssueVoucherParams{
		IssuerWalletID: claims.WalletID,
		AmountCents:    req.AmountCents,
		VoucherType:    req.VoucherType,
		BuyerPhone:     req.BuyerPhone,
		RecipientPhone: req.RecipientPhone,
		Metadata:       req.Metadata,
		IdempotencyKey: idemp,
		ExpiresInDays:  req.ExpiresInDays,
	})
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(result)
}

// RedeemHandler lida com o resgate direto de voucher
func (h *VoucherHandler) RedeemHandler(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
	if !ok {
		http.Error(w, `{"error":"Não autorizado"}`, http.StatusUnauthorized)
		return
	}

	var req struct {
		Pin               string `json:"pin"`
		AmountCents       int64  `json:"amount_cents"`
		AllowSplitChange  bool   `json:"allow_split_change"`
		CustomerPhone     string `json:"customer_phone"`
		MerchantReference string `json:"merchant_reference"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	idemp := r.Header.Get("X-Idempotency-Key")

	result, err := h.voucherService.RedeemVoucher(r.Context(), RedeemVoucherParams{
		MerchantWalletID:  claims.WalletID,
		Pin:               req.Pin,
		AmountCents:       req.AmountCents,
		AllowSplitChange:  req.AllowSplitChange,
		CustomerPhone:     req.CustomerPhone,
		MerchantReference: req.MerchantReference,
		IdempotencyKey:    idemp,
		FeeBps:            100,
	})
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(result)
}

// GetBySerialHandler consulta metadados públicos de um voucher
func (h *VoucherHandler) GetBySerialHandler(w http.ResponseWriter, r *http.Request) {
	serial := chi.URLParam(r, "serial")
	info, err := h.voucherService.GetVoucherBySerial(r.Context(), serial)
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(info)
}

// CancelHandler permite Hot-Cancel de vouchers extraviados
func (h *VoucherHandler) CancelHandler(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value(auth.UserClaimsContextKey).(*auth.TokenClaims)
	if !ok {
		http.Error(w, `{"error":"Não autorizado"}`, http.StatusUnauthorized)
		return
	}

	var req struct {
		SerialNumber string `json:"serial_number"`
		Reason       string `json:"reason"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	err := h.voucherService.CancelVoucher(r.Context(), req.SerialNumber, claims.UserID)
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"success":       true,
		"serial_number": req.SerialNumber,
		"message":       "Voucher cancelado e fundos reembolsados com sucesso (Hot-Cancel).",
	})
}

// SDKCreateCheckoutSessionHandler cria sessão de checkout para o SDK
func (h *VoucherHandler) SDKCreateCheckoutSessionHandler(w http.ResponseWriter, r *http.Request) {
	partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)

	var req struct {
		AmountCents       int64  `json:"amount_cents"`
		Currency          string `json:"currency"`
		CustomerPhone     string `json:"customer_phone"`
		MerchantReference string `json:"merchant_reference"`
		RedirectURL       string `json:"redirect_url"`
		CancelURL         string `json:"cancel_url"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	sess, err := h.checkoutService.CreateSession(r.Context(), CreateCheckoutSessionParams{
		CredentialID:      partner.CredentialID,
		WalletID:          partner.WalletID,
		AmountCents:       req.AmountCents,
		Currency:          req.Currency,
		CustomerPhone:     req.CustomerPhone,
		MerchantReference: req.MerchantReference,
		RedirectURL:       req.RedirectURL,
		CancelURL:         req.CancelURL,
	})
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(sess)
}

// SDKRedeemHandler resgate via SDK M2M assinado
func (h *VoucherHandler) SDKRedeemHandler(w http.ResponseWriter, r *http.Request) {
	partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)

	var req struct {
		Pin               string `json:"pin"`
		AmountCents       int64  `json:"amount_cents"`
		AllowSplitChange  bool   `json:"allow_split_change"`
		CustomerPhone     string `json:"customer_phone"`
		MerchantReference string `json:"merchant_reference"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	idemp := r.Header.Get("X-Idempotency-Key")

	result, err := h.voucherService.RedeemVoucher(r.Context(), RedeemVoucherParams{
		MerchantWalletID:  partner.WalletID,
		Pin:               req.Pin,
		AmountCents:       req.AmountCents,
		AllowSplitChange:  req.AllowSplitChange,
		CustomerPhone:     req.CustomerPhone,
		MerchantReference: req.MerchantReference,
		IdempotencyKey:    idemp,
		FeeBps:            100,
	})
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	// Disparar Webhook assinado para o comerciante
	h.webhookDisp.QueueAndSend(r.Context(), partner.CredentialID, "voucher.redeemed", result)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(result)
}

// SDKIssueHandler emissão via SDK M2M
func (h *VoucherHandler) SDKIssueHandler(w http.ResponseWriter, r *http.Request) {
	partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)

	var req struct {
		AmountCents    int64                  `json:"amount_cents"`
		BuyerPhone     string                 `json:"buyer_phone"`
		RecipientPhone string                 `json:"recipient_phone"`
		VoucherType    string                 `json:"voucher_type"`
		Metadata       map[string]interface{} `json:"metadata"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	idemp := r.Header.Get("X-Idempotency-Key")

	result, err := h.voucherService.IssueVoucher(r.Context(), IssueVoucherParams{
		IssuerWalletID: partner.WalletID,
		AmountCents:    req.AmountCents,
		VoucherType:    req.VoucherType,
		BuyerPhone:     req.BuyerPhone,
		RecipientPhone: req.RecipientPhone,
		Metadata:       req.Metadata,
		IdempotencyKey: idemp,
	})
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	h.webhookDisp.QueueAndSend(r.Context(), partner.CredentialID, "voucher.issued", result)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(result)
}

// SDKPayoutVoucherHandler geração de voucher de saque/prémio
func (h *VoucherHandler) SDKPayoutVoucherHandler(w http.ResponseWriter, r *http.Request) {
	partner := r.Context().Value(auth.PartnerContextKey).(*auth.PartnerAuthData)

	var req struct {
		AmountCents    int64  `json:"amount_cents"`
		RecipientPhone string `json:"recipient_phone"`
		VoucherType    string `json:"voucher_type"`
		SendSms        bool   `json:"send_sms"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	idemp := r.Header.Get("X-Idempotency-Key")

	vType := req.VoucherType
	if vType == "" {
		vType = "BET_PAYOUT"
	}

	result, err := h.voucherService.IssueVoucher(r.Context(), IssueVoucherParams{
		IssuerWalletID: partner.WalletID,
		AmountCents:    req.AmountCents,
		VoucherType:    vType,
		RecipientPhone: req.RecipientPhone,
		IdempotencyKey: idemp,
	})
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	h.webhookDisp.QueueAndSend(r.Context(), partner.CredentialID, "payout.completed", result)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(result)
}

// PublicCheckoutGetSessionHandler obtém dados de uma sessão de checkout
func (h *VoucherHandler) PublicCheckoutGetSessionHandler(w http.ResponseWriter, r *http.Request) {
	token := chi.URLParam(r, "token")
	sess, err := h.checkoutService.GetSession(r.Context(), token)
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(sess)
}

// PublicCheckoutPayHandler processa o pagamento de uma sessão de checkout
func (h *VoucherHandler) PublicCheckoutPayHandler(w http.ResponseWriter, r *http.Request) {
	var req PayCheckoutParams
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"Payload JSON inválido"}`, http.StatusBadRequest)
		return
	}

	result, err := h.checkoutService.PaySession(r.Context(), req)
	if err != nil {
		http.Error(w, `{"error":"`+err.Error()+`"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(result)
}

