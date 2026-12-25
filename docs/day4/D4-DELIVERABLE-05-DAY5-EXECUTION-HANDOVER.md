# D4-DELIVERABLE-05: Day 5 Execution Handover

**Document ID:** `D4-DELIVERABLE-05`  
**Date:** `2026-12-22T18:09:00Z`  
**Day 4 Exit Gate Decision:** **`CONDITIONALLY ACCEPTED`** *(Commercial Demo Baseline Verified; Pilot/Production Blocked on Open P0/P1 Security & Environment Items)*

---

## 1. Confirmed Day 4 Regression Baseline (Historical vs Current)

| Suite | Historical Baseline | Current Executed Result (`2026-12-22T18:06Z`) | Command | Status |
|---|---:|---:|---|---|
| Day 2 Security | 20/20 | **20 passed, 0 failed** | `GEMINI_API_KEY= npx tsx scripts/verify-day2-security.ts` | **VERIFIED** |
| Day 3 Operational | 20/20 | **20 passed, 0 failed** | `GEMINI_API_KEY= npx tsx scripts/verify-day3-ops.ts` | **VERIFIED** |
| Core Regression | 255/255 | **255 passed, 0 failed** | `GEMINI_API_KEY= npx tsx scripts/run-all-tests.ts` | **VERIFIED** |
| E2E Regression | 29/29 | **29 passed, 0 failed** | `GEMINI_API_KEY= npx tsx scripts/verify-all-e2e.ts` | **VERIFIED** |
| **Combined Required Total** | **324/324** | **324 passed, 0 failed** | *(4 suites above)* | **VERIFIED** |
| TypeScript Typecheck | — | **`TYPECHECK_OK`** | `npx tsc --noEmit` | **VERIFIED** |
| Root Dependency Audit | — | **0 vulnerabilities (278 pkgs)** | `bun audit` | **VERIFIED** |
| AI Service Syntax | — | **`PY_COMPILE_OK`** | `python3 -m py_compile apps/ai-service/main.py` | **VERIFIED** |
| **G3–G7 Acceptance *(separate)*** | **12/14 — PARTIAL / ENVIRONMENT-DEPENDENT** | **12 passed, 2 failed** (`G6 Step 5` requires live `GEMINI_API_KEY`, intentionally unset; `G4` reopen check failed downstream because `txId` was undefined) | `GEMINI_API_KEY= npx tsx scripts/verify-g3-g7.ts` | **PARTIAL / ENVIRONMENT-DEPENDENT** |

*Historical and current results are reported separately and G3–G7 is never combined into the 324/324 pass rate.*

---

## 2. Verified Security Controls Inherited by Day 5
- Default-deny authentication on `/api/v1/*` and `/api/v1/e2e/*` (`401` unauthenticated; `alg: none` rejected).
- Legacy `/api/v1/auth/*` permanently disabled (`410 LEGACY_AUTH_DISABLED`) including `NODE_ENV=production`.
- `AuthGate` enforces sign-in prior to protected UI; `SUPER_ADMIN` never granted implicitly; tokens kept in React memory only.
- RS256 key validation fails closed in production/strict mode; salted `scrypt` hashing; timing-safe bootstrap secret check; bounded rate limiting.
- Refresh token rotation, token-family replay revocation (`401`), `logout-all` revocation (`401`), and expired refresh rejection (`401`).
- AES-256-GCM document vault encryption with tamper detection, path-traversal protection, and SHA-256 integrity checks.
- Segregation of Duties (`403`), UAE ethical wall (`403`), immutable audit DELETE trigger, and per-tenant hash-chain verification.
- Cross-tenant isolation confirmed for documents, reports, compliance obligations, RAG sources, entities, and `x-tenant-id`/`?tenantId=` overrides.

---

