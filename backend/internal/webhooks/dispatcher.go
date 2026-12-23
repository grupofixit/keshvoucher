// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package webhooks

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

var retryIntervals = []time.Duration{
	30 * time.Second,
	2 * time.Minute,
	15 * time.Minute,
	1 * time.Hour,
	6 * time.Hour,
	24 * time.Hour,
}

type WebhookDispatcher struct {
	pool       *pgxpool.Pool
	httpClient *http.Client
	wg         sync.WaitGroup
}

func NewWebhookDispatcher(pool *pgxpool.Pool) *WebhookDispatcher {
	return &WebhookDispatcher{
		pool: pool,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

// Wait aguarda a conclusão de todas as entregas de webhooks em curso (graceful shutdown).
func (d *WebhookDispatcher) Wait() {
	d.wg.Wait()
}

type EventPayload struct {
	EventID   string      `json:"event_id"`
	EventType string      `json:"event_type"`
	CreatedAt time.Time   `json:"created_at"`
	Data      interface{} `json:"data"`
}

// QueueAndSend enqueue and triggers webhook delivery
func (d *WebhookDispatcher) QueueAndSend(ctx context.Context, credentialID, eventType string, data interface{}) {
	d.wg.Add(1)
	go func() {
		defer d.wg.Done()

		bgCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		var webhookURL, webhookSecret string
		err := d.pool.QueryRow(bgCtx, `
			SELECT COALESCE(webhook_url, ''), webhook_secret
			FROM api_credentials
			WHERE id = $1
		`, credentialID).Scan(&webhookURL, &webhookSecret)
		if err != nil || webhookURL == "" {
			return
		}

		now := time.Now()
		eventID := fmt.Sprintf("evt_%d_%s", now.UnixNano(), credentialID[:8])
		payloadObj := EventPayload{
			EventID:   eventID,
			EventType: eventType,
			CreatedAt: now,
			Data:      data,
		}

		payloadBytes, err := json.Marshal(payloadObj)
		if err != nil {
			log.Printf("[WEBHOOK] Erro ao serializar payload: %v", err)
			return
		}

		ts, headerSignature := signWebhookPayload(now, payloadBytes, webhookSecret)

		var deliveryID string
		err = d.pool.QueryRow(bgCtx, `
			INSERT INTO webhook_deliveries (
				credential_id, event_type, payload, signature, status, attempt_count
			) VALUES ($1, $2, $3, $4, 'PENDING', 1)
			RETURNING id
		`, credentialID, eventType, payloadBytes, headerSignature).Scan(&deliveryID)
		if err != nil {
			log.Printf("[WEBHOOK] Falha ao registar entrega: %v", err)
			return
		}

		d.deliverHTTP(bgCtx, deliveryID, webhookURL, eventType, ts, headerSignature, payloadBytes)
	}()
}

// StartRetryWorker inicia o worker periódico que reenvia entregas FAILED elegíveis a cada 30s.
func (d *WebhookDispatcher) StartRetryWorker(ctx context.Context) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			d.processRetries(ctx)
		}
	}
}

func (d *WebhookDispatcher) processRetries(ctx context.Context) {
	rows, err := d.pool.Query(ctx, `
		SELECT wd.id, wd.event_type, wd.payload, COALESCE(ac.webhook_url, ''), ac.webhook_secret
		FROM webhook_deliveries wd
		JOIN api_credentials ac ON ac.id = wd.credential_id
		WHERE wd.status = 'FAILED'
		  AND wd.next_retry_at <= NOW()
		  AND wd.attempt_count < $1
		ORDER BY wd.next_retry_at ASC
		LIMIT 25
	`, len(retryIntervals))
	if err != nil {
		log.Printf("[WEBHOOK-RETRY] Erro ao consultar entregas falhadas: %v", err)
		return
	}

	type retryItem struct {
		id         string
		eventType  string
		payload    []byte
		webhookURL string
		secret     string
	}
	var items []retryItem
	for rows.Next() {
		var it retryItem
		if err := rows.Scan(&it.id, &it.eventType, &it.payload, &it.webhookURL, &it.secret); err == nil {
			items = append(items, it)
		}
	}
	rows.Close()

	for _, it := range items {
		if ctx.Err() != nil {
			return
		}
		if it.webhookURL == "" {
			_, _ = d.pool.Exec(ctx, `
				UPDATE webhook_deliveries
				SET status = 'DEAD_LETTER', next_retry_at = NULL
				WHERE id = $1 AND status = 'FAILED'
			`, it.id)
			continue
		}

		ts, headerSignature := signWebhookPayload(time.Now(), it.payload, it.secret)

		// Reserva atómica da entrega para evitar duplo reenvio em concorrência
		tag, err := d.pool.Exec(ctx, `
			UPDATE webhook_deliveries
			SET status = 'PENDING', attempt_count = attempt_count + 1, signature = $1
			WHERE id = $2 AND status = 'FAILED'
		`, headerSignature, it.id)
		if err != nil || tag.RowsAffected() == 0 {
			continue
		}

		attemptCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
		d.deliverHTTP(attemptCtx, it.id, it.webhookURL, it.eventType, ts, headerSignature, it.payload)
		cancel()
	}
}

