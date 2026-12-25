# Build and Test Report

**Execution Date:** 2026-12-20  
**Runtime Environment:** Node `v22.24.0`, npm `10.9.9`, bun `1.4.5`, Python 3 (no `psql`, `pg_isready`, or `docker` CLI installed)

## Executed Checks & Actual Results

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Frontend + Server Build | `compile_applet` (`npm run build`) | 0 | **PASS** — build succeeded |
| TypeScript Check | `lint_applet` (`tsc --noEmit`) | 0 | **PASS** — 0 errors (note: root `tsconfig.json` lacks `strictNullChecks`) |
| Core Unit / Integration / Golden / Security / Accounting Suite | `npm test` | 0 | **PASS** — **255 PASSED, 0 FAILED** (incl. 60/60 GCC golden vectors, 12 accounting, 7 security, 3 tenant isolation, 5 E2E CFO) |
| G3–G7 Live Acceptance Suite | `npm run test:g3-g7` | 0 | **PASS** — **21 PASSED, 0 FAILED** (live Gemini step logged `BLOCKED by GCP billing 403`; no mock fallback used) |
| Enterprise E2E Suite (Wave B–F) | `npm run test:e2e` | 0 | **PASS** — **29 PASSED, 0 FAILED** (temp SQLite DB + AES-256-GCM key + isolated backup/restore) |
| Pre-Existing SQLite Backup & Isolated Restore | `npm run db:backup` | 0 | **PASS** — `sourceIntegrity=ok`, `restoredIntegrity=ok`, `tableCountsMatch=true`, 23 tables, 266,240 bytes, SHA-256 `5d40a7cb6ebcb08303986b1692b7641d9e6e39d2ee0bc3bd83f619c604921fc0` |
| Python AI Service Syntax | `python3 -m py_compile apps/ai-service/main.py` | 0 | **PASS** — `PY_COMPILE_OK` |
| Dependency Security Audit | `bun audit` | — | **4 advisories remaining** (0 critical, 3 high, 1 moderate — all transitive) |

## Defect Caught & Fixed During Verification

1. **Public OIDC Readiness Route Ordering**: `GET /api/v1/e2e/auth/oidc/status` was initially registered after `router.use(requireE2EAuth)` and returned `401`. Moved before auth middleware in `apps/api/src/modules/e2e/e2e.router.ts` and removed duplicate in `enterprise.router.ts`.
2. **RAG Result Field Name Mismatch**: `searchRagChunks()` returns `snippet`, while `EnterpriseControlsTabs.tsx` and test `6c` initially read `content`. Fixed both to use `snippet`.
3. **Test Harness Teardown**: `verify-all-e2e.ts` called `store.close()` instead of `store.db.close()` and uploaded a `text/plain` file to OCR (which routed to externally blocked Gemini). Fixed teardown and used deterministic UBL XML for Step 4 accounting/tax verification.

## Not Executed / Blocked Checks

- Live PostgreSQL 16 + pgvector migration execution and RLS negative tests (`psql` / server unavailable).
- Live Docker image build and Compose smoke test (`docker` daemon unavailable).
- Live Gemini API classification/OCR (`403` GCP billing / free tier unavailable).
- Automated headless browser E2E against rendered React tabs.
- Live Python FastAPI runtime execution (`uvicorn` service not launched in container).
