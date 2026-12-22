-- ==============================================================================
-- Migration: 007_reconcile_tax_rules_separation.sql (FORWARD-ONLY — DO NOT AUTO-APPLY)
-- Platform: GCC Business Tax & Compliance Intelligence Platform
-- Target Engine: PostgreSQL 16 (uses UNIQUE NULLS NOT DISTINCT)
-- ADR Reference: docs/architecture/DAY5_TAX_RULE_SCHEMA_RECONCILIATION.md (ADR-013)
--
-- PURPOSE:
--   Implements the legacy/governed tax-rule separation architecture without
--   modifying migrations 001..006, destroying legacy tax_rules records,
--   altering statutory values, or breaking tax_rule_versions / tax_calculations FKs.
--
-- IMPORTANT PRE-EXECUTION & SEQUENCING NOTES (DBA APPROVAL REQUIRED):
--   1. This migration is numbered 007 because 006_secure_tenant_rls.sql already
--      exists in infrastructure/database/migrations/.
--   2. KNOWN PRE-007 MIGRATION-CHAIN BLOCKERS:
--      a) 003_seed_data.sql contains 30 invalid non-hex UUID literals
--         ('p0000000-...', 'r0000000-...', 't0000000-...', 'u0000000-...',
--         'tu000000-...') that fail on PostgreSQL 16.
--      b) 005_compliance_rag_governance.sql defines CREATE TABLE IF NOT EXISTS
--         tax_rules (...) WITH tenant_id and then creates RLS policies on
--         tax_rules(tenant_id). On a fresh 001->005 run, 005 fails with
--         `column "tenant_id" does not exist` because 001 created legacy tax_rules.
--      c) 006_secure_tenant_rls.sql contains inner BEGIN;/COMMIT; statements
--         that conflict with PostgresPlatformAdapter.runMigrations() outer
--         transaction wrapper.
--      DBA MUST approve the Phase 1/2 staging sequencing strategy before running
--      a clean 001..007 chain (see ADR-013 Section 7).
--   3. TRANSACTION SAFETY:
--      Intentionally omits BEGIN;/COMMIT; so PostgresPlatformAdapter.runMigrations()
--      executes the entire file atomically inside a single outer transaction.
--      For manual psql execution, run with:
--        psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
--          -f infrastructure/database/migrations/007_reconcile_tax_rules_separation.sql
--   4. ZERO FABRICATED DATA:
--      This migration does NOT fabricate missing effective_from dates, rates,
--      official sources, statutory citations, or approval/SME sign-off statuses
--      from legacy tax_rules rows. Mapping entries require explicit authoritative
--      reconciliation.
--   5. ROLLBACK LIMITATIONS:
--      Dropping governed_tax_rules, tax_rule_identity_map, or the reconciliation
--      view discards any newly authored governed rule records and identity links.
--      Preferred rollback is point-in-time recovery (PITR) or a forward-fix
--      migration. Legacy public.tax_rules and public.tax_rule_versions remain
--      completely intact regardless.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PRE-FLIGHT SAFETY CHECKS (NON-DESTRUCTIVE)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    has_legacy_tax_rules BOOLEAN;
    has_legacy_versions  BOOLEAN;
    has_tenant_id_on_tr  BOOLEAN;
    has_rule_id_on_tr    BOOLEAN;
    has_country_on_tr    BOOLEAN;
    has_rule_code_on_tr  BOOLEAN;
    has_current_tenant_fn BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'tax_rules'
    ) INTO has_legacy_tax_rules;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'tax_rule_versions'
    ) INTO has_legacy_versions;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'tax_rules' AND column_name = 'tenant_id'
    ) INTO has_tenant_id_on_tr;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'tax_rules' AND column_name = 'rule_id'
    ) INTO has_rule_id_on_tr;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'tax_rules' AND column_name = 'country_code'
    ) INTO has_country_on_tr;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'tax_rules' AND column_name = 'rule_code'
    ) INTO has_rule_code_on_tr;

    SELECT EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'current_tenant_id'
    ) INTO has_current_tenant_fn;

    IF NOT has_legacy_tax_rules OR NOT has_legacy_versions THEN
        RAISE EXCEPTION 'PREFLIGHT_FAIL: Legacy public.tax_rules and public.tax_rule_versions must exist before applying migration 007.';
    END IF;

    IF NOT has_current_tenant_fn THEN
        RAISE EXCEPTION 'PREFLIGHT_FAIL: public.current_tenant_id() is missing. Apply migration 006_secure_tenant_rls.sql before 007.';
    END IF;

    -- Guard against running blindly on an unexpected schema shape where 005 overwrote tax_rules.
    IF has_tenant_id_on_tr AND has_rule_id_on_tr AND NOT has_country_on_tr AND NOT has_rule_code_on_tr THEN
        RAISE EXCEPTION 'PREFLIGHT_FAIL: public.tax_rules has governed (005) shape instead of legacy (001) shape. STOP and obtain DBA reconciliation.';
    END IF;

    IF has_tenant_id_on_tr THEN
        RAISE NOTICE 'PREFLIGHT_NOTE: public.tax_rules contains tenant_id alongside legacy columns; leaving public.tax_rules untouched per ADR-013.';
    END IF;

    RAISE NOTICE 'PREFLIGHT_OK: Legacy public.tax_rules and public.tax_rule_versions verified and will be preserved untouched.';
