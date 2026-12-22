-- ==============================================================================
-- Migration: 001_initial_schema.sql
-- Platform: GCC Business Tax & Compliance Intelligence Platform
-- Description: Core schema, tables, constraints, UUIDs, and foreign keys.
-- ==============================================================================

-- Enable UUID extension and pgvector if available
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enable pgvector extension for semantic search (if installed)
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS "vector";
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'pgvector extension not available; proceeding with standard schema.';
END $$;

-- ==============================================================================
-- 1. COUNTRIES & JURISDICTIONS (Reference Data)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS countries (
    country_code VARCHAR(2) PRIMARY KEY, -- 'QA', 'AE', 'SA', 'BH', 'OM', 'KW'
    name_en VARCHAR(100) NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    currency_code VARCHAR(3) NOT NULL, -- 'QAR', 'AED', 'SAR', 'BHD', 'OMR', 'KWD'
    tax_authority_name VARCHAR(150) NOT NULL,
    tax_authority_short VARCHAR(50) NOT NULL,
    official_portal_name VARCHAR(100) NOT NULL,
    standard_vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    has_corporate_income_tax BOOLEAN NOT NULL DEFAULT true,
    has_withholding_tax BOOLEAN NOT NULL DEFAULT true,
    has_zakat_regime BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 2. BUSINESS ACTIVITIES & CLASSIFICATION (ISIC4 / GCC Standard)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS business_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_code VARCHAR(50) NOT NULL UNIQUE,
    category VARCHAR(100) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    name_ar VARCHAR(255) NOT NULL,
    is_qualifying_freezone_activity BOOLEAN NOT NULL DEFAULT false, -- UAE QFZP relevance
    is_financial_service BOOLEAN NOT NULL DEFAULT false,
    is_oil_and_gas_sector BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 3. TENANCY & ENTERPRISE ORGANIZATIONS (5-Tier Multi-Tenancy Root)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_code VARCHAR(50) NOT NULL UNIQUE,
    tenant_name VARCHAR(255) NOT NULL,
    tenant_type VARCHAR(50) NOT NULL DEFAULT 'ENTERPRISE_CLIENT', -- 'ENTERPRISE_CLIENT', 'ADVISORY_FIRM', 'DEMO'
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'SUSPENDED', 'ARCHIVED'
    primary_contact_email VARCHAR(255) NOT NULL,
    data_residency_region VARCHAR(50) NOT NULL DEFAULT 'me-central-1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_code VARCHAR(50) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    name_ar VARCHAR(255),
    parent_company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    fiscal_year_end_month INT NOT NULL DEFAULT 12,
    base_currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_company_code UNIQUE (tenant_id, company_code)
);

CREATE TABLE IF NOT EXISTS legal_entities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    country_code VARCHAR(2) NOT NULL REFERENCES countries(country_code),
    entity_code VARCHAR(50) NOT NULL,
    legal_name_en VARCHAR(255) NOT NULL,
    legal_name_ar VARCHAR(255),
    legal_form VARCHAR(100) NOT NULL, -- 'WLL', 'LLC', 'CJSC', 'BRANCH_FOREIGN', 'FZ_LLC', 'SPC'
    commercial_registration_number VARCHAR(100) NOT NULL,
    cr_expiry_date DATE,
    is_free_zone_entity BOOLEAN NOT NULL DEFAULT false,
    free_zone_name VARCHAR(150),
    is_qualifying_free_zone_person BOOLEAN NOT NULL DEFAULT false, -- UAE QFZP (0% CIT)
    saudi_shareholding_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00, -- For KSA Zakat vs CIT split
    foreign_shareholding_pct NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_entity_code UNIQUE (tenant_id, entity_code)
);

CREATE TABLE IF NOT EXISTS branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    branch_code VARCHAR(50) NOT NULL,
    branch_name_en VARCHAR(255) NOT NULL,
    branch_name_ar VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    address_line TEXT,
    is_primary_branch BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_branch_code UNIQUE (tenant_id, branch_code)
);

-- ==============================================================================
-- 4. USERS, ROLES, PERMISSIONS & ETHICAL WALLS (RBAC)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    permission_code VARCHAR(100) NOT NULL UNIQUE,
    category VARCHAR(50) NOT NULL, -- 'TRANSACTION', 'TAX_CALC', 'APPROVAL', 'AUDIT', 'ADMIN'
    description VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE, -- NULL for global system roles
    role_code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    is_system_role BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_role_code UNIQUE (tenant_id, role_code)
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    phone_number VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_mfa_enabled BOOLEAN NOT NULL DEFAULT false,
    auth_provider VARCHAR(50) NOT NULL DEFAULT 'LOCAL', -- 'LOCAL', 'ENTRA_ID', 'KEYCLOAK', 'AUTH0'
    auth_provider_sub VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE, -- Optional scoping to company
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    is_ethical_wall_restricted BOOLEAN NOT NULL DEFAULT false, -- For advisory firms
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_user UNIQUE (tenant_id, user_id)
);

