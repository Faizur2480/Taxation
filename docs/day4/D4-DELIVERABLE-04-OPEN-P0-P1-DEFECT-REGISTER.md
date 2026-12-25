# D4-DELIVERABLE-04: Open P0/P1 Defect Register

**Document ID:** `D4-DELIVERABLE-04`  
**Date:** `2026-12-22T18:09:00Z`  
**Policy:** No defect may be marked resolved until independently retested with recorded output. No application code was modified during this Day 4 baseline run pending approval for security-architecture/tenant changes.

---

## Defect Summary

| ID | Severity | Affected Module | Summary | Status |
|---|---|---|---|---|
| `DEF-D4-005` | **P0** | PostgreSQL RLS (`002_indexes_and_rls.sql`) | `app.is_superadmin` RLS bypass across 26 tables; live PG 16 test blocked (`B-01`) | **OPEN / BLOCKED (Live PG 16)** |
| `DEF-D4-001` | **P1** | E2E API (`POST /api/v1/e2e/entities`) | Cross-tenant `companyId` accepted without ownership verification (HTTP `201`) | **OPEN** |
| `DEF-D4-002` | **P1** | E2E Auth (`POST /api/v1/e2e/auth/logout`) | Single logout revokes access token but leaves refresh token active (`200`) | **OPEN** |
| `DEF-D4-003` | **P1** | E2E Auth (`POST /api/v1/e2e/auth/refresh`) | Refresh token rotation leaves previous access token valid (`200`) | **OPEN** |
| `DEF-D4-004` | **P1** | Bootstrap (`SqlitePlatformStore.claimBootstrapPassword`) | Shared initial password written to all 6 seeded users incl. Tenant B; `u-superadmin.mfa_enabled = 0`; no forced rotation (`B-08`) | **OPEN** |
| `DEF-D4-006` | **P1** | PG Migrations (`003`, `005`, `006`) | `003` invalid non-hex UUIDs (`B-02b`), `001`→`005` `tax_rules` collision (`B-02a`), `006` inner `BEGIN;/COMMIT;` (`B-02c`) | **OPEN / REQUIRES_APPROVAL** |
| `DEF-D4-007` | **P1** | UI Shell (`App.tsx` / `WorkspaceContext.tsx`) | Restricted Preview (`PREVIEW_PERSONA.role === 'CLIENT_USER'`) lands on `ClientPortalView` for fallback `CONSULTANCY_CLIENTS[3]` instead of Command Center | **OPEN (Frozen UI — approval required)** |
| `DEF-D4-008` | **P1** | Supply Chain & Visual QA | Python `pip-audit`/lockfile, mobile `package-lock.json`, and Playwright/Chromium visual QA unavailable in container (`B-03`, `B-04`, `B-06`) | **BLOCKED (Environment)** |
| `DEF-D4-009` | **P1** | Statutory Tax Governance (QA/BH/OM/KW) | 4 GCC jurisdictions lack recorded legal SME sign-off memos (`B-05`) | **OPEN / REQUIRES_APPROVAL** |
| `DEF-D4-010` | **P2** | `server.ts` (`GET /metrics`) | Operational metrics endpoint is unauthenticated | **OPEN (Low Risk in Demo)** |

---

## Detailed P0 / P1 Defect Records

### `DEF-D4-005` — P0: PostgreSQL `002` RLS `app.is_superadmin` Bypass & Live PG 16 Unverified
- **Affected Module:** `infrastructure/database/migrations/002_indexes_and_rls.sql` (lines 112–238), `006_secure_tenant_rls.sql`, `007_reconcile_tax_rules_separation.sql`
- **Reproduction Evidence:** Static grep confirmed `current_setting('app.is_superadmin', true) = 'true'` across 26 policies in `002_indexes_and_rls.sql`. Environment check confirmed no `psql`/`postgres`/`docker`/`podman`/`DATABASE_URL`.
- **Expected Behavior:** Strict tenant-only `FORCE ROW LEVEL SECURITY` with zero session-variable bypass, verified live on PostgreSQL 16 under a `NOBYPASSRLS` non-owner role.
- **Actual Behavior:** `002` retains the bypass; `006` and `007` exist as forward-only SQL files not yet applied or tested against live PG 16.
- **Root Cause:** Legacy migration policy design (`002`) combined with lack of provisioned PG 16 staging instance.
- **Recommended Remediation:** Close `DEF-D4-006` (`B-02a/b/c`), apply `001..007` on PG 16 staging, and execute expanded `scripts/verify-pg16-rls.sql`.
- **Files Affected:** `infrastructure/database/migrations/002_indexes_and_rls.sql`, `006_secure_tenant_rls.sql`, `007_reconcile_tax_rules_separation.sql`, `scripts/verify-pg16-rls.sql`.
- **Retest Procedure:** Run `psql` with `scripts/verify-pg16-rls.sql` against PG 16 staging using `taxation_app_rw` (`NOBYPASSRLS`). Attach raw output.
- **Current Status:** `OPEN / BLOCKED`

