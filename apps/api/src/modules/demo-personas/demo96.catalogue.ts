import {
  ALL_GCC_COUNTRIES,
  GccCountryCode,
  LEGACY_ROLE_BRIDGE_MAP,
  RBAC_COUNTRIES,
} from '../e2e/rbac.catalogue';
import {
  E2ERole,
  ROLE_PERMISSIONS_MAP,
  SEEDED_ENTITY_AE,
  SEEDED_ENTITY_B,
  SEEDED_ENTITY_SA,
  SEEDED_TENANT_A,
  SEEDED_TENANT_B,
} from '../../persistence/SqlitePlatformStore';

export type DemoPersonaCategory =
  | 'PLATFORM_ADMIN'
  | 'EXECUTIVE_TAX'
  | 'PRACTICE_CLIENT'
  | 'FINANCE_AUDIT';

export interface DemoCountryEntitySpec {
  countryCode: GccCountryCode;
  tenantId: string;
  legalEntityId: string;
  companyId: string;
  companyNameEn: string;
  companyNameAr: string;
  legalNameEn: string;
  legalNameAr: string;
  crNumber: string;
  taxNumber: string;
  currency: string;
  taxAuthority: string;
  regulatoryStatus: 'PENDING_FINAL_APPROVAL' | 'PENDING_LEGAL_SME_REVIEW';
}

export interface CanonicalRoleDescriptor {
  roleCode: E2ERole;
  roleLabelEn: string;
  roleLabelAr: string;
  category: DemoPersonaCategory;
  rbacBridgeRole: string;
  scopeType: 'ALL_TENANT' | 'ALL_JURISDICTION' | 'LEGAL_ENTITY';
  rbacScopeType: 'GLOBAL' | 'TENANT' | 'COUNTRY' | 'CLIENT';
  isReadOnly: boolean;
  accent: 'blue' | 'slate' | 'emerald' | 'orange' | 'teal';
  firstNameEn: string;
  firstNameAr: string;
}

export interface Demo96PersonaIdentity {
  id: string;
  email: string;
  handle: string;
  fullNameEn: string;
  fullNameAr: string;
  countryCode: GccCountryCode;
  countryNameEn: string;
  countryNameAr: string;
  currency: string;
  taxAuthority: string;
  regulatoryStatus: 'PENDING_FINAL_APPROVAL' | 'PENDING_LEGAL_SME_REVIEW';
  tenantId: string;
  tenantLabel: string;
  legalEntityId: string;
  legalEntityNameEn: string;
  legalEntityNameAr: string;
  roleCode: E2ERole;
  roleLabelEn: string;
  roleLabelAr: string;
  rbacBridgeRole: string;
  category: DemoPersonaCategory;
  scopeType: 'ALL_TENANT' | 'ALL_JURISDICTION' | 'LEGAL_ENTITY';
  rbacScopeType: 'GLOBAL' | 'TENANT' | 'COUNTRY' | 'CLIENT';
  isReadOnly: boolean;
  accent: 'blue' | 'slate' | 'emerald' | 'orange' | 'teal';
  permissions: string[];
  isDemoOnly: true;
  classification: 'SYNTHETIC_DEMO_ONLY';
}

