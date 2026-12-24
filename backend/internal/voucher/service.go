// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package voucher

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

type VoucherService struct {
	pool      *pgxpool.Pool
	redis     *redis.Client
	generator *Generator
}

func NewVoucherService(pool *pgxpool.Pool, rdb *redis.Client, gen *Generator) *VoucherService {
	return &VoucherService{
		pool:      pool,
		redis:     rdb,
		generator: gen,
	}
}

// Generator retorna a instância do gerador criptográfico de KeshPins
func (s *VoucherService) Generator() *Generator {
	return s.generator
}

type IssueVoucherParams struct {
	IssuerWalletID string
	AmountCents    int64
	VoucherType    string // STANDARD_KESH, BET_PAYOUT, GIFT_CARD, PROMO_REWARD
	BuyerPhone     string
	RecipientPhone string
	Metadata       map[string]interface{}
	IsPrivate      bool
	IdempotencyKey string
	ExpiresInDays  int
}

type IssuedVoucherResult struct {
	ID             string    `json:"id"`
	SerialNumber   string    `json:"serial_number"`
	Pin            string    `json:"pin"` // Formato XXXX-XXXX-XXXX-XXXX retornado apenas no minting
	MaskedPin      string    `json:"masked_pin"`
	AmountCents    int64     `json:"amount_cents"`
	VoucherType    string    `json:"voucher_type"`
	Status         string    `json:"status"`
	ExpiresAt      time.Time `json:"expires_at"`
	CreatedAt      time.Time `json:"created_at"`
	RecipientPhone string    `json:"recipient_phone,omitempty"`
}

type RedeemVoucherParams struct {
	MerchantWalletID  string
	Pin               string
	AmountCents       int64
	AllowSplitChange  bool
	CustomerPhone     string
	MerchantReference string
	IdempotencyKey    string
	FeeBps            int64 // Pontos base da taxa (ex: 100 = 1%)
}

type ChangeVoucherInfo struct {
	Issued       bool   `json:"issued"`
	Pin          string `json:"pin,omitempty"` // Novo PIN de troco entregue ao cliente
	SerialNumber string `json:"serial_number"`
	AmountCents  int64  `json:"amount_cents"`
	SentToPhone  string `json:"sent_to_phone,omitempty"`
}

type RedeemVoucherResult struct {
	TransactionID             string             `json:"transaction_id"`
	MerchantReference         string             `json:"merchant_reference"`
	VoucherSerial             string             `json:"voucher_serial"`
	MaskedPin                 string             `json:"masked_pin"`
	VoucherInitialAmountCents int64              `json:"voucher_initial_amount_cents"`
	AmountRedeemedCents       int64              `json:"amount_redeemed_cents"`
	FeeCents                  int64              `json:"fee_cents"`
	NetCreditedCents          int64              `json:"net_credited_cents"`
	Currency                  string             `json:"currency"`
	WasSplit                  bool               `json:"was_split"`
	ChangeVoucher             *ChangeVoucherInfo `json:"change_voucher,omitempty"`
	RedeemedAt                time.Time          `json:"redeemed_at"`
}

type VoucherPublicInfo struct {
	SerialNumber         string    `json:"serial_number"`
	MaskedPin            string    `json:"masked_pin"`
	VoucherType          string    `json:"voucher_type"`
	InitialAmountCents   int64     `json:"initial_amount_cents"`
	RemainingAmountCents int64     `json:"remaining_amount_cents"`
	Status               string    `json:"status"`
	ExpiresAt            time.Time `json:"expires_at"`
	CreatedAt            time.Time `json:"created_at"`
}

