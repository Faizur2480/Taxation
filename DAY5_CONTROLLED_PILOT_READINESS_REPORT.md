# Day 5 Controlled Pilot Readiness Report

**Report Date:** `2026-12-22T17:07:24Z`  
**Scope:** Stages `D5-01` through `D5-08` (Security & Operational Blocker Closure)  
**Baseline:** Frozen Day 4 workspace (no Day 4 UI modifications, no migration rewrites, no database/WAL/SHM edits)  
**Git Branch / Commit / PR:** `BLOCKED` — Git commands, branching, commits, and PR creation are prohibited by active workspace operating rules.

---

## 1. Executive Summary & Release Decision

| Release Stage | Decision | Rationale |
|---|---|---|
| **Commercial Demonstration** | **READY** | Auth gate, least-privilege read-only preview, Day 4 UI, live health/readiness probes, and all 4 automated suites pass fresh (324/324 assertions). Uses synthetic demo data and does not rely on live PostgreSQL `app.is_superadmin` bypass. |
| **Controlled Pilot** | **NO-GO** | Release-critical blockers remain open: `006_secure_tenant_rls.sql` has **not** been executed against live PostgreSQL 16 staging (`D5-02 BLOCKED`), `001`→`005` `tax_rules` migration-chain collision requires DBA reconciliation, Python/mobile lockfiles & vulnerability audits are incomplete (`D5-03`/`D5-04`), 4 GCC jurisdictions lack recorded legal SME sign-off (`D5-05`), and headless browser visual QA is unexecuted (`D5-06`). |
| **Production** | **NO-GO** | Dependent on Controlled Pilot acceptance plus independent security penetration testing, production key/vault provisioning, backups/DR drills, and regulatory sign-off. |

---

## 2. Repository & Baseline Identification

- **SQL Migrations Present (`infrastructure/database/migrations/`):**
  - `001_initial_schema.sql` (580 lines)
  - `002_indexes_and_rls.sql` (240 lines — **P0 vulnerability source**)
  - `003_seed_data.sql` (clean: zero `is_superadmin`, `SECURITY DEFINER`, `BYPASSRLS`, or `GRANT`/`REVOKE` refs)
  - `004_g3_g4_recovery_schema.sql` (220 lines — strict tenant-only RLS, immutable `audit_logs` triggers)
  - `005_compliance_rag_governance.sql` (179 lines — strict RLS on 4 tenant tables + tenant-or-global on 3 tables)
  - **`006_secure_tenant_rls.sql` (NEW, forward-only, NOT auto-applied)**
- **Verification Harness Added:** `scripts/verify-pg16-rls.sql` (non-destructive, rollback-safe PG 16 test script)
- **Adapter Hardened:** `apps/api/src/persistence/PostgresPlatformAdapter.ts` (strict canonical UUID regex on line 88)
- **Database Files Untouched:** `/123`, `/123-shm`, `/123-wal` were not modified.
- **No Live Gemini Calls:** All verification suites executed with `GEMINI_API_KEY=` unset.

---

## 3. Confirmed Security Findings (D5-01)

### Finding P0-1 — Application-Controlled `app.is_superadmin` RLS Bypass (`002_indexes_and_rls.sql`)
- **Severity:** `P0 — Critical`
- **Status:** **Remediated in forward-only SQL (`006_secure_tenant_rls.sql`); live PG 16 verification `BLOCKED`.**
- **Root Cause:** All 26 policies in `002_indexes_and_rls.sql` (lines 112–238) grant full `USING` and `WITH CHECK` access whenever `current_setting('app.is_superadmin', true) = 'true'`. Any session holding the app role can bypass tenant isolation via `SET app.is_superadmin = 'true'`.
- **Application Usage Audit:** Repository-wide grep confirmed **zero** runtime occurrences of `app.is_superadmin` in `apps/` or `packages/`. Removing the bypass introduces no application-code regression.

