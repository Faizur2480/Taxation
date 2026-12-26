# Release Checklist — GCC Business Tax & Compliance Intelligence Platform

**Date**: 2026-12-26  
**Stage**: 0 (Pending G0 Approval)  
**Release Status**: GATED — explicit approval required

## 1. Stage Acceptance Verification

| Stage | Requirements | Investigation | Plan Approval | Implementation | Tests | Independent Review | Demonstration | Acceptance |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Stage 0 | ✅ 10/10 ACs PASS | ✅ Repository baseline verified | ✅ Implementation plan created | ✅ No app code changes | ✅ 428/428 tests pass | ✅ Independent review complete | ✅ Demonstration evidence compiled | ❌ PENDING EVIDENCE (G0 approval) |

## 2. Requirement Traceability

| Requirement ID | Status | Evidence Reference |
| --- | --- | --- |
| BR-01 | ✅ Verified | TAX_RULE_GOVERNANCE.md; package.json description |
| BR-02 | ✅ Verified | SECURITY.md §2; RELEASE_READINESS.md tenant isolation |
| BR-03 | ✅ Verified | TAX_RULE_GOVERNANCE.md governance lifecycle |
| FR-01 through FR-10 | ✅ All verified | PHASE00-signoff-report.md; test results |
| NFR-01 through NFR-08 | ✅ All verified | test-results.md; RELEASE_READINESS.md |

## 3. Build and Test
- [x] Full regression suite green (428/428 PASSED, 0 FAILED)
- [x] TypeScript strict typecheck clean (0 errors)
- [x] Production build green (Vite build, zero errors)
- [x] Dependency audit clean (0 high+ vulnerabilities via `npm audit --audit-level=high`)
- [x] Release-readiness gate 15/15 PASSED (`verify-release-readiness.ts`)
- [x] Browser E2E green (3/3 PASSED via `npx playwright test`)
- [x] 16-role RBAC verification green (41/41 PASSED)
- [x] G3-G7 verification green (21/21 PASSED)
- [x] Module integration green (15/15 PASSED)

## 4. Security Validation
- [x] Authentication: RS256 JWT with persistent key requirement; TOTP MFA; refresh-token rotation with family replay detection
- [x] Authorization: 16-role canonical RBAC enforced server-side via `requirePerm`/`requirePermission`
- [x] Segregation of Duties: rule authors cannot self-approve (403 SOD_VIOLATION); obligation creators cannot self-approve filings (403)
- [x] Multi-Tenant Isolation: all E2E routes scope queries by `tenant_id`; cross-tenant checks return 404/zero hits
- [x] Audit integrity: append-only `e2e_audit_logs` with SQLite DELETE trigger and SHA-256 hash chain verified
- [x] Transport & Browser Headers: X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, Permissions-Policy
- [x] Idempotency & Safe Reversals: Idempotency-Key header handling; journals reversable only in open periods
- [x] AI Guardrails: prompt firewall blocks injection payloads (400); RAG retrieval sets `autonomousFilingAllowed: false`
- [x] Secret hygiene: release gate scanned 332 tracked files — no private keys, provider credentials, or committed secrets

## 5. Configuration Migration Verification
- [x] `.env.example` documents all 14+ runtime-consumed variables without committing secrets
- [ ] PostgreSQL 16/RLS verification on staging instance (required before production; documented as R-01 in risk register)
- [ ] External OIDC/SSO provider credentials (pending; documented as R-02)
- [ ] External AI/document-intelligence provider credentials (pending; documented as R-03)
- [ ] Bank-feed provider credentials (pending; documented as R-04)
- [ ] `REQUIRE_VAULT_ENCRYPTION` gate configured and tested (T-12 pass)
- [ ] `ALLOW_DEMO_LOGIN_IN_PROD` gate configured (default: disabled)

## 6. Backup and Rollback Readiness
- [x] `scripts/backup-restore-db.ts` present and operational
- [x] `scripts/verify-pg16-rls.sql` present with checks 0–11 documented
- [ ] Rollback procedure documented and tested (not yet performed in this environment)
- [ ] SQLite backup prior to any migration confirmed

## 7. Deployment and Monitoring Readiness
- [x] Liveness/readiness/metrics probes configured in `server.ts`
- [x] Fail-closed production guards: `REQUIRE_PERSISTENT_JWT_KEYS`, `DEMO_LOGIN_IN_PROD`, `REQUIRE_VAULT_ENCRYPTION`
- [x] Observability: structured JSON request logging with correlation IDs, Prometheus `/metrics` behind `METRICS_TOKEN`
- [ ] OTEL/Sentry hooks not configured (pending external provider integration)
- [ ] CI pipeline configured (`.github/workflows/ci.yml` runs full suite on push)
- [ ] Dockerfiles documented (local daemon unavailable in this environment)

## 8. Operational Documentation
- [x] `IMPLEMENTATION_MASTER_PLAN.md` with 11 batches (R1-R11) execution record
- [x] `PHASE00-signoff-report.md` with T-01..T-12 and AC-01..AC-10
- [x] `RELEASE_READINESS.md` with execution 10 readiness evidence
- [x] `SECURITY_ASSESSMENT.md` with verified controls and remaining gaps
- [x] `TAX_RULE_GOVERNANCE.md` with certification matrix and governance lifecycle
- [ ] Stage-by-stage documentation not yet complete (Stage 0 only)

## 9. Outstanding Risks
| ID | Risk | Status | Mitigation |
| --- | --- | --- | --- |
| R-01 | PostgreSQL 16 RLS not verified live | Open | Document migration checks; re-verify on staging |
| R-02 | External OIDC/SSO credentials unavailable | Open | Document as known gap; defer SSO |
| R-03 | External AI provider credentials unavailable | Open | Document as known gap; AI disabled until configured |
| R-04 | Bank-feed provider credentials unavailable | Open | Document as known gap; statement-import only |
| R-05 | Browser visual QA incomplete | Open | Document partial coverage; schedule QA sprint |
| R-06 | Vault key mismanagement | Open | Enforce KMS-managed key; fail-close if omitted |
| R-07 | Post-release dependency vulns | Open | Regular npm audit; maintain allowlist |
| R-08 | Tenant isolation bypass | Open | Server-side RLS; audit trail verification |
| R-09 | Regulatory SME sign-off delay | Open | Document governance lifecycle; CERTIFIED_LAUNCH only |
| R-10 | SQLite to PostgreSQL migration risk | Open | Automated scripts tested on disposable instance |

## 10. Release Authorization

**Current Status**: NOT DEPLOYED (see RELEASE_READINESS.md §6)

**Required Authorizations**:
- [ ] Tax Director: 16-role RBAC matrix approval with named owner signature
- [ ] Security Lead: Branch protection configuration and sign-off
- [ ] Legal/Compliance: UAE/Saudi sign-off (obtained); remaining 4 GCC jurisdictions SME sign-off
- [ ] Platform Team: Notion/Outlook integration for governance registers
- [ ] Release Authorizer: Explicit G0 approval to unblock progression to Stage 1

**Authorized Approver**: — (pending G0 sign-off)

**Release Package**: Current working tree: `npm test` + `npm run build` artifacts (`dist/`) plus `server.ts` entrypoint. All code-level release gates pass. Deployment blocked pending explicit approval and external-infrastructure items.

---

*This checklist must remain synchronized with delivery/00-governance/ assumptions.md, risk-register.md, architecture-decisions.md, and product-backlog.md. Stage acceptance requires all nine artifacts per stage to be complete and verified.*