// IssueVoucher emite um novo KeshPin com transação atómica e débito de float da carteira emissora
func (s *VoucherService) IssueVoucher(ctx context.Context, p IssueVoucherParams) (*IssuedVoucherResult, error) {
	if p.AmountCents <= 0 {
		return nil, errors.New("o valor do voucher deve ser superior a zero centavos")
	}

	// 1. Validar tipo de voucher e limites
	if p.VoucherType == "" {
		p.VoucherType = "STANDARD_KESH"
	}
	switch p.VoucherType {
	case "STANDARD_KESH", "GIFT_CARD", "BET_PAYOUT", "PROMO_REWARD", "EVENT_TICKET", "COUPON":
	default:
		return nil, fmt.Errorf("tipo de voucher inválido: %s", p.VoucherType)
	}

	// 2. Verificar idempotência no Redis com lock atómico SET NX EX
	if s.redis != nil && p.IdempotencyKey != "" {
		idempKey := fmt.Sprintf("idemp:issue:%s", p.IdempotencyKey)
		lockKey := fmt.Sprintf("idemp:lock:issue:%s", p.IdempotencyKey)
		if cached, err := s.redis.Get(ctx, idempKey).Result(); err == nil && cached != "" {
			var cachedRes IssuedVoucherResult
			if err := json.Unmarshal([]byte(cached), &cachedRes); err == nil {
				return &cachedRes, nil
			}
		}
		if acquired, err := s.redis.SetNX(ctx, lockKey, "1", 30*time.Second).Result(); err == nil && !acquired {
			return nil, errors.New("requisição idêntica já está em processamento; aguarde e tente novamente")
		} else if err == nil && acquired {
			defer s.redis.Del(context.Background(), lockKey)
		}
	}

	// 3. Gerar PIN criptográfico com checksum de Luhn
	pinData, err := s.generator.GeneratePin()
	if err != nil {
		return nil, fmt.Errorf("falha ao gerar KeshPin: %w", err)
	}

	if p.ExpiresInDays <= 0 {
		p.ExpiresInDays = 365 // 1 ano por padrão
	}
	if p.ExpiresInDays > 3650 {
		p.ExpiresInDays = 3650 // Máximo 10 anos
	}
	expiresAt := time.Now().AddDate(0, 0, p.ExpiresInDays)

	metaJSON, _ := json.Marshal(p.Metadata)

	// 3. Iniciar Transação SQL com Bloqueio Pessimista
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação: %w", err)
	}
	defer tx.Rollback(ctx)

	// 4. Bloquear carteira emissora e verificar saldo (Float)
	// Se omitida ou vazia, recorre automaticamente à Carteira de Custódia Central (SYSTEM_ESCROW)
	if p.IssuerWalletID == "" {
		_ = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&p.IssuerWalletID)
		if p.IssuerWalletID == "" {
			return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
		}
	}

	var issuerBalance int64
	var issuerOwnerType string
	err = tx.QueryRow(ctx, `
		SELECT balance_cents, owner_type
		FROM wallets
		WHERE id = $1
		FOR UPDATE
	`, p.IssuerWalletID).Scan(&issuerBalance, &issuerOwnerType)
	if err != nil {
		return nil, fmt.Errorf("carteira emissora não encontrada: %w", err)
	}

	// Buscar Wallet Escrow Central (para partidas dobradas rigorosas)
	var escrowWalletID string
	_ = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowWalletID)
	if escrowWalletID == "" {
		escrowWalletID = p.IssuerWalletID
	}

	// Se não for custódia central ilimitada, deduz saldo do emissor E credita SYSTEM_ESCROW
	if issuerOwnerType != "SYSTEM_ESCROW" {
		if issuerBalance < p.AmountCents {
			return nil, fmt.Errorf("saldo de float insuficiente na carteira (Saldo: %d centavos, Solicitado: %d centavos)", issuerBalance, p.AmountCents)
		}

		_, err = tx.Exec(ctx, `
			UPDATE wallets
			SET balance_cents = balance_cents - $1, updated_at = NOW()
			WHERE id = $2
		`, p.AmountCents, p.IssuerWalletID)
		if err != nil {
			return nil, fmt.Errorf("falha ao debitar saldo da carteira: %w", err)
		}

		if escrowWalletID != p.IssuerWalletID {
			_, err = tx.Exec(ctx, `
				UPDATE wallets
				SET balance_cents = balance_cents + $1, updated_at = NOW()
				WHERE id = $2
			`, p.AmountCents, escrowWalletID)
			if err != nil {
				return nil, fmt.Errorf("falha ao creditar custódia central SYSTEM_ESCROW: %w", err)
			}
		}
	}

	// 5. Inserir Voucher
	var voucherID string
	var createdAt time.Time
	err = tx.QueryRow(ctx, `
		INSERT INTO vouchers (
			serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
			remaining_amount_cents, status, issued_by_wallet_id, buyer_phone, recipient_phone,
			metadata, is_private, expires_at
		) VALUES ($1, $2, $3, $4, $5, $5, 'ACTIVE', $6, $7, $8, $9, $10, $11)
		RETURNING id, created_at
	`, pinData.SerialNumber, pinData.PinHash, pinData.MaskedPin, p.VoucherType, p.AmountCents,
		p.IssuerWalletID, p.BuyerPhone, p.RecipientPhone, metaJSON, p.IsPrivate, expiresAt).Scan(&voucherID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("falha ao persistir voucher: %w", err)
	}

	// 6. Registar Entrada no Livro-Razão (Ledger Append-Only)
	idempKey := p.IdempotencyKey
	if idempKey == "" {
		idempKey = fmt.Sprintf("tx_issue_%s", voucherID)
	}

	txType := "VOUCHER_ISSUE"
	if p.VoucherType == "BET_PAYOUT" {
		txType = "BETTING_PAYOUT_ISSUE"
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, fee_cents, external_provider
		) VALUES ($1, $2, $3, $4, $5, $6, 0, 'INTERNAL')
	`, idempKey, txType, p.IssuerWalletID, escrowWalletID, voucherID, p.AmountCents)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar transação no livro-razão: %w", err)
	}

	// 7. Efetivar Transação
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao submeter transação financeira: %w", err)
	}

	result := &IssuedVoucherResult{
		ID:             voucherID,
		SerialNumber:   pinData.SerialNumber,
		Pin:            pinData.FormattedPin,
		MaskedPin:      pinData.MaskedPin,
		AmountCents:    p.AmountCents,
		VoucherType:    p.VoucherType,
		Status:         "ACTIVE",
		ExpiresAt:      expiresAt,
		CreatedAt:      createdAt,
		RecipientPhone: p.RecipientPhone,
	}

	// Guardar idempotência no Redis por 24h
	if s.redis != nil && p.IdempotencyKey != "" {
		resBytes, _ := json.Marshal(result)
		s.redis.Set(ctx, fmt.Sprintf("idemp:issue:%s", p.IdempotencyKey), string(resBytes), 24*time.Hour)
	}

	return result, nil
}

// RedeemVoucher realiza o resgate total ou parcial (Split com emissão automática de troco)
func (s *VoucherService) RedeemVoucher(ctx context.Context, p RedeemVoucherParams) (*RedeemVoucherResult, error) {
	if p.AmountCents <= 0 {
		return nil, errors.New("o valor do resgate deve ser superior a zero centavos")
	}

	// 1. Validação de formato e Luhn Checksum instantânea
	cleanPin, isValid := s.generator.CleanAndValidatePin(p.Pin)
	if !isValid {
		return nil, errors.New("o KeshPin introduzido é inválido (falha no checksum de Luhn)")
	}

	// 2. Verificar idempotência com lock atómico SET NX EX no Redis
	if s.redis != nil && p.IdempotencyKey != "" {
		idempKey := fmt.Sprintf("idemp:redeem:%s", p.IdempotencyKey)
		lockKey := fmt.Sprintf("idemp:lock:redeem:%s", p.IdempotencyKey)
		if cached, err := s.redis.Get(ctx, idempKey).Result(); err == nil && cached != "" {
			var cachedRes RedeemVoucherResult
			if err := json.Unmarshal([]byte(cached), &cachedRes); err == nil {
				return &cachedRes, nil
			}
		}
		if acquired, err := s.redis.SetNX(ctx, lockKey, "1", 30*time.Second).Result(); err == nil && !acquired {
			return nil, errors.New("resgate idêntico já está em processamento; aguarde e tente novamente")
		} else if err == nil && acquired {
			defer s.redis.Del(context.Background(), lockKey)
		}
	}

	pinHash := s.generator.HashPin(cleanPin)

	// 3. Iniciar Transação com Bloqueio Pessimista
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("falha ao iniciar transação: %w", err)
	}
	defer tx.Rollback(ctx)

	// 4. Bloquear a linha do Voucher para evitar Double-Spending simultâneo
	var voucher struct {
		ID                   string
		SerialNumber         string
		MaskedPin            string
		InitialAmountCents   int64
		RemainingAmountCents int64
		Status               string
		ExpiresAt            time.Time
		BuyerPhone           *string
		IssuedByWalletID     *string
	}

	query := `
		SELECT id, serial_number, masked_pin, initial_amount_cents, remaining_amount_cents, status, expires_at, buyer_phone, issued_by_wallet_id
		FROM vouchers
		WHERE pin_hash = $1
		FOR UPDATE
	`
	err = tx.QueryRow(ctx, query, pinHash).Scan(
		&voucher.ID, &voucher.SerialNumber, &voucher.MaskedPin, &voucher.InitialAmountCents,
		&voucher.RemainingAmountCents, &voucher.Status, &voucher.ExpiresAt, &voucher.BuyerPhone, &voucher.IssuedByWalletID,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("KeshPin não encontrado ou inválido")
		}
		return nil, fmt.Errorf("erro ao consultar voucher: %w", err)
	}

	// 5. Validar estado e validade com mensagens claras ao utilizador
	if voucher.Status != "ACTIVE" {
		switch voucher.Status {
		case "SPLIT":
			return nil, errors.New("este KeshPin já foi utilizado para troco anteriormente e um novo PIN foi gerado")
		case "REDEEMED":
			return nil, errors.New("este KeshPin já foi totalmente resgatado e possui saldo zero (0.00 MT)")
		case "CANCELLED":
			return nil, errors.New("este KeshPin foi cancelado ou bloqueado para sua segurança")
		case "FROZEN":
			return nil, errors.New("este KeshPin está temporariamente congelado por segurança")
		case "EXPIRED":
			return nil, errors.New("este KeshPin expirou a sua data de validade")
		default:
			return nil, fmt.Errorf("o voucher não está ativo para resgate (Estado atual: %s)", voucher.Status)
		}
	}

	if time.Now().After(voucher.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE id = $1", voucher.ID)
		_ = tx.Commit(ctx)
		return nil, errors.New("o KeshPin introduzido expirou")
	}

	if voucher.RemainingAmountCents < p.AmountCents {
		return nil, fmt.Errorf("saldo insuficiente no voucher (Disponível: %d centavos, Solicitado: %d centavos)",
			voucher.RemainingAmountCents, p.AmountCents)
	}

	// 6. Calcular taxas com arredondamento inteiro half-up (sem float64)
	feeCents := int64(0)
	if p.FeeBps > 0 {
		feeCents = (p.AmountCents*p.FeeBps + 5000) / 10000
		if feeCents > p.AmountCents {
			feeCents = p.AmountCents
		}
	}
	netCreditedCents := p.AmountCents - feeCents

	// 7. Atualização Contábil em Partidas Dobradas:
	// A. Bloquear e debitar Carteira de Custódia Central (SYSTEM_ESCROW) sem mascarar saldo insuficiente
	var escrowWalletID string
	var escrowBalance int64
	err = tx.QueryRow(ctx, "SELECT id, balance_cents FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowWalletID, &escrowBalance)
	if err != nil || escrowWalletID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowBalance < p.AmountCents {
		return nil, errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para liquidar este resgate")
	}
	_, err = tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = balance_cents - $1, updated_at = NOW()
		WHERE id = $2
	`, p.AmountCents, escrowWalletID)
	if err != nil {
		return nil, fmt.Errorf("falha ao debitar custódia central: %w", err)
	}

	// B. Bloquear carteira do comerciante para crédito do valor líquido
	var merchantBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", p.MerchantWalletID).Scan(&merchantBalance)
	if err != nil {
		return nil, fmt.Errorf("carteira do comerciante não encontrada: %w", err)
	}

	_, err = tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = balance_cents + $1, updated_at = NOW()
		WHERE id = $2
	`, netCreditedCents, p.MerchantWalletID)
	if err != nil {
		return nil, fmt.Errorf("falha ao creditar carteira do parceiro: %w", err)
	}

	// C. Creditar carteira de receita operacional da FixIT e registar linha própria no ledger (partidas dobradas reais)
	var revenueWalletID string
	if feeCents > 0 {
		err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_REVENUE' LIMIT 1 FOR UPDATE").Scan(&revenueWalletID)
		if err != nil || revenueWalletID == "" {
			return nil, errors.New("carteira de receita operacional SYSTEM_REVENUE não configurada")
		}
		_, err = tx.Exec(ctx, `
			UPDATE wallets
			SET balance_cents = balance_cents + $1, updated_at = NOW()
			WHERE id = $2
		`, feeCents, revenueWalletID)
		if err != nil {
			return nil, fmt.Errorf("falha ao creditar receita operacional FixIT: %w", err)
		}
	}

	now := time.Now()
	wasSplit := false
	var changeInfo *ChangeVoucherInfo

	// 8. Lógica de Resgate Total vs Split (Troco)
	if voucher.RemainingAmountCents == p.AmountCents {
		// Resgate Total Completo (vincula recipient_phone se ainda não estiver associado)
		_, err = tx.Exec(ctx, `
			UPDATE vouchers
			SET status = 'REDEEMED',
			    redeemed_cents = redeemed_cents + remaining_amount_cents,
			    remaining_amount_cents = 0,
			    redeemed_at = $1,
			    recipient_phone = COALESCE(NULLIF(recipient_phone, ''), NULLIF($2, ''))
			WHERE id = $3
		`, now, strings.TrimSpace(p.CustomerPhone), voucher.ID)
		if err != nil {
			return nil, fmt.Errorf("falha ao queimar voucher: %w", err)
		}
	} else {
		// Resgate Parcial (Troco / Split)
		if !p.AllowSplitChange {
			return nil, errors.New("este voucher possui saldo superior ao solicitado mas a transação não autorizou Split/Troco")
		}

		wasSplit = true
		changeAmountCents := voucher.RemainingAmountCents - p.AmountCents

		// Marcar voucher original como SPLIT preservando conservação contabilística
		_, err = tx.Exec(ctx, `
			UPDATE vouchers
			SET status = 'SPLIT',
			    redeemed_cents = redeemed_cents + $1,
			    split_to_change_cents = split_to_change_cents + $2,
			    remaining_amount_cents = 0,
			    redeemed_at = $3,
			    recipient_phone = COALESCE(NULLIF(recipient_phone, ''), NULLIF($4, ''))
			WHERE id = $5
		`, p.AmountCents, changeAmountCents, now, strings.TrimSpace(p.CustomerPhone), voucher.ID)
		if err != nil {
			return nil, fmt.Errorf("falha ao marcar voucher como split: %w", err)
		}

		// Gerar Novo Voucher para o Troco ligado à conta de quem queimou
		changePinData, err := s.generator.GeneratePin()
		if err != nil {
			return nil, fmt.Errorf("falha ao gerar KeshPin de troco: %w", err)
		}

		changeRecipientPhone := strings.TrimSpace(p.CustomerPhone)
		if changeRecipientPhone == "" && voucher.BuyerPhone != nil {
			changeRecipientPhone = *voucher.BuyerPhone
		}

		// Herdar validade e emissor original (evita extensão infinita de validade e reembolso indevido ao comerciante!)
		changeExpiresAt := voucher.ExpiresAt
		originalIssuerWalletID := escrowWalletID
		if voucher.IssuedByWalletID != nil && *voucher.IssuedByWalletID != "" {
			originalIssuerWalletID = *voucher.IssuedByWalletID
		}

		var changeVoucherID string
		err = tx.QueryRow(ctx, `
			INSERT INTO vouchers (
				serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
				remaining_amount_cents, status, issued_by_wallet_id, parent_voucher_id,
				buyer_phone, recipient_phone, expires_at
			) VALUES ($1, $2, $3, 'STANDARD_KESH', $4, $4, 'ACTIVE', $5, $6, NULLIF($7, ''), NULLIF($7, ''), $8)
			RETURNING id
		`, changePinData.SerialNumber, changePinData.PinHash, changePinData.MaskedPin,
			changeAmountCents, originalIssuerWalletID, voucher.ID, changeRecipientPhone, changeExpiresAt).Scan(&changeVoucherID)
		if err != nil {
			return nil, fmt.Errorf("falha ao emitir voucher de troco: %w", err)
		}

		// Registar split no ledger (mantendo custódia no SYSTEM_ESCROW)
		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider
			) VALUES ($1, 'VOUCHER_SPLIT', $2, $2, $3, $4, 0, 'INTERNAL')
		`, fmt.Sprintf("split_%s", changeVoucherID), escrowWalletID, changeVoucherID, changeAmountCents)
		if err != nil {
			return nil, fmt.Errorf("falha ao registrar split no livro-razão: %w", err)
		}

		changeInfo = &ChangeVoucherInfo{
			Issued:       true,
			Pin:          changePinData.FormattedPin,
			SerialNumber: changePinData.SerialNumber,
			AmountCents:  changeAmountCents,
			SentToPhone:  changeRecipientPhone,
		}
	}

	// 9. Registar Livro-Razão do Resgate (crédito líquido ao comerciante + linha separada de receita)
	idempKey := p.IdempotencyKey
	if idempKey == "" {
		idempKey = fmt.Sprintf("tx_redeem_%s_%d", voucher.ID, now.UnixNano())
	}

	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, fee_cents, external_provider, external_reference
		) VALUES ($1, 'VOUCHER_REDEEM_MERCHANT', $2, $3, $4, $5, $6, 'INTERNAL', $7)
		RETURNING id
	`, idempKey, escrowWalletID, p.MerchantWalletID, voucher.ID, netCreditedCents, feeCents, p.MerchantReference).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar transação no livro-razão: %w", err)
	}

	if feeCents > 0 && revenueWalletID != "" {
		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'FEE_REVENUE', $2, $3, $4, $5, 0, 'INTERNAL', $6)
		`, fmt.Sprintf("fee_%s", idempKey), escrowWalletID, revenueWalletID, voucher.ID, feeCents, p.MerchantReference)
		if err != nil {
			return nil, fmt.Errorf("falha ao registrar receita de taxa no livro-razão: %w", err)
		}
	}

	// 10. Commit da Transação
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("falha ao efetivar resgate: %w", err)
	}

	res := &RedeemVoucherResult{
		TransactionID:             txID,
		MerchantReference:         p.MerchantReference,
		VoucherSerial:             voucher.SerialNumber,
		MaskedPin:                 voucher.MaskedPin,
		VoucherInitialAmountCents: voucher.InitialAmountCents,
		AmountRedeemedCents:       p.AmountCents,
		FeeCents:                  feeCents,
		NetCreditedCents:          netCreditedCents,
		Currency:                  "MZN",
		WasSplit:                  wasSplit,
		ChangeVoucher:             changeInfo,
		RedeemedAt:                now,
	}

	if s.redis != nil && p.IdempotencyKey != "" {
		resBytes, _ := json.Marshal(res)
		s.redis.Set(ctx, fmt.Sprintf("idemp:redeem:%s", p.IdempotencyKey), string(resBytes), 24*time.Hour)
	}

	return res, nil
}

