-- ==============================================================================
-- PostgreSQL 16 Live RLS Verification Script (NON-DESTRUCTIVE — ROLLBACK SAFE)
-- File: scripts/verify-pg16-rls.sql
--
-- USAGE (in approved PostgreSQL 16 staging ONLY — NEVER run as superuser for
-- isolation proof; test executes SET LOCAL ROLE taxation_app_rw):
--
--   psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verify-pg16-rls.sql
--
-- PREREQUISITES:
--   1. Migrations 001..006 applied on PostgreSQL 16 staging.
--   2. Non-owner, NOSUPERUSER, NOBYPASSRLS role `taxation_app_rw` provisioned
--      per 006_secure_tenant_rls.sql section 6.
--   3. All test rows are created and verified inside a single transaction
--      ending in ROLLBACK so staging data is left untouched.
-- ==============================================================================

\echo '=== D5-02 PostgreSQL 16 Security & RLS Verification ==='
SELECT version() AS postgres_version, current_user AS connected_as, NOW() AS executed_at_utc;

-- ------------------------------------------------------------------------------
-- Check 0: Catalog check — ZERO policies anywhere in public schema mention is_superadmin
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    bad_count INT;
BEGIN
    SELECT COUNT(*) INTO bad_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
          COALESCE(qual, '') ILIKE '%is_superadmin%'
          OR COALESCE(with_check, '') ILIKE '%is_superadmin%'
      );
    IF bad_count > 0 THEN
        RAISE EXCEPTION 'FAIL Check 0: Found % policy(ies) still referencing is_superadmin!', bad_count;
    END IF;
    RAISE NOTICE 'PASS Check 0: Zero pg_policies reference is_superadmin.';
END $$;

-- ------------------------------------------------------------------------------
-- Check 1: FORCE ROW LEVEL SECURITY enabled on all 26 core + 2 hardened tables
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
    rls_on BOOLEAN;
    force_on BOOLEAN;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'companies','legal_entities','branches','tenant_users',
        'tax_registrations','tax_periods','counterparties','transactions',
        'transaction_lines','documents','document_pages','invoices',
        'contracts','tax_calculations','tax_risks','compliance_tasks',
        'workflows','approvals','notifications','scenarios',
        'scenario_results','evidence_links','audit_logs','integrations',
        'api_keys','tenant_retention_policies','tenants','roles'
    ]
    LOOP
        SELECT c.relrowsecurity, c.relforcerowsecurity
          INTO rls_on, force_on
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = tbl;

        IF NOT COALESCE(rls_on, FALSE) OR NOT COALESCE(force_on, FALSE) THEN
            RAISE EXCEPTION 'FAIL Check 1: Table public.% missing ENABLE/FORCE RLS (rls=%, force=%)', tbl, rls_on, force_on;
        END IF;
    END LOOP;
    RAISE NOTICE 'PASS Check 1: ENABLE + FORCE ROW LEVEL SECURITY verified on all 28 tables.';
END $$;

-- ------------------------------------------------------------------------------
-- Check 2: Application role privilege audit (NOSUPERUSER, NOBYPASSRLS, non-owner)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    is_super BOOLEAN;
    is_bypass BOOLEAN;
    owned_cnt INT;
BEGIN
    SELECT rolsuper, rolbypassrls INTO is_super, is_bypass
    FROM pg_roles WHERE rolname = 'taxation_app_rw';

    IF is_super IS NULL THEN
        RAISE EXCEPTION 'FAIL Check 2: Role taxation_app_rw does not exist.';
    END IF;
    IF is_super OR is_bypass THEN
        RAISE EXCEPTION 'FAIL Check 2: taxation_app_rw has unsafe privileges (rolsuper=%, rolbypassrls=%)', is_super, is_bypass;
    END IF;

    SELECT COUNT(*) INTO owned_cnt
    FROM pg_tables
    WHERE schemaname = 'public' AND tableowner = 'taxation_app_rw';

    IF owned_cnt > 0 THEN
        RAISE EXCEPTION 'FAIL Check 2: taxation_app_rw owns % public table(s); must be non-owner.', owned_cnt;
    END IF;

    RAISE NOTICE 'PASS Check 2: taxation_app_rw is NOSUPERUSER, NOBYPASSRLS, and non-owner.';
END $$;

-- ------------------------------------------------------------------------------
-- Checks 3..12: Live Data Isolation under taxation_app_rw (always ROLLBACK)
-- ------------------------------------------------------------------------------
BEGIN;

-- Seed two synthetic tenants & companies (as migration owner before dropping role)
INSERT INTO public.tenants (id, tenant_code, tenant_name, primary_contact_email)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'D5-RLS-A', 'D5 Test Tenant A', 'test-a@example.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'D5-RLS-B', 'D5 Test Tenant B', 'test-b@example.invalid');

