import { IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO, TaxLiabilityBreakdown, RiskLevel } from '@/packages/types/src/index';
import { assertValidTaxInput, roundTaxAmount } from '../../utils/currencyRounding';

export class UAERulePack implements IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction = 'AE';
  readonly rulePackVersion = 'AE_FTA_v2026.2';
  readonly effectiveFrom = '2026-01-01';
  readonly authorityName = 'Federal Tax Authority (FTA)';
  readonly authorityShort = 'FTA';
  readonly portalName = 'EmaraTax Platform';
  readonly standardVATRate = 5.0;
  readonly primaryCITRate = '9% (above 375k AED)';

  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    assertValidTaxInput(payload.totalGrossAmount, payload.lineItems.map((i) => i.grossAmount));
    const liabilities: TaxLiabilityBreakdown[] = [];
    const riskFlags: string[] = [];
    const requiredEvidenceTypes: string[] = ['FTA-Compliant Tax Invoice', 'Commercial Contract'];
    const isCrossBorder = payload.counterpartyJurisdiction !== 'AE';
    let totalTax = 0;

    for (const item of payload.lineItems) {
      if (item.category !== 'DIVIDENDS') {
        const vatRate = 5.0;
        const vatAmount = roundTaxAmount((item.grossAmount * vatRate) / 100, payload.currency);
        totalTax += vatAmount;

        liabilities.push({
          taxType: 'VAT',
          jurisdiction: 'AE',
          applicableRate: vatRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: vatAmount,
          ruleId: isCrossBorder ? 'AE-FTA-VAT-RCM-01' : 'AE-FTA-VAT-STD-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'UAE Federal Decree-Law No. 8 of 2017 (VAT Law Art. 48)',
          reverseChargeMechanism: isCrossBorder,
          notes: isCrossBorder 
            ? 'Reverse Charge Mechanism (RCM) accounting entry required for service imports.' 
            : 'Standard 5% UAE VAT applied.',
        });

        if (isCrossBorder) {
          requiredEvidenceTypes.push('Reverse Charge Mechanism Self-Accounting Voucher');
        }
      }

      if (payload.isRelatedParty && (item.category === 'MANAGEMENT_FEES' || item.category === 'ROYALTIES_IP')) {
        riskFlags.push('Transfer Pricing: Arm’s Length validation and Local File required under UAE CIT Art. 34/55.');
        requiredEvidenceTypes.push('Transfer Pricing Benchmarking Local File');
      }
    }

    const peCheck = this.evaluatePERisk(payload);
    if (peCheck.hasPERisk && peCheck.details) {
      riskFlags.push(peCheck.details);
    }

    let riskScore: RiskLevel = 'LOW';
    if (peCheck.hasPERisk || payload.isRelatedParty) {
      riskScore = 'HIGH';
    } else if (riskFlags.length > 0) {
      riskScore = 'MEDIUM';
    }

    const domesticVat = roundTaxAmount(
      liabilities
        .filter((l) => l.taxType === 'VAT' && !l.reverseChargeMechanism)
        .reduce((sum, l) => sum + l.taxAmountCalculated, 0),
      payload.currency
    );
    const roundedTotalTax = roundTaxAmount(totalTax, payload.currency);
    return {
      transactionId: payload.transactionId,
      calculatedAt: new Date().toISOString(),
      currency: payload.currency,
      grossAmount: payload.totalGrossAmount,
      totalTaxAmount: roundedTotalTax,
      netPayableAmount: roundTaxAmount(payload.totalGrossAmount + domesticVat, payload.currency),
      liabilities,
      riskScore,
      riskFlags,
      peRiskDetected: peCheck.hasPERisk,
      peRiskDetails: peCheck.details,
      requiredEvidenceTypes: [...new Set(requiredEvidenceTypes)],
      deterministicEngineVersion: this.rulePackVersion,
      correlationId: `calc-ae-${Date.now()}`,
    };
  }

  evaluatePERisk(payload: TransactionPayloadDTO): { hasPERisk: boolean; details?: string } {
    if (payload.counterpartyJurisdiction !== 'AE' && payload.totalGrossAmount > 500000) {
      return {
        hasPERisk: true,
        details: 'UAE Corporate Tax Art. 14 Fixed Place / Dependent Agent PE assessment required for non-resident counterparty.',
      };
    }
    return { hasPERisk: false };
  }

  getRequiredEvidenceTypes(category: string, isCrossBorder: boolean): string[] {
    const list = ['Tax Invoice', 'Contract'];
    if (isCrossBorder) list.push('RCM Ledger Voucher', 'Customs Declaration');
    return list;
  }
}
