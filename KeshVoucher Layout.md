# KeshVoucher — Layout Unificado v2 (Design System + Mapa de Funções)

> **Propriedade:** Grupo FixIT, Limitada · **Contacto:** dev@grupofixit.co.mz
> **Base:** `Layout.txt` (v1, inspirado em Ripple Pay e ftripay), reescrito para o KeshVoucher real.
> **Uso:** referência para o `web-portal` (Next.js), para a futura app nativa e para o backlog do backend Go.

**Legenda de estado**
- ✅ **Existente** — já implementado, deve ser preservado.
- 🔧 **Ajustar** — já existe, mas o layout novo muda a apresentação ou o comportamento.
- 🆕 **Novo** — não existe; a adicionar ao backend e ao frontend.
- ⏳ **Fase 2/3** — desejável, fora do MVP.

---

## Glossário (leia antes de tudo)

Usamos três códigos numéricos diferentes. **Nunca** os chamamos todos de "PIN".

| Termo | Dígitos | O que é | Onde se usa |
| :--- | :--- | :--- | :--- |
| **PIN de segurança** | **4** | Código secreto do utilizador para autorizar operações. Guardado como hash: bcrypt no `tx_pin`; o PIN USSD ainda usa SHA-256 no `Database Model.md` (a corrigir). | Confirmar transações (`PinConfirmModal`), aprovar pagamentos de cartão, PIN do cartão virtual, PIN USSD `*777#`. |
| **KeshPin** (ou "voucher") | **16** | Código de voucher com verificação de Luhn. Tem valor monetário e é consumido ao resgatar. | Gerar, resgatar, verificar, partilhar e fazer merge de vouchers. Também aparece como `KSH-…` (número de série). |
| **OTP** | **6** | Código temporário enviado por SMS. Expira em minutos. | Login e confirmações por SMS (N-18). Nunca se chama PIN. |
| **Token 6D** | **6** | Código curto de pagamento na loja (carteira ou KeshPin). | Pagar com Código Loja / QR. |
| **ID Mãe** | **6** | Número numérico estável da conta (`kesh_id`). | Receber transferências. Não dá acesso a nada. |

Regra simples: o que **move dinheiro do utilizador** deve pedir o **PIN de segurança (4)**; o que se **compra ou resgata como voucher** é o **KeshPin (16)**. Hoje a API só exige o PIN no servidor na aprovação de cartão (ver §12.4).

## 0. O que mudou face ao Layout.txt (v1)

| Tema | Layout.txt (v1) | KeshVoucher (realidade) | Decisão na v2 |
| :--- | :--- | :--- | :--- |
| Marca | "(R)ipple Pay", "Brand Pay" | KeshVoucher / Kesh | Marca KeshVoucher. Ripple e ftripay ficam só como inspiração visual. |
| Moeda | USD, `$`, EUR, ZAR, NGN | MZN / **MT**; 1 Kesh = 1 MT | Só **MT** na UI. Câmbio multi-moeda passa para ⏳ Fase 3. |
| PIN de segurança (login e autorização) | 6 dígitos no Layout.txt v1 | **PIN de segurança de 4 dígitos** (`tx_pin`, PIN do cartão virtual, PIN USSD). Usar 4 dígitos. O KeshPin de 16 dígitos é outra coisa (ver Glossário). |
| Cor primária | Laranja `#EE521F` | Esmeralda (já aplicada em `globals.css`) | Esmeralda como primária. Laranja só como acento opcional (ver §10). |
| Login | Email + password; OTP por telemóvel | Telemóvel ou `@username` + password; 2FA TOTP opcional | Manter password. OTP SMS é 🆕 (N-18). |
| Navegação mobile | Home, Carteira, Envio/QR, Trocas, Perfil | Depositar, Cartão, **Pagar (FAB)**, Extrato, Mais | Usar a barra atual. "Trocas" sai. |
| Depósitos | PayPal, Stripe, Skrill, Square | M-Pesa, e-Mola, mKesh, Conta Móvel (SIMOrede), voucher, transferência | Gateways internacionais removidos. |
| Levantamento | Cartão bancário com CVV | Cash-out para M-Pesa / e-Mola / mKesh com IVA 16% incluído | Substituído. |
| Serviços (Pay Bill) | Eletricidade, água, portagens, pós-pago | Credelec (EDM), FIPAG, DStv/GOtv/Zap, recargas Vodacom/Movitel/TMcel (Specs §2.2) | Operadores moçambicanos. |
| Escrow | Retenção P2P entre comprador e vendedor | Custódia `SYSTEM_ESCROW` só para o sistema | Escrow P2P é 🆕 (N-03). |
| Grupos, chat, contactos, faturas | Previstos | Não existem | 🆕 |

---

## 1. Identidade e Tokens

- **Montantes:** sempre `1.000,00 MT` (formato pt-MZ). Na entrada, o utilizador digita em MT. No backend, guardar em centavos (`BIGINT`, `amount_cents`).
- **Primária:** esmeralda (tokens já definidos em `globals.css`). Fundo de página `#f6f8f7`.
- **Semânticas:** sucesso (concluído, voucher ativo, crédito), aviso (a expirar, KYC pendente, aguarda aprovação), erro (PIN de segurança inválido, KeshPin inválido, saldo insuficiente, voucher expirado ou já usado).
- **Cartão virtual (5 temas por tipo de conta):** Emerald (Personal), Obsidian (Pro), Agente Gold, Business Navy (Merchant), Master Crown (Admin). Padrões SVG: Ondas, Guilloché, Malha, Minimalista. O chip EMV é decorativo.
- **Tipografia:** Inter ou Plus Jakarta Sans. `tabular-nums` obrigatório em montantes, KeshPins, Kesh ID e tokens.
- **Raios:** cartões 20px, botões e inputs 12px (mobile) / 10px (desktop), pills 9999px.
- **Sombras:** difusas e suaves, sem bordas pesadas.
- **Acessibilidade:** WCAG 2.1 AA (já implementado): `focus-visible` em esmeralda, `prefers-reduced-motion`, skip link, alvos de toque ≥ 48px.

