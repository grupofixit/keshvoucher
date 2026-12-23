<!--
Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
Software Licenciado exclusivamente para Grupo FixIT, Limitada.
Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)
-->

# KESHVOUCHER — Guia Operacional do MVP (Moçambique)

**Propriedade e Licenciamento:**  
Este software e toda a sua documentação são propriedade exclusiva e licenciados para **Grupo FixIT, Limitada**.  
**Contacto Oficial:** `dev@grupofixit.co.mz`  
**Moeda Base:** Metical (`MZN`) | **Moeda Virtual:** `Kesh` ($1\text{ Kesh} = 1\text{ MZN}$)

---

## 1. Estrutura do Ecossistema

```
KeshVoucher/
├── setup_windows.ps1              # Script mestre de automação no Windows Nativo
├── start_backend.ps1              # Script de inicialização da API em Go (:8080)
├── start_portal.ps1               # Script de inicialização do Portal Next.js (:3000)
├── Database Model.md              # Esquema relacional PostgreSQL
├── KeshVoucher Specs.md           # Especificação arquitetural e de negócios
│
├── backend/                       # MÓDULO 1: Core API & Switch Financeiro (Go)
│   ├── cmd/server/main.go         # Servidor HTTP Chi, CORS e Graceful Shutdown
│   ├── internal/
│   │   ├── auth/                  # Sessões, JWT rotativo e Autenticação M2M HMAC-SHA256
│   │   ├── config/                # Carregamento de variáveis de ambiente
│   │   ├── database/              # Pool pgx/v5, migrations e seeds automáticos
│   │   ├── providers/             # M-Pesa, e-Mola, mKesh e Conta Móvel (SIMOrede)
│   │   ├── ussd/                  # Gateway USSD nacional (*777#)
│   │   ├── voucher/               # Gerador Luhn (16 dígitos), Split/Troco, Checkout
│   │   └── webhooks/              # Fila assíncrona com retry backoff exponencial
│
├── sdk-js/                        # MÓDULO 2: SDK Oficial (@grupofixit/keshvoucher-sdk)
│   ├── src/
│   │   ├── index.ts               # Ponto de entrada unificado
│   │   ├── server.ts              # KeshServerClient para Node.js (assinatura HMAC)
│   │   ├── widget.ts              # KeshCheckoutWidget (Drop-in Modal)
│   │   ├── utils.ts               # Validador de Luhn e formatador XXXX-XXXX-XXXX-XXXX
│   │   └── types.ts               # Tipagens estritas TypeScript
│
└── web-portal/                    # MÓDULO 3: Frontend Unificado & Simuladores (Next.js)
    ├── app/                       # App Router Next.js 14 + Tailwind CSS
    └── components/
        ├── Header.tsx             # Navegação e status dos serviços
        ├── BackofficeFixIT.tsx    # Custódia Escrow, Auditoria Ledger e Hot-Cancel
        ├── DeveloperPortal.tsx    # Chaves de API, Webhook tester e exemplos de código
        ├── AgentPOSTerminal.tsx   # Emissão em banca/mercearia e talão térmico
        ├── BettingSimulator.tsx   # FixBet Moçambique com Split / Troco automático
        └── USSDSimulator.tsx      # Telemóvel interativo com teclado e visor LCD (*777#)
```

---

## 2. Como Rodar o Projeto no Windows 10/11 Nativo

### Passo 1: Executar o Setup Automático
Abra o **PowerShell** no diretório do projeto e execute:
```powershell
.\setup_windows.ps1
```

O script irá:
1. Validar Go e Node.js.
2. Conectar ao PostgreSQL em `localhost:5432` e criar a base de dados `keshvoucher_db` caso não exista.
3. Gerar os ficheiros `.env` e `.env.local` com as chaves mestre e segredos de HMAC.

### Passo 2: Iniciar a API em Go (Terminal 1)
```powershell
.\start_backend.ps1
```
> A API estará operacional em `http://localhost:8080` com endpoints para `/health`, `/api/v1/sdk/*`, `/api/v1/vouchers/*`, `/api/v1/checkout/*` e `/api/v1/ussd/callback`.

### Passo 3: Iniciar o Portal Web (Terminal 2)
```powershell
cd web-portal
npm install
npm run dev
```
> Abra o navegador em `http://localhost:3000` para aceder a todas as 5 secções do MVP.

---

## 3. Garantias de Segurança Criptográfica e Financeira

1. **Validação de Luhn Pré-Voo:** O 16º dígito de qualquer KeshPin é verificado instantaneamente no cliente/USSD antes de qualquer chamada ao banco de dados.
2. **Zero Plaintext:** PINs nunca são gravados em texto limpo. A busca O(1) é feita através do hash HMAC-SHA256 (`pin_hash`).
3. **Double-Entry Append-Only:** Todas as transações debitam e creditam carteiras dentro de transações `BEGIN ... COMMIT` com bloqueio pessimista `SELECT ... FOR UPDATE`.
4. **Resgate com Troco Automático (Split):** Ao pagar 300 MT com um voucher de 1.000 MT, a transação original é marcada como `SPLIT` e um novo PIN de troco de 700 MT é emitido automaticamente.