INSERT INTO public.companies (id, tenant_id, company_code, name_en)
VALUES
  ('aaaa1111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'CMP-A', 'Tenant A Holdings'),
  ('bbbb2222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', 'CMP-B', 'Tenant B Holdings');

-- Drop privileges to actual application role
SET LOCAL ROLE taxation_app_rw;

-- Check 3: Missing tenant context fails closed (0 rows)
SELECT set_config('app.current_tenant_id', '', true);
DO $$
DECLARE cnt INT;
BEGIN
    SELECT COUNT(*) INTO cnt FROM public.companies;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 3: Missing tenant context leaked % rows!', cnt;
    END IF;
    RAISE NOTICE 'PASS Check 3: Missing tenant context fails closed (0 rows).';
END $$;

-- Check 4: Malformed/invalid tenant context fails closed (0 rows, no crash)
SELECT set_config('app.current_tenant_id', 'not-a-valid-uuid', true);
DO $$
DECLARE cnt INT;
BEGIN
    SELECT COUNT(*) INTO cnt FROM public.companies;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 4: Invalid tenant context leaked % rows!', cnt;
    END IF;
    RAISE NOTICE 'PASS Check 4: Invalid tenant context fails closed (0 rows).';
END $$;

-- Check 5: Forged app.is_superadmin = 'true' grants ZERO cross-tenant access
SELECT set_config('app.current_tenant_id', '', true);
SELECT set_config('app.is_superadmin', 'true', true);
DO $$
DECLARE cnt INT;
BEGIN
    SELECT COUNT(*) INTO cnt FROM public.companies;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 5: Forged app.is_superadmin leaked % rows!', cnt;
    END IF;
    RAISE NOTICE 'PASS Check 5: Forged app.is_superadmin=true grants 0 rows without tenant context.';
END $$;

-- Switch to Tenant A context WITH forged app.is_superadmin=true
SELECT set_config('app.current_tenant_id', '11111111-1111-4111-8111-111111111111', true);
SELECT set_config('app.is_superadmin', 'true', true);

-- Check 6: Tenant A reads ONLY Tenant A (even with app.is_superadmin=true)
DO $$
DECLARE
    cnt_a INT;
    cnt_b INT;
BEGIN
    SELECT COUNT(*) INTO cnt_a FROM public.companies WHERE tenant_id = '11111111-1111-4111-8111-111111111111';
    SELECT COUNT(*) INTO cnt_b FROM public.companies WHERE tenant_id = '22222222-2222-4222-8222-222222222222';
    IF cnt_a <> 1 OR cnt_b <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 6: Expected A=1, B=0; got A=%, B=%', cnt_a, cnt_b;
    END IF;
    RAISE NOTICE 'PASS Check 6: Tenant A reads only Tenant A (A=1, B=0) despite app.is_superadmin=true.';
END $$;

-- Check 7: Tenant A cannot UPDATE Tenant B
DO $$
DECLARE updated INT;
BEGIN
    UPDATE public.companies SET name_en = 'HACKED' WHERE tenant_id = '22222222-2222-4222-8222-222222222222';
    GET DIAGNOSTICS updated = ROW_COUNT;
    IF updated <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 7: Tenant A updated % Tenant B row(s)!', updated;
    END IF;
    RAISE NOTICE 'PASS Check 7: Tenant A UPDATE on Tenant B affected 0 rows.';
END $$;

-- Check 8: Tenant A cannot DELETE Tenant B
DO $$
DECLARE deleted INT;
BEGIN
    DELETE FROM public.companies WHERE tenant_id = '22222222-2222-4222-8222-222222222222';
    GET DIAGNOSTICS deleted = ROW_COUNT;
    IF deleted <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 8: Tenant A deleted % Tenant B row(s)!', deleted;
    END IF;
    RAISE NOTICE 'PASS Check 8: Tenant A DELETE on Tenant B affected 0 rows.';
END $$;

-- Check 9: Tenant A cannot INSERT under Tenant B
DO $$
BEGIN
    INSERT INTO public.companies (tenant_id, company_code, name_en)
    VALUES ('22222222-2222-4222-8222-222222222222', 'EVIL', 'Cross Tenant Insert');
    RAISE EXCEPTION 'FAIL Check 9: Cross-tenant INSERT succeeded!';
EXCEPTION
    WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASS Check 9: Cross-tenant INSERT rejected by RLS WITH CHECK.';
END $$;

-- Check 10: Pooled connection reset clears context completely
SELECT set_config('app.current_tenant_id', '', false);
SELECT set_config('app.is_superadmin', '', false);
DO $$
DECLARE cnt INT;
BEGIN
    SELECT COUNT(*) INTO cnt FROM public.companies;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'FAIL Check 10: Context leaked after pool reset (% rows)!', cnt;
    END IF;
    RAISE NOTICE 'PASS Check 10: Context reset leaves 0 visible rows (no pool bleed).';
END $$;

-- Check 11: audit_logs UPDATE/DELETE blocked under app role
SELECT set_config('app.current_tenant_id', '11111111-1111-4111-8111-111111111111', true);
INSERT INTO public.audit_logs (tenant_id, action, record_type, record_id, reason)
VALUES ('11111111-1111-4111-8111-111111111111', 'CREATE', 'RLS_TEST', 'aaaa1111-1111-4111-8111-111111111111', 'D5 verify');

DO $$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
    BEGIN
        DELETE FROM public.audit_logs WHERE tenant_id = '11111111-1111-4111-8111-111111111111';
    EXCEPTION
        WHEN insufficient_privilege OR raise_exception THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'FAIL Check 11: audit_logs DELETE was permitted under taxation_app_rw!';
    END IF;
    RAISE NOTICE 'PASS Check 11: audit_logs DELETE blocked under taxation_app_rw.';
END $$;

ROLLBACK;
\echo '=== D5-02 COMPLETE (all synthetic test rows rolled back) ==='