---

## 2. Arquitetura de Navegação

### 2.1 Mobile e Web Mobile (`< 1024px`)

- **Header:** logo KeshVoucher à esquerda, pesquisa (abre a Command Palette) e sino de notificações com contador à direita.
- **Bottom Nav (frosted-glass, `env(safe-area-inset-bottom)`):** `Depositar` · `Cartão` · **`Pagar` (FAB central elevado)** · `Extrato` · `Mais` (abre o drawer).
- **Drawer "Mais":**
  - Vouchers: Resgatar KeshPin, Gerar KeshPin, Gift Voucher, Merge, Hub 8 Pilares, My Pocket 🆕.
  - Pagar e Receber: Código Loja, NFC / Aproximar, Transferir (Handshake), Payment Links.
  - 🆕 Serviços, Grupos, Contactos, Faturas.
  - Perfil e Segurança, Como Usar, Ajuda.
  - Área de parceiros: Developer Portal, Agent POS, Simuladores.
  - Backoffice (só `SUPER_ADMIN`).

### 2.2 Web Desktop (`≥ 1024px`)

- **Sidebar fixa (260px):**
  - **Início:** Dashboard.
  - **Carteira:** Depositar, Levantar (Cash-Out), Gerar KeshPin.
  - **Vouchers:** Resgatar / Validar Token, Verificar KeshPin, Gift Voucher, Merge, Hub 8 Pilares, My Pocket 🆕.
  - **Pagar e Receber:** Código Loja / QR, NFC, Transferir, Payment Links.
  - **Cartão Virtual.**
  - **Serviços 🆕**, **Grupos 🆕**, **Contactos 🆕**, **Faturas 🆕**.
  - **Histórico e Rastreio.**
  - **Perfil e Segurança.**
  - **Como Usar.**
  - **Parceiros:** Developer Portal, Agent POS, Simuladores (Betting, USSD).
  - **Backoffice** (só admins).
- **Header (64px):** Pesquisa global `Ctrl/⌘ + K` ("Pesquisar transações, contactos ou KeshPin..."), sino de notificações, perfil.
- **Modais:** drawer lateral direito (440px) ou modal centrado. O teclado físico é usado nos formulários.

---

## 3. Mapa de Ecrãs

| Módulo | Ecrã / Tab | Componente ou rota | Estado |
| :--- | :--- | :--- | :--- |
| Pagar | Código Loja (numpad estilo Cash App) | `StorePaymentSection.tsx` | ✅ |
| Pagar | QR / Token 6D (Split e troco) | `StorePaymentSection.tsx` | ✅ |
| Pagar | Aproximar (radar NFC) | `StorePaymentSection.tsx` | ✅ |
| Receber | Meu QR (cartão pronto para vendedores informais) | `StorePaymentSection.tsx` | ✅ |
| Receber | Aproximação (banner de recebido) | `StorePaymentSection.tsx` | ✅ |
| Transferir | Enviar ↔ Receber (Handshake 2 fases) | `handshake.go` | ✅ |
| Cartão | Cartão Virtual (5 temas, modo horizontal, congelar) | `VirtualCardSection.tsx` | ✅ |
| Cartão | Aprovação in-app estilo Capitec | `GlobalCardApprovalModal.tsx` | ✅ |
| Cartão | Cobrar por Cartão (Agente / Loja) | `VirtualCardSection.tsx` | ✅ |
| Cartão | Cartões NFC próximos (nomes mascarados) | `VirtualCardSection.tsx` | ✅ |
| Depositar | Recarregar (Clientes / Agentes / Lojas) | `WalletCashInSection.tsx` | ✅ |
| Depositar | Gerar KeshPin a partir do saldo | `WalletCashInSection.tsx` | ✅ |
| Depositar | Validar Token (`Saldo Adicionado!`) | `WalletCashInSection.tsx` | ✅ |
| Levantar | Cash-Out B2C com IVA 16% | Rota `/wallet/cashout` | 🔧 (ver §9) |
| Vouchers | Resgatar KeshPin de 16 dígitos (Split, troco) | Hub de Vouchers | ✅ |
| Vouchers | Verificar KeshPin (sem consumir) | `PillarsHubSection.tsx` | ✅ |
| Vouchers | Gift Voucher com mensagem | `PillarsHubSection.tsx` | ✅ |
| Vouchers | Merge de vouchers | Rota `/vouchers/merge` | ✅ |
| Vouchers | My Pocket (Ativos, Usados, Expirados) | — | 🆕 (N-07) |
| Hub 8 Pilares | Verificar, Gift, Cash-Out, Payment Links, Breakage e Maker-Checker | `PillarsHubSection.tsx` | ✅ |
| Serviços | Pacotes móveis, simulação Credelec, catálogo de Gift Cards | `/vas/*` | ✅ |
| Serviços | Compra Credelec, FIPAG, DStv | — | 🆕 (N-05) |
| Arcade | Roda da Sorte e Quiz | `/arcade/*` | ✅ |
| Grupos | Carteiras de grupo | — | 🆕 (N-02) |
| Contactos | Livro de contactos e favoritos | — | 🆕 (N-04) |
| Faturas | Minhas Faturas e pagamento automático | — | 🆕 (N-06) |
| Histórico | Histórico e Rastreio (fingerprint, recibo WhatsApp) | `DetailedHistorySection.tsx` | ✅ |
| Detalhe | Página de transação com timeline | `app/transactions/[id]/page.tsx` | ✅ |
| Notificações | Sino com categorias legíveis e clicáveis | `NotificationBell.tsx` | ✅ |
| Perfil | Tipo de conta, KYC, @username (1 vez), PIN de segurança de transação, NFC Tap | `UserProfileSection.tsx` | ✅ |
| Perfil | Cartões virtuais e pedido pós-KYC | `UserProfileSection.tsx` | ✅ |
| Perfil | Login por OTP SMS | — | 🆕 (N-18) |
| Como Usar | Guia com 7 secções | `DocsSection.tsx` | ✅ |
| Parceiros | Developer Portal (chaves, webhooks, tester, exemplos) | `DeveloperPortal.tsx` | ✅ |
| Parceiros | Agent POS (emissão e talão térmico) | `AgentPOSTerminal.tsx` | ✅ |
| Parceiros | Simulador FixBet (split e troco) | `BettingSimulator.tsx` | ✅ |
| Parceiros | Simulador USSD `*777#` | `USSDSimulator.tsx` | ✅ |
| Backoffice | Custódia Escrow, Auditoria Ledger, Hot-Cancel | `BackofficeFixIT.tsx` | ✅ |