export const CANONICAL_16_ROLES: CanonicalRoleDescriptor[] = [
  {
    roleCode: 'SUPER_ADMIN',
    roleLabelEn: 'Platform Super Admin',
    roleLabelAr: 'مشرف المنصة الأعلى',
    category: 'PLATFORM_ADMIN',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.SUPER_ADMIN,
    scopeType: 'ALL_TENANT',
    rbacScopeType: 'GLOBAL',
    isReadOnly: false,
    accent: 'slate',
    firstNameEn: 'Tariq Al-Mansoor',
    firstNameAr: 'طارق المنصور',
  },
  {
    roleCode: 'COMPANY_ADMIN',
    roleLabelEn: 'Company Admin (Tenant B Isolated)',
    roleLabelAr: 'مدير الشركة (مستأجر ب المعزول)',
    category: 'PLATFORM_ADMIN',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.COMPANY_ADMIN,
    scopeType: 'ALL_TENANT',
    rbacScopeType: 'TENANT',
    isReadOnly: false,
    accent: 'slate',
    firstNameEn: 'Layla Al-Rashid',
    firstNameAr: 'ليلى الراشد',
  },
  {
    roleCode: 'CFO',
    roleLabelEn: 'Chief Financial Officer',
    roleLabelAr: 'المدير المالي التنفيذي',
    category: 'EXECUTIVE_TAX',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.CFO,
    scopeType: 'ALL_TENANT',
    rbacScopeType: 'COUNTRY',
    isReadOnly: false,
    accent: 'blue',
    firstNameEn: 'Nadia Al-Qasimi',
    firstNameAr: 'نادية القاسمي',
  },
  {
    roleCode: 'TAX_DIRECTOR',
    roleLabelEn: 'Group Tax Director',
    roleLabelAr: 'مدير الضرائب للمجموعة',
    category: 'EXECUTIVE_TAX',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.TAX_DIRECTOR,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'COUNTRY',
    isReadOnly: false,
    accent: 'blue',
    firstNameEn: 'Faisal Al-Suwaidi',
    firstNameAr: 'فيصل السويدي',
  },
  {
    roleCode: 'PRACTICE_MANAGER',
    roleLabelEn: 'Practice Manager',
    roleLabelAr: 'مدير الممارسة المهنية',
    category: 'PRACTICE_CLIENT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.PRACTICE_MANAGER,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'COUNTRY',
    isReadOnly: false,
    accent: 'emerald',
    firstNameEn: 'Sultan Al-Harbi',
    firstNameAr: 'سلطان الحربي',
  },
  {
    roleCode: 'TAX_MANAGER',
    roleLabelEn: 'Tax Manager',
    roleLabelAr: 'مدير الضرائب',
    category: 'EXECUTIVE_TAX',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.TAX_MANAGER,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'CLIENT',
    isReadOnly: false,
    accent: 'emerald',
    firstNameEn: 'Fatima Al-Kuwari',
    firstNameAr: 'فاطمة الكواري',
  },
  {
    roleCode: 'SENIOR_TAX_CONSULTANT',
    roleLabelEn: 'Senior Tax Consultant',
    roleLabelAr: 'مستشار ضريبي أول',
    category: 'EXECUTIVE_TAX',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.SENIOR_TAX_CONSULTANT,
    scopeType: 'LEGAL_ENTITY',
    rbacScopeType: 'CLIENT',
    isReadOnly: false,
    accent: 'emerald',
    firstNameEn: 'Omar Al-Otaibi',
    firstNameAr: 'عمر العتيبي',
  },
  {
    roleCode: 'TAX_CONSULTANT',
    roleLabelEn: 'Tax Consultant',
    roleLabelAr: 'مستشار ضريبي',
    category: 'EXECUTIVE_TAX',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.TAX_CONSULTANT,
    scopeType: 'LEGAL_ENTITY',
    rbacScopeType: 'CLIENT',
    isReadOnly: false,
    accent: 'emerald',
    firstNameEn: 'Reem Al-Dhaheri',
    firstNameAr: 'ريم الظاهري',
  },
  {
    roleCode: 'FINANCE_MANAGER',
    roleLabelEn: 'Finance Manager',
    roleLabelAr: 'مدير الشؤون المالية',
    category: 'FINANCE_AUDIT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.FINANCE_MANAGER,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'COUNTRY',
    isReadOnly: false,
    accent: 'orange',
    firstNameEn: 'Khalid Mansoor',
    firstNameAr: 'خالد منصور',
  },
  {
    roleCode: 'ACCOUNTANT',
    roleLabelEn: 'Senior Accountant',
    roleLabelAr: 'محاسب أول',
    category: 'FINANCE_AUDIT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.ACCOUNTANT,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'COUNTRY',
    isReadOnly: false,
    accent: 'orange',
    firstNameEn: 'Huda Al-Zahra',
    firstNameAr: 'هدى الزهراء',
  },
  {
    roleCode: 'COMPLIANCE_OFFICER',
    roleLabelEn: 'Compliance Officer',
    roleLabelAr: 'مسؤول الامتثال',
    category: 'FINANCE_AUDIT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.COMPLIANCE_OFFICER,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'COUNTRY',
    isReadOnly: false,
    accent: 'teal',
    firstNameEn: 'Sarah Al-Thani',
    firstNameAr: 'سارة الثاني',
  },
  {
    roleCode: 'AUDITOR',
    roleLabelEn: 'Internal Auditor (Read-Only)',
    roleLabelAr: 'مدقق داخلي (قراءة فقط)',
    category: 'FINANCE_AUDIT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.AUDITOR,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'COUNTRY',
    isReadOnly: true,
    accent: 'teal',
    firstNameEn: 'Elena Rostova',
    firstNameAr: 'إيلينا روستوفا',
  },
  {
    roleCode: 'CLIENT_RELATIONSHIP_MANAGER',
    roleLabelEn: 'Client Relationship Manager',
    roleLabelAr: 'مدير علاقات العملاء',
    category: 'PRACTICE_CLIENT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.CLIENT_RELATIONSHIP_MANAGER,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'CLIENT',
    isReadOnly: false,
    accent: 'slate',
    firstNameEn: 'Zaid Al-Shammari',
    firstNameAr: 'زيد الشمري',
  },
  {
    roleCode: 'OPERATIONS_EXECUTIVE',
    roleLabelEn: 'Operations Executive',
    roleLabelAr: 'تنفيذي العمليات',
    category: 'PRACTICE_CLIENT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.OPERATIONS_EXECUTIVE,
    scopeType: 'ALL_JURISDICTION',
    rbacScopeType: 'CLIENT',
    isReadOnly: false,
    accent: 'slate',
    firstNameEn: 'Hassan Al-Nuaimi',
    firstNameAr: 'حسن النعيمي',
  },
  {
    roleCode: 'EMPLOYEE',
    roleLabelEn: 'Employee (Self-Service)',
    roleLabelAr: 'موظف (الخدمة الذاتية)',
    category: 'PRACTICE_CLIENT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.EMPLOYEE,
    scopeType: 'LEGAL_ENTITY',
    rbacScopeType: 'CLIENT',
    isReadOnly: false,
    accent: 'orange',
    firstNameEn: 'Mariam Al-Mazrouei',
    firstNameAr: 'مريم المزروعي',
  },
  {
    roleCode: 'CLIENT_USER',
    roleLabelEn: 'Client User (Read-Only Portal)',
    roleLabelAr: 'مستخدم العميل (بوابة قراءة فقط)',
    category: 'PRACTICE_CLIENT',
    rbacBridgeRole: LEGACY_ROLE_BRIDGE_MAP.CLIENT_USER,
    scopeType: 'LEGAL_ENTITY',
    rbacScopeType: 'CLIENT',
    isReadOnly: true,
    accent: 'teal',
    firstNameEn: 'Dr. Nasser Al-Dosari',
    firstNameAr: 'د. ناصر الدوسري',
  },
];

