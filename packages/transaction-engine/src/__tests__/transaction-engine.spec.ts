import { TransactionService } from '../services/TransactionService';
import { WorkflowService } from '../services/WorkflowService';
import { DatabaseEngine } from '../../../database/src/engine/DatabaseEngine';

export function runTransactionEngineTests(): {
  passed: number;
  failed: number;
  results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }>;
} {
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }> = [];
  let passed = 0;
  let failed = 0;

  function assert(name: string, condition: boolean, details?: string) {
    if (condition) {
      passed++;
      results.push({ name, status: 'PASSED', details });
    } else {
      failed++;
      results.push({ name, status: 'FAILED', details: details || 'Assertion failed' });
    }
  }

  const db = DatabaseEngine.getInstance();
  const txService = new TransactionService(db);
  const workflowService = new WorkflowService(db);

  const tenantId = 'a0000000-0000-0000-0000-000000000001';
  const companyId = 'c0000000-0000-0000-0000-000000000001';
  const entityQaId = 'e0000000-0000-0000-0000-000000000001';
  const accountantId = 'usr-00000000-0000-0000-0000-000000000003';
  const taxDirectorId = 'usr-00000000-0000-0000-0000-000000000001';
  const cfoId = 'usr-00000000-0000-0000-0000-000000000002';

  // 1. Transaction Creation & Currency Conversion Test
  const tx = txService.createTransaction({
    tenantId,
    companyId,
    legalEntityId: entityQaId,
    transactionType: 'services',
    date: '2026-09-29',
    description: 'Cloud Database Architecture Consulting',
    transactionCurrency: 'QAR',
    transactionAmount: 100000,
    baseCurrency: 'USD',
    country: 'QA',
    createdBy: accountantId,
  });

  assert('Transaction: Created and persisted with UUID and initial PRECHECKED state', !!tx.id && tx.approvalStatus === 'PRECHECKED');
  assert('Currency: Converted QAR to USD using central bank peg (3.6400)', tx.currencyInfo.baseAmount === 27472.5);

  // 2. Negative Test: Unknown / Invalid Currency Rejection
  let unknownCurrencyError = false;
  try {
    txService.convertCurrency('XYZ_FAKE', 'USD', 1000);
  } catch (err: any) {
    unknownCurrencyError = err.message.includes('Unsupported currency code');
  }
  assert('Currency Security: Unsupported currency code throws explicit validation error (no silent fallback)', unknownCurrencyError);

  // 3. Cryptographic SHA-256 Evidence Hashing
  const hash = txService.computeEvidenceHash('test-evidence-payload');
  assert('Evidence Integrity: Generated standard 64-character SHA-256 hexadecimal hash', hash.length === 64 && /^[0-9a-f]{64}$/.test(hash));

  // 4. Material Update & Approval Invalidation
  // First approve
  txService.approveTransaction(tx.id, taxDirectorId, 'TAX_DIRECTOR');
  const approvedTx = txService.getTransaction(tenantId, tx.id);
  assert('Approval: Approved by Tax Director', approvedTx?.approvalStatus === 'APPROVED');

  // Now make a material change (change amount from 100,000 to 150,000)
  const updatedTx = txService.updateTransaction(tx.id, { transactionAmount: 150000 }, accountantId);
  assert('Workflow Security: Material amount change invalidates prior approval -> REVISION_REQUIRED', updatedTx?.approvalStatus === 'REVISION_REQUIRED');

  // 5. Multi-Level Workflow Engine & Threshold Escalation (> $50,000 USD)
  const { request: approvalReq, steps } = workflowService.createApprovalRequest({
    tenantId,
    targetType: 'TRANSACTION',
    targetId: tx.id,
    submitterId: accountantId,
    submitterRole: 'ACCOUNTANT',
    amountUSD: 75000, // Exceeds $50k threshold
    notes: 'Major cloud licensing transaction',
  });

  assert('Workflow: Generated 2-step approval hierarchy for > $50k transaction (Tax Manager + CFO)', steps.length === 2 && steps[0].requiredRole === 'TAX_MANAGER' && steps[1].requiredRole === 'CFO');

  // 6. Negative Test: Separation of Duties (Submitter cannot self-approve)
  let selfApprovalBlocked = false;
  try {
    workflowService.processAction({
      tenantId,
      approvalRequestId: approvalReq.id,
      action: 'APPROVE',
      actorId: accountantId, // The submitter!
      actorRole: 'ACCOUNTANT',
    });
  } catch (err: any) {
    selfApprovalBlocked = err.message.includes('Separation of Duties Violation');
  }
  assert('Workflow Security: Submitter is strictly prevented from approving their own request (Self-Approval Blocked)', selfApprovalBlocked);

  // 7. Step 1 Approval by Tax Manager / Director
  const step1Result = workflowService.processAction({
    tenantId,
    approvalRequestId: approvalReq.id,
    action: 'APPROVE',
    actorId: taxDirectorId,
    actorRole: 'TAX_DIRECTOR',
    comment: 'Tax position verified under Qatar GTA Law No. 24 of 2018',
  });
  assert('Workflow Step 1: Approved by Tax Director; advances to CFO step (UNDER_REVIEW)', step1Result.request.status === 'UNDER_REVIEW' && step1Result.request.currentStepOrder === 2);

  // 8. Step 2 Approval by CFO -> Finalized
  const step2Result = workflowService.processAction({
    tenantId,
    approvalRequestId: approvalReq.id,
    action: 'APPROVE',
    actorId: cfoId,
    actorRole: 'CFO',
    comment: 'CFO sign-off granted',
  });
  assert('Workflow Step 2: Final approval granted by CFO -> State is APPROVED & FINALIZED', step2Result.request.status === 'APPROVED' && step2Result.request.workflowStage === 'FINALIZED');

  // 9. Negative Test: Double Approval Prevention on Finalized Request
  let doubleApprovalError = false;
  try {
    workflowService.processAction({
      tenantId,
      approvalRequestId: approvalReq.id,
      action: 'APPROVE',
      actorId: cfoId,
      actorRole: 'CFO',
    });
  } catch (err: any) {
    doubleApprovalError = err.message.includes('already in finalized state');
  }
  assert('Workflow Security: Cannot re-approve a finalized request (Double approval prevented)', doubleApprovalError);

  return { passed, failed, results };
}
