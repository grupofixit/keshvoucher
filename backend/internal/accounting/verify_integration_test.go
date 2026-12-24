// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package accounting

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"os"
	"sort"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// TestPropertyBasedConservationAndRounding executa 2.000 sequências aleatórias de splits,
// taxas e IVA verificando invariantes matemáticos sem deriva nem overflow.
func TestPropertyBasedConservationAndRounding(t *testing.T) {
	rng := rand.New(rand.NewSource(20261224))
	for i := 0; i < 2000; i++ {
		totalCents := rng.Int63n(50_000_000) + 1
		m, _ := NewMoney(totalCents, "MZN")

		n := rng.Intn(7) + 2
		weights := make([]int64, n)
		for j := range weights {
			weights[j] = rng.Int63n(1000) + 1
		}
		parts, err := SplitLargestRemainder(m, weights)
		if err != nil {
			t.Fatalf("iteração %d: split falhou: %v", i, err)
		}
		var sum int64
		for _, p := range parts {
			if p.AmountCents < 0 {
				t.Fatalf("iteração %d: parte negativa %d", i, p.AmountCents)
			}
			sum += p.AmountCents
		}
		if sum != totalCents {
			t.Fatalf("iteração %d: soma %d != total %d", i, sum, totalCents)
		}

		bps := rng.Int63n(10001)
		fee, net, err := ComputeFeeBps(m, bps)
		if err != nil {
			t.Fatalf("iteração %d: fee falhou: %v", i, err)
		}
		if fee.AmountCents+net.AmountCents != totalCents {
			t.Fatalf("iteração %d: fee+net != total", i)
		}

		base, vat, err := CalculateVATInclusive(fee)
		if err != nil {
			t.Fatalf("iteração %d: vat falhou: %v", i, err)
		}
		if base.AmountCents+vat.AmountCents != fee.AmountCents {
			t.Fatalf("iteração %d: base+vat != fee", i)
		}
	}
}

func connectAccountingTestDB(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("KESH_TEST_DATABASE_URL")
	if dsn == "" {
		dsn = os.Getenv("DATABASE_URL")
	}
	if dsn == "" {
		t.Skip("KESH_TEST_DATABASE_URL/DATABASE_URL não definida; a saltar teste de integração PostgreSQL")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Skipf("PostgreSQL indisponível: %v", err)
	}
	var exists bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public.ledger_accounts') IS NOT NULL`).Scan(&exists); err != nil || !exists {
		pool.Close()
		t.Skip("tabelas Fase 2 (ledger_accounts) não aplicadas na BD de teste")
	}
	return pool
}

