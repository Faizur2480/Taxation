import { DeterministicTaxEngine } from '../../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { GCCJurisdiction, TransactionCategory, TransactionPayloadDTO } from '../../../packages/types/src/index';

function buildTx(
  id: string,
  counterparty: TransactionPayloadDTO['counterpartyJurisdiction'],
  amount: number,
  category: TransactionCategory
): TransactionPayloadDTO {
  return {
    transactionId: id,
    tenantId: 'tenant-demo-001',
    legalEntityId: 'ENT-KW-001',
    sourceJurisdiction: 'KW',
    counterpartyJurisdiction: counterparty,
    counterpartyName: 'Kuwait Contractor Co',
    isRelatedParty: false,
    transactionDate: '2026-03-12',
    currency: 'KWD',
    totalGrossAmount: amount,
    lineItems: [
      {
        id: `${id}-L1`,
        lineNumber: 1,
        category,
        description: `Scenario ${id}`,
        grossAmount: amount,
        currency: 'KWD',
        quantity: 1,
        unitPrice: amount,
      },
    ],
  };
}

export function runKuwaitTaxGoldenTests() {
  const engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  // 1. 5% Retention on Foreign Contractor
  const res1 = engine.evaluate(buildTx('TX-KW-GOLDEN-001', 'OTHER', 200000, 'TECHNICAL_SERVICES'));
  const wht1 = res1.liabilities.find((l) => l.taxType === 'WHT');
  check('Kuwait Golden 01: MOF 5% Mandatory Tax Retention (10,000 KWD)', wht1?.taxAmountCalculated === 10000 && wht1.applicableRate === 5.0 && wht1.ruleVersion.startsWith('KW_MOF'));

  // 2. Zero VAT Confirmed
  check('Kuwait Golden 02: Zero VAT rate confirmed under current Kuwait regime', !res1.liabilities.some((l) => l.taxType === 'VAT'));

  // 3. Cross-Border Contractor Triggers PE Risk & HIGH Severity
  check('Kuwait Golden 03: Foreign contractor triggers PE inspection flag and HIGH risk', res1.peRiskDetected && res1.riskScore === 'HIGH');

  // 4. Domestic Contract Retains 5% at MEDIUM Risk (no cross-border PE)
  const res4 = engine.evaluate(buildTx('TX-KW-GOLDEN-004', 'KW', 100000, 'TECHNICAL_SERVICES'));
  check('Kuwait Golden 04: Domestic contract retains 5% with MEDIUM risk and no foreign PE flag', res4.totalTaxAmount === 5000 && !res4.peRiskDetected && res4.riskScore === 'MEDIUM');

  // 5. Net Payable Deducts 5% Retention
  check('Kuwait Golden 05: Net payable reflects 5% retention held back (190,000 KWD)', res1.netPayableAmount === 190000);

  // 6. Management Fees Subject to 5% Contract Retention
  const res6 = engine.evaluate(buildTx('TX-KW-GOLDEN-006', 'GB', 60000, 'MANAGEMENT_FEES'));
  check('Kuwait Golden 06: Management fees trigger 5% retention (3,000 KWD)', res6.totalTaxAmount === 3000 && res6.liabilities[0]?.ruleId === 'KW-MOF-RETENTION-5PCT');

  // 7. Royalties Subject to 5% Contract Retention
  const res7 = engine.evaluate(buildTx('TX-KW-GOLDEN-007', 'US', 40000, 'ROYALTIES_IP'));
  check('Kuwait Golden 07: Royalties trigger 5% retention (2,000 KWD)', res7.totalTaxAmount === 2000);

  // 8. Required Evidence Includes MoF TCC Request
  check('Kuwait Golden 08: Requires MoF Tax Clearance Certificate (TCC) request evidence', res1.requiredEvidenceTypes.some((e) => e.includes('TCC')));

  // 9. Statutory Citation Verified
  check('Kuwait Golden 09: Cites Kuwait Income Tax Decree No. 3 of 1955 Art. 37', Boolean(wht1?.legalCitation.includes('Art. 37')));

  // 10. Fractional 3-Decimal KWD Retention Calculation
  const res10 = engine.evaluate(buildTx('TX-KW-GOLDEN-010', 'OTHER', 10000.5, 'DIGITAL_SERVICES'));
  check('Kuwait Golden 10: Computes accurate fractional KWD 5% retention (500.025 KWD)', Math.abs(res10.totalTaxAmount - 500.025) < 0.0001);

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
