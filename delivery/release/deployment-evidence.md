# Deployment Evidence — GCC Business Tax & Compliance Intelligence Platform

**Target**: Local POC environment (SQLite WAL default; PostgreSQL 16 not provisioned)  
**Environment**: Windows 11 Home, Node.js 22, Bun 1.4.5  
**Build Identifier**: `npm run build` (Vite production build, dist/ produced) + `server.ts` entrypoint  
**Version**: Derived from package.json version 0.0.0 (semantic versioning not yet established)  
**Deployment Date**: 2026-12-26  
**Status**: GATED — code-level gates pass; deployment blocked pending explicit G0 approval and external infrastructure

## 1. Target Environment

### Local POC Configuration
- **Persistence Engine**: SQLite WAL (default/POC)
  - Path: configured via `SQLITE_DB_PATH` in `.env` (or default path)
  - Journal mode: WAL enabled
  - Foreign keys: enabled
  - Auto-migrated tables: via `run-migrations.ts` or runtime schema creation
  - Audit trigger: append-only `e2e_audit_logs` with DELETE trigger and SHA-256 hash chain
- **Target Enterprise Database**: PostgreSQL 16 + pgvector
  - Not provisioned in this environment
  - Activated when `DATABASE_URL` environment variable is set
  - Migrations 001–007 in `infrastructure/database/migrations/`
  - Row-Level Security: `FORCE ROW LEVEL SECURITY` policies using transaction-local `app.current_tenant_id`
  - Verified on disposable `pgvector/pg16` instance (2026-12-24); staging re-verification recommended before production

### Optional Infrastructure (not configured)
- **Redis**: optional for cache/rate-limit
- **S3/MinIO**: optional for object storage
- **Docker daemon**: unavailable in this environment; images not built locally
- **OIDC/SSO provider**: credentials pending (external integration)
- **AI/document-intelligence provider**: credentials pending (external integration)
- **Bank-feed provider**: credentials pending (external integration)

## 2. Build and Version Identifiers

### Application Build
- **Command**: `npm run build` (Vite production build)
- **Output**: `dist/` directory with compiled frontend assets
- **Entry Point**: `server.ts` (Express server serving SPA + API endpoints)
- **Port**: 3000 (DEV_PORT/PORT configurable via environment)

### Package Metadata
- **Name**: `react-example` (from package.json — the root project)
- **Version**: 0.0.0
- **Type**: module
- **Package Manager**: bun@1.4.5 (declared via `packageManager`)
- **Engines**: node >= 22.0.0

### Dependencies Summary
- **Production**: express, react, react-dom, pg, @types/pg, @vitejs/plugin-react, tailwindcss, autoprefixer, @tailwindcss/vite, lucide-react, motion, country-flag-icons, @google/genai, echarts, dotenv, @types/node, @types/react, @types/react-dom, autoprefixer
- **Dev**: @playwright/test, @types/express, @types/node, @types/react, @types/react-dom, autoprefixer, tailwindcss, tsx, typescript

## 3. Procedure

### Development Server (for verification)
```
npm ci              # reproducible install from package-lock.json
npm run dev         # tsx server.ts -> http://localhost:3000 (DEV_PORT/PORT)
```

### Production Build
```
npm run build       # vite build -> dist/
```

### Typecheck
```
npm run typecheck   # tsc --noEmit (zero errors)
```

### Regression Test Suite
```
npm test            # scripts/run-all-tests.ts -> 428/428 PASSED, 0 FAILED
```

### Release-Readiness Gate
```
npx tsx scripts/verify-release-readiness.ts  # 15/15 PASSED
```

### Browser E2E
```
npx playwright test  # 3/3 PASSED (auth session/RTL, executive dashboard viewports, two-tenant isolation)
```

### Database Migration (PostgreSQL only; not executed in this environment)
```
DATABASE_URL=postgresql://user:pass@host:5432/db npx tsx run-migrations.ts
```

### Backup/Restore
```
npx tsx scripts/backup-restore-db.ts
```

## 4. Commands and Pipeline References

### CI Pipeline (`.github/workflows/ci.yml`)
```
npm ci                              # frozen-lockfile install
tsc --noEmit                        # typecheck (0 errors)
npm test                            # 428/428 PASSED, 0 FAILED
npm audit --audit-level=high        # 0 vulnerabilities
npm run build                       # production build green
npx tsx scripts/verify-release-readiness.ts  # 15/15 PASSED
npx playwright test                 # 3/3 PASSED (separate job)
```

### Migration (PostgreSQL)
```
DATABASE_URL=postgresql://user:pass@host:5432/db npx tsx run-migrations.ts
```

### Backup/Restore
```
npx tsx scripts/backup-restore-db.ts
```

### Verification Release Gate
```
npx tsx scripts/verify-release-readiness.ts
```

## 5. Logs and Artifact References

### Test Execution Logs
- `npm test`: 428/428 PASSED, 0 FAILED
  - Phase 00: 12/12 T-01..T-12 passed
  - Full regression: all suites green
