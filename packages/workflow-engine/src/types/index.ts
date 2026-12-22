/**
 * @gcc-tax/workflow-engine
 * Segment 14: Configurable Workflow, Tax-Sensitive Approvals & Vertical Slice Types
 */

import { AppRole } from '../../../types/src';

export type WorkflowStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVISION_REQUIRED'
  | 'ESCALATED'
  | 'CANCELLED';

export type WorkflowStepStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'SKIPPED'
  | 'REVISION_REQUESTED';

export type WorkflowActionType =
  | 'APPROVE'
  | 'REJECT'
  | 'REQUEST_REVIEW'
  | 'REQUEST_DOCUMENTS'
  | 'COMMENT'
  | 'REASSIGN'
  | 'ESCALATE';

export interface WorkflowStepDefinition {
  stepNumber: number;
  name: string;
  requiredRole: AppRole;
  specificAssigneeId?: string;
  slaHours: number;
  requiresExplicitConfirmation: boolean; // For high-value transactions
  canOverridePriorTaxPosition?: boolean;
}

export interface WorkflowDefinition {
  definitionId: string;
  tenantId: string; // Tenant-aware configuration
  name: string;
  description: string;
  jurisdiction: string; // 'ALL' or specific GCC code
  triggerType: 'TRANSACTION_AMOUNT' | 'TAX_SENSITIVITY' | 'CROSS_BORDER' | 'MANUAL';
  minAmountThreshold: number;
  maxAmountThreshold?: number;
  currency: string;
  requiresTaxManagerReview: boolean;
  requiresCfoSignOff: boolean;
  requiresPartnerApproval: boolean;
  steps: WorkflowStepDefinition[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowStepInstance {
  stepId: string;
  stepNumber: number;
  name: string;
  requiredRole: AppRole;
  assignedUserId?: string;
  assignedUserName?: string;
  status: WorkflowStepStatus;
  slaDueTimestamp: string;
  actionedByUserId?: string;
  actionedByUserName?: string;
  actionedByUserRole?: string;
  actionedAt?: string;
  actionTaken?: WorkflowActionType;
  actionComments?: string;
  explicitConfirmationProvided?: boolean;
  requestedDocumentTypes?: string[];
  reassignedToUserId?: string;
}

export interface WorkflowComment {
  commentId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  message: string;
  timestamp: string;
  stepNumber?: number;
}

export interface WorkflowInstance {
  instanceId: string;
  tenantId: string;
  entityId: string;
  transactionId: string;
  definitionId: string;
  title: string;
  status: WorkflowStatus;
  currentStepNumber: number;
  totalSteps: number;
  isTaxSensitive: boolean;
  isHighValue: boolean;
  transactionAmount: number;
  currency: string;
  calculatedTaxExposure: number;
  steps: WorkflowStepInstance[];
  comments: WorkflowComment[];
  escalationCount: number;
  escalatedAt?: string;
  escalationReason?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  submitterId?: string;
}

export interface VerticalSliceExecutionInput {
  tenantId: string;
  entityId: string;
  jurisdiction: string;
  transaction: {
    reference: string;
    description: string;
    grossAmount: number;
    currency: string;
    transactionType: 'services' | 'sales' | 'purchases' | 'intercompany';
    isCrossBorder: boolean;
    isRelatedParty?: boolean;
    supplier: {
      id: string;
      name: string;
      countryCode: string;
      taxResidencyCountry: string;
      hasValidTRC?: boolean;
      taxNumber?: string;
    };
    customer: {
      id: string;
      name: string;
      countryCode: string;
      taxResidencyCountry: string;
      taxNumber?: string;
    };
    lineItems: Array<{
      lineNumber: number;
      itemCode: string;
      description: string;
      lineAmount: number;
      category: string;
    }>;
  };
  submitter: {
    id: string;
    name: string;
    email: string;
    role: AppRole;
  };
}

export interface VerticalSliceResult {
  transactionId: string;
  taxPrecheckResult: any;
  riskEvaluation: any;
  evidenceGraph: any;
  workflowInstance: WorkflowInstance;
  auditTrail: any[];
  executionTimeMs: number;
  status: 'COMPLETED_SLICE_READY_FOR_APPROVAL' | 'APPROVED_AND_FINALIZED';
}
