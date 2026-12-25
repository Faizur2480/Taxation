import {
  VerticalSliceExecutionInput,
  VerticalSliceResult,
} from '../types';
import { DeterministicRulesEngine } from '../../../rules-engine/src/engine/DeterministicRulesEngine';
import { ExplainableRiskEngine } from '../../../risk-engine/src/engine/ExplainableRiskEngine';
import { EvidenceGraphService } from '../../../evidence-audit/src/graph/EvidenceGraphService';
import { ImmutableAuditLedger } from '../../../evidence-audit/src/audit/ImmutableAuditLedger';
import { WorkflowEngineService } from '../engine/WorkflowEngineService';

export class TaxTransactionVerticalSlice {
  private static instance: TaxTransactionVerticalSlice;
  private readonly rulesEngine: DeterministicRulesEngine;
  private readonly riskEngine: ExplainableRiskEngine;
  private readonly evidenceService: EvidenceGraphService;
  private readonly auditLedger: ImmutableAuditLedger;
  private readonly workflowService: WorkflowEngineService;

  constructor() {
    this.rulesEngine = new DeterministicRulesEngine();
    this.riskEngine = ExplainableRiskEngine.getInstance();
    this.evidenceService = EvidenceGraphService.getInstance();
    this.auditLedger = ImmutableAuditLedger.getInstance();
    this.workflowService = WorkflowEngineService.getInstance();
  }

  public static getInstance(): TaxTransactionVerticalSlice {
    if (!TaxTransactionVerticalSlice.instance) {
      TaxTransactionVerticalSlice.instance = new TaxTransactionVerticalSlice();
    }
    return TaxTransactionVerticalSlice.instance;
  }

