-- ==============================================================================
-- Migration: 003_seed_data.sql
-- Platform: GCC Business Tax & Compliance Intelligence Platform
-- Notice: DEMO DATA — NOT TAX ADVICE
-- ==============================================================================

-- 1. SEED GCC COUNTRIES
INSERT INTO countries (country_code, name_en, name_ar, currency_code, tax_authority_name, tax_authority_short, official_portal_name, standard_vat_rate, has_corporate_income_tax, has_withholding_tax, has_zakat_regime)
VALUES
('QA', 'State of Qatar', 'دولة قطر', 'QAR', 'General Tax Authority (GTA)', 'GTA', 'Dhareeba Tax Portal', 0.00, true, true, false),
('AE', 'United Arab Emirates', 'دولة الإمارات العربية المتحدة', 'AED', 'Federal Tax Authority (FTA)', 'FTA', 'EmaraTax Platform', 5.00, true, false, false),
('SA', 'Kingdom of Saudi Arabia', 'المملكة العربية السعودية', 'SAR', 'Zakat, Tax and Customs Authority (ZATCA)', 'ZATCA', 'ZATCA FATOORA & ERAD Portal', 15.00, true, true, true),
('BH', 'Kingdom of Bahrain', 'مملكة البحرين', 'BHD', 'National Bureau for Revenue (NBR)', 'NBR', 'NBR Portal', 10.00, false, false, false),
('OM', 'Sultanate of Oman', 'سلطنة عُمان', 'OMR', 'Oman Tax Authority (OTA)', 'OTA', 'OTA Tax Portal', 5.00, true, true, false),
('KW', 'State of Kuwait', 'دولة الكويت', 'KWD', 'Ministry of Finance - Tax Administration', 'MoF Tax', 'Kuwait MoF Electronic Portal', 0.00, true, true, true)
ON CONFLICT (country_code) DO UPDATE SET 
    tax_authority_name = EXCLUDED.tax_authority_name,
    standard_vat_rate = EXCLUDED.standard_vat_rate;

-- 2. SEED SYSTEM PERMISSIONS
INSERT INTO permissions (id, permission_code, category, description)
VALUES
('a1000000-0000-0000-0000-000000000001', 'TRANSACTION_CREATE', 'TRANSACTION', 'Create new financial transactions'),
('a1000000-0000-0000-0000-000000000002', 'TRANSACTION_READ', 'TRANSACTION', 'View financial transactions'),
('a1000000-0000-0000-0000-000000000003', 'TAX_PRECHECK_RUN', 'TAX_CALC', 'Execute deterministic tax calculation pre-check'),
('a1000000-0000-0000-0000-000000000004', 'EVIDENCE_UPLOAD', 'TRANSACTION', 'Upload and cryptographically hash invoice/contract evidence'),
('a1000000-0000-0000-0000-000000000005', 'TAX_POSITION_APPROVE', 'APPROVAL', 'Approve tax positions and statutory filings'),
('a1000000-0000-0000-0000-000000000006', 'AUDIT_LOG_VIEW', 'AUDIT', 'Inspect immutable audit logs and evidence DAGs'),
('a1000000-0000-0000-0000-000000000007', 'TENANT_ADMIN', 'ADMIN', 'Manage multi-tenant organizations, entities, and users')
ON CONFLICT (permission_code) DO NOTHING;

-- 3. SEED GLOBAL ROLES
INSERT INTO roles (id, tenant_id, role_code, name, is_system_role)
VALUES
('b1000000-0000-0000-0000-000000000001', NULL, 'PLATFORM_SUPERADMIN', 'Platform Super Administrator', true),
('b1000000-0000-0000-0000-000000000002', NULL, 'TAX_DIRECTOR', 'Client Tax & Finance Director', true),
('b1000000-0000-0000-0000-000000000003', NULL, 'TAX_CONSULTANT', 'External Tax Advisory Consultant', true),
('b1000000-0000-0000-0000-000000000004', NULL, 'ACCOUNTANT', 'Financial Accountant & Preparer', true)
ON CONFLICT (id) DO NOTHING;

-- 4. SEED FICTIONAL DEMO TENANT: "GCC Demo Holdings" (DEMO DATA — NOT TAX ADVICE)
INSERT INTO tenants (id, tenant_code, tenant_name, tenant_type, status, primary_contact_email, data_residency_region)
VALUES
('a0000000-0000-0000-0000-000000000001', 'TNT-GCC-DEMO-HOLDINGS', 'GCC Demo Holdings (DEMO DATA — NOT TAX ADVICE)', 'DEMO', 'ACTIVE', 'finance-team@gccdemoholdings.com', 'me-central-1')
ON CONFLICT (tenant_code) DO NOTHING;

