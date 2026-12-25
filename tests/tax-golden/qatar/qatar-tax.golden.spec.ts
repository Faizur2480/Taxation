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
      currency: 'QAR',
      quantity: 1,
      unitPrice: amount,
    },
  ];
  return {
    transactionId: id,
    tenantId: 'tenant-demo-001',
    legalEntityId: 'ENT-QA-001',
    sourceJurisdiction: 'QA',
    counterpartyJurisdiction: counterparty,
    counterpartyName: 'Counterparty Entity',
    isRelatedParty,
    transactionDate: '2026-03-15',
    currency: 'QAR',
    totalGrossAmount: amount,
    lineItems,
  };
}

export function runQatarTaxGoldenTests() {
  const engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  // 1. Cross-border technical service subject to 5% WHT + PE (> 250k)
  const res1 = engine.evaluate(buildTx('TX-QA-GOLDEN-001', 'OTHER', 300000, 'TECHNICAL_SERVICES'));
  const wht1 = res1.liabilities.find((l) => l.taxType === 'WHT');
  check('Qatar Golden 01: GTA 5% WHT on Technical Services (15,000 QAR)', wht1?.taxAmountCalculated === 15000 && wht1.ruleVersion.startsWith('QA_GTA'));

  // 2. Cross-border Royalties 5% WHT
  const res2 = engine.evaluate(buildTx('TX-QA-GOLDEN-002', 'US', 100000, 'ROYALTIES_IP', true));
  const roy2 = res2.liabilities.find((l) => l.taxType === 'WHT');
  check('Qatar Golden 02: GTA 5% Royalties WHT (5,000 QAR)', roy2?.taxAmountCalculated === 5000 && roy2.ruleId === 'QA-GTA-WHT-ROYL-01');

  // 3. Cross-border Management Fees 5% WHT
  const res3 = engine.evaluate(buildTx('TX-QA-GOLDEN-003', 'GB', 200000, 'MANAGEMENT_FEES'));
  check('Qatar Golden 03: Cross-border management fee applies 5% WHT (10,000 QAR)', res3.totalTaxAmount === 10000 && res3.netPayableAmount === 190000);

  // 4. PE Threshold Triggered Above QAR 250k
  check('Qatar Golden 04: Cross-border > 250k QAR triggers CRITICAL PE + WHT risk', res1.peRiskDetected && res1.riskScore === 'CRITICAL');

  // 5. PE Threshold NOT Triggered at QAR 250k Exact Boundary
  const res5 = engine.evaluate(buildTx('TX-QA-GOLDEN-005', 'OTHER', 250000, 'TECHNICAL_SERVICES'));
  check('Qatar Golden 05: Exact QAR 250k boundary stays below Service PE trigger', !res5.peRiskDetected && res5.riskScore === 'HIGH');

  // 6. Domestic Service Subject to Zero WHT & Zero VAT
  const res6 = engine.evaluate(buildTx('TX-QA-GOLDEN-006', 'QA', 400000, 'TECHNICAL_SERVICES'));
  check('Qatar Golden 06: Domestic Qatari service incurs zero WHT and zero VAT', res6.totalTaxAmount === 0 && !res6.peRiskDetected && res6.riskScore === 'LOW');

  // 7. Cross-border Dividends Incur Zero WHT Under Current Rule Pack
  const res7 = engine.evaluate(buildTx('TX-QA-GOLDEN-007', 'SG', 500000, 'DIVIDENDS'));
  check('Qatar Golden 07: Dividends do not trigger service WHT line item', res7.liabilities.length === 0 && res7.peRiskDetected);

  // 8. Required Evidence Includes Form WHT-01 & TRC
  check('Qatar Golden 08: Foreign service requires WHT-01 form and TRC evidence', res3.requiredEvidenceTypes.some((e) => e.includes('WHT-01')) && res3.requiredEvidenceTypes.some((e) => e.includes('TRC')));

  // 9. Multi-line Mixed Invoice (Technical + Royalties)
  const res9 = engine.evaluate(
    buildTx('TX-QA-GOLDEN-009', 'DE', 200000, 'TECHNICAL_SERVICES', false, [
      { id: 'L1', lineNumber: 1, category: 'TECHNICAL_SERVICES', description: 'Eng', grossAmount: 120000, currency: 'QAR', quantity: 1, unitPrice: 120000 },
      { id: 'L2', lineNumber: 2, category: 'ROYALTIES_IP', description: 'IP', grossAmount: 80000, currency: 'QAR', quantity: 1, unitPrice: 80000 },
    ])
  );
  check('Qatar Golden 09: Mixed technical + royalty invoice aggregates 5% WHT (10,000 QAR)', res9.totalTaxAmount === 10000 && res9.liabilities.length === 2);

  // 10. Net Payable Reflects Withheld Amount Deducted
  check('Qatar Golden 10: Net payable correctly deducts withheld amount from gross', res2.netPayableAmount === 95000);

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
