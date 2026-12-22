import { IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO, TaxLiabilityBreakdown, RiskLevel } from '@/packages/types/src/index';
import { assertValidTaxInput, roundTaxAmount } from '../../utils/currencyRounding';

export class KuwaitRulePack implements IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction = 'KW';
  readonly rulePackVersion = 'KW_MOF_v2026.1';
  readonly effectiveFrom = '2026-01-01';
  readonly authorityName = 'Ministry of Finance - Tax Administration';
  readonly authorityShort = 'MoF Tax';
  readonly portalName = 'Kuwait MoF Electronic Portal';
  readonly standardVATRate = 0; // VAT framework pending
  readonly primaryCITRate = '15% (Foreign Corporate Share)';

  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    assertValidTaxInput(payload.totalGrossAmount, payload.lineItems.map((i) => i.grossAmount));
    const liabilities: TaxLiabilityBreakdown[] = [];
    const riskFlags: string[] = [];
    const requiredEvidenceTypes: string[] = ['Commercial Contract Registered with MoF', 'Vendor Invoices'];
    const isCrossBorder = payload.counterpartyJurisdiction !== 'KW';
    let totalTax = 0;

    // Kuwait Mandatory 5% Contract Tax Retention
    const retentionRate = 5.0;
    const retentionAmount = roundTaxAmount((payload.totalGrossAmount * retentionRate) / 100, payload.currency);
    totalTax += retentionAmount;

    liabilities.push({
      taxType: 'WHT',
      jurisdiction: 'KW',
      applicableRate: retentionRate,
      taxableBaseAmount: payload.totalGrossAmount,
      taxAmountCalculated: retentionAmount,
      ruleId: 'KW-MOF-RETENTION-5PCT',
      ruleVersion: this.rulePackVersion,
      legalCitation: 'Kuwait Income Tax Decree No. 3 of 1955 as amended by Law No. 2 of 2008 (Art. 37)',
      reverseChargeMechanism: false,
      notes: 'Mandatory 5% contract payment retention until MoF issues Tax Clearance Certificate (TCC).',
    });

    requiredEvidenceTypes.push('MoF Tax Clearance Certificate (TCC) Request', 'Contract Registration Copy');
    riskFlags.push('Payer must retain 5% of all contract payments. Release without MoF clearance incurs severe legal penalties.');

    let riskScore: RiskLevel = isCrossBorder ? 'HIGH' : 'MEDIUM';

    const peCheck = this.evaluatePERisk(payload);
    return {
      transactionId: payload.transactionId,
      calculatedAt: new Date().toISOString(),
      currency: payload.currency,
      grossAmount: payload.totalGrossAmount,
      totalTaxAmount: roundTaxAmount(totalTax, payload.currency),
      netPayableAmount: roundTaxAmount(payload.totalGrossAmount - retentionAmount, payload.currency),
      liabilities,
      riskScore,
      riskFlags,
      peRiskDetected: peCheck.hasPERisk,
      peRiskDetails: peCheck.details,
      requiredEvidenceTypes: [...new Set(requiredEvidenceTypes)],
      deterministicEngineVersion: this.rulePackVersion,
      correlationId: `calc-kw-${Date.now()}`,
    };
  }

  evaluatePERisk(payload?: TransactionPayloadDTO): { hasPERisk: boolean; details?: string } {
    if (payload && payload.counterpartyJurisdiction !== 'KW' && payload.totalGrossAmount > 50000) {
      return {
        hasPERisk: true,
        details: 'Foreign contractor tax inspection risk under Kuwait Amiri Decree No. 3/1955 (exceeds threshold).',
      };
    }
    return { hasPERisk: false };
  }

  getRequiredEvidenceTypes(): string[] {
    return ['Contract', 'MoF Clearance'];
  }
}
