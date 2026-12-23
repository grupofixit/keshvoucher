// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package providers

import (
	"context"
	"fmt"
	"math/rand"
	"strings"
	"time"
)

type PaymentProviderType string

const (
	ProviderMPesa      PaymentProviderType = "MPESA"
	ProviderEMola      PaymentProviderType = "EMOLA"
	ProviderMKesh      PaymentProviderType = "MKESH"
	ProviderContaMovel PaymentProviderType = "CONTAMOVEL"
)

type PaymentRequest struct {
	CustomerPhone string
	AmountCents   int64
	Reference     string
	Description   string
}

type PaymentResponse struct {
	Provider            PaymentProviderType `json:"provider"`
	TransactionID       string              `json:"transaction_id"`
	Status              string              `json:"status"` // SUCCESS, PENDING, FAILED
	AmountCents         int64               `json:"amount_cents"`
	CustomerPhone       string              `json:"customer_phone"`
	ProviderResponseRaw string              `json:"provider_response_raw"`
	Timestamp           time.Time           `json:"timestamp"`
}

type BankReference struct {
	Entity        string    `json:"entity"`        // Ex: 99001 (KeshVoucher)
	Reference     string    `json:"reference"`     // Ex: 123 456 789
	AmountCents   int64     `json:"amount_cents"`
	ExpiresAt     time.Time `json:"expires_at"`
	PaymentMethod string    `json:"payment_method"` // SIMOREDE / PONTO24 / CONTA MOVEL
}

type PaymentProvider interface {
	InitiateC2B(ctx context.Context, req PaymentRequest) (*PaymentResponse, error)
	InitiateB2C(ctx context.Context, req PaymentRequest) (*PaymentResponse, error)
	GenerateReference(ctx context.Context, req PaymentRequest) (*BankReference, error)
}

// MozPaymentManager comuta requisições de pagamento para as operadoras de Moçambique
type MozPaymentManager struct {
	isSandbox bool
}

func NewMozPaymentManager(isSandbox bool) *MozPaymentManager {
	return &MozPaymentManager{isSandbox: isSandbox}
}

// DetectProviderByPhone identifica a operadora moçambicana com base no prefixo
func DetectProviderByPhone(phone string) PaymentProviderType {
	clean := strings.TrimPrefix(phone, "+258")
	clean = strings.TrimPrefix(clean, "258")
	clean = strings.TrimSpace(clean)

	if strings.HasPrefix(clean, "84") || strings.HasPrefix(clean, "85") {
		return ProviderMPesa
	}
	if strings.HasPrefix(clean, "86") || strings.HasPrefix(clean, "87") {
		return ProviderEMola
	}
	if strings.HasPrefix(clean, "82") || strings.HasPrefix(clean, "83") {
		return ProviderMKesh
	}
	return ProviderContaMovel
}

// InitiateC2B simula ou executa a cobrança USSD Push no telemóvel do cliente
func (m *MozPaymentManager) InitiateC2B(ctx context.Context, provider PaymentProviderType, req PaymentRequest) (*PaymentResponse, error) {
	if m.isSandbox {
		// Simulação Sandbox com sucesso instantâneo
		txPrefix := "SIM"
		switch provider {
		case ProviderMPesa:
			txPrefix = "MP"
		case ProviderEMola:
			txPrefix = "EM"
		case ProviderMKesh:
			txPrefix = "MK"
		case ProviderContaMovel:
			txPrefix = "CM"
		}

		txID := fmt.Sprintf("%s%d%04d", txPrefix, time.Now().Unix(), rand.Intn(9999))
		return &PaymentResponse{
			Provider:            provider,
			TransactionID:       txID,
			Status:              "SUCCESS",
			AmountCents:         req.AmountCents,
			CustomerPhone:       req.CustomerPhone,
			ProviderResponseRaw: fmt.Sprintf(`{"code":"INS-0","desc":"Payment completed successfully on %s"}`, provider),
			Timestamp:           time.Now(),
		}, nil
	}

	// Produção: Integrações com APIs oficiais M-Pesa OpenAPI, Movitel SOAP, TMcel WS
	return nil, fmt.Errorf("provedor em produção requer credenciais oficiais configuradas no .env")
}

// InitiateB2C envia dinheiro para a carteira móvel do utilizador (Cash-in Universal ou Saque)
func (m *MozPaymentManager) InitiateB2C(ctx context.Context, provider PaymentProviderType, req PaymentRequest) (*PaymentResponse, error) {
	if m.isSandbox {
		txID := fmt.Sprintf("B2C%s%d%04d", provider, time.Now().Unix(), rand.Intn(9999))
		return &PaymentResponse{
			Provider:            provider,
			TransactionID:       txID,
			Status:              "SUCCESS",
			AmountCents:         req.AmountCents,
			CustomerPhone:       req.CustomerPhone,
			ProviderResponseRaw: fmt.Sprintf(`{"code":"B2C-0","desc":"Disbursement of %d cents delivered to %s"}`, req.AmountCents, req.CustomerPhone),
			Timestamp:           time.Now(),
		}, nil
	}

	return nil, fmt.Errorf("provedor B2C em produção requer credenciais oficiais configuradas")
}

// GenerateReference gera entidade e referência SIMOrede / Ponto 24
func (m *MozPaymentManager) GenerateReference(ctx context.Context, req PaymentRequest) (*BankReference, error) {
	refNum := fmt.Sprintf("%03d%03d%03d", rand.Intn(900)+100, rand.Intn(900)+100, rand.Intn(900)+100)
	return &BankReference{
		Entity:        "99770", // Código FixIT na SIMOrede
		Reference:     refNum,
		AmountCents:   req.AmountCents,
		ExpiresAt:     time.Now().Add(24 * time.Hour),
		PaymentMethod: "SIMOREDE_PONTO24",
	}, nil
}

