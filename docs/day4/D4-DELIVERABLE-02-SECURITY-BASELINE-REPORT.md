# D4-DELIVERABLE-02: Security Baseline Report (D4-01 through D4-05)

**Document ID:** `D4-DELIVERABLE-02`  
**Execution Timestamp:** `2026-12-22T18:06:36Z` – `2026-12-22T18:07:45Z`  
**Environment:** Node `v22.24.0`, `NODE_ENV=development`, `GEMINI_API_KEY=` (unset for tests), isolated temporary SQLite DBs + vault dirs  
**Production Data / Auth Settings Modified:** **NO** (`/123*`, `data/`, and production settings untouched)

---

## Summary Matrix

| Workstream | Title | Status | Key Verified Safeguards | Open P0/P1 Findings |
|---|---|---|---|---|
| **D4-01** | AuthGate & Route Protection | **VERIFIED (with note)** | `AuthGate` blocks signed-out UI; `/api/v1/*` and `/api/v1/e2e/*` return `401` unauthenticated; `alg: none` rejected (`401`); legacy `/api/v1/auth/*` returns `410`; `admin:all` requires authenticated `SUPER_ADMIN` | `DEF-D4-007` (P1, Restricted Preview UX routing) |
| **D4-02** | Least Privilege & RBAC | **VERIFIED** | Preview defaults to non-privileged `PREVIEW_PERSONA`; `canSwitchPersonas` requires `isAuthenticated && workspace.isSuperAdmin`; vertical escalation blocked (`403`); SoD enforced (`403`); ethical wall enforced (`403`) | None in API RBAC; note `DEF-D4-007` on UI fallback client |
| **D4-03** | Session Security | **FAILED (Partial Gaps)** | Refresh rotation issues new pair; refresh token replay revokes entire family (`401`); `logout-all` revokes sessions & refresh tokens (`401`); expired refresh rejected (`401`); access token revoked on single logout (`401`) | **`DEF-D4-002` (P1):** Single `/auth/logout` leaves refresh token valid (`200`); **`DEF-D4-003` (P1):** Refresh rotation leaves old access token valid (`200`) |
| **D4-04** | Bootstrap Security | **FAILED (Pilot Gaps)** | No hardcoded passwords; `503` when `BOOTSTRAP_SECRET` unset/<16 chars; `403` on bad/missing secret (timing-safe); `400` <12 chars; `409` on replay; never overwrites existing hashes; never leaks secret | **`DEF-D4-004` (P1):** Shared initial password written to all 6 seeded users incl. Tenant B (`admin@competitor.demo`); `u-superadmin.mfa_enabled = 0`; no `must_change_password` |
| **D4-05** | Tenant & Permission Enforcement | **FAILED (Live Defect)** | `x-tenant-id`/`?tenantId=` override ignored; cross-tenant docs/reports/entities/obligations/RAG blocked (`404`); `POST /tenants` restricted (`403`); PostgreSQL `006`/`007` remove `app.is_superadmin` bypass | **`DEF-D4-001` (P1):** `POST /api/v1/e2e/entities` accepts cross-tenant `companyId` (`201` linked to Tenant A `cmp-gcc-001`); **`DEF-D4-005` (P0):** PG `002` RLS `app.is_superadmin` bypass; live PG 16 **BLOCKED** |

---

## Detailed Execution Evidence