func seedTestAccounts(t *testing.T, pool *pgxpool.Pool) (custodyID, userID, revID string) {
	t.Helper()
	ctx := context.Background()
	userID = newUUIDv4()

	// Reutiliza shards sistémicos de teste (shard 59) se já existirem
	ensureSystemShard := func(code, typ, side string, shard int) string {
		var id string
		err := pool.QueryRow(ctx, `
			SELECT id::TEXT FROM ledger_accounts
			WHERE account_type = $1 AND shard_index = $2 AND currency = 'MZN' AND owner_wallet_id IS NULL
		`, typ, shard).Scan(&id)
		if err != nil {
			id = newUUIDv4()
			if _, err := pool.Exec(ctx, `
				INSERT INTO ledger_accounts (id, account_code, account_type, normal_side, shard_index, currency, allow_negative)
				VALUES ($1::UUID, $2, $3, $4, $5, 'MZN', false)
			`, id, code, typ, side, shard); err != nil {
				t.Fatalf("erro ao criar shard %s: %v", typ, err)
			}
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO ledger_account_balances (account_id, currency) VALUES ($1::UUID, 'MZN')
			ON CONFLICT DO NOTHING
		`, id); err != nil {
			t.Fatalf("erro ao criar saldo shard %s: %v", typ, err)
		}
		return id
	}

	custodyID = ensureSystemShard("1010", "CUSTODY_BANK", "DEBIT", 59)
	revID = ensureSystemShard("4010", "FEE_REVENUE", "CREDIT", 59)

	testWalletID := newUUIDv4()
	if _, err := pool.Exec(ctx, `
		INSERT INTO wallets (id, owner_name, owner_type, balance_cents, currency)
		VALUES ($1::UUID, 'Test Accounting User', 'CONSUMER', 0, 'MZN')
	`, testWalletID); err != nil {
		t.Fatalf("erro ao criar wallet de teste: %v", err)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO ledger_accounts (id, account_code, account_type, normal_side, owner_wallet_id, shard_index, currency, allow_negative)
		VALUES ($1::UUID, '2010', 'CONSUMER_WALLET', 'CREDIT', $2::UUID, 0, 'MZN', false)
	`, userID, testWalletID); err != nil {
		t.Fatalf("erro ao criar conta utilizador teste: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO ledger_account_balances (account_id, currency) VALUES ($1::UUID, 'MZN')
	`, userID); err != nil {
		t.Fatalf("erro ao criar saldo utilizador teste: %v", err)
	}
	return custodyID, userID, revID
}

// TestConcurrent100DebitsNoDoubleSpend valida 100 débitos simultâneos sobre o mesmo saldo.
func TestConcurrent100DebitsNoDoubleSpend(t *testing.T) {
	pool := connectAccountingTestDB(t)
	defer pool.Close()

	kr, _ := NewKeyRing("v1", map[string][]byte{"v1": []byte("test-hmac-secret-key-32-bytes!!!")})
	svc := NewLedgerService(pool, kr)
	custodyID, userID, revID := seedTestAccounts(t, pool)
	ctx := context.Background()

	// Credita 5.000 centavos ao utilizador
	_, err := svc.PostJournal(ctx, PostJournalRequest{
		ClientID:       "test-suite",
		Operation:      "FUND",
		IdempotencyKey: newUUIDv4(),
		RequestPayload: map[string]int64{"amt": 5000},
		JournalType:    "TOPUP",
		Currency:       "MZN",
		Legs: []PostingLeg{
			{AccountID: custodyID, Direction: "DEBIT", AmountCents: 5000},
			{AccountID: userID, Direction: "CREDIT", AmountCents: 5000},
		},
	})
	if err != nil {
		t.Fatalf("falha ao financiar conta: %v", err)
	}

	// 100 débitos simultâneos de 100 centavos -> exatamente 50 devem passar
	var okCount, failCount atomic.Int64
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			_, err := svc.PostJournal(ctx, PostJournalRequest{
				ClientID:       "test-suite",
				Operation:      "DEBIT_100",
				IdempotencyKey: fmt.Sprintf("conc-%s-%d", userID, idx),
				RequestPayload: idx,
				JournalType:    "PAYMENT",
				Currency:       "MZN",
				Legs: []PostingLeg{
					{AccountID: userID, Direction: "DEBIT", AmountCents: 100},
					{AccountID: revID, Direction: "CREDIT", AmountCents: 100},
				},
			})
			if err == nil {
				okCount.Add(1)
			} else {
				failCount.Add(1)
			}
		}(i)
	}
	wg.Wait()

	if okCount.Load() != 50 || failCount.Load() != 50 {
		t.Fatalf("esperado 50 sucessos e 50 falhas, obtido ok=%d fail=%d", okCount.Load(), failCount.Load())
	}
	if err := svc.VerifyAccount(ctx, userID); err != nil {
		t.Fatalf("verificação pós-concorrência falhou: %v", err)
	}
	bal, err := svc.GetBalance(ctx, userID, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if bal.AvailableCents != 0 || bal.AccountSeq != 51 {
		t.Fatalf("saldo/seq inesperado após 100 débitos: avail=%d seq=%d", bal.AvailableCents, bal.AccountSeq)
	}
}

// TestSQLTamperAttacksBlockedOrDetected testa ataques SQL diretos (UPDATE, DELETE, TRUNCATE, adulteração).
func TestSQLTamperAttacksBlockedOrDetected(t *testing.T) {
	pool := connectAccountingTestDB(t)
	defer pool.Close()

	kr, _ := NewKeyRing("v1", map[string][]byte{"v1": []byte("test-hmac-secret-key-32-bytes!!!")})
	svc := NewLedgerService(pool, kr)
	custodyID, userID, _ := seedTestAccounts(t, pool)
	ctx := context.Background()

	res, err := svc.PostJournal(ctx, PostJournalRequest{
		ClientID:       "attack-test",
		Operation:      "FUND",
		IdempotencyKey: newUUIDv4(),
		RequestPayload: "fund-1000",
		JournalType:    "TOPUP",
		Currency:       "MZN",
		Legs: []PostingLeg{
			{AccountID: custodyID, Direction: "DEBIT", AmountCents: 1000},
			{AccountID: userID, Direction: "CREDIT", AmountCents: 1000},
		},
	})
	if err != nil {
		t.Fatal(err)
	}

	// Ataques bloqueados por triggers append-only
	attacks := []string{
		fmt.Sprintf(`UPDATE ledger_postings SET amount_cents = 9999 WHERE journal_id = '%s'`, res.JournalID),
		fmt.Sprintf(`DELETE FROM ledger_postings WHERE journal_id = '%s'`, res.JournalID),
		`TRUNCATE ledger_postings`,
	}
	for _, sqlCmd := range attacks {
		_, err := pool.Exec(ctx, sqlCmd)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "P0001" {
			t.Fatalf("ataque %q não foi bloqueado com P0001: %v", sqlCmd, err)
		}
	}

	// Ataque de adulteração na projeção -> VerifyAccount deve detetar e congelar a conta
	_, _ = pool.Exec(ctx, `UPDATE ledger_account_balances SET posted_cents = posted_cents + 50000 WHERE account_id = $1::UUID`, userID)
	if err := svc.VerifyAccount(ctx, userID); !errors.Is(err, ErrTamperDetected) {
		t.Fatalf("esperado ErrTamperDetected após adulteração de saldo, obtido: %v", err)
	}
}

func TestHoldReleaseAndCommitLifecycle(t *testing.T) {
	pool := connectAccountingTestDB(t)
	defer pool.Close()

	kr, _ := NewKeyRing("v1", map[string][]byte{"v1": []byte("test-hmac-secret-key-32-bytes!!!")})
	svc := NewLedgerService(pool, kr)
	custodyID, userID, _ := seedTestAccounts(t, pool)
	ctx := context.Background()

	_, err := svc.PostJournal(ctx, PostJournalRequest{
		ClientID:       "hold-test",
		Operation:      "FUND",
		IdempotencyKey: newUUIDv4(),
		RequestPayload: "fund-2000",
		JournalType:    "TOPUP",
		Currency:       "MZN",
		Legs: []PostingLeg{
			{AccountID: custodyID, Direction: "DEBIT", AmountCents: 2000},
			{AccountID: userID, Direction: "CREDIT", AmountCents: 2000},
		},
	})
	if err != nil {
		t.Fatal(err)
	}

	h1, err := svc.HoldFunds(ctx, userID, 1200, "MZN", "ESCROW_HOLD", "ref-1", newUUIDv4(), nil)
	if err != nil {
		t.Fatalf("HoldFunds falhou: %v", err)
	}
	bal, err := svc.GetBalance(ctx, userID, time.Now())
	if err != nil || bal.AvailableCents != 800 || bal.HeldCents != 1200 {
		t.Fatalf("saldo após hold inesperado: %+v err=%v", bal, err)
	}

	// Hold acima do disponível (800) deve falhar pela constraint non-negative
	if _, err := svc.HoldFunds(ctx, userID, 900, "MZN", "OVER_HOLD", "ref-2", newUUIDv4(), nil); err == nil {
		t.Fatal("esperado erro ao reter acima do available_cents")
	}

	if err := svc.ReleaseHold(ctx, h1); err != nil {
		t.Fatalf("ReleaseHold falhou: %v", err)
	}
	bal, err = svc.GetBalance(ctx, userID, time.Now())
	if err != nil || bal.AvailableCents != 2000 || bal.HeldCents != 0 {
		t.Fatalf("saldo após release inesperado: %+v err=%v", bal, err)
	}

	h2, err := svc.HoldFunds(ctx, userID, 500, "MZN", "CARD_HOLD", "ref-3", newUUIDv4(), nil)
	if err != nil {
		t.Fatal(err)
	}
	accID, amt, curr, err := svc.CommitHold(ctx, h2)
	if err != nil || accID != userID || amt != 500 || curr != "MZN" {
		t.Fatalf("CommitHold inesperado: acc=%s amt=%d curr=%s err=%v", accID, amt, curr, err)
	}

	tb, err := VerifyTrialBalance(ctx, pool, "MZN")
	if err != nil || !tb.IsBalanced {
		t.Fatalf("balancete global desequilibrado: %+v err=%v", tb, err)
	}
}

func BenchmarkMoneySplitAndVAT(b *testing.B) {
	m, _ := NewMoney(150075, "MZN")
	weights := []int64{45, 35, 20}
	latencies := make([]time.Duration, 0, b.N)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		start := time.Now()
		_, _ = SplitLargestRemainder(m, weights)
		_, _, _ = CalculateVATInclusive(m)
		latencies = append(latencies, time.Since(start))
	}
	b.StopTimer()
	if len(latencies) > 0 {
		sort.Slice(latencies, func(i, j int) bool { return latencies[i] < latencies[j] })
		p95 := latencies[int(float64(len(latencies))*0.95)]
		b.ReportMetric(float64(p95.Nanoseconds()), "p95-ns/op")
	}
}
