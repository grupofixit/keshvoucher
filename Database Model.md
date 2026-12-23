```sql
-- Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
-- Software Licenciado exclusivamente para Grupo FixIT, Limitada.
-- Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Contas de Utilizadores & Operadores (Admin FixIT, Comerciantes, Agentes, Desenvolvedores e Consumidores)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(60) UNIQUE,
    kesh_id VARCHAR(30) UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE,
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255),                       -- Bcrypt para portal Web
    ussd_pin_hash VARCHAR(64),                        -- SHA-256 para PIN de 4 dígitos USSD (*777#)
    bi_number VARCHAR(30),                            -- Documento de Identificação KYC (BI / Passaporte)
    birth_date VARCHAR(20),                           -- Data de Nascimento DD/MM/AAAA
    role VARCHAR(30) NOT NULL DEFAULT 'CONSUMER' CHECK (role IN ('SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'DEVELOPER', 'AUDITOR', 'CONSUMER')),
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    mfa_secret VARCHAR(100),
    failed_login_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    last_login_ip VARCHAR(45),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'PENDING_KYC', 'LOCKED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Gestão de Sessões e Refresh Tokens (Web, App POS e Portal do Parceiro)
CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(64) UNIQUE NOT NULL,   -- SHA-256 do Refresh Token rotativo
    device_fingerprint VARCHAR(255),
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Carteiras do Ecossistema (Agentes, Comerciantes, Consumidores, Custódia FixIT e Receita Operacional)
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    owner_name VARCHAR(150) NOT NULL,
    owner_type VARCHAR(30) NOT NULL CHECK (owner_type IN ('SYSTEM_ESCROW', 'AGENT', 'MERCHANT', 'CONSUMER', 'PROMO_ISSUER', 'SYSTEM_REVENUE')),
    phone_number VARCHAR(20) UNIQUE,
    balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'MZN',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Credenciais de API & SDK para Parceiros (Casas de Apostas, E-commerce, Supermercados)
CREATE TABLE IF NOT EXISTS api_credentials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    environment VARCHAR(15) NOT NULL CHECK (environment IN ('SANDBOX', 'PRODUCTION')),
    public_key VARCHAR(80) UNIQUE NOT NULL,           -- Ex: pk_live_kesh_98a7s9d87f...
    secret_key_hash VARCHAR(64) NOT NULL,             -- HMAC-SHA256 da sk_live_kesh_...
    webhook_secret VARCHAR(80) NOT NULL,              -- Ex: whsec_kesh_... (para assinar payloads de webhook)
    webhook_url TEXT,
    scopes TEXT[] NOT NULL DEFAULT '{voucher:redeem,voucher:status}',
    allowed_ips TEXT[] DEFAULT '{}',                  -- Whitelist de IPs do servidor do parceiro
    rate_limit_per_min INT NOT NULL DEFAULT 600,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabela Principal de Vouchers (KeshPins)
CREATE TABLE IF NOT EXISTS vouchers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    serial_number VARCHAR(32) UNIQUE NOT NULL,        -- Ex: KSH-2026-982341
    pin_hash VARCHAR(64) UNIQUE NOT NULL,             -- HMAC-SHA256 do PIN de 16 dígitos com Luhn
    masked_pin VARCHAR(25) NOT NULL,                  -- Ex: ****-****-****-4829
    voucher_type VARCHAR(30) NOT NULL CHECK (voucher_type IN ('STANDARD_KESH', 'GIFT_CARD', 'BET_PAYOUT', 'PROMO_REWARD')),
    initial_amount_cents BIGINT NOT NULL CHECK (initial_amount_cents > 0),
    remaining_amount_cents BIGINT NOT NULL CHECK (remaining_amount_cents >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'REDEEMED', 'SPLIT', 'FROZEN', 'CANCELLED', 'EXPIRED')),
    issued_by_wallet_id UUID REFERENCES wallets(id),
    parent_voucher_id UUID REFERENCES vouchers(id),   -- Rastreio genealógico quando um voucher gera troco (Split)
    buyer_phone VARCHAR(20),
    recipient_phone VARCHAR(20),
    metadata JSONB DEFAULT '{}'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL,
    redeemed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vouchers_pin_hash ON vouchers(pin_hash);
CREATE INDEX IF NOT EXISTS idx_vouchers_serial ON vouchers(serial_number);

-- 6. Livro-Razão Imutável (Double-Entry General Ledger)
CREATE TABLE IF NOT EXISTS ledger_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    tx_type VARCHAR(40) NOT NULL CHECK (tx_type IN (
        'AGENT_FLOAT_TOPUP', 'VOUCHER_ISSUE', 'VOUCHER_REDEEM_MERCHANT',
        'VOUCHER_SPLIT', 'VOUCHER_TO_MOBILE_MONEY', 'BETTING_PAYOUT_ISSUE', 'HOT_CANCEL_REFUND',
        'WALLET_TRANSFER', 'VOUCHER_TO_WALLET_DEPOSIT', 'AGENT_DIRECT_RECHARGE',
        'VOUCHER_REFUND', 'WALLET_TOPUP_PROVIDER', 'FEE_REVENUE', 'SETTLEMENT_PAYOUT',
        'VOUCHER_MERGE', 'VOUCHER_MERGE_TO_WALLET'
    )),
    debit_wallet_id UUID NOT NULL REFERENCES wallets(id),
    credit_wallet_id UUID NOT NULL REFERENCES wallets(id),
    voucher_id UUID REFERENCES vouchers(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
    external_provider VARCHAR(30),                    -- MPESA, EMOLA, MKESH, SIMOREDE, INTERNAL
    external_reference VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Eventos e Fila de Entrega de Webhooks (Garantia de Entrega com Retry Exponencial)
CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    credential_id UUID NOT NULL REFERENCES api_credentials(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL,                  -- Ex: voucher.redeemed, voucher.issued, payout.completed
    payload JSONB NOT NULL,
    signature VARCHAR(128) NOT NULL,                  -- HMAC-SHA256 no header X-Kesh-Signature
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED', 'DEAD_LETTER')),
    http_status_code INT,
    attempt_count INT NOT NULL DEFAULT 0,
    next_retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Sessões de Checkout Drop-in / Hosted
CREATE TABLE IF NOT EXISTS checkout_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_token VARCHAR(64) UNIQUE NOT NULL,
    credential_id UUID NOT NULL REFERENCES api_credentials(id) ON DELETE CASCADE,
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'MZN',
    customer_phone VARCHAR(20),
    merchant_reference VARCHAR(100),
    redirect_url TEXT,
    cancel_url TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'EXPIRED', 'FAILED')),
    redeemed_voucher_id UUID REFERENCES vouchers(id),
    change_voucher_id UUID REFERENCES vouchers(id),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Códigos Temporários de Depósito Assistido em Agentes (6 Dígitos - 1 Hora)
CREATE TABLE IF NOT EXISTS deposit_codes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(10) UNIQUE NOT NULL,
    credential_id UUID REFERENCES api_credentials(id) ON DELETE SET NULL,
    merchant_name VARCHAR(100) NOT NULL DEFAULT 'Parceiro KeshVoucher',
    customer_reference VARCHAR(100) NOT NULL,
    customer_phone VARCHAR(20),
    amount_cents BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'FULFILLED', 'EXPIRED', 'CANCELLED')),
    fulfilled_by_wallet_id UUID REFERENCES wallets(id),
    expires_at TIMESTAMPTZ NOT NULL,
    fulfilled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_deposit_codes_code ON deposit_codes(code);

-- 10. Tabela de Configuração de Taxas Operacionais (M-Pesa 3%, e-Mola 2.5%, etc.)
CREATE TABLE IF NOT EXISTS fee_configurations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider VARCHAR(30) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    fee_percentage NUMERIC(5,2) NOT NULL DEFAULT 3.00,
    fixed_fee_cents BIGINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Tabela de Rastreio do Kesh Arcade (1 Spin Diário + 1 Spin a cada 100 MT Queimados)
CREATE TABLE IF NOT EXISTS arcade_spins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_phone VARCHAR(20) UNIQUE NOT NULL,
    daily_spins_remaining INT NOT NULL DEFAULT 1,
    last_daily_spin_at TIMESTAMPTZ,
    burn_spins_accumulated INT NOT NULL DEFAULT 0,
    cents_burned_counter BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Registo Imutável de Auditoria de Acesso e Segurança FinTech
CREATE TABLE IF NOT EXISTS auth_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    identifier VARCHAR(150) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    ip_address VARCHAR(45),
    user_agent TEXT,
    device_fingerprint VARCHAR(255),
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices de Alta Concorrência para Livro-Razão e Utilizadores
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
CREATE INDEX IF NOT EXISTS idx_users_kesh_id ON users(kesh_id);
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_owner_type ON wallets(owner_type);
CREATE INDEX IF NOT EXISTS idx_ledger_debit_wallet ON ledger_transactions(debit_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_credit_wallet ON ledger_transactions(credit_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_voucher_id ON ledger_transactions(voucher_id);
CREATE INDEX IF NOT EXISTS idx_auth_audit_user ON auth_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_audit_created ON auth_audit_logs(created_at DESC);
```