-- ==============================================================================
-- 5. TAX REGISTRATIONS & TAX PERIODS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tax_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    tax_type VARCHAR(50) NOT NULL, -- 'CIT', 'VAT', 'WHT', 'ZAKAT', 'CUSTOMS'
    tax_registration_number VARCHAR(100) NOT NULL, -- TIN, TRN, or VAT Number
    registration_date DATE NOT NULL,
    tax_authority_name VARCHAR(150) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'SUSPENDED', 'DEREGISTERED'
    certificate_document_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_entity_tax_type UNIQUE (legal_entity_id, tax_type)
);

CREATE TABLE IF NOT EXISTS tax_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    tax_type VARCHAR(50) NOT NULL,
    period_code VARCHAR(50) NOT NULL, -- e.g., '2026-Q1', '2026-M09', '2026-FY'
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    filing_deadline DATE NOT NULL,
    payment_deadline DATE NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'OPEN', -- 'OPEN', 'FILED', 'LOCKED', 'OVERDUE'
    tax_return_reference VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_entity_tax_period UNIQUE (legal_entity_id, tax_type, period_code)
);

-- ==============================================================================
-- 6. PARTIES (VENDORS, CUSTOMERS, RELATED PARTIES)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS counterparties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    counterparty_type VARCHAR(50) NOT NULL, -- 'VENDOR', 'CUSTOMER', 'BOTH'
    name_en VARCHAR(255) NOT NULL,
    name_ar VARCHAR(255),
    country_code VARCHAR(2) NOT NULL REFERENCES countries(country_code),
    tax_registration_number VARCHAR(100),
    commercial_registration_number VARCHAR(100),
    is_related_party BOOLEAN NOT NULL DEFAULT false,
    relationship_nature VARCHAR(150), -- 'SUBSIDIARY', 'PARENT', 'SISTER', 'COMMON_CONTROL'
    is_tax_resident_in_country BOOLEAN NOT NULL DEFAULT true,
    tax_residence_certificate_expiry DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 7. TRANSACTIONS & TRANSACTION LINES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    counterparty_id UUID REFERENCES counterparties(id) ON DELETE RESTRICT,
    transaction_reference VARCHAR(100) NOT NULL,
    transaction_date DATE NOT NULL,
    posting_date DATE NOT NULL DEFAULT CURRENT_DATE,
    transaction_type VARCHAR(50) NOT NULL, -- 'PURCHASE_SERVICE', 'PURCHASE_GOODS', 'SALES_SERVICE', 'SALES_GOODS', 'ROYALTY_PAYMENT', 'DIVIDEND'
    direction VARCHAR(20) NOT NULL, -- 'INBOUND', 'OUTBOUND'
    currency VARCHAR(3) NOT NULL,
    exchange_rate_to_base NUMERIC(12, 6) NOT NULL DEFAULT 1.000000,
    gross_amount NUMERIC(18, 4) NOT NULL,
    net_amount NUMERIC(18, 4) NOT NULL,
    total_tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(50) NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'PRECHECKED', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'FLAGGED'
    risk_level VARCHAR(20) NOT NULL DEFAULT 'LOW', -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
    created_by_user_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_tx_ref UNIQUE (tenant_id, transaction_reference)
);

