// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package fees

import "testing"

func TestComputeFeeInt64(t *testing.T) {
	tests := []struct {
		name     string
		gross    int64
		bps      int64
		fixed    int64
		wantFee  int64
		wantNet  int64
	}{
		{"M-Pesa 3% on 100 MT", 10000, 300, 0, 300, 9700},
		{"e-Mola 2.5% on 100 MT", 10000, 250, 0, 250, 9750},
		{"Half-up rounding 1% on 50 cents", 50, 100, 0, 1, 49},
		{"Fixed fee plus pct", 10000, 100, 200, 300, 9700},
		{"Fee capped at gross", 100, 10000, 500, 100, 0},
		{"Zero gross returns zero", 0, 300, 100, 0, 0},
		{"Negative bps clamped to zero", 10000, -50, 0, 0, 10000},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			gotFee, gotNet := ComputeFeeInt64(tc.gross, tc.bps, tc.fixed)
			if gotFee != tc.wantFee || gotNet != tc.wantNet {
				t.Fatalf("got (fee=%d, net=%d), want (fee=%d, net=%d)", gotFee, gotNet, tc.wantFee, tc.wantNet)
			}
			if gotFee+gotNet != tc.gross {
				t.Fatalf("invariant broken: fee(%d) + net(%d) != gross(%d)", gotFee, gotNet, tc.gross)
			}
		})
	}
}

func TestBpsToPercentString(t *testing.T) {
	if got := BpsToPercentString(300); got != "3.00" {
		t.Fatalf("got %q, want %q", got, "3.00")
	}
	if got := BpsToPercentString(250); got != "2.50" {
		t.Fatalf("got %q, want %q", got, "2.50")
	}
	if got := BpsToPercentString(5); got != "0.05" {
		t.Fatalf("got %q, want %q", got, "0.05")
	}
}
