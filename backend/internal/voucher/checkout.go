// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type CheckoutService struct {
	pool           *pgxpool.Pool
	voucherService *VoucherService
}

func NewCheckoutService(pool *pgxpool.Pool, vs *VoucherService) *CheckoutService {
	return &CheckoutService{
		pool:           pool,
		voucherService: vs,
	}
}

type CreateCheckoutSessionParams struct {
	CredentialID      string
	WalletID          string
	AmountCents       int64
	Currency          string
	CustomerPhone     string
	MerchantReference string
	RedirectURL       string
	CancelURL         string
}

type CheckoutSessionResult struct {
	SessionID         string    `json:"session_id"`
	SessionToken      string    `json:"session_token"`
	AmountCents       int64     `json:"amount_cents"`
	Currency          string    `json:"currency"`
	CustomerPhone     string    `json:"customer_phone,omitempty"`
	MerchantReference string    `json:"merchant_reference,omitempty"`
	RedirectURL       string    `json:"redirect_url,omitempty"`
	CancelURL         string    `json:"cancel_url,omitempty"`
	Status            string    `json:"status"`
	ExpiresAt         time.Time `json:"expires_at"`
}

type PayCheckoutParams struct {
	SessionToken string
	Pin          string
}

type PayCheckoutResult struct {
	SessionID         string             `json:"session_id"`
	Status            string             `json:"status"`
	AmountCents       int64              `json:"amount_cents"`
	Currency          string             `json:"currency"`
	MerchantReference string             `json:"merchant_reference"`
	WasSplit          bool               `json:"was_split"`
	ChangeVoucher     *ChangeVoucherInfo `json:"change_voucher,omitempty"`
	RedirectURL       string             `json:"redirect_url,omitempty"`
}

func (s *CheckoutService) CreateSession(ctx context.Context, p CreateCheckoutSessionParams) (*CheckoutSessionResult, error) {
	if p.AmountCents <= 0 {
		return nil, errors.New("o valor da sessão deve ser maior que zero")
	}
	if p.Currency == "" {
		p.Currency = "MZN"
	}

	tokenBytes := make([]byte, 24)
	_, _ = rand.Read(tokenBytes)
	sessionToken := "cs_tok_" + hex.EncodeToString(tokenBytes)

	expiresAt := time.Now().Add(15 * time.Minute)

	var sessionID string
	err := s.pool.QueryRow(ctx, `
		INSERT INTO checkout_sessions (
			session_token, credential_id, amount_cents, currency, customer_phone,
			merchant_reference, redirect_url, cancel_url, status, expires_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING', $9)
		RETURNING id
	`, sessionToken, p.CredentialID, p.AmountCents, p.Currency, p.CustomerPhone,
		p.MerchantReference, p.RedirectURL, p.CancelURL, expiresAt).Scan(&sessionID)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar sessão de checkout: %w", err)
	}

	return &CheckoutSessionResult{
		SessionID:         sessionID,
		SessionToken:      sessionToken,
		AmountCents:       p.AmountCents,
		Currency:          p.Currency,
		CustomerPhone:     p.CustomerPhone,
		MerchantReference: p.MerchantReference,
		RedirectURL:       p.RedirectURL,
		CancelURL:         p.CancelURL,
		Status:            "PENDING",
		ExpiresAt:         expiresAt,
	}, nil
}

func (s *CheckoutService) GetSession(ctx context.Context, sessionToken string) (*CheckoutSessionResult, error) {
	var res CheckoutSessionResult
	var phone, ref, redirect, cancel *string
	query := `
		SELECT id, session_token, amount_cents, currency, customer_phone, merchant_reference, redirect_url, cancel_url, status, expires_at
		FROM checkout_sessions
		WHERE session_token = $1
	`
	err := s.pool.QueryRow(ctx, query, sessionToken).Scan(
		&res.SessionID, &res.SessionToken, &res.AmountCents, &res.Currency,
		&phone, &ref, &redirect, &cancel, &res.Status, &res.ExpiresAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("sessão de checkout não encontrada")
		}
		return nil, err
	}
	if phone != nil {
		res.CustomerPhone = *phone
	}
	if ref != nil {
		res.MerchantReference = *ref
	}
	if redirect != nil {
		res.RedirectURL = *redirect
	}
	if cancel != nil {
		res.CancelURL = *cancel
	}
	return &res, nil
}

