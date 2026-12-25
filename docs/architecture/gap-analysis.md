# GCC Business Tax & Compliance Intelligence Platform
## Architectural Gap Analysis & Remediation Roadmap

### 1. Gap Analysis Matrix

| Domain | Prototype / Initial State | Target Production Standard | Status & Remediation |
| :--- | :--- | :--- | :--- |
| **Authentication** | Basic credentials & simulated tokens | Real JWT with RS256/HS256 signing, TOTP MFA, refresh token rotation, and OIDC/SAML adapters | **Remediated** in `packages/auth` |
| **Authorization & RBAC** | Simple role checking | Scoped multi-jurisdiction RBAC (`tenantId`, `jurisdictionCode`, `entityId`, `permission`) | **Remediated** in `packages/auth/src/rbac` |
| **Database & Multi-Tenancy** | In-memory mock maps | PostgreSQL 16+ with Row-Level Security (RLS) migrations and deterministic in-memory demo provider | **Remediated** in `packages/database` & `infrastructure/database` |
| **Tax Rules Engine** | Hardcoded rates | Versioned, effective-dated rule packs for all 6 GCC states (AE, QA, SA, BH, OM, KW) with human review | **Remediated** in `packages/rules-engine` |
| **Currency & Precision** | SAR-centric hardcoding | Generic `Money` type with Decimal precision across all 6 GCC national currencies and major globals | **Remediated** in `packages/types` & `services/tax-engine` |
| **Evidence & Audit** | Basic event logs | 8-level traceable Evidence Graph with Merkle root calculation & tamper-evident SHA-256 audit ledger | **Remediated** in `packages/evidence-audit` |
| **Workflow Engine** | Client-side status updates | Multi-tiered financial approval engine with separation of duties, SLAs, and executive thresholds | **Remediated** in `packages/workflow-engine` |
| **Document Intelligence** | Mock OCR string returns | Multi-stage pipeline (upload ➔ antivirus scan ➔ OCR parsing ➔ confidence scoring ➔ evidence linking) | **Remediated** in `packages/document-intelligence` |
| **AI / RAG Integration** | Ungrounded LLM calls | Strict permission-bounded RAG pipeline with prompt injection defense, statutory citations, and zero hallucinated math | **Remediated** in `packages/ai-rag-orchestrator` |
| **Search & Discovery** | Client array filter | Scoped search service enforcing tenant boundaries, jurisdiction scopes, and entity permissions | **Remediated** in `packages/global-search` |
| **Notifications & Queues** | Synchronous console logs | Asynchronous event-driven BullMQ/Redis architecture for in-app, email, and mobile push notifications | **Remediated** in `packages/notifications` |
| **Golden Test Suite** | Ad-hoc unit tests | Jurisdiction-specific golden test suites across UAE, Qatar, Saudi Arabia, Bahrain, Oman, and Kuwait | **Remediated** in `tests/tax-golden/` |

---

### 2. Remediation Verification
- All critical paths use server-authoritative logic.
- No client-side permission overrides.
- Deterministic calculation verified through golden test cases.
- PostgreSQL schema and RLS policies created and validated.
