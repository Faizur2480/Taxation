# Stage 0 — Requirement Specification

## Stage Objectives
Establish the baseline governance, architecture, and code quality for the GCC Business Tax & Compliance Intelligence Platform. This stage validates the existing repository state, documents assumptions, and sets the foundation for subsequent stages.

## Business Requirements
- **BR-01**: Platform must serve 6 GCC member states (Qatar, UAE, Saudi Arabia, Bahrain, Oman, Kuwait) with tax calculation and compliance capabilities.
- **BR-02**: Multi-tenant isolation must be enforced per GCC data sovereignty mandates (PDPL, NCA ECC-1:2018, etc.).
- **BR-03**: All jurisdictions require legal SME sign-off before production filing; certified jurisdictions may proceed directly.

## Functional Requirements
- **FR-01**: 16 canonical roles unified across frontend, packages, and API (`AppRole` in `packages/types`).
- **FR-02**: RS256 JWT access tokens with persistent key validation; refresh token in HttpOnly cookie `gcc_refresh_token`.
- **FR-03**: Row-level security (RLS) enforced by `tenant_id` on all database tables.
- **FR-04**: Audit trail with append-only `e2e_audit_logs` protected by SQLite `DELETE` trigger and SHA-256 hash chain.
- **FR-05**: Deterministic tax calculation using minor-unit integer arithmetic (avoids floating-point drift).
- **FR-06**: Governance lifecycle for tax rules: DRAFT → IN_REVIEW → APPROVED → PUBLISHED.
- **FR-07**: AI/RAG retrieval with `autonomousFilingAllowed: false` on every response; unverified jurisdictions flagged.
- **FR-08**: Dashboard UI without mock financial data; `"—"` displayed in unauthenticated/preview mode.
- **FR-09**: ErrorBoundary with route-level error boundaries; single module render failure cannot take down shell.
- **FR-10**: Demo login gated; SUPER_ADMIN removed from demo directory; default disabled unless explicitly enabled.

## Non-Functional Requirements
- **NFR-01**: TypeScript strict typecheck must pass with zero errors (`npm run typecheck`).
- **NFR-02**: Vite production build must pass with zero errors (`npm run build`).
- **NFR-03**: Full regression suite (412 checks) must pass (`npm test`).
- **NFR-04**: Dependency audit must show 0 high+ vulnerabilities (`npm audit --audit-level=high`).
- **NFR-05**: Browser E2E (Playwright) must pass across required viewports.
- **NFR-06**: Release-readiness gate (`verify-release-readiness.ts`) must pass 15/15 checks.
- **NFR-07**: No hardcoded production credentials in source code or committed `.env`.
- **NFR-08**: Arabic RTL support with design tokens (navy, champagne gold, sage); Manrope, Public Sans, Noto Sans Arabic, JetBrains Mono fonts; light/dark mode.

## Technical Requirements
- **TR-01**: Primary persistence: SQLite WAL (default/POC); PostgreSQL 16 adapter activated via `DATABASE_URL` environment variable.
- **TR-02**: Express server on port 3000 serving SPA, `/healthz`, `/readiness`, `/metrics`, `/api/v1/e2e/*` endpoints.
- **TR-03**: Python FastAI microservice (`apps/ai-service/main.py`) with internal Bearer token auth and `X-Tenant-Id` validation (optional).
- **TR-04**: Dockerfiles for api, web, ai-service, tax-engine + `docker-compose.yml` (documented; local daemon unavailable in this environment).
- **TR-05**: TailwindCSS 4 with custom design tokens; Vite 8; React 19.
- **TR-06**: OpenAPI 3.1 generated from real Express routes (`docs/api/openapi.json`).
- **TR-07**: 16-role RBAC enforced server-side via `requirePerm`/`requirePermission`; UI gates via `canPerform`.

## User Stories
- **US-01**: As an authenticated user, I can access tax calculation features with proper RBAC enforcement so that only authorized roles perform actions.
- **US-02**: As a GCC tax compliance officer, I can trust that tax calculations are deterministic and avoid floating-point drift.
- **US-03**: As a data protection officer, I can verify that multi-tenant isolation prevents cross-tenant data leakage.
- **US-04**: As a platform operator, I can rely on error boundaries to maintain shell availability during module failures.
- **US-05**: As a security auditor, I can confirm that no production credentials are hardcoded or committed to version control.

## Measurable Acceptance Criteria
- **AC-01**: `npm run typecheck` passes with zero errors.
- **AC-02**: `npm run build` (Vite production build) passes with zero errors.
- **AC-03**: `npm test` passes with 412/412 checks (0 failed).
- **AC-04**: `npx playwright test` passes (auth session/RTL, executive dashboard viewports, two-tenant isolation).
- **AC-05**: `npx tsx scripts/verify-release-readiness.ts` passes 15/15 checks.
- **AC-06**: No `.env` or secrets committed to version control (verified via git status).
- **AC-07**: DashboardView shows `"—"` in unauthenticated mode (no mock financial data).
- **AC-08**: ErrorBoundary component wired into App.tsx route rendering.
- **AC-09**: SUPER_ADMIN removed from demo persona directory; demo login defaults to disabled.
- **AC-10**: Vault save fails closed without `VAULT_ENCRYPTION_KEY` in production.

## Dependencies
- **Internal**: `packages/types`, `packages/auth`, `packages/design-system`, `packages/domain-contracts`, `packages/enterprise-integrations`, `apps/api`, `apps/ai-service`, `infrastructure/database/migrations`.
- **External**: PostgreSQL 16 (for enterprise mode; not provisioned in this environment); Docker daemon (for local containerized dev; unavailable); OIDC/SSO provider credentials (pending); AI/document-intelligence provider credentials (pending); Bank-feed provider credentials (pending).

## Out-of-Scope Items (Stage 0)
- Live PostgreSQL 16 deployment and RLS verification (requires provisioned instance — documented as R-01 in risk register).
- External OIDC/SSO provider integration (pending credentials — documented as R-02).
- External AI/document-intelligence provider integration (pending credentials — documented as R-03).
- Bank-feed provider integration (pending credentials — documented as R-04).
- Full browser visual QA across all 8 required viewports (partial coverage — documented as R-05).
- Production deployment itself (gated on explicit approval — documented as R-08 in release checklist).
- Bank-feed provider credentials and live integration.

## Requirement Traceability IDs
| ID | Type | Linked Requirement | Status |
| --- | --- | --- | --- |
| BR-01 | Business | Platform serves 6 GCC states | Verified |
| BR-02 | Business | Multi-tenant isolation per GCC mandates | Verified |
| FR-01 | Functional | 16 canonical RBAC roles | Verified (412/412 pass) |
| NFR-01 | Non-Functional | Typecheck zero errors | Verified |
| AC-01 | Acceptance | Typecheck passes | Verified (10/10 ACs PASS) |