// GetVoucherBySerial retorna dados públicos de auditoria de um voucher pelo Serial Number
func (s *VoucherService) GetVoucherBySerial(ctx context.Context, serial string) (*VoucherPublicInfo, error) {
	var v VoucherPublicInfo
	query := `
		SELECT serial_number, masked_pin, voucher_type, initial_amount_cents, remaining_amount_cents, status, expires_at, created_at
		FROM vouchers
		WHERE serial_number = $1
	`
	err := s.pool.QueryRow(ctx, query, serial).Scan(
		&v.SerialNumber, &v.MaskedPin, &v.VoucherType, &v.InitialAmountCents,
		&v.RemainingAmountCents, &v.Status, &v.ExpiresAt, &v.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("voucher não encontrado pelo número de série")
		}
		return nil, err
	}
	return &v, nil
}

// CancelVoucher executa Hot-Cancel e reembolso atómico (debitando SYSTEM_ESCROW e creditando emissora)
func (s *VoucherService) CancelVoucher(ctx context.Context, serial string, adminUserID string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var voucher struct {
		ID                   string
		RemainingAmountCents int64
		Status               string
		ExpiresAt            time.Time
		IssuedByWalletID     *string
	}

	err = tx.QueryRow(ctx, `
		SELECT id, remaining_amount_cents, status, expires_at, issued_by_wallet_id
		FROM vouchers
		WHERE serial_number = $1
		FOR UPDATE
	`, serial).Scan(&voucher.ID, &voucher.RemainingAmountCents, &voucher.Status, &voucher.ExpiresAt, &voucher.IssuedByWalletID)
	if err != nil {
		return errors.New("voucher não encontrado")
	}

	if voucher.Status != "ACTIVE" && voucher.Status != "FROZEN" {
		return fmt.Errorf("impossível cancelar voucher com status: %s", voucher.Status)
	}

	_, err = tx.Exec(ctx, `
		UPDATE vouchers
		SET status = 'CANCELLED',
		    refunded_cents = refunded_cents + remaining_amount_cents,
		    remaining_amount_cents = 0,
		    redeemed_at = NOW()
		WHERE id = $1
	`, voucher.ID)
	if err != nil {
		return err
	}

	// Devolver saldo à carteira emissora e debitar SYSTEM_ESCROW (partidas dobradas rigorosas)
	if voucher.IssuedByWalletID != nil && *voucher.IssuedByWalletID != "" && voucher.RemainingAmountCents > 0 {
		var escrowID string
		var escrowBal int64
		err = tx.QueryRow(ctx, "SELECT id, balance_cents FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID, &escrowBal)
		if err != nil || escrowID == "" {
			return errors.New("carteira de custódia central SYSTEM_ESCROW não encontrada")
		}

		if *voucher.IssuedByWalletID != escrowID {
			if escrowBal < voucher.RemainingAmountCents {
				return errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para reembolso")
			}

			_, err = tx.Exec(ctx, `
				UPDATE wallets SET balance_cents = balance_cents - $1, updated_at = NOW() WHERE id = $2
			`, voucher.RemainingAmountCents, escrowID)
			if err != nil {
				return fmt.Errorf("falha ao debitar custódia central: %w", err)
			}

			_, err = tx.Exec(ctx, `
				UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2
			`, voucher.RemainingAmountCents, *voucher.IssuedByWalletID)
			if err != nil {
				return fmt.Errorf("falha ao reembolsar carteira emissora: %w", err)
			}
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
				amount_cents, external_provider, external_reference
			) VALUES ($1, 'HOT_CANCEL_REFUND', $2, $3, $4, $5, 'INTERNAL', $6)
		`, fmt.Sprintf("cancel_%s", voucher.ID), escrowID, *voucher.IssuedByWalletID, voucher.ID, voucher.RemainingAmountCents, fmt.Sprintf("ADMIN_%s", adminUserID))
		if err != nil {
			return fmt.Errorf("falha ao registrar reembolso no livro-razão: %w", err)
		}
	}

	return tx.Commit(ctx)
}

// FreezeVoucher congela ou descongela um voucher ativo por segurança/antifraude
func (s *VoucherService) FreezeVoucher(ctx context.Context, serial string, freeze bool) error {
	targetStatus := "FROZEN"
	expectedStatus := "ACTIVE"
	if !freeze {
		targetStatus = "ACTIVE"
		expectedStatus = "FROZEN"
	}
	tag, err := s.pool.Exec(ctx, `
		UPDATE vouchers
		SET status = $1
		WHERE serial_number = $2 AND status = $3
	`, targetStatus, serial, expectedStatus)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("voucher não encontrado ou não está no estado %s", expectedStatus)
	}
	return nil
}

// ExpireStaleRecords marca vouchers, códigos de depósito e pedidos top-up expirados.
func (s *VoucherService) ExpireStaleRecords(ctx context.Context) (int64, error) {
	var total int64
	if tag, err := s.pool.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE status = 'ACTIVE' AND expires_at <= NOW()"); err == nil {
		total += tag.RowsAffected()
	}
	if tag, err := s.pool.Exec(ctx, "UPDATE deposit_codes SET status = 'EXPIRED' WHERE status = 'PENDING' AND expires_at <= NOW()"); err == nil {
		total += tag.RowsAffected()
	}
	if tag, err := s.pool.Exec(ctx, "UPDATE topup_orders SET status = 'EXPIRED', updated_at = NOW() WHERE status = 'PENDING' AND expires_at <= NOW()"); err == nil {
		total += tag.RowsAffected()
	}
	return total, nil
}

type IndependentSplitParams struct {
	Pin              string
	SpendAmountCents int64
	CustomerPhone    string
	ServiceName      string
}

type IndependentSplitResult struct {
	OriginalSerial       string    `json:"original_serial"`
	InitialAmountCents   int64     `json:"initial_amount_cents"`
	PreviousBalanceCents int64     `json:"previous_balance_cents"`
	SpendAmountCents     int64     `json:"spend_amount_cents"`
	ServiceName          string    `json:"service_name"`
	CustomerPhone        string    `json:"customer_phone"`
	CustomerKeshID       string    `json:"customer_kesh_id"`
	CustomerName         string    `json:"customer_name"`
	ChangeVoucherPin     string    `json:"change_voucher_pin"`
	ChangeSerial         string    `json:"change_serial"`
	ChangeAmountCents    int64     `json:"change_amount_cents"`
	SmsSent              bool      `json:"sms_sent"`
	FreeSpinsEarned      int       `json:"free_spins_earned"`
	CreatedAt            time.Time `json:"created_at"`
}

// SplitVoucherIndependent executa o troco/divisão de KeshPin APENAS para utilizadores com conta Kesh registada
func (s *VoucherService) SplitVoucherIndependent(ctx context.Context, p IndependentSplitParams) (*IndependentSplitResult, error) {
	if p.SpendAmountCents <= 0 {
		return nil, errors.New("o valor a utilizar deve ser superior a zero centavos")
	}

	// 1. REGRA CRÍTICA: Validar se o utilizador possui Conta Kesh e Carteira ativa
	var user struct {
		ID       string
		KeshID   *string
		FullName string
		WalletID string
	}
	queryUser := `
		SELECT u.id, u.kesh_id, u.full_name, w.id
		FROM users u
		JOIN wallets w ON w.user_id = u.id
		WHERE u.phone_number = $1 AND u.status = 'ACTIVE'
		LIMIT 1
	`
	err := s.pool.QueryRow(ctx, queryUser, p.CustomerPhone).Scan(&user.ID, &user.KeshID, &user.FullName, &user.WalletID)
	if err != nil {
		return nil, errors.New("A função de Troco/Split independente é exclusiva para utilizadores com Conta Kesh e Carteira Virtual verificada. Por favor registe-se via *777# ou no Portal Kesh antes de dividir vouchers.")
	}

	cleanPin, isValid := s.generator.CleanAndValidatePin(p.Pin)
	if !isValid {
		return nil, errors.New("o KeshPin introduzido é inválido (falha no checksum de Luhn)")
	}

	pinHash := s.generator.HashPin(cleanPin)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// 2. Bloquear o voucher original
	var voucher struct {
		ID                   string
		SerialNumber         string
		InitialAmountCents   int64
		RemainingAmountCents int64
		Status               string
		ExpiresAt            time.Time
		IssuedByWalletID     *string
	}
	err = tx.QueryRow(ctx, `
		SELECT id, serial_number, initial_amount_cents, remaining_amount_cents, status, expires_at, issued_by_wallet_id
		FROM vouchers
		WHERE pin_hash = $1
		FOR UPDATE
	`, pinHash).Scan(&voucher.ID, &voucher.SerialNumber, &voucher.InitialAmountCents, &voucher.RemainingAmountCents, &voucher.Status, &voucher.ExpiresAt, &voucher.IssuedByWalletID)
	if err != nil {
		return nil, errors.New("KeshPin não encontrado")
	}

	if voucher.Status != "ACTIVE" {
		if voucher.Status == "SPLIT" {
			return nil, errors.New("Este KeshPin já foi utilizado para troco anteriormente e um novo PIN foi gerado. Por favor, utilize o novo KeshPin gerado.")
		} else if voucher.Status == "REDEEMED" {
			return nil, errors.New("Este KeshPin já foi totalmente resgatado e possui saldo zero (0.00 MT).")
		} else if voucher.Status == "CANCELLED" {
			return nil, errors.New("Este KeshPin foi cancelado ou bloqueado para sua segurança.")
		} else if voucher.Status == "FROZEN" {
			return nil, errors.New("Este KeshPin está temporariamente congelado por segurança.")
		} else if voucher.Status == "EXPIRED" {
			return nil, errors.New("Este KeshPin expirou a sua data de validade.")
		}
		return nil, fmt.Errorf("o voucher não está ativo (Estado atual: %s)", voucher.Status)
	}

	if time.Now().After(voucher.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE id = $1", voucher.ID)
		_ = tx.Commit(ctx)
		return nil, errors.New("o KeshPin expirou a sua data de validade")
	}

	if voucher.RemainingAmountCents <= p.SpendAmountCents {
		return nil, fmt.Errorf("saldo insuficiente para gerar troco (Saldo: %d centavos, Solicitado para gasto: %d centavos)",
			voucher.RemainingAmountCents, p.SpendAmountCents)
	}

	changeAmountCents := voucher.RemainingAmountCents - p.SpendAmountCents
	now := time.Now()

	// 3. Marcar voucher original como SPLIT preservando conservação
	_, err = tx.Exec(ctx, `
		UPDATE vouchers
		SET status = 'SPLIT',
		    split_to_change_cents = split_to_change_cents + remaining_amount_cents,
		    remaining_amount_cents = 0,
		    redeemed_at = $1
		WHERE id = $2
	`, now, voucher.ID)
	if err != nil {
		return nil, err
	}

	// 4. Gerar Novo KeshPin de Troco
	changePinData, err := s.generator.GeneratePin()
	if err != nil {
		return nil, err
	}

	// Herdar data de validade do voucher pai (previne extensão infinita de validade)
	changeExpiresAt := voucher.ExpiresAt
	var changeVoucherID string
	err = tx.QueryRow(ctx, `
		INSERT INTO vouchers (
			serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
			remaining_amount_cents, status, issued_by_wallet_id, parent_voucher_id,
			recipient_phone, expires_at
		) VALUES ($1, $2, $3, 'STANDARD_KESH', $4, $4, 'ACTIVE', $5, $6, $7, $8)
		RETURNING id
	`, changePinData.SerialNumber, changePinData.PinHash, changePinData.MaskedPin,
		changeAmountCents, voucher.IssuedByWalletID, voucher.ID, p.CustomerPhone, changeExpiresAt).Scan(&changeVoucherID)
	if err != nil {
		return nil, err
	}

	// 5. Livro-Razão do Split
	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1").Scan(&escrowID)
	if err != nil || escrowID == "" {
		escrowID = user.WalletID
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, external_provider, external_reference
		) VALUES ($1, 'VOUCHER_SPLIT', $2, $3, $4, $5, 'INTERNAL', $6)
	`, fmt.Sprintf("split_ind_%s_%d", changeVoucherID, now.UnixNano()), escrowID, user.WalletID, changeVoucherID, p.SpendAmountCents, p.ServiceName)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar split no livro-razão: %w", err)
	}

	// 6. Bônus Kesh Arcade: +1 Free Spin a cada 100 MT queimados (10000 centavos)
	freeSpinsEarned := int(p.SpendAmountCents / 10000)
	if freeSpinsEarned > 0 {
		_, _ = tx.Exec(ctx, `
			INSERT INTO arcade_spins (user_phone, burn_spins_accumulated, cents_burned_counter)
			VALUES ($1, $2, $3)
			ON CONFLICT (user_phone) DO UPDATE
			SET burn_spins_accumulated = arcade_spins.burn_spins_accumulated + $2,
			    cents_burned_counter = arcade_spins.cents_burned_counter + $3,
			    updated_at = NOW()
		`, p.CustomerPhone, freeSpinsEarned, p.SpendAmountCents)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	keshIDStr := "KSH-CUST-USER"
	if user.KeshID != nil {
		keshIDStr = *user.KeshID
	}

	return &IndependentSplitResult{
		OriginalSerial:       voucher.SerialNumber,
		InitialAmountCents:   voucher.InitialAmountCents,
		PreviousBalanceCents: voucher.RemainingAmountCents,
		SpendAmountCents:     p.SpendAmountCents,
		ServiceName:          p.ServiceName,
		CustomerPhone:        p.CustomerPhone,
		CustomerKeshID:       keshIDStr,
		CustomerName:         user.FullName,
		ChangeVoucherPin:     changePinData.FormattedPin,
		ChangeSerial:         changePinData.SerialNumber,
		ChangeAmountCents:    changeAmountCents,
		SmsSent:              true,
		FreeSpinsEarned:      freeSpinsEarned,
		CreatedAt:            now,
	}, nil
}

type DepositVoucherResult struct {
	VoucherSerial   string `json:"voucher_serial"`
	AmountCents     int64  `json:"amount_cents"`
	NewBalanceCents int64  `json:"new_balance_cents"`
	Currency        string `json:"currency"`
}

type WalletTransferResult struct {
	Success          bool   `json:"success"`
	SentToWallet     bool   `json:"sent_to_wallet"`
	RecipientName    string `json:"recipient_name,omitempty"`
	RecipientPhone   string `json:"recipient_phone"`
	AmountCents      int64  `json:"amount_cents"`
	NewSenderBalance int64  `json:"new_sender_balance"`
	VoucherPin       string `json:"voucher_pin,omitempty"`
	VoucherSerial    string `json:"voucher_serial,omitempty"`
	TransactionID    string `json:"transaction_id"`
}

// DepositVoucherToWallet resgata um KeshPin e credita imediatamente a carteira virtual Kesh do utilizador
func (s *VoucherService) DepositVoucherToWallet(ctx context.Context, pin string, userWalletID string) (*DepositVoucherResult, error) {
	cleanPin, isValid := s.generator.CleanAndValidatePin(pin)
	if !isValid {
		return nil, errors.New("o KeshPin introduzido é inválido (falha no checksum de Luhn)")
	}

	pinHash := s.generator.HashPin(cleanPin)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// 1. Bloquear carteira de destino
	var userBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", userWalletID).Scan(&userBalance)
	if err != nil {
		return nil, fmt.Errorf("carteira do utilizador não encontrada: %w", err)
	}

	// 2. Bloquear voucher
	var v struct {
		ID                   string
		SerialNumber         string
		RemainingAmountCents int64
		Status               string
		ExpiresAt            time.Time
	}
	err = tx.QueryRow(ctx, `
		SELECT id, serial_number, remaining_amount_cents, status, expires_at
		FROM vouchers
		WHERE pin_hash = $1
		FOR UPDATE
	`, pinHash).Scan(&v.ID, &v.SerialNumber, &v.RemainingAmountCents, &v.Status, &v.ExpiresAt)
	if err != nil {
		return nil, errors.New("KeshPin não encontrado")
	}

	if v.Status == "SPLIT" {
		return nil, errors.New("Este KeshPin já foi utilizado para troco anteriormente e um novo PIN foi gerado. Por favor, utilize o novo KeshPin gerado.")
	} else if v.Status == "REDEEMED" {
		return nil, errors.New("Este KeshPin já foi totalmente resgatado e possui saldo zero (0.00 MT).")
	} else if v.Status == "CANCELLED" {
		return nil, errors.New("Este KeshPin foi cancelado ou bloqueado para sua segurança.")
	} else if v.Status == "FROZEN" {
		return nil, errors.New("Este KeshPin está temporariamente congelado por segurança.")
	} else if v.Status == "EXPIRED" {
		return nil, errors.New("Este KeshPin expirou a sua data de validade.")
	} else if v.Status != "ACTIVE" {
		return nil, fmt.Errorf("o KeshPin não está ativo (Estado: %s)", v.Status)
	}

	if time.Now().After(v.ExpiresAt) {
		_, _ = tx.Exec(ctx, "UPDATE vouchers SET status = 'EXPIRED' WHERE id = $1", v.ID)
		_ = tx.Commit(ctx)
		return nil, errors.New("o KeshPin expirou a sua data de validade")
	}

	if v.RemainingAmountCents <= 0 {
		return nil, errors.New("este KeshPin não possui saldo disponível")
	}

	depositAmount := v.RemainingAmountCents
	now := time.Now()

	// 3. Queimar voucher preservando conservação
	_, err = tx.Exec(ctx, `
		UPDATE vouchers
		SET status = 'REDEEMED',
		    redeemed_cents = redeemed_cents + remaining_amount_cents,
		    remaining_amount_cents = 0,
		    redeemed_at = $1
		WHERE id = $2
	`, now, v.ID)
	if err != nil {
		return nil, err
	}

	// 4. Creditar carteira do utilizador
	newBalance := userBalance + depositAmount
	_, err = tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = $1, updated_at = NOW()
		WHERE id = $2
	`, newBalance, userWalletID)
	if err != nil {
		return nil, err
	}

	// 5. Debitar Custódia Central SYSTEM_ESCROW sem mascarar sub-colateralização
	var escrowID string
	var escrowBal int64
	err = tx.QueryRow(ctx, "SELECT id, balance_cents FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID, &escrowBal)
	if err != nil || escrowID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowBal < depositAmount {
		return nil, errors.New("custódia central SYSTEM_ESCROW com saldo insuficiente para depósito")
	}
	_, err = tx.Exec(ctx, `
		UPDATE wallets
		SET balance_cents = balance_cents - $1, updated_at = NOW()
		WHERE id = $2
	`, depositAmount, escrowID)
	if err != nil {
		return nil, fmt.Errorf("falha ao debitar custódia central: %w", err)
	}

	// 6. Registar transação no livro-razão
	_, err = tx.Exec(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, fee_cents, external_provider
		) VALUES ($1, 'VOUCHER_TO_WALLET_DEPOSIT', $2, $3, $4, $5, 0, 'INTERNAL')
	`, fmt.Sprintf("dep_wallet_%s_%d", v.ID, now.UnixNano()), escrowID, userWalletID, v.ID, depositAmount)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar depósito no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &DepositVoucherResult{
		VoucherSerial:   v.SerialNumber,
		AmountCents:     depositAmount,
		NewBalanceCents: newBalance,
		Currency:        "MZN",
	}, nil
}

