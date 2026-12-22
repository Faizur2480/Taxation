# Architecture and Deployment

**Last Updated:** 2026-12-20

## Runtime Architecture

- **Frontend (`src/`, `packages/design-system/`)**: React + Vite 8 SPA preserving existing design tokens (navy, champagne gold, sage; Manrope, Public Sans, Noto Sans Arabic, JetBrains Mono; light/dark mode; Arabic RTL). Auth tokens are kept strictly in React memory.
- **Unified API & Dev Server (`server.ts`, `apps/api/src/main.ts`)**: Express server on port `3000` serving the SPA, `/healthz`, `/readiness`, `/metrics`, `/api/v1/e2e/*` (durable SQLite WAL store + enterprise controls), and legacy `/api/v1/*`.
- **Durable Local Persistence (`SqlitePlatformStore.ts`)**: Node SQLite (`WAL`, foreign keys enabled, auto-migrated tables, append-only audit triggers, per-tenant SHA-256 hash chain, optional AES-256-GCM encrypted file vault).
- **Target Enterprise Database (`infrastructure/database/migrations/`, `PostgresPlatformAdapter.ts`)**: PostgreSQL 16 + `pgvector` schema including `FORCE ROW LEVEL SECURITY` policies using transaction-local `app.current_tenant_id`. Execution against live PG16 is pending infrastructure provisioning.
- **Python AI Service (`apps/ai-service/main.py`)**: FastAPI microservice with internal Bearer token auth (`AI_SERVICE_INTERNAL_TOKEN`), `X-Tenant-Id` validation, `/health`, `/health/ready`, and 7-doc 6-GCC cosine retrieval with human-review escalation.

## Environment Variables (`.env.example`)

Configure via deployment secret manager — zero secrets are committed in `.env.example` or source code:

- **Database**: `SQLITE_DB_PATH`, `DATABASE_BACKUP_DIR`, `DATABASE_URL` (PG16)
- **Auth & Identity**: `JWT_PRIVATE_KEY_PEM`, `JWT_PUBLIC_KEY_PEM`, `DEMO_USER_PASSWORD`, `AUTH_ISSUER_URL`, `AUTH_CLIENT_ID`, `AUTH_AUDIENCE`, `OIDC_JWKS_URI`
- **Vault & AI**: `VAULT_ENCRYPTION_KEY` (64 hex chars / 32 bytes for AES-256-GCM), `GEMINI_API_KEY`, `AI_SERVICE_INTERNAL_TOKEN`, `AI_SERVICE_URL`

## Container & Compose Artifacts (`infrastructure/docker/`)

- `Dockerfile.api`: Unified Express/TS server image, non-root user, healthcheck on port `3000`.
- `Dockerfile.web`: Multi-stage Vite SPA build served via unprivileged nginx.
- `Dockerfile.ai-service`: Non-root FastAPI service image with readiness probe.
- `docker-compose.yml`: Loopback-bound internal ports, zero hardcoded passwords, resource limits, healthchecks.  
*Note: Local Docker daemon is unavailable in this environment; image builds have not been executed.*
