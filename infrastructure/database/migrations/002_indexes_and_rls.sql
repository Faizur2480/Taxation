-- ==============================================================================
-- Migration: 002_indexes_and_rls.sql
-- Platform: GCC Business Tax & Compliance Intelligence Platform
-- Description: Composite indexing strategy & PostgreSQL Row Level Security (RLS).
-- ==============================================================================

-- ==============================================================================
-- 1. STRATEGIC COMPOSITE INDEXES
-- ==============================================================================

-- Tenancy & Hierarchy Access Indexes
CREATE INDEX IF NOT EXISTS idx_companies_tenant_id ON companies(tenant_id);
CREATE INDEX IF NOT EXISTS idx_legal_entities_tenant_country ON legal_entities(tenant_id, country_code);
CREATE INDEX IF NOT EXISTS idx_legal_entities_company_id ON legal_entities(company_id);
CREATE INDEX IF NOT EXISTS idx_branches_entity_id ON branches(legal_entity_id);
CREATE INDEX IF NOT EXISTS idx_tenant_users_user_tenant ON tenant_users(tenant_id, user_id);

-- Transaction & Ledger Performance Indexes
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_date ON transactions(tenant_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_entity ON transactions(tenant_id, legal_entity_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_status ON transactions(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_risk ON transactions(tenant_id, risk_level);
CREATE INDEX IF NOT EXISTS idx_transaction_lines_tx_id ON transaction_lines(transaction_id);

-- Tax Compliance & Deadline Indexes
CREATE INDEX IF NOT EXISTS idx_tax_registrations_entity_type ON tax_registrations(legal_entity_id, tax_type);
CREATE INDEX IF NOT EXISTS idx_tax_periods_deadline ON tax_periods(tenant_id, filing_deadline, status);
CREATE INDEX IF NOT EXISTS idx_compliance_tasks_due ON compliance_tasks(tenant_id, due_date, status);
CREATE INDEX IF NOT EXISTS idx_tax_risks_tenant_level ON tax_risks(tenant_id, risk_level, status);
CREATE INDEX IF NOT EXISTS idx_tax_calculations_tx_id ON tax_calculations(transaction_id);

-- Document & Evidence Lineage Indexes
CREATE INDEX IF NOT EXISTS idx_documents_tenant_hash ON documents(tenant_id, sha256_hash);
CREATE INDEX IF NOT EXISTS idx_evidence_links_source ON evidence_links(tenant_id, source_node_type, source_node_id);
CREATE INDEX IF NOT EXISTS idx_evidence_links_target ON evidence_links(tenant_id, target_node_type, target_node_id);

-- Immutable Audit Log Queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_record ON audit_logs(tenant_id, record_type, record_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_user ON audit_logs(tenant_id, user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_correlation_id ON audit_logs(correlation_id);

-- ==============================================================================
-- 2. ROW-LEVEL SECURITY (RLS) POLICIES FOR TENANT ISOLATION
-- ==============================================================================

-- Enable & FORCE RLS on all tenant-partitioned tables (table owners must not bypass RLS)
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies FORCE ROW LEVEL SECURITY;
ALTER TABLE legal_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE legal_entities FORCE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_users FORCE ROW LEVEL SECURITY;
ALTER TABLE tax_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_registrations FORCE ROW LEVEL SECURITY;
ALTER TABLE tax_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_periods FORCE ROW LEVEL SECURITY;
ALTER TABLE counterparties ENABLE ROW LEVEL SECURITY;
ALTER TABLE counterparties FORCE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE transaction_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;
ALTER TABLE document_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_pages FORCE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts FORCE ROW LEVEL SECURITY;
ALTER TABLE tax_calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_calculations FORCE ROW LEVEL SECURITY;
ALTER TABLE tax_risks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_risks FORCE ROW LEVEL SECURITY;
ALTER TABLE compliance_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflows FORCE ROW LEVEL SECURITY;
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE approvals FORCE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE scenarios FORCE ROW LEVEL SECURITY;
ALTER TABLE scenario_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE scenario_results FORCE ROW LEVEL SECURITY;
ALTER TABLE evidence_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_links FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrations FORCE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_retention_policies FORCE ROW LEVEL SECURITY;

-- Dynamic Tenant Context Helper Function
-- NOTE: Live execution tests against PostgreSQL are BLOCKED until a PG instance is provisioned.
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS UUID AS $$
BEGIN
    RETURN NULLIF(current_setting('app.current_tenant_id', true), '')::UUID;
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- RLS Isolation Policies using current_tenant_id() with BOTH USING and WITH CHECK
CREATE POLICY tenant_isolation_companies ON companies
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_legal_entities ON legal_entities
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_branches ON branches
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_tenant_users ON tenant_users
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_tax_registrations ON tax_registrations
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_tax_periods ON tax_periods
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_counterparties ON counterparties
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_transactions ON transactions
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_transaction_lines ON transaction_lines
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_documents ON documents
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_document_pages ON document_pages
    USING (
        current_setting('app.is_superadmin', true) = 'true'
        OR EXISTS (
            SELECT 1 FROM documents d
            WHERE d.id = document_pages.document_id AND d.tenant_id = current_tenant_id()
        )
    )
    WITH CHECK (
        current_setting('app.is_superadmin', true) = 'true'
        OR EXISTS (
            SELECT 1 FROM documents d
            WHERE d.id = document_pages.document_id AND d.tenant_id = current_tenant_id()
        )
    );

CREATE POLICY tenant_isolation_invoices ON invoices
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_contracts ON contracts
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_tax_calculations ON tax_calculations
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_tax_risks ON tax_risks
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_compliance_tasks ON compliance_tasks
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_workflows ON workflows
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_approvals ON approvals
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_notifications ON notifications
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_scenarios ON scenarios
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_scenario_results ON scenario_results
    USING (
        current_setting('app.is_superadmin', true) = 'true'
        OR EXISTS (
            SELECT 1 FROM scenarios s
            WHERE s.id = scenario_results.scenario_id AND s.tenant_id = current_tenant_id()
        )
    )
    WITH CHECK (
        current_setting('app.is_superadmin', true) = 'true'
        OR EXISTS (
            SELECT 1 FROM scenarios s
            WHERE s.id = scenario_results.scenario_id AND s.tenant_id = current_tenant_id()
        )
    );

CREATE POLICY tenant_isolation_evidence_links ON evidence_links
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_audit_logs ON audit_logs
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_integrations ON integrations
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_api_keys ON api_keys
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

CREATE POLICY tenant_isolation_tenant_retention_policies ON tenant_retention_policies
    USING (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true')
    WITH CHECK (tenant_id = current_tenant_id() OR current_setting('app.is_superadmin', true) = 'true');

