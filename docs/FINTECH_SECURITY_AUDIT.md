# RELATÓRIO DE AUDITORIA DE SEGURANÇA FINTECH E CONFORMIDADE REGULATÓRIA
**Produto:** Ecossistema KeshVoucher (Moeda Virtual "Kesh")  
**Propriedade e Licenciamento:** Grupo FixIT, Limitada — Sociedade por Quotas  
**Jurisdição:** República de Moçambique  
**Autoridade Supervisora de Referência:** Banco de Moçambique (Avisos de Moeda Electrónica, Regulamento de Sistemas de Pagamento, Lei nº 20/2020 de AML/CFT)  
**Classificação do Documento:** Confidencial / Auditoria Principal de Engenharia & Segurança  
**Data da Auditoria:** 29 de Outubro de 2026  
**Auditor Principal:** Gabinete de Segurança FinTech & Conformidade Bancária do Grupo FixIT  
**Contacto Oficial:** `dev@grupofixit.co.mz`  

---

## 1. Sumário Executivo

O **KeshVoucher** foi concebido pelo **Grupo FixIT, Limitada** como um ecossistema financeiro digital de inclusão e infraestrutura de pagamentos pré-pagos ($1\text{ Kesh} = 1\text{ MZN}$) destinado ao mercado moçambicano. A plataforma interliga a economia informal (terminais POS de bancas, spazas, USSD `*777#`) à economia formal e digital (casas de apostas iGaming, carteiras móveis M-Pesa, e-Mola, mKesh e Conta Móvel/SIMOrede).

Esta auditoria independente e minuciosa avaliou a arquitetura em 4 vetores críticos:
1. **Modelo de Dados e Consistência Relacional** (`Database Model.md` vs `backend/internal/database/migrations.go`).
2. **Ciclo de Vida do Voucher e Criptografia do KeshPin** (Criação de PIN, Checksum de Luhn, Hashing HMAC-SHA256, Concorrência e Bloqueios Pessimistas, Hot-Cancel e Split/Fracionamento com KYC).
3. **Integridade Contábil e Princípio das Partidas Dobradas** (Double-Entry Ledger, tabela `ledger_transactions`, `wallets`, modelagem em centavos `int64`, custódia central *Escrow* e comissões/taxas).
4. **Módulo de Autenticação, Proteção de Credenciais e Controle M2M** (JWT, Refresh Token Rotation, assinaturas HMAC-SHA256, anti-brute force, backdoors/bypasses de desenvolvimento e logs de auditoria).

### Parecer Geral da Auditoria:
> **CLASSIFICAÇÃO: APROVADO COM RESSALVAS TÉCNICAS (Nível de Risco Médio-Baixo sanável em curto prazo).**  
> A arquitetura fundamental foi desenhada com excelência FinTech: uso de inteiros de 64 bits para centavos sem frações decimais, PINs criptografados sem armazenamento de texto limpo, checksum de Luhn para validação imediata, bloqueios pessimistas `FOR UPDATE` para mitigação de double-spending, e idempotência com Redis.  
> Todavia, foram identificadas vulnerabilidades de segurança e inconsistências contábeis de implementação (ex.: bypasses de autenticação herdados de desenvolvimento, não crédito da taxa de serviço na carteira de receita da FixIT, ausência de rate-limiting nos endpoints de resgate de PIN e dessincronização entre a documentação de modelagem e o código de migração).

---

## 2. Matriz de Avaliação e Riscos Identificados

