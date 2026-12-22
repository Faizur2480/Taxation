/**
 * @gcc-tax/gcc-tax-passport
 * Segment 36: GCC Expansion, Entity Tax Passport, Group Tax Map & Final CFO Validation Scenario
 */

import { GCCJurisdiction } from '../../../types/src';

export interface GccTaxPassport {
  passportId: string;
  entityId: string;
  entityName: string;
  jurisdiction: GCCJurisdiction;
  crNumber: string;
  taxRegistrationNumber: string;
  taxAuthority: string;
  portalGateway: string;
  incorporationDate: string;
  legalForm: string;
  freeZoneStatus: {
    isFreeZone: boolean;
    freeZoneName?: string;
    isQualifyingFreeZonePerson: boolean;
    qualifyingIncomeRatePct: number;
  };
  taxRegimes: Array<{
    taxType: 'CIT' | 'VAT' | 'WHT' | 'ZAKAT' | 'TP' | 'PILLAR_TWO';
    status: 'ACTIVE' | 'EXEMPT' | 'REGISTERED';
    filingFrequency: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
    lastFiledReturnRef?: string;
  }>;
  withholdingProfile: {
    statutoryServiceRatePct: number;
    statutoryRoyaltyRatePct: number;
    activeTreatyCountries: string[];
    validTaxResidencyCertificatesCount: number;
  };
  transferPricingProfile: {
    hasMasterFile: boolean;
    hasLocalFile: boolean;
    cbcrApplicable: boolean;
    documentedIntercompanyTransactionsCount: number;
  };
  permanentEstablishmentRiskScore: number; // 0-100
  openRisksCount: number;
  openRisksExposureTotal: number;
  currency: string;
  evidenceGraphMerkleRoot: string;
  passportIssuedAt: string;
  passportStatus: 'VALID_COMPLIANT' | 'REVIEW_REQUIRED';
}

export interface GroupTaxMapNode {
  id: string;
  name: string;
  jurisdiction: GCCJurisdiction;
  type: 'HOLDING_PARENT' | 'OPERATING_ENTITY' | 'REGIONAL_HQ' | 'FREE_ZONE_SPV';
  ownershipPercentage: number;
  currency: string;
  annualTaxLiability: number;
  openRiskScore: number;
  children: GroupTaxMapNode[];
}

export interface EndToEndCfoScenarioOutcome {
  scenarioId: string;
  executedByRole: 'CFO';
  transactionId: string;
  jurisdiction: GCCJurisdiction;
  grossAmount: number;
  currency: string;
  isForeignRelatedParty: boolean;
  
  // Step 1: Pre-check & deterministic calculation
  deterministicCalculation: {
    statutoryRuleVersion: string;
    whtAmount: number;
    vatAmount: number;
    treatyReliefApplied: boolean;
    netPayableToVendor: number;
    arithmeticTrace: string;
  };

  // Step 2: Explainable Risk Detection
  risksDetected: Array<{
    category: string;
    trigger: string;
    financialExposure: number;
  }>;

  // Step 3: Evidence Graph
  evidenceGraph: {
    merkleRoot: string;
    nodeCount: number;
    traversalVerified: boolean;
  };

  // Step 4: Multi-tier Workflow Approval
  workflowApproval: {
    status: 'APPROVED' | 'FINALIZED';
    approvers: string[];
    partnerSignOffTimestamp: string;
  };

  // Step 5: BullMQ Notification
  notificationDelivered: {
    notificationId: string;
    deepLink: string;
    status: 'DELIVERED';
  };

  // Step 6: Immutable Audit Trail
  auditTrail: {
    blockIndex: number;
    cryptographicChainedHash: string;
    immutabilityVerified: boolean;
  };

  // Step 7: AI Copilot with Statutory Citations
  aiExplanation: {
    intent: string;
    taggedSegments: string[];
    statutoryCitations: string[];
  };

  slaExecutionTimeMs: number;
  isFullyGroundedAndExplainable: boolean;
}
