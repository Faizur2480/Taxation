# Implementation Master Plan & Execution Log

Autonomous execution record for unifying the 16-role canonical RBAC architecture, hardening API/UI authorization, connecting split-brain views to SQLite persistence, and running automated verification suites.

*Workspace constraint note:* No Git commands (`git status`, `git log`, `git commit`, etc.) were executed during this programme, per workspace policy.

## Batch Summary

| Batch | Scope | Key Files Modified / Created | Status |
|---|---|---|---|
| **R1** | Unify 16-role canonical registry across shared packages, backend, and frontend (`ConsultancyRole` -> `AppRole`, `task.write` & `timesheet.write` permissions) | `packages/types/src/index.ts`, `src/types/rbac.ts`, `packages/auth/src/rbac/permissions.ts`, `packages/auth/src/rbac/roles.ts`, `packages/database/src/engine/DatabaseEngine.ts`, `apps/api/src/modules/e2e/rbac.catalogue.ts` | Completed |
| **R2** | Seed all 16 synthetic `.demo` identities idempotently in SQLite + RBAC assignments and expose them in the demo persona directory | `apps/api/src/persistence/SqlitePlatformStore.ts`, `apps/api/src/modules/e2e/e2e.router.ts`, `src/components/auth/TemporaryDemoPersonaDirectory.tsx` | Completed |
| **R3** | Harden API RBAC: read-only defense-in-depth on `AUDITOR`/`CLIENT_USER` in `requirePerm()`, fix 4 P0 `.read`-gated write routes (`POST/PATCH /tasks`, `POST /timesheets`, `POST /timesheets/:id/submit`), add tenant-scoped `GET /risks` endpoint | `apps/api/src/modules/e2e/e2e.router.ts`, `apps/api/src/modules/e2e/operations.router.ts` | Completed |
| **R4** | Harden UI RBAC: fail-closed `canAccessRoute()`, remove client-side `actorMode` SoD bypass in `AccountingView.tsx`, route authenticated `CLIENT_USER` directly to scoped `ClientPortalView` | `src/context/WorkspaceContext.tsx`, `src/App.tsx`, `src/components/views/AccountingView.tsx` | Completed |
| **R5–R8** | Connect split-brain core views to live SQLite APIs (preserving preview mode fallback) & replace `window.alert` in `TransactionsView.tsx` | `src/components/views/AccountingView.tsx`, `src/components/views/RiskCenterView.tsx`, `src/components/views/ExecutiveReportsView.tsx`, `src/components/views/TransactionsView.tsx`, `src/components/views/ClientPortalView.tsx` | Completed |
| **R9** | Authoritative evidence-based registers | `ROLE_REGISTRY.md`, `PERSONA_MAPPING.md`, `ROLE_PERMISSION_MATRIX.md`, `MODULE_IMPLEMENTATION_REGISTER.md`, `IMPLEMENTATION_MASTER_PLAN.md` | Completed |
| **R10** | 16-role automated RBAC, isolation, SoD, persistence & audit-chain suite | `scripts/verify-16-roles-rbac.ts`, `packages/auth/src/__tests__/auth-rbac.spec.ts` | Completed (41/41 passed) |
| **R11** | Full typecheck, lint, existing regression suites, production Vite build & dev server reload | `tsc --noEmit` (0 errors), `verify-rbac-system.ts` (20/20), `npm test` (255/255), `test:g3-g7` (21/21), `test:e2e` (29/29), `test:modules` (15/15), `compile_applet` (OK), `lint_applet` (OK) | Completed (381/381 passed) |

## Readiness Classifications (Honest Assessment)
- **Commercial Demo Ready:** Yes, within the synthetic `.demo` 16-role SQLite walkthrough scope (all 381 automated assertions and production build pass).
- **Controlled Pilot Ready:** Conditional — requires resolving target pilot items (live PostgreSQL 16 verification, browser E2E testing, local tax SME validation for pilot jurisdiction, and OIDC SSO if required).
- **Production Release Ready:** No — live government e-invoicing sandboxes, live AI/LLM billing, PostgreSQL deployment verification, independent penetration test, and statutory SME certifications are outside this container runtime.
