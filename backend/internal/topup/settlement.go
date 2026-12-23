// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// SettlementBatch representa um lote diário de liquidação (D+1 Clearing & Settlement).
type SettlementBatch struct {
	ID              string    `json:"id"`
	SettlementDate  string    `json:"settlement_date"`
	TotalGrossCents int64     `json:"total_gross_cents"`
	TotalFeeCents   int64     `json:"total_fee_cents"`
	TotalNetCents   int64     `json:"total_net_cents"`
	TxCount         int       `json:"tx_count"`
	Status          string    `json:"status"`
	ExecutedBy      string    `json:"executed_by"`
	CreatedAt       time.Time `json:"created_at"`
}

// RunDailySettlement executa ou retorna de forma idempotente o lote de liquidação diária (D+1).
// Se dateStr estiver vazio, utiliza o dia anterior em UTC (YYYY-MM-DD).
func (s *TopupService) RunDailySettlement(ctx context.Context, dateStr, executedBy string) (*SettlementBatch, error) {
	dateStr = strings.TrimSpace(dateStr)
	if dateStr == "" {
		dateStr = time.Now().UTC().AddDate(0, 0, -1).Format("2006-01-02")
	}

	parsedDate, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		return nil, fmt.Errorf("data de liquidação inválida (%s): use o formato YYYY-MM-DD", dateStr)
	}

	dayStart := time.Date(parsedDate.Year(), parsedDate.Month(), parsedDate.Day(), 0, 0, 0, 0, time.UTC)
	dayEnd := dayStart.AddDate(0, 0, 1)

	// Agregar resgates de comerciantes (líquido + taxa) e receitas de taxas avulsas (FEE_REVENUE)
	var redeemNetCents, redeemFeeCents, standaloneFeeCents int64
	var redeemCount, feeRevCount int
	err = s.pool.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(CASE WHEN tx_type = 'VOUCHER_REDEEM_MERCHANT' THEN amount_cents ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN tx_type = 'VOUCHER_REDEEM_MERCHANT' THEN fee_cents ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN tx_type = 'FEE_REVENUE' THEN amount_cents ELSE 0 END), 0),
			COALESCE(COUNT(*) FILTER (WHERE tx_type = 'VOUCHER_REDEEM_MERCHANT'), 0),
			COALESCE(COUNT(*) FILTER (WHERE tx_type = 'FEE_REVENUE'), 0)
		FROM ledger_transactions
		WHERE created_at >= $1 AND created_at < $2
		  AND tx_type IN ('VOUCHER_REDEEM_MERCHANT', 'FEE_REVENUE')
	`, dayStart, dayEnd).Scan(&redeemNetCents, &redeemFeeCents, &standaloneFeeCents, &redeemCount, &feeRevCount)
	if err != nil {
		return nil, fmt.Errorf("falha ao agregar transações de liquidação: %w", err)
	}

	totalNetCents := redeemNetCents
	totalFeeCents := redeemFeeCents
	if standaloneFeeCents > totalFeeCents {
		totalFeeCents = standaloneFeeCents
	}
	totalGrossCents := totalNetCents + totalFeeCents
	txCount := redeemCount

	summaryBytes, _ := json.Marshal(map[string]interface{}{
		"redeem_net_cents":     redeemNetCents,
		"redeem_fee_cents":     redeemFeeCents,
		"standalone_fee_cents": standaloneFeeCents,
		"redeem_count":         redeemCount,
		"fee_revenue_count":    feeRevCount,
	})

	var batch SettlementBatch
	err = s.pool.QueryRow(ctx, `
		INSERT INTO settlement_batches (
			settlement_date, total_gross_cents, total_fee_cents, total_net_cents,
			tx_count, status, executed_by, summary
		) VALUES ($1::date, $2, $3, $4, $5, 'COMPLETED', NULLIF($6, '')::UUID, $7::jsonb)
		ON CONFLICT (settlement_date) DO NOTHING
		RETURNING id, settlement_date::text, total_gross_cents, total_fee_cents, total_net_cents,
		          tx_count, status, COALESCE(executed_by::text, ''), created_at
	`, dateStr, totalGrossCents, totalFeeCents, totalNetCents, txCount, strings.TrimSpace(executedBy), string(summaryBytes)).Scan(
		&batch.ID, &batch.SettlementDate, &batch.TotalGrossCents, &batch.TotalFeeCents, &batch.TotalNetCents,
		&batch.TxCount, &batch.Status, &batch.ExecutedBy, &batch.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			// Lote já existente para esta data (idempotência)
			err = s.pool.QueryRow(ctx, `
				SELECT id, settlement_date::text, total_gross_cents, total_fee_cents, total_net_cents,
				       tx_count, status, COALESCE(executed_by::text, ''), created_at
				FROM settlement_batches
				WHERE settlement_date = $1::date
			`, dateStr).Scan(
				&batch.ID, &batch.SettlementDate, &batch.TotalGrossCents, &batch.TotalFeeCents, &batch.TotalNetCents,
				&batch.TxCount, &batch.Status, &batch.ExecutedBy, &batch.CreatedAt,
			)
			if err != nil {
				return nil, fmt.Errorf("falha ao recuperar lote de liquidação existente: %w", err)
			}
			return &batch, nil
		}
		return nil, fmt.Errorf("falha ao criar lote de liquidação: %w", err)
	}

	return &batch, nil
}

// ListSettlementBatches lista os lotes de liquidação mais recentes.
func (s *TopupService) ListSettlementBatches(ctx context.Context, limit int) ([]SettlementBatch, error) {
	if limit <= 0 || limit > 200 {
		limit = 30
	}

	rows, err := s.pool.Query(ctx, `
		SELECT id, settlement_date::text, total_gross_cents, total_fee_cents, total_net_cents,
		       tx_count, status, COALESCE(executed_by::text, ''), created_at
		FROM settlement_batches
		ORDER BY settlement_date DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("falha ao listar lotes de liquidação: %w", err)
	}
	defer rows.Close()

	batches := make([]SettlementBatch, 0)
	for rows.Next() {
		var b SettlementBatch
		if err := rows.Scan(
			&b.ID, &b.SettlementDate, &b.TotalGrossCents, &b.TotalFeeCents, &b.TotalNetCents,
			&b.TxCount, &b.Status, &b.ExecutedBy, &b.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("falha ao ler lote de liquidação: %w", err)
		}
		batches = append(batches, b)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("erro durante iteração dos lotes de liquidação: %w", err)
	}

	return batches, nil
}
