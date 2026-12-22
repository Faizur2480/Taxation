import { GCCCountry } from './architecture';

export type ConsultancyRole =
  | 'SUPER_ADMIN'
  | 'PRACTICE_MANAGER'
  | 'TAX_MANAGER'
  | 'SENIOR_TAX_CONSULTANT'
  | 'TAX_CONSULTANT'
  | 'FINANCE_MANAGER'
  | 'ACCOUNTANT'
  | 'COMPLIANCE_OFFICER'
  | 'CLIENT_RELATIONSHIP_MANAGER'
  | 'OPERATIONS_EXECUTIVE'
  | 'CLIENT_USER';

export interface ConsultancyClient {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  country: GCCCountry;
  industry: string;
  commercialRegNumber: string;
  tinOrTrn: string;
  taxAuthority: string;
  primaryCurrency: string;
  annualRevenueLocal: number;
  contactPerson: string;
  contactEmail: string;
  status: 'ACTIVE' | 'AUDIT_IN_PROGRESS' | 'ONBOARDING' | 'RESTRUCTURING';
  taxTypes: ('CIT' | 'VAT' | 'WHT' | 'ZAKAT' | 'TP' | 'ESR')[];
  assignedStaffIds: string[];
}

export interface ConsultancyUserPersona {
  id: string;
  nameEn: string;
  nameAr: string;
  email: string;
  avatar: string;
  initials: string;
  role: ConsultancyRole;
  roleLabelEn: string;
  roleLabelAr: string;
  roleCategory: 'GLOBAL_LEADERSHIP' | 'PRACTICE_MANAGEMENT' | 'TAX_PRACTICE' | 'FINANCE_ACCOUNTING' | 'COMPLIANCE_OPS' | 'EXTERNAL_CLIENT';
  assignedCountry: GCCCountry | 'ALL';
  canSelectCountry: boolean;
  assignedClientIds: string[]; // List of client IDs this user can access
  hasFullCountryClientAccess?: boolean; // Practice Manager & Super Admin access all clients in country
  permissions: string[];
  responsibilitiesEn: string[];
  responsibilitiesAr: string[];
  sampleRestrictedAction?: string;
}

export interface CountryFinanceTaxConfig {
  countryCode: GCCCountry;
  countryNameEn: string;
  countryNameAr: string;
  flag: string;
  currency: string;
  currencySymbol: string;
  taxAuthorityName: string;
  taxAuthorityShort: string;
  electronicPortal: string;
  governingLaw: string;
  standardCitRate: string;
  standardVatRate: number;
  whtRoyaltiesRate: number;
  whtServicesRate: number;
  zakatApplicable: boolean;
  zakatRate?: string;
  eInvoicingStandard: string;
  fiscalYearRules: string;
  filingDeadlineWindow: string;
  statutoryAuditThreshold: string;
  specialRegimes: string[];
}
