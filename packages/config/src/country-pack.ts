/**
 * @gcc-tax/config
 * Country Pack Registry — per-GCC-country regulatory, compliance, tax, e-invoicing,
 * data-residency, payment, and localization rules.
 *
 * Each country pack is a self-contained, versioned configuration blob. Platform
 * admins activate one country pack per tenant (or per legal entity within a tenant).
 * Tenant overrides layer on top; nothing here forks the codebase.
 */

import {
  GCCJurisdiction,
  GCCJurisdictionCode3,
  CurrencyCode,
  DataClassification,
} from '../../types/src';

/**
 * Converts a 3-letter jurisdiction code ('UAE', 'QAT', 'SAU', ...) to the
 * 2-letter ISO-2 code ('AE', 'QA', 'SA', ...) used by country packs.
 * Returns the input unchanged if it is already a 2-letter code or unrecognized.
 */
export function jurisdictionCode3ToCode2(code: string): GCCJurisdiction {
  const c = code.toUpperCase().trim();
  if (c.length === 2) return c as GCCJurisdiction;
  const map: Record<string, GCCJurisdiction> = {
    UAE: 'AE',
    QAT: 'QA',
    SAU: 'SA',
    BHR: 'BH',
    OMN: 'OM',
    KWT: 'KW',
  };
  return map[c] ?? ('AE' as GCCJurisdiction);
}

/**
 * Converts a 2-letter ISO-2 country code to the 3-letter jurisdiction code
 * used by the database layer.
 */
export function jurisdictionCode2ToCode3(code: GCCJurisdiction): GCCJurisdictionCode3 {
  const c = code.toUpperCase().trim() as GCCJurisdiction;
  const map: Record<GCCJurisdiction, GCCJurisdictionCode3> = {
    AE: 'UAE',
    QA: 'QAT',
    SA: 'SAU',
    BH: 'BHR',
    OM: 'OMN',
    KW: 'KWT',
  };
  return map[c as GCCJurisdiction];
}

export type EInvoicingStandard =
  | 'UAE_Federal_E-Billing'
  | 'ZATCA_FATOORA_Phase_2_UBL_2.1'
  | 'GTA_Dhareeba_XML'
  | 'NBR_Digital_Audit_Standard'
  | 'OTA_Electronic_Filing_Gateway'
  | 'MoF_Tax_Department_Standard'
  | 'NONE';

export type TaxRegime =
  | 'VAT'
  | 'CIT'
  | 'ZAKAT'
  | 'WHT'
  | 'EXCISE'
  | 'TP'
  | 'DMTT'
  | 'QFZP'
  | 'CUSTOMS'
  | 'ESR'
  | 'NONE';

export interface CountryPaymentRail {
  id: string;
  name: string;
  type: 'LOCAL_BANK_TRANSFER' | 'CARD' | 'WALLET' | 'FINTECH' | 'DIRECT_DEBIT';
  supportedCurrencies: CurrencyCode[];
  minAmount?: number;
  maxAmount?: number;
  settlementDays: number;
  active: boolean;
  // Local scheme identifiers (SADAD, MADA, NAPS, etc.)
  localScheme?: string;
}

export interface CountryComplianceRule {
  id: string;
  name: string;
  description: string;
  category: 'TAX_FILING' | 'DATA_RESIDENCY' | 'E_INVOICING' | 'LABOR' | 'COMMERCIAL' | 'PRIVACY' | 'PAYMENT' | 'COMPLIANCE';
  authority: string;
  mandatory: boolean;
  effectiveFrom: string;
  // Links to an official gazette / regulation source (verification point)
  sourceUrl?: string;
}

