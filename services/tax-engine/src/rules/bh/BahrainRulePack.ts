import { IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO, TaxLiabilityBreakdown, RiskLevel } from '@/packages/types/src/index';
import { assertValidTaxInput, roundTaxAmount } from '../../utils/currencyRounding';

export class BahrainRulePack implements IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction = 'BH';
  readonly rulePackVersion = 'BH_NBR_v2026.1';
  readonly effectiveFrom = '2026-01-01';
  readonly authorityName = 'National Bureau for Revenue (NBR)';
  readonly authorityShort = 'NBR';
  readonly portalName = 'NBR Tax Portal';
  readonly standardVATRate = 10.0;
  readonly primaryCITRate = '0% (General) / 46% (Hydrocarbons)';

  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    assertValidTaxInput(payload.totalGrossAmount, payload.lineItems.map((i) => i.grossAmount));
    const liabilities: TaxLiabilityBreakdown[] = [];
    const riskFlags: string[] = [];
    const requiredEvidenceTypes: string[] = ['NBR-Compliant Tax Invoice', 'Commercial Contract'];
    let totalTax = 0;

    for (const item of payload.lineItems) {
      if (item.category !== 'DIVIDENDS') {
        const vatRate = 10.0;
        const vatAmount = roundTaxAmount((item.grossAmount * vatRate) / 100, payload.currency);
        totalTax += vatAmount;

        liabilities.push({
          taxType: 'VAT',
          jurisdiction: 'BH',
          applicableRate: vatRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: vatAmount,
          ruleId: 'BH-NBR-VAT-STD10-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'Bahrain Decree-Law No. 48 of 2018 (VAT Law Art. 3)',
          reverseChargeMechanism: payload.counterpartyJurisdiction !== 'BH',
          notes: 'Standard 10% VAT evaluated under Bahrain NBR regulations.',
        });
      }
    }

    const domesticVat = roundTaxAmount(
      liabilities
        .filter((l) => l.taxType === 'VAT' && !l.reverseChargeMechanism)
        .reduce((sum, l) => sum + l.taxAmountCalculated, 0),
      payload.currency
    );
    const roundedTotalTax = roundTaxAmount(totalTax, payload.currency);
    riskFlags.push('NON_CERTIFIED_SME_PENDING: Confirm Bahrain CIT/DMTT applicability with a licensed tax advisor.');
    return {
      transactionId: payload.transactionId,
      calculatedAt: new Date().toISOString(),
      currency: payload.currency,
      grossAmount: payload.totalGrossAmount,
      totalTaxAmount: roundedTotalTax,
      netPayableAmount: roundTaxAmount(payload.totalGrossAmount + domesticVat, payload.currency),
      liabilities,
      riskScore: 'LOW',
      riskFlags,
      peRiskDetected: false,
      requiredEvidenceTypes: [...new Set(requiredEvidenceTypes)],
      deterministicEngineVersion: this.rulePackVersion,
      correlationId: `calc-bh-${Date.now()}`,
    };
  }

  evaluatePERisk(): { hasPERisk: boolean; details?: string } {
    return { hasPERisk: false };
  }

  getRequiredEvidenceTypes(): string[] {
    return ['Tax Invoice', 'Contract'];
  }
}
