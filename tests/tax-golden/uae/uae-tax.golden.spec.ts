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
      currency: 'AED',
      quantity: 1,
      unitPrice: amount,
    },
  ];
  return {
    transactionId: id,
    tenantId: 'tenant-demo-001',
    legalEntityId: 'ENT-AE-001',
    sourceJurisdiction: 'AE',
    counterpartyJurisdiction: counterparty,
    counterpartyName: 'Test Counterparty LLC',
    isRelatedParty,
    transactionDate: '2026-04-15',
    currency: 'AED',
    totalGrossAmount: amount,
    lineItems,
  };
}

export function runUAETaxGoldenTests() {
  const engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  // 1. Standard Domestic UAE 5% VAT
  const res1 = engine.evaluate(buildTx('TX-AE-GOLDEN-001', 'AE', 100000, 'TECHNICAL_SERVICES'));
  const vat1 = res1.liabilities.find((l) => l.taxType === 'VAT');
  check('UAE Golden 01: Domestic 5% VAT calculated accurately (5,000 AED)', vat1?.taxAmountCalculated === 5000 && vat1.ruleId === 'AE-FTA-VAT-STD-01');

  // 2. Cross-border Digital Service RCM
  const res2 = engine.evaluate(buildTx('TX-AE-GOLDEN-002', 'GB', 200000, 'DIGITAL_SERVICES'));
  const rcm2 = res2.liabilities.find((l) => l.taxType === 'VAT' && l.reverseChargeMechanism);
  check('UAE Golden 02: Cross-border RCM self-accounting verified (10,000 AED)', rcm2?.taxAmountCalculated === 10000 && rcm2.legalCitation.includes('Art. 48'));

  // 3. Cross-border Evidence Requirement includes RCM Voucher
  check('UAE Golden 03: Cross-border RCM requires Self-Accounting Voucher', res2.requiredEvidenceTypes.some((e) => e.includes('Reverse Charge')));

  // 4. Dividend Distribution Exempt from VAT
  const res4 = engine.evaluate(buildTx('TX-AE-GOLDEN-004', 'AE', 500000, 'DIVIDENDS'));
  check('UAE Golden 04: Domestic dividends trigger zero VAT', res4.totalTaxAmount === 0 && res4.liabilities.length === 0);

  // 5. Related-Party Management Fee Triggers TP Local File
  const res5 = engine.evaluate(buildTx('TX-AE-GOLDEN-005', 'DE', 300000, 'MANAGEMENT_FEES', true));
  check('UAE Golden 05: Related-party management fee flags Transfer Pricing Local File', res5.riskScore === 'HIGH' && res5.riskFlags.some((f) => f.includes('Transfer Pricing')));

  // 6. Related-Party Royalty Triggers TP Flag
  const res6 = engine.evaluate(buildTx('TX-AE-GOLDEN-006', 'US', 150000, 'ROYALTIES_IP', true));
  check('UAE Golden 06: Related-party royalties require TP Benchmarking evidence', res6.requiredEvidenceTypes.some((e) => e.includes('Transfer Pricing')));

  // 7. Cross-border Above 500k Triggers UAE PE Risk (Art. 14)
  const res7 = engine.evaluate(buildTx('TX-AE-GOLDEN-007', 'OTHER', 600000, 'TECHNICAL_SERVICES', false));
  check('UAE Golden 07: Cross-border > 500k AED triggers Art. 14 PE risk', res7.peRiskDetected && res7.riskScore === 'HIGH' && Boolean(res7.peRiskDetails?.includes('Art. 14')));

  // 8. Cross-border Exactly 500k Does NOT Trigger PE Threshold
  const res8 = engine.evaluate(buildTx('TX-AE-GOLDEN-008', 'OTHER', 500000, 'TECHNICAL_SERVICES', false));
  check('UAE Golden 08: Cross-border at exact 500k AED boundary stays below PE trigger', !res8.peRiskDetected);

  // 9. Domestic Large Transaction Does NOT Trigger PE Risk
  const res9 = engine.evaluate(buildTx('TX-AE-GOLDEN-009', 'AE', 1200000, 'TECHNICAL_SERVICES', false));
  check('UAE Golden 09: Domestic high-value transaction carries no PE flag', !res9.peRiskDetected && res9.riskScore === 'LOW');

  // 10. Multi-line Mixed Invoice (Taxable + Dividend)
  const res10 = engine.evaluate(
    buildTx('TX-AE-GOLDEN-010', 'AE', 150000, 'TECHNICAL_SERVICES', false, [
      { id: 'L1', lineNumber: 1, category: 'TECHNICAL_SERVICES', description: 'Advisory', grossAmount: 50000, currency: 'AED', quantity: 1, unitPrice: 50000 },
      { id: 'L2', lineNumber: 2, category: 'DIVIDENDS', description: 'Dividend', grossAmount: 100000, currency: 'AED', quantity: 1, unitPrice: 100000 },
    ])
  );
  check('UAE Golden 10: Mixed line-item invoice taxes only non-dividend portion (2,500 AED)', res10.totalTaxAmount === 2500 && res10.liabilities.length === 1);

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
