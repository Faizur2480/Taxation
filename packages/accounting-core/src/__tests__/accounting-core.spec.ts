import { AccountingEngine } from '../AccountingEngine';

export function runAccountingCoreTests() {
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }> = [];
  const check = (name: string, condition: boolean, details?: string) => {
    results.push({ name, status: condition ? 'PASSED' : 'FAILED', details });
  };

  const engine = new AccountingEngine(false);
  const tenantA = 'tenant-acc-a';
  const tenantB = 'tenant-acc-b';
  const preparer = { id: 'usr-preparer', name: 'Accountant' };
  const reviewer = { id: 'usr-reviewer', name: 'Tax Director' };

  // 1. Default GCC Chart of Accounts seeded
  const coa = engine.listAccounts(tenantA);
  check('Accounting: Default GCC Chart of Accounts seeded (>= 16 accounts)', coa.length >= 16);

  // 2. Open period creation
  const periodA = engine.createPeriod({
    tenantId: tenantA,
    code: '2026-Q4',
    name: 'Q4 2026',
    startDate: '2026-10-01',
    endDate: '2026-12-31',
    actor: reviewer,
  });
  check('Accounting: Period created in OPEN status', periodA.status === 'OPEN');

  // 3. Balanced journal entry succeeds
  const je = engine.createJournalEntry({
    tenantId: tenantA,
    entityId: 'ENT-AE-1',
    jurisdiction: 'AE',
    periodId: periodA.id,
    entryDate: '2026-10-15',
    currency: 'AED',
    reference: 'JE-TEST-001',
    description: 'Consulting fee with 5% input VAT',
    lines: [
      { accountCode: '6100', description: 'Consulting', debit: 10000, credit: 0 },
      { accountCode: '1200', description: 'Input VAT', debit: 500, credit: 0 },
      { accountCode: '2000', description: 'AP', debit: 0, credit: 10500 },
    ],
    actor: preparer,
  });
  check('Accounting: Balanced entry created in DRAFT with exact totals', je.isBalanced && je.totalDebit === 10500 && je.status === 'DRAFT');

  // 4. Unbalanced journal entry rejected
  let unbalancedRejected = false;
  try {
    engine.createJournalEntry({
      tenantId: tenantA,
      entityId: 'ENT-AE-1',
      jurisdiction: 'AE',
      periodId: periodA.id,
      entryDate: '2026-10-15',
      currency: 'AED',
      reference: 'JE-BAD-001',
      description: 'Unbalanced entry',
      lines: [
        { accountCode: '6100', description: 'Consulting', debit: 10000, credit: 0 },
        { accountCode: '2000', description: 'AP', debit: 0, credit: 9999.99 },
      ],
      actor: preparer,
    });
  } catch (e: any) {
    unbalancedRejected = e?.code === 'UNBALANCED_JOURNAL';
  }
  check('Accounting: Unbalanced double-entry strictly rejected', unbalancedRejected);

  // 5. Separation of Duties blocks creator self-approval
  engine.submitJournal(tenantA, je.id, preparer);
  let sodBlocked = false;
  try {
    engine.approveJournal(tenantA, je.id, preparer);
  } catch (e: any) {
    sodBlocked = e?.code === 'SOD_VIOLATION';
  }
  check('Accounting: Separation of Duties blocks creator from self-approving', sodBlocked);

  // 6. Distinct reviewer approves and posts
  const approved = engine.approveJournal(tenantA, je.id, reviewer);
  const posted = engine.postJournal(tenantA, je.id, reviewer);
  check('Accounting: Reviewer approves and posts balanced entry to ledger', approved.status === 'APPROVED' && posted.status === 'POSTED');

  // 7. Trial Balance reconciles posted entries
  const tb = engine.getTrialBalance(tenantA, { currency: 'AED', periodId: periodA.id });
  check('Accounting: Trial Balance reconciles accurately (Debits == Credits)', tb.isBalanced && tb.totalDebits === 10500 && tb.totalCredits === 10500);

  // 8. 3-decimal KWD precision preserved
  const kwdPeriod = engine.createPeriod({
    tenantId: tenantA,
    code: '2026-KWD',
    name: 'Kuwait Q4',
    startDate: '2026-10-01',
    endDate: '2026-12-31',
    actor: reviewer,
  });
  const kwdJe = engine.createJournalEntry({
    tenantId: tenantA,
    entityId: 'ENT-KW-1',
    jurisdiction: 'KW',
    periodId: kwdPeriod.id,
    entryDate: '2026-10-20',
    currency: 'KWD',
    reference: 'KW-001',
    description: '3-decimal KWD entry',
    lines: [
      { accountCode: '6100', description: 'Advisory', debit: 1234.567, credit: 0 },
      { accountCode: '2000', description: 'AP', debit: 0, credit: 1234.567 },
    ],
    actor: preparer,
  });
  check('Accounting: Preserves 3-decimal precision for KWD/BHD/OMR', kwdJe.currencyDecimals === 3 && kwdJe.totalDebit === 1234.567);

  // 9. Invoice-to-Journal drafter balances net + VAT - WHT + AP
  const draftFromInv = engine.draftJournalFromInvoice({
    tenantId: tenantA,
    entityId: 'ENT-QA-1',
    jurisdiction: 'QA',
    periodId: periodA.id,
    invoiceDate: '2026-10-22',
    invoiceNumber: 'INV-QA-77',
    supplierName: 'Foreign IP Licensor',
    currency: 'QAR',
    netAmount: 50000,
    vatAmount: 0,
    whtAmount: 2500,
    actor: preparer,
  });
  check(
    'Accounting: Invoice-to-Journal drafter creates balanced WHT split',
    draftFromInv.isBalanced &&
      draftFromInv.totalDebit === 50000 &&
      draftFromInv.lines.some((l) => l.accountCode === '2150' && l.credit === 2500) &&
      draftFromInv.lines.some((l) => l.accountCode === '2000' && l.credit === 47500)
  );

  // 10. Closed period rejects new journal entries
  engine.closePeriod(tenantA, periodA.id, reviewer);
  let closedRejected = false;
  try {
    engine.createJournalEntry({
      tenantId: tenantA,
      entityId: 'ENT-AE-1',
      jurisdiction: 'AE',
      periodId: periodA.id,
      entryDate: '2026-10-25',
      currency: 'AED',
      reference: 'JE-CLOSED-1',
      description: 'Should be rejected',
      lines: [
        { accountCode: '6100', description: 'Exp', debit: 100, credit: 0 },
        { accountCode: '2000', description: 'AP', debit: 0, credit: 100 },
      ],
      actor: preparer,
    });
  } catch (e: any) {
    closedRejected = e?.code === 'PERIOD_CLOSED';
  }
  check('Accounting: Closed period strictly rejects new journal entries', closedRejected);

  // 11. Tenant isolation prevents cross-tenant journal visibility
  const tenantBJournals = engine.listJournals(tenantB);
  const crossTenantFetch = engine.getJournal(tenantB, je.id);
  check('Accounting: Strict tenant isolation hides Tenant A journals from Tenant B', tenantBJournals.length === 0 && crossTenantFetch === null);

  // 12. Hash-chained audit log integrity
  const events = engine.getAuditEvents(tenantA);
  check('Accounting: Audit trail captures state transitions with SHA-256 chain hashes', events.length >= 6 && events.every((e) => e.entryHash.length === 64));

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
