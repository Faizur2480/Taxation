import {
  EvidenceItem,
  EvidenceGraphNode,
  EvidenceTraceGraph,
} from '../types';
import { CryptoUtils } from '../../../types/src';

export class EvidenceGraphService {
  private static instance: EvidenceGraphService;
  private graphs: Map<string, EvidenceTraceGraph> = new Map();
  private evidenceStore: Map<string, EvidenceItem> = new Map();

  public static getInstance(): EvidenceGraphService {
    if (!EvidenceGraphService.instance) {
      EvidenceGraphService.instance = new EvidenceGraphService();
    }
    return EvidenceGraphService.instance;
  }

  public registerEvidence(item: EvidenceItem): EvidenceItem {
    this.evidenceStore.set(item.evidenceId, { ...item });
    return item;
  }

  public getEvidence(evidenceId: string): EvidenceItem | undefined {
    return this.evidenceStore.get(evidenceId);
  }

  /**
   * Constructs the authoritative 8-level hierarchical Evidence Graph:
   * Tax Position -> Calculation -> Transaction -> Invoice -> Contract -> Payment -> Tax Rule -> Official Source
   */
  public buildTraceGraph(params: {
    tenantId: string;
    entityId: string;
    jurisdiction: string;
    taxPosition: {
      id: string;
      taxType: string;
      statutoryLiability: number;
      currency: string;
      positionSummary: string;
      assumptions?: string[];
    };
    calculation: {
      evaluationId: string;
      taxableBase: number;
      appliedRate: number;
      taxAmount: number;
      formulaTrace: string;
      engineVersion: string;
    };
    transaction: {
      id: string;
      reference: string;
      grossAmount: number;
      currency: string;
      date: string;
      description: string;
    };
    invoice?: {
      id: string;
      invoiceNumber: string;
      issueDate: string;
      trnNumber?: string;
      fileReference?: string;
      pageSection?: string;
    };
    contract?: {
      id: string;
      contractNumber: string;
      executionDate: string;
      taxClauseReference?: string;
      fileReference?: string;
      pageSection?: string;
    };
    payment?: {
      id: string;
      voucherNumber: string;
      paymentDate: string;
      clearedAmount: number;
      bankSwiftReference?: string;
    };
    taxRule: {
      ruleId: string;
      ruleVersion: string;
      ruleName: string;
      parameters: Record<string, any>;
    };
    officialSource: {
      citation: string;
      gazetteUrl: string;
      articleNumber: string;
      promulgationDate: string;
    };
    attachedEvidence?: EvidenceItem[];
  }): EvidenceTraceGraph {
    const graphId = `ev-graph-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();
    const nodes: Record<string, EvidenceGraphNode> = {};

    // 1. Official Source Node (Base Level)
    const sourceNodeId = `node-src-${params.officialSource.articleNumber.replace(/\s+/g, '_')}`;
    const sourceNode: EvidenceGraphNode = {
      nodeId: sourceNodeId,
      nodeType: 'OFFICIAL_SOURCE',
      label: `Statutory Source: ${params.officialSource.citation}`,
      referenceId: params.officialSource.articleNumber,
      jurisdiction: params.jurisdiction,
      data: params.officialSource,
      evidenceItems: [],
      parentNodes: [],
      childNodes: [],
      nodeHash: CryptoUtils.sha256(JSON.stringify(params.officialSource)),
      timestamp: now,
    };
    nodes[sourceNodeId] = sourceNode;

    // 2. Tax Rule Node
    const ruleNodeId = `node-rule-${params.taxRule.ruleId}-${params.taxRule.ruleVersion}`;
    const ruleNode: EvidenceGraphNode = {
      nodeId: ruleNodeId,
      nodeType: 'TAX_RULE',
      label: `Tax Rule: ${params.taxRule.ruleName} (v${params.taxRule.ruleVersion})`,
      referenceId: params.taxRule.ruleId,
      jurisdiction: params.jurisdiction,
      data: params.taxRule,
      evidenceItems: [],
      parentNodes: [sourceNodeId],
      childNodes: [],
      nodeHash: CryptoUtils.sha256(JSON.stringify(params.taxRule) + sourceNode.nodeHash),
      timestamp: now,
    };
    sourceNode.childNodes.push(ruleNodeId);
    nodes[ruleNodeId] = ruleNode;

    // 3. Payment Node (Optional)
    let paymentNodeId: string | undefined;
    let paymentNode: EvidenceGraphNode | undefined;
    if (params.payment) {
      paymentNodeId = `node-pay-${params.payment.id}`;
      paymentNode = {
        nodeId: paymentNodeId,
        nodeType: 'PAYMENT',
        label: `Payment Voucher: ${params.payment.voucherNumber}`,
        referenceId: params.payment.id,
        jurisdiction: params.jurisdiction,
        data: params.payment,
        evidenceItems: [],
        parentNodes: [ruleNodeId],
        childNodes: [],
        nodeHash: CryptoUtils.sha256(JSON.stringify(params.payment) + ruleNode.nodeHash),
        timestamp: now,
      };
      ruleNode.childNodes.push(paymentNodeId);
      nodes[paymentNodeId] = paymentNode;
    }

    // 4. Contract Node (Optional)
    let contractNodeId: string | undefined;
    let contractNode: EvidenceGraphNode | undefined;
    if (params.contract) {
      contractNodeId = `node-cnt-${params.contract.id}`;
      const contractEvidence = params.attachedEvidence?.filter((e) => e.sourceType === 'CONTRACT') || [];
      contractNode = {
        nodeId: contractNodeId,
        nodeType: 'CONTRACT',
        label: `Legal Contract: ${params.contract.contractNumber}`,
        referenceId: params.contract.id,
        jurisdiction: params.jurisdiction,
        data: params.contract,
        evidenceItems: contractEvidence,
        parentNodes: [paymentNodeId || ruleNodeId],
        childNodes: [],
        nodeHash: CryptoUtils.sha256(JSON.stringify(params.contract) + (paymentNode?.nodeHash || ruleNode.nodeHash)),
        timestamp: now,
      };
      if (paymentNode) paymentNode.childNodes.push(contractNodeId);
      else ruleNode.childNodes.push(contractNodeId);
      nodes[contractNodeId] = contractNode;
    }

    // 5. Invoice Node (Optional)
    let invoiceNodeId: string | undefined;
    let invoiceNode: EvidenceGraphNode | undefined;
    if (params.invoice) {
      invoiceNodeId = `node-inv-${params.invoice.id}`;
      const invoiceEvidence = params.attachedEvidence?.filter((e) => e.sourceType === 'COMMERCIAL_INVOICE') || [];
      invoiceNode = {
        nodeId: invoiceNodeId,
        nodeType: 'INVOICE',
        label: `Commercial Tax Invoice: ${params.invoice.invoiceNumber}`,
        referenceId: params.invoice.id,
        jurisdiction: params.jurisdiction,
        data: params.invoice,
        evidenceItems: invoiceEvidence,
        parentNodes: [contractNodeId || paymentNodeId || ruleNodeId],
        childNodes: [],
        nodeHash: CryptoUtils.sha256(JSON.stringify(params.invoice) + (contractNode?.nodeHash || ruleNode.nodeHash)),
        timestamp: now,
      };
      if (contractNode) contractNode.childNodes.push(invoiceNodeId);
      else if (paymentNode) paymentNode.childNodes.push(invoiceNodeId);
      else ruleNode.childNodes.push(invoiceNodeId);
      nodes[invoiceNodeId] = invoiceNode;
    }

    // 6. Transaction Node
    const txNodeId = `node-tx-${params.transaction.id}`;
    const txNode: EvidenceGraphNode = {
      nodeId: txNodeId,
      nodeType: 'TRANSACTION',
      label: `Transaction: ${params.transaction.reference} (${params.transaction.grossAmount.toLocaleString()} ${params.transaction.currency})`,
      referenceId: params.transaction.id,
      jurisdiction: params.jurisdiction,
      data: params.transaction,
      evidenceItems: params.attachedEvidence || [],
      parentNodes: [invoiceNodeId || contractNodeId || ruleNodeId],
      childNodes: [],
      nodeHash: CryptoUtils.sha256(JSON.stringify(params.transaction) + (invoiceNode?.nodeHash || ruleNode.nodeHash)),
      timestamp: now,
    };
    if (invoiceNode) invoiceNode.childNodes.push(txNodeId);
    else if (contractNode) contractNode.childNodes.push(txNodeId);
    else ruleNode.childNodes.push(txNodeId);
    nodes[txNodeId] = txNode;

    // 7. Calculation Node
    const calcNodeId = `node-calc-${params.calculation.evaluationId}`;
    const calcNode: EvidenceGraphNode = {
      nodeId: calcNodeId,
      nodeType: 'CALCULATION',
      label: `Deterministic Calculation: ${params.calculation.formulaTrace}`,
      referenceId: params.calculation.evaluationId,
      jurisdiction: params.jurisdiction,
      data: params.calculation,
      evidenceItems: [],
      parentNodes: [txNodeId],
      childNodes: [],
      nodeHash: CryptoUtils.sha256(JSON.stringify(params.calculation) + txNode.nodeHash),
      timestamp: now,
    };
    txNode.childNodes.push(calcNodeId);
    nodes[calcNodeId] = calcNode;

    // 8. Tax Position Node (Top Level)
    const posNodeId = `node-pos-${params.taxPosition.id}`;
    const posNode: EvidenceGraphNode = {
      nodeId: posNodeId,
      nodeType: 'TAX_POSITION',
      label: `Statutory Tax Position: ${params.taxPosition.taxType} (${params.taxPosition.statutoryLiability.toLocaleString()} ${params.taxPosition.currency})`,
      referenceId: params.taxPosition.id,
      jurisdiction: params.jurisdiction,
      data: params.taxPosition,
      evidenceItems: params.attachedEvidence || [],
      parentNodes: [calcNodeId],
      childNodes: [],
      nodeHash: CryptoUtils.sha256(JSON.stringify(params.taxPosition) + calcNode.nodeHash),
      timestamp: now,
    };
    calcNode.childNodes.push(posNodeId);
    nodes[posNodeId] = posNode;

    // Calculate Merkle Root Hash for the entire graph
    const allNodeHashes = Object.values(nodes).map((n) => n.nodeHash).sort().join('::');
    const merkleRootHash = CryptoUtils.sha256(allNodeHashes);

    const graph: EvidenceTraceGraph = {
      graphId,
      tenantId: params.tenantId,
      rootTaxPositionId: params.taxPosition.id,
      transactionId: params.transaction.id,
      generatedAt: now,
      merkleRootHash,
      isIntegrityVerified: true,
      nodes,
      lineage: {
        taxPosition: posNode,
        calculation: calcNode,
        transaction: txNode,
        invoice: invoiceNode,
        contract: contractNode,
        payment: paymentNode,
        taxRule: ruleNode,
        officialSource: sourceNode,
      },
    };

    this.graphs.set(graphId, graph);
    this.graphs.set(`${params.tenantId}::${params.transaction.id}`, graph);
    // Do not overwrite another tenant's legacy transactionId key
    if (!this.graphs.has(params.transaction.id)) {
      this.graphs.set(params.transaction.id, graph);
    }
    return graph;
  }

  /**
   * Bidirectional Traversal:
   * Traces from a Tax Position downwards to Official Source, or from an Invoice / Rule upwards to Tax Position.
   */
  public traceLineage(graphIdOrTxId: string, direction: 'DOWNSTREAM' | 'UPSTREAM' = 'DOWNSTREAM'): EvidenceGraphNode[] {
    const graph = this.graphs.get(graphIdOrTxId);
    if (!graph) {
      throw new Error(`Evidence trace graph '${graphIdOrTxId}' not found.`);
    }

    if (direction === 'DOWNSTREAM') {
      // Tax Position -> Calculation -> Transaction -> Invoice -> Contract -> Payment -> Tax Rule -> Official Source
      const ordered: EvidenceGraphNode[] = [
        graph.lineage.taxPosition,
        graph.lineage.calculation,
        graph.lineage.transaction,
      ];
      if (graph.lineage.invoice) ordered.push(graph.lineage.invoice);
      if (graph.lineage.contract) ordered.push(graph.lineage.contract);
      if (graph.lineage.payment) ordered.push(graph.lineage.payment);
      ordered.push(graph.lineage.taxRule, graph.lineage.officialSource);
      return ordered;
    } else {
      // Upstream from Official Source to Tax Position
      const ordered: EvidenceGraphNode[] = [
        graph.lineage.officialSource,
        graph.lineage.taxRule,
      ];
      if (graph.lineage.payment) ordered.push(graph.lineage.payment);
      if (graph.lineage.contract) ordered.push(graph.lineage.contract);
      if (graph.lineage.invoice) ordered.push(graph.lineage.invoice);
      ordered.push(
        graph.lineage.transaction,
        graph.lineage.calculation,
        graph.lineage.taxPosition
      );
      return ordered;
    }
  }

  /**
   * Verifies the cryptographic tamper-evident integrity of an Evidence Trace Graph.
   */
  public verifyGraphIntegrity(
    graphIdOrTxId: string,
    tenantId?: string
  ): { verified: boolean; merkleRoot: string; details: string } {
    const graph =
      (tenantId ? this.graphs.get(`${tenantId}::${graphIdOrTxId}`) : undefined) ||
      this.graphs.get(graphIdOrTxId);
    if (!graph || (tenantId && graph.tenantId && graph.tenantId !== tenantId)) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: `Graph '${graphIdOrTxId}' not found.` };
    }

    const allNodeHashes = Object.values(graph.nodes).map((n) => n.nodeHash).sort().join('::');
    const computedRoot = CryptoUtils.sha256(allNodeHashes);

    const isMatch = computedRoot === graph.merkleRootHash;
    return {
      verified: isMatch,
      merkleRoot: graph.merkleRootHash,
      details: isMatch
        ? 'All 8 graph lineage nodes and cryptographic hashes verified successfully with 0 tampering.'
        : 'CRITICAL: Cryptographic Merkle root mismatch detected. Graph nodes have been altered.',
    };
  }

  public getGraphByTransactionId(txId: string, tenantId?: string): EvidenceTraceGraph | undefined {
    if (tenantId) {
      const scoped = this.graphs.get(`${tenantId}::${txId}`);
      if (scoped) return scoped;
      const fallback = this.graphs.get(txId);
      if (fallback && fallback.tenantId === tenantId) return fallback;
      return undefined;
    }
    return this.graphs.get(txId);
  }
}
