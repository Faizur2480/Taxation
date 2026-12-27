import { GCCJurisdiction } from '../../../../packages/types/src';

export type JurisdictionEngineeringStatus =
  | 'INTERNALLY_VALIDATED_SCENARIOS'
  | 'REVIEW_PENDING'
  | 'SME_APPROVED'
  | 'LIVE_CERTIFIED';

export type JurisdictionApprovalStage =
  | 'REGULATORY_RESEARCH_COMPLETE'
  | 'RULES_IMPLEMENTED'
  | 'GOLDEN_VECTOR_PASSED'
  | 'INDEPENDENT_SME_REVIEW'
  | 'SECURITY_QA_ACCEPTED'
  | 'PRODUCT_OWNER_ACTIVATION';

export type VatApplicabilityStatus = 'APPLICABLE' | 'NOT_APPLICABLE' | 'FUTURE_READINESS';

export interface JurisdictionGovernanceProfile {
  jurisdiction: GCCJurisdiction;
  nameEn: string;
  nameAr: string;
  currency: string;
  currencyDecimals: number;
  taxAuthorityName: string;
  taxIdLabel: string;
  taxIdPattern: string;
  engineeringStatus: JurisdictionEngineeringStatus;
  externalLegalCertified: boolean;
  releaseRequirement: string;
  vatApplicable: boolean;
  vatStatus: VatApplicabilityStatus;
  vatNote: string;
  eInvoicingStatus: 'MANDATED_PHASED' | 'DEVELOPING_FRAMEWORK' | 'NOT_MANDATED';
  eInvoicingAuthority: string;
  coverageAreas: string[];
  approvalStages: Record<JurisdictionApprovalStage, 'COMPLETED' | 'PENDING' | 'NOT_STARTED'>;
}