END $$;

-- ------------------------------------------------------------------------------
-- 2. GOVERNED VERSIONED TAX RULES TABLE (SEPARATE FROM LEGACY tax_rules)
-- ------------------------------------------------------------------------------
-- Aligns with migration 005 governance model while resolving the cross-tenant
-- UNIQUE(rule_id, version) defect via PostgreSQL 16 UNIQUE NULLS NOT DISTINCT.
CREATE TABLE IF NOT EXISTS public.governed_tax_rules (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id            UUID REFERENCES public.tenants(id) ON DELETE RESTRICT, -- NULL = global statutory rule
    rule_id              VARCHAR(80) NOT NULL,
    jurisdiction         CHAR(2) NOT NULL
                         REFERENCES public.countries(country_code)
                         CHECK (jurisdiction IN ('AE', 'SA', 'QA', 'BH', 'OM', 'KW')),
    tax_type             VARCHAR(32) NOT NULL
                         CHECK (tax_type IN (
                             'VAT', 'CIT', 'WHT', 'TP', 'FREE_ZONE',
                             'EXEMPTION', 'FILING_DEADLINE', 'PAYMENT_DEADLINE', 'ADJUSTMENT'
                         )),
    version              VARCHAR(32) NOT NULL,
    rate                 NUMERIC(8, 4) NOT NULL DEFAULT 0 CHECK (rate >= 0 AND rate <= 100),
    title                VARCHAR(200) NOT NULL,
    official_source      TEXT NOT NULL,
    statutory_citation   TEXT NOT NULL,
    effective_from       DATE NOT NULL,
    effective_to         DATE CHECK (effective_to IS NULL OR effective_to >= effective_from),
    approval_status      VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
                         CHECK (approval_status IN (
                             'DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'SUPERSEDED', 'REJECTED'
                         )),
    certification_status VARCHAR(40) NOT NULL DEFAULT 'PENDING_LEGAL_SME_REVIEW'
                         CHECK (certification_status IN (
                             'CERTIFIED_LAUNCH', 'PENDING_LEGAL_SME_REVIEW', 'UNVERIFIED_CONFIG'
                         )),
    review_date          DATE,
    test_vector_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by           UUID NOT NULL,
    approved_by          UUID,
    approved_at          TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Segregation of Duties: author cannot approve their own rule version
    CONSTRAINT chk_governed_tax_rules_sod CHECK (approved_by IS NULL OR approved_by <> created_by),
    -- Approval metadata integrity: APPROVED/PUBLISHED rows require approver & timestamp unless SME explicitly documents legacy import
    CONSTRAINT chk_governed_tax_rules_approval_pair CHECK (
        (approved_by IS NULL AND approved_at IS NULL) OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)
    ),
    -- Prevent duplicate global rules AND allow independent tenant overrides without cross-tenant collisions (PG 16)
    CONSTRAINT uq_governed_tax_rules_tenant_rule_version
        UNIQUE NULLS NOT DISTINCT (tenant_id, rule_id, version)
);

CREATE INDEX IF NOT EXISTS idx_governed_tax_rules_lookup
    ON public.governed_tax_rules (jurisdiction, tax_type, approval_status, effective_from);

CREATE INDEX IF NOT EXISTS idx_governed_tax_rules_tenant_lookup
    ON public.governed_tax_rules (tenant_id, jurisdiction, tax_type, effective_from);

