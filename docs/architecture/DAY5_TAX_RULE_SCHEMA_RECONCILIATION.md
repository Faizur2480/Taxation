# ADR-013: Tax Rule Schema Reconciliation & Legacy/Governed Separation Strategy

**Date:** `2026-12-22`  
**Status:** `REQUIRES_APPROVAL` (DBA & Architecture Approval Required Before Staging/Production Execution)  
**Blocker Addressed:** `B-02` (`P1` — `tax_rules` migration-chain collision & related PG 16 provisioning defects)  
**Dependent Blocker:** `B-01` (`P0` — Live PostgreSQL 16 RLS certification MUST NOT execute until `B-02` is closed)  
**Prepared Artifact:** `infrastructure/database/migrations/007_reconcile_tax_rules_separation.sql` (forward-only, NOT auto-applied)

---

## 1. Phase 1 — Repository Synchronization & Inventory

Git operations are prohibited in this workspace. Verification was performed directly against the active filesystem.

### 1.1 SQL Files Present

| File | Lines | Bytes | Role | Non-Comment `is_superadmin` Refs | Internal `BEGIN`/`COMMIT` | Invalid UUID Literals |
|---|---:|---:|---|---:|---|---|
| `infrastructure/database/migrations/001_initial_schema.sql` | 579 | 28,370 | Core 37-table schema incl. legacy `tax_rules` (`L336`), `tax_rule_versions` (`L352`), `tax_calculations` (`L385`) | 0 | 0 / 0 | 0 |
| `infrastructure/database/migrations/002_indexes_and_rls.sql` | 239 | 13,776 | Composite indexes + 26 RLS policies (**P0 bypass source**) | **52** | 0 / 0 | 0 |
| `infrastructure/database/migrations/003_seed_data.sql` | 107 | 9,585 | Reference GCC countries, permissions, roles, demo tenant, 6 legal entities, demo users | 0 | 0 / 0 | **30** |
| `infrastructure/database/migrations/004_g3_g4_recovery_schema.sql` | 219 | 9,720 | IAM hardening, GL double-entry (9 RLS tables), `audit_logs` immutability triggers, currencies | 0 | 0 / 0 | 0 |
| `infrastructure/database/migrations/005_compliance_rag_governance.sql` | 178 | 7,984 | `refresh_tokens`, **colliding `tax_rules` (`L24`)**, `compliance_obligations`, `document_versions`, `idempotency_keys`, `rag_sources`, `rag_chunks` | 0 | 0 / 0 | 0 |
| `infrastructure/database/migrations/006_secure_tenant_rls.sql` | 232 | 10,152 | Forward-only RLS remediation removing `app.is_superadmin` on 26 tables + protecting `tenants`/`roles` + `current_tenant_id()` | 0 | **1 / 1** | 0 |
| `infrastructure/database/migrations/007_reconcile_tax_rules_separation.sql` *(NEW, Day 5.2)* | — | — | Forward-only separation: `governed_tax_rules`, `tax_rule_identity_map`, `v_tax_rules_reconciliation`, FORCE RLS | 0 | 0 / 0 | 0 |
| `scripts/verify-pg16-rls.sql` | 246 | 10,118 | Non-destructive rollback-safe PG 16 RLS test script (Checks `0..11`) | 10 (assertions/tests) | 1 / 0 (`ROLLBACK`) | 0 |

**Synchronization Result:** Migration **`006_secure_tenant_rls.sql` IS present** in the active workspace alongside `001`–`005`. Therefore, the new reconciliation migration is numbered **`007_reconcile_tax_rules_separation.sql`**.

### 1.2 Migration Execution Mechanisms

| Mechanism | Location | Behavior & Risk |
|---|---|---|
| Node/TS Adapter | `apps/api/src/persistence/PostgresPlatformAdapter.ts:116-159` | Reads all `*.sql` files in `infrastructure/database/migrations/` sorted lexicographically; tracks applied files in `_schema_migrations`; wraps **each** file in `BEGIN ... COMMIT` (rolls back on error). |
| Docker InitDB Mount | `infrastructure/docker/docker-compose.yml:13` | Mounts `../database/migrations:/docker-entrypoint-initdb.d:ro` on `pgvector/pgvector:pg16`. Executes `*.sql` alphabetically once on blank volume initialization. |

