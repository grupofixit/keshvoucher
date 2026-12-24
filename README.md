# KeshVoucher — Moeda Virtual & Switch de Pagamentos (Grupo FixIT, Limitada)

Plataforma FinTech de vouchers digitais (**KeshPin** de 16 dígitos com Luhn + HMAC-SHA256), carteiras digitais (`int64` centavos), pagamentos por **QR Dinâmico 120s**, **NFC / Aproximação bidirecional & POS**, **Cartão Virtual**, **Carteiras de Grupo**, **Garantia (Escrow P2P)**, **Pay Bill (Demo)** e **Núcleo Contabilístico Verificável**.

---

## Estrutura do Repositório

- `backend/` — Core API & Switch Financeiro em **Go (1.22+)** (`chi`, `pgx/v5`, `go-redis/v9`) + núcleo contabilístico verificável (`internal/accounting/`, `internal/database/sql/002_verifiable_ledger.sql`).
- `web-portal/` — Portal Web (Consumidor, Agente POS, Comerciante e Backoffice Admin) em **Next.js 14 (App Router)**, TypeScript e Tailwind CSS.
- `sdk-js/` — SDK oficial `@grupofixit/keshvoucher-sdk` (Server-to-Server + Widget Drop-in).
- `template/` — Protótipo / referências de UI mobile.
- `docs/` — Documentação técnica, API, auditoria e guias de operação/deploy.

---

## Documentação Principal

- **Deploy em Produção (AlmaLinux + cPanel + systemd):** [docs/DEPLOY_ALMALINUX.md](docs/DEPLOY_ALMALINUX.md)
- **Documentação Completa da API:** [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)
- **Migração e Runbook do Núcleo Contabilístico Verificável:** [docs/VERIFIABLE_LEDGER_MIGRATION_RUNBOOK.md](docs/VERIFIABLE_LEDGER_MIGRATION_RUNBOOK.md)
- **Regras de Engenharia:** [AGENTS.md](AGENTS.md)
- **Especificações & Modelo de Dados:** [KeshVoucher Specs.md](KeshVoucher%20Specs.md) • [Database Model.md](Database%20Model.md)
- **Registo Imutável de Progresso:** [TASKS_AND_PROGRESS.md](TASKS_AND_PROGRESS.md)

---

## Desenvolvimento Local (Windows Nativo)

1. `setup_windows.bat` — Verifica Go, Node.js, PostgreSQL (`localhost:5432`) e Redis/Memurai (`localhost:6379`).
2. `start_backend.bat` — Compila e inicia o Core API Go em `http://localhost:8080`.
3. `start_portal.bat` — Inicia o Web Portal Next.js em `http://localhost:3000`.

---

© Grupo FixIT, Limitada — `dev@grupofixit.co.mz` | Moçambique
