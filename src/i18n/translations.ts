export type Language = 'en' | 'ar';

export const TRANSLATIONS = {
  en: {
    // App Header & Branding
    platformName: 'GCC Business Tax',
    segmentBadge: 'Enterprise GCC Design System',
    platformSubtitle: 'Shared Architecture across Web, Mobile, Portals & AI Copilot',
    activeJurisdictions: '6 GCC Jurisdictions Active',
    languageSelector: 'Language',
    english: '🇺🇸 English',
    arabic: '🇸🇦 Arabic — العربية',

    // Navigation Tabs
    navDesignSystem: 'Design System & Showcase',
    navApiGateway: 'API Gateway (/api/v1)',
    navEntityList: 'Legal Entities (6)',
    navEntityDetail: 'Entity Profile',
    navCompanyList: 'Companies',
    navOwnershipCapTable: 'Ownership & Cap Table',
    navBranchManagement: 'Branch Management',
    navTaxRegistrations: 'Tax Registrations',
    navTestRunner: 'Test Verification',
    navAuthSecurity: 'Security & Personas',
    navADRs: 'ADR Records (12)',

    // Design System Specific
    dsTitle: 'Enterprise GCC Design System',
    dsSubtitle: 'Formal design constitution with tokens, explainable states, tabular numerals, and calm aesthetics',
    dsTokensTab: 'Tokens & Palette',
    dsComponentsTab: 'Component Showcase',
    dsTaxStepperTab: 'Tax Pre-Check Stepper',
    dsApprovalsTab: 'Approval Lifecycle',
    dsAICopilotTab: 'Enterprise AI UI',
    dsCommandPaletteTab: 'Command Palette (Cmd+K)',
    themeMode: 'Theme',
    densityMode: 'Density',
    light: 'Light',
    dark: 'Dark',
    comfortable: 'Comfortable',
    compact: 'Compact',

    // API Gateway & Modules
    apiModuleAuth: 'Authentication',
    apiModuleUsers: 'Users',
    apiModuleCompanies: 'Companies',
    apiModuleEntities: 'Entities',
    apiModuleBranches: 'Branches',
    apiModuleTransactions: 'Transactions',
    apiModuleTax: 'Tax Engine',
    apiModuleRisks: 'Risks',
    apiModuleDocuments: 'Documents',
    apiModuleCompliance: 'Compliance',
    apiModuleApprovals: 'Approvals',
    apiModuleNotifications: 'Notifications',

    // Actions & Buttons
    createCompany: 'Create Company',
    createEntity: 'Create Legal Entity',
    addBranch: 'Add Branch',
    addTaxRegistration: 'Add Tax Registration',
    addShareholder: 'Add Shareholder',
    saveChanges: 'Save Changes',
    cancel: 'Cancel',
    sendRequest: 'Send API Request',
    active: 'ACTIVE',
    suspended: 'SUSPENDED',
    inactive: 'INACTIVE',

    // Entity Profile Labels
    legalName: 'Legal Registered Name',
    tradeName: 'Trade Name',
    crNumber: 'Commercial Registration (CR)',
    crExpiry: 'CR Expiration Date',
    jurisdiction: 'Jurisdiction & Licensing Body',
    functionalCurrency: 'Functional Currency',
    financialYear: 'Fiscal Year Calendar',
    legalForm: 'Legal Form',
    freeZoneStatus: 'Free Zone Status',
    qualifyingFreeZonePerson: 'Qualifying Free Zone Person (0% CIT)',
    saudiShareholding: 'Saudi / GCC Shareholding (Zakat Base)',
    foreignShareholding: 'Foreign Shareholding (CIT Base)',

    // Tabs inside Entity Profile
    tabOverview: 'Overview & Profile',
    tabTaxRegs: 'Tax Registrations',
    tabBranches: 'Branches & Locations',
    tabOwnership: 'Ownership & UBOs',
    tabDirectors: 'Board & Signatories',
    tabActivities: 'ISIC4 Activities',

    // Cap Table & Ownership
    shareholderName: 'Shareholder / Partner Name',
    nationality: 'Nationality / Jurisdiction',
    shareholderType: 'Type',
    equityPercentage: 'Equity %',
    votingPercentage: 'Voting %',
    isUBO: 'UBO Status',
    totalEquity: 'Total Registered Equity',
    gccEquity: 'GCC / Local Equity',
    foreignEquity: 'Foreign Equity',
    capTableStatus: 'Cap Table Verification',
    capTableValid: '100.0% Validated',

    // Tax Registrations
    taxType: 'Tax Type',
    taxRegNumber: 'Registration Number (TIN / TRN)',
    authorityName: 'Tax Authority',
    effectiveDate: 'Effective Date',
    certificateDocument: 'Certificate Document',

    // Fictional Data Notice
    demoNotice: 'DEMO DATA — NOT TAX ADVICE',
    demoNoticeDesc: 'Fictional demo holding structure covering Qatar, UAE, Saudi Arabia, Bahrain, Oman, and Kuwait.',
  },

  ar: {
    // App Header & Branding
    platformName: 'منصة ضرائب الخليج',
    segmentBadge: 'نظام التصميم المؤسسي لدول الخليج',
    platformSubtitle: 'بنية مشتركة للويب وتطبيقات الجوال والمساعد الذكي والتقارير',
    activeJurisdictions: '6 دول خليجية نشطة',
    languageSelector: 'اللغة',
    english: '🇺🇸 English',
    arabic: '🇸🇦 Arabic — العربية',

    // Navigation Tabs
    navDesignSystem: 'نظام التصميم المؤسسي',
    navApiGateway: 'بوابة الـ API (/api/v1)',
    navEntityList: 'الكيانات القانونية (6)',
    navEntityDetail: 'ملف الكيان القانوني',
    navCompanyList: 'الشركات القابضة',
    navOwnershipCapTable: 'هيكل الملكية والمساهمين',
    navTaxRegistrations: 'التسجيلات الضريبية',
    navBranchManagement: 'إدارة الفروع والمواقع',
    navTestRunner: 'التحقق والاختبارات',
    navAuthSecurity: 'الأمان والأدوار',
    navADRs: 'قرارات الهيكلة (12)',

    // Design System Specific
    dsTitle: 'نظام التصميم المؤسسي الخليجي',
    dsSubtitle: 'دستور تصميمي متكامل يشمل الرموز والحالات التفسيرية والأرقام المجدولة والهدوء المالي',
    dsTokensTab: 'رموز الألوان والسمات',
    dsComponentsTab: 'معرض المكونات التفاعلية',
    dsTaxStepperTab: 'مسار الفحص الضريبي المسبق',
    dsApprovalsTab: 'دورة الموافقات والاعتماد',
    dsAICopilotTab: 'واجهة الذكاء الاصطناعي المؤسسي',
    dsCommandPaletteTab: 'لوحة الأوامر السريعة (Cmd+K)',
    themeMode: 'السمة',
    densityMode: 'كثافة البيانات',
    light: 'فاتح',
    dark: 'داكن',
    comfortable: 'مريح',
    compact: 'مدمج',

    // API Gateway & Modules
    apiModuleAuth: 'المصادقة والجلسات',
    apiModuleUsers: 'المستخدمون',
    apiModuleCompanies: 'الشركات',
    apiModuleEntities: 'الكيانات القانونية',
    apiModuleBranches: 'الفروع',
    apiModuleTransactions: 'المعاملات المالية',
    apiModuleTax: 'محرك الضرائب',
    apiModuleRisks: 'المخاطر الضريبية',
    apiModuleDocuments: 'المستندات والأدلة',
    apiModuleCompliance: 'الامتثال والمواعيد',
    apiModuleApprovals: 'سلسلة الموافقات',
    apiModuleNotifications: 'الإشعارات والتنبيهات',

    // Actions & Buttons
    createCompany: 'إنشاء شركة قابضة',
    createEntity: 'إضافة كيان قانوني',
    addBranch: 'إضافة فرع',
    addTaxRegistration: 'إضافة تسجيل ضريبي',
    addShareholder: 'إضافة مساهم',
    saveChanges: 'حفظ التعديلات',
    cancel: 'إلغاء',
    sendRequest: 'إرسال طلب الـ API',
    active: 'نشط',
    suspended: 'معلق',
    inactive: 'غير نشط',

    // Entity Profile Labels
    legalName: 'الاسم القانوني المسجل',
    tradeName: 'الاسم التجاري',
    crNumber: 'رقم السجل التجاري (CR)',
    crExpiry: 'تاريخ انتهاء السجل',
    jurisdiction: 'جهة الترخيص والاختصاص القضائي',
    functionalCurrency: 'العملة الوظيفية',
    financialYear: 'السنة المالية',
    legalForm: 'الشكل القانوني',
    freeZoneStatus: 'حالة المنطقة الحرة',
    qualifyingFreeZonePerson: 'شخص مؤهل في منطقة حرة (0% ضريبة شركات)',
    saudiShareholding: 'نسبة الملكية السعودية / الخليجية (وعاء الزكاة)',
    foreignShareholding: 'نسبة الملكية الأجنبية (وعاء ضريبة الدخل)',

    // Tabs inside Entity Profile
    tabOverview: 'نظرة عامة والملف',
    tabTaxRegs: 'التسجيلات الضريبية',
    tabBranches: 'الفروع والمواقع',
    tabOwnership: 'المساهمون والملكية',
    tabDirectors: 'مجلس الإدارة والمفوضين',
    tabActivities: 'الأنشطة الاقتصادية (ISIC4)',

    // Cap Table & Ownership
    shareholderName: 'اسم المساهم / الشريك',
    nationality: 'الجنسية / الدولة',
    shareholderType: 'النوع',
    equityPercentage: 'نسبة الحصة %',
    votingPercentage: 'نسبة التصويت %',
    isUBO: 'المستفيد الحقيقي (UBO)',
    totalEquity: 'إجمالي رأس المال المسجل',
    gccEquity: 'الملكية الخليجية / المحلية',
    foreignEquity: 'الملكية الأجنبية',
    capTableStatus: 'حالة جدول الحصص',
    capTableValid: 'مكتمل وموثق 100.0%',

    // Tax Registrations
    taxType: 'نوع الضريبة',
    taxRegNumber: 'الرقم الضريبي (TIN / TRN)',
    authorityName: 'الهيئة الضريبية',
    effectiveDate: 'تاريخ السريان',
    certificateDocument: 'شهادة التسجيل الضريبي',

    // Fictional Data Notice
    demoNotice: 'بيانات تجريبية — لا تعد استشارة ضريبية',
    demoNoticeDesc: 'هيكل تجريبي افتراضي يغطي قطر، الإمارات، السعودية، البحرين، عمان، والكويت.',
  },
};
