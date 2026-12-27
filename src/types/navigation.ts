export type WorkspaceMode = 'practice' | 'business';

export type AppRoute =
  | 'live-workflow'
  | 'dashboard'
  | 'tax-precheck'
  | 'clients'
  | 'engagements'
  | 'tasks-timesheets'
  | 'billing'
  | 'ai-employees'
  | 'practice-analytics'
  | 'companies'
  | 'entities'
  | 'accounting'
  | 'journals'
  | 'accounts-payable'
  | 'accounts-receivable'
  | 'banking'
  | 'tax-workspace'
  | 'transactions'
  | 'workflows'
  | 'tax-cit'
  | 'tax-vat'
  | 'tax-wht'
  | 'tax-tp'
  | 'tax-pe'
  | 'tax-treaties'
  | 'compliance'
  | 'risk-center'
  | 'contracts'
  | 'invoices'
  | 'documents'
  | 'certificates'
  | 'scenarios'
  | 'regulatory'
  | 'ai-copilot'
  | 'mobile-app'
  | 'notifications-center'
  | 'reports'
  | 'integrations'
  | 'settings'
  | 'design-system'
  | 'api-gateway'
  | 'test-runner'
  | 'adrs';

export type RouteCategory =
  | 'overview'
  | 'structure'
  | 'tax-engine'
  | 'risk-compliance'
  | 'documents-scenarios'
  | 'system';

export interface NavItemConfig {
  id: AppRoute;
  labelEn: string;
  labelAr: string;
  category: RouteCategory;
  iconName: string;
  badge?: string;
  badgeType?: 'neutral' | 'warning' | 'critical' | 'success';
  requiredPermission?: string;
  descriptionEn: string;
  descriptionAr: string;
}

export interface WorkspaceNavEntry {
  id: AppRoute;
  labelEn: string;
  labelAr: string;
  iconName: string;
  requiredPermission?: string;
}

export const PRACTICE_NAV_ENTRIES: WorkspaceNavEntry[] = [
  { id: 'dashboard', labelEn: 'Command Center', labelAr: 'مركز القيادة', iconName: 'Activity' },
  { id: 'clients', labelEn: 'Client Portfolio', labelAr: 'محفظة العملاء', iconName: 'Users' },
  { id: 'engagements', labelEn: 'Engagements', labelAr: 'التعاقدات والمشاريع', iconName: 'Briefcase' },
  { id: 'tasks-timesheets', labelEn: 'Tasks & Timesheets', labelAr: 'المهام وساعات العمل', iconName: 'Clock' },
  { id: 'billing', labelEn: 'Billing', labelAr: 'الفوترة والتحصيل', iconName: 'Receipt' },
  { id: 'documents', labelEn: 'Documents', labelAr: 'المستندات والأدلة', iconName: 'Archive' },
  { id: 'compliance', labelEn: 'Compliance', labelAr: 'الامتثال النظامي', iconName: 'Calendar' },
  { id: 'ai-employees', labelEn: 'AI Employees', labelAr: 'الموظفون الرقميون', iconName: 'Cpu' },
  { id: 'practice-analytics', labelEn: 'Practice Analytics', labelAr: 'تحليلات الممارسة', iconName: 'PieChart' },
];

export const BUSINESS_NAV_ENTRIES: WorkspaceNavEntry[] = [
  { id: 'dashboard', labelEn: 'Command Center', labelAr: 'مركز القيادة', iconName: 'Activity' },
  { id: 'companies', labelEn: 'Company Workspace', labelAr: 'مساحة الشركة', iconName: 'Building2' },
  { id: 'accounting', labelEn: 'General Ledger', labelAr: 'دفتر الأستاذ العام', iconName: 'BookOpen' },
  { id: 'journals', labelEn: 'Journals', labelAr: 'قيود اليومية', iconName: 'FileSpreadsheet' },
  { id: 'accounts-payable', labelEn: 'Accounts Payable', labelAr: 'الذمم الدائنة', iconName: 'ArrowUpRight' },
  { id: 'accounts-receivable', labelEn: 'Accounts Receivable', labelAr: 'الذمم المدينة', iconName: 'ArrowDownLeft' },
  { id: 'banking', labelEn: 'Banking', labelAr: 'البنوك والتسويات', iconName: 'Landmark' },
  { id: 'reports', labelEn: 'Financial Reports', labelAr: 'التقارير المالية', iconName: 'PieChart' },
  { id: 'tax-workspace', labelEn: 'Tax Workspace', labelAr: 'مساحة الضرائب', iconName: 'Scale' },
  { id: 'compliance', labelEn: 'Compliance Calendar', labelAr: 'تقويم الامتثال', iconName: 'Calendar' },
  { id: 'documents', labelEn: 'Documents', labelAr: 'المستندات', iconName: 'Archive' },
  { id: 'ai-copilot', labelEn: 'AI Finance Copilot', labelAr: 'المساعد المالي الذكي', iconName: 'Cpu' },
];