---

## 4. Ecrã Principal (Home)

### 4.1 Mobile

```text
+------------------------------------------+
| KeshVoucher            [🔍]      [🔔 (2)] |
+------------------------------------------+
| +--------------------------------------+ |
| | Saldo Kesh                  [👁]     | |
| | 1.250,00 MT                          | |
| | ID Mãe: 841 112 233   @ana_mz        | |
| |                    [Cartão Emerald]  | |
| +--------------------------------------+ |
|  [Depositar] [Cartão] [Vouchers] [Mais]  |
|                                          |
| Pagar a Loja / Pessoa     Ver tudo       |
| (Nisad) (Alex) (Carry)   [+ Novo]        |
|                                          |
| Últimas transações          Ver tudo     |
| Voucher resgatado   +350,00 MT           |
| Compra de KeshPin   -500,00 MT           |
| Pagamento Credelec  -820,00 MT 🆕         |
+------------------------------------------+
|  [Depositar] [Cartão] (  Pagar  ) [Extrato] [Mais] |
+------------------------------------------+
```

### 4.2 Desktop

```text
+----------------+--------------------------------------------------------------+
| KeshVoucher    | [🔍 Pesquisar transações, contactos ou KeshPin...  Ctrl+K] [🔔][👤]|
+----------------+--------------------------------------------------------------+
| Início         | SALDO KESH                                 [+ Resgatar KeshPin]    |
| Carteira       | +----------------------+  +-------------------------------+ |
| Vouchers       | | Cartão Emerald       |  | AÇÕES RÁPIDAS                 | |
| Pagar/Receber  | | 1.250,00 MT  [👁]    |  | [Depositar] [Levantar]        | |
| Cartão Virtual | | ID Mãe 841112233     |  | [Gerar KeshPin] [Pagar]       | |
| Serviços 🆕    | +----------------------+  +-------------------------------+ |
| Grupos 🆕      |                                                              |
| Contactos 🆕   | MEUS VOUCHERS ATIVOS            | QUICK SEND (favoritos)      |
| Faturas 🆕     | • KSH-2026-… 500 MT [Copiar]    | (Nisad)(Alex)(Carry)[+ Novo]|
| Histórico      |                                                              |
| Perfil         | HISTÓRICO RECENTE  [Filtros] [Exportar]                      |
| Como Usar      | Data | Descrição | Referência | Valor                        |
| Parceiros      |                                                              |
| Backoffice*    |                                                              |
+----------------+--------------------------------------------------------------+
```

---

## 5. Funções Existentes a Preservar

Checklist de regressão. Nenhuma destas funções pode ser removida ao aplicar o novo layout.

**Autenticação e perfil**
- Login por telemóvel ou `@username` + password, com renovação de token a cada 10 min e logout automático após 5 min de inatividade.
- `PUT /api/v1/auth/username` (escolha única de `@username`).
- PIN de segurança de transação: `GET/POST /api/v1/security/tx-pin` e `POST /verify`.
- Tipo de conta e pedido de upgrade: `GET /api/v1/account/status`, `POST /api/v1/account/upgrade-request`.
- KYC: `POST /api/v1/account/verify-kyc`; aprovação admin em `POST /api/v1/admin/verifications/{userId}/approve`.
- Notificações: `GET /api/v1/notifications`, `POST /{id}/read`, `POST /read-all`.
- ID Mãe numérico e nomes mascarados (`MaskFullName`).

**Vouchers e KeshPin**
- Emissão no POS: `POST /api/v1/pos/issue` (com `X-Idempotency-Key`).
- Recarga direta no POS: `POST /api/v1/pos/direct-topup`.
- Resgate com Split e troco automático (KeshPin de troco por SMS).
- Verificação sem consumo com bloqueio Redis: `POST /api/v1/vouchers/check-status`.
- Gift Voucher: `POST /api/v1/vouchers/gift` (com aviso anti-phishing no link WhatsApp).
- Merge: `POST /api/v1/vouchers/merge`.
- Conversão de saldo em KeshPin: `POST /api/v1/wallet/convert-to-pin`.
- Breakage (reconhecimento de expirados): via backoffice, `BREAKAGE_REVENUE`.
- Hot-Cancel (backoffice).
- Desconto de bolsa de agentes: `POST /api/v1/admin/agents/float-topup`; cumprimento de depósito: `POST /api/v1/deposit-codes/fulfill`.

**Carregamentos e levantamentos**
- Recarga de lojas: `POST /api/v1/merchant/topup`.
- Recarga por voucher: `POST /api/v1/wallet/topup/voucher`; confirmação: `POST /api/v1/wallet/topup/{id}/confirm`.
- Cash-Out: `POST /api/v1/wallet/cashout` (taxa inteira + IVA 16% incluído).

