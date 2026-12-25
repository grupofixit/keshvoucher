// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package database

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

//go:embed sql/002_verifiable_ledger.sql
var verifiableLedgerSQL string

const SchemaSQL = `
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Contas de Utilizadores, Consumidores & Operadores
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(60) UNIQUE,
    kesh_id VARCHAR(30) UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE,
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    ussd_pin_hash VARCHAR(255),
    bi_number VARCHAR(30),
    birth_date VARCHAR(20),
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

-- Garantir colunas adicionais para bases de dados já existentes
ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(60) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS username_customized BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS kesh_id VARCHAR(30) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bi_number VARCHAR(30);
ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_date VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS ussd_pin_hash VARCHAR(255);
ALTER TABLE users ALTER COLUMN ussd_pin_hash TYPE VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(45);
ALTER TABLE users ADD COLUMN IF NOT EXISTS tx_pin_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_send_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_card_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS nfc_tap_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS require_pin_on_tap BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS require_pin_normal BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS require_pin_card BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS require_pin_nfc BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS limit_normal_cents BIGINT NOT NULL DEFAULT 10000000;
ALTER TABLE users ADD COLUMN IF NOT EXISTS limit_card_cents BIGINT NOT NULL DEFAULT 5000000;
ALTER TABLE users ADD COLUMN IF NOT EXISTS limit_nfc_cents BIGINT NOT NULL DEFAULT 150000;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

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
CREATE INDEX IF NOT EXISTS idx_auth_audit_user ON auth_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_audit_created ON auth_audit_logs(created_at DESC);

-- 2. Gestão de Sessões e Refresh Tokens
CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(64) UNIQUE NOT NULL,
    device_fingerprint VARCHAR(255),
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Carteiras do Ecossistema
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    owner_name VARCHAR(150) NOT NULL,
    owner_type VARCHAR(30) NOT NULL CHECK (owner_type IN ('SYSTEM_ESCROW', 'AGENT', 'MERCHANT', 'CONSUMER', 'PROMO_ISSUER', 'SYSTEM_REVENUE', 'GROUP')),
    phone_number VARCHAR(20) UNIQUE,
    balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'MZN',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Credenciais de API & SDK para Parceiros
CREATE TABLE IF NOT EXISTS api_credentials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    environment VARCHAR(15) NOT NULL CHECK (environment IN ('SANDBOX', 'PRODUCTION')),
    public_key VARCHAR(80) UNIQUE NOT NULL,
    secret_key_hash VARCHAR(64) NOT NULL,
    webhook_secret VARCHAR(80) NOT NULL,
    webhook_url TEXT,
    scopes TEXT[] NOT NULL DEFAULT '{voucher:redeem,voucher:status}',
    allowed_ips TEXT[] DEFAULT '{}',
    rate_limit_per_min INT NOT NULL DEFAULT 600,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabela Principal de Vouchers
CREATE TABLE IF NOT EXISTS vouchers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    serial_number VARCHAR(32) UNIQUE NOT NULL,
    pin_hash VARCHAR(64) UNIQUE NOT NULL,
    masked_pin VARCHAR(25) NOT NULL,
    voucher_type VARCHAR(30) NOT NULL CHECK (voucher_type IN ('STANDARD_KESH', 'GIFT_CARD', 'BET_PAYOUT', 'PROMO_REWARD', 'EVENT_TICKET', 'COUPON')),
    initial_amount_cents BIGINT NOT NULL CHECK (initial_amount_cents > 0),
    remaining_amount_cents BIGINT NOT NULL CHECK (remaining_amount_cents >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'REDEEMED', 'SPLIT', 'FROZEN', 'CANCELLED', 'EXPIRED')),
    issued_by_wallet_id UUID REFERENCES wallets(id),
    parent_voucher_id UUID REFERENCES vouchers(id),
    buyer_phone VARCHAR(20),
    recipient_phone VARCHAR(20),
    metadata JSONB DEFAULT '{}'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL,
    redeemed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vouchers_pin_hash ON vouchers(pin_hash);
CREATE INDEX IF NOT EXISTS idx_vouchers_serial ON vouchers(serial_number);

-- 6. Livro-Razão Imutável
CREATE TABLE IF NOT EXISTS ledger_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    tx_type VARCHAR(40) NOT NULL CHECK (tx_type IN (
        'AGENT_FLOAT_TOPUP', 'VOUCHER_ISSUE', 'VOUCHER_REDEEM_MERCHANT',
        'VOUCHER_SPLIT', 'VOUCHER_TO_MOBILE_MONEY', 'BETTING_PAYOUT_ISSUE', 'HOT_CANCEL_REFUND'
    )),
    debit_wallet_id UUID NOT NULL REFERENCES wallets(id),
    credit_wallet_id UUID NOT NULL REFERENCES wallets(id),
    voucher_id UUID REFERENCES vouchers(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    fee_cents BIGINT NOT NULL DEFAULT 0,
    external_provider VARCHAR(30),
    external_reference VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Eventos e Fila de Entrega de Webhooks
CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    credential_id UUID NOT NULL REFERENCES api_credentials(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    signature VARCHAR(128) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED', 'DEAD_LETTER')),
    http_status_code INT,
    attempt_count INT NOT NULL DEFAULT 0,
    next_retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Checkout Sessions para Drop-in e Hosted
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

-- 9. Códigos Temporários de Depósito (6 Dígitos - 1 Hora) para Agentes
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

-- Atualização e harmonização de constraints para suportar perfis FinTech e Consumidor
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS', 'DEVELOPER', 'AUDITOR', 'CONSUMER'));

ALTER TABLE wallets DROP CONSTRAINT IF EXISTS wallets_owner_type_check;
ALTER TABLE wallets ADD CONSTRAINT wallets_owner_type_check CHECK (owner_type IN ('SYSTEM_ESCROW', 'AGENT', 'MERCHANT', 'CONSUMER', 'PROMO_ISSUER', 'SYSTEM_REVENUE', 'GROUP'));

ALTER TABLE vouchers DROP CONSTRAINT IF EXISTS vouchers_voucher_type_check;
ALTER TABLE vouchers ADD CONSTRAINT vouchers_voucher_type_check CHECK (voucher_type IN ('STANDARD_KESH', 'GIFT_CARD', 'BET_PAYOUT', 'PROMO_REWARD', 'EVENT_TICKET', 'COUPON'));

ALTER TABLE checkout_sessions DROP CONSTRAINT IF EXISTS checkout_sessions_status_check;
ALTER TABLE checkout_sessions ADD CONSTRAINT checkout_sessions_status_check CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'EXPIRED', 'FAILED'));

ALTER TABLE ledger_transactions DROP CONSTRAINT IF EXISTS ledger_transactions_tx_type_check;
ALTER TABLE ledger_transactions ADD CONSTRAINT ledger_transactions_tx_type_check CHECK (tx_type IN (
    'AGENT_FLOAT_TOPUP', 'VOUCHER_ISSUE', 'VOUCHER_REDEEM_MERCHANT',
    'VOUCHER_SPLIT', 'VOUCHER_TO_MOBILE_MONEY', 'BETTING_PAYOUT_ISSUE', 'HOT_CANCEL_REFUND',
    'WALLET_TRANSFER', 'VOUCHER_TO_WALLET_DEPOSIT', 'AGENT_DIRECT_RECHARGE',
    'VOUCHER_REFUND', 'WALLET_TOPUP_PROVIDER', 'FEE_REVENUE', 'SETTLEMENT_PAYOUT',
    'VOUCHER_MERGE', 'VOUCHER_MERGE_TO_WALLET', 'STORE_PAYMENT_TOKEN', 'MERCHANT_TOPUP_PARTNER',
    'SUBAGENT_FLOAT_TRANSFER', 'BATCH_VOUCHER_ISSUE',
    'BREAKAGE_REVENUE', 'WALLET_CASHOUT', 'SUPPLIER_PAYMENT',
    'CARD_PAYMENT_APPROVED', 'HANDSHAKE_TRANSFER', 'STORE_TOKEN_REFUND',
    'GROUP_DEPOSIT', 'GROUP_WITHDRAWAL', 'ESCROW_LOCK', 'ESCROW_RELEASE', 'ESCROW_REFUND', 'BILL_PAYMENT'
));

-- 26. Contactos & Favoritos P2P do Utilizador
CREATE TABLE IF NOT EXISTS contacts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contact_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    display_name VARCHAR(150) NOT NULL DEFAULT '',
    identifier VARCHAR(80) NOT NULL DEFAULT '',
    phone_number VARCHAR(20),
    kesh_id VARCHAR(30),
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, identifier)
);
ALTER TABLE contacts ALTER COLUMN display_name SET DEFAULT '';
ALTER TABLE contacts ALTER COLUMN identifier SET DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS public_discoverable BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS private_audit_seal TEXT DEFAULT '';
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id, is_favorite DESC, display_name ASC);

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
CREATE INDEX IF NOT EXISTS idx_wallet_groups_creator ON wallet_groups(creator_user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_groups_wallet ON wallet_groups(wallet_id);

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
CREATE INDEX IF NOT EXISTS idx_wallet_group_members_user ON wallet_group_members(user_id, status);
CREATE INDEX IF NOT EXISTS idx_wallet_group_members_group ON wallet_group_members(group_id, status);

-- 29. Pedidos de Levantamento de Carteiras de Grupo
CREATE TABLE IF NOT EXISTS group_withdraw_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES wallet_groups(id) ON DELETE CASCADE,
    requester_user_id UUID NOT NULL REFERENCES users(id),
    requester_wallet_id UUID REFERENCES wallets(id),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    purpose TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','DECLINED','REJECTED')),
    decided_by_user_id UUID REFERENCES users(id),
    approver_user_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at TIMESTAMPTZ
);
ALTER TABLE group_withdraw_requests ADD COLUMN IF NOT EXISTS requester_wallet_id UUID REFERENCES wallets(id);
ALTER TABLE group_withdraw_requests ADD COLUMN IF NOT EXISTS approver_user_id UUID REFERENCES users(id);
ALTER TABLE group_withdraw_requests DROP CONSTRAINT IF EXISTS group_withdraw_requests_status_check;
ALTER TABLE group_withdraw_requests ADD CONSTRAINT group_withdraw_requests_status_check CHECK (status IN ('PENDING','APPROVED','DECLINED','REJECTED'));
CREATE INDEX IF NOT EXISTS idx_group_withdraw_req_group_status ON group_withdraw_requests(group_id, status, created_at DESC);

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
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);
ALTER TABLE escrow_orders ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_escrow_orders_buyer ON escrow_orders(buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_escrow_orders_seller ON escrow_orders(seller_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_escrow_orders_status ON escrow_orders(status, created_at DESC);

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
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE bill_payments ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED';
CREATE INDEX IF NOT EXISTS idx_bill_payments_user_created ON bill_payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bill_payments_wallet_created ON bill_payments(wallet_id, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_tx_handshakes_payer ON tx_handshakes(payer_wallet_id, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_tx_tracking_tx ON tx_tracking_events(transaction_id, step_order);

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
CREATE INDEX IF NOT EXISTS idx_proximity_sessions_status_expires ON proximity_sessions(status, expires_at);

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
CREATE INDEX IF NOT EXISTS idx_card_req_payer_status ON card_payment_requests(payer_wallet_id, status);
CREATE INDEX IF NOT EXISTS idx_card_req_merchant ON card_payment_requests(merchant_wallet_id, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_payment_links_slug ON payment_links(slug);
CREATE INDEX IF NOT EXISTS idx_payment_links_merchant ON payment_links(merchant_wallet_id, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_maker_checker_status ON maker_checker_requests(status, created_at DESC);

-- Colunas adicionais Post-MVP (Restrição de comerciante/categoria, lotes e hierarquia de agentes)
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS locked_merchant_wallet_id UUID REFERENCES wallets(id);
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS allowed_category VARCHAR(50);
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS batch_id UUID;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS parent_wallet_id UUID REFERENCES wallets(id);
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS commission_bps BIGINT NOT NULL DEFAULT 0;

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
CREATE INDEX IF NOT EXISTS idx_voucher_holds_voucher ON voucher_holds(voucher_id);
CREATE INDEX IF NOT EXISTS idx_voucher_holds_status_expires ON voucher_holds(status, expires_at);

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
CREATE INDEX IF NOT EXISTS idx_vouchers_batch_id ON vouchers(batch_id);

-- Garantir coluna de finalidade legível no livro-razão (histórico de uso)
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS purpose TEXT DEFAULT '';

-- Ecossistema: contas verificadas, notificações e rastro detalhado no livro-razão
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type VARCHAR(30) NOT NULL DEFAULT 'PERSONAL';
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_badge VARCHAR(30) NOT NULL DEFAULT 'NONE';
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS tx_fingerprint VARCHAR(64);

-- Revisão administrativa de pedidos de registo (customer / agente / merchant).
-- Contas existentes ficam APPROVED por defeito; novos registos são criados como PENDING.
ALTER TABLE users ADD COLUMN IF NOT EXISTS review_status VARCHAR(20) NOT NULL DEFAULT 'APPROVED' CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS review_note TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reviewed_by UUID;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS review_requested_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_review_status ON users(review_status);

-- Cobrança POS por aproximação (CHARGE) e Emparelhamento 1-para-1 Anti-Colisão (Tap Code 4D + Heartbeat).
ALTER TABLE proximity_sessions ADD COLUMN IF NOT EXISTS operator_name VARCHAR(150) DEFAULT '';
ALTER TABLE proximity_sessions ADD COLUMN IF NOT EXISTS tap_code VARCHAR(8) DEFAULT '';
ALTER TABLE proximity_sessions ADD COLUMN IF NOT EXISTS ephemeral_token VARCHAR(64) DEFAULT '';
ALTER TABLE proximity_sessions ADD COLUMN IF NOT EXISTS target_user_id UUID;
ALTER TABLE proximity_sessions ADD COLUMN IF NOT EXISTS target_wallet_id UUID;
ALTER TABLE proximity_sessions ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE proximity_sessions DROP CONSTRAINT IF EXISTS proximity_sessions_mode_check;
ALTER TABLE proximity_sessions ADD CONSTRAINT proximity_sessions_mode_check CHECK (mode IN ('RECEIVE', 'SEND', 'CHARGE', 'CARD_TAP'));
ALTER TABLE proximity_sessions DROP CONSTRAINT IF EXISTS proximity_sessions_status_check;
ALTER TABLE proximity_sessions ADD CONSTRAINT proximity_sessions_status_check CHECK (status IN ('WAITING', 'PAIRED', 'PROCESSING', 'COMPLETED', 'EXPIRED', 'CANCELLED'));
CREATE INDEX IF NOT EXISTS idx_proximity_tap_code ON proximity_sessions(tap_code) WHERE status IN ('WAITING', 'PAIRED');
CREATE INDEX IF NOT EXISTS idx_proximity_target_wallet ON proximity_sessions(target_wallet_id, status);
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS channel VARCHAR(20) NOT NULL DEFAULT 'WEB';
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS location_hint VARCHAR(120) DEFAULT 'Moçambique';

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
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_payment_tokens_code ON payment_tokens(token_code);
CREATE INDEX IF NOT EXISTS idx_payment_tokens_merchant ON payment_tokens(merchant_wallet_id, consumed_at DESC);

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

-- Constraints de integridade financeira adicionais (idempotentes via DO block)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vouchers_remaining_lte_initial_check') THEN
        ALTER TABLE vouchers ADD CONSTRAINT vouchers_remaining_lte_initial_check CHECK (remaining_amount_cents <= initial_amount_cents);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ledger_fee_non_negative_check') THEN
        ALTER TABLE ledger_transactions ADD CONSTRAINT ledger_fee_non_negative_check CHECK (fee_cents >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fee_percentage_range_check') THEN
        ALTER TABLE fee_configurations ADD CONSTRAINT fee_percentage_range_check CHECK (fee_percentage >= 0 AND fee_percentage <= 100);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fee_fixed_non_negative_check') THEN
        ALTER TABLE fee_configurations ADD CONSTRAINT fee_fixed_non_negative_check CHECK (fixed_fee_cents >= 0);
    END IF;
END $$;

-- Substituir FKs ON DELETE CASCADE por ON DELETE RESTRICT para proteção de auditoria financeira (idempotente)
DO $$
DECLARE
    fk_name TEXT;
BEGIN
    -- api_credentials(wallet_id) -> wallets(id)
    SELECT c.conname INTO fk_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE t.relname = 'api_credentials' AND a.attname = 'wallet_id' AND c.contype = 'f' AND c.confdeltype = 'c'
    LIMIT 1;
    IF fk_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE api_credentials DROP CONSTRAINT %I', fk_name);
        ALTER TABLE api_credentials ADD CONSTRAINT api_credentials_wallet_id_fkey FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE RESTRICT;
    END IF;

    -- webhook_deliveries(credential_id) -> api_credentials(id)
    SELECT c.conname INTO fk_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE t.relname = 'webhook_deliveries' AND a.attname = 'credential_id' AND c.contype = 'f' AND c.confdeltype = 'c'
    LIMIT 1;
    IF fk_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE webhook_deliveries DROP CONSTRAINT %I', fk_name);
        ALTER TABLE webhook_deliveries ADD CONSTRAINT webhook_deliveries_credential_id_fkey FOREIGN KEY (credential_id) REFERENCES api_credentials(id) ON DELETE RESTRICT;
    END IF;

    -- checkout_sessions(credential_id) -> api_credentials(id)
    SELECT c.conname INTO fk_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE t.relname = 'checkout_sessions' AND a.attname = 'credential_id' AND c.contype = 'f' AND c.confdeltype = 'c'
    LIMIT 1;
    IF fk_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE checkout_sessions DROP CONSTRAINT %I', fk_name);
        ALTER TABLE checkout_sessions ADD CONSTRAINT checkout_sessions_credential_id_fkey FOREIGN KEY (credential_id) REFERENCES api_credentials(id) ON DELETE RESTRICT;
    END IF;
END $$;

-- Índices de Alta Concorrência para Livro-Razão, Utilizadores, Expiração e Cash-In
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
CREATE INDEX IF NOT EXISTS idx_users_kesh_id ON users(kesh_id);
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_owner_type ON wallets(owner_type);
CREATE INDEX IF NOT EXISTS idx_ledger_debit_wallet ON ledger_transactions(debit_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_credit_wallet ON ledger_transactions(credit_wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_voucher_id ON ledger_transactions(voucher_id);
CREATE INDEX IF NOT EXISTS idx_ledger_created_at ON ledger_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vouchers_status_expires ON vouchers(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_checkout_status_expires ON checkout_sessions(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_webhook_status_retry ON webhook_deliveries(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_deposit_codes_status_expires ON deposit_codes(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_revoked ON user_sessions(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_topup_orders_wallet_created ON topup_orders(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_topup_orders_status_expires ON topup_orders(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_vouchers_issued_by_wallet ON vouchers(issued_by_wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vouchers_buyer_phone ON vouchers(buyer_phone);
CREATE INDEX IF NOT EXISTS idx_vouchers_recipient_phone ON vouchers(recipient_phone);
`

