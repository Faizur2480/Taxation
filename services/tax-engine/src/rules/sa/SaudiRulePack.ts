import { IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO, TaxLiabilityBreakdown, RiskLevel } from '@/packages/types/src/index';
import { assertValidTaxInput, roundTaxAmount } from '../../utils/currencyRounding';

export class SaudiRulePack implements IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction = 'SA';
  readonly rulePackVersion = 'SA_ZATCA_v2026.1';
  readonly effectiveFrom = '2026-01-01';
  readonly authorityName = 'Zakat, Tax and Customs Authority (ZATCA)';
  readonly authorityShort = 'ZATCA';
  readonly portalName = 'ZATCA FATOORA & ERAD Portal';
  readonly standardVATRate = 15.0;
  readonly primaryCITRate = '20% (Non-Saudi) / Zakat 2.5778% (Saudi)';

  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    assertValidTaxInput(payload.totalGrossAmount, payload.lineItems.map((i) => i.grossAmount));
    const liabilities: TaxLiabilityBreakdown[] = [];
    const riskFlags: string[] = [];
    const requiredEvidenceTypes: string[] = [
      'ZATCA FATOORA Phase 2 Compliant E-Invoice (XML + Cryptographic Stamp)',
      'Contract Agreement Registered with ZATCA',
    ];
    const isCrossBorder = payload.counterpartyJurisdiction !== 'SA';
    let totalTax = 0;

    for (const item of payload.lineItems) {
      // 1. VAT 15% Calculation
      if (item.category !== 'DIVIDENDS') {
        const vatRate = 15.0;
        const vatAmount = roundTaxAmount((item.grossAmount * vatRate) / 100, payload.currency);
        totalTax += vatAmount;

        liabilities.push({
          taxType: 'VAT',
          jurisdiction: 'SA',
          applicableRate: vatRate,
          taxableBaseAmount: item.grossAmount,
          taxAmountCalculated: vatAmount,
          ruleId: isCrossBorder ? 'SA-ZATCA-VAT-IMPORT-01' : 'SA-ZATCA-VAT-STD15-01',
          ruleVersion: this.rulePackVersion,
          legalCitation: 'KSA Unified VAT Implementing Regulations (Art. 25)',
          reverseChargeMechanism: isCrossBorder,
          notes: 'Standard 15% VAT evaluated under ZATCA regulations.',
        });
      }

      // 2. WHT Matrix for Cross-Border
      if (isCrossBorder) {
        let whtRate = 0;
        let whtRuleId = '';
        let citation = '';

        if (item.category === 'MANAGEMENT_FEES') {
          whtRate = 20.0;
          whtRuleId = 'SA-ZATCA-WHT-MGMT20';
          citation = 'KSA Income Tax Law (Royal Decree M/1 Art. 68) - 20% Management Services';
        } else if (item.category === 'TECHNICAL_SERVICES') {
          whtRate = 5.0;
          whtRuleId = 'SA-ZATCA-WHT-TECH05';
          citation = 'KSA Income Tax Law (Royal Decree M/1 Art. 68) - 5% Technical Services';
        } else if (item.category === 'ROYALTIES_IP') {
          whtRate = 15.0;
          whtRuleId = 'SA-ZATCA-WHT-ROYL15';
          citation = 'KSA Income Tax Law (Royal Decree M/1 Art. 68) - 15% Royalties';
        }

        if (whtRate > 0) {
          const whtAmount = roundTaxAmount((item.grossAmount * whtRate) / 100, payload.currency);
          totalTax += whtAmount;

          liabilities.push({
            taxType: 'WHT',
            jurisdiction: 'SA',
            applicableRate: whtRate,
            taxableBaseAmount: item.grossAmount,
            taxAmountCalculated: whtAmount,
            ruleId: whtRuleId,
            ruleVersion: this.rulePackVersion,
            legalCitation: citation,
            reverseChargeMechanism: false,
            notes: `Saudi Withholding Tax (${whtRate}%) must be remitted via ERAD portal within 10 days of payment month.`,
          });

          requiredEvidenceTypes.push('ZATCA Form WHT Monthly Filing Slip', 'Foreign Vendor Tax Residence Certificate');
          riskFlags.push(`Mandatory ${whtRate}% WHT withholding at source required on cross-border payments.`);
        }
      }
    }

    const peCheck = this.evaluatePERisk(payload);
    if (peCheck.hasPERisk && peCheck.details) {
      riskFlags.push(peCheck.details);
    }

    let riskScore: RiskLevel = 'LOW';
    if (peCheck.hasPERisk && totalTax > 0) {
      riskScore = 'CRITICAL';
    } else if (totalTax > 0) {
      riskScore = 'HIGH';
    }

    const totalWht = roundTaxAmount(
      liabilities.filter((l) => l.taxType === 'WHT').reduce((sum, l) => sum + l.taxAmountCalculated, 0),
      payload.currency
    );
    const roundedTotalTax = roundTaxAmount(totalTax, payload.currency);

    return {
      transactionId: payload.transactionId,
      calculatedAt: new Date().toISOString(),
      currency: payload.currency,
      grossAmount: payload.totalGrossAmount,
      totalTaxAmount: roundedTotalTax,
      netPayableAmount: roundTaxAmount(payload.totalGrossAmount - totalWht, payload.currency),
      liabilities,
      riskScore,
      riskFlags,
      peRiskDetected: peCheck.hasPERisk,
      peRiskDetails: peCheck.details,
      requiredEvidenceTypes: [...new Set(requiredEvidenceTypes)],
      deterministicEngineVersion: this.rulePackVersion,
      correlationId: `calc-sa-${Date.now()}`,
    };
  }

  evaluatePERisk(payload: TransactionPayloadDTO): { hasPERisk: boolean; details?: string } {
    if (payload.counterpartyJurisdiction !== 'SA' && payload.totalGrossAmount > 150000) {
      return {
        hasPERisk: true,
        details: 'Service PE Alert: Foreign personnel on-the-ground duration test required under KSA Tax Treaties (183-day rule).',
      };
    }
    return { hasPERisk: false };
  }

  getRequiredEvidenceTypes(category: string, isCrossBorder: boolean): string[] {
    return ['ZATCA Phase 2 XML', 'Contract', 'Proof of WHT Remittance'];
  }
}
