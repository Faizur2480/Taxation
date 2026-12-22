export * from '../../packages/types/src';
export * from './rbac';
export type GCCCountry = 'QA' | 'AE' | 'SA' | 'BH' | 'OM' | 'KW';

export interface GCCJurisdictionInfo {
  code: GCCCountry;
  name: string;
  nativeName: string;
  flag: string;
  authority: string;
  authorityShort: string;
  portal: string;
  currency: string;
  standardVATRate: number; // percentage
  corporateTaxRate: string;
  whtRoyaltiesRate: number;
  whtServicesRate: number;
  zakatApplicable: boolean;
  governingLaw: string;
  gazetteReference: string;
  currentRulePackVersion: string;
  specialRegimes: string[];
}

export interface ADRItem {
  id: string;
  title: string;
  status: 'APPROVED' | 'PROPOSED' | 'DEPRECATED';
  domain: 'Architecture' | 'Rules Engine' | 'Data' | 'Security' | 'AI' | 'Async';
  summary: string;
  decision: string;
  consequences: string[];
}

export interface EvidenceNodeData {
  id: string;
  type: 'POSITION' | 'CALCULATION' | 'TRANSACTION' | 'INVOICE' | 'CONTRACT' | 'PAYMENT' | 'RULE' | 'OFFICIAL_SOURCE';
  label: string;
  description: string;
  hash?: string;
  referenceUrl?: string;
  status: 'VERIFIED' | 'PENDING' | 'FLAGGED';
}

export interface SimulatedTransaction {
  id: string;
  tenantId: string;
  entityId: string;
  jurisdiction: GCCCountry;
  counterpartyJurisdiction: GCCCountry | 'US' | 'GB' | 'DE' | 'SG';
  counterpartyName: string;
  category: 'SERVICES' | 'ROYALTIES' | 'GOODS_IMPORT' | 'MANAGEMENT_FEES' | 'DIVIDENDS';
  amount: number;
  currency: string;
  date: string;
  description: string;
}

export interface TaxPrecheckResult {
  vatAmount: number;
  vatRate: number;
  vatRuleId: string;
  whtAmount: number;
  whtRate: number;
  whtRuleId: string;
  citImpact: string;
  riskScore: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  riskFlags: string[];
  peRiskDetected: boolean;
  requiredEvidence: string[];
  governingLawCitation: string;
  calculatedAt: string;
}
