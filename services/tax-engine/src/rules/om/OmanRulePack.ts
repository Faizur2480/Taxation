import { IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO, TaxLiabilityBreakdown, RiskLevel } from '@/packages/types/src/index';
import { assertValidTaxInput, roundTaxAmount } from '../../utils/currencyRounding';

export class OmanRulePack implements IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction = 'OM';
  readonly rulePackVersion = 'OM_OTA_v2026.1';
  readonly effectiveFrom = '2026-01-01';
  readonly authorityName = 'Oman Tax Authority (OTA)';
  readonly authorityShort = 'OTA';
  readonly portalName = 'Oman Tax Portal';
  readonly standardVATRate = 5.0;
  readonly primaryCITRate = '15%';

  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    assertValidTaxInput(payload.totalGrossAmount, payload.lineItems.map((i) => i.grossAmount));
    const liabilities: TaxLiabilityBreakdown[] = [];
    const riskFlags: string[] = [];
    const requiredEvidenceTypes: string[] = ['OTA-Compliant Tax Invoice', 'Commercial Contract'];
    const isCrossBorder = payload.counterpartyJurisdiction !== 'OM';
    let totalTax = 0;

    for (const item of payload.lineItems) {
      if (item.category !== 'DIVIDENDS') {
        const vatRate = 5.0;
        const vatAmount = roundTaxAmount((item.grossAmount * vatRate) / 100, payload.currency);
        totalTax += vatAmount;

        liabilities.push({
          taxType: 'VAT',
          jurisdiction: 'OM',
          applicableRate: vatRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: vatAmount,
          ruleId: 'OM-OTA-VAT-STD05-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'Oman Royal Decree No. 121/2020 (VAT Law)',
          reverseChargeMechanism: isCrossBorder,
          notes: 'Standard 5% Oman VAT evaluated.',
        });
      }

      if (isCrossBorder && (item.category === 'TECHNICAL_SERVICES' || item.category === 'ROYALTIES_IP' || item.category === 'MANAGEMENT_FEES')) {
        const whtRate = 10.0;
        const whtAmount = roundTaxAmount((item.grossAmount * whtRate) / 100, payload.currency);
        totalTax += whtAmount;

        liabilities.push({
          taxType: 'WHT',
          jurisdiction: 'OM',
          applicableRate: whtRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: whtAmount,
          ruleId: 'OM-OTA-WHT-SERV10-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'Oman Income Tax Law (Royal Decree No. 28/2009 Art. 52)',
          reverseChargeMechanism: false,
          notes: '10% Withholding Tax on foreign payments for services/royalties.',
        });

        requiredEvidenceTypes.push('OTA WHT Remittance Form', 'Vendor DTT Residency Proof');
        riskFlags.push('Oman 10% Withholding Tax must be withheld at source on non-resident payments.');
      }
    }

    let riskScore: RiskLevel = 'LOW';
    if (isCrossBorder && totalTax > 0) {
      riskScore = 'HIGH';
    }

    const totalWht = roundTaxAmount(
      liabilities.filter((l) => l.taxType === 'WHT').reduce((sum, l) => sum + l.taxAmountCalculated, 0),
      payload.currency
    );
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
      netPayableAmount: roundTaxAmount(payload.totalGrossAmount + domesticVat - totalWht, payload.currency),
      liabilities,
      riskScore,
      riskFlags,
      peRiskDetected: false,
      requiredEvidenceTypes: [...new Set(requiredEvidenceTypes)],
      deterministicEngineVersion: this.rulePackVersion,
      correlationId: `calc-om-${Date.now()}`,
    };
  }

  evaluatePERisk(): { hasPERisk: boolean; details?: string } {
    return { hasPERisk: false };
  }

  getRequiredEvidenceTypes(): string[] {
    return ['Tax Invoice', 'Contract'];
  }
}
