# GCC Business Tax & Compliance Intelligence Platform
## Architecture Specification: Master Architectural Blueprint (Segment 01)

### 1. Executive & Architecture Summary

The **GCC Business Tax & Compliance Intelligence Platform** is a multi-tenant, enterprise-grade tax advisory, compliance calculation, risk assessment, and decision intelligence SaaS platform. It serves cross-border multinational corporations, regional conglomerates, tax consultants, and financial institutions operating across the six Gulf Cooperation Council (GCC) member states:

1. **State of Qatar (QA)** — General Tax Authority (GTA), Dhareeba system, Corporate Income Tax (Law No. 24 of 2018), WHT (5%), Qatar Financial Centre (QFC) regime.
2. **United Arab Emirates (AE)** — Federal Tax Authority (FTA), Corporate Tax (Federal Decree-Law No. 47 of 2022 at 9%), Value Added Tax (Decree-Law No. 8 of 2017 at 5%), Qualifying Free Zone Person (QFZP) rules, EmaraTax integration.
3. **Kingdom of Saudi Arabia (SA)** — Zakat, Tax and Customs Authority (ZATCA), VAT (15%), Withholding Tax (5%-20%), Corporate Income Tax (20%), Zakat (2.5778% / 2.5%), FATOORA Phase 2 e-invoicing.
4. **Kingdom of Bahrain (BH)** — National Bureau for Revenue (NBR), Standard VAT (10%), Specific CIT on oil/gas/hydrocarbons, Economic Substance rules.
5. **Sultanate of Oman (OM)** — Tax Authority (OTA), Standard VAT (5%), Corporate Income Tax (15%), WHT regime.
6. **State of Kuwait (KW)** — Ministry of Finance (Tax Department), Foreign Corporate Income Tax (15% under Law No. 3 of 1955 as amended), National Labor Support Tax (NLST 2.5%), Zakat (1%), proposed Business Profits Tax (BPT).

---

### 2. Core Architectural Principles

#### Principle 1: Single Generic Core with Versioned Jurisdiction Rule Packs
Generic application logic (workflows, authentication, audit, documents, invoices, risk scoring frameworks, approvals) is 100% jurisdiction-neutral. Country-specific tax logic, rates, withholding matrices, treaty relief rules, and filing forms are isolated into declarative, versioned, immutable rule packs. Adding a 7th jurisdiction requires adding a new rule pack without changing core code.

#### Principle 2: Hard Separation Between Deterministic Calculations and AI Reasoning
- **Deterministic Rules Engine (TypeScript/Pure Functions):** Calculates exact tax liabilities, VAT amounts, WHT withholdings, penalties, deductible limits, and threshold tests. Output is 100% reproducible and mathematically verifiable.
- **AI Orchestration Layer (Python/FastAPI + Gemini):** Performs document extraction, classification, semantic search over tax laws/gazettes, tax position summarization, and interactive explanations.
- **Strict Boundary:** The LLM is **NEVER** the source of truth for numeric tax calculations. All AI answers cite deterministic calculations and official legal sources.

#### Principle 3: Evidence-First Lineage (The Evidence Graph)
No tax position or deduction exists without an unbroken cryptographic and logical audit trail:
`Tax Position → Deterministic Calculation → Business Transaction → Source Invoice → Contract / Agreement → Proof of Payment / Bank Confirmation → Specific Tax Rule (ID + Version) → Official Gazette / Legal Article`.

#### Principle 4: Deep Multi-Tenant Data Isolation
Every data row is strictly scoped to `tenant_id`, with optional hierarchical filtering across `organization_id`, `legal_entity_id`, and `branch_id`. Tenant boundaries are verified at the API gateway, application service layer, and PostgreSQL Row-Level Security (RLS) / query filters.

---

### 3. High-Level Architectural Diagrams & Layers