export const PLATFORM_NAV_ENTRIES: WorkspaceNavEntry[] = [
  { id: 'live-workflow', labelEn: 'Live E2E Workflow', labelAr: 'التدفق المباشر', iconName: 'ShieldCheck' },
  { id: 'tax-precheck', labelEn: 'Tax Pre-Check', labelAr: 'الفحص المسبق', iconName: 'Scale' },
  { id: 'transactions', labelEn: 'Ledger Transactions', labelAr: 'المعاملات', iconName: 'TableProperties' },
  { id: 'workflows', labelEn: 'Approvals Queue', labelAr: 'الموافقات', iconName: 'CheckSquare' },
  { id: 'risk-center', labelEn: 'Risk Register', labelAr: 'سجل المخاطر', iconName: 'ShieldAlert' },
  { id: 'regulatory', labelEn: 'Regulatory Hub', labelAr: 'التغييرات التشريعية', iconName: 'Globe' },
  { id: 'scenarios', labelEn: 'Scenario Modeler', labelAr: 'محاكي السيناريوهات', iconName: 'Layers' },
  { id: 'notifications-center', labelEn: 'Notifications Queue', labelAr: 'مركز الإشعارات', iconName: 'Bell' },
  { id: 'integrations', labelEn: 'ERP Integrations', labelAr: 'ربط الأنظمة', iconName: 'Network' },
  { id: 'mobile-app', labelEn: 'Mobile Companion', labelAr: 'تطبيق الهاتف', iconName: 'Smartphone' },
  { id: 'settings', labelEn: 'Access & Security', labelAr: 'الوصول والأمان', iconName: 'Lock', requiredPermission: 'admin:all' },
  { id: 'design-system', labelEn: 'Design System', labelAr: 'نظام التصميم', iconName: 'Palette' },
];

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'live-workflow',
    labelEn: 'Tax Workflow',
    labelAr: 'سير العمل الضريبي',
    category: 'overview',
    iconName: 'ShieldCheck',
    descriptionEn: 'Invoices, tax, approvals, and reports',
    descriptionAr: 'الفواتير والضرائب والاعتمادات والتقارير',
  },
  {
    id: 'dashboard',
    labelEn: 'Command Center',
    labelAr: 'مركز القيادة',
    category: 'overview',
    iconName: 'Activity',
    descriptionEn: 'Context-sensitive financial command center, deadlines & audit activity',
    descriptionAr: 'مركز القيادة التنفيذية والمواعيد النظامية وسجل التدقيق',
  },
  {
    id: 'tax-precheck',
    labelEn: 'Tax Pre-Check Engine',
    labelAr: 'الفحص الضريبي المسبق',
    category: 'overview',
    iconName: 'Scale',
    badge: '12-Stage',
    badgeType: 'success',
    descriptionEn: '12-stage GCC tax pre-check and audit trace',
    descriptionAr: 'فحص ضريبي من 12 مرحلة وسجل تدقيق',
  },
  {
    id: 'ai-copilot',
    labelEn: 'AI Finance Copilot',
    labelAr: 'المساعد المالي الذكي',
    category: 'overview',
    iconName: 'Cpu',
    descriptionEn: 'Statutory intelligence, rationale trace & human approval gates',
    descriptionAr: 'ذكاء تشريعي حتمي مع توثيق المراجع وبوابات الاعتماد البشري',
  },
  {
    id: 'ai-employees',
    labelEn: 'AI Employees',
    labelAr: 'الموظفون الرقميون',
    category: 'overview',
    iconName: 'Cpu',
    descriptionEn: 'Assigned autonomous review assistants, queues & exception supervision',
    descriptionAr: 'المساعدون الرقميون والمهام الحالية والإشراف على الاستثناءات',
  },
  {
    id: 'clients',
    labelEn: 'Client Portfolio',
    labelAr: 'محفظة العملاء',
    category: 'structure',
    iconName: 'Users',
    descriptionEn: 'Advisory client directory, engagements, tax residency & KYC',
    descriptionAr: 'دليل العملاء الاستشاريين والتعاقدات والإقامة الضريبية',
  },
  {
    id: 'engagements',
    labelEn: 'Engagements',
    labelAr: 'التعاقدات والمشاريع',
    category: 'structure',
    iconName: 'Briefcase',
    descriptionEn: 'Active advisory engagements, scope deliverables & partner ownership',
    descriptionAr: 'التعاقدات النشطة ونطاق العمل ومسؤولية الشركاء',
  },
  {
    id: 'tasks-timesheets',
    labelEn: 'Tasks & Timesheets',
    labelAr: 'المهام وساعات العمل',
    category: 'structure',
    iconName: 'Clock',
    descriptionEn: 'Statutory workstreams, billable hours & team capacity tracking',
    descriptionAr: 'ساعات العمل المسجلة والمهام النظامية ومتابعة الإنجاز',
  },
  {
    id: 'billing',
    labelEn: 'Billing',
    labelAr: 'الفوترة والتحصيل',
    category: 'structure',
    iconName: 'Receipt',
    descriptionEn: 'Retainer schedules, fee invoices & collections oversight',
    descriptionAr: 'جداول الأتعاب والفواتير والتحصيل المالي',
  },
  {
    id: 'practice-analytics',
    labelEn: 'Practice Analytics',
    labelAr: 'تحليلات الممارسة',
    category: 'documents-scenarios',
    iconName: 'PieChart',
    descriptionEn: 'Client mix, jurisdiction workload, filing timeliness & realization metrics',
    descriptionAr: 'توزيع العملاء وأعباء الدول ومعدلات الالتزام بالمواعيد',
  },
  {
    id: 'companies',
    labelEn: 'Company Workspace',
    labelAr: 'مساحة الشركة والمجموعات',
    category: 'structure',
    iconName: 'Building2',
    descriptionEn: 'Parent corporate groups, legal entities & commercial registers',
    descriptionAr: 'المجموعات القابضة، الكيانات القانونية والسجلات التجارية',
  },
  {
    id: 'entities',
    labelEn: 'Legal Entities',
    labelAr: 'الكيانات القانونية',
    category: 'structure',
    iconName: 'FolderTree',
    descriptionEn: 'GCC operating entities, free zones & TIN registrations',
    descriptionAr: 'الكيانات التشغيلية، المناطق الحرة والتسجيلات الضريبية',
  },
  {
    id: 'accounting',
    labelEn: 'General Ledger',
    labelAr: 'دفتر الأستاذ العام',
    category: 'structure',
    iconName: 'BookOpen',
    descriptionEn: 'Chart of accounts, balanced journals, periods & trial balance',
    descriptionAr: 'دليل الحسابات، القيود اليومية المتوازنة، الفترات وميزان المراجعة',
  },
  {
    id: 'journals',
    labelEn: 'Journals',
    labelAr: 'قيود اليومية',
    category: 'structure',
    iconName: 'FileSpreadsheet',
    descriptionEn: 'Draft, pending, and posted double-entry journal vouchers',
    descriptionAr: 'مسودات وقيود اليومية المزدوجة المرحلة والمعلقة',
  },
  {
    id: 'accounts-payable',
    labelEn: 'Accounts Payable',
    labelAr: 'الذمم الدائنة',
    category: 'structure',
    iconName: 'ArrowUpRight',
    descriptionEn: 'Vendor bills, WHT checks, payment batches & aging summary',
    descriptionAr: 'فواتير الموردين وفحص الاستقطاع وجدولة المدفوعات',
  },
  {
    id: 'accounts-receivable',
    labelEn: 'Accounts Receivable',
    labelAr: 'الذمم المدينة',
    category: 'structure',
    iconName: 'ArrowDownLeft',
    descriptionEn: 'Customer invoices, VAT output reconciliation & collections aging',
    descriptionAr: 'فواتير العملاء ومطابقة ضريبة المخرجات وأعمار الديون',
  },
  {
    id: 'banking',
    labelEn: 'Banking',
    labelAr: 'البنوك والتسويات',
    category: 'structure',
    iconName: 'Landmark',
    descriptionEn: 'Cash balances, treasury accounts & bank reconciliation controls',
    descriptionAr: 'الأرصدة النقدية وحسابات الخزينة والتسويات البنكية',
  },
  {
    id: 'tax-workspace',
    labelEn: 'Tax Workspace',
    labelAr: 'مساحة الضرائب',
    category: 'tax-engine',
    iconName: 'Scale',
    descriptionEn: 'Unified GCC tax obligations, VAT, CIT, WHT, TP, PE & treaties hub',
    descriptionAr: 'بوابة موحدة لضريبة القيمة المضافة والشركات والاستقطاع والتسعير التحويلي',
  },
  {
    id: 'transactions',
    labelEn: 'Ledger Transactions',
    labelAr: 'سجل المعاملات والمدفوعات',
    category: 'structure',
    iconName: 'TableProperties',
    descriptionEn: 'Cross-border ledger, payments & withholding triggers',
    descriptionAr: 'المعاملات العابرة للحدود واستقطاعات الضريبة',
  },
  {
    id: 'workflows',
    labelEn: 'Workflow & Approvals',
    labelAr: 'سير العمل والموافقات',
    category: 'risk-compliance',
    iconName: 'CheckSquare',
    descriptionEn: 'Multi-tier approvals, tasks, escalations & separation of duties',
    descriptionAr: 'موافقات متعددة المستويات، المهام، التصعيد وفصل الصلاحيات',
  },
  {
    id: 'tax-cit',
    labelEn: 'Corporate Tax (CIT)',
    labelAr: 'ضريبة دخل الشركات',
    category: 'tax-engine',
    iconName: 'Scale',
    descriptionEn: 'UAE 9%, KSA 20%, Qatar 10%, Oman 15% & Pillar 2 GloBE',
    descriptionAr: 'ضريبة الشركات في الإمارات والسعودية وقطر والحد الأدنى العالمي',
  },
  {
    id: 'tax-vat',
    labelEn: 'Value Added Tax (VAT)',
    labelAr: 'ضريبة القيمة المضافة',
    category: 'tax-engine',
    iconName: 'FileCheck',
    descriptionEn: 'GCC VAT filings, reverse charges & input apportionment',
    descriptionAr: 'إقرارات القيمة المضافة، آلية الاحتساب العكسي والخصم النسبي',
  },
  {
    id: 'tax-wht',
    labelEn: 'Withholding Tax (WHT)',
    labelAr: 'ضريبة الاستقطاع',
    category: 'tax-engine',
    iconName: 'DollarSign',
    descriptionEn: 'Cross-border royalties, management fees & treaty relief',
    descriptionAr: 'استقطاع الأرباح والفوائد وعقود الخدمات والإعفاءات',
  },
  {
    id: 'tax-tp',
    labelEn: 'Transfer Pricing',
    labelAr: 'التسعير التحويلي',
    category: 'tax-engine',
    iconName: 'GitBranch',
    descriptionEn: 'Master/Local files, CbCR reporting & arm’s length ranges',
    descriptionAr: 'الملف الرئيسي والمحلي، تقارير الدول ونطاقات مبدأ السعر المحايد',
  },
  {
    id: 'tax-pe',
    labelEn: 'Permanent Estab. (PE)',
    labelAr: 'المنشأة الدائمة',
    category: 'tax-engine',
    iconName: 'MapPin',
    descriptionEn: 'Physical & service PE presence day count tracking',
    descriptionAr: 'تتبع الحضور الفعلي وأيام تقديم الخدمات ومخاطر المنشأة الدائمة',
  },
  {
    id: 'tax-treaties',
    labelEn: 'Tax Treaties (DTT)',
    labelAr: 'الاتفاقيات الضريبية الثنائية',
    category: 'tax-engine',
    iconName: 'Globe',
    descriptionEn: 'Double tax avoidance treaties & MLI provisions',
    descriptionAr: 'اتفاقيات تفادي الازدواج الضريبي وأحكام المعاهدة متعددة الأطراف',
  },
  {
    id: 'compliance',
    labelEn: 'Compliance Calendar',
    labelAr: 'تقويم الامتثال النظامي',
    category: 'risk-compliance',
    iconName: 'Calendar',
    descriptionEn: 'ZATCA, FTA, GTA & NBR filing calendar and return tracking',
    descriptionAr: 'مواعيد إقرارات هيئة الزكاة والضرائب والجمارك والجهات الخليجية',
  },
  {
    id: 'risk-center',
    labelEn: 'Risk Intelligence',
    labelAr: 'مركز المخاطر الضريبية',
    category: 'risk-compliance',
    iconName: 'ShieldAlert',
    descriptionEn: 'Real-time GCC tax audit exposure & compliance heatmaps',
    descriptionAr: 'خرائط الحرارة والتعرض للتدقيق والغرامات الضريبية المحتملة',
  },
  {
    id: 'contracts',
    labelEn: 'Contract Tax Clauses',
    labelAr: 'بنود العقود الضريبية',
    category: 'risk-compliance',
    iconName: 'FileText',
    descriptionEn: 'Gross-up liability, reverse charge & tax indemnities',
    descriptionAr: 'بنود التكفل بالضريبة والتعويض والمسؤولية الضريبية',
  },
  {
    id: 'invoices',
    labelEn: 'E-Invoicing & Stamping',
    labelAr: 'الفاتورة الإلكترونية والختم',
    category: 'risk-compliance',
    iconName: 'CheckSquare',
    descriptionEn: 'ZATCA Phase 2 cryptographic verification & FTA validation',
    descriptionAr: 'التحقق المشفر لفواتير زاتكا المرحلة الثانية ومتطلبات الإمارات',
  },
  {
    id: 'documents',
    labelEn: 'Evidence Vault',
    labelAr: 'خزينة الأدلة والوثائق',
    category: 'documents-scenarios',
    iconName: 'Archive',
    descriptionEn: 'Audit trails, tax certificates & financial declarations',
    descriptionAr: 'الأدلة الثبوتية، الشهادات الضريبية والقوائم المالية المدققة',
  },
  {
    id: 'certificates',
    labelEn: 'Official Certificates',
    labelAr: 'الشهادات الرسمية',
    category: 'documents-scenarios',
    iconName: 'FileBadge',
    descriptionEn: 'Bilingual (EN/AR) official certificates attested with company seal & signature',
    descriptionAr: 'شهادات رسمية ثنائية اللغة موثقة بختم الشركة والتوقيع المعتمد',
  },
  {
    id: 'scenarios',
    labelEn: 'Digital Tax Twin',
    labelAr: 'التوأم الضريبي الرقمي',
    category: 'documents-scenarios',
    iconName: 'Layers',
    descriptionEn: 'What-if restructuring, Pillar 2 top-up & supply chain model',
    descriptionAr: 'محاكاة إعادة الهيكلة، ضريبة الحد الأدنى وسلاسل التوريد',
  },
  {
    id: 'mobile-app',
    labelEn: 'Mobile App Simulator',
    labelAr: 'محاكي تطبيق الهاتف',
    category: 'overview',
    iconName: 'Smartphone',
    descriptionEn: 'Interactive React Native & Expo mobile client, biometrics, pre-check & approvals',
    descriptionAr: 'تطبيق الهاتف الذكي التفاعلي مع التحقق البيومتري والموافقات',
  },
  {
    id: 'regulatory',
    labelEn: 'Regulatory Hub',
    labelAr: 'محرك التغييرات التشريعية',
    category: 'risk-compliance',
    iconName: 'Scale',
    descriptionEn: 'GCC tax law monitoring, version diffing, rule & contract impact assessments',
    descriptionAr: 'رصد تعديلات القوانين الضريبية الخليجية ومقارنة الإصدارات ومطابقة العقود',
  },
  {
    id: 'notifications-center',
    labelEn: 'Notification Queue',
    labelAr: 'مركز الإشعارات والمهام',
    category: 'system',
    iconName: 'Bell',
    descriptionEn: 'Asynchronous notification queue, deep links & tenant delivery matrix',
    descriptionAr: 'قوائم الإرسال غير المتزامنة، الروابط العميقة وإعدادات الإشعارات',
  },
  {
    id: 'reports',
    labelEn: 'Financial Reports',
    labelAr: 'التقارير المالية والضريبية',
    category: 'documents-scenarios',
    iconName: 'PieChart',
    descriptionEn: 'Tax liability packs, trial balance exports & statutory summaries',
    descriptionAr: 'حزم الالتزامات الضريبية وميزان المراجعة والتقارير التنفيذية',
  },
  {
    id: 'integrations',
    labelEn: 'ERP Integrations',
    labelAr: 'الربط مع أنظمة المؤسسة',
    category: 'system',
    iconName: 'Network',
    descriptionEn: 'SAP S/4HANA, Oracle, Dynamics 365 & Tax Authority APIs',
    descriptionAr: 'الربط مع ساب وأوراكل وميكروسوفت وبوابات الضرائب الحكومية',
  },
  {
    id: 'settings',
    labelEn: 'Access & Security',
    labelAr: 'الإعدادات والأمان',
    category: 'system',
    iconName: 'Lock',
    requiredPermission: 'admin:all',
    descriptionEn: 'Multi-tenant settings, RBAC roles, MFA & audit logs',
    descriptionAr: 'إعدادات المؤسسة، صلاحيات المستخدمين، التحقق الثنائي وسجل العمليات',
  },
  {
    id: 'design-system',
    labelEn: 'Design System',
    labelAr: 'نظام التصميم والمكونات',
    category: 'system',
    iconName: 'Palette',
    descriptionEn: 'Enterprise tokens, component showcase & design matrix',
    descriptionAr: 'محددات التصميم، مكتبة المكونات ومصفوفة الواجهات',
  },
];

