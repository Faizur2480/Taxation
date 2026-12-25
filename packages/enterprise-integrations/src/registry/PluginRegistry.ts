import { PluginManifest } from '../types/PluginManifest';

/**
 * Approved GCC Enterprise Connector Catalogue.
 * Readiness tiers are intentionally honest: no connector is marked LIVE_CERTIFIED
 * until live customer credentials, authority accreditation, and staging tests are complete.
 */
export const APPROVED_PLUGIN_MANIFESTS: PluginManifest[] = [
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
    supportedJurisdictions: ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'],
    capabilities: ['GL_JOURNAL_IMPORT', 'AP_INVOICE_INGEST', 'WHT_PRECHECK_TRIGGER', 'MASTER_DATA_SYNC'],
    requiredPermissions: ['integration.manage', 'transaction.create', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Canonical mapping and tax pre-check pipeline verified on sandbox payloads. Live SAP OData/RFC credentials are not connected.',
    readinessNoteAr:
      'تم التحقق من التحويل الموحد والفحص المسبق على بيانات اختبارية. لا يوجد اتصال مباشر ببيانات SAP الفعلية.',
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
    supportedJurisdictions: ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'],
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
    supportedJurisdictions: ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'],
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
  {
    id: 'plg-zatca-fatoora',
    code: 'ZATCA_FATOORA',
    systemType: 'ZATCA_FATOORA',
    nameEn: 'ZATCA FATOORA Phase 2 (Readiness)',
    nameAr: 'جاهزية هيئة الزكاة والضريبة (فاتورة المرحلة 2)',
    vendor: 'ZATCA (KSA)',
    version: '0.9.0',
    category: 'TAX_AUTHORITY',
    descriptionEn:
      'Prepares canonical KSA VAT payloads for UBL 2.1 validation and cryptographic invoice digest checking before submission.',
    descriptionAr:
      'تهيئة بيانات ضريبة القيمة المضافة السعودية للتحقق من UBL 2.1 وبصمة التشفير قبل الإرسال.',
    supportedJurisdictions: ['SA'],
    capabilities: ['E_INVOICE_XML_READY', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'tax.read', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'NOT connected to live ZATCA production clearance/reporting APIs. CSID onboarding and tax-authority accreditation are required for live filing.',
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
    category: 'TAX_AUTHORITY',
    descriptionEn:
      'Validates UAE TRN structure, domestic 5% / zero-rated / RCM tax classification, and audit trail completeness.',
    descriptionAr:
      'التحقق من رقم التسجيل الضريبي الإماراتي وتصنيف ضريبة 5% والاحتساب العكسي واكتمال سجل التدقيق.',
    supportedJurisdictions: ['AE'],
    capabilities: ['E_INVOICE_XML_READY', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'tax.read', 'tax.precheck'],
    readinessTier: 'SANDBOX_SIMULATION',
    readinessNoteEn:
      'Readiness validation pack only. Accredited Service Provider (ASP) connectivity is not provisioned.',
    readinessNoteAr:
      'حزمة جاهزية وتحقق فقط. لم يتم ربط مزود خدمة معتمد (ASP) بعد.',
    configSchema: [
      { key: 'trn', labelEn: 'UAE TRN (15 digits)', labelAr: 'الرقم الضريبي الإماراتي (TRN)', type: 'text', required: true, placeholder: '100000000000003' },
    ],
    documentationRef: 'docs/integrations/uae-fta-readiness',
  },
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
      'Accepts inbound ERP/treasury payloads with HMAC-SHA256 signature verification, canonical mapping, and SHA-256 audit digests.',
    descriptionAr:
      'استقبال بيانات أنظمة تخطيط الموارد مع التحقق من توقيع HMAC-SHA256 وبصمات تدقيق SHA-256.',
    supportedJurisdictions: ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'],
    capabilities: ['WEBHOOK_RECEIVER_HMAC', 'AP_INVOICE_INGEST', 'WHT_PRECHECK_TRIGGER'],
    requiredPermissions: ['integration.manage', 'transaction.create'],
    readinessTier: 'WEBHOOK_FRAMEWORK_READY',
    readinessNoteEn:
      'HMAC-SHA256 verification and timing-safe secret comparison implemented. Secret values are stored hashed and never echoed back.',
    readinessNoteAr:
      'التحقق بتوقيع HMAC-SHA256 ومقارنة المفاتيح الآمنة مطبق. يتم تخزين المفاتيح مشفرة ولا تُعرض مجدداً.',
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
