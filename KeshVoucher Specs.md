# KESHVOUCHER — Especificação Técnica, Arquitetura e Guia de Agentes IA

**Propriedade e Licenciamento:**  
Este software e toda a sua documentação associada são propriedade exclusiva e licenciados para **Grupo FixIT, Limitada**.  
**Contacto Oficial de Engenharia:** `dev@grupofixit.co.mz`  
**Jurisdição Operacional:** República de Moçambique (Moeda Base: Metical - `MZN` / Moeda Virtual: `Kesh`).

---

## PARTE 1: Branding, Moeda Virtual "Kesh" e Expressões Culturais

O **KeshVoucher** transcende o conceito de simples talão pré-pago; ele introduz o **"Kesh"** ($1\text{ Kesh} = 1\text{ MZN}$), uma moeda virtual instantânea, segura e privada que circula entre o mercado informal (bancas, mercearias) e a economia digital em Moçambique.

### 1.1. Alternativas de Nomes para o Ecossistema e Produtos
Para criar memorabilidade imediata nas ruas de Inhambane, Maxixe, Maputo, Matola, Beira, Nampula e em todo o país:
* **Kesh / KeshVoucher:** Nome principal da rede e do voucher físico/digital.
* **KeshPin:** O código numérico de 16 dígitos impresso no talão ou recebido via SMS. (Nome alternativo oficial)

### 1.2. Expressões e Slogans do Dia a Dia (Gíria e Cultura Moçambicana)
Para que qualquer pessoa ao ouvir a expressão associe automaticamente ao **KeshVoucher**:
* **"Já tens Kesh?"** — Substituto direto para *"Tens saldo ou dinheiro aí?"*.
* **"Manda um Pin!" / "Dá-me um Kesh de 100!"** — Pedir a alguém para enviar um código KeshVoucher rápido por SMS ou WhatsApp.
* **"Kesh na mão, sem complicação."** — Slogan focado na ausência de taxas de levantamento e burocracia bancária.
* **"Não tens troco? Dá em Kesh!"** — Uso do voucher fracionado para resolver o problema crónico de falta de moedas/troco nas mercearias e chapas.
* **"Bater um Kesh"** — Ato de carregar a conta da casa de apostas ou carteira móvel usando um PIN KeshVoucher.
* **"Fica Kesh!"** — Expressão de confirmação quando o pagamento ou prémio cai na hora.

---

## PARTE 2: Como Funciona um Voucher e Funcionalidades Globais (Benchmark)

### 2.1. O que é e como funciona tecnicamente uma Voucher?
Um voucher pré-pago é um **título ao portador digitalizado** representado por um PIN criptográfico único (ex.: 16 dígitos).
1. **Emissão (Minting):** O cliente entrega dinheiro físico a um agente ou paga via carteira móvel. O sistema deduz o saldo pré-pago (*Float*) do agente e ativa um PIN único associado a um valor facial em `MZN` (Kesh).
2. **Custódia (Escrow):** O dinheiro real fica guardado numa conta bancária ou conta corporativa de moeda eletrónica sob gestão do Grupo FixIT, Limitada.
3. **Resgate (Redemption / Burn):** O utilizador insere o PIN numa plataforma parceira (casa de apostas, carteira móvel, app Kesh). A API verifica a autenticidade do PIN, marca-o como `REDEEMED` (queimado) numa transação atómica e credita os fundos na conta do utilizador.
4. **Liquidação (Settlement):** No fecho do dia ($D+1$), o sistema transfere o montante líquido acumulado dos vouchers resgatados para a conta bancária ou carteira corporativa do parceiro comercial, descontando a taxa de serviço (*MDR*).

### 2.2. Matriz de Funcionalidades (Inspirada em 1Voucher, Blu, OTT e Kazang)

