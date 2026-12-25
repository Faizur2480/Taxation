# PostgreSQL Database Schema & Multi-Tenancy Architecture
## GCC Business Tax & Compliance Intelligence Platform (Segment 03)

---

### 1. Entity Relationship Diagram (ERD)

```
+---------------------------------------------------------------------------------------------------------+
|                                          MULTI-TENANCY HIERARCHY                                        |
|                                                                                                         |
|  [tenants]                                                                                              |
|  • id (UUID PK)                                                                                         |
|  • tenant_code (VARCHAR UQ)                                                                             |
|  • tenant_name (VARCHAR)                                                                                |
|  • tenant_type ('ENTERPRISE_CLIENT', 'ADVISORY_FIRM', 'DEMO')                                           |
|  • data_residency_region ('me-central-1')                                                               |
|         │                                                                                               |
|         ├─── 1 : 1 ─── [tenant_retention_policies] (financial_data_retention_years: 10)                 |
|         │                                                                                               |
|         ├─── 1 : * ─── [companies]                                                                      |
|         │              • id (UUID PK), tenant_id (FK)                                                   |
|         │              • company_code, name_en, name_ar, base_currency                                  |
|         │                     │                                                                         |
|         │                     ├─── 1 : * ─── [legal_entities]                                           |
|         │                     │              • id (UUID PK), tenant_id (FK), company_id (FK)            |
|         │                     │              • country_code (FK: 'QA', 'AE', 'SA', 'BH', 'OM', 'KW')    |
|         │                     │              • legal_name_en, commercial_registration_number            |
|         │                     │              • is_free_zone_entity, is_qualifying_free_zone_person      |
|         │                     │              • saudi_shareholding_pct, foreign_shareholding_pct         |
|         │                     │                     │                                                   |
|         │                     │                     ├─── 1 : * ─── [branches]                           |
|         │                     │                     │              • id (UUID PK), branch_code          |
|         │                     │                     │                                                   |
|         │                     │                     ├─── 1 : * ─── [tax_registrations]                  |
|         │                     │                     │              • tax_type (CIT/VAT/WHT), tax_number |
|         │                     │                     │                                                   |
|         │                     │                     └─── 1 : * ─── [tax_periods]                        |
|         │                     │                                    • period_code, filing_deadline       |
|         │                     │                                                                         |
|         │                     └─── 1 : * ─── [counterparties] (Vendors, Customers, Related Parties)     |
|         │                                                                                               |
|         └─── 1 : * ─── [tenant_users] ─── * : 1 ─── [users] ─── * : 1 ─── [roles] ─── * : * ─── [perms]|
+---------------------------------------------------------------------------------------------------------+
                                                       │
                                                       │ (tenant_id, company_id, legal_entity_id)
+------------------------------------------------------v--------------------------------------------------+
|                                        TRANSACTION & EVIDENCE LEDGER                                    |
|                                                                                                         |
|  [transactions]                                                                                         |
|  • id (UUID PK), tenant_id (FK), company_id (FK), legal_entity_id (FK), counterparty_id (FK)            |
|  • transaction_reference, transaction_date, direction ('INBOUND' / 'OUTBOUND'), gross_amount, currency   |
|  • status ('DRAFT', 'PRECHECKED', 'APPROVED', 'POSTED'), risk_level ('LOW', 'HIGH', 'CRITICAL')        |
|         │                                                                                               |
|         ├─── 1 : * ─── [transaction_lines] (line_number, category, unit_price, gross_amount, taxable)    |
|         │                                                                                               |
|         ├─── 1 : 1 ─── [tax_calculations]                                                               |
|         │              • gross_amount, vat_rate, vat_amount, wht_rate, wht_amount                       |
|         │              • vat_rule_version_id (FK), wht_rule_version_id (FK)                             |
|         │              • is_reverse_charge_applicable, calculated_by_engine_version                     |
|         │                                                                                               |
|         ├─── 1 : * ─── [tax_risks] (risk_category, risk_level, estimated_penalty_exposure, remediation)  |
|         │                                                                                               |
|         ├─── 1 : 1 ─── [invoices] (invoice_number, due_date, zatca_uuid, zatca_qr_code)                 |
|         │                     │                                                                         |
|         │                     └─── 1 : 1 ─── [documents] (storage_s3_key, sha256_hash, ocr_status)      |
|         │                                           │                                                   |
|         │                                           └─── 1 : * ─── [document_pages] (page_embedding)    |
|         │                                                                                               |
|         ├─── 1 : 1 ─── [workflows] ─── 1 : * ─── [approvals] (decision, notes, decided_at)              |
|         │                                                                                               |
|         └─── 1 : * ─── [evidence_links] (Cryptographic DAG: from_node, to_node, sha256_hash)           |
+---------------------------------------------------------------------------------------------------------+
                                                       │
                                                       ▼
+---------------------------------------------------------------------------------------------------------+
|                                           IMMUTABLE AUDIT TRAIL                                         |
|  [audit_logs]                                                                                           |
|  • id (UUID PK), tenant_id (FK), user_id (FK), action, record_type, record_id                           |
|  • previous_value (JSONB), new_value (JSONB), reason, approval_reference, correlation_id, created_at    |
+---------------------------------------------------------------------------------------------------------+
```

