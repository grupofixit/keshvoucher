// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"strings"
	"testing"
)

func TestGenerator_GeneratePin(t *testing.T) {
	secretKey := "test_master_secret_key_123"
	gen := NewGenerator(secretKey)

	for i := 0; i < 50; i++ {
		pinData, err := gen.GeneratePin()
		if err != nil {
			t.Fatalf("Erro inesperado ao gerar PIN: %v", err)
		}

		// 1. Deve ter exatamente 16 dígitos numéricos
		if len(pinData.RawPin) != 16 {
			t.Errorf("Esperado 16 dígitos, obtido: %d (%s)", len(pinData.RawPin), pinData.RawPin)
		}

		// 2. Deve passar no Algoritmo de Luhn
		if !VerifyLuhn(pinData.RawPin) {
			t.Errorf("O PIN gerado falhou na validação de Luhn: %s", pinData.RawPin)
		}

		// 3. Formatação
		if len(pinData.FormattedPin) != 19 || !strings.Contains(pinData.FormattedPin, "-") {
			t.Errorf("Formatação incorreta: %s", pinData.FormattedPin)
		}

		// 4. Mascaramento
		if !strings.HasPrefix(pinData.MaskedPin, "****-****-****-") {
			t.Errorf("Máscara incorreta: %s", pinData.MaskedPin)
		}

		// 5. Serial number
		if !strings.HasPrefix(pinData.SerialNumber, "KSH-") {
			t.Errorf("Número de série fora do padrão: %s", pinData.SerialNumber)
		}

		// 6. PinHash deve ser SHA256 hex de 64 caracteres
		if len(pinData.PinHash) != 64 {
			t.Errorf("PinHash inválido: %s", pinData.PinHash)
		}
	}
}

func TestVerifyLuhn_KnownCases(t *testing.T) {
	// 79927398713 é válido pelo algoritmo de Luhn
	if !VerifyLuhn("79927398713") {
		t.Errorf("Esperado verdadeiro para número Luhn válido")
	}

	// Número alterado deve falhar
	if VerifyLuhn("79927398714") {
		t.Errorf("Esperado falso para número com checksum corrompido")
	}
}