| Origem de Inspiração | Funcionalidade Incorporada no KeshVoucher | Aplicação Prática em Moçambique |
| :--- | :--- | :--- |
| **1Voucher (Flash)** | **Split & Change (Fracionamento)** + **Payouts de Apostas** | Se o cliente tem um Kesh de $1.000\text{ MZN}$ e só quer depositar $250\text{ MZN}$ na casa de apostas, o sistema consome $250\text{ MZN}$ e emite automaticamente um **PIN de Troco** de $750\text{ MZN}$ via SMS. Permite também sacar ganhos de apostas diretamente em formato de PIN Kesh. |
| **Blu Voucher** | **Integração Bancária Direta** + **Hot-Cancel (Bloqueio)** | Compra direta via canais digitais (Conta Móvel, Internet Banking) e possibilidade de bloquear/substituir um PIN perdido ou danificado através do suporte caso ainda não tenha sido usado. |
| **OTT Voucher** | **Vouchers Promocionais, Prémios e Campanhas** | Empresas podem gerar lotes de KeshVouchers para pagar prémios de campanhas de marketing, subsídios ou bónus corporativos em massa sem precisar de dados bancários dos beneficiários. |
| **Kazang / EasyLoad** | **Micro-Vendas POS (Spaza/Bancas) & Serviços (VAS)** | Venda em terminais POS Bluetooth de baixo custo nas bancas de bairro. Uso do PIN Kesh para comprar diretamente **Credelec (EDM)**, **Água (FIPAG)**, pacotes **DStv/GOtv/Zap** e recargas multirrede (**Vodacom, Movitel, TMcel**) via USSD. |

### 2.3. Casos de Uso Principais do KeshVoucher
1. **Recarga de Casas de Apostas (iGaming):** Depósito anónimo, instantâneo e sem taxas para o jogador, além de levantamento imediato de prémios via Voucher Payout.
2. **Recarga de Carteiras Móveis (Cash-In Universal):** O utilizador compra um KeshVoucher em dinheiro numa loja e usa o PIN para depositar saldo diretamente na sua conta **M-Pesa**, **e-Mola** ou **mKesh**, mesmo quando o agente local da operadora não tem flutuação específica daquela rede.
3. **Envio de Dinheiro P2P (Remessas Internas):** Um trabalhador em Maputo compra um KeshVoucher de 2.000\text{ MZN}$ e envia o PIN por SMS para a mãe em Inhambane. Ela pode trocar por dinheiro num agente Kesh, carregar o seu telemóvel ou comprar Credelec.
4. **Gift Cards e Cartões Presente:** Emissão de cartões presente digitais personalizados para supermercados, lojas de roupa, restaurantes e serviços digitais.
5. **Resgate de Prémios e Promoções:** Códigos promocionais pré-financiados por marcas (ex.: cervejeiras, telecoms) onde o consumidor ganha um PIN Kesh e escolhe onde gastar.

---

## PARTE 3: Integrações com o Ecossistema Financeiro de Moçambique

O backend do KeshVoucher atua como um *Switch Financeiro* conectado aos 4 pilares de pagamentos digitais em Moçambique:

### 3.1. M-Pesa (Vodacom Moçambique)
* **Protocolo:** API REST oficial do portal de desenvolvedores M-Pesa Moçambique (autenticação via chave pública RSA codificando a API Key em Base64 + Bearer Token).
* **Fluxo C2B (Compra de Kesh via M-Pesa):** Chamada síncrona/assíncrona `c2bPayment` (USSD Push direto no telemóvel do cliente `84/85` para digitar o PIN do M-Pesa). Após confirmação do callback, o KeshVoucher é gerado e enviado por SMS.
* **Fluxo B2C (Resgate de Kesh para M-Pesa):** O cliente digita o PIN Kesh no menu USSD ou Web e escolhe *"Receber no M-Pesa"*. A API do KeshVoucher queima o voucher e dispara um `b2cPayment` creditando a carteira do cliente na hora.

### 3.2. e-Mola (Movitel)
* **Protocolo:** Gateway API REST/SOAP corporativa da Movitel (`86/87`) com assinatura HMAC/RSA e whitelist de IP.
* **Fluxo:** Suporte a USSD Push para compra de vouchers e *Disbursement API* (B2C) para converter saldo Kesh diretamente em saldo e-Mola.

### 3.3. mKesh (TMcel)
* **Protocolo:** Integração via WebServices da Carteira Móvel mKesh (`82/83`) para recolha de pagamentos e desembolso de prémios/resgates.

### 3.4. Conta Móvel / Ponto 24 (SIMOrede - Interbancário)
* **Protocolo:** Integração via agregador ou gateway interbancária nacional compatível com **SIMOrede**.
* **Fluxos:**
  * Geração de **Referências de Pagamento (Entidade + Referência)** para que agentes e comerciantes possam carregar o seu saldo de revenda (*Float*) em qualquer ATM Ponto 24, Internet Banking ou app Conta Móvel (Millennium BIM, BCI, Standard Bank, Absa, Moza Banco).
  * Resgate de KeshVoucher diretamente para número de telefone associado à Conta Móvel.