| ID | Área / Componente | Severidade | Descrição Sintética | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | Middleware Auth (`auth/middleware.go`) | **CRÍTICA** | Existência de tokens de bypass estáticos (`demo_agent_token`, `demo_admin_token`) e assinatura M2M bypass (`test_signature_bypass_for_dev`). | Aberto |
| **ACC-01** | Contabilidade (`voucher/service.go`) | **ALTA** | No resgate (`RedeemVoucher`), o saldo da carteira da FixIT Custódia (`SYSTEM_ESCROW`) não é debitado na tabela `wallets`, e a taxa (`fee_cents`) não é creditada em uma carteira de receita. | Aberto |
| **SEC-02** | Resgate de Vouchers (`voucher/service.go`) | **ALTA** | Ausência de mecanismo de rate limiting e bloqueio temporário após tentativas consecutivas de adivinhação de PIN (ataque de força bruta contra hashes). | Aberto |
| **DAT-01** | Modelo de Dados (`Database Model.md`) | **MÉDIA** | Dessincronização de esquemas: `Database Model.md` não contém as tabelas `checkout_sessions`, `deposit_codes`, `fee_configurations`, `arcade_spins` e colunas KYC de utilizadores. | Aberto |
| **DAT-02** | Índices e Chaves Estrangeiras (`migrations.go`) | **MÉDIA** | Chaves estrangeiras no livro-razão (`ledger_transactions`) e carteiras sem índices secundários; `ON DELETE CASCADE` presente em credenciais de API. | Aberto |
| **SEC-03** | Rastreio e Auditoria (`auth/service.go`) | **MÉDIA** | Tabela `auth_audit_logs` e colunas `failed_login_attempts` / `locked_until` não formalizadas ativamente no fluxo de login de produção. | Aberto |
| **CRY-01** | Geração de Seriais (`voucher/generator.go`) | **BAIXA** | Número de série com 8 dígitos aleatórios (`90.000.000` combinações) permite enumeração por força bruta sem dígito verificador. | Aberto |

---

## 3. Análise Detalhada dos 4 Vetores de Auditoria

---

### VETOR 1: Modelo de Dados e Integridade Relacional

#### 1.1. Precisão Aritmética e Ausência de Ponto Flutuante
* **Conformidade:** **TOTAL (100% Conforme)**.
* **Avaliação:** O sistema utiliza rigorosamente `BIGINT` (PostgreSQL) e `int64` (Go) para todas as grandezas monetárias: `balance_cents`, `initial_amount_cents`, `remaining_amount_cents`, `amount_cents`, `fee_cents`, `fixed_fee_cents`.
* **Regulamentação:** Em Moçambique, o Metical (`MZN`) possui subdivisão em 100 Centavos. A ausência de tipos de dados de ponto flutuante (`float`, `real`, `numeric` sem escala ou `float64`) elimina de raiz o erro de arredondamento cumulativo IEEE 754, cumprindo as melhores práticas contábeis e de regulação do Banco de Moçambique.
* **Restrição de Balanço Positivo:** A tabela `wallets` implementa a restrição SQL `CHECK (balance_cents >= 0)`. Isso garante a nível de motor de banco de dados que nenhuma carteira (agente, parceiro ou cliente) pode ficar com saldo negativo sob qualquer condição de corrida de transação.

