import { GCCJurisdiction, ApprovalStatus, RiskLevel } from '../../../types/src';

export type { ApprovalStatus, RiskLevel };

export type TransactionType =
  | 'sales'
  | 'purchases'
  | 'services'
  | 'royalties'
  | 'interest'
  | 'commissions'
  | 'imports'
  | 'exports'
  | 'intercompany'
  | 'financing'
  | 'management_fees'
  | 'dividends'
  | 'custom';

export type CurrencyCode = 'SAR' | 'AED' | 'QAR' | 'KWD' | 'BHD' | 'OMR' | 'USD' | 'EUR' | 'GBP';

export type VatCategory =
  | 'STANDARD'
  | 'ZERO_RATED'
  | 'EXEMPT'
  | 'OUT_OF_SCOPE'
  | 'REVERSE_CHARGE';

export interface ExchangeRateInfo {
  transactionCurrency: string;
  transactionAmount: number;
  functionalCurrency: string;
  functionalAmount: number;
  baseCurrency: string;
  exchangeRate: number;
  baseAmount: number;
  exchangeRateSource: string;
  rateTimestamp: string;
}

export interface TransactionLine {
  id: string;
  lineNumber: number;
  itemCode?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineAmount: number;
  currency: string;
  isicCode?: string;
  vatCategory: VatCategory;
  vatRate: number;
  vatAmount: number;
  whtApplicable: boolean;
  whtRate: number;
  whtAmount: number;
  isIntercompanyLine: boolean;
  taxCode?: string;
  accountingAccountCode?: string;
}

export interface Transaction {
  id: string;
  tenantId: string;
  companyId: string;
  legalEntityId: string;
  transactionType: TransactionType;
  date: string;
  description: string;
  vendor?: string;
  customer?: string;
  country: GCCJurisdiction | string;
  isRelatedParty: boolean;
  relationType?: 'PARENT' | 'SUBSIDIARY' | 'SISTER' | 'ASSOCIATE' | 'NONE' | string;
  armLengthBenchmarkStatus?: 'COMPLIANT' | 'DEVIATION_DETECTED' | 'NOT_APPLICABLE';
  contractReference?: string;
  invoiceReference?: string;
  // Multi-Currency Breakdown
  transactionCurrency: string;
  transactionAmount: number;
  functionalCurrency: string;
  functionalAmount: number;
  baseCurrency: string;
  baseAmount: number;
  currencyInfo: ExchangeRateInfo;
  lines: TransactionLine[];
  taxStatus: {
    isTaxable: boolean;
    citTreatment: 'DEDUCTIBLE' | 'NON_DEDUCTIBLE' | 'PARTIALLY_DEDUCTIBLE' | 'EXEMPT';
    taxableBase: number;
    taxImpact: number;
    taxImpactFunctional: number;
    taxImpactSAR?: number; // Backwards compatibility
  };
  whtStatus: {
    isWHTApplicable: boolean;
    statutoryRate: number;
    treatyRate: number;
    appliedRate: number;
    withheldAmount: number;
    dtaaReliefCode?: string;
    isRemitted: boolean;
  };
  vatStatus: {
    vatTreatment: VatCategory;
    standardVatRate: number;
    totalVatAmount: number;
    isInputVatDeductible: boolean;
  };
  riskStatus: {
    level: RiskLevel;
    score: number;
    flags: string[];
  };
  approvalStatus: ApprovalStatus;
  auditTrail: {
    createdAt: string;
    createdBy: string;
    verifiedHash: string;
    approvedBy?: string;
    approvedAt?: string;
    lastModifiedAt?: string;
  };
}

export interface CreateTransactionDTO {
  tenantId: string;
  companyId: string;
  legalEntityId: string;
  transactionType: TransactionType;
  date: string;
  description: string;
  transactionCurrency: string;
  transactionAmount: number;
  functionalCurrency?: string;
  baseCurrency?: string;
  customExchangeRate?: number;
  exchangeRateSource?: string;
  vendor?: string;
  customer?: string;
  country: GCCJurisdiction | string;
  isRelatedParty?: boolean;
  relationType?: 'PARENT' | 'SUBSIDIARY' | 'SISTER' | 'ASSOCIATE' | 'NONE' | string;
  contractReference?: string;
  invoiceReference?: string;
  lines?: Array<{
    itemCode?: string;
    description: string;
    quantity: number;
    unitPrice: number;
    vatCategory?: VatCategory;
    vatRate?: number;
    vatAmount?: number;
    whtApplicable?: boolean;
    whtRate?: number;
    whtAmount?: number;
    isIntercompanyLine?: boolean;
    isicCode?: string;
  }>;
  createdBy?: string;
}

export interface UpdateTransactionDTO {
  description?: string;
  vendor?: string;
  customer?: string;
  transactionAmount?: number;
  transactionCurrency?: string;
  contractReference?: string;
  invoiceReference?: string;
  approvalStatus?: ApprovalStatus;
  lines?: TransactionLine[];
}

export interface ListTransactionsQuery {
  tenantId: string;
  legalEntityId?: string;
  transactionType?: TransactionType | 'ALL';
  country?: string;
  search?: string;
  isRelatedParty?: boolean;
  riskLevel?: RiskLevel | 'ALL';
  approvalStatus?: ApprovalStatus | 'ALL';
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
  sortBy?: 'date' | 'amount' | 'riskScore' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}
