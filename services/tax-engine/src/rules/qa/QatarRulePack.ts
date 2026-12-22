import { IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO, TaxLiabilityBreakdown, RiskLevel } from '@/packages/types/src/index';
import { assertValidTaxInput, roundTaxAmount } from '../../utils/currencyRounding';

export class QatarRulePack implements IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction = 'QA';
  readonly rulePackVersion = 'QA_GTA_v2026.1';
  readonly verificationStatus = 'PENDING_SME_CONFIRMATION' as const;
  readonly effectiveFrom = '2026-01-01';
  readonly authorityName = 'General Tax Authority (GTA)';
  readonly authorityShort = 'GTA';
  readonly portalName = 'Dhareeba Tax Portal';
  readonly standardVATRate = 0; // In legislative draft
  readonly primaryCITRate = '10%';

  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    assertValidTaxInput(payload.totalGrossAmount, payload.lineItems.map((i) => i.grossAmount));
    const liabilities: TaxLiabilityBreakdown[] = [];
    const riskFlags: string[] = [];
    const requiredEvidenceTypes: string[] = ['Commercial Tax Invoice', 'Vendor Master Agreement'];
    const isCrossBorder = payload.counterpartyJurisdiction !== 'QA';
    let totalTax = 0;

    for (const item of payload.lineItems) {
      if (isCrossBorder && (item.category === 'TECHNICAL_SERVICES' || item.category === 'MANAGEMENT_FEES')) {
        const whtRate = 5.0; // 5% WHT under Art. 33 of Executive Regulations
        const whtAmount = roundTaxAmount((item.grossAmount * whtRate) / 100, payload.currency);
        totalTax += whtAmount;

        liabilities.push({
          taxType: 'WHT',
          jurisdiction: 'QA',
          applicableRate: whtRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: whtAmount,
          ruleId: 'QA-GTA-WHT-SERV-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'Qatar Law No. 24 of 2018 (Art. 33 Executive Regulations)',
          reverseChargeMechanism: false,
          notes: '5% Withholding Tax on foreign technical and management services. [PENDING_SME_CONFIRMATION: formal Qatar GTA tax SME sign-off required before production use]',
        });

        requiredEvidenceTypes.push('WHT Return Form WHT-01', 'Tax Residence Certificate (TRC) of foreign vendor');
        riskFlags.push('Mandatory 5% WHT remittance to GTA within 16 days of following month via Dhareeba.');
      } else if (isCrossBorder && item.category === 'ROYALTIES_IP') {
        const whtRate = 5.0;
        const whtAmount = roundTaxAmount((item.grossAmount * whtRate) / 100, payload.currency);
        totalTax += whtAmount;

        liabilities.push({
          taxType: 'WHT',
          jurisdiction: 'QA',
          applicableRate: whtRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: whtAmount,
          ruleId: 'QA-GTA-WHT-ROYL-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'Qatar Law No. 24 of 2018 (Art. 33 Executive Regulations)',
          reverseChargeMechanism: false,
          notes: '5% Withholding Tax on cross-border IP royalties and licenses. [PENDING_SME_CONFIRMATION: formal Qatar GTA tax SME sign-off required before production use]',
        });
        requiredEvidenceTypes.push('IP Licensing Agreement', 'DTT Exemption/Relief Certificate');
      }
    }

    const peCheck = this.evaluatePERisk(payload);
    if (peCheck.hasPERisk && peCheck.details) {
      riskFlags.push(peCheck.details);
    }

    let riskScore: RiskLevel = 'LOW';
    if (peCheck.hasPERisk && totalTax > 0) {
      riskScore = 'CRITICAL';
    } else if (totalTax > 0 || peCheck.hasPERisk) {
      riskScore = 'HIGH';
    } else if (riskFlags.length > 0) {
      riskScore = 'MEDIUM';
    }

    const roundedTotalTax = roundTaxAmount(totalTax, payload.currency);

    return {
      transactionId: payload.transactionId,
      calculatedAt: new Date().toISOString(),
      currency: payload.currency,
      grossAmount: payload.totalGrossAmount,
      totalTaxAmount: roundedTotalTax,
      netPayableAmount: roundTaxAmount(payload.totalGrossAmount - roundedTotalTax, payload.currency),
      liabilities,
      riskScore,
      riskFlags,
      peRiskDetected: peCheck.hasPERisk,
      peRiskDetails: peCheck.details,
      requiredEvidenceTypes: [...new Set(requiredEvidenceTypes)],
      deterministicEngineVersion: this.rulePackVersion,
      correlationId: `calc-qa-${Date.now()}`,
    };
  }

  evaluatePERisk(payload: TransactionPayloadDTO): { hasPERisk: boolean; details?: string } {
    if (payload.counterpartyJurisdiction !== 'QA' && payload.totalGrossAmount > 250000) {
      return {
        hasPERisk: true,
        details: 'Service PE Risk: Threshold of QAR 250,000 exceeded. Verify on-the-ground duration under Qatar-DTT.',
      };
    }
    return { hasPERisk: false };
  }

  getRequiredEvidenceTypes(category: string, isCrossBorder: boolean): string[] {
    const list = ['Tax Invoice', 'Contract'];
    if (isCrossBorder) list.push('TRC Certificate', 'Proof of Payment');
    return list;
  }
}
