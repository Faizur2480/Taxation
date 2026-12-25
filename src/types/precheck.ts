import { GCCJurisdiction } from '../../packages/types/src/index';

export type PrecheckResultState =
  | 'CLEAR'
  | 'REVIEW_REQUIRED'
  | 'HIGH_RISK'
  | 'MISSING_INFORMATION'
  | 'PROFESSIONAL_REVIEW_REQUIRED';

export type PrecheckStageId =
  | 'TRANSACTION'
  | 'IDENTIFY_PARTIES'
  | 'IDENTIFY_JURISDICTION'
  | 'IDENTIFY_PAYMENT_TYPE'
  | 'CORPORATE_TAX'
  | 'WHT'
  | 'VAT'
  | 'TRANSFER_PRICING'
  | 'TREATY'
  | 'PE_INDICATORS'
  | 'DOCUMENTATION'
  | 'RISK_APPROVAL';

export interface PrecheckStageMetadata {
  id: PrecheckStageId;
  order: number;
  labelEn: string;
  labelAr: string;
  iconName: string;
  descriptionEn: string;
}

export interface RuleCitation {
  ruleId: string;
  ruleVersion: string;
  lawName: string;
  article: string;
  officialSource: string;
  effectiveDate: string;
  authority: string;
}

export interface CalculationStep {
  stepNumber: number;
  description: string;
  formula: string;
  variables: Record<string, string | number>;
  resultAmount: number;
  currency: string;
}

export interface MissingDocumentItem {
  id: string;
  nameEn: string;
  nameAr: string;
  isMandatory: boolean;
  isAttached: boolean;
  statutoryReason: string;
  recommendedAction: string;
  documentCategory: 'TRC' | 'INVOICE' | 'CONTRACT' | 'TP_LOCAL_FILE' | 'ZATCA_XML' | 'PROOF_OF_PAYMENT' | 'CUSTOMS_BILL';
}

export interface RequiredReviewAssignment {
  requiredRole: 'SUPER_ADMIN' | 'TAX_DIRECTOR' | 'TRANSFER_PRICING_MANAGER' | 'VAT_SPECIALIST' | 'EXTERNAL_COUNSEL';
  reason: string;
  urgency: 'IMMEDIATE' | 'HIGH' | 'NORMAL';
  approvalRequiredBeforePayment: boolean;
}

export interface RiskIndicatorItem {
  code: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  titleEn: string;
  titleAr: string;
  explanation: string;
  statutoryPenaltyRisk?: string;
}

export interface PrecheckStageResult {
  stageId: PrecheckStageId;
  stageName: string;
  status: 'PASSED' | 'WARNING' | 'ALERT' | 'MISSING_INFO' | 'ACTION_REQUIRED';
  whatWasChecked: string;
  whyItWasChecked: string;
  applicableRule?: RuleCitation;
  effectiveDate?: string;
  calculationSteps?: CalculationStep[];
  taxImpactAmount?: number;
  missingInformation: MissingDocumentItem[];
  requiredReview?: RequiredReviewAssignment;
  riskIndicators: RiskIndicatorItem[];
  notes?: string;
}

export interface PrecheckTransactionInput {
  transactionId: string;
  transactionNumber: string;
  sourceJurisdiction: GCCJurisdiction;
  sourceEntityId: string;
  sourceEntityName: string;
  sourceEntityIsFreeZone: boolean;
  sourceEntityTIN: string;
  counterpartyName: string;
  counterpartyJurisdiction: GCCJurisdiction | 'US' | 'GB' | 'DE' | 'SG' | 'OTHER';
  counterpartyIsRelatedParty: boolean;
  counterpartyHasLocalPE: boolean;
  counterpartyTIN?: string;
  transactionType: 'SERVICES' | 'MANAGEMENT_FEES' | 'ROYALTIES' | 'COMMERCIAL_GOODS' | 'FINANCING' | 'DIVIDENDS' | 'INTEREST' | 'IMPORT_GOODS' | 'EXPORT_GOODS';
  grossAmount: number;
  currency: string;
  date: string;
  contractReference?: string;
  invoiceReference?: string;
  inCountryDurationDays?: number;
  hasTRCOnFile?: boolean;
  hasTPBenchmarkOnFile?: boolean;
  hasZatcaEInvoiceOnFile?: boolean;
  hasSignedContractOnFile?: boolean;
  assumptions?: Record<string, any>;
}

export interface FullPrecheckResult {
  transactionId: string;
  correlationId: string;
  ruleVersion: string;
  evaluatedAt: string;
  resultState: PrecheckResultState;
  stateExplanation: string;
  grossAmount: number;
  currency: string;
  totalTaxLiability: number;
  netDisbursement: number;
  citLiability: number;
  whtLiability: number;
  vatLiability: number;
  stages: PrecheckStageResult[];
  allMissingDocuments: MissingDocumentItem[];
  allRiskIndicators: RiskIndicatorItem[];
  requiredReviews: RequiredReviewAssignment[];
  aiExecutiveExplanation?: string;
  auditEvidenceHash: string;
  isDeterministicVerified: boolean;
}