### Finding P1-1 — Migration-Chain Collision on `tax_rules` (`001` vs `005`)
- **Severity:** `P1 — High` (blocks clean sequential PG 16 provisioning `001`→`006`)
- **Confirmed Fact:**
  - `001_initial_schema.sql:336` defines `tax_rules` **without** `tenant_id`.
  - `005_compliance_rag_governance.sql:24` uses `CREATE TABLE IF NOT EXISTS tax_rules (...)` **with** `tenant_id` and then creates RLS policies referencing `tenant_id` (lines 169, 174).
  - On a fresh database, `005`'s `CREATE TABLE IF NOT EXISTS` becomes a no-op and policy creation fails with `column "tenant_id" does not exist`.
- **Action Required:** DBA-approved forward reconciliation prior to running `001..006` on a blank PostgreSQL 16 staging instance. Neither `001` nor `005` was rewritten.

### Finding P1-2 — Unprotected Tenant-Adjacent Tables (`tenants`, `roles`) & Loose Adapter UUID Regex
- **Severity:** `P1 — High`
- **Confirmed Facts:**
  - `tenants` (`001:57`) and `roles` (`001:131`, nullable `tenant_id`) had **no** RLS enabled in `002`/`004`/`005`.
  - `users` (`001:147`) is queried pre-tenant during login (auth-plane) and requires narrow role-level privileges.
  - `PostgresPlatformAdapter.ts:88` previously checked `/^[0-9a-f-]{36}$/i` (accepts malformed strings such as 36 hyphens). **Fixed** to canonical UUID regex `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`.
- **Connection Pooling Review (`PostgresPlatformAdapter.ts:98–109`):** Uses transaction-local `set_config('app.current_tenant_id', $1, true)` inside `BEGIN...COMMIT/ROLLBACK` plus defensive `set_config('app.current_tenant_id', '', false)` in `finally` before `client.release()`. No `app.is_superadmin` setting is ever written.
- **`SECURITY DEFINER` Audit:** Zero `SECURITY DEFINER` functions exist in `001`–`005`. `current_tenant_id()` in `006` is explicitly `SECURITY INVOKER` with `SET search_path = pg_catalog, public` and `REVOKE ALL ... FROM PUBLIC`.
- **Role Ownership Gap:** No `CREATE ROLE` / `NOBYPASSRLS` provisioning script existed in `001`–`005`. Section 6 of `006_secure_tenant_rls.sql` provides the DBA role template (`taxation_app_rw`: `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT`, `NOREPLICATION`, `NOBYPASSRLS`, non-table-owner).

---

## 4. Affected-Table Inventory (`002_indexes_and_rls.sql` → `006_secure_tenant_rls.sql`)

| # | Table | Original Policy (`002`) | Remediated Policy (`006`) | Bypass Removed? | FORCE RLS |
|---|---|---|---|---|---|
| 1 | `companies` | `tenant_isolation_companies` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 2 | `legal_entities` | `tenant_isolation_legal_entities` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 3 | `branches` | `tenant_isolation_branches` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 4 | `tenant_users` | `tenant_isolation_tenant_users` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 5 | `tax_registrations` | `tenant_isolation_tax_registrations` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 6 | `tax_periods` | `tenant_isolation_tax_periods` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 7 | `counterparties` | `tenant_isolation_counterparties` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 8 | `transactions` | `tenant_isolation_transactions` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 9 | `transaction_lines` | `tenant_isolation_transaction_lines` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 10 | `documents` | `tenant_isolation_documents` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 11 | `document_pages` | `tenant_isolation_document_pages` | `EXISTS` join to `public.documents` (`d.tenant_id = public.current_tenant_id()`) | YES | YES |
| 12 | `invoices` | `tenant_isolation_invoices` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 13 | `contracts` | `tenant_isolation_contracts` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 14 | `tax_calculations` | `tenant_isolation_tax_calculations` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 15 | `tax_risks` | `tenant_isolation_tax_risks` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 16 | `compliance_tasks` | `tenant_isolation_compliance_tasks` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 17 | `workflows` | `tenant_isolation_workflows` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 18 | `approvals` | `tenant_isolation_approvals` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 19 | `notifications` | `tenant_isolation_notifications` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 20 | `scenarios` | `tenant_isolation_scenarios` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 21 | `scenario_results` | `tenant_isolation_scenario_results` | `EXISTS` join to `public.scenarios` (`s.tenant_id = public.current_tenant_id()`) | YES | YES |
| 22 | `evidence_links` | `tenant_isolation_evidence_links` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 23 | `audit_logs` | `tenant_isolation_audit_logs` | Split `FOR SELECT` + `FOR INSERT` only (no UPDATE/DELETE policy) | YES | YES |
| 24 | `integrations` | `tenant_isolation_integrations` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 25 | `api_keys` | `tenant_isolation_api_keys` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 26 | `tenant_retention_policies` | `tenant_isolation_tenant_retention_policies` | `tenant_id = public.current_tenant_id()` | YES | YES |
| 27 | `tenants` *(newly protected)* | None | `FOR SELECT`: `id = public.current_tenant_id()` | N/A | YES |
| 28 | `roles` *(newly protected)* | None | `FOR SELECT`: `tenant_id IS NULL OR tenant_id = public.current_tenant_id()`; `FOR INSERT`: `tenant_id = public.current_tenant_id()` | N/A | YES |