**Pagamentos**
- Código Loja / Pessoa: `GET /api/v1/store-pay/lookup/{code}` e `POST /api/v1/store-pay/pay-code`.
- Token 6D pendente com cancelamento e devolução: `POST /api/v1/store-pay/{code}/cancel`.
- Handshake de transferência: `POST /api/v1/handshake/transfer` (verifica antes de debitar).
- Proximidade: `POST /proximity/receive`, `GET /proximity/receivers`, `GET /proximity/sessions/{id}`, `POST /proximity/send`.
- Payment Links: `GET /api/v1/payment-links/{slug}`, `POST /api/v1/payment-links/{slug}/pay`, e página pública `/pay/[slug]`.
- Maker-Checker 4-olhos: criar, listar e decidir (`checkerUserID != makerUserID`).

**Cartão Virtual**
- `GET /api/v1/card/me`, `POST /api/v1/card/request` (exige KYC completo).
- `POST /api/v1/card/toggle-freeze`.
- `POST /api/v1/card/request-payment` (aceita cartão, `KVC-` ou NFC).
- `GET /api/v1/card/approvals/pending` e `POST /api/v1/card/approvals/{id}/decide` (PIN de segurança de 4 dígitos obrigatório para aprovar).
- `GET /api/v1/card/requests/merchant` e `GET /api/v1/card/nearby-nfc`.

**Histórico e rastreio**
- `GET /api/v1/wallet/transactions/detailed`.
- `GET /api/v1/wallet/transactions/{id}/tracking` (timeline de 7 passos).
- Recibo rastreável com fingerprint SHA-256 e partilha por WhatsApp; impressão.

**Parceiros e SDK**
- Developer Portal: chaves `pk_`/`sk_`, `whsec_`, webhook tester, exemplos de código.
- SDK servidor: `vouchers/redeem`, `vouchers/issue`, `vouchers/refund`, `vouchers/:serial`, `payouts/voucher`, `wallet/balance`, `checkout/sessions`.
- Webhooks assinados (`X-Kesh-Signature`) com retentativas de 30s a 24h.
- Agent POS com talão térmico.
- Simuladores: FixBet (split e troco) e USSD `*777#`.

**Backoffice FixIT (admin)**
- Custódia Escrow, Auditoria do Ledger (partidas dobradas), Hot-Cancel.
- Settlement D+1: `POST /api/v1/admin/settlement/run`.

**Serviços e Arcade**
- `/vas/bundles`, `/vas/bundles/purchase`, `/vas/credelec/quote`, `/vas/giftcards`.
- `/arcade/status`, `/arcade/prizes`, `/arcade/spin`, `/arcade/quiz`.

> A lista completa de rotas, incluindo as de POS, admin e SDK, está na §12 e no `API_DOCUMENTATION.md`.

---

## 6. Funções Novas (para o Backend)

Cada linha é uma proposta para implementar. Os endpoints usam o prefixo `/api/v1/`.

| ID | Função | Ecrã | Endpoints propostos | Alterações na BD | Prioridade |
| :--- | :--- | :--- | :--- | :--- | :--- |
| N-01 | Onboarding (3 slides com *Skip*) | Mobile | — (só frontend) | — | Baixa |
| N-02 | **Carteiras de grupo** (Família, Amigos, Trabalho) com regra Todos ou Limitado | Grupos | `POST /groups`, `GET /groups/{id}`, `POST /groups/{id}/invites` (QR), `POST /groups/{id}/join`, `POST /groups/{id}/deposit`, `POST /groups/{id}/withdraw` | Novo `owner_type` `GROUP` em `wallets`; tabelas `wallet_groups`, `wallet_group_members` (papel, aprovação), `group_join_requests` | Média |
| N-03 | **Escrow P2P** (comprador e vendedor, libertação após confirmação) | Transferir → Escrow | `POST /escrows`, `POST /escrows/{id}/fund`, `POST /escrows/{id}/release`, `POST /escrows/{id}/dispute`, `GET /escrows/{id}` | Tabela `escrow_orders` (estados `CREATED`, `FUNDED`, `RELEASED`, `DISPUTED`, `REFUNDED`); `tx_type` `ESCROW_LOCK` e `ESCROW_RELEASE` | Média |
| N-04 | **Contactos e favoritos** (Quick Send) | Contactos | `GET/POST/DELETE /contacts`, `POST /contacts/{id}/favorite` | Tabela `contacts` (`user_id`, `contact_user_id` ou telefone, `is_favorite`) | Alta |
| N-05 | **Pagamento de serviços** (completar: compra Credelec, FIPAG, DStv/GOtv/Zap). Pacotes móveis já existem em `/vas/bundles` | Serviços | `GET /bills/providers`, `POST /bills/lookup`, `POST /bills/pay` | Tabelas `bill_providers`, `bill_payments`; `tx_type` `BILL_PAYMENT`. Depende de contratos com os fornecedores | Média |
| N-06 | **Faturas e pagamento automático** | Faturas | `GET /invoices`, `POST /invoices`, `POST /invoices/{id}/pay`, `POST /scheduled-payments`, `DELETE /scheduled-payments/{id}` | Tabelas `invoices`, `scheduled_payments` | Baixa |
| N-07 | **My Pocket** (Ativos, Usados, Expirados; categorias Tickets e Cupões) | Vouchers | `GET /vouchers/pocket`, `POST /vouchers/{serial}/mark-used` | Alargar `vouchers.voucher_type` com `EVENT_TICKET` e `COUPON` (o CHECK atual só aceita 4 tipos) | Média |
| N-08 | **Pedido de bloqueio de voucher pelo utilizador** (KeshPin perdido) | Vouchers | `POST /vouchers/{serial}/hot-cancel-request` (cai no Maker-Checker) | Reutilizar `maker_checker_requests` | Média |
| N-09 | **Mapa de agentes próximos** | Depositar | `GET /agents/nearby?lat=&lng=&radius=` | `wallets.owner_type = AGENT` com coordenadas (`agents_location`) | Média |
| N-10 | **Scanner universal** (QR, código de barras, OCR de talão) | Global | Reutiliza `check-status` e `store-pay/lookup`. Novo `GET /users/me/payment-qr` | Token de QR com TTL de 120s (renovação automática) | Alta |
| N-11 | **Limite de levantamentos gratuitos mensais** | Levantar | `GET /wallet/cashout/quota` | Campo `free_cashouts_per_month` em `fee_configurations` ou tabela `user_quotas` | Média |
| N-12 | **Programa de referência** | Perfil | `GET /referrals/me`, `POST /referrals/apply` | Tabela `referrals` (código, recompensa, estado) | Baixa |
| N-13 | **Avaliação da app** | Perfil | `POST /feedback/rating` | Tabela `app_ratings` | Baixa |
| N-14 | **Caixa de entrada** com Promoções e Notícias | Notificações | Estender `GET /notifications?category=` | Coluna `category` em `notifications` (`TRANSACTION`, `PROMO`, `NEWS`) | Média |
| N-15 | **Chat P2P e de grupo** com envio de transferências e vouchers | Chat | `GET /chats`, `GET /chats/{id}/messages`, `POST /chats/{id}/messages`, WebSocket `/ws/chat` | Tabelas `conversations`, `conversation_members`, `messages` | ⏳ Fase 2 |
| N-16 | **Livro de endereços** | Perfil | `GET/POST/PUT/DELETE /addresses` | Tabela `addresses` | ⏳ Fase 2 |
| N-17 | **Autenticação biométrica** (Face ID ou impressão digital) na app nativa | App nativa | `POST /auth/biometric/register` (chave do dispositivo), `POST /auth/biometric/verify` | Tabela `user_devices` (`device_fingerprint`, `public_key`, `last_seen_at`) | Média (app nativa) |
| N-18 | **Login e autorização por OTP SMS** (6 dígitos, temporizador de reenvio, limite de tentativas) | Login | `POST /auth/otp/request`, `POST /auth/otp/verify` | Tabela `otp_challenges` (hash, `expires_at`, `attempts`) | Alta |
| N-19 | **Conta ligada** (M-Pesa, e-Mola, Conta Móvel) com validação OTP | Perfil | `POST /linked-accounts`, `POST /linked-accounts/{id}/verify`, `DELETE /linked-accounts/{id}` | Tabela `linked_accounts` (guardar só o número **mascarado** e o provedor) | Média |
| N-20 | **Câmbio multi-moeda** | Câmbio | `GET /fx/rates`, `POST /fx/exchange` | Tabela `fx_rates`; moedas além de MZN | ⏳ Fase 3 |

