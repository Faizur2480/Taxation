import { EvidenceGraphService } from '../graph/EvidenceGraphService';
import { ImmutableAuditLedger } from '../audit/ImmutableAuditLedger';
import { EvidenceItem } from '../types';

export function runEvidenceAuditTests() {
  console.log('📦 Running Suite: Segment 13: Evidence Graph & Immutable Audit Architecture...');

  function assert(title: string, condition: boolean, details?: string) {
    if (condition) {
      console.log(`  ✅ ${title}`);
    } else {
      console.error(`  ❌ FAIL: ${title}`, details || '');
      throw new Error(`Test failed: ${title}`);
    }
  }

  const graphService = EvidenceGraphService.getInstance();
  const auditLedger = ImmutableAuditLedger.getInstance();

  const tenantId = 'tnt-gcc-holding-01';
  const entityId = 'ent-qa-trading-01';

  // ----------------------------------------------------
  // 1. EVIDENCE GRAPH CONSTRUCTION & 8-LEVEL HIERARCHY
  // ----------------------------------------------------
  const trcEvidence: EvidenceItem = {
    evidenceId: 'EVD-TRC-UK-001',
    tenantId,
    entityId,
    sourceType: 'TAX_RESIDENCE_CERTIFICATE',
    sourceReference: 'TRC-HMRC-2026-UK-881',
    documentReference: 'docs/trc_london_engineering_2026.pdf',
    pageSection: 'Page 1, Certified by HMRC Stamp',
    sha256Hash: 'a8b9c0d1e2f300112233445566778899aabbccddeeff00112233445566778899',
    verificationStatus: 'VERIFIED',
    verifiedBy: 'usr-tax-director-01',
    verifiedAt: '2026-03-01T00:00:00Z',
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  };
  graphService.registerEvidence(trcEvidence);

  const traceGraph = graphService.buildTraceGraph({
    tenantId,
    entityId,
    jurisdiction: 'QA',
    taxPosition: {
      id: 'POS-QA-WHT-2026-001',
      taxType: 'WHT',
      statutoryLiability: 10000,
      currency: 'QAR',
      positionSummary: '5% Withholding tax on foreign technical consulting services',
    },
    calculation: {
      evaluationId: 'CALC-EVAL-QA-9001',
      taxableBase: 200000,
      appliedRate: 5.0,
      taxAmount: 10000,
      formulaTrace: '200000.00 QAR * (5.00% / 100) = 10000.00 QAR',
      engineVersion: '2026.1.0-deterministic-core',
    },
    transaction: {
      id: 'TX-QA-SUPPLY-881',
      reference: 'TX-REF-DOHA-881',
      grossAmount: 200000,
      currency: 'QAR',
      date: '2026-03-10',
      description: 'Offshore structural engineering simulation study',
    },
    invoice: {
      id: 'INV-LON-2026-441',
      invoiceNumber: 'INV-2026-441',
      issueDate: '2026-03-05',
      trnNumber: 'GB-992-8172-00',
      pageSection: 'Page 1, Item 1 - Technical Consulting Services',
    },
    contract: {
      id: 'CTR-DOH-2026-09',
      contractNumber: 'CTR-2026-09-OFFSHORE',
      executionDate: '2026-01-15',
      taxClauseReference: 'Article 14 - Tax Gross Up & GTA Withholding',
      pageSection: 'Page 6, Clause 14.2',
    },
    payment: {
      id: 'PAY-VOUCH-991',
      voucherNumber: 'PV-QNB-2026-991',
      paymentDate: '2026-03-12',
      clearedAmount: 190000,
      bankSwiftReference: 'QNBAQAQXXXX-99281729',
    },
    taxRule: {
      ruleId: 'QA-GTA-WHT-TECH-v1.0',
      ruleVersion: '1.0.0',
      ruleName: 'Qatar Cross-Border Technical & Management Services WHT',
      parameters: { whtRate: 5.0 },
    },
    officialSource: {
      citation: 'Qatar Law No. 24 of 2018 on Income Tax, Article 9',
      gazetteUrl: 'https://dhareeba.gov.qa/tax-laws/income-tax-law-24-2018',
      articleNumber: 'Article 9(1)',
      promulgationDate: '2018-12-13',
    },
    attachedEvidence: [trcEvidence],
  });

  assert('Hierarchy: Generated 8-level evidence trace graph with Merkle root hash', traceGraph.merkleRootHash.length === 64);
  assert('Traceability: Tax Position connects to Calculation node', traceGraph.lineage.taxPosition.parentNodes.includes(traceGraph.lineage.calculation.nodeId));
  assert('Traceability: Calculation connects to Transaction node', traceGraph.lineage.calculation.parentNodes.includes(traceGraph.lineage.transaction.nodeId));
  assert('Traceability: Transaction connects to Invoice node', traceGraph.lineage.transaction.parentNodes.includes(traceGraph.lineage.invoice!.nodeId));
  assert('Traceability: Invoice connects to Contract node', traceGraph.lineage.invoice!.parentNodes.includes(traceGraph.lineage.contract!.nodeId));
  assert('Traceability: Contract connects to Payment node', traceGraph.lineage.contract!.parentNodes.includes(traceGraph.lineage.payment!.nodeId));
  assert('Traceability: Payment connects to Tax Rule node', traceGraph.lineage.payment!.parentNodes.includes(traceGraph.lineage.taxRule.nodeId));
  assert('Traceability: Tax Rule connects to Official Statutory Source node', traceGraph.lineage.taxRule.parentNodes.includes(traceGraph.lineage.officialSource.nodeId));

  // ----------------------------------------------------
  // 2. BIDIRECTIONAL TRAVERSAL
  // ----------------------------------------------------
  const downstreamLineage = graphService.traceLineage(traceGraph.graphId, 'DOWNSTREAM');
  assert('Bidirectional Traversal: Downstream traversal yields full 8-node chain from Position to Source', downstreamLineage.length === 8 && downstreamLineage[0].nodeType === 'TAX_POSITION' && downstreamLineage[7].nodeType === 'OFFICIAL_SOURCE');

  const upstreamLineage = graphService.traceLineage(traceGraph.graphId, 'UPSTREAM');
  assert('Bidirectional Traversal: Upstream traversal traces from Official Source up to Tax Position', upstreamLineage.length === 8 && upstreamLineage[0].nodeType === 'OFFICIAL_SOURCE' && upstreamLineage[7].nodeType === 'TAX_POSITION');

  // ----------------------------------------------------
  // 3. CRYPTOGRAPHIC MERKLE INTEGRITY & TAMPER DETECTION
  // ----------------------------------------------------
  const integrityCheck = graphService.verifyGraphIntegrity(traceGraph.graphId);
  assert('Cryptographic Integrity: Evidence Graph Merkle root verified with 0 tampering', integrityCheck.verified === true);

  // ----------------------------------------------------
  // 4. IMMUTABLE AUDIT LEDGER TESTS
  // ----------------------------------------------------
  const initialAuditCount = auditLedger.count();
  const auditEntry1 = auditLedger.record({
    tenantId,
    user: { id: 'usr-analyst-01', name: 'Sara Analyst', email: 'sara@company.com', role: 'ACCOUNTANT' },
    action: 'PRECHECK',
    record: { recordType: 'TRANSACTION', recordId: 'TX-QA-SUPPLY-881', tenantId, jurisdiction: 'QA' },
    previousValue: null,
    newValue: { status: 'PRECHECKED', grossAmount: 200000, whtAmount: 10000 },
    reason: 'Executed deterministic statutory tax pre-check under Qatar GTA rules',
  });

  assert('Immutable Audit: Entry created with sequential index and cryptographic hash', auditEntry1.entryIndex > 0 && auditEntry1.entryHash.length === 64);
  assert('Immutable Audit: Entry links to previous genesis hash', auditEntry1.previousEntryHash.length > 0);

  const auditEntry2 = auditLedger.record({
    tenantId,
    user: { id: 'usr-tax-director-01', name: 'Tariq Tax Director', email: 'tariq@company.com', role: 'TAX_DIRECTOR' },
    action: 'APPROVE',
    record: { recordType: 'TRANSACTION', recordId: 'TX-QA-SUPPLY-881', tenantId, jurisdiction: 'QA' },
    previousValue: { status: 'UNDER_REVIEW' },
    newValue: { status: 'APPROVED' },
    reason: 'Verified Form WHT-01 withholding schedule and vendor TRC',
    approvalInstanceId: 'APP-INST-001',
  });

  assert('Immutable Audit: Entry 2 cryptographically chains to Entry 1 hash', auditEntry2.previousEntryHash === auditEntry1.entryHash);

  // Verify Ledger Chaining Integrity
  const ledgerIntegrity = auditLedger.verifyLedgerIntegrity();
  assert('Immutable Audit: Entire ledger cryptographic chain verified successfully', ledgerIntegrity.isValid === true);

  // Immutability Violations Protection Test
  let editBlocked = false;
  try {
    auditLedger.updateAuditEntry();
  } catch (e: any) {
    if (e.message.includes('IMMUTABLE_AUDIT_VIOLATION')) editBlocked = true;
  }
  assert('Immutability Security: Attempt to update audit entry strictly blocked with IMMUTABLE_AUDIT_VIOLATION', editBlocked);

  let deleteBlocked = false;
  try {
    auditLedger.deleteAuditEntry();
  } catch (e: any) {
    if (e.message.includes('IMMUTABLE_AUDIT_VIOLATION')) deleteBlocked = true;
  }
  assert('Immutability Security: Attempt to delete audit entry strictly blocked with IMMUTABLE_AUDIT_VIOLATION', deleteBlocked);

  console.log('  Summary: 14 passed, 0 failed');
}
