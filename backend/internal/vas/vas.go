// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package vas

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Bundle representa um pacote de telecomunicações
type Bundle struct {
	ID          string `json:"id"`
	Operator    string `json:"operator"` // VODACOM, MOVITEL, TMCEL
	Category    string `json:"category"` // DATA, VOICE, ALL_IN_ONE, SOCIAL
	Name        string `json:"name"`
	Description string `json:"description"`
	Validity    string `json:"validity"` // 24H, 7D, 30D
	PriceCents  int64  `json:"price_cents"`
}

// CredelecQuote orçamento da compra de eletricidade
type CredelecQuote struct {
	MeterNumber   string    `json:"meter_number"`
	ClientName    string    `json:"client_name"`
	AmountCents   int64     `json:"amount_cents"`
	EnergyCents   int64     `json:"energy_cents"`
	WasteFeeCents int64     `json:"waste_fee_cents"` // Taxa de Lixo Municipal
	KwhUnits      float64   `json:"kwh_units"`
	Token         string    `json:"token"` // 20 dígitos no formato XXXX-XXXX-XXXX-XXXX-XXXX
	CreatedAt     time.Time `json:"created_at"`
}

// GiftCardItem catálogo de cartões de oferta
type GiftCardItem struct {
	ID          string `json:"id"`
	Brand       string `json:"brand"`
	Category    string `json:"category"`
	Name        string `json:"name"`
	AmountCents int64  `json:"amount_cents"`
	Icon        string `json:"icon"`
}

// PrizeSlot representa um dos 6 lugares da Roda da Sorte
type PrizeSlot struct {
	Index      int    `json:"index"`       // 0 a 5
	Label      string `json:"label"`       // Ex: "2 Kesh", "Não ganhou nada"
	Type       string `json:"type"`        // "NONE", "EXTRA_SPIN", "KESH"
	PrizeCents int64  `json:"prize_cents"` // 0, 200, 500, 1000
	Icon       string `json:"icon"`
	Color      string `json:"color"`
}

// UserSpinStatus informa o saldo de giros disponíveis para um utilizador
type UserSpinStatus struct {
	UserPhone            string     `json:"user_phone"`
	DailySpinsRemaining  int        `json:"daily_spins_remaining"`
	LastDailySpinAt      *time.Time `json:"last_daily_spin_at,omitempty"`
	BurnSpinsAccumulated int        `json:"burn_spins_accumulated"`
	CentsBurnedCounter   int64      `json:"cents_burned_counter"`
	TotalSpinsAvailable  int        `json:"total_spins_available"`
	NextFreeSpinInCents  int64      `json:"next_free_spin_in_cents"`
}

// ArcadeResult resultado do Spin & Win ou Quiz
type ArcadeResult struct {
	GameType             string    `json:"game_type"` // SPIN_WIN, QUIZ
	UserPhone            string    `json:"user_phone"`
	SlotIndex            int       `json:"slot_index"` // 0 a 5 para a animação da roda
	Won                  bool      `json:"won"`
	PrizeType            string    `json:"prize_type"` // NONE, EXTRA_SPIN, KESH
	PrizeCents           int64     `json:"prize_cents"`
	PrizeLabel           string    `json:"prize_label"`
	VoucherPin           string    `json:"voucher_pin,omitempty"`
	VoucherSerial        string    `json:"voucher_serial,omitempty"`
	TotalSpinsRemaining  int       `json:"total_spins_remaining"`
	Message              string    `json:"message"`
	Timestamp            time.Time `json:"timestamp"`
}

type VASService struct {
	mu         sync.RWMutex
	prizeSlots []PrizeSlot
}

func NewVASService() *VASService {
	// 6 Lugares oficiais da Roda da Sorte solicitados:
	// 2 "Não ganhou nada", 1 "Gire novamente", 1 "2 Kesh", 1 "5 Kesh", 1 "10 Kesh"
	defaultSlots := []PrizeSlot{
		{Index: 0, Label: "Não ganhou nada", Type: "NONE", PrizeCents: 0, Icon: "Frown", Color: "#475569"},
		{Index: 1, Label: "Gire novamente", Type: "EXTRA_SPIN", PrizeCents: 0, Icon: "RotateCw", Color: "#0284c7"},
		{Index: 2, Label: "2 Kesh", Type: "KESH", PrizeCents: 200, Icon: "Coins", Color: "#16a34a"},
		{Index: 3, Label: "Não ganhou nada", Type: "NONE", PrizeCents: 0, Icon: "Frown", Color: "#64748b"},
		{Index: 4, Label: "5 Kesh", Type: "KESH", PrizeCents: 500, Icon: "Gift", Color: "#ea580c"},
		{Index: 5, Label: "10 Kesh", Type: "KESH", PrizeCents: 1000, Icon: "Trophy", Color: "#eab308"},
	}

	return &VASService{
		prizeSlots: defaultSlots,
	}
}

