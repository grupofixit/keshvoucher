<!--
Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
Software Licenciado exclusivamente para Grupo FixIT, Limitada.
Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)
-->

# KeshVoucher — Análise Completa do Projeto vs. `KeshVoucher Layout.md` (v2/v3)

**Data:** 2026-12-24  
**Equipa de Análise:** Orquestrador Principal + `Backend Architect Analyst` (skills `backend-architect`, `backend-security-coder`) + `Frontend UX Analyst` (skills `frontend-developer`, `frontend-security-coder`)  
**Referência:** `KeshVoucher Layout.md` (v2/v3) vs. `backend/`, `web-portal/`, `sdk-js/`, `Database Model.md` e `docs/API_DOCUMENTATION.md`.

---

## 1. Resumo Executivo

O projeto **KeshVoucher** já implementa grande parte do núcleo funcional descrito na §3 e §5 do `KeshVoucher Layout.md` (vouchers com Luhn + HMAC-SHA256, partidas dobradas, Handshake em 2 fases, NFC/Aproximação, Cartão Virtual com aprovação por PIN, Payment Links, POS, Backoffice e SDK).

No entanto, a auditoria cruzada identificou **bloqueadores críticos de segurança (P0)**, **divergências de contrato entre Frontend/Backend/Documentação (P1)** e **lacunas de Design System, Resiliência e Funcionalidades Novas `N-01..N-20` (P2)** que precisam ser tratadas antes de avançar para produção ou para a implementação das novas features da §6.

---

## 2. Achados Críticos P0 (Segurança & Integridade Financeira)

| # | Camada | Problema | Evidência no Código | Ação Recomendada |
| :--- | :--- | :--- | :--- | :--- |
| **P0-1** | Backend | **IDOR Financeiro (débito de carteira alheia)** em emissão de Gift Voucher, Voucher Locked e Transferência de Sub-Agente | `main.go:536-540`, `main.go:621-624`, `main.go:663-666` aceitam `issuer_wallet_id` / `master_wallet_id` do payload sem validar propriedade | Forçar `claims.WalletID` (permitir override apenas para `SUPER_ADMIN`). |
| **P0-2** | Backend | **Bypass de pagamento em VAS (`bundles/purchase`)** | `main.go:2088-2142`: enviar `pin: ""` salta o resgate e devolve `200 OK` (`DELIVERED`) grátis | Exigir `req.Pin` obrigatório (ou pagamento autenticado por carteira) + rate limit. |
| **P0-3** | Backend | **Dreno da Custódia (`SYSTEM_ESCROW`) no Kesh Arcade** | `main.go:2219-2254` (`POST /arcade/spin`): pública, sem auth nem rate limit; emite voucher `PROMO_REWARD` debitando `SYSTEM_ESCROW` para qualquer telefone | Exigir JWT + rate limit + limite diário por `user_id`. |
| **P0-4** | Backend | **PIN de Segurança (4 dígitos) só validado no servidor em aprovação de cartão** (§12.4) | Apenas `POST /card/approvals/{id}/decide` valida PIN; `cashout`, `handshake/transfer`, `store-pay/pay-code`, `proximity/send`, `convert-to-pin`, `payment-links/{slug}/pay` não validam PIN no servidor; `POST /security/tx-pin/verify` (`main.go:1759`) não tem rate limit/lockout | Criar middleware/helper server-side de verificação de PIN de 4 dígitos com rate limit e lockout para todas as rotas de movimentação de fundos. |
| **P0-5** | Backend | **IDOR de leitura no tracking de transações** | `main.go:881-894` (`GET /wallet/transactions/{id}/tracking`) não valida se a transação pertence a `claims.WalletID` | Validar ownership (`debit_wallet_id = $1 OR credit_wallet_id = $1`) ou papel `SUPER_ADMIN`/`AUDITOR`. |
| **P0-6** | Backend | **Rotas sensíveis expostas sem autenticação** (§12.4) | `GET /pos/float` (`main.go:1831`), `POST /deposit-codes/create` (`main.go:1994`), `POST /payments/c2b` e `/payments/reference` (`main.go:2769-2807`), `GET /arcade/status` (`main.go:2182`) | Proteger com JWT + RBAC adequado e rate limiting. |
| **P0-7** | Frontend | **Conversão monetária com `parseFloat` / `Number(...) * 100`** (viola `AGENTS.md §3` e `Layout §12.1`) | `WalletCashInSection.tsx:130,344`, `StorePaymentSection.tsx:358+`, `PillarsHubSection.tsx:156`, `VirtualCardSection.tsx:702`, `AgentPOSTerminal.tsx:76+`, `BettingSimulator.tsx:50+`, `VASServices.tsx:88+`, `EnterpriseOpsSection.tsx:250+` | Implementar `toCents(input: string)` por regex em `web-portal/lib/api.ts` e substituir todos os cálculos com `float`. |
| **P0-8** | Frontend | **`switch-persona` e credenciais hardcoded expostos sem guard de produção** (§12.3) | `AuthLoginScreen.tsx:41-47,135-204` e `AuthContext.tsx:247-266` | Condicionar a `process.env.NODE_ENV !== 'production'` e remover credenciais default em produção. |
| **P0-9** | SDK JS | **XSS no Widget Drop-in** e comparação não constante de assinatura | `sdk-js/src/widget.ts:63-71` interpola `merchantName` em `innerHTML`; `sdk-js/src/server.ts:302` usa `!==` em vez de `crypto.timingSafeEqual` | Usar `textContent` no widget e `crypto.timingSafeEqual` na validação de webhooks. |