### 1.3 Consumer & Foreign-Key Dependency Map

| Table / Symbol | File(s) | Nature of Dependency |
|---|---|---|
| `public.tax_rules` (legacy, `001:336`) | `001_initial_schema.sql:354` | Parent FK: `tax_rule_versions.tax_rule_id REFERENCES tax_rules(id) ON DELETE CASCADE` |
| `public.tax_rule_versions` (`001:352`) | `001_initial_schema.sql:395,398` | Parent FKs: `tax_calculations.vat_rule_version_id` and `wht_rule_version_id REFERENCES tax_rule_versions(id)` |
| `public.tax_rules` (colliding governed, `005:24`) | `005_compliance_rag_governance.sql:49,163-177` | Index `idx_tax_rules_lookup(jurisdiction, tax_type, approval_status, effective_from)` + RLS policies referencing `tenant_id` |
| `e2e_tax_rules` (SQLite runtime table) | `apps/api/src/persistence/SqlitePlatformStore.ts:394,528,561,564` | 19 seeded rules across 6 GCC jurisdictions (`AE`: 5, `SA`: 7, `QA`: 2, `BH`: 1, `OM`: 2, `KW`: 2); schema mirrors `005` governed model (with `TEXT` IDs/timestamps/`created_by`). |
| `e2e_tax_rules` API consumer | `apps/api/src/modules/e2e/enterprise.router.ts:59,88,118,136,139,144,152,155,167,176,179,184,255` | Full rule lifecycle (`GET`, `POST`, `submit-review`, `approve` w/ SoD, `publish`, effective-dated `recalculate`). |
| `e2e_tax_rules` health probe | `apps/api/src/modules/health/health.controller.ts:56` | `SELECT COUNT(*) AS cnt FROM e2e_tax_rules` for `/health/ready`. |
| TypeScript rule packs (in-memory) | `services/tax-engine/src/rules/{ae,sa,qa,bh,om,kw}/*RulePack.ts` | Deterministic calculators independent of SQL `tax_rules`. |
| TypeScript rules catalog (in-memory) | `packages/rules-engine/src/rules/gcc-rules.catalog.ts` | Deterministic engine registry independent of SQL `tax_rules`. |
| Zero direct PG `tax_rules` queries | `apps/`, `packages/`, `services/` | Verified via repo-wide search: no live TypeScript/Python code currently runs SQL directly against PostgreSQL `public.tax_rules` or `public.tax_rule_versions`. |

### 1.4 Discrepancies & Newly Discovered Migration-Chain Blockers

| ID | Severity | Finding | Status |
|---|---|---|---|
| **B-02a** | **P1** | `001:336` creates legacy `tax_rules` without `tenant_id`; `005:24` uses `CREATE TABLE IF NOT EXISTS tax_rules (...)` with `tenant_id` (no-op on `001` DB) and fails at `005:169,174` (`column "tenant_id" does not exist`) and `005:49` (`column "jurisdiction" does not exist`). | `BLOCKED` (requires DBA approval) |
| **B-02b** | **P1 (NEW)** | `003_seed_data.sql` contains **30 invalid non-hex UUID literals** (`p0000000-...`, `r0000000-...`, `t0000000-...`, `u0000000-...`, `tu000000-...` on lines 23–29, 35–38, 84–90, 96–98, 104–106). PostgreSQL 16 rejects them with `ERROR: invalid input syntax for type uuid`. | `BLOCKED` (requires DBA approval) |
| **B-02c** | **P2 (NEW)** | `006_secure_tenant_rls.sql` has inner `BEGIN;` (L33) and `COMMIT;` (L232). Inside `PostgresPlatformAdapter.runMigrations()` (which already runs `BEGIN...COMMIT` per file), this causes early commit before inserting into `_schema_migrations`. | `BLOCKED` (requires DBA review) |
| **B-02d** | **P2 (NEW)** | `004:203` and `005:152,169,174` cast `NULLIF(current_setting('app.current_tenant_id', true), '')::uuid` directly rather than calling `public.current_tenant_id()` (from `006`). Malformed non-empty tenant GUCs raise an exception rather than returning `NULL` (still fails closed, but inconsistent). | `REQUIRES_APPROVAL` |
| **B-02e** | **P2 (NEW)** | `005:46` defines `UNIQUE (rule_id, version)` without `tenant_id`, allowing cross-tenant rule ID collisions/enumeration. Fixed in `007`'s `governed_tax_rules` via PostgreSQL 16 `UNIQUE NULLS NOT DISTINCT (tenant_id, rule_id, version)`. | `IMPLEMENTED_NOT_TESTED` (in `007`) |
| **B-02f** | **P2 (NEW)** | `004:9` executes unguarded `CREATE EXTENSION IF NOT EXISTS vector;` (unlike `001:12-18`), making `pgvector` strictly mandatory for sequential migration on PostgreSQL 16 (`pgvector/pgvector:pg16`). | `VERIFIED` (code inspection) |

