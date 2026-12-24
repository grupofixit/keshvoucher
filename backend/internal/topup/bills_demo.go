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
	"sort"
	"strings"
	"time"
)

// BillProvider representa um fornecedor moçambicano de serviços / utilities disponível para pagamento (N-05).
type BillProvider struct {
	Code                  string  `json:"code"`
	Name                  string  `json:"name"`
	Category              string  `json:"category"`
	AccountLabel          string  `json:"account_label"`
	Placeholder           string  `json:"placeholder"`
	FeeCents              int64   `json:"fee_cents"`
	MinAmountCents        int64   `json:"min_amount_cents"`
	MaxAmountCents        int64   `json:"max_amount_cents"`
	SuggestedAmountsCents []int64 `json:"suggested_amounts_cents"`
	IsActive              bool    `json:"is_active"`
	IsDemo                bool    `json:"is_demo"`
}

// BillAccountLookup devolve os dados simulados de pré-validação do contador/contrato antes do pagamento (N-05).
type BillAccountLookup struct {
	ProviderCode          string  `json:"provider_code"`
	ProviderName          string  `json:"provider_name"`
	Category              string  `json:"category"`
	AccountNumber         string  `json:"account_number"`
	AccountDescription    string  `json:"account_description"`
	CustomerName          string  `json:"customer_name"`
	Status                string  `json:"status"`
	FeeCents              int64   `json:"fee_cents"`
	MinAmountCents        int64   `json:"min_amount_cents"`
	MaxAmountCents        int64   `json:"max_amount_cents"`
	SuggestedAmountsCents []int64 `json:"suggested_amounts_cents"`
	IsDemo                bool    `json:"is_demo"`
}

// BillPaymentReceipt representa o comprovativo completo de pagamento de serviço (Credelec, FIPAG, DStv, etc.) (N-05).
type BillPaymentReceipt struct {
	ID              string    `json:"id"`
	TransactionID   string    `json:"transaction_id"`
	Fingerprint     string    `json:"fingerprint"`
	ProviderCode    string    `json:"provider_code"`
	ProviderName    string    `json:"provider_name"`
	Category        string    `json:"category"`
	AccountNumber   string    `json:"account_number"`
	CustomerName    string    `json:"customer_name"`
	AmountCents     int64     `json:"amount_cents"`
	FeeCents        int64     `json:"fee_cents"`
	TotalPaidCents  int64     `json:"total_paid_cents"`
	NewBalanceCents int64     `json:"new_balance_cents"`
	ReceiptToken    string    `json:"receipt_token"`
	UnitsDelivered  string    `json:"units_delivered,omitempty"`
	Status          string    `json:"status"`
	IsDemo          bool      `json:"is_demo"`
	CreatedAt       time.Time `json:"created_at"`
}