### D4-01 — AuthGate
- **Static Inspection:**
  - `src/App.tsx:138-149`: Renders `<AuthGate />` whenever `authMode === 'signed_out'`.
  - `src/App.tsx:152-156`: `isRouteRestricted` enforces `(!isAuthenticated || (workspace.role !== 'SUPER_ADMIN' && !workspace.isSuperAdmin))` for `requiredPermission === 'admin:all'`.
  - `src/App.tsx:555`: `<PersonaSwitcherModal />` rendered strictly when `canSwitchPersonas` (`isAuthenticated && workspace.isSuperAdmin`).
  - `src/components/shell/UserMenu.tsx:119,172`: `Switch Role` gated on `canSwitchPersonas`; `Access & Security` gated on `isAuthenticated`.
  - `src/components/views/GenericModuleView.tsx:58-60`: Defaults to `CLIENT_USER` persona and `visibleClients = []`.
  - `src/components/views/ConsultancyRbacView.tsx:46`: `CONSULTANCY_PERSONAS[0]` is only a selected-tab fallback inside the admin-gated RBAC viewer; does not grant runtime privileges.
  - `apps/api/src/main.ts:146-167`: Legacy `/api/v1/auth/{login,refresh,mfa/verify}` disabled (`410`); `v1Router.use(requireAuth)` protects all remaining `/api/v1/*` routes.
  - `apps/api/src/modules/e2e/e2e.router.ts:422`: `router.use(requireE2EAuth)` protects all non-public `/api/v1/e2e/*` routes.
- **Executed Evidence (2026-12-22T18:07:45Z):**
  - `PASS D4-01-unauth-v1 :: companies=401, users=401, tb=401`
  - `PASS D4-01-unauth-e2e :: tenants=401, entities=401, audit=401`
  - `PASS D4-01-alg-none-rejected :: status=401`
  - Day 2 `4a/4b` (legacy auth `410` default and in `NODE_ENV=production` even with `ALLOW_LEGACY_V1_AUTH=true`): **PASS**
- **Note:** `server.ts:70` exposes `/metrics` without authentication (`DEF-D4-010`, P2).

### D4-02 — Least Privilege
- **Executed Evidence:**
  - `PASS D4-02-vertical-escalation-denied :: audTenant=403, accBackup=403, accRule=403, tenantBTenant=403`
  - Day 3 `6c` (SoD self-approval blocked `403`): **PASS**
  - E2E `3b` (tax rule SoD self-approval blocked `403`): **PASS**
  - E2E `5` (compliance SoD self-approval blocked `403`): **PASS**
  - Core Regression (`Auditor` read-only denied mutations; `Consultant` ethical wall; `requirePermission` 403): **PASS**
  - G3–G7 (`G4: Ethical wall limits UAE consultant to UAE entity only`): **PASS**
- **Static Check:** `switchPersona()` in `src/context/WorkspaceContext.tsx:277-299` returns `false` when `!isAuthenticated` or when `!workspace.isSuperAdmin && PRIVILEGED_ROLES.has(persona.role)`. `AccessDenied` receives no `onSwitchToAdmin` callback from `src/App.tsx:174-181`.

### D4-03 — Session Security
- **Executed Evidence:**
  - `PASS D4-03-refresh-rotation-ok :: status=200` (also E2E `1e`: **PASS**)
  - E2E `1f` (refresh token replay revokes entire family — `replay=401, sibling=401`): **PASS**
  - E2E `1g` (`logout-all` revokes active refresh tokens — `logoutAll=200, refreshAfter=401`): **PASS**
  - `PASS D4-03-access-revoked-on-logout :: logout=200, meAfter=401`
  - `PASS D4-03-expired-refresh-rejected :: status=401, code=REFRESH_TOKEN_EXPIRED`
  - **`FAIL D4-03-old-access-revoked-on-rotation :: oldAccessStatusAfterRotation=200`** (`DEF-D4-003`)
  - **`FAIL D4-03-refresh-revoked-on-single-logout :: refreshAfterSingleLogout=200`** (`DEF-D4-002`)
  - **Root Cause:** `e2e_sessions` rows are not linked to `e2e_refresh_tokens.family_id`; `POST /auth/logout` updates only `e2e_sessions WHERE token_hash = ?` without revoking refresh tokens; `POST /auth/refresh` inserts a new session without revoking the predecessor access session.
- **Token Storage Check:** React state/memory only in `WorkspaceContext.tsx` and `LiveWorkflowView.tsx` (zero `localStorage`/`sessionStorage` token persistence).

