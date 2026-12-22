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
      currency: 'OMR',
      quantity: 1,
      unitPrice: amount,
    },
  ];
  return {
    transactionId: id,
    tenantId: 'tenant-demo-001',
    legalEntityId: 'ENT-OM-001',
    sourceJurisdiction: 'OM',
    counterpartyJurisdiction: counterparty,
    counterpartyName: 'Muscat Entity LLC',
    isRelatedParty: false,
    transactionDate: '2026-03-25',
    currency: 'OMR',
    totalGrossAmount: amount,
    lineItems,
  };
}

export function runOmanTaxGoldenTests() {
  const engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  // 1. Standard Domestic 5% VAT
  const res1 = engine.evaluate(buildTx('TX-OM-GOLDEN-001', 'OM', 100000, 'TECHNICAL_SERVICES'));
  const vat1 = res1.liabilities.find((l) => l.taxType === 'VAT');
  check('Oman Golden 01: OTA 5% Standard VAT (5,000 OMR)', vat1?.taxAmountCalculated === 5000 && vat1.applicableRate === 5.0 && vat1.ruleVersion.startsWith('OM_OTA'));

  // 2. Cross-border Royalties 10% WHT
  const res2 = engine.evaluate(buildTx('TX-OM-GOLDEN-002', 'OTHER', 40000, 'ROYALTIES_IP'));
  const wht2 = res2.liabilities.find((l) => l.taxType === 'WHT');
  check('Oman Golden 02: OTA 10% Royalties WHT (4,000 OMR)', wht2?.taxAmountCalculated === 4000 && wht2.applicableRate === 10.0);

  // 3. Cross-border Technical Services 10% WHT + 5% RCM VAT
  const res3 = engine.evaluate(buildTx('TX-OM-GOLDEN-003', 'GB', 60000, 'TECHNICAL_SERVICES'));
  const wht3 = res3.liabilities.find((l) => l.taxType === 'WHT');
  const vat3 = res3.liabilities.find((l) => l.taxType === 'VAT');
  check('Oman Golden 03: Cross-border technical service applies 10% WHT + 5% RCM VAT', wht3?.taxAmountCalculated === 6000 && vat3?.taxAmountCalculated === 3000 && vat3.reverseChargeMechanism);

  // 4. Cross-border Management Fees 10% WHT
  const res4 = engine.evaluate(buildTx('TX-OM-GOLDEN-004', 'DE', 80000, 'MANAGEMENT_FEES'));
  check('Oman Golden 04: Cross-border management fee triggers 10% WHT (8,000 OMR)', res4.liabilities.find((l) => l.taxType === 'WHT')?.taxAmountCalculated === 8000);

  // 5. Domestic Service Incurs Zero WHT
  check('Oman Golden 05: Domestic service incurs zero WHT and LOW risk', !res1.liabilities.some((l) => l.taxType === 'WHT') && res1.riskScore === 'LOW');

  // 6. Cross-border Digital Service Triggers VAT Only (no WHT under current rule pack)
  const res6 = engine.evaluate(buildTx('TX-OM-GOLDEN-006', 'US', 50000, 'DIGITAL_SERVICES'));
  check('Oman Golden 06: Digital service triggers 5% RCM VAT only (2,500 OMR)', res6.totalTaxAmount === 2500 && !res6.liabilities.some((l) => l.taxType === 'WHT'));

  // 7. Dividends Exempt from VAT & WHT
  const res7 = engine.evaluate(buildTx('TX-OM-GOLDEN-007', 'OM', 200000, 'DIVIDENDS'));
  check('Oman Golden 07: Domestic dividends incur zero tax', res7.totalTaxAmount === 0 && res7.liabilities.length === 0);

  // 8. Risk Score Elevated to HIGH on Cross-Border Taxable Service
  check('Oman Golden 08: Cross-border WHT transaction elevated to HIGH risk', res2.riskScore === 'HIGH');

  // 9. Required Evidence Includes OTA WHT Form & DTT Proof
  check('Oman Golden 09: Cross-border WHT requires OTA WHT Form and DTT residency proof', res3.requiredEvidenceTypes.some((e) => e.includes('WHT Remittance')) && res3.requiredEvidenceTypes.some((e) => e.includes('DTT')));

  // 10. Net Payable Deducts WHT
  check('Oman Golden 10: Net payable deducts 10% WHT from gross (36,000 OMR)', res2.netPayableAmount === 36000);

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