CREATE TABLE IF NOT EXISTS transaction_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    line_number INT NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL, -- 'TECHNICAL_SERVICES', 'MANAGEMENT_FEES', 'ROYALTIES_IP', 'COMMERCIAL_GOODS'
    quantity NUMERIC(12, 4) NOT NULL DEFAULT 1.0000,
    unit_price NUMERIC(18, 4) NOT NULL,
    gross_amount NUMERIC(18, 4) NOT NULL,
    taxable_amount NUMERIC(18, 4) NOT NULL,
    is_related_party_line BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 8. DOCUMENTS, INVOICES & CONTRACTS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    legal_entity_id UUID REFERENCES legal_entities(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    storage_s3_key VARCHAR(500) NOT NULL,
    sha256_hash VARCHAR(64) NOT NULL, -- Cryptographic integrity proof
    document_type VARCHAR(50) NOT NULL, -- 'INVOICE_PDF', 'CONTRACT_PDF', 'ZATCA_XML', 'TAX_RESIDENCE_CERT', 'BANK_SLIP'
    ocr_status VARCHAR(50) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'PROCESSED', 'FAILED'
    ocr_extracted_data JSONB,
    created_by_user_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page_number INT NOT NULL,
    page_text_content TEXT,
    page_thumbnail_s3_key VARCHAR(500),
    page_embedding vector(768), -- For RAG semantic document retrieval
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    invoice_number VARCHAR(100) NOT NULL,
    invoice_date DATE NOT NULL,
    due_date DATE,
    currency VARCHAR(3) NOT NULL,
    total_gross_amount NUMERIC(18, 4) NOT NULL,
    total_vat_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    total_wht_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    zatca_uuid VARCHAR(100), -- For Saudi Phase 2 e-invoices
    zatca_qr_code TEXT,
    zatca_cryptographic_stamp TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    counterparty_id UUID NOT NULL REFERENCES counterparties(id) ON DELETE RESTRICT,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    contract_title VARCHAR(255) NOT NULL,
    contract_reference VARCHAR(100) NOT NULL,
    effective_start_date DATE NOT NULL,
    effective_end_date DATE,
    governing_jurisdiction VARCHAR(2) NOT NULL REFERENCES countries(country_code),
    pe_presence_threshold_days INT DEFAULT 183,
    pe_risk_clauses_detected JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 9. TAX RULES, VERSIONS & TAX TREATIES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tax_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code VARCHAR(100) NOT NULL UNIQUE,
    country_code VARCHAR(2) NOT NULL REFERENCES countries(country_code),
    tax_type VARCHAR(50) NOT NULL, -- 'CIT', 'WHT', 'VAT', 'ZAKAT', 'PE'
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    statutory_law_name VARCHAR(255) NOT NULL,
    statutory_article VARCHAR(100) NOT NULL,
    gazette_reference VARCHAR(150),
    official_source_url VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tax_rule_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tax_rule_id UUID NOT NULL REFERENCES tax_rules(id) ON DELETE CASCADE,
    version_tag VARCHAR(50) NOT NULL, -- e.g. 'v2026.1'
    effective_from DATE NOT NULL,
    effective_to DATE,
    rule_parameters JSONB NOT NULL, -- Rates, thresholds, conditions
    is_approved BOOLEAN NOT NULL DEFAULT true,
    approved_by VARCHAR(100) NOT NULL,
    change_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_rule_version UNIQUE (tax_rule_id, version_tag)
);

CREATE TABLE IF NOT EXISTS tax_treaties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    country_a_code VARCHAR(2) NOT NULL REFERENCES countries(country_code),
    country_b_code VARCHAR(2) NOT NULL,
    treaty_title VARCHAR(255) NOT NULL,
    effective_date DATE NOT NULL,
    wht_services_rate_cap NUMERIC(5, 2),
    wht_royalties_rate_cap NUMERIC(5, 2),
    wht_dividends_rate_cap NUMERIC(5, 2),
    wht_interest_rate_cap NUMERIC(5, 2),
    pe_service_duration_days INT DEFAULT 183,
    treaty_text_embedding vector(768),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_treaty_pair UNIQUE (country_a_code, country_b_code)
);