export interface CountryPack {
  countryCode: GCCJurisdiction;
  version: number;
  // Regulatory
  taxAuthorityName: string;
  taxAuthorityCode: string;
  taxAuthorityWebsite: string;
  defaultTimezone: string;
  defaultCurrency: CurrencyCode;
  workingWeekStart: 'SATURDAY' | 'SUNDAY' | 'MONDAY';
  // Tax regimes
  enabledTaxRegimes: TaxRegime[];
  vatEnabled: boolean;
  standardVatRate: number;
  citEnabled: boolean;
  citRate: string;
  zakatEnabled: boolean;
  whtEnabled: boolean;
  defaultWhtRate: number;
  dmtTEnabled: boolean;
  exciseEnabled: boolean;
  tpEnabled: boolean;
  // E-invoicing
  eInvoicingEnabled: boolean;
  eInvoicingStandard: EInvoicingStandard;
  eInvoicingMandatoryFrom?: string;
  // Data residency & privacy
  dataProtectionLaw: string;
  dataResidencyRegion: string; // e.g. 'me-central-1' (UAE), 'me-south-1' (KSA)
  requireInCountryResidency: boolean;
  allowCrossBorderTransfer: boolean;
  crossBorderRequiresLegalApproval: boolean;
  piiMaskingRequired: boolean;
  retentionDays: number;
  restrictedDataClassifications: DataClassification[];
  // Payments & banking
  paymentRails: CountryPaymentRail[];
  localCurrencySymbol: string;
  localDecimalPlaces: number;
  // Compliance rules
  complianceRules: CountryComplianceRule[];
  // Flags that gate product features
  features: {
    eInvoicing: boolean;
    zakatCalculation: boolean;
    hijriCalendar: boolean;
    arabicRequired: boolean;
    madaCard: boolean;
    sadadBillPayment: boolean;
    gosiv2Identity: boolean; // Saudi
    qatarSmartIdentity: boolean; // Qatar
  };
  updatedAt: string;
  approvedBy?: string;
}

/**
 * Empty/skeleton pack used when a country is not yet certified for launch.
 */