func RunMigrations(ctx context.Context, pool *pgxpool.Pool, voucherSecret string) error {
	return RunMigrationsWithEnv(ctx, pool, voucherSecret, true)
}

func RunMigrationsWithEnv(ctx context.Context, pool *pgxpool.Pool, voucherSecret string, isDevelopment bool) error {
	log.Println("[MIGRATION] Verificando e aplicando esquema SQL da base de dados...")
	if _, err := pool.Exec(ctx, SchemaSQL); err != nil {
		return fmt.Errorf("falha ao executar migrações: %w", err)
	}
	if _, err := pool.Exec(ctx, verifiableLedgerSQL); err != nil {
		return fmt.Errorf("falha ao aplicar núcleo financeiro verificável: %w", err)
	}

	// Garantir sempre as carteiras de sistema essenciais (SYSTEM_ESCROW / SYSTEM_REVENUE)
	_, _ = pool.Exec(ctx, `
		INSERT INTO wallets (owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ('Grupo FixIT Custódia Central (Escrow)', 'SYSTEM_ESCROW', '+258840000001', 0, 'MZN')
		ON CONFLICT (phone_number) DO NOTHING;
	`)
	_, _ = pool.Exec(ctx, `
		INSERT INTO wallets (owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ('Grupo FixIT Receita Operacional (Taxas)', 'SYSTEM_REVENUE', '+258840000002', 0, 'MZN')
		ON CONFLICT (phone_number) DO NOTHING;
	`)

	if isDevelopment {
		// Seed dos registos de demonstração apenas em desenvolvimento
		if err := seedInitialData(ctx, pool, voucherSecret); err != nil {
			log.Printf("[MIGRATION] Aviso durante seed de dados: %v", err)
		}

		// Seed obrigatório do utilizador FinTech mestre "dev"
		if err := seedDevUser(ctx, pool); err != nil {
			log.Printf("[MIGRATION] Erro ao assegurar utilizador dev: %v", err)
		} else {
			log.Println("[MIGRATION] Utilizador dev verificado e pronto para autenticação!")
		}

		// Seed de utilizador consumidor padrão (Carlos Matsinhe)
		if err := seedConsumerAndRevenue(ctx, pool); err != nil {
			log.Printf("[MIGRATION] Aviso durante seed de consumidor/receita: %v", err)
		}
	} else {
		log.Println("[MIGRATION] Ambiente de produção: seeds de demonstração desativados por segurança.")
	}

	// Garantir que TODOS os utilizadores possuem ID Mãe (kesh_id de 6 dígitos)
	if err := backfillMissingKeshIDs(ctx, pool); err != nil {
		log.Printf("[MIGRATION] Aviso ao preencher kesh_id em falta: %v", err)
	}

	// Verificar automaticamente todos os perfis que já possuem dados KYC completos (ou contas administrativas/parceiras)
	_, _ = pool.Exec(ctx, `
		UPDATE users
		SET verification_badge = CASE
		        WHEN role IN ('SUPER_ADMIN', 'MERCHANT_ADMIN') THEN 'BUSINESS_VERIFIED'
		        WHEN role = 'AGENT_POS' THEN 'PRO_VERIFIED'
		        ELSE 'IDENTITY_VERIFIED'
		    END,
		    verified_at = COALESCE(verified_at, NOW()),
		    updated_at = NOW()
		WHERE COALESCE(verification_badge, 'NONE') = 'NONE'
		  AND (
		      (TRIM(COALESCE(bi_number, '')) <> '' AND TRIM(COALESCE(birth_date, '')) <> '')
		      OR role IN ('SUPER_ADMIN', 'MERCHANT_ADMIN', 'AGENT_POS')
		  )
	`)

	log.Println("[MIGRATION] Base de dados configurada e com dados iniciais!")
	return nil
}