---

## PARTE 4: Guia de Configuração Local no Windows (Sem Docker)

Siga estes passos para preparar o seu computador Windows 10/11 para rodar todo o projeto nativamente:

### Passo 1: Instalar as Ferramentas Nativas no Windows
1. **Go (Golang 1.22+):**
   * Verifique no PowerShell: `go version`
2. **PostgreSQL 16+ (Nativo Windows):**

   * superutilizador `postgres` senha`C@ded1234`.
   * Abra o **pgAdmin 4** ou o terminal `psql` e crie a base de dados:
     ```sql
     CREATE DATABASE keshvoucher_db;
     ```
3. **Redis / Memurai (Nativo no Windows sem Docker):**
   * Baixe o **Memurai Developer** (compatível 100% com Redis para Windows) em `https://www.memurai.com/` ou o binário nativo `Redis-x64-5.0.14.1.msi` no GitHub (`tporadowski/redis/releases`).
   * Ele ficará a correr como um Serviço do Windows na porta padrão `6379`.
4. **Node.js (v20 LTS):**
   * Verifique no PowerShell: `node -v` e `npm -v`

### Passo 2: Estrutura de Pastas do Projeto no Windows
Abra o **PowerShell** e crie o diretório raiz:
```powershell
cd C:\Users\NAXASERVE\Grupo FixIT\KeshVoucher
mkdir backend, web-portal, sdk-js, docs
```

---

## PARTE 5: Especificação da SDK KeshVoucher (`@grupofixit/keshvoucher-sdk`)

Para que casas de apostas (ex.: Elephant Bet, Premier Bet, Betway), supermercados, plataformas de e-commerce, seguradoras e apps móveis integrem a **venda** (emissão/payout) e o **resgate** (cobrança/depósito) de KeshVouchers em minutos, o Grupo FixIT disponibiliza uma SDK oficial dividida em **2 camadas**:
1. **Server-Side SDK (Backend do Parceiro):** Para operações sensíveis (emissão de PINs, saques de prémios, resgate direto via API e validação de Webhooks).
2. **Client-Side Web/Mobile SDK (Frontend do Parceiro):** Widget visual *Drop-in* ("Pagar com Kesh") que gere sessões de checkout seguras sem expor chaves secretas no navegador ou telemóvel.

---

### 5.1. Arquitetura de Contas, Sessões, Tokens e Chaves de API

O modelo de identidade separa rigorosamente **Utilizadores Humanos** de **Integrações Máquina-a-Máquina (M2M)**:

#### A. Contas de Utilizador e Sessões (Portal Web & App POS)
* **Registo & KYC (`users`):** Cada parceiro comercial possui uma conta `MERCHANT_ADMIN` associada a uma carteira (`wallets`) e número de NUIT/Alvará verificado pelo Grupo FixIT.
* **Fluxo de Sessão (`user_sessions`):**
  * **Login (`POST /api/v1/auth/login`):** Valida email/telefone + password (Argon2id) + código 2FA (TOTP opcional).
  * **Access Token (JWT):** Assinado com `RS256`, validade curta de **15 minutos**, contendo `sub` (user_id), `wallet_id`, `role` e `session_id`.
  * **Refresh Token:** Opaco, validade de **7 dias**, armazenado como hash SHA-256 na tabela `user_sessions`. A cada renovação (`POST /api/v1/auth/refresh`), ocorre *Refresh Token Rotation* (o token antigo é invalidado e um novo é emitido, bloqueando roubo de sessão).

#### B. Chaves de API e Scopes para a SDK (`api_credentials`)
No Portal do Desenvolvedor, o parceiro gera pares de chaves para dois ambientes isolados (**Sandbox** para testes gratuitos e **Production** para dinheiro real):
1. **Chave Pública (`Public Key`):**
   * Formato: `pk_test_kesh_...` (Sandbox) ou `pk_live_kesh_...` (Produção).
   * Uso: Identifica o comerciante e pode ser usada no Widget Frontend/Mobile para iniciar sessões de checkout.
