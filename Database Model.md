```sql
-- Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
-- Software Licenciado exclusivamente para Grupo FixIT, Limitada.
-- Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Contas de Utilizadores & Operadores (Admin FixIT, Comerciantes, Agentes, Desenvolvedores e Consumidores)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(60) UNIQUE,
    username_customized BOOLEAN NOT NULL DEFAULT FALSE,
    kesh_id VARCHAR(30) UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE,
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255),                                 -- Bcrypt para portal Web
    ussd_pin_hash VARCHAR(255),                                 -- Bcrypt para PIN de 4 dígitos USSD (*777#)
    tx_pin_hash VARCHAR(255),                                   -- Bcrypt para PIN geral de transações / NFC
    pin_send_hash VARCHAR(255),                                 -- Bcrypt para PIN específico de envio/transferência
    pin_card_hash VARCHAR(255),                                 -- Bcrypt para PIN específico do Cartão Virtual
    nfc_tap_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    require_pin_on_tap BOOLEAN NOT NULL DEFAULT TRUE,
    require_pin_normal BOOLEAN NOT NULL DEFAULT TRUE,           -- Exigir PIN em operações normais (<= 1.500,00 MT)
    require_pin_card BOOLEAN NOT NULL DEFAULT TRUE,             -- Exigir PIN em pagamentos com Cartão Virtual (<= 1.500,00 MT)
    require_pin_nfc BOOLEAN NOT NULL DEFAULT FALSE,             -- Exigir PIN em pagamentos NFC/Tap rápidos (<= 1.500,00 MT)
    limit_normal_cents BIGINT NOT NULL DEFAULT 10000000,        -- Limite por operação normal (padrão: 100.000,00 MT)
    limit_card_cents BIGINT NOT NULL DEFAULT 5000000,           -- Limite por operação Cartão Virtual (padrão: 50.000,00 MT)
    limit_nfc_cents BIGINT NOT NULL DEFAULT 150000,             -- Limite por operação NFC/Tap (padrão: 1.500,00 MT)
    bi_number VARCHAR(30),                                      -- Documento de Identificação KYC (BI / Passaporte)
    birth_date VARCHAR(20),                                     -- Data de Nascimento DD/MM/AAAA
    role VARCHAR(30) NOT NULL DEFAULT 'CONSUMER' CHECK (role IN ('SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'DEVELOPER', 'AUDITOR', 'CONSUMER')),
    account_type VARCHAR(30) NOT NULL DEFAULT 'PERSONAL',       -- PERSONAL, PRO, BUSINESS, VERIFIED_BUSINESS, AGENT, ENTERPRISE
    verification_badge VARCHAR(30) NOT NULL DEFAULT 'NONE',     -- NONE, IDENTITY_VERIFIED, PRO_VERIFIED, BUSINESS_VERIFIED
    verified_at TIMESTAMPTZ,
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
    refresh_token_hash VARCHAR(64) UNIQUE NOT NULL,             -- SHA-256 do Refresh Token rotativo
    device_fingerprint VARCHAR(255),
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Carteiras do Ecossistema (Agentes, Comerciantes, Consumidores, Grupos, Custódia FixIT e Receita Operacional)
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    parent_wallet_id UUID REFERENCES wallets(id),               -- Hierarquia Master-Agente -> Sub-Agente
    commission_bps BIGINT NOT NULL DEFAULT 0,                   -- Comissão inteira em basis points
    owner_name VARCHAR(150) NOT NULL,
    owner_type VARCHAR(30) NOT NULL CHECK (owner_type IN ('SYSTEM_ESCROW', 'AGENT', 'MERCHANT', 'CONSUMER', 'PROMO_ISSUER', 'SYSTEM_REVENUE', 'GROUP')),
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
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    environment VARCHAR(15) NOT NULL CHECK (environment IN ('SANDBOX', 'PRODUCTION')),
    public_key VARCHAR(80) UNIQUE NOT NULL,                     -- Ex: pk_live_kesh_98a7s9d87f...
    secret_key_hash VARCHAR(64) NOT NULL,                       -- HMAC-SHA256 da sk_live_kesh_...
    webhook_secret VARCHAR(80) NOT NULL,                        -- Ex: whsec_kesh_...
    webhook_url TEXT,
    scopes TEXT[] NOT NULL DEFAULT '{voucher:redeem,voucher:status}',
    allowed_ips TEXT[] DEFAULT '{}',
    rate_limit_per_min INT NOT NULL DEFAULT 600,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabela Principal de Vouchers (KeshPins, Gift Cards, Bilhetes de Evento & Cupões)
CREATE TABLE IF NOT EXISTS vouchers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    serial_number VARCHAR(32) UNIQUE NOT NULL,                  -- Ex: KSH-2026-982341
    pin_hash VARCHAR(64) UNIQUE NOT NULL,                       -- HMAC-SHA256 do PIN de 16 dígitos com Luhn
    masked_pin VARCHAR(25) NOT NULL,                            -- Ex: ****-****-****-4829
    voucher_type VARCHAR(30) NOT NULL CHECK (voucher_type IN ('STANDARD_KESH', 'GIFT_CARD', 'BET_PAYOUT', 'PROMO_REWARD', 'EVENT_TICKET', 'COUPON')),
    initial_amount_cents BIGINT NOT NULL CHECK (initial_amount_cents > 0),
    remaining_amount_cents BIGINT NOT NULL CHECK (remaining_amount_cents >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'REDEEMED', 'SPLIT', 'FROZEN', 'CANCELLED', 'EXPIRED')),
    issued_by_wallet_id UUID REFERENCES wallets(id),
    parent_voucher_id UUID REFERENCES vouchers(id),             -- Rastreio genealógico em Split/Troco
    locked_merchant_wallet_id UUID REFERENCES wallets(id),      -- Restrição opcional a comerciante específico
    allowed_category VARCHAR(50),                               -- Restrição opcional por categoria
    batch_id UUID,                                              -- Lote de emissão em massa (voucher_batches)
    buyer_phone VARCHAR(20),
    recipient_phone VARCHAR(20),
    metadata JSONB DEFAULT '{}'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL,
    redeemed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT vouchers_remaining_lte_initial_check CHECK (remaining_amount_cents <= initial_amount_cents)
);

-- 6. Livro-Razão Imutável (Double-Entry General Ledger)
CREATE TABLE IF NOT EXISTS ledger_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    tx_type VARCHAR(40) NOT NULL CHECK (tx_type IN (
        'AGENT_FLOAT_TOPUP', 'VOUCHER_ISSUE', 'VOUCHER_REDEEM_MERCHANT',
        'VOUCHER_SPLIT', 'VOUCHER_TO_MOBILE_MONEY', 'BETTING_PAYOUT_ISSUE', 'HOT_CANCEL_REFUND',
        'WALLET_TRANSFER', 'VOUCHER_TO_WALLET_DEPOSIT', 'AGENT_DIRECT_RECHARGE',
        'VOUCHER_REFUND', 'WALLET_TOPUP_PROVIDER', 'FEE_REVENUE', 'SETTLEMENT_PAYOUT',
        'VOUCHER_MERGE', 'VOUCHER_MERGE_TO_WALLET', 'STORE_PAYMENT_TOKEN', 'MERCHANT_TOPUP_PARTNER',
        'SUBAGENT_FLOAT_TRANSFER', 'BATCH_VOUCHER_ISSUE',
        'BREAKAGE_REVENUE', 'WALLET_CASHOUT', 'SUPPLIER_PAYMENT',
        'CARD_PAYMENT_APPROVED', 'HANDSHAKE_TRANSFER', 'STORE_TOKEN_REFUND',
        'GROUP_DEPOSIT', 'GROUP_WITHDRAWAL', 'ESCROW_LOCK', 'ESCROW_RELEASE', 'ESCROW_REFUND', 'BILL_PAYMENT'
    )),
    debit_wallet_id UUID NOT NULL REFERENCES wallets(id),
    credit_wallet_id UUID NOT NULL REFERENCES wallets(id),
    voucher_id UUID REFERENCES vouchers(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
    external_provider VARCHAR(30),                              -- MPESA, EMOLA, MKESH, SIMOREDE, INTERNAL
    external_reference VARCHAR(100),
    purpose TEXT DEFAULT '',
    tx_fingerprint VARCHAR(64),
    channel VARCHAR(20) NOT NULL DEFAULT 'WEB',
    location_hint VARCHAR(120) DEFAULT 'Moçambique',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Eventos e Fila de Entrega de Webhooks (Garantia de Entrega com Retry Exponencial)
CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    credential_id UUID NOT NULL REFERENCES api_credentials(id) ON DELETE RESTRICT,
    event_type VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    signature VARCHAR(128) NOT NULL,                            -- HMAC-SHA256 no header X-Kesh-Signature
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
    credential_id UUID NOT NULL REFERENCES api_credentials(id) ON DELETE RESTRICT,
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

-- 10. Tabela de Configuração de Taxas Operacionais (M-Pesa 3%, e-Mola 2.5%, etc.)
CREATE TABLE IF NOT EXISTS fee_configurations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider VARCHAR(30) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    fee_percentage NUMERIC(5,2) NOT NULL DEFAULT 3.00 CHECK (fee_percentage >= 0 AND fee_percentage <= 100),
    fixed_fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (fixed_fee_cents >= 0),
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

-- 13. Pedidos de Depósito / Cash-In (Top-Up via M-Pesa, e-Mola, mKesh, SIMOrede)
CREATE TABLE IF NOT EXISTS topup_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    provider VARCHAR(30) NOT NULL CHECK (provider IN ('MPESA', 'EMOLA', 'MKESH', 'SIMOREDE', 'AGENT_CASH', 'KESH_PIN')),
    source_phone VARCHAR(20),
    payment_reference VARCHAR(100) UNIQUE,
    external_reference VARCHAR(100),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
    net_credited_cents BIGINT NOT NULL CHECK (net_credited_cents > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'MZN',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED', 'EXPIRED')),
    failure_reason TEXT,
    confirmed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Lotes de Liquidação D+1 (Settlement & Clearing)
CREATE TABLE IF NOT EXISTS settlement_batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    settlement_date DATE NOT NULL UNIQUE,
    total_gross_cents BIGINT NOT NULL DEFAULT 0 CHECK (total_gross_cents >= 0),
    total_fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (total_fee_cents >= 0),
    total_net_cents BIGINT NOT NULL DEFAULT 0 CHECK (total_net_cents >= 0),
    tx_count INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PROCESSING', 'COMPLETED', 'FAILED')),
    executed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    summary JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Tokens / QR Minimalistas para Pagamento em Loja
CREATE TABLE IF NOT EXISTS payment_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    token_code VARCHAR(20) UNIQUE NOT NULL,
    qr_payload TEXT NOT NULL,
    payer_wallet_id UUID REFERENCES wallets(id),
    merchant_wallet_id UUID REFERENCES wallets(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    fee_cents BIGINT NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
    net_credited_cents BIGINT NOT NULL DEFAULT 0 CHECK (net_credited_cents >= 0),
    purpose TEXT NOT NULL DEFAULT 'Pagamento de produtos/serviços',
    source_type VARCHAR(20) NOT NULL DEFAULT 'WALLET' CHECK (source_type IN ('WALLET', 'VOUCHER')),
    source_voucher_serial VARCHAR(32),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONSUMED', 'EXPIRED', 'CANCELLED')),
    consumed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Reservas de Two-Phase Commit (2PC) para Vouchers
CREATE TABLE IF NOT EXISTS voucher_holds (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    voucher_id UUID NOT NULL REFERENCES vouchers(id),
    merchant_wallet_id UUID NOT NULL REFERENCES wallets(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'HELD' CHECK (status IN ('HELD', 'COMMITTED', 'RELEASED', 'EXPIRED')),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

-- 17. Lotes de Emissão em Massa (Batch Minting) com payload encriptado AES-256-GCM
CREATE TABLE IF NOT EXISTS voucher_batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_name VARCHAR(150) NOT NULL,
    issuer_wallet_id UUID NOT NULL REFERENCES wallets(id),
    voucher_type VARCHAR(30) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0 AND quantity <= 5000),
    unit_amount_cents BIGINT NOT NULL CHECK (unit_amount_cents > 0),
    total_amount_cents BIGINT NOT NULL CHECK (total_amount_cents > 0),
    encrypted_payload TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Links de Pagamento Rápido (Payment Links)
CREATE TABLE IF NOT EXISTS payment_links (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug VARCHAR(40) UNIQUE NOT NULL,
    merchant_wallet_id UUID NOT NULL REFERENCES wallets(id),
    title VARCHAR(150) NOT NULL,
    description TEXT DEFAULT '',
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAID','EXPIRED','CANCELLED')),
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Pedidos Maker-Checker (Aprovação Dupla para Operações Críticas)
CREATE TABLE IF NOT EXISTS maker_checker_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    action_type VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    reason TEXT NOT NULL,
    maker_user_id UUID NOT NULL REFERENCES users(id),
    checker_user_id UUID REFERENCES users(id),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
    checker_note TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at TIMESTAMPTZ
);

-- 20. Cartão Virtual Exclusivo KeshVoucher (Barcode + NFC + Código de Carteira)
CREATE TABLE IF NOT EXISTS virtual_cards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    card_number VARCHAR(20) UNIQUE NOT NULL,
    barcode_value VARCHAR(32) UNIQUE NOT NULL,
    cardholder_name VARCHAR(150) NOT NULL,
    nfc_tag VARCHAR(64) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'BLOCKED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Pedidos de Aprovação In-App (estilo Capitec) para Pagamentos com Cartão Virtual
CREATE TABLE IF NOT EXISTS card_payment_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    card_id UUID NOT NULL REFERENCES virtual_cards(id) ON DELETE RESTRICT,
    payer_wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    merchant_wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    merchant_name VARCHAR(150) NOT NULL,
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    purpose TEXT NOT NULL DEFAULT 'Pagamento com Cartão Virtual Kesh',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED', 'EXPIRED')),
    resolved_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. Notificações do Ecossistema KeshVoucher
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(30) NOT NULL DEFAULT 'TRANSACTION',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. Protocolo Handshake de Duas Fases para Transferências e Pagamentos Seguros
CREATE TABLE IF NOT EXISTS tx_handshakes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    payer_wallet_id UUID REFERENCES wallets(id),
    receiver_wallet_id UUID REFERENCES wallets(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    purpose TEXT NOT NULL DEFAULT '',
    channel VARCHAR(20) NOT NULL DEFAULT 'WEB',
    status VARCHAR(20) NOT NULL CHECK (status IN ('INITIATED','BOTH_VERIFIED','COMMITTED','ABORTED')),
    failure_reason TEXT DEFAULT '',
    tx_fingerprint VARCHAR(64) DEFAULT '',
    ledger_tx_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    committed_at TIMESTAMPTZ
);

-- 24. Linha do Tempo / Rastreio Auditável de Transações
CREATE TABLE IF NOT EXISTS tx_tracking_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_id UUID,
    handshake_id UUID REFERENCES tx_handshakes(id) ON DELETE CASCADE,
    step_order INT NOT NULL,
    step_code VARCHAR(40) NOT NULL,
    title VARCHAR(150) NOT NULL,
    detail TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'DONE' CHECK (status IN ('DONE','PENDING','FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. Sessões de Pagamento por Aproximação (Proximity / Tap)
CREATE TABLE IF NOT EXISTS proximity_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_code VARCHAR(20) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    display_name VARCHAR(150) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'CONSUMER',
    mode VARCHAR(10) NOT NULL DEFAULT 'RECEIVE' CHECK (mode IN ('RECEIVE','SEND')),
    amount_cents BIGINT NOT NULL DEFAULT 0,
    purpose TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING','COMPLETED','EXPIRED','CANCELLED')),
    matched_tx_id UUID,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. Contactos & Favoritos P2P do Utilizador
CREATE TABLE IF NOT EXISTS contacts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contact_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    display_name VARCHAR(150) NOT NULL,
    identifier VARCHAR(80) NOT NULL,
    phone_number VARCHAR(20),
    kesh_id VARCHAR(30),
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, identifier)
);

-- 27. Grupos & Carteiras Partilhadas (Xitique / Família / Amigos / Trabalho)
CREATE TABLE IF NOT EXISTS wallet_groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    creator_user_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(120) NOT NULL,
    group_type VARCHAR(30) NOT NULL DEFAULT 'FAMILY' CHECK (group_type IN ('FAMILY','FRIENDS','WORK','OTHER')),
    withdraw_rule VARCHAR(30) NOT NULL DEFAULT 'APPROVAL_REQUIRED' CHECK (withdraw_rule IN ('ALL','APPROVAL_REQUIRED')),
    invite_code VARCHAR(20) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 28. Membros das Carteiras de Grupo
CREATE TABLE IF NOT EXISTS wallet_group_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES wallet_groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('OWNER','ADMIN','MEMBER')),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PENDING')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(group_id, user_id)
);

-- 29. Pedidos de Levantamento de Carteiras de Grupo
CREATE TABLE IF NOT EXISTS group_withdraw_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES wallet_groups(id) ON DELETE CASCADE,
    requester_user_id UUID NOT NULL REFERENCES users(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    purpose TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','DECLINED')),
    decided_by_user_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at TIMESTAMPTZ
);

-- 30. Encomendas com Pagamento Protegido (Escrow P2P / Comércio Seguro)
CREATE TABLE IF NOT EXISTS escrow_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    buyer_user_id UUID NOT NULL REFERENCES users(id),
    buyer_wallet_id UUID NOT NULL REFERENCES wallets(id),
    seller_user_id UUID NOT NULL REFERENCES users(id),
    seller_wallet_id UUID NOT NULL REFERENCES wallets(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    title VARCHAR(150) NOT NULL,
    conditions TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED','FUNDED','RELEASED','DISPUTED','REFUNDED')),
    dispute_reason TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 31. Catálogo de Fornecedores de Serviços & Contas (Bill Pay Moçambique)
CREATE TABLE IF NOT EXISTS bill_providers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    category VARCHAR(40) NOT NULL,
    account_label VARCHAR(80) NOT NULL,
    min_cents BIGINT NOT NULL DEFAULT 1000,
    max_cents BIGINT NOT NULL DEFAULT 5000000,
    fee_cents BIGINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO bill_providers (code, name, category, account_label) VALUES
    ('EDM_CREDELEC', 'Credelec EDM', 'Energia', 'Nº Contador 11 dígitos'),
    ('FIPAG_AGUA', 'FIPAG Água', 'Água', 'Nº Contrato'),
    ('DSTV_MZ', 'DStv Moçambique', 'TV', 'Smartcard'),
    ('GOTV_MZ', 'GOtv Moçambique', 'TV', 'IUC'),
    ('ZAP_TV', 'ZAP Satélite', 'TV', 'Cartão ZAP'),
    ('VODACOM_AIRTIME', 'Recarga Vodacom', 'Telecom', 'Telemóvel 84/85'),
    ('MOVITEL_AIRTIME', 'Recarga Movitel', 'Telecom', 'Telemóvel 86/87'),
    ('TMCEL_AIRTIME', 'Recarga TMcel', 'Telecom', 'Telemóvel 82/83')
ON CONFLICT (code) DO NOTHING;

-- 32. Registo de Pagamentos de Contas e Serviços (Bill Payments)
CREATE TABLE IF NOT EXISTS bill_payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    provider_code VARCHAR(40) NOT NULL,
    account_number VARCHAR(60) NOT NULL,
    customer_name VARCHAR(150) NOT NULL,
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    fee_cents BIGINT NOT NULL DEFAULT 0,
    receipt_token VARCHAR(80) NOT NULL,
    ledger_tx_id UUID REFERENCES ledger_transactions(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices de Alta Concorrência, Livro-Razão, Expiração, KeshPocket, Grupos, Escrow e Bill Pay
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
CREATE INDEX IF NOT EXISTS idx_users_kesh_id ON users(kesh_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_revoked ON user_sessions(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_owner_type ON wallets(owner_type);
CREATE INDEX IF NOT EXISTS idx_vouchers_pin_hash ON vouchers(pin_hash);
CREATE INDEX IF NOT EXISTS idx_vouchers_serial ON vouchers(serial_number);
CREATE INDEX IF NOT EXISTS idx_vouchers_status_expires ON vouchers(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_vouchers_batch_id ON vouchers(batch_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_issued_by_wallet ON vouchers(issued_by_wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vouchers_buyer_phone ON vouchers(buyer_phone);
CREATE INDEX IF NOT EXISTS idx_vouchers_recipient_phone ON vouchers(recipient_phone);
CREATE INDEX IF NOT EXISTS idx_ledger_debit_wallet ON ledger_transactions(debit_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_credit_wallet ON ledger_transactions(credit_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_voucher_id ON ledger_transactions(voucher_id);
CREATE INDEX IF NOT EXISTS idx_ledger_created_at ON ledger_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkout_status_expires ON checkout_sessions(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_webhook_status_retry ON webhook_deliveries(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_deposit_codes_code ON deposit_codes(code);
CREATE INDEX IF NOT EXISTS idx_deposit_codes_status_expires ON deposit_codes(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_audit_user ON auth_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_audit_created ON auth_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_topup_orders_wallet_created ON topup_orders(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_topup_orders_status_expires ON topup_orders(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_payment_tokens_code ON payment_tokens(token_code);
CREATE INDEX IF NOT EXISTS idx_payment_tokens_merchant ON payment_tokens(merchant_wallet_id, consumed_at DESC);
CREATE INDEX IF NOT EXISTS idx_voucher_holds_voucher ON voucher_holds(voucher_id);
CREATE INDEX IF NOT EXISTS idx_voucher_holds_status_expires ON voucher_holds(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_payment_links_slug ON payment_links(slug);
CREATE INDEX IF NOT EXISTS idx_payment_links_merchant ON payment_links(merchant_wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_maker_checker_status ON maker_checker_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_card_req_payer_status ON card_payment_requests(payer_wallet_id, status);
CREATE INDEX IF NOT EXISTS idx_card_req_merchant ON card_payment_requests(merchant_wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_handshakes_payer ON tx_handshakes(payer_wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_tracking_tx ON tx_tracking_events(transaction_id, step_order);
CREATE INDEX IF NOT EXISTS idx_proximity_sessions_status_expires ON proximity_sessions(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id, is_favorite DESC, display_name ASC);
CREATE INDEX IF NOT EXISTS idx_wallet_groups_creator ON wallet_groups(creator_user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_groups_wallet ON wallet_groups(wallet_id);
CREATE INDEX IF NOT EXISTS idx_wallet_group_members_user ON wallet_group_members(user_id, status);
CREATE INDEX IF NOT EXISTS idx_wallet_group_members_group ON wallet_group_members(group_id, status);
CREATE INDEX IF NOT EXISTS idx_group_withdraw_req_group_status ON group_withdraw_requests(group_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_escrow_orders_buyer ON escrow_orders(buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_escrow_orders_seller ON escrow_orders(seller_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_escrow_orders_status ON escrow_orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bill_payments_user_created ON bill_payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bill_payments_wallet_created ON bill_payments(wallet_id, created_at DESC);
```