---

## 2. Phase 2 — Schema Comparison & Architecture Decision

### 2.1 Incompatibility Matrix

| Dimension | Legacy Model (`001_initial_schema.sql:336-364`) | Governed Model (`005_compliance_rag_governance.sql:24-47` & SQLite `e2e_tax_rules`) |
|---|---|---|
| Primary identity | `id UUID`, `rule_code VARCHAR(100) UNIQUE` | `id UUID`, `rule_id VARCHAR(80)` |
| Tenant scoping | None (global only) | `tenant_id UUID NULL` (`NULL` = global statutory, non-NULL = tenant override) |
| Jurisdiction | `country_code VARCHAR(2) REFERENCES countries(country_code)` | `jurisdiction CHAR(2) CHECK (IN ('AE','SA','QA','BH','OM','KW'))` |
| Tax type | `tax_type VARCHAR(50)` (unconstrained) | `tax_type VARCHAR(32) CHECK (IN ('VAT','CIT','WHT','TP','FREE_ZONE','EXEMPTION','FILING_DEADLINE','PAYMENT_DEADLINE','ADJUSTMENT'))` |
| Versioning | Separate child table `tax_rule_versions` (`version_tag`, `effective_from`, `effective_to`, `rule_parameters JSONB`, `is_approved`, `approved_by VARCHAR(100)`) | Inline versioned rows (`version VARCHAR(32)`, `rate NUMERIC(8,4)`, `effective_from`, `effective_to`) |
| Source references | `statutory_law_name`, `statutory_article`, `gazette_reference`, `official_source_url` | `official_source TEXT`, `statutory_citation TEXT` |
| Governance & SoD | `is_approved BOOLEAN`, `approved_by VARCHAR(100)` (no author column, no SoD CHECK) | `approval_status`, `certification_status`, `review_date`, `test_vector_json`, `created_by UUID`, `approved_by UUID`, `approved_at TIMESTAMPTZ`, `CHECK (approved_by IS NULL OR approved_by <> created_by)` |
| Downstream FKs | `tax_rule_versions.tax_rule_id` → `tax_calculations.{vat,wht}_rule_version_id` | None in PG yet; SQLite `e2e_tax_calculations` stores snapshot fields |

### 2.2 Options Evaluated

| Option | Summary | Assessment |
|---|---|---|
| **Option A — Separation *(SELECTED)*** | Preserve legacy `public.tax_rules` and `public.tax_rule_versions` untouched; introduce `public.governed_tax_rules` plus explicit `public.tax_rule_identity_map` and read-only view `public.v_tax_rules_reconciliation`. | Zero data destruction, 100% FK preservation for `tax_rule_versions` and `tax_calculations`, clean RLS (global rows read-only to tenants), prevents cross-tenant rule collisions via `UNIQUE NULLS NOT DISTINCT`, zero fabricated dates/approvals. |
| **Option B — In-Place Migration *(REJECTED)*** | `ALTER TABLE tax_rules` to add `tenant_id`, `rule_id`, `jurisdiction`, `version`, `rate`, `effective_from`, `approval_status`, `created_by`. | **Unsafe.** Breaks 1:N version semantics (`tax_rules` vs `tax_rule_versions`), conflicts with `tax_rules.rule_code UNIQUE`, cannot populate mandatory `NOT NULL` columns (`effective_from`, `created_by UUID`, `official_source`) without fabricating data, risks breaking existing legacy FKs/assumptions. |