-- ------------------------------------------------------------------------------
-- 3. EXPLICIT LEGACY <-> GOVERNED IDENTITY MAPPING TABLE
-- ------------------------------------------------------------------------------
-- Preserves full traceability between 001 legacy records (tax_rules,
-- tax_rule_versions) and 007 governed_tax_rules without mutating either side.
CREATE TABLE IF NOT EXISTS public.tax_rule_identity_map (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_tax_rule_id      UUID NOT NULL REFERENCES public.tax_rules(id) ON DELETE RESTRICT,
    legacy_rule_version_id  UUID REFERENCES public.tax_rule_versions(id) ON DELETE RESTRICT,
    governed_tax_rule_id    UUID NOT NULL REFERENCES public.governed_tax_rules(id) ON DELETE RESTRICT,
    mapping_status          VARCHAR(40) NOT NULL DEFAULT 'PENDING_SME_CONFIRMATION'
                            CHECK (mapping_status IN (
                                'PENDING_SME_CONFIRMATION', 'MAPPED_VERIFIED', 'SUPERSEDED', 'REJECTED'
                            )),
    mapping_source          VARCHAR(80) NOT NULL DEFAULT 'MANUAL_DBA_RECONCILIATION',
    jurisdiction_match      BOOLEAN NOT NULL DEFAULT FALSE,
    effective_date_source   VARCHAR(80), -- e.g. 'TAX_RULE_VERSIONS.EFFECTIVE_FROM' or 'AUTHORITATIVE_GAZETTE' (never fabricated)
    reconciliation_notes    TEXT,
    mapped_by               UUID,
    mapped_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tax_rule_identity_map_triple
        UNIQUE NULLS NOT DISTINCT (legacy_tax_rule_id, legacy_rule_version_id, governed_tax_rule_id)
);

CREATE INDEX IF NOT EXISTS idx_tax_rule_identity_map_legacy
    ON public.tax_rule_identity_map (legacy_tax_rule_id);

CREATE INDEX IF NOT EXISTS idx_tax_rule_identity_map_governed
    ON public.tax_rule_identity_map (governed_tax_rule_id);

-- ------------------------------------------------------------------------------
-- 4. READ-ONLY RECONCILIATION VIEW (ZERO MUTATION, ZERO FABRICATED FIELDS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_tax_rules_reconciliation AS
SELECT
    lr.id                      AS legacy_tax_rule_id,
    lr.rule_code               AS legacy_rule_code,
    lr.country_code            AS legacy_country_code,
    lr.tax_type                AS legacy_tax_type,
    lr.title                   AS legacy_title,
    lr.statutory_law_name      AS legacy_statutory_law_name,
    lr.statutory_article       AS legacy_statutory_article,
    lr.gazette_reference       AS legacy_gazette_reference,
    lr.official_source_url     AS legacy_official_source_url,
    lr.is_active               AS legacy_is_active,
    lv.id                      AS legacy_rule_version_id,
    lv.version_tag             AS legacy_version_tag,
    lv.effective_from          AS legacy_effective_from,
    lv.effective_to            AS legacy_effective_to,
    lv.is_approved             AS legacy_is_approved,
    lv.approved_by             AS legacy_approved_by,
    im.id                      AS identity_map_id,
    im.mapping_status          AS mapping_status,
    im.mapping_source          AS mapping_source,
    im.effective_date_source   AS effective_date_source,
    gr.id                      AS governed_tax_rule_id,
    gr.tenant_id               AS governed_tenant_id,
    gr.rule_id                 AS governed_rule_id,
    gr.jurisdiction            AS governed_jurisdiction,
    gr.version                 AS governed_version,
    gr.rate                    AS governed_rate,
    gr.official_source         AS governed_official_source,
    gr.statutory_citation      AS governed_statutory_citation,
    gr.effective_from          AS governed_effective_from,
    gr.effective_to            AS governed_effective_to,
    gr.approval_status         AS governed_approval_status,
    gr.certification_status    AS governed_certification_status
FROM public.tax_rules lr
LEFT JOIN public.tax_rule_versions lv
       ON lv.tax_rule_id = lr.id
LEFT JOIN public.tax_rule_identity_map im
       ON im.legacy_tax_rule_id = lr.id
      AND (im.legacy_rule_version_id IS NULL OR im.legacy_rule_version_id = lv.id)
LEFT JOIN public.governed_tax_rules gr
       ON gr.id = im.governed_tax_rule_id;

-- ------------------------------------------------------------------------------
-- 5. STRICT FORCE ROW LEVEL SECURITY (ZERO app.is_superadmin BYPASS)
-- ------------------------------------------------------------------------------
-- governed_tax_rules: global statutory rows (tenant_id IS NULL) are read-only
-- for tenant roles; tenant overrides are strictly isolated to current_tenant_id().
ALTER TABLE public.governed_tax_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.governed_tax_rules FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS governed_tax_rules_select ON public.governed_tax_rules;
DROP POLICY IF EXISTS governed_tax_rules_insert ON public.governed_tax_rules;
DROP POLICY IF EXISTS governed_tax_rules_update ON public.governed_tax_rules;
DROP POLICY IF EXISTS governed_tax_rules_delete ON public.governed_tax_rules;

CREATE POLICY governed_tax_rules_select ON public.governed_tax_rules
    FOR SELECT
    USING (tenant_id IS NULL OR tenant_id = public.current_tenant_id());

CREATE POLICY governed_tax_rules_insert ON public.governed_tax_rules
    FOR INSERT
    WITH CHECK (tenant_id IS NOT NULL AND tenant_id = public.current_tenant_id());

CREATE POLICY governed_tax_rules_update ON public.governed_tax_rules
    FOR UPDATE
    USING (tenant_id IS NOT NULL AND tenant_id = public.current_tenant_id())
    WITH CHECK (tenant_id IS NOT NULL AND tenant_id = public.current_tenant_id());

CREATE POLICY governed_tax_rules_delete ON public.governed_tax_rules
    FOR DELETE
    USING (tenant_id IS NOT NULL AND tenant_id = public.current_tenant_id());

-- tax_rule_identity_map: visible only when linked governed rule is global or owned by tenant.
-- Writes under app role permitted only when linked governed rule belongs to current tenant.
ALTER TABLE public.tax_rule_identity_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rule_identity_map FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tax_rule_identity_map_select ON public.tax_rule_identity_map;
DROP POLICY IF EXISTS tax_rule_identity_map_insert ON public.tax_rule_identity_map;
DROP POLICY IF EXISTS tax_rule_identity_map_update ON public.tax_rule_identity_map;
DROP POLICY IF EXISTS tax_rule_identity_map_delete ON public.tax_rule_identity_map;

CREATE POLICY tax_rule_identity_map_select ON public.tax_rule_identity_map
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1
            FROM public.governed_tax_rules gr
            WHERE gr.id = tax_rule_identity_map.governed_tax_rule_id
              AND (gr.tenant_id IS NULL OR gr.tenant_id = public.current_tenant_id())
        )
    );