### 6.1 Notas de implementação

- **Todas as escritas financeiras** (N-02, N-03, N-05, N-06) devem usar `X-Idempotency-Key`, `BEGIN … COMMIT` e `SELECT … FOR UPDATE NOWAIT` ordenado por UUID, como já acontece no handshake.
- **Novos `tx_type`:** é preciso alterar o `CHECK` de `ledger_transactions.tx_type` e aplicar a migração em `migrations.go`. O mesmo vale para `owner_type` em `wallets` e para `voucher_type` em `vouchers`.
- **Aprovações sensíveis** (levantamento de grupo acima de um limite, bloqueio de voucher, disputa de escrow) devem passar pelo `maker_checker_requests` já existente.
- **Notificações:** cada função nova deve disparar `CreateNotification` no emissor e no recetor, como já se faz nas restantes rotas.

---

## 7. Fluxos Novos

### 7.1 Escrow P2P (N-03)

```mermaid
flowchart TD
    A[Transferir → Escrow] --> B[Vendedor, valor, condições]
    B --> C[Comprador financia: FUNDED, MT retidos]
    C --> D{Entrega confirmada?}
    D -- Sim --> E[Comprador liberta: RELEASED, crédito ao vendedor]
    D -- Não, prazo expira --> F[Abrir disputa: DISPUTED]
    F --> G[Maker-Checker decide]
    G -- A favor do comprador --> H[REFUNDED]
    G -- A favor do vendedor --> E
```

### 7.2 Carteira de Grupo (N-02)

```mermaid
flowchart TD
    A[Grupos → Criar] --> B[Nome e tipo: Família, Amigos, Trabalho]
    B --> C[Regra: Todos podem levantar, ou Limitado c/ aprovação]
    C --> D[Convidar por contactos ou QR]
    D --> E[Painel: saldo partilhado]
    E --> F[Depositar / Levantar / Pagar / Chat do grupo]
    F -- Limitado --> G[Pedido ao administrador: Maker-Checker]
```

---

## 8. Componentes e Micro-Interações

1. **Input de KeshPin (16 dígitos):** formatação automática em blocos de 4 (`XXXX-XXXX-XXXX-XXXX`), botão **Colar** e ícone de **Câmara** (QR ou código de barras). Validação de Luhn antes de chamar a rede.
2. **PIN de segurança de transação (4 dígitos):** `PinConfirmModal` (PIN de segurança de 4 dígitos) com Para, Valor em MT, Finalidade e Data/Hora. Teclado numérico grande. Bloqueio após tentativas falhadas.
3. **Aprovação de cartão:** `GlobalCardApprovalModal` aparece em qualquer ecrã (polling a cada 3s). Botões **Aprovar** (abre o PIN de segurança) e **Recusar**.
4. **Privacidade:** ícone de olho no saldo e nos KeshPins para ocultar valores em público (persistido em `localStorage`, só como preferência de visualização).
5. **QR de pagamento:** renova automaticamente a cada 2 minutos, com temporizador visível (N-10).
6. **Feedback de estado:**
   - Sucesso: checkmark esmeralda, animação `kesh-pop-in`, botão único **Voltar ao Início**.
   - Erro de saldo: modal explicativo com CTA para **Depositar** ou **Resgatar KeshPin**.
   - Aguarda aprovação: banner com contador de 5 min (validade do pedido).