  /**
   * Executes the full end-to-end Vertical Slice:
   * Transaction -> Tax Pre-Check -> Risk -> Evidence -> Approval -> Audit Trail
   */
  public execute(input: VerticalSliceExecutionInput): VerticalSliceResult {
    const startTime = Date.now();
    const transactionId = `TX-${input.jurisdiction}-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const now = new Date().toISOString();

    // 1. Audit Log: Transaction Ingestion
    this.auditLedger.record({
      tenantId: input.tenantId,
      user: input.submitter,
      action: 'CREATE',
      record: { recordType: 'TRANSACTION', recordId: transactionId, tenantId: input.tenantId, jurisdiction: input.jurisdiction },
      previousValue: null,
      newValue: {
        transactionId,
        reference: input.transaction.reference,
        grossAmount: input.transaction.grossAmount,
        currency: input.transaction.currency,
        isCrossBorder: input.transaction.isCrossBorder,
      },
      reason: `Commercial transaction submitted for automated statutory tax pre-check and multi-tier approval.`,
    });

    // 2. Tax Pre-Check via Deterministic Rules Engine (Segment 11)
    const taxPrecheckResult = this.rulesEngine.evaluate({
      jurisdiction: input.jurisdiction as any,
      taxType: 'ALL',
      taxPointDate: now.substring(0, 10),
      transaction: {
        id: transactionId,
        reference: input.transaction.reference,
        date: now.substring(0, 10),
        description: input.transaction.description,
        totalAmount: input.transaction.grossAmount,
        currency: input.transaction.currency,
        transactionType: input.transaction.transactionType,
        isCrossBorder: input.transaction.isCrossBorder,
      },
      parties: {
        supplier: {
          id: input.transaction.supplier.id,
          name: input.transaction.supplier.name,
          countryCode: input.transaction.supplier.countryCode,
          taxResidencyCountry: input.transaction.supplier.taxResidencyCountry,
          isRelatedParty: input.transaction.isRelatedParty || false,
          hasValidTRC: input.transaction.supplier.hasValidTRC,
          taxNumber: input.transaction.supplier.taxNumber,
        },
        customer: {
          id: input.transaction.customer.id,
          name: input.transaction.customer.name,
          countryCode: input.transaction.customer.countryCode,
          taxResidencyCountry: input.transaction.customer.taxResidencyCountry,
          isRelatedParty: false,
          taxNumber: input.transaction.customer.taxNumber,
        },
      },
      dates: {
        transactionDate: now.substring(0, 10),
        taxPointDate: now.substring(0, 10),
      },
      amounts: {
        grossAmount: input.transaction.grossAmount,
        currency: input.transaction.currency,
        lines: input.transaction.lineItems.map((l) => ({
          lineNumber: l.lineNumber,
          itemCode: l.itemCode,
          description: l.description,
          quantity: 1,
          unitPrice: l.lineAmount,
          lineAmount: l.lineAmount,
          currency: input.transaction.currency,
          category: l.category,
        })),
      },
      classifications: {
        mainCategory: input.transaction.lineItems[0]?.category || 'SERVICES',
        isCrossBorder: input.transaction.isCrossBorder,
        isIntragroup: input.transaction.isRelatedParty,
      },
      relevantDocuments: [],
    });

    // 3. Explainable Risk Detection (Segment 12)
    const riskEvaluation = this.riskEngine.evaluateRisks({
      tenantId: input.tenantId,
      entityId: input.entityId,
      jurisdiction: input.jurisdiction,
      transaction: {
        id: transactionId,
        reference: input.transaction.reference,
        totalAmount: input.transaction.grossAmount,
        currency: input.transaction.currency,
        transactionType: input.transaction.transactionType,
        isCrossBorder: input.transaction.isCrossBorder,
        isRelatedParty: input.transaction.isRelatedParty,
        hasValidTRC: input.transaction.supplier.hasValidTRC,
        taxNumber: input.transaction.customer.taxNumber,
        vendorName: input.transaction.supplier.name,
        customerName: input.transaction.customer.name,
        lineItems: input.transaction.lineItems.map((l) => ({
          category: l.category,
          lineAmount: l.lineAmount,
          currency: input.transaction.currency,
        })),
      },
    });

    // 4. Construct Evidence Trace Graph (Segment 13)
    const primaryRule = taxPrecheckResult.applicableRules[0] || {
      ruleId: `${input.jurisdiction}-TAX-STD-v1.0`,
      ruleVersion: '1.0.0',
      name: `${input.jurisdiction} Statutory Standard Tax Rule`,
      legalCitation: `${input.jurisdiction} Statutory Tax Legislation`,
      sourceUrl: 'https://gcc-tax-authority.gov',
    };

    const evidenceGraph = this.evidenceService.buildTraceGraph({
      tenantId: input.tenantId,
      entityId: input.entityId,
      jurisdiction: input.jurisdiction,
      taxPosition: {
        id: `POS-${transactionId}`,
        taxType: taxPrecheckResult.result.totalWhtAmount > 0 ? 'WHT' : 'VAT',
        statutoryLiability: taxPrecheckResult.result.totalTaxLiability,
        currency: input.transaction.currency,
        positionSummary: `Statutory tax liability computed deterministically across ${taxPrecheckResult.applicableRules.length} rule(s).`,
      },
      calculation: {
        evaluationId: taxPrecheckResult.evaluationId,
        taxableBase: input.transaction.grossAmount,
        appliedRate: taxPrecheckResult.calculation.lines[0]?.appliedRate || 0,
        taxAmount: taxPrecheckResult.result.totalTaxLiability,
        formulaTrace: taxPrecheckResult.calculation.lines[0]?.arithmeticTrace || `${input.transaction.grossAmount} ${input.transaction.currency}`,
        engineVersion: taxPrecheckResult.engineVersion,
      },
      transaction: {
        id: transactionId,
        reference: input.transaction.reference,
        grossAmount: input.transaction.grossAmount,
        currency: input.transaction.currency,
        date: now.substring(0, 10),
        description: input.transaction.description,
      },
      invoice: {
        id: `INV-${transactionId}`,
        invoiceNumber: `INV-${input.transaction.reference}`,
        issueDate: now.substring(0, 10),
        trnNumber: input.transaction.customer.taxNumber,
      },
      taxRule: {
        ruleId: primaryRule.ruleId,
        ruleVersion: primaryRule.ruleVersion,
        ruleName: primaryRule.name,
        parameters: {},
      },
      officialSource: {
        citation: primaryRule.legalCitation,
        gazetteUrl: primaryRule.sourceUrl,
        articleNumber: 'Statutory Article',
        promulgationDate: '2026-01-01',
      },
    });

    // 5. Configurable Tax-Sensitive Workflow & Approval (Segment 14)
    const isTaxSensitive = taxPrecheckResult.result.totalTaxLiability > 0 || input.transaction.isCrossBorder;
    const workflowInstance = this.workflowService.createInstance({
      tenantId: input.tenantId,
      entityId: input.entityId,
      transactionId,
      title: `Approval: ${input.transaction.reference} (${input.transaction.grossAmount.toLocaleString()} ${input.transaction.currency})`,
      amount: input.transaction.grossAmount,
      currency: input.transaction.currency,
      isTaxSensitive,
      isCrossBorder: input.transaction.isCrossBorder,
      calculatedTaxExposure: taxPrecheckResult.result.totalTaxLiability,
      submitter: input.submitter,
    });

    // 6. Gather Audit Trail for this vertical slice
    const auditTrail = this.auditLedger.query({
      tenantId: input.tenantId,
      recordId: transactionId,
    });

    const executionTimeMs = Date.now() - startTime;

    return {
      transactionId,
      taxPrecheckResult,
      riskEvaluation,
      evidenceGraph,
      workflowInstance,
      auditTrail,
      executionTimeMs,
      status: 'COMPLETED_SLICE_READY_FOR_APPROVAL',
    };
  }
}