**Static Verification Executed (`2026-12-22T17:07:23Z`):**
- `002_POLICY_TABLES: 26`
- `006_NON_COMMENT_IS_SUPERADMIN_REFS: 0`
- `006_MISSING_TABLES: []`

**Rollback Consideration:** Rolling back to `002` policies reintroduces the P0 `app.is_superadmin` cross-tenant bypass and requires formal security exception approval. Preferred rollback is PITR or forward-fix migration.

---

## 5. Live PostgreSQL 16 Security Testing (D5-02)

- **Status:** **`BLOCKED`** — No PostgreSQL binaries (`psql`, `postgres`, `pg_ctl`, `initdb`) and no `DATABASE_URL` / `PGHOST` / `PGPORT` / `POSTGRES*` env vars exist in this container.
- **Prepared Artifact:** `scripts/verify-pg16-rls.sql` (non-destructive; seeds 2 synthetic tenants inside `BEGIN ... ROLLBACK` and drops privileges via `SET LOCAL ROLE taxation_app_rw`). Covers Checks `0..11`: zero `is_superadmin` policies, `ENABLE + FORCE RLS` on 28 tables, `NOSUPERUSER / NOBYPASSRLS / non-owner` audit, missing/invalid tenant fail-closed, forged `app.is_superadmin='true'` rejection, cross-tenant `SELECT`/`UPDATE`/`DELETE`/`INSERT` blocking, pool-reset leak check, and `audit_logs` `DELETE` block.
- **Evidence Timestamp / Execution:** `NOT_EXECUTED` (awaiting approved PostgreSQL 16 staging instance).

---

## 6. Python Dependency Audit & Reproducibility (D5-03)

- **Status:** **`BLOCKED`** (lockfile generation & vulnerability scan unavailable).
- **Environment Observed:** `Python 3.11.2`; **no** `pip`, `pip3`, `pip-audit`, `uv`, or `poetry` installed in container.
- **Files Inspected:** `apps/ai-service/requirements.txt` (10 direct pins, no lockfile, no SHA-256 hashes), `apps/ai-service/main.py` (343 lines; `python3 -m py_compile` → **`PY_COMPILE_OK`**).
- **Direct Dependencies (`apps/ai-service/requirements.txt`):**
  `fastapi==0.115.6`, `uvicorn[standard]==0.34.0`, `pydantic==2.10.4`, `google-genai==0.1.1` *(early legacy pin — review before pilot)*, `opentelemetry-api==1.29.0`, `opentelemetry-sdk==1.29.0`, `opentelemetry-instrumentation-fastapi==0.50b0` *(pre-release beta)*, `psycopg2-binary==2.9.10`, `pgvector==0.3.6`, `python-dotenv==1.0.1`.
- **Observation:** `apps/ai-service/main.py` lines 1–80 do not import `psycopg2`, `pgvector`, `opentelemetry`, or `google-genai` directly — verify which dependencies are actually needed in CI before locking to minimize attack surface.
- **Required CI Action:** In a Python 3.11 environment with `pip-tools` and `pip-audit`:
  1. `pip-compile --generate-hashes apps/ai-service/requirements.txt -o apps/ai-service/requirements.lock`
  2. Clean venv test: `pip install --require-hashes -r apps/ai-service/requirements.lock`
  3. Vulnerability scan: `pip-audit -r apps/ai-service/requirements.lock`