7. **Estados vazios:** ilustração leve e CTA primário (ex.: "Ainda não tem vouchers. Gere o primeiro KeshPin").
8. **Desktop:** campos numéricos com teclado físico. Atalhos `Ctrl/⌘ + K` (pesquisa) e `Esc` (fechar drawers).
9. **Modo horizontal do cartão:** botão `×` e tecla `Esc` para fechar. Dica "Toque no cartão para abrir" visível até 5 vezes.

---

## 9. Regras de Negócio Refletidas na UI

- **Cash-Out:** taxa inteira mais IVA 16% incluído (`CalculateVATInclusive`). A UI mostra base, IVA e total separados.
- **Kesh e MT:** 1 Kesh = 1 MT. O resumo de cada operação mostra *Saldo disponível, Taxa, Total a pagar, Valor recebido*.
- **KYC por nível:** Pessoal (sem KYC) → Identidade verificada (BI, Data de Nascimento, Nome) → Pro e Business (BI e NUIT). Cartão Virtual só após KYC completo.
- **Voucher:** expira em `expires_at`. Os expirados com saldo entram em *Breakage*. A UI mostra o prazo com aviso (Warning) 7 dias antes.
- **Split:** ao pagar menos do que o valor do KeshPin, a UI mostra o valor consumido e o KeshPin de troco que será enviado por SMS.
- **Aprovação dupla (Maker-Checker):** o criador não pode aprovar o próprio pedido. A UI esconde o botão para o criador.

---

## 10. Decisões em Aberto (a confirmar)

1. **Cor primária:** manter esmeralda (já implementada) ou voltar ao laranja do Ripple Pay?
2. **OTP SMS (N-18):** obrigatório no registo e no login, ou só para ações sensíveis?
3. **Carteiras de grupo (N-02):** entram no MVP ou ficam para a fase 2?
4. **Escrow P2P (N-03):** quem paga a taxa? Qual o prazo de disputa por omissão?
5. **Pagamento de serviços (N-05):** já há contratos com Credelec, FIPAG, DStv e as operadoras de recarga?
6. **Levantamentos gratuitos (N-11):** quantos por mês? (O Layout.txt previa 5 como exemplo.)
7. **Câmbio (N-20):** fica fora da app ou é removido do Layout?
8. **Kesh Arcade:** as rotas já existem. Em que menu fica na UI?
9. **Acento laranja:** usar só em promoções e banners de campanha?

---

## 11. Ordem Sugerida de Implementação (Backend)

1. **Sprint 1 (base de utilizadores):** N-18 (OTP), N-04 (contactos), N-10 (token de QR de 2 min), N-14 (categorias de notificação).
2. **Sprint 2 (vouchers e carteira):** N-07 (My Pocket), N-08 (bloqueio pelo utilizador), N-09 (agentes próximos), N-11 (quota de levantamentos), N-19 (conta ligada).
3. **Sprint 3 (dinheiro entre pessoas):** N-03 (escrow P2P), N-02 (grupos), N-06 (faturas e pagamento automático).
4. **Sprint 4 (serviços):** N-05 (Pay Bill), depois de os contratos com fornecedores estarem fechados.
5. **Fase 2:** N-15 (chat), N-16 (endereços), N-12 (referência), N-13 (avaliação).
6. **Fase 3:** N-20 (câmbio), N-17 (biometria, quando a app nativa existir), N-01 (onboarding nativo).

---

## 12. Guia de Implementação para o Frontend

Fonte: `API_DOCUMENTATION.md` (v1). Onde o corpo do pedido ou a resposta não estão documentados, **não adivinhar**: ver §12.6.

### 12.1 Convenções

- **Base URL (dev):** `http://localhost:8080`, prefixo `/api/v1` (`/health` fica fora do prefixo). Usar variável de ambiente.
- **Autenticação:** `Authorization: Bearer <access_token>`. As rotas `/sdk/*` usam HMAC com chave secreta e **nunca** são chamadas a partir do browser ou da app.
- **Dinheiro:** a API usa centavos inteiros (`amount_cents`). `100,00 MT` = `10000`.
- **Telefone:** mostrar 9 dígitos (`84 123 4567`); o backend normaliza para `+258`.
- **Kesh ID:** a API devolve `KSH-CUST-881920`; a UI mostra só `881920`.
- **Idempotência (`X-Idempotency-Key`):** gerar uma chave quando o utilizador confirma e **reutilizá-la em cada repetição** da mesma operação. Só gerar outra para uma operação nova.
- **Erros:** `{ "error": "descrição" }`. Não há código de erro estável, por isso decidir pelo estado HTTP e mostrar a mensagem.

```ts
// Converter texto em MT para centavos sem usar float
export function toCents(input: string): number | null {
  const m = input.replace(/\s/g, "").replace(",", ".").match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
export const formatMT = (cents: number) =>
  `${new Intl.NumberFormat("pt-MZ", { minimumFractionDigits: 2 }).format(cents / 100)} MT`;
```

| Situação | Comportamento na UI |
| :--- | :--- |
| `401` | Tentar `POST /auth/refresh` **uma vez** (um único refresh em curso para todos os pedidos, porque o token roda). Se falhar, ir para o login. |
| `403` | "Não tem permissão". Não repetir. |
| `429` | Desativar o botão, mostrar espera. Não repetir automaticamente. |
| Timeout ou `5xx` numa operação financeira | Mostrar "A confirmar". Repetir só com a mesma chave; consultar o extrato antes de dizer que falhou. |
| Botão de confirmação | Desativar enquanto o pedido está em curso (evita duplo clique). |

**Rate limits:** login 10/min · ativação USSD 5/min · check-status 10/min · split-independent 15/min · redeem 20/min · checkout/pay 15/min.

