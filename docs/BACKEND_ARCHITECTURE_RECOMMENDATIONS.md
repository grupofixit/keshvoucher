<!--
================================================================================
GRUPO FIXIT, LIMITADA — MOÇAMBIQUE
PRODUTO: KESHVOUCHER (PLATAFORMA NACIONAL DE VOUCHERS E SWITCH FINANCEIRO)
DOCUMENTO DE ENGENHARIA DE SOFTWARE & ARQUITETURA DE SISTEMAS DISTRIBUÍDOS
CLASSIFICAÇÃO: CONFIDENCIAL / USO INTERNO
VERSÃO: 1.0.0 | DATA: OUTUBRO DE 2026
AUTOR: ARQUITETO PRINCIPAL DE BACKEND GO (GOLANG 1.22+)
CONTATO: dev@grupofixit.co.mz
================================================================================
-->

# KeshVoucher — Relatório de Análise Arquitetural, Auditoria de Resiliência e Recomendações de Engenharia FinTech

---

## Cabeçalho Institucional

* **Organização:** Grupo FixIT, Limitada
* **Projeto:** KeshVoucher (Core API & Moeda Virtual Kesh)
* **Ambiente de Referência:** Windows Nativo (sem Docker/WSL), PostgreSQL (pgx/v5), Memurai/Redis v9, Go 1.22+
* **Alvo de Auditoria:** `backend/cmd/server/main.go`, `backend/internal/voucher/`, `backend/internal/webhooks/`, `backend/internal/auth/`, `backend/internal/database/`, `backend/internal/depositcode/`, `backend/internal/fees/`
* **Status:** Aprovado para Roadmap de Refatoração e Expansão FinTech

---

## 1. Sumário Executivo

A auditoria arquitetural realizada ao Core Backend do KeshVoucher em Go revela uma base sólida de engenharia transacional, com conformidade estrita aos requisitos de precisão contábil (representação integral de valores monetários em `int64` centavos, prevenindo anomalias de ponto flutuante), hashing de segredos financeiros (HMAC-SHA256 para PINs de 16 dígitos com validação de checksum de Luhn) e concorrência pessimista (`SELECT ... FOR UPDATE`) nos nós centrais de emissão e queima de vouchers.

Contudo, para elevar a plataforma ao padrão de confiabilidade de um **Switch Financeiro de Nível Bancário** e viabilizar a integração institucional com operadoras móveis moçambicanas (Vodacom M-Pesa, Movitel e-Mola, Tmcel mKesh) e a rede bancária (SIMOrede), identificaram-se fragilidades estruturais nos pilares de:
1. **Concorrência e Locks Transacionais:** Ausência de transação explícita em fluxos críticos de checkout (`checkout.go`) onde o comando `FOR UPDATE` perde efeito, além de risco de contenção e deadlocks por falta de ordenação determinística de carteiras.
2. **Idempotência no Redis:** Janela de vulnerabilidade a corridas de requisições simultâneas (*in-flight race conditions*), uma vez que o cache do resultado ocorre apenas *após* o commit da transação.
3. **Desalinhamento de Timeouts:** O middleware de timeout do router Chi (`60s`) é superior ao `WriteTimeout` do servidor HTTP (`15s`), provocando abortos forçados de conexão TCP a nível de socket antes da resposta da aplicação.
4. **Acoplamento em `main.go`:** Concentração de endpoints administrativos, de recargas e USSD com consultas SQL embutidas diretamente na camada de roteamento, comprometendo a testabilidade unitária e manutenibilidade.
5. **Graceful Shutdown & Background Tasks:** Disparo de webhooks em goroutines voláteis sem rastreamento por `sync.WaitGroup`, arriscando perda de eventos em reinicializações do serviço.

Este documento formaliza as correções imediatas e detalha as especificações técnicas para a introdução dos novos endpoints FinTech de missão crítica: **Reembolso SDK (`POST /api/v1/sdk/vouchers/refund`)**, **Emissão em Lote / Batch Minting Criptografado (`POST /api/v1/sdk/vouchers/batch-issue`)**, **Liquidação Interbancária D+1 (`POST /api/v1/admin/settlement/run`)** e **Two-Phase Commit Hold/Commit**.

---

## 2. Auditoria Técnica e Diagnóstico dos Componentes Atuais

### 2.1. Concorrência e Transações Financeiras (Pessimistic Locking)