// backfillMissingKeshIDs garante que nenhum utilizador existente fique sem ID Mãe (6 dígitos).
func backfillMissingKeshIDs(ctx context.Context, pool *pgxpool.Pool) error {
	// IDs fixos conhecidos para contas demo sem kesh_id
	_, _ = pool.Exec(ctx, `
		UPDATE users SET kesh_id = 'KSH-MERCH-700001'
		WHERE email = 'dev@elephantbet.co.mz' AND (kesh_id IS NULL OR TRIM(kesh_id) = '')
	`)
	_, _ = pool.Exec(ctx, `
		UPDATE users SET kesh_id = 'KSH-AGENT-600001'
		WHERE email = 'agente.maxixe@keshvoucher.co.mz' AND (kesh_id IS NULL OR TRIM(kesh_id) = '')
	`)

	rows, err := pool.Query(ctx, `
		SELECT id::text, role FROM users
		WHERE kesh_id IS NULL OR TRIM(kesh_id) = ''
	`)
	if err != nil {
		return err
	}
	defer rows.Close()

	type missingUser struct {
		ID   string
		Role string
	}
	var list []missingUser
	for rows.Next() {
		var u missingUser
		if err := rows.Scan(&u.ID, &u.Role); err == nil {
			list = append(list, u)
		}
	}

	for i, u := range list {
		prefix := "KSH-CUST-"
		switch u.Role {
		case "MERCHANT_ADMIN":
			prefix = "KSH-MERCH-"
		case "AGENT_POS":
			prefix = "KSH-AGENT-"
		case "SUPER_ADMIN":
			prefix = "KSH-ADM-"
		}
		// Gera 6 dígitos determinísticos/únicos com fallback
		for attempt := 0; attempt < 20; attempt++ {
			num := 100000 + ((int(time.Now().UnixNano()/1000) + i*97 + attempt*7919) % 899999)
			candidate := fmt.Sprintf("%s%06d", prefix, num)
			tag, execErr := pool.Exec(ctx, `
				UPDATE users SET kesh_id = $1
				WHERE id = $2 AND (kesh_id IS NULL OR TRIM(kesh_id) = '')
			`, candidate, u.ID)
			if execErr == nil && tag.RowsAffected() > 0 {
				break
			}
		}
	}
	return nil
}