---

## 7. Mobile Dependency Audit & Reproducibility (D5-04)

- **Status:** **`BLOCKED`** (lockfile & build verification pending mobile CI).
- **Framework & Package Manager Detected:** Expo (`~51.0.0`) / React Native (`0.74.1`) / React (`18.2.0`), TypeScript (`^5.1.3`), standalone `apps/mobile/package.json` (**separate** from root React 19 / Bun app). Available tools in container: `npm 10.9.9`, `yarn`, `bun 1.4.5`. No `package-lock.json` or `yarn.lock` exists inside `apps/mobile/`.
- **Dependencies:** `expo ~51.0.0`, `expo-status-bar ~1.12.1`, `expo-secure-store ~13.0.2`, `expo-local-authentication ~14.0.1`, `react 18.2.0`, `react-native 0.74.1`; devDeps `@babel/core ^7.20.0`, `@types/react ~18.2.45`, `typescript ^5.1.3`.
- **Note:** `apps/mobile/tsconfig.json` has `"strict": false`.
- **Required CI Action:** Standardize on `npm` in `apps/mobile/` (do not mix with root `bun.lock`): generate `apps/mobile/package-lock.json`, verify `npm ci`, run `npm audit`, and run `npx expo-doctor` + `npx tsc --noEmit`.
- **Root Web/API JS Audit Executed (`2026-12-22T17:07:24Z`):** `bun audit v1.4.5` → **No vulnerabilities found (checked 278 packages)**.

---

## 8. Statutory Validation & SME Approval Register (D5-05)

Source of truth: `apps/api/src/persistence/SqlitePlatformStore.ts:570–590`. **Zero SME approvals were fabricated.**

| Jurisdiction | Rule Count | Code Status | Effective Dates / Citations Recorded | SME Approval Status | Sign-Off Evidence |
|---|---|---|---|---|---|
| **AE (UAE)** | 5 | `CERTIFIED_LAUNCH` | `AE-FTA-VAT-STD-01` (5%, `2018-01-01`, Law 8/2017 Art. 3), `RCM` (Art. 48), `ZERO` (Art. 45), `EXEMPT` (Art. 46), `AE-FTA-CIT-STD-01` (9% > AED 375k, `2023-06-01`, Law 47/2022 Art. 3) | Seeded as `CERTIFIED_LAUNCH` (`review_date: 2026-06-30`) — re-confirm external SME memo before production | Repo seed metadata only |
| **SA (KSA)** | 7 | `CERTIFIED_LAUNCH` | `SA-ZATCA-VAT-STD15-01` (15%, `2020-07-01`, Art. 25), `IMPORT` (Art. 47), `ZERO` (Art. 32), `EXEMPT` (Art. 29), `WHT-TECH05` (5%), `WHT-ROYL15` (15%), `WHT-MGMT20` (20%, RD M/1 Art. 68, `2004-07-30`) | Seeded as `CERTIFIED_LAUNCH` (`review_date: 2026-06-30`) — re-confirm external SME memo before production | Repo seed metadata only |
| **QA (Qatar)** | 2 | `PENDING_LEGAL_SME_REVIEW` | `QA-GTA-WHT-05` (5%, `2019-12-12`, Law 24/2018 Exec. Regs Art. 33); `QA-GTA-VAT-00` (0%, pending enactment) | **PENDING SME APPROVAL** | **None recorded** |
| **BH (Bahrain)** | 1 | `PENDING_LEGAL_SME_REVIEW` | `BH-NBR-VAT-STD10-01` (10%, `2022-01-01`, Decree-Law 48/2018) | **PENDING SME APPROVAL** | **None recorded** |
| **OM (Oman)** | 2 | `PENDING_LEGAL_SME_REVIEW` | `OM-OTA-VAT-STD05-01` (5%, `2021-04-16`, RD 121/2020); `OM-OTA-WHT-10` (10%, `2017-02-27`, RD 28/2009) | **PENDING SME APPROVAL** | **None recorded** |
| **KW (Kuwait)** | 2 | `PENDING_LEGAL_SME_REVIEW` | `KW-MOF-RET-05` (5%, `1955-01-01`, Decree 3/1955 Art. 37); `KW-MOF-VAT-00` (0%, pending enactment) | **PENDING SME APPROVAL** | **None recorded** |

