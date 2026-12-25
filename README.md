# GCC Business Tax & Compliance Intelligence Platform

Multi-tenant enterprise platform for deterministic tax calculation, risk intelligence, compliance scheduling, and cryptographic evidence across the 6 GCC member states: **Qatar, UAE, Saudi Arabia, Bahrain, Oman, and Kuwait**.

---

## Architecture (as implemented)

```
├── src/                        # React 19 + Vite + TypeScript SPA (the web application)
├── server.ts                   # Express server: serves API + built SPA + /metrics
├── apps/
│   ├── api/src/                # Express API composition (createApiApp) & modules
│   ├── ai-service/             # Python FastAPI AI/RAG service (optional)
│   └── mobile/                 # Expo / React Native app (skeleton)
├── packages/                   # ~25 domain packages (auth, tax-modules, accounting-core,
│                               #  compliance-engine, risk-engine, rules-engine, workflow-engine,
│                               #  evidence-audit, reporting-engine, design-system, ...)
├── services/
│   └── tax-engine/             # Independent deterministic tax engine package
├── infrastructure/
│   ├── docker/                 # Dockerfiles (api, web, ai-service, tax-engine) + compose
│   └── database/migrations/    # PostgreSQL migrations 001–007 (RLS-hardened)
├── docs/
│   ├── api/openapi.json        # OpenAPI 3.1 generated from real Express routes
│   ├── architecture/           # System blueprints & domain specifications
│   └── delivery/               # Execution register & release readiness evidence
└── tests/                      # unit/, integration/, security/, e2e/ (Playwright), tax-golden/
```

### Persistence

- **Default:** SQLite WAL via `apps/api/src/persistence/SqlitePlatformStore.ts` (POC/local).
- **PostgreSQL 16 + pgvector:** `PostgresPlatformAdapter` activated when `DATABASE_URL` is set; migrations in `infrastructure/database/migrations/` run via `npx tsx run-migrations.ts`. Row-Level Security is enforced (`scripts/verify-pg16-rls.sql`).

### API surfaces

- `/api/v1/e2e/*` — durable RS256 session workflow API used by the SPA (auth, tenants, clients, engagements, billing, accounting, tax, risk, RBAC).
- `/api/v1/*` — core domain router; legacy auth endpoints return `410` unless `ALLOW_LEGACY_V1_AUTH=true` in non-production.
- `/health*`, `/readiness` — operational probes. `/metrics` — Prometheus (token-gated).

See `docs/api/openapi.json` (regenerate with `npx tsx scripts/generate-openapi.ts`) and `docs/delivery/AUTHENTICATION_CONTRACT.md`.

---

## Prerequisites

- Node.js **22** (see `.nvmrc`; `engines: >=22.0.0`)
- npm **11** (declared via `packageManager`)
- Python >= 3.11 (only for the optional AI service)
- Docker & Docker Compose (only for containerized infra)

## Quickstart

```bash
npm ci                 # reproducible install from package-lock.json
npm run dev            # tsx server.ts -> http://localhost:3000 (DEV_PORT/PORT)
npm run build          # vite build -> dist/
npm test               # core regression suite (scripts/run-all-tests.ts)
npm run typecheck      # tsc --noEmit
npx playwright test    # browser E2E (requires prior `npm run build`)
npx tsx scripts/verify-release-readiness.ts   # release gate
```

### Optional infrastructure

```bash
# PostgreSQL 16 + pgvector / Redis / MinIO / app / ai-service
# Requires POSTGRES_PASSWORD, REDIS_PASSWORD, MINIO_ROOT_USER,
# MINIO_ROOT_PASSWORD, AI_SERVICE_INTERNAL_TOKEN, VAULT_ENCRYPTION_KEY in .env
cp .env.example .env   # then fill values
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

Database migrations (explicit `DATABASE_URL` required — never hardcoded):

```bash
DATABASE_URL=postgresql://user:pass@host:5432/db npx tsx run-migrations.ts
```

## Testing

| Suite | Command |
| --- | --- |
| Core regression (412 checks) | `npm test` |
| G3–G7 verification | `npm run test:g3-g7` |
| API-level E2E | `npm run test:e2e` |
| Module integration | `npm run test:modules` |
| Design system | `npm run test:design-system` |
| Browser E2E (Playwright) | `npx playwright test` |
| Typecheck | `npm run typecheck` |

## Authentication & RBAC

- 16 canonical roles (`AppRole` in `packages/types`), unified across frontend, packages, and API — see `ROLE_REGISTRY.md` / `ROLE_PERMISSION_MATRIX.md`.
- RS256 JWT access tokens + rotating refresh token in HttpOnly cookie `gcc_refresh_token`; TOTP MFA; OIDC SSO adapter; session revocation on logout.
- Tenant isolation enforced server-side per request; PostgreSQL RLS policies verified by `scripts/verify-pg16-rls.sql`.

## CI

`.github/workflows/ci.yml` — npm frozen-lockfile install → typecheck → regression suites → `npm audit` → Python compile check → production build → release-readiness gate → Playwright E2E (separate job).
