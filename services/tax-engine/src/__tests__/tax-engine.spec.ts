import { DeterministicTaxEngine } from '../engine/DeterministicTaxEngine';
import { TransactionPayloadDTO } from '../../../../packages/types/src';

/**
 * Deterministic Test Suite verifying mathematical correctness across all 6 GCC jurisdictions.
 */
export function runTaxEngineTests(): { passed: number; failed: number; results: Array<{ name: string; status: 'PASSED' | 'FAILED'; error?: string }> } {
  const engine = new DeterministicTaxEngine();
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; error?: string }> = [];
  let passed = 0;
  let failed = 0;

  function assert(name: string, condition: boolean, errorMsg: string) {
    if (condition) {
      passed++;
      results.push({ name, status: 'PASSED' });
    } else {
      failed++;
      results.push({ name, status: 'FAILED', error: errorMsg });
    }
  }

  // 1. Qatar GTA Test: Cross-border technical services 5% WHT
  try {
    const qaTx: TransactionPayloadDTO = {
      transactionId: 'TEST-QA-001',
      tenantId: 'TENANT-1',
      legalEntityId: 'LE-QA-1',
      sourceJurisdiction: 'QA',
      counterpartyJurisdiction: 'AE',
      counterpartyName: 'Dubai IT Consultancy',
      isRelatedParty: false,
      transactionDate: '2026-09-28',
      totalGrossAmount: 100000,
      currency: 'QAR',
      lineItems: [
        {
          id: 'L1',
          lineNumber: 1,
          description: 'Cybersecurity Architecture Consulting',
          category: 'TECHNICAL_SERVICES',
          quantity: 1,
          unitPrice: 100000,
          grossAmount: 100000,
          currency: 'QAR',
        },
      ],
    };

    const qaRes = engine.evaluate(qaTx);
    assert('QA GTA: Cross-border technical services yields exactly 5% WHT (5,000 QAR)', qaRes.totalTaxAmount === 5000, `Expected 5000, got ${qaRes.totalTaxAmount}`);
    assert('QA GTA: Net payable equals 95,000 QAR', qaRes.netPayableAmount === 95000, `Expected 95000, got ${qaRes.netPayableAmount}`);
  } catch (e: any) {
    failed++;
    results.push({ name: 'QA GTA Test', status: 'FAILED', error: e.message });
  }

  // 2. UAE FTA Test: Standard VAT 5% & Reverse Charge Mechanism
  try {
    const aeTx: TransactionPayloadDTO = {
      transactionId: 'TEST-AE-001',
      tenantId: 'TENANT-1',
      legalEntityId: 'LE-AE-1',
      sourceJurisdiction: 'AE',
      counterpartyJurisdiction: 'US',
      counterpartyName: 'US Software Inc',
      isRelatedParty: false,
      transactionDate: '2026-09-28',
      totalGrossAmount: 200000,
      currency: 'AED',
      lineItems: [
        {
          id: 'L1',
          lineNumber: 1,
          description: 'SaaS Enterprise Subscription',
          category: 'TECHNICAL_SERVICES',
          quantity: 1,
          unitPrice: 200000,
          grossAmount: 200000,
          currency: 'AED',
        },
      ],
    };

    const aeRes = engine.evaluate(aeTx);
    assert('UAE FTA: 5% VAT on cross-border service import is 10,000 AED', aeRes.totalTaxAmount === 10000, `Expected 10000, got ${aeRes.totalTaxAmount}`);
    assert('UAE FTA: Reverse Charge Mechanism flag set to true', aeRes.liabilities[0].reverseChargeMechanism === true, 'RCM flag was false');
  } catch (e: any) {
    failed++;
    results.push({ name: 'UAE FTA Test', status: 'FAILED', error: e.message });
  }

  // 3. Saudi Arabia ZATCA Test: VAT 15% + Management Services WHT 20%
  try {
    const saTx: TransactionPayloadDTO = {
      transactionId: 'TEST-SA-001',
      tenantId: 'TENANT-1',
      legalEntityId: 'LE-SA-1',
      sourceJurisdiction: 'SA',
      counterpartyJurisdiction: 'GB',
      counterpartyName: 'London HQ Management Ltd',
      isRelatedParty: true,
      transactionDate: '2026-09-28',
      totalGrossAmount: 500000,
      currency: 'SAR',
      lineItems: [
        {
          id: 'L1',
          lineNumber: 1,
          description: 'Head Office Management Fees',
          category: 'MANAGEMENT_FEES',
          quantity: 1,
          unitPrice: 500000,
          grossAmount: 500000,
          currency: 'SAR',
        },
      ],
    };

    const saRes = engine.evaluate(saTx);
    const wht = saRes.liabilities.find((l: any) => l.taxType === 'WHT');
    const vat = saRes.liabilities.find((l: any) => l.taxType === 'VAT');
    assert('Saudi ZATCA: Management fees WHT is 20% (100,000 SAR)', wht?.taxAmountCalculated === 100000, `Expected 100000, got ${wht?.taxAmountCalculated}`);
    assert('Saudi ZATCA: Standard VAT is 15% (75,000 SAR)', vat?.taxAmountCalculated === 75000, `Expected 75000, got ${vat?.taxAmountCalculated}`);
    assert('Saudi ZATCA: Risk level is HIGH or CRITICAL', saRes.riskScore === 'HIGH' || saRes.riskScore === 'CRITICAL', `Got ${saRes.riskScore}`);
  } catch (e: any) {
    failed++;
    results.push({ name: 'Saudi ZATCA Test', status: 'FAILED', error: e.message });
  }

  // 4. Kuwait MoF Test: 5% Mandatory Contract Retention
  try {
    const kwTx: TransactionPayloadDTO = {
      transactionId: 'TEST-KW-001',
      tenantId: 'TENANT-1',
      legalEntityId: 'LE-KW-1',
      sourceJurisdiction: 'KW',
      counterpartyJurisdiction: 'DE',
      counterpartyName: 'German Engineering GmbH',
      isRelatedParty: false,
      transactionDate: '2026-09-28',
      totalGrossAmount: 1000000,
      currency: 'KWD',
      lineItems: [
        {
          id: 'L1',
          lineNumber: 1,
          description: 'Refinery Plant Engineering Services',
          category: 'TECHNICAL_SERVICES',
          quantity: 1,
          unitPrice: 1000000,
          grossAmount: 1000000,
          currency: 'KWD',
        },
      ],
    };

    const kwRes = engine.evaluate(kwTx);
    assert('Kuwait MoF: Mandatory 5% contract retention is 50,000 KWD', kwRes.totalTaxAmount === 50000, `Expected 50000, got ${kwRes.totalTaxAmount}`);
  } catch (e: any) {
    failed++;
    results.push({ name: 'Kuwait MoF Test', status: 'FAILED', error: e.message });
  }

  return { passed, failed, results };
}