---

## 3. Divergências de Contrato, Segurança & Resiliência (P1)

### 3.1 Backend & Base de Dados
1. **Divergências de contrato JSON vs `Layout.md §12.3` e `API_DOCUMENTATION.md`:**
   - `POST /handshake/transfer`: backend espera `receiver_identifier` e devolve `new_sender_balance_cents` + `status: "COMMITTED"` (`main.go:1422`, `topup/handshake.go:38-41`); documentação indica `recipient_identifier`, `new_balance_cents`, `COMPLETED`.
   - `POST /fees/calculate`: backend exige `gross_amount_cents` (`main.go:1811`); documentação indica `amount_cents`.
   - `POST /proximity/receive`: TTL real é **2 min** (`topup/handshake.go:480`); documentação indica **3 min**.
   - `GET /health`: devolve JSON estático sem ping real a PostgreSQL/Redis (`main.go:147-155`).
   - `POST /wallet/cashout`: `PillarsHubSection.tsx:396` envia `phone_number`, enquanto Layout §12.3 indica `dest_phone`.
2. **Idempotência ausente ou mal reutilizada:**
   - Backend: `POST /pos/issue` (`main.go:1869`) e `POST /wallet/topup/voucher` (`main.go:763`) não passam `X-Idempotency-Key`.
   - Frontend: todos os componentes geram uma nova chave a cada clique em vez de reutilizar a mesma chave numa retentativa após timeout/`5xx` (§12.1); `POST /wallet/topup/voucher`, `/vouchers/split-independent` e `sdk-js/widget.ts` (`/checkout/pay`) nem enviam o header.
