/**
 * @gcc-tax/regulatory-engine
 * Segment 24: Regulatory Monitoring, Diff Analysis & Human Review Workflow Types
 */

import { GCCJurisdiction } from '../../../types/src';

export type RegulatoryTaxArea = 'VAT' | 'WHT' | 'CIT' | 'ZAKAT' | 'TRANSFER_PRICING' | 'PILLAR_TWO' | 'CUSTOMS';

export type RegulatoryReviewStatus =
  | 'DETECTED'
  | 'ANALYSED'
  | 'REVIEWED'
  | 'APPROVED'
  | 'PUBLISHED';

export interface AuthoritativeRegulatorySource {
  sourceId: string;
  authorityName: string; // e.g. "Federal Tax Authority", "ZATCA", "GTA Dhareeba"
  country: GCCJurisdiction;
  taxArea: RegulatoryTaxArea;
  decreeOrLawNumber: string; // e.g. "Cabinet Decision No. 55 of 2023"
  gazetteUrl: string;
  publicationDate: string; // YYYY-MM-DD
  effectiveDate: string; // YYYY-MM-DD
  version: string;
  previousVersion?: string;
  summaryEn: string;
  summaryAr: string;
  reviewStatus: RegulatoryReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  approvedBy?: string;
  publishedAt?: string;
}

export interface RegulatoryImpactAssessment {
  assessmentId: string;
  sourceId: string;
  country: GCCJurisdiction;
  taxArea: RegulatoryTaxArea;
  keyChangesDetected: string[];
  affectedRuleIds: string[];
  affectedEntityIds: string[];
  affectedTransactionCount: number;
  affectedContractCount: number;
  estimatedFinancialImpactSummary: string;
  actionItemsRequired: string[];
  reviewStatus: RegulatoryReviewStatus;
  createdAt: string;
  updatedAt: string;
}
