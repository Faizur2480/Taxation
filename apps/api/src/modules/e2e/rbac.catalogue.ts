export type GccCountryCode = 'AE' | 'SA' | 'QA' | 'BH' | 'OM' | 'KW';

export type RbacAction =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'prepare'
  | 'review'
  | 'approve'
  | 'submit'
  | 'export';

export type RbacScopeLevel =
  | 'GLOBAL'
  | 'TENANT'
  | 'COUNTRY'
  | 'CLIENT'
  | 'ENGAGEMENT';

export type RbacRoleCategory = 'PLATFORM' | 'FIRM' | 'CLIENT';

export interface CountrySeed {
  code: GccCountryCode;
  nameEn: string;
  nameAr: string;
  currency: string;
  taxAuthority: string;
  vatEnabled: boolean;
  citEnabled: boolean;
  zakatEnabled: boolean;
  exciseEnabled: boolean;
  tpEnabled: boolean;
  notes: string;
}

export interface ModuleSeed {
  id: string;
  groupName: string;
  groupLabelAr: string;
  nameEn: string;
  nameAr: string;
  description: string;
  actions: RbacAction[];
  sidebarRoutes: string[];
  isPlatformOnly?: boolean;
  defaultCountries: GccCountryCode[]; // Countries where module is active by default
}

export interface CountryRoleTemplate {
  roleCode: string;
  nameEn: string;
  nameAr: string;
  category: RbacRoleCategory;
  scopeLevel: RbacScopeLevel;
  description: string;
  // Permissions granted by default using `<module>.<action>` notation
  permissions: string[];
}

export const ALL_GCC_COUNTRIES: GccCountryCode[] = ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'];

export const RBAC_COUNTRIES: CountrySeed[] = [
  {
    code: 'AE',
    nameEn: 'United Arab Emirates',
    nameAr: 'الإمارات العربية المتحدة',
    currency: 'AED',
    taxAuthority: 'FTA (EmaraTax)',
    vatEnabled: true,
    citEnabled: true,
    zakatEnabled: false,
    exciseEnabled: true,
    tpEnabled: true,
    notes: 'VAT (5%), Federal Corporate Tax (9% / QFZP), Excise, Transfer Pricing.',
  },
  {
    code: 'SA',
    nameEn: 'Saudi Arabia',
    nameAr: 'المملكة العربية السعودية',
    currency: 'SAR',
    taxAuthority: 'ZATCA',
    vatEnabled: true,
    citEnabled: true,
    zakatEnabled: true,
    exciseEnabled: true,
    tpEnabled: true,
    notes: 'VAT (15%), Zakat (2.5%), Corporate Tax (20%), Excise, Transfer Pricing, Fatoora.',
  },
  {
    code: 'QA',
    nameEn: 'Qatar',
    nameAr: 'دولة قطر',
    currency: 'QAR',
    taxAuthority: 'GTA (Dhareeba)',
    vatEnabled: false,
    citEnabled: true,
    zakatEnabled: false,
    exciseEnabled: true,
    tpEnabled: true,
    notes: 'Income Tax (10%), Excise, TP. VAT disabled by default pending enactment.',
  },
  {
    code: 'BH',
    nameEn: 'Bahrain',
    nameAr: 'مملكة البحرين',
    currency: 'BHD',
    taxAuthority: 'NBR',
    vatEnabled: true,
    citEnabled: false,
    zakatEnabled: false,
    exciseEnabled: true,
    tpEnabled: false,
    notes: 'VAT (10%), Excise. Broad CIT/Zakat disabled by default unless activated for DMTT.',
  },
  {
    code: 'OM',
    nameEn: 'Oman',
    nameAr: 'سلطنة عُمان',
    currency: 'OMR',
    taxAuthority: 'OTA',
    vatEnabled: true,
    citEnabled: true,
    zakatEnabled: false,
    exciseEnabled: true,
    tpEnabled: false,
    notes: 'VAT (5%), Corporate Tax (15%), Excise.',
  },
  {
    code: 'KW',
    nameEn: 'Kuwait',
    nameAr: 'دولة الكويت',
    currency: 'KWD',
    taxAuthority: 'MoF (Tax Dept)',
    vatEnabled: false,
    citEnabled: true,
    zakatEnabled: true,
    exciseEnabled: false,
    tpEnabled: false,
    notes: 'Foreign CIT / Kuwait Zakat obligations; VAT & Excise disabled by default.',
  },
];

export const PLATFORM_SUPER_ADMIN_ROLE = {
  code: 'PLATFORM_SUPER_ADMIN',
  nameEn: 'Platform Super Admin',
  nameAr: 'المشرف الأعلى للمنصة',
  scopeLevel: 'GLOBAL' as RbacScopeLevel,
  description:
    'Global platform administration: tenant provisioning, subscriptions, country activation, monitoring, and security policies. Does not automatically grant access to confidential client tax documents.',
  permissions: [
    'platform.tenants.read',
    'platform.tenants.create',
    'platform.tenants.update',
    'platform.tenants.delete',
    'platform.subscriptions.read',
    'platform.subscriptions.update',
    'platform.global_settings.read',
    'platform.global_settings.update',
    'platform.monitoring.read',
    'platform.monitoring.export',
    'platform.security_policies.read',
    'platform.security_policies.update',
    'country_config.read',
    'country_config.update',
    'audit_logs.read',
    'audit_logs.export',
    'users.read',
    'roles.read',
    'roles.update',
    'plugin_manager.read',
    'plugin_manager.create',
    'plugin_manager.update',
    'plugin_manager.delete',
    'plugin_manager.approve',
    'erp_connections.read',
    'erp_connections.create',
    'erp_connections.update',
    'erp_connections.delete',
    'accounting_integrations.read',
    'accounting_integrations.create',
    'accounting_integrations.update',
    'accounting_integrations.delete',
    'gov_integrations.read',
    'gov_integrations.create',
    'gov_integrations.update',
  ],
};

export const RBAC_ACTIONS: RbacAction[] = [
  'read',
  'create',
  'update',
  'delete',
  'prepare',
  'review',
  'approve',
  'submit',
  'export',
];