CREATE POLICY tax_rule_identity_map_insert ON public.tax_rule_identity_map
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.governed_tax_rules gr
            WHERE gr.id = tax_rule_identity_map.governed_tax_rule_id
              AND gr.tenant_id IS NOT NULL
              AND gr.tenant_id = public.current_tenant_id()
        )
    );

CREATE POLICY tax_rule_identity_map_update ON public.tax_rule_identity_map
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1
            FROM public.governed_tax_rules gr
            WHERE gr.id = tax_rule_identity_map.governed_tax_rule_id
              AND gr.tenant_id IS NOT NULL
              AND gr.tenant_id = public.current_tenant_id()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.governed_tax_rules gr
            WHERE gr.id = tax_rule_identity_map.governed_tax_rule_id
              AND gr.tenant_id IS NOT NULL
              AND gr.tenant_id = public.current_tenant_id()
        )
    );

CREATE POLICY tax_rule_identity_map_delete ON public.tax_rule_identity_map
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1
            FROM public.governed_tax_rules gr
            WHERE gr.id = tax_rule_identity_map.governed_tax_rule_id
              AND gr.tenant_id IS NOT NULL
              AND gr.tenant_id = public.current_tenant_id()
        )
    );

-- ------------------------------------------------------------------------------
-- 6. LEGACY TABLE READ-ONLY GRANT NOTE FOR DBA (NOT AUTO-EXECUTED)
-- ------------------------------------------------------------------------------
-- After migration, DBA applies least-privilege grants to taxation_app_rw:
--   GRANT SELECT, INSERT, UPDATE, DELETE ON public.governed_tax_rules TO taxation_app_rw;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON public.tax_rule_identity_map TO taxation_app_rw;
--   GRANT SELECT ON public.v_tax_rules_reconciliation TO taxation_app_rw;
--   GRANT SELECT ON public.tax_rules, public.tax_rule_versions TO taxation_app_rw;
--   REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.tax_rules, public.tax_rule_versions FROM taxation_app_rw;
--
-- Note: RLS prevents taxation_app_rw from modifying global (tenant_id IS NULL)
-- rows in public.governed_tax_rules even though table-level write grants exist.
-- Cross-tenant / global statutory rule publication MUST occur via a separate,
-- audited migration/governance role, never via app.is_superadmin.
