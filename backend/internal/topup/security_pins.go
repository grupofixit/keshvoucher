// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

// TxPinSettings representa o estado de configuração de PINs de transação e NFC do utilizador.
type TxPinSettings struct {
	HasTxPin        bool `json:"has_tx_pin"`
	HasSendPin      bool `json:"has_send_pin"`
	HasCardPin      bool `json:"has_card_pin"`
	HasUSSDPin      bool `json:"has_ussd_pin"`
	NFCTapEnabled   bool `json:"nfc_tap_enabled"`
	RequirePinOnTap bool `json:"require_pin_on_tap"`
}

// NearbyNFCCard representa um cartão virtual elegível para descoberta por aproximação (NFC/Tap) com nome mascarado.
type NearbyNFCCard struct {
	CardID            string `json:"card_id"`
	BarcodeValue      string `json:"barcode_value"`
	MaskedName        string `json:"masked_name"`
	AccountType       string `json:"account_type"`
	Role              string `json:"role"`
	VerificationBadge string `json:"verification_badge"`
	NFCTag            string `json:"nfc_tag"`
}

func isAllDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func isFourDigitPin(pin string) bool {
	return len(pin) == 4 && isAllDigits(pin)
}

// MaskFullName mantém a primeira palavra completa e mascara os caracteres interiores de cada palavra seguinte com '*',
// mantendo apenas o primeiro e último rune (suporta UTF-8).
// Exemplos:
//   - "Abdu Assane Adamo Domingos" -> "Abdu A****e A***o D******s"
//   - "Ana Jo" -> "Ana J*"
//   - "Ana A" -> "Ana A"
func MaskFullName(fullName string) string {
	words := strings.Fields(fullName)
	if len(words) == 0 {
		return ""
	}
	masked := make([]string, len(words))
	masked[0] = words[0]
	for i := 1; i < len(words); i++ {
		runes := []rune(words[i])
		n := len(runes)
		switch {
		case n <= 1:
			masked[i] = words[i]
		case n == 2:
			masked[i] = string(runes[0]) + "*"
		default:
			masked[i] = string(runes[0]) + strings.Repeat("*", n-2) + string(runes[n-1])
		}
	}
	return strings.Join(masked, " ")
}

// DigitsOnlyKeshID remove prefixos como KSH-CUST-, KSH-AGENT-, KSH-MERCH-, KSH-ADM- e devolve apenas os dígitos.
func DigitsOnlyKeshID(keshID string) string {
	s := strings.ToUpper(strings.TrimSpace(keshID))
	for _, prefix := range []string{"KSH-CUST-", "KSH-AGENT-", "KSH-MERCH-", "KSH-ADM-"} {
		s = strings.TrimPrefix(s, prefix)
	}
	var b strings.Builder
	b.Grow(len(s))
	for i := 0; i < len(s); i++ {
		if s[i] >= '0' && s[i] <= '9' {
			b.WriteByte(s[i])
		}
	}
	return b.String()
}

func verifyPinHash(storedHash, plainPin string) bool {
	storedHash = strings.TrimSpace(storedHash)
	if storedHash == "" {
		return false
	}
	if strings.HasPrefix(storedHash, "$2") {
		return bcrypt.CompareHashAndPassword([]byte(storedHash), []byte(plainPin)) == nil
	}
	// Compatibilidade com hash legado SHA-256 hex
	sum := sha256.Sum256([]byte(plainPin))
	hexSum := strings.ToLower(hex.EncodeToString(sum[:]))
	storedLower := strings.ToLower(storedHash)
	if len(hexSum) != len(storedLower) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(hexSum), []byte(storedLower)) == 1
}

// GetTxPinSettings devolve a configuração atual de PINs de transação e NFC do utilizador.
func (s *TopupService) GetTxPinSettings(ctx context.Context, userID string) (*TxPinSettings, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	var txHash, sendHash, cardHash, ussdHash string
	var nfcTapEnabled, requirePinOnTap bool
	err := s.pool.QueryRow(ctx, `
		SELECT
			COALESCE(tx_pin_hash, ''),
			COALESCE(pin_send_hash, ''),
			COALESCE(pin_card_hash, ''),
			COALESCE(ussd_pin_hash, ''),
			COALESCE(nfc_tap_enabled, TRUE),
			COALESCE(require_pin_on_tap, TRUE)
		FROM users
		WHERE id = $1
	`, userID).Scan(&txHash, &sendHash, &cardHash, &ussdHash, &nfcTapEnabled, &requirePinOnTap)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("utilizador não encontrado")
		}
		return nil, fmt.Errorf("erro ao obter configurações de PIN: %w", err)
	}

	return &TxPinSettings{
		HasTxPin:        txHash != "",
		HasSendPin:      sendHash != "",
		HasCardPin:      cardHash != "",
		HasUSSDPin:      ussdHash != "",
		NFCTapEnabled:   nfcTapEnabled,
		RequirePinOnTap: requirePinOnTap,
	}, nil
}