```
+---------------------------------------------------------------------------------------------------------+
|                                           EXPERIENCE LAYER                                              |
|  +--------------------+  +--------------------+  +----------------------+  +-------------------------+  |
|  | Web Enterprise App |  | Mobile App (React  |  | Consultant Portal    |  | Admin & Governance      |  |
|  | (Next.js / React)  |  | Native / Expo)     |  | (Multi-Client View)  |  | (Rule Pack Studio)      |  |
|  +--------------------+  +--------------------+  +----------------------+  +-------------------------+  |
+----------------------------------------------------+----------------------------------------------------+
                                                     | HTTPS / WSS / REST / OpenAPI / JWT
+----------------------------------------------------v----------------------------------------------------+
|                                    API & APPLICATION GATEWAY LAYER                                      |
|  +---------------------------------------------------------------------------------------------------+  |
|  | Rate Limiting | Tenant Isolation Interceptor | Auth & RBAC Guard | Validation Pipes | OpenTelemetry  |  |
|  +---------------------------------------------------------------------------------------------------+  |
|  | Prefix: /api/v1 (REST + OpenAPI Specification + Webhook Dispatcher)                               |  |
+----------------------------------------------------+----------------------------------------------------+
                                                     |
+----------------------------------------------------v----------------------------------------------------+
|                                      MODULAR MONOLITH CORE (NestJS)                                     |
|  +---------------------------------------------------------------------------------------------------+  |
|  | Identity & Access | Multi-Tenant Org / Entities | Transactions & Ledgers | Tax Filing & Pre-Check |  |
|  | Document & OCR    | Invoicing Intelligence      | Workflows & Approvals  | Risk Assessment Engine |  |
|  | Digital Tax Twin  | Evidence Lineage Graph      | Regulatory Change Hub  | Scenarios & Simulation |  |
|  +---------------------------------------------------------------------------------------------------+  |
+--------------------------+-----------------------------------+------------------------------------------+
                           |                                   |
+--------------------------v------------+     +----------------v------------------------------------------+
|      DETERMINISTIC RULES ENGINE       |     |          AI ORCHESTRATION LAYER (FastAPI / Gemini)        |
|  - QA GTA Rule Pack (CIT / WHT)       |     |  - Intent & Question Classifier                           |
|  - AE FTA Rule Pack (CIT 9% / VAT 5%) |     |  - RAG Semantic Search (Hybrid Sparse + Dense pgvector)   |
|  - SA ZATCA Rule Pack (VAT / Zakat)   |     |  - Document Extraction & Entity Extraction Pipeline       |
|  - BH, OM, KW Versioned Rule Packs    |     |  - Strict Citation & Hallucination Guardrail Filter       |
|  - Permanent Establishment (PE) Tests |     |  - AI Decision Categorizer (Fact/Rule/Calc/Opinion)       |
+--------------------------+------------+     +----------------+------------------------------------------+
                           |                                   |
+--------------------------v-----------------------------------v------------------------------------------+
|                                              DATA LAYER                                                 |
|  +--------------------------+  +--------------------------+  +---------------------------------------+  |
|  | PostgreSQL (OLTP)        |  | pgvector (Semantic RAG)  |  | Redis (Cache, Sessions, Rate Limits)  |  |
|  | Encrypted at rest (AES)  |  | Legal Gazettes & Rulings |  | BullMQ Asynchronous Processing Queue  |  |
|  +--------------------------+  +--------------------------+  +---------------------------------------+  |
|  | OpenSearch (Full Text)   |  | S3-Compatible Object Store (Invoices, Evidence Artifacts, PDF Export) |  |
+---------------------------------------------------------------------------------------------------------+
```

---

### 4. Asynchronous Processing Model (BullMQ + Redis)
Long-running workloads are decoupled from the synchronous HTTP request-response cycle:
- `ocr.extract`: Processing multi-page PDF invoices, trade licenses, contracts.
- `tax.precheck.batch`: Batch transaction screening against jurisdiction rule packs.
- `ai.rag.embed`: Ingesting gazettes, rulings, and court precedents into pgvector.
- `report.generate`: Generating audit-ready PDF/Excel tax packs.
- `regulatory.monitor`: Scraping and validating tax authority circulars.
- `evidence.graph.index`: Recomputing risk graphs and lineage links.

All background jobs are:
1. **Idempotent:** Deduplicated by tenant and payload hash.
2. **Tenant-Aware:** Guaranteed execution in target tenant context.
3. **Observable:** Instrumented with trace IDs matching the originating HTTP request.
4. **Retryable:** Configured with exponential backoff and Dead Letter Queue (DLQ).
