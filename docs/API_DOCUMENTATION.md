<!--
Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
Software Licenciado exclusivamente para Grupo FixIT, Limitada.
Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)
-->

# KESHVOUCHER — Documentação Completa da API REST (`v1`)

**Base URL (Desenvolvimento Local):** `http://localhost:8080`  
**Prefixo da API:** `/api/v1`  
**Formato:** `application/json` (UTF-8)  
**Moeda & Precisão:** Todos os montantes são processados em **centavos inteiros de 64 bits (`int64`)**, nunca `float`. Exemplo: `100.00 MT` = `10000`.

---

## Índice

1. [Autenticação, Segurança e Convenções](#1-autenticação-segurança-e-convenções)
2. [Saúde do Sistema & Conformidade AML/KYC](#2-saúde-do-sistema--conformidade-amlkyc)
3. [Autenticação, Perfil, Sessões & `@username` (`/api/v1/auth`)](#3-autenticação-perfil-sessões--username-apiv1auth)
4. [Conta & Verificação KYC (`/api/v1/account`)](#4-conta--verificação-kyc-apiv1account)
5. [Carteira, Cash-In, Conversão em KeshPin & Cash-Out (`/api/v1/wallet`)](#5-carteira-cash-in-conversão-em-keshpin--cash-out-apiv1wallet)
6. [Vouchers / KeshPins (`/api/v1/vouchers`)](#6-vouchers--keshpins-apiv1vouchers)
7. [Cartão Virtual & Aprovação por PIN (`/api/v1/card`)](#7-cartão-virtual--aprovação-por-pin-apiv1card)
8. [PINs Transacionais & Preferências NFC (`/api/v1/security/tx-pin`)](#8-pins-transacionais--preferências-nfc-apiv1securitytx-pin)
9. [Transferência Handshake em 2 Fases (`/api/v1/handshake`)](#9-transferência-handshake-em-2-fases-apiv1handshake)
10. [Aproximação / NFC Bidirecional (`/api/v1/proximity`)](#10-aproximação--nfc-bidirecional-apiv1proximity)
11. [Pagamento em Loja — QR / Token 6D & Revenda (`/api/v1/store-pay` e `/api/v1/merchant`)](#11-pagamento-em-loja--qr--token-6d--revenda-apiv1store-pay-e-apiv1merchant)
12. [Payment Links (`/api/v1/payment-links`)](#12-payment-links-apiv1payment-links)
13. [Notificações (`/api/v1/notifications`)](#13-notificações-apiv1notifications)
14. [Terminal POS, Sub-Agentes & Códigos de Depósito (`/api/v1/pos`, `/api/v1/agent`, `/api/v1/deposit-codes`)](#14-terminal-pos-sub-agentes--códigos-de-depósito-apiv1pos-apiv1agent-apiv1deposit-codes)
15. [Taxas Operacionais (`/api/v1/fees`)](#15-taxas-operacionais-apiv1fees)
16. [Serviços VAS, Credelec & Kesh Arcade (`/api/v1/vas`, `/api/v1/arcade`)](#16-serviços-vas-credelec--kesh-arcade-apiv1vas-apiv1arcade)
17. [Administração, Reconciliação, Settlement D+1, Breakage & Maker-Checker (`/api/v1/admin`)](#17-administração-reconciliação-settlement-d1-breakage--maker-checker-apiv1admin)
18. [SDK de Parceiros M2M (`/api/v1/sdk`), Checkout Público (`/api/v1/checkout`), USSD & Pagamentos (`/api/v1/payments`)](#18-sdk-de-parceiros-m2m-apiv1sdk-checkout-público-apiv1checkout-ussd--pagamentos-apiv1payments)

---

## 1. Autenticação, Segurança e Convenções

### 1.1. Autenticação de Utilizador (JWT Bearer)
Utilizada pelo Portal Web, App Móvel e Terminal POS:
```http
Authorization: Bearer <access_token>
```

### 1.2. Autenticação de Parceiro M2M (SDK `/api/v1/sdk/*`)
Todas as rotas `/api/v1/sdk/*` usam assinatura **HMAC-SHA256**:
```http
X-Kesh-Public-Key: pk_live_kesh_...
X-Kesh-Timestamp: 1793230000
X-Kesh-Signature: <hex(HMAC_SHA256(Timestamp + "." + Method + "." + Path + "." + RawBody, SecretKey))>
```
- Janela anti-replay: `±300` segundos.
- Permissões controladas por escopos (`voucher:redeem`, `voucher:issue`, `voucher:read`, `payout:create`).

### 1.3. Idempotência Financeira
Operações financeiras de mutação aceitam/exigem:
```http
X-Idempotency-Key: <uuid-ou-chave-unica>
```

### 1.4. Formato Padrão de Erro
```json
{
  "error": "descrição legível do erro"
}
```

### 1.5. Papéis (RBAC)
- `SUPER_ADMIN` — Gestão global, liquidação, reconciliação, aprovações.
- `MERCHANT_ADMIN` — Comerciante / Casa de Apostas / Loja.
- `AGENT_POS` — Agente de banca / POS autorizado.
- `CONSUMER` — Cliente final.

---

## 2. Saúde do Sistema & Conformidade AML/KYC

### `GET /health`
Verifica o estado da API, PostgreSQL e Redis. *(Pública)*

**Resposta (`200 OK`):**
```json
{
  "status": "UP",
  "service": "KeshVoucher Core API",
  "version": "2.0.0-production-ready",
  "database": "connected",
  "redis": "connected"
}
```

### `GET /api/v1/compliance/tiers`
Devolve os limites AML/KYC por tier (`TIER_0`, `TIER_1`, `TIER_2`) e aviso anti-phishing. *(Pública)*

**Resposta (`200 OK`):**
```json
{
  "tiers": [
    {
      "tier": "TIER_0",
      "max_tx_cents": 250000,
      "max_daily_cents": 500000,
      "max_monthly_cents": 1500000
    }
  ],
  "anti_phishing_notice": "O KeshPin equivale a dinheiro vivo. Nunca partilhe o código com terceiros."
}
```

---

## 3. Autenticação, Perfil, Sessões & `@username` (`/api/v1/auth`)

| Método | Rota | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Pública (Rate limit 10/min) | Login via `username`, `email`, telefone ou `kesh_id` |
| `POST` | `/api/v1/auth/register` | Pública | Registo de novo utilizador |
| `POST` | `/api/v1/auth/refresh` | Pública | Rotação de Refresh Token |
| `POST` | `/api/v1/auth/ussd-activate` | Pública (Rate limit 5/min) | Ativar acesso web de conta criada via USSD `*777#` |
| `POST` | `/api/v1/auth/switch-persona` | Dev only | Alternar persona em ambiente `development` |
| `GET` | `/api/v1/auth/me` | JWT | Dados do utilizador autenticado + saldo da carteira |
| `POST` | `/api/v1/auth/logout` | JWT | Revoga a sessão atual |
| `GET` | `/api/v1/auth/sessions` | JWT | Lista sessões ativas do utilizador |
| `DELETE` | `/api/v1/auth/sessions/{id}` | JWT | Revoga uma sessão específica |
| `GET` | `/api/v1/auth/audit-logs` | JWT | Histórico imutável de acessos e eventos de segurança |
| `GET` | `/api/v1/auth/profile` | JWT | Perfil completo (KYC, carteira, segurança) |
| `PUT` | `/api/v1/auth/profile` | JWT | Atualiza email, telefone (normalizado `+258`), nascimento (Nome/BI apenas `SUPER_ADMIN`) |
| `PUT` | `/api/v1/auth/username` | JWT | Escolha única (`1x`) de `@username` personalizado |
| `POST` | `/api/v1/auth/change-password` | JWT | Altera a palavra-passe (exige `old_password`) |
| `POST` | `/api/v1/auth/set-ussd-pin` | JWT | Define/atualiza PIN USSD de 4 dígitos |
| `POST` | `/api/v1/auth/toggle-mfa` | JWT | Ativa/desativa 2FA/MFA |

### Exemplo: `POST /api/v1/auth/login`
```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "carlos",
    "password": "User@1234"
  }'
```
**Resposta (`200 OK`):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "refresh_token": "rt_9f8a7c...",
  "expires_at": "2026-12-24T12:35:00Z",
  "user": {
    "id": "uuid-user",
    "username": "carlos",
    "kesh_id": "KSH-CUST-881920",
    "full_name": "Carlos Matsinhe",
    "phone_number": "+258841234567",
    "role": "CONSUMER",
    "wallet_id": "uuid-wallet"
  }
}
```

### Exemplo: `PUT /api/v1/auth/username`
```bash
curl -X PUT http://localhost:8080/api/v1/auth/username \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{ "username": "carlos_mz" }'
```
**Resposta (`200 OK`):**
```json
{
  "status": "success",
  "username": "carlos_mz",
  "username_customized": true,
  "message": "@carlos_mz definido com sucesso!"
}
```

---

## 4. Conta & Verificação KYC (`/api/v1/account`)

| Método | Rota | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/account/status` | JWT | Tipo de conta (`PERSONAL`/`PRO`/`BUSINESS`...), selo de verificação e `verified_at` |
| `POST` | `/api/v1/account/verify-kyc` | JWT | Submete BI + Data de Nascimento para verificação KYC do perfil |
| `POST` | `/api/v1/account/upgrade-request` | JWT | Solicita upgrade para `PRO`, `BUSINESS` ou `VERIFIED_BUSINESS` |

### Exemplo: `POST /api/v1/account/verify-kyc`
```json
// Request
{
  "bi_number": "110100482910A",
  "birth_date": "11/08/1995"
}

// Response (200 OK)
{
  "user_id": "uuid-user",
  "account_type": "PERSONAL",
  "verification_badge": "IDENTITY_VERIFIED",
  "bi_number": "110100482910A",
  "role": "CONSUMER",
  "verified_at": "2026-12-24T10:15:00Z"
}
```

---

## 5. Carteira, Cash-In, Conversão em KeshPin & Cash-Out (`/api/v1/wallet`)

Todas as rotas exigem `Authorization: Bearer <token>`.

| Método | Rota | Headers Extra | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/wallet/convert-to-pin` | `X-Idempotency-Key` | Converte qualquer montante da carteira num KeshPin de 16 dígitos |
| `POST` | `/api/v1/wallet/topup/voucher` | `X-Idempotency-Key` | Deposita saldo de um KeshPin na carteira |
| `POST` | `/api/v1/wallet/topup/initiate` | `X-Idempotency-Key` | Inicia Cash-In via `MPESA`, `EMOLA`, `MKESH` ou `SIMOREDE` |
| `POST` | `/api/v1/wallet/topup/{id}/confirm` | — | Confirma ordem de top-up pendente |
| `GET` | `/api/v1/wallet/topups` | — | Histórico de ordens de carregamento |
| `GET` | `/api/v1/wallet/transactions` | — | Extrato resumido da carteira |
| `GET` | `/api/v1/wallet/transactions/detailed?limit=50` | — | Extrato auditável detalhado (`direction`: `CREDIT`/`DEBIT`, `counterparty`, `counterparty_role`, `fingerprint`) |
| `GET` | `/api/v1/wallet/transactions/{id}/tracking` | — | Timeline de eventos de rastreio da transação |
| `POST` | `/api/v1/wallet/cashout` | `X-Idempotency-Key` | Levantamento B2C da carteira para Mobile Money (taxa + IVA 16% incluído) |

### Exemplo: `POST /api/v1/wallet/convert-to-pin`
```bash
curl -X POST http://localhost:8080/api/v1/wallet/convert-to-pin \
  -H "Authorization: Bearer <token>" \
  -H "X-Idempotency-Key: conv_9a8b7c6d" \
  -H "Content-Type: application/json" \
  -d '{
    "amount_cents": 25000,
    "recipient_phone": "841234567"
  }'
```
**Resposta (`201 Created`):**
```json
{
  "voucher_id": "uuid-voucher",
  "serial_number": "KSH-2026-48192031",
  "pin": "4912-8834-1029-7745",
  "masked_pin": "****-****-****-7745",
  "amount_cents": 25000,
  "expires_at": "2027-06-24T10:20:00Z"
}
```

### Exemplo: `POST /api/v1/wallet/cashout`
```json
// Request
{
  "provider": "MPESA",
  "dest_phone": "841234567",
  "amount_cents": 50000
}

// Response (200 OK)
{
  "transaction_id": "uuid-tx",
  "provider": "MPESA",
  "dest_phone": "+258841234567",
  "gross_amount_cents": 50000,
  "fee_cents": 1500,
  "vat_cents": 207,
  "net_payout_cents": 48500,
  "new_balance_cents": 220000,
  "status": "COMPLETED"
}
```

---

## 6. Vouchers / KeshPins (`/api/v1/vouchers`)

| Método | Rota | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/vouchers/{serial}` | Pública | Consulta metadados públicos pelo número de série |
| `POST` | `/api/v1/vouchers/check-status` | Pública (10/min) | Valida Luhn e estado do KeshPin **sem consumir o saldo** |
| `POST` | `/api/v1/vouchers/split-independent` | Pública (15/min) | Fracionamento (Split) gerando novo KeshPin de troco |
| `POST` | `/api/v1/vouchers/issue` | JWT | Emite KeshPin a partir da carteira |
| `POST` | `/api/v1/vouchers/gift` | JWT | Emite Gift Voucher (`GIFT_CARD`) com link WhatsApp |
| `POST` | `/api/v1/vouchers/redeem` | JWT (20/min) | Resgata KeshPin (total ou parcial com Split/Troco) |
| `POST` | `/api/v1/vouchers/merge` | JWT | Combina 2 a 10 KeshPins na carteira ou num único PIN |
| `POST` | `/api/v1/vouchers/cancel` | JWT (`SUPER_ADMIN`, `AGENT_POS`, `MERCHANT_ADMIN`) | Hot-Cancel com estorno à carteira emissora |
| `POST` | `/api/v1/vouchers/{serial}/freeze` | JWT (`SUPER_ADMIN`) | Congela voucher por segurança |
| `POST` | `/api/v1/vouchers/{serial}/unfreeze` | JWT (`SUPER_ADMIN`) | Descongela voucher |
| `POST` | `/api/v1/vouchers/issue-locked` | JWT (`SUPER_ADMIN`, `MERCHANT_ADMIN`) | Emite voucher restrito a um comerciante ou categoria |

### Exemplo: `POST /api/v1/vouchers/check-status`
```json
// Request
{ "pin": "4912-8834-1029-7745" }

// Response (200 OK)
{
  "valid": true,
  "serial_number": "KSH-2026-48192031",
  "masked_pin": "****-****-****-7745",
  "status": "ACTIVE",
  "remaining_amount_cents": 25000,
  "expires_at": "2027-06-24T10:20:00Z",
  "message": "KeshPin ativo e pronto a usar."
}
```

### Exemplo: `POST /api/v1/vouchers/merge`
```json
// Request
{
  "pins": ["4912-8834-1029-7745", "5120-3349-9910-2218"],
  "credit_to_wallet": true
}
```

---

## 7. Cartão Virtual & Aprovação por PIN (`/api/v1/card`)

Todas as rotas exigem `Authorization: Bearer <token>`. Disponível para todos os perfis (C2C, C2B, B2C, B2B).

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/v1/card/me` | Devolve `{ has_card, card, kyc_complete, missing_kyc_fields }` (não cria automaticamente) |
| `POST` | `/api/v1/card/request` | Emite o Cartão Virtual (exige KYC completo) |
| `POST` | `/api/v1/card/toggle-freeze` | Congela ou reativa o Cartão Virtual |
| `GET` | `/api/v1/card/nearby-nfc` | Lista cartões NFC ativos próximos (estabelecimentos sem máscara; pessoas mascaradas) |
| `POST` | `/api/v1/card/request-payment` | Envia pedido de pagamento por número do cartão, `KVC-XXXXXXXX` (ou 8 dígitos) ou tag NFC |
| `GET` | `/api/v1/card/approvals/pending` | Lista pedidos pendentes para aprovação do titular |
| `POST` | `/api/v1/card/approvals/{id}/decide` | Aprova (`APPROVED`, **exige `pin` de 4 dígitos**) ou recusa (`DECLINED`) |
| `GET` | `/api/v1/card/requests/merchant` | Lista pedidos enviados pelo utilizador/loja |

### Exemplo: `POST /api/v1/card/request-payment`
```json
// Request
{
  "card_identifier": "KVC-48291034",
  "amount_cents": 15000,
  "purpose": "Compra no Balcão"
}
```

### Exemplo: `POST /api/v1/card/approvals/{id}/decide`
```json
// Request (Aprovação exige PIN)
{
  "decision": "APPROVED",
  "pin": "1234"
}

// Response (200 OK)
{
  "request": { "id": "uuid-req", "status": "APPROVED", "amount_cents": 15000 },
  "new_balance_cents": 255000
}
```

---

## 8. PINs Transacionais & Preferências NFC (`/api/v1/security/tx-pin`)

| Método | Rota | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/security/tx-pin` | JWT | Estado dos PINs (`TX`, `SEND`, `CARD`, `USSD`) e flags NFC |
| `POST` | `/api/v1/security/tx-pin` | JWT | Define PIN de 4 dígitos (`pin_type`: `TX`\|`SEND`\|`CARD`) e `nfc_tap_enabled` / `require_pin_on_tap` |
| `POST` | `/api/v1/security/tx-pin/verify` | JWT | Valida um PIN de 4 dígitos (`{ "pin_type": "CARD", "pin": "1234" }`) |

---

## 9. Transferência Handshake em 2 Fases (`/api/v1/handshake`)

### `POST /api/v1/handshake/transfer`
Transfere fundos com verificação prévia de remetente e destinatário antes de qualquer débito (`FOR UPDATE NOWAIT`). Aceita `@841112233`, `@meuuser`, `@881920` (6 dígitos do ID Mãe), `KSH-CUST-881920` ou telefone de 9/+258 dígitos. *(JWT + `X-Idempotency-Key`)*

```json
// Request
{
  "recipient_identifier": "@881920",
  "amount_cents": 20000,
  "purpose": "Almoço",
  "channel": "WEB"
}

// Response (200 OK)
{
  "handshake_id": "uuid-hs",
  "transaction_id": "uuid-tx",
  "fingerprint": "KSH-A1B2C3D4E5F67890",
  "amount_cents": 20000,
  "new_balance_cents": 235000,
  "status": "COMPLETED"
}
```

---

## 10. Aproximação / NFC Bidirecional (`/api/v1/proximity`)

Todas as rotas exigem `Authorization: Bearer <token>`.

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `POST` | `/api/v1/proximity/receive` | Abre sessão ativa de receção por NFC / Aproximação (3 min) |
| `GET` | `/api/v1/proximity/receivers` | Lista recetores ativos próximos |
| `GET` | `/api/v1/proximity/sessions/{id}` | Estado ao vivo da sessão de receção (`WAITING` → `COMPLETED`) |
| `POST` | `/api/v1/proximity/send` | Envia pagamento por aproximação via Handshake (`X-Idempotency-Key`) |

---

## 11. Pagamento em Loja — QR / Token 6D & Revenda (`/api/v1/store-pay` e `/api/v1/merchant`)

Todas as rotas exigem `Authorization: Bearer <token>`.

| Método | Rota | Role | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/store-pay/create` | Qualquer | Gera Token 6D / QR a partir de `WALLET` ou `VOUCHER` (com Split) |
| `GET` | `/api/v1/store-pay/lookup/{code}` | Qualquer | Pré-verifica destinatário por `@user`, `@841112233` ou `@000000` |
| `POST` | `/api/v1/store-pay/pay-code` | Qualquer | Paga diretamente por código de loja/vendedor (`X-Idempotency-Key`) |
| `GET` | `/api/v1/store-pay/{code}` | Qualquer | Consulta estado ao vivo do Token 6D |
| `POST` | `/api/v1/store-pay/{code}/cancel` | Qualquer | Cancela Token 6D pendente e devolve 100% do saldo |
| `POST` | `/api/v1/store-pay/consume` | `MERCHANT_ADMIN`, `AGENT_POS`, `SUPER_ADMIN` | Loja valida e recebe o Token 6D (`X-Idempotency-Key`) |
| `GET` | `/api/v1/store-pay/recent` | `MERCHANT_ADMIN`, `AGENT_POS`, `SUPER_ADMIN` | Últimos tokens consumidos pela loja |
| `POST` | `/api/v1/merchant/topup` | `MERCHANT_ADMIN`, `AGENT_POS`, `SUPER_ADMIN` | Recarga direta de clientes, agentes ou outras lojas (`X-Idempotency-Key`) |

---

## 12. Payment Links (`/api/v1/payment-links`)

| Método | Rota | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/payment-links` | JWT (`MERCHANT_ADMIN`, `AGENT_POS`, `SUPER_ADMIN`) | Cria link de pagamento reutilizável uma vez (`/pay/{slug}`) |
| `GET` | `/api/v1/payment-links/{slug}` | Pública | Consulta detalhes do link de pagamento |
| `POST` | `/api/v1/payment-links/{slug}/pay` | JWT + `X-Idempotency-Key` | Paga o link com a carteira Kesh |

### Exemplo: `POST /api/v1/payment-links`
```json
// Request
{
  "title": "Fatura #1042",
  "description": "Serviço de Internet Mensal",
  "amount_cents": 150000,
  "expires_hours": 24
}
```

---

## 13. Notificações (`/api/v1/notifications`)

Todas as rotas exigem `Authorization: Bearer <token>`.

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/v1/notifications?limit=30` | Lista notificações recentes + `unread_count` |
| `POST` | `/api/v1/notifications/{id}/read` | Marca uma notificação como lida |
| `POST` | `/api/v1/notifications/read-all` | Marca todas as notificações como lidas |

---

## 14. Terminal POS, Sub-Agentes & Códigos de Depósito (`/api/v1/pos`, `/api/v1/agent`, `/api/v1/deposit-codes`)

| Método | Rota | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pos/float` | Pública | Consulta saldo de float do terminal POS |
| `POST` | `/api/v1/pos/issue` | JWT (`AGENT_POS`, `SUPER_ADMIN`) | Emite talão KeshPin de 16 dígitos debitando o float |
| `POST` | `/api/v1/pos/direct-topup` | JWT (`AGENT_POS`, `SUPER_ADMIN`) | Recarga direta na carteira de cliente por ID Mãe ou telefone |
| `POST` | `/api/v1/pos/void` | JWT (`AGENT_POS`, `SUPER_ADMIN`) | Anula emissão de erro POS (janela de 30 min) |
| `GET` | `/api/v1/pos/reprint/{serial}` | JWT (`AGENT_POS`, `SUPER_ADMIN`) | Reimpressão auditada de talão sem gerar novo PIN |
| `POST` | `/api/v1/agent/sub-agents/float-transfer` | JWT (`AGENT_POS`, `SUPER_ADMIN`) | Transfere float de Master-Agente para Sub-Agente com comissão em bps |
| `POST` | `/api/v1/deposit-codes/create` | Pública | Cria código temporário de 6 dígitos (1h) para depósito assistido |
| `GET` | `/api/v1/deposit-codes/{code}` | Pública | Consulta dados do código de depósito |
| `POST` | `/api/v1/deposit-codes/fulfill` | JWT (`AGENT_POS`, `SUPER_ADMIN`) | Agente liquida o código de depósito |

---

## 15. Taxas Operacionais (`/api/v1/fees`)

| Método | Rota | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/fees` | Pública | Lista taxas ativas (`MPESA`, `EMOLA`, `MKESH`, `SIMOREDE`) |
| `PUT` | `/api/v1/fees/{provider}` | JWT (`SUPER_ADMIN`) | Atualiza taxa percentual e fixa de uma operadora |
| `POST` | `/api/v1/fees/calculate` | Pública | Simula taxa inteira em centavos (`{ "provider": "MPESA", "amount_cents": 10000 }`) |

---

## 16. Serviços VAS, Credelec & Kesh Arcade (`/api/v1/vas`, `/api/v1/arcade`)

| Método | Rota | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/vas/bundles` | Pública | Lista pacotes móveis (Vodacom, Movitel, Tmcel) |
| `POST` | `/api/v1/vas/bundles/purchase` | Pública (`X-Idempotency-Key`) | Compra pacote usando KeshPin |
| `POST` | `/api/v1/vas/credelec/quote` | Pública | Simula compra Credelec EDM (dedução taxa de lixo) |
| `GET` | `/api/v1/vas/giftcards` | Pública | Catálogo de Gift Cards |
| `GET` | `/api/v1/arcade/status?phone=...` | Pública | Spins diários e acumulados do Kesh Arcade |
| `GET` | `/api/v1/arcade/prizes` | Pública | Lista dos 6 prémios da Roda da Sorte |
| `PUT` | `/api/v1/arcade/prizes` | JWT (`SUPER_ADMIN`) | Atualiza prémios da Roda da Sorte |
| `POST` | `/api/v1/arcade/spin` | Pública | Executa um spin na Roda da Sorte |
| `GET` | `/api/v1/arcade/quiz` | Pública | Perguntas do Quiz Educativo Kesh |

---

## 17. Administração, Reconciliação, Settlement D+1, Breakage & Maker-Checker (`/api/v1/admin`)

Todas as rotas exigem `Authorization: Bearer <token>` (e `SUPER_ADMIN` nas mutações críticas).

| Método | Rota | Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/dashboard` | Admin | Métricas executivas (Escrow, Vouchers, Volume) |
| `GET` | `/api/v1/admin/transactions` | Admin | Livro-razão global (`ledger_transactions`) |
| `GET` | `/api/v1/admin/reconciliation` | Admin | Balanço `SYSTEM_ESCROW` vs Vouchers Ativos vs `SYSTEM_REVENUE` |
| `POST` | `/api/v1/admin/settlement/run` | `SUPER_ADMIN` | Executa liquidação D+1 agregando posições em `settlement_batches` |
| `GET` | `/api/v1/admin/settlements` | Admin | Lista lotes de liquidação D+1 |
| `POST` | `/api/v1/admin/breakage/recognize` | `SUPER_ADMIN` | Reconhece receita de vouchers expirados (`BREAKAGE_REVENUE`) |
| `GET` | `/api/v1/admin/approvals?status=PENDING` | Admin | Lista pedidos Maker-Checker (4-olhos) |
| `POST` | `/api/v1/admin/approvals` | Admin | Cria pedido Maker-Checker |
| `POST` | `/api/v1/admin/approvals/{id}/decide` | `SUPER_ADMIN` | Aprova/recusa pedido Maker-Checker (`checker != maker`) |
| `POST` | `/api/v1/admin/verifications/{userId}/approve` | `SUPER_ADMIN` | Aprova verificação oficial de conta e selo |
| `POST` | `/api/v1/admin/agents/float-topup` | `SUPER_ADMIN` | Carrega float de um agente (`X-Idempotency-Key`) |
| `POST` | `/api/v1/admin/batches/issue` | `SUPER_ADMIN` | Emissão em lote (até 500 vouchers em CSV AES-256-GCM) |
| `GET` | `/api/v1/admin/webhooks/dlq?limit=50` | Admin | Lista webhooks em Dead-Letter Queue |
| `POST` | `/api/v1/admin/webhooks/{id}/replay` | `SUPER_ADMIN` | Reagenda entrega de webhook falhado |
| `GET` | `/api/v1/admin/vouchers/expiring?days_ahead=7` | Admin | Lista vouchers ativos prestes a expirar |

---

## 18. SDK de Parceiros M2M (`/api/v1/sdk`), Checkout Público (`/api/v1/checkout`), USSD & Pagamentos (`/api/v1/payments`)

### 18.1. Partner SDK (`/api/v1/sdk/*` — Autenticação HMAC-SHA256)

| Método | Rota | Escopo | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/sdk/checkout/sessions` | `voucher:redeem` | Cria sessão Drop-in de checkout (15 min) |
| `POST` | `/api/v1/sdk/vouchers/redeem` | `voucher:redeem` | Resgate direto Server-to-Server (suporta Split/Troco) |
| `POST` | `/api/v1/sdk/vouchers/refund` | `voucher:redeem` | Reembolso (`NEW_VOUCHER` \| `CREDIT_CUSTOMER_WALLET`) |
| `POST` | `/api/v1/sdk/vouchers/hold` | `voucher:redeem` | Reserva temporária 2PC (Two-Phase Commit) |
| `POST` | `/api/v1/sdk/vouchers/commit` | `voucher:redeem` | Confirma reserva 2PC (`hold_id`) |
| `POST` | `/api/v1/sdk/vouchers/release` | `voucher:redeem` | Liberta reserva 2PC |
| `POST` | `/api/v1/sdk/vouchers/issue` | `voucher:issue` | Emite KeshPin a partir do float do parceiro |
| `POST` | `/api/v1/sdk/vouchers/batch-issue` | `voucher:issue` | Emissão em lote (CSV encriptado AES-256-GCM) |
| `GET` | `/api/v1/sdk/vouchers/batches/{id}` | `voucher:read` | Consulta estado/download de lote |
| `POST` | `/api/v1/sdk/payouts/voucher` | `payout:create` | Emite KeshPin de prémio/saque (`BET_PAYOUT`) |
| `GET` | `/api/v1/sdk/vouchers/{serial}` | `voucher:read` | Consulta metadados do voucher |
| `GET` | `/api/v1/sdk/wallet/balance` | `voucher:read` | Consulta saldo comercial do parceiro em centavos |

### 18.2. Checkout Público Drop-in (`/api/v1/checkout`)
- `GET /api/v1/checkout/sessions/{token}` — Obtém dados da sessão de pagamento.
- `POST /api/v1/checkout/pay` *(Rate limit 15/min)* — Submete o KeshPin de 16 dígitos para liquidar a sessão.

### 18.3. Gateway USSD (`*777#`) & Pagamentos Externos
- `POST /api/v1/ussd/callback` — Callback de gateway USSD (`sessionId`, `phoneNumber`, `text`), devolve `CON ...` ou `END ...`.
- `POST /api/v1/payments/c2b` — Inicia cobrança C2B (M-Pesa / e-Mola / mKesh).
- `POST /api/v1/payments/reference` — Gera referência interbancária Ponto 24 / SIMOrede (Entidade + Referência).


---

## 19. Novos Endpoints Layout v2 (Limites PIN, Home, My Pocket, Contactos, QR 120s, Pay Bill Demo, Grupos & Escrow P2P)

### 19.1. Limites de PIN Personalizáveis (`> 1.500,00 MT` sempre exige PIN)
- `PUT /api/v1/security/tx-pin/limits` *(JWT)* — Atualiza `require_pin_normal`, `require_pin_card`, `require_pin_nfc`, `limit_normal_cents`, `limit_card_cents`, `limit_nfc_cents`. Qualquer operação acima de `150000` centavos (`1.500,00 MT`) exige sempre `pin` de 4 dígitos no servidor.

### 19.2. Home Quick Send, Quota Cash-Out, Notificações Filtradas & QR Dinâmico 120s
- `GET /api/v1/wallet/recent-recipients` *(JWT)* — Devolve os **6 últimos destinatários pessoais (`CONSUMER`)** do histórico (exclui estritamente Agentes e Merchants).
- `GET /api/v1/wallet/cashout/quota` *(JWT)* — Quota mensal de levantamentos gratuitos (2/mês até `1.000,00 MT` para contas KYC verificadas).
- `GET /api/v1/notifications?category=ALL|TRANSACTION|SECURITY|PROMO` *(JWT)* — Filtro por categoria na caixa de entrada.
- `GET /api/v1/users/me/payment-qr` *(JWT)* — Gera token de QR dinâmico (`KQR-...`) com **TTL de 120 segundos**, aceite diretamente em `POST /api/v1/handshake/transfer`.

### 19.3. My Pocket (`N-07` & `N-08`)
- `GET /api/v1/vouchers/pocket` *(JWT)* — Lista vouchers/tickets/cupões do utilizador agrupados em `active` (com flag `expiring_soon` ≤ 7 dias), `used` e `expired`.
- `POST /api/v1/vouchers/{serial}/mark-used` *(JWT)* — Marca `EVENT_TICKET` ou `COUPON` como utilizado.
- `POST /api/v1/vouchers/{serial}/hot-cancel-request` *(JWT)* — Submete pedido de bloqueio de KeshPin perdido ao fluxo Maker-Checker.

### 19.4. Contactos & Favoritos (`N-04`)
- `GET /api/v1/contacts` *(JWT)* — Lista contactos do utilizador (favoritos primeiro).
- `POST /api/v1/contacts` *(JWT)* — Adiciona contacto por `@username`, telefone (9 dígitos) ou ID Mãe (6 dígitos) (`{ "identifier": "@carlos", "display_name": "Carlos" }`).
- `POST /api/v1/contacts/{id}/favorite` *(JWT)* — Alterna favorito ★.
- `DELETE /api/v1/contacts/{id}` *(JWT)* — Remove contacto.

### 19.5. Carteiras de Grupo (`N-02`)
- `GET /api/v1/groups` *(JWT)* — Lista grupos do utilizador.
- `POST /api/v1/groups` *(JWT)* — Cria grupo (`{ "name": "Família Matsinhe", "group_type": "FAMILY", "withdraw_rule": "APPROVAL_REQUIRED" }`).
- `POST /api/v1/groups/join` *(JWT)* — Entra num grupo por código (`{ "invite_code": "GRP-XXXXXX" }`).
- `GET /api/v1/groups/{id}` *(JWT)* — Detalhe do grupo, saldo partilhado, membros e pedidos de levantamento.
- `POST /api/v1/groups/{id}/deposit` *(JWT + `X-Idempotency-Key`)* — Deposita na carteira do grupo (`{ "amount_cents": 50000, "purpose": "Quota mensal", "pin": "1234" }`).
- `POST /api/v1/groups/{id}/withdraw` *(JWT + `X-Idempotency-Key`)* — Levanta (se regra `ALL` / `OWNER`) ou cria pedido de aprovação (`APPROVAL_REQUIRED`).
- `POST /api/v1/groups/requests/{reqId}/decide` *(JWT + `X-Idempotency-Key`)* — Aprova (`APPROVED`) ou recusa (`DECLINED`) pedido de levantamento.

### 19.6. Escrow P2P (`N-03`)
- `GET /api/v1/escrows` *(JWT)* — Lista ordens Escrow onde o utilizador é comprador ou vendedor.
- `POST /api/v1/escrows` *(JWT + `X-Idempotency-Key`)* — Cria e financia ordem Escrow retendo fundos em custódia (`{ "seller_identifier": "@881920", "title": "Portátil Dell", "conditions": "Entrega em Maputo", "amount_cents": 250000, "pin": "1234" }`).
- `POST /api/v1/escrows/{id}/release` *(JWT + `X-Idempotency-Key`)* — Comprador confirma entrega e liberta fundos ao vendedor.
- `POST /api/v1/escrows/{id}/dispute` *(JWT)* — Abre disputa formal (`{ "reason": "..." }`) encaminhada ao Maker-Checker.
- `POST /api/v1/escrows/{id}/refund` *(JWT + `X-Idempotency-Key`)* — Vendedor (ou `SUPER_ADMIN`) devolve fundos ao comprador.

### 19.7. Serviços / Pay Bill em Modo Demo (`N-05`)
- `GET /api/v1/bills/providers` *(Pública)* — Lista os 8 fornecedores demo de Moçambique (`EDM_CREDELEC`, `FIPAG_AGUA`, `DSTV_MZ`, `GOTV_MZ`, `ZAP_TV`, `VODACOM_AIRTIME`, `MOVITEL_AIRTIME`, `TMCEL_AIRTIME`).
- `POST /api/v1/bills/lookup` *(JWT)* — Valida contador/contrato/número em modo demo (`{ "provider_code": "EDM_CREDELEC", "account_number": "14253647586" }`).
- `POST /api/v1/bills/pay` *(JWT + `X-Idempotency-Key`)* — Debita a carteira e emite recibo/token realista (ex.: token Credelec de 20 dígitos).


---

## 20. Atualizações Recentes (Grupos com KeshPin/PIN, NFC Bidirecional & Cobrança POS, Revisão de Registos Admin)

### 20.1. Depósitos em Carteiras de Grupo (PIN Obrigatório, Beneficiário e KeshPin)
- `POST /api/v1/groups/{id}/deposit` *(JWT + `X-Idempotency-Key`)* — Exige obrigatoriamente `pin` (4 dígitos) em qualquer valor; aceita `for_member_user_id` opcional para contribuir em nome de outro membro do grupo (com notificação ao beneficiário).
- `POST /api/v1/groups/{id}/deposit-voucher` *(JWT + `X-Idempotency-Key`)* — Deposita diretamente na carteira do grupo usando um KeshPin de 16 dígitos (`{ "kesh_pin": "XXXX-XXXX-XXXX-XXXX", "amount_cents": 20000, "purpose": "Quota", "for_member_user_id": "..." }`), com suporte automático a **Split/Troco** (devolve novo KeshPin de troco ligado à conta de quem efetuou a queima).

### 20.2. NFC Bidirecional & Cobrança POS por Aproximação
- `GET /api/v1/proximity/receive/active` *(JWT)* — Devolve a sessão `RECEIVE` `WAITING` ativa do utilizador (se existir).
- `POST /api/v1/proximity/sessions/{id}/cancel` *(JWT)* — Cancela imediatamente uma sessão `WAITING` do utilizador.
- `POST /api/v1/proximity/send-offer` *(JWT)* — Cria sessão `mode = 'SEND'` (`{ "amount_cents": 15000, "purpose": "...", "pin": "1234" }`) para tela animada de scan de envio.
- `GET /api/v1/proximity/senders` *(JWT)* — Lista sessões `SEND` ativas para aceite imediato na tela **Receber**.
- `POST /api/v1/proximity/accept-send` *(JWT + `X-Idempotency-Key`)* — Recetor aceita uma oferta `SEND` (`{ "send_session_id": "..." }`) concluindo o Handshake.
- `POST /api/v1/proximity/charge` *(JWT: `AGENT_POS`, `MERCHANT_ADMIN`, `SUPER_ADMIN` aprovados)* — Cria cobrança POS aberta (`mode = 'CHARGE'`) com nome do estabelecimento (`display_name`) e nome do agente (`operator_name`).
- `GET /api/v1/proximity/charges?active=1` *(JWT)* — Devolve cobranças POS ativas quando o cliente tem NFC ativo (sessão `RECEIVE`/`SEND` ou radar aberto).
- `POST /api/v1/proximity/charges/{id}/accept` *(JWT + `X-Idempotency-Key`)* — Cliente confirma a cobrança com `{ "pin": "1234" }` (reserva atómica `WAITING -> PROCESSING` contra débito duplo).
- `POST /api/v1/proximity/charges/{id}/reject` *(JWT)* — Cliente recusa a cobrança e notifica o estabelecimento.

### 20.3. Verificação e Aprovação de Registos pelo Administrador
- `GET /api/v1/admin/registrations?status=PENDING|APPROVED|REJECTED&role=&q=&limit=50` *(JWT: `SUPER_ADMIN`, `AUDITOR`)* — Lista pedidos de registo de clientes, agentes e comerciantes com contadores por estado.
- `POST /api/v1/admin/registrations/{userId}/decide` *(JWT: `SUPER_ADMIN`)* — Aprova (`APPROVED`, ativa conta e atribui selo) ou recusa (`REJECTED`, exige `note`, suspende conta e revoga sessões).