### D4-04 — Bootstrap Security
- **Executed Evidence:**
  - Day 2 `1a–1g`, `2a`, `4c`: **PASS** (`503` unset/`<16`, `403` wrong/missing, `400` `<12`, `200` first claim, `409` replay, never overwrites existing hash, minimal status metadata, zero hardcoded password hashes or default MFA secrets).
  - `PASS D4-04-bootstrap-once :: status=200`
  - `PASS D4-04-bootstrap-replay :: status=409`
  - **`FAIL D4-04-shared-bootstrap-pw-across-tenants :: tenantB_accepts_same_bootstrap_pw=true, superadmin=true, users=6`** (`DEF-D4-004`)
  - **`INFO u-superadmin.mfa_enabled = 0`** (optional TOTP; SQLite stores `mfa_secret` unencrypted; no `must_change_password` flag).
- **Note:** `bootstrap_claimed` is audited in `e2e_audit_logs` (`BOOTSTRAP_CLAIMED`, `SqlitePlatformStore.ts:1379`).

### D4-05 — Tenant and Permission Enforcement
- **Executed Evidence:**
  - `PASS D4-05-tenant-override-blocked :: bSeeA=false, bEntA=404, bEntSA=404`
  - E2E `2c` (cross-tenant document integrity & legal hold `404`), E2E `5` (compliance cross-tenant `404`), E2E `6c` (tenant RAG isolation `tenantA_hits=1, tenantB_hits=0`), Day 3 `6b` (cross-tenant doc `404`): **PASS**
  - **`FAIL D4-05-cross-tenant-companyId-rejected :: status=201, companyId="cmp-gcc-001"`** (`DEF-D4-001`) — `POST /api/v1/e2e/entities` (`e2e.router.ts:565-594`) does not validate `e2e_companies.tenant_id = u.tenantId` when caller supplies `companyId`.
- **Static Inspection (Additional Notes):**
  - `apps/api/src/modules/e2e/enterprise.router.ts:645`: `evidenceDocumentId` on `POST /compliance/obligations/:id/transition` is not checked against `e2e_documents.tenant_id = u.tenantId`.
  - `apps/api/src/modules/e2e/enterprise.router.ts:139,155,179`: Queries `e2e_tax_rules WHERE id = ? AND (tenant_id IS NULL OR tenant_id = ?)` — allows any role with `admin.tax_rules.manage` (`SUPER_ADMIN`, `TAX_DIRECTOR`) to submit/approve/publish global statutory rules. Tenant B `COMPANY_ADMIN` lacks this permission.
- **PostgreSQL RLS Status:**
  - `infrastructure/database/migrations/002_indexes_and_rls.sql`: **FAILED (P0, `DEF-D4-005`)** — contains `OR current_setting('app.is_superadmin', true) = 'true'` across 26 policies.
  - `infrastructure/database/migrations/006_secure_tenant_rls.sql` & `007_reconcile_tax_rules_separation.sql`: Forward-only remediation files exist (zero non-comment `app.is_superadmin` logic); **NOT auto-applied**.
  - Live PostgreSQL 16 RLS execution: **BLOCKED** (no `psql`/`postgres`/`docker`/`podman`/`DATABASE_URL` in container).

---

## Dependency & Runtime Hygiene Summary
- Root JS/TS (`bun audit v1.4.5`, `2026-12-22T18:06:54Z`): **VERIFIED** — `No vulnerabilities found (checked 278 packages)`.
- `apps/ai-service/main.py` (`python3 -m py_compile`): **VERIFIED** — `PY_COMPILE_OK`.
- Python lockfile / `pip-audit`: **BLOCKED** (no `pip`/`pip3`/`pip-audit`/`uv`/`poetry` installed).
- Mobile lockfile / `npm audit` / `expo-doctor`: **BLOCKED** (no `apps/mobile/package-lock.json` present).
- TypeScript typecheck (`npx tsc --noEmit`, `2026-12-22T18:06:54Z`): **VERIFIED** — `TYPECHECK_OK`.
