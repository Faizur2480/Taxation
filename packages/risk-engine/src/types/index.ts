/**
 * @gcc-tax/risk-engine
 * Segment 12: Explainable Risk Engine Types & Lifecycle Contracts
 */

export type RiskCategory =
  | 'CORPORATE_TAX'
  | 'VAT'
  | 'WHT'
  | 'TP'
  | 'PE'
  | 'CONTRACTS'
  | 'DOCUMENTATION'
  | 'COMPLIANCE'
  | 'DATA_QUALITY'
  | 'REGULATORY_CHANGE';

export type RiskSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type RiskLikelihood = 'CERTAIN' | 'HIGH' | 'MEDIUM' | 'LOW';

export type RiskLifecycleStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'UNDER_REVIEW'
  | 'MITIGATED'
  | 'RESOLVED'
  | 'CLOSED';

export type RiskSource =
  | 'TAX_ENGINE'
  | 'AUDIT_CHECK'
  | 'TRANSACTION_SCREENING'
  | 'COMPLIANCE_MONITOR';

export interface RiskEvidenceItem {
  id: string;
  type: string;
  description: string;
  referenceId?: string;
  legalCitation?: string;
  dataSnippet?: Record<string, any>;
}

export interface RiskAuditTransition {
  transitionId: string;
  fromStatus: RiskLifecycleStatus;
  toStatus: RiskLifecycleStatus;
  actorId: string;
  actorRole: string;
  timestamp: string;
  note?: string;
  remediationEvidenceId?: string;
}

export interface TaxRiskItem {
  riskId: string;
  tenantId: string;
  entityId: string;
  entityName?: string;
  jurisdiction: string;
  category: RiskCategory;
  title: string;
  description: string;
  trigger: string; // Explainable condition that fired the risk
  evidence: RiskEvidenceItem[];
  impact: RiskSeverity;
  financialExposureAmount: number;
  currency: string;
  likelihood: RiskLikelihood;
  ownerId?: string;
  ownerName?: string;
  ownerRole?: string;
  status: RiskLifecycleStatus;
  dueDate: string;
  resolution?: string; // Mitigation recommendation / remediation action
  resolutionNotes?: string;
  source: RiskSource;
  tags: string[];
  history: RiskAuditTransition[];
  createdAt: string;
  updatedAt: string;
}

export interface RiskEvaluationContext {
  tenantId: string;
  entityId: string;
  jurisdiction: string;
  transaction?: {
    id: string;
    reference: string;
    totalAmount: number;
    currency: string;
    transactionType: string;
    isCrossBorder?: boolean;
    isRelatedParty?: boolean;
    hasValidTRC?: boolean;
    taxNumber?: string;
    vendorName?: string;
    customerName?: string;
    lineItems?: Array<{
      category: string;
      lineAmount: number;
      currency: string;
    }>;
  };
  contracts?: Array<{
    id: string;
    reference: string;
    value: number;
    hasTaxClause: boolean;
    hasRetentionClause: boolean;
    incoterms?: string;
  }>;
  documents?: Array<{
    type: string;
    verified: boolean;
    expiryDate?: string;
  }>;
  complianceDeadlines?: Array<{
    id: string;
    taxType: string;
    dueDate: string;
    status: 'PENDING' | 'OVERDUE' | 'FILED';
  }>;
}

export interface RiskEvaluationSummary {
  evaluationId: string;
  timestamp: string;
  totalRisksFound: number;
  totalFinancialExposure: number;
  currency: string;
  breakdownByCategory: Record<RiskCategory, number>;
  breakdownBySeverity: Record<RiskSeverity, number>;
  risks: TaxRiskItem[];
}