func defaultMozambicanBillProviders() []BillProvider {
	return []BillProvider{
		{
			Code:                  "EDM_CREDELEC",
			Name:                  "EDM Credelec (Energia Pré-Paga)",
			Category:              "ELECTRICITY",
			AccountLabel:          "Número do Contador (11 dígitos)",
			Placeholder:           "04123456789",
			FeeCents:              0,
			MinAmountCents:        5000,    // 50,00 MT
			MaxAmountCents:        5000000, // 50.000,00 MT
			SuggestedAmountsCents: []int64{10000, 25000, 50000, 100000, 250000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "FIPAG",
			Name:                  "FIPAG / Águas da Região de Maputo",
			Category:              "WATER",
			AccountLabel:          "Número de Contrato / Cliente",
			Placeholder:           "20491823",
			FeeCents:              500, // 5,00 MT
			MinAmountCents:        5000,
			MaxAmountCents:        2500000,
			SuggestedAmountsCents: []int64{25000, 50000, 85000, 150000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "DSTV",
			Name:                  "DStv Moçambique (MultiChoice)",
			Category:              "TV",
			AccountLabel:          "Número do Smartcard / IUC (10 dígitos)",
			Placeholder:           "7012345678",
			FeeCents:              0,
			MinAmountCents:        30000,
			MaxAmountCents:        600000,
			SuggestedAmountsCents: []int64{65000, 125000, 215000, 410000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "GOTV",
			Name:                  "GOtv Moçambique",
			Category:              "TV",
			AccountLabel:          "Número IUC GOtv (10 dígitos)",
			Placeholder:           "2019283746",
			FeeCents:              0,
			MinAmountCents:        15000,
			MaxAmountCents:        250000,
			SuggestedAmountsCents: []int64{29000, 55000, 95000, 145000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "ZAP",
			Name:                  "ZAP Satélite / Fibra",
			Category:              "TV",
			AccountLabel:          "Cartão ZAP / Nº Cliente",
			Placeholder:           "9012837465",
			FeeCents:              0,
			MinAmountCents:        20000,
			MaxAmountCents:        400000,
			SuggestedAmountsCents: []int64{45000, 89000, 165000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "TVCABO",
			Name:                  "TVCABO Moçambique (Fibra & TV)",
			Category:              "INTERNET",
			AccountLabel:          "Código de Cliente TVCABO",
			Placeholder:           "109482",
			FeeCents:              0,
			MinAmountCents:        50000,
			MaxAmountCents:        1000000,
			SuggestedAmountsCents: []int64{149000, 249000, 399000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "EDM_POSPAGO",
			Name:                  "EDM Fatura Mensal (Pós-Pago)",
			Category:              "ELECTRICITY",
			AccountLabel:          "Referência de Contrato EDM",
			Placeholder:           "300918273",
			FeeCents:              500,
			MinAmountCents:        10000,
			MaxAmountCents:        5000000,
			SuggestedAmountsCents: []int64{50000, 120000, 250000},
			IsActive:              true,
			IsDemo:                true,
		},
		{
			Code:                  "REVIMO_PORTAGENS",
			Name:                  "REVIMO Portagens (Katembe / N4 / Circular)",
			Category:              "TRANSPORT",
			AccountLabel:          "Matrícula ou Nº Tag Portagem",
			Placeholder:           "AKZ123MC",
			FeeCents:              0,
			MinAmountCents:        5000,
			MaxAmountCents:        1000000,
			SuggestedAmountsCents: []int64{10000, 25000, 50000, 100000},
			IsActive:              true,
			IsDemo:                true,
		},
	}
}

func defaultSuggestedByCode(code string) (label, placeholder string, suggested []int64) {
	for _, p := range defaultMozambicanBillProviders() {
		if p.Code == code {
			return p.AccountLabel, p.Placeholder, p.SuggestedAmountsCents
		}
	}
	return "Número de Conta / Referência", "100200300", []int64{10000, 25000, 50000, 100000}
}

// ListBillProviders devolve os fornecedores ativos de bill_providers (com fallback em memória dos 8 operadores moçambicanos) (N-05).
func (s *TopupService) ListBillProviders(ctx context.Context) ([]BillProvider, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT code,
		       name,
		       category,
		       COALESCE(fee_cents, 0),
		       COALESCE(min_amount_cents, 5000),
		       COALESCE(max_amount_cents, 5000000),
		       is_active
		FROM bill_providers
		WHERE is_active = TRUE
		ORDER BY name ASC
	`)
	if err != nil {
		return defaultMozambicanBillProviders(), nil
	}
	defer rows.Close()

	providers := make([]BillProvider, 0)
	for rows.Next() {
		var p BillProvider
		if scanErr := rows.Scan(
			&p.Code,
			&p.Name,
			&p.Category,
			&p.FeeCents,
			&p.MinAmountCents,
			&p.MaxAmountCents,
			&p.IsActive,
		); scanErr != nil {
			continue
		}
		p.Code = strings.ToUpper(strings.TrimSpace(p.Code))
		p.AccountLabel, p.Placeholder, p.SuggestedAmountsCents = defaultSuggestedByCode(p.Code)
		p.IsDemo = true
		providers = append(providers, p)
	}
	if len(providers) == 0 {
		return defaultMozambicanBillProviders(), nil
	}
	return providers, nil
}

func (s *TopupService) findBillProvider(ctx context.Context, providerCode string) (*BillProvider, error) {
	code := strings.ToUpper(strings.TrimSpace(providerCode))
	if code == "" {
		return nil, errors.New("provider_code é obrigatório")
	}
	list, _ := s.ListBillProviders(ctx)
	for i := range list {
		if list[i].Code == code {
			return &list[i], nil
		}
	}
	for _, fallback := range defaultMozambicanBillProviders() {
		if fallback.Code == code {
			cp := fallback
			return &cp, nil
		}
	}
	return nil, fmt.Errorf("fornecedor de serviço desconhecido ou inativo: %s", providerCode)
}

func validateAndDescribeBillAccount(p *BillProvider, rawAccount string) (cleanAcc, desc string, err error) {
	clean := strings.ToUpper(strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(rawAccount), " ", ""), "-", ""))
	if clean == "" {
		return "", "", errors.New("informe o número de contador, contrato ou cartão do cliente")
	}

	switch p.Code {
	case "EDM_CREDELEC":
		if (len(clean) < 9 || len(clean) > 13) || !isAllDigits(clean) {
			return "", "", errors.New("o número de contador EDM Credelec deve conter entre 9 e 13 dígitos numéricos")
		}
		return clean, "Contador EDM #" + clean, nil
	case "FIPAG", "AGUAS_MAPUTO":
		if len(clean) < 5 || len(clean) > 16 || !isAllDigits(clean) {
			return "", "", errors.New("o número de contrato FIPAG deve conter entre 5 e 16 dígitos numéricos")
		}
		return clean, "Contrato FIPAG #" + clean, nil
	case "DSTV", "GOTV", "ZAP":
		if len(clean) < 7 || len(clean) > 14 || !isAllDigits(clean) {
			return "", "", fmt.Errorf("o cartão/IUC %s deve conter entre 7 e 14 dígitos numéricos", p.Code)
		}
		return clean, fmt.Sprintf("Smartcard %s #%s", p.Code, clean), nil
	case "REVIMO_PORTAGENS", "PORTAGENS", "REVIMO":
		if len(clean) < 5 || len(clean) > 14 {
			return "", "", errors.New("informe uma matrícula (ex: AKZ123MC) ou Tag REVIMO válida")
		}
		return clean, "Tag / Matrícula REVIMO #" + clean, nil
	default:
		if len(clean) < 4 || len(clean) > 20 {
			return "", "", errors.New("número de conta inválido (deve ter entre 4 e 20 caracteres)")
		}
		return clean, fmt.Sprintf("%s #%s", p.Name, clean), nil
	}
}

func generateRandomDigits(length int) string {
	var b strings.Builder
	b.Grow(length)
	ten := big.NewInt(10)
	for i := 0; i < length; i++ {
		n, err := rand.Int(rand.Reader, ten)
		if err != nil {
			b.WriteByte('7')
			continue
		}
		b.WriteByte(byte('0' + n.Int64()))
	}
	return b.String()
}

func generateDemoBillReceiptToken(providerCode string, amountCents int64) (token, units string) {
	switch providerCode {
	case "EDM_CREDELEC":
		d := generateRandomDigits(20)
		formatted := fmt.Sprintf("%s-%s-%s-%s-%s", d[0:4], d[4:8], d[8:12], d[12:16], d[16:20])
		// Tarifa demo doméstica ~12,50 MT/kWh (1250 centavos/kWh) calculada exclusivamente com int64
		kwhTenths := (amountCents * 10) / 1250
		return formatted, fmt.Sprintf("%d.%d kWh", kwhTenths/10, kwhTenths%10)
	case "FIPAG", "AGUAS_MAPUTO":
		return fmt.Sprintf("FIPAG-%d-%s", time.Now().Year(), generateRandomDigits(8)), "Quitação de Fatura de Água"
	case "DSTV", "GOTV", "ZAP":
		return fmt.Sprintf("%s-%s", providerCode, generateRandomDigits(10)), "Subscrição TV Ativa (30 dias)"
	case "TVCABO":
		return fmt.Sprintf("TVC-%s", generateRandomDigits(9)), "Serviço Fibra/TV Renovado"
	default:
		return fmt.Sprintf("%s-%s", providerCode, generateRandomDigits(8)), "Pagamento Confirmado (Demo)"
	}
}

// LookupBillAccountDemo valida o formato do contador/contrato e devolve dados realistas de demonstração (N-05).
func (s *TopupService) LookupBillAccountDemo(ctx context.Context, providerCode, accountNumber string) (*BillAccountLookup, error) {
	prov, err := s.findBillProvider(ctx, providerCode)
	if err != nil {
		return nil, err
	}

	cleanAcc, desc, err := validateAndDescribeBillAccount(prov, accountNumber)
	if err != nil {
		return nil, err
	}

	return &BillAccountLookup{
		ProviderCode:          prov.Code,
		ProviderName:          prov.Name,
		Category:              prov.Category,
		AccountNumber:         cleanAcc,
		AccountDescription:    desc,
		CustomerName:          "Titular Demo Moçambique",
		Status:                "ACTIVE",
		FeeCents:              prov.FeeCents,
		MinAmountCents:        prov.MinAmountCents,
		MaxAmountCents:        prov.MaxAmountCents,
		SuggestedAmountsCents: prov.SuggestedAmountsCents,
		IsDemo:                true,
	}, nil
}

// PayBillDemo executa o pagamento atómico de serviço (FOR UPDATE NOWAIT ordenado por UUID),
// debita a carteira do utilizador, credita SYSTEM_ESCROW (principal) e SYSTEM_REVENUE (taxa),
// grava BILL_PAYMENT no ledger, regista em bill_payments e emite token/recibo realista (ex: 20 dígitos Credelec) (N-05).
func (s *TopupService) PayBillDemo(
	ctx context.Context,
	userID, walletID, providerCode, accountNumber string,
	amountCents int64,
	idempKey string,
) (*BillPaymentReceipt, error) {
	userID = strings.TrimSpace(userID)
	walletID = strings.TrimSpace(walletID)
	idempKey = strings.TrimSpace(idempKey)

	if userID == "" || walletID == "" {
		return nil, errors.New("user_id e wallet_id são obrigatórios")
	}
	if idempKey == "" {
		return nil, errors.New("cabeçalho X-Idempotency-Key é obrigatório")
	}

	if _, err := s.verifyPersonalWalletOwnership(ctx, userID, walletID); err != nil {
		return nil, err
	}

	prov, err := s.findBillProvider(ctx, providerCode)
	if err != nil {
		return nil, err
	}

	cleanAcc, accDesc, err := validateAndDescribeBillAccount(prov, accountNumber)
	if err != nil {
		return nil, err
	}

	if amountCents < prov.MinAmountCents {
		return nil, fmt.Errorf("o valor mínimo para %s é %s MT", prov.Name, formatMZN(prov.MinAmountCents))
	}
	if prov.MaxAmountCents > 0 && amountCents > prov.MaxAmountCents {
		return nil, fmt.Errorf("o valor máximo para %s é %s MT", prov.Name, formatMZN(prov.MaxAmountCents))
	}

	feeCents := prov.FeeCents
	if feeCents < 0 {
		feeCents = 0
	}
	totalPaidCents := amountCents + feeCents

	escrowID, err := s.getSystemEscrowWalletID(ctx)
	if err != nil {
		return nil, err
	}

	var revID string
	if feeCents > 0 {
		err = s.pool.QueryRow(ctx, `
			SELECT id::TEXT
			FROM wallets
			WHERE owner_type = 'SYSTEM_REVENUE'
			ORDER BY created_at ASC
			LIMIT 1
		`).Scan(&revID)
		if err != nil || strings.TrimSpace(revID) == "" {
			return nil, errors.New("carteira de receita SYSTEM_REVENUE não configurada")
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Bloqueio determinístico de todas as carteiras envolvidas ordenadas por UUID
	lockSet := map[string]bool{
		walletID: true,
		escrowID: true,
	}
	if feeCents > 0 && revID != "" {
		lockSet[revID] = true
	}
	lockIDs := make([]string, 0, len(lockSet))
	for id := range lockSet {
		lockIDs = append(lockIDs, id)
	}
	sort.Strings(lockIDs)

	balances := make(map[string]int64, len(lockIDs))
	for _, id := range lockIDs {
		var b int64
		if err := tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1::UUID FOR UPDATE NOWAIT", id).Scan(&b); err != nil {
			return nil, fmt.Errorf("carteira temporariamente ocupada: %w", err)
		}
		balances[id] = b
	}

	userBal := balances[walletID]
	if userBal < totalPaidCents {
		return nil, fmt.Errorf("saldo insuficiente (%s MT disponível para pagar %s MT)", formatMZN(userBal), formatMZN(totalPaidCents))
	}

	newUserBal := userBal - totalPaidCents
	if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2::UUID", newUserBal, walletID); err != nil {
		return nil, err
	}
	if escrowID != walletID {
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2::UUID", amountCents, escrowID); err != nil {
			return nil, err
		}
	}
	if feeCents > 0 && revID != "" && revID != walletID {
		if _, err := tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2::UUID", feeCents, revID); err != nil {
			return nil, err
		}
	}

	receiptToken, unitsDelivered := generateDemoBillReceiptToken(prov.Code, amountCents)
	now := time.Now().UTC()
	fp := computeTxFingerprint(idempKey, "BILL_PAYMENT", amountCents, now)
	purpose := fmt.Sprintf("Pagamento %s (%s)", prov.Name, accDesc)

	var ledgerTxID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference,
			purpose, channel, tx_fingerprint, created_at
		) VALUES ($1, 'BILL_PAYMENT', $2::UUID, $3::UUID, $4, $5, $6, $7, $8, 'WEB', $9, $10)
		RETURNING id::TEXT
	`, idempKey, walletID, escrowID, amountCents, feeCents, prov.Code, receiptToken, purpose, fp, now).Scan(&ledgerTxID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registar pagamento de serviço no livro-razão (verifique X-Idempotency-Key): %w", err)
	}

	if feeCents > 0 && revID != "" {
		feePurpose := fmt.Sprintf("Taxa de serviço %s (%s)", prov.Name, cleanAcc)
		if _, err := tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
				amount_cents, fee_cents, external_provider, external_reference,
				purpose, channel, created_at
			) VALUES ($1, 'FEE_REVENUE', $2::UUID, $3::UUID, $4, 0, $5, $6, $7, 'WEB', $8)
		`, idempKey+"_fee", walletID, revID, feeCents, prov.Code, receiptToken, feePurpose, now); err != nil {
			return nil, fmt.Errorf("falha ao registar taxa de pagamento de serviço: %w", err)
		}
	}

	customerName := "Titular Demo Moçambique"
	var billPayID string
	err = tx.QueryRow(ctx, `
		INSERT INTO bill_payments (
			user_id, wallet_id, provider_code, account_number, customer_name,
			amount_cents, fee_cents, receipt_token, ledger_tx_id, status
		) VALUES ($1::UUID, $2::UUID, $3, $4, $5, $6, $7, $8, $9::UUID, 'COMPLETED')
		RETURNING id::TEXT
	`, userID, walletID, prov.Code, cleanAcc, customerName, amountCents, feeCents, receiptToken, ledgerTxID).Scan(&billPayID)
	if err != nil {
		return nil, fmt.Errorf("falha ao gravar recibo em bill_payments: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	notifMsg := fmt.Sprintf("Pagaste %s MT em %s (%s). Código/Recibo: %s", formatMZN(totalPaidCents), prov.Name, cleanAcc, receiptToken)
	if unitsDelivered != "" && prov.Code == "EDM_CREDELEC" {
		notifMsg = fmt.Sprintf("Compra Credelec EDM de %s MT (%s) para %s. Código: %s", formatMZN(amountCents), unitsDelivered, cleanAcc, receiptToken)
	}
	s.CreateNotification(ctx, userID, "Serviço pago com sucesso", notifMsg, "TRANSACTION_BILL")

	return &BillPaymentReceipt{
		ID:              billPayID,
		TransactionID:   ledgerTxID,
		Fingerprint:     fp,
		ProviderCode:    prov.Code,
		ProviderName:    prov.Name,
		Category:        prov.Category,
		AccountNumber:   cleanAcc,
		CustomerName:    customerName,
		AmountCents:     amountCents,
		FeeCents:        feeCents,
		TotalPaidCents:  totalPaidCents,
		NewBalanceCents: newUserBal,
		ReceiptToken:    receiptToken,
		UnitsDelivered:  unitsDelivered,
		Status:          "COMPLETED",
		IsDemo:          true,
		CreatedAt:       now,
	}, nil
}
