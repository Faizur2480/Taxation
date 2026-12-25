# Architecture Decision Records (ADRs)
## GCC Business Tax & Compliance Intelligence Platform

---

### ADR-001: Modular Monolith Architecture over Microservices
- **Status:** APPROVED
- **Context:** The system needs domain clarity across multi-jurisdiction tax calculations, risk modeling, document OCR, evidence graph lineage, and AI orchestration. However, premature microservice splitting introduces distributed transaction overhead, network latency, difficult schema synchronization, and complex tenant propagation.
- **Decision:** Build the backend as a single Modular Monolith in NestJS with strict hexagonal/clean architecture boundaries (Controllers → Application Services → Domain Entities/Rules → Repositories/Adapters). Use async message queues (BullMQ + Redis) for decoupling heavy background tasks.
- **Consequences:** High development velocity, ACID transactions across ledger & evidence writes, zero distributed tracing friction, simplified CI/CD, while retaining clean seams for extracting standalone services (e.g. AI engine or tax calc microservice) in future scale phases.

---

### ADR-002: Deterministic TypeScript Rule Packs Independent of AI/LLM
- **Status:** APPROVED
- **Context:** Tax authorities (ZATCA, FTA, GTA, NBR, OTA, MoF Kuwait) mandate 100% mathematical accuracy, legal repeatability, and compliance certainty. Generative LLMs are probabilistic and susceptible to hallucinations and non-deterministic variations.
- **Decision:** Implement all tax calculation logic (VAT rates, WHT deduction matrix, CIT taxable profit adjustments, QFZP free-zone revenue tests, Zakat base calculations) as pure, deterministic TypeScript functions organized in versioned jurisdiction rule packs (`@gcc-tax/rules-qa`, `@gcc-tax/rules-ae`, `@gcc-tax/rules-sa`, etc.).
- **Consequences:** Calculations are 100% auditable, reproducible, unit-testable against official gazetted test vectors, and legally defensible. AI models only consume calculation results and synthesize human-readable advisory commentary with mandatory citations.

---

### ADR-003: Multi-Tenant Hierarchical Isolation Model
- **Status:** APPROVED
- **Context:** Enterprise conglomerates and multinational tax advisory firms operate across multiple entities, branches, and countries with strict data isolation, privacy regulations (e.g. Saudi PDPL, UAE Data Protection Law, Qatar PDPPL), and ethical wall requirements.
- **Decision:** Implement a 5-tier multi-tenant hierarchy:
  `Tenant (Client or Advisory Firm) → Organization → Legal Entity (Country specific CR/Commercial Register) → Branch / Tax Registration (TRN/TIN) → User (with Granular RBAC)`.
  Enforce tenant scoping via JWT tenant claims, NestJS Interceptors, and database-level query isolation filters.
- **Consequences:** Absolute isolation between competitor clients of an advisory firm, while allowing group consolidated reporting across multinational entities for a single parent tenant.

---

### ADR-004: Evidence Graph with Cryptographic Hash Lineage
- **Status:** APPROVED
- **Context:** In tax audits, the burden of proof rests on the taxpayer. Tax positions require complete traceability to underlying invoices, contracts, bank statements, and specific tax law articles.
- **Decision:** Implement an Evidence Lineage Graph data structure where every Tax Position node is linked via directed edges to Calculation Nodes, Transaction Nodes, Invoice Artifacts, Contract Nodes, Payment Confirmations, and Official Gazette Article Citations with SHA-256 document hashing.
- **Consequences:** Tax positions can generate an instantaneous "Audit-Ready Defense Dossier" in PDF/JSON format with zero manual document hunting.

---

### ADR-005: AI Layer Decoupling via Python / FastAPI Microservice
- **Status:** APPROVED
- **Context:** AI and RAG workflows require specialized Python data science libraries, vector chunking, tokenizers, embedding models, and asynchronous streaming.
- **Decision:** Implement the AI orchestration engine as a lightweight FastAPI service communicating with the NestJS core via internal REST/mTLS and BullMQ task queues. Use Google Gemini models via `@google/genai` with strict grounding filters, question classifiers, and citation verification guardrails.
- **Consequences:** Python AI ecosystem leverage without polluting the core TypeScript transaction/rules codebase.

---

### ADR-006: Asynchronous Processing via BullMQ and Redis
- **Status:** APPROVED
- **Context:** PDF OCR, ZATCA e-invoice XML parsing, batch transaction risk scoring, and RAG document vectorization cannot block user-facing HTTP request threads.
- **Decision:** Use BullMQ on Redis for all background tasks with deterministic job IDs for idempotency, automatic exponential backoff retry policies, tenant-context propagation in job headers, and a centralized Dead Letter Queue (DLQ).
- **Consequences:** Resilient sub-second API response times; fault-tolerant long-running document and batch analytics pipelines.

