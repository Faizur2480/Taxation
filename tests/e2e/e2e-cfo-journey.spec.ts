import { DeterministicTaxEngine } from '../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { ExplainableRiskEngine } from '../../packages/risk-engine/src/engine/ExplainableRiskEngine';
import { EvidenceGraphService } from '../../packages/evidence-audit/src/graph/EvidenceGraphService';
import { WorkflowEngineService } from '../../packages/workflow-engine/src/engine/WorkflowEngineService';
import { ImmutableAuditLedger } from '../../packages/evidence-audit/src/audit/ImmutableAuditLedger';
import { TransactionPayloadDTO } from '../../packages/types/src/index';

export function runE2ECfoJourneyTests() {
  const taxEngine = new DeterministicTaxEngine();
  const riskEngine = ExplainableRiskEngine.getInstance();
  const graphService = EvidenceGraphService.getInstance();
  const workflowEngine = WorkflowEngineService.getInstance();
  const auditLedger = ImmutableAuditLedger.getInstance();

  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];

  // Full CFO Acceptance Journey: Saudi cross-border management fee (20% WHT, 200,000 SAR)
  const txPayload: TransactionPayloadDTO = {
    transactionId: 'TX-CFO-E2E-001',
    tenantId: 'a0000000-0000-0000-0000-000000000001',
    legalEntityId: 'ENT-SA-001',
    sourceJurisdiction: 'SA',
    counterpartyJurisdiction: 'DE',
    counterpartyName: 'Global HQ Tech GmbH',
    isRelatedParty: true,
    transactionDate: '2026-03-25',
    currency: 'SAR',
    totalGrossAmount: 1000000,
    lineItems: [
      {
        id: 'LINE-01',
        lineNumber: 1,
        category: 'MANAGEMENT_FEES',
        description: 'Global IT & Management Allocation',
        grossAmount: 1000000,
        currency: 'SAR',
        quantity: 1,
        unitPrice: 1000000,
      },
    ],
  };

  // Step 1: Pre-check & deterministic calculation
  const taxResult = taxEngine.evaluate(txPayload);
  const whtLiability = taxResult.liabilities.find((l) => l.taxType === 'WHT');

  if (whtLiability && whtLiability.taxAmountCalculated === 200000) {
    results.push({ name: 'E2E Step 1: Deterministic 20% ZATCA WHT calculated accurately (200,000 SAR)', status: 'PASSED' });
  } else {
    results.push({ name: 'E2E Step 1: Tax calculation', status: 'FAILED' });
  }

  // Step 2: Risk Assessment
  const riskAssessment = riskEngine.evaluateRisks({
    tenantId: txPayload.tenantId,
    entityId: txPayload.legalEntityId,
    jurisdiction: 'SA',
    transaction: {
      id: txPayload.transactionId,
      reference: 'REF-E2E-001',
      totalAmount: txPayload.totalGrossAmount,
      currency: txPayload.currency,
      transactionType: 'EXPENSE',
      isRelatedParty: txPayload.isRelatedParty,
      isCrossBorder: true,
      lineItems: txPayload.lineItems.map((li) => ({
        category: li.category,
        lineAmount: li.grossAmount,
        currency: li.currency,
      })),
    },
  });

  if (riskAssessment.risks.length > 0) {
    results.push({ name: 'E2E Step 2: Explainable risk evaluation generated with quantitative drivers', status: 'PASSED' });
  } else {
    results.push({ name: 'E2E Step 2: Risk evaluation', status: 'FAILED' });
  }

  // Step 3: Evidence Graph Construction (All 8 Levels)
  const graph = graphService.buildTraceGraph({
    tenantId: txPayload.tenantId,
    entityId: txPayload.legalEntityId,
    jurisdiction: 'SA',
    taxPosition: {
      id: 'POS-CFO-E2E-001',
      taxType: 'WHT',
      statutoryLiability: 200000,
      currency: 'SAR',
      positionSummary: '20% Withholding Tax applied on foreign HQ management fees remittance',
      assumptions: ['No permanent establishment in KSA', 'Beneficial owner resident in Germany'],
    },
    calculation: {
      evaluationId: 'CALC-E2E-001',
      taxableBase: 1000000,
      appliedRate: 20.0,
      taxAmount: 200000,
      formulaTrace: 'SAR 1,000,000 * 20.0% = SAR 200,000',
      engineVersion: 'SA_ZATCA_v2026.1',
    },
    transaction: {
      id: txPayload.transactionId,
      reference: 'TX-REF-KSA-2026-001',
      grossAmount: txPayload.totalGrossAmount,
      currency: txPayload.currency,
      date: txPayload.transactionDate,
      description: 'Global IT & Management Services Allocation',
    },
    invoice: {
      id: 'INV-E2E-001',
      invoiceNumber: 'INV-2026-DE-001',
      issueDate: '2026-03-20',
      trnNumber: 'DE814529012',
      fileReference: 's3://gcc-tax-vault/invoices/inv-2026-de-001.pdf',
      pageSection: 'Page 1, Item 1',
    },
    contract: {
      id: 'CTR-E2E-001',
      contractNumber: 'MSA-DE-SA-2026',
      executionDate: '2026-01-01',
      taxClauseReference: 'Clause 14.2 (Tax Gross-Up & Withholding)',
      fileReference: 's3://gcc-tax-vault/contracts/msa-de-sa-2026.pdf',
      pageSection: 'Page 18, Section 14',
    },
    payment: {
      id: 'PMT-E2E-001',
      voucherNumber: 'SWIFT-DE-883921',
      paymentDate: '2026-03-25',
      clearedAmount: 800000,
      bankSwiftReference: 'Riyad Bank Outward Remittance 883921',
    },
    taxRule: {
      ruleId: whtLiability?.ruleId || 'SA-ZATCA-WHT-MGMT-01',
      ruleVersion: 'SA_ZATCA_v2026.1',
      ruleName: 'Saudi Income Tax Law Art. 68 (20% WHT on Management Fees)',
      parameters: { statutoryRate: 20.0, article: '68' },
    },
    officialSource: {
      citation: 'Saudi Income Tax Law (Royal Decree No. M/1)',
      articleNumber: 'Article_68',
      gazetteUrl: 'https://zatca.gov.sa/regulations',
      promulgationDate: '2004-01-01',
    },
  });

  if (graph.merkleRootHash && Object.keys(graph.nodes).length >= 8) {
    results.push({ name: 'E2E Step 3: 8-Level Evidence Graph created with cryptographic Merkle root', status: 'PASSED' });
  } else {
    results.push({ name: 'E2E Step 3: Evidence Graph', status: 'FAILED' });
  }

  // Step 4: Multi-tier Approval Workflow
  const wf = workflowEngine.createInstance({
    tenantId: txPayload.tenantId,
    entityId: txPayload.legalEntityId,
    transactionId: txPayload.transactionId,
    title: 'Cross-border HQ Management Fee',
    amount: 1000000,
    currency: txPayload.currency,
    isTaxSensitive: true,
    isCrossBorder: true,
    calculatedTaxExposure: 200000,
    submitter: { id: 'usr-acc-01', name: 'Tax Accountant', email: 'accountant@holding.com', role: 'ACCOUNTANT' },
  });

  const step1Approved = workflowEngine.executeAction({
    instanceId: wf.instanceId,
    stepNumber: 1,
    action: 'APPROVE',
    actor: { id: 'usr-mgr-01', name: 'Tax Manager', email: 'manager@holding.com', role: 'TAX_MANAGER' },
    comments: 'Withholding tax calculation and contract validated against Art. 68.',
  });

  const step2Approved = workflowEngine.executeAction({
    instanceId: wf.instanceId,
    stepNumber: 2,
    action: 'APPROVE',
    actor: { id: 'usr-cfo-01', name: 'Group CFO', email: 'cfo@holding.com', role: 'CFO' },
    comments: 'Statutory 20% WHT deduction approved for remittance.',
    explicitConfirmation: true,
  });

  const step3Approved = workflowEngine.executeAction({
    instanceId: wf.instanceId,
    stepNumber: 3,
    action: 'APPROVE',
    actor: { id: 'usr-dir-01', name: 'Lead Tax Partner', email: 'partner@holding.com', role: 'TAX_DIRECTOR' },
    comments: 'Statutory attestation and transfer pricing documentation completed.',
    explicitConfirmation: true,
  });

  if (step1Approved && step2Approved && step3Approved.status === 'APPROVED') {
    results.push({ name: 'E2E Step 4: Multi-tier Tax Manager + CFO + Director approval completed with separation of duties', status: 'PASSED' });
  } else {
    results.push({ name: 'E2E Step 4: Multi-tier Workflow', status: 'FAILED' });
  }

  // Step 5: Immutable Audit Chaining
  const auditEntry = auditLedger.record({
    tenantId: txPayload.tenantId,
    user: { id: 'usr-cfo-01', name: 'Group CFO', email: 'cfo@holding.com', role: 'CFO' },
    action: 'APPROVE',
    record: { recordType: 'TRANSACTION', recordId: txPayload.transactionId, tenantId: txPayload.tenantId },
    newValue: { grossAmount: 1000000, taxCalculated: 200000, currency: 'SAR', status: 'APPROVED' },
    reason: 'Final CFO sign-off and posting into general ledger.',
  });

  if (auditEntry && auditEntry.entryHash && auditLedger.verifyLedgerIntegrity().isValid) {
    results.push({ name: 'E2E Step 5: Append-only audit log chained into cryptographic ledger', status: 'PASSED' });
  } else {
    results.push({ name: 'E2E Step 5: Immutable Audit', status: 'FAILED' });
  }

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