### `DEF-D4-001` — P1: Cross-Tenant `companyId` Foreign Key Accepted in `POST /api/v1/e2e/entities`
- **Affected Module:** `apps/api/src/modules/e2e/e2e.router.ts:562-599` (also note `enterprise.router.ts:645` `evidenceDocumentId` unchecked)
- **Reproduction Evidence:** Executed live probe (`2026-12-22T18:07:45Z`): Tenant B (`admin@competitor.demo`) sent `POST /api/v1/e2e/entities` with `{ companyId: "cmp-gcc-001", countryCode: "AE", legalNameEn: "Spoof Corp", crNumber: "CR-SPOOF-1" }` → returned **`201`** with `companyId: "cmp-gcc-001"` (Tenant A's company).
- **Expected Behavior:** HTTP `404` or `403` denying entity creation referencing another tenant's company.
- **Actual Behavior:** Entity row inserted under Tenant B referencing Tenant A's `company_id`.
- **Root Cause:** Line 565 accepts caller-supplied `companyId` without verifying `SELECT id FROM e2e_companies WHERE id = ? AND tenant_id = ?`.
- **Recommended Remediation:** Add strict tenant-ownership check for `companyId` in `POST /api/v1/e2e/entities` (and for `evidenceDocumentId` in `POST /compliance/obligations/:id/transition`).
- **Files Affected:** `apps/api/src/modules/e2e/e2e.router.ts`, `apps/api/src/modules/e2e/enterprise.router.ts`.
- **Retest Procedure:** Re-run `D4-05-cross-tenant-companyId-rejected` asserting status `403`/`404` and zero row created, plus Day 2, Day 3, Core, and E2E suites.
- **Current Status:** `OPEN` (awaiting approved Day 5 remediation)

### `DEF-D4-002` — P1: Single `/auth/logout` Does Not Revoke Refresh Token
- **Affected Module:** `apps/api/src/modules/e2e/e2e.router.ts:424-429`
- **Reproduction Evidence:** Executed live probe (`2026-12-22T18:07:45Z`): `logout=200`, `meAfter=401`, **but** `POST /api/v1/e2e/auth/refresh` with the session's refresh token returned **`200`**.
- **Expected Behavior:** Logout invalidates the relevant session and its associated refresh token family (`401` on subsequent refresh).
- **Actual Behavior:** Access token is revoked, while refresh token remains usable until expiry or `/auth/logout-all`.
- **Root Cause:** `e2e_sessions` has no `refresh_family_id` foreign link, and `/auth/logout` only updates `e2e_sessions WHERE token_hash = ?`.
- **Recommended Remediation:** Link `e2e_sessions.family_id` (or accept optional `refreshToken` on logout) and revoke the matching `e2e_refresh_tokens` family on `/auth/logout`.
- **Files Affected:** `apps/api/src/persistence/SqlitePlatformStore.ts`, `apps/api/src/modules/e2e/e2e.router.ts`.
- **Retest Procedure:** Re-run `D4-03-refresh-revoked-on-single-logout` asserting `401`.
- **Current Status:** `OPEN` (security schema change — approval required)

### `DEF-D4-003` — P1: Refresh Rotation Leaves Previous Access Token Active
- **Affected Module:** `apps/api/src/modules/e2e/e2e.router.ts:367-414`
- **Reproduction Evidence:** Executed live probe (`2026-12-22T18:07:45Z`): After `POST /api/v1/e2e/auth/refresh` returned `200`, calling `GET /api/v1/e2e/auth/me` with the previous access token returned **`200`**.
- **Expected Behavior:** Rotating a refresh token invalidates or short-bounds the superseded access session.
- **Actual Behavior:** Prior access token stays valid in `e2e_sessions` until its 1-hour expiry.
- **Root Cause:** `POST /auth/refresh` inserts a new `e2e_sessions` row without revoking the predecessor session tied to `rec.family_id`.
- **Recommended Remediation:** Store `family_id` on `e2e_sessions` and revoke prior active sessions for that `family_id` inside the rotation transaction.
- **Files Affected:** `apps/api/src/persistence/SqlitePlatformStore.ts`, `apps/api/src/modules/e2e/e2e.router.ts`.
- **Retest Procedure:** Re-run `D4-03-old-access-revoked-on-rotation` asserting `401`.
- **Current Status:** `OPEN` (security schema change — approval required)

### `DEF-D4-004` — P1: Shared Bootstrap Password Across Seeded Tenants & Unforced Admin MFA
- **Affected Module:** `apps/api/src/persistence/SqlitePlatformStore.ts:1293-1300,1359-1383`
- **Reproduction Evidence:** Executed live probe (`2026-12-22T18:07:45Z`): `tenantB_accepts_same_bootstrap_pw=true, superadmin=true, users=6`, `u-superadmin.mfa_enabled = 0`.
- **Expected Behavior:** Unique per-user credentials/enrollment tokens (never sharing one password across tenants), mandatory first-login rotation, forced admin MFA enrollment, encrypted `mfa_secret`.
- **Actual Behavior:** `claimBootstrapPassword()` updates every `WHERE password_hash IS NULL` user (including Tenant B `admin@competitor.demo`) with the same submitted password (separately salted), leaves `mfa_enabled = 0`, and stores `mfa_secret` unencrypted in SQLite.
- **Root Cause:** Demo convenience seeding design in `SqlitePlatformStore`.
- **Recommended Remediation:** Initialize only the claimed bootstrap admin account; provision other users via invite/reset tokens; add `must_change_password` and forced admin MFA enrollment; encrypt SQLite `mfa_secret` with vault key.
- **Files Affected:** `apps/api/src/persistence/SqlitePlatformStore.ts`, `apps/api/src/modules/e2e/e2e.router.ts`.
- **Retest Procedure:** Verify Tenant B cannot sign in with Tenant A's bootstrap password; verify admin MFA enrollment challenge enforced.
- **Current Status:** `OPEN` (tracks existing Day 5.2 blocker `B-08`)

### `DEF-D4-006` — P1: PostgreSQL Migration Chain `003`, `005`, `006`
- **Affected Module:** `infrastructure/database/migrations/{003_seed_data.sql,005_compliance_rag_governance.sql,006_secure_tenant_rls.sql}`
- **Reproduction Evidence:** Recorded in `DAY5_CONTROLLED_PILOT_READINESS_REPORT.md` (`B-02a`, `B-02b`, `B-02c`) and confirmed via grep (`006` lines 33 & 232 contain `BEGIN;`/`COMMIT;`).
- **Expected Behavior:** Clean sequential execution of `001`→`007` through `PostgresPlatformAdapter.runMigrations()`.
- **Actual Behavior:** Blocked by invalid UUID literals in `003`, `tax_rules` collision in `005`, and nested `BEGIN;/COMMIT;` in `006`.
- **Current Status:** `OPEN / REQUIRES_APPROVAL`

### `DEF-D4-007` — P1: Restricted Preview Routes to Fallback `ClientPortalView`
- **Affected Module:** `src/context/WorkspaceContext.tsx:52-70`, `src/App.tsx:159-171`
- **Reproduction Evidence:** Static code inspection: `PREVIEW_PERSONA.role === 'CLIENT_USER'`, `assignedClientIds: []`; `App.tsx:159` intercepts `CLIENT_USER` and returns `<ClientPortalView client={CONSULTANCY_CLIENTS[3]} ... />` before `switch (currentRoute)`.
- **Expected Behavior:** Restricted Read-Only Preview should display the intended non-privileged read-only workspace (or clearly avoid falling back to an unrelated client record).
- **Actual Behavior:** Unconditionally renders `CONSULTANCY_CLIENTS[3]` in `ClientPortalView` regardless of sidebar navigation.
- **Current Status:** `OPEN` (frozen UI — do not change without explicit founder approval)

### `DEF-D4-008` — P1: Missing Environment Tooling (`pip-audit`, Mobile Lockfile, Browser QA)
- **Affected Module:** `apps/ai-service/`, `apps/mobile/`, UI Visual QA
- **Reproduction Evidence:** `which pip pip-audit playwright chromium` returned empty; `apps/mobile/` has no `package-lock.json`.
- **Current Status:** `BLOCKED`

### `DEF-D4-009` — P1: Statutory SME Sign-Off Pending (`QA`, `BH`, `OM`, `KW`)
- **Affected Module:** `SqlitePlatformStore.ts` seeded tax rules / E2E `3a`
- **Reproduction Evidence:** E2E `3a`: `pending=QA,BH,OM,KW`.
- **Current Status:** `OPEN / REQUIRES_APPROVAL` (pilot scope restricted to AE & SA until signed memos exist)
