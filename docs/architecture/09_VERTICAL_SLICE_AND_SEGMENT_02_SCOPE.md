# First Vertical Slice & Segment 02 Implementation Scope
## GCC Business Tax & Compliance Intelligence Platform

---

### 1. The First Vertical Slice Specification

The architecture is specifically engineered to execute the following end-to-end vertical slice across both Web and Mobile interfaces on a single shared API:

```
WEB EXPERIENCE                                              MOBILE EXPERIENCE
[1. Login / SSO]                                           [1. Mobile Biometric Login]
       ↓                                                          ↓
[2. GCC Multi-Entity Dashboard]                            [2. Mobile Home & Alerts Feed]
       ↓                                                          ↓
[3. Create Transaction Form]                               [3. Mobile Quick Transaction Entry / Scan]
       ↓                                                          ↓
[4. Trigger Deterministic Tax Pre-Check]                   [4. Real-Time Tax Pre-Check API]
   (Evaluates QA/AE/SA/BH/OM/KW Rule Packs)                   (Same NestJS Deterministic Engine)
       ↓                                                          ↓
[5. Risk Assessment Engine Output]                         [5. Risk Gauge & Instant Push Notification]
   (Penalty exposure, PE risk, missing evidence alerts)
       ↓                                                          ↓
[6. Upload Evidence Artifact]                              [6. Mobile Camera / Photo Evidence Upload]
   (Invoice PDF, Contract, Payment Slip)                      (Linked to Evidence Lineage Node)
       ↓                                                          ↓
[7. Approval Workflow Submission]                          [7. Mobile One-Tap Approval / Reject]
   (Preparer → Reviewer → Consultant)
       ↓                                                          ↓
[8. Cryptographic Audit Trail Generation]                  [8. Shared Audit Trail Verification]
   (Immutable SHA-256 evidence node linked to official law)
```

---

### 2. Segment 02 Implementation Scope (Target Deliverables)

In **Segment 02 (Core Data Models, Rule Packs & Deterministic Engine)**, the platform will implement:

1. **Jurisdiction Rule Packs for all 6 GCC States:**
   - **Qatar (QA):** GTA Corporate Tax (10%), WHT (5% royalties/technical services), Dhareeba form logic.
   - **UAE (AE):** FTA Corporate Tax (0% up to 375k AED, 9% above), QFZP Qualifying Income Test, VAT 5%, Reverse Charge.
   - **Saudi Arabia (SA):** ZATCA VAT 15%, WHT Matrix (5% - 20%), Zakat (2.5778% hijri / 2.5% gregorian), Corporate Tax (20%).
   - **Bahrain (BH):** NBR VAT 10%, Hydrocarbon CIT, Economic substance filings.
   - **Oman (OM):** OTA CIT 15%, VAT 5%, Cross-border WHT withholding.
   - **Kuwait (KW):** Foreign Corporate Tax 15%, NLST 2.5%, Zakat 1%.

2. **Core Domain Entity Schemas & Type System:**
   - TypeScript DTOs and database models for Tenants, Legal Entities, Transactions, RulePacks, TaxCalculations, RiskFlags, and EvidenceNodes.

3. **Deterministic Rules Evaluation Engine:**
   - Pure functional execution pipeline with 100% test coverage against gazetted tax vectors.

4. **Evidence Lineage Graph Data Structure:**
   - In-memory and relational DAG node linking with SHA-256 hash validation and missing-evidence detector.

5. **Multi-Role RBAC & Multi-Tenant Interceptors:**
   - Tenant isolation middleware and authorization guards.

6. **Interactive Vertical Slice Prototype & API Contract:**
   - Working simulation of the Web & Mobile vertical slice in the interactive console.
