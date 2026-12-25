-- ============================================================================
-- Migration 005: Refresh Tokens, Tax Rule Governance, Compliance Obligations,
-- Document Versioning & Legal Hold, Idempotency Keys, and Hybrid RAG Registry
-- Target Engine: PostgreSQL 16 + pgvector
-- ============================================================================

-- 1. Refresh Token Rotation & Family Reuse Detection
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  family_id UUID NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  replaced_by_hash CHAR(64),
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens(family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(tenant_id, user_id);

-- 2. Versioned Tax Rule Governance (All 6 GCC Jurisdictions — kept separate from legacy 001 tax_rules)
CREATE TABLE IF NOT EXISTS governed_tax_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE RESTRICT,
  rule_id VARCHAR(80) NOT NULL,
  jurisdiction CHAR(2) NOT NULL CHECK (jurisdiction IN ('AE', 'SA', 'QA', 'BH', 'OM', 'KW')),
  tax_type VARCHAR(32) NOT NULL CHECK (tax_type IN ('VAT', 'CIT', 'WHT', 'TP', 'FREE_ZONE', 'EXEMPTION', 'FILING_DEADLINE', 'PAYMENT_DEADLINE', 'ADJUSTMENT')),
  version VARCHAR(32) NOT NULL,
  rate NUMERIC(8, 4) NOT NULL DEFAULT 0,
  title VARCHAR(200) NOT NULL,
  official_source TEXT NOT NULL,
  statutory_citation TEXT NOT NULL,
  effective_from DATE NOT NULL,
  effective_to DATE,
  approval_status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (approval_status IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'REJECTED')),
  certification_status VARCHAR(40) NOT NULL DEFAULT 'PENDING_LEGAL_SME_REVIEW' CHECK (certification_status IN ('CERTIFIED_LAUNCH', 'PENDING_LEGAL_SME_REVIEW', 'UNVERIFIED_CONFIG')),
  review_date DATE,
  test_vector_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NOT NULL,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  UNIQUE (rule_id, version)
);

CREATE INDEX IF NOT EXISTS idx_governed_tax_rules_lookup ON governed_tax_rules(jurisdiction, tax_type, approval_status, effective_from);

-- 3. Persistent Compliance Obligations, Filing Calendar & Payment Reconciliation
CREATE TABLE IF NOT EXISTS compliance_obligations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE RESTRICT,
  jurisdiction CHAR(2) NOT NULL CHECK (jurisdiction IN ('AE', 'SA', 'QA', 'BH', 'OM', 'KW')),
  tax_type VARCHAR(32) NOT NULL,
  obligation_name VARCHAR(200) NOT NULL,
  period_code VARCHAR(32) NOT NULL,
  due_date DATE NOT NULL,
  payment_due_date DATE,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PREPARATION', 'PENDING_APPROVAL', 'APPROVED', 'FILED', 'PAID_RECONCILED', 'ESCALATED', 'EXCEPTION')),
  assigned_to UUID REFERENCES users(id),
  filing_reference VARCHAR(120),
  evidence_document_id UUID,
  payment_reference VARCHAR(120),
  payment_amount_minor BIGINT,
  currency CHAR(3) REFERENCES currencies(iso_code),
  payment_reconciled_at TIMESTAMPTZ,
  exception_note TEXT,
  escalated_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE INDEX IF NOT EXISTS idx_compliance_due ON compliance_obligations(tenant_id, due_date, status);

-- 4. Document Versioning, Retention & Legal Hold
CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  document_id UUID NOT NULL,
  version_number INT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  storage_key TEXT NOT NULL,
  encryption_iv VARCHAR(64),
  encryption_tag VARCHAR(64),
  uploaded_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, version_number)
);

-- 5. Idempotency Keys
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  scope VARCHAR(80) NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL,
  response_status INT NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, scope, idempotency_key)
);

-- 6. Official RAG Source Registry & pgvector Chunks
CREATE TABLE IF NOT EXISTS rag_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE RESTRICT,
  source_code VARCHAR(80) NOT NULL UNIQUE,
  jurisdiction CHAR(2) NOT NULL CHECK (jurisdiction IN ('AE', 'SA', 'QA', 'BH', 'OM', 'KW')),
  title VARCHAR(240) NOT NULL,
  official_reference TEXT NOT NULL,
  source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('VERIFIED_LAW', 'INTERNAL_COMPANY_DATA', 'UNVERIFIED_CONTENT')),
  verification_status VARCHAR(32) NOT NULL CHECK (verification_status IN ('VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED')),
  effective_from DATE NOT NULL,
  effective_to DATE,
  sha256_hash CHAR(64) NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rag_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE RESTRICT,
  source_id UUID NOT NULL REFERENCES rag_sources(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  content_text TEXT NOT NULL,
  embedding vector(768),
  token_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_id, chunk_index)
);

-- 7. Strict FORCE ROW LEVEL SECURITY on Tenant-Owned Tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'refresh_tokens', 'compliance_obligations', 'document_versions', 'idempotency_keys'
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

-- Shared-or-Tenant RLS policies for governed_tax_rules, rag_sources, rag_chunks (global rows have tenant_id IS NULL)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['governed_tax_rules', 'rag_sources', 'rag_chunks']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_or_global_read_%I ON %I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_or_global_read_%I ON %I FOR SELECT USING (tenant_id IS NULL OR tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid);',
      tbl, tbl
    );
    EXECUTE format('DROP POLICY IF EXISTS tenant_write_%I ON %I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_write_%I ON %I FOR ALL USING (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid);',
      tbl, tbl
    );
  END LOOP;
END $$;
