import { GCCJurisdiction, TaxType } from '../../../types/src';

export type EntityStatus = 'ACTIVE' | 'INACTIVE' | 'UNDER_FORMATION' | 'LIQUIDATING' | 'SUSPENDED' | 'ARCHIVED';

export type LegalFormType = 
  | 'WLL'          // With Limited Liability (Qatar / Kuwait / Bahrain)
  | 'LLC'          // Limited Liability Company (UAE / Oman / Saudi Arabia)
  | 'FZ_LLC'       // Free Zone LLC (UAE / Qatar QFC)
  | 'CJSC'         // Closed Joint Stock Company (Saudi Arabia)
  | 'OJSC'         // Open Joint Stock Company (Public Listed)
  | 'SPC'          // Single Person Company (Bahrain / Oman)
  | 'BRANCH'       // Branch of Foreign Company
  | 'HOLDING'      // Holding Company
  | 'BSC'
  | 'SAOC'
  | 'KSCC';

export interface Shareholder {
  id: string;
  nameEn: string;
  nameAr?: string;
  nationalityCountryCode: GCCJurisdiction | 'US' | 'GB' | 'DE' | 'SG' | 'OTHER';
  isGCCNational: boolean;
  isSaudiNational: boolean;
  equityPercentage: number;
  votingPercentage: number;
  shareholderType: 'INDIVIDUAL' | 'CORPORATE';
  isUltimateBeneficialOwner: boolean;
  registrationOrIdNumber: string;
}

export interface Director {
  id: string;
  fullNameEn: string;
  fullNameAr?: string;
  position: 'MANAGING_DIRECTOR' | 'BOARD_CHAIRMAN' | 'CFO' | 'TAX_DIRECTOR' | 'BOARD_MEMBER';
  nationality: string;
  nationalIdOrPassport: string;
  appointmentDate: string;
  isAuthorizedSignatory: boolean;
  email: string;
  phone?: string;
}

export interface BusinessActivity {
  id: string;
  isic4Code: string;
  nameEn: string;
  nameAr?: string;
  isPrimary: boolean;
  isQualifyingFreeZoneActivity: boolean;
  licenseExpiryDate?: string;
}

export interface Branch {
  id: string;
  legalEntityId?: string;
  branchCode: string;
  nameEn: string;
  nameAr?: string;
  city: string;
  countryCode?: GCCJurisdiction;
  addressEn?: string;
  addressLine?: string;
  postalCode?: string;
  isMainBranch: boolean;
  taxRegistrationNumber?: string;
  managerName?: string;
  status: 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
  createdAt?: string;
}

export interface TaxRegistration {
  id: string;
  legalEntityId?: string;
  taxType: TaxType;
  registrationNumber: string;
  effectiveFrom?: string;
  effectiveDate?: string;
  expiryDate?: string;
  status: 'ACTIVE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'DEREGISTERED';
  filingFrequency?: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  taxAuthorityName?: string;
  taxAuthorityShort?: string;
  certificateDocumentName?: string;
  certificateDocumentHash?: string;
  notes?: string;
}

export interface TaxProfile {
  isFreeZoneEntity: boolean;
  freeZoneName?: string;
  isQualifyingFreeZonePerson: boolean;
  qualifyingRevenuePercentage?: number;
  saudiShareholdingPercentage: number;
  foreignShareholdingPercentage: number;
  smallBusinessReliefEligible: boolean;
  isZakatPayer: boolean;
  transferPricingDocumentationRequired: boolean;
}

export interface LegalEntity {
  id: string;
  tenantId: string;
  companyId: string;
  entityCode: string;
  legalNameEn: string;
  legalNameAr: string;
  tradeNameEn?: string;
  tradeNameAr?: string;
  countryCode: GCCJurisdiction;
  legalForm: LegalFormType;
  commercialRegistrationNumber: string;
  crIssueDate?: string;
  crExpiryDate: string;
  jurisdictionName?: string;
  functionalCurrency?: 'QAR' | 'AED' | 'SAR' | 'BHD' | 'OMR' | 'KWD' | 'USD';
  financialYearStartMonth?: number;
  financialYearEndMonth?: number;
  status: EntityStatus;
  
  isFreeZoneEntity?: boolean;
  freeZoneName?: string;
  isQualifyingFreeZonePerson?: boolean;
  saudiShareholdingPct?: number;
  foreignShareholdingPct?: number;

  taxProfile?: TaxProfile;
  taxRegistrations?: TaxRegistration[];
  branches: Branch[];
  businessActivities?: BusinessActivity[];
  shareholders?: Shareholder[];
  directors?: Director[];
  activities?: any[];
  
  createdAt: string;
  updatedAt: string;
}

export interface Company {
  id: string;
  tenantId: string;
  companyCode: string;
  nameEn: string;
  nameAr: string;
  groupHoldingNameEn?: string;
  groupHoldingNameAr?: string;
  headquartersCountry?: GCCJurisdiction;
  headquartersCity?: string;
  baseCurrency: 'USD' | 'QAR' | 'AED' | 'SAR' | string;
  fiscalYearEndMonth: number;
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  legalEntitiesCount: number;
  totalActiveBranches: number;
  createdAt: string;
  updatedAt: string;
}