2. **Chave Secreta (`Secret Key`):**
   * Formato: `sk_test_kesh_...` ou `sk_live_kesh_...`.
   * Uso: **Estritamente confidencial (apenas no servidor do parceiro).** Usada pela SDK Server-Side para assinar requisições com HMAC-SHA256.
3. **Segredo do Webhook (`Webhook Secret`):**
   * Formato: `whsec_kesh_...`.
   * Uso: Permite ao servidor do parceiro verificar matematicamente que uma notificação de pagamento veio realmente dos servidores do Grupo FixIT.
4. **Controlo de Permissões (`Scopes`):**
   * `voucher:redeem` — Permite aceitar e queimar KeshVouchers de clientes (ex.: Depósito em Casa de Apostas ou Checkout Online).
   * `voucher:issue` — Permite vender/emitir novos KeshVouchers descontando do saldo pré-pago (*Float*) do parceiro (ex.: Bancos, Supermercados, Carteiras Móveis).
   * `payout:create` — Permite converter prémios de utilizadores em códigos KeshVoucher para saque imediato.
   * `voucher:read` — Permite consultar o estado e validade de um voucher pelo número de série.

---

### 5.2. Protocolo de Segurança da SDK (Zero-Trust & Anti-Fraude)

Todas as chamadas feitas pela SDK Server-Side para a API do KeshVoucher implementam **5 camadas de proteção**:

1. **Assinatura Criptográfica de Payload (HMAC-SHA256):**
   A `Secret Key` nunca viaja na rede. Para cada requisição, a SDK constrói uma string canónica:
   $$\text{StringToSign} = \text{Timestamp} + \text{"."} + \text{HTTPMethod} + \text{"."} + \text{RequestPath} + \text{"."} + \text{RawBodyJSON}$$
   E calcula a assinatura:
   $$\text{Signature} = \text{HMAC\_SHA256}(\text{StringToSign}, \text{SecretKey})$$
2. **Proteção Contra Replay Attacks (`X-Kesh-Timestamp`):**
   O servidor Go verifica se o cabeçalho `X-Kesh-Timestamp` (Unix Epoch em segundos) está dentro de uma janela máxima de **$\pm 300\text{ segundos}$ (5 minutos)**. Qualquer requisição fora desta janela é rejeitada imediatamente com `401 Unauthorized`.
3. **Idempotência Estrita (`X-Idempotency-Key`):**
   A SDK gera ou exige um UUID v4 único por operação financeira. O backend guarda a resposta no Redis por **24 horas**. Se a internet do parceiro cair e a SDK repetir o pedido automaticamente (*Auto-Retry*), o voucher não dá erro de "já utilizado" — a API devolve exatamente o recibo original da primeira chamada.
4. **Validação Local de Luhn (Pré-voo na SDK):**
   Antes mesmo de fazer uma chamada de rede ao servidor, a SDK valida se o PIN de 16 dígitos digitado pelo utilizador respeita o checksum de Luhn, poupando largura de banda e bloqueando tentativas de adivinhação aleatória.
5. **IP Whitelisting & Rate Limiting no Redis:**
   Em produção, as chaves com escopo `voucher:issue` e `payout:create` só aceitam chamadas vindas dos IPs registados pelo parceiro na tabela `api_credentials`, além de limite de tentativas por IP/Carteira para travar ataques de força bruta.

---

### 5.3. Catálogo de Endpoints Expostos para a SDK

| Método & Endpoint | Escopo Necessário | Descrição Funcional |
| :--- | :--- | :--- |
| `POST /api/v1/sdk/checkout/sessions` | `voucher:redeem` | Cria uma `checkout_session` temporária (15 min) e devolve um `session_token` seguro para abrir o modal de pagamento no frontend/app do cliente. |
| `POST /api/v1/sdk/vouchers/redeem` | `voucher:redeem` | Resgata um KeshPin de 16 dígitos diretamente (Server-to-Server). Suporta **resgate total** ou **resgate parcial (Split)**, devolvendo o PIN de troco se o valor do voucher for superior à compra. |
| `POST /api/v1/sdk/vouchers/issue` | `voucher:issue` | Emite um novo KeshVoucher a partir do saldo (*Float*) do parceiro comercial (para revenda em apps bancárias, supermercados ou agentes integrados). |
| `POST /api/v1/sdk/payouts/voucher` | `payout:create` | Gera um KeshVoucher de prémio/saque (ex.: jogador sacou $5.000\text{ MZN}$ na casa de apostas) e envia opcionalmente o PIN direto por SMS para o cliente. |
| `GET /api/v1/sdk/vouchers/:serial` | `voucher:read` | Consulta metadados públicos (`status`, `initial_amount_cents`, `remaining_amount_cents`, `expires_at`) usando o número de série `KSH-...`. |
| `POST /api/v1/sdk/vouchers/refund` | `voucher:redeem` | Estorna um resgate efetuado pelo comerciante emitindo um novo KeshVoucher de reembolso para o consumidor. |
| `GET /api/v1/sdk/wallet/balance` | `voucher:read` | Consulta o saldo disponível em `Kesh` (centavos) na carteira comercial do parceiro. |