**Polling em uso:** aprovações de cartão 3s · notificações 8s · saldo 15s. Parar quando o separador está em segundo plano.

### 12.2 Visibilidade por papel

| Ecrã ou ação | CONSUMER | AGENT_POS | MERCHANT_ADMIN | SUPER_ADMIN |
| :--- | :---: | :---: | :---: | :---: |
| Carteira, vouchers, transferências, cartão | ✅ | ✅ | ✅ | ✅ |
| Criar Payment Link | — | ✅ | ✅ | ✅ |
| Consumir Token 6D, recarga direta `/merchant/topup` | — | ✅ | ✅ | ✅ |
| Hot-Cancel de voucher | — | ✅ | ✅ | ✅ |
| POS (emitir, anular, reimprimir), liquidar código de depósito | — | ✅ | — | ✅ |
| Voucher restrito (`issue-locked`) | — | — | ✅ | ✅ |
| Congelar voucher, settlement, breakage, decidir aprovações | — | — | — | ✅ |

Esconder na UI não é segurança: o backend tem de validar o papel. A BD também prevê `DEVELOPER` e `AUDITOR`, cujas permissões não estão documentadas.

### 12.3 Ecrãs e rotas

#### Entrada: login, registo e sessão
- `POST /auth/login` com `{ identifier, password }`; `identifier` aceita username, email, telefone ou Kesh ID.
- Resposta: `access_token`, `refresh_token`, `expires_at`, `user { id, username, kesh_id, full_name, phone_number, role, wallet_id }`.
- `POST /auth/register`, `POST /auth/ussd-activate` (conta criada por `*777#`), `POST /auth/logout`.
- `POST /auth/switch-persona`: só em desenvolvimento. Não incluir no build de produção.

#### Home
- `GET /auth/me` (utilizador e saldo), `GET /wallet/transactions`, `GET /notifications?limit=30` (`unread_count`).
- Estados: *skeleton* a carregar, extrato vazio com CTA, erro com "Tentar de novo". Nunca mostrar `0,00 MT` quando o saldo falhou a carregar.

#### Depositar
- **Com KeshPin:** `POST /wallet/topup/voucher` (+ chave de idempotência).
- **Mobile Money / SIMOrede:** `POST /wallet/topup/initiate` (`MPESA`, `EMOLA`, `MKESH`, `SIMOREDE`), depois `POST /wallet/topup/{id}/confirm`; histórico em `GET /wallet/topups`.
- **Taxas:** `GET /fees` e `POST /fees/calculate` (`{ provider, amount_cents }`) antes de confirmar.
- **Código de depósito (6 dígitos, 1h):** `POST /deposit-codes/create`, `GET /deposit-codes/{code}`, com contador.

#### Gerar KeshPin
- `POST /wallet/convert-to-pin` com `{ amount_cents, recipient_phone }` (+ chave) → `201` com `serial_number`, `pin`, `masked_pin`, `amount_cents`, `expires_at`.
- Também existe `POST /vouchers/issue` (emissão a partir da carteira). Confirmar qual usar.
- O `pin` completo mostra-se no ecrã de sucesso, com Copiar e Partilhar. **Não guardar** em `localStorage`, URL, logs ou analytics.

#### Vouchers: verificar, resgatar, merge, gift
- **Verificar (não consome):** `POST /vouchers/check-status` `{ pin }` → `valid`, `status`, `remaining_amount_cents`, `expires_at`, `message`.
- **Resgatar:** `POST /vouchers/redeem` (total ou parcial com troco). Sequência: Luhn local → check-status → resumo → confirmar.
- **Split sem conta:** `POST /vouchers/split-independent`.
- **Merge:** `POST /vouchers/merge` `{ pins: [2 a 10], credit_to_wallet }`. Impedir PINs repetidos.
- **Gift:** `POST /vouchers/gift`. Mostrar o aviso anti-phishing.
- **Por série:** `GET /vouchers/{serial}`.
- **Estados:** `ACTIVE`, `REDEEMED`, `SPLIT`, `FROZEN`, `CANCELLED`, `EXPIRED`. Só `ACTIVE` permite resgate.

#### Levantar (Cash-Out)
- `POST /wallet/cashout` `{ provider, dest_phone, amount_cents }` (+ chave).
- Resposta: `gross_amount_cents`, `fee_cents`, `vat_cents`, `net_payout_cents`, `new_balance_cents`, `status`.
- O IVA **já está dentro** da taxa. Ex.: 500,00 MT, taxa 15,00 MT (inclui IVA 2,07 MT), recebe 485,00 MT. Não somar o IVA outra vez.

#### Transferir
- `POST /handshake/transfer` `{ recipient_identifier, amount_cents, purpose, channel }` (+ chave) → `transaction_id`, `fingerprint`, `new_balance_cents`, `status`.
- Antes de confirmar: `GET /store-pay/lookup/{code}` para mostrar o nome mascarado do destinatário.

#### Pagar na loja
- **Código Loja:** `lookup/{code}` → `POST /store-pay/pay-code` (+ chave).
- **Token 6D / QR:** `POST /store-pay/create` (origem `WALLET` ou `VOUCHER`) → acompanhar em `GET /store-pay/{code}` → cancelar em `POST /store-pay/{code}/cancel`.
- **Lado da loja:** `POST /store-pay/consume` (+ chave) e `GET /store-pay/recent`.

#### NFC / Aproximação
- Receber: `POST /proximity/receive` (sessão de 3 min) → `GET /proximity/sessions/{id}` até `COMPLETED`.
- Enviar: `GET /proximity/receivers` → `POST /proximity/send` (+ chave).
- Sem Web NFC no dispositivo, mostrar a lista e o código como alternativa.