func seedDevUser(ctx context.Context, pool *pgxpool.Pool) error {
	log.Println("[SEED] Verificando utilizador FinTech 'dev' (dev@grupofixit.co.mz)...")
	hashPw, err := bcrypt.GenerateFromPassword([]byte("C@ded1234"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	hashPin, err := bcrypt.GenerateFromPassword([]byte("1234"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	pinHash := string(hashPin)

	var devUserID string
	err = pool.QueryRow(ctx, `
		INSERT INTO users (username, full_name, email, phone_number, password_hash, ussd_pin_hash, role, kesh_id, status)
		VALUES ('dev', 'Dev Principal Grupo FixIT', 'dev@grupofixit.co.mz', '+258840000000', $1, $2, 'SUPER_ADMIN', 'KSH-ADM-000001', 'ACTIVE')
		ON CONFLICT (email) DO UPDATE
		SET username = 'dev',
		    password_hash = $1,
		    ussd_pin_hash = $2,
		    role = 'SUPER_ADMIN',
		    status = 'ACTIVE',
		    updated_at = NOW()
		RETURNING id
	`, string(hashPw), pinHash).Scan(&devUserID)

	if err != nil {
		err = pool.QueryRow(ctx, `
			UPDATE users 
			SET username = 'dev',
			    password_hash = $1,
			    ussd_pin_hash = $2,
			    email = 'dev@grupofixit.co.mz',
			    role = 'SUPER_ADMIN',
			    status = 'ACTIVE',
			    updated_at = NOW()
			WHERE username = 'dev' OR email = 'dev@grupofixit.co.mz' OR phone_number = '+258840000000'
			RETURNING id
		`, string(hashPw), pinHash).Scan(&devUserID)
		if err != nil {
			return fmt.Errorf("falha ao criar/atualizar utilizador dev: %w", err)
		}
	}

	var walletID string
	err = pool.QueryRow(ctx, "SELECT id FROM wallets WHERE user_id = $1 LIMIT 1", devUserID).Scan(&walletID)
	if err != nil {
		_, _ = pool.Exec(ctx, `
			INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
			VALUES ($1, 'Carteira Master Grupo FixIT (dev)', 'SYSTEM_ESCROW', '+258840000000', 5000000000, 'MZN')
			ON CONFLICT (phone_number) DO NOTHING
		`, devUserID)
	}

	log.Println("[SEED] Utilizador 'dev' (email: dev@grupofixit.co.mz | senha: C@ded1234) ativo com perfil SUPER_ADMIN!")
	return nil
}

func seedConsumerAndRevenue(ctx context.Context, pool *pgxpool.Pool) error {
	log.Println("[SEED] Verificando carteira de receita SYSTEM_REVENUE e utilizador consumidor padrão...")

	// 1. Carteira de Receita de Taxas da FixIT
	_, err := pool.Exec(ctx, `
		INSERT INTO wallets (owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ('Grupo FixIT Receita Operacional (Taxas)', 'SYSTEM_REVENUE', '+258840000002', 0, 'MZN')
		ON CONFLICT (phone_number) DO NOTHING;
	`)
	if err != nil {
		log.Printf("[SEED] Aviso ao assegurar carteira de receita: %v", err)
	}

	// 2. Consumidor Carlos Matsinhe (+258841234567, USSD PIN 1234, 450 MT de Saldo)
	hashPin, err := bcrypt.GenerateFromPassword([]byte("1234"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	pinHash := string(hashPin)
	hashPw, _ := bcrypt.GenerateFromPassword([]byte("KeshUser2026!"), bcrypt.DefaultCost)

	var consumerID string
	err = pool.QueryRow(ctx, `
		INSERT INTO users (username, full_name, email, phone_number, password_hash, ussd_pin_hash, bi_number, birth_date, role, kesh_id, status)
		VALUES ('carlos', 'Carlos Matsinhe', 'carlos.matsinhe@keshvoucher.co.mz', '+258841234567', $1, $2, '110100482910A', '11/08/1995', 'CONSUMER', 'KSH-CUST-881920', 'ACTIVE')
		ON CONFLICT (phone_number) DO UPDATE
		SET full_name = 'Carlos Matsinhe',
		    ussd_pin_hash = $2,
		    role = 'CONSUMER',
		    status = 'ACTIVE',
		    updated_at = NOW()
		RETURNING id;
	`, string(hashPw), pinHash).Scan(&consumerID)

	if err == nil && consumerID != "" {
		_, _ = pool.Exec(ctx, `
			INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
			VALUES ($1, 'Carteira Carlos Matsinhe', 'CONSUMER', '+258841234567', 45000, 'MZN')
			ON CONFLICT (phone_number) DO UPDATE
			SET balance_cents = GREATEST(wallets.balance_cents, 45000),
			    owner_type = 'CONSUMER';
		`, consumerID)
		log.Println("[SEED] Consumidor Carlos Matsinhe (+258841234567 | PIN: 1234) registado com carteira ativa de 450.00 MT!")
	}

	return nil
}

func seedInitialData(ctx context.Context, pool *pgxpool.Pool, voucherSecret string) error {
	var count int
	err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM users WHERE email='admin@keshvoucher.co.mz'").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil // Já tem dados
	}

	log.Println("[SEED] Inserindo utilizadores e carteiras padrão...")

	hashPw, _ := bcrypt.GenerateFromPassword([]byte("KeshAdmin2026!"), bcrypt.DefaultCost)
	merchantPw, _ := bcrypt.GenerateFromPassword([]byte("Merchant2026!"), bcrypt.DefaultCost)
	agentPw, _ := bcrypt.GenerateFromPassword([]byte("Agent2026!"), bcrypt.DefaultCost)

	// 1. Super Admin FixIT
	var adminID string
	err = pool.QueryRow(ctx, `
		INSERT INTO users (full_name, email, phone_number, password_hash, role, status)
		VALUES ('Super Admin FixIT', 'admin@keshvoucher.co.mz', '+258840000001', $1, 'SUPER_ADMIN', 'ACTIVE')
		RETURNING id
	`, string(hashPw)).Scan(&adminID)
	if err != nil {
		return err
	}

	// 2. Carteira FixIT Escrow (Custódia Nacional)
	var escrowWalletID string
	err = pool.QueryRow(ctx, `
		INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ($1, 'Grupo FixIT Custodia Central', 'SYSTEM_ESCROW', '+258840000001', 5000000000, 'MZN')
		RETURNING id
	`, adminID).Scan(&escrowWalletID)
	if err != nil {
		return err
	}

	// 3. Parceiro Comerciante Demo (Ex: Casa de Apostas Elephant Bet)
	var merchantID string
	err = pool.QueryRow(ctx, `
		INSERT INTO users (full_name, email, phone_number, password_hash, role, status)
		VALUES ('Elephant Bet Mozambique', 'dev@elephantbet.co.mz', '+258841112233', $1, 'MERCHANT_ADMIN', 'ACTIVE')
		RETURNING id
	`, string(merchantPw)).Scan(&merchantID)
	if err != nil {
		return err
	}

	var merchantWalletID string
	err = pool.QueryRow(ctx, `
		INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ($1, 'Elephant Bet Conta Principal', 'MERCHANT', '+258841112233', 25000000, 'MZN')
		RETURNING id
	`, merchantID).Scan(&merchantWalletID)
	if err != nil {
		return err
	}

	// 4. Agente POS de Banca Demo (Ex: Agente Maxixe Central)
	var agentID string
	err = pool.QueryRow(ctx, `
		INSERT INTO users (full_name, email, phone_number, password_hash, role, status)
		VALUES ('Agente Banca Maxixe - Joao Tembe', 'agente.maxixe@keshvoucher.co.mz', '+258849988776', $1, 'AGENT_POS', 'ACTIVE')
		RETURNING id
	`, string(agentPw)).Scan(&agentID)
	if err != nil {
		return err
	}

	_, err = pool.Exec(ctx, `
		INSERT INTO wallets (user_id, owner_name, owner_type, phone_number, balance_cents, currency)
		VALUES ($1, 'Float Agente Joao Tembe (Maxixe)', 'AGENT', '+258849988776', 5000000, 'MZN')
	`, agentID)
	if err != nil {
		return err
	}

	// 5. Credenciais de API para a Casa de Apostas
	rawSecretKey := "sk_live_kesh_elephantbet_secret_token_884912739"
	h := hmac.New(sha256.New, []byte(voucherSecret))
	h.Write([]byte(rawSecretKey))
	secretHash := hex.EncodeToString(h.Sum(nil))

	_, err = pool.Exec(ctx, `
		INSERT INTO api_credentials (wallet_id, environment, public_key, secret_key_hash, webhook_secret, webhook_url, scopes)
		VALUES ($1, 'PRODUCTION', 'pk_live_kesh_elephantbet_demo_key_991823', $2, 'whsec_kesh_demo_webhook_secret_99412', 'http://localhost:3000/api/mock-webhook', '{voucher:redeem,voucher:issue,payout:create,voucher:read}')
	`, merchantWalletID, secretHash)
	if err != nil {
		return err
	}

	// 6. Taxas Operacionais Padrão (Ex: M-Pesa 3%)
	_, _ = pool.Exec(ctx, `
		INSERT INTO fee_configurations (provider, name, fee_percentage, fixed_fee_cents)
		VALUES 
			('MPESA_B2C', 'M-Pesa Vodacom B2C (Saque/Recarga)', 3.00, 0),
			('EMOLA_B2C', 'e-Mola Movitel B2C (Saque/Recarga)', 2.50, 0),
			('MKESH_B2C', 'mKesh TMcel B2C (Saque/Recarga)', 2.00, 0),
			('CONTAMOVEL_B2C', 'Conta Móvel / SIMOrede B2C', 1.50, 0)
		ON CONFLICT (provider) DO NOTHING;
	`)

	log.Println("[SEED] Taxas de provedores móveis configuradas (M-Pesa 3%, e-Mola 2.5%, etc.)")

	log.Println("[SEED] Credenciais demo geradas com sucesso para Elephant Bet:")
	log.Println("       Public Key:  pk_live_kesh_elephantbet_demo_key_991823")
	log.Println("       Secret Key:  sk_live_kesh_elephantbet_secret_token_884912739")
	log.Println("       Webhook Sec: whsec_kesh_demo_webhook_secret_99412")

	return nil
}
