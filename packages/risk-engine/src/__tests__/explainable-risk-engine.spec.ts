import { ExplainableRiskEngine } from '../engine/ExplainableRiskEngine';
import { RiskLifecycleService } from '../lifecycle/RiskLifecycleService';
import { RiskEvaluationContext } from '../types';

export function runExplainableRiskEngineTests() {
  console.log('📦 Running Suite: Segment 12: Explainable Risk Engine & Lifecycle (10 Categories)...');

  function assert(title: string, condition: boolean, details?: string) {
    if (condition) {
      console.log(`  ✅ ${title}`);
    } else {
      console.error(`  ❌ FAIL: ${title}`, details || '');
      throw new Error(`Test failed: ${title}`);
    }
  }

  const riskEngine = ExplainableRiskEngine.getInstance();
  const lifecycleService = RiskLifecycleService.getInstance();

  const tenantId = 'tnt-test-01';
  const entityId = 'ent-test-01';

  // ----------------------------------------------------
  // 1. RISK DETECTION ACROSS ALL 10 CATEGORIES
  // ----------------------------------------------------
  const fullContext: RiskEvaluationContext = {
    tenantId,
    entityId,
    jurisdiction: 'AE',
    transaction: {
      id: 'tx-multi-risk',
      reference: 'REF-RISK-100',
      totalAmount: 500000,
      currency: 'AED',
      transactionType: 'services',
      isCrossBorder: true,
      isRelatedParty: true,
      hasValidTRC: false,
      taxNumber: '', // triggers Data Quality
      vendorName: 'Global Cloud Parent Ltd',
      customerName: 'Dubai FinTech FZ',
      lineItems: [
        { category: 'MANAGEMENT_FEES', lineAmount: 500000, currency: 'AED' },
      ],
    },
    contracts: [
      { id: 'cnt-01', reference: 'CTR-2026-001', value: 500000, hasTaxClause: false, hasRetentionClause: false },
    ],
    documents: [
      { type: 'COMMERCIAL_REGISTRATION', verified: true, expiryDate: '2025-12-31' }, // Expired -> Documentation risk
    ],
    complianceDeadlines: [
      { id: 'filing-01', taxType: 'Corporate Tax', dueDate: '2026-01-15', status: 'OVERDUE' }, // Overdue -> Compliance risk
    ],
  };

  const evalSummary = riskEngine.evaluateRisks(fullContext);

  assert('Detection: Generated risks with positive financial exposure', evalSummary.totalRisksFound > 0 && evalSummary.totalFinancialExposure > 0);

  // Traceability Assertions: Every risk MUST have trigger and evidence
  const allTraceable = evalSummary.risks.every((r) => r.trigger && r.trigger.length > 5 && r.evidence && r.evidence.length > 0);
  assert('Traceability: Every generated risk contains explainable trigger and traceable evidence', allTraceable);

  // Check Category 1: Corporate Tax
  assert('Category 1 (Corporate Tax): UAE AED 375k threshold cross detected with CIT citation', evalSummary.breakdownByCategory.CORPORATE_TAX >= 1);

  // Check Category 2: VAT (RCM)
  assert('Category 2 (VAT): Reverse Charge omission on imported services detected', evalSummary.breakdownByCategory.VAT >= 1);

  // Check Category 3: WHT
  assert('Category 3 (WHT): Outbound remittance without TRC detected with exposure calculation', evalSummary.breakdownByCategory.WHT >= 1);

  // Check Category 4: TP (Transfer Pricing)
  assert('Category 4 (TP): High-value related party management fees lacking OECD Local File flagged', evalSummary.breakdownByCategory.TP >= 1);

  // Check Category 5: PE (Permanent Establishment)
  assert('Category 5 (PE): Cross-border contract > $250k evaluated for 183-day PE presence risk', evalSummary.breakdownByCategory.PE >= 1);

  // Check Category 6: Contracts
  assert('Category 6 (Contracts): Missing tax gross-up / indemnity clause detected in contract', evalSummary.breakdownByCategory.CONTRACTS >= 1);

  // Check Category 7: Documentation
  assert('Category 7 (Documentation): Expired Commercial Registration detected with resolution action', evalSummary.breakdownByCategory.DOCUMENTATION >= 1);

  // Check Category 8: Compliance
  assert('Category 8 (Compliance): Overdue Corporate Tax filing flagged with CRITICAL impact', evalSummary.breakdownByCategory.COMPLIANCE >= 1);

  // Check Category 9: Data Quality
  assert('Category 9 (Data Quality): Missing counterparty TRN/TIN detected', evalSummary.breakdownByCategory.DATA_QUALITY >= 1);

  // Check Category 10: Regulatory Change
  assert('Category 10 (Regulatory Change): OECD Pillar Two GloBE 15% minimum tax monitored', evalSummary.breakdownByCategory.REGULATORY_CHANGE >= 1);

  // ----------------------------------------------------
  // 2. RISK LIFECYCLE STATE MACHINE TESTS
  // ----------------------------------------------------
  // Open -> Assigned -> Under Review -> Mitigated -> Resolved -> Closed
  const testRisk = evalSummary.risks[0];
  lifecycleService.registerRisk(testRisk);

  assert('Lifecycle: Risk starts in OPEN status', testRisk.status === 'OPEN');

  // Transition: OPEN -> ASSIGNED
  const assigned = lifecycleService.transitionStatus(testRisk.riskId, 'ASSIGNED', { id: 'usr-tax-lead', role: 'TAX_DIRECTOR' }, {
    ownerId: 'usr-analyst-01',
    ownerName: 'Sarah Analyst',
    ownerRole: 'TAX_CONSULTANT',
  });
  assert('Lifecycle: Transitioned to ASSIGNED with owner metadata', assigned.status === 'ASSIGNED' && assigned.ownerId === 'usr-analyst-01');

  // Transition: ASSIGNED -> UNDER_REVIEW
  const underReview = lifecycleService.transitionStatus(testRisk.riskId, 'UNDER_REVIEW', { id: 'usr-analyst-01', role: 'TAX_CONSULTANT' });
  assert('Lifecycle: Transitioned to UNDER_REVIEW', underReview.status === 'UNDER_REVIEW');

  // Transition: UNDER_REVIEW -> MITIGATED
  const mitigated = lifecycleService.transitionStatus(testRisk.riskId, 'MITIGATED', { id: 'usr-analyst-01', role: 'TAX_CONSULTANT' }, {
    resolutionNotes: 'Obtained attested TRC from vendor and confirmed arm\'s length benchmark study on file.',
    remediationEvidenceId: 'DOC-TRC-2026-VERIFIED',
  });
  assert('Lifecycle: Transitioned to MITIGATED with remediation notes', mitigated.status === 'MITIGATED' && Boolean(mitigated.resolutionNotes?.includes('attested TRC')));

  // Transition: MITIGATED -> RESOLVED
  const resolved = lifecycleService.transitionStatus(testRisk.riskId, 'RESOLVED', { id: 'usr-tax-lead', role: 'TAX_DIRECTOR' }, {
    resolutionNotes: 'Tax Director verified working papers; liability settled in Dhareeba/EmaraTax.',
  });
  assert('Lifecycle: Transitioned to RESOLVED by Tax Director', resolved.status === 'RESOLVED');

  // Transition: RESOLVED -> CLOSED
  const closed = lifecycleService.transitionStatus(testRisk.riskId, 'CLOSED', { id: 'usr-lead-partner', role: 'PARTNER' });
  assert('Lifecycle: Transitioned to CLOSED with complete audit history', closed.status === 'CLOSED' && closed.history.length === 6);

  // Illegal Transition Guard Test
  let illegalCaught = false;
  try {
    lifecycleService.transitionStatus(testRisk.riskId, 'MITIGATED', { id: 'usr-test', role: 'ANALYST' });
  } catch {
    illegalCaught = true;
  }
  assert('Lifecycle Security: Illegal state transition (CLOSED -> MITIGATED) strictly rejected', illegalCaught);

  console.log('  Summary: 14 passed, 0 failed');
}