#### Pontos Fortes Observados:
* Em [`backend/internal/voucher/service.go`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/voucher/service.go), as operações de emissão (`IssueVoucher`) e resgate (`RedeemVoucher`) executam bloqueio explícito via `SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE` e `SELECT ... FROM vouchers WHERE pin_hash = $1 FOR UPDATE`.
* O mecanismo de troco automático (*Split*) queima o voucher original (marcando como `SPLIT`) e gera atomicamente um novo KeshPin dentro da mesma transação SQL (`tx.Commit`), eliminando risco de duplicação de moeda.
* O livro-razão (`ledger_transactions`) atua como log append-only com chave única de idempotência, garantindo rastreabilidade contábil dupla.

#### Vulnerabilidades e Gaps Críticos:
1. **Falha de Bloqueio em [`backend/internal/voucher/checkout.go`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/voucher/checkout.go#L159-L175):**
   No método `PaySession`, o código executa:
   ```go
   query := `SELECT s.id, ... FROM checkout_sessions s WHERE s.session_token = $1 FOR UPDATE`
   err := s.pool.QueryRow(ctx, query, p.SessionToken).Scan(...)
   ```
   > [!CAUTION]
   > No PostgreSQL, a cláusula `FOR UPDATE` executada diretamente via `pool.QueryRow` (fora de um bloco `tx.Begin(ctx)`) é **inócua**. O PostgreSQL encerra o lock de linha assim que o cursor do statement é fechado. Duas requisições simultâneas para a mesma sessão de checkout conseguem ler a sessão com status `PENDING` ao mesmo tempo, disparando duas chamadas simultâneas de `voucherService.RedeemVoucher`.

2. **Risco de Deadlock em Transferências entre Carteiras:**
   Quando múltiplas transações debitam e creditam diferentes carteiras simultaneamente (ex: Agente para Escrow, Escrow para Merchant), se a transação A bloquear a Carteira 1 e tentar bloquear a Carteira 2, enquanto a transação B bloquear a Carteira 2 e tentar a Carteira 1, ocorre deadlock na base de dados.
   * **Mitigação Obrigatória:** Impor ordenação lexicográfica de chaves de UUID antes de invocar `FOR UPDATE`.

---

### 2.2. Idempotência via Redis e Consistência

#### Mecanismo Atual:
No [`service.go`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/voucher/service.go#L114-L123), o serviço consulta a chave `idemp:issue:{key}`. Se encontrada, deserializa o resultado gravado. Caso contrário, processa a transação e, no final, armazena o resultado em `s.redis.Set(..., 24*time.Hour)`.

#### Fragilidade — *In-Flight Race Condition*:
Se duas requisições idênticas com o mesmo `X-Idempotency-Key` chegam ao servidor com uma diferença de 5 milissegundos:
1. A Requisição 1 faz `GET idemp:issue:{key}` -> *Cache Miss*.
2. A Requisição 2 faz `GET idemp:issue:{key}` -> *Cache Miss* (pois a Requisição 1 ainda está no meio do processamento PostgreSQL).
3. Ambas executam o pipeline até o `INSERT INTO ledger_transactions`. A Requisição 2 estoura um erro de constraint única no banco (`duplicate key value violates unique constraint "ledger_transactions_idempotency_key_key"`), retornando HTTP 500 ou HTTP 400 sem o payload do resultado que a Requisição 1 acabou de gerar.

#### Padrão Recomendado: Lock Distribuído de Estado de Idempotência
A verificação deve utilizar o padrão atômico **SET NX** (*Set if Not Exists*):
```go
// 1. Tentar adquirir estado PROCESSING
acquired, err := redis.SetNX(ctx, "idemp:state:" + key, "PROCESSING", 60*time.Second).Result()
if !acquired {
    // 2. Outra requisição em curso. Aguardar resultado via Redis PubSub ou polling de 50ms (máx 3s)
    return s.waitForIdempotencyResult(ctx, key)
}
// 3. Processar transação SQL
res, err := s.executeTransaction(ctx, params)
if err != nil {
    redis.Del(ctx, "idemp:state:" + key) // Libera para retry caso tenha sido erro transitório
    return nil, err
}
// 4. Salvar resultado final e chave definitiva
redis.Set(ctx, "idemp:val:" + key, serialize(res), 24*time.Hour)
redis.Del(ctx, "idemp:state:" + key)
```

---

### 2.3. Gestão de Timeouts e Alinhamento de Protocolo HTTP

#### Análise do [`main.go`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/cmd/server/main.go#L77-L87):
```go
r.Use(middleware.Timeout(60 * time.Second))

srv := &http.Server{
    Addr:         ":" + cfg.Port,
    Handler:      r,
    ReadTimeout:  15 * time.Second,
    WriteTimeout: 15 * time.Second,
    IdleTimeout:  60 * time.Second,
}
```

> [!WARNING]
> **Mismatch Crítico de Timeouts:**
> O `WriteTimeout` de 15 segundos no `http.Server` engloba a duração total desde o término da leitura do cabeçalho da requisição até a escrita do último byte da resposta. Se o middleware Chi está configurado para 60 segundos, qualquer requisição que demore 16 segundos sofrerá terminação abrupta de conexão TCP pelo driver de rede do Go sem emitir JSON de erro, provocando erros `ECONNRESET` no cliente e potencial execução parcial de rotinas assíncronas.

#### Calibração FinTech Recomendada:
| Parâmetro | Valor Atual | Valor Recomendado | Justificativa |
| :--- | :--- | :--- | :--- |
| **Server `ReadTimeout`** | 15s | **10s** | Previne ataques de Slowloris na recepção de payloads de pagamento. |
| **Server `WriteTimeout`** | 15s | **30s** | Permite que o middleware Chi conclua a resposta com payload JSON estruturado. |
| **Server `IdleTimeout`** | 60s | **120s** | Melhora o reuso de conexões TCP/TLS por parceiros de alto volume (SDK M2M). |
| **Chi `middleware.Timeout`** | 60s | **15s** | Interrompe o contexto Go caso operadoras externas travem, respondendo HTTP 504. |
| **pgxpool `AcquireTimeout`** | Ilimitado | **3s** | Evita que threads fiquem bloqueadas indefinidamente quando o pool esgotar. |
| **M-Pesa / e-Mola Client Timeout** | Sem controle explícito | **8s** | Circuit breaker para gateways de Telecom locais. |

---

### 2.4. Estrutura de Rotas Chi, Separação em Camadas e Clean Architecture

O arquivo `cmd/server/main.go` acumula mais de 650 linhas, misturando:
* Configuração e injeção de dependências.
* Declaração de rotas HTTP.
* Handlers de controle de apresentação.
* Regras de negócio e transações de banco (ex: queries diretas em `/admin/dashboard`, `/admin/transactions`, `/pos/float`, `/arcade/spin`).

#### Proposta de Refatoração de Camadas:
```
backend/
├── cmd/
│   └── server/
│       └── main.go                 # Ponto de entrada estrito (apenas bootstrap e shutdown)
└── internal/
    ├── domain/                     # Modelos puros e interfaces de repositório
    │   ├── voucher.go
    │   ├── wallet.go
    │   ├── settlement.go
    │   └── transaction.go
    ├── handler/                    # Camada HTTP Chi (apenas validação e binding de resposta)
    │   ├── voucher_handler.go
    │   ├── sdk_handler.go
    │   ├── admin_handler.go
    │   ├── pos_handler.go
    │   ├── vas_handler.go
    │   └── ussd_handler.go
    ├── service/                    # Casos de uso e orquestração de negócios
    │   ├── voucher_service.go
    │   ├── settlement_service.go
    │   └── payment_service.go
    ├── repository/                 # Implementações PostgreSQL pgx/v5 (queries SQL limpas)
    │   ├── postgres/
    │   └── redis/
    └── platform/                   # Infraestrutura compartilhada
        ├── database/
        ├── middleware/
        └── queue/
```

---

### 2.5. Graceful Shutdown & Gestão de Goroutines

No encerramento atual ([`main.go:640-653`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/cmd/server/main.go#L640-L653)):
* O servidor captura `SIGINT` e `SIGTERM`.
* Concede 10 segundos para `srv.Shutdown(shutdownCtx)`.
* Executa `defer db.Close()`.

#### Lacuna de Resiliência:
O [`WebhookDispatcher`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/webhooks/dispatcher.go#L54) lança goroutines independentes (`go func() { ... }()`). Quando o servidor recebe `SIGTERM`, o `srv.Shutdown` aguarda apenas as requisições HTTP ativas. As goroutines de entrega de webhook em background são finalizadas bruscamente assim que o processo encerra ou o pool do banco fecha, corrompendo entregas no meio da transmissão.

#### Solução Requerida:
Substituir goroutines livres por um **Worker Pool Gerenciado com Contexto Cancelável e `sync.WaitGroup`**, ou adotar fila assíncrona orientada a Redis Streams (ex.: biblioteca `hibiken/asynq`).

---

## 3. Especificação dos Novos Endpoints FinTech Recomendados

Para transformar o KeshVoucher no principal switch financeiro de vouchers e pagamentos alternativos em Moçambique, propõem-se 4 módulos de novos endpoints:

```
                                      FLUXO INTEGRADO DOS NOVOS MÓDULOS FINTECH
                                      
  [SDK Parceiro / Merchant]                      [KeshVoucher Switch]                       [Base de Dados / Redis]
             |                                             |                                            |
             |--- POST /sdk/vouchers/refund -------------->| (Valida tx original + bloqueia carteiras)  |
             |                                             |<=========== SELECT FOR UPDATE ============>|
             |<-- 200 OK (Novo PIN ou Reembolso Saldo) ----| (Regista VOUCHER_MERCHANT_REFUND no Ledger)|
             |                                             |                                            |
             |--- POST /sdk/vouchers/batch-issue --------->| (Cria Batch Job assíncrono)                |
             |<-- 202 Accepted (batch_id, job_url) --------|                                            |
             |                                             |--- [Background Minting Worker] ----------->|
             |                                             |    - Gera N KeshPins criptografados        |
             |                                             |    - Cifra lote com AES-GCM 256            |
             |--- GET /sdk/vouchers/batches/{id}/download->|                                            |
             |<-- 200 OK (Arquivo ZIP criptografado) ------|                                            |
             |                                             |                                            |
  [Operador Financeiro / Admin]                            |                                            |
             |                                             |                                            |
             |--- POST /admin/settlement/run ------------->| (Calcula débitos/créditos D+1 de parceiros)|
             |<-- 200 OK (Settlement Summary & Payouts) ---| (Emite ordens bancárias / mobile money)    |
```

---

### 3.1. Reembolso SDK de Vouchers (`POST /api/v1/sdk/vouchers/refund`)

Permite que lojas parceiras (e-commerces, plataformas de apostas, retalhistas) cancelem compras pagas com KeshVoucher ou devolvam valores parciais ao cliente final caso o serviço ou mercadoria não seja entregue.

* **Escopo Exigido:** `voucher:refund`
* **Assinatura HMAC-SHA256:** Obrigatória nos cabeçalhos `X-Kesh-*`
* **Idempotência:** Suporte a `X-Idempotency-Key`

#### Requisição:
```http
POST /api/v1/sdk/vouchers/refund HTTP/1.1
Host: api.keshvoucher.co.mz
Content-Type: application/json
X-Kesh-Public-Key: ksh_pk_live_8f3a91...
X-Kesh-Timestamp: 1793274800
X-Kesh-Signature: 4a2b9c8...
X-Idempotency-Key: ref_ord_984321

{
  "original_transaction_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "refund_amount_cents": 150000,
  "reason": "Artigo sem stock em armazém",
  "refund_mode": "NEW_VOUCHER",
  "recipient_phone": "+258841234567"
}
```

#### Modos de Reembolso (`refund_mode`):
1. `NEW_VOUCHER`: Gera um novo KeshPin protegido e envia via SMS para o telefone do comprador original.
2. `REVERT_ORIGINAL`: Se o voucher original tiver sido resgatado há menos de 30 minutos e ainda não tiver sido liquidado no D+1, desfaz a transação e reativa o PIN original.
3. `CREDIT_CUSTOMER_WALLET`: Se o cliente possuir Conta Kesh ativa (`kesh_id`), credita o valor diretamente na sua carteira virtual.

#### Resposta de Sucesso (HTTP 200 OK):
```json
{
  "refund_id": "ref_01HXYZ789...",
  "original_transaction_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "status": "COMPLETED",
  "refund_amount_cents": 150000,
  "currency": "MZN",
  "refund_mode": "NEW_VOUCHER",
  "replacement_voucher": {
    "serial_number": "KV-2026-98124509",
    "masked_pin": "****-****-****-7812",
    "pin": "8471-2901-4562-7812",
    "expires_at": "2027-10-29T10:00:00Z"
  },
  "created_at": "2026-10-29T10:30:00Z"
}
```

---

### 3.2. Emissão em Lote / Batch Minting Criptografado (`POST /api/v1/sdk/vouchers/batch-issue`)

Permite a distribuidoras físicas, redes de postos de combustível (ex: Petromoc, Total, Engen) e grandes agentes emitir centenas ou milhares de KeshPins em uma única solicitação para impressão térmica ou cartões raspadinha.

* **Escopo Exigido:** `voucher:batch_mint`
* **Processamento:** Assíncrono com Polling de Status ou Notificação via Webhook (`voucher.batch.completed`).

#### Requisição:
```http
POST /api/v1/sdk/vouchers/batch-issue HTTP/1.1
Content-Type: application/json
X-Idempotency-Key: batch_req_20261029_01

{
  "batch_name": "Lote Posto 24 - Maputo Central",
  "voucher_type": "STANDARD_KESH",
  "quantity": 500,
  "unit_amount_cents": 50000,
  "distribution_channel": "SCRATCH_CARD",
  "encryption_public_key": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...\n-----END PUBLIC KEY-----",
  "webhook_notify": true
}
```

#### Resposta Imediata (HTTP 202 Accepted):
```json
{
  "batch_id": "batch_981237a1-2b04-4c2f-a2e1-892301934bc8",
  "status": "PROCESSING",
  "total_vouchers": 500,
  "total_amount_cents": 25000000,
  "currency": "MZN",
  "estimated_completion_seconds": 12,
  "status_url": "/api/v1/sdk/vouchers/batches/batch_981237a1-2b04-4c2f-a2e1-892301934bc8",
  "created_at": "2026-10-29T10:35:00Z"
}
```

#### Download do Pacote Criptografado (`GET /api/v1/sdk/vouchers/batches/{id}/download`):
* Retorna ficheiro binário protegido por AES-256-GCM.
* Contém arquivo CSV estruturado: `serial_number,pin_plaintext,amount_mzn,barcode_code128,expiry_date`.

---

### 3.3. Liquidação Interbancária e Fecho Contábil D+1 (`POST /api/v1/admin/settlement/run`)

O ecossistema KeshVoucher opera em regime de custódia central (*Escrow*). Às 23:59:59 de cada dia, as transações efetuadas pelos comerciantes e operadores devem ser compensadas, liquidando o saldo líquido para as suas contas bancárias reais (via SIMOrede) ou contas corporativas M-Pesa/e-Mola.

* **Acesso:** Exclusivo `SUPER_ADMIN` ou rotina cron agendada.

#### Endpoint de Execução:
```http
POST /api/v1/admin/settlement/run HTTP/1.1
Authorization: Bearer <ADMIN_JWT>
Content-Type: application/json

{
  "settlement_date": "2026-10-28",
  "auto_payout": false
}
```

#### Resumo de Liquidação Retornado:
```json
{
  "settlement_id": "stl_20261028_001",
  "period_start": "2026-10-28T00:00:00Z",
  "period_end": "2026-10-28T23:59:59Z",
  "total_redeemed_gross_cents": 1250000000,
  "total_system_fee_cents": 12500000,
  "total_net_payable_cents": 1237500000,
  "currency": "MZN",
  "parties_settled": [
    {
      "merchant_id": "parceiro_elephant_bet",
      "gross_volume_cents": 850000000,
      "fee_deducted_cents": 8500000,
      "net_settlement_cents": 841500000,
      "bank_target": "Banco Comercial e de Investimentos (BCI)",
      "payout_status": "READY_FOR_SIMOREDE_BATCH"
    },
    {
      "merchant_id": "parceiro_vodacom_vas",
      "gross_volume_cents": 400000000,
      "fee_deducted_cents": 4000000,
      "net_settlement_cents": 396000000,
      "bank_target": "Standard Bank Moçambique",
      "payout_status": "READY_FOR_SIMOREDE_BATCH"
    }
  ]
}
```

---

### 3.4. Reserva Temporária / Two-Phase Commit (`POST /api/v1/sdk/vouchers/hold` e `/commit`)

Para carrinhos de e-commerce e pagamentos de bilhética onde o utilizador insere o PIN e o comerciante precisa de 10 a 15 minutos para validar inventário antes da cobrança final:
1. `POST /api/v1/sdk/vouchers/hold`: Bloqueia o valor do KeshPin, alterando o status para `FROZEN_RESERVED` com TTL de 15 minutos. Ninguém mais consegue usar o PIN.
2. `POST /api/v1/sdk/vouchers/commit`: Conclui o resgate, transfere o saldo e queima/divide o voucher.
3. `POST /api/v1/sdk/vouchers/release`: Cancela a reserva e devolve o status a `ACTIVE` caso a compra seja cancelada no carrinho.

---

## 4. Recomendações de Escalabilidade e Resiliência Moçambique

### 4.1. Transações com Padrão Outbox Transacional
Para desacoplar a escrita no PostgreSQL do envio de webhooks e mensagens SMS aos clientes:
* Criar a tabela `outbox_events (id, aggregate_type, aggregate_id, event_type, payload, status, created_at)`.
* As operações `IssueVoucher`, `RedeemVoucher` e `SplitVoucherIndependent` gravam o evento na tabela `outbox_events` **dentro da mesma transação SQL** do voucher e do ledger.
* Um processo em background em Go lê lotes da tabela `outbox_events` (usando `FOR UPDATE SKIP LOCKED`) e despacha para as filas de envio, garantindo a garantia **Exactly-Once Delivery** ou **At-Least-Once Delivery** mesmo em falhas de rede.

### 4.2. Circuit Breaker para Gateways Nacionais
As operadoras móveis em Moçambique sofrem de instabilidades periódicas de latência nas APIs C2B/B2C.
* Implementar a biblioteca `sony/gobreaker` encapsulando as chamadas em [`backend/internal/providers/moz_payments.go`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/providers/moz_payments.go).
* Se a taxa de falha da API M-Pesa ou e-Mola exceder 30% em uma janela de 60 segundos, o circuito abre temporariamente (estado *OPEN*), respondendo de imediato ao cliente que o canal se encontra em manutenção, evitando travamento de pools de conexão e exaustão de workers HTTP.

### 4.3. Tratamento Padronizado de Erros (RFC 7807 Problem Details)
Substituir respostas pontuais de erro por uma estrutura JSON padronizada:
```json
{
  "type": "https://keshvoucher.co.mz/errors/insufficient-voucher-balance",
  "title": "Saldo Insuficiente no Voucher",
  "status": 400,
  "detail": "O KeshPin possui apenas 50.00 MT disponíveis, mas foram solicitados 120.00 MT.",
  "instance": "/api/v1/sdk/vouchers/redeem",
  "error_code": "VOUCHER_INSUFFICIENT_FUNDS",
  "timestamp": "2026-10-29T10:45:00Z"
}
```

---

## 5. Matriz de Priorização e Plano de Implementação

| Fase | Ação Recomendada | Impacto Técnico | Complexidade |
| :---: | :--- | :---: | :---: |
| **P0 (Imediato)** | Corrigir a falta de transação em `checkout.go` no `PaySession` | Elimina risco de double-redeem em sessões de checkout | Baixa |
| **P0 (Imediato)** | Harmonizar `WriteTimeout` (30s) e Chi `middleware.Timeout` (15s) | Previne quedas brutas de socket TCP | Baixa |
| **P1 (Curto Prazo)** | Implementar Lock Atômico no Redis (`SET NX`) para idempotência *in-flight* | Elimina erros 500 por requisições concorrentes idênticas | Média |
| **P1 (Curto Prazo)** | Endpoint SDK de Reembolso (`POST /api/v1/sdk/vouchers/refund`) | Atende demanda de parceiros e-commerce de Moçambique | Média |
| **P2 (Médio Prazo)** | Módulo de Emissão em Lote (Batch Minting) com Criptografia | Habilita distribuição em redes de postos e bancas | Média-Alta |
| **P2 (Médio Prazo)** | Rotina de Liquidação D+1 e Fecho Contábil com SIMOrede | Essencial para conformidade com o Banco de Moçambique | Alta |
| **P3 (Longo Prazo)** | Refatoração de `main.go` para Clean Architecture e Outbox Worker | Escalabilidade para suporte a 10.000 tx/s | Alta |

---

## 6. Conclusão e Próximos Passos

O Core API Go do KeshVoucher possui fundamentos sólidos e precisão matemática exemplar. Com as correções de concorrência apontadas (especialmente a transacionalidade estrita em `checkout.go` e a idempotência antecipada no Redis) aliadas à introdução dos módulos de Reembolso, Batch Minting e Liquidação D+1, a arquitetura torna-se resiliente, auditável e pronta para atuar como infraestrutura financeira de relevância nacional em Moçambique.

---
*Assinado digitalmente pela Equipe de Arquitetura de Sistemas do Grupo FixIT, Limitada.*  
*Maputo, Moçambique — 29 de Outubro de 2026.*
