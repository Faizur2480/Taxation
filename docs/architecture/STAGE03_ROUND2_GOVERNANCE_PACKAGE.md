# Stage 03 Round 2 — Governance Closure & Product Owner Approval Package

**Date:** `2026-12-25`  
**Status:** `TECHNICAL_VERIFIED — AWAITING_PRODUCT_OWNER_APPROVAL`  
**Machine-Readable Source of Truth:**
- [stage02-requirements.ts](file:///d:/AZR/Products/POC/Proto/Taxation/packages/domain-contracts/src/stage02-requirements.ts)
- [stage03-governance.ts](file:///d:/AZR/Products/POC/Proto/Taxation/packages/domain-contracts/src/stage03-governance.ts)
- [index.ts](file:///d:/AZR/Products/POC/Proto/Taxation/packages/domain-contracts/src/index.ts)

---

## 1. Phase 1 — ADR Registry (B9)

All 10 ADRs are version-controlled in `STAGE03_ADR_REGISTRY` (`packages/domain-contracts/src/stage03-governance.ts`) with all 12 mandatory fields:

| ADR ID | Decision Title | Technical Status | Affected Domains | Contracts | PO Approval |
|---|---|---|---|---|---|
| `ADR-001` | Modular Monolith with Strict Domain Boundaries | `ACCEPTED_TECHNICAL` | `identity`, `tenancy`, `billing`, `tax`, `workflow`, `audit` | `CON-006` | `PENDING` |
| `ADR-002` | Deterministic Versioned Tax Rule Packs Independent of AI | `ACCEPTED_TECHNICAL` | `tax`, `billing`, `advisory` | `CON-001` | `PENDING` |
| `ADR-003` | Multi-Tenant Hierarchical Isolation & PG16 RLS Remediation | `ACCEPTED_TECHNICAL` | `tenancy`, `client`, `billing`, `documents`, `audit` | `CON-006` | `PENDING` |
| `ADR-004` | RS256 Asymmetric JWT Identity & Refresh Family Rotation | `ACCEPTED_TECHNICAL` | `identity`, `tenancy` | `CON-005` | `PENDING` |
| `ADR-005` | 16-Role Authoritative RBAC with Read-Only Hard Guard & SoD | `ACCEPTED_TECHNICAL` | `identity`, `workflow`, `tax`, `billing` | `CON-002`, `CON-006` | `PENDING` |
| `ADR-006` | Centralized Entitlement Service (`AR-5`) | `ACCEPTED_TECHNICAL` | `entitlements`, `identity`, `billing` | `CON-002` | `PENDING` |
| `ADR-007` | Sandboxed Plugin Architecture with Zero Direct DB Access (`AR-3`) | `ACCEPTED_TECHNICAL` | `plugins`, `tenancy` | `CON-003` | `PENDING` |
| `ADR-008` | Standardized Domain Event Envelope & DLQ Policy | `ACCEPTED_TECHNICAL` | `notifications`, `workflow`, `documents` | `CON-004` | `PENDING` |
| `ADR-009` | Cryptographic Hash-Chained Immutable Audit Trail (`AR-7`) | `ACCEPTED_TECHNICAL` | `audit`, `tenancy`, `billing`, `tax` | `CON-005` | `PENDING` |
| `ADR-010` | Isolated AI Service Boundary, Prompt Firewall & Human-in-the-Loop | `ACCEPTED_TECHNICAL` | `advisory`, `tax`, `audit` | `CON-001`, `CON-005` | `PENDING` |

---

## 2. Phase 2 — Current vs. Target Architecture & Gap Analysis (B10)

```
React / Vite Frontend (src/*)
        |  (AR-2: zero imports from src/* inside domain packages/API)
API Gateway / Express API (apps/api/src/modules/e2e/*)
        |  (AR-4: requireE2EAuth + requirePerm; AR-5: EntitlementService)
--------------------------------------------------------------------
| Client   | Tax      | Advisory | Billing | Workflow | Documents  |
| Plugins (AR-3 sandbox) | Reporting | Notifications (idempotent)  |
--------------------------------------------------------------------
        |  (AR-1: zero circular dependencies; AR-7: appendAudit)
Shared Platform Services (Identity, Tenancy, Audit, Entitlements)
        |
SQLite WAL (Active Local) / PostgreSQL 16 + FORCE RLS (Staging Blocked)
```

| Area | Classification | Current State | Target State | Gap & Dependency |
|---|---|---|---|---|
| Identity & Auth | `EXISTS` | RS256 JWT, scrypt, TOTP MFA, 16-role RBAC | External Enterprise OIDC SSO | Live OIDC IdP credentials unset (`AUTH_ISSUER_URL`, `OIDC_JWKS_URI`) |
| Tenancy & PG16 RLS | `PARTIALLY_IMPLEMENTED` | SQLite tenant isolation verified; `006`/`007` RLS SQL authored | Live PG16 + `FORCE RLS` verified | No live PG16 instance or Docker daemon (`DATABASE_URL`) |
| Central Entitlements | `EXISTS` | `EntitlementService` enforces `AR-5` | Automated commercial billing webhooks | PO commercial pricing/dunning/proration approval (`B6`) |
| Plugin Ecosystem | `PARTIALLY_IMPLEMENTED` | `PluginSandboxExecutor` enforces `AR-3` | Full 3rd-party marketplace & rev share | Marketplace billing & 3rd-party publishing (`P2`) |
| GCC Tax Engine | `REQUIRES_VALIDATION` | Deterministic 6-GCC rule packs & golden specs | Legally certified packs + live e-filing | `AE`/`SA` final approval; `QA`/`BH`/`OM`/`KW` SME signoff; gov certs |
| AI Integration | `PARTIALLY_IMPLEMENTED` | `GeminiIntelligenceService` + firewall + human gate | Live Gemini + FastAPI RAG service | `GEMINI_API_KEY` unset (fails closed) |
| Billing & Bank Feeds | `PARTIALLY_IMPLEMENTED` | Balanced GL journals, AP/AR, reversals, period lock | Live bank feeds + PO-approved AP COA | Bank sandbox creds + `PO-03` |
| Audit & Evidence | `EXISTS` | Per-tenant SHA-256 hash chain + DELETE trigger | PG16 immutable audit partitions | PG16 staging verification |

---

## 3. Phase 3 — AI Integration Boundary (B7)
Defined in `STAGE03_AI_INTEGRATION_BOUNDARY`:
- **Gateway:** `apps/api/src/services/GeminiIntelligenceService.ts` + Python FastAPI boundary `apps/ai-service/main.py`
- **Auth & Tenant Isolation:** `requireE2EAuth` + `tenantId` scoping on all AI & RAG endpoints
- **Prompt Firewall:** Blocks injection payloads (`400`, verified in `verify-g3-g7.ts`)
- **Human-in-the-Loop:** `requiresHumanConfirmation: true`; AI cannot post GL journals or file tax returns
- **Audit & Fallback:** Logged to `e2e_ai_operation_logs` (`audit.read` gated); deterministic engine remains 100% operational if `GEMINI_API_KEY` is unset

---

## 4. Phase 4 — Six Shared Contracts Register (B12)

| Contract ID | Name | Version | Source File | Owner | A1 Technical Review | PO Approval |
|---|---|---|---|---|---|---|
| `CON-001` | `IJurisdictionRulePack & ITaxEngineService` | `1.0.0` | `packages/domain-contracts/src/index.ts` | A8 | `APPROVED_TECHNICAL` | `PENDING` |
| `CON-002` | `IEntitlementService` | `1.0.0` | `packages/domain-contracts/src/index.ts` | A12 | `APPROVED_TECHNICAL` | `PENDING` |
| `CON-003` | `IPluginSandboxContract` | `1.0.0` | `packages/domain-contracts/src/index.ts` | A10 | `APPROVED_TECHNICAL` | `PENDING` |
| `CON-004` | `IDomainEventEnvelope & IEventBusContract` | `1.0.0` | `packages/domain-contracts/src/index.ts` | A6 | `APPROVED_TECHNICAL` | `PENDING` |
| `CON-005` | `IAuditEvidenceRecord` | `1.0.0` | `packages/domain-contracts/src/index.ts` | A9 | `APPROVED_TECHNICAL` | `PENDING` |
| `CON-006` | `DOMAIN_OWNERSHIP_REGISTRY` | `1.0.0` | `packages/domain-contracts/src/index.ts` | A3 | `APPROVED_TECHNICAL` | `PENDING` |

---

## 5. Phase 5 — Consolidated Product Owner Approval Package (B1, B6, B8, B11, B12)

- **Product Owner:** `[PENDING ASSIGNMENT]`
- **Stage 02 MVP Scope Decision (`B1`):** `[ ] APPROVED` | `[ ] APPROVED WITH CONDITIONS` | `[ ] REJECTED` — **Current Status: `PENDING`**
- **Commercial Pricing, Metering, Dunning & Proration (`B6`):** **Current Status: `PENDING`**
- **NFR/SLO Operational Commitments (`B8`):** **Current Status: `PENDING`**
- **Stage 03 Architecture & Six Contracts (`B11`, `B12`):** **Current Status: `PENDING`**
