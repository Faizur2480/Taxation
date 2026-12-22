/**
 * @gcc-tax/rules-engine
 * Segment 11: Deterministic Tax Rules Engine Types & Contracts
 */

export type GCCJurisdiction = 'QA' | 'AE' | 'SA' | 'BH' | 'OM' | 'KW';

export type TaxType =
  | 'VAT'
  | 'WHT'
  | 'CIT'
  | 'ZAKAT'
  | 'TRANSFER_PRICING'
  | 'PILLAR_TWO'
  | 'RETENTION'
  | 'CUSTOMS';

export type RuleLifecycleStatus = 'DRAFT' | 'REVIEW' | 'APPROVED' | 'PUBLISHED' | 'DEPRECATED';

export type VerificationStatus = 'UNVERIFIED' | 'VERIFIED' | 'REJECTED';
export type ReviewStatus = 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';

export type ReviewRequirementLevel =
  | 'AUTOMATED_PASS'
  | 'TAX_MANAGER_SIGN_OFF'
  | 'MANDATORY_PARTNER_REVIEW'
  | 'ESCALATION_REQUIRED';

export type Operator =
  | 'EQUALS'
  | 'NOT_EQUALS'
  | 'GREATER_THAN'
  | 'GREATER_THAN_OR_EQUALS'
  | 'LESS_THAN'
  | 'LESS_THAN_OR_EQUALS'
  | 'IN'
  | 'NOT_IN'
  | 'CONTAINS'
  | 'MATCHES_REGEX'
  | 'IS_TRUE'
  | 'IS_FALSE';

export interface ConditionPredicate {
  field: string;
  operator: Operator;
  value: any;
  description?: string;
}

export interface ConditionGroup {
  logic: 'AND' | 'OR';
  conditions: (ConditionPredicate | ConditionGroup)[];
}

export interface RuleException {
  id: string;
  code: string;
  description: string;
  condition: ConditionGroup | ConditionPredicate;
  overrideRate?: number;
  overrideVatCategory?: string;
  isExempt?: boolean;
  isReverseCharge?: boolean;
  requiredEvidence?: string[];
  legalCitation?: string;
}

export interface RuleParameters {
  standardRate?: number;
  reducedRate?: number;
  thresholdAmount?: number;
  whtRate?: number;
  retentionRate?: number;
  safeHarborMarkupPct?: number;
  statutoryFilingDays?: number;
  reverseChargeApplicable?: boolean;
  currency?: string;
  customParameters?: Record<string, any>;
}

