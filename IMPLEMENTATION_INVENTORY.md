# Implementation Inventory

**Classification Date:** 2026-12-20  
**Overall Release Status:** RELEASE CANDIDATE — NOT YET PRODUCTION CERTIFIED

Status vocabulary: **Implemented and verified** · **Implemented but not fully verified** · **Partially implemented** · **Not implemented** · **Blocked by external dependency**

| Capability | Primary Files | Status | Evidence / Notes |
| --- | --- | --- | --- |
| Vite 8 SPA + Express Unified Server (port 3000) | `server.ts`, `vite.config.ts`, `apps/api/src/main.ts` | Implemented and verified | `compile_applet` succeeds, `tsc --noEmit` exits 0 |
| SQLite WAL Durable Persistence (`/api/v1/e2e/*`) | `apps/api/src/persistence/SqlitePlatformStore.ts` | Implemented and verified | Auto-migrated schema, FKs, WAL, immutable audit triggers, backup/restore verified |
| Legacy In-Memory Routes (`/api/v1/*`) | `apps/api/src/modules/controllers.ts`, `packages/database/src/engine/DatabaseEngine.ts` | Partially implemented | `ComplianceController`, `DocumentsController`, and `NotificationsController` migrated to tenant-scoped SQLite; remaining controllers still use in-memory `DatabaseEngine` |
| PostgreSQL 16 + pgvector Migrations & Strict RLS | `infrastructure/database/migrations/004_g3_g4_recovery_schema.sql`, `005_compliance_rag_governance.sql`, `PostgresPlatformAdapter.ts` | Blocked by external dependency | SQL DDL and `pg` Pool adapter implemented with `set_config('app.current_tenant_id', $1, true)`; no live `psql` / PostgreSQL instance available in runtime environment |
| SQLite Online Backup & Isolated Restore | `scripts/backup-restore-db.ts`, `POST /api/v1/e2e/admin/backup` | Implemented and verified | Verified on ephemeral E2E DB (32 tables) and `data/gcc-tax-platform.db` (23 tables, SHA-256 verified) |
| Native Auth: Salted scrypt, RS256 JWT, TOTP MFA | `apps/api/src/modules/e2e/e2e.router.ts` | Implemented and verified | Verified in `test:g3-g7` and `test:e2e` |
| Refresh Token Rotation, Family Replay Detection & Logout-All | `apps/api/src/modules/e2e/e2e.router.ts` | Implemented and verified | Replay returns `401` and revokes sibling tokens in same family (`test:e2e` 1e–1g) |
| Enterprise OIDC / SSO Adapter | `apps/api/src/common/auth/OidcSsoAdapter.ts`, `GET /api/v1/e2e/auth/oidc/status` | Blocked by external dependency | Honestly returns `LOCAL_RS256_ONLY` until `AUTH_ISSUER_URL`, `AUTH_CLIENT_ID`, `AUTH_AUDIENCE` are provisioned |
| 6-GCC Tax Engine & Golden Vectors | `services/tax-engine/src/engine/DeterministicTaxEngine.ts` | Implemented and verified (AE/SA) / Blocked by legal SME (QA/BH/OM/KW) | 60/60 deterministic golden vectors pass; only AE/SA certified for launch |
| Versioned Tax Rule Governance & SoD | `apps/api/src/modules/e2e/enterprise.router.ts`, `e2e_tax_rules` | Implemented and verified | DRAFT -> IN_REVIEW -> SoD(403) -> APPROVED -> PUBLISHED (`test:e2e` 3a–3b) |
| FX Rates & Historical Effective-Dated Recalculation | `enterprise.router.ts` (`/exchange-rates`, `/transactions/:id/recalculate`) | Implemented and verified | Decimal-safe minor-unit math, effective-date lookup, idempotency replay (`test:e2e` 3c, 4a) |
| Double-Entry Accounting, Idempotency, Reversal, Period Lock, GL Recon | `e2e.router.ts`, `enterprise.router.ts` | Implemented and verified | Balanced JEs, `Idempotency-Key` replay, atomic reversal, locked period rejection (`409`), `0.00` GL-vs-Tax variance (`test:e2e` 4b–4f) |
| Compliance Obligations, Reminders, SoD & Payment Reconciliation | `enterprise.router.ts`, `controllers.ts` | Implemented and verified | SoD blocks self-approval (`403`), requires `filingReference` & `paymentReference` (`400`), cross-tenant blocked (`404`) |
| Document Vault: AES-256-GCM, Versioning, Legal Hold, Integrity | `SqlitePlatformStore.ts`, `e2e.router.ts`, `enterprise.router.ts` | Implemented and verified | Encrypted disk bytes verified != plaintext, tamper fails GCM auth, legal hold blocks DELETE/overwrite (`409`) |
| Hybrid RAG (BM25 + Cosine Term Vector) & Tenant Isolation | `SqlitePlatformStore.ts`, `enterprise.router.ts` (`/rag/*`) | Implemented and verified | Verified AE citations, unverified QA escalation, strict Tenant A/B isolation, zero fabricated citations on unmatched queries |
| Python AI Service Hardening | `apps/ai-service/main.py` | Implemented but not fully verified | Internal token auth, tenant header validation, `/health/ready`, 7-doc 6-GCC cosine retrieval; `py_compile` passes, live uvicorn runtime not started |
| Live Gemini Invoice Classification / OCR Fallback | `apps/api/src/services/GeminiIntelligenceService.ts` | Blocked by external dependency | Upstream returned HTTP 403 (GCP billing / free tier unavailable) in `test:g3-g7` |
| CFO Workflow UI + 5 Enterprise Control Tabs | `src/components/views/LiveWorkflowView.tsx`, `EnterpriseControlsTabs.tsx` | Implemented and verified (build/typecheck) | In-memory token handling, RTL/dark-mode design tokens preserved; automated browser E2E not executed |
| Dockerfiles & Compose Hardening | `infrastructure/docker/*` | Implemented but not fully verified | Aligned to repo layout, non-root users, healthchecks, no hardcoded secrets; Docker daemon unavailable locally |
| Health, Readiness, Structured Logs & Live Metrics | `server.ts`, `apps/api/src/modules/health/health.controller.ts` | Implemented and verified (compile/unit) | Live SQLite probe, vault check, PG/OIDC status, JSON logs, Prometheus metrics, graceful shutdown |
