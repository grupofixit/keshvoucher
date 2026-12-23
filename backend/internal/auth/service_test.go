// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package auth

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func TestVerifyUSSDPin(t *testing.T) {
	const pin = "4829"

	bcryptHash, err := bcrypt.GenerateFromPassword([]byte(pin), bcrypt.MinCost)
	if err != nil {
		t.Fatalf("falha ao gerar hash bcrypt para teste: %v", err)
	}

	shaSum := sha256.Sum256([]byte(pin))
	shaHexLower := hex.EncodeToString(shaSum[:])
	shaHexUpper := strings.ToUpper(shaHexLower)

	tests := []struct {
		name       string
		storedHash string
		plainPin   string
		want       bool
	}{
		{"bcrypt valid pin", string(bcryptHash), pin, true},
		{"bcrypt wrong pin", string(bcryptHash), "0000", false},
		{"legacy SHA-256 lower valid pin", shaHexLower, pin, true},
		{"legacy SHA-256 upper valid pin", shaHexUpper, pin, true},
		{"legacy SHA-256 wrong pin", shaHexLower, "9999", false},
		{"empty hash rejected", "", pin, false},
		{"empty plain pin rejected", string(bcryptHash), "", false},
		{"both empty rejected", "", "", false},
		{"malformed bcrypt hash rejected", "$2a$10$notavalidhash", pin, false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := VerifyUSSDPin(tc.storedHash, tc.plainPin)
			if got != tc.want {
				t.Errorf("VerifyUSSDPin() = %v, want %v", got, tc.want)
			}
		})
	}
}