3. **Autenticação, Criptografia & RBAC:**
   - **JWT:** assinado em `HS256` (`auth/service.go:286,421,1043`); `Specs` e `§12.4` pedem `RS256`.
   - **2FA TOTP:** `POST /auth/toggle-mfa` (`auth/service.go:979`) apenas inverte booleano; `Login()` nunca valida TOTP.
   - **PIN USSD:** `ussd_pin_hash` está definido como `VARCHAR(64)` (`migrations.go:32`) e os seeds (`migrations.go:689,752`) ainda usam SHA-256 em vez de bcrypt; alargar para `VARCHAR(255)` e migrar seeds para bcrypt.
   - **Erros sem `code` estável:** `writeJSONError` (`main.go:38`) não devolve campo `code` (ex.: `INSUFFICIENT_FUNDS`, `PIN_INVALID`), e há concatenações manuais de `err.Error()` em JSON (`voucher/handler.go:66,108,121`).
   - **RBAC `DEVELOPER` / `AUDITOR`:** `AUDITOR` consegue chamar `POST /admin/approvals` (`main.go:2354`); `DEVELOPER` não tem rotas backend para gerir `api_credentials`.
   - **Compliance Tiers não aplicados:** `compliance.ResolveUserTier` e `ValidateTxAmount` (`compliance/limits.go:70-120`) nunca são chamados nas rotas financeiras.
   - **Maker-Checker:** `DecideMakerCheckerRequest` (`topup/pillars.go:519`) atualiza o estado mas não executa a ação aprovada; no frontend (`PillarsHubSection.tsx:1596`), o botão "Aprovar" aparece mesmo para o criador (`item.maker_id === user?.id`).
4. **Drift severo em `Database Model.md`:** faltam **13 tabelas** existentes em `migrations.go` (`topup_orders`, `settlement_batches`, `payment_tokens`, `voucher_holds`, `voucher_batches`, `payment_links`, `maker_checker_requests`, `virtual_cards`, `card_payment_requests`, `notifications`, `tx_handshakes`, `tx_tracking_events`, `proximity_sessions`), dezenas de colunas `ALTER TABLE`, 10 novos `tx_type` e a migração de `ON DELETE CASCADE` para `ON DELETE RESTRICT`.

### 3.2 Resiliência Frontend (§12.1)
1. **`401` Single-Flight Refresh:** `AuthContext.tsx:170-191` não sincroniza chamadas concorrentes a `POST /auth/refresh` (risco de revogação de sessão por rotação de refresh token); componentes fazem `fetch()` direto sem cliente HTTP centralizado.
2. **HTTP `429` (Rate Limit):** sem tratamento ou cooldown em toda a UI.
3. **Polling em segundo plano:** `NotificationBell.tsx` (8s), `GlobalCardApprovalModal.tsx` (3s), `StorePaymentSection.tsx` e `VirtualCardSection.tsx` não pausam quando `document.hidden` é `true` (apenas `AuthContext.tsx` pausa).
4. **Erro de saldo mostra `0,00 MT`:** `AuthContext.tsx:44` inicia `balanceCents = 0` sem estado `loading`/`error`, violando §12.3.

---

## 4. Lacunas de Design System, Navegação & UX (P2 — §1, §2, §4, §8, §9)

| Área | Requisito no `KeshVoucher Layout.md` | Estado Atual no `web-portal` |
| :--- | :--- | :--- |
| **Layout Desktop (§2.2)** | Sidebar `260px`, Header `64px`, fundo `#f6f8f7`, fonte Inter/Plus Jakarta Sans | Sidebar `272px` (`DashboardSidebar.tsx:180`), Header `72px` (`DashboardHeader.tsx:107`), `body` usa `bg-slate-50` (`app/layout.tsx:19`), sem `next/font/google`. |
| **Home / Início (§4)** | Cartão de saldo + Ações rápidas + **Quick Send (favoritos)** + **Meus Vouchers Ativos** + **Histórico Recente** | Não existe ecrã `Início` dedicado; faltam os 3 widgets (Quick Send, Vouchers Ativos, Histórico Recente). |
| **Privacidade (§8.4)** | Ocultar saldo e KeshPins em todo o lado | `UserCard.tsx` oculta saldo, mas `DashboardHeader.tsx:174` continua a mostrar o saldo em claro; KeshPins sem toggle de privacidade. |
| **Alvos de toque (§1)** | `≥ 48px` | `UserCard.tsx:128` e `DashboardHeader.tsx:115,159` usam `40px`. |
| **Inputs de KeshPin (§8.1)** | Luhn pré-voo + botão **Colar** + ícone **Câmara/QR** + aviso de expiração ≤ 7 dias (§9) | Falta Luhn em `WalletCashInSection.tsx` e `IndependentSplitSection.tsx`; faltam botões Colar/Câmara em todos os inputs; falta badge Warning de 7 dias na UI do utilizador. |
| **Consistência `MT` / `+258` / `KSH-`** | Apenas `MT`, 9 dígitos locais e 6 dígitos no ID Mãe | `MZN` ainda surge em `VASServices.tsx:358-366`, `KeshArcade.tsx:532`, `BackofficeFixIT.tsx`; `+258` em placeholders/defaults de 8 componentes; `KSH-CUST-` em `StorePaymentSection.tsx:870` e `IndependentSplitSection.tsx:258`. |
| **Glossário** | "PIN de segurança" (4d), "KeshPin" (16d), "ID Mãe" (6d) | Ainda há usos de `"Gerar PIN"` / `"Copiar PIN"` para KeshPins e `"Código Mãe"` em `AuthLoginScreen.tsx:260,327` e `StorePaymentSection.tsx:1408`. |
| **Detalhe de Transação (§3, §12.3)** | `/transactions/[id]` com timeline e busca direta por ID | `/transactions/[id]/page.tsx` busca apenas nos últimos 50 registos de `/detailed?limit=50` (transações antigas dão erro) e a timeline foi removida a pedido anterior (mantida apenas no modal de `DetailedHistorySection.tsx`). |