export const GCC_JURISDICTION_PROFILES: Record<GCCJurisdiction, JurisdictionGovernanceProfile> = {
  AE: {
    jurisdiction: 'AE',
    nameEn: 'United Arab Emirates',
    nameAr: 'الإمارات العربية المتحدة',
    currency: 'AED',
    currencyDecimals: 2,
    taxAuthorityName: 'Federal Tax Authority (FTA)',
    taxIdLabel: 'TRN (15 digits)',
    taxIdPattern: '^\\d{15}$',
    engineeringStatus: 'INTERNALLY_VALIDATED_SCENARIOS',
    externalLegalCertified: false,
    releaseRequirement: 'Independent UAE SME approval',
    vatApplicable: true,
    vatStatus: 'APPLICABLE',
    vatNote: 'Standard 5% VAT, zero-rated exports, exempt supplies, and reverse charge mechanism implemented.',
    eInvoicingStatus: 'DEVELOPING_FRAMEWORK',
    eInvoicingAuthority: 'UAE MoF / FTA (ASP model)',
    coverageAreas: ['Corporate Tax', 'VAT', 'Withholding-related assessments', 'Excise', 'Transfer Pricing', 'e-Invoicing'],
    approvalStages: {
      REGULATORY_RESEARCH_COMPLETE: 'COMPLETED',
      RULES_IMPLEMENTED: 'COMPLETED',
      GOLDEN_VECTOR_PASSED: 'COMPLETED',
      INDEPENDENT_SME_REVIEW: 'PENDING',
      SECURITY_QA_ACCEPTED: 'PENDING',
      PRODUCT_OWNER_ACTIVATION: 'PENDING',
    },
  },
  SA: {
    jurisdiction: 'SA',
    nameEn: 'Kingdom of Saudi Arabia',
    nameAr: 'المملكة العربية السعودية',
    currency: 'SAR',
    currencyDecimals: 2,
    taxAuthorityName: 'Zakat, Tax and Customs Authority (ZATCA)',
    taxIdLabel: 'VAT Registration (15 digits)',
    taxIdPattern: '^\\d{15}$',
    engineeringStatus: 'INTERNALLY_VALIDATED_SCENARIOS',
    externalLegalCertified: false,
    releaseRequirement: 'Independent Saudi SME approval',
    vatApplicable: true,
    vatStatus: 'APPLICABLE',
    vatNote: 'Standard 15% VAT, reverse charge imported services, and WHT categories implemented.',
    eInvoicingStatus: 'MANDATED_PHASED',
    eInvoicingAuthority: 'ZATCA FATOORA Phase 2 (CSID required)',
    coverageAreas: ['Zakat', 'Corporate Income Tax', 'VAT', 'Withholding Tax', 'Excise', 'Transfer Pricing', 'ZATCA e-Invoicing'],
    approvalStages: {
      REGULATORY_RESEARCH_COMPLETE: 'COMPLETED',
      RULES_IMPLEMENTED: 'COMPLETED',
      GOLDEN_VECTOR_PASSED: 'COMPLETED',
      INDEPENDENT_SME_REVIEW: 'PENDING',
      SECURITY_QA_ACCEPTED: 'PENDING',
      PRODUCT_OWNER_ACTIVATION: 'PENDING',
    },
  },
  QA: {
    jurisdiction: 'QA',
    nameEn: 'Qatar',
    nameAr: 'دولة قطر',
    currency: 'QAR',
    currencyDecimals: 2,
    taxAuthorityName: 'General Tax Authority (GTA)',
    taxIdLabel: 'Tax Card / TIN',
    taxIdPattern: '^[A-Za-z0-9-]{6,20}$',
    engineeringStatus: 'REVIEW_PENDING',
    externalLegalCertified: false,
    releaseRequirement: 'Qatar SME approval',
    vatApplicable: false,
    vatStatus: 'NOT_APPLICABLE',
    vatNote: 'General VAT is not implemented in Qatar as of 2026. The engine must never invent a VAT calculation for QA transactions.',
    eInvoicingStatus: 'NOT_MANDATED',
    eInvoicingAuthority: 'GTA (future readiness only)',
    coverageAreas: ['Income Tax', 'Withholding Tax', 'Excise', 'Customs', 'Tax Registration', 'Future VAT Readiness'],
    approvalStages: {
      REGULATORY_RESEARCH_COMPLETE: 'COMPLETED',
      RULES_IMPLEMENTED: 'COMPLETED',
      GOLDEN_VECTOR_PASSED: 'PENDING',
      INDEPENDENT_SME_REVIEW: 'PENDING',
      SECURITY_QA_ACCEPTED: 'NOT_STARTED',
      PRODUCT_OWNER_ACTIVATION: 'NOT_STARTED',
    },
  },
  KW: {
    jurisdiction: 'KW',
    nameEn: 'Kuwait',
    nameAr: 'دولة الكويت',
    currency: 'KWD',
    currencyDecimals: 3,
    taxAuthorityName: 'Kuwait Ministry of Finance (Tax Department)',
    taxIdLabel: 'Tax Registration Number',
    taxIdPattern: '^[A-Za-z0-9-]{6,20}$',
    engineeringStatus: 'REVIEW_PENDING',
    externalLegalCertified: false,
    releaseRequirement: 'Kuwait SME approval',
    vatApplicable: false,
    vatStatus: 'NOT_APPLICABLE',
    vatNote: 'General VAT is not implemented in Kuwait as of 2026. The engine must never invent a VAT calculation for KW transactions.',
    eInvoicingStatus: 'NOT_MANDATED',
    eInvoicingAuthority: 'MoF (future readiness only)',
    coverageAreas: ['Corporate Income Tax', 'Withholding-related obligations', 'Customs', 'Tax Registration', 'Future VAT Readiness'],
    approvalStages: {
      REGULATORY_RESEARCH_COMPLETE: 'COMPLETED',
      RULES_IMPLEMENTED: 'COMPLETED',
      GOLDEN_VECTOR_PASSED: 'PENDING',
      INDEPENDENT_SME_REVIEW: 'PENDING',
      SECURITY_QA_ACCEPTED: 'NOT_STARTED',
      PRODUCT_OWNER_ACTIVATION: 'NOT_STARTED',
    },
  },
  BH: {
    jurisdiction: 'BH',
    nameEn: 'Bahrain',
    nameAr: 'مملكة البحرين',
    currency: 'BHD',
    currencyDecimals: 3,
    taxAuthorityName: 'National Bureau for Revenue (NBR)',
    taxIdLabel: 'VAT Account Number (15 digits)',
    taxIdPattern: '^\\d{15}$',
    engineeringStatus: 'REVIEW_PENDING',
    externalLegalCertified: false,
    releaseRequirement: 'Bahrain SME approval',
    vatApplicable: true,
    vatStatus: 'APPLICABLE',
    vatNote: 'Standard 10% VAT framework modeled; pending independent Bahrain SME sign-off before regulated launch.',
    eInvoicingStatus: 'DEVELOPING_FRAMEWORK',
    eInvoicingAuthority: 'NBR (readiness tracking)',
    coverageAreas: ['VAT', 'Corporate Tax applicability', 'Withholding-related assessments', 'Excise', 'Multinational Minimum Tax (DMTT)'],
    approvalStages: {
      REGULATORY_RESEARCH_COMPLETE: 'COMPLETED',
      RULES_IMPLEMENTED: 'COMPLETED',
      GOLDEN_VECTOR_PASSED: 'PENDING',
      INDEPENDENT_SME_REVIEW: 'PENDING',
      SECURITY_QA_ACCEPTED: 'NOT_STARTED',
      PRODUCT_OWNER_ACTIVATION: 'NOT_STARTED',
    },
  },
  OM: {
    jurisdiction: 'OM',
    nameEn: 'Oman',
    nameAr: 'سلطنة عُمان',
    currency: 'OMR',
    currencyDecimals: 3,
    taxAuthorityName: 'Oman Tax Authority (OTA)',
    taxIdLabel: 'Tax Identification Number / VATIN',
    taxIdPattern: '^[A-Za-z0-9-]{8,20}$',
    engineeringStatus: 'REVIEW_PENDING',
    externalLegalCertified: false,
    releaseRequirement: 'Oman SME approval',
    vatApplicable: true,
    vatStatus: 'APPLICABLE',
    vatNote: 'Standard 5% VAT framework modeled; pending independent Oman SME sign-off before regulated launch.',
    eInvoicingStatus: 'DEVELOPING_FRAMEWORK',
    eInvoicingAuthority: 'Oman Tax Authority (OTA)',
    coverageAreas: ['Corporate Income Tax', 'VAT', 'Withholding Tax', 'Excise', 'Transfer Pricing', 'e-Invoicing'],
    approvalStages: {
      REGULATORY_RESEARCH_COMPLETE: 'COMPLETED',
      RULES_IMPLEMENTED: 'COMPLETED',
      GOLDEN_VECTOR_PASSED: 'PENDING',
      INDEPENDENT_SME_REVIEW: 'PENDING',
      SECURITY_QA_ACCEPTED: 'NOT_STARTED',
      PRODUCT_OWNER_ACTIVATION: 'NOT_STARTED',
    },
  },
};

export const GCC_JURISDICTION_CODES: GCCJurisdiction[] = ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'];

export class JurisdictionGovernanceService {
  public static listProfiles(): JurisdictionGovernanceProfile[] {
    return GCC_JURISDICTION_CODES.map((code) => ({ ...GCC_JURISDICTION_PROFILES[code] }));
  }

  public static getProfile(code: string): JurisdictionGovernanceProfile | undefined {
    const upper = code.trim().toUpperCase() as GCCJurisdiction;
    return GCC_JURISDICTION_PROFILES[upper] ? { ...GCC_JURISDICTION_PROFILES[upper] } : undefined;
  }

  public static isVatApplicable(code: string): boolean {
    return Boolean(this.getProfile(code)?.vatApplicable);
  }
}