### 2.3 Decision

**Select Option A — Legacy/Governed Table Separation.**

---

## 3. Explicit Mapping Contract (Legacy ↔ Governed)

No automated migration script fabricates missing values. Every mapping row in `public.tax_rule_identity_map` starts at `PENDING_SME_CONFIRMATION` until verified against authoritative gazette sources.

| Governed Column | Legacy Source | Mapping Rule |
|---|---|---|
| `tenant_id` | *(absent)* | `NULL` for authoritative global statutory rules; tenant UUID only for tenant-specific overrides. |
| `rule_id` | `tax_rules.rule_code` | Explicit 1:1 identity recorded in `tax_rule_identity_map`. No automatic renaming. |
| `jurisdiction` | `tax_rules.country_code` | Direct ISO-2 code match (`AE`,`SA`,`QA`,`BH`,`OM`,`KW`), FK-constrained to `public.countries(country_code)`. |
| `version` | `tax_rule_versions.version_tag` | Map per version row (1 legacy rule : N versions → N governed rows). Never flatten history. |
| `rate` | `tax_rule_versions.rule_parameters` | Extract only where explicitly numeric and SME-verified; never infer or default silently. |
| `official_source` | `tax_rules.statutory_law_name` + `gazette_reference` + `official_source_url` | Concatenate authoritative fields during DBA/SME import; never invent missing URLs. |
| `statutory_citation` | `tax_rules.statutory_law_name` + `statutory_article` | Preserve exact law name & article citation. |
| `effective_from` / `effective_to` | `tax_rule_versions.effective_from` / `effective_to` | **Authoritative copy only.** Missing dates halt import (`effective_date_source` records provenance). |
| `approval_status` | `tax_rule_versions.is_approved` | Do **not** auto-promote to `PUBLISHED` or `APPROVED` without UUID `created_by`/`approved_by` SoD audit record. |
| `certification_status` | *(absent in legacy)* | Always defaults to `PENDING_LEGAL_SME_REVIEW`. Only signed legal SME memos promote to `CERTIFIED_LAUNCH`. |
| `created_by` / `approved_by` | `tax_rule_versions.approved_by` (`VARCHAR(100)`) | Type mismatch with PG `UUID` (and SQLite `'system-author'` text sentinel). Must map to canonical IAM `users.id` UUIDs via DBA seed mapping; never synthesize fake UUID approvals. |

---

## 4. Duplicate & Ambiguity Prevention

- `public.governed_tax_rules`: `CONSTRAINT uq_governed_tax_rules_tenant_rule_version UNIQUE NULLS NOT DISTINCT (tenant_id, rule_id, version)` (native PostgreSQL 16) prevents duplicate global rows **and** isolates tenant overrides from global/other-tenant namespaces.
- `public.tax_rule_identity_map`: `CONSTRAINT uq_tax_rule_identity_map_triple UNIQUE NULLS NOT DISTINCT (legacy_tax_rule_id, legacy_rule_version_id, governed_tax_rule_id)` prevents duplicate linkage records.
- `CHECK (effective_to IS NULL OR effective_to >= effective_from)` prevents inverted date ranges.
- `CHECK (approved_by IS NULL OR approved_by <> created_by)` enforces Segregation of Duties at the database layer.
- `CHECK ((approved_by IS NULL AND approved_at IS NULL) OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))` enforces paired approval metadata.

---

## 5. RLS & Security Design for `007`

