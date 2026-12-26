# REGISTO IMUTÁVEL DE ENGENHARIA E TAREFAS — KESHVOUCHER
**Propriedade Exclusiva:** Grupo FixIT, Limitada | Contacto: dev@grupofixit.co.mz
**Regra de Governação Multi-Agente:** Ficheiro *Append-Only* (Imutável). É ESTRITAMENTE PROIBIDO apagar ou sobrescrever registos históricos. Apenas é permitido adicionar novas secções, novas tarefas ou atualizar o estado de tarefas (`[ ]` -> `[x]`) com anotações de implementação, data/hora e autor.

---

## 1. Log Histórico de Conclusões de Engenharia

### [2026-10-29 01:59 - 03:20] — Agente Arquiteto Principal (Inicialização do MVP)
- [x] **Configuração de Ambiente Nativo Windows 10/11**: Setup automatizado via PowerShell sem recurso a Docker ou contentores.
- [x] **Base de Dados & Conexão Local**: PostgreSQL em `localhost:5432` (`keshvoucher_db`) e Memurai/Redis em `localhost:6379`.
- [x] **Modelagem Financeira em Centavos**: Todos os valores tratados como inteiros de 64 bits (`int64` / `BIGINT`).
- [x] **Gerador Criptográfico de KeshPins (`internal/voucher/generator.go`)**:
  - Geração de 16 dígitos com checksum de Luhn no último dígito.
  - Formato de exibição `XXXX-XXXX-XXXX-XXXX` e máscara `****-****-****-XXXX`.
  - Hashing HMAC-SHA256 para `pin_hash` na tabela `vouchers` sem PIN em texto limpo.
- [x] **Serviço de Vouchers & Troco/Split Atómico (`internal/voucher/service.go`)**:
  - Emissão, resgate total e resgate parcial com emissão de novo KeshPin de troco.
  - Bloqueio pessimista `SELECT ... FOR UPDATE` nas transações atómicas.
  - Idempotência suportada via `X-Idempotency-Key` e cache Redis.
- [x] **Motor de Taxas de Operadoras (`internal/fees/fees.go`)**:
  - Suporte a taxas B2C/C2B configuráveis (M-Pesa 3%, e-Mola 2.5%, mKesh 2%, SIMOrede 1.5%).
  - Rotas `GET /api/v1/fees`, `PUT /api/v1/fees/{provider}` e `POST /api/v1/fees/calculate`.
- [x] **Kesh Arcade & Roda da Sorte 6 Slots (`internal/vas/vas.go`)**:
  - 6 quadrantes exatos (2 "Não ganhou nada", 1 "Gire novamente", 1 "2 Kesh", 1 "5 Kesh", 1 "10 Kesh").
  - Probabilidade matemática calibrada em 5% para prémios em Kesh.
  - 1 spin diário gratuito + 1 free spin a cada 100 MT queimados (`arcade_spins`).
