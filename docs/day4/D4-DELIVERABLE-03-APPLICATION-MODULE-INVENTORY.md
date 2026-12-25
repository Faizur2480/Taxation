# D4-DELIVERABLE-03: Application Module Inventory

**Document ID:** `D4-DELIVERABLE-03`  
**Date:** `2026-12-22T18:09:00Z`  
**Scope:** Complete Day 4 repository discovery & accepted module freeze inventory (read-only)

---

## 1. Platform Architecture Summary
- **Runtime:** React 19 + Vite 8 SPA served by Express 4 (`server.ts`, port `3000`, `tsx server.ts`).
- **Backend Entry Points:**
  - `server.ts` — Startup JWT validation, SQLite WAL init, `/metrics`, observability middleware, Vite dev middleware (or static `dist/` in prod), graceful shutdown.
  - `apps/api/src/main.ts` — `createApiApp()`, security headers, CORS (same-origin matching `X-Forwarded-Host`/`Host`), correlation/trace IDs, public probes (`/health`, `/healthz`, `/health/live`, `/readiness`, `/health/ready`), mounts `/api/v1/e2e` and `/api/v1`.
  - `apps/api/src/modules/e2e/e2e.router.ts` (1,818 lines) + `enterprise.router.ts` (915 lines) — Persisted SQLite + RS256 + AES-256-GCM vault + Gemini intelligence routes.
  - `apps/api/src/modules/controllers.ts` — Domain-service `/api/v1/*` routes (legacy auth disabled with `410`).
  - `apps/ai-service/main.py` — Standalone FastAPI Python AI microservice (`PY_COMPILE_OK`; runtime venv blocked).
  - `apps/mobile/` — Standalone Expo ~51 / React Native 0.74.1 companion app (no lockfile).
- **Persistence & Migrations:**
  - Active runtime persistence: `apps/api/src/persistence/SqlitePlatformStore.ts` (`node:sqlite` WAL, 1,574 lines; AES-256-GCM document vault).
  - Target staging/prod adapter: `apps/api/src/persistence/PostgresPlatformAdapter.ts` (`set_config('app.current_tenant_id', $1, true)` inside transaction, canonical UUID regex validation, `runMigrations()` wraps each `.sql` in `BEGIN...COMMIT`).
  - SQL Migrations (`infrastructure/database/migrations/`): `001_initial_schema.sql`, `002_indexes_and_rls.sql`, `003_seed_data.sql`, `004_g3_g4_recovery_schema.sql`, `005_compliance_rag_governance.sql`, `006_secure_tenant_rls.sql`, `007_reconcile_tax_rules_separation.sql`.
- **Auth & RBAC:**
  - `src/components/auth/AuthGate.tsx` (UI gate) + `src/context/WorkspaceContext.tsx` (in-memory token & workspace state).
  - `apps/api/src/common/auth/jwt-key-manager.ts` (RS256 key validation, fail-closed in prod/strict).
  - `apps/api/src/common/auth/OidcSsoAdapter.ts` (status reporting; live JWKS exchange returns `501`).
  - `apps/api/src/common/middleware/auth-tenant.middleware.ts` (`/api/v1/*` Bearer verification + jurisdiction resolution).
  - `apps/api/src/common/middleware/auth-rate-limit.middleware.ts` (bounded rate limiter).
  - `packages/auth/src/rbac/AuthorizationService.ts` (centralized tenant/role/jurisdiction/entity RBAC decision engine).
- **CI/CD Workflow:** `.github/workflows/ci.yml` (Node 22, Python 3.11, `npm ci`, `pip install`, lint, `tsc --noEmit`, tax-engine unit tests, `npm audit`, build). Note: repo uses `bun.lock` rather than `package-lock.json` (`npm ci` mismatch to align in CI).
- **Shared Packages (`packages/` — 27 packages):** `accounting-core`, `ai-rag-orchestrator`, `api-client`, `auth`, `company-entity`, `compliance-engine`, `config`, `database`, `design-system`, `document-intelligence`, `domain-contracts`, `enterprise-integrations`, `evidence-audit`, `gcc-tax-passport`, `global-search`, `mobile-core`, `notifications`, `regulatory-engine`, `reporting-engine`, `risk-engine`, `rules-engine`, `scenario-engine`, `security-observability`, `tax-modules`, `transaction-engine`, `types`, `workflow-engine`.
- **Frontend Entry Point:** `src/main.tsx` → `src/App.tsx` (576 lines).
- **Test Suites & Commands (`package.json`):**
  - `scripts/verify-day2-security.ts` (`npx tsx scripts/verify-day2-security.ts`)
  - `scripts/verify-day3-ops.ts` (`npx tsx scripts/verify-day3-ops.ts`)
  - `scripts/run-all-tests.ts` (`npm test`)
  - `scripts/verify-all-e2e.ts` (`npm run test:e2e`)
  - `scripts/verify-g3-g7.ts` (`npm run test:g3-g7` — requires live `GEMINI_API_KEY` for G6 Step 5)
  - `scripts/verify-pg16-rls.sql` (requires live PostgreSQL 16)
  - `npm run typecheck` / `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`)

