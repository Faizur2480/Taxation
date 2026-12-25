-- ==============================================================================
-- Migration: 006_secure_tenant_rls.sql (FORWARD-ONLY — DO NOT AUTO-APPLY)
-- Platform: GCC Business Tax & Compliance Intelligence Platform
-- Target Engine: PostgreSQL 16
-- Purpose: Remediate P0 vulnerability in 002_indexes_and_rls.sql by removing
--          all application-controlled `app.is_superadmin` GUC bypass clauses
--          across all 26 tenant-scoped policies, hardening current_tenant_id(),
--          protecting `roles` and `tenants` tables, enforcing append-only
--          policies on `audit_logs`, and asserting FORCE ROW LEVEL SECURITY.
--
-- IMPORTANT PRE-EXECUTION NOTES:
--   1. Do NOT modify 001..005 migration history. Apply forward-only in an
--      approved PostgreSQL 16 staging environment first.
--   2. KNOWN MIGRATION-CHAIN DEFECT (D5-01 FINDING):
--      `001_initial_schema.sql` (line 336) creates `tax_rules` WITHOUT a
--      `tenant_id` column, while `005_compliance_rag_governance.sql` (line 24)
--      uses `CREATE TABLE IF NOT EXISTS tax_rules (...)` WITH `tenant_id` and
--      then creates RLS policies referencing `tenant_id` (lines 169, 174).
--      On a fresh sequential run (001 -> 005), 005 fails unless resolved by a
--      DBA-approved staging reconciliation step. This migration intentionally
--      does NOT mutate `tax_rules` or rewrite 001/005.
--   3. Cross-tenant administration MUST use a separate, explicitly authorized,
--      audited administrative channel/role (never a session GUC like
--      `app.is_superadmin`). The application pool role MUST be non-superuser,
--      non-table-owner, and NOBYPASSRLS.
--   4. ROLLBACK CONSIDERATIONS:
--      Rolling back by re-adding `OR current_setting('app.is_superadmin', true) = 'true'`
--      reintroduces the P0 cross-tenant bypass and MUST NOT be done without
--      formal CISO/security exception approval. Preferred rollback is database
--      point-in-time recovery (PITR) or forward-fix migration.
-- ==============================================================================

-- (Transaction managed by migration runner — no inner BEGIN/COMMIT)

-- ==============================================================================
-- 1. HARDEN TENANT CONTEXT HELPER (FAIL-CLOSED, NO SECURITY DEFINER)
-- ==============================================================================
-- Changes from 002:
--   * Fully qualifies pg_catalog.current_setting and explicit search_path.
--   * Validates strict canonical UUID format before casting (invalid input
--     returns NULL -> fail-closed 0 rows / WITH CHECK rejection).
--   * Replaces broad `WHEN OTHERS` with specific `invalid_text_representation`.
--   * Never reads `app.is_superadmin`.
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
    raw_val TEXT;
BEGIN
    raw_val := pg_catalog.btrim(pg_catalog.current_setting('app.current_tenant_id', true));
    IF raw_val IS NULL OR raw_val = '' THEN
        RETURN NULL;
    END IF;
    IF raw_val !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN NULL;
    END IF;
    RETURN raw_val::UUID;
EXCEPTION
    WHEN invalid_text_representation THEN
        RETURN NULL;
END;
$$;

-- Restrict execute privilege explicitly to authenticated application roles.
REVOKE ALL ON FUNCTION public.current_tenant_id() FROM PUBLIC;

-- ==============================================================================
-- 2. REMOVE `app.is_superadmin` BYPASS FROM ALL 23 STANDARD TENANT_ID TABLES
--    (audit_logs is handled separately below as strict append-only)
-- ==============================================================================
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'companies',
        'legal_entities',
        'branches',
        'tenant_users',
        'tax_registrations',
        'tax_periods',
        'counterparties',
        'transactions',
        'transaction_lines',
        'documents',
        'invoices',
        'contracts',
        'tax_calculations',
        'tax_risks',
        'compliance_tasks',
        'workflows',
        'approvals',
        'notifications',
        'scenarios',
        'evidence_links',
        'integrations',
        'api_keys',
        'tenant_retention_policies'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_%I ON public.%I FOR ALL '
            'USING (tenant_id = public.current_tenant_id()) '
            'WITH CHECK (tenant_id = public.current_tenant_id());',
            tbl, tbl
        );
    END LOOP;