// TransferWalletFunds executa transferência direta (TxovaKesh) de saldo da carteira para outra conta ou emite PIN SMS
func (s *VoucherService) TransferWalletFunds(ctx context.Context, senderWalletID, recipientInput string, amountCents int64, buyerPhone string) (*WalletTransferResult, error) {
	if amountCents <= 0 {
		return nil, errors.New("o valor a enviar deve ser superior a zero")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// 1. Bloquear carteira do remetente
	var senderBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", senderWalletID).Scan(&senderBalance)
	if err != nil {
		return nil, fmt.Errorf("carteira do remetente não encontrada: %w", err)
	}

	if senderBalance < amountCents {
		return nil, fmt.Errorf("saldo insuficiente na carteira (Disponível: %.2f MT, Solicitado: %.2f MT)",
			float64(senderBalance)/100.0, float64(amountCents)/100.0)
	}

	cleanRecipient := strings.TrimSpace(recipientInput)
	cleanDigits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(cleanRecipient, " ", ""), "-", ""), "+", "")

	var variations []string
	if strings.HasPrefix(cleanDigits, "258") && len(cleanDigits) == 12 {
		variations = []string{"+" + cleanDigits, cleanDigits, cleanDigits[3:]}
	} else if len(cleanDigits) == 9 && strings.HasPrefix(cleanDigits, "8") {
		variations = []string{"+258" + cleanDigits, "258" + cleanDigits, cleanDigits}
	} else {
		variations = []string{cleanRecipient}
	}

	// 2. Verificar se o destinatário possui carteira CONSUMER
	var recipientWallet struct {
		ID        string
		OwnerName string
		Phone     *string
	}
	queryRecip := `
		SELECT w.id, w.owner_name, w.phone_number
		FROM wallets w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE (w.phone_number = ANY($1) OR u.kesh_id = $2 OR u.phone_number = ANY($1))
		  AND w.owner_type = 'CONSUMER'
		LIMIT 1
	`
	errRecip := tx.QueryRow(ctx, queryRecip, variations, cleanRecipient).Scan(
		&recipientWallet.ID, &recipientWallet.OwnerName, &recipientWallet.Phone,
	)

	now := time.Now()
	newSenderBal := senderBalance - amountCents

	// Deduzir da carteira do remetente
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newSenderBal, senderWalletID)
	if err != nil {
		return nil, err
	}

	// Caso A: Destinatário possui carteira Kesh -> Transferência direta!
	if errRecip == nil && recipientWallet.ID != "" {
		_, err = tx.Exec(ctx, `
			UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2
		`, amountCents, recipientWallet.ID)
		if err != nil {
			return nil, err
		}

		txKey := fmt.Sprintf("txovaksh_%s_%d", senderWalletID, now.UnixNano())
		var txID string
		_ = tx.QueryRow(ctx, `
			INSERT INTO ledger_transactions (
				idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
				amount_cents, fee_cents, external_provider, external_reference
			) VALUES ($1, 'WALLET_TRANSFER', $2, $3, $4, 0, 'INTERNAL', $5)
			RETURNING id
		`, txKey, senderWalletID, recipientWallet.ID, amountCents, cleanRecipient).Scan(&txID)

		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}

		recPhone := cleanRecipient
		if recipientWallet.Phone != nil {
			recPhone = *recipientWallet.Phone
		}

		return &WalletTransferResult{
			Success:          true,
			SentToWallet:     true,
			RecipientName:    recipientWallet.OwnerName,
			RecipientPhone:   recPhone,
			AmountCents:      amountCents,
			NewSenderBalance: newSenderBal,
			TransactionID:    txID,
		}, nil
	}

	// Caso B: Destinatário NÃO possui conta Kesh -> Emitir KeshPin de 16 dígitos e enviar por SMS!
	pinData, err := s.generator.GeneratePin()
	if err != nil {
		return nil, fmt.Errorf("falha ao gerar KeshPin: %w", err)
	}

	expiresAt := now.AddDate(1, 0, 0)
	var voucherID string
	err = tx.QueryRow(ctx, `
		INSERT INTO vouchers (
			serial_number, pin_hash, masked_pin, voucher_type, initial_amount_cents,
			remaining_amount_cents, status, issued_by_wallet_id, buyer_phone, recipient_phone,
			expires_at
		) VALUES ($1, $2, $3, 'STANDARD_KESH', $4, $4, 'ACTIVE', $5, $6, $7, $8)
		RETURNING id
	`, pinData.SerialNumber, pinData.PinHash, pinData.MaskedPin, amountCents, senderWalletID, buyerPhone, cleanRecipient, expiresAt).Scan(&voucherID)
	if err != nil {
		return nil, fmt.Errorf("falha ao criar voucher TxovaKesh: %w", err)
	}

	// Creditar SYSTEM_ESCROW e registar VOUCHER_ISSUE em partidas dobradas
	var escrowID string
	err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_ESCROW' LIMIT 1 FOR UPDATE").Scan(&escrowID)
	if err != nil || escrowID == "" {
		return nil, errors.New("carteira de custódia central SYSTEM_ESCROW não configurada")
	}
	if escrowID != senderWalletID {
		_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = balance_cents + $1, updated_at = NOW() WHERE id = $2", amountCents, escrowID)
		if err != nil {
			return nil, fmt.Errorf("falha ao creditar custódia central: %w", err)
		}
	}

	txKey := fmt.Sprintf("txovaksh_vch_%s_%d", senderWalletID, now.UnixNano())
	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id, voucher_id,
			amount_cents, fee_cents, external_provider, external_reference
		) VALUES ($1, 'VOUCHER_ISSUE', $2, $3, $4, $5, 0, 'INTERNAL', $6)
		RETURNING id
	`, txKey, senderWalletID, escrowID, voucherID, amountCents, cleanRecipient).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar emissão TxovaKesh no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &WalletTransferResult{
		Success:          true,
		SentToWallet:     false,
		RecipientPhone:   cleanRecipient,
		AmountCents:      amountCents,
		NewSenderBalance: newSenderBal,
		VoucherPin:       pinData.FormattedPin,
		VoucherSerial:    pinData.SerialNumber,
		TransactionID:    txID,
	}, nil
}

type DirectTopupResult struct {
	Success           bool      `json:"success"`
	CustomerName      string    `json:"customer_name"`
	CustomerPhone     string    `json:"customer_phone"`
	CustomerKeshID    string    `json:"customer_kesh_id"`
	AmountCents       int64     `json:"amount_cents"`
	AgentBalanceCents int64     `json:"agent_balance_cents"`
	TransactionID     string    `json:"transaction_id"`
	CreatedAt         time.Time `json:"created_at"`
}

// DirectWalletRecharge debita o float do agente e credita diretamente a carteira do cliente pelo Código Mãe ou Telefone
func (s *VoucherService) DirectWalletRecharge(ctx context.Context, agentWalletID, customerIdentifier string, amountCents int64) (*DirectTopupResult, error) {
	if amountCents <= 0 {
		return nil, errors.New("o valor da recarga deve ser superior a zero")
	}

	cleanIdent := strings.TrimSpace(customerIdentifier)
	if cleanIdent == "" {
		return nil, errors.New("o Código Mãe ou Telefone do cliente é obrigatório")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Resolver carteira do agente se não passada
	if agentWalletID == "" {
		err = tx.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'AGENT' LIMIT 1").Scan(&agentWalletID)
		if err != nil {
			return nil, errors.New("carteira do agente POS não encontrada")
		}
	}

	// 1. Bloquear carteira do Agente e verificar float
	var agentBalance int64
	err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", agentWalletID).Scan(&agentBalance)
	if err != nil {
		return nil, fmt.Errorf("carteira do agente não encontrada: %w", err)
	}

	if agentBalance < amountCents {
		return nil, fmt.Errorf("saldo insuficiente no float do agente (Disponível: %.2f MT, Solicitado: %.2f MT)",
			float64(agentBalance)/100.0, float64(amountCents)/100.0)
	}

	// 2. Normalizar e buscar identificador do cliente (Telefone, Kesh ID ou Código Mãe)
	cleanDigits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(cleanIdent, " ", ""), "-", ""), "+", "")
	var variations []string
	if strings.HasPrefix(cleanDigits, "258") && len(cleanDigits) == 12 {
		variations = []string{"+" + cleanDigits, cleanDigits, cleanDigits[3:]}
	} else if len(cleanDigits) == 9 && strings.HasPrefix(cleanDigits, "8") {
		variations = []string{"+258" + cleanDigits, "258" + cleanDigits, cleanDigits}
	} else {
		variations = []string{cleanIdent}
	}

	var customerWallet struct {
		WalletID     string
		UserID       string
		OwnerName    string
		Phone        string
		KeshID       *string
		BalanceCents int64
	}

	queryCustomer := `
		SELECT w.id, u.id, u.full_name, u.phone_number, u.kesh_id, w.balance_cents
		FROM users u
		JOIN wallets w ON w.user_id = u.id
		WHERE (u.phone_number = ANY($1) OR u.kesh_id = $2 OR u.kesh_id = $3 OR u.username = $2)
		  AND u.status = 'ACTIVE'
		LIMIT 1
		FOR UPDATE OF w
	`
	keshIDAlt := fmt.Sprintf("KSH-CUST-%s", cleanDigits)
	err = tx.QueryRow(ctx, queryCustomer, variations, cleanIdent, keshIDAlt).Scan(
		&customerWallet.WalletID, &customerWallet.UserID, &customerWallet.OwnerName,
		&customerWallet.Phone, &customerWallet.KeshID, &customerWallet.BalanceCents,
	)
	if err != nil {
		return nil, errors.New("Cliente não encontrado. Certifique-se de que o Código Mãe ou Telefone está correto e possui conta ativa no KeshVoucher.")
	}

	now := time.Now()
	newAgentBal := agentBalance - amountCents
	newCustomerBal := customerWallet.BalanceCents + amountCents

	// 3. Debitar Agente
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newAgentBal, agentWalletID)
	if err != nil {
		return nil, err
	}

	// 4. Creditar Cliente
	_, err = tx.Exec(ctx, "UPDATE wallets SET balance_cents = $1, updated_at = NOW() WHERE id = $2", newCustomerBal, customerWallet.WalletID)
	if err != nil {
		return nil, err
	}

	// 5. Registar no Livro-Razão (Double-entry)
	txKey := fmt.Sprintf("topup_pos_%s_%d", customerWallet.WalletID, now.UnixNano())
	var txID string
	err = tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (
			idempotency_key, tx_type, debit_wallet_id, credit_wallet_id,
			amount_cents, fee_cents, external_provider, external_reference
		) VALUES ($1, 'AGENT_DIRECT_RECHARGE', $2, $3, $4, 0, 'POS_AGENT', $5)
		RETURNING id
	`, txKey, agentWalletID, customerWallet.WalletID, amountCents, cleanIdent).Scan(&txID)
	if err != nil {
		return nil, fmt.Errorf("falha ao registrar lançamento no livro-razão: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	keshIDStr := ""
	if customerWallet.KeshID != nil {
		keshIDStr = *customerWallet.KeshID
	}

	return &DirectTopupResult{
		Success:           true,
		CustomerName:      customerWallet.OwnerName,
		CustomerPhone:     customerWallet.Phone,
		CustomerKeshID:    keshIDStr,
		AmountCents:       amountCents,
		AgentBalanceCents: newAgentBal,
		TransactionID:     txID,
		CreatedAt:         now,
	}, nil
}
