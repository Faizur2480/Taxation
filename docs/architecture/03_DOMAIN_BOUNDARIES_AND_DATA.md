# Domain Boundaries & Data Architecture
## GCC Business Tax & Compliance Intelligence Platform

---

### 1. Domain Boundary Map & Responsibilities

| Domain Name | Responsibilities | Core Entities | Inbound Events | Outbound Events |
|---|---|---|---|---|
| **Identity & Access (IAM)** | Authentication, SSO, MFA, JWT issuance, Tenant Context, Granular RBAC, Ethical Walls | `User`, `Role`, `Permission`, `TenantMembership`, `Session` | `auth.login_requested` | `user.authenticated`, `session.revoked` |
| **Organization & Entities** | Multi-jurisdiction entity structure, CR numbers, Tax Registration (TRN/TIN), Free Zone status | `Tenant`, `Organization`, `LegalEntity`, `Branch`, `TaxRegistration` | `entity.created`, `entity.updated` | `entity.verified`, `freezone.qualified` |
| **Transactions & Ledgers** | Cross-border and domestic financial transactions, line items, currency conversion, counterparties | `Transaction`, `LineItem`, `Counterparty`, `ExchangeRate` | `transaction.imported`, `transaction.created` | `transaction.ready_for_tax_check` |
| **Tax Rules Engine** | Versioned jurisdiction rule evaluation (VAT, WHT, CIT, Zakat, QFZP, PE), threshold tests | `RulePack`, `TaxRule`, `RuleVersion`, `TaxRateMatrix`, `ExemptionRule` | `tax.precheck_requested` | `tax.calculated`, `tax.rule_triggered` |
| **Tax Calculation & Filing** | Deterministic liability computation, tax returns (Dhareeba, EmaraTax, ZATCA, NBR), filings | `TaxCalculation`, `TaxLiability`, `TaxReturn`, `FilingSchedule` | `tax.calculated` | `tax_return.generated`, `filing.due_soon` |
| **Withholding Tax (WHT)** | Cross-border service, royalty, dividend, interest WHT matrix, double tax treaty (DTT) relief | `WHTAssessment`, `DTTTreaty`, `BeneficialOwnerDeclaration` | `transaction.cross_border` | `wht.deduction_required`, `wht.exempt` |
| **Value Added Tax (VAT)** | Standard (5%/10%/15%), Zero-rated, Exempt supplies, Reverse Charge Mechanism (RCM), input VAT recovery | `VATAssessment`, `VATReturn`, `RCMDeclaration`, `ApportionmentCalc` | `transaction.vat_applicable` | `vat.liability_finalized` |
| **Transfer Pricing & PE** | Related party transaction screening, arm's length range, master/local file, PE presence risk | `RelatedPartyDoc`, `PEAssessment`, `BenchmarkingStudy` | `transaction.related_party` | `pe.risk_detected`, `tp.disclosure_needed` |
| **Compliance & Risk Engine** | Real-time risk scoring, penalty exposure estimation, compliance calendar, deadline tracker | `RiskScore`, `RiskFlag`, `ComplianceItem`, `PenaltyExposure` | `tax.calculated`, `deadline.approaching` | `risk.high_severity_alert`, `task.created` |
| **Workflows & Approvals** | Multi-level approval chains (Preparer → Reviewer → Director → External Consultant) | `ApprovalWorkflow`, `ApprovalStep`, `ApprovalRequest`, `SignOff` | `transaction.needs_approval` | `workflow.approved`, `workflow.rejected` |
| **Documents & OCR** | PDF/Image upload, multi-page chunking, AI OCR extraction, ZATCA XML e-invoice parsing | `Document`, `DocumentChunk`, `ExtractedField`, `InvoiceArtifact` | `document.uploaded` | `document.ocr_completed`, `document.failed` |
| **Evidence Graph** | Directed acyclic graph connecting positions to calculations, transactions, contracts, and laws | `EvidenceNode`, `EvidenceEdge`, `AuditDossier`, `LineageSnapshot` | `tax.calculated`, `document.linked` | `lineage.verified`, `gap.detected` |
| **Digital Tax Twin** | Virtual simulation of corporate tax liability under future revenue/expense/treaty changes | `TaxTwinScenario`, `SimulationResult`, `WhatIfParameter` | `scenario.run_requested` | `scenario.simulation_completed` |
| **Regulatory Change Hub** | Tracking gazette publications, GTA/FTA/ZATCA/NBR circulars, rule version diffing | `RegulatoryUpdate`, `GazetteArticle`, `RuleDiff`, `ImpactAnalysis` | `gazette.scraped` | `rule_pack.update_available` |
| **Audit & Governance** | Immutable event ledger, user activity logs, compliance export packs | `AuditEvent`, `SystemSnapshot`, `ExportPack` | `* (all system actions)` | `audit.logged` |

---

### 2. Entity Relationship Model (Core Schema)

```
+-----------------------------------------------------------------------------------+
| TENANT HIERARCHY                                                                  |
| [Tenant] 1 --- * [Organization] 1 --- * [LegalEntity] 1 --- * [Branch]           |
|                                                |                                  |
|                                                + --- * [TaxRegistration (TRN/TIN)]|
+-----------------------------------------------------------------------------------+
                                                 |
                                                 | 1 --- *
+------------------------------------------------v----------------------------------+
| TRANSACTION & EVIDENCE LEDGER                                                     |
| [Transaction] 1 --- * [LineItem]                                                  |
|       |                                                                           |
|       + --- 1 [TaxCalculation] 1 --- * [TaxLiabilityBreakdown]                     |
|       |               |                                                           |
|       |               + --- * [TriggeredRuleRef (RuleID, Version, Jurisdiction)]  |
|       |                                                                           |
|       + --- * [EvidenceNode] 1 --- * [EvidenceEdge] --- * [EvidenceNode]          |
|       |              |                                                            |
|       |              + --- [Document / InvoiceArtifact / Contract / PaymentProof] |
|       |                                                                           |
|       + --- 1 [ApprovalWorkflow] 1 --- * [ApprovalStep]                           |
|       |                                                                           |
|       + --- 1 [RiskAssessment] 1 --- * [RiskFlag]                                 |
+-----------------------------------------------------------------------------------+
```

---

### 3. Data Storage Partitioning Strategy
1. **Primary OLTP (PostgreSQL):** Partitioned by `tenant_id` and indexed by `(tenant_id, legal_entity_id, created_at)`.
2. **Vector Store (pgvector):** `tax_legal_embeddings` table indexed with HNSW (Hierarchical Navigable Small World) cosine distance for ultra-fast RAG retrieval across legal gazettes and private tenant contracts.
3. **Cache & Queues (Redis):** Prefixed keys (`tenant:{id}:session:*`, `tenant:{id}:cache:*`, `bullmq:queue:*`).
4. **Binary Storage (S3):** Structured bucket path: `s3://gcc-tax-vault/{tenant_id}/{legal_entity_id}/{year}/{document_id}.pdf`.
