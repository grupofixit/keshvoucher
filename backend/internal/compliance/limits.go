// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package compliance

import (
	"errors"
	"fmt"
	"strings"
)

// AntiPhishingNotice é o aviso obrigatório exibido ao utilizador em fluxos de emissão/resgate de KeshPin.
const AntiPhishingNotice = "O KeshPin equivale a dinheiro vivo. Nunca partilhe o código por telefone ou com terceiros."

// KYCTier define os limites transacionais e funcionalidades permitidas por nível de verificação KYC.
// Todos os valores monetários são expressos em centavos (int64): 100 centavos = 1 MZN.
type KYCTier struct {
	Code            string `json:"code"`
	Name            string `json:"name"`
	Description     string `json:"description"`
	MaxTxCents      int64  `json:"max_tx_cents"`
	MaxDailyCents   int64  `json:"max_daily_cents"`
	MaxMonthlyCents int64  `json:"max_monthly_cents"`
	AllowCashOut    bool   `json:"allow_cash_out"`
	AllowSplit      bool   `json:"allow_split"`
}

var (
	tier0 = KYCTier{
		Code:            "TIER_0",
		Name:            "Anónimo / Cash-to-Voucher",
		Description:     "Conta inicial sem verificação de PIN USSD nem documento de identificação.",
		MaxTxCents:      250000,  // 2.500 MT
		MaxDailyCents:   500000,  // 5.000 MT
		MaxMonthlyCents: 1500000, // 15.000 MT
		AllowCashOut:    false,
		AllowSplit:      false,
	}

	tier1 = KYCTier{
		Code:            "TIER_1",
		Name:            "Verificado Telemóvel + PIN USSD",
		Description:     "Utilizador com telemóvel verificado e PIN USSD ativo.",
		MaxTxCents:      1000000,  // 10.000 MT
		MaxDailyCents:   2500000,  // 25.000 MT
		MaxMonthlyCents: 10000000, // 100.000 MT
		AllowCashOut:    true,
		AllowSplit:      true,
	}

	tier2 = KYCTier{
		Code:            "TIER_2",
		Name:            "KYC Completo BI/NUIT / Agente / Merchant",
		Description:     "Conta com verificação completa (BI/NUIT) ou perfil comercial/administrativo autorizado.",
		MaxTxCents:      10000000,  // 100.000 MT
		MaxDailyCents:   50000000,  // 500.000 MT
		MaxMonthlyCents: 200000000, // 2.000.000 MT
		AllowCashOut:    true,
		AllowSplit:      true,
	}
)

// GetAllTiers devolve a lista ordenada dos níveis KYC suportados pela plataforma.
func GetAllTiers() []KYCTier {
	return []KYCTier{tier0, tier1, tier2}
}

// ResolveUserTier determina o nível KYC aplicável com base no papel, número de BI e existência de PIN USSD.
func ResolveUserTier(role, biNumber, ussdPinHash string) KYCTier {
	normalizedRole := strings.ToUpper(strings.TrimSpace(role))
	hasBI := strings.TrimSpace(biNumber) != ""
	hasUSSDPin := strings.TrimSpace(ussdPinHash) != ""

	switch normalizedRole {
	case "SUPER_ADMIN", "DEVELOPER", "AUDITOR", "AGENT_POS", "MERCHANT_ADMIN":
		return tier2
	}

	if hasBI {
		return tier2
	}
	if hasUSSDPin {
		return tier1
	}
	return tier0
}

// ValidateTxAmount valida se um montante em centavos respeita os limites por transação, diário e mensal do nível KYC.
func ValidateTxAmount(tier KYCTier, amountCents, dailyUsedCents, monthlyUsedCents int64) error {
	if amountCents <= 0 {
		return errors.New("o valor da transação deve ser superior a zero centavos")
	}
	if dailyUsedCents < 0 || monthlyUsedCents < 0 {
		return errors.New("os acumulados diário e mensal não podem ser negativos")
	}

	if amountCents > tier.MaxTxCents {
		return fmt.Errorf(
			"valor (%d centavos) excede o limite por transação do nível %s (%d centavos)",
			amountCents, tier.Code, tier.MaxTxCents,
		)
	}

	if amountCents > tier.MaxDailyCents-dailyUsedCents {
		return fmt.Errorf(
			"transação excede o limite diário do nível %s (usado: %d, solicitado: %d, limite: %d centavos)",
			tier.Code, dailyUsedCents, amountCents, tier.MaxDailyCents,
		)
	}

	if amountCents > tier.MaxMonthlyCents-monthlyUsedCents {
		return fmt.Errorf(
			"transação excede o limite mensal do nível %s (usado: %d, solicitado: %d, limite: %d centavos)",
			tier.Code, monthlyUsedCents, amountCents, tier.MaxMonthlyCents,
		)
	}

	return nil
}
