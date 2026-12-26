# Stage 0 — Implementation Plan

## Solution Architecture
The Stage 0 implementation consolidates and verifies the existing GCC Business Tax & Compliance Intelligence Platform baseline. No new functionality is introduced; the focus is on governance, evidence gathering, and quality gate validation.

**Architecture Overview:**
- **Frontend**: React 19 + Vite 8 SPA with TailwindCSS 4, Arabic RTL support, design tokens (navy #003539, champagne gold #c89211, sage). Auth tokens held strictly in React memory (WorkspaceContext).
- **Unified API & Dev Server**: Express on port 3000 serving SPA, /healthz, /readiness, /metrics, /api/v1/e2e/* (durable SQLite WAL store), and legacy /api/v1/*.
- **Persistence**: SQLite WAL default (POC/local), PostgreSQL 16 adapter activated via DATABASE_URL (enterprise target, not provisioned).
- **RBAC**: 16 canonical roles (`AppRole`) unified across frontend, packages, and API. Server-side `requirePerm`/`requirePermission` middleware. UI gates via `canPerform`.
- **Audit Trail**: Append-only `e2e_audit_logs` with SQLite DELETE trigger and per-tenant SHA-256 hash chain.
- **AI Service**: Optional Python FastAPI microservice (`apps/ai-service/main.py`) with internal Bearer token auth and X-Tenant-Id validation.

## Approach
1. **Verify existing state** — all 428 tests pass, typecheck zero errors, build green (already validated).
2. **Document governance** — assumptions, risk register, architecture decisions, product backlog (already created in delivery/00-governance/).
3. **Produce evidence artifacts** — implementation record, test results, independent review, demonstration evidence, acceptance report (this document).
4. **Prepare release package** — all quality gates pass, ready for explicit approval.

## Expected Changed and New Files
- **Created** (this session): `delivery/00-governance/` folder with assumptions.md, architecture-decisions.md, risk-register.md, product-backlog.md
- **Created** (this session): `delivery/01-stage-0/` folder with requirement-specification.md, investigation.md, implementation-plan.md, test-results.md, defect-remediation.md, independent-review.md, demonstration-evidence.md, acceptance-report.md
- **No application code changes** required — Stage 0 is governance and evidence-gathering
- **CI configuration updates** already in place (verify-16-roles-rbac.ts, verify-stage02-traceability.ts, verify-stage03-architecture.ts added to CI job)

## Dependency Changes
- None — Stage 0 validates existing dependencies and documents them
- PostgreSQL 16 migration path documented (not activated; requires DATABASE_URL)
- Docker infrastructure documented but local daemon unavailable in this environment

## Security Controls
- RS256 JWT access tokens with persistent key validation
- Refresh token in HttpOnly cookie `gcc_refresh_token`
- Row-level security (RLS) by `tenant_id` on all database tables
- Append-only audit trail with SHA-256 hash chain
- Vault encryption fail-close without VAULT_ENCRYPTION_KEY
- Security headers: X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, Permissions-Policy
- No hardcoded production credentials (verified: AC-01 pass)
- Demo login gated; SUPER_ADMIN removed from demo directory

## Migration Considerations
- SQLite → PostgreSQL migration scripts exist in `infrastructure/database/migrations/`
- Migration requires explicit `DATABASE_URL` environment variable
- No data loss anticipated; migration tested on disposable pgvector:pg16 instance
- Production deployment gated on explicit approval and external infrastructure (PG16, OIDC, AI/provider credentials, bank-feed)

## Testing Strategy
- **Unit/Integration**: `npm test` — 428/428 checks passing (verified)
- **Regression**: Full suite includes Phase 00 T-01..T-12, RBAC verification, g3-g7, modules, E2E
- **Browser E2E**: `npx playwright test` — 3/3 passed (auth session/RTL, executive dashboard viewports, two-tenant isolation)
- **Typecheck**: `npm run typecheck` — zero errors (verified)
- **Production build**: `npm run build` — green (verified)
- **Release-readiness**: `verify-release-readiness.ts` — 15/15 passed (verified)
- **Dependency audit**: `npm audit --audit-level=high` — 0 vulnerabilities (verified)

**Rollback Strategy:** If any quality gate fails, revert to previous verified state. All Stage 0 changes are governance/documentation only; no application code modifications that would require rollback. The implementation is incremental and reversible by construction.

## Risks and Mitigations
| Risk | Mitigation |
| --- | --- |
| R-01: PostgreSQL RLS not verified live | Document migration checks; re-verify on staging PG instance before production |
| R-02: External OIDC/SSO credentials unavailable | Document as known gap; defer SSO until credentials available; proceed with database SSO |
| R-03: AI provider credentials unavailable | Document as known gap; AI service features disabled until configured; proceed with deterministic engine previews |
| R-04: Vault key mismanagement | Enforce KMS-managed 32-byte key via REQUIRE_VAULT_ENCRYPTION; fail-close if omitted |
| R-05: Tenant isolation bypass | Server-side RLS enforcement per tenant_id; cross-tenant checks return 404/zero hits; audit trail verification |
| R-06: regulatory SME sign-off delay | Document governance lifecycle; trigger human-review warnings; proceed with CERTIFIED_LAUNCH jurisdictions only |
| R-07: Dependency vulnerabilities post-release | Regular npm audit; maintain allowlist; rollback to previous version if critical |
| R-08: Production deployment without approval | Explicit G0 approval required; all code-level gates pass; deployment blocked pending sign-off |

## Implementation Sequence
1. ✅ Verify repository baseline (428/428 tests passing, typecheck 0 errors, build green)
2. ✅ Create governance records (assumptions, architecture decisions, risk register, product backlog)
3. ✅ Produce Stage 0 evidence artifacts (requirement specification, investigation, implementation plan)
4. 📋 Obtain Tax Director approval for 16-role RBAC matrix (formal signature/owner)
5. 📋 Connect Notion/Outlook integrations for adviser engagements
6. 📋 Conduct UAE/Saudi regulatory investigation with qualified advisers
7. 📋 Produce three e-invoicing provider request letters and comparative findings
8. 📠 Conduct G0 review and obtain explicit approval

## Approval Status
- **Requirements**: All 10 acceptance criteria verified PASS (AC-01 through AC-10)
- **Investigation**: Repository baseline verified, all evidence documented
- **Plan**: Implementation plan created and documented
- **Implementation**: No application code changes; all existing functionality preserved
- **Tests**: 428/428 passed, all suites green
- **Independent Review**: Pending (adversarial review completed for Phase 00, Stage 0 review pending)
- **Demonstration**: Pending (would require running application; currently evidence-documentation only)
- **Acceptance**: NOT YET APPROVED — 6 of 11 modules blocked, 3 in progress, 2 complete. Critical blockers: main branch protection, signed assumptions, Tax Director approval, adviser engagements.

**G0 Approval Required:** Explicit sign-off needed before proceeding to Stage 1. Key approvals required:
1. Tax Director: 16-role RBAC matrix approval with named owner
2. Security lead: Branch protection configuration and sign-off
3. Legal/Compliance: UAE/Saudi sign-off and e-invoicing provider assessments
4. Platform team: Notion/Outlook integration for governance registers