// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package compliance

import "testing"

func TestCalculateVATInclusive(t *testing.T) {
	if MozambiqueVATBps != 1600 {
		t.Fatalf("esperado MozambiqueVATBps=1600, obtido %d", MozambiqueVATBps)
	}

	cases := []struct {
		name     string
		gross    int64
		wantBase int64
		wantVAT  int64
	}{
		{name: "zero", gross: 0, wantBase: 0, wantVAT: 0},
		{name: "negative", gross: -500, wantBase: 0, wantVAT: 0},
		{name: "exact_116", gross: 116, wantBase: 100, wantVAT: 16},
		{name: "exact_11600", gross: 11600, wantBase: 10000, wantVAT: 1600},
		{name: "exact_232", gross: 232, wantBase: 200, wantVAT: 32},
		{name: "one_centavo", gross: 1, wantBase: 1, wantVAT: 0},
		{name: "hundred_centavos", gross: 100, wantBase: 86, wantVAT: 14},
		{name: "thousand_centavos", gross: 1000, wantBase: 862, wantVAT: 138},
		{name: "ten_thousand_centavos", gross: 10000, wantBase: 8621, wantVAT: 1379},
		{name: "large_fee", gross: 1234567, wantBase: 1064282, wantVAT: 170285},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			base, vat := CalculateVATInclusive(tc.gross)
			if base != tc.wantBase || vat != tc.wantVAT {
				t.Fatalf("gross=%d: esperado (base=%d, vat=%d), obtido (base=%d, vat=%d)",
					tc.gross, tc.wantBase, tc.wantVAT, base, vat)
			}
			if tc.gross > 0 && base+vat != tc.gross {
				t.Fatalf("invariante violada para gross=%d: %d + %d != %d",
					tc.gross, base, vat, tc.gross)
			}
			if base < 0 || vat < 0 {
				t.Fatalf("valores negativos inesperados para gross=%d: base=%d vat=%d",
					tc.gross, base, vat)
			}
		})
	}
}