---

### 5.4. Fluxos de Integração (Resgate, Checkout Session e Venda)

#### Fluxo A: Checkout Seguro via Sessão (Web / App Mobile do Comerciante)
Ideal para lojas online e casas de apostas que não querem manusear o PIN diretamente no seu backend:
```
[Utilizador no Site de Apostas] 
   │ 1. Clica em "Depositar 500 MT com KeshVoucher"
   ▼
[Backend da Casa de Apostas (Usa SDK Server)]
   │ 2. Chama kesh.checkout.createSession({ amountCents: 50000, customerPhone: "25884..." })
   ▼
[API KeshVoucher (Grupo FixIT)]
   │ 3. Retorna { sessionId: "cs_live_98123", sessionToken: "tok_..." }
   ▼
[Widget Frontend KeshSDK no Site de Apostas]
   │ 4. Abre modal com sessionToken -> Cliente digita o PIN de 16 dígitos (ex: Voucher de 1.000 MT)
   ▼
[API KeshVoucher (Grupo FixIT)]
   ├─► 5a. Queima o PIN de 1.000 MT, credita 500 MT à Casa de Apostas
   ├─► 5b. Gera automaticamente um Novo KeshPin de Troco de 500 MT (exibido na tela + SMS)
   └─► 5c. Dispara Webhook assinado "voucher.redeemed" para o Backend da Casa de Apostas
```

#### Fluxo B: Venda / Emissão de Voucher via SDK (App de Banco, Carteira ou Agente Integrado)
Ideal para parceiros que vendem KeshVouchers aos seus próprios clientes:
1. O cliente no app do parceiro escolhe *"Comprar KeshVoucher de 200 MT"*.
2. O backend do parceiro debita a conta do cliente e chama na SDK:
   `kesh.vouchers.issue({ amountCents: 20000, buyerPhone: "258841234567", idempotencyKey: "order_9981" })`
3. A API do KeshVoucher deduz o valor (menos a comissão do parceiro) da carteira `wallet_id` do parceiro, gera o PIN de 16 dígitos + Número de Série e devolve para a SDK imprimir no recibo ou exibir no ecrã.

---

### 5.5. Arquitetura de Webhooks e Verificação de Assinatura

Para garantir que nenhuma transação se perde mesmo se o utilizador fechar o navegador a meio do pagamento, o KeshVoucher envia eventos HTTP `POST` para o `webhook_url` configurado pelo parceiro.

#### Cabeçalhos Enviados pelo KeshVoucher no Webhook:
```http
POST https://api.parceiro.co.mz/webhooks/keshvoucher HTTP/1.1
Content-Type: application/json
User-Agent: KeshVoucher-Webhook/1.0 (Grupo FixIT, Limitada)
X-Kesh-Event: voucher.redeemed
X-Kesh-Delivery-Id: evt_99481203-a81b-4c22
X-Kesh-Timestamp: 1793230000
X-Kesh-Signature: t=1793230000,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
```

#### Payload JSON do Evento (`voucher.redeemed`):
```json
{
  "event_id": "evt_99481203-a81b-4c22",
  "event_type": "voucher.redeemed",
  "created_at": "2026-10-29T00:25:00Z",
  "data": {
    "transaction_id": "tx_ksh_88219301",
    "merchant_reference": "DEP_USER_44912",
    "voucher_serial": "KSH-2026-00491822",
    "masked_pin": "****-****-****-8392",
    "voucher_initial_amount_cents": 100000,
    "amount_redeemed_cents": 35000,
    "fee_cents": 700,
    "net_credited_cents": 34300,
    "currency": "MZN",
    "was_split": true,
    "change_voucher": {
      "issued": true,
      "serial_number": "KSH-2026-00491823",
      "amount_cents": 65000,
      "sent_to_phone": "258841234567"
    }
  }
}
```

