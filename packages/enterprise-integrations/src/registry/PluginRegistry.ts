import { PluginManifest } from '../types/PluginManifest';

/**
 * Approved GCC-Wide Enterprise Connector Catalogue.
 * Readiness tiers and per-country certification statuses are intentionally honest:
 * NO connector or authority integration is marked LIVE_CERTIFIED merely because a sandbox works.
 */
export const APPROVED_PLUGIN_MANIFESTS: PluginManifest[] = [
  // ---- ERP ----
  {
    id: 'plg-sap-s4hana',
    code: 'SAP_S4HANA',
    systemType: 'SAP_S4HANA',
    nameEn: 'SAP S/4HANA Finance Connector',
    nameAr: 'موصل SAP S/4HANA المالي',
    vendor: 'SAP SE',
    version: '1.2.0',
    category: 'ERP',
    descriptionEn:
      'Maps SAP ACDOCA / AP supplier invoice payloads into canonical GCC tax transactions with deterministic WHT & VAT pre-checks.',
    descriptionAr:
      'تحويل قيود وفواتير الموردين من SAP إلى معاملات ضريبية موحدة مع فحص مسبق حتمي للضريبة.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'ENTERPRISE',
    requiresApproval: true,
    meterUnit: 'sync_runs',
    compatibilityNote: 'SAP S/4HANA 2021+ OData v2/v4 contract',
    capabilities: ['GL_JOURNAL_IMPORT', 'AP_INVOICE_INGEST', 'WHT_PRECHECK_TRIGGER', 'MASTER_DATA_SYNC'],
    requiredPermissions: ['integration.manage', 'transaction.create', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Canonical mapping verified on sandbox payloads. Live SAP OData/RFC credentials are not connected.',
    readinessNoteAr:
      'تم التحقق من التحويل الموحد على بيانات اختبارية. لا يوجد اتصال مباشر ببيانات SAP الفعلية.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'OData Service URL', labelAr: 'رابط خدمة OData', type: 'url', required: true, placeholder: 'https://erp.example.com/sap/opu/odata/sap' },
      { key: 'companyCode', labelEn: 'SAP Company Code', labelAr: 'رمز الشركة في SAP', type: 'text', required: true, placeholder: '1000' },
      {
        key: 'syncMode',
        labelEn: 'Sync Mode',
        labelAr: 'نمط المزامنة',
        type: 'select',
        required: true,
        options: [
          { value: 'SANDBOX_SAMPLE', label: 'Sandbox Sample Batch' },
          { value: 'MANUAL_PUSH', label: 'Manual Payload Push' },
        ],
      },
    ],
    documentationRef: 'docs/integrations/sap-s4hana-contract',
  },
  {
    id: 'plg-oracle-erp',
    code: 'ORACLE_ERP_CLOUD',
    systemType: 'ORACLE_ERP_CLOUD',
    nameEn: 'Oracle Fusion ERP Cloud',
    nameAr: 'Oracle Fusion ERP السحابي',
    vendor: 'Oracle Corporation',
    version: '1.1.0',
    category: 'ERP',
    descriptionEn:
      'Ingests Fusion AP invoice batches and intercompany management fee postings into the canonical pre-check engine.',
    descriptionAr:
      'استيراد دفعات فواتير الموردين ورسوم الإدارة بين الشركات من Oracle Fusion إلى محرك الفحص المسبق.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'ENTERPRISE',
    requiresApproval: true,
    meterUnit: 'sync_runs',
    compatibilityNote: 'Oracle Fusion REST API 24A+',
    capabilities: ['AP_INVOICE_INGEST', 'WHT_PRECHECK_TRIGGER', 'MASTER_DATA_SYNC'],
    requiredPermissions: ['integration.manage', 'transaction.create', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Schema mapping and audit hashing verified on synthetic batches. Live Fusion REST credentials required for pilot.',
    readinessNoteAr:
      'تم التحقق من تحويل المخطط وبصمة التدقيق على بيانات اصطناعية. يتطلب بيانات اعتماد حقيقية للتجربة.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'Fusion REST Base URL', labelAr: 'رابط واجهة Fusion REST', type: 'url', required: true, placeholder: 'https://fa-example.oraclecloud.com/fscmRestApi' },
      { key: 'businessUnit', labelEn: 'Business Unit', labelAr: 'وحدة الأعمال', type: 'text', required: true, placeholder: 'GCC Holdings BU' },
      {
        key: 'syncMode',
        labelEn: 'Sync Mode',
        labelAr: 'نمط المزامنة',
        type: 'select',
        required: true,
        options: [
          { value: 'SANDBOX_SAMPLE', label: 'Sandbox Sample Batch' },
          { value: 'MANUAL_PUSH', label: 'Manual Payload Push' },
        ],
      },
    ],
    documentationRef: 'docs/integrations/oracle-fusion-contract',
  },
  {
    id: 'plg-dynamics-365',
    code: 'DYNAMICS_365',
    systemType: 'DYNAMICS_365',
    nameEn: 'Microsoft Dynamics 365 Finance',
    nameAr: 'Microsoft Dynamics 365 المالي',
    vendor: 'Microsoft',
    version: '1.0.0',
    category: 'ERP',
    descriptionEn:
      'Connects D365 vendor invoice journals and legal entity dimensions for cross-border GCC tax validation.',
    descriptionAr:
      'ربط قيود فواتير الموردين وأبعاد الكيانات القانونية من Dynamics 365 للتحقق الضريبي الخليجي.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'BUSINESS',
    requiresApproval: true,
    meterUnit: 'sync_runs',
    compatibilityNote: 'D365 Finance 10.0.38+',
    capabilities: ['GL_JOURNAL_IMPORT', 'AP_INVOICE_INGEST', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'transaction.create', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Canonical ingestion verified in sandbox mode. Live Azure AD OAuth2 app registration not connected.',
    readinessNoteAr:
      'تم التحقق من الاستيعاب الموحد في وضع المحاكاة. تطبيق Azure AD غير مرتبط حالياً.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'D365 Environment URL', labelAr: 'رابط بيئة D365', type: 'url', required: true, placeholder: 'https://org.operations.dynamics.com' },
      { key: 'dataAreaId', labelEn: 'Legal Entity (DataAreaId)', labelAr: 'الكيان القانوني (DataAreaId)', type: 'text', required: true, placeholder: 'uae1' },
    ],
    documentationRef: 'docs/integrations/dynamics-365-contract',
  },

  // ---- E-INVOICING & TAX AUTHORITIES (country-specific, never sharing assumed certification) ----
  {
    id: 'plg-zatca-fatoora',
    code: 'ZATCA_FATOORA',
    systemType: 'ZATCA_FATOORA',
    nameEn: 'ZATCA FATOORA Phase 2 (Readiness)',
    nameAr: 'جاهزية هيئة الزكاة والضريبة (فاتورة المرحلة 2)',
    vendor: 'ZATCA (KSA)',
    version: '0.9.0',
    category: 'E_INVOICING',
    descriptionEn:
      'Prepares canonical KSA VAT payloads for UBL 2.1 validation and cryptographic invoice digest checking before submission.',
    descriptionAr:
      'تهيئة بيانات ضريبة القيمة المضافة السعودية للتحقق من UBL 2.1 وبصمة التشفير قبل الإرسال.',
    supportedJurisdictions: ['SA'],
    countryCertification: { SA: 'INTERNAL_VALIDATED' },
    minimumPlanTier: 'BUSINESS',
    requiresApproval: true,
    meterUnit: 'invoices',
    compatibilityNote: 'ZATCA UBL 2.1 / Phase 2 CSID spec',
    capabilities: ['E_INVOICE_XML_READY', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'tax.read', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'NOT connected to live ZATCA production clearance/reporting APIs. CSID onboarding and tax-authority accreditation required.',
    readinessNoteAr:
      'غير متصل بواجهات الزكاة الإنتاجية. يتطلب شهادة CSID واعتماد الهيئة قبل التقديم المباشر.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'Sandbox Gateway URL', labelAr: 'رابط بوابة الاختبار', type: 'url', required: true, placeholder: 'https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal' },
      { key: 'vatRegistration', labelEn: 'KSA VAT Registration (15 digits)', labelAr: 'الرقم الضريبي السعودي', type: 'text', required: true, placeholder: '300000000000003' },
    ],
    documentationRef: 'docs/integrations/zatca-phase2-readiness',
  },
  {
    id: 'plg-uae-fta-einvoice',
    code: 'UAE_FTA_EINVOICE',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'UAE FTA e-Invoicing Readiness',
    nameAr: 'جاهزية الفوترة الإلكترونية (الإمارات)',
    vendor: 'UAE MoF / FTA',
    version: '0.8.0',
    category: 'E_INVOICING',
    descriptionEn:
      'Validates UAE TRN structure, domestic 5% / zero-rated / RCM tax classification, and audit trail completeness.',
    descriptionAr:
      'التحقق من رقم التسجيل الضريبي الإماراتي وتصنيف ضريبة 5% والاحتساب العكسي واكتمال سجل التدقيق.',
    supportedJurisdictions: ['AE'],
    countryCertification: { AE: 'REVIEW_PENDING' },
    minimumPlanTier: 'BUSINESS',
    requiresApproval: true,
    meterUnit: 'invoices',
    compatibilityNote: 'UAE MoF/FTA Accredited Service Provider (ASP) readiness',
    capabilities: ['E_INVOICE_XML_READY', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'tax.read', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Readiness validation pack only. Approved ASP connectivity and final UAE mandate certification are not provisioned.',
    readinessNoteAr:
      'حزمة جاهزية وتحقق فقط. لم يتم ربط مزود خدمة معتمد (ASP) بعد.',
    configSchema: [
      { key: 'trn', labelEn: 'UAE TRN (15 digits)', labelAr: 'الرقم الضريبي الإماراتي (TRN)', type: 'text', required: true, placeholder: '100000000000003' },
    ],
    documentationRef: 'docs/integrations/uae-fta-readiness',
  },
  {
    id: 'plg-oman-ota-einvoice',
    code: 'OMAN_OTA_EINVOICE',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Oman OTA e-Invoicing Readiness',
    nameAr: 'جاهزية الفوترة الإلكترونية (عُمان)',
    vendor: 'Oman Tax Authority (OTA)',
    version: '0.5.0',
    category: 'E_INVOICING',
    descriptionEn:
      'Tracks Oman VATIN structure and OTA e-invoicing readiness checks independently from ZATCA and UAE FTA.',
    descriptionAr:
      'متابعة جاهزية الفوترة الإلكترونية والرقم الضريبي العماني بشكل مستقل عن السعودية والإمارات.',
    supportedJurisdictions: ['OM'],
    countryCertification: { OM: 'REVIEW_PENDING' },
    minimumPlanTier: 'BUSINESS',
    requiresApproval: true,
    meterUnit: 'invoices',
    compatibilityNote: 'OTA phased e-invoicing readiness profile',
    capabilities: ['E_INVOICE_XML_READY'],
    requiredPermissions: ['integration.manage', 'tax.read'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Readiness tracking only. Pending independent Oman SME review and live OTA gateway accreditation.',
    readinessNoteAr:
      'تتبع الجاهزية فقط. بانتظار مراجعة خبير عماني معتمد وربط بوابة الهيئة.',
    configSchema: [
      { key: 'vatin', labelEn: 'Oman VATIN / Tax ID', labelAr: 'الرقم الضريبي العماني', type: 'text', required: true, placeholder: 'OM1100000000' },
    ],
    documentationRef: 'docs/integrations/oman-ota-readiness',
  },

  // ---- BANKING ----
  {
    id: 'plg-gcc-bank-feed',
    code: 'GCC_BANK_FEED',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'GCC Regional Bank Statement Feed',
    nameAr: 'استيراد كشوف الحسابات البنكية الخليجية',
    vendor: 'GCC Tax Platform',
    version: '1.0.0',
    category: 'BANKING',
    descriptionEn:
      'Imports ISO 20022 (camt.053) / MT940 bank statements for multi-currency GCC reconciliation (AED, SAR, QAR, KWD, BHD, OMR).',
    descriptionAr:
      'استيراد كشوف الحسابات البنكية بصيغة ISO 20022 وMT940 للتسوية متعددة العملات في دول الخليج.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'PROFESSIONAL',
    requiresApproval: false,
    meterUnit: 'statements',
    capabilities: ['BANK_STATEMENT_IMPORT'],
    requiredPermissions: ['integration.manage', 'transaction.create'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Statement parsing and multi-currency precision (2 & 3 decimals) supported in sandbox mode. Live open-banking feeds pending bank agreements.',
    readinessNoteAr:
      'دعم تحليل الكشوف ودقة العملات (منزلتان و3 منازل) في وضع المحاكاة. الربط المباشر بانتظار اتفاقيات البنوك.',
    configSchema: [
      { key: 'bankFormat', labelEn: 'Statement Format', labelAr: 'صيغة الكشف', type: 'select', required: true, options: [{ value: 'CAMT053', label: 'ISO 20022 camt.053' }, { value: 'MT940', label: 'SWIFT MT940' }] },
      { key: 'accountRef', labelEn: 'Account / IBAN Reference', labelAr: 'مرجع الحساب / IBAN', type: 'text', required: true, placeholder: 'AE070331234567890123456' },
    ],
    documentationRef: 'docs/integrations/gcc-banking-feed',
  },

  // ---- PAYMENTS ----
  {
    id: 'plg-gcc-payments',
    code: 'GCC_PAYMENT_GATEWAY',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'GCC Regional Payment Gateway',
    nameAr: 'بوابة الدفع الإقليمية الخليجية',
    vendor: 'Regional PSP Adapter',
    version: '0.9.0',
    category: 'PAYMENTS',
    descriptionEn:
      'Unified payment adapter for subscription billing and client retainers supporting local GCC rails (Mada, KNET, Benefit, Cards).',
    descriptionAr:
      'محول دفع موحد للاشتراكات وأتعاب العملاء يدعم شبكات الدفع الخليجية المحلية.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'REVIEW_PENDING',
      SA: 'REVIEW_PENDING',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'PROFESSIONAL',
    requiresApproval: true,
    meterUnit: 'transactions',
    capabilities: ['PAYMENT_COLLECTION', 'WEBHOOK_RECEIVER_HMAC'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'WEBHOOK_FRAMEWORK_READY',
    readinessNoteEn:
      'Signed webhook callback framework ready. Merchant PSP credentials and PCI DSS settlement onboarding required for live payments.',
    readinessNoteAr:
      'إطار استقبال الإشعارات الموقعة جاهز. يتطلب حساب تاجر معتمد للمدفوعات الحقيقية.',
    configSchema: [
      { key: 'merchantId', labelEn: 'Merchant ID', labelAr: 'معرف التاجر', type: 'text', required: true, placeholder: 'mrc_gcc_example' },
      { key: 'webhookSecret', labelEn: 'Webhook Signing Secret (min 16 chars)', labelAr: 'مفتاح توقيع Webhook', type: 'secret', required: false, placeholder: 'Configured securely on server' },
    ],
    documentationRef: 'docs/integrations/gcc-payments-adapter',
  },

  // ---- IDENTITY ----
  {
    id: 'plg-entra-id',
    code: 'MICROSOFT_ENTRA_ID',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Microsoft Entra ID (SSO / OIDC)',
    nameAr: 'Microsoft Entra ID (تسجيل الدخول الموحد)',
    vendor: 'Microsoft',
    version: '1.0.0',
    category: 'IDENTITY',
    descriptionEn:
      'Enterprise OIDC/SAML single sign-on integration with role mapping across GCC tenant organizations.',
    descriptionAr:
      'تسجيل دخول موحد للمؤسسات عبر OIDC/SAML مع ربط الصلاحيات عبر كيانات دول الخليج.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'INTERNAL_VALIDATED',
      KW: 'INTERNAL_VALIDATED',
      BH: 'INTERNAL_VALIDATED',
      OM: 'INTERNAL_VALIDATED',
    },
    minimumPlanTier: 'ENTERPRISE',
    requiresApproval: true,
    capabilities: ['SSO_OIDC_SAML'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'OIDC adapter implemented in API layer. Customer tenant ID and app registration secret required for live SSO.',
    readinessNoteAr:
      'محول OIDC مطبق في طبقة الواجهة. يتطلب معرف مستأجر العميل وسر التطبيق للتشغيل الفعلي.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'Issuer / Discovery URL', labelAr: 'رابط OIDC Discovery', type: 'url', required: true, placeholder: 'https://login.microsoftonline.com/<tenant>/v2.0' },
      { key: 'clientId', labelEn: 'Application (Client) ID', labelAr: 'معرف التطبيق', type: 'text', required: true, placeholder: '00000000-0000-0000-0000-000000000000' },
    ],
    documentationRef: 'docs/integrations/entra-id-sso',
  },
  {
    id: 'plg-okta',
    code: 'OKTA_IDENTITY',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Okta Workforce Identity (SSO)',
    nameAr: 'Okta للهوية المؤسسية (SSO)',
    vendor: 'Okta',
    version: '1.0.0',
    category: 'IDENTITY',
    descriptionEn:
      'Workforce OIDC/SAML authentication and SCIM provisioning readiness for multi-country tax practices.',
    descriptionAr:
      'مصادقة OIDC/SAML وجاهزية إدارة المستخدمين للمكاتب الضريبية متعددة الدول.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'REVIEW_PENDING',
      SA: 'REVIEW_PENDING',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'ENTERPRISE',
    requiresApproval: true,
    capabilities: ['SSO_OIDC_SAML'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Contract-ready OIDC integration. Live Okta domain and client credentials required.',
    readinessNoteAr:
      'تكامل OIDC جاهز تعاقدياً. يتطلب نطاق Okta وبيانات الاعتماد الفعلية.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'Okta Issuer URL', labelAr: 'رابط Okta Issuer', type: 'url', required: true, placeholder: 'https://company.okta.com/oauth2/default' },
      { key: 'clientId', labelEn: 'Client ID', labelAr: 'معرف العميل', type: 'text', required: true, placeholder: '0oa...' },
    ],
    documentationRef: 'docs/integrations/okta-sso',
  },

  // ---- OCR ----
  {
    id: 'plg-bilingual-ocr',
    code: 'GCC_BILINGUAL_OCR',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Arabic & English Tax Document OCR',
    nameAr: 'استخراج البيانات الضريبية (عربي / إنجليزي)',
    vendor: 'GCC Tax Platform',
    version: '1.0.0',
    category: 'OCR',
    descriptionEn:
      'Extracts invoice headers, TRN/VATIN numbers, dates, and tax amounts from Arabic and English PDFs/scans.',
    descriptionAr:
      'استخراج ترويسة الفواتير والأرقام الضريبية والتواريخ والمبالغ من المستندات العربية والإنجليزية.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'PROFESSIONAL',
    requiresApproval: false,
    meterUnit: 'pages',
    capabilities: ['DOCUMENT_OCR_BILINGUAL'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Metered document extraction contract configured. Production OCR provider API key required for live scanning.',
    readinessNoteAr:
      'تم تهيئة عقد استخراج المستندات بالاستخدام. يتطلب مفتاح مزود OCR للتشغيل الإنتاجي.',
    configSchema: [
      {
        key: 'languageMode',
        labelEn: 'Primary Language Mode',
        labelAr: 'نمط اللغة الأساسي',
        type: 'select',
        required: true,
        options: [
          { value: 'BILINGUAL_AR_EN', label: 'Arabic + English (Bilingual)' },
          { value: 'AR', label: 'Arabic' },
          { value: 'EN', label: 'English' },
        ],
      },
    ],
    documentationRef: 'docs/integrations/bilingual-ocr',
  },

  // ---- COMMUNICATIONS ----
  {
    id: 'plg-brevo-email',
    code: 'BREVO_EMAIL',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Brevo Transactional Email',
    nameAr: 'Brevo للبريد الإشعاري',
    vendor: 'Brevo',
    version: '1.0.0',
    category: 'COMMUNICATIONS',
    descriptionEn:
      'Sends bilingual compliance reminders, approval notifications, and client invitations with retry and idempotency.',
    descriptionAr:
      'إرسال تنبيهات الامتثال وإشعارات الاعتماد والدعوات باللغتين مع إعادة المحاولة ومنع التكرار.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'INTERNAL_VALIDATED',
      KW: 'INTERNAL_VALIDATED',
      BH: 'INTERNAL_VALIDATED',
      OM: 'INTERNAL_VALIDATED',
    },
    minimumPlanTier: 'STARTER',
    requiresApproval: false,
    meterUnit: 'emails',
    capabilities: ['TRANSACTIONAL_EMAIL'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'WEBHOOK_FRAMEWORK_READY',
    readinessNoteEn:
      'Brevo SMTP/API client implemented and unit-tested. Live sender domain verification & API key required in production.',
    readinessNoteAr:
      'عميل Brevo مطبق ومختبر. يتطلب توثيق نطاق الإرسال ومفتاح API في الإنتاج.',
    configSchema: [
      { key: 'senderEmail', labelEn: 'Verified Sender Email', labelAr: 'بريد المرسل الموثق', type: 'text', required: true, placeholder: 'noreply@company.ae' },
      { key: 'apiKey', labelEn: 'Brevo API Key (encrypted)', labelAr: 'مفتاح Brevo API', type: 'secret', required: false, placeholder: 'Stored encrypted on server' },
    ],
    documentationRef: 'docs/integrations/brevo-email',
  },

  // ---- STORAGE ----
  {
    id: 'plg-s3-storage',
    code: 'S3_COMPATIBLE_STORAGE',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'S3-Compatible Object Storage',
    nameAr: 'التخزين السحابي المتوافق مع S3',
    vendor: 'AWS / MinIO / Regional Cloud',
    version: '1.0.0',
    category: 'STORAGE',
    descriptionEn:
      'Encrypted archival storage for GCC tax evidence packs, certificates, and audit bundles with residency control.',
    descriptionAr:
      'تخزين مشفر لأدلة الامتثال الضريبي والشهادات وحزم التدقيق مع التحكم في موقع البيانات.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'INTERNAL_VALIDATED',
      KW: 'INTERNAL_VALIDATED',
      BH: 'INTERNAL_VALIDATED',
      OM: 'INTERNAL_VALIDATED',
    },
    minimumPlanTier: 'STARTER',
    requiresApproval: false,
    meterUnit: 'gb_stored',
    capabilities: ['CLOUD_DOCUMENT_STORAGE'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Local AES-256-GCM encrypted vault active. Regional S3 bucket credentials required for external cloud archival.',
    readinessNoteAr:
      'الخزنة المحلية المشفرة بـ AES-256-GCM نشطة. تتطلب بيانات اعتماد S3 للأرشفة السحابية الخارجية.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'S3 Endpoint URL', labelAr: 'رابط S3', type: 'url', required: true, placeholder: 'https://s3.me-central-1.amazonaws.com' },
      { key: 'bucketName', labelEn: 'Bucket Name', labelAr: 'اسم الحاوية (Bucket)', type: 'text', required: true, placeholder: 'gcc-tax-evidence-prod' },
    ],
    documentationRef: 'docs/integrations/s3-storage',
  },
  {
    id: 'plg-sharepoint',
    code: 'MICROSOFT_SHAREPOINT',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Microsoft SharePoint Online',
    nameAr: 'Microsoft SharePoint Online',
    vendor: 'Microsoft',
    version: '1.0.0',
    category: 'STORAGE',
    descriptionEn:
      'Bi-directional evidence folder synchronization with Microsoft 365 SharePoint sites for advisory teams.',
    descriptionAr:
      'مزامنة مجلدات الأدلة مع مواقع Microsoft 365 SharePoint لفرق الاستشارات الضريبية.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'REVIEW_PENDING',
      SA: 'REVIEW_PENDING',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'BUSINESS',
    requiresApproval: true,
    meterUnit: 'files_synced',
    capabilities: ['CLOUD_DOCUMENT_STORAGE'],
    requiredPermissions: ['integration.manage'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Contract-ready SharePoint Graph adapter. Microsoft 365 tenant consent required for live sync.',
    readinessNoteAr:
      'محول SharePoint جاهز تعاقدياً. يتطلب موافقة مستأجر Microsoft 365 للمزامنة المباشرة.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'SharePoint Site URL', labelAr: 'رابط موقع SharePoint', type: 'url', required: true, placeholder: 'https://company.sharepoint.com/sites/tax' },
    ],
    documentationRef: 'docs/integrations/sharepoint-storage',
  },

  // ---- WEBHOOK ----
  {
    id: 'plg-custom-webhook',
    code: 'CUSTOM_REST_WEBHOOK',
    systemType: 'CUSTOM_REST_WEBHOOK',
    nameEn: 'Signed REST Webhook Connector',
    nameAr: 'موصل Webhook موقع (HMAC-SHA256)',
    vendor: 'GCC Tax Platform',
    version: '1.0.0',
    category: 'WEBHOOK',
    descriptionEn:
      'Accepts inbound ERP/treasury payloads with HMAC-SHA256 signature verification, replay protection, canonical mapping, and SHA-256 audit digests.',
    descriptionAr:
      'استقبال بيانات أنظمة تخطيط الموارد مع التحقق من توقيع HMAC-SHA256 ومنع التكرار وبصمات تدقيق SHA-256.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
    countryCertification: {
      AE: 'INTERNAL_VALIDATED',
      SA: 'INTERNAL_VALIDATED',
      QA: 'REVIEW_PENDING',
      KW: 'REVIEW_PENDING',
      BH: 'REVIEW_PENDING',
      OM: 'REVIEW_PENDING',
    },
    minimumPlanTier: 'STARTER',
    requiresApproval: false,
    meterUnit: 'deliveries',
    capabilities: ['WEBHOOK_RECEIVER_HMAC', 'AP_INVOICE_INGEST', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'transaction.create'],
    readinessTier: 'WEBHOOK_FRAMEWORK_READY',
    readinessNoteEn:
      'HMAC-SHA256 verification, AES-256-GCM secret storage, and 5-minute replay window implemented and tested.',
    readinessNoteAr:
      'تم تطبيق واختبار توقيع HMAC-SHA256 وتشفير الأسرار بـ AES-256-GCM وحماية إعادة الإرسال.',
    configSchema: [
      { key: 'endpointUrl', labelEn: 'Outbound Notification URL (optional)', labelAr: 'رابط الإشعارات الصادرة (اختياري)', type: 'url', required: false, placeholder: 'https://hooks.customer.com/tax-events' },
      { key: 'webhookSecret', labelEn: 'Webhook Signing Secret (min 16 chars)', labelAr: 'مفتاح توقيع Webhook', type: 'secret', required: false, placeholder: 'Configured securely on server' },
    ],
    documentationRef: 'docs/integrations/webhook-hmac-spec',
  },
];

export class PluginRegistry {
  public static list(): PluginManifest[] {
    return [...APPROVED_PLUGIN_MANIFESTS];
  }

  public static getById(pluginId: string): PluginManifest | undefined {
    return APPROVED_PLUGIN_MANIFESTS.find((p) => p.id === pluginId || p.code === pluginId);
  }
}
