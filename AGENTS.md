```markdown
# REGRAS DE ENGENHARIA E CONTEXTO PARA AGENTES DE IA (KESHVOUCHER)

## 1. Identidade e Licenciamento Obrigatório
Todo ficheiro de código-fonte gerado neste repositório DEVE conter no topo o seguinte cabeçalho de licença:
```
// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)
```

## 2. Restrições de Ambiente (CRÍTICO)
- O ambiente de desenvolvimento é **Windows 10/11 Nativo**.
- **PROIBIDO usar Docker, Docker Compose ou contentores Linux** nesta fase.
- Todos os scripts de automação devem ser escritos para **PowerShell (`.ps1`)** ou ficheiros `.bat`.
- O PostgreSQL corre localmente em `localhost:5432` e o Redis corre localmente em `localhost:6379`.

## 3. Stack Tecnológica Oficial
- **Backend Core API:** Go (Golang 1.22+), router `chi` ou `fiber`, driver PostgreSQL `pgx/v5`, cliente Redis `go-redis/v9`.
- **Frontend (Portal Administrativo, Portal do Agente e Simulador USSD/Checkout):** Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons.
- **SDK Oficial (`@grupofixit/keshvoucher-sdk`):** TypeScript / JavaScript Isomórfico (Node.js para Server-to-Server + Widget Drop-in Browser/Mobile) sem dependências pesadas.
- **Moeda e Precisão Matemática:** NUNCA use `float32` ou `float64` para valores monetários. Todos os valores em `Kesh` / `MZN` devem ser armazenados no banco de dados e processados no código em **Centavos (Inteiros de 64 bits - `int64` / `BIGINT`)**. Exemplo: `100.00 MZN` = `10000` centavos.

## 4. Segurança Criptográfica dos Vouchers (KeshPin)
- Um KeshPin tem **16 dígitos numéricos** (formato de exibição: `XXXX-XXXX-XXXX-XXXX`), onde o último dígito é um dígito verificador calculado pelo **Algoritmo de Luhn** para validação instantânea no cliente/USSD antes mesmo de bater no banco de dados.
- **PROIBIDO guardar o PIN em texto limpo na base de dados.**
  - Gere um `pin_hash` usando **HMAC-SHA256** (com uma `VOUCHER_SECRET_KEY` do ficheiro `.env`) para busca indexada O(1) na tabela `vouchers`.
  - Guarde apenas os últimos 4 dígitos mascarados (`****-****-****-1234`) e um `serial_number` público (ex.: `KSH-2026-00000001`) para suporte ao cliente e bloqueio (*Hot-Cancel*).

## 5. Consistência Financeira e Concorrência
- Toda operação que emite, fraciona (*Split*) ou resgata um voucher DEVE executar dentro de uma transação SQL `BEGIN ... COMMIT` com bloqueio pessimista (`SELECT ... FOR UPDATE NOWAIT`) na linha do voucher e na carteira (Ledger) envolvida.
- Todas as rotas de mutação financeira (`POST /api/v1/vouchers/issue`, `/redeem`, `/split`, `/transfer`) exigem obrigatoriamente o cabeçalho HTTP `X-Idempotency-Key`.
- O livro-razão (`ledger_transactions`) é **Append-Only (Imutável)**: o saldo de uma carteira é a soma auditável das suas entradas e nunca deve sofrer alterações destrutivas sem registo de contrapartida (Partidas Dobradas).

## 6. Governação Multi-Agente e Registo Imutável de Tarefas (OBRIGATÓRIO)
- Antes de iniciar qualquer alteração, todo Agente IA DEVE ler todos os ficheiros `.md` do projeto (`AGENTS.md`, `KeshVoucher Specs.md`, `Database Model.md`, `README_INSTRUCOES.md` e `TASKS_AND_PROGRESS.md`).
- O ficheiro **`TASKS_AND_PROGRESS.md`** é um registo **Append-Only (Imutável)** de engenharia:
  - **PROIBIDO eliminar ou apagar registos, tarefas concluídas ou logs históricos** de `TASKS_AND_PROGRESS.md`.
  - Os agentes apenas podem **adicionar novas tarefas/secções** ou **marcar tarefas como concluídas (`[ ]` -> `[x]`)** adicionando notas de implementação, data/hora e identificação do agente responsável.
  - Todos os passos técnicos, rotas criadas, alterações de esquema SQL e decisões de arquitetura devem ficar rigorosamente documentados para orientar os próximos agentes.
```