// SaveTxPinSettings guarda/atualiza PINs (TX, SEND, CARD) com bcrypt e/ou preferências NFC do utilizador.
func (s *TopupService) SaveTxPinSettings(ctx context.Context, userID, pinType, plainPin string, nfcTapEnabled, requirePinOnTap *bool) (*TxPinSettings, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	pinType = strings.ToUpper(strings.TrimSpace(pinType))
	switch pinType {
	case "", "TX", "SEND", "CARD":
	default:
		return nil, errors.New("tipo de PIN inválido (use TX, SEND ou CARD)")
	}

	plainPin = strings.TrimSpace(plainPin)
	if plainPin != "" {
		if !isFourDigitPin(plainPin) {
			return nil, errors.New("o PIN deve conter exatamente 4 dígitos numéricos")
		}
		hashedBytes, err := bcrypt.GenerateFromPassword([]byte(plainPin), bcrypt.DefaultCost)
		if err != nil {
			return nil, fmt.Errorf("falha ao encriptar PIN: %w", err)
		}
		hashed := string(hashedBytes)

		var col string
		switch pinType {
		case "", "TX":
			col = "tx_pin_hash"
		case "SEND":
			col = "pin_send_hash"
		case "CARD":
			col = "pin_card_hash"
		}

		tag, err := s.pool.Exec(ctx, fmt.Sprintf(`
			UPDATE users SET %s = $1, updated_at = NOW() WHERE id = $2
		`, col), hashed, userID)
		if err != nil {
			return nil, fmt.Errorf("falha ao guardar PIN: %w", err)
		}
		if tag.RowsAffected() == 0 {
			return nil, errors.New("utilizador não encontrado")
		}
	}

	if nfcTapEnabled != nil {
		if _, err := s.pool.Exec(ctx, `
			UPDATE users SET nfc_tap_enabled = $1, updated_at = NOW() WHERE id = $2
		`, *nfcTapEnabled, userID); err != nil {
			return nil, fmt.Errorf("falha ao atualizar preferência NFC Tap: %w", err)
		}
	}

	if requirePinOnTap != nil {
		if _, err := s.pool.Exec(ctx, `
			UPDATE users SET require_pin_on_tap = $1, updated_at = NOW() WHERE id = $2
		`, *requirePinOnTap, userID); err != nil {
			return nil, fmt.Errorf("falha ao atualizar preferência de PIN no Tap: %w", err)
		}
	}

	return s.GetTxPinSettings(ctx, userID)
}

// VerifyTxPin valida o PIN de 4 dígitos seguindo a ordem de fallback:
// específico (pin_send_hash / pin_card_hash) -> tx_pin_hash -> ussd_pin_hash.
// Suporta hashes bcrypt ($2...) e SHA-256 hex legado.
func (s *TopupService) VerifyTxPin(ctx context.Context, userID, pinType, plainPin string) (bool, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return false, errors.New("user_id obrigatório")
	}
	plainPin = strings.TrimSpace(plainPin)
	if !isFourDigitPin(plainPin) {
		return false, nil
	}

	var txHash, sendHash, cardHash, ussdHash string
	err := s.pool.QueryRow(ctx, `
		SELECT
			COALESCE(tx_pin_hash, ''),
			COALESCE(pin_send_hash, ''),
			COALESCE(pin_card_hash, ''),
			COALESCE(ussd_pin_hash, '')
		FROM users
		WHERE id = $1
	`, userID).Scan(&txHash, &sendHash, &cardHash, &ussdHash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, errors.New("utilizador não encontrado")
		}
		return false, fmt.Errorf("erro ao verificar PIN: %w", err)
	}

	pinType = strings.ToUpper(strings.TrimSpace(pinType))
	switch pinType {
	case "SEND":
		if sendHash != "" {
			return verifyPinHash(sendHash, plainPin), nil
		}
	case "CARD":
		if cardHash != "" {
			return verifyPinHash(cardHash, plainPin), nil
		}
	}

	if txHash != "" {
		return verifyPinHash(txHash, plainPin), nil
	}
	if ussdHash != "" {
		return verifyPinHash(ussdHash, plainPin), nil
	}
	return false, nil
}

// ListNearbyNFCCards devolve até 20 cartões virtuais ACTIVE de outros utilizadores com NFC Tap ativado,
// mascarando o nome do titular através de MaskFullName.
func (s *TopupService) ListNearbyNFCCards(ctx context.Context, excludeWalletID string) ([]NearbyNFCCard, error) {
	excludeWalletID = strings.TrimSpace(excludeWalletID)

	rows, err := s.pool.Query(ctx, `
		SELECT
			vc.id,
			vc.barcode_value,
			vc.cardholder_name,
			COALESCE(u.account_type, 'PERSONAL'),
			COALESCE(u.role, 'CONSUMER'),
			COALESCE(u.verification_badge, 'NONE'),
			vc.nfc_tag
		FROM virtual_cards vc
		JOIN users u ON u.id = vc.user_id
		WHERE vc.status = 'ACTIVE'
		  AND COALESCE(u.nfc_tap_enabled, TRUE) = TRUE
		  AND ($1 = '' OR vc.wallet_id::TEXT <> $1)
		ORDER BY vc.updated_at DESC
		LIMIT 20
	`, excludeWalletID)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar cartões NFC próximos: %w", err)
	}
	defer rows.Close()

	cards := make([]NearbyNFCCard, 0)
	for rows.Next() {
		var c NearbyNFCCard
		var fullName string
		if err := rows.Scan(
			&c.CardID,
			&c.BarcodeValue,
			&fullName,
			&c.AccountType,
			&c.Role,
			&c.VerificationBadge,
			&c.NFCTag,
		); err != nil {
			return nil, err
		}
		// Estabelecimentos, comerciantes, agentes e contas empresariais mostram o nome completo sem máscara
		isEstablishment := c.Role == "MERCHANT_ADMIN" ||
			c.Role == "AGENT_POS" ||
			c.Role == "SUPER_ADMIN" ||
			c.AccountType == "BUSINESS" ||
			c.AccountType == "VERIFIED_BUSINESS" ||
			c.AccountType == "AGENT" ||
			c.AccountType == "ENTERPRISE"
		if isEstablishment {
			c.MaskedName = strings.TrimSpace(fullName)
		} else {
			c.MaskedName = MaskFullName(fullName)
		}
		cards = append(cards, c)
	}
	return cards, rows.Err()
}
