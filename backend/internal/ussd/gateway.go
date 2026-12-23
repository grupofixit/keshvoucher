// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package ussd

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"strconv"
	"strings"
	"time"

	"github.com/grupofixit/keshvoucher/internal/auth"
	"github.com/grupofixit/keshvoucher/internal/voucher"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

type USSDRequest struct {
	SessionID   string `json:"sessionId"`
	PhoneNumber string `json:"phoneNumber"`
	NetworkCode string `json:"networkCode"` // Vodacom, Movitel, TMcel
	ServiceCode string `json:"serviceCode"` // *777#
	Text        string `json:"text"`
}

type USSDGateway struct {
	pool           *pgxpool.Pool
	voucherService *voucher.VoucherService
}

func NewUSSDGateway(pool *pgxpool.Pool, vs *voucher.VoucherService) *USSDGateway {
	return &USSDGateway{
		pool:           pool,
		voucherService: vs,
	}
}

// normalizeMozPhone padroniza o número para o padrão moçambicano E.164 (+258...)
// e gera variações para busca resiliente contra qualquer formato de operadora.
func normalizeMozPhone(raw string) (string, []string) {
	clean := strings.TrimSpace(raw)
	clean = strings.ReplaceAll(clean, " ", "")
	clean = strings.ReplaceAll(clean, "-", "")
	clean = strings.ReplaceAll(clean, "(", "")
	clean = strings.ReplaceAll(clean, ")", "")

	digits := strings.TrimPrefix(clean, "+")
	if strings.HasPrefix(digits, "258") && len(digits) == 12 {
		local := digits[3:]
		canonical := "+258" + local
		return canonical, []string{canonical, digits, local}
	}
	if len(digits) == 9 && strings.HasPrefix(digits, "8") {
		canonical := "+258" + digits
		return canonical, []string{canonical, "258" + digits, digits}
	}
	if clean == "" {
		return "", []string{""}
	}
	return clean, []string{clean}
}

// Process processa os menus do gateway USSD (*777#)
func (g *USSDGateway) Process(ctx context.Context, req USSDRequest) string {
	phoneInput := strings.TrimSpace(req.PhoneNumber)
	text := strings.TrimSpace(req.Text)

	canonicalPhone, phoneVariations := normalizeMozPhone(phoneInput)

	// 1. Verificar se o número de telefone já possui conta no KeshVoucher
	var user struct {
		ID          string
		KeshID      *string
		FullName    string
		USSDPinHash *string
		WalletID    string
		Balance     int64
	}

	query := `
		SELECT u.id, u.kesh_id, u.full_name, u.ussd_pin_hash, COALESCE(w.id, '00000000-0000-0000-0000-000000000000'), COALESCE(w.balance_cents, 0)
		FROM users u
		LEFT JOIN wallets w ON w.user_id = u.id
		WHERE u.phone_number = ANY($1) AND u.status = 'ACTIVE'
		ORDER BY u.created_at ASC
		LIMIT 1
	`
	err := g.pool.QueryRow(ctx, query, phoneVariations).Scan(
		&user.ID, &user.KeshID, &user.FullName, &user.USSDPinHash, &user.WalletID, &user.Balance,
	)

	isRegistered := (err == nil && user.ID != "")

	// ----------------------------------------------------
	// FLUXO DE REGISTO OBRIGATÓRIO PARA NOVOS UTILIZADORES
	// ----------------------------------------------------
	if !isRegistered {
		return g.handleRegistrationFlow(ctx, canonicalPhone, text)
	}

	// Assegurar carteira válida se o utilizador foi criado sem carteira
	if user.WalletID == "00000000-0000-0000-0000-000000000000" || user.WalletID == "" {
		_ = g.pool.QueryRow(ctx, `
			INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
			VALUES ($1, $2, 'CONSUMER', $3, 0, 'MZN')
			ON CONFLICT (phone_number) DO UPDATE SET user_id = $1
			RETURNING id
		`, user.ID, user.FullName, canonicalPhone).Scan(&user.WalletID)
	}

	// ----------------------------------------------------
	// FLUXO DE UTILIZADORES CADASTRADOS (COM LOGIN DE PIN)
	// ----------------------------------------------------
	return g.handleAuthenticatedFlow(ctx, user.ID, user.WalletID, user.FullName, user.KeshID, user.USSDPinHash, user.Balance, canonicalPhone, req.NetworkCode, text)
}

