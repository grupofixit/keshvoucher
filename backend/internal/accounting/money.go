// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package accounting

import (
	"errors"
	"fmt"
	"math"
	"math/big"
	"sort"
	"strings"
)

// RoundingPolicyVersion identifica a política de arredondamento aplicada aos lançamentos.
const RoundingPolicyVersion = "ROUNDING_V1_HALF_UP"

var (
	ErrCurrencyMismatch = errors.New("moedas incompatíveis na operação")
	ErrNegativeMoney    = errors.New("valor monetário não pode ser negativo nesta operação")
	ErrInt64Overflow    = errors.New("overflow aritmético de int64 no cálculo monetário")
	ErrInvalidWeights   = errors.New("pesos inválidos para divisão")
)

// Money representa um valor monetário exato em unidades menores (centavos) sem ponto flutuante.
type Money struct {
	AmountCents int64  `json:"amount_cents"`
	Currency    string `json:"currency"`
}

// NewMoney cria um Money validando a moeda.
func NewMoney(cents int64, currency string) (Money, error) {
	c := strings.ToUpper(strings.TrimSpace(currency))
	if c == "" {
		c = "MZN"
	}
	return Money{AmountCents: cents, Currency: c}, nil
}

// Add soma dois valores Money com deteção explícita de overflow int64.
func (m Money) Add(other Money) (Money, error) {
	if m.Currency != other.Currency {
		return Money{}, ErrCurrencyMismatch
	}
	if (other.AmountCents > 0 && m.AmountCents > math.MaxInt64-other.AmountCents) ||
		(other.AmountCents < 0 && m.AmountCents < math.MinInt64-other.AmountCents) {
		return Money{}, ErrInt64Overflow
	}
	return Money{AmountCents: m.AmountCents + other.AmountCents, Currency: m.Currency}, nil
}

// Sub subtrai dois valores Money com deteção explícita de overflow int64.
func (m Money) Sub(other Money) (Money, error) {
	if m.Currency != other.Currency {
		return Money{}, ErrCurrencyMismatch
	}
	if (other.AmountCents < 0 && m.AmountCents > math.MaxInt64+other.AmountCents) ||
		(other.AmountCents > 0 && m.AmountCents < math.MinInt64+other.AmountCents) {
		return Money{}, ErrInt64Overflow
	}
	return Money{AmountCents: m.AmountCents - other.AmountCents, Currency: m.Currency}, nil
}

// ComputeFeeBps calcula taxa em pontos-base (bps) usando math/big e half-up rounding.
// Fórmula: floor((gross * bps + 5000) / 10000).
func ComputeFeeBps(gross Money, feeBps int64) (fee Money, net Money, err error) {
	if gross.AmountCents < 0 {
		return Money{}, Money{}, ErrNegativeMoney
	}
	if feeBps < 0 || feeBps > 10000 {
		return Money{}, Money{}, fmt.Errorf("fee_bps fora do intervalo [0, 10000]: %d", feeBps)
	}
	if gross.AmountCents == 0 || feeBps == 0 {
		return Money{AmountCents: 0, Currency: gross.Currency}, gross, nil
	}

	g := big.NewInt(gross.AmountCents)
	b := big.NewInt(feeBps)
	num := new(big.Int).Mul(g, b)
	num.Add(num, big.NewInt(5000))
	q := new(big.Int).Div(num, big.NewInt(10000))
	if !q.IsInt64() {
		return Money{}, Money{}, ErrInt64Overflow
	}
	feeCents := q.Int64()
	if feeCents > gross.AmountCents {
		feeCents = gross.AmountCents
	}
	return Money{AmountCents: feeCents, Currency: gross.Currency},
		Money{AmountCents: gross.AmountCents - feeCents, Currency: gross.Currency},
		nil
}

// CalculateVATInclusive decompõe um valor bruto com IVA de 16% incluído:
// iva = round_half_up(bruto * 16 / 116), base = bruto - iva.
// Exemplo: 1500 centavos -> iva = 207, base = 1293.
func CalculateVATInclusive(gross Money) (base Money, vat Money, err error) {
	if gross.AmountCents < 0 {
		return Money{}, Money{}, ErrNegativeMoney
	}
	if gross.AmountCents == 0 {
		return Money{0, gross.Currency}, Money{0, gross.Currency}, nil
	}

	g := big.NewInt(gross.AmountCents)
	num := new(big.Int).Mul(g, big.NewInt(16))
	num.Add(num, big.NewInt(58))
	q := new(big.Int).Div(num, big.NewInt(116))
	if !q.IsInt64() {
		return Money{}, Money{}, ErrInt64Overflow
	}
	vatCents := q.Int64()
	return Money{AmountCents: gross.AmountCents - vatCents, Currency: gross.Currency},
		Money{AmountCents: vatCents, Currency: gross.Currency},
		nil
}

// SplitLargestRemainder divide total pelas proporções (weights) usando o método dos maiores restos
// (Hamilton) com math/big nos cálculos intermédios. Garante que a soma das partes == total.
func SplitLargestRemainder(total Money, weights []int64) ([]Money, error) {
	if total.AmountCents < 0 {
		return nil, ErrNegativeMoney
	}
	if len(weights) == 0 {
		return nil, ErrInvalidWeights
	}

	sumWeights := new(big.Int)
	for _, w := range weights {
		if w < 0 {
			return nil, ErrInvalidWeights
		}
		sumWeights.Add(sumWeights, big.NewInt(w))
	}
	if sumWeights.Sign() <= 0 {
		return nil, ErrInvalidWeights
	}

	type share struct {
		idx int
		q   int64
		rem *big.Int
	}

	shares := make([]share, len(weights))
	totalBig := big.NewInt(total.AmountCents)
	var allocated int64

	for i, w := range weights {
		prod := new(big.Int).Mul(totalBig, big.NewInt(w))
		qBig, rBig := new(big.Int).QuoRem(prod, sumWeights, new(big.Int))
		if !qBig.IsInt64() {
			return nil, ErrInt64Overflow
		}
		q := qBig.Int64()
		if allocated > math.MaxInt64-q {
			return nil, ErrInt64Overflow
		}
		allocated += q
		shares[i] = share{idx: i, q: q, rem: rBig}
	}

	leftover := total.AmountCents - allocated
	order := make([]int, len(weights))
	for i := range order {
		order[i] = i
	}
	sort.Slice(order, func(a, b int) bool {
		ia, ib := order[a], order[b]
		cmp := shares[ia].rem.Cmp(shares[ib].rem)
		if cmp != 0 {
			return cmp > 0
		}
		return ia < ib
	})

	for i := int64(0); i < leftover; i++ {
		idx := order[i]
		if shares[idx].q == math.MaxInt64 {
			return nil, ErrInt64Overflow
		}
		shares[idx].q++
	}

	out := make([]Money, len(weights))
	for i, s := range shares {
		out[i] = Money{AmountCents: s.q, Currency: total.Currency}
	}
	return out, nil
}
