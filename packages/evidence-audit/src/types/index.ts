/**
 * @gcc-tax/evidence-audit
 * Segment 13: Evidence Graph & Immutable Audit Foundation
 */

export type EvidenceSourceType =
  | 'COMMERCIAL_INVOICE'
  | 'CONTRACT'
  | 'TAX_RESIDENCE_CERTIFICATE'
  | 'PAYMENT_VOUCHER'
  | 'CUSTOMS_DECLARATION'
  | 'TP_LOCAL_FILE'
  | 'TAX_CARD'
  | 'STATUTORY_LAW_GAZETTE'
  | 'TAX_CLEARANCE_CERTIFICATE'
  | 'CALCULATION_SHEET'
  | 'BANK_SWIFT_CONFIRMATION';

export type EvidenceVerificationStatus =
  | 'UNVERIFIED'
  | 'PENDING_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED';

export interface EvidenceItem {
  evidenceId: string;
  tenantId: string;
  entityId: string;
  sourceType: EvidenceSourceType;
  sourceReference: string; // e.g. "INV-2026-QA-881", "CTR-DOH-2026-09"
  documentReference: string; // File ID / storage path
  pageSection?: string; // e.g. "Page 4, Section 3.2 - Tax Indemnity"
  sha256Hash: string;
  verificationStatus: EvidenceVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------
// Evidence Graph (8-Level Hierarchical Chain)
// Tax Position -> Calculation -> Transaction -> Invoice -> Contract -> Payment -> Tax Rule -> Official Source
// ----------------------------------------------------
export interface EvidenceGraphNode {
  nodeId: string;
  nodeType:
    | 'TAX_POSITION'
    | 'CALCULATION'
    | 'TRANSACTION'
    | 'INVOICE'
    | 'CONTRACT'
    | 'PAYMENT'
    | 'TAX_RULE'
    | 'OFFICIAL_SOURCE';
  label: string;
  referenceId: string;
  jurisdiction: string;
  data: Record<string, any>;
  evidenceItems: EvidenceItem[];
  parentNodes: string[]; // Node IDs pointing up
  childNodes: string[]; // Node IDs pointing down
  nodeHash: string; // Cryptographic SHA-256 integrity hash
  timestamp: string;
}

export interface EvidenceTraceGraph {
  graphId: string;
  tenantId?: string;
  rootTaxPositionId: string;
  transactionId: string;
  generatedAt: string;
  merkleRootHash: string;
  isIntegrityVerified: boolean;
  nodes: Record<string, EvidenceGraphNode>;
  lineage: {
    taxPosition: EvidenceGraphNode;
    calculation: EvidenceGraphNode;
    transaction: EvidenceGraphNode;
    invoice?: EvidenceGraphNode;
    contract?: EvidenceGraphNode;
    payment?: EvidenceGraphNode;
    taxRule: EvidenceGraphNode;
    officialSource: EvidenceGraphNode;
  };
}

// ----------------------------------------------------
// Immutable Tamper-Evident Audit Record
// ----------------------------------------------------
export type AuditActionType =
  | 'CREATE'
  | 'UPDATE'
  | 'PRECHECK'
  | 'CALCULATE'
  | 'APPROVE'
  | 'REJECT'
  | 'REQUEST_REVIEW'
  | 'REQUEST_DOCUMENTS'
  | 'COMMENT'
  | 'REASSIGN'
  | 'ESCALATE'
  | 'OVERRIDE'
  | 'TRANSITION'
  | 'VERIFY_EVIDENCE';

export interface AuditUserActor {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface AuditRecordTarget {
  recordType: 'TRANSACTION' | 'TAX_POSITION' | 'WORKFLOW_STEP' | 'EVIDENCE' | 'RULE' | 'RISK' | 'COMPANY' | 'LEGAL_ENTITY';
  recordId: string;
  tenantId: string;
  jurisdiction?: string;
}

export interface ImmutableAuditEntry {
  auditId: string;
  entryIndex: number; // Monotonically increasing sequence number
  tenantId: string;
  user: AuditUserActor;
  timestamp: string; // ISO UTC
  action: AuditActionType;
  record: AuditRecordTarget;
  previousValue: Record<string, any> | null;
  newValue: Record<string, any> | null;
  deltaDiff?: Record<string, { before: any; after: any }>;
  reason: string;
  approvalInstanceId?: string;
  workflowStepId?: string;
  ipAddress: string;
  userAgent: string;
  previousEntryHash: string; // Cryptographic hash chaining
  entryHash: string; // SHA-256 hash of this entry's immutable payload + previousEntryHash
}