// handleRegistrationFlow conduz o onboarding de KYC passo a passo
func (g *USSDGateway) handleRegistrationFlow(ctx context.Context, phone, text string) string {
	if text == "" {
		return "CON Bem-vindo ao KeshVoucher (*777#)\n" +
			"Para aceder ao servico precisa de criar a sua Conta Kesh gratuita.\n" +
			"1. Iniciar Registo KYC\n" +
			"2. Sair"
	}

	parts := strings.Split(text, "*")

	if parts[0] == "2" {
		return "END Operacao cancelada. Visite www.keshvoucher.co.mz para mais informacoes."
	}

	if parts[0] != "1" {
		return "END Opcao invalida. Marque *777# para tentar novamente."
	}

	// Passo 1: Nome Completo
	if len(parts) == 1 {
		return "CON [Passo 1/5] Digite o seu Nome Completo (Ex: Alberto Mondlane):"
	}
	fullName := strings.TrimSpace(parts[1])

	// Passo 2a: Dia de Nascimento
	if len(parts) == 2 {
		return "CON [Passo 2/5] Digite o DIA de nascimento (Ex: 11):"
	}
	day := strings.TrimSpace(parts[2])

	// Passo 2b: Mês de Nascimento
	if len(parts) == 3 {
		return "CON [Passo 3/5] Digite o MES de nascimento (Ex: 08):"
	}
	month := strings.TrimSpace(parts[3])

	// Passo 2c: Ano de Nascimento
	if len(parts) == 4 {
		return "CON [Passo 4/5] Digite o ANO de nascimento (Ex: 1995):"
	}
	year := strings.TrimSpace(parts[4])

	// Passo 3: Número de BI
	if len(parts) == 5 {
		return "CON [Passo 5/5] Digite o seu Numero de BI (Ex: 110100482910A):"
	}
	biNumber := strings.TrimSpace(parts[5])

	// Passo 4: PIN de 4 dígitos
	if len(parts) == 6 {
		return "CON [Seguranca] Crie o seu PIN secreto de 4 digitos:"
	}
	pinInput := strings.TrimSpace(parts[6])

	if len(pinInput) != 4 {
		return "END O PIN deve ter exatamente 4 digitos numericos. Tente novamente."
	}

	// Gerar Identificador Mãe Único: KSH-CUST-XXXXXX
	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	keshID := fmt.Sprintf("KSH-CUST-%06d", n.Int64()+100000)

	// Hash seguro bcrypt do PIN de 4 dígitos
	pinHashBytes, err := bcrypt.GenerateFromPassword([]byte(pinInput), bcrypt.DefaultCost)
	if err != nil {
		return "END Erro temporario ao proteger PIN. Tente mais tarde."
	}
	pinHash := string(pinHashBytes)
	birthDate := fmt.Sprintf("%s/%s/%s", day, month, year)

	// Persistir Utilizador e Carteira
	tx, err := g.pool.Begin(ctx)
	if err != nil {
		return "END Erro temporario ao processar registo. Tente mais tarde."
	}
	defer tx.Rollback(ctx)

	var newUserID string
	err = tx.QueryRow(ctx, `
		INSERT INTO users (full_name, phone_number, kesh_id, bi_number, birth_date, ussd_pin_hash, role, status)
		VALUES ($1, $2, $3, $4, $5, $6, 'CONSUMER', 'ACTIVE')
		RETURNING id
	`, fullName, phone, keshID, biNumber, birthDate, pinHash).Scan(&newUserID)
	if err != nil {
		return fmt.Sprintf("END Falha no registo: %v", err)
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ($1, $2, 'CONSUMER', $3, 0, 'MZN')
		ON CONFLICT (phone_number) DO UPDATE
		SET user_id = $1, owner_type = 'CONSUMER', updated_at = NOW()
	`, newUserID, fullName, phone)
	if err != nil {
		return "END Falha ao criar carteira virtual."
	}

	_ = tx.Commit(ctx)

	return fmt.Sprintf("END Registo Kesh concluido com sucesso!\n"+
		"Nome: %s\n"+
		"ID Mae: %s\n"+
		"Telefone: %s\n"+
		"A sua Carteira Kesh esta pronta! Marque *777# novamente para aceder ao menu.",
		fullName, keshID, phone)
}

// handleAuthenticatedFlow conduz os menus com PIN de segurança e saldo
func (g *USSDGateway) handleAuthenticatedFlow(
	ctx context.Context,
	userID, walletID, fullName string,
	keshID, ussdPinHash *string,
	balanceCents int64,
	phone, network, text string,
) string {
	idMae := "KSH-CUST"
	if keshID != nil && *keshID != "" {
		idMae = *keshID
	}

	parts := strings.Split(text, "*")

	// Caso especial: Utilizador existe mas ainda não definiu PIN USSD (ex: registado via Web)
	if ussdPinHash == nil || *ussdPinHash == "" {
		if text == "" {
			return fmt.Sprintf("CON Bem-vindo ao KeshVoucher, %s!\nID Mae: %s\nPara aceder via USSD, defina o seu PIN secreto de 4 digitos:", fullName, idMae)
		}
		if len(parts) == 1 {
			pinEntered := strings.TrimSpace(parts[0])
			if len(pinEntered) != 4 {
				return "END O PIN deve ter exatamente 4 digitos numericos. Marque *777# para tentar novamente."
			}
			pinHashBytes, err := bcrypt.GenerateFromPassword([]byte(pinEntered), bcrypt.DefaultCost)
			if err != nil {
				return "END Erro temporario ao proteger PIN. Tente mais tarde."
			}
			_, _ = g.pool.Exec(ctx, "UPDATE users SET ussd_pin_hash = $1 WHERE id = $2", string(pinHashBytes), userID)
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON PIN USSD ativado com sucesso!\n"+
				"KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}
	}

	// 1. Pedir PIN de Login se for o primeiro passo
	if text == "" {
		return fmt.Sprintf("CON Olá, %s!\nID Mae: %s\nDigite o seu PIN de 4 digitos para aceder:", fullName, idMae)
	}

	pinEntered := parts[0]
	if ussdPinHash != nil && *ussdPinHash != "" {
		if !auth.VerifyUSSDPin(*ussdPinHash, pinEntered) {
			return "END PIN incorreto. Marque *777# novamente com o PIN correto."
		}
	}

	// 2. Menu Principal após validação do PIN
	if len(parts) == 1 {
		balanceMZN := float64(balanceCents) / 100.0
		return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
			"1. Comprar Kesh\n"+
			"2. Enviar Kesh (TxovaKesh)\n"+
			"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
			"4. Credelec EDM (Energia)\n"+
			"5. Troco / Dividir Kesh\n"+
			"6. Minha Karteira\n"+
			"0. Sair", balanceMZN)
	}

	menuOpt := parts[1]

	// Opção 0 no Menu Principal: Sair
	if menuOpt == "0" {
		return "END Sessao terminada. Obrigado por utilizar o KeshVoucher (*777#)!"
	}

	switch menuOpt {
	case "1": // Comprar Kesh
		if len(parts) == 2 {
			return "CON Digite o valor em Meticais (Ex: 50, 100, 500, 1000):\n0. Voltar"
		}
		if parts[2] == "0" {
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}
		if len(parts) == 3 {
			amt, _ := strconv.ParseInt(parts[2], 10, 64)
			return fmt.Sprintf("CON Confirmar compra de %d Kesh via %s para o numero %s?\n1. Confirmar\n2. Cancelar\n0. Voltar", amt, network, phone)
		}
		if len(parts) == 4 {
			if parts[3] == "0" {
				return "CON Digite o valor em Meticais (Ex: 50, 100, 500, 1000):\n0. Voltar"
			}
			if parts[3] == "1" {
				amt, _ := strconv.ParseInt(parts[2], 10, 64)
				res, err := g.voucherService.IssueVoucher(ctx, voucher.IssueVoucherParams{
					IssuerWalletID: walletID,
					AmountCents:    amt * 100,
					VoucherType:    "STANDARD_KESH",
					BuyerPhone:     phone,
					RecipientPhone: phone,
				})
				if err != nil {
					return fmt.Sprintf("END Erro ao emitir KeshPin: %v", err)
				}
				return fmt.Sprintf("END KeshPin emitido com sucesso!\nPIN: %s\nValor: %d MT\nSerial: %s\nRecebera SMS de confirmacao.", res.Pin, amt, res.SerialNumber)
			}
		}
		return "END Operacao cancelada."

	case "2": // Enviar Kesh (TxovaKesh)
		if len(parts) == 2 {
			return "CON Digite o numero de telefone ou ID Mae do destinatario:\n0. Voltar"
		}
		if parts[2] == "0" {
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}
		if len(parts) == 3 {
			return fmt.Sprintf("CON Digite o valor a enviar em Meticais para %s:\n0. Voltar", parts[2])
		}
		if parts[3] == "0" {
			return "CON Digite o numero de telefone ou ID Mae do destinatario:\n0. Voltar"
		}
		if len(parts) == 4 {
			amt, _ := strconv.ParseInt(parts[3], 10, 64)
			return fmt.Sprintf("CON Confirmar envio de %d MT para %s?\n1. Confirmar TxovaKesh\n2. Cancelar", amt, parts[2])
		}
		if len(parts) == 5 && parts[4] == "1" {
			amt, _ := strconv.ParseInt(parts[3], 10, 64)
			transferRes, err := g.voucherService.TransferWalletFunds(ctx, walletID, parts[2], amt*100, phone)
			if err != nil {
				return fmt.Sprintf("END Erro no envio: %v", err)
			}
			newBalMT := float64(transferRes.NewSenderBalance) / 100.0
			if transferRes.SentToWallet {
				return fmt.Sprintf("END TxovaKesh enviado com sucesso!\nDestinatario: %s (%s)\nValor: %d MT\nDebitado da sua carteira.\nNovo Saldo: %.2f MT",
					transferRes.RecipientName, transferRes.RecipientPhone, amt, newBalMT)
			}
			return fmt.Sprintf("END TxovaKesh enviado!\nDestinatario: %s\nPIN de %d MT gerado e enviado por SMS.\nSerial: %s\nNovo Saldo: %.2f MT",
				transferRes.RecipientPhone, amt, transferRes.VoucherSerial, newBalMT)
		}
		return "END Operacao cancelada."

	case "3": // Recarregar Carteira Móvel com TAXA de 3%
		if len(parts) == 2 {
			return "CON Escolha a Carteira de Destino:\n1. M-Pesa (Taxa 3%)\n2. e-Mola (Taxa 2.5%)\n3. mKesh (Taxa 2%)\n0. Voltar"
		}
		if parts[2] == "0" {
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}
		if len(parts) == 3 {
			provName := "M-Pesa"
			feePercent := "3%"
			if parts[2] == "2" {
				provName = "e-Mola"
				feePercent = "2.5%"
			} else if parts[2] == "3" {
				provName = "mKesh"
				feePercent = "2%"
			}
			return fmt.Sprintf("CON Depósito na Carteira %s (Taxa: %s):\nDigite o KeshPin de 16 digitos a depositar:\n0. Voltar", provName, feePercent)
		}
		if len(parts) == 4 {
			if parts[3] == "0" {
				return "CON Escolha a Carteira de Destino:\n1. M-Pesa (Taxa 3%)\n2. e-Mola (Taxa 2.5%)\n3. mKesh (Taxa 2%)\n0. Voltar"
			}
			provName := "M-Pesa"
			feeBps := int64(300)
			if parts[2] == "2" {
				provName = "e-Mola"
				feeBps = 250
			} else if parts[2] == "3" {
				provName = "mKesh"
				feeBps = 200
			}

			pinInput := parts[3]
			clean, valid := g.voucherService.Generator().CleanAndValidatePin(pinInput)
			if !valid {
				return "END O KeshPin introduzido e invalido (falha de checksum de Luhn)."
			}
			pinHash := g.voucherService.Generator().HashPin(clean)

			var remainingCents int64
			err := g.pool.QueryRow(ctx, `
				SELECT remaining_amount_cents
				FROM vouchers
				WHERE pin_hash = $1
			`, pinHash).Scan(&remainingCents)
			if err != nil {
				return "END KeshPin nao encontrado no sistema Kesh."
			}
			if remainingCents <= 0 {
				return "END Este KeshPin nao possui saldo disponivel para levantamento."
			}

			var targetWalletID string
			_ = g.pool.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_REVENUE' LIMIT 1").Scan(&targetWalletID)
			if targetWalletID == "" {
				targetWalletID = walletID
			}

			redeemRes, err := g.voucherService.RedeemVoucher(ctx, voucher.RedeemVoucherParams{
				MerchantWalletID:  targetWalletID,
				Pin:               clean,
				AmountCents:       remainingCents,
				AllowSplitChange:  false,
				CustomerPhone:     phone,
				MerchantReference: fmt.Sprintf("USSD_CASHOUT_%s_%s", strings.ToUpper(provName), phone),
				IdempotencyKey:    fmt.Sprintf("ussd_cashout_%s_%s", pinHash[:12], phone),
				FeeBps:            feeBps,
			})
			if err != nil {
				return fmt.Sprintf("END Falha no resgate para %s: %v", provName, err)
			}

			return fmt.Sprintf("END Sucesso! KeshPin %s resgatado para %s (%s).\nBruto: %.2f MT\nTaxa: %.2f MT\nLiquido enviado: %.2f MT",
				redeemRes.VoucherSerial, provName, phone,
				float64(redeemRes.AmountRedeemedCents)/100.0,
				float64(redeemRes.FeeCents)/100.0,
				float64(redeemRes.NetCreditedCents)/100.0)
		}

	case "4": // Credelec EDM
		if len(parts) == 2 {
			return "CON Digite o numero do contador Credelec (11 digitos):\n0. Voltar"
		}
		if parts[2] == "0" {
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}
		if len(parts) == 3 {
			return "CON Digite o valor em Meticais (Minimo: 50 MT):\n0. Voltar"
		}
		if parts[3] == "0" {
			return "CON Digite o numero do contador Credelec (11 digitos):\n0. Voltar"
		}
		if len(parts) == 4 {
			amt, err := strconv.ParseInt(strings.TrimSpace(parts[3]), 10, 64)
			if err != nil || amt < 50 {
				return "END Valor invalido. O minimo para Credelec EDM e 50 MT."
			}
			return fmt.Sprintf("CON Pagamento Credelec de %d MT (contador %s):\nDigite o KeshPin de 16 digitos:\n0. Voltar", amt, parts[2])
		}
		if len(parts) == 5 {
			if parts[4] == "0" {
				return "CON Digite o valor em Meticais (Minimo: 50 MT):\n0. Voltar"
			}
			amt, err := strconv.ParseInt(strings.TrimSpace(parts[3]), 10, 64)
			if err != nil || amt < 50 {
				return "END Valor invalido. O minimo para Credelec EDM e 50 MT."
			}
			clean, valid := g.voucherService.Generator().CleanAndValidatePin(parts[4])
			if !valid {
				return "END O KeshPin introduzido e invalido (falha de checksum de Luhn)."
			}
			pinHash := g.voucherService.Generator().HashPin(clean)

			var revenueWalletID string
			_ = g.pool.QueryRow(ctx, "SELECT id FROM wallets WHERE owner_type = 'SYSTEM_REVENUE' LIMIT 1").Scan(&revenueWalletID)
			if revenueWalletID == "" {
				return "END Servico Credelec temporariamente indisponivel."
			}

			redeemRes, err := g.voucherService.RedeemVoucher(ctx, voucher.RedeemVoucherParams{
				MerchantWalletID:  revenueWalletID,
				Pin:               clean,
				AmountCents:       amt * 100,
				AllowSplitChange:  true,
				CustomerPhone:     phone,
				MerchantReference: fmt.Sprintf("CREDELEC_%s", parts[2]),
				IdempotencyKey:    fmt.Sprintf("ussd_credelec_%s_%s_%d", pinHash[:12], parts[2], amt),
			})
			if err != nil {
				return fmt.Sprintf("END Falha no pagamento Credelec: %v", err)
			}

			tokenCredelec := generateCredelecToken()
			msg := fmt.Sprintf("END Compra Credelec efetuada com sucesso!\nContador: %s\nToken: %s\nValor pago: %.2f MT\nSerial: %s",
				parts[2], tokenCredelec, float64(redeemRes.AmountRedeemedCents)/100.0, redeemRes.VoucherSerial)
			if redeemRes.WasSplit && redeemRes.ChangeVoucher != nil {
				msg += fmt.Sprintf("\nTroco KeshPin: %s (%.2f MT)",
					redeemRes.ChangeVoucher.Pin, float64(redeemRes.ChangeVoucher.AmountCents)/100.0)
			}
			return msg
		}

	case "5": // Troco / Dividir Kesh (Split Independente com Conta Kesh)
		if len(parts) == 2 {
			return "CON Digite o KeshPin original de 16 digitos a dividir:\n0. Voltar"
		}
		if parts[2] == "0" {
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}
		if len(parts) == 3 {
			return "CON Digite o valor que deseja gastar/retirar em Meticais:\n0. Voltar"
		}
		if parts[3] == "0" {
			return "CON Digite o KeshPin original de 16 digitos a dividir:\n0. Voltar"
		}
		if len(parts) == 4 {
			amt, _ := strconv.ParseInt(parts[3], 10, 64)
			splitRes, err := g.voucherService.SplitVoucherIndependent(ctx, voucher.IndependentSplitParams{
				Pin:              parts[2],
				SpendAmountCents: amt * 100,
				CustomerPhone:    phone,
				ServiceName:      "USSD_SPLIT_TROCO",
			})
			if err != nil {
				return fmt.Sprintf("END Erro no Split: %v", err)
			}

			prevMT := float64(splitRes.PreviousBalanceCents) / 100.0
			spentMT := float64(splitRes.SpendAmountCents) / 100.0
			changeMT := float64(splitRes.ChangeAmountCents) / 100.0
			return fmt.Sprintf("END Troco Kesh gerado com sucesso!\n"+
				"Saldo anterior: %.2f MT\n"+
				"Usaste: %.2f MT\n"+
				"Novo KeshPin: %s\n"+
				"Saldo atual: %.2f MT\n"+
				"SMS enviado para %s.",
				prevMT, spentMT, splitRes.ChangeVoucherPin, changeMT, phone)
		}

	case "6": // Minha Karteira
		if len(parts) == 2 {
			return "CON Minha Karteira:\n" +
				"1. Verificar KeshPin\n" +
				"2. Meu Saldo\n" +
				"3. Recarregar Carteira com KeshPin\n" +
				"0. Voltar"
		}

		subOpt := parts[2]
		if subOpt == "0" {
			balanceMZN := float64(balanceCents) / 100.0
			return fmt.Sprintf("CON KeshVoucher - Saldo: %.2f MT\n"+
				"1. Comprar Kesh\n"+
				"2. Enviar Kesh (TxovaKesh)\n"+
				"3. Recarregar Carteira Movel (Taxa 3%%)\n"+
				"4. Credelec EDM (Energia)\n"+
				"5. Troco / Dividir Kesh\n"+
				"6. Minha Karteira\n"+
				"0. Sair", balanceMZN)
		}

		if subOpt == "1" { // Verificar KeshPin
			if len(parts) == 3 {
				return "CON Digite o KeshPin de 16 digitos para consulta de saldo:\n0. Voltar"
			}
			if parts[3] == "0" {
				return "CON Minha Karteira:\n1. Verificar KeshPin\n2. Meu Saldo\n3. Recarregar Carteira com KeshPin\n0. Voltar"
			}
			cleanPin, valid := g.voucherService.Generator().CleanAndValidatePin(parts[3])
			if !valid {
				return "END O KeshPin introduzido e invalido (falha de checksum de Luhn)."
			}
			pinHash := g.voucherService.Generator().HashPin(cleanPin)

			var v struct {
				Status               string
				InitialAmountCents   int64
				RemainingAmountCents int64
				ExpiresAt            time.Time
			}
			err := g.pool.QueryRow(ctx, `
				SELECT status, initial_amount_cents, remaining_amount_cents, expires_at
				FROM vouchers
				WHERE pin_hash = $1
			`, pinHash).Scan(&v.Status, &v.InitialAmountCents, &v.RemainingAmountCents, &v.ExpiresAt)
			if err != nil {
				return "END KeshPin nao encontrado no sistema Kesh."
			}

			initMT := float64(v.InitialAmountCents) / 100.0
			remMT := float64(v.RemainingAmountCents) / 100.0

			switch v.Status {
			case "ACTIVE":
				return fmt.Sprintf("END KeshPin Ativo!\nSaldo Inicial: %.2f MT\nSaldo Atual: %.2f MT\nValidade: %s",
					initMT, remMT, v.ExpiresAt.Format("02/01/2006"))
			case "SPLIT":
				return fmt.Sprintf("END KeshPin Dividido (Split)!\nSaldo Inicial: %.2f MT\nSaldo Atual: %.2f MT (Usado em split para gerar novo PIN)\nValidade: %s",
					initMT, remMT, v.ExpiresAt.Format("02/01/2006"))
			case "REDEEMED":
				return fmt.Sprintf("END KeshPin Totalmente Resgatado!\nSaldo Inicial: %.2f MT\nSaldo Atual: 0.00 MT", initMT)
			case "CANCELLED":
				return fmt.Sprintf("END KeshPin Cancelado/Bloqueado.\nSaldo Inicial: %.2f MT\nSaldo Atual: 0.00 MT", initMT)
			case "EXPIRED":
				return fmt.Sprintf("END KeshPin Expirado.\nSaldo Inicial: %.2f MT\nSaldo Atual: 0.00 MT", initMT)
			default:
				return fmt.Sprintf("END KeshPin Estado: %s\nSaldo Inicial: %.2f MT\nSaldo Atual: %.2f MT", v.Status, initMT, remMT)
			}
		}

		if subOpt == "2" { // Meu Saldo
			var liveBalance int64
			_ = g.pool.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1", walletID).Scan(&liveBalance)
			liveMT := float64(liveBalance) / 100.0
			return fmt.Sprintf("END KeshVoucher - Saldo da Carteira:\nDisponivel: %.2f MT\nID Mae: %s\nTitular: %s\nConta Ativa.",
				liveMT, idMae, fullName)
		}

		if subOpt == "3" { // Recarregar Carteira com KeshPin
			if len(parts) == 3 {
				return "CON Digite o KeshPin de 16 digitos para depositar na sua Carteira Kesh:\n0. Voltar"
			}
			if parts[3] == "0" {
				return "CON Minha Karteira:\n1. Verificar KeshPin\n2. Meu Saldo\n3. Recarregar Carteira com KeshPin\n0. Voltar"
			}
			depRes, err := g.voucherService.DepositVoucherToWallet(ctx, parts[3], walletID)
			if err != nil {
				return fmt.Sprintf("END Falha no deposito: %v", err)
			}
			depMT := float64(depRes.AmountCents) / 100.0
			newBalMT := float64(depRes.NewBalanceCents) / 100.0
			return fmt.Sprintf("END Recarga da Carteira concluida com sucesso!\nValor Creditado: %.2f MT\nNovo Saldo: %.2f MT\nKeshPin queimado e creditado.",
				depMT, newBalMT)
		}
	}

	return "END Opcao invalida. Marque *777# novamente."
}

func generateCredelecToken() string {
	groups := make([]string, 5)
	for i := range groups {
		n, err := rand.Int(rand.Reader, big.NewInt(10000))
		if err != nil {
			groups[i] = "0000"
			continue
		}
		groups[i] = fmt.Sprintf("%04d", n.Int64())
	}
	return strings.Join(groups, "-")
}
