// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var pinCleanRegex = regexp.MustCompile(`[^0-9]`)

// Generator gera e valida PINs criptográficos KeshVoucher
type Generator struct {
	secretKey []byte
}

func NewGenerator(secretKey string) *Generator {
	return &Generator{
		secretKey: []byte(secretKey),
	}
}

type GeneratedVoucherPin struct {
	RawPin       string // 16 dígitos sem hífen: 1234567812345678
	FormattedPin string // Formatado: 1234-5678-1234-5678
	MaskedPin    string // Mascarado: ****-****-****-5678
	PinHash      string // HMAC-SHA256 para busca na BD
	SerialNumber string // Ex: KSH-2026-98124501
}

// GeneratePin gera um PIN seguro de 16 dígitos onde o 16º dígito é o checksum de Luhn
func (g *Generator) GeneratePin() (*GeneratedVoucherPin, error) {
	// 1. Gerar os primeiros 15 dígitos aleatórios seguros
	digits := make([]int, 15)
	// O primeiro dígito deve ser de 1 a 9 para evitar zeros à esquerda
	n, err := rand.Int(rand.Reader, big.NewInt(9))
	if err != nil {
		return nil, fmt.Errorf("falha de entropia segura: %w", err)
	}
	digits[0] = int(n.Int64()) + 1

	for i := 1; i < 15; i++ {
		n, err := rand.Int(rand.Reader, big.NewInt(10))
		if err != nil {
			return nil, fmt.Errorf("falha de entropia segura: %w", err)
		}
		digits[i] = int(n.Int64())
	}

	// 2. Calcular o 16º dígito via Algoritmo de Luhn
	checkDigit := CalculateLuhnChecksum(digits)

	// 3. Montar a string do PIN de 16 dígitos
	var sb strings.Builder
	for _, d := range digits {
		sb.WriteString(strconv.Itoa(d))
	}
	sb.WriteString(strconv.Itoa(checkDigit))
	rawPin := sb.String()

	// 4. Formatar para exibição XXXX-XXXX-XXXX-XXXX
	formattedPin := fmt.Sprintf("%s-%s-%s-%s", rawPin[0:4], rawPin[4:8], rawPin[8:12], rawPin[12:16])

	// 5. Mascarar ****-****-****-XXXX
	maskedPin := fmt.Sprintf("****-****-****-%s", rawPin[12:16])

	// 6. Calcular HMAC-SHA256 para armazenamento indexado
	pinHash := g.HashPin(rawPin)

	// 7. Gerar Número de Série Único
	serialNumber, err := g.GenerateSerialNumber()
	if err != nil {
		return nil, err
	}

	return &GeneratedVoucherPin{
		RawPin:       rawPin,
		FormattedPin: formattedPin,
		MaskedPin:    maskedPin,
		PinHash:      pinHash,
		SerialNumber: serialNumber,
	}, nil
}

// HashPin calcula o HMAC-SHA256 do PIN para indexação segura
func (g *Generator) HashPin(rawPin string) string {
	cleanPin := pinCleanRegex.ReplaceAllString(rawPin, "")
	h := hmac.New(sha256.New, g.secretKey)
	h.Write([]byte(cleanPin))
	return hex.EncodeToString(h.Sum(nil))
}

// CleanAndValidatePin limpa espaços/hífens e valida o checksum de Luhn
func (g *Generator) CleanAndValidatePin(inputPin string) (string, bool) {
	clean := pinCleanRegex.ReplaceAllString(inputPin, "")
	if len(clean) != 16 {
		return "", false
	}
	return clean, VerifyLuhn(clean)
}

// GenerateSerialNumber gera um identificador público seguro no padrão KSH-YYYY-XXXXXXXX
func (g *Generator) GenerateSerialNumber() (string, error) {
	year := time.Now().Year()
	n, err := rand.Int(rand.Reader, big.NewInt(90000000))
	if err != nil {
		return "", err
	}
	randomPart := n.Int64() + 10000000 // Garante 8 dígitos
	return fmt.Sprintf("KSH-%d-%08d", year, randomPart), nil
}

// CalculateLuhnChecksum calcula o dígito verificador para um array de 15 dígitos
func CalculateLuhnChecksum(digits []int) int {
	sum := 0
	// Da direita para a esquerda (começando no 15º dígito, índice 14)
	for i := len(digits) - 1; i >= 0; i-- {
		d := digits[i]
		// Em 16 dígitos, as posições ímpares (contando da direita) serão multiplicadas por 2
		if (len(digits)-i)%2 != 0 {
			d *= 2
			if d > 9 {
				d -= 9
			}
		}
		sum += d
	}
	checkDigit := (10 - (sum % 10)) % 10
	return checkDigit
}

// VerifyLuhn valida se uma string numérica é matematicamente válida pelo Algoritmo de Luhn
func VerifyLuhn(pin string) bool {
	if len(pin) < 2 {
		return false
	}
	sum := 0
	alternate := false
	for i := len(pin) - 1; i >= 0; i-- {
		n, err := strconv.Atoi(string(pin[i]))
		if err != nil {
			return false
		}
		if alternate {
			n *= 2
			if n > 9 {
				n -= 9
			}
		}
		sum += n
		alternate = !alternate
	}
	return sum%10 == 0
}

