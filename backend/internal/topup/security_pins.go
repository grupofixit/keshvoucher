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
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
)

// MandatoryPinThresholdCents define o patamar (1.500,00 MT = 150.000 centavos)
// acima do qual a confirmação por PIN de 4 dígitos é SEMPRE obrigatória.
const MandatoryPinThresholdCents int64 = 150000

// TxPinSettings representa o estado de configuração de PINs de transação, NFC e limites por operação do utilizador.
type TxPinSettings struct {
	HasTxPin                   bool  `json:"has_tx_pin"`
	HasSendPin                 bool  `json:"has_send_pin"`
	HasCardPin                 bool  `json:"has_card_pin"`
	HasUSSDPin                 bool  `json:"has_ussd_pin"`
	NFCTapEnabled              bool  `json:"nfc_tap_enabled"`
	RequirePinOnTap            bool  `json:"require_pin_on_tap"`
	RequirePinNormal           bool  `json:"require_pin_normal"`
	RequirePinCard             bool  `json:"require_pin_card"`
	RequirePinNFC              bool  `json:"require_pin_nfc"`
	LimitNormalCents           int64 `json:"limit_normal_cents"`
	LimitCardCents             int64 `json:"limit_card_cents"`
	LimitNFCCents              int64 `json:"limit_nfc_cents"`
	MandatoryPinThresholdCents int64 `json:"mandatory_pin_threshold_cents"`
}

// TxPinLimitsUpdate representa o payload de atualização de limites personalizados (>= 1000 centavos) e preferências de PIN.
type TxPinLimitsUpdate struct {
	RequirePinNormal *bool  `json:"require_pin_normal"`
	RequirePinCard   *bool  `json:"require_pin_card"`
	RequirePinNFC    *bool  `json:"require_pin_nfc"`
	NFCTapEnabled    *bool  `json:"nfc_tap_enabled"`
	RequirePinOnTap  *bool  `json:"require_pin_on_tap"`
	LimitNormalCents *int64 `json:"limit_normal_cents"`
	LimitCardCents   *int64 `json:"limit_card_cents"`
	LimitNFCCents    *int64 `json:"limit_nfc_cents"`
}