---

## 5. Mapa de Lacunas das Funcionalidades Novas (§6: N-01 a N-20)

Todas as 20 novas funcionalidades da §6 estão por implementar (exceto a coluna `notifications.category`, já existente sem filtro `?category=`):

- **Sprint 1 (Prioridade Alta):** `N-18` (OTP SMS 6 dígitos), `N-04` (Contactos & Favoritos para Quick Send), `N-10` (Scanner universal + QR renovável 120s `GET /users/me/payment-qr`), `N-14` (Filtro `?category=` em `/notifications`).
- **Sprint 2 (Vouchers & Carteira):** `N-07` (My Pocket + `EVENT_TICKET`/`COUPON` em `vouchers.voucher_type`), `N-08` (Hot-Cancel pelo utilizador via Maker-Checker), `N-09` (Mapa de agentes próximos), `N-11` (Quota mensal de levantamentos gratuitos), `N-19` (Contas ligadas M-Pesa/e-Mola/Conta Móvel).
- **Sprint 3 (Social & Escrow):** `N-03` (Escrow P2P com `escrow_orders`), `N-02` (Carteiras de Grupo com `owner_type = 'GROUP'`), `N-06` (Faturas & Pagamento Automático).
- **Sprint 4 & Fases 2/3:** `N-05` (Pay Bill Credelec/FIPAG/DStv real), `N-15` (Chat P2P/Grupo + WS), `N-16` (Endereços), `N-12` (Referências), `N-13` (Avaliação), `N-17` (Biometria nativa), `N-20` (Câmbio), `N-01` (Onboarding).

---

## 6. Próximos Passos Recomendados

1. **Fase 0 — Blindagem P0 (antes de novas features):** corrigir os 9 itens P0 da Secção 2 (IDORs, bypass VAS, dreno Arcade, PIN server-side com rate limit, `toCents()`, guard de produção em `switch-persona`, XSS no widget SDK).
2. **Fase 1 — Alinhamento P1 (Contratos, Resiliência & Docs):** cliente HTTP unificado no frontend (`401` single-flight, `429`, reutilização de `X-Idempotency-Key`, pausa de polling), erros com `code` estável, `Database Model.md` sincronizado, `docs/openapi.yaml` e extração de handlers de `main.go` (2.848 linhas).
3. **Fase 2 — Layout v2 & Sprint 1 (§6/§11):** ecrã `Início` (§4), Sidebar `260px` / Header `64px`, limpeza de `MZN`/`+258`/Glossário, seguido de `N-18`, `N-04`, `N-10` e `N-14`.