#### Cartão Virtual
- `GET /card/me` → `has_card`, `card`, `kyc_complete`, `missing_kyc_fields`. Três estados: sem KYC, pronto a pedir (`POST /card/request`), com cartão.
- `POST /card/toggle-freeze`, `GET /card/nearby-nfc`.
- Cobrar: `POST /card/request-payment` `{ card_identifier, amount_cents, purpose }`; acompanhar em `GET /card/requests/merchant`.
- Aprovar: `GET /card/approvals/pending` → `POST /card/approvals/{id}/decide` `{ decision: "APPROVED", pin }` ou `{ decision: "DECLINED" }`. O pedido expira em 5 min.

#### Notificações e histórico
- `POST /notifications/{id}/read`, `POST /notifications/read-all`.
- `GET /wallet/transactions/detailed?limit=50` (`direction`, `counterparty`, `counterparty_role`, `fingerprint`).
- `GET /wallet/transactions/{id}/tracking` na página `/transactions/[id]`.

#### Payment Links
- `POST /payment-links` `{ title, description, amount_cents, expires_hours }`.
- Página pública `/pay/[slug]`: `GET /payment-links/{slug}` → login → `POST /payment-links/{slug}/pay` (+ chave). Cada link paga-se uma vez.

#### Perfil e segurança
- `GET/PUT /auth/profile` (Nome e BI só por `SUPER_ADMIN`), `PUT /auth/username` (1 vez: pedir confirmação).
- `POST /auth/change-password` (exige `old_password`), `POST /auth/toggle-mfa`.
- `GET /auth/sessions`, `DELETE /auth/sessions/{id}`, `GET /auth/audit-logs`.
- **PIN de segurança (4 dígitos):** `GET/POST /security/tx-pin` (`pin_type`: `TX`, `SEND`, `CARD`; `nfc_tap_enabled`, `require_pin_on_tap`) e `POST /security/tx-pin/verify`. O PIN USSD define-se em `POST /auth/set-ussd-pin`.
- **KYC:** `GET /account/status`, `POST /account/verify-kyc` `{ bi_number, birth_date: "DD/MM/AAAA" }`, `POST /account/upgrade-request`.
- **Limites:** `GET /compliance/tiers`. Ler da API, não fixar no código (ex.: `TIER_0` = 2.500 MT por transação, 5.000 MT por dia, 15.000 MT por mês).

#### POS e Agentes
- `GET /pos/float`, `POST /pos/issue`, `POST /pos/direct-topup`.
- `POST /pos/void` (janela de 30 min), `GET /pos/reprint/{serial}` (não gera PIN novo).
- `POST /agent/sub-agents/float-transfer` (comissão em bps), `POST /deposit-codes/fulfill`.

#### Serviços e Kesh Arcade
- `GET /vas/bundles`, `POST /vas/bundles/purchase` (KeshPin + chave).
- `POST /vas/credelec/quote` (**só simulação**; não há rota de compra), `GET /vas/giftcards`.
- `GET /arcade/status?phone=`, `GET /arcade/prizes`, `POST /arcade/spin`, `GET /arcade/quiz`.

#### Backoffice
- `GET /admin/dashboard`, `/admin/transactions`, `/admin/reconciliation`, `/admin/settlements`, `POST /admin/settlement/run`.
- `GET/POST /admin/approvals`, `POST /admin/approvals/{id}/decide`, `POST /admin/verifications/{userId}/approve`.
- `POST /admin/breakage/recognize`, `POST /admin/agents/float-topup`, `POST /admin/batches/issue` (até 500), `GET /admin/vouchers/expiring?days_ahead=7`.
- `GET /admin/webhooks/dlq`, `POST /admin/webhooks/{id}/replay`.
- `POST /vouchers/cancel`, `/vouchers/{serial}/freeze` e `/unfreeze`; `PUT /fees/{provider}`, `PUT /arcade/prizes`.

### 12.4 A confirmar com o backend antes de produção

1. **PIN nas operações com dinheiro:** na documentação, só a aprovação de cartão envia `pin` ao servidor. Para cash-out, transferência, pagamento por código, NFC, conversão em KeshPin e Payment Links não há campo de PIN. Chamar `tx-pin/verify` no frontend **não protege** essas rotas, porque podem ser chamadas diretamente. O backend deve exigir e validar o PIN em cada uma.
2. **Rotas públicas sensíveis:** `/pos/float`, `/deposit-codes/create`, `/vas/bundles/purchase`, `/arcade/status?phone=` e `/arcade/spin` aparecem sem autenticação. Confirmar se é intencional.
3. **Códigos de erro estáveis** (ex.: `INSUFFICIENT_FUNDS`, `PIN_INVALID`), para a UI mostrar o CTA certo.
4. **Assinatura do JWT:** o exemplo de login tem um token `HS256`; as Specs pedem `RS256`.

### 12.5 Definição de "pronto" por ecrã

- [ ] Estados: a carregar, vazio, erro, sucesso e sem permissão.
- [ ] Montantes em centavos na API e `formatMT` na UI.
- [ ] Chave de idempotência nas rotas que a pedem.
- [ ] Nenhum KeshPin ou PIN de segurança em logs, URL ou armazenamento do browser.
- [ ] Testado em 375px e em desktop, com teclado e leitor de ecrã.

### 12.6 Documentação em falta (pedir ao backend)

Faltam exemplos de corpo e resposta, entre outras, para: `register`, `refresh`, `vouchers/redeem`, `vouchers/issue`, `vouchers/gift`, `wallet/topup/initiate`, `wallet/topup/voucher`, `store-pay/create`, `store-pay/pay-code`, `store-pay/consume`, `proximity/*`, `pos/*` e `vas/*`. O ideal é um ficheiro OpenAPI, para gerar os tipos TypeScript.

---

*Documento de trabalho. Versão 3 · Substitui o `Layout.txt` v1. Atualizar a secção 5 sempre que uma função existente mudar.*