// GetDailyPrizes retorna os 6 slots configurados
func (s *VASService) GetDailyPrizes() []PrizeSlot {
	s.mu.RLock()
	defer s.mu.RUnlock()
	copied := make([]PrizeSlot, len(s.prizeSlots))
	copy(copied, s.prizeSlots)
	return copied
}

// UpdateDailyPrizes atualiza a configuração dos 6 slots de prémios do dia
func (s *VASService) UpdateDailyPrizes(newSlots []PrizeSlot) error {
	if len(newSlots) != 6 {
		return errors.New("a Roda da Sorte exige exatamente 6 slots de prémios")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range newSlots {
		newSlots[i].Index = i
	}
	s.prizeSlots = newSlots
	return nil
}

// GetUserSpinStatus calcula quantos spins o utilizador tem hoje (1 diário gratuito + acumulados de queima)
func (s *VASService) GetUserSpinStatus(ctx context.Context, pool *pgxpool.Pool, phone string) (*UserSpinStatus, error) {
	if phone == "" {
		phone = "+258840000000"
	}

	var dailySpins int
	var lastDailyAt *time.Time
	var burnSpins int
	var centsBurned int64

	row := pool.QueryRow(ctx, `
		SELECT daily_spins_remaining, last_daily_spin_at, burn_spins_accumulated, cents_burned_counter
		FROM arcade_spins
		WHERE user_phone = $1
	`, phone)

	err := row.Scan(&dailySpins, &lastDailyAt, &burnSpins, &centsBurned)
	if err != nil {
		// Nunca jogou: tem 1 spin diário gratuito garantido
		return &UserSpinStatus{
			UserPhone:            phone,
			DailySpinsRemaining:  1,
			LastDailySpinAt:      nil,
			BurnSpinsAccumulated: 0,
			CentsBurnedCounter:   0,
			TotalSpinsAvailable:  1,
			NextFreeSpinInCents:  10000,
		}, nil
	}

	// Verificar se já passou para o dia seguinte (reset diário)
	now := time.Now()
	if lastDailyAt != nil {
		if now.Year() != lastDailyAt.Year() || now.YearDay() != lastDailyAt.YearDay() {
			dailySpins = 1 // Novo dia, novo spin gratuito!
		}
	} else {
		dailySpins = 1
	}

	total := dailySpins + burnSpins
	centsMod := centsBurned % 10000
	nextIn := int64(10000) - centsMod
	if nextIn == 0 {
		nextIn = 10000
	}

	return &UserSpinStatus{
		UserPhone:            phone,
		DailySpinsRemaining:  dailySpins,
		LastDailySpinAt:      lastDailyAt,
		BurnSpinsAccumulated: burnSpins,
		CentsBurnedCounter:   centsBurned,
		TotalSpinsAvailable:  total,
		NextFreeSpinInCents:  nextIn,
	}, nil
}

// PlaySpinAndWin executa o giro na Roda da Sorte com exatamente 5% de chance de ganhar Kesh
func (s *VASService) PlaySpinAndWin(ctx context.Context, pool *pgxpool.Pool, phone string) (*ArcadeResult, error) {
	if phone == "" {
		phone = "+258840000000"
	}

	status, err := s.GetUserSpinStatus(ctx, pool, phone)
	if err != nil {
		return nil, err
	}

	if status.TotalSpinsAvailable <= 0 {
		return nil, errors.New("não possui giros disponíveis hoje. Realize recargas ou divida KeshPins (+1 giro grátis a cada 100 MT queimados)!")
	}

	now := time.Now()
	// Consumir 1 spin (prioriza o diário gratuito, depois o acumulado)
	usedDaily := false
	if status.DailySpinsRemaining > 0 {
		usedDaily = true
		status.DailySpinsRemaining--
	} else if status.BurnSpinsAccumulated > 0 {
		status.BurnSpinsAccumulated--
	}

	// -------------------------------------------------------------
	// ALGORITMO CRIPTOGRÁFICO DE SORTEIO:
	// Chance de vitória calibrada em exatamente 5.0% de ganhar Kesh!
	// -------------------------------------------------------------
	n, _ := rand.Int(rand.Reader, big.NewInt(1000)) // 0 a 999
	seed := n.Int64()

	var chosenIndex int
	var won bool
	var prizeType string
	var prizeCents int64
	var label string
	var msg string

	switch {
	case seed < 50: // 0 a 49 = EXATAMENTE 5.0% DE CHANCE DE GANHAR KESH!
		won = true
		prizeType = "KESH"
		if seed < 35 { // 35/50 = 70% das vitórias -> 2 Kesh (Slot 2)
			chosenIndex = 2
			prizeCents = 200
			label = "2 Kesh"
			msg = "Parabéns! Ganhou 2 Kesh creditados em voucher!"
		} else if seed < 45 { // 10/50 = 20% das vitórias -> 5 Kesh (Slot 4)
			chosenIndex = 4
			prizeCents = 500
			label = "5 Kesh"
			msg = "Excelente! Ganhou 5 Kesh para recargas ou pagamentos!"
		} else { // 5/50 = 10% das vitórias -> 10 Kesh (Slot 5)
			chosenIndex = 5
			prizeCents = 1000
			label = "10 Kesh"
			msg = "FANTÁSTICO! Ganhou o prémio máximo do dia de 10 Kesh!"
		}

	case seed < 200: // 50 a 199 = 15.0% de "Gire novamente" (Slot 1)
		chosenIndex = 1
		won = false
		prizeType = "EXTRA_SPIN"
		prizeCents = 0
		label = "Gire novamente"
		msg = "A sorte sorriu! Ganhou +1 Giro Imediato na Roda!"
		// Devolve 1 spin acumulado de bónus
		status.BurnSpinsAccumulated++

	default: // 200 a 999 = 80.0% de "Não ganhou nada" (Slot 0 ou Slot 3)
		won = false
		prizeType = "NONE"
		prizeCents = 0
		if seed%2 == 0 {
			chosenIndex = 0
		} else {
			chosenIndex = 3
		}
		label = "Não ganhou nada"
		msg = "Não foi desta vez! Volte amanhã ou queime vouchers para girar novamente."
	}

	// Persistir atualização na base de dados
	if usedDaily {
		_, _ = pool.Exec(ctx, `
			INSERT INTO arcade_spins (user_phone, daily_spins_remaining, last_daily_spin_at, burn_spins_accumulated, updated_at)
			VALUES ($1, 0, $2, $3, NOW())
			ON CONFLICT (user_phone) DO UPDATE
			SET daily_spins_remaining = 0,
			    last_daily_spin_at = $2,
			    burn_spins_accumulated = $3,
			    updated_at = NOW()
		`, phone, now, status.BurnSpinsAccumulated)
	} else {
		_, _ = pool.Exec(ctx, `
			UPDATE arcade_spins
			SET burn_spins_accumulated = $1, updated_at = NOW()
			WHERE user_phone = $2
		`, status.BurnSpinsAccumulated, phone)
	}

	totalRemaining := status.DailySpinsRemaining + status.BurnSpinsAccumulated

	return &ArcadeResult{
		GameType:            "SPIN_WIN",
		UserPhone:           phone,
		SlotIndex:           chosenIndex,
		Won:                 won,
		PrizeType:           prizeType,
		PrizeCents:          prizeCents,
		PrizeLabel:          label,
		TotalSpinsRemaining: totalRemaining,
		Message:             msg,
		Timestamp:           now,
	}, nil
}

// GetTelecomBundles retorna o catálogo oficial de recargas e pacotes de Moçambique
func (s *VASService) GetTelecomBundles() []Bundle {
	return []Bundle{
		// --- VODACOM MOÇAMBIQUE ---
		{ID: "vod_data_500mb", Operator: "VODACOM", Category: "DATA", Name: "Net Diária 500MB", Description: "500MB válidos por 24 horas", Validity: "24 Horas", PriceCents: 1500},
		{ID: "vod_data_15gb", Operator: "VODACOM", Category: "DATA", Name: "Net Diária 1.5GB", Description: "1.5GB de internet rápida", Validity: "24 Horas", PriceCents: 3500},
		{ID: "vod_data_3gb", Operator: "VODACOM", Category: "DATA", Name: "Net Semanal 3GB", Description: "3GB válidos por 7 dias", Validity: "7 Dias", PriceCents: 12000},
		{ID: "vod_data_7gb", Operator: "VODACOM", Category: "DATA", Name: "Net Semanal 7GB", Description: "7GB para navegar à vontade", Validity: "7 Dias", PriceCents: 25000},
		{ID: "vod_data_15gb_m", Operator: "VODACOM", Category: "DATA", Name: "Net Mensal 15GB", Description: "15GB para o mês inteiro", Validity: "30 Dias", PriceCents: 50000},
		{ID: "vod_data_40gb_m", Operator: "VODACOM", Category: "DATA", Name: "Net Mensal 40GB Giga", Description: "40GB alta velocidade", Validity: "30 Dias", PriceCents: 100000},
		{ID: "vod_tudo_50", Operator: "VODACOM", Category: "ALL_IN_ONE", Name: "Mega Tudo Num 50 MT", Description: "60 Minutos + 800MB + 100 SMS", Validity: "48 Horas", PriceCents: 5000},
		{ID: "vod_tudo_200", Operator: "VODACOM", Category: "ALL_IN_ONE", Name: "Mega Tudo Num 200 MT", Description: "300 Minutos + 4GB + 500 SMS", Validity: "7 Dias", PriceCents: 20000},
		{ID: "vod_social_sem", Operator: "VODACOM", Category: "SOCIAL", Name: "Social Ilimitado Semanal", Description: "WhatsApp + Facebook + TikTok sem gastar dados", Validity: "7 Dias", PriceCents: 5000},

		// --- MOVITEL ---
		{ID: "mov_data_ilim_d", Operator: "MOVITEL", Category: "DATA", Name: "Net Diária Ilimitada", Description: "Navegação sem limites por 24h", Validity: "24 Horas", PriceCents: 2500},
		{ID: "mov_data_5gb_sem", Operator: "MOVITEL", Category: "DATA", Name: "Net Semanal 5GB", Description: "5GB para toda a semana", Validity: "7 Dias", PriceCents: 10000},
		{ID: "mov_data_25gb_m", Operator: "MOVITEL", Category: "DATA", Name: "Net Mensal 25GB", Description: "25GB válidos por 30 dias", Validity: "30 Dias", PriceCents: 45000},
		{ID: "mov_data_60gb_m", Operator: "MOVITEL", Category: "DATA", Name: "Super Net Mensal 60GB", Description: "60GB tráfego ilimitado", Validity: "30 Dias", PriceCents: 95000},
		{ID: "mov_voice_ilim", Operator: "MOVITEL", Category: "VOICE", Name: "Movi Voz Ilimitada", Description: "Chamadas ilimitadas Movi-Movi", Validity: "7 Dias", PriceCents: 7500},

		// --- TMCEL ---
		{ID: "tmc_giga_1gb", Operator: "TMCEL", Category: "DATA", Name: "Giga Diário 1GB", Description: "1GB rede TMcel nacional", Validity: "24 Horas", PriceCents: 2000},
		{ID: "tmc_giga_4gb", Operator: "TMCEL", Category: "DATA", Name: "Giga Semanal 4GB", Description: "4GB válidos por 7 dias", Validity: "7 Dias", PriceCents: 11000},
		{ID: "tmc_giga_20gb", Operator: "TMCEL", Category: "DATA", Name: "Giga Mensal 20GB", Description: "20GB para trabalhar e estudar", Validity: "30 Dias", PriceCents: 48000},
		{ID: "tmc_giro_voz", Operator: "TMCEL", Category: "VOICE", Name: "Giro Voz Multirrede", Description: "120 Minutos para qualquer operadora", Validity: "7 Dias", PriceCents: 8500},
	}
}

// GenerateCredelecToken simula a compra de energia EDM e gera o token de 20 dígitos
func (s *VASService) GenerateCredelecToken(meterNumber string, amountCents int64) (*CredelecQuote, error) {
	if len(meterNumber) < 8 {
		return nil, fmt.Errorf("número de contador Credelec inválido")
	}
	if amountCents < 5000 { // Mínimo 50 MT
		return nil, fmt.Errorf("o valor mínimo para Credelec é de 50.00 MZN")
	}

	wasteFeeCents := int64(3500) // Taxa de Lixo 35.00 MZN
	energyCents := amountCents - wasteFeeCents
	if energyCents <= 0 {
		energyCents = amountCents
		wasteFeeCents = 0
	}

	// Tarifa doméstica média: 6.80 MT por kWh (680 centavos)
	kwhUnits := float64(energyCents) / 680.0

	// Gerar token de 20 dígitos no formato XXXX-XXXX-XXXX-XXXX-XXXX
	t1, _ := rand.Int(rand.Reader, big.NewInt(9000))
	t2, _ := rand.Int(rand.Reader, big.NewInt(9000))
	t3, _ := rand.Int(rand.Reader, big.NewInt(9000))
	t4, _ := rand.Int(rand.Reader, big.NewInt(9000))
	t5, _ := rand.Int(rand.Reader, big.NewInt(9000))

	token := fmt.Sprintf("%04d-%04d-%04d-%04d-%04d",
		t1.Int64()+1000, t2.Int64()+1000, t3.Int64()+1000, t4.Int64()+1000, t5.Int64()+1000)

	return &CredelecQuote{
		MeterNumber:   meterNumber,
		ClientName:    "Consumidor EDM Residencial",
		AmountCents:   amountCents,
		EnergyCents:   energyCents,
		WasteFeeCents: wasteFeeCents,
		KwhUnits:      float64(int(kwhUnits*100)) / 100,
		Token:         token,
		CreatedAt:     time.Now(),
	}, nil
}

// GetGiftCardCatalog catálogo de cartões presentes parceiros
func (s *VASService) GetGiftCardCatalog() []GiftCardItem {
	return []GiftCardItem{
		{ID: "gc_vip_500", Brand: "Supermercados VIP", Category: "SUPERMERCADO", Name: "Vale Compras VIP 500 MT", AmountCents: 50000, Icon: "ShoppingBag"},
		{ID: "gc_vip_2000", Brand: "Supermercados VIP", Category: "SUPERMERCADO", Name: "Vale Compras VIP 2.000 MT", AmountCents: 200000, Icon: "ShoppingBag"},
		{ID: "gc_recheio_1000", Brand: "Recheio Cash & Carry", Category: "GROCERY", Name: "Recheio Compras 1.000 MT", AmountCents: 100000, Icon: "Store"},
		{ID: "gc_netflix_1m", Brand: "Netflix Moçambique", Category: "STREAMING", Name: "Netflix Premium (1 Mês)", AmountCents: 75000, Icon: "Film"},
		{ID: "gc_spotify_1m", Brand: "Spotify Premium", Category: "MUSIC", Name: "Spotify Individual (1 Mês)", AmountCents: 35000, Icon: "Music"},
		{ID: "gc_psn_1000", Brand: "PlayStation Store", Category: "GAMES", Name: "Cartão PlayStation 1.000 MT", AmountCents: 100000, Icon: "Gamepad"},
	}
}

// QuizQuestion questão cultural de Moçambique
type QuizQuestion struct {
	ID           string   `json:"id"`
	Question     string   `json:"question"`
	Options      []string `json:"options"`
	CorrectIndex int      `json:"correct_index"`
	Explanation  string   `json:"explanation"`
	RewardCents  int64    `json:"reward_cents"`
}

func (s *VASService) GetQuizQuestions() []QuizQuestion {
	return []QuizQuestion{
		{
			ID:           "q1",
			Question:     "Qual é o rio mais extenso que desagua no Oceano Índico em Moçambique?",
			Options:      []string{"Rio Limpopo", "Rio Zambeze", "Rio Rovuma", "Rio Save"},
			CorrectIndex: 1,
			Explanation:  "O Rio Zambeze é o mais longo a cruzar e desaguar em Moçambique, onde se localiza a Hidroelétrica de Cahora Bassa.",
			RewardCents:  100, // 1 Kesh
		},
		{
			ID:           "q2",
			Question:     "Na gíria popular moçambicana, o que significa a expressão 'Txova'?",
			Options:      []string{"Correr muito rápido", "Empurrar / Avançar", "Comer bastante", "Dormir cedo"},
			CorrectIndex: 1,
			Explanation:  "'Txova' significa empurrar ou dar impulso, origem de expressões como 'Txova Xita Duma' e 'TxovaKesh'!",
			RewardCents:  100,
		},
		{
			ID:           "q3",
			Question:     "Qual província moçambicana é conhecida pela cidade histórica de Inhambane e a praia do Tofo?",
			Options:      []string{"Província de Gaza", "Província de Inhambane", "Província de Sofala", "Província de Nampula"},
			CorrectIndex: 1,
			Explanation:  "Inhambane é a Terra da Boa Gente, famosa pelas praias do Tofo e Barra e centro turístico de renome.",
			RewardCents:  100,
		},
	}
}