func (s *CheckoutService) PaySession(ctx context.Context, p PayCheckoutParams) (*PayCheckoutResult, error) {
	var session struct {
		ID                string
		CredentialID      string
		AmountCents       int64
		Currency          string
		CustomerPhone     *string
		MerchantReference *string
		RedirectURL       *string
		Status            string
		ExpiresAt         time.Time
		WalletID          string
	}

	// Transição atómica PENDING -> PROCESSING para prevenir corridas de concorrência e double-spend
	query := `
		UPDATE checkout_sessions
		SET status = 'PROCESSING'
		WHERE session_token = $1 AND status = 'PENDING' AND expires_at > NOW()
		RETURNING id, credential_id, amount_cents, currency, customer_phone,
		       merchant_reference, redirect_url, status, expires_at,
		       (SELECT wallet_id FROM api_credentials WHERE id = checkout_sessions.credential_id)
	`
	err := s.pool.QueryRow(ctx, query, p.SessionToken).Scan(
		&session.ID, &session.CredentialID, &session.AmountCents, &session.Currency,
		&session.CustomerPhone, &session.MerchantReference, &session.RedirectURL,
		&session.Status, &session.ExpiresAt, &session.WalletID,
	)
	if err != nil {
		var currentStatus string
		_ = s.pool.QueryRow(ctx, "SELECT status FROM checkout_sessions WHERE session_token = $1", p.SessionToken).Scan(&currentStatus)
		if currentStatus != "" {
			return nil, fmt.Errorf("sessão indisponível para pagamento (estado: %s)", currentStatus)
		}
		return nil, errors.New("sessão de checkout inválida ou expirada")
	}

	custPhone := ""
	if session.CustomerPhone != nil {
		custPhone = *session.CustomerPhone
	}
	merchantRef := ""
	if session.MerchantReference != nil {
		merchantRef = *session.MerchantReference
	}

	// Resgatar o Voucher
	redeemRes, err := s.voucherService.RedeemVoucher(ctx, RedeemVoucherParams{
		MerchantWalletID:  session.WalletID,
		Pin:               p.Pin,
		AmountCents:       session.AmountCents,
		AllowSplitChange:  true,
		CustomerPhone:     custPhone,
		MerchantReference: merchantRef,
		IdempotencyKey:    fmt.Sprintf("chk_%s", session.ID),
		FeeBps:            100, // 1%
	})
	if err != nil {
		// Em caso de falha no resgate (PIN inválido, saldo insuficiente), restaurar sessão para PENDING
		_, _ = s.pool.Exec(ctx, "UPDATE checkout_sessions SET status = 'PENDING' WHERE id = $1", session.ID)
		return nil, err
	}

	// Atualizar status da sessão com os IDs dos vouchers resgatado e de troco
	var changeSerial *string
	if redeemRes.ChangeVoucher != nil && redeemRes.ChangeVoucher.SerialNumber != "" {
		s := redeemRes.ChangeVoucher.SerialNumber
		changeSerial = &s
	}
	_, err = s.pool.Exec(ctx, `
		UPDATE checkout_sessions
		SET status = 'COMPLETED',
		    redeemed_voucher_id = (SELECT id FROM vouchers WHERE serial_number = $2 LIMIT 1),
		    change_voucher_id = CASE WHEN $3::TEXT IS NOT NULL THEN (SELECT id FROM vouchers WHERE serial_number = $3 LIMIT 1) ELSE NULL END
		WHERE id = $1
	`, session.ID, redeemRes.VoucherSerial, changeSerial)
	if err != nil {
		return nil, err
	}

	redirect := ""
	if session.RedirectURL != nil {
		redirect = *session.RedirectURL
	}

	return &PayCheckoutResult{
		SessionID:         session.ID,
		Status:            "COMPLETED",
		AmountCents:       session.AmountCents,
		Currency:          session.Currency,
		MerchantReference: merchantRef,
		WasSplit:          redeemRes.WasSplit,
		ChangeVoucher:     redeemRes.ChangeVoucher,
		RedirectURL:       redirect,
	}, nil
}