export const FINANCIAL_PERIODS = [
  { id: '2026-FY', labelEn: 'FY 2026', labelAr: 'السنة المالية 2026' },
  { id: '2026-Q4', labelEn: 'Q4 2026', labelAr: 'الربع الرابع 2026' },
  { id: '2026-Q3', labelEn: 'Q3 2026', labelAr: 'الربع الثالث 2026' },
  { id: '2026-Q2', labelEn: 'Q2 2026', labelAr: 'الربع الثاني 2026' },
  { id: '2025-FY', labelEn: 'FY 2025', labelAr: 'السنة المالية 2025' },
] as const;

export interface OrganizationTenant {
  id: string;
  nameEn: string;
  nameAr: string;
  country: string;
  flag: string;
  entityCount: number;
  currency: string;
  tier: 'Enterprise' | 'Holding Group' | 'Sovereign Fund';
  status: 'ACTIVE' | 'AUDIT_PENDING';
}

export const DEMO_ORGANIZATIONS: OrganizationTenant[] = [
  {
    id: 'tenant-gulf-holdings-000',
    nameEn: 'Gulf Holdings Group',
    nameAr: 'مجموعة الخليج القابضة',
    country: 'United Arab Emirates',
    flag: '🇦🇪',
    entityCount: 16,
    currency: 'AED',
    tier: 'Holding Group',
    status: 'ACTIVE',
  },
  {
    id: 'tenant-gcc-corp-001',
    nameEn: 'Al-Futtaim GCC Holdings Ltd.',
    nameAr: 'مجموعة الفطيم القابضة لدول مجلس التعاون',
    country: 'United Arab Emirates',
    flag: '🇦🇪',
    entityCount: 14,
    currency: 'AED',
    tier: 'Holding Group',
    status: 'ACTIVE',
  },
  {
    id: 'tenant-saudi-sovereign-002',
    nameEn: 'SABIC Industrial Investment Enterprise',
    nameAr: 'شركة سابك للاستثمار الصناعي والتجاري',
    country: 'Kingdom of Saudi Arabia',
    flag: '🇸🇦',
    entityCount: 22,
    currency: 'SAR',
    tier: 'Enterprise',
    status: 'ACTIVE',
  },
  {
    id: 'tenant-qatar-diar-003',
    nameEn: 'Qatari Diar Real Estate & Logistics Group',
    nameAr: 'مجموعة الديار القطرية للاستثمار العقاري واللوجستي',
    country: 'State of Qatar',
    flag: '🇶🇦',
    entityCount: 9,
    currency: 'QAR',
    tier: 'Holding Group',
    status: 'ACTIVE',
  },
  {
    id: 'tenant-kuwait-finance-004',
    nameEn: 'Kuwait Projects Investment Trust (KIPCO)',
    nameAr: 'شركة مشاريع الكويت الاستثمارية',
    country: 'State of Kuwait',
    flag: '🇰🇼',
    entityCount: 8,
    currency: 'KWD',
    tier: 'Enterprise',
    status: 'ACTIVE',
  },
];