// PinCheckError representa uma violação estruturada de PIN ou limite de operação.
type PinCheckError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (e *PinCheckError) Error() string {
	if e == nil {
		return ""
	}
	return e.Message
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

func formatMTCents(cents int64) string {
	if cents < 0 {
		cents = -cents
		return fmt.Sprintf("-%d,%02d MT", cents/100, cents%100)
	}
	return fmt.Sprintf("%d,%02d MT", cents/100, cents%100)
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

// GetTxPinSettings devolve a configuração atual de PINs de transação, NFC e limites por categoria do utilizador.
func (s *TopupService) GetTxPinSettings(ctx context.Context, userID string) (*TxPinSettings, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	var txHash, sendHash, cardHash, ussdHash string
	var nfcTapEnabled, requirePinOnTap bool
	var requirePinNormal, requirePinCard, requirePinNFC bool
	var limitNormalCents, limitCardCents, limitNFCCents int64

	err := s.pool.QueryRow(ctx, `
		SELECT
			COALESCE(tx_pin_hash, ''),
			COALESCE(pin_send_hash, ''),
			COALESCE(pin_card_hash, ''),
			COALESCE(ussd_pin_hash, ''),
			COALESCE(nfc_tap_enabled, TRUE),
			COALESCE(require_pin_on_tap, TRUE),
			COALESCE(require_pin_normal, TRUE),
			COALESCE(require_pin_card, TRUE),
			COALESCE(require_pin_nfc, FALSE),
			COALESCE(limit_normal_cents, 10000000),
			COALESCE(limit_card_cents, 5000000),
			COALESCE(limit_nfc_cents, 150000)
		FROM users
		WHERE id = $1
	`, userID).Scan(
		&txHash,
		&sendHash,
		&cardHash,
		&ussdHash,
		&nfcTapEnabled,
		&requirePinOnTap,
		&requirePinNormal,
		&requirePinCard,
		&requirePinNFC,
		&limitNormalCents,
		&limitCardCents,
		&limitNFCCents,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("utilizador não encontrado")
		}
		return nil, fmt.Errorf("erro ao obter configurações de PIN: %w", err)
	}

	return &TxPinSettings{
		HasTxPin:                   txHash != "",
		HasSendPin:                 sendHash != "",
		HasCardPin:                 cardHash != "",
		HasUSSDPin:                 ussdHash != "",
		NFCTapEnabled:              nfcTapEnabled,
		RequirePinOnTap:            requirePinOnTap,
		RequirePinNormal:           requirePinNormal,
		RequirePinCard:             requirePinCard,
		RequirePinNFC:              requirePinNFC,
		LimitNormalCents:           limitNormalCents,
		LimitCardCents:             limitCardCents,
		LimitNFCCents:              limitNFCCents,
		MandatoryPinThresholdCents: MandatoryPinThresholdCents,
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

// UpdateTxPinLimitsAndPrefs atualiza os limites personalizados por categoria (>= 1000 centavos)
// e as preferências de exigência de PIN para operações normais, cartão virtual e NFC/Tap.
func (s *TopupService) UpdateTxPinLimitsAndPrefs(ctx context.Context, userID string, req TxPinLimitsUpdate) (*TxPinSettings, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	const maxAllowedLimitCents int64 = 10000000000 // 100.000.000,00 MT

	if req.LimitNormalCents != nil {
		if *req.LimitNormalCents < 1000 || *req.LimitNormalCents > maxAllowedLimitCents {
			return nil, errors.New("o limite de operações normais deve ser pelo menos 10,00 MT (1000 centavos)")
		}
	}
	if req.LimitCardCents != nil {
		if *req.LimitCardCents < 1000 || *req.LimitCardCents > maxAllowedLimitCents {
			return nil, errors.New("o limite de operações de cartão deve ser pelo menos 10,00 MT (1000 centavos)")
		}
	}
	if req.LimitNFCCents != nil {
		if *req.LimitNFCCents < 1000 || *req.LimitNFCCents > maxAllowedLimitCents {
			return nil, errors.New("o limite de operações NFC/Tap deve ser pelo menos 10,00 MT (1000 centavos)")
		}
	}

	tag, err := s.pool.Exec(ctx, `
		UPDATE users
		SET require_pin_normal = COALESCE($2, require_pin_normal),
		    require_pin_card   = COALESCE($3, require_pin_card),
		    require_pin_nfc    = COALESCE($4, require_pin_nfc),
		    nfc_tap_enabled    = COALESCE($5, nfc_tap_enabled),
		    require_pin_on_tap = COALESCE($6, require_pin_on_tap),
		    limit_normal_cents = COALESCE($7, limit_normal_cents),
		    limit_card_cents   = COALESCE($8, limit_card_cents),
		    limit_nfc_cents    = COALESCE($9, limit_nfc_cents),
		    updated_at         = NOW()
		WHERE id = $1
	`,
		userID,
		req.RequirePinNormal,
		req.RequirePinCard,
		req.RequirePinNFC,
		req.NFCTapEnabled,
		req.RequirePinOnTap,
		req.LimitNormalCents,
		req.LimitCardCents,
		req.LimitNFCCents,
	)
	if err != nil {
		return nil, fmt.Errorf("falha ao atualizar limites e preferências de PIN: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, errors.New("utilizador não encontrado")
	}

	return s.GetTxPinSettings(ctx, userID)
}

// EnforceOperationPinAndLimit valida o bloqueio temporário anti-brute-force no Redis, os limites por categoria
// (NORMAL, CARD, NFC) e a exigência de PIN (sempre obrigatório acima de 1.500,00 MT = 150.000 centavos).
func (s *TopupService) EnforceOperationPinAndLimit(ctx context.Context, redisClient *redis.Client, userID, opCategory string, amountCents int64, providedPin string) error {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return errors.New("user_id obrigatório")
	}
	if amountCents <= 0 {
		return errors.New("valor da operação inválido")
	}

	rdb := redisClient
	if rdb == nil {
		rdb = s.redis
	}

	lockKey := "pin_lock:" + userID
	failKey := "pin_fail:" + userID

	// 1. Verificar se o PIN do utilizador está bloqueado temporariamente no Redis
	if rdb != nil {
		if exists, err := rdb.Exists(ctx, lockKey).Result(); err == nil && exists > 0 {
			return &PinCheckError{
				Code:    "PIN_LOCKED",
				Message: "PIN bloqueado temporariamente por 15 minutos devido a tentativas inválidas",
			}
		}
	}

	// 2. Carregar definições de limites e preferências de PIN do utilizador
	settings, err := s.GetTxPinSettings(ctx, userID)
	if err != nil {
		return err
	}

	cat := strings.ToUpper(strings.TrimSpace(opCategory))
	if cat == "" {
		cat = "NORMAL"
	}

	var limitCents int64
	var requirePinPref bool
	var pinType string
	var catLabel string

	switch cat {
	case "NORMAL":
		limitCents = settings.LimitNormalCents
		requirePinPref = settings.RequirePinNormal
		pinType = "SEND"
		catLabel = "operações normais"
	case "CARD":
		limitCents = settings.LimitCardCents
		requirePinPref = settings.RequirePinCard
		pinType = "CARD"
		catLabel = "cartão virtual"
	case "NFC":
		limitCents = settings.LimitNFCCents
		requirePinPref = settings.RequirePinNFC
		pinType = "SEND"
		catLabel = "aproximação (NFC)"
	default:
		return fmt.Errorf("categoria de operação inválida: %s", opCategory)
	}

	// 3. Validar limite personalizado da categoria
	if amountCents > limitCents {
		return &PinCheckError{
			Code: "LIMIT_EXCEEDED",
			Message: fmt.Sprintf(
				"Valor (%s) excede o seu limite configurado para %s (%s)",
				formatMTCents(amountCents),
				catLabel,
				formatMTCents(limitCents),
			),
		}
	}

	// 4. Determinar exigência de PIN: acima de 1.500,00 MT (150.000 centavos) é SEMPRE obrigatório
	pinRequired := requirePinPref
	if amountCents > MandatoryPinThresholdCents {
		pinRequired = true
	}
	if !pinRequired {
		return nil
	}

	// 5. Validar PIN fornecido
	providedPin = strings.TrimSpace(providedPin)
	if providedPin == "" {
		return &PinCheckError{
			Code:    "PIN_REQUIRED",
			Message: "Confirme a operação com o seu PIN de segurança de 4 dígitos",
		}
	}

	if !settings.HasTxPin && !settings.HasSendPin && !settings.HasCardPin && !settings.HasUSSDPin {
		return &PinCheckError{
			Code:    "PIN_REQUIRED",
			Message: "Configure primeiro o seu PIN de segurança de 4 dígitos nas definições de segurança",
		}
	}

	valid, err := s.VerifyTxPin(ctx, userID, pinType, providedPin)
	if err != nil {
		return err
	}

	if !valid {
		if rdb != nil {
			pipe := rdb.TxPipeline()
			incrCmd := pipe.Incr(ctx, failKey)
			pipe.Expire(ctx, failKey, 15*time.Minute)
			_, _ = pipe.Exec(ctx)
			if incrCmd.Val() >= 5 {
				_ = rdb.Set(ctx, lockKey, "1", 15*time.Minute).Err()
				_ = rdb.Del(ctx, failKey).Err()
				return &PinCheckError{
					Code:    "PIN_LOCKED",
					Message: "PIN bloqueado temporariamente por 15 minutos devido a tentativas inválidas",
				}
			}
		}
		return &PinCheckError{
			Code:    "PIN_INVALID",
			Message: "PIN de segurança inválido",
		}
	}

	if rdb != nil {
		_ = rdb.Del(ctx, failKey).Err()
	}
	return nil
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
	if sendHash != "" {
		return verifyPinHash(sendHash, plainPin), nil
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
			'KESH_CARD:MASKED'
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