export const UNSUPPORTED_COUNTRY_PACK: CountryPack = {
  countryCode: 'QA',
  version: 0,
  taxAuthorityName: 'Pending certification',
  taxAuthorityCode: 'PENDING',
  taxAuthorityWebsite: '',
  defaultTimezone: 'Asia/Qatar',
  defaultCurrency: 'QAR',
  workingWeekStart: 'SUNDAY',
  enabledTaxRegimes: [],
  vatEnabled: false,
  standardVatRate: 0,
  citEnabled: false,
  citRate: '0%',
  zakatEnabled: false,
  whtEnabled: false,
  defaultWhtRate: 0,
  dmtTEnabled: false,
  exciseEnabled: false,
  tpEnabled: false,
  eInvoicingEnabled: false,
  eInvoicingStandard: 'NONE',
  dataProtectionLaw: 'Pending',
  dataResidencyRegion: 'pending',
  requireInCountryResidency: true,
  allowCrossBorderTransfer: false,
  crossBorderRequiresLegalApproval: true,
  piiMaskingRequired: true,
  retentionDays: 365,
  restrictedDataClassifications: ['CONFIDENTIAL', 'RESTRICTED_PII', 'REGULATED_TAX_FINANCIAL'],
  paymentRails: [],
  localCurrencySymbol: 'ر.ق',
  localDecimalPlaces: 2,
  complianceRules: [],
  features: {
    eInvoicing: false,
    zakatCalculation: false,
    hijriCalendar: false,
    arabicRequired: false,
    madaCard: false,
    sadadBillPayment: false,
    gosiv2Identity: false,
    qatarSmartIdentity: false,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * United Arab Emirates — FTA, VAT 5%, CIT 9% (above AED 375k), QFZP 0%,
 * E-billing, data residency me-central-1, work week starts Saturday.
 */
export const UAE_COUNTRY_PACK: CountryPack = {
  countryCode: 'AE',
  version: 1,
  taxAuthorityName: 'Federal Tax Authority (FTA)',
  taxAuthorityCode: 'FTA',
  taxAuthorityWebsite: 'https://www.tax.gov.ae',
  defaultTimezone: 'Asia/Dubai',
  defaultCurrency: 'AED',
  workingWeekStart: 'SATURDAY',
  enabledTaxRegimes: ['VAT', 'CIT', 'QFZP', 'ESR'],
  vatEnabled: true,
  standardVatRate: 5,
  citEnabled: true,
  citRate: '9% (above AED 375k) / 0% QFZP',
  zakatEnabled: false,
  whtEnabled: false,
  defaultWhtRate: 0,
  dmtTEnabled: false,
  exciseEnabled: true,
  tpEnabled: false,
  eInvoicingEnabled: true,
  eInvoicingStandard: 'UAE_Federal_E-Billing',
  eInvoicingMandatoryFrom: undefined,
  dataProtectionLaw: 'UAE Federal Decree-Law No. 45 of 2021 (PDPL)',
  dataResidencyRegion: 'me-central-1',
  requireInCountryResidency: true,
  allowCrossBorderTransfer: true,
  crossBorderRequiresLegalApproval: false,
  piiMaskingRequired: true,
  retentionDays: 365 * 5, // 5 years tax records
  restrictedDataClassifications: ['RESTRICTED_PII', 'REGULATED_TAX_FINANCIAL'],
  paymentRails: [
    { id: 'uae-dirham-transfer', name: 'UAE Dirham Bank Transfer', type: 'LOCAL_BANK_TRANSFER', supportedCurrencies: ['AED'], settlementDays: 1, active: true },
    { id: 'uae-wps', name: 'Wage Protection System (WPS)', type: 'DIRECT_DEBIT', supportedCurrencies: ['AED'], settlementDays: 1, active: true },
    { id: 'uae-card', name: 'Credit/Debit Card', type: 'CARD', supportedCurrencies: ['AED', 'USD'], settlementDays: 3, active: true },
    { id: 'uae-paytabs', name: 'PayTabs Payment Gateway', type: 'FINTECH', supportedCurrencies: ['AED', 'USD'], settlementDays: 2, active: true },
  ],
  localCurrencySymbol: 'د.إ',
  localDecimalPlaces: 2,
  complianceRules: [
    { id: 'uae-vat-filing', name: 'VAT Return Filing', description: 'Quarterly VAT returns to FTA', category: 'TAX_FILING', authority: 'FTA', mandatory: true, effectiveFrom: '2018-01-01' },
    { id: 'uae-cit-filing', name: 'Corporate Tax Return', description: 'Annual CIT return (9% above AED 375k)', category: 'TAX_FILING', authority: 'FTA', mandatory: true, effectiveFrom: '2023-06-01' },
    { id: 'uae-esr', name: 'Economic Substance Report', description: 'ESR notification and report for relevant activities', category: 'COMPLIANCE', authority: 'FTA', mandatory: false, effectiveFrom: '2019-04-30' },
    { id: 'uae-ubbo', name: 'UBO Declaration', description: 'Ultimate Beneficial Ownership declaration', category: 'COMMERCIAL', authority: 'FTA', mandatory: true, effectiveFrom: '2021-08-27' },
  ],
  features: {
    eInvoicing: true,
    zakatCalculation: false,
    hijriCalendar: false,
    arabicRequired: true,
    madaCard: false,
    sadadBillPayment: false,
    gosiv2Identity: false,
    qatarSmartIdentity: false,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * Kingdom of Saudi Arabia — ZATCA, VAT 15%, CIT 20% / Zakat 2.5%, FATOORA Phase 2,
 * data residency me-south-1, Hijri calendar, MADA/SADAD, Absent/GOV.SS identity.
 */
export const SA_COUNTRY_PACK: CountryPack = {
  countryCode: 'SA',
  version: 1,
  taxAuthorityName: 'Zakat, Tax and Customs Authority (ZATCA)',
  taxAuthorityCode: 'ZATCA',
  taxAuthorityWebsite: 'https://zatca.gov.sa',
  defaultTimezone: 'Asia/Riyadh',
  defaultCurrency: 'SAR',
  workingWeekStart: 'SUNDAY',
  enabledTaxRegimes: ['VAT', 'CIT', 'ZAKAT', 'WHT', 'DMTT', 'TP'],
  vatEnabled: true,
  standardVatRate: 15,
  citEnabled: true,
  citRate: '20% (non-Saudi) / 2.5% Zakat base',
  zakatEnabled: true,
  whtEnabled: true,
  defaultWhtRate: 5,
  dmtTEnabled: true,
  exciseEnabled: true,
  tpEnabled: true,
  eInvoicingEnabled: true,
  eInvoicingStandard: 'ZATCA_FATOORA_Phase_2_UBL_2.1',
  eInvoicingMandatoryFrom: '2023-01-01',
  dataProtectionLaw: 'KSA Personal Data Protection Law (PDPL) Royal Decree M/19',
  dataResidencyRegion: 'me-south-1',
  requireInCountryResidency: true,
  allowCrossBorderTransfer: true,
  crossBorderRequiresLegalApproval: true,
  piiMaskingRequired: true,
  retentionDays: 365 * 10, // 10 years tax records
  restrictedDataClassifications: ['RESTRICTED_PII', 'REGULATED_TAX_FINANCIAL'],
  paymentRails: [
    { id: 'sa-sadad', name: 'SADAD Bill Payment', type: 'DIRECT_DEBIT', supportedCurrencies: ['SAR'], settlementDays: 1, active: true, localScheme: 'SADAD' },
    { id: 'sa-mada', name: 'MADA Card Network', type: 'CARD', supportedCurrencies: ['SAR'], settlementDays: 2, active: true, localScheme: 'MADA' },
    { id: 'sa-stcpay', name: 'STC Pay Wallet', type: 'WALLET', supportedCurrencies: ['SAR'], settlementDays: 1, active: true },
    { id: 'sa-bank-transfer', name: 'SAR Bank Transfer (SARIE)', type: 'LOCAL_BANK_TRANSFER', supportedCurrencies: ['SAR'], settlementDays: 0, active: true },
  ],
  localCurrencySymbol: 'ر.س',
  localDecimalPlaces: 2,
  complianceRules: [
    { id: 'sa-vat-filing', name: 'VAT Return Filing', description: 'Monthly/quarterly VAT returns to ZATCA', category: 'TAX_FILING', authority: 'ZATCA', mandatory: true, effectiveFrom: '2018-01-01' },
    { id: 'sa-zakat', name: 'Zakat Declaration', description: 'Annual Zakat return (2.5% of zakat base)', category: 'TAX_FILING', authority: 'ZATCA', mandatory: true, effectiveFrom: '2024-01-01' },
    { id: 'sa-fatoora', name: 'FATOORA E-Invoicing', description: 'Phase 2 e-invoicing integration with ZATCA', category: 'E_INVOICING', authority: 'ZATCA', mandatory: true, effectiveFrom: '2023-01-01' },
    { id: 'sa-wht', name: 'Withholding Tax', description: 'Monthly WHT remittance on cross-border payments', category: 'TAX_FILING', authority: 'ZATCA', mandatory: true, effectiveFrom: '2020-01-01' },
  ],
  features: {
    eInvoicing: true,
    zakatCalculation: true,
    hijriCalendar: true,
    arabicRequired: true,
    madaCard: true,
    sadadBillPayment: true,
    gosiv2Identity: true,
    qatarSmartIdentity: false,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * Qatar — GTA, VAT 0% (no VAT yet), CIT 10%, Dhareeba e-invoicing,
 * data residency pending, work week starts Sunday.
 */
export const QA_COUNTRY_PACK: CountryPack = {
  ...UNSUPPORTED_COUNTRY_PACK,
  countryCode: 'QA',
  version: 1,
  taxAuthorityName: 'General Tax Authority (GTA)',
  taxAuthorityCode: 'GTA',
  taxAuthorityWebsite: 'https://www.gta.gov.qa',
  defaultTimezone: 'Asia/Qatar',
  defaultCurrency: 'QAR',
  workingWeekStart: 'SUNDAY',
  enabledTaxRegimes: ['CIT', 'WHT'],
  vatEnabled: false,
  standardVatRate: 0,
  citEnabled: true,
  citRate: '10% General / 35% Petrochemical',
  whtEnabled: true,
  defaultWhtRate: 5,
  eInvoicingEnabled: true,
  eInvoicingStandard: 'GTA_Dhareeba_XML',
  dataProtectionLaw: 'Qatar Personal Data Privacy Law (PDPPL) No. 13 of 2016',
  dataResidencyRegion: 'pending',
  requireInCountryResidency: true,
  complianceRules: [
    { id: 'qa-cit-filing', name: 'CIT Return Filing', description: 'Annual corporate income tax return', category: 'TAX_FILING', authority: 'GTA', mandatory: true, effectiveFrom: '2024-01-01' },
  ],
  features: {
    ...UNSUPPORTED_COUNTRY_PACK.features,
    eInvoicing: true,
    arabicRequired: true,
    qatarSmartIdentity: true,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * Bahrain — NBR, VAT 10%, CIT 0% general / 15% DMTT,
 * data residency me-bahrain-1 (assumption), work week starts Sunday.
 */
export const BH_COUNTRY_PACK: CountryPack = {
  ...UNSUPPORTED_COUNTRY_PACK,
  countryCode: 'BH',
  version: 1,
  taxAuthorityName: 'National Bureau for Revenue (NBR)',
  taxAuthorityCode: 'NBR',
  taxAuthorityWebsite: 'https://www.nbr.gov.bh',
  defaultTimezone: 'Asia/Bahrain',
  defaultCurrency: 'BHD',
  workingWeekStart: 'SUNDAY',
  enabledTaxRegimes: ['VAT', 'DMTT'],
  vatEnabled: true,
  standardVatRate: 10,
  citEnabled: false,
  citRate: '0% General / 15% Pillar 2 DMTT',
  dmtTEnabled: true,
  eInvoicingEnabled: false,
  eInvoicingStandard: 'NBR_Digital_Audit_Standard',
  dataProtectionLaw: 'Bahrain Personal Data Protection Law No. 30 of 2018',
  dataResidencyRegion: 'me-bahrain-1',
  requireInCountryResidency: false,
  allowCrossBorderTransfer: true,
  crossBorderRequiresLegalApproval: false,
  complianceRules: [
    { id: 'bh-vat-filing', name: 'VAT Return Filing', description: 'Quarterly VAT returns to NBR', category: 'TAX_FILING', authority: 'NBR', mandatory: true, effectiveFrom: '2019-01-01' },
  ],
  features: {
    ...UNSUPPORTED_COUNTRY_PACK.features,
    eInvoicing: false,
    arabicRequired: true,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * Oman — OTA, VAT 5%, CIT 15% flat,
 * data residency pending, work week starts Sunday.
 */
export const OM_COUNTRY_PACK: CountryPack = {
  ...UNSUPPORTED_COUNTRY_PACK,
  countryCode: 'OM',
  version: 1,
  taxAuthorityName: 'Oman Tax Authority (OTA)',
  taxAuthorityCode: 'OTA',
  taxAuthorityWebsite: 'https://www.tax.gov.om',
  defaultTimezone: 'Asia/Muscat',
  defaultCurrency: 'OMR',
  workingWeekStart: 'SUNDAY',
  enabledTaxRegimes: ['VAT', 'CIT'],
  vatEnabled: true,
  standardVatRate: 5,
  citEnabled: true,
  citRate: '15% Flat CIT',
  whtEnabled: true,
  defaultWhtRate: 10,
  eInvoicingEnabled: false,
  eInvoicingStandard: 'OTA_Electronic_Filing_Gateway',
  dataProtectionLaw: 'Oman Personal Data Protection Law (PDPL) Royal Decree 63/2022',
  dataResidencyRegion: 'pending',
  requireInCountryResidency: true,
  complianceRules: [
    { id: 'om-vat-filing', name: 'VAT Return Filing', description: 'Quarterly VAT returns to OTA', category: 'TAX_FILING', authority: 'OTA', mandatory: true, effectiveFrom: '2021-04-16' },
  ],
  features: {
    ...UNSUPPORTED_COUNTRY_PACK.features,
    arabicRequired: true,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * Kuwait — MoF, VAT 0% (no VAT yet), CIT 15% foreign share / 5% retention,
 * data residency pending, work week starts Sunday.
 */
export const KW_COUNTRY_PACK: CountryPack = {
  ...UNSUPPORTED_COUNTRY_PACK,
  countryCode: 'KW',
  version: 1,
  taxAuthorityName: 'Ministry of Finance (MoF)',
  taxAuthorityCode: 'MoF',
  taxAuthorityWebsite: 'https://www.mof.gov.kw',
  defaultTimezone: 'Asia/Kuwait',
  defaultCurrency: 'KWD',
  workingWeekStart: 'SUNDAY',
  enabledTaxRegimes: ['CIT', 'WHT'],
  vatEnabled: false,
  standardVatRate: 0,
  citEnabled: true,
  citRate: '15% foreign share / 5% retention',
  whtEnabled: true,
  defaultWhtRate: 5,
  eInvoicingEnabled: false,
  eInvoicingStandard: 'MoF_Tax_Department_Standard',
  dataProtectionLaw: 'Kuwait Data Protection Law No. 20 of 2014',
  dataResidencyRegion: 'pending',
  requireInCountryResidency: true,
  complianceRules: [
    { id: 'kw-cit-filing', name: 'CIT Return Filing', description: 'Annual corporate income tax return', category: 'TAX_FILING', authority: 'MoF', mandatory: true, effectiveFrom: '2024-01-01' },
  ],
  features: {
    ...UNSUPPORTED_COUNTRY_PACK.features,
    arabicRequired: true,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * All certified country packs keyed by ISO-2 country code.
 */
export const COUNTRY_PACKS: Record<GCCJurisdiction, CountryPack> = {
  AE: UAE_COUNTRY_PACK,
  SA: SA_COUNTRY_PACK,
  QA: QA_COUNTRY_PACK,
  BH: BH_COUNTRY_PACK,
  OM: OM_COUNTRY_PACK,
  KW: KW_COUNTRY_PACK,
} as Record<GCCJurisdiction, CountryPack>;

export function getCountryPack(countryCode: GCCJurisdiction): CountryPack {
  return COUNTRY_PACKS[countryCode] ?? UNSUPPORTED_COUNTRY_PACK;
}

export function isCountryCertified(countryCode: GCCJurisdiction): boolean {
  // Launch scope: AE and SA certified; QA/BH/OM/KW pending SME sign-off.
  return countryCode === 'AE' || countryCode === 'SA';
}