- `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` on `governed_tax_rules` and `tax_rule_identity_map`.
- Uses hardened `public.current_tenant_id()` from `006` (zero `app.is_superadmin` references).
- `governed_tax_rules`:
  - `SELECT`: `tenant_id IS NULL OR tenant_id = public.current_tenant_id()` (reads global statutory + own tenant rules).
  - `INSERT`/`UPDATE`/`DELETE`: `tenant_id IS NOT NULL AND tenant_id = public.current_tenant_id()` (tenants cannot create, modify, or delete global statutory rules).
- `tax_rule_identity_map`:
  - `SELECT`: via `EXISTS` join to `governed_tax_rules` (`tenant_id IS NULL OR tenant_id = public.current_tenant_id()`).
  - `INSERT`/`UPDATE`/`DELETE`: via `EXISTS` join requiring `gr.tenant_id IS NOT NULL AND gr.tenant_id = public.current_tenant_id()`.
- Legacy `tax_rules` and `tax_rule_versions`: DBA grant checklist restricts `taxation_app_rw` to `SELECT` only (revokes `INSERT/UPDATE/DELETE/TRUNCATE`).

---

## 6. Clean-Install vs Existing-DB Upgrade Path (CRITICAL TRUTH)

Because `001`–`005` and `006` were **not rewritten** (frozen per management authorization), adding `007` **after** `005` **cannot retroactively prevent `003` or `005` from failing** when executed verbatim on PostgreSQL 16:

| Scenario | Outcome Without Approved `003`/`005` Patch | Required DBA-Approved Action Before Execution |
|---|---|---|
| **Clean DB (`001`→`007` verbatim)** | **FAILS** at `003_seed_data.sql:23` (invalid UUID `p0000000-...`), and even after `003` fix, **FAILS** at `005_compliance_rag_governance.sql:49,169,174` (`tax_rules` missing `jurisdiction`/`tenant_id`). | DBA approves a **baseline fix** (on a dedicated release branch) replacing non-hex UUIDs in `003` and targeting `005`'s tax-rule DDL/index/RLS to `governed_tax_rules` (or skipping `005`'s conflicting `tax_rules` block so `007` creates it cleanly), plus removing inner `BEGIN;/COMMIT;` from `006`. |
| **Existing Pre-005 DB (`001`–`004` already applied)** | **FAILS** at `005` unless `005`'s `tax_rules` block is patched/skipped. | Snapshot/backup first, verify legacy `tax_rules` / `tax_rule_versions` row counts, apply DBA-approved `005`→`006`→`007`, verify `v_tax_rules_reconciliation` counts match pre-upgrade legacy counts exactly. |
| **Pre-007 DB with `006` already applied** | `007` applies cleanly inside a single transaction with zero mutation to `tax_rules`/`tax_rule_versions`. | Run `007` in staging PG 16, execute `SELECT * FROM public.v_tax_rules_reconciliation;`, then proceed to `B-01` RLS verification. |

---

## 7. Rollback Limitations

- Dropping `governed_tax_rules`, `tax_rule_identity_map`, and `v_tax_rules_reconciliation` will destroy any governed rules or identity links created after `007`.
- Preferred rollback strategy: **PostgreSQL Point-in-Time Recovery (PITR)** to pre-migration snapshot, or forward-fix migration.
- Legacy `public.tax_rules`, `public.tax_rule_versions`, and `public.tax_calculations` are never altered by `007`.

---

## 8. Required Approvals Checklist

- [ ] **DBA Approval:** Confirm `003` invalid UUID remediation, `005` `tax_rules` target resolution, and `006` transaction-wrapper cleanup before staging clean-install.
- [ ] **Architecture Approval:** Ratify ADR-013 legacy/governed separation (`governed_tax_rules` + `tax_rule_identity_map`).
- [ ] **Tax / Legal SME Approval:** Confirm authoritative `effective_from`, rates, and citations before populating any `governed_tax_rules` row as `CERTIFIED_LAUNCH` (especially QA, BH, OM, KW).
- [ ] **Security / DevSecOps Approval:** Confirm `taxation_app_rw` role (`NOSUPERUSER`, `NOBYPASSRLS`, non-owner) prior to executing `B-01`.
