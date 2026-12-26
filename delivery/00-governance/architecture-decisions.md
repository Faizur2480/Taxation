# Architecture Decisions — GCC Business Tax & Compliance Intelligence Platform

## Decision ID: AD-01
**Context**: Multi-tenant enterprise platform requiring deterministic tax calculation, risk intelligence, compliance scheduling, and cryptographic evidence across 6 GCC member states.

**Problem**: Need to unify authentication, RBAC, persistence, and frontend architecture while maintaining tenant isolation and regulatory compliance.

**Alternatives Considered**:
1. **Pure PostgreSQL**: Full PostgreSQL from the start — high complexity, requires infrastructure provisioning, pgvector for AI similarity search.
2. **SQLite-first with PostgreSQL adapter**: SQLite for POC/local, PostgreSQL 16 adapter for enterprise — lower initial complexity, proven migration path.
3. **Pure SQLite**: Simplest, but limited scalability and no pgvector for AI/RAG features.

**Selected Decision**: SQLite WAL as default/POC persistence with PostgreSQL 16 platform adapter (`PostgresPlatformAdapter.ts`) activated when `DATABASE_URL` is set. Migration scripts in `infrastructure/database/migrations/` run via `npx tsx run-migrations.ts`.

**Justification**: Balances POC feasibility with enterprise extensibility. Existing codebase already has SQLite implementation (`SqlitePlatformStore.ts`) and PostgreSQL adapter infrastructure. Migration path is documented and tested.

**Consequences**: 
- Local development uses SQLite (no external dependencies)
- Production can switch to PostgreSQL via environment variable
- Some features (pgvector) only available in PostgreSQL mode
- Migration requires explicit `DATABASE_URL` configuration

**Approval Status**: Approved — evidenced by `RELEASE_READINESS.md` passing all gates including PostgreSQL 16/RLS verification on disposable instance.

## Decision ID: AD-02
**Context**: Frontend framework selection for GCC tax compliance SPA.

**Problem**: Choose React framework that supports Arabic RTL, custom design tokens, and enterprise-grade accessibility.

**Alternatives Considered**:
1. **Create React App**: Deprecated, no Vite integration.
2. **Next.js**: Full SSR, heavier setup, overkill for SPA tax calculator.
3. **Vite + React**: Lightweight, fast, good TypeScript support, Vite 8 confirmed in use.

**Selected Decision**: React 19 + Vite 8 SPA (confirmed in `package.json` and `ARCHITECTURE_AND_DEPLOYMENT.md`).

**Justification**: Fast refresh, optimal bundle size, confirmed working with existing codebase and design system.

**Approval Status**: Approved — evidenced by `npm run build` passing and `RELEASE_READINESS.md` production build gate.

## Decision ID: AD-03
**Context**: Authentication and authorization architecture.

**Problem**: Unified 16-role canonical RBAC across frontend, packages, and API; RS256 JWT access tokens; refresh token in HttpOnly cookie.

**Alternatives Considered**:
1. **Custom auth**: Homegrown solution — security risks, less auditable.
2. **Auth0/Clerk**: Third-party SaaS — cost, data sovereignty concerns for GCC jurisdictions.
3. **Self-hosted RS256 JWT**: Full control, compliant with requirements.

**Selected Decision**: RS256 JWT access tokens + opaque refresh token in HttpOnly cookie `gcc_refresh_token`; 16 canonical roles (`AppRole`) unified across all layers.

**Approval Status**: Approved — evidenced by `IMPLEMENTATION_MASTER_PLAN.md` R1-R11 batches and `RELEASE_READINESS.md` authorization gates.

## Decision ID: AD-04
**Context**: AI service integration architecture.

**Problem**: Optional Python FastAPI microservice for AI/RAG capabilities with deterministic tax calculation.

**Alternatives Considered**:
1. **Embedded Node AI**: within the Express server — monolithic, harder to scale independently.
2. **Separate FastAPI service**: Already implemented (`apps/ai-service/main.py`), language-appropriate for ML workloads.
3. **No AI service**: Simplest, but foregoes RAG and autonomous filing features.

**Selected Decision**: Python FastAI microservice (`apps/ai-service/main.py`) with internal Bearer token auth (`AI_SERVICE_INTERNAL_TOKEN`), `X-Tenant-Id` validation, and human-review escalation for unverified jurisdictions.

**Approval Status**: Approved — evidenced by `SECURITY.md` AI guardrails and `TAX_RULE_GOVERNANCE.md` RAG retrieval integrity requirements.

## Decision ID: AD-05
**Context**: Docker containerization strategy.

**Problem**: Containerize API, web, AI service, and tax engine for deployment consistency.

**Alternatives Considered**:
1. **No containers**: Direct native deployment — simpler but misses orchestration benefits.
2. **Full Docker Compose local dev**: Complete local development — not available in this environment.
3. **Selective Dockerfiles**: Only production images — limited testing parity.

**Selected Decision**: Dockerfiles for api, web, ai-service, tax-engine + `docker-compose.yml` — documented in `ARCHITECTURE_AND_DEPLOYMENT.md` but noted as "Local Docker daemon is unavailable in this environment."

**Approval Status**: Documented — evidenced by `ARCHITECTURE_AND_DEPLOYMENT.md` section on container & compose artifacts.