END $$;

-- ==============================================================================
-- 3. APPEND-ONLY TENANT ISOLATION FOR `audit_logs` (24th direct tenant_id table)
--    Reinforces migration 004 immutability triggers at the RLS policy layer.
-- ==============================================================================
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_audit_logs ON public.audit_logs;
DROP POLICY IF EXISTS tenant_audit_logs_select ON public.audit_logs;
DROP POLICY IF EXISTS tenant_audit_logs_insert ON public.audit_logs;

CREATE POLICY tenant_audit_logs_select ON public.audit_logs
    FOR SELECT
    USING (tenant_id = public.current_tenant_id());

CREATE POLICY tenant_audit_logs_insert ON public.audit_logs
    FOR INSERT
    WITH CHECK (tenant_id = public.current_tenant_id());

-- Deliberately no FOR UPDATE or FOR DELETE policy on audit_logs.

-- ==============================================================================
-- 4. PARENT-JOIN TABLES (25th & 26th tables from 002 — no direct tenant_id)
-- ==============================================================================
ALTER TABLE public.document_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_pages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_document_pages ON public.document_pages;

CREATE POLICY tenant_isolation_document_pages ON public.document_pages
    FOR ALL
    USING (
        EXISTS (
            SELECT 1
            FROM public.documents d
            WHERE d.id = document_pages.document_id
              AND d.tenant_id = public.current_tenant_id()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.documents d
            WHERE d.id = document_pages.document_id
              AND d.tenant_id = public.current_tenant_id()
        )
    );

ALTER TABLE public.scenario_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_results FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_scenario_results ON public.scenario_results;

CREATE POLICY tenant_isolation_scenario_results ON public.scenario_results
    FOR ALL
    USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_results.scenario_id
              AND s.tenant_id = public.current_tenant_id()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_results.scenario_id
              AND s.tenant_id = public.current_tenant_id()
        )
    );

-- ==============================================================================
-- 5. HARDEN TENANT-ADJACENT TABLES IDENTIFIED IN D5-01 AUDIT (`tenants`, `roles`)
--    NOTE: `users` remains auth-plane (queried pre-tenant during login) and
--          MUST have column/table privileges restricted strictly at the role
--          layer. Cross-tenant provisioning runs only via the dedicated
--          admin/migration role.
-- ==============================================================================
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_self_select_tenants ON public.tenants;
CREATE POLICY tenant_self_select_tenants ON public.tenants
    FOR SELECT
    USING (id = public.current_tenant_id());

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_or_system_read_roles ON public.roles;
DROP POLICY IF EXISTS tenant_write_roles ON public.roles;

CREATE POLICY tenant_or_system_read_roles ON public.roles
    FOR SELECT
    USING (tenant_id IS NULL OR tenant_id = public.current_tenant_id());

CREATE POLICY tenant_write_roles ON public.roles
    FOR INSERT
    WITH CHECK (tenant_id = public.current_tenant_id());

-- ==============================================================================
-- 6. APPLICATION ROLE PRIVILEGE CHECKLIST (EXECUTED BY DBA IN STAGING — NOT AUTO-RUN)
-- ==============================================================================
-- Example non-owner, NOBYPASSRLS role provisioning (replace secret via Vault/IAM):
--
--   CREATE ROLE taxation_app_rw LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
--       NOINHERIT NOREPLICATION NOBYPASSRLS;
--   GRANT USAGE ON SCHEMA public TO taxation_app_rw;
--   GRANT EXECUTE ON FUNCTION public.current_tenant_id() TO taxation_app_rw;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO taxation_app_rw;
--   REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM taxation_app_rw;
--   REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.tenants FROM taxation_app_rw;
--   -- Revoke direct write access on shared statutory reference tables:
--   REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.countries, public.business_activities FROM taxation_app_rw;
--
-- Cross-tenant platform administration MUST use a separate audited admin service
-- role (e.g., `taxation_platform_admin`) with MFA, break-glass approval, and
-- immutable audit logging—never `SET app.is_superadmin = 'true'`.

-- (Transaction committed by migration runner)
