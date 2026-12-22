import { DeterministicTaxEngine } from '../../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { GCCJurisdiction, TransactionCategory, TransactionPayloadDTO } from '../../../packages/types/src/index';

function buildTx(
  id: string,
  counterparty: TransactionPayloadDTO['counterpartyJurisdiction'],
  amount: number,
  category: TransactionCategory,
  extraLines?: TransactionPayloadDTO['lineItems']
): TransactionPayloadDTO {
  const lineItems = extraLines || [
    {
      id: `${id}-L1`,
      lineNumber: 1,
      category,
      description: `Scenario ${id}`,
      grossAmount: amount,
      currency: 'BHD',
      quantity: 1,
      unitPrice: amount,
    },
  ];
  return {
    transactionId: id,
    tenantId: 'tenant-demo-001',
    legalEntityId: 'ENT-BH-001',
    sourceJurisdiction: 'BH',
    counterpartyJurisdiction: counterparty,
    counterpartyName: 'Manama Entity WLL',
    isRelatedParty: false,
    transactionDate: '2026-03-20',
    currency: 'BHD',
    totalGrossAmount: amount,
    lineItems,
  };
}

export function runBahrainTaxGoldenTests() {
  const engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  // 1. Standard Domestic 10% VAT
  const res1 = engine.evaluate(buildTx('TX-BH-GOLDEN-001', 'BH', 50000, 'TECHNICAL_SERVICES'));
  const vat1 = res1.liabilities.find((l) => l.taxType === 'VAT');
  check('Bahrain Golden 01: NBR 10% Standard VAT (5,000 BHD)', vat1?.taxAmountCalculated === 5000 && vat1.applicableRate === 10.0 && vat1.ruleVersion.startsWith('BH_NBR'));

  // 2. Zero WHT Regime
  const res2 = engine.evaluate(buildTx('TX-BH-GOLDEN-002', 'SG', 80000, 'MANAGEMENT_FEES'));
  check('Bahrain Golden 02: Zero statutory WHT on cross-border management fees', !res2.liabilities.some((l) => l.taxType === 'WHT'));

  // 3. Cross-border RCM Flag Set
  const rcm2 = res2.liabilities.find((l) => l.taxType === 'VAT');
  check('Bahrain Golden 03: Cross-border service sets RCM flag to true', rcm2?.reverseChargeMechanism === true && rcm2.taxAmountCalculated === 8000);

  // 4. Domestic RCM Flag False
  check('Bahrain Golden 04: Domestic service sets RCM flag to false', vat1?.reverseChargeMechanism === false);

  // 5. Dividends Exempt from VAT
  const res5 = engine.evaluate(buildTx('TX-BH-GOLDEN-005', 'BH', 120000, 'DIVIDENDS'));
  check('Bahrain Golden 05: Dividends incur zero VAT', res5.totalTaxAmount === 0 && res5.liabilities.length === 0);

  // 6. Cross-border Royalties Zero WHT + 10% VAT
  const res6 = engine.evaluate(buildTx('TX-BH-GOLDEN-006', 'US', 30000, 'ROYALTIES_IP'));
  check('Bahrain Golden 06: Royalties trigger 10% RCM VAT and zero WHT', res6.totalTaxAmount === 3000 && !res6.liabilities.some((l) => l.taxType === 'WHT'));

  // 7. Legal Citation Verified
  check('Bahrain Golden 07: Cites Bahrain Decree-Law No. 48 of 2018', Boolean(vat1?.legalCitation.includes('48 of 2018')));

  // 8. Three-Decimal BHD Amount Precision Check
  const res8 = engine.evaluate(buildTx('TX-BH-GOLDEN-008', 'BH', 1234.5, 'DIGITAL_SERVICES'));
  check('Bahrain Golden 08: Handles fractional BHD amount accurately', Math.abs(res8.totalTaxAmount - 123.45) < 0.001);

  // 9. Required Evidence Includes NBR Tax Invoice
  check('Bahrain Golden 09: Requires NBR-Compliant Tax Invoice evidence', res1.requiredEvidenceTypes.some((e) => e.includes('NBR')));

  // 10. Multi-line Mixed Invoice (Digital + Dividend)
  const res10 = engine.evaluate(
    buildTx('TX-BH-GOLDEN-010', 'BH', 70000, 'DIGITAL_SERVICES', [
      { id: 'L1', lineNumber: 1, category: 'DIGITAL_SERVICES', description: 'Cloud', grossAmount: 20000, currency: 'BHD', quantity: 1, unitPrice: 20000 },
      { id: 'L2', lineNumber: 2, category: 'DIVIDENDS', description: 'Div', grossAmount: 50000, currency: 'BHD', quantity: 1, unitPrice: 50000 },
    ])
  );
  check('Bahrain Golden 10: Mixed invoice taxes only non-dividend line (2,000 BHD)', res10.totalTaxAmount === 2000 && res10.netPayableAmount === 72000);

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
