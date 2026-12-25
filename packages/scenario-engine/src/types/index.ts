/**
 * @gcc-tax/scenario-engine
 * Segment 23: Business Scenario Modeling & Cash Flow Tax Simulation Types
 */

import { GCCJurisdiction } from '../../../types/src';

export type ScenarioType =
  | 'NEW_LEGAL_ENTITY'
  | 'NEW_BRANCH_ESTABLISHMENT'
  | 'ACQUISITION_MERGER'
  | 'CORPORATE_RESTRUCTURING'
  | 'CROSS_BORDER_PAYMENT_FLOW'
  | 'RELATED_PARTY_PRICING_CHANGE'
  | 'REVENUE_GROWTH_THRESHOLD'
  | 'OUTSOURCING_SHARED_SERVICES'
  | 'NEW_COUNTRY_EXPANSION';

export interface ScenarioInputParams {
  scenarioId?: string;
  tenantId: string;
  scenarioType: ScenarioType;
  title: string;
  description: string;
  targetJurisdiction: GCCJurisdiction;
  projectedAnnualRevenue: number;
  projectedAnnualCost: number;
  projectedCrossBorderOutboundServices: number;
  isFreeZoneLocation?: boolean;
  qualifyingFreeZoneIncomePct?: number; // 0 - 100
  relatedPartyMarkupPct?: number;
  currency: string;
  assumptions: string[];
}

export interface ScenarioImpactResult {
  scenarioId: string;
  title: string;
  scenarioType: ScenarioType;
  jurisdiction: GCCJurisdiction;
  statutoryDisclaimer: 'SCENARIO ESTIMATE — FOR SIMULATION AND PLANNING PURPOSES ONLY';
  projectedGrossProfit: number;
  estimatedCorporateTaxLiability: number;
  estimatedVatLiability: number;
  estimatedWhtLeakage: number;
  totalAnnualTaxCost: number;
  effectiveTaxRatePct: number; // ETR %
  cashFlowNetImpact: number;
  complianceImplications: string[];
  documentationRequirements: string[];
  identifiedRisks: string[];
  assumptionsApplied: string[];
  ruleVersionsUsed: string[];
  generatedAt: string;
}
