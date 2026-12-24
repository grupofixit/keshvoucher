# Fase 5: Plano de Migração e Runbook Operacional — Núcleo Financeiro Verificável

Este documento define o plano idempotente de migração em fases do modelo legado (`wallets.balance_cents` + `ledger_transactions`) para o núcleo contabilístico verificável (`ledger_accounts`, `ledger_journals`, `ledger_postings`, `ledger_account_balances`, `merkle_batches`) e o respetivo runbook operacional.

---

## 1. Estratégia de Migração em 6 Fases (Zero-Downtime + Rollback)

| Fase | Ação | Critério de Sucesso | Rollback |
| :--- | :--- | :--- | :--- |
| **F5.1 Criar** | Aplicar `backend/internal/database/sql/002_verifiable_ledger.sql` (idempotente). Criar contas no Plano de Contas (`1010..4020`, shards `0..15`) e uma conta `ledger_accounts` por cada `wallets.id`. | Tabelas, triggers e funções `SECURITY DEFINER` criadas; `0` impacto nas rotas antigas. | Apenas desativar jobs novos; tabelas novas não interferem no fluxo legado. |
| **F5.2 Escrever em Duplicado (Dual-Write)** | Ativar feature flag `LEDGER_DUAL_WRITE=true`: cada operação financeira continua no fluxo antigo e grava em paralelo um `PostJournal` no novo núcleo dentro da mesma fronteira de idempotência. | Taxa de sucesso `100%` no dual-write; `verify_trial_balance('MZN')` = `true`. | `LEDGER_DUAL_WRITE=false` (imediato, sem perda de serviço). |
| **F5.3 Backfill + Lançamento de Abertura (Maker-Checker)** | Calcular para cada carteira o saldo anterior ao corte (`T_cut`). **Saldos sem histórico em `ledger_transactions` que os explique nunca são ajustados em silêncio:** geram relatório de exceção e exigem lançamento de abertura (`3010 OPENING_EQUITY`) aprovado por **Maker-Checker** (`maker_checker_requests`). | `100%` das carteiras com saldo de abertura explicado ou aprovado via Maker-Checker. | Reverter via contra-lançamento (`reversal_of_id`) antes da troca de leitura. |
| **F5.4 Comparar (Shadow Reconciliation)** | Job comparador valida continuamente: `wallets.balance_cents == ledger_account_balances.posted_cents`, `verify_trial_balance`, `verify_custody` e `VerifyAccount` em amostragem/total. | `0` divergências durante 48h contínuas. | Manter leitura no modelo legado e corrigir mapeamentos de dual-write. |
| **F5.5 Mudar Leituras (Cutover)** | Ativar `LEDGER_READ_PRIMARY=true`: `get_balance` e `GetStatement` passam a servir saldos e extratos; `wallets.balance_cents` torna-se espelho de leitura retrocompatível. | Latência p95 dentro do SLA; todos os endpoints de API mantêm contrato JSON. | `LEDGER_READ_PRIMARY=false` (reverte leitura para `wallets.balance_cents`). |
| **F5.6 Retirar o Antigo** | Revogar `UPDATE` direto em `wallets.balance_cents` para o role `kesh_app`; validar `chk_voucher_conservation` (`VALIDATE CONSTRAINT`) após reconciliar vouchers legados; manter `ledger_transactions` em modo arquivo somente leitura. | `kesh_app` sem escrita direta; 100% das mutações via `fn_post_journal`. | Restaurar permissões apenas sob janela de manutenção controlada. |

> [!IMPORTANT]
> **Marco de Garantia:** O backfill não prova que o passado anterior ao corte (`T_cut`) é criptograficamente íntegro. A garantia matemática e a cadeia `HMAC-SHA256` + ancoragem **Ed25519/WORM** começam no momento do corte (`T_cut`).

---

## 2. Reconciliação Externa (M-Pesa, e-Mola, mKesh e SIMOrede)

1. **Contas de Custódia Dedicadas:** Cada operadora possui shards próprios (`CUSTODY_MPESA`, `CUSTODY_EMOLA`, `CUSTODY_MKESH`, `CUSTODY_SIMOREDE`).
2. **Matching Automático Diário:**
   * Importar o extrato CSV/API da operadora (`external_provider`, `external_reference`, `amount_cents`, `currency`).
   * Cruzar com `ledger_journals` pelo par `(external_provider, external_reference)` e verificar igualdade exata de `amount_cents`.
   * Classificar exceções: `MISSING_IN_LEDGER` (crédito na operadora sem journal), `MISSING_IN_PROVIDER` (journal sem liquidação externa) e `AMOUNT_MISMATCH`.
3. **Regra de Custódia (Invariante 5):**
   * Executar `SELECT * FROM verify_custody('MZN');`.
   * Confirmar `external_custody_cents >= wallet_balances_cents + active_vouchers_cents + active_holds_cents` (sem dupla contagem).

---

## 3. Runbook Operacional

### A. Verificação Rotineira e Ancoragem WORM
* **Por operação:** `PostJournal` valida o último MAC da conta antes de debitar.
* **Job horário/noturno:**
  1. Executar `VerifyTrialBalance(ctx, pool, "MZN")` e `VerifyCustody(ctx, pool, "MZN")`.
  2. Executar `VerifyAccount(ctx, accountID)` nas contas movimentadas desde o último `ledger_checkpoints` e gravar novo checkpoint.
  3. Executar `AnchorMerkleBatch` (Árvore de Merkle de Somas assinada com **Ed25519**) e enviar `(batch_id, root_hash, total_liability_cents, ed25519_signature)` para armazenamento **WORM** externo (S3 Object Lock / bucket imutável).

### B. Resposta a Alerta de Adulteração (`FROZEN_TAMPER` / `tamper_alerts`)
1. **Regra Absoluta:** **Nunca** corrigir saldos ou hashes automaticamente.
2. A conta afetada já foi bloqueada para novos débitos (`status = 'FROZEN_TAMPER'`) e o evento registado em `tamper_alerts`.
3. **Triagem:**
   * Verificar logs do `pgaudit` e sessões `psql` no intervalo do último `account_seq` íntegro.
   * Comparar a raiz local com a última âncora WORM assinada (Ed25519) para descartar rollback de snapshot.
   * Identificar a divergência exata via `VerifyAccount` e só desbloquear após investigação formal e lançamento corretivo aprovado por Maker-Checker.

### C. Rotação de Chaves HMAC (`KeyRing`)
1. Gerar nova chave `k_{N+1}` no KMS/Vault (mínimo 32 bytes aleatórios).
2. Carregar `KeyRing` com `ActiveKeyID = "k_{N+1}"` mantendo `k_1..k_N` em memória para verificação histórica.
3. Novos postings passam a ser assinados com `k_{N+1}` automaticamente; postings antigos continuam verificáveis pelo seu `key_id` armazenado em `ledger_postings`.
4. **Proibição:** Nunca passar chaves HMAC por SQL, `SET LOCAL`, tabelas da BD ou ficheiros de log.