*(Pilot policy: Restrict pilot scope to AE & SA only unless written tax-advisor approvals are obtained for QA, BH, OM, and KW, covering rates, thresholds, rounding, exemptions, filing deadlines, and DMTT/Pillar 2 updates.)*

---

## 9. Visual Quality Assurance (D5-06)

- **Status:** **`BLOCKED`** — Neither Playwright, Chromium, nor Google Chrome is installed in this container.
- **No automated screenshots were fabricated.**
- **Manual/User-Observed Notes:** The user previously supplied live preview feedback confirming the golden skyline blending and requesting single-viewport non-scrollable framing + panoramic landing skyline on `AuthGate.tsx` (completed in prior turns; zero UI redesign performed during Day 5).
- **Required Staging QA:** Capture desktop (`1440×900`, `1280×720`), tablet (`768×1024`), mobile (`390×844`), and Arabic RTL screenshots for AuthGate, Overview Command Center, Tax Workspace, forms/validation, error states, and loading states.

---

## 10. Day 4 Regression Rerun (D5-07 — Fresh Execution)

Executed fresh on **`2026-12-22T17:06:57Z`** with `GEMINI_API_KEY=` unset:

| Suite | Target | Executed Result | Status |
|---|---|---|---|
| `scripts/verify-day2-security.ts` | 20/20 | **20 PASSED, 0 FAILED** | VERIFIED |
| `scripts/verify-day3-ops.ts` | 20/20 | **20 PASSED, 0 FAILED** | VERIFIED |
| `scripts/run-all-tests.ts` | 255/255 | **255 PASSED, 0 FAILED** | VERIFIED |
| `scripts/verify-all-e2e.ts` | 29/29 | **29 PASSED, 0 FAILED** | VERIFIED |
| `python3 -m py_compile apps/ai-service/main.py` | Clean syntax | **`PY_COMPILE_OK`** | VERIFIED |
| `bun audit` (root JS/TS) | 0 vulns | **0 vulnerabilities (278 packages)** | VERIFIED |
| `006_secure_tenant_rls.sql` static parity | 26 tables, 0 bypass | **26/26 covered (+2), 0 non-comment `is_superadmin` refs** | VERIFIED |

---

## 11. Outstanding Blockers Register

| ID | Priority | Blocker | Owner | Required Action & Closing Evidence |
|---|---|---|---|---|
| **B-01** | **P0** | Live PostgreSQL 16 execution of `006_secure_tenant_rls.sql` & `scripts/verify-pg16-rls.sql` | DBA / DevSecOps | Provision PG 16 staging + `taxation_app_rw` (`NOBYPASSRLS`, non-owner); attach raw `psql` output showing Checks `0..11` PASS with timestamp & PG version. |
| **B-02** | **P1** | `001`→`005` `tax_rules` `tenant_id` schema collision | Backend / DBA | Approve forward reconciliation migration so fresh `001..006` executes cleanly with zero manual edits. |
| **B-03** | **P1** | Python lockfile with hashes & `pip-audit` (`apps/ai-service`) | DevSecOps | Run `pip-compile --generate-hashes`, clean-venv install test, `pip-audit`, and review `google-genai==0.1.1` + unused deps. |
| **B-04** | **P1** | Mobile `package-lock.json`, `npm ci`, `npm audit`, `expo-doctor` (`apps/mobile`) | Mobile Eng | Generate lockfile with npm, commit reproducible build check, and document supported Node/Expo/RN versions. |
| **B-05** | **P1** | Legal SME sign-off for QA, BH, OM, KW (+ external memo check for AE/SA) | Tax / Legal SME | Obtain dated, signed approval memos before enabling non-AE/SA jurisdictions in pilot. |
| **B-06** | **P1** | Automated multi-viewport & Arabic RTL browser visual QA | QA Lead | Run Playwright/browser suite on staging and attach baseline vs current screenshots. |
| **B-07** | **Policy** | Git branch / commit / PR creation | Founder / Release Mgr | Prohibited in this workspace; apply verified patch on a dedicated Day 5 branch outside this environment if required. |