const COUNTRY_ENTITY_SPECS_MAP: Record<GccCountryCode, { tenantA: DemoCountryEntitySpec; tenantB: DemoCountryEntitySpec }> = {
  AE: {
    tenantA: {
      countryCode: 'AE',
      tenantId: SEEDED_TENANT_A,
      legalEntityId: SEEDED_ENTITY_AE,
      companyId: 'cmp-gcc-ae-001',
      companyNameEn: 'GCC Holdings UAE',
      companyNameAr: 'مجموعة الخليج القابضة - الإمارات',
      legalNameEn: 'Al-Maktoum Energy & Logistics LLC',
      legalNameAr: 'آل مكتوم للطاقة واللوجستيات ذ.م.م',
      crNumber: 'DED-AE-401920',
      taxNumber: '100452198400003',
      currency: 'AED',
      taxAuthority: 'FTA (EmaraTax)',
      regulatoryStatus: 'PENDING_FINAL_APPROVAL',
    },
    tenantB: {
      countryCode: 'AE',
      tenantId: SEEDED_TENANT_B,
      legalEntityId: SEEDED_ENTITY_B,
      companyId: 'cmp-comp-ae-001',
      companyNameEn: 'Competitor Trading UAE',
      companyNameAr: 'شركة المنافس للتجارة - الإمارات',
      legalNameEn: 'Competitor Trading LLC',
      legalNameAr: 'شركة المنافس التجارية ذ.م.م',
      crNumber: 'DED-CMP-990011',
      taxNumber: '100999888777003',
      currency: 'AED',
      taxAuthority: 'FTA (EmaraTax)',
      regulatoryStatus: 'PENDING_FINAL_APPROVAL',
    },
  },
  SA: {
    tenantA: {
      countryCode: 'SA',
      tenantId: SEEDED_TENANT_A,
      legalEntityId: SEEDED_ENTITY_SA,
      companyId: 'cmp-gcc-sa-001',
      companyNameEn: 'GCC Holdings KSA',
      companyNameAr: 'مجموعة الخليج القابضة - السعودية',
      legalNameEn: 'Saudi Operations & Trading Co.',
      legalNameAr: 'شركة العمليات والتجارة السعودية',
      crNumber: '1010458921',
      taxNumber: '310452198400003',
      currency: 'SAR',
      taxAuthority: 'ZATCA',
      regulatoryStatus: 'PENDING_FINAL_APPROVAL',
    },
    tenantB: {
      countryCode: 'SA',
      tenantId: SEEDED_TENANT_B,
      legalEntityId: 'ent-sa-comp-001',
      companyId: 'cmp-comp-sa-001',
      companyNameEn: 'Competitor Trading KSA',
      companyNameAr: 'شركة المنافس للتجارة - السعودية',
      legalNameEn: 'Competitor Saudi Trading Co.',
      legalNameAr: 'شركة المنافس التجارية السعودية',
      crNumber: '1010998877',
      taxNumber: '310999888777003',
      currency: 'SAR',
      taxAuthority: 'ZATCA',
      regulatoryStatus: 'PENDING_FINAL_APPROVAL',
    },
  },
  QA: {
    tenantA: {
      countryCode: 'QA',
      tenantId: SEEDED_TENANT_A,
      legalEntityId: 'ent-qa-gcc-001',
      companyId: 'cmp-gcc-qa-001',
      companyNameEn: 'GCC Holdings Qatar',
      companyNameAr: 'مجموعة الخليج القابضة - قطر',
      legalNameEn: 'Doha Gulf Energy Trading W.L.L.',
      legalNameAr: 'شركة الدوحة الخليجية للطاقة ذ.م.م',
      crNumber: 'QA-CR-77412',
      taxNumber: '5004521984',
      currency: 'QAR',
      taxAuthority: 'GTA (Dhareeba)',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
    tenantB: {
      countryCode: 'QA',
      tenantId: SEEDED_TENANT_B,
      legalEntityId: 'ent-qa-comp-001',
      companyId: 'cmp-comp-qa-001',
      companyNameEn: 'Competitor Trading Qatar',
      companyNameAr: 'شركة المنافس للتجارة - قطر',
      legalNameEn: 'Competitor Doha Trading W.L.L.',
      legalNameAr: 'شركة المنافس الدوحة ذ.م.م',
      crNumber: 'QA-CMP-88120',
      taxNumber: '5009998887',
      currency: 'QAR',
      taxAuthority: 'GTA (Dhareeba)',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
  },
  BH: {
    tenantA: {
      countryCode: 'BH',
      tenantId: SEEDED_TENANT_A,
      legalEntityId: 'ent-bh-gcc-001',
      companyId: 'cmp-gcc-bh-001',
      companyNameEn: 'GCC Holdings Bahrain',
      companyNameAr: 'مجموعة الخليج القابضة - البحرين',
      legalNameEn: 'Manama Financial Services B.S.C.',
      legalNameAr: 'شركة المنامة للخدمات المالية ش.م.ب',
      crNumber: 'BH-CR-109342-1',
      taxNumber: '200014589200002',
      currency: 'BHD',
      taxAuthority: 'NBR',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
    tenantB: {
      countryCode: 'BH',
      tenantId: SEEDED_TENANT_B,
      legalEntityId: 'ent-bh-comp-001',
      companyId: 'cmp-comp-bh-001',
      companyNameEn: 'Competitor Trading Bahrain',
      companyNameAr: 'شركة المنافس للتجارة - البحرين',
      legalNameEn: 'Competitor Manama Trading B.S.C.',
      legalNameAr: 'شركة المنافس المنامة ش.م.ب',
      crNumber: 'BH-CMP-209342-1',
      taxNumber: '200099888700002',
      currency: 'BHD',
      taxAuthority: 'NBR',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
  },
  OM: {
    tenantA: {
      countryCode: 'OM',
      tenantId: SEEDED_TENANT_A,
      legalEntityId: 'ent-om-gcc-001',
      companyId: 'cmp-gcc-om-001',
      companyNameEn: 'GCC Holdings Oman',
      companyNameAr: 'مجموعة الخليج القابضة - عُمان',
      legalNameEn: 'Muscat Maritime Logistics S.A.O.C.',
      legalNameAr: 'مسقط للخدمات اللوجستية البحرية ش.م.ع.م',
      crNumber: 'OM-CR-1402981',
      taxNumber: 'OM1100452198',
      currency: 'OMR',
      taxAuthority: 'OTA',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
    tenantB: {
      countryCode: 'OM',
      tenantId: SEEDED_TENANT_B,
      legalEntityId: 'ent-om-comp-001',
      companyId: 'cmp-comp-om-001',
      companyNameEn: 'Competitor Trading Oman',
      companyNameAr: 'شركة المنافس للتجارة - عُمان',
      legalNameEn: 'Competitor Muscat Logistics S.A.O.C.',
      legalNameAr: 'شركة المنافس مسقط ش.م.ع.م',
      crNumber: 'OM-CMP-2402981',
      taxNumber: 'OM1100998887',
      currency: 'OMR',
      taxAuthority: 'OTA',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
  },
  KW: {
    tenantA: {
      countryCode: 'KW',
      tenantId: SEEDED_TENANT_A,
      legalEntityId: 'ent-kw-gcc-001',
      companyId: 'cmp-gcc-kw-001',
      companyNameEn: 'GCC Holdings Kuwait',
      companyNameAr: 'مجموعة الخليج القابضة - الكويت',
      legalNameEn: 'Kuwait Industrial Holdings K.S.C.',
      legalNameAr: 'الشركة الكويتية القابضة للصناعة ش.م.ك',
      crNumber: 'KW-CR-382910',
      taxNumber: 'KW-TIN-884210',
      currency: 'KWD',
      taxAuthority: 'MoF Kuwait',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
    tenantB: {
      countryCode: 'KW',
      tenantId: SEEDED_TENANT_B,
      legalEntityId: 'ent-kw-comp-001',
      companyId: 'cmp-comp-kw-001',
      companyNameEn: 'Competitor Trading Kuwait',
      companyNameAr: 'شركة المنافس للتجارة - الكويت',
      legalNameEn: 'Competitor Kuwait Holdings K.S.C.',
      legalNameAr: 'شركة المنافس الكويتية ش.م.ك',
      crNumber: 'KW-CMP-482910',
      taxNumber: 'KW-TIN-994210',
      currency: 'KWD',
      taxAuthority: 'MoF Kuwait',
      regulatoryStatus: 'PENDING_LEGAL_SME_REVIEW',
    },
  },
};

export function getDemoCountryEntitySpecs(): DemoCountryEntitySpec[] {
  return ALL_GCC_COUNTRIES.flatMap((cc) => [
    COUNTRY_ENTITY_SPECS_MAP[cc].tenantA,
    COUNTRY_ENTITY_SPECS_MAP[cc].tenantB,
  ]);
}

export function buildDemo96Matrix(): Demo96PersonaIdentity[] {
  const countryByCode = new Map(RBAC_COUNTRIES.map((c) => [c.code, c]));
  const matrix: Demo96PersonaIdentity[] = [];

  for (const countryCode of ALL_GCC_COUNTRIES) {
    const countryMeta = countryByCode.get(countryCode)!;
    const specs = COUNTRY_ENTITY_SPECS_MAP[countryCode];

    for (const roleDesc of CANONICAL_16_ROLES) {
      const ccLower = countryCode.toLowerCase();
      const roleSlug = roleDesc.roleCode.toLowerCase();
      const isTenantB = roleDesc.roleCode === 'COMPANY_ADMIN';
      const entitySpec = isTenantB ? specs.tenantB : specs.tenantA;

      matrix.push({
        id: `demo-${ccLower}-${roleSlug}`,
        email: `${roleSlug}.${ccLower}@gcc-demo.synthetic.demo`,
        handle: `@${roleSlug}.${ccLower}`,
        fullNameEn: `${roleDesc.firstNameEn} (${countryCode} · ${roleDesc.roleLabelEn})`,
        fullNameAr: `${roleDesc.firstNameAr} (${countryMeta.nameAr} · ${roleDesc.roleLabelAr})`,
        countryCode,
        countryNameEn: countryMeta.nameEn,
        countryNameAr: countryMeta.nameAr,
        currency: countryMeta.currency,
        taxAuthority: countryMeta.taxAuthority,
        regulatoryStatus: entitySpec.regulatoryStatus,
        tenantId: entitySpec.tenantId,
        tenantLabel: isTenantB ? 'Tenant B (Competitor Isolated)' : 'Tenant A (GCC Holdings Group)',
        legalEntityId: entitySpec.legalEntityId,
        legalEntityNameEn: entitySpec.legalNameEn,
        legalEntityNameAr: entitySpec.legalNameAr,
        roleCode: roleDesc.roleCode,
        roleLabelEn: roleDesc.roleLabelEn,
        roleLabelAr: roleDesc.roleLabelAr,
        rbacBridgeRole: roleDesc.rbacBridgeRole,
        category: roleDesc.category,
        scopeType: roleDesc.scopeType,
        rbacScopeType: roleDesc.rbacScopeType,
        isReadOnly: roleDesc.isReadOnly,
        accent: roleDesc.accent,
        permissions: ROLE_PERMISSIONS_MAP[roleDesc.roleCode] || [],
        isDemoOnly: true,
        classification: 'SYNTHETIC_DEMO_ONLY',
      });
    }
  }

  return matrix;
}

export const DEMO_96_PERSONA_MATRIX: Demo96PersonaIdentity[] = buildDemo96Matrix();
