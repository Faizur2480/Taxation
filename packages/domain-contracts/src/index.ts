/**
 * @gcc-tax/domain-contracts
 * Contracts, interfaces, and lifecycle hooks for deterministic rule packs and tax calculations.
 */

import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO } from '../../types/src';

export interface IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction;
  readonly rulePackVersion: string;
  readonly effectiveFrom: string; // ISO date
  readonly effectiveTo?: string; // ISO date
  readonly authorityName: string;
  readonly authorityShort: string;
  readonly portalName: string;
  readonly standardVATRate: number;
  readonly primaryCITRate: string;

  /**
   * Pre-check a transaction payload deterministically against this jurisdiction's tax laws.
   */
  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO;

  /**
   * Check for Permanent Establishment (PE) threshold risks under local law and double tax treaties.
   */
  evaluatePERisk(payload: TransactionPayloadDTO): { hasPERisk: boolean; details?: string };

  /**
   * Returns statutory documentary evidence requirements for a given transaction category.
   */
  getRequiredEvidenceTypes(category: string, isCrossBorder: boolean): string[];
}

export interface ITaxEngineService {
  registerRulePack(rulePack: IJurisdictionRulePack): void;
  getRulePack(jurisdiction: GCCJurisdiction): IJurisdictionRulePack;
  evaluate(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO;
}