---

## 2. Frozen Application Module Inventory (D4-B)

| Frozen Scope Item | Route ID(s) | Primary Component Entry Point(s) | Backend / Service Dependencies | Current Verification Status | Regression Observed? |
|---|---|---|---|---|---|
| **AuthGate** | `(signed_out gate)` | `src/components/auth/AuthGate.tsx`, `src/context/WorkspaceContext.tsx` | `GET /api/v1/e2e/auth/status`, `POST /api/v1/e2e/auth/login`, `POST /api/v1/e2e/auth/bootstrap` | **VERIFIED (Static/API)** · **BLOCKED (Browser Visual)** | No |
| **Finance & Tax Command Center** | `dashboard` | `src/components/views/DashboardView.tsx` | `CommandCenterService`, `AccountingEngine`, `GET /readiness`, `GET /api/v1/e2e/audit/verify`, ECharts | **VERIFIED (Static)** · **BLOCKED (Browser Visual)** | See `DEF-D4-007` (Restricted Preview routing) |
| **Existing Navigation** | All shell routes | `src/components/shell/Sidebar.tsx`, `src/components/shell/TopNav.tsx`, `src/components/shell/UserMenu.tsx`, `src/components/shell/GlobalCommandPalette.tsx`, `src/types/navigation.ts` | `GET /health`, `WorkspaceContext`, `ThemeContext` | **VERIFIED (Static)** · **BLOCKED (Browser Visual)** | No |
| **Workspace Switching** | Shell header + modals | `src/context/WorkspaceContext.tsx`, `src/components/shell/TopNav.tsx`, `src/components/shell/PersonaSwitcherModal.tsx` | `AuthorizationService`, `DEMO_ORGANIZATIONS`, `FINANCIAL_PERIODS` | **VERIFIED (Static)** | No |
| **English Layouts (LTR)** | Global | `src/index.css`, `index.html`, `src/i18n/translations.ts` | Manrope, Public Sans, JetBrains Mono | **VERIFIED (Static)** · **BLOCKED (Browser Visual)** | No |
| **Arabic Layouts & RTL** | Global | `src/index.css`, `src/context/WorkspaceContext.tsx`, `src/i18n/translations.ts` | Noto Sans Arabic, `document.documentElement.dir = 'rtl'`, logical Tailwind utilities | **VERIFIED (Static)** · **BLOCKED (Browser Visual)** | No |
| **Five Enterprise Control Tabs** | `live-workflow` (tabs: `tax-rules`, `compliance`, `journals`, `rag`, `vault`) | `src/components/views/EnterpriseControlsTabs.tsx` | `/api/v1/e2e/{tax-rules,compliance/obligations,journals,entities/:id/reconciliation,rag/*,documents/*}` | **VERIFIED (API/E2E 29/29)** · **BLOCKED (Browser Visual)** | No |
| **Live Workflow Authentication** | `live-workflow` | `src/components/views/LiveWorkflowView.tsx` | `/api/v1/e2e/auth/{status,bootstrap,login,logout}` | **VERIFIED (Static)** | Backend gaps `DEF-D4-002`, `DEF-D4-003`, `DEF-D4-004` |
| **Live Workflow Data Flow** | `live-workflow` | `src/components/views/LiveWorkflowView.tsx` | `/api/v1/e2e/{entities,documents,invoices,transactions,workflows,reports,audit/*}` | **VERIFIED (API/E2E 29/29, Day 3 20/20)** | Cross-tenant FK `DEF-D4-001` |

---

## 3. Additional Views Present in `src/components/views/` (24 Files Total — Preserved Unmodified)
`AccountingView.tsx`, `AiEmployeesView.tsx`, `AiTaxCopilotView.tsx`, `BusinessFinanceView.tsx`, `ClientPortalView.tsx`, `ClientsCompaniesView.tsx`, `ComplianceCalendarView.tsx`, `ConsultancyRbacView.tsx`, `DashboardView.tsx`, `DocumentIntelligenceView.tsx`, `EnterpriseControlsTabs.tsx`, `ExecutiveReportsView.tsx`, `GenericModuleView.tsx`, `LiveWorkflowView.tsx`, `MobileSimulatorView.tsx`, `NotificationQueueView.tsx`, `PracticeOperationsView.tsx`, `RegulatoryEngineView.tsx`, `RiskCenterView.tsx`, `ScenarioModelerView.tsx`, `TaxModulesView.tsx`, `TaxWorkspaceHubView.tsx`, `TransactionsView.tsx`, `WorkflowApprovalsView.tsx`.