#### Política de Retentativas (Retry Backoff):
Se o servidor do parceiro não responder com HTTP `200 OK` ou `202 Accepted` em até 10 segundos, o worker em Go agenda retentativas automáticas na tabela `webhook_deliveries` nos intervalos: **30s, 2m, 15m, 1h, 6h e 24h**.

---

### 5.6. Exemplo de Implementação e Uso da SDK (`@grupofixit/keshvoucher-sdk`)

Abaixo está a interface de código que a IA deve gerar na pasta `/sdk-js` para os clientes do Grupo FixIT integrarem:

```typescript
// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher Official SDK

import { KeshServerClient } from '@grupofixit/keshvoucher-sdk';

// 1. Inicializar a SDK no Backend do Parceiro (Node.js / NestJS / Express / Next.js)
const kesh = new KeshServerClient({
  publicKey: process.env.KESH_PUBLIC_KEY!,     // pk_live_kesh_...
  secretKey: process.env.KESH_SECRET_KEY!,     // sk_live_kesh_...
  webhookSecret: process.env.KESH_WH_SECRET!,  // whsec_kesh_...
  environment: 'PRODUCTION',                   // 'SANDBOX' | 'PRODUCTION'
  timeoutMs: 10000,
});

// 2. Exemplo A: Resgatar um KeshVoucher (Depósito em Casa de Apostas com suporte a Troco/Split)
async function depositarComKesh(pinDigitado: string, valorDepositoMZN: number, telefoneCliente: string) {
  // Validação instantânea local (Algoritmo de Luhn) antes de chamar a rede
  if (!kesh.utils.isValidPinFormat(pinDigitado)) {
    throw new Error('O KeshPin introduzido é inválido. Verifique os 16 dígitos.');
  }

  const resultado = await kesh.vouchers.redeem({
    pin: pinDigitado,
    amountCents: valorDepositoMZN * 100, // Ex: 350 MZN -> 35000 centavos
    allowSplitChange: true,              // Se o PIN for de 1.000 MZN, gera troco de 650 MZN
    customerPhone: telefoneCliente,      // Recebe o novo PIN de troco por SMS
    merchantReference: `BET_DEP_${Date.now()}`,
  });

  console.log(`Depósito aprovado! Valor creditado: ${resultado.amountRedeemedCents / 100} Kesh`);

  if (resultado.changeVoucher) {
    console.log(`Troco gerado para o cliente! Novo PIN: ${resultado.changeVoucher.pin} (${resultado.changeVoucher.amountCents / 100} Kesh)`);
  }

  return resultado;
}

// 3. Exemplo B: Emitir/Vender um KeshVoucher ou Pagar Prémio (Saque Instantâneo)
async function pagarPremioEmKesh(valorPremioMZN: number, telefoneVencedor: string, idSaque: string) {
  const novoVoucher = await kesh.payouts.createVoucher({
    amountCents: valorPremioMZN * 100,
    recipientPhone: telefoneVencedor,
    voucherType: 'BET_PAYOUT',
    sendSms: true,
    idempotencyKey: `PAYOUT_${idSaque}`,
  });

  return {
    serial: novoVoucher.serialNumber,
    pin: novoVoucher.pin, // 16 dígitos prontos a usar ou levantar num agente
    expiresAt: novoVoucher.expiresAt,
  };
}

// 4. Exemplo C: Verificar Webhook Recebido do Grupo FixIT
function processarWebhookExpress(req: any, res: any) {
  const signature = req.headers['x-kesh-signature'];
  const rawBody = req.rawBody; // String JSON bruta

  try {
    const evento = kesh.webhooks.constructEvent(rawBody, signature);

    if (evento.event_type === 'voucher.redeemed') {
      // Creditar saldo ao utilizador na base de dados do parceiro de forma idempotente
      console.log('Voucher resgatado com sucesso:', evento.data.merchant_reference);
    }

    res.status(200).json({ received: true });
  } catch (err) {
    res.status(400).json({ error: 'Assinatura de Webhook inválida' });
  }
}
```