---

### ADR-007: Single Common Core with Versioned Jurisdiction Rule Packs
- **Status:** APPROVED
- **Context:** Hard-coding country if/else branches (`if (country === 'SA') ... else if (country === 'AE') ...`) in transaction services leads to code rot and regression risks.
- **Decision:** Define a standard `JurisdictionRulePack` interface with lifecycle hooks (`validateTransaction`, `calculateVAT`, `calculateWHT`, `evaluateCorporateTax`, `checkZakatApplicability`, `getFilingSchedule`, `getRequiredEvidence`). Each country registers a versioned rule pack (`SA_ZATCA_v2026.1`, `AE_FTA_v2026.2`, `QA_GTA_v2026.1`, etc.).
- **Consequences:** Generic platform core remains pristine; adding or updating tax laws is a modular configuration/rule-pack deployment.

---

### ADR-008: Dual-Channel Web and Mobile Architecture on Shared API
- **Status:** APPROVED
- **Context:** Executives and finance managers need on-the-go approvals, risk alerts, and mobile document capture (camera scanning of receipts/contracts), while tax specialists require deep desktop analytics.
- **Decision:** React/Next.js for Enterprise Web and React Native/Expo for iOS/Android, both consuming the identical `/api/v1` REST & OpenAPI backend with shared TypeScript DTO types.
- **Consequences:** Single source of backend truth, consistent validation rules, zero disparity between mobile and desktop compliance workflows.

---

### ADR-009: Strict AI Decision Category Tagging
- **Status:** APPROVED
- **Context:** Users must never confuse probabilistic AI advice with hard law or deterministic calculation.
- **Decision:** Every AI output payload must explicitly partition statements into:
  1. `[FACT]` - Explicit data found in uploaded customer documents.
  2. `[RULE]` - Formally enacted tax legislation or official authority circular.
  3. `[CALCULATION]` - Deterministically computed numeric output from rule engine.
  4. `[ASSUMPTION]` - Inferred or missing parameter identified by system.
  5. `[AI_INTERPRETATION]` - Synthesized guidance based on matching precedents.
  6. `[PROFESSIONAL_OPINION]` - Recommendation requiring licensed human sign-off.
- **Consequences:** Full regulatory and professional liability compliance.

---

### ADR-010: PostgreSQL + pgvector as Primary Unified Datastore
- **Status:** APPROVED
- **Context:** Storing relational entity data, transaction ledgers, audit trails, and vector embeddings in separate database engines introduces distributed state divergence.
- **Decision:** Use PostgreSQL as the single relational system of record, with the `pgvector` extension for semantic search over official GCC tax gazettes, ministerial decisions, and client documents. Use OpenSearch for BM25 keyword search, and S3-compatible storage for raw binary files.
- **Consequences:** High consistency, single backup/disaster recovery mechanism, transactional guarantees across business entities and vector index references.

---

### ADR-011: Strict 4-Tier RBAC & Ethical Walls for Advisory Firms
- **Status:** APPROVED
- **Context:** Tax advisory firms handle competing corporate clients. Unintended cross-client data leakage is an existential legal risk.
- **Decision:** Implement role-based access control with 4 primary personas:
  1. `Platform SuperAdmin` (Governance, Rule Pack Deployment, System Metrics)
  2. `Consultant / Tax Advisor` (Multi-Client Portfolio, Advisory Workflows, Review & Sign-off)
  3. `Client Finance Director / Manager` (Entity Admin, Approval Authority, Risk Dashboard)
  4. `Client Staff / Accountant` (Transaction Entry, Evidence Upload, Pre-check Trigger)
  Enforce explicit client-assignment ethical walls for consultant users.
- **Consequences:** Comprehensive compliance with professional confidentiality standards and data protection laws.

---

### ADR-012: Comprehensive Audit Trail and Immutability
- **Status:** APPROVED
- **Context:** Tax audits can occur 5 to 10 years after transactions. Evidence must not be modifiable or unrecorded.
- **Decision:** Implement append-only audit event logs with user ID, tenant ID, entity ID, action type, before/after diff snapshot, timestamp (UTC ISO-8601), and IP hash. No transaction or calculation result can be hard deleted; status transitions are versioned.
- **Consequences:** 100% audit-proof historical record for GTA, FTA, ZATCA, NBR, OTA, and MoF compliance reviews.