---

### 2. Multi-Tenancy & Row-Level Security (RLS) Mechanics

PostgreSQL Row Level Security (RLS) guarantees that even raw SQL queries or API handlers cannot inadvertently leak records across corporate tenants.

```sql
-- Application sets session variable on request arrival (from validated JWT claim)
SET LOCAL app.current_tenant_id = 'a0000000-0000-0000-0000-000000000001';

-- RLS policy automatically evaluates on every SELECT, UPDATE, DELETE
CREATE POLICY tenant_isolation_transactions ON transactions
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');
```

---

### 3. Composite Indexing Strategy

| Index Name | Table | Indexed Columns | Optimization Target |
|---|---|---|---|
| `idx_transactions_tenant_date` | `transactions` | `(tenant_id, transaction_date DESC)` | Financial period queries, ledger browsing |
| `idx_transactions_tenant_entity` | `transactions` | `(tenant_id, legal_entity_id, transaction_date DESC)` | Country-specific tax filings (Dhareeba, EmaraTax) |
| `idx_transactions_tenant_risk` | `transactions` | `(tenant_id, risk_level)` | Risk dashboard & exposure aggregations |
| `idx_documents_tenant_hash` | `documents` | `(tenant_id, sha256_hash)` | Duplicate document prevention & hash verification |
| `idx_evidence_links_source` | `evidence_links` | `(tenant_id, source_node_type, source_node_id)` | Fast DAG traversal from Tax Position to Invoices |
| `idx_audit_logs_tenant_record`| `audit_logs` | `(tenant_id, record_type, record_id, created_at DESC)`| Regulatory audit inspections & time-travel diffs |

---

### 4. Fictional Demo Tenant & 6 GCC Entities (`DEMO DATA — NOT TAX ADVICE`)

| Jurisdiction | Legal Entity Name | Legal Form | CR Number | Tax Registrations | Regimes / Rules |
|---|---|---|---|---|---|
| 🇶🇦 **Qatar** | Qatar Trading & Commercial W.L.L. | W.L.L. | CR-DOH-2024-9182 | TIN-QA-00018294 (CIT) | 10% CIT, 5% WHT on foreign services, Dhareeba portal |
| 🇦🇪 **UAE** | UAE Cloud & Tech Advisory FZ-LLC | FZ-LLC | CR-DXB-2023-4019 | TRN-100293847500003 (VAT), CT-AE-819203948 (CIT) | Qualifying Free Zone Person (0% CIT), 5% VAT |
| 🇸🇦 **Saudi Arabia** | Saudi Operations Industrial CJSC | CJSC | 1010892341 | 300182938400003 (VAT) | 50% Saudi Zakat / 50% Foreign CIT (20%), 15% VAT |
| 🇧🇭 **Bahrain** | Bahrain Regional Holding SPC | SPC | CR-BAH-110293 | 200001928300002 (VAT) | 10% VAT, Economic Substance filing |
| 🇴🇲 **Oman** | Oman Logistics & Services LLC | LLC | CR-MCT-901824 | OM-10029384 (VAT) | 15% CIT, 5% VAT, 10% WHT |
| 🇰🇼 **Kuwait** | Kuwait Distribution W.L.L. | W.L.L. | CR-KWT-819203 | KW-TAX-FILE-90182 (CIT) | 15% Foreign CIT, mandatory 5% contract tax retention |