func (d *WebhookDispatcher) deliverHTTP(ctx context.Context, deliveryID, webhookURL, eventType string, ts int64, headerSignature string, payloadBytes []byte) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, webhookURL, bytes.NewBuffer(payloadBytes))
	if err != nil {
		d.markRetry(ctx, deliveryID, 0)
		return
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "KeshVoucher-Webhook/1.0 (Grupo FixIT, Limitada)")
	req.Header.Set("X-Kesh-Event", eventType)
	req.Header.Set("X-Kesh-Delivery-Id", deliveryID)
	req.Header.Set("X-Kesh-Timestamp", fmt.Sprintf("%d", ts))
	req.Header.Set("X-Kesh-Signature", headerSignature)

	resp, err := d.httpClient.Do(req)
	if err != nil {
		log.Printf("[WEBHOOK] Falha de conexão ao entregar webhook para %s: %v", webhookURL, err)
		d.markRetry(ctx, deliveryID, 0)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		_, _ = d.pool.Exec(ctx, `
			UPDATE webhook_deliveries
			SET status = 'DELIVERED', http_status_code = $1, next_retry_at = NULL
			WHERE id = $2
		`, resp.StatusCode, deliveryID)
		log.Printf("[WEBHOOK] Entregue com sucesso! Evento: %s -> Status: %d", eventType, resp.StatusCode)
	} else {
		log.Printf("[WEBHOOK] Servidor do parceiro retornou status %d", resp.StatusCode)
		d.markRetry(ctx, deliveryID, resp.StatusCode)
	}
}

func signWebhookPayload(now time.Time, payloadBytes []byte, secret string) (int64, string) {
	ts := now.Unix()
	signPayload := fmt.Sprintf("%d.%s", ts, string(payloadBytes))
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(signPayload))
	signatureHex := hex.EncodeToString(mac.Sum(nil))
	return ts, fmt.Sprintf("t=%d,v1=%s", ts, signatureHex)
}

func (d *WebhookDispatcher) markRetry(ctx context.Context, deliveryID string, statusCode int) {
	var attempts int
	if err := d.pool.QueryRow(ctx, "SELECT attempt_count FROM webhook_deliveries WHERE id = $1", deliveryID).Scan(&attempts); err != nil {
		return
	}

	if attempts >= len(retryIntervals) {
		_, _ = d.pool.Exec(ctx, `
			UPDATE webhook_deliveries
			SET status = 'DEAD_LETTER', http_status_code = $1, next_retry_at = NULL
			WHERE id = $2
		`, statusCode, deliveryID)
		return
	}

	idx := attempts - 1
	if idx < 0 {
		idx = 0
	}
	nextRetry := time.Now().Add(retryIntervals[idx])
	_, _ = d.pool.Exec(ctx, `
		UPDATE webhook_deliveries
		SET status = 'FAILED', http_status_code = $1, next_retry_at = $2
		WHERE id = $3
	`, statusCode, nextRetry, deliveryID)
}

// DeadLetterItem representa uma entrega de webhook em fila de dead-letter ou com falha persistente.
type DeadLetterItem struct {
	ID             string    `json:"id"`
	CredentialID   string    `json:"credential_id"`
	EventType      string    `json:"event_type"`
	Status         string    `json:"status"`
	HTTPStatusCode int       `json:"http_status_code"`
	AttemptCount   int       `json:"attempt_count"`
	CreatedAt      time.Time `json:"created_at"`
}

// ListDeadLetterWebhooks lista entregas de webhooks em DEAD_LETTER (mais recentes primeiro).
func (d *WebhookDispatcher) ListDeadLetterWebhooks(ctx context.Context, limit int) ([]DeadLetterItem, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 500 {
		limit = 500
	}

	rows, err := d.pool.Query(ctx, `
		SELECT id, credential_id, event_type, status, COALESCE(http_status_code, 0), attempt_count, created_at
		FROM webhook_deliveries
		WHERE status = 'DEAD_LETTER'
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("falha ao listar webhooks em dead-letter: %w", err)
	}
	defer rows.Close()

	var items []DeadLetterItem
	for rows.Next() {
		var it DeadLetterItem
		if err := rows.Scan(
			&it.ID,
			&it.CredentialID,
			&it.EventType,
			&it.Status,
			&it.HTTPStatusCode,
			&it.AttemptCount,
			&it.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("falha ao ler registo dead-letter: %w", err)
		}
		items = append(items, it)
	}
	if items == nil {
		items = []DeadLetterItem{}
	}
	return items, nil
}

// ReplayDeadLetterWebhook recoloca uma entrega em DEAD_LETTER na fila de reenvio imediato.
func (d *WebhookDispatcher) ReplayDeadLetterWebhook(ctx context.Context, deliveryID string) error {
	tag, err := d.pool.Exec(ctx, `
		UPDATE webhook_deliveries
		SET status = 'FAILED', attempt_count = 0, next_retry_at = NOW()
		WHERE id = $1 AND status = 'DEAD_LETTER'
	`, deliveryID)
	if err != nil {
		return fmt.Errorf("falha ao agendar replay do webhook: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("webhook não encontrado ou não está em estado DEAD_LETTER")
	}
	log.Printf("[WEBHOOK-REPLAY] Entrega %s agendada para reenvio imediato pelo retry worker.", deliveryID)
	return nil
}