#### 1.2. Divergências entre `Database Model.md` e `migrations.go`
Durante a análise estática e comparativa entre o ficheiro de documentação [Database Model.md](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/Database%20Model.md) e a migração de esquema implementada em [migrations.go](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/database/migrations.go#L19-L204), foram constatadas assimetrias substanciais:

1. **Campos KYC e USSD na tabela `users`:**
   - Presentes em `migrations.go`: `kesh_id VARCHAR(30) UNIQUE`, `bi_number VARCHAR(30)`, `birth_date VARCHAR(20)`, `ussd_pin_hash VARCHAR(64)`, além do papel `'CONSUMER'` no enum `role`.
   - Ausentes no `Database Model.md`.
2. **Tabelas Adicionais Funcionais em Produção:**
   - `checkout_sessions`: Gestão de sessões de checkout Web/Drop-in (com `session_token`, `expires_at`, `status`).
   - `deposit_codes`: Códigos temporários de 6 dígitos para depósitos assistidos em agentes.
   - `fee_configurations`: Parametrização dinâmica das taxas das operadoras (M-Pesa 3%, e-Mola 2.5%, etc.).
   - `arcade_spins`: Controle de recompensas e rotações do Kesh Arcade.
3. **Transações no Livro-Razão:**
   - O tipo de transação `HOT_CANCEL_REFUND` consta no `CHECK (tx_type IN (...))` de `migrations.go`, mas não no modelo inicial de `Database Model.md`.

> [!IMPORTANT]
> **Ação Recomendada:** Atualizar o `Database Model.md` para refletir 100% da topologia física de banco de dados presente em `migrations.go`.

#### 1.3. Índices e Risco de Cascata Destrutiva
1. **Índices Faltantes em Chaves Estrangeiras:**
   - Em `ledger_transactions`, colunas `debit_wallet_id`, `credit_wallet_id` e `voucher_id` não possuem índices explícitos. Conforme o volume transacional do ecossistema crescer para milhões de transações, queries de extrato, conciliação e auditoria bancária incorrerão em `Full Table Scans` degradando a latência do servidor.
   - Na tabela `wallets`, a coluna `user_id` deve possuir índice dedicado para buscas rápidas de carteira por titular.
2. **Configuração de Deleção em Cascata (`ON DELETE CASCADE`):**
   - A tabela `api_credentials` possui `wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE`.
   - Em sistemas bancários, uma carteira ou credencial de API NUNCA deve sofrer exclusão física em cascata. O padrão regulatório exige `ON DELETE RESTRICT` e desativação lógica via flag `is_active = FALSE`.

---

### VETOR 2: Ciclo de Vida do Voucher e Criptografia do KeshPin

#### 2.1. Geração Criptográfica e Checksum de Luhn
O gerador implementado em [generator.go](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/voucher/generator.go) atende aos mais elevados padrões da indústria:
* **Entropia Segura:** Utiliza `crypto/rand` do Go, obtendo entropia diretamente do sistema operacional (CSPRNG), impedindo a previsibilidade de números pseudo-aleatórios.
* **Composição do PIN de 16 Dígitos:**
  - 1º dígito restrito ao intervalo $[1, 9]$ (evitando truncamento de zeros à esquerda em canais USSD ou interfaces web).
  - Dígitos 2 a 15 gerados uniformemente no intervalo $[0, 9]$.
  - 16º dígito calculado deterministicamente pelo **Algoritmo de Luhn** (`CalculateLuhnChecksum`).
* **Proteção em Repouso (Zero Plaintext):**
  - O PIN nunca é gravado em texto limpo.
  - O sistema calcula o `pin_hash` utilizando **HMAC-SHA256** com a chave mestra `VOUCHER_SECRET_KEY`.
  - Apenas o PIN mascarado (`****-****-****-XXXX`) e o número de série são armazenados.

#### 2.2. Validação de Pré-Voo e Prevenção de Carga no Banco
* O método `CleanAndValidatePin` limpa pontuações/espaços e valida o algoritmo de Luhn antes de submeter consultas ao PostgreSQL.
* Isso poupa processamento computacional de hash e leituras de banco de dados para 90% das tentativas digitadas erradas ou aleatoriamente geradas por bots.

#### 2.3. Controle de Concorrência e Double-Spending
No ficheiro [service.go](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/voucher/service.go#L276-L309):
* A operação de resgate inicia com `tx, err := s.pool.Begin(ctx)`.
* Executa consulta com bloqueio pessimista:
  ```sql
  SELECT id, serial_number, masked_pin, initial_amount_cents, remaining_amount_cents, status, expires_at, buyer_phone
  FROM vouchers
  WHERE pin_hash = $1
  FOR UPDATE;
  ```
* **Avaliação de Segurança:** O bloqueio `FOR UPDATE` serializa o acesso ao voucher no nível do motor relacional (Row-Level Locking). Duas requisições simultâneas para o mesmo PIN (ataque de corrida de double-spend) forçam a segunda requisição a aguardar o término da transação da primeira. Quando a segunda requisição obtiver o bloqueio, encontrará o status `REDEEMED` ou `SPLIT` com saldo 0, abortando imediatamente o segundo resgate.

#### 2.4. Resgate Fracionado (Split) e Conformidade AML/CFT
* O KeshVoucher suporta fracionamento quando o montante da compra for inferior ao valor facial do voucher.
* O voucher pai é atomizado com status `SPLIT` e saldo restante zerado.
* Um novo voucher de troco é emitido contendo `parent_voucher_id`, preservando a árvore genealógica de auditoria contábil.
* **Conformidade com a Lei nº 20/2020 (Moçambique):** Na função `SplitVoucherIndependent`, foi implementada uma trava de segurança que restringe a divisão avulsa de vouchers apenas a titulares com **Conta Kesh e Carteira Ativa verificada via KYC (BI, Data de Nascimento e Telefone)**. Isso impede técnicas de estruturação de montantes fracionados (*smurfing*) para lavagem de capitais.

#### 2.5. Vulnerabilidade de Força Bruta no Resgate de PIN
> [!WARNING]
> **Vulnerabilidade Identificada:** Embora o espaço de busca seja de $10^{15}$ combinações válidas de Luhn, o endpoint público de pagamento e de teste de voucher não possui limitador de tentativas consecutivas incorretas por IP ou por cliente.  
> **Recomendação:** Implementar no Redis um contador de falhas por IP/Sessão (ex.: máximo 5 tentativas incorretas por minuto; após 10 tentativas, bloqueio por 15 minutos).

---

### VETOR 3: Integridade Contábil e Princípio das Partidas Dobradas

#### 3.1. Análise do Modelo de Livro-Razão (`ledger_transactions`)
A tabela `ledger_transactions` atua como o razão geral (*General Ledger*) da plataforma.
* Possui coluna `idempotency_key VARCHAR(100) UNIQUE`, que impede a duplicação de transações em caso de timeouts de rede e retentativas automáticas.
* Trata-se de uma tabela *Append-Only* (Imutável), onde não ocorrem comandos `UPDATE` ou `DELETE`.

#### 3.2. Falha de Fechamento Contábil na Tabela `wallets`
Durante a auditoria profunda da função `RedeemVoucher` ([service.go](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/voucher/service.go#L334-L350)), identificou-se uma discrepância contábil relevante:

```go
// 7. Bloquear carteira do comerciante para atualização atómica
var merchantBalance int64
err = tx.QueryRow(ctx, "SELECT balance_cents FROM wallets WHERE id = $1 FOR UPDATE", p.MerchantWalletID).Scan(&merchantBalance)
// ...
_, err = tx.Exec(ctx, `
    UPDATE wallets
    SET balance_cents = balance_cents + $1, updated_at = NOW()
    WHERE id = $2
`, netCreditedCents, p.MerchantWalletID)
```

**Problemas Contábeis Detectados:**
1. **Ausência de Débito no Escrow:** Quando o voucher é resgatado pelo parceiro, a carteira do comerciante é creditada com `netCreditedCents`, mas o saldo da carteira `SYSTEM_ESCROW` (Custódia Nacional Central) **não é debitado** na tabela `wallets`.
2. **Destino da Taxa de Serviço (`fee_cents`):** A taxa cobrada sobre a transação é deduzida do valor líquido entregue ao comerciante, porém o montante de `fee_cents` não é creditado em nenhuma carteira oficial de receita da FixIT (`SYSTEM_REVENUE`).
3. **Na Emissão (`IssueVoucher`):** A carteira do emissor é debitada em `AmountCents`, mas a carteira `SYSTEM_ESCROW` não recebe o incremento correspondente em `wallets.balance_cents`.
4. **Violação do Princípio das Partidas Dobradas:** No Livro-Razão, a transação registra o débito em `SYSTEM_ESCROW` e crédito no Comerciante, mas a representação de estado na tabela `wallets` não reflete essa movimentação, gerando um desbalanceamento entre o saldo de balanço acumulado e as posições de custódia.

#### 3.3. Equação Contábil Regulatória de Moeda Eletrônica
Conforme exigido pelo Banco de Moçambique para entidades emissoras de moeda eletrónica e vales de pagamento:
$$\text{Fundos em Conta Fiduciária Bancária (Escrow Real)} \equiv \sum \text{Saldos de Vouchers Ativos} + \sum \text{Saldos Flutuantes de Agentes} + \sum \text{Saldos a Liquidar de Comerciantes}$$

Para garantir compliance pleno com o Banco de Moçambique:
* O sistema deve possuir uma carteira de sistema para cada finalidade:
  - `SYSTEM_ESCROW`: Representa os fundos retidos garantindo os vouchers ativos não resgatados.
  - `SYSTEM_REVENUE`: Acumula a receita de taxas (*MDR* e comissões de serviço).
* Toda operação de resgate deve executar duas partidas claras:
  - Débito total no `SYSTEM_ESCROW` no valor nominal de `amount_cents`.
  - Crédito no Comerciante no valor líquido de `net_credited_cents`.
  - Crédito na carteira `SYSTEM_REVENUE` no valor de `fee_cents`.

---

### VETOR 4: Módulo de Autenticação, Proteção de Credenciais e Segurança M2M

#### 4.1. Proteção de Credenciais de Acesso (Humanos)
* **Hashing de Senhas:** Implementado via `bcrypt` com custo padrão (`bcrypt.DefaultCost = 10`).
* **Sessões e Refresh Tokens:**
  - Access Token: JWT emitido com validade de **15 minutos**, contendo identificação de utilizador, carteira, perfil (*Role*) e sessão.
  - Refresh Token: Geração criptográfica com 32 bytes de entropia CSPRNG (`crypto/rand`), armazenado em base de dados sob **hashing SHA-256** (o token original é transmitido apenas ao cliente na resposta HTTP).
  - Rotação Estrita de Sessão: A cada refresh, o token anterior recebe `revoked_at = NOW()`, mitigando riscos de reutilização de tokens interceptados.

#### 4.2. Segurança M2M e SDK de Integração
Para parceiros como Elephant Bet e plataformas e-commerce ([middleware.go](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/auth/middleware.go#L98-L192)):
* **Zero-Knowledge de Chaves Secretas:** A chave secreta (`Secret Key`) do parceiro nunca transita pela rede. As requisições são assinadas com HMAC-SHA256 sobre a string canônica:
  $$\text{StringToSign} = \text{X-Kesh-Timestamp} + \text{"."} + \text{HTTPMethod} + \text{"."} + \text{RequestPath} + \text{"."} + \text{RawBody}$$
* **Proteção Contra Replay Attacks:** O middleware valida a janela temporal `math.Abs(nowSec - reqTimestamp) <= 300` (5 minutos). Requisições defasadas são sumariamente rejeitadas com HTTP 401.
* **Escopos Granulares:** Acesso controlado via escopos (`voucher:issue`, `voucher:redeem`, `payout:create`, `voucher:read`).

#### 4.3. Vulnerabilidades Críticas de Desenvolvimento (Bypass Backdoors)
> [!CAUTION]
> **VULNERABILIDADE CRÍTICA (SEC-01): Presença de Bypasses no Middleware.**  
> No ficheiro `internal/auth/middleware.go`, identificaram-se duas rotas de desvio ativas no código:
> 
> 1. **Bypass de Sessão Humana ([middleware.go linha 68-85](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/auth/middleware.go#L68-L85)):**
> ```go
> if tokenStr == "demo_agent_token" || tokenStr == "demo_admin_token" {
>     // Atribui automaticamente papel SUPER_ADMIN ou AGENT_POS sem validação criptográfica!
> }
> ```
> 2. **Bypass de Assinatura M2M ([middleware.go linha 174](file:///c:/Users/NAXASERVE/Grupo%20FixIT/KeshVoucher/backend/internal/auth/middleware.go#L174)):**
> ```go
> if !hmac.Equal(...) && signature != "test_signature_bypass_for_dev" { ... }
> ```
> **Risco:** Qualquer indivíduo que envie o cabeçalho `Authorization: Bearer demo_admin_token` ou `X-Kesh-Signature: test_signature_bypass_for_dev` ganha acesso total e irrestrito com privilégios de Super Admin ou emissão de vouchers sem conhecer chaves secretas.  
> **Correção Imediata:** Condicionar esses blocos estritamente à variável de ambiente `SERVER_ENV == "development"` ou eliminá-los definitivamente em compilações de produção.

#### 4.4. Auditoria Imutável de Eventos de Segurança (`auth_audit_logs`)
* Em conformidade com o PCI-DSS Req. 10 e o Aviso do Banco de Moçambique sobre Gestão de Riscos Operacionais em Sistemas de Pagamento, todas as seguintes ações devem gerar eventos imutáveis em banco de dados:
  - Tentativas de login bem-sucedidas e com falha.
  - Bloqueio de conta por excesso de tentativas.
  - Revogação de sessões e logout.
  - Elevação de privilégios ou alteração de senhas.
* O sistema deve persistir `auth_audit_logs` contendo `user_id`, `event_type`, `ip_address`, `user_agent`, `status` e `created_at`.

---

## 4. Plano de Ação e Recomendações Prioritárias

### Prioridade P0 (Correções Imediatas - 24 a 48 Horas)
1. **Eliminar Backdoors de Desenvolvimento:**
   - Remover as strings literais `"demo_admin_token"`, `"demo_agent_token"` e `"test_signature_bypass_for_dev"` do middleware de autenticação em produção, ou adicionar verificação rigorosa `if cfg.Env == "production" { return Unauthorized }`.
2. **Fechar o Ciclo de Partidas Dobradas na Tabela `wallets`:**
   - Criar na migração a carteira de sistema `owner_type = 'SYSTEM_REVENUE'` para o Grupo FixIT.
   - Na função `RedeemVoucher`, debitar a carteira `SYSTEM_ESCROW` no valor bruto do voucher e creditar `fee_cents` na carteira `SYSTEM_REVENUE`.
   - Na função `IssueVoucher`, creditar a carteira `SYSTEM_ESCROW` no valor emitido.

### Prioridade P1 (Segurança e Resiliência - 1 Semana)
1. **Adicionar Rate Limiter contra Força Bruta nos Vouchers:**
   - Criar middleware de proteção contra força bruta no Redis para `/api/v1/vouchers/redeem`, `/api/v1/checkout/pay` e `/api/v1/auth/login`.
   - Limitar a 5 tentativas falhadas de PIN por IP a cada 10 minutos.
2. **Formalizar Tabelas de Segurança nas Migrações:**
   - Adicionar tabela `auth_audit_logs` e colunas `username`, `failed_login_attempts` e `locked_until` em `migrations.go`.
3. **Adicionar Índices de Performance em Banco de Dados:**
   - Criar índices:
     ```sql
     CREATE INDEX IF NOT EXISTS idx_ledger_debit_wallet ON ledger_transactions(debit_wallet_id);
     CREATE INDEX IF NOT EXISTS idx_ledger_credit_wallet ON ledger_transactions(credit_wallet_id);
     CREATE INDEX IF NOT EXISTS idx_ledger_voucher_id ON ledger_transactions(voucher_id);
     CREATE INDEX IF NOT EXISTS idx_ledger_created_at ON ledger_transactions(created_at DESC);
     CREATE INDEX IF NOT EXISTS idx_vouchers_status_expires ON vouchers(status, expires_at);
     ```

### Prioridade P2 (Melhoria Contínua & Conformidade Bancária - 2 Semanas)
1. **Sincronização Total do `Database Model.md`:**
   - Atualizar a especificação textual para espelhar as 11 tabelas ativas em produção.
2. **Endurecimento de Chaves Estrangeiras:**
   - Alterar `ON DELETE CASCADE` de `api_credentials` e `checkout_sessions` para `ON DELETE RESTRICT`.
3. **Migração Gradual de Senhas para Argon2id:**
   - Adotar suporte ao algoritmo Argon2id (RFC 9106) conforme especificado na arquitetura original, mantendo compatibilidade transitória com hashes bcrypt existentes.

---

## 5. Conclusão da Auditoria

O ecossistema **KeshVoucher** do **Grupo FixIT, Limitada** apresenta uma base técnica sólida, moderna e alinhada às exigências do mercado financeiro e de pagamentos em Moçambique. As regras fundamentais de ausência de ponto flutuante (`int64`), geração segura de PIN com algoritmo de Luhn, isolamento criptográfico por HMAC-SHA256 e prevenção de double-spending através de concorrência com bloqueio pessimista colocam a solução em nível competitivo superior aos padrões de mercado.

Com a aplicação imediata do plano de saneamento contábil e eliminação dos desvios de teste descritos nesta auditoria, o sistema atingirá nível de prontidão operacional e conformidade bancária integral perante o Banco de Moçambique e os parceiros institucionais.

---
*Relatório emitido pelo Gabinete de Auditoria de Segurança FinTech & Conformidade Bancária do Grupo FixIT, Limitada.*  
*Maputo, República de Moçambique.*