const CRUD_EXPORT: RbacAction[] = ['read', 'create', 'update', 'delete', 'export'];
const FULL_TAX_ACTIONS: RbacAction[] = ['read', 'create', 'update', 'delete', 'prepare', 'review', 'approve', 'submit', 'export'];

export const RBAC_MODULE_CATALOGUE: ModuleSeed[] = [
  // Administration
  { id: 'firm_settings', groupName: 'Administration', groupLabelAr: 'الإدارة', nameEn: 'Firm Settings', nameAr: 'إعدادات المكتب', description: 'Tenant profile, operating model, and entity preferences.', actions: ['read', 'update'], sidebarRoutes: ['companies', 'entities'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'users', groupName: 'Administration', groupLabelAr: 'الإدارة', nameEn: 'Users', nameAr: 'المستخدمون', description: 'User directory, invitations, and account status.', actions: ['read', 'create', 'update', 'delete'], sidebarRoutes: ['settings'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'roles', groupName: 'Administration', groupLabelAr: 'الإدارة', nameEn: 'Roles & Permissions', nameAr: 'الأدوار والصلاحيات', description: 'Country-wise roles, permission matrices, and scoped assignments.', actions: ['read', 'create', 'update', 'delete', 'export'], sidebarRoutes: ['settings'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'country_config', groupName: 'Administration', groupLabelAr: 'الإدارة', nameEn: 'Country Configuration', nameAr: 'إعدادات الدول', description: 'Activate/deactivate GCC jurisdiction modules and tax rules.', actions: ['read', 'update'], sidebarRoutes: ['regulatory', 'settings'], defaultCountries: ALL_GCC_COUNTRIES },

  // Client Management
  { id: 'clients', groupName: 'Client Management', groupLabelAr: 'إدارة العملاء', nameEn: 'Clients', nameAr: 'العملاء', description: 'Client portfolio, legal details, and lifecycle status.', actions: CRUD_EXPORT, sidebarRoutes: ['clients'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'client_onboarding', groupName: 'Client Management', groupLabelAr: 'إدارة العملاء', nameEn: 'Client Onboarding', nameAr: 'تأهيل العملاء', description: 'Structured intake checklists and activation workflows.', actions: ['read', 'create', 'update', 'review', 'approve'], sidebarRoutes: ['clients'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'kyc', groupName: 'Client Management', groupLabelAr: 'إدارة العملاء', nameEn: 'KYC', nameAr: 'اعرف عميلك', description: 'Beneficial ownership, AML screening, and compliance sign-off.', actions: ['read', 'create', 'update', 'review', 'approve', 'export'], sidebarRoutes: ['clients', 'risk-center'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'client_groups', groupName: 'Client Management', groupLabelAr: 'إدارة العملاء', nameEn: 'Client Groups', nameAr: 'مجموعات العملاء', description: 'Holding structures, tax groups, and related entities.', actions: CRUD_EXPORT, sidebarRoutes: ['clients', 'companies'], defaultCountries: ALL_GCC_COUNTRIES },

  // Engagement Management
  { id: 'engagements', groupName: 'Engagement Management', groupLabelAr: 'إدارة التعاقدات', nameEn: 'Engagements', nameAr: 'التعاقدات', description: 'Engagement letters, scopes, and fee arrangements.', actions: ['read', 'create', 'update', 'delete', 'review', 'approve'], sidebarRoutes: ['engagements'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'service_requests', groupName: 'Engagement Management', groupLabelAr: 'إدارة التعاقدات', nameEn: 'Service Requests', nameAr: 'طلبات الخدمة', description: 'Inbound tax and advisory service requests.', actions: ['read', 'create', 'update', 'review', 'approve'], sidebarRoutes: ['engagements'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'assignments', groupName: 'Engagement Management', groupLabelAr: 'إدارة التعاقدات', nameEn: 'Assignments', nameAr: 'التكليفات', description: 'Staffing allocations across clients and engagements.', actions: ['read', 'create', 'update', 'delete'], sidebarRoutes: ['engagements', 'tasks-timesheets'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'tasks', groupName: 'Engagement Management', groupLabelAr: 'إدارة التعاقدات', nameEn: 'Tasks', nameAr: 'المهام', description: 'Task queues, timesheets, and deliverable tracking.', actions: ['read', 'create', 'update', 'delete', 'review'], sidebarRoutes: ['tasks-timesheets'], defaultCountries: ALL_GCC_COUNTRIES },

  // Tax Operations
  { id: 'vat', groupName: 'Tax Operations', groupLabelAr: 'العمليات الضريبية', nameEn: 'VAT', nameAr: 'ضريبة القيمة المضافة', description: 'VAT classification, reverse charge, calculation, and returns.', actions: FULL_TAX_ACTIONS, sidebarRoutes: ['tax-vat', 'tax-workspace', 'tax-precheck', 'live-workflow'], defaultCountries: ['AE', 'SA', 'BH', 'OM'] },
  { id: 'cit', groupName: 'Tax Operations', groupLabelAr: 'العمليات الضريبية', nameEn: 'Corporate Tax', nameAr: 'ضريبة الشركات', description: 'CIT provision, adjustments, QFZP checks, and filings.', actions: FULL_TAX_ACTIONS, sidebarRoutes: ['tax-cit', 'tax-workspace', 'tax-pe', 'tax-treaties'], defaultCountries: ['AE', 'SA', 'QA', 'OM', 'KW'] },
  { id: 'zakat', groupName: 'Tax Operations', groupLabelAr: 'العمليات الضريبية', nameEn: 'Zakat', nameAr: 'الزكاة', description: 'Zakat base computation and statutory disclosures.', actions: FULL_TAX_ACTIONS, sidebarRoutes: ['tax-cit', 'tax-workspace'], defaultCountries: ['SA', 'KW'] },
  { id: 'excise', groupName: 'Tax Operations', groupLabelAr: 'العمليات الضريبية', nameEn: 'Excise Tax', nameAr: 'الضريبة الانتقائية', description: 'Excise goods declarations and stock reconciliations.', actions: FULL_TAX_ACTIONS, sidebarRoutes: ['tax-workspace'], defaultCountries: ['AE', 'SA', 'QA', 'BH', 'OM'] },
  { id: 'tp', groupName: 'Tax Operations', groupLabelAr: 'العمليات الضريبية', nameEn: 'Transfer Pricing', nameAr: 'التسعير التحويلي', description: 'Local File, Master File, CbCR, and arm’s-length benchmarking.', actions: FULL_TAX_ACTIONS, sidebarRoutes: ['tax-tp', 'tax-workspace'], defaultCountries: ['AE', 'SA', 'QA'] },

  // Compliance
  { id: 'tax_calendar', groupName: 'Compliance', groupLabelAr: 'الامتثال', nameEn: 'Tax Calendar', nameAr: 'التقويم الضريبي', description: 'Statutory deadlines and automated filing reminders.', actions: ['read', 'create', 'update', 'export'], sidebarRoutes: ['compliance'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'returns', groupName: 'Compliance', groupLabelAr: 'الامتثال', nameEn: 'Returns', nameAr: 'الإقرارات', description: 'Draft tax return packages and supporting schedules.', actions: FULL_TAX_ACTIONS, sidebarRoutes: ['compliance', 'live-workflow'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'filing', groupName: 'Compliance', groupLabelAr: 'الامتثال', nameEn: 'Filing', nameAr: 'تقديم الإقرارات', description: 'Final authority submission and tracking (separate from approval).', actions: ['read', 'prepare', 'review', 'approve', 'submit', 'export'], sidebarRoutes: ['compliance', 'live-workflow'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'assessments', groupName: 'Compliance', groupLabelAr: 'الامتثال', nameEn: 'Assessments', nameAr: 'التقييمات الضريبية', description: 'Authority inquiries, audits, and reconsideration requests.', actions: ['read', 'create', 'update', 'review', 'submit', 'export'], sidebarRoutes: ['compliance'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'penalties', groupName: 'Compliance', groupLabelAr: 'الامتثال', nameEn: 'Penalties', nameAr: 'الغرامات', description: 'Penalty notices, waivers, and exposure tracking.', actions: ['read', 'create', 'update', 'review', 'approve', 'export'], sidebarRoutes: ['compliance', 'risk-center'], defaultCountries: ALL_GCC_COUNTRIES },

  // Finance
  { id: 'billing', groupName: 'Finance', groupLabelAr: 'المالية', nameEn: 'Billing', nameAr: 'الفوترة', description: 'Engagement billing schedules and fee approvals.', actions: ['read', 'create', 'update', 'approve', 'export'], sidebarRoutes: ['billing'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'invoices', groupName: 'Finance', groupLabelAr: 'المالية', nameEn: 'Invoices', nameAr: 'الفواتير', description: 'Extracted and issued invoices with e-invoicing metadata.', actions: ['read', 'create', 'update', 'delete', 'approve', 'export'], sidebarRoutes: ['invoices', 'transactions', 'accounts-receivable'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'payments', groupName: 'Finance', groupLabelAr: 'المالية', nameEn: 'Payments', nameAr: 'المدفوعات', description: 'Tax and vendor payment tracking and reconciliation.', actions: ['read', 'create', 'update', 'approve', 'export'], sidebarRoutes: ['banking', 'accounts-payable'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'expenses', groupName: 'Finance', groupLabelAr: 'المالية', nameEn: 'Expenses', nameAr: 'المصروفات', description: 'Ledger expenses, journals, and deductibility review.', actions: ['read', 'create', 'update', 'review', 'approve', 'export'], sidebarRoutes: ['accounting', 'journals', 'transactions'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'receivables', groupName: 'Finance', groupLabelAr: 'المالية', nameEn: 'Receivables', nameAr: 'الذمم المدينة', description: 'Accounts receivable aging and collections.', actions: ['read', 'create', 'update', 'export'], sidebarRoutes: ['accounts-receivable', 'accounting'], defaultCountries: ALL_GCC_COUNTRIES },

  // Documents
  { id: 'documents', groupName: 'Documents', groupLabelAr: 'المستندات', nameEn: 'Document Management', nameAr: 'إدارة المستندات', description: 'Encrypted document vault, uploads, and OCR ingestion.', actions: ['read', 'create', 'update', 'delete', 'approve', 'export'], sidebarRoutes: ['documents'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'certificates', groupName: 'Documents', groupLabelAr: 'المستندات', nameEn: 'Official Certificates', nameAr: 'الشهادات الرسمية', description: 'Official bilingual (EN/AR) tax certificates with company seal and signature attestation.', actions: ['read', 'create', 'update', 'approve', 'export'], sidebarRoutes: ['certificates'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'evidence', groupName: 'Documents', groupLabelAr: 'المستندات', nameEn: 'Evidence', nameAr: 'الأدلة', description: 'SHA-256 linked audit evidence packs and legal holds.', actions: ['read', 'create', 'review', 'approve', 'export'], sidebarRoutes: ['documents', 'live-workflow'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'doc_approvals', groupName: 'Documents', groupLabelAr: 'المستندات', nameEn: 'Approvals', nameAr: 'اعتماد المستندات', description: 'Sign-off workflows for finalized tax documents.', actions: ['read', 'review', 'approve'], sidebarRoutes: ['workflows'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'templates', groupName: 'Documents', groupLabelAr: 'المستندات', nameEn: 'Templates', nameAr: 'القوالب', description: 'Standardized filing templates and correspondence packs.', actions: ['read', 'create', 'update', 'delete'], sidebarRoutes: ['documents'], defaultCountries: ALL_GCC_COUNTRIES },

  // Advisory
  { id: 'advisory_requests', groupName: 'Advisory', groupLabelAr: 'الاستشارات', nameEn: 'Advisory Requests', nameAr: 'طلبات الاستشارة', description: 'Technical tax inquiries and scoping.', actions: ['read', 'create', 'update', 'review'], sidebarRoutes: ['ai-copilot', 'ai-employees'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'cases', groupName: 'Advisory', groupLabelAr: 'الاستشارات', nameEn: 'Cases', nameAr: 'القضايا والملفات', description: 'Tax controversy and technical opinion case management.', actions: ['read', 'create', 'update', 'review', 'approve', 'export'], sidebarRoutes: ['clients', 'regulatory'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'recommendations', groupName: 'Advisory', groupLabelAr: 'الاستشارات', nameEn: 'Recommendations', nameAr: 'التوصيات', description: 'AI-assisted and SME-reviewed tax recommendations.', actions: ['read', 'create', 'update', 'review', 'approve', 'export'], sidebarRoutes: ['ai-copilot', 'scenarios'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'correspondence', groupName: 'Advisory', groupLabelAr: 'الاستشارات', nameEn: 'Correspondence', nameAr: 'المراسلات', description: 'Formal client and authority correspondence logs.', actions: ['read', 'create', 'update', 'export'], sidebarRoutes: ['notifications-center'], defaultCountries: ALL_GCC_COUNTRIES },

  // Reporting
  { id: 'client_reports', groupName: 'Reporting', groupLabelAr: 'التقارير', nameEn: 'Client Reports', nameAr: 'تقارير العملاء', description: 'Client-facing executive summaries and status packs.', actions: ['read', 'create', 'export'], sidebarRoutes: ['reports'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'tax_reports', groupName: 'Reporting', groupLabelAr: 'التقارير', nameEn: 'Tax Reports', nameAr: 'التقارير الضريبية', description: 'VAT drafts, CIT schedules, and reconciliation statements.', actions: ['read', 'create', 'review', 'approve', 'export'], sidebarRoutes: ['reports', 'live-workflow'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'management_reports', groupName: 'Reporting', groupLabelAr: 'التقارير', nameEn: 'Management Reports', nameAr: 'تقارير الإدارة', description: 'Practice KPIs, utilization, and revenue analytics.', actions: ['read', 'export'], sidebarRoutes: ['reports', 'practice-analytics', 'dashboard'], defaultCountries: ALL_GCC_COUNTRIES },

  // Integrations
  { id: 'plugin_manager', groupName: 'Integrations', groupLabelAr: 'التكاملات', nameEn: 'Plugin Manager', nameAr: 'مدير الموصلات', description: 'GCC-wide connector lifecycle, credentials, webhooks, and approvals (no export).', actions: ['read', 'create', 'update', 'delete', 'approve'], sidebarRoutes: ['integrations'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'erp_connections', groupName: 'Integrations', groupLabelAr: 'التكاملات', nameEn: 'ERP Connections', nameAr: 'ربط أنظمة ERP', description: 'SAP, Oracle, Dynamics, and NetSuite connectors.', actions: ['read', 'create', 'update', 'delete'], sidebarRoutes: ['integrations'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'accounting_integrations', groupName: 'Integrations', groupLabelAr: 'التكاملات', nameEn: 'Accounting Integrations', nameAr: 'تكاملات المحاسبة', description: 'Odoo, Zoho, Xero, and QuickBooks sync.', actions: ['read', 'create', 'update', 'delete'], sidebarRoutes: ['integrations'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'gov_integrations', groupName: 'Integrations', groupLabelAr: 'التكاملات', nameEn: 'Government Integrations', nameAr: 'التكاملات الحكومية', description: 'ZATCA Fatoora, EmaraTax, Dhareeba, and NBR gateways.', actions: ['read', 'create', 'update', 'submit'], sidebarRoutes: ['integrations', 'mobile-app'], defaultCountries: ALL_GCC_COUNTRIES },

  // Governance
  { id: 'audit_logs', groupName: 'Governance', groupLabelAr: 'الحوكمة', nameEn: 'Audit Logs', nameAr: 'سجلات التدقيق', description: 'Immutable hash-chained audit trail across all actions.', actions: ['read', 'export'], sidebarRoutes: ['risk-center'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'approval_workflows', groupName: 'Governance', groupLabelAr: 'الحوكمة', nameEn: 'Approval Workflows', nameAr: 'مسارات الاعتماد', description: 'Multi-stage SoD approval rules and sign-off queues.', actions: ['read', 'create', 'update', 'review', 'approve'], sidebarRoutes: ['workflows', 'live-workflow'], defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'risk_monitoring', groupName: 'Governance', groupLabelAr: 'الحوكمة', nameEn: 'Risk & Compliance Monitoring', nameAr: 'مراقبة المخاطر والامتثال', description: 'Risk scoring, penalty monitoring, and policy alerts.', actions: ['read', 'create', 'update', 'review', 'approve', 'export'], sidebarRoutes: ['risk-center'], defaultCountries: ALL_GCC_COUNTRIES },

  // Platform (Global Super Admin scope only)
  { id: 'platform_tenants', groupName: 'Platform', groupLabelAr: 'المنصة', nameEn: 'Tenants', nameAr: 'المؤسسات المستأجرة', description: 'Provision, suspend, and manage tenant organizations.', actions: ['read', 'create', 'update', 'delete'], sidebarRoutes: ['settings'], isPlatformOnly: true, defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'platform_subscriptions', groupName: 'Platform', groupLabelAr: 'المنصة', nameEn: 'Subscriptions', nameAr: 'الاشتراكات', description: 'Control tenant module subscription entitlements.', actions: ['read', 'update'], sidebarRoutes: ['settings'], isPlatformOnly: true, defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'platform_global_settings', groupName: 'Platform', groupLabelAr: 'المنصة', nameEn: 'Global Settings', nameAr: 'الإعدادات العامة', description: 'Global platform configuration and defaults.', actions: ['read', 'update'], sidebarRoutes: ['settings'], isPlatformOnly: true, defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'platform_monitoring', groupName: 'Platform', groupLabelAr: 'المنصة', nameEn: 'Platform Monitoring', nameAr: 'مراقبة المنصة', description: 'Health, uptime, and platform operations telemetry.', actions: ['read', 'export'], sidebarRoutes: ['settings'], isPlatformOnly: true, defaultCountries: ALL_GCC_COUNTRIES },
  { id: 'platform_security_policies', groupName: 'Platform', groupLabelAr: 'المنصة', nameEn: 'Security Policies', nameAr: 'سياسات الأمان', description: 'MFA, password, session, and data-residency policies.', actions: ['read', 'update'], sidebarRoutes: ['settings'], isPlatformOnly: true, defaultCountries: ALL_GCC_COUNTRIES },
];

// Reusable permission bundles
const FIRM_ADMIN_PERMS = [
  'firm_settings.read', 'firm_settings.update',
  'users.read', 'users.create', 'users.update', 'users.delete',
  'roles.read', 'roles.create', 'roles.update', 'roles.export',
  'country_config.read',
  'clients.read', 'clients.create', 'clients.update', 'clients.export',
  'client_onboarding.read', 'client_onboarding.approve',
  'kyc.read', 'kyc.approve',
  'client_groups.read', 'client_groups.create', 'client_groups.update',
  'engagements.read', 'engagements.create', 'engagements.update', 'engagements.approve',
  'assignments.read', 'assignments.create', 'assignments.update', 'assignments.delete',
  'tasks.read', 'tasks.create', 'tasks.update',
  'billing.read', 'billing.create', 'billing.update', 'billing.approve', 'billing.export',
  'invoices.read', 'payments.read', 'expenses.read', 'receivables.read',
  'documents.read', 'certificates.read', 'certificates.create', 'certificates.update', 'certificates.approve', 'certificates.export', 'evidence.read', 'doc_approvals.read', 'templates.read', 'templates.create', 'templates.update',
  'tax_calendar.read', 'returns.read', 'filing.read', 'assessments.read', 'penalties.read',
  'client_reports.read', 'tax_reports.read', 'management_reports.read', 'management_reports.export',
  'plugin_manager.read', 'plugin_manager.create', 'plugin_manager.update', 'plugin_manager.delete', 'plugin_manager.approve',
  'erp_connections.read', 'erp_connections.create', 'erp_connections.update', 'erp_connections.delete',
  'accounting_integrations.read', 'accounting_integrations.create', 'accounting_integrations.update', 'accounting_integrations.delete',
  'gov_integrations.read', 'gov_integrations.create', 'gov_integrations.update',
  'audit_logs.read', 'audit_logs.export',
  'approval_workflows.read', 'approval_workflows.create', 'approval_workflows.update',
  'risk_monitoring.read', 'risk_monitoring.export',
];

const TAX_PARTNER_PERMS = [
  'clients.read', 'clients.create', 'clients.update', 'clients.export',
  'client_onboarding.read', 'client_onboarding.review', 'client_onboarding.approve',
  'kyc.read', 'kyc.review', 'kyc.approve',
  'client_groups.read', 'client_groups.update',
  'engagements.read', 'engagements.create', 'engagements.update', 'engagements.review', 'engagements.approve',
  'service_requests.read', 'service_requests.review', 'service_requests.approve',
  'assignments.read', 'assignments.create', 'assignments.update',
  'tasks.read', 'tasks.review',
  'vat.read', 'vat.review', 'vat.approve', 'vat.submit', 'vat.export',
  'cit.read', 'cit.review', 'cit.approve', 'cit.submit', 'cit.export',
  'zakat.read', 'zakat.review', 'zakat.approve', 'zakat.submit', 'zakat.export',
  'excise.read', 'excise.review', 'excise.approve', 'excise.submit', 'excise.export',
  'tp.read', 'tp.review', 'tp.approve', 'tp.submit', 'tp.export',
  'tax_calendar.read', 'returns.read', 'returns.review', 'returns.approve', 'returns.export',
  'filing.read', 'filing.review', 'filing.approve', 'filing.submit', 'filing.export',
  'assessments.read', 'assessments.review', 'assessments.submit', 'assessments.export',
  'penalties.read', 'penalties.review', 'penalties.approve', 'penalties.export',
  'billing.read', 'billing.approve', 'invoices.read', 'receivables.read',
  'documents.read', 'documents.approve', 'certificates.read', 'certificates.approve', 'certificates.export', 'evidence.read', 'evidence.approve', 'doc_approvals.read', 'doc_approvals.approve',
  'advisory_requests.read', 'cases.read', 'cases.review', 'cases.approve', 'recommendations.read', 'recommendations.approve', 'correspondence.read',
  'client_reports.read', 'client_reports.export', 'tax_reports.read', 'tax_reports.approve', 'tax_reports.export', 'management_reports.read', 'management_reports.export',
  'audit_logs.read', 'approval_workflows.read', 'approval_workflows.review', 'approval_workflows.approve',
  'risk_monitoring.read', 'risk_monitoring.review', 'risk_monitoring.approve', 'risk_monitoring.export',
];

const TAX_MANAGER_PERMS = [
  'clients.read', 'clients.update', 'client_onboarding.read', 'kyc.read', 'kyc.review',
  'engagements.read', 'engagements.create', 'engagements.update', 'engagements.review',
  'service_requests.read', 'service_requests.review', 'assignments.read', 'assignments.create', 'assignments.update',
  'tasks.read', 'tasks.create', 'tasks.update', 'tasks.review',
  'vat.read', 'vat.prepare', 'vat.update', 'vat.review', 'vat.approve', 'vat.export',
  'cit.read', 'cit.prepare', 'cit.update', 'cit.review', 'cit.approve', 'cit.export',
  'zakat.read', 'zakat.prepare', 'zakat.update', 'zakat.review', 'zakat.approve', 'zakat.export',
  'excise.read', 'excise.prepare', 'excise.update', 'excise.review', 'excise.export',
  'tp.read', 'tp.prepare', 'tp.update', 'tp.review', 'tp.export',
  'tax_calendar.read', 'tax_calendar.update', 'returns.read', 'returns.prepare', 'returns.review', 'returns.approve', 'returns.export',
  'filing.read', 'filing.prepare', 'filing.review', 'filing.export',
  'assessments.read', 'assessments.create', 'assessments.update', 'assessments.review',
  'penalties.read', 'penalties.review',
  'documents.read', 'documents.create', 'documents.update', 'certificates.read', 'certificates.create', 'certificates.update', 'certificates.export', 'evidence.read', 'evidence.create', 'evidence.review', 'doc_approvals.read', 'doc_approvals.review',
  'advisory_requests.read', 'cases.read', 'cases.update', 'cases.review', 'recommendations.read', 'recommendations.create', 'recommendations.review', 'correspondence.read',
  'client_reports.read', 'client_reports.create', 'client_reports.export', 'tax_reports.read', 'tax_reports.create', 'tax_reports.review', 'tax_reports.export',
  'approval_workflows.read', 'approval_workflows.review', 'risk_monitoring.read', 'risk_monitoring.review',
];

const TAX_ADVISOR_PERMS = [
  'clients.read', 'engagements.read', 'service_requests.read', 'tasks.read', 'tasks.update',
  'vat.read', 'vat.prepare', 'vat.update', 'cit.read', 'cit.prepare', 'cit.update', 'zakat.read', 'zakat.prepare', 'tp.read', 'tp.prepare',
  'tax_calendar.read', 'returns.read', 'returns.prepare',
  'documents.read', 'documents.create', 'certificates.read', 'certificates.export', 'evidence.read', 'evidence.create',
  'advisory_requests.read', 'advisory_requests.create', 'advisory_requests.update',
  'cases.read', 'cases.create', 'cases.update',
  'recommendations.read', 'recommendations.create', 'recommendations.update',
  'correspondence.read', 'correspondence.create',
  'client_reports.read', 'tax_reports.read', 'risk_monitoring.read',
];

const TAX_ANALYST_PERMS = [
  'clients.read', 'engagements.read', 'tasks.read', 'tasks.update',
  'vat.read', 'vat.prepare', 'cit.read', 'cit.prepare', 'zakat.read', 'zakat.prepare',
  'tax_calendar.read', 'returns.read', 'returns.prepare',
  'documents.read', 'documents.create', 'certificates.read', 'certificates.export', 'evidence.read', 'evidence.create',
  'invoices.read', 'expenses.read', 'tax_reports.read',
];

const FILING_OFFICER_PERMS = [
  'clients.read', 'engagements.read', 'tasks.read', 'tasks.update',
  'vat.read', 'cit.read', 'zakat.read', 'excise.read',
  'tax_calendar.read', 'tax_calendar.update',
  'returns.read', 'returns.prepare', 'returns.submit', 'returns.export',
  'filing.read', 'filing.prepare', 'filing.submit', 'filing.export',
  'assessments.read', 'assessments.submit', 'penalties.read',
  'documents.read', 'documents.create', 'certificates.read', 'certificates.create', 'certificates.export', 'evidence.read', 'evidence.create',
  'gov_integrations.read', 'gov_integrations.submit',
  'correspondence.read', 'correspondence.create',
  'tax_reports.read', 'tax_reports.export',
];

const CRM_PERMS = [
  'clients.read', 'clients.create', 'clients.update', 'clients.export',
  'client_onboarding.read', 'client_onboarding.create', 'client_onboarding.update',
  'kyc.read', 'kyc.create', 'kyc.update',
  'client_groups.read', 'client_groups.create', 'client_groups.update',
  'engagements.read', 'engagements.create', 'service_requests.read', 'service_requests.create',
  'billing.read', 'invoices.read', 'receivables.read',
  'correspondence.read', 'correspondence.create', 'client_reports.read', 'documents.read', 'certificates.read', 'certificates.export',
];

const DOC_CONTROLLER_PERMS = [
  'clients.read', 'engagements.read', 'tasks.read',
  'documents.read', 'documents.create', 'documents.update', 'documents.delete', 'documents.export',
  'certificates.read', 'certificates.create', 'certificates.update', 'certificates.export',
  'evidence.read', 'evidence.create', 'evidence.export',
  'doc_approvals.read', 'templates.read', 'templates.create', 'templates.update', 'templates.delete',
  'correspondence.read', 'correspondence.create',
];

const INTERNAL_AUDITOR_PERMS = [
  'clients.read', 'client_groups.read', 'engagements.read', 'assignments.read', 'kyc.read',
  'vat.read', 'vat.review', 'cit.read', 'cit.review', 'zakat.read', 'zakat.review', 'excise.read', 'tp.read',
  'tax_calendar.read', 'returns.read', 'returns.review', 'filing.read', 'assessments.read', 'penalties.read',
  'invoices.read', 'payments.read', 'expenses.read', 'receivables.read',
  'documents.read', 'certificates.read', 'certificates.export', 'evidence.read', 'evidence.review', 'doc_approvals.read',
  'client_reports.read', 'tax_reports.read', 'tax_reports.export', 'management_reports.read',
  'audit_logs.read', 'audit_logs.export',
  'approval_workflows.read', 'approval_workflows.review',
  'risk_monitoring.read', 'risk_monitoring.review', 'risk_monitoring.export',
];

const CLIENT_ADMIN_PERMS = [
  'firm_settings.read', 'users.read', 'users.create', 'users.update',
  'engagements.read', 'service_requests.read', 'service_requests.create',
  'vat.read', 'cit.read', 'zakat.read', 'tax_calendar.read', 'returns.read', 'filing.read',
  'invoices.read', 'payments.read', 'expenses.read', 'receivables.read',
  'documents.read', 'documents.create', 'documents.update', 'certificates.read', 'certificates.export', 'evidence.read', 'doc_approvals.read', 'doc_approvals.approve',
  'advisory_requests.read', 'advisory_requests.create', 'correspondence.read',
  'client_reports.read', 'client_reports.export', 'tax_reports.read', 'tax_reports.export',
  'approval_workflows.read', 'approval_workflows.approve',
];

const CLIENT_FINANCE_PERMS = [
  'engagements.read', 'vat.read', 'cit.read', 'zakat.read', 'tax_calendar.read', 'returns.read', 'filing.read',
  'invoices.read', 'invoices.create', 'payments.read', 'expenses.read', 'receivables.read',
  'documents.read', 'documents.create', 'certificates.read', 'certificates.export', 'evidence.read',
  'client_reports.read', 'tax_reports.read', 'tax_reports.export',
];

const CLIENT_VIEWER_PERMS = [
  'engagements.read', 'vat.read', 'cit.read', 'zakat.read', 'tax_calendar.read', 'returns.read', 'filing.read',
  'documents.read', 'certificates.read', 'certificates.export', 'client_reports.read', 'tax_reports.read',
];

const CLIENT_APPROVER_PERMS = [
  'engagements.read', 'vat.read', 'vat.review', 'vat.approve', 'cit.read', 'cit.review', 'cit.approve',
  'zakat.read', 'zakat.review', 'zakat.approve',
  'tax_calendar.read', 'returns.read', 'returns.review', 'returns.approve', 'filing.read',
  'documents.read', 'certificates.read', 'certificates.approve', 'certificates.export', 'doc_approvals.read', 'doc_approvals.approve',
  'approval_workflows.read', 'approval_workflows.approve',
  'client_reports.read', 'tax_reports.read',
];

function baseCommonRoles(): CountryRoleTemplate[] {
  return [
    { roleCode: 'FIRM_ADMIN', nameEn: 'Firm Admin', nameAr: 'مدير المكتب', category: 'FIRM', scopeLevel: 'COUNTRY', description: 'Administers users, roles, clients, and settings strictly within the assigned country and tenant.', permissions: FIRM_ADMIN_PERMS },
    { roleCode: 'TAX_PARTNER_DIRECTOR', nameEn: 'Tax Partner / Director', nameAr: 'شريك / مدير الضرائب', category: 'FIRM', scopeLevel: 'COUNTRY', description: 'Final technical reviewer, approver, and filing authority across assigned country portfolios.', permissions: TAX_PARTNER_PERMS },
    { roleCode: 'TAX_MANAGER', nameEn: 'Tax Manager', nameAr: 'مدير ضرائب', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Manages client engagements, reviews filings, and coordinates tax teams.', permissions: TAX_MANAGER_PERMS },
    { roleCode: 'TAX_ADVISOR', nameEn: 'Tax Advisor', nameAr: 'مستشار ضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Delivers technical advisory, cases, and recommendations for assigned clients.', permissions: TAX_ADVISOR_PERMS },
    { roleCode: 'TAX_ANALYST', nameEn: 'Tax Analyst', nameAr: 'محلل ضريبي', category: 'FIRM', scopeLevel: 'ENGAGEMENT', description: 'Prepares computations, schedules, and drafts inside assigned tax workspaces.', permissions: TAX_ANALYST_PERMS },
  ];
}

function tailCommonRoles(): CountryRoleTemplate[] {
  return [
    { roleCode: 'CLIENT_RELATIONSHIP_MANAGER', nameEn: 'Client Relationship Manager', nameAr: 'مدير علاقات العملاء', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Owns client onboarding, KYC, engagements, and service requests.', permissions: CRM_PERMS },
    { roleCode: 'DOCUMENT_CONTROLLER', nameEn: 'Document Controller', nameAr: 'مراقب المستندات', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Maintains vault records, evidence indexing, and filing templates.', permissions: DOC_CONTROLLER_PERMS },
    { roleCode: 'INTERNAL_REVIEWER_AUDITOR', nameEn: 'Internal Reviewer / Auditor', nameAr: 'مراجع / مدقق داخلي', category: 'FIRM', scopeLevel: 'COUNTRY', description: 'Read-only assurance, audit-trail review, and risk verification.', permissions: INTERNAL_AUDITOR_PERMS },
    { roleCode: 'CLIENT_ADMIN', nameEn: 'Client Admin', nameAr: 'مدير العميل', category: 'CLIENT', scopeLevel: 'CLIENT', description: 'Administers client-side users and oversees own-organization filings.', permissions: CLIENT_ADMIN_PERMS },
    { roleCode: 'CLIENT_FINANCE_USER', nameEn: 'Client Finance User', nameAr: 'مستخدم مالي للعميل', category: 'CLIENT', scopeLevel: 'CLIENT', description: 'Uploads invoices/documents and views own-organization financial tax data.', permissions: CLIENT_FINANCE_PERMS },
    { roleCode: 'CLIENT_VIEWER', nameEn: 'Client Viewer', nameAr: 'مشاهد العميل', category: 'CLIENT', scopeLevel: 'CLIENT', description: 'Strict read-only visibility into own-organization reports and filings.', permissions: CLIENT_VIEWER_PERMS },
    { roleCode: 'CLIENT_APPROVER', nameEn: 'Client Approver', nameAr: 'معتمد العميل', category: 'CLIENT', scopeLevel: 'CLIENT', description: 'Reviews and approves finalized tax returns and deliverables for own organization.', permissions: CLIENT_APPROVER_PERMS },
  ];
}

export function getCountryRoleCatalogue(countryCode: GccCountryCode): CountryRoleTemplate[] {
  const head = baseCommonRoles();
  const tail = tailCommonRoles();

  if (countryCode === 'AE') {
    return [
      ...head,
      { roleCode: 'VAT_SPECIALIST', nameEn: 'VAT Specialist', nameAr: 'أخصائي ضريبة القيمة المضافة', category: 'FIRM', scopeLevel: 'CLIENT', description: 'UAE FTA VAT 201 returns, reverse charge, and input recovery specialist.', permissions: ['clients.read', 'engagements.read', 'vat.read', 'vat.prepare', 'vat.update', 'vat.review', 'vat.export', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'CORPORATE_TAX_SPECIALIST', nameEn: 'Corporate Tax Specialist', nameAr: 'أخصائي ضريبة الشركات', category: 'FIRM', scopeLevel: 'CLIENT', description: 'UAE Federal Corporate Tax (9%) and QFZP eligibility specialist.', permissions: ['clients.read', 'engagements.read', 'cit.read', 'cit.prepare', 'cit.update', 'cit.review', 'cit.export', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TRANSFER_PRICING_SPECIALIST', nameEn: 'Transfer Pricing Specialist', nameAr: 'أخصائي التسعير التحويلي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'UAE TP disclosure, Local File, and Master File specialist.', permissions: ['clients.read', 'engagements.read', 'tp.read', 'tp.prepare', 'tp.update', 'tp.review', 'tp.export', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TAX_FILING_COMPLIANCE_OFFICER', nameEn: 'Tax Filing & Compliance Officer', nameAr: 'مسؤول التقديم والامتثال الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'EmaraTax portal submission, deadlines, and assessment tracking.', permissions: FILING_OFFICER_PERMS },
      ...tail,
    ];
  }

  if (countryCode === 'SA') {
    return [
      ...head,
      { roleCode: 'VAT_ZAKAT_SPECIALIST', nameEn: 'VAT & Zakat Specialist', nameAr: 'أخصائي القيمة المضافة والزكاة', category: 'FIRM', scopeLevel: 'CLIENT', description: 'ZATCA VAT (15%), Fatoora compliance, and Zakat base specialist.', permissions: ['clients.read', 'engagements.read', 'vat.read', 'vat.prepare', 'vat.update', 'vat.review', 'vat.export', 'zakat.read', 'zakat.prepare', 'zakat.update', 'zakat.review', 'zakat.export', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'CORPORATE_TAX_SPECIALIST', nameEn: 'Corporate Tax Specialist', nameAr: 'أخصائي ضريبة الشركات', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Saudi CIT (20%) and mixed Saudi/foreign ownership tax specialist.', permissions: ['clients.read', 'engagements.read', 'cit.read', 'cit.prepare', 'cit.update', 'cit.review', 'cit.export', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TRANSFER_PRICING_SPECIALIST', nameEn: 'Transfer Pricing Specialist', nameAr: 'أخصائي التسعير التحويلي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'ZATCA TP bylaws, disclosure form, and benchmarking specialist.', permissions: ['clients.read', 'engagements.read', 'tp.read', 'tp.prepare', 'tp.update', 'tp.review', 'tp.export', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TAX_FILING_COMPLIANCE_OFFICER', nameEn: 'Tax Filing & Compliance Officer', nameAr: 'مسؤول التقديم والامتثال الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'ZATCA portal filing, objections, and compliance deadline management.', permissions: FILING_OFFICER_PERMS },
      ...tail,
    ];
  }

  if (countryCode === 'QA') {
    return [
      ...head,
      { roleCode: 'TAX_COMPLIANCE_SPECIALIST', nameEn: 'Tax Compliance Specialist', nameAr: 'أخصائي الامتثال الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Qatar GTA Dhareeba income tax and compliance specialist.', permissions: ['clients.read', 'engagements.read', 'cit.read', 'cit.prepare', 'cit.update', 'cit.review', 'excise.read', 'excise.prepare', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TAX_FILING_OFFICER', nameEn: 'Tax Filing Officer', nameAr: 'مسؤول التقديم الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Dhareeba return submission and statutory deadline tracking.', permissions: FILING_OFFICER_PERMS },
      ...tail,
    ];
  }

  if (countryCode === 'BH') {
    return [
      ...head,
      { roleCode: 'VAT_SPECIALIST', nameEn: 'VAT Specialist', nameAr: 'أخصائي ضريبة القيمة المضافة', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Bahrain NBR VAT (10%) and excise compliance specialist.', permissions: ['clients.read', 'engagements.read', 'vat.read', 'vat.prepare', 'vat.update', 'vat.review', 'vat.export', 'excise.read', 'excise.prepare', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TAX_FILING_OFFICER', nameEn: 'Tax Filing Officer', nameAr: 'مسؤول التقديم الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'NBR portal submission, assessments, and payment tracking.', permissions: FILING_OFFICER_PERMS },
      ...tail,
    ];
  }

  if (countryCode === 'OM') {
    return [
      ...head,
      { roleCode: 'VAT_CORPORATE_TAX_SPECIALIST', nameEn: 'VAT & Corporate Tax Specialist', nameAr: 'أخصائي القيمة المضافة وضريبة الشركات', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Oman OTA VAT (5%) and Corporate Income Tax (15%) specialist.', permissions: ['clients.read', 'engagements.read', 'vat.read', 'vat.prepare', 'vat.update', 'vat.review', 'vat.export', 'cit.read', 'cit.prepare', 'cit.update', 'cit.review', 'cit.export', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
      { roleCode: 'TAX_FILING_OFFICER', nameEn: 'Tax Filing Officer', nameAr: 'مسؤول التقديم الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'OTA portal filing, deadlines, and assessment follow-up.', permissions: FILING_OFFICER_PERMS },
      ...tail,
    ];
  }

  // KW
  return [
    ...head,
    { roleCode: 'TAX_COMPLIANCE_SPECIALIST', nameEn: 'Tax Compliance Specialist', nameAr: 'أخصائي الامتثال الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'Kuwait MoF tax compliance, Zakat, and foreign entity reporting specialist.', permissions: ['clients.read', 'engagements.read', 'cit.read', 'cit.prepare', 'cit.update', 'cit.review', 'zakat.read', 'zakat.prepare', 'zakat.update', 'tax_calendar.read', 'returns.read', 'returns.prepare', 'documents.read', 'documents.create', 'evidence.read', 'tax_reports.read'] },
    { roleCode: 'TAX_FILING_OFFICER', nameEn: 'Tax Filing Officer', nameAr: 'مسؤول التقديم الضريبي', category: 'FIRM', scopeLevel: 'CLIENT', description: 'MoF return submission and tax clearance tracking.', permissions: FILING_OFFICER_PERMS },
    ...tail,
  ];
}

// Canonical 16-role -> compatible default RBAC country/platform role mapping
export const LEGACY_ROLE_BRIDGE_MAP: Record<string, string> = {
  SUPER_ADMIN: 'PLATFORM_SUPER_ADMIN',
  COMPANY_ADMIN: 'FIRM_ADMIN',
  CFO: 'TAX_PARTNER_DIRECTOR',
  TAX_DIRECTOR: 'TAX_PARTNER_DIRECTOR',
  PRACTICE_MANAGER: 'FIRM_ADMIN',
  TAX_MANAGER: 'TAX_MANAGER',
  SENIOR_TAX_CONSULTANT: 'TAX_ADVISOR',
  TAX_CONSULTANT: 'TAX_ADVISOR',
  FINANCE_MANAGER: 'TAX_MANAGER',
  ACCOUNTANT: 'TAX_ANALYST',
  COMPLIANCE_OFFICER: 'TAX_FILING_COMPLIANCE_OFFICER',
  AUDITOR: 'INTERNAL_REVIEWER_AUDITOR',
  CLIENT_RELATIONSHIP_MANAGER: 'CLIENT_RELATIONSHIP_MANAGER',
  OPERATIONS_EXECUTIVE: 'DOCUMENT_CONTROLLER',
  EMPLOYEE: 'CLIENT_FINANCE_USER',
  CLIENT_USER: 'CLIENT_VIEWER',
};

export const ACTION_LABELS: Record<RbacAction, { en: string; ar: string }> = {
  read: { en: 'Read', ar: 'عرض' },
  create: { en: 'Create', ar: 'إنشاء' },
  update: { en: 'Update', ar: 'تعديل' },
  delete: { en: 'Delete', ar: 'حذف' },
  prepare: { en: 'Prepare', ar: 'إعداد' },
  review: { en: 'Review', ar: 'مراجعة' },
  approve: { en: 'Approve', ar: 'اعتماد' },
  submit: { en: 'Submit', ar: 'تقديم' },
  export: { en: 'Export', ar: 'تصدير' },
};
