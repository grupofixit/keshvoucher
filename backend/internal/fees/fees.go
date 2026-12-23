// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package fees

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// FeeConfig representa a configuração de taxa de uma operadora/provedor.
// Internamente os cálculos usam exclusivamente basis points inteiros (100 bps = 1.00%).
type FeeConfig struct {
	Provider      string `json:"provider"`
	Name          string `json:"name"`
	FeeBps        int64  `json:"fee_bps"`        // Ex: 300 = 3.00%
	FeePercentage string `json:"fee_percentage"` // Representação decimal exata (ex: "3.00")
	FixedFeeCents int64  `json:"fixed_fee_cents"`
	IsActive      bool   `json:"is_active"`
}

type FeeCalculation struct {
	Provider      string `json:"provider"`
	GrossAmount   int64  `json:"gross_amount_cents"`
	FeeBps        int64  `json:"fee_bps"`
	FeePercentage string `json:"fee_percentage"`
	FeeAmount     int64  `json:"fee_amount_cents"`
	NetAmount     int64  `json:"net_amount_cents"`
}

type FeeService struct {
	pool *pgxpool.Pool
}

func NewFeeService(pool *pgxpool.Pool) *FeeService {
	return &FeeService{pool: pool}
}

// BpsToPercentString formata basis points inteiros como string decimal exata (ex: 300 -> "3.00", 250 -> "2.50")
func BpsToPercentString(bps int64) string {
	whole := bps / 100
	frac := bps % 100
	if frac < 0 {
		frac = -frac
	}
	return fmt.Sprintf("%d.%02d", whole, frac)
}

// ComputeFeeInt64 calcula a taxa em centavos usando estritamente aritmética inteira (half-up rounding).
// Exemplo: gross=10000 (100.00 MT), feeBps=300 (3.00%), fixedFee=0 -> fee=300 (3.00 MT), net=9700.
func ComputeFeeInt64(grossAmountCents, feeBps, fixedFeeCents int64) (feeCents, netCents int64) {
	if grossAmountCents <= 0 {
		return 0, 0
	}
	if feeBps < 0 {
		feeBps = 0
	}
	if feeBps > 10000 {
		feeBps = 10000
	}
	if fixedFeeCents < 0 {
		fixedFeeCents = 0
	}

	// Half-up rounding sem float64: (gross * bps + 5000) / 10000
	pctFee := (grossAmountCents*feeBps + 5000) / 10000
	feeCents = pctFee + fixedFeeCents
	if feeCents > grossAmountCents {
		feeCents = grossAmountCents
	}
	netCents = grossAmountCents - feeCents
	return feeCents, netCents
}

// GetFees retorna todas as taxas configuradas
func (s *FeeService) GetFees(ctx context.Context) ([]FeeConfig, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT provider, name, ROUND(fee_percentage * 100)::BIGINT, fixed_fee_cents, is_active
		FROM fee_configurations
		ORDER BY provider ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []FeeConfig{}
	for rows.Next() {
		var f FeeConfig
		if err := rows.Scan(&f.Provider, &f.Name, &f.FeeBps, &f.FixedFeeCents, &f.IsActive); err == nil {
			f.FeePercentage = BpsToPercentString(f.FeeBps)
			list = append(list, f)
		}
	}
	return list, nil
}

// UpdateFeeBps atualiza ou define a taxa usando basis points inteiros (0 a 10000).
func (s *FeeService) UpdateFeeBps(ctx context.Context, provider string, feeBps int64, fixedFeeCents int64, isActive bool) error {
	if feeBps < 0 || feeBps > 10000 {
		return fmt.Errorf("fee_bps deve estar entre 0 e 10000 (0.00%% a 100.00%%)")
	}
	if fixedFeeCents < 0 {
		return fmt.Errorf("fixed_fee_cents não pode ser negativo")
	}

	percentStr := BpsToPercentString(feeBps)
	_, err := s.pool.Exec(ctx, `
		INSERT INTO fee_configurations (provider, name, fee_percentage, fixed_fee_cents, is_active, updated_at)
		VALUES ($1, $1, $2::NUMERIC(5,2), $3, $4, NOW())
		ON CONFLICT (provider) DO UPDATE
		SET fee_percentage = EXCLUDED.fee_percentage,
		    fixed_fee_cents = EXCLUDED.fixed_fee_cents,
		    is_active = EXCLUDED.is_active,
		    updated_at = NOW()
	`, provider, percentStr, fixedFeeCents, isActive)
	return err
}

// CalculateFee calcula a taxa exata em centavos inteiros para uma operadora ou canal.
func (s *FeeService) CalculateFee(ctx context.Context, provider string, grossAmountCents int64) (*FeeCalculation, error) {
	var feeBps int64 = 300 // Padrão M-Pesa 3.00%
	var fixedFee int64 = 0

	_ = s.pool.QueryRow(ctx, `
		SELECT ROUND(fee_percentage * 100)::BIGINT, fixed_fee_cents
		FROM fee_configurations
		WHERE provider = $1 AND is_active = TRUE
	`, provider).Scan(&feeBps, &fixedFee)

	feeAmount, netAmount := ComputeFeeInt64(grossAmountCents, feeBps, fixedFee)

	return &FeeCalculation{
		Provider:      provider,
		GrossAmount:   grossAmountCents,
		FeeBps:        feeBps,
		FeePercentage: BpsToPercentString(feeBps),
		FeeAmount:     feeAmount,
		NetAmount:     netAmount,
	}, nil
}
