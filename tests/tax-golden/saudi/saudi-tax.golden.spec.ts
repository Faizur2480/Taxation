import { DeterministicTaxEngine } from '../../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { GCCJurisdiction, TransactionCategory, TransactionPayloadDTO } from '../../../packages/types/src/index';

function buildTx(
  id: string,
  counterparty: TransactionPayloadDTO['counterpartyJurisdiction'],
  amount: number,
  category: TransactionCategory,
  isRelatedParty = false,
  extraLines?: TransactionPayloadDTO['lineItems']
): TransactionPayloadDTO {
  const lineItems = extraLines || [
    {
      id: `${id}-L1`,
      lineNumber: 1,
      category,
      description: `Scenario ${id}`,
      grossAmount: amount,
      currency: 'SAR',
      quantity: 1,
      unitPrice: amount,
    },
  ];
  return {
    transactionId: id,
    tenantId: 'tenant-demo-001',
    legalEntityId: 'ENT-SA-001',
    sourceJurisdiction: 'SA',
    counterpartyJurisdiction: counterparty,
    counterpartyName: 'Counterparty LLC',
    isRelatedParty,
    transactionDate: '2026-02-14',
    currency: 'SAR',
    totalGrossAmount: amount,
    lineItems,
  };
}

export function runSaudiTaxGoldenTests() {
  const engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  // 1. Cross-border Management Fees 20% WHT
  const res1 = engine.evaluate(buildTx('TX-SA-GOLDEN-001', 'DE', 1000000, 'MANAGEMENT_FEES', true));
  const wht1 = res1.liabilities.find((l) => l.taxType === 'WHT');
  check('Saudi Golden 01: ZATCA 20% WHT on Management Fees (200,000 SAR)', wht1?.taxAmountCalculated === 200000 && wht1.applicableRate === 20.0 && wht1.legalCitation.includes('Art. 68'));

  // 2. Domestic Standard 15% VAT
  const res2 = engine.evaluate(buildTx('TX-SA-GOLDEN-002', 'SA', 500000, 'DIGITAL_SERVICES'));
  const vat2 = res2.liabilities.find((l) => l.taxType === 'VAT');
  check('Saudi Golden 02: Domestic 15% ZATCA VAT verified (75,000 SAR)', vat2?.taxAmountCalculated === 75000 && vat2.applicableRate === 15.0 && !vat2.reverseChargeMechanism);

  // 3. Cross-border Technical Services 5% WHT + 15% RCM VAT
  const res3 = engine.evaluate(buildTx('TX-SA-GOLDEN-003', 'GB', 100000, 'TECHNICAL_SERVICES'));
  const wht3 = res3.liabilities.find((l) => l.taxType === 'WHT');
  const vat3 = res3.liabilities.find((l) => l.taxType === 'VAT');
  check('Saudi Golden 03: Cross-border technical service applies 5% WHT + 15% RCM VAT', wht3?.taxAmountCalculated === 5000 && vat3?.taxAmountCalculated === 15000 && vat3.reverseChargeMechanism);

  // 4. Cross-border Royalties 15% WHT
  const res4 = engine.evaluate(buildTx('TX-SA-GOLDEN-004', 'US', 200000, 'ROYALTIES_IP'));
  const wht4 = res4.liabilities.find((l) => l.taxType === 'WHT');
  check('Saudi Golden 04: Cross-border royalties apply 15% WHT (30,000 SAR)', wht4?.taxAmountCalculated === 30000 && wht4.ruleId === 'SA-ZATCA-WHT-ROYL15');

  // 5. Domestic Management Fees Exempt from WHT
  const res5 = engine.evaluate(buildTx('TX-SA-GOLDEN-005', 'SA', 200000, 'MANAGEMENT_FEES'));
  check('Saudi Golden 05: Domestic management fee incurs VAT only (no WHT)', !res5.liabilities.some((l) => l.taxType === 'WHT') && res5.totalTaxAmount === 30000);

  // 6. Dividends Exempt from VAT
  const res6 = engine.evaluate(buildTx('TX-SA-GOLDEN-006', 'SA', 400000, 'DIVIDENDS'));
  check('Saudi Golden 06: Domestic dividends incur zero VAT and zero WHT', res6.totalTaxAmount === 0 && res6.liabilities.length === 0);

  // 7. PE Risk Triggered Above SAR 150k Cross-Border
  check('Saudi Golden 07: Cross-border > 150k SAR triggers CRITICAL PE risk', res1.peRiskDetected && res1.riskScore === 'CRITICAL');

  // 8. Exact SAR 150k Boundary Stays Below PE Trigger
  const res8 = engine.evaluate(buildTx('TX-SA-GOLDEN-008', 'GB', 150000, 'TECHNICAL_SERVICES'));
  check('Saudi Golden 08: Exact SAR 150k boundary stays below Service PE trigger', !res8.peRiskDetected && res8.riskScore === 'HIGH');

  // 9. ZATCA Phase 2 E-Invoice Evidence Required
  check('Saudi Golden 09: Requires ZATCA FATOORA Phase 2 XML evidence', res2.requiredEvidenceTypes.some((e) => e.includes('FATOORA')));

  // 10. Net Payable Reflects WHT Withheld
  check('Saudi Golden 10: Net payable correctly subtracts 20% WHT (800,000 SAR)', res1.netPayableAmount === 800000);

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
