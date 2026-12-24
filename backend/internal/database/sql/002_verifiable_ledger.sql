-- Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
-- Software Licenciado exclusivamente para Grupo FixIT, Limitada.
-- Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)
-- Fase 2+: Núcleo Financeiro Verificável (Idempotente, Holds, Merkle Nodes, kesh_owner/kesh_app)

-- 0. Separação de Roles (o role da app não é dono das tabelas)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesh_owner') THEN
        CREATE ROLE kesh_owner NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesh_app') THEN
        CREATE ROLE kesh_app NOLOGIN;
    END IF;
END $$;

-- 1. Plano de Contas
CREATE TABLE IF NOT EXISTS ledger_accounts (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    account_code    VARCHAR(10) NOT NULL,
    account_type    VARCHAR(30) NOT NULL CHECK (account_type IN (
        'CUSTODY_BANK','CUSTODY_MPESA','CUSTODY_EMOLA','CUSTODY_MKESH','CUSTODY_SIMOREDE',
        'CONSUMER_WALLET','AGENT_WALLET','MERCHANT_WALLET','GROUP_WALLET',
        'VOUCHER_LIABILITY','HOLD_LIABILITY','ESCROW_LIABILITY',
        'VAT_PAYABLE','FEE_REVENUE','BREAKAGE_REVENUE','OPENING_EQUITY'
    )),
    normal_side     VARCHAR(6) NOT NULL CHECK (normal_side IN ('DEBIT', 'CREDIT')),
    owner_wallet_id UUID UNIQUE REFERENCES wallets(id),
    shard_index     SMALLINT NOT NULL DEFAULT 0 CHECK (shard_index >= 0 AND shard_index < 64),
    currency        VARCHAR(10) NOT NULL DEFAULT 'MZN',
    allow_negative  BOOLEAN NOT NULL DEFAULT FALSE,
    status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN_TAMPER', 'CLOSED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ledger_system_shard
    ON ledger_accounts (account_type, shard_index, currency)
    WHERE owner_wallet_id IS NULL;

-- 2. Projeção Materializada de Saldos (NUNCA fonte de verdade)
CREATE TABLE IF NOT EXISTS ledger_account_balances (
    account_id      UUID PRIMARY KEY REFERENCES ledger_accounts(id),
    currency        VARCHAR(10) NOT NULL DEFAULT 'MZN',
    posted_cents    BIGINT NOT NULL DEFAULT 0,
    held_cents      BIGINT NOT NULL DEFAULT 0 CHECK (held_cents >= 0),
    available_cents BIGINT GENERATED ALWAYS AS (posted_cents - held_cents) STORED,
    last_seq        BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
    last_hash       BYTEA NOT NULL DEFAULT '\x0000000000000000000000000000000000000000000000000000000000000000'::BYTEA,
    key_id          VARCHAR(32) NOT NULL DEFAULT 'v1',
    version         BIGINT NOT NULL DEFAULT 0,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Idempotência Escopada por Cliente + Operação + Hash do Pedido
CREATE TABLE IF NOT EXISTS idempotency_records (
    client_id       VARCHAR(80) NOT NULL,
    operation       VARCHAR(50) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    request_hash    CHAR(64) NOT NULL,
    journal_id      UUID,
    status          VARCHAR(20) NOT NULL DEFAULT 'PROCESSING' CHECK (status IN ('PROCESSING', 'COMPLETED', 'FAILED')),
    response_json   JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (client_id, operation, idempotency_key)
);

-- 4. Journals (Cabeçalho da Operação - Append-Only)
CREATE TABLE IF NOT EXISTS ledger_journals (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    journal_type            VARCHAR(40) NOT NULL,
    currency                VARCHAR(10) NOT NULL DEFAULT 'MZN',
    rounding_policy_version VARCHAR(30) NOT NULL DEFAULT 'ROUNDING_V1_HALF_UP',
    reversal_of_id          UUID UNIQUE REFERENCES ledger_journals(id),
    client_id               VARCHAR(80) NOT NULL,
    idempotency_key         VARCHAR(100) NOT NULL,
    external_provider       VARCHAR(30),
    external_reference      VARCHAR(120),
    metadata                JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Postings (Pernas Contabilísticas - Append-Only + Cadeia HMAC por Conta)
CREATE TABLE IF NOT EXISTS ledger_postings (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    journal_id   UUID NOT NULL REFERENCES ledger_journals(id),
    account_id   UUID NOT NULL REFERENCES ledger_accounts(id),
    direction    VARCHAR(6) NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    currency     VARCHAR(10) NOT NULL DEFAULT 'MZN',
    account_seq  BIGINT NOT NULL CHECK (account_seq > 0),
    prev_hash    BYTEA NOT NULL,
    entry_hash   BYTEA NOT NULL,
    key_id       VARCHAR(32) NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, account_seq)
);
CREATE INDEX IF NOT EXISTS idx_postings_journal ON ledger_postings(journal_id);
CREATE INDEX IF NOT EXISTS idx_postings_account_seq ON ledger_postings(account_id, account_seq DESC);

-- 6. Retenções (Holds) ligadas ao Ledger
CREATE TABLE IF NOT EXISTS ledger_holds (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    account_id      UUID NOT NULL REFERENCES ledger_accounts(id),
    amount_cents    BIGINT NOT NULL CHECK (amount_cents > 0),
    currency        VARCHAR(10) NOT NULL DEFAULT 'MZN',
    reason          VARCHAR(60) NOT NULL,
    reference_id    VARCHAR(100),
    status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMMITTED', 'RELEASED', 'EXPIRED')),
    idempotency_key VARCHAR(100) UNIQUE NOT NULL,
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_ledger_holds_active ON ledger_holds(account_id) WHERE status = 'ACTIVE';

-- 7. Conservação Contabilística por Voucher (Invariante 6 - NOT VALID para não quebrar legado)
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS redeemed_cents BIGINT NOT NULL DEFAULT 0 CHECK (redeemed_cents >= 0);
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS split_to_change_cents BIGINT NOT NULL DEFAULT 0 CHECK (split_to_change_cents >= 0);
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS refunded_cents BIGINT NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0);
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS breakage_cents BIGINT NOT NULL DEFAULT 0 CHECK (breakage_cents >= 0);
ALTER TABLE vouchers DROP CONSTRAINT IF EXISTS chk_voucher_conservation;
ALTER TABLE vouchers ADD CONSTRAINT chk_voucher_conservation CHECK (
    initial_amount_cents = remaining_amount_cents + redeemed_cents + split_to_change_cents + refunded_cents + breakage_cents
) NOT VALID;

-- 8. Checkpoints, Árvore de Merkle de Somas e Alertas de Adulteração
CREATE TABLE IF NOT EXISTS ledger_checkpoints (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    account_id   UUID NOT NULL REFERENCES ledger_accounts(id),
    account_seq  BIGINT NOT NULL CHECK (account_seq >= 0),
    posted_cents BIGINT NOT NULL,
    entry_hash   BYTEA NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, account_seq)
);

CREATE TABLE IF NOT EXISTS merkle_batches (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    currency              VARCHAR(10) NOT NULL DEFAULT 'MZN',
    leaf_count            INT NOT NULL CHECK (leaf_count >= 0),
    total_liability_cents BIGINT NOT NULL,
    root_hash             BYTEA NOT NULL,
    ed25519_signature     BYTEA NOT NULL,
    signing_key_id        VARCHAR(32) NOT NULL,
    worm_anchor_ref       TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS merkle_nodes (
    batch_id    UUID NOT NULL REFERENCES merkle_batches(id),
    level       INT NOT NULL CHECK (level >= 0),
    node_index  INT NOT NULL CHECK (node_index >= 0),
    account_id  UUID REFERENCES ledger_accounts(id),
    sum_cents   BIGINT NOT NULL,
    node_hash   BYTEA NOT NULL,
    PRIMARY KEY (batch_id, level, node_index)
);

CREATE TABLE IF NOT EXISTS tamper_alerts (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    account_id  UUID REFERENCES ledger_accounts(id),
    journal_id  UUID REFERENCES ledger_journals(id),
    reason      TEXT NOT NULL,
    details     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- TRIGGERS DE INVARIANTES E IMUTABILIDADE
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_block_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Operação % proibida na tabela imutável %', TG_OP, TG_TABLE_NAME
        USING ERRCODE = 'P0001';
END;
$$;

DROP TRIGGER IF EXISTS trg_journals_no_ud ON ledger_journals;
CREATE TRIGGER trg_journals_no_ud BEFORE UPDATE OR DELETE ON ledger_journals
    FOR EACH ROW EXECUTE FUNCTION fn_block_mutation();
DROP TRIGGER IF EXISTS trg_journals_no_trunc ON ledger_journals;
CREATE TRIGGER trg_journals_no_trunc BEFORE TRUNCATE ON ledger_journals
    FOR EACH STATEMENT EXECUTE FUNCTION fn_block_mutation();

DROP TRIGGER IF EXISTS trg_postings_no_ud ON ledger_postings;
CREATE TRIGGER trg_postings_no_ud BEFORE UPDATE OR DELETE ON ledger_postings
    FOR EACH ROW EXECUTE FUNCTION fn_block_mutation();
DROP TRIGGER IF EXISTS trg_postings_no_trunc ON ledger_postings;
CREATE TRIGGER trg_postings_no_trunc BEFORE TRUNCATE ON ledger_postings
    FOR EACH STATEMENT EXECUTE FUNCTION fn_block_mutation();

DROP TRIGGER IF EXISTS trg_checkpoints_no_ud ON ledger_checkpoints;
CREATE TRIGGER trg_checkpoints_no_ud BEFORE UPDATE OR DELETE ON ledger_checkpoints
    FOR EACH ROW EXECUTE FUNCTION fn_block_mutation();
DROP TRIGGER IF EXISTS trg_checkpoints_no_trunc ON ledger_checkpoints;
CREATE TRIGGER trg_checkpoints_no_trunc BEFORE TRUNCATE ON ledger_checkpoints
    FOR EACH STATEMENT EXECUTE FUNCTION fn_block_mutation();

CREATE OR REPLACE FUNCTION fn_check_journal_balanced()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_debits  NUMERIC;
    v_credits NUMERIC;
    v_count   INT;
BEGIN
    SELECT
        COALESCE(SUM(CASE WHEN direction = 'DEBIT'  THEN amount_cents ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END), 0),
        COUNT(*)
    INTO v_debits, v_credits, v_count
    FROM ledger_postings
    WHERE journal_id = NEW.journal_id;

    IF v_count < 2 THEN
        RAISE EXCEPTION 'Journal % deve ter pelo menos 2 postings', NEW.journal_id USING ERRCODE = '23514';
    END IF;
    IF v_debits <> v_credits THEN
        RAISE EXCEPTION 'Journal % desbalanceado: débitos=% créditos=%', NEW.journal_id, v_debits, v_credits
            USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
        SELECT 1 FROM ledger_postings p
        JOIN ledger_journals j ON j.id = p.journal_id
        WHERE p.journal_id = NEW.journal_id AND p.currency <> j.currency
    ) THEN
        RAISE EXCEPTION 'Moeda divergente nos postings do journal %', NEW.journal_id USING ERRCODE = '23514';
    END IF;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_journal_balanced ON ledger_postings;
CREATE CONSTRAINT TRIGGER trg_journal_balanced
    AFTER INSERT ON ledger_postings
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION fn_check_journal_balanced();

CREATE OR REPLACE FUNCTION fn_check_account_seq()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_expected BIGINT;
BEGIN
    SELECT COALESCE(MAX(account_seq), 0) + 1 INTO v_expected
    FROM ledger_postings
    WHERE account_id = NEW.account_id;

    IF NEW.account_seq <> v_expected THEN
        RAISE EXCEPTION 'account_seq inválido para conta %: esperado %, recebido %',
            NEW.account_id, v_expected, NEW.account_seq USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_account_seq_continuous ON ledger_postings;
CREATE TRIGGER trg_account_seq_continuous
    BEFORE INSERT ON ledger_postings
    FOR EACH ROW EXECUTE FUNCTION fn_check_account_seq();

CREATE OR REPLACE FUNCTION fn_check_balance_non_negative()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_allow_neg BOOLEAN;
BEGIN
    SELECT allow_negative INTO v_allow_neg FROM ledger_accounts WHERE id = NEW.account_id;
    IF NOT v_allow_neg THEN
        IF NEW.posted_cents < 0 OR (NEW.posted_cents - NEW.held_cents) < 0 THEN
            RAISE EXCEPTION 'Saldo disponível insuficiente na conta % (posted=%, held=%)',
                NEW.account_id, NEW.posted_cents, NEW.held_cents USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_balance_non_negative ON ledger_account_balances;
CREATE TRIGGER trg_balance_non_negative
    BEFORE INSERT OR UPDATE ON ledger_account_balances
    FOR EACH ROW EXECUTE FUNCTION fn_check_balance_non_negative();

-- ============================================================================
-- TIPOS E FUNÇÕES DE ESCRITA (SECURITY DEFINER + search_path FIXO)
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'posting_input') THEN
        CREATE TYPE posting_input AS (
            account_id   UUID,
            direction    VARCHAR(6),
            amount_cents BIGINT,
            account_seq  BIGINT,
            prev_hash    BYTEA,
            entry_hash   BYTEA,
            key_id       VARCHAR(32)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'merkle_node_input') THEN
        CREATE TYPE merkle_node_input AS (
            level       INT,
            node_index  INT,
            account_id  UUID,
            sum_cents   BIGINT,
            node_hash   BYTEA
        );
    END IF;
END $$;

CREATE OR REPLACE FUNCTION fn_claim_idempotency(
    p_client_id       VARCHAR(80),
    p_operation       VARCHAR(50),
    p_idempotency_key VARCHAR(100),
    p_request_hash    CHAR(64)
) RETURNS TABLE (
    request_hash CHAR(64),
    status       VARCHAR(20),
    journal_id   UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    RETURN QUERY
    INSERT INTO idempotency_records (client_id, operation, idempotency_key, request_hash, status)
    VALUES (p_client_id, p_operation, p_idempotency_key, p_request_hash, 'PROCESSING')
    ON CONFLICT (client_id, operation, idempotency_key) DO UPDATE
    SET client_id = EXCLUDED.client_id
    RETURNING idempotency_records.request_hash, idempotency_records.status, idempotency_records.journal_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_complete_idempotency(
    p_client_id       VARCHAR(80),
    p_operation       VARCHAR(50),
    p_idempotency_key VARCHAR(100),
    p_journal_id      UUID
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE idempotency_records
    SET status = 'COMPLETED', journal_id = p_journal_id
    WHERE client_id = p_client_id AND operation = p_operation AND idempotency_key = p_idempotency_key;
END;
$$;

CREATE OR REPLACE FUNCTION fn_post_journal(
    p_journal_id       UUID,
    p_journal_type     VARCHAR(40),
    p_currency         VARCHAR(10),
    p_rounding_ver     VARCHAR(30),
    p_reversal_of_id   UUID,
    p_client_id        VARCHAR(80),
    p_idempotency_key  VARCHAR(100),
    p_ext_provider     VARCHAR(30),
    p_ext_ref          VARCHAR(120),
    p_metadata         JSONB,
    p_postings         posting_input[]
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_item       posting_input;
    v_normal     VARCHAR(6);
    v_status     VARCHAR(20);
    v_acc_curr   VARCHAR(10);
    v_delta      BIGINT;
BEGIN
    IF p_postings IS NULL OR COALESCE(array_length(p_postings, 1), 0) < 2 THEN
        RAISE EXCEPTION 'Journal % deve ter pelo menos 2 postings', p_journal_id USING ERRCODE = '23514';
    END IF;

    INSERT INTO ledger_journals (
        id, journal_type, currency, rounding_policy_version, reversal_of_id,
        client_id, idempotency_key, external_provider, external_reference, metadata
    ) VALUES (
        p_journal_id, p_journal_type, p_currency, p_rounding_ver, p_reversal_of_id,
        p_client_id, p_idempotency_key, p_ext_provider, p_ext_ref, COALESCE(p_metadata, '{}'::jsonb)
    );

    FOREACH v_item IN ARRAY p_postings LOOP
        SELECT normal_side, status, currency INTO v_normal, v_status, v_acc_curr
        FROM ledger_accounts WHERE id = v_item.account_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Conta % inexistente', v_item.account_id USING ERRCODE = 'P0001';
        END IF;
        IF v_acc_curr <> p_currency THEN
            RAISE EXCEPTION 'Moeda da conta % (%) difere do journal (%)', v_item.account_id, v_acc_curr, p_currency USING ERRCODE = '23514';
        END IF;
        IF v_status = 'FROZEN_TAMPER' THEN
            RAISE EXCEPTION 'Conta % bloqueada por suspeita de adulteração', v_item.account_id USING ERRCODE = 'P0001';
        END IF;
        IF v_status = 'CLOSED' THEN
            RAISE EXCEPTION 'Conta % encerrada', v_item.account_id USING ERRCODE = 'P0001';
        END IF;

        INSERT INTO ledger_postings (
            journal_id, account_id, direction, amount_cents, currency,
            account_seq, prev_hash, entry_hash, key_id
        ) VALUES (
            p_journal_id, v_item.account_id, v_item.direction, v_item.amount_cents, p_currency,
            v_item.account_seq, v_item.prev_hash, v_item.entry_hash, v_item.key_id
        );

        IF v_item.direction = v_normal THEN
            v_delta := v_item.amount_cents;
        ELSE
            v_delta := -v_item.amount_cents;
        END IF;

        UPDATE ledger_account_balances
        SET posted_cents = posted_cents + v_delta,
            last_seq     = v_item.account_seq,
            last_hash    = v_item.entry_hash,
            key_id       = v_item.key_id,
            version      = version + 1,
            updated_at   = NOW()
        WHERE account_id = v_item.account_id;
    END LOOP;

    RETURN p_journal_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_hold_funds(
    p_hold_id         UUID,
    p_account_id      UUID,
    p_amount_cents    BIGINT,
    p_currency        VARCHAR(10),
    p_reason          VARCHAR(60),
    p_reference_id    VARCHAR(100),
    p_idempotency_key VARCHAR(100),
    p_expires_at      TIMESTAMPTZ
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_existing_id UUID;
    v_status      VARCHAR(20);
    v_acc_curr    VARCHAR(10);
BEGIN
    SELECT id INTO v_existing_id FROM ledger_holds WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
        RETURN v_existing_id;
    END IF;

    IF p_amount_cents <= 0 THEN
        RAISE EXCEPTION 'Valor da retenção deve ser positivo' USING ERRCODE = '23514';
    END IF;

    SELECT a.status, a.currency INTO v_status, v_acc_curr
    FROM ledger_accounts a
    JOIN ledger_account_balances b ON b.account_id = a.id
    WHERE a.id = p_account_id
    FOR UPDATE OF a, b;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta % inexistente', p_account_id USING ERRCODE = 'P0001';
    END IF;
    IF v_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Conta % não está ativa (%)', p_account_id, v_status USING ERRCODE = 'P0001';
    END IF;
    IF v_acc_curr <> p_currency THEN
        RAISE EXCEPTION 'Moeda divergente na retenção (% vs %)', v_acc_curr, p_currency USING ERRCODE = '23514';
    END IF;

    UPDATE ledger_account_balances
    SET held_cents = held_cents + p_amount_cents,
        version    = version + 1,
        updated_at = NOW()
    WHERE account_id = p_account_id;

    INSERT INTO ledger_holds (
        id, account_id, amount_cents, currency, reason, reference_id, status, idempotency_key, expires_at
    ) VALUES (
        p_hold_id, p_account_id, p_amount_cents, p_currency, p_reason, p_reference_id, 'ACTIVE', p_idempotency_key, p_expires_at
    );

    RETURN p_hold_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_release_hold(p_hold_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_acc_id UUID;
    v_amt    BIGINT;
    v_status VARCHAR(20);
BEGIN
    SELECT account_id, amount_cents, status INTO v_acc_id, v_amt, v_status
    FROM ledger_holds WHERE id = p_hold_id FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Retenção % inexistente', p_hold_id USING ERRCODE = 'P0001';
    END IF;
    IF v_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Retenção % já resolvida (%)', p_hold_id, v_status USING ERRCODE = 'P0001';
    END IF;

    PERFORM 1 FROM ledger_account_balances WHERE account_id = v_acc_id FOR UPDATE;

    UPDATE ledger_account_balances
    SET held_cents = held_cents - v_amt,
        version    = version + 1,
        updated_at = NOW()
    WHERE account_id = v_acc_id;

    UPDATE ledger_holds SET status = 'RELEASED', resolved_at = NOW() WHERE id = p_hold_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_commit_hold(p_hold_id UUID) RETURNS TABLE (
    account_id   UUID,
    amount_cents BIGINT,
    currency     VARCHAR(10)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_acc_id UUID;
    v_amt    BIGINT;
    v_curr   VARCHAR(10);
    v_status VARCHAR(20);
BEGIN
    SELECT h.account_id, h.amount_cents, h.currency, h.status INTO v_acc_id, v_amt, v_curr, v_status
    FROM ledger_holds h WHERE h.id = p_hold_id FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Retenção % inexistente', p_hold_id USING ERRCODE = 'P0001';
    END IF;
    IF v_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Retenção % já resolvida (%)', p_hold_id, v_status USING ERRCODE = 'P0001';
    END IF;

    PERFORM 1 FROM ledger_account_balances b WHERE b.account_id = v_acc_id FOR UPDATE;

    UPDATE ledger_account_balances b
    SET held_cents = b.held_cents - v_amt,
        version    = b.version + 1,
        updated_at = NOW()
    WHERE b.account_id = v_acc_id;

    UPDATE ledger_holds h SET status = 'COMMITTED', resolved_at = NOW() WHERE h.id = p_hold_id;

    RETURN QUERY SELECT v_acc_id, v_amt, v_curr;
END;
$$;

CREATE OR REPLACE FUNCTION fn_save_merkle_batch(
    p_batch_id            UUID,
    p_currency            VARCHAR(10),
    p_leaf_count          INT,
    p_total_liability     BIGINT,
    p_root_hash           BYTEA,
    p_ed25519_sig         BYTEA,
    p_signing_key_id      VARCHAR(32),
    p_worm_anchor_ref     TEXT,
    p_nodes               merkle_node_input[]
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_n merkle_node_input;
BEGIN
    INSERT INTO merkle_batches (
        id, currency, leaf_count, total_liability_cents, root_hash, ed25519_signature, signing_key_id, worm_anchor_ref
    ) VALUES (
        p_batch_id, p_currency, p_leaf_count, p_total_liability, p_root_hash, p_ed25519_sig, p_signing_key_id, p_worm_anchor_ref
    );

    IF p_nodes IS NOT NULL THEN
        FOREACH v_n IN ARRAY p_nodes LOOP
            INSERT INTO merkle_nodes (batch_id, level, node_index, account_id, sum_cents, node_hash)
            VALUES (p_batch_id, v_n.level, v_n.node_index, v_n.account_id, v_n.sum_cents, v_n.node_hash);
        END LOOP;
    END IF;
    RETURN p_batch_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_ensure_system_shard(
    p_account_code VARCHAR(10),
    p_account_type VARCHAR(30),
    p_normal_side  VARCHAR(6),
    p_shard_index  SMALLINT,
    p_currency     VARCHAR(10)
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_id UUID;
BEGIN
    SELECT id INTO v_id
    FROM ledger_accounts
    WHERE account_type = p_account_type AND shard_index = p_shard_index AND currency = p_currency AND owner_wallet_id IS NULL;

    IF NOT FOUND THEN
        INSERT INTO ledger_accounts (account_code, account_type, normal_side, shard_index, currency, allow_negative)
        VALUES (p_account_code, p_account_type, p_normal_side, p_shard_index, p_currency, false)
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_id;

        IF v_id IS NULL THEN
            SELECT id INTO v_id
            FROM ledger_accounts
            WHERE account_type = p_account_type AND shard_index = p_shard_index AND currency = p_currency AND owner_wallet_id IS NULL;
        END IF;
    END IF;

    INSERT INTO ledger_account_balances (account_id, currency) VALUES (v_id, p_currency)
    ON CONFLICT DO NOTHING;

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_ensure_wallet_account(
    p_wallet_id    UUID,
    p_account_code VARCHAR(10),
    p_account_type VARCHAR(30),
    p_currency     VARCHAR(10)
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_id UUID;
BEGIN
    SELECT id INTO v_id FROM ledger_accounts WHERE owner_wallet_id = p_wallet_id;
    IF NOT FOUND THEN
        INSERT INTO ledger_accounts (account_code, account_type, normal_side, owner_wallet_id, shard_index, currency, allow_negative)
        VALUES (p_account_code, p_account_type, 'CREDIT', p_wallet_id, 0, p_currency, false)
        ON CONFLICT (owner_wallet_id) DO NOTHING
        RETURNING id INTO v_id;

        IF v_id IS NULL THEN
            SELECT id INTO v_id FROM ledger_accounts WHERE owner_wallet_id = p_wallet_id;
        END IF;
    END IF;

    INSERT INTO ledger_account_balances (account_id, currency) VALUES (v_id, p_currency)
    ON CONFLICT DO NOTHING;

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_freeze_account_tamper(
    p_account_id UUID,
    p_journal_id UUID,
    p_reason     TEXT,
    p_details    JSONB
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE ledger_accounts SET status = 'FROZEN_TAMPER' WHERE id = p_account_id;
    INSERT INTO tamper_alerts (account_id, journal_id, reason, details)
    VALUES (p_account_id, p_journal_id, p_reason, COALESCE(p_details, '{}'::jsonb));
END;
$$;

-- ============================================================================
-- FUNÇÕES DE LEITURA E VERIFICAÇÃO (INVARIANTE 2, 3, 5, 6, 7)
-- ============================================================================

CREATE OR REPLACE FUNCTION get_balance(p_account_id UUID, p_at TIMESTAMPTZ DEFAULT NOW())
RETURNS TABLE (
    posted_cents    BIGINT,
    held_cents      BIGINT,
    available_cents BIGINT,
    account_seq     BIGINT,
    last_hash       BYTEA
) LANGUAGE sql STABLE AS $$
    WITH cp AS (
        SELECT account_seq, posted_cents, entry_hash
        FROM ledger_checkpoints
        WHERE account_id = p_account_id AND created_at <= p_at
        ORDER BY account_seq DESC LIMIT 1
    ),
    acc AS (SELECT normal_side FROM ledger_accounts WHERE id = p_account_id),
    post AS (
        SELECT
            COALESCE(SUM(CASE WHEN p.direction = a.normal_side THEN p.amount_cents ELSE -p.amount_cents END), 0)::BIGINT AS delta,
            COALESCE(MAX(p.account_seq), 0)::BIGINT AS max_seq
        FROM ledger_postings p, acc a
        WHERE p.account_id = p_account_id
          AND p.created_at <= p_at
          AND p.account_seq > COALESCE((SELECT account_seq FROM cp), 0)
    ),
    h AS (
        SELECT COALESCE(SUM(amount_cents), 0)::BIGINT AS held
        FROM ledger_holds
        WHERE account_id = p_account_id AND status = 'ACTIVE' AND created_at <= p_at
    )
    SELECT
        (COALESCE((SELECT posted_cents FROM cp), 0) + post.delta)::BIGINT AS posted_cents,
        h.held AS held_cents,
        (COALESCE((SELECT posted_cents FROM cp), 0) + post.delta - h.held)::BIGINT AS available_cents,
        GREATEST(COALESCE((SELECT account_seq FROM cp), 0), post.max_seq)::BIGINT AS account_seq,
        COALESCE(
            (SELECT entry_hash FROM ledger_postings WHERE account_id = p_account_id AND account_seq = post.max_seq),
            (SELECT entry_hash FROM cp),
            '\x0000000000000000000000000000000000000000000000000000000000000000'::BYTEA
        ) AS last_hash
    FROM post, h;
$$;

CREATE OR REPLACE FUNCTION verify_trial_balance(p_currency VARCHAR DEFAULT 'MZN')
RETURNS TABLE (total_debits NUMERIC, total_credits NUMERIC, is_balanced BOOLEAN)
LANGUAGE sql STABLE AS $$
    SELECT
        COALESCE(SUM(CASE WHEN direction = 'DEBIT'  THEN amount_cents ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN direction = 'DEBIT'  THEN amount_cents ELSE 0 END), 0) =
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END), 0)
    FROM ledger_postings
    WHERE currency = p_currency;
$$;

CREATE OR REPLACE FUNCTION verify_custody(p_currency VARCHAR DEFAULT 'MZN')
RETURNS TABLE (
    external_custody_cents BIGINT,
    wallet_balances_cents  BIGINT,
    active_vouchers_cents  BIGINT,
    active_holds_cents     BIGINT,
    is_solvent             BOOLEAN
) LANGUAGE sql STABLE AS $$
    SELECT
        COALESCE((SELECT SUM(b.posted_cents) FROM ledger_account_balances b JOIN ledger_accounts a ON a.id = b.account_id
                  WHERE a.currency = p_currency AND a.account_type LIKE 'CUSTODY_%'), 0)::BIGINT,
        COALESCE((SELECT SUM(b.available_cents) FROM ledger_account_balances b JOIN ledger_accounts a ON a.id = b.account_id
                  WHERE a.currency = p_currency AND a.account_type IN ('CONSUMER_WALLET','AGENT_WALLET','MERCHANT_WALLET','GROUP_WALLET')), 0)::BIGINT,
        COALESCE((SELECT SUM(remaining_amount_cents) FROM vouchers WHERE status = 'ACTIVE'), 0)::BIGINT,
        COALESCE((SELECT SUM(b.held_cents) FROM ledger_account_balances b JOIN ledger_accounts a ON a.id = b.account_id
                  WHERE a.currency = p_currency AND a.account_type IN ('CONSUMER_WALLET','AGENT_WALLET','MERCHANT_WALLET','GROUP_WALLET')), 0)::BIGINT,
        COALESCE((SELECT SUM(b.posted_cents) FROM ledger_account_balances b JOIN ledger_accounts a ON a.id = b.account_id
                  WHERE a.currency = p_currency AND a.account_type LIKE 'CUSTODY_%'), 0) >=
        (
            COALESCE((SELECT SUM(b.posted_cents) FROM ledger_account_balances b JOIN ledger_accounts a ON a.id = b.account_id
                      WHERE a.currency = p_currency AND a.account_type IN ('CONSUMER_WALLET','AGENT_WALLET','MERCHANT_WALLET','GROUP_WALLET','HOLD_LIABILITY','ESCROW_LIABILITY')), 0)
            + COALESCE((SELECT SUM(remaining_amount_cents) FROM vouchers WHERE status = 'ACTIVE'), 0)
        );
$$;

-- ============================================================================
-- OWNERSHIP E PERMISSÕES MÍNIMAS (kesh_owner vs kesh_app)
-- ============================================================================

ALTER TABLE ledger_accounts OWNER TO kesh_owner;
ALTER TABLE ledger_account_balances OWNER TO kesh_owner;
ALTER TABLE idempotency_records OWNER TO kesh_owner;
ALTER TABLE ledger_journals OWNER TO kesh_owner;
ALTER TABLE ledger_postings OWNER TO kesh_owner;
ALTER TABLE ledger_holds OWNER TO kesh_owner;
ALTER TABLE ledger_checkpoints OWNER TO kesh_owner;
ALTER TABLE merkle_batches OWNER TO kesh_owner;
ALTER TABLE merkle_nodes OWNER TO kesh_owner;
ALTER TABLE tamper_alerts OWNER TO kesh_owner;

ALTER FUNCTION fn_claim_idempotency(VARCHAR,VARCHAR,VARCHAR,CHAR) OWNER TO kesh_owner;
ALTER FUNCTION fn_complete_idempotency(VARCHAR,VARCHAR,VARCHAR,UUID) OWNER TO kesh_owner;
ALTER FUNCTION fn_post_journal(UUID,VARCHAR,VARCHAR,VARCHAR,UUID,VARCHAR,VARCHAR,VARCHAR,VARCHAR,JSONB,posting_input[]) OWNER TO kesh_owner;
ALTER FUNCTION fn_hold_funds(UUID,UUID,BIGINT,VARCHAR,VARCHAR,VARCHAR,VARCHAR,TIMESTAMPTZ) OWNER TO kesh_owner;
ALTER FUNCTION fn_release_hold(UUID) OWNER TO kesh_owner;
ALTER FUNCTION fn_commit_hold(UUID) OWNER TO kesh_owner;
ALTER FUNCTION fn_save_merkle_batch(UUID,VARCHAR,INT,BIGINT,BYTEA,BYTEA,VARCHAR,TEXT,merkle_node_input[]) OWNER TO kesh_owner;
ALTER FUNCTION fn_ensure_system_shard(VARCHAR,VARCHAR,VARCHAR,SMALLINT,VARCHAR) OWNER TO kesh_owner;
ALTER FUNCTION fn_ensure_wallet_account(UUID,VARCHAR,VARCHAR,VARCHAR) OWNER TO kesh_owner;
ALTER FUNCTION fn_freeze_account_tamper(UUID,UUID,TEXT,JSONB) OWNER TO kesh_owner;

REVOKE ALL ON ledger_accounts, ledger_account_balances, idempotency_records,
    ledger_journals, ledger_postings, ledger_holds, ledger_checkpoints,
    merkle_batches, merkle_nodes, tamper_alerts FROM PUBLIC;
GRANT SELECT ON ledger_accounts, ledger_account_balances, idempotency_records,
    ledger_journals, ledger_postings, ledger_holds, ledger_checkpoints,
    merkle_batches, merkle_nodes TO kesh_app;

REVOKE ALL ON FUNCTION fn_claim_idempotency(VARCHAR,VARCHAR,VARCHAR,CHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_claim_idempotency(VARCHAR,VARCHAR,VARCHAR,CHAR) TO kesh_app;

REVOKE ALL ON FUNCTION fn_complete_idempotency(VARCHAR,VARCHAR,VARCHAR,UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_complete_idempotency(VARCHAR,VARCHAR,VARCHAR,UUID) TO kesh_app;

REVOKE ALL ON FUNCTION fn_post_journal(UUID,VARCHAR,VARCHAR,VARCHAR,UUID,VARCHAR,VARCHAR,VARCHAR,VARCHAR,JSONB,posting_input[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_post_journal(UUID,VARCHAR,VARCHAR,VARCHAR,UUID,VARCHAR,VARCHAR,VARCHAR,VARCHAR,JSONB,posting_input[]) TO kesh_app;

REVOKE ALL ON FUNCTION fn_hold_funds(UUID,UUID,BIGINT,VARCHAR,VARCHAR,VARCHAR,VARCHAR,TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_hold_funds(UUID,UUID,BIGINT,VARCHAR,VARCHAR,VARCHAR,VARCHAR,TIMESTAMPTZ) TO kesh_app;

REVOKE ALL ON FUNCTION fn_release_hold(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_release_hold(UUID) TO kesh_app;

REVOKE ALL ON FUNCTION fn_commit_hold(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_commit_hold(UUID) TO kesh_app;

REVOKE ALL ON FUNCTION fn_save_merkle_batch(UUID,VARCHAR,INT,BIGINT,BYTEA,BYTEA,VARCHAR,TEXT,merkle_node_input[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_save_merkle_batch(UUID,VARCHAR,INT,BIGINT,BYTEA,BYTEA,VARCHAR,TEXT,merkle_node_input[]) TO kesh_app;

REVOKE ALL ON FUNCTION fn_ensure_system_shard(VARCHAR,VARCHAR,VARCHAR,SMALLINT,VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_ensure_system_shard(VARCHAR,VARCHAR,VARCHAR,SMALLINT,VARCHAR) TO kesh_app;

REVOKE ALL ON FUNCTION fn_ensure_wallet_account(UUID,VARCHAR,VARCHAR,VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_ensure_wallet_account(UUID,VARCHAR,VARCHAR,VARCHAR) TO kesh_app;

REVOKE ALL ON FUNCTION fn_freeze_account_tamper(UUID,UUID,TEXT,JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_freeze_account_tamper(UUID,UUID,TEXT,JSONB) TO kesh_app;
