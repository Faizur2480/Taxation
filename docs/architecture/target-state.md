# GCC Business Tax & Compliance Intelligence Platform
## Target-State Architecture Specification

### 1. Vision & Architectural Principles
The target state delivers an enterprise SaaS platform operating on:
1. **ONE Platform**: Generic tax framework parameterised by jurisdiction-specific versioned rule packs.
2. **ONE Domain Model**: Unified types, APIs, authorization, workflow, evidence, and audit models across Demo, UAT, and Production.
3. **Server-Authoritative Security**: All authorization, tenant boundaries, and jurisdiction scopes enforced server-side.
4. **Deterministic Calculation & AI Decoupling**: Tax computations are computed by deterministic rules engines; AI provides semantic retrieval, explanations, and assistive document classification.
5. **Universal Multi-Currency & Precision**: Standard `Money { amount: Decimal, currency: CurrencyCode }` representation with non-floating point financial precision.

---

### 2. Multi-Tenant Infrastructure Topology
```text
                  ┌────────────────────────────────────────┐
                  │          Cloud Load Balancer           │
                  │       (WAF, DDoS, SSL/TLS Term)        │
                  └───────────────────┬────────────────────┘
                                      │
                 ┌────────────────────┴────────────────────┐
                 │                                         │
        ┌────────▼────────┐                       ┌────────▼────────┐
        │ Next.js Web App │                       │ Mobile Client   │
        │ (React, Tailwind│                       │ (React Native/  │
        │  shadcn/ui)     │                       │  Expo)          │
        └────────┬────────┘                       └────────┬────────┘
                 │                                         │
                 └────────────────────┬────────────────────┘
                                      │
                        ┌─────────────▼─────────────┐
                        │   API Gateway (Express /  │
                        │   NestJS Enterprise API)  │
                        └─────────────┬─────────────┘
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          │                           │                           │
┌─────────▼─────────┐       ┌─────────▼─────────┐       ┌─────────▼─────────┐
│ Database Cluster  │       │ Redis & BullMQ    │       │ S3-Compatible     │
│ PostgreSQL 16+    │       │ Background Queue  │       │ Object Storage    │
│ (Row Level Sec.)  │       │ & Cache Layer     │       │ (Encrypted Docs)  │
└───────────────────┘       └───────────────────┘       └───────────────────┘
```

---

### 3. Server-Authoritative Multi-Tenancy & Scoped RBAC
- **Tenant Context**: Bound from validated JWT claims and authenticated user session.
- **Jurisdiction & Entity Scoping**: Each role assignment is scoped by `tenantId`, `jurisdictionCode` (AE, QA, SA, BH, OM, KW, or ALL), and `entityId` (`*` for all or specific legal entities).
- **PostgreSQL RLS**: Policies enforce `tenant_id = current_setting('app.current_tenant_id')` on all multi-tenant tables.

---

### 4. Deterministic Tax Engine & Rule Governance
- **Rule Lifecycle**: `DRAFT` ➔ `UNDER_REVIEW` ➔ `APPROVED` ➔ `PUBLISHED` ➔ `SUPERSEDED` ➔ `RETIRED`.
- **Effective Dating**: Rules are matched based on the transaction date, ensuring historical calculations remain deterministic and reproducible.
- **Evidence Graph**: Every calculation traces to its originating transaction, contract, invoice, payment, tax rule version, and official statutory gazette source.
- **Tamper-Evident Ledger**: Cryptographically hashed audit log with SHA-256 chain links.

---

### 5. Multi-Currency Engine
- **Supported Currencies**: AED, QAR, SAR, BHD, OMR, KWD, USD, EUR, GBP.
- **Distinction**:
  - `transactionCurrency`: Invoiced currency.
  - `functionalCurrency`: Legal entity accounting currency.
  - `reportingCurrency`: Group consolidation currency.
  - `taxJurisdiction`: Country tax authority.