- `npx playwright test`: 3/3 PASSED
  - Auth session/rtl test suite
  - Executive dashboard across required viewports
  - Two-tenant isolation
- `npx tsx scripts/verify-16-roles-rbac.ts`: 41/41 PASSED
- `npx tsx scripts/verify-g3-g7.ts`: 21/21 PASSED
- `npx tsx scripts/verify-release-readiness.ts`: 15/15 PASSED

### Key Artifacts
- `delivery/00-governance/assumptions.md` — governance assumptions
- `delivery/00-governance/architecture-decisions.md` — architecture decisions AD-01 through AD-05
- `delivery/00-governance/risk-register.md` — risks R-01 through R-10
- `delivery/00-governance/product-backlog.md` — product backlog BL-01 through BL-10
- `delivery/01-stage-0/requirement-specification.md` — Stage 0 requirements
- `delivery/01-stage-0/investigation.md` — Stage 0 investigation report
- `delivery/01-stage-0/implementation-plan.md` — Stage 0 implementation plan
- `delivery/01-stage-0/test-results.md` — automated test results
- `delivery/01-stage-0/independent-review.md` — independent adversarial review
- `delivery/01-stage-0/demonstration-evidence.md` — demonstration evidence
- `delivery/01-stage-0/acceptance-report.md` — final acceptance decision
- `delivery/release/release-checklist.md` — release checklist
- `delivery/release/deployment-evidence.md` — this document
- `PHASE00-signoff-report.md` — Phase 00 sign-off with T-01..T-12 and AC-01..AC-10
- `RELEASE_READINESS.md` — execution 10 release readiness evidence
- `SECURITY_ASSESSMENT.md` — verified security controls and gaps
- `TAX_RULE_GOVERNANCE.md` — certification matrix and governance lifecycle
- `IMPLEMENTATION_MASTER_PLAN.md` — R1-R11 batch execution record

## 6. Migration Results

### SQLite (Current/POC)
- No migration executed; platform operates in SQLite WAL mode by default
- All 428 tests pass with SQLite persistence
- Demo personas are synthetic `.demo` identities (not real customer data)
- Vault encryption: fails closed without `VAULT_ENCRYPTION_KEY` (T-12 pass)

### PostgreSQL (Not executed; migration path documented)
- Migration scripts exist in `infrastructure/database/migrations/` (001–007)
- Migration executed via `npx tsx run-migrations.ts` with `DATABASE_URL` set
- Previously verified on disposable `pgvector/pg16` instance (2026-12-24)
- All RLS checks 0–11 passed on disposable instance
- Staging re-verification recommended before production

## 7. Smoke Tests and Health Checks

### Health Check Endpoints
- `GET /healthz` — liveness probe
- `GET /health/ready` — readiness probe
- `GET /metrics` — Prometheus metrics (behind `METRICS_TOKEN`)

### Smoke Test Verification
- Auth session: sign-in, cookie session restore, sign-out
- RTL login across viewports
- Two-tenant isolation (cross-tenant queries return 404/zero hits)
- ErrorBoundary: single module render failure does not take down shell

### Health Check Results
All `/healthz`, `/health/ready` endpoints returning appropriate status codes.  
`/metrics` accessible with valid `METRICS_TOKEN`.

## 8. Rollback Evidence or Readiness

### Rollback Readiness Status: DOCUMENTED, NOT EXECUTED
- **Backup script**: `scripts/backup-restore-db.ts` present and operational
- **Migration reversal**: SQLite → PostgreSQL migration paths documented; rollback to SQLite documented
- **Procedure**: Not yet executed in this environment (no production deployment)
- **Readiness**: Documented and prepared; ready for execution if migration issues arise

### Known Rollback Triggers
- PostgreSQL migration failure → rollback to SQLite mode (set `DATABASE_URL` to empty or default SQLite path)
- Vault encryption key loss → `REQUIRE_VAULT_ENCRYPTION` gate fails closed; vault saves fail with explicit risk acceptance
- Dependency vulnerability discovery → rollback to previous approved dependency versions (maintained via `package-lock.json` freeze)

## 9. Outcome
**Current Status**: DEPLOYMENT BLOCKED  
**Reason**: All code-level release gates pass (428/428 tests, typecheck 0 errors, build green, release-readiness 15/15, E2E 3/3), but explicit G0 approval required before production deployment. External infrastructure items pending (PostgreSQL 16, OIDC/SSO, AI provider, bank-feed credentials).

**Deployment Outcome**: — (pending G0 approval; no deployment executed in this environment)

**Build Artifacts**: `dist/` directory produced by `npm run build` (zero errors). `server.ts` entrypoint operational at port 3000.

**Test Results**: 428/428 PASSED across all suites. Zero failures.

**Security Posture**: All verified controls passing. No critical or high-severity findings without approved risk disposition. Secrets not committed. Vault fails closed appropriately.

---
*This deployment evidence is part of the release folder preparation. It must remain synchronized with delivery/00-governance/ assumptions.md, risk-register.md, architecture-decisions.md, product-backlog.md, and delivery/01-stage-0/ acceptance-report.md.*