-- Retention Policy for Demo Tenant
INSERT INTO tenant_retention_policies (id, tenant_id, financial_data_retention_years, document_retention_years, audit_log_retention_years, auto_archive_enabled)
VALUES
('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 10, 10, 10, true)
ON CONFLICT (tenant_id) DO NOTHING;

-- Company Level
INSERT INTO companies (id, tenant_id, company_code, name_en, name_ar, status, fiscal_year_end_month, base_currency)
VALUES
('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'CMP-GCC-HOLDINGS', 'GCC Regional Enterprise Group', 'مجموعة الخليج للمشاريع', 'ACTIVE', 12, 'USD')
ON CONFLICT (tenant_id, company_code) DO NOTHING;

-- 5. SEED 6 GCC JURISDICTION ENTITIES
INSERT INTO legal_entities (id, tenant_id, company_id, country_code, entity_code, legal_name_en, legal_name_ar, legal_form, commercial_registration_number, is_free_zone_entity, is_qualifying_free_zone_person, saudi_shareholding_pct, foreign_shareholding_pct)
VALUES
-- 1. Qatar Trading Entity
('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'QA', 'ENT-QA-TRADING', 'Qatar Trading & Commercial W.L.L.', 'شركة قطر للتجارة ذ.م.م', 'WLL', 'CR-DOH-2024-9182', false, false, 0.00, 100.00),

-- 2. UAE Services Entity
('e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'AE', 'ENT-AE-SERVICES', 'UAE Cloud & Tech Advisory FZ-LLC', 'شركة الإمارات للخدمات الاستشارية ش.ذ.م.م', 'FZ_LLC', 'CR-DXB-2023-4019', true, true, 0.00, 100.00),

-- 3. Saudi Operations Entity
('e0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'SA', 'ENT-SA-OPERATIONS', 'Saudi Operations Industrial CJSC', 'شركة العمليات السعودية الصناعية ش.م.م', 'CJSC', '1010892341', false, false, 50.00, 50.00),

-- 4. Bahrain Holding Entity
('e0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'BH', 'ENT-BH-HOLDING', 'Bahrain Regional Holding SPC', 'شركة البحرين القابضة ش.ش.و', 'SPC', 'CR-BAH-110293', false, false, 0.00, 100.00),

-- 5. Oman Services Entity
('e0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'OM', 'ENT-OM-SERVICES', 'Oman Logistics & Services LLC', 'شركة عمان للخدمات اللوجستية ش.م.م', 'LLC', 'CR-MCT-901824', false, false, 0.00, 100.00),

-- 6. Kuwait Distribution Entity
('e0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'KW', 'ENT-KW-DISTRIBUTION', 'Kuwait Distribution W.L.L.', 'شركة الكويت للتوزيع ذ.م.م', 'WLL', 'CR-KWT-819203', false, false, 0.00, 100.00)
ON CONFLICT (tenant_id, entity_code) DO NOTHING;

-- 6. SEED TAX REGISTRATIONS
INSERT INTO tax_registrations (id, tenant_id, legal_entity_id, tax_type, tax_registration_number, registration_date, tax_authority_name, status)
VALUES
('c1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'CIT', 'TIN-QA-00018294', '2024-01-01', 'General Tax Authority (Dhareeba)', 'ACTIVE'),
('c1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'VAT', 'TRN-100293847500003', '2023-06-01', 'Federal Tax Authority (EmaraTax)', 'ACTIVE'),
('c1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 'CIT', 'CT-AE-819203948', '2024-01-01', 'Federal Tax Authority', 'ACTIVE'),
('c1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003', 'VAT', '300182938400003', '2022-01-01', 'ZATCA (FATOORA Phase 2)', 'ACTIVE'),
('c1000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000004', 'VAT', '200001928300002', '2023-01-01', 'National Bureau for Revenue (NBR)', 'ACTIVE'),
('c1000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000005', 'VAT', 'OM-10029384', '2023-01-01', 'Oman Tax Authority', 'ACTIVE'),
('c1000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000006', 'CIT', 'KW-TAX-FILE-90182', '2024-01-01', 'Kuwait Ministry of Finance', 'ACTIVE')
ON CONFLICT (legal_entity_id, tax_type) DO NOTHING;

-- 7. SEED DEMO USERS
INSERT INTO users (id, email, full_name, phone_number, is_active, is_mfa_enabled, auth_provider)
VALUES
('e1000000-0000-0000-0000-000000000001', 'tariq.mansoor@gccdemoholdings.com', 'Tariq Al-Mansoor', '+974 4400 1234', true, true, 'LOCAL'),
('e1000000-0000-0000-0000-000000000002', 'fatima.zahra@gccdemoholdings.com', 'Fatima Al-Zahra', '+971 4 300 5678', true, true, 'LOCAL'),
('e1000000-0000-0000-0000-000000000003', 'khalid.otaibi@gccdemoholdings.com', 'Khalid Al-Otaibi', '+966 11 200 9012', true, true, 'LOCAL')
ON CONFLICT (email) DO NOTHING;

-- Assign Users to Tenant
INSERT INTO tenant_users (id, tenant_id, user_id, role_id, status)
VALUES
('d1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'ACTIVE'),
('d1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000004', 'ACTIVE'),
('d1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000004', 'ACTIVE')
ON CONFLICT (tenant_id, user_id) DO NOTHING;
