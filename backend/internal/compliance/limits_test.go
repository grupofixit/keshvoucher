// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package compliance

import "testing"

func TestGetAllTiers(t *testing.T) {
	tiers := GetAllTiers()
	if len(tiers) != 3 {
		t.Fatalf("esperado 3 níveis KYC, obtido %d", len(tiers))
	}

	if tiers[0].Code != "TIER_0" || tiers[0].MaxTxCents != 250000 || tiers[0].MaxDailyCents != 500000 || tiers[0].MaxMonthlyCents != 1500000 || tiers[0].AllowCashOut || tiers[0].AllowSplit {
		t.Errorf("definição inválida de TIER_0: %+v", tiers[0])
	}
	if tiers[1].Code != "TIER_1" || tiers[1].MaxTxCents != 1000000 || tiers[1].MaxDailyCents != 2500000 || tiers[1].MaxMonthlyCents != 10000000 || !tiers[1].AllowCashOut || !tiers[1].AllowSplit {
		t.Errorf("definição inválida de TIER_1: %+v", tiers[1])
	}
	if tiers[2].Code != "TIER_2" || tiers[2].MaxTxCents != 10000000 || tiers[2].MaxDailyCents != 50000000 || tiers[2].MaxMonthlyCents != 200000000 || !tiers[2].AllowCashOut || !tiers[2].AllowSplit {
		t.Errorf("definição inválida de TIER_2: %+v", tiers[2])
	}

	if AntiPhishingNotice == "" {
		t.Error("AntiPhishingNotice não pode estar vazio")
	}
}

func TestResolveUserTier(t *testing.T) {
	tests := []struct {
		name        string
		role        string
		biNumber    string
		ussdPinHash string
		wantCode    string
	}{
		{"Consumer anonymous", "CONSUMER", "", "", "TIER_0"},
		{"Consumer whitespace only", "CONSUMER", "   ", "  ", "TIER_0"},
		{"Consumer with USSD PIN", "CONSUMER", "", "$2a$10$hash", "TIER_1"},
		{"Consumer with BI", "CONSUMER", "110100123456A", "", "TIER_2"},
		{"Consumer with BI and USSD PIN", "CONSUMER", "110100123456A", "$2a$10$hash", "TIER_2"},
		{"Agent POS without BI", "AGENT_POS", "", "", "TIER_2"},
		{"Merchant admin without BI", "MERCHANT_ADMIN", "", "", "TIER_2"},
		{"Super admin lowercase", "super_admin", "", "", "TIER_2"},
		{"Empty role defaults to TIER_0", "", "", "", "TIER_0"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := ResolveUserTier(tc.role, tc.biNumber, tc.ussdPinHash)
			if got.Code != tc.wantCode {
				t.Errorf("got tier %s, want %s", got.Code, tc.wantCode)
			}
		})
	}
}

func TestValidateTxAmount(t *testing.T) {
	tiers := GetAllTiers()
	t0, t1, t2 := tiers[0], tiers[1], tiers[2]

	tests := []struct {
		name         string
		tier         KYCTier
		amountCents  int64
		dailyUsed    int64
		monthlyUsed  int64
		wantErr      bool
	}{
		{"Zero amount rejected", t0, 0, 0, 0, true},
		{"Negative amount rejected", t0, -100, 0, 0, true},
		{"Negative daily used rejected", t0, 100, -1, 0, true},
		{"Negative monthly used rejected", t0, 100, 0, -1, true},

		{"TIER_0 exact max tx allowed", t0, 250000, 0, 0, false},
		{"TIER_0 max tx + 1 cent rejected", t0, 250001, 0, 0, true},
		{"TIER_0 exact daily limit allowed", t0, 250000, 250000, 250000, false},
		{"TIER_0 daily limit + 1 cent rejected", t0, 250000, 250001, 250001, true},
		{"TIER_0 exact monthly limit allowed", t0, 200000, 0, 1300000, false},
		{"TIER_0 monthly limit + 1 cent rejected", t0, 200001, 0, 1300000, true},

		{"TIER_1 exact max tx allowed", t1, 1000000, 0, 0, false},
		{"TIER_1 max tx + 1 cent rejected", t1, 1000001, 0, 0, true},
		{"TIER_1 exact daily limit allowed", t1, 500000, 2000000, 2000000, false},
		{"TIER_1 daily limit + 1 cent rejected", t1, 500001, 2000000, 2000000, true},
		{"TIER_1 monthly limit exceeded", t1, 100000, 0, 9950000, true},

		{"TIER_2 exact max tx allowed", t2, 10000000, 0, 0, false},
		{"TIER_2 max tx + 1 cent rejected", t2, 10000001, 0, 0, true},
		{"TIER_2 exact daily limit allowed", t2, 10000000, 40000000, 40000000, false},
		{"TIER_2 daily limit + 1 cent rejected", t2, 10000000, 40000001, 40000001, true},
		{"TIER_2 exact monthly limit allowed", t2, 10000000, 0, 190000000, false},
		{"TIER_2 monthly limit + 1 cent rejected", t2, 10000000, 0, 190000001, true},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			err := ValidateTxAmount(tc.tier, tc.amountCents, tc.dailyUsed, tc.monthlyUsed)
			if (err != nil) != tc.wantErr {
				t.Errorf("ValidateTxAmount() error = %v, wantErr = %v", err, tc.wantErr)
			}
		})
	}
}