-- ==============================================================================
-- 10. TAX CALCULATIONS, RISKS & COMPLIANCE TASKS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tax_calculations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    calculation_version VARCHAR(50) NOT NULL,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    gross_amount NUMERIC(18, 4) NOT NULL,
    vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    vat_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    vat_rule_version_id UUID REFERENCES tax_rule_versions(id),
    wht_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    wht_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    wht_rule_version_id UUID REFERENCES tax_rule_versions(id),
    is_reverse_charge_applicable BOOLEAN NOT NULL DEFAULT false,
    cit_impact_summary TEXT,
    calculated_by_engine_version VARCHAR(50) NOT NULL,
    is_authoritative BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS tax_risks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    risk_category VARCHAR(50) NOT NULL, -- 'WHT_EXPOSURE', 'PE_PRESENCE', 'TRANSFER_PRICING', 'MISSING_EVIDENCE', 'ZATCA_INVOICE_GAP'
    risk_level VARCHAR(20) NOT NULL, -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
    title VARCHAR(255) NOT NULL,
    details TEXT NOT NULL,
    estimated_penalty_exposure NUMERIC(18, 4) DEFAULT 0.00,
    suggested_remediation TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'OPEN', -- 'OPEN', 'MITIGATED', 'ACCEPTED', 'RESOLVED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS compliance_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    legal_entity_id UUID NOT NULL REFERENCES legal_entities(id) ON DELETE CASCADE,
    tax_period_id UUID REFERENCES tax_periods(id) ON DELETE SET NULL,
    task_title VARCHAR(255) NOT NULL,
    task_type VARCHAR(50) NOT NULL, -- 'VAT_RETURN_FILING', 'WHT_REMITTANCE', 'CIT_FILING', 'ZAKAT_DECLARATION', 'ESR_NOTIFICATION'
    due_date DATE NOT NULL,
    assigned_to_user_id UUID REFERENCES users(id),
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'IN_PROGRESS', 'FILED', 'OVERDUE'
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 11. WORKFLOWS, APPROVALS & NOTIFICATIONS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    workflow_type VARCHAR(50) NOT NULL, -- 'TRANSACTION_TAX_APPROVAL', 'FILING_SIGN_OFF', 'EVIDENCE_VERIFICATION'
    entity_id UUID NOT NULL, -- Generic polymorphic target (transaction_id, task_id, etc.)
    status VARCHAR(50) NOT NULL DEFAULT 'IN_PROGRESS', -- 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'CANCELLED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
    step_number INT NOT NULL DEFAULT 1,
    approver_user_id UUID NOT NULL REFERENCES users(id),
    approver_role VARCHAR(50) NOT NULL, -- 'PREPARER', 'REVIEWER', 'TAX_DIRECTOR', 'EXTERNAL_CONSULTANT'
    decision VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'APPROVED', 'REJECTED'
    decision_notes TEXT,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL, -- 'APPROVAL_REQUEST', 'HIGH_RISK_ALERT', 'DEADLINE_APPROACHING'
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 12. DIGITAL TAX TWIN & SCENARIOS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS scenarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    scenario_name VARCHAR(255) NOT NULL,
    description TEXT,
    baseline_financial_period VARCHAR(50) NOT NULL,
    parameter_adjustments JSONB NOT NULL, -- e.g. changes in cross-border volume, rate revisions
    created_by_user_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scenario_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    total_simulated_tax_liability NUMERIC(18, 4) NOT NULL,
    tax_variance_from_baseline NUMERIC(18, 4) NOT NULL,
    effective_tax_rate NUMERIC(5, 2) NOT NULL,
    detailed_breakdown JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 13. EVIDENCE GRAPH & LINEAGE LINKS (Cryptographic Audit DAG)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS evidence_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    source_node_type VARCHAR(50) NOT NULL, -- 'TAX_POSITION', 'CALCULATION', 'TRANSACTION', 'INVOICE', 'CONTRACT'
    source_node_id UUID NOT NULL,
    target_node_type VARCHAR(50) NOT NULL, -- 'TRANSACTION', 'INVOICE', 'CONTRACT', 'TAX_RULE_VERSION', 'GAZETTE_SOURCE'
    target_node_id UUID NOT NULL,
    relationship_type VARCHAR(50) NOT NULL, -- 'DERIVED_FROM', 'SUPPORTED_BY', 'GOVERNED_BY', 'EVIDENCED_BY'
    sha256_verification_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 14. IMMUTABLE AUDIT LOG (Zero Hard-Deletes & Full Provenance)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL, -- 'CREATE', 'UPDATE', 'PRECHECK', 'APPROVE', 'REJECT', 'EXPORT'
    record_type VARCHAR(100) NOT NULL, -- 'TRANSACTION', 'TAX_CALCULATION', 'DOCUMENT', 'LEGAL_ENTITY'
    record_id UUID NOT NULL,
    previous_value JSONB,
    new_value JSONB,
    reason TEXT,
    approval_reference VARCHAR(100),
    ip_address_hash VARCHAR(64),
    correlation_id VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 15. INTEGRATIONS, API KEYS & REGULATORY HUB
-- ==============================================================================
CREATE TABLE IF NOT EXISTS integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    integration_type VARCHAR(50) NOT NULL, -- 'SAP_S4HANA', 'ORACLE_NETSUITE', 'DYNAMICS_365', 'ZATCA_FATOORA'
    status VARCHAR(50) NOT NULL DEFAULT 'CONNECTED',
    config_parameters JSONB NOT NULL,
    last_sync_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    key_prefix VARCHAR(16) NOT NULL,
    key_hash VARCHAR(64) NOT NULL,
    name VARCHAR(100) NOT NULL,
    scopes VARCHAR(255) NOT NULL,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS regulatory_changes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    country_code VARCHAR(2) NOT NULL REFERENCES countries(country_code),
    title VARCHAR(255) NOT NULL,
    summary TEXT NOT NULL,
    gazette_reference VARCHAR(150) NOT NULL,
    effective_date DATE NOT NULL,
    impact_level VARCHAR(20) NOT NULL DEFAULT 'HIGH', -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
    affected_tax_types VARCHAR(100) NOT NULL,
    official_document_url VARCHAR(500),
    is_rule_pack_updated BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 16. DATA RETENTION POLICIES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tenant_retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE UNIQUE,
    financial_data_retention_years INT NOT NULL DEFAULT 10, -- 10-year GCC statutory requirement
    document_retention_years INT NOT NULL DEFAULT 10,
    audit_log_retention_years INT NOT NULL DEFAULT 10,
    auto_archive_enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