## 3. Accepted Frozen Modules
Refer to `D4-DELIVERABLE-01` and `D4-DELIVERABLE-03`:
1. AuthGate & Sign-In Flow (`AuthGate.tsx`)
2. Finance & Tax Command Center (`DashboardView.tsx`)
3. Existing Navigation & Shell (`Sidebar.tsx`, `TopNav.tsx`, `UserMenu.tsx`, `GlobalCommandPalette.tsx`)
4. Workspace Switching (`WorkspaceContext.tsx`, `PersonaSwitcherModal.tsx`)
5. English (LTR) & Arabic (RTL) Layouts (`src/index.css`, `index.html`, `src/i18n/translations.ts`)
6. Five Enterprise Control Tabs (`EnterpriseControlsTabs.tsx`)
7. Live Workflow Auth & Data Flow (`LiveWorkflowView.tsx`)

---

## 4. Open P0 / P1 Defects Handed Over (Do Not Assume Resolved)
- **`DEF-D4-005` (P0):** PG `002_indexes_and_rls.sql` `app.is_superadmin` bypass + live PG 16 RLS test **BLOCKED**.
- **`DEF-D4-001` (P1):** `POST /api/v1/e2e/entities` accepts cross-tenant `companyId` (`201`).
- **`DEF-D4-002` (P1):** Single `/auth/logout` does not revoke refresh tokens (`200`).
- **`DEF-D4-003` (P1):** Refresh rotation does not revoke prior access tokens (`200`).
- **`DEF-D4-004` (P1):** Shared bootstrap password across all 6 seeded users (incl. Tenant B); `u-superadmin.mfa_enabled = 0`.
- **`DEF-D4-006` (P1):** PG migration chain `003` invalid UUIDs, `005` `tax_rules` collision, `006` inner `BEGIN;/COMMIT;`.
- **`DEF-D4-007` (P1):** Restricted Preview (`CLIENT_USER`) renders `ClientPortalView` for fallback `CONSULTANCY_CLIENTS[3]`.
- **`DEF-D4-008` (P1):** Python `pip-audit`, mobile `package-lock.json`, and browser visual QA **BLOCKED**.
- **`DEF-D4-009` (P1):** Legal SME sign-off pending for `QA`, `BH`, `OM`, `KW`.

---

## 5. Environment-Dependent Limitations
1. No PostgreSQL 16 server, `psql`, Docker, or `DATABASE_URL` in container.
2. No `pip`/`pip-audit`/`uv`/`poetry` installed for `apps/ai-service`.
3. No `apps/mobile/package-lock.json` for reproducible mobile audits.
4. No Playwright/Chromium/Chrome for multi-viewport & RTL visual screenshot QA.
5. `GEMINI_API_KEY` intentionally unset during offline regression verification (`G6 Step 5` blocked).
6. Git branch/commit/PR operations prohibited by workspace policy.
7. `.github/workflows/ci.yml` references `npm ci` while repo root uses `bun.lock`.

---

## 6. Required Day 5 Prerequisites & Explicit Restrictions
### Prerequisites
1. Founder/Architect approval before modifying `e2e.router.ts` / `enterprise.router.ts` / `SqlitePlatformStore.ts` to fix `DEF-D4-001` through `DEF-D4-004`.
2. DBA approval on ADR-013 and `003`/`005`/`006`/`007` migration sequencing (`DEF-D4-006`) + provisioned PG 16 staging instance (`DEF-D4-005`).
3. Explicit product decision on `DEF-D4-007` (Restricted Preview landing view).
4. Provisioned CI runners for Python `pip-audit`, mobile `npm ci`/`audit`, and Playwright browser QA.

### Explicit Restrictions for Day 5+
- Do **not** weaken AuthGate, RBAC, SoD, tenant isolation, or RS256 verification.
- Do **not** rewrite applied migrations (`001`–`005`); use approved forward migrations only.
- Do **not** alter frozen Day 4 UI layouts or introduce unapproved visual changes.
- Do **not** represent `QA`/`BH`/`OM`/`KW` statutory rules as SME-certified without dated legal sign-off.
- Do **not** claim G3–G7 passed or merge it into the 324/324 automated baseline.
- Do **not** mutate `/123*` or `data/` database files during verification.
