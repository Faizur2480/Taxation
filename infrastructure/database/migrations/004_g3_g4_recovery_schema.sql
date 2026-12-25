-- ============================================================================
-- Migration 004: G3/G4 Recovery Schema — Canonical IAM, Double-Entry GL,
-- Reports, AI Logs, Strict RLS (Zero Superadmin Bypass) & Immutable Audit
-- Target Engine: PostgreSQL 16 + pgvector
-- NOTE: Requires live PostgreSQL 16 instance to execute.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Hardened IAM Columns & Session / Role Assignment Tables
ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS mfa_status VARCHAR(32) NOT NULL DEFAULT 'NOT_ENROLLED';

CREATE TABLE IF NOT EXISTS user_role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code VARCHAR(64) NOT NULL,
  jurisdiction_code VARCHAR(8) NOT NULL,
  scope_type VARCHAR(32) NOT NULL CHECK (scope_type IN ('ALL_TENANT', 'ALL_JURISDICTION', 'COMPANY', 'LEGAL_ENTITY')),
  scope_id UUID,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'REVOKED')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  assigned_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  access_token_hash CHAR(64) NOT NULL,
  refresh_token_hash CHAR(64) NOT NULL UNIQUE,
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Reference Currencies & Exchange Rates
CREATE TABLE IF NOT EXISTS currencies (
  iso_code CHAR(3) PRIMARY KEY,
  name_en VARCHAR(64) NOT NULL,
  name_ar VARCHAR(64),
  symbol VARCHAR(16) NOT NULL,
  decimal_places SMALLINT NOT NULL CHECK (decimal_places IN (2, 3)),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  base_currency CHAR(3) NOT NULL REFERENCES currencies(iso_code),
  quote_currency CHAR(3) NOT NULL REFERENCES currencies(iso_code),
  rate NUMERIC(20, 8) NOT NULL CHECK (rate > 0),
  effective_date DATE NOT NULL,
  source VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, base_currency, quote_currency, effective_date)
);

-- 3. Double-Entry General Ledger (C4 Approved Scope)
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_entity_id UUID REFERENCES legal_entities(id) ON DELETE RESTRICT,
  code VARCHAR(32) NOT NULL,
  name_en VARCHAR(160) NOT NULL,
  name_ar VARCHAR(160),
  account_type VARCHAR(24) NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  normal_balance VARCHAR(8) NOT NULL CHECK (normal_balance IN ('DEBIT', 'CREDIT')),
  currency CHAR(3) NOT NULL REFERENCES currencies(iso_code),
  is_system_account BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, legal_entity_id, code)
);

CREATE TABLE IF NOT EXISTS accounting_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_entity_id UUID REFERENCES legal_entities(id) ON DELETE RESTRICT,
  period_code VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'LOCKED')),
  closed_by UUID REFERENCES users(id),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, legal_entity_id, period_code)
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE RESTRICT,
  period_id UUID NOT NULL REFERENCES accounting_periods(id) ON DELETE RESTRICT,
  transaction_id UUID REFERENCES transactions(id) ON DELETE RESTRICT,
  entry_number VARCHAR(64) NOT NULL,
  entry_date DATE NOT NULL,
  currency CHAR(3) NOT NULL REFERENCES currencies(iso_code),
  fx_rate NUMERIC(20, 8) NOT NULL DEFAULT 1,
  description TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REVERSED')),
  reversal_of_id UUID REFERENCES journal_entries(id),
  total_debit_minor BIGINT NOT NULL CHECK (total_debit_minor > 0),
  total_credit_minor BIGINT NOT NULL CHECK (total_credit_minor = total_debit_minor),
  created_by UUID NOT NULL REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  posted_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  posted_at TIMESTAMPTZ,
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  UNIQUE (tenant_id, entry_number)
);

CREATE TABLE IF NOT EXISTS journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  line_number INT NOT NULL,
  description TEXT NOT NULL,
  debit_minor BIGINT NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
  credit_minor BIGINT NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
  tax_code VARCHAR(32),
  CHECK ((debit_minor > 0 AND credit_minor = 0) OR (credit_minor > 0 AND debit_minor = 0)),
  UNIQUE (journal_entry_id, line_number)
);

-- 4. AI Invocation Audit Logs & Persisted Reports
CREATE TABLE IF NOT EXISTS ai_invocation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id),
  operation_type VARCHAR(48) NOT NULL,
  model_id VARCHAR(64) NOT NULL,
  prompt_sha256 CHAR(64) NOT NULL,
  firewall_decision VARCHAR(24) NOT NULL,
  citation_confidence_min NUMERIC(5, 4),
  latency_ms INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE RESTRICT,
  period_id UUID REFERENCES accounting_periods(id),
  report_type VARCHAR(48) NOT NULL CHECK (report_type IN ('TRIAL_BALANCE', 'PROFIT_AND_LOSS', 'BALANCE_SHEET', 'VAT_RETURN_DRAFT', 'EVIDENCE_PACK')),
  format VARCHAR(16) NOT NULL CHECK (format IN ('JSON', 'CSV', 'PDF')),
  storage_key TEXT NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  merkle_root CHAR(64) NOT NULL,
  source_transaction_count INT NOT NULL DEFAULT 0,
  generated_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Immutable Hash-Chained Audit Log Trigger (ADR-012)
ALTER TABLE IF EXISTS audit_logs
  ADD COLUMN IF NOT EXISTS prev_hash CHAR(64),
  ADD COLUMN IF NOT EXISTS entry_hash CHAR(64);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_AUDIT_VIOLATION: audit_logs is strictly append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable_update ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable_update
  BEFORE UPDATE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable_delete ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable_delete
  BEFORE DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- 6. Strict Tenant-Only FORCE ROW LEVEL SECURITY (Zero Superadmin Bypass)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'user_role_assignments', 'sessions', 'exchange_rates', 'accounts',
    'accounting_periods', 'journal_entries', 'journal_lines',
    'ai_invocation_logs', 'reports'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid);',
      tbl, tbl
    );
  END LOOP;
END $$;

-- 7. Canonical Seed Reference Currencies
INSERT INTO currencies (iso_code, name_en, name_ar, symbol, decimal_places)
VALUES
  ('AED', 'UAE Dirham', 'درهم إماراتي', 'AED', 2),
  ('SAR', 'Saudi Riyal', 'ريال سعودي', 'SAR', 2),
  ('QAR', 'Qatari Riyal', 'ريال قطري', 'QAR', 2),
  ('BHD', 'Bahraini Dinar', 'دينار بحريني', 'BHD', 3),
  ('OMR', 'Omani Rial', 'ريال عماني', 'OMR', 3),
  ('KWD', 'Kuwaiti Dinar', 'دينار كويتي', 'KWD', 3),
  ('USD', 'US Dollar', 'دولار أمريكي', 'USD', 2)
ON CONFLICT (iso_code) DO NOTHING;