- [x] **Gateway USSD Nacional (*777#) (`internal/ussd/gateway.go`)**:
  - Máquina de estados USSD com bloqueio para não cadastrados.
  - Onboarding KYC em 5 passos (Nome, Dia, Mês, Ano, BI e PIN de 4 dígitos).
  - Emissão de Identificador Mãe (`KSH-CUST-XXXXXX`).
- [x] **Frontend Web Next.js Unificado (`web-portal/`)**:
  - 7 separadores: Backoffice FixIT, Portal Dev, Terminal POS, Split & Troco, Recargas VAS, Kesh Arcade e USSD Simulator.

---

## 2. Tarefas Atuais (Em Execução — Módulo Auth FinTech)
**Objetivo:** Implementar o módulo completo de autenticação e controle de acesso com padrões rigorosos de segurança FinTech e conformidade bancária.

- [x] **Garantir Coluna `username` e Migrações de Segurança**:
  - [x] Adicionar coluna `username VARCHAR(60) UNIQUE` na tabela `users`.
  - [x] Adicionar tabela `auth_audit_logs` para rastreio imutável de acessos (login, logout, falhas, rotação de tokens, bloqueios).
  - [x] Adicionar campos de proteção contra força bruta: `failed_login_attempts INT DEFAULT 0`, `locked_until TIMESTAMPTZ`.
- [x] **Seed Obrigatório do Utilizador Mestre**:
  - [x] Utilizador: `dev`
  - [x] Palavra-passe: `C@ded1234`
  - [x] Email: `dev@grupofixit.co.mz`
  - [x] Perfil: `SUPER_ADMIN`
  - [x] Carteira Custódia / Admin associada.
  - [x] Garantir execução idempotente (`ON CONFLICT DO UPDATE`) para não depender de contadores antigos.
- [x] **Camadas de Segurança FinTech no Backend (`internal/auth/`)**:
  - [x] Login unificado multi-identificador: aceitar `username`, `email`, `phone_number` ou `kesh_id`.
  - [x] Proteção contra ataques de força bruta com bloqueio temporal de conta após tentativas falhadas.
  - [x] Registo de auditoria imutável em `auth_audit_logs`.
  - [x] Rotação de Refresh Token com deteção de reuso (se um refresh token revogado for reutilizado, revogar todas as sessões do utilizador por suspeita de intrusão).
  - [x] Endpoints expostos:
    - `POST /api/v1/auth/login`
    - `POST /api/v1/auth/register` (KYC de utilizadores)
    - `POST /api/v1/auth/refresh`
    - `POST /api/v1/auth/logout`
    - `GET /api/v1/auth/me`
    - `GET /api/v1/auth/sessions` e `DELETE /api/v1/auth/sessions/{id}`
    - `GET /api/v1/auth/audit-logs`
- [x] **Módulo de Autenticação no Frontend (`web-portal/`)**:
  - [x] Tela de Login FinTech com alternância para Registo KYC.
  - [x] Autenticação persistente com armazenamento seguro de token JWT e Refresh Token.
  - [x] Exibição de sessão do utilizador conectado (`dev` / `SUPER_ADMIN`) no cabeçalho com botão de Logout e modal de segurança / auditoria.
  - [x] Botão de preenchimento rápido das credenciais `dev` / `C@ded1234` para facilidade de testes.

---

## 3. Backlog de Engenharia FinTech & Melhorias Futuras
- [ ] **Módulo de Liquidação Interbancária D+1**: Rotina diária de fecho contabilístico de posições com operadoras e comerciantes.
- [ ] **Emissão de Vouchers em Lote (Batch Minting)**: API e tela administrativa para emitir lotes com download criptografado (AES-GCM / PGP) para grandes distribuidores.
- [ ] **Webhook Dead-Letter Queue & Replay Console**: Interface para reprocessamento manual de webhooks que falharam após todas as tentativas.
- [ ] **Integração Real SIMO / M-Pesa / e-Mola**: Conexão com os endpoints de produção dos gateways locais de Moçambique.

---

## 4. Auditoria Arquitetural & Especificação de Endpoints FinTech

### [2026-10-29 10:50 - 13:00] — Agente Arquiteto Principal de Backend Go (Auditoria de Arquitetura & Especificação FinTech)
- [x] **Auditoria Completa de Resiliência e Concorrência do Core Go**:
  - Análise detalhada dos fluxos de `SELECT ... FOR UPDATE` em `voucher/service.go` e identificação da falha crítica de falta de bloco transacional em `checkout.go` (`PaySession`).
  - Diagnóstico da janela de vulnerabilidade a corridas de requisições simultâneas (*in-flight race condition*) no cache Redis e proposta do padrão atômico `SET NX` com TTL.
  - Alinhamento de timeouts: identificada discrepância entre `middleware.Timeout(60s)` e `http.Server.WriteTimeout(15s)`, propondo 15s no Chi e 30s no HTTP Server com circuit breakers.
  - Análise de concorrência e graceful shutdown: identificado risco de encerramento abrupto de goroutines soltas no `WebhookDispatcher` e necessidade de worker pool com `sync.WaitGroup`.
- [x] **Publicação do Documento Oficial de Recomendações e Novos Endpoints**:
  - Elaboração do ficheiro `docs/BACKEND_ARCHITECTURE_RECOMMENDATIONS.md` com cabeçalho oficial do Grupo FixIT, Limitada.
  - Especificação detalhada dos novos módulos FinTech:
    1. Reembolso SDK (`POST /api/v1/sdk/vouchers/refund`) com modos `NEW_VOUCHER`, `REVERT_ORIGINAL` e `CREDIT_CUSTOMER_WALLET`.
    2. Emissão em Lote / Batch Minting (`POST /api/v1/sdk/vouchers/batch-issue`) assíncrono com criptografia AES-256-GCM.
    3. Liquidação Interbancária e Clearing D+1 (`POST /api/v1/admin/settlement/run`).
    4. Two-Phase Commit com Reserva Temporária (`POST /api/v1/sdk/vouchers/hold` e `/commit`).

---

## 5. Auditoria de Segurança FinTech & Conformidade Bancária

### [2026-10-29 12:45 - 13:10] — Auditor Principal de Segurança FinTech & Conformidade Bancária
- [x] **Auditoria Completa de Segurança Criptográfica & Conformidade Bancária (Moçambique)**:
  - Análise exaustiva do modelo de dados (`Database Model.md` vs `backend/internal/database/migrations.go`): validação de tipos `BIGINT`/`int64` (centavos sem ponto flutuante), divergências estruturais e cobertura de índices em chaves estrangeiras.
  - Análise do ciclo de vida do voucher: geração com CSPRNG e Luhn no 16º dígito, `pin_hash` com HMAC-SHA256 em repouso, concorrência pessimista (`SELECT ... FOR UPDATE`), Hot-Cancel e Split com KYC obrigatório.
  - Avaliação de integridade contábil e partidas dobradas (`ledger_transactions` vs `wallets`): detecção de falha de fechamento contábil no débito da custódia central (`SYSTEM_ESCROW`) e falta de crédito das taxas de serviço em carteira de receita (`SYSTEM_REVENUE`).
  - Análise de autenticação e credenciais: identificação de risco crítico em tokens de bypass para desenvolvimento (`demo_admin_token`, `demo_agent_token`, `test_signature_bypass_for_dev`), rotação de tokens JWT/Refresh e auditoria imutável (`auth_audit_logs`).
  - Emissão e publicação do relatório oficial: `docs/FINTECH_SECURITY_AUDIT.md` com cabeçalho corporativo do Grupo FixIT, Limitada e matriz de riscos P0 a P2.

---

## 6. Resolução de Bugs Críticos, Gestão de Perfis & Fechamento Contábil FinTech

### [2026-10-29 13:45 - 14:15] — Engenheiro Principal de Sistemas FinTech & Concorrência
- [x] **Correção da Falha de Registo USSD / Check Constraint `users_role_check` (SQLSTATE 23514)**:
  - **Problema:** A constraint pré-existente no PostgreSQL não contemplava o papel `'CONSUMER'`, provocando `violates check constraint "users_role_check" (SQLSTATE 23514)` no final do fluxo de registo USSD via `gateway.go`.
  - **Resolução:** Adicionada alteração DDL idempotente em `backend/internal/database/migrations.go` para remover e recriar as constraints `users_role_check` e `wallets_owner_type_check`, incluindo formalmente `'CONSUMER'` e `'SYSTEM_REVENUE'`.
  - **Resultado:** Utilizadores cadastrados pelo USSD (`*777#`) têm suas contas e carteiras criadas com sucesso imediato.
- [x] **Correção do Fluxo de Login USSD para Números Existentes**:
  - **Problema:** Números já registados na base de dados não exibiam a tela de login por divergências de formatação telefónica (`+258` vs formato local de 9 dígitos) e ausência de PIN USSD para utilizadores criados via portal web.
  - **Resolução em `internal/ussd/gateway.go`:**
    - Criada a função `normalizeMozPhone(raw)` que normaliza qualquer variação de número moçambicano (`+258XXXXXXXXX`, `258XXXXXXXXX`, `8XXXXXXXX`, com ou sem espaços/hífens) e consulta a base de dados via `WHERE u.phone_number = ANY($1)`.
    - Implementado tratamento inteligente para utilizadores que ainda não têm `ussd_pin_hash`: no primeiro acesso discando `*777#`, o gateway convida a definir o PIN secreto de 4 dígitos em 1 passo e prossegue para o menu autenticado.
    - Utilizadores com PIN ativo recebem imediatamente a saudação personalizada e prompt de PIN: `"CON Olá, [Nome]!\nID Mae: [KeshID]\nDigite o seu PIN de 4 digitos para aceder:"`.
    - Seed automático do consumidor `Carlos Matsinhe` (`+258841234567`, PIN `1234`, saldo `450.00 MT`) e do PIN USSD para `dev` (`1234`).
- [x] **Desenvolvimento Completo do Módulo de Perfil do Utilizador & Carteira (`web-portal/components/UserProfileSection.tsx`)**:
  - Nova aba **"8. Perfil & Carteira"** adicionada ao cabeçalho principal e rotas do portal web.
  - **Dados Cadastrais & KYC:** Exibição do ID Mãe Kesh (`KSH-...`), username, email, telefone, BI, data de nascimento e botão para edição/salvamento com feedback em tempo real.
  - **Carteira Digital Kesh:** Exibição do saldo em Meticais (`XX.XX MT`) e em centavos atómicos (`int64`), ID da carteira e tipo de titularidade.
  - **Segurança & PIN USSD:** Gestão do PIN USSD de 4 dígitos (com mascaramento e validação numérica), formulário de alteração de senha web com verificação de força, toggle de 2FA/MFA e status de proteção contra ataques de força bruta.
  - **Dev Persona Switcher:** Alternador rápido com 1 clique entre `SUPER_ADMIN (dev)`, `MERCHANT_ADMIN (Elephant Bet)`, `AGENT_POS (Maxixe)` e `CONSUMER (Carlos Matsinhe)`, agilizando os testes de aceitação no ambiente de desenvolvimento local.
- [x] **Fechamento Contábil em Partidas Dobradas (`backend/internal/voucher/service.go`)**:
  - Atendimento à recomendação **ACC-01** da Auditoria FinTech:
  - No método `RedeemVoucher`, a carteira de custódia central (`SYSTEM_ESCROW`) é formalmente debitada pelo valor de face do voucher (`AmountCents`) via `SELECT ... FOR UPDATE`.
  - A carteira do comerciante é creditada pelo valor líquido (`NetCreditedCents`).
  - A carteira de receita operacional da FixIT (`SYSTEM_REVENUE`) é creditada com o montante das taxas de serviço (`FeeCents`).
  - Balanço contábil rigoroso: $\Delta \text{Escrow} = \Delta \text{Merchant} + \Delta \text{Revenue}$.
- [x] **Eliminação de Corrida de Concorrência em Checkout Sessions (`backend/internal/voucher/checkout.go`)**:
  - Substituição do `SELECT ... FOR UPDATE` fora de transação por transição de estado atómica `UPDATE checkout_sessions SET status = 'PROCESSING' WHERE session_token = $1 AND status = 'PENDING' AND expires_at > NOW() RETURNING ...`.
  - Reversão segura para `PENDING` caso o resgate falhe por saldo insuficiente ou PIN inválido, garantindo consistência contra requisições concorrentes simultâneas.
- [x] **Calibração de Timeouts FinTech (`backend/cmd/server/main.go`)**:
  - Middleware de timeout do Chi calibrado para `20s`.
  - Servidor HTTP configurado com `WriteTimeout: 30s` e `IdleTimeout: 120s`, prevenindo quebras de socket TCP e permitindo respostas HTTP 504 limpas.




---

## 7. Aprimoramento da Experiência do Utilizador, POS Online e Antifraude

### [2026-10-29 16:30 - 17:00] — Agente Arquiteto Principal & Engenheiro FinTech
- [x] **Exibição do Saldo Anterior e Detalhes no Split/Troco**:
  - Tanto no backend (`backend/internal/voucher/service.go`) quanto no simulador de split independente (`web-portal/components/IndependentSplitSection.tsx`) e USSD (`backend/internal/ussd/gateway.go`), agora é exibido com clareza o histórico do saldo:
    - Saldo Anterior do KeshPin (ex: 100.00 MT)
    - Valor Consumido pelo serviço (ex: 50.00 MT)
    - Novo KeshPin gerado e enviado por SMS com o saldo de troco remanescente (ex: 50.00 MT)
    - Mensagem padronizada: *"Usaste 50.00 MT e o teu novo KeshPin é de 50.00 MT"*.
  - Mensagens de erro amigáveis para estados de voucher:
    - Voucher `SPLIT`: *"Este KeshPin já foi utilizado para troco anteriormente e um novo PIN foi gerado. Por favor, utilize o novo KeshPin gerado."*
    - Voucher `REDEEMED`: *"Este KeshPin já foi totalmente resgatado e possui saldo zero (0.00 MT)."*
    - Voucher `CANCELLED`: *"Este KeshPin foi cancelado ou bloqueado para sua segurança."*
- [x] **Dev Persona Switcher na Tela de Login (`web-portal/components/AuthLoginScreen.tsx`)**:
  - O alternador rápido de personas foi movido para o topo da tela de login, permitindo alternar e iniciar sessão com 1 clique diretamente entre os 4 perfis do sistema:
    1. `SUPER_ADMIN` (`dev` - Grupo FixIT)
    2. `MERCHANT_ADMIN` (`dev@elephantbet.co.mz` - Casa de Apostas)
    3. `AGENT_POS` (`agente.maxixe@keshvoucher.co.mz` - Banca Maxixe)
    4. `CONSUMER` (`Carlos Matsinhe / +258841234567` - Consumidor Kesh)
  - Endpoint `POST /api/v1/auth/switch-persona` exposto publicamente no backend sem necessidade de token prévio para testes de desenvolvimento.
- [x] **Ativação Web de Contas USSD (*777#) (`web-portal/components/AuthLoginScreen.tsx` & Backend)**:
  - Criada aba dedicada **"Ativar USSD Web"** na tela de login.
  - Permite que utilizadores que criaram a sua conta via USSD (*777#) usando apenas telemóvel, Código Mãe e PIN de 4 dígitos ativem o acesso ao portal web:
    - Introduzem o Telefone ou Código Mãe (`KSH-CUST-...`).
    - Validam o PIN USSD de 4 dígitos (verificado via SHA-256 no banco).
    - Definem a sua nova palavra-passe web (mínimo 8 caracteres, hash Bcrypt).
    - Endpoint `POST /api/v1/auth/ussd-activate` emite a sessão JWT e loga o utilizador instantaneamente.
- [x] **Simulador USSD com Teclado Alfanumérico Real e Opção 0 (Voltar)**:
  - Adicionadas letras tradicionais aos botões numéricos (`1 .,`, `2 abc`, `3 def`, `4 ghi`, `5 jkl`, `6 mno`, `7 pqrs`, `8 tuv`, `9 wxyz`, `* +`, `0 ␣`, `# ⇧`).
  - Implementada a navegação hierárquica com `0. Voltar` em todos os sub-menus sem derrubar a chamada USSD.
  - Reestruturada a opção **`6. Minha Karteira`**:
    - `1. Verificar KeshPin`: Validação real de Luhn + busca por `pin_hash` na base de dados, informando se o PIN está Ativo, Saldo Inicial e Saldo Atual remanescente em MT.
    - `2. Meu Saldo`: Consulta ao saldo real da carteira do utilizador e Código Mãe.
    - `3. Recarregar Carteira com KeshPin`: Resgate e depósito direto do saldo de um KeshPin para a carteira digital.
- [x] **Terminal POS com Recarga Direta na Carteira (`web-portal/components/AgentPOSTerminal.tsx` & Backend)**:
  - Adicionado o modo **"2. Recarga Direta"** no Terminal POS do Agente.
  - Permite aos agentes debitar o seu float e creditar instantaneamente a carteira digital de clientes pelo Código Mãe ou Telefone.
  - Endpoint `POST /api/v1/pos/direct-topup` implementado com bloqueio pessimista `SELECT ... FOR UPDATE` no agente e cliente, emitindo lançamento no livro-razão `AGENT_DIRECT_RECHARGE`.
  - Geração de talão térmico específico de Comprovativo de Recarga Direta.
- [x] **Navegação Filtrada por Perfil de Acesso (`web-portal/components/Header.tsx`)**:
  - `SUPER_ADMIN`: Acesso total às 8 abas (`Backoffice`, `Dev Portal`, `POS`, `Split`, `VAS`, `Arcade`, `USSD`, `Perfil`).
  - `MERCHANT_ADMIN`: Acesso a `Dev Portal`, `Split & Troco`, `USSD (*777#)` e `Perfil & Carteira`.
  - `AGENT_POS`: Acesso a `Terminal POS`, `Split & Troco`, `Recargas VAS`, `USSD (*777#)` e `Perfil & Carteira`.
  - `CONSUMER`: Acesso a `Split & Troco`, `Recargas VAS`, `Kesh Arcade`, `USSD (*777#)` e `Perfil & Carteira`.
- [x] **Padronização Monetária para 'MT'**:
  - Substituição de todas as menções de `MZN` por `MT` na interface do utilizador em todos os componentes frontend (`Header`, `AgentPOSTerminal`, `IndependentSplitSection`, `UserProfileSection`, `USSDSimulator`, `AuthLoginScreen`).
- [x] **Regra Antifraude KYC no Perfil (`web-portal/components/UserProfileSection.tsx` & Backend)**:
  - Nome Completo e Documento de Identificação (BI/NUIT) são estritamente de leitura apenas para utilizadores comuns (`CONSUMER`, `AGENT_POS`, `MERCHANT_ADMIN`).
  - Apenas o `SUPER_ADMIN` possui autorização para alterar estes campos cadastrais, prevenindo fraudes de usurpação de identidade e lavagem de capitais.


---

## 8. Modernização do Layout FinTech & Orquestração Multi-Agente Front-end

### [2026-10-29 18:30 - 19:15] — Orquestrador de Engenharia Front-end & 3 Especialistas Técnicos
**Objetivo:** Replicar fielmente o design system e a experiência visual do template localizado em `template/react_user_app`, integrando-o ao portal web oficial do **KeshVoucher** (`web-portal/`) sem quebrar quaisquer rotas, hooks, autenticação persistente, integridade de sessões ou regras de negócio existentes.

#### 1. Atuação do Agente 1 (UI Extractor & React Specialist):
- [x] **Mapeamento do Design System do Template (`template/react_user_app`)**:
  - Extração dos tokens de cores e variáveis CSS: `--user-primary-color: #7445ff`, `--text-color: #2d2d2d`, `--paragraph-color: rgba(45,45,45,0.6)`, `--border-color: rgba(45,45,45,0.1)`, `--bg-one: #f5f7f9`.
  - Extração do gradiente de identidade do cartão: `.user-card-gradient { background: linear-gradient(90deg, #7445ff 42.69%, #462999 100%); }`.
  - Extração e adaptação das badges de status e botões de ação para compatibilidade com Tailwind CSS v3 e classes utilitárias no ambiente do projeto.
- [x] **Modularização dos Componentes de Apresentação Puros (`web-portal/components/layout/`)**:
  - `web-portal/components/layout/DashboardSidebar.tsx`: Barra lateral com largura de 288px, cabeçalho de marca com logotipo KeshVoucher, navegação agrupada em seções semânticas (*Plataforma & Finanças*, *Serviços & Entretenimento*, *Conta & Segurança*), botões de estado ativo com indicador e badges, e rodapé de perfil rápido com encerramento de sessão.
  - `web-portal/components/layout/DashboardHeader.tsx`: Cabeçalho superior moderno (80px) com desfoque de fundo (`backdrop-blur-md`), títulos dinâmicos por aba, pill de saldo em tempo real (`XX.XX MT`), atalho para o Centro de Auditoria & Segurança e menu de perfil.
  - `web-portal/components/layout/UserCard.tsx`: Banner executivo com gradiente de alta fidelidade, saudação contextual, Código Mãe (`KSH-CUST-...`) com botão de cópia instantânea para a área de transferência, exibição de saldo e 4 atalhos rápidos (*Split/Troco*, *Recargas VAS*, *Terminal POS / Kesh Arcade*, *Minha Carteira*).
  - `web-portal/components/layout/UserDropdown.tsx`: Menu suspenso acessível a partir do avatar com fechamento ao clicar fora (*click-outside*), resumo cadastral, badge de papel (*role*) e rotas de segurança.
  - `web-portal/components/layout/DashboardLayout.tsx`: Envoltório principal responsável pela estrutura responsiva, suporte a drawer mobile com *backdrop blur* e área de conteúdo principal.

#### 2. Atuação do Agente 2 (Next.js & Routing Specialist):
- [x] **Preservação da Estrutura App Router & Compatibilidade de Ambiente**:
  - Garantida a estrita separação de componentes com a diretiva `'use client'` em componentes interativos e preservação de metadados no `app/layout.tsx`.
  - Configurado o arquivo `web-portal/tailwind.config.js` estendendo a paleta de cores (`user-primary`, `user-text`, `user-bg-one`, `user-border`, etc.) para suporte nativo às classes do template.
  - Atualizado `web-portal/app/globals.css` com o gradiente `.user-card-gradient`, estilização de scrollbars e cores base fintech.
  - Reformulado o ficheiro raiz `web-portal/app/page.tsx` para renderizar o layout moderno `DashboardLayout` e o `UserCard`, preservando a alternância suave e sem recarga entre todos os 8 módulos de negócio:
    1. `BackofficeFixIT`
    2. `DeveloperPortal`
    3. `AgentPOSTerminal`
    4. `IndependentSplitSection`
    5. `VASServices`
    6. `KeshArcade`
    7. `USSDSimulator`
    8. `UserProfileSection`
  - Proteção contra acessos não autorizados: o ecrã de login `AuthLoginScreen` permanece ativo e seguro quando o utilizador não possui sessão.

#### 3. Atuação do Agente 3 (TypeScript & Integration Specialist):
- [x] **Conexão de Estado, Hooks e Chamadas de API**:
  - Integração sem perdas com `AuthContext.tsx` (`user`, `balanceCents`, `logout`, `token`, `refreshProfile`).
  - Associação das permissões de papel (`SUPER_ADMIN`, `MERCHANT_ADMIN`, `AGENT_POS`, `CONSUMER`) diretamente aos itens visíveis da nova barra lateral.
  - Integração do modal de auditoria de segurança (`SecurityAuditModal.tsx`) acessível diretamente pelo novo cabeçalho e pelo dropdown de perfil.
  - Verificação rigorosa de padronização monetária: confirmação de zero menções a `MZN` nos componentes frontend, utilizando exclusivamente `MT` como exigido pela diretriz de interface.
- [x] **Validação Estrita de Tipagem TypeScript (`tsc`)**:
  - Definição de interfaces completas (`DashboardLayoutProps`, `DashboardSidebarProps`, `DashboardHeaderProps`, `UserCardProps`, `UserDropdownProps`).
  - Execução de checagem com o compilador TypeScript:
    ```
    node node_modules/typescript/bin/tsc --noEmit
    => TSC_SUCCESS (0 erros encontrados)
    ```
- [x] **Conformidade Legal & Licenciamento**:
  - Todos os ficheiros criados e atualizados contêm rigorosamente no topo o cabeçalho oficial de copyright do Grupo FixIT, Limitada.


---

## 9. Curadoria de Skills, Auditoria Multi-Agente P0/P1 & Cash-In / Top-Up Completo

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (FinTech, Vouchers, Full-Stack Security)
- [x] **Curadoria e Organização da Pasta `skills/`**:
  - Extraídos **22 skills únicos** de `skills/claude-skills-main` para `skills/`.
  - Mantidos **80 skills** alinhados com FinTech, pagamentos, ledger, Go, PostgreSQL, Redis, segurança, Next.js/TS e QA.
  - Removidos **3.762** itens/pastas irrelevantes (incluindo `skills/claude-skills-main`).
- [x] **Auditoria Técnica Completa por 3 Agentes Read-Only**:
  - Relatórios consolidados de: `FinTech Payments Auditor`, `Voucher Systems Auditor` e `Full-Stack Security Architect`.
- [x] **Blindagem P0 de Segurança & Auth (`backend/internal/auth/`, `config/`, `main.go`)**:
  - Removidos backdoors estáticos `demo_agent_token`, `demo_admin_token`, `test_signature_bypass_for_dev` e fallback de assinatura para `voucherSecretKey`.
  - `PartnerSDKAuthMiddleware` com `http.MaxBytesReader` (1 MB) e timeout no update assíncrono de `last_used_at`.
  - `UserAuthMiddleware` valida `revoked_at IS NULL` e `expires_at` em `user_sessions`.
  - Whitelist estrita de papéis em `RegisterUser` (previne escalação de privilégio para `SUPER_ADMIN`).
  - `ChangePassword` exige `oldPassword` obrigatório quando o utilizador já possui senha.
  - `switch-persona` restrito a `SERVER_ENV=development`; seeds de demonstração desativados em produção; fail-fast para segredos default em produção (`config.go`).
  - RBAC adicionado com `RequireRole` em `/admin/*`, `PUT /fees/{provider}`, `POST /vouchers/cancel` e `POST /vouchers/{serial}/freeze|unfreeze`.
  - CORS restrito a `cfg.AllowedOrigins`, `ReadHeaderTimeout: 5s`, helper `writeJSONError` e middleware `RateLimit` via Redis.
- [x] **Integridade do Livro-Razão (Partidas Dobradas) & Idempotência (`backend/internal/voucher/`, `depositcode/`, `fees/`)**:
  - `fees.go` refatorado para **basis points inteiros (`int64`)** com arredondamento *half-up* (zero `float64`). Adicionados testes unitários em `backend/internal/fees/fees_test.go`.
  - `IssueVoucher`: credita `SYSTEM_ESCROW`, valida `VoucherType`, limita `ExpiresInDays` (máx. 3650) e usa lock atómico Redis `SET NX EX`.
  - `RedeemVoucher`: removeu `GREATEST(..., 0)`, regista linha própria `FEE_REVENUE` para `SYSTEM_REVENUE`, preserva `issued_by_wallet_id` e `expires_at` no voucher de troco, checa todos os erros SQL e retorna mensagens amigáveis para todos os estados (`SPLIT`, `REDEEMED`, `CANCELLED`, `FROZEN`, `EXPIRED`).
  - `CancelVoucher`: debita `SYSTEM_ESCROW`, credita emissora e checa todos os erros SQL.
  - `SplitVoucherIndependent` & `DepositVoucherToWallet`: verificam `FROZEN`, fazem commit de `EXPIRED`, herdam `expires_at` no split e checam erros de ledger.
  - `TransferWalletFunds` (TxovaKesh SMS PIN): credita `SYSTEM_ESCROW` e elimina auto-transferência no ledger.
  - `FulfillDepositCode`: faz commit de `EXPIRED`, persiste `credential_id`, credita `SYSTEM_ESCROW` e evita webhook com UUID inválido `"system_partner"`.
  - `checkout.go`: persiste `redeemed_voucher_id` e `change_voucher_id` na conclusão da sessão.
  - Novos métodos: `FreezeVoucher`, `ExpireStaleRecords` + worker periódico de expiração (5 min) no `main.go`.
- [x] **Fluxo Completo de Cash-In / Top-Up, Reconciliação & Extrato (`backend/internal/topup/service.go`, `migrations.go`, `web-portal/`)**:
  - Novas tabelas em `migrations.go`: `topup_orders` e `settlement_batches`, além de constraints `CHECK` adicionais e índices de performance/expiração.
  - Novos endpoints autenticados:
    - `POST /api/v1/wallet/topup/voucher` (KeshPin → Carteira)
    - `POST /api/v1/wallet/topup/initiate` (M-Pesa/e-Mola/mKesh/SIMOrede com `X-Idempotency-Key`)
    - `POST /api/v1/wallet/topup/{id}/confirm` (confirmação atómica e idempotente em partidas dobradas)
    - `GET /api/v1/wallet/topups` e `GET /api/v1/wallet/transactions` (histórico e extrato do utilizador)
    - `GET /api/v1/admin/reconciliation` (balanço `SYSTEM_ESCROW` vs vouchers ativos vs `SYSTEM_REVENUE`)
    - `POST /api/v1/admin/agents/float-topup` (`AGENT_FLOAT_TOPUP`)
  - Novo componente UI [`WalletCashInSection.tsx`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/web-portal/components/WalletCashInSection.tsx) + helper [`lib/api.ts`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/web-portal/lib/api.ts) (`NEXT_PUBLIC_API_URL`) integrado na barra lateral e no `app/page.tsx`.
- [x] **Alinhamento da SDK Oficial (`sdk-js/src/`)**:
  - `server.ts`: assinatura HMAC-SHA256 corrigida para usar `new URL(url).pathname` (`/api/v1/sdk/...`).
  - `widget.ts`: removido bypass `test_signature_bypass_for_dev` e chave demo hardcoded; agora consome `/checkout/pay` com `sessionToken`.


---

## 10. Sprint A & Sprint B Simultâneos (3 Agentes) — Hardening P0, Merge, Refund, Void/Reprint & Settlement D+1

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (Execução Paralela com Propriedade Exclusiva de Ficheiros)
- [x] **Benchmark de Mercado de Vouchers**:
  - Estudo comparativo de **1Voucher (Flash)**, **OTT Voucher**, **Blu Voucher**, **Kazang/EasyLoad**, **Paysafecard**, **Neosurf** e **Flexepin** adaptado ao mercado moçambicano.
- [x] **Agent 1 — Backend Security & Voucher Lifecycle (`auth/service.go`, `voucher/merge_refund.go`, `ussd/gateway.go`, `webhooks/dispatcher.go`)**:
  - `auth.VerifyUSSDPin`: migração de `ussd_pin_hash` para **bcrypt** com fallback legado SHA-256 em tempo constante e migração transparente ao ativar conta USSD.
  - `voucher/merge_refund.go`: implementados `MergeVouchers` (2–10 PINs com Luhn, ordenação e herança de `expires_at`), `RefundVoucher` (`NEW_VOUCHER` | `CREDIT_CUSTOMER_WALLET`, proteção contra over-refund), `VoidAgentVoucher` (janela de 30 min para erro de emissão no POS) e `ReprintAgentVoucher` (reimpressão auditada sem gerar novo PIN).
  - `ussd/gateway.go`: opções `3` (Mobile Money B2C) e `4` (Credelec EDM) agora executam resgate atómico real via `voucherService.RedeemVoucher` (eliminando stubs).
  - `webhooks/dispatcher.go`: adicionado `sync.WaitGroup` (`Wait()`) para graceful shutdown e `StartRetryWorker(ctx)` (polling a cada 30s, promoção a `DEAD_LETTER` após 6 tentativas).
- [x] **Agent 2 — Backend API, RBAC & Settlement (`topup/settlement.go`, `cmd/server/main.go`)**:
  - `topup/settlement.go`: implementados `RunDailySettlement` (agregação diária idempotente em `settlement_batches`) e `ListSettlementBatches`.
  - `RateLimit` ativado via Redis em `/auth/login`, `/auth/ussd-activate`, `/vouchers/redeem`, `/checkout/pay` e `/vouchers/split-independent`.
  - RBAC aplicado em `PUT /arcade/prizes`, `/pos/*`, `/deposit-codes/fulfill`; resgate real do KeshPin ligado em `POST /api/v1/vas/bundles/purchase`.
  - Novas rotas: `POST /api/v1/vouchers/merge`, `POST /api/v1/sdk/vouchers/refund`, `POST /api/v1/pos/void`, `GET /api/v1/pos/reprint/{serial}`, `POST /api/v1/admin/settlement/run` e `GET /api/v1/admin/settlements`.
  - `webhookDisp.StartRetryWorker(ctx)` no arranque e `webhookDisp.Wait()` no graceful shutdown.
- [x] **Agent 3 — Frontend API Standardization & Merge UI (`web-portal/`)**:
  - Migradas **40 URLs hardcoded (`http://localhost:8080`)** em 11 componentes para `API_BASE_URL` (`lib/api.ts`), e removidos 2 `test_signature_bypass_for_dev` em `BettingSimulator.tsx` (0 restantes).
  - Adicionada aba **"Combinar (Merge) Vários KeshPins"** em `WalletCashInSection.tsx` (2–5 PINs, destino Carteira ou Novo KeshPin, `X-Idempotency-Key`, valores em `MT`).
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.
- [x] **Alinhamento de Constraint SQL**:
  - Adicionados `'VOUCHER_MERGE'` e `'VOUCHER_MERGE_TO_WALLET'` em `ledger_transactions_tx_type_check` em `migrations.go` e `Database Model.md`.


---

## 11. Histórico com Finalidade, Pagamento Minimalista em Loja (QR/Token) & Recargas por Revendedor

### [2026-12-23] — Orquestrador Principal
- [x] **Finalidade do Uso no Histórico (`ledger_transactions.purpose`)**:
  - Coluna `purpose TEXT DEFAULT ''` adicionada em `migrations.go`.
  - `topup.ListWalletTransactions` agora retorna `purpose` (fallback para `external_reference`/`tx_type`).
  - `WalletCashInSection.tsx` exibe a finalidade em destaque no **Extrato da Carteira (Livro-Razão)**.
- [x] **Tela Minimalista de Pagamento em Loja (QR / Token de 6 Dígitos)**:
  - Tabela `payment_tokens` criada em `migrations.go` + serviço [`topup/storepay.go`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/topup/storepay.go).
  - Novos endpoints: `POST /api/v1/store-pay/create` (suporta `WALLET` e `VOUCHER` com Split/Troco automático), `GET /api/v1/store-pay/{code}` (polling ao vivo), `POST /api/v1/store-pay/consume` e `GET /api/v1/store-pay/recent` (`MERCHANT_ADMIN`, `AGENT_POS`, `SUPER_ADMIN`).
  - Novo componente [`StorePaymentSection.tsx`](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/web-portal/components/StorePaymentSection.tsx) com QR Code SVG inline (zero dependências externas), token de 6 dígitos, estado ao vivo (`Aguardando loja` → `PAGO`), troco gerado quando aplicável e **banner verde *"Saldo Adicionado!"*** na tela do comerciante/loja.
- [x] **Recarga Direta por Revendedores Autorizados (`POST /api/v1/merchant/topup`)**:
  - `MerchantDirectTopup` permite a `MERCHANT_ADMIN`, `AGENT_POS` e `SUPER_ADMIN` recarregar contas de **Clientes (`CONSUMER`)**, **Outros Agentes (`AGENT`)** e **Lojas/Comerciantes (`MERCHANT`)** com `X-Idempotency-Key`, finalidade registada e `tx_type = 'MERCHANT_TOPUP_PARTNER'`.
  - Nova aba **`Pagar / Loja (QR)`** integrada na barra lateral, cabeçalho e `app/page.tsx`.


---

## 12. Melhorias de Resiliência, Arquitetura & Diferenciais Competitivos (Pós-MVP)

### [2026-12-23] — Orquestrador Principal + 2 Agentes Especialistas (Execução Paralela)
- [x] **Endurecimento SQL & Novas Tabelas (`backend/internal/database/migrations.go`)**:
  - Foreign keys `api_credentials(wallet_id)`, `webhook_deliveries(credential_id)` e `checkout_sessions(credential_id)` migradas de `ON DELETE CASCADE` para `ON DELETE RESTRICT` via bloco idempotente.
  - Novas colunas: `vouchers.locked_merchant_wallet_id`, `vouchers.allowed_category`, `vouchers.batch_id`, `wallets.parent_wallet_id` e `wallets.commission_bps`.
  - Novas tabelas: `voucher_holds` (Two-Phase Commit 2PC) e `voucher_batches` (Batch Minting AES-256-GCM).
  - Adicionados `'SUBAGENT_FLOAT_TRANSFER'` e `'BATCH_VOUCHER_ISSUE'` em `ledger_transactions_tx_type_check`.
- [x] **Motor Enterprise de Vouchers (`backend/internal/voucher/enterprise.go`)**:
  - **Auto-Lock (3 tentativas falhadas):** `RecordFailedPinAttempt` / `IsPinAttemptLocked` via Redis (bloqueio de 15 min, padrão Paysafecard).
  - **Two-Phase Commit (2PC):** `HoldVoucher`, `CommitHold` e `ReleaseHold` com `FOR UPDATE NOWAIT` e suporte a Split/Troco.
  - **Batch Minting:** `BatchIssueVouchers` (até 500 por pedido síncrono, CSV encriptado em **AES-256-GCM**) e `GetBatchStatus`.
  - **Vouchers Merchant-Locked / Category-Locked:** `IssueMerchantLockedVoucher` (ideal para ONGs, campanhas e vale-alimentação).
  - **Hierarquia Master-Agente → Sub-Agente:** `TransferSubAgentFloat` com ordenação determinística de UUIDs, `FOR UPDATE NOWAIT` e comissão inteira em basis points (`int64`).
  - **Alertas de Expiração:** `GetExpiringVouchersForAlert` (vouchers `ACTIVE` a expirar em `daysAhead` dias).
- [x] **DLQ Replay Console (`backend/internal/webhooks/dispatcher.go`)**:
  - `ListDeadLetterWebhooks` e `ReplayDeadLetterWebhook` (reset de estado para reprocessamento automático pelo retry worker).
- [x] **Rotas API & Painel `Operações Pro` (`cmd/server/main.go`, `web-portal/components/EnterpriseOpsSection.tsx`)**:
  - Rotas SDK 2PC (`/sdk/vouchers/hold`, `/commit`, `/release`), Batch Minting (`/sdk/vouchers/batch-issue`, `/sdk/vouchers/batches/{id}`, `/admin/batches/issue`), DLQ Replay (`/admin/webhooks/dlq`, `/admin/webhooks/{id}/replay`), Alertas (`/admin/vouchers/expiring`), Sub-Agentes (`/agent/sub-agents/float-transfer`) e Merchant-Locked (`/vouchers/issue-locked`).
  - Nova aba **`Operações Pro`** (`EnterpriseOpsSection.tsx`) com DLQ Replay, Batch Minting, Sub-Agentes Float, Vouchers Merchant-Locked, partilha via **WhatsApp (`https://wa.me/...`)** e lista de vouchers a expirar.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 13. Conformidade AML/KYC por Tier, Cobertura de Testes & Redesign Completo da UI KeshVoucher

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (Execução Paralela)
- [x] **Módulo AML/KYC Tiers (`backend/internal/compliance/limits.go`)**:
  - `TIER_0` (Anónimo / Cash-to-Voucher: 2.500 MT/tx, 5.000 MT/dia, 15.000 MT/mês), `TIER_1` (Telefone + PIN USSD: 10.000 MT/tx, 25.000 MT/dia, 100.000 MT/mês) e `TIER_2` (BI/NUIT / Agente / Merchant: 100.000 MT/tx, 500.000 MT/dia, 2.000.000 MT/mês).
  - `ResolveUserTier`, `ValidateTxAmount` (com proteção contra overflow inteiro) e constante `AntiPhishingNotice`.
  - Novo endpoint público `GET /api/v1/compliance/tiers` e `/health` atualizado para `2.0.0-production-ready`.
- [x] **Expansão da Cobertura de Testes Unitários Go**:
  - `backend/internal/compliance/limits_test.go` — PASS.
  - `backend/internal/auth/service_test.go` (`VerifyUSSDPin` bcrypt + SHA-256 legado + casos inválidos) — PASS.
  - `backend/internal/voucher/enterprise_test.go` (Luhn, HMAC-SHA256 e roundtrip AES-256-GCM) — PASS.
- [x] **Redesign Visual Completo do `web-portal/` (Identidade Oficial KeshVoucher)**:
  - Nova paleta **Deep Emerald (`#059669`) / Forest (`#064e3b`) / Amber Gold (`#f59e0b`) / Slate-950** em `globals.css` (`.kesh-card-gradient`, `.kesh-voucher-ticket`, `.kesh-surface`).
  - `DashboardSidebar.tsx` (`w-[272px]`, 4 secções claras: *Carteira & Pagamentos*, *Serviços & Comunidade*, *Operações & Rede*, *Conta*).
  - `DashboardHeader.tsx` (`h-[72px]`, saldo ao vivo em `MT`, botão de Segurança com escudo âmbar).
  - `UserCard.tsx` (Cartão Digital Executivo KeshVoucher com saldo, Código Mãe e 4 atalhos rápidos).
  - `UserDropdown.tsx` e `DashboardLayout.tsx` (alinhamento total da paleta + aviso anti-phishing no rodapé).
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 14. Arquitetura dos 8 Pilares — Breakage, Status Checker, Gift Vouchers, Cash-Out, Payment Links, IVA 16% & Maker-Checker

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (Execução Paralela)
- [x] **Base de Dados (`backend/internal/database/migrations.go`)**:
  - Adicionados `'BREAKAGE_REVENUE'`, `'WALLET_CASHOUT'` e `'SUPPLIER_PAYMENT'` em `ledger_transactions_tx_type_check`.
  - Novas tabelas: `payment_links` e `maker_checker_requests` (+ índices dedicados).
- [x] **Fiscalidade IVA Moçambique 16% (`backend/internal/compliance/tax.go`, `tax_test.go`)**:
  - `MozambiqueVATBps = 1600` e `CalculateVATInclusive(grossFeeCents)` em aritmética inteira exata (`baseCents + vatCents == grossFeeCents`) com testes PASS.
- [x] **Status Checker, Gift Vouchers & Breakage (`backend/internal/voucher/pillars.go`)**:
  - `CheckVoucherStatus`: verificação pública com Luhn e auto-lock Redis **sem consumir o PIN**.
  - `IssueGiftVoucher`: emissão `GIFT_CARD` com mensagem personalizada e link `https://wa.me/...` contendo aviso anti-phishing.
  - `RecognizeBreakage`: apuramento contabilístico atómico de vouchers `EXPIRED` com saldo > 0 para `SYSTEM_REVENUE` (`BREAKAGE_REVENUE`).
- [x] **Cash-Out, Payment Links & Maker-Checker 4-Olhos (`backend/internal/topup/pillars.go`, `cmd/server/main.go`)**:
  - `WalletCashOut` (taxa B2C inteira + IVA 16% incluído + `WALLET_CASHOUT` & `FEE_REVENUE`).
  - `CreatePaymentLink`, `GetPaymentLink`, `PayPaymentLink` (locks ordenados, `FOR UPDATE NOWAIT`).
  - `CreateMakerCheckerRequest`, `ListMakerCheckerRequests`, `DecideMakerCheckerRequest` (dupla aprovação estrita `checkerUserID != makerUserID`).
  - 10 novas rotas ligadas em `main.go` com RBAC e `RateLimit` agressivo (10 req/min) em `/vouchers/check-status`.
- [x] **Hub 8 Pilares UI (`web-portal/components/PillarsHubSection.tsx`)**:
  - Nova aba **`Hub 8 Pilares`** com 5 módulos: *Verificar KeshPin*, *Gift Voucher*, *Levantar (Cash-Out)*, *Payment Links* e *Breakage & Maker-Checker*.
  - `go build ./cmd/server/...` e `tsc --noEmit` passaram com **0 erros**.


---

## 15. KeshPay Estilo Cash App — Numpad, Código Loja/Vendedor, Aproximação Radar & Cartão Meu QR (Vendedores Informais)

### [2026-12-23] — Orquestrador Principal
- [x] **Backend (`backend/internal/topup/storepay.go`, `cmd/server/main.go`)**:
  - `GET /api/v1/store-pay/lookup/{code}` — resolve Código Kesh / username / telefone (estilo `$cashtag`) devolvendo nome verificado, papel e telefone mascarado antes da confirmação.
  - `POST /api/v1/store-pay/pay-code` — pagamento direto por código da Loja, Agente ou Vendedor Informal/Pessoal com `X-Idempotency-Key` e partidas dobradas.
- [x] **Frontend & Animações (`web-portal/app/globals.css`, `components/StorePaymentSection.tsx`)**:
  - Animações CSS leves: `kesh-radar-pulse` (aproximação/NFC), `kesh-pop-in` (recibos/badges) e `kesh-float` (QR Code).
  - **Numpad estilo Cash App** com visor grande em `MT`, atalhos `+50 / +100 / +200 / +500 / +1000` e campo de finalidade.
  - **3 formas de pagar:** `Código Loja` (com pré-verificação), `QR / Token 6D` (Carteira ou KeshPin com Split/troco) e `Aproximar` (radar animado com deteção de Web NFC).
  - **Aba `Meu QR (Receber)`:** cartão pronto para vendedores informais, bancas, chapas e recebimentos pessoais com QR Code SVG, cópia de código e partilha via **WhatsApp**.
  - Mantidos intactos `Validar Token` (`Saldo Adicionado!`) e `Recarregar` (`Clientes / Agentes / Lojas`).


---

## 16. Cartão Virtual Exclusivo KeshVoucher & Aprovação In-App (Estilo Capitec)

### [2026-12-23] — Orquestrador Principal
- [x] **Base de Dados (`backend/internal/database/migrations.go`)**:
  - Tabelas `virtual_cards` (prefixo exclusivo `5077` com Luhn, `barcode_value` `KVC-...`, `nfc_tag`, `status` `ACTIVE`/`FROZEN`/`BLOCKED`) e `card_payment_requests` (expira em 5 min, `PENDING`/`APPROVED`/`DECLINED`/`EXPIRED`).
  - Adicionado `'CARD_PAYMENT_APPROVED'` em `ledger_transactions_tx_type_check`.
- [x] **Backend (`backend/internal/topup/virtual_card.go`, `cmd/server/main.go`)**:
  - `GET /api/v1/card/me` (cria automaticamente o cartão virtual na 1ª consulta).
  - `POST /api/v1/card/toggle-freeze` (congelar/descongelar em 1 toque).
  - `POST /api/v1/card/request-payment` (`AGENT_POS`, `MERCHANT_ADMIN`, `SUPER_ADMIN` — aceita número do cartão, código de barras `KVC-...` ou tag NFC).
  - `GET /api/v1/card/approvals/pending` & `POST /api/v1/card/approvals/{id}/decide` (aprovação/recusa estilo Capitec com locks ordenados `FOR UPDATE NOWAIT` e partidas dobradas).
  - `GET /api/v1/card/requests/merchant` (monitorização em tempo real na loja).
- [x] **Frontend (`web-portal/components/VirtualCardSection.tsx`)**:
  - Cartão metálico **Kesh Card** (Emerald/Gold/Slate), **Código de Barras SVG**, cópia rápida, botão **Congelar Cartão**, **banner urgente de aprovação in-app (estilo Capitec)** com polling a cada 3s, e painel **Cobrar por Cartão** para Agentes/Lojas.
  - Nova aba **`Cartão Virtual`** adicionada na barra lateral, cabeçalho e `app/page.tsx`.


---

## 17. Cartões Virtuais por Tipo de Conta, Contas Verificadas, Notificações em Tempo Real & Histórico Rastreável (Fingerprint)

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (Execução Paralela)
- [x] **Base de Dados & Serviços (`backend/internal/database/migrations.go`, `topup/ecosystem.go`)**:
  - Colunas adicionadas: `users.account_type` (`PERSONAL`/`PRO`/`BUSINESS`/`VERIFIED_BUSINESS`/`AGENT`/`ENTERPRISE`), `users.verification_badge` (`NONE`/`IDENTITY_VERIFIED`/`PRO_VERIFIED`/`BUSINESS_VERIFIED`), `users.verified_at`; `ledger_transactions.tx_fingerprint`, `channel`, `location_hint`.
  - Nova tabela `notifications` com índice `idx_notifications_user_created`.
  - Funções: `CreateNotification`, `ListUserNotifications`, `MarkNotificationRead`, `MarkAllNotificationsRead`, `GetAccountVerificationStatus`, `RequestAccountUpgrade`, `AdminApproveVerification` e `ListDetailedTransactions` (gera fingerprint SHA-256 determinístico `KSH-...` quando ausente em registos antigos).
- [x] **Rotas API (`backend/cmd/server/main.go`)**:
  - `/api/v1/notifications` (`GET /`, `POST /{id}/read`, `POST /read-all`)
  - `/api/v1/account` (`GET /status`, `POST /upgrade-request`)
  - `POST /api/v1/admin/verifications/{userId}/approve` (`SUPER_ADMIN`)
  - `GET /api/v1/wallet/transactions/detailed`
  - Notificação automática `CARD_APPROVAL` disparada em `POST /api/v1/card/request-payment`.
- [x] **Frontend (`web-portal/`)**:
  - **5 estilos distintos de Cartão Virtual** em `VirtualCardSection.tsx`: *Kesh Emerald* (Personal), *Kesh Pro Obsidian* (Pro), *Kesh Agente Gold* (Agente), *Kesh Business Navy* (Merchant/Business) e *Kesh Master Crown* (Admin), com **Selo de Verificado** e barra de **Upgrade de Conta / KYC**.
  - Novo `NotificationBell.tsx` montado no `DashboardHeader.tsx` (polling 8s, badge de não lidas, marcar lida / todas).
  - Novo `DetailedHistorySection.tsx` (aba **`Histórico & Rastreio`**): pesquisa, filtros (`Todas`/`Entradas`/`Saídas`), *Quando / Quem / Onde / Motivo / Canal*, **fingerprint SHA-256 copiável** e **Recibo Rastreável** partilhável no **WhatsApp**.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 18. Correção de Autenticação JWT & Remoção de Fallbacks Falsos no Terminal POS

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Correção de `AgentPOSTerminal.tsx` (`web-portal/components/AgentPOSTerminal.tsx`)**:
  - Ligado `useAuth()` (`token`, `refreshProfile`) ao Terminal POS.
  - Adicionado o cabeçalho `Authorization: Bearer <token>` e `X-Idempotency-Key` nas chamadas `POST /api/v1/pos/issue`, `POST /api/v1/pos/direct-topup` e `POST /api/v1/deposit-codes/fulfill`.
  - Removidos os blocos `catch` de simulação silenciosa que geravam `mockPin`s aleatórios sem dígito verificador de Luhn e recibos falsos de recarga direta sem persistência na base de dados; agora erros reais da API são exibidos ao operador e o saldo é atualizado via `refreshProfile()`.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 18. Protocolo de Handshake em 2 Fases, Aproximação Bidirecional (Receber ↔ Enviar), Notificações Reais & Tracking Completo

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (Execução Paralela)
- [x] **Base de Dados (`backend/internal/database/migrations.go`)**:
  - Tabelas criadas: `tx_handshakes`, `tx_tracking_events` (+ `idx_tx_tracking_tx`) e `proximity_sessions` (+ `idx_proximity_sessions_status_expires`).
  - Adicionados `'HANDSHAKE_TRANSFER'` e `'STORE_TOKEN_REFUND'` em `ledger_transactions_tx_type_check`.
- [x] **Handshake em 2 Fases & Tracking (`backend/internal/topup/handshake.go`)**:
  - `ExecuteHandshakeTransfer`: verifica remetente e destinatário (case-insensitive `kesh_id`/`username`/telefone normalizado `+258` ou 9 dígitos em `CONSUMER`/`AGENT`/`MERCHANT`) **antes de qualquer débito**. Em falha, regista `ABORTED` e notifica remetente com **zero débito**. Em sucesso, debita e credita atomicamente com `FOR UPDATE NOWAIT` ordenado por UUID, `tx_fingerprint` SHA-256 e **7 passos de tracking** em `tx_tracking_events`.
  - `GetTransactionTracking`: timeline completa (ou síntese de 4 passos para registos antigos).
  - `StartProximityReceive`, `ListActiveProximityReceivers`, `GetProximitySessionStatus` e `SendProximityPayment` (reaproveita `ExecuteHandshakeTransfer` com canal `PROXIMITY`).
  - `CancelAndRefundStoreToken`: devolve 100% do saldo de tokens 6D `PENDING` não usados (`SYSTEM_ESCROW` → carteira do cliente).
- [x] **Notificações Reais (`backend/cmd/server/main.go`)**:
  - Notificações disparadas em todos os fluxos críticos: `store-pay/consume`, `store-pay/pay-code` (sucesso e falha), `store-pay/{code}/cancel`, `merchant/topup`, `card/approvals/{id}/decide`, `wallet/cashout` (sucesso e falha), `wallet/topup/voucher` e `wallet/topup/{id}/confirm`.
  - 7 novas rotas: `/handshake/transfer`, `/wallet/transactions/{id}/tracking`, `/proximity/receive`, `/proximity/receivers`, `/proximity/sessions/{id}`, `/proximity/send` e `/store-pay/{code}/cancel`.
- [x] **Frontend (`StorePaymentSection.tsx`, `DetailedHistorySection.tsx`)**:
  - `Pagar → Código Loja` usa `/api/v1/handshake/transfer` com badge **`Handshake Verificado ✓`** + `fingerprint`.
  - `Meu QR (Receber)` ganhou o radar **`Aproximação (Receber)`** (polling 3s → banner **`Recebeste Pagamento por Aproximação!`**).
  - `Pagar → Aproximar` lista recetores ativos próximos e executa handshake instantâneo com 1 clique.
  - Token 6D pendente ganhou botão **`Cancelar e Devolver Saldo`**.
  - Modal de Recibo em `DetailedHistorySection.tsx` renderiza a **timeline vertical completa de tracking** do início até ao destino.
  - `tsc --noEmit` → **`TSC_OK`** (0 erros).


---

## 19. Códigos Sem Prefixo (Namespace Seguro), Mascaramento de Nomes, Cartões SVG Fullscreen, PIN Transacional & Perfil Modernizado

### [2026-12-23] — Orquestrador Principal + 3 Agentes Especialistas (Execução Paralela)
- [x] **Backend — Códigos sem Prefixo, Mascaramento & PINs (`migrations.go`, `topup/security_pins.go`, `virtual_card.go`, `handshake.go`)**:
  - Novas colunas em `users`: `tx_pin_hash`, `pin_send_hash`, `pin_card_hash`, `nfc_tap_enabled` e `require_pin_on_tap`.
  - `MaskFullName` (UTF-8 safe: 1º nome completo + restantes mascarados mantendo 1ª e última letra) e `DigitsOnlyKeshID`.
  - `GetTxPinSettings`, `SaveTxPinSettings` (bcrypt) e `VerifyTxPin` (fallback específico → geral → PIN USSD).
  - `ListNearbyNFCCards` (cartões `ACTIVE` com `nfc_tap_enabled = TRUE` e nomes mascarados).
  - `CreateCardPaymentRequest` aceita **8 dígitos** (adiciona `KVC-` automaticamente); `ExecuteHandshakeTransfer` resolve **6 dígitos** como ID Mãe (`KSH-CUST-`/`AGENT-`/`MERCH-`/`ADM-`) sem conflito com telefones de 9 dígitos ou tokens.
- [x] **API (`backend/cmd/server/main.go`)**:
  - `/api/v1/security/tx-pin` (`GET /`, `POST /`, `POST /verify`), `GET /api/v1/card/nearby-nfc`, e verificação opcional de `pin` em `POST /api/v1/card/approvals/{id}/decide`.
- [x] **Frontend (`web-portal/`)**:
  - `lib/api.ts`: `formatKeshIdDigits` e `maskFullName`.
  - `PinConfirmModal.tsx` *(novo)*: popup estilo PayPal/Capitec com **Para quem, Valor em `MT`, Finalidade, Data/Hora** e teclado de **PIN de 4 dígitos**.
  - `VirtualCardSection.tsx`: patterns SVG geométricos (guilloché, ondas, chip EMV) nos 5 temas, **clique → Modal Fullscreen Landscape Horizontal**, **Lista de Cartões Próximos NFC** com nomes mascarados, entrada `KVC-` + **8 dígitos**, e `PinConfirmModal` nas aprovações Capitec.
  - `UserProfileSection.tsx` & `UserCard.tsx`: **ID Mãe exibido apenas com dígitos** (sem telefone), visual modernizado e painel **PIN Transacional & Preferências NFC Tap**.
  - `tsc --noEmit` → **`TSC_OK`** (0 erros).


---

## 20. UX Polish Final — Cartão Horizontal (×, 5x Tooltip, Patterns), Upgrade no Perfil, Auto-Logout 5 min, InfoTip (i) & Guia "Como usar o KeshVoucher"

### [2026-12-23] — Orquestrador Principal + 2 Agentes Especialistas (Execução Paralela)
- [x] **Cartão Virtual (`web-portal/components/VirtualCardSection.tsx`)**:
  - Adicionado botão **`×`** proeminente (`fixed top-4 right-4`) + tecla `Escape` para fechar o modo horizontal.
  - Removido botão explícito "Ver Horizontal" — clicar no cartão abre o modo horizontal diretamente.
  - Tooltip `"Toque no cartão para abrir em modo horizontal"` exibido até **5 vezes** via `localStorage` (`kesh_card_horiz_tip_count`).
  - Seletor de **Temas / Padrões SVG** (`kesh_card_pattern`): **2 opções** para contas básicas (`Ondas`, `Minimalista`) e **4 opções** para níveis superiores (`Ondas`, `Guilloché`, `Malha`, `Minimalista`).
  - Bloco de Upgrade de Conta / KYC removido do ecrã do cartão.
- [x] **Perfil (`web-portal/components/UserProfileSection.tsx`)**:
  - Adicionada a secção **Tipo de Conta & Verificação KYC (Upgrade)** com `verification_badge` e submissão de pedido (`PRO`, `BUSINESS`, `VERIFIED_BUSINESS` + BI/NUIT).
- [x] **Sessão & Inatividade (`web-portal/components/AuthContext.tsx`)**:
  - **Auto-logout após 5 minutos de inatividade** (monitorização de eventos de interação + verificação a cada 30s + aviso em `kesh_logout_reason`).
  - **Renovação proativa do token a cada 10 min enquanto ativo** (sessão nunca expira com o utilizador online).
- [x] **InfoTip `(i)` & Guia "Como usar o KeshVoucher" (`InfoTip.tsx`, `DocsSection.tsx`, `app/page.tsx`)**:
  - Novo componente compacto **`InfoTip.tsx`** (`(i)`) com popover contextual e link direto `"Ver guia completo →"`.
  - Nova página **`DocsSection.tsx`** (`Como Usar`) com 7 secções (`inicio`, `vouchers`, `pagar`, `cartao`, `historico`, `seguranca`, `agentes`) e tabela **"Códigos KeshVoucher sem confusão"**.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 21. Experiência Minimalista Native-Mobile & Elite-Desktop (WCAG 2.1 AA, Bottom Nav, Command Palette & Modo Privacidade)

### [2026-12-23] — Orquestrador Principal (Guiado pelas skills `frontend-developer` & `frontend-mobile-development-component-scaffold`)
- [x] **Navegação Mobile Nativa (`web-portal/components/layout/MobileBottomNav.tsx`)**:
  - Barra inferior fixa *frosted-glass* (`lg:hidden`, `env(safe-area-inset-bottom)`) com 5 pontos de toque ≥48px: *Depositar*, *Cartão*, **FAB central elevado `Pagar`**, *Extrato* e *Mais* (abre drawer).
  - Atributos WCAG: `aria-label`, `aria-current="page"`, `aria-hidden` nos ícones decorativos e anéis `focus-visible`.
- [x] **Command Palette Rápida (`web-portal/components/layout/CommandPalette.tsx`)**:
  - Atalho global **`Ctrl+K` / `⌘K`** + pill de pesquisa no cabeçalho para saltar para qualquer transação ou ecrã em 1–2 cliques (com navegação por setas `↑↓`, `Enter` e `Escape`).
- [x] **Shell Desktop/Mobile Calm & Acessível (`DashboardLayout.tsx`, `DashboardHeader.tsx`, `UserCard.tsx`, `globals.css`, `app/page.tsx`)**:
  - Link acessível **"Ir para o conteúdo principal"** (*skip link*), `:focus-visible` global em esmeralda, suporte a `prefers-reduced-motion` e fundo sereno `#f6f8f7`.
  - **`UserCard.tsx`**: botão **Ocultar/Mostrar Saldo** (`Eye` / `EyeOff`, persistido em `localStorage`), `ID Mãe` numérico copiável e 4 ações diretas (48–72px touch target).
  - **Modo foco inteligente em `app/page.tsx`**: landing padrão `storepay` para consumidores, `UserCard` apenas nos hubs principais (evita scroll desnecessário em sub-telas no telemóvel) e spinner esmeralda harmonizado.


---

## 22. Página Hosted de Checkout para Payment Links (`/pay/[slug]`)

### [2026-12-23] — Orquestrador Principal
- [x] **Rota dinâmica criada (`web-portal/app/pay/[slug]/page.tsx`)**:
  - Corrige o erro **404** ao abrir links gerados no Hub 8 Pilares (ex.: `http://localhost:3000/pay/ksh-3963f285`) em qualquer navegador ou conta.
  - Consulta pública `GET /api/v1/payment-links/{slug}` com exibição do montante em `MT`, título, descrição, estado (`ATIVO`, `PAGO`, `EXPIRED`) e validade.
  - **Login inline rápido** caso o navegador/utilizador ainda não tenha sessão ativa (`POST /api/v1/auth/login`), seguido de pagamento idempotente (`POST /api/v1/payment-links/{slug}/pay` com `Authorization: Bearer` e `X-Idempotency-Key`) e recibo de confirmação.
  - Alinhamento do contrato JSON: lê `data.payment_link` (retornado pelo Go backend) e corrige `expires_hours` em `web-portal/components/PillarsHubSection.tsx` (antes enviava `expires_in_hours`).


---

## 23. Notificações Pós-Transação Completas & Popup Global com PIN para Cartões Virtuais

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Notificações em Todas as Transações (`backend/cmd/server/main.go`, `AuthContext.tsx`, `NotificationBell.tsx`)**:
  - Adicionadas chamadas `topupSvc.CreateNotification(...)` nas rotas `POST /api/v1/vouchers/gift`, `POST /api/v1/vouchers/merge`, `POST /api/v1/payment-links/{slug}/pay`, `POST /api/v1/pos/issue`, `POST /api/v1/pos/direct-topup` e `POST /api/v1/admin/agents/float-topup` (notificando emissor/remetente e destinatário quando aplicável).
  - `AuthContext.refreshProfile()` dispara `kesh:refresh-notifications` e `NotificationBell.tsx` escuta esse evento para atualizar o sino imediatamente após cada transação.
- [x] **Popup Global com PIN para Transações de Cartão Virtual (`GlobalCardApprovalModal.tsx`, `PinConfirmModal.tsx`, `DashboardLayout.tsx`, `main.go`)**:
  - `POST /api/v1/card/approvals/{id}/decide` agora exige `pin` de 4 dígitos obrigatório quando `decision == "APPROVED"`.
  - Criado `GlobalCardApprovalModal.tsx` montado em `DashboardLayout.tsx` (polling 3s a `/api/v1/card/approvals/pending`), abrindo automaticamente o `PinConfirmModal` (`pinType="CARD"`) em qualquer ecrã da aplicação com resumo da transação, botão **Recusar** e teclado de **PIN de 4 dígitos** para aprovar.


---

## 24. Sincronização Automática de Saldo (15s + Gatilho por Notificação de Handshake)

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Sincronização Contínua no Receptor (`AuthContext.tsx`, `NotificationBell.tsx`)**:
  - `AuthContext.tsx` passou a executar `refreshProfile()` automaticamente a cada **15 segundos** (`setInterval(..., 15000)`), ao regressar ao separador (`visibilitychange`) e sempre que o evento `kesh:balance-sync` for disparado (sem interferir no temporizador de inatividade de 5 minutos).
  - `NotificationBell.tsx` deteta a chegada de uma nova notificação não lida (ex.: transferência recebida via `ExecuteHandshakeTransfer` / `CREDIT`) e dispara `kesh:balance-sync` para atualizar o saldo do recetor de imediato.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 25. Garantia Universal de ID Mãe, Telefone Local sem `+258` no Frontend & `@username` Personalizável (1x)

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Backfill Automático de `kesh_id` (`backend/internal/database/migrations.go`)**:
  - Adicionada coluna `users.username_customized BOOLEAN NOT NULL DEFAULT FALSE`.
  - Adicionada função `backfillMissingKeshIDs` executada em `RunMigrationsWithEnv`, garantindo `kesh_id` de 6 dígitos para todos os utilizadores existentes (incluindo `KSH-MERCH-700001` para Elephant Bet e `KSH-AGENT-600001` para Agente Maxixe).
- [x] **Escolha Única de `@username` & Normalização `+258` (`backend/internal/auth/service.go`, `backend/cmd/server/main.go`)**:
  - Novo método `SetCustomUsername` e endpoint `PUT /api/v1/auth/username`: permite definir `@username` personalizado (`3–24` chars, `[a-z0-9_]`, com pelo menos uma letra) **apenas 1 vez** (`username_customized = TRUE`).
  - `UpdateProfile` normaliza automaticamente números locais de 9 dígitos (`8XXXXXXXX`) para `+2588XXXXXXXX` na base de dados.
- [x] **Resolução Universal com `@` (`backend/internal/topup/handshake.go`, `backend/internal/topup/storepay.go`)**:
  - `ExecuteHandshakeTransfer` e `LookupSellerByCode` removem o prefixo `@` opcional e resolvem o mesmo utilizador por `@841112233` (telefone local), `@meuuser` (username personalizado) ou `@000000` (6 dígitos do ID Mãe).
- [x] **Exibição Limpa no Frontend (`web-portal/lib/api.ts`, `UserProfileSection.tsx`, `UserDropdown.tsx`)**:
  - Novos helpers `formatMozPhoneLocal` (oculta `+258` na UI) e `formatUserHandle` (exibe `@username` personalizado ou `@<6 dígitos do ID Mãe>`, nunca `@user` nem `@+258...`).
  - Adicionado formulário em `UserProfileSection.tsx` para escolha única (1x) do `@username` personalizado.


---

## 26. Simplificação de Popup/Botões, Notificações Clicáveis, Cartão Virtual pós-KYC & NFC Universal (C2C/C2B/B2C/B2B)

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Cartão Virtual sob Pedido & KYC Obrigatório (`backend/internal/topup/virtual_card.go`, `main.go`, `VirtualCardSection.tsx`, `UserProfileSection.tsx`)**:
  - `GET /api/v1/card/me` deixou de criar cartão automaticamente; devolve `{ has_card, card, kyc_complete, missing_kyc_fields }`.
  - Novo endpoint `POST /api/v1/card/request` (`RequestVirtualCard`): valida KYC completo (Nome, BI e Data de Nascimento) antes de emitir o cartão virtual.
  - No Perfil (`UserProfileSection.tsx`), a aba `Carteira Kesh & Saldo` foi substituída por **`Cartões Virtuais`** com lista de cartões ativos e botão **`Pedir Cartão`** pós-KYC.
- [x] **Popup Natural & Botões Concisos (`PinConfirmModal.tsx`, `VirtualCardSection.tsx`, `StorePaymentSection.tsx`, `GlobalCardApprovalModal.tsx`)**:
  - Removido o cabeçalho escuro grande do `PinConfirmModal`, substituído `"Para quem"` por `"Para"`, conteúdo compactado e botões encurtados (`Confirmar`, `Enviar pedido`, `Aprovar`, `Congelar`, `Editar`, `Definir @user`, `Cancelar`, `Enviar`).
- [x] **Notificações Legíveis & Clicáveis (`NotificationBell.tsx`)**:
  - Categorias técnicas traduzidas para rótulos legíveis (`CARD_APPROVAL` → `Pagamento a Cartão`, `HANDSHAKE` → `Transferência`, `PROXIMITY` → `NFC / Aproximação`, `CREDIT` → `Entrada`, `DEBIT` → `Saída`, `TRANSACTION` → `Transação`).
  - Clicar numa notificação abre modal de **Resumo Detalhado da Transação** com Emissor, Recetor, Valor, Motivo, Canal, Data e Referência/Fingerprint.
- [x] **NFC & Transferência Universal (`main.go`, `VirtualCardSection.tsx`, `StorePaymentSection.tsx`)**:
  - `POST /api/v1/card/request-payment`, `GET /api/v1/card/requests/merchant` e a aba `Cobrar / NFC` libertados para todos os perfis autenticados (C2C, C2B, B2C, B2B).
  - Fluxo `Transferir (Enviar ↔ Receber)` com `Receber por NFC` e `NFC / Aproximar` disponível para Clientes, Agentes e Lojas.


---

## 27. Conversão de Saldo da Carteira em KeshPin & Verificação de Perfil (KYC)

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Conversão de Saldo da Carteira → KeshPin (`backend/cmd/server/main.go`, `web-portal/components/WalletCashInSection.tsx`)**:
  - Novo endpoint `POST /api/v1/wallet/convert-to-pin` (autenticado com JWT e `X-Idempotency-Key`): debita a carteira do utilizador e emite um KeshPin real de 16 dígitos (Luhn) do montante escolhido, com notificação imediata.
  - Nova aba **`Gerar KeshPin`** em `WalletCashInSection.tsx` com atalhos de valor (`50`, `100`, `250`, `500`, `1000 MT`), valor livre, cópia do PIN e partilha via WhatsApp.
- [x] **Verificação de Perfil (KYC) & Verificação Retroativa (`backend/internal/topup/ecosystem.go`, `migrations.go`, `main.go`, `UserProfileSection.tsx`)**:
  - Novo método `VerifyUserProfileKYC` e endpoint `POST /api/v1/account/verify-kyc` (BI + Data de Nascimento) com notificação e desbloqueio imediato do Cartão Virtual.
  - Backfill automático em `migrations.go` e aplicado na base de dados `keshvoucher_db` verificando todos os perfis que já possuem KYC/papel autorizado (`IDENTITY_VERIFIED`, `PRO_VERIFIED`, `BUSINESS_VERIFIED`).
  - Formulário **`Verificar KYC`** adicionado no cartão de Conformidade do Perfil quando o utilizador ainda está pendente.


---

## 28. Página Modelo Dedicada de Detalhe de Transação (`/transactions/[id]`)

### [2026-12-23] — Engenheiro Full-Stack
- [x] **Nova Rota Modelo (`web-portal/app/transactions/[id]/page.tsx`)**:
  - Criada página dedicada para exibir o recibo e resumo completo de qualquer transação (Valor em `MT`, Emissor, Recetor, Motivo, Taxa, Canal, Data/Hora, Referência/Fingerprint copiável, Timeline de Rastreio via `/api/v1/wallet/transactions/{id}/tracking`, Imprimir e Partilhar no WhatsApp).
- [x] **Notificações direcionam para `/transactions/[id]` (`web-portal/components/NotificationBell.tsx`)**:
  - Removido o popup que ficava cortado dentro do `DashboardHeader` com `backdrop-blur`.
  - Ao clicar em qualquer notificação, o utilizador é direcionado para `/transactions/[id]` via `router.push(...)` com pré-carregamento instantâneo via `sessionStorage`.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 29. Blindagem P0, Limites de PIN Personalizáveis (> 1.500 MT), Layout v2 (Home, My Pocket, Contactos, QR 120s + NFC, Pay Bill Demo, Grupos N-02 & Escrow P2P N-03)

### [2026-12-24] — Orquestrador Principal + 4 Agentes Especialistas (Execução Paralela Guiada por `skills/`)
- [x] **Blindagem P0 Backend & Contratos (`backend/internal/httputil/errors.go`, `cmd/server/main.go`, `sdk-js/`)**:
  - Criado pacote `internal/httputil` com códigos de erro estáveis (`INSUFFICIENT_FUNDS`, `PIN_REQUIRED`, `PIN_INVALID`, `PIN_LOCKED`, `LIMIT_EXCEEDED`, `VOUCHER_EXPIRED`, `RATE_LIMITED`, `FORBIDDEN`, etc.).
  - Corrigidos IDORs financeiros em `/vouchers/gift`, `/vouchers/issue-locked` e `/agent/sub-agents/float-transfer` + ownership check em `/wallet/transactions/{id}/tracking`.
  - Fechado bypass de pagamento em `/vas/bundles/purchase` (exige KeshPin + rate limit), protegido `/arcade/spin` (JWT + rate limit) e `/pos/float` (JWT + `AGENT_POS`/`SUPER_ADMIN`).
  - Alinhados contratos JSON em `/handshake/transfer` (`recipient_identifier` & `receiver_identifier`, `new_balance_cents`), `/fees/calculate` (`amount_cents` & `gross_amount_cents`) e TTL de proximidade (3 min).
  - Corrigido XSS no Widget Drop-in (`sdk-js/src/widget.ts` com DOM/escaping seguro + `X-Idempotency-Key`) e `crypto.timingSafeEqual` em `sdk-js/src/server.ts`.
- [x] **Motor de Limites Personalizados & PIN de Segurança (`backend/internal/topup/security_pins.go`, `UserProfileSection.tsx`)**:
  - Novas colunas em `users`: `require_pin_normal`, `require_pin_card`, `require_pin_nfc`, `limit_normal_cents`, `limit_card_cents`, `limit_nfc_cents` (+ `ussd_pin_hash VARCHAR(255)` e seeds em bcrypt).
  - `EnforceOperationPinAndLimit`: valida limites configurados pelo utilizador, exige **sempre PIN acima de `1.500,00 MT` (`150000` centavos)** por padrão e aplica lockout Redis de 15 min após 5 falhas (`PUT /api/v1/security/tx-pin/limits`).
- [x] **Migrações SQL & Sincronização do `Database Model.md` (`backend/internal/database/migrations.go`)**:
  - 7 novas tabelas criadas: `contacts`, `wallet_groups`, `wallet_group_members`, `group_withdraw_requests`, `escrow_orders`, `bill_providers` (8 fornecedores demo de Moçambique) e `bill_payments`.
  - Constraints expandidas: `wallets.owner_type` (`+'GROUP'`), `vouchers.voucher_type` (`+'EVENT_TICKET'`, `+'COUPON'`) e `ledger_transactions.tx_type` (`+'GROUP_DEPOSIT'`, `+'GROUP_WITHDRAWAL'`, `+'ESCROW_LOCK'`, `+'ESCROW_RELEASE'`, `+'ESCROW_REFUND'`, `+'BILL_PAYMENT'`).
- [x] **Resiliência Frontend & Extras (`web-portal/lib/api.ts`, `lib/http.ts`, `AuthContext.tsx`, `AuthLoginScreen.tsx`, `GlobalCardApprovalModal.tsx`, `app/transactions/[id]/page.tsx`)**:
  - `toCents()` sem ponto flutuante, cliente HTTP centralizado (`401` single-flight refresh, `429` cooldown, reutilização de `X-Idempotency-Key`), `balanceStatus` + `hideBalance` sincronizado com `DashboardHeader` (`64px`) e Sidebar (`260px`).
  - Guard de produção (`NODE_ENV !== 'production'`) em `switch-persona`, som/vibração no pedido de Cartão Virtual e download de **Comprovativo em PNG** via Canvas HTML5 em `/transactions/[id]`.
- [x] **Novos Módulos & Ecrãs Layout v2 (`backend/internal/topup/*`, `voucher/pocket.go`, `web-portal/components/*`)**:
  - **Início (`HomeDashboardSection.tsx`)**: Saldo, Quick Actions, banner Arcade (`spins > 0`), **Quick Send com os 6 últimos destinatários `CONSUMER`** (`GET /api/v1/wallet/recent-recipients` — exclui Agentes e Merchants), KeshPins ativos e últimas transações.
  - **My Pocket (`MyPocketSection.tsx`, `N-07` & `N-08`)**: `/api/v1/vouchers/pocket`, `/mark-used` e `/hot-cancel-request` com alerta de expiração ≤ 7 dias.
  - **Contactos (`ContactsSection.tsx`, `N-04`)** & **QR Dinâmico 120s (`N-10`) + NFC preservado (`StorePaymentSection.tsx`)**: `/api/v1/contacts/*` e `GET /api/v1/users/me/payment-qr`.
  - **Pay Bill em Modo Demo (`PayBillDemoSection.tsx`, `N-05`)**: `/api/v1/bills/providers`, `/lookup` e `/pay` (Credelec EDM 20 dígitos, FIPAG, DStv/GOtv/Zap, Vodacom/Movitel/TMcel).
  - **Carteiras de Grupo (`GroupsSection.tsx`, `N-02`)**: `/api/v1/groups/*` (regras `ALL` vs `APPROVAL_REQUIRED`).
  - **Escrow P2P (`EscrowP2PSection.tsx`, `N-03`)**: `/api/v1/escrows/*` (`FUNDED` → `RELEASED` / `DISPUTED` / `REFUNDED`).
  - **Quotas & Payment Links (`pillars.go`, `N-11`)**: `GET /api/v1/wallet/cashout/quota` (2 gratuitos/mês até 1.000 MT para KYC verificado) e Payment Links liberados para `CONSUMER` KYC até 5.000 MT.
  - `go test ./...`, `kesh_server.exe` e `tsc --noEmit` passaram com **0 erros**.


---

## 30. Auditoria Global de Headers `Authorization: Bearer` (`KeshArcade`, `BackofficeFixIT`, `AgentPOSTerminal`)

### [2026-12-24] — Engenheiro Full-Stack
- [x] **Auditoria de Todas as Chamadas `fetch` no `web-portal/`**:
  - **`KeshArcade.tsx`**: ligado `useAuth()` e adicionado `Authorization: Bearer ${token}` em `POST /api/v1/arcade/spin` e `PUT /api/v1/arcade/prizes`.
  - **`BackofficeFixIT.tsx`**: ligado `useAuth()`, adicionado `Authorization: Bearer ${token}` em `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/transactions` e `PUT /api/v1/fees/{provider}`, e removido o token legado `demo-admin-token` em `POST /api/v1/vouchers/cancel`.
  - **`AgentPOSTerminal.tsx`**: adicionado `Authorization: Bearer ${token}` em `GET /api/v1/pos/float`.
  - `tsc --noEmit` no `web-portal/` passou com **0 erros**.


---

## 31. Correção de Contactos, Autofill Seguro (`@`), Visibilidade Pública, Pagamento Privado (View Once), Renomeação para `Garantia` & POS/Pay Bill Unificado

### [2026-12-24] — Engenheiro Full-Stack
- [x] **Correção `contacts` SQLSTATE 23502 (`backend/internal/topup/contacts_qr.go`, `migrations.go`)**:
  - `AddContact` agora preenche `display_name` e `identifier` no `INSERT`/`UPDATE`, com `DEFAULT ''` na tabela `contacts`.
- [x] **Autofill Seguro Anti-Enumeração & Visibilidade Pública (`contacts_qr.go`, `main.go`, `RecipientAutocompleteInput.tsx`, `UserProfileSection.tsx`)**:
  - Novo endpoint `GET /api/v1/contacts/suggest?q=...`: prioriza contactos pessoais (por favoritos/uso) e destinatários recentes de transferências (após transferir, o `@` fica visível ao remetente); utilizadores públicos (`public_discoverable = TRUE`) só aparecem por **correspondência exata** (nunca enumeração por prefixo `@ana...`), expondo apenas nome público, `@handle` e 6 dígitos do ID Mãe.
  - Novo toggle **`Visibilidade Pública da Conta`** no Perfil (`GET/PUT /api/v1/account/visibility`).
- [x] **Pagamento Privado (Modo Oculto / Estilo WhatsApp View Once) (`handshake.go`, `ecosystem.go`, `voucher/service.go`, `StorePaymentSection.tsx`, `WalletCashInSection.tsx`, `app/transactions/[id]/page.tsx`)**:
  - Novas colunas `ledger_transactions.is_private`, `private_audit_seal` e `vouchers.is_private`.
  - Transferências (`is_private: true`) e KeshPins (`is_private: true`) ocultam os dados do emissor para o destinatário/público (`"Pagamento Privado (Emissor Oculto)"`), mantendo o selo criptográfico interno `private_audit_seal` para auditoria.
- [x] **UX & Unificação (`EscrowP2PSection.tsx`, `DashboardSidebar.tsx`, `AgentPOSTerminal.tsx`)**:
  - `"Escrow P2P"` renomeado para **`Garantia`** em toda a navegação e ecrã.
  - `AgentPOSTerminal.tsx` ganhou a 4.ª aba **`4. Serviços`** partilhando o mesmo catálogo `GET /api/v1/bills/providers` e `/api/v1/bills/pay` que `Pagamentos (Pay Bill)`.

## [2026-12-24] Melhorias de Depósito em Carteiras de Grupo (PIN Obrigatório, Contribuição para Outro Membro e KeshPin)
- **Backend (`backend/cmd/server/main.go`)**:
  - `POST /api/v1/groups/{id}/deposit`: Passa a exigir obrigatoriamente o `pin` de 4 dígitos (`VerifyTxPin(..., "SEND", req.Pin)`) em qualquer depósito da carteira pessoal para o grupo (independentemente do valor ou política normal), mantendo a validação de limite (`EnforceOperationPinAndLimit`). Adicionado suporte opcional a `for_member_user_id` para contribuir em nome de outro membro do grupo (com registo no propósito da transação e notificação ao beneficiário).
  - `POST /api/v1/groups/{id}/deposit-voucher`: Nova rota para depositar diretamente na carteira do grupo usando um `kesh_pin` de 16 dígitos via `voucherSvc.RedeemVoucher` (com `AllowSplitChange: true` para troco automático em novo KeshPin), suporte a `for_member_user_id` e notificações para depositante, dono do grupo e beneficiário.
- **Frontend (`web-portal/components/GroupsSection.tsx`)**:
  - Adicionado seletor de origem (`Da Carteira (MT)` vs `Com KeshPin`), seletor de beneficiário (`Contribuir para`: próprio ou outro membro do grupo), campo de KeshPin de 16 dígitos, exibição de troco gerado em novo KeshPin e abertura obrigatória do `PinConfirmModal` nos depósitos da carteira pessoal.

## [2026-12-24] Fase 3: Núcleo Financeiro Verificável em Go (`backend/internal/accounting`)
- Criado o pacote `backend/internal/accounting` com cabeçalho oficial Grupo FixIT:
  - `money.go`: Tipo `Money` (`int64` centavos + `currency`), `Add`/`Sub` com deteção de overflow, `ComputeFeeBps` e `CalculateVATInclusive` com `math/big.Int` (`ROUNDING_V1_HALF_UP`), e `SplitLargestRemainder` (método dos maiores restos).
  - `crypto.go`: `KeyRing` em memória (rotação por `key_id`), serialização canónica `KESH_POSTING_V1` + `HMAC-SHA256`, Árvore de Merkle de Somas (`BuildSumMerkleTree`) e assinatura/verificação `Ed25519` (`SignMerkleRoot`, `VerifyMerkleRootSignature`).
  - `ledger.go`: `LedgerService.PostJournal` com idempotência escopada (`idempotency_records` + `request_hash`), lock ordenado por UUID (`SELECT ... FOR UPDATE`), verificação de MAC antes do débito, congelamento em caso de adulteração (`fn_freeze_account_tamper`), chamada exclusiva via `fn_post_journal` (`SECURITY DEFINER`), retry com backoff apenas para `SQLSTATE` `40001`/`40P01`/`55P03`, e `PickShardIndex` para sharding de contas quentes.
  - `accounting_test.go`: Testes de IVA (`1500 -> 207 IVA / 1293 base`), conservação no maior-resto, overflow `int64`, deteção de adulteração HMAC/rotação de chaves e Árvore de Merkle + Ed25519.
- `go test -v ./internal/accounting/...` e `go test ./...` passaram com 0 erros.

## [2026-12-24] Fase 4: Verificadores, Extrato com Cursor e Suite de Testes
- Criado `backend/internal/accounting/verify.go`:
  - `GetBalance` (via `get_balance(conta, at)`), `GetStatement` (paginação por cursor em `account_seq` com saldo corrente), `VerifyAccount` (cadeia `HMAC-SHA256`, sequência contínua e congelamento `fn_freeze_account_tamper` em caso de adulteração), `VerifyJournal`, `VerifyTrialBalance`, `VerifyCustody` e `AnchorMerkleBatch` (Árvore de Merkle de Somas + assinatura Ed25519).
- Criado `backend/internal/accounting/verify_integration_test.go`:
  - `TestPropertyBasedConservationAndRounding` (2.000 sequências aleatórias), `TestConcurrent100DebitsNoDoubleSpend`, `TestSQLTamperAttacksBlockedOrDetected` (`UPDATE`/`DELETE`/`TRUNCATE` e adulteração de projeção) e `BenchmarkMoneySplitAndVAT`.
- `TestPropertyBasedConservationAndRounding` e `BenchmarkMoneySplitAndVAT` (`3507 ns/op`, `640 B/op`) passaram; testes de integração PostgreSQL foram ignorados (`SKIP`) por `KESH_TEST_DATABASE_URL`/`DATABASE_URL` não estar definida no ambiente do teste.

## [2026-12-24] Fase 2 Aplicada + Integração PostgreSQL Validada + Fase 5 (Migração e Runbook)
- **DDL Aplicado (`backend/internal/database/sql/002_verifiable_ledger.sql`)**:
  - Executado com `ON_ERROR_STOP=1` em `keshvoucher_db` (roles `kesh_owner`/`kesh_app`, `ledger_accounts`, `ledger_account_balances`, `idempotency_records`, `ledger_journals`, `ledger_postings`, `ledger_holds`, `ledger_checkpoints`, `merkle_batches`, `merkle_nodes`, `tamper_alerts`, triggers append-only, trigger deferred de balanço, `fn_post_journal`, `fn_freeze_account_tamper`, `get_balance`, `verify_trial_balance`, `verify_custody`).
- **Testes de Integração PostgreSQL (`KESH_TEST_DATABASE_URL` em `keshvoucher_db`)**:
  - `TestConcurrent100DebitsNoDoubleSpend`: **PASS** (3.07s — 100 goroutines concorrentes, 50 sucessos, 50 rejeições, saldo final 0, `account_seq` contínuo).
  - `TestSQLTamperAttacksBlockedOrDetected`: **PASS** (0.39s — `UPDATE`, `DELETE` e `TRUNCATE` bloqueados com `P0001`; adulteração em `ledger_account_balances` detetada por `VerifyAccount` com congelamento `FROZEN_TAMPER`).
  - `go test ./...`: **PASS** em todos os pacotes.
- **Fase 5 (`docs/VERIFIABLE_LEDGER_MIGRATION_RUNBOOK.md`)**:
  - Documentado plano em 6 fases (Criar -> Dual-Write -> Backfill/Abertura Maker-Checker -> Shadow Reconciliation -> Cutover de Leitura -> Retirar Antigo) com rollback em cada etapa, reconciliação externa (M-Pesa, e-Mola, mKesh, SIMOrede) e runbook de resposta a adulteração e rotação de chaves.

## [2026-12-24] Correções Pós-Auditoria FinTech Aplicadas e Validadas
- **`backend/internal/database/sql/002_verifiable_ledger.sql`**:
  - Adicionadas funções `SECURITY DEFINER` pertencentes a `kesh_owner` com `GRANT EXECUTE` apenas para `kesh_app`: `fn_claim_idempotency`, `fn_complete_idempotency`, `fn_hold_funds`, `fn_release_hold`, `fn_commit_hold`, `fn_save_merkle_batch`, `fn_ensure_system_shard`, `fn_ensure_wallet_account`.
  - Corrigido `fn_check_balance_non_negative` para validar `(NEW.posted_cents - NEW.held_cents) < 0` em trigger `BEFORE` (sem depender de coluna `GENERATED ALWAYS`).
  - Adicionado `BEFORE TRUNCATE` em `ledger_checkpoints`, validação de moeda e `array_length(p_postings, 1) >= 2` em `fn_post_journal`, `HOLD_LIABILITY`/`ESCROW_LIABILITY` em `verify_custody`, e `ALTER TABLE/FUNCTION ... OWNER TO kesh_owner`.
- **`backend/internal/database/migrations.go`**: Embutido `sql/002_verifiable_ledger.sql` via `//go:embed` em `RunMigrationsWithEnv`.
- **`backend/internal/accounting/`**:
  - `crypto.go`: Adicionadas `GenerateMerkleProof` e `VerifyMerkleProof` (testadas inclusive em folhas ímpares).
  - `ledger.go`: `fn_claim_idempotency`/`fn_complete_idempotency`, normalização `strings.ToLower` de UUIDs, `HoldFunds`, `ReleaseHold`, `CommitHold`, `EnsureWalletAccount` e `EnsureSystemAccounts`.
  - `verify.go`: `VerifyTrialBalance` com leitura `NUMERIC::TEXT` + `big.Int` e `AnchorMerkleBatch` persistindo nós em `merkle_nodes` via `fn_save_merkle_batch`.
- **Verificação**: `002_verifiable_ledger.sql` aplicado em `keshvoucher_db`; todos os 9 testes de `internal/accounting` (incluindo `TestHoldReleaseAndCommitLifecycle`, `TestConcurrent100DebitsNoDoubleSpend` e `TestSQLTamperAttacksBlockedOrDetected`), `go test ./...` e `go build -o kesh_server.exe ./cmd/server/...` passaram com código de saída `0`.

## [2026-12-24] Unificação e Melhoria do Fluxo NFC / Aproximação e Cartão Virtual
- **Diagnóstico (`NFC & Proximity Systems Analyst`)**: Identificados split-brain entre `proximity_sessions` e `virtual_cards/nearby-nfc`, radar de envio que não arrancava automaticamente, payload incompleto no `GetProximitySessionStatus` (sem `sender_name`/`received_amount_cents`/`fingerprint`) e duplicação de NFC no menu e na aba `Cobrar / NFC`.
- **Backend (`backend/internal/topup/handshake.go`, `backend/cmd/server/main.go`)**:
  - `GetProximitySessionStatus`: passa a retornar `sender_name`, `received_amount_cents` e `fingerprint` a partir de `ledger_transactions` e `wallets` quando `status = 'COMPLETED'`.
  - `ListActiveProximityReceivers`: valida `COALESCE(u.nfc_tap_enabled, TRUE) = TRUE`.
  - Adicionadas rotas `GET /api/v1/proximity/receive/active` e `POST /api/v1/proximity/sessions/{id}/cancel` (`CancelProximitySession` / `GetActiveProximityReceiveSession`).
- **Frontend (`StorePaymentSection.tsx`, `VirtualCardSection.tsx`, `DashboardSidebar.tsx`)**:
  - Radar de envio em `StorePaymentSection.tsx` arranca automaticamente ao selecionar `NFC / Aproximar`.
  - Receção NFC abre uma tela dedicada de espera em ecrã inteiro (`Aguardar Pagamento NFC`) com código da sessão, radar animado, cancelamento real no backend e recibo completo ao concluir (`+X,XX MT`, remetente e fingerprint), restaurando sessão ativa no mount.
  - Removida a aba duplicada `Cobrar / NFC` e a lista `Cartões Próximos (NFC / Tap)` de `VirtualCardSection.tsx` (agora `Cobrar Cartão`) e removido o badge `NFC Tap` de `Cartão Virtual` em `DashboardSidebar.tsx`.
  - Clicar no Cartão Virtual (`openCardActiveView`) ativa automaticamente uma sessão NFC no cartão para adição/recebimento com polling em tempo real e botões diretos no modal horizontal (`+ Receber NFC` e `Congelar`/`Ativar Cartão`).

## [2026-12-24] Fluxo NFC Bidirecional Completo (Enviar com Scan Animado + Auto-Escuta & Aceite em Receber)
- **Backend (`backend/internal/topup/handshake.go`, `backend/cmd/server/main.go`)**:
  - Adicionados `StartProximitySend`, `ListActiveProximitySenders` e `AcceptProximitySend` + rotas `POST /api/v1/proximity/send-offer`, `GET /api/v1/proximity/senders` e `POST /api/v1/proximity/accept-send`.
- **Frontend (`web-portal/components/StorePaymentSection.tsx`)**:
  - Adicionado botão **`Enviar X MT por NFC`** no painel esquerdo de envio, com confirmação de PIN (quando aplicável) e abertura da **tela animada de scan** (`sendScanSession`) que procura recetores e permite também ao recetor aceitar diretamente.
  - Na aba **`Receber (QR / NFC)`**, a escuta NFC arranca automaticamente ao abrir a aba e faz polling de `/api/v1/proximity/senders`, exibindo ofertas de envio a chegar com botão **`Receber`** imediato.

## [2026-12-24] Correção de `chk_voucher_conservation` e Depósito KeshPin em Grupos
- **Backend (`backend/internal/voucher/service.go`, `enterprise.go`, `merge_refund.go`, `pillars.go`, `pocket.go`)**:
  - Atualizados todos os `UPDATE vouchers` de resgate (`REDEEMED`), fracionamento (`SPLIT`) e cancelamento (`CANCELLED`) para incrementar `redeemed_cents`, `split_to_change_cents` e `refunded_cents` antes de zerar `remaining_amount_cents`, preservando `chk_voucher_conservation`.
  - Em `RedeemVoucher`, o voucher queimado e o novo KeshPin de troco gerado no Split passam a vincular `buyer_phone` / `recipient_phone` ao `CustomerPhone` de quem realizou o resgate/split (mesmo quando o PIN original foi emitido por outra conta ou agente).
- **Backend (`backend/cmd/server/main.go`)**:
  - Corrigida a query em `POST /api/v1/groups/{id}/deposit-voucher` para usar `g.wallet_id` e `g.creator_user_id` da tabela `wallet_groups`.

## [2026-12-24] Verificação de Contas pelo Admin + Cobrança POS por Aproximação (NFC)
- **Backend (`migrations.go`, `auth/service.go`, `topup/account_review.go`, `topup/proximity_charge.go`, `cmd/server/main.go`)**:
  - Novos registos (`CONSUMER`, `AGENT_POS`, `MERCHANT_ADMIN`) entram com `review_status = 'PENDING'` (contas existentes preservadas como `APPROVED`). Middleware `requireApprovedAccount` bloqueia operações de agente/comerciante enquanto não forem aprovadas.
  - Adicionadas rotas `GET /api/v1/admin/registrations` e `POST /api/v1/admin/registrations/{userId}/decide` (`APPROVED` ativa e atribui selo; `REJECTED` exige motivo, suspende e revoga sessões).
  - Adicionadas rotas de cobrança POS por aproximação: `POST /api/v1/proximity/charge` (`mode = 'CHARGE'`, com `display_name` do estabelecimento e `operator_name` do agente), `GET /api/v1/proximity/charges` (visível apenas quando o cliente tem sessão NFC `RECEIVE` ativa), `POST /api/v1/proximity/charges/{id}/accept` (exige PIN + reserva atómica `WAITING -> PROCESSING` sem débito duplo) e `POST /api/v1/proximity/charges/{id}/reject`.
- **Frontend (`AccountReviewPanel.tsx`, `AccountReviewBanner.tsx`, `NfcChargeTerminal.tsx`, `GlobalNfcChargeModal.tsx`, `PinConfirmModal.tsx`, `DashboardLayout.tsx`, `DashboardSidebar.tsx`, `StorePaymentSection.tsx`, `app/page.tsx`)**:
  - Adicionada aba `Verificar Contas` (`verifications`) para `SUPER_ADMIN` e aviso `AccountReviewBanner` para contas pendentes/recusadas.
  - Adicionado `NfcChargeTerminal` no modo Receber para agentes/comerciantes/admins e `GlobalNfcChargeModal` no layout global para exibir popup de pagamento (estabelecimento + agente + PIN + Rejeitar) sempre que o cliente ativa NFC (em `Receber (QR / NFC)` ou ao clicar no Cartão Virtual).
- **Verificações**: `tsc --noEmit` (`0`), `go vet` + `go build -o kesh_server.exe ./cmd/server/...` (`0`), e suite E2E (`30 PASS / 0 FAIL`).

## [2026-12-25] Correção de Descoberta NFC (RECEIVE + CHARGE) e Popup no Radar Ativo
- **Backend (`handshake.go`, `proximity_charge.go`, `main.go`)**:
  - `ListActiveProximityReceivers` passa a incluir sessões `mode IN ('RECEIVE', 'CHARGE')` com `operator_name`, e `SendProximityPayment` aceita pagar sessões `CHARGE` pelo valor exato da cobrança.
  - `ListPendingProximityCharges` (`GET /api/v1/proximity/charges?active=1`) passa a devolver cobranças quando o cliente tem sessão `RECEIVE` ou `SEND` ativa OU está com o radar NFC aberto (`active=1`).
- **Frontend (`StorePaymentSection.tsx`, `GlobalNfcChargeModal.tsx`, `PinConfirmModal.tsx`)**:
  - `StorePaymentSection` emite `kesh:nfc-radar-active` enquanto `Pagar → NFC / Aproximar` está ativo, fazendo o `GlobalNfcChargeModal` abrir imediatamente o popup de cobrança com PIN.
  - `PinConfirmModal` atualizado para `z-[135]` (acima do modal horizontal do Cartão Virtual `z-[95]`/`z-[100]`).

## [2026-12-25] Atualização da Documentação e Guia de Deploy AlmaLinux
- Criado `docs/DEPLOY_ALMALINUX.md` com o guia completo de produção em AlmaLinux + cPanel (`systemd` para backend porta `9000` e frontend porta `3000`, Apache Reverse Proxy HTTP/HTTPS preservando `/.well-known/`, PostgreSQL 16 `uuid-ossp`/`kesh_owner`/`kesh_app`, criação de `SUPER_ADMIN` e script `/opt/keshvoucher/deploy.sh`).
- Atualizado `docs/API_DOCUMENTATION.md` com a Secção 20 (Grupos KeshPin/PIN/beneficiário, NFC bidirecional & cobrança POS, e revisão administrativa de registos).
- Atualizado `README.md` com índice de toda a documentação e instruções de desenvolvimento/deploy.


## [2026-12-25] Motor Smart NFC 1:1 Anti-Colisão (< 5s Tap), Códigos QR ISO Reais + Leitor e Gift Voucher WhatsApp (PIN + Link)
- **Motor Smart NFC 1:1 Anti-Colisão & Descarte Instantâneo (`migrations.go`, `proximity_charge.go`, `handshake.go`, `security_pins.go`, `main.go`)**:
  - Adicionadas colunas `tap_code VARCHAR(8)`, `ephemeral_token VARCHAR(64)`, `target_user_id UUID`, `target_wallet_id UUID` e `last_heartbeat_at TIMESTAMPTZ` em `proximity_sessions` (`mode` expandido com `'CARD_TAP'` e `status` com `'PAIRED'`).
  - Eliminado o broadcast global em mercados densos: `GET /api/v1/proximity/charges` devolve apenas cobranças emparelhadas 1-para-1 (`target_wallet_id = caller.wallet_id`).
  - Criados endpoints `POST /api/v1/proximity/tap-ready` (Cartão Virtual horizontal / modo Tap 1:1 com código 4D efémero + lease de `18s` renovado por heartbeat `?hb=1` / `?hb_session=`), `POST /api/v1/proximity/claim` (`FOR UPDATE SKIP LOCKED`) e `POST /api/v1/proximity/cancel-all`.
  - `POST /api/v1/proximity/charge` aberto a **C2C (`CONSUMER`)**, `AGENT_POS` e `MERCHANT_ADMIN` (mascara nome civil em contas pessoais; exibe nome completo do estabelecimento + agente em contas comerciais).
  - Unificado o fallback de verificação de PIN (`SEND -> TX -> USSD`) em `VerifyTxPin` / `EnforceOperationPinAndLimit` e suporte opcional a `pin` (4 dígitos) em `POST /api/v1/auth/register`.
- **Códigos QR ISO/IEC 18004 Reais & Leitor Ótico (`KeshQRCode.tsx`, `KeshQRScannerModal.tsx`, `contacts_qr.go`, `storepay.go`)**:
  - Substituídos todos os SVGs decorativos (`MinimalQRCode` e ícone estático de talão POS) por QR Codes reais ISO/IEC 18004 (`qrcode` ECC nível M) em `Receber (QR)`, Token 6D Loja, Cartão Virtual Tap 4D, Talão POS do Agente, Gift Vouchers, Payment Links e Conversão de Saldo em KeshPin.
  - Adicionado leitor `KeshQRScannerModal` (câmara `BarcodeDetector` + fallback `jsQR` + upload de imagem/screenshot) e suporte a deep-links `/?pay_qr=`, `/?redeem_pin=` e `/?tap=` mesmo antes do login.
  - Adicionado `GET /api/v1/users/resolve-qr?token=...` e resolução direta de tokens dinâmicos `KQR-...` / URLs completas em `GET /api/v1/store-pay/lookup/{code}`.
- **Gift Voucher WhatsApp (`pillars.go`, `PillarsHubSection.tsx`, `WalletCashInSection.tsx`, `app/page.tsx`)**:
  - `POST /api/v1/vouchers/gift` devolve no topo `pin` (16 dígitos), `masked_pin`, `serial_number`, `redeem_url` (`/?redeem_pin=<PIN>`) e `whatsapp_url` com número moçambicano normalizado (`2588XXXXXXXX`), PIN formatado e link clicável que pré-preenche automaticamente o depósito na carteira.
- **Separação de UI & Central Partilhada `SmartNfcModal` (`SmartNfcModal.tsx`, `useSmartNfcSession.ts`, `GlobalNfcChargeModal.tsx`, `StorePaymentSection.tsx`, `VirtualCardSection.tsx`, `DashboardLayout.tsx`)**:
  - `Receber (QR)` separado completamente do NFC (zero sessões NFC criadas em segundo plano ao abrir o QR dinâmico 120s).
  - `SmartNfcModal` montado globalmente com 3 modos claros (`Pagar / Tap`, `Cobrar`, `Receber`) e cancelamento instantâneo `keepalive: true` (`< 50ms`) ao fechar modal/cartão horizontal, pressionar `Escape`, trocar de aba ou desmontar.
- **Verificações**: `tsc --noEmit` (`0`), `go test ./...` + `go build -o kesh_server.exe ./cmd/server/...` (`0`), e suite E2E FinTech (`ALL E2E FINTECH CHECKS PASSED`).


## [2026-12-25] Revisão Visual FinTech, Organização de Navegação e Correção de Bugs de Layout (`web-portal`)
- **Agente:** Frontend FinTech UI/UX Specialist (`cf740131-7a1b-4e5a-971f-40e5e4af8075`)
- **Navegação Profissional & Eliminação de Banners Duplicados (`app/page.tsx`, `HomeDashboardSection.tsx`, `UserCard.tsx`, `DashboardSidebar.tsx`, `DashboardHeader.tsx`, `MobileBottomNav.tsx`, `CommandPalette.tsx`, `Header.tsx`)**:
  - Corrigido o crash do botão rápido `Serviços` em `HomeDashboardSection.tsx` (`onNavigate('bills')` -> `onNavigate('paybill')`) e protegido `TAB_HELP_MAP` em `app/page.tsx` com fallback seguro.
  - Eliminados os dois banners de saldo empilhados em `storepay`, `cashin` e `agent` restringindo `showHeroCard` em `app/page.tsx` apenas a `['backoffice', 'developer']`; sincronizado `hideBalance` em `UserCard.tsx` diretamente com `useAuth()` e adicionado atalho 1-clique `Smart NFC`.
  - Reorganizado `DashboardSidebar.tsx` em 4 grupos FinTech limpos em `pt-MZ` (`Carteira & Pagamentos`, `Vouchers & Comunidade`, `Área Comercial & Admin` e `Mais Ferramentas & Conta` com acordeão `"Mais Serviços"` auto-expansível), botão de topo **"Aproximar / Smart NFC"** e remoção de jargão técnico (`N-02`, `SHA-256`, `Links/Out`, `Demo`, `Hub 8 Pilares`).
  - Adicionado botão rápido **NFC** no `DashboardHeader.tsx`, reorganizados os 5 atalhos do `MobileBottomNav.tsx` (`Início`, `Depositar`, `Enviar`, `Cartão`, `Menu`) e adicionadas ações diretas de Smart NFC na `CommandPalette.tsx`.
- **Correção Crítica de Renderização e Redesign de Depósitos (`WalletCashInSection.tsx`)**:
  - Corrigido o bug em que clicar em `Gerar KeshPin` (`mode === 'convert'`) renderizava simultaneamente o formulário de `Merge` e o de `Convert`: agora cada um dos 4 modos (`1. Mobile Money`, `2. Depositar KeshPin`, `3. Gerar KeshPin`, `4. Juntar PINs`) renderiza exclusivamente a sua vista, com cartões visuais de operadora (`M-Pesa`, `e-Mola`, `mKesh`, `SIMOrede`) e saldo sincronizado com `hideBalance`.
- **Polimento de Transferências, QR 120s e Pagamento de Serviços (`StorePaymentSection.tsx`, `PayBillDemoSection.tsx`, `PillarsHubSection.tsx`, `VirtualCardSection.tsx`)**:
  - Removido jargão externo (`Cash App`, `Capitec`), adicionada barra de progresso visual de 120s no QR dinâmico, alinhados os botões `Ler QR` + `Procurar` sem overflow em ecrãs móveis de 360px e polido o fluxo em 2 passos de `PayBillDemoSection.tsx` com selo discreto `"Ambiente de Demonstração"`.
- **Padronização de Modais, Z-Index e Renovação JWT no PIN (`globals.css`, `SmartNfcModal.tsx`, `PinConfirmModal.tsx`, `GlobalCardApprovalModal.tsx`, `KeshQRScannerModal.tsx`, `SecurityAuditModal.tsx`)**:
  - Definidas animações `.animate-fade-in` e `.animate-slide-up` em `app/globals.css` e hierarquia estrita de `z-index` (`Sidebar z-50` < `CommandPalette z-[90]` < `Cartão Horizontal z-[95]` < `SecurityAuditModal z-[110]` < `SmartNfcModal z-[120]` < `KeshQRScannerModal z-[130]` < `PinConfirmModal z-[145]`).
  - Modais convertidos em *bottom-sheet* responsivo em mobile (`items-end sm:items-center`, `rounded-t-3xl sm:rounded-3xl`), visual hardware contactless para os 4 dígitos Tap em `SmartNfcModal.tsx`, e migração de `PinConfirmModal.tsx` + `GlobalCardApprovalModal.tsx` para `apiFetch` (com auto-refresh JWT em `401` e auto-confirmação suave ao digitar o 4.º dígito).
- **Verificação**: `tsc --noEmit` executado em `web-portal` com `0` erros.


## [2026-12-25] Documentação Interativa da API com Scalar & OpenAPI 3.1 (`docs/openapi.yaml`, `/api-docs`)
- **Especificação OpenAPI 3.1 (`docs/openapi.yaml` e `web-portal/public/openapi.yaml`)**:
  - Criado o ficheiro completo OpenAPI `3.1.0` a partir de `docs/API_DOCUMENTATION.md` cobrindo todas as 20 secções da API REST (`v1`), incluindo autenticação `BearerAuth` (JWT), assinatura HMAC-SHA256 M2M (`/api/v1/sdk/*`), `X-Idempotency-Key`, valores em `int64` centavos e endpoints recentes (Smart NFC 1:1, QR dinâmico 120s, Gift WhatsApp, My Pocket, Contactos, Grupos com PIN/KeshPin, Garantia/Escrow P2P, Pay Bill Demo e Revisão Admin de Registos).
- **Portal Interativo Scalar (`web-portal/app/api-docs/page.tsx`, `web-portal/components/DeveloperPortal.tsx`)**:
  - Integrado `@scalar/api-reference-react` na rota `/api-docs` (`next/dynamic` com `ssr: false` e `@scalar/api-reference-react/style.css`), botão de download direto de `/openapi.yaml` e atalho no `DeveloperPortal.tsx`.
- **Verificações**: `tsc --noEmit` (`0` erros) e `npm run build` (`exit code 0`, rota `/api-docs` compilada com sucesso).


## [2026-12-26] Implementação de Roles (RBAC), Admin Dashboard (`SUPER_ADMIN`), Portais Comerciante/Agente e Configurações
- **Backend RBAC & Gestão de Utilizadores (`backend/cmd/server/main.go`)**:
  - Adicionados endpoints `GET /api/v1/admin/users` (`SUPER_ADMIN`, `AUDITOR`) e `PUT /api/v1/admin/users/{userId}/role` (`SUPER_ADMIN`) para atribuir papéis (`CONSUMER`, `AGENT_POS`, `MERCHANT_ADMIN`, `AUDITOR`, `SUPER_ADMIN`), suspender/reativar contas (`ACTIVE`/`SUSPENDED`), sincronizar `wallets.owner_type` e registar evento `ADMIN_ROLE_UPDATED` em `audit_logs` (com proteção contra auto-rebaixamento/suspensão).
- **RBAC Centralizado no Frontend (`web-portal/lib/roles.ts`, `app/page.tsx`, `DashboardSidebar.tsx`, `DashboardHeader.tsx`, `CommandPalette.tsx`, `UserDropdown.tsx`)**:
  - Criado `lib/roles.ts` com `TAB_ROLES`, `canAccessTab`, `getDefaultTabForRole` e `getRoleMeta`, garantindo que cada role (`SUPER_ADMIN`, `AUDITOR`, `MERCHANT_ADMIN`, `AGENT_POS`, `CONSUMER`) acede apenas às suas rotas autorizadas e entra diretamente no seu portal principal (`backoffice`, `developer`, `agent` ou `home`).
- **Admin Dashboard (`BackofficeFixIT.tsx`)**:
  - Organizado em 4 abas executivas: **Visão Geral & Custódia** (KPIs + conciliação + livro-razão), **Utilizadores & Roles** (gestão de papéis/estados + atalho para *Aprovar Contas*), **Taxas, Float & Hot-Cancel** (taxas B2C/C2B, simulador, carregamento de float para agente e bloqueio imediato) e **Governança & Lotes** (Settlement D+1, Breakage, Maker-Checker e DLQ/Batch).
- **Portal do Comerciante (`DeveloperPortal.tsx`) & Portal do Agente (`AgentPOSTerminal.tsx`)**:
  - `DeveloperPortal` atualizado com cabeçalho comercial, saldo em tempo real e atalhos 1-clique para *Validar Token/QR*, *Cobrar por NFC*, *Payment Links*, *Recarregar Conta*, *Vouchers & Lote* e *Documentação Scalar*.
  - `AgentPOSTerminal` ligado ao saldo real (`balanceCents`) e dados do operador autenticado, com atalhos para *Cobrar NFC*, *Validar 6D* e *Sub-Agentes*.
- **Configurações (`UserProfileSection.tsx`)**:
  - Renomeado para **Configurações** no menu e separado em abas distintas: **Dados & KYC**, **Segurança & PINs** (PINs transacionais `TX`/`SEND`/`CARD`, PIN USSD, Alterar Senha, 2FA/MFA), **Limites, NFC & Privacidade** (Tap/NFC, Visibilidade Pública Anti-Enumeração, regras de PIN até `1.500,00 MT` e limites por canal) e **Carteira & Upgrade**.
- **Verificações**: `tsc --noEmit` (`0`), `go build -o kesh_server.exe ./cmd/server/...` (`0`) e `go test ./internal/accounting/... ./internal/voucher/... ./internal/topup/...` (`0`).
