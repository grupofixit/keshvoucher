// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/base64"
	"strings"
	"testing"
)

func TestGenerator_LuhnValidationAndHashConsistency(t *testing.T) {
	gen := NewGenerator("enterprise-secret-key-2026")
	otherGen := NewGenerator("different-secret-key-2026")

	for i := 0; i < 25; i++ {
		pinData, err := gen.GeneratePin()
		if err != nil {
			t.Fatalf("erro inesperado ao gerar PIN: %v", err)
		}

		if len(pinData.RawPin) != 16 {
			t.Fatalf("esperado 16 dígitos, obtido %d", len(pinData.RawPin))
		}
		if pinData.RawPin[0] == '0' {
			t.Errorf("primeiro dígito do PIN não deve ser zero: %s", pinData.RawPin)
		}

		// CleanAndValidatePin deve aceitar PIN formatado e com espaços
		cleaned, ok := gen.CleanAndValidatePin("  " + pinData.FormattedPin + "  ")
		if !ok || cleaned != pinData.RawPin {
			t.Fatalf("CleanAndValidatePin falhou para %q: cleaned=%q ok=%v", pinData.FormattedPin, cleaned, ok)
		}

		// Consistência de hash entre PIN limpo e formatado
		hashFromRaw := gen.HashPin(pinData.RawPin)
		hashFromFormatted := gen.HashPin(pinData.FormattedPin)
		if hashFromRaw != pinData.PinHash || hashFromFormatted != pinData.PinHash {
			t.Errorf("inconsistência de HMAC-SHA256 para o mesmo PIN")
		}

		// Chaves diferentes devem gerar hashes diferentes
		if otherGen.HashPin(pinData.RawPin) == pinData.PinHash {
			t.Errorf("chaves distintas produziram o mesmo PinHash")
		}

		// Alterar o último dígito deve falhar no checksum de Luhn
		lastDigit := pinData.RawPin[15]
		tamperedLast := '0'
		if lastDigit == '0' {
			tamperedLast = '1'
		}
		tamperedPin := pinData.RawPin[:15] + string(tamperedLast)
		if _, valid := gen.CleanAndValidatePin(tamperedPin); valid {
			t.Errorf("PIN adulterado passou na validação de Luhn: %s", tamperedPin)
		}
	}

	// Tamanhos inválidos
	if _, ok := gen.CleanAndValidatePin("1234-5678"); ok {
		t.Error("PIN curto não deve ser aceite")
	}
	if _, ok := gen.CleanAndValidatePin("12345678901234567"); ok {
		t.Error("PIN com mais de 16 dígitos não deve ser aceite")
	}
}

func TestEncryptAES256GCM_RoundTrip(t *testing.T) {
	secret := []byte("keshvoucher-batch-master-secret")
	plaintext := []byte("serial,pin,amount_cents\nKSH-2026-10000001,1234-5678-9012-3456,50000\n")

	encoded, err := encryptAES256GCM(plaintext, secret)
	if err != nil {
		t.Fatalf("encryptAES256GCM falhou: %v", err)
	}
	if encoded == "" || strings.Contains(encoded, "KSH-2026-10000001") {
		t.Fatalf("payload encriptado inválido ou contém texto limpo")
	}

	// Desencriptar e verificar igualdade exata
	ciphertext, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		t.Fatalf("base64 inválido: %v", err)
	}

	key := sha256.Sum256(secret)
	block, err := aes.NewCipher(key[:])
	if err != nil {
		t.Fatalf("aes.NewCipher falhou: %v", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatalf("cipher.NewGCM falhou: %v", err)
	}
	nonceSize := gcm.NonceSize()
	if len(ciphertext) < nonceSize {
		t.Fatalf("ciphertext menor que o nonce: %d < %d", len(ciphertext), nonceSize)
	}

	decrypted, err := gcm.Open(nil, ciphertext[:nonceSize], ciphertext[nonceSize:], nil)
	if err != nil {
		t.Fatalf("falha ao desencriptar AES-256-GCM: %v", err)
	}
	if string(decrypted) != string(plaintext) {
		t.Fatalf("plaintext divergente: obtido %q, esperado %q", string(decrypted), string(plaintext))
	}

	// Desencriptar com chave errada deve falhar
	wrongKey := sha256.Sum256([]byte("wrong-secret"))
	wrongBlock, err := aes.NewCipher(wrongKey[:])
	if err != nil {
		t.Fatalf("aes.NewCipher (chave errada) falhou: %v", err)
	}
	wrongGCM, err := cipher.NewGCM(wrongBlock)
	if err != nil {
		t.Fatalf("cipher.NewGCM (chave errada) falhou: %v", err)
	}
	if _, err := wrongGCM.Open(nil, ciphertext[:nonceSize], ciphertext[nonceSize:], nil); err == nil {
		t.Fatal("esperado erro ao desencriptar com chave incorreta")
	}
}