export interface TaxRuleDefinition {
  ruleId: string;
  name: string;
  description: string;
  jurisdiction: GCCJurisdiction;
  taxType: TaxType;
  version: string;
  effectiveFrom: string; // ISO Date YYYY-MM-DD
  effectiveTo: string | null; // ISO Date YYYY-MM-DD or null if open-ended
  lifecycleStatus: RuleLifecycleStatus;
  verificationStatus: VerificationStatus;
  reviewStatus: ReviewStatus;
  approvedBy?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  source: string; // Statutory legal citation
  sourceUrl: string; // Official gazette / authority portal URL
  conditions: ConditionGroup | ConditionPredicate;
  exceptions: RuleException[];
  parameters: RuleParameters;
  calculationExpression: string; // Formula representation e.g. "amount * (parameters.standardRate / 100)"
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------
// Engine Input Contract
// ----------------------------------------------------
export interface PartyInfo {
  id: string;
  name: string;
  taxNumber?: string; // TRN, TIN, VAT ID
  countryCode: string; // ISO 2 or 3-letter e.g. 'QA', 'AE', 'SA', 'US', 'GB'
  isRelatedParty: boolean;
  relationType?: string; // 'PARENT', 'SUBSIDIARY', 'SISTER', 'UNASSIGNED'
  isFreeZoneEntity?: boolean;
  isQualifyingFreeZonePerson?: boolean;
  hasPermanentEstablishmentInTarget?: boolean;
  taxResidencyCountry: string;
  hasValidTRC?: boolean; // Tax Residence Certificate
  trcExpiryDate?: string;
}

export interface LineItemInput {
  lineNumber: number;
  itemCode: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineAmount: number;
  currency: string;
  category: string; // 'SERVICES', 'TECHNICAL_SERVICES', 'MANAGEMENT_FEES', 'GOODS', 'ROYALTIES_IP', 'INTEREST', 'DIGITAL_SERVICES'
  isicCode?: string;
  hsCode?: string; // Harmonized System Customs code
  customAttributes?: Record<string, any>;
}

export interface DocumentEvidenceItem {
  id: string;
  type: string; // 'COMMERCIAL_INVOICE', 'CONTRACT', 'TRC', 'CUSTOMS_DECLARATION', 'TP_LOCAL_FILE', 'EXPORT_BILL_LADING'
  referenceNumber: string;
  issueDate?: string;
  expiryDate?: string;
  verified: boolean;
  hashSha256?: string;
}

export interface RulesEngineInput {
  jurisdiction: GCCJurisdiction;
  taxType?: TaxType | 'ALL';
  taxPointDate?: string; // Transaction / Supply date (defaults to now)
  transaction: {
    id: string;
    reference: string;
    date: string;
    description: string;
    totalAmount: number;
    currency: string;
    transactionType: 'sales' | 'purchases' | 'services' | 'royalties' | 'interest' | 'intercompany';
    isCrossBorder?: boolean;
  };
  parties: {
    supplier: PartyInfo;
    customer: PartyInfo;
    intermediaries?: PartyInfo[];
  };
  dates: {
    transactionDate: string;
    taxPointDate: string;
    contractDate?: string;
    invoiceDate?: string;
    paymentDueDate?: string;
    fiscalYearEnd?: string;
  };
  amounts: {
    grossAmount: number;
    currency: string;
    lines: LineItemInput[];
  };
  classifications: {
    mainCategory: string;
    isCrossBorder: boolean;
    isDigitalService?: boolean;
    isExport?: boolean;
    isImport?: boolean;
    isIntragroup?: boolean;
  };
  relevantDocuments: DocumentEvidenceItem[];
  assumptions?: Record<string, any>;
}

// ----------------------------------------------------
// Engine Output Contract
// ----------------------------------------------------
export interface LineCalculationTrace {
  lineNumber: number;
  itemCategory: string;
  taxableBase: number;
  ruleId: string;
  ruleVersion: string;
  taxType: TaxType;
  appliedRate: number;
  taxAmount: number;
  isReverseCharge: boolean;
  isExempt: boolean;
  exceptionApplied?: string;
  calculationFormula: string;
  arithmeticTrace: string; // e.g. "100000.00 * 0.05 = 5000.00"
}

export interface ApplicableRuleExecution {
  ruleId: string;
  ruleVersion: string;
  name: string;
  taxType: TaxType;
  jurisdiction: GCCJurisdiction;
  legalCitation: string;
  sourceUrl: string;
  matchedConditions: string[];
  exceptionsTriggered: string[];
  status: 'EXECUTED' | 'EXEMPTED' | 'OVERRIDDEN';
}

export interface MissingDataItem {
  field: string;
  category: 'DOCUMENT' | 'IDENTIFIER' | 'CLASSIFICATION' | 'VALUATION';
  description: string;
  impactOnCalculation: string;
  suggestedAction: string;
}

export interface RulesEngineResult {
  totalGrossAmount: number;
  currency: string;
  totalVatAmount: number;
  totalWhtAmount: number;
  totalCitProvision: number;
  totalZakatProvision: number;
  totalRetentionAmount: number;
  totalCustomsAmount: number;
  totalTaxLiability: number;
  netPayableAmount: number;
  isReverseChargeActive: boolean;
  hasQualifyingFreeZoneExemption: boolean;
  appliedTreatyRelief: boolean;
}

export interface RulesEngineOutput {
  evaluationId: string;
  timestamp: string;
  jurisdiction: GCCJurisdiction;
  engineVersion: string;
  applicableRules: ApplicableRuleExecution[];
  calculation: {
    lines: LineCalculationTrace[];
    stepByStepAudit: string[];
  };
  result: RulesEngineResult;
  assumptions: string[];
  evidence: {
    citations: string[];
    statutoryNotices: string[];
    requiredEvidenceTypes: string[];
    attachedEvidenceVerified: boolean;
  };
  missingData: MissingDataItem[];
  reviewRequirement: {
    level: ReviewRequirementLevel;
    reasons: string[];
    suggestedReviewerRole: string;
  };
}
