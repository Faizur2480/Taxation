import {
  ApprovalRequest,
  ApprovalStep,
  ApprovalAction,
  ApprovalDelegation,
  ApprovalStatus,
  AppRole,
  CryptoUtils,
} from '../../../types/src';
import { DatabaseEngine, DbApprovalRequest, DbApprovalStep } from '../../../database/src/engine/DatabaseEngine';

export class WorkflowService {
  private readonly db: DatabaseEngine;

  constructor(db?: DatabaseEngine) {
    this.db = db || DatabaseEngine.getInstance();
  }

  /**
   * Creates a multi-level approval request with role & threshold-based step generation.
   */
  public createApprovalRequest(params: {
    tenantId: string;
    targetType: 'TRANSACTION' | 'TAX_POSITION' | 'ENTITY_REGISTRATION';
    targetId: string;
    submitterId: string;
    submitterRole: AppRole;
    amountUSD?: number;
    notes?: string;
  }): { request: ApprovalRequest; steps: ApprovalStep[] } {
    const requestId = `appr-${CryptoUtils.randomUUID()}`;
    const now = new Date().toISOString();

    const steps: DbApprovalStep[] = [];

    // Step 1: Always requires TAX_MANAGER or TAX_DIRECTOR review
    steps.push({
      id: `${requestId}-step-1`,
      approvalRequestId: requestId,
      stepOrder: 1,
      requiredRole: 'TAX_MANAGER',
      status: 'PENDING',
    });

    // Step 2: High value transactions (> $50,000 USD) require CFO approval
    if (params.amountUSD && params.amountUSD >= 50000) {
      steps.push({
        id: `${requestId}-step-2`,
        approvalRequestId: requestId,
        stepOrder: 2,
        requiredRole: 'CFO',
        status: 'PENDING',
      });
    }

    const dbRequest: DbApprovalRequest = {
      id: requestId,
      tenantId: params.tenantId,
      targetType: params.targetType,
      targetId: params.targetId,
      status: 'PENDING_REVIEW',
      workflowStage: steps[0].requiredRole + '_REVIEW',
      submitterId: params.submitterId,
      submitterRole: params.submitterRole,
      currentStepOrder: 1,
      totalSteps: steps.length,
      thresholdAmount: params.amountUSD,
      currency: 'USD',
      notes: params.notes,
      createdAt: now,
      updatedAt: now,
    };

    this.db.approvalRequests.set(requestId, dbRequest);
    this.db.approvalSteps.set(requestId, steps);

    // Update target transaction status if target is a transaction
    if (params.targetType === 'TRANSACTION') {
      const tx = this.db.transactions.get(params.targetId);
      if (tx) {
        tx.status = 'PENDING_REVIEW';
        tx.updatedAt = now;
      }
    }

    this.db.logAudit({
      tenantId: params.tenantId,
      recordType: 'APPROVAL_REQUEST',
      recordId: requestId,
      action: 'CREATE',
      userId: params.submitterId,
      userRole: params.submitterRole,
      changes: { status: { before: null, after: 'PENDING_REVIEW' } },
    });

    return {
      request: this.mapDbRequestToModel(dbRequest),
      steps: steps.map((s) => ({ ...s })),
    };
  }

  /**
   * Processes an approval action (APPROVE, REJECT, REQUEST_REVISION) with strict separation of duties and security checks.
   */
  public processAction(params: {
    tenantId: string;
    approvalRequestId: string;
    action: 'APPROVE' | 'REJECT' | 'REQUEST_REVISION';
    actorId: string;
    actorRole: AppRole;
    comment?: string;
  }): { request: ApprovalRequest; steps: ApprovalStep[] } {
    const request = this.db.approvalRequests.get(params.approvalRequestId);
    if (!request || request.tenantId !== params.tenantId) {
      throw new Error(`Approval request '${params.approvalRequestId}' not found or access denied`);
    }

    if (request.status === 'APPROVED' || request.status === 'FINALIZED' || request.status === 'REJECTED') {
      throw new Error(`Cannot perform action: Approval request is already in finalized state '${request.status}'`);
    }

    // Separation of Duties Invariant: Submitter cannot approve their own request!
    if (request.submitterId === params.actorId && params.action === 'APPROVE') {
      throw new Error('Separation of Duties Violation: You cannot approve a request that you submitted');
    }

    const steps = this.db.approvalSteps.get(params.approvalRequestId) || [];
    const currentStep = steps.find((s) => s.stepOrder === request.currentStepOrder);

    if (!currentStep) {
      throw new Error('No active pending step found for this approval request');
    }

    // Role Verification: Actor must have the required role or SUPER_ADMIN / CFO
    const isAuthorizedRole =
      params.actorRole === currentStep.requiredRole ||
      params.actorRole === 'SUPER_ADMIN' ||
      (currentStep.requiredRole === 'TAX_MANAGER' && params.actorRole === 'TAX_DIRECTOR');

    if (!isAuthorizedRole) {
      throw new Error(`Unauthorized: Step requires role '${currentStep.requiredRole}', but actor is '${params.actorRole}'`);
    }

    const now = new Date().toISOString();

    if (params.action === 'APPROVE') {
      currentStep.status = 'APPROVED';
      currentStep.actionTakenBy = params.actorId;
      currentStep.actionTakenRole = params.actorRole;
      currentStep.comment = params.comment;
      currentStep.actedAt = now;

      if (request.currentStepOrder < request.totalSteps) {
        // Advance to next step
        request.currentStepOrder += 1;
        const nextStep = steps.find((s) => s.stepOrder === request.currentStepOrder);
        request.workflowStage = nextStep ? nextStep.requiredRole + '_REVIEW' : 'COMPLETED';
        request.status = 'UNDER_REVIEW';
      } else {
        // Final approval reached
        request.status = 'APPROVED';
        request.workflowStage = 'FINALIZED';
        request.finalizedAt = now;

        // Update target transaction status
        if (request.targetType === 'TRANSACTION') {
          const tx = this.db.transactions.get(request.targetId);
          if (tx) {
            tx.status = 'APPROVED';
            tx.updatedAt = now;
          }
        }
      }
    } else if (params.action === 'REJECT') {
      currentStep.status = 'REJECTED';
      currentStep.actionTakenBy = params.actorId;
      currentStep.actionTakenRole = params.actorRole;
      currentStep.comment = params.comment;
      currentStep.actedAt = now;

      request.status = 'REJECTED';
      request.workflowStage = 'REJECTED';
      request.finalizedAt = now;

      if (request.targetType === 'TRANSACTION') {
        const tx = this.db.transactions.get(request.targetId);
        if (tx) {
          tx.status = 'REJECTED';
          tx.updatedAt = now;
        }
      }
    } else if (params.action === 'REQUEST_REVISION') {
      currentStep.status = 'PENDING';
      request.status = 'REVISION_REQUIRED';
      request.workflowStage = 'REVISION_REQUESTED';

      if (request.targetType === 'TRANSACTION') {
        const tx = this.db.transactions.get(request.targetId);
        if (tx) {
          tx.status = 'REVISION_REQUIRED';
          tx.updatedAt = now;
        }
      }
    }

    request.updatedAt = now;

    this.db.logAudit({
      tenantId: params.tenantId,
      recordType: 'APPROVAL_REQUEST',
      recordId: params.approvalRequestId,
      action: params.action === 'APPROVE' ? 'APPROVE' : params.action === 'REJECT' ? 'REJECT' : 'UPDATE',
      userId: params.actorId,
      userRole: params.actorRole,
      metadata: { comment: params.comment, stepOrder: currentStep.stepOrder },
    });

    return {
      request: this.mapDbRequestToModel(request),
      steps: steps.map((s) => ({ ...s })),
    };
  }

  public listApprovalRequests(tenantId: string): ApprovalRequest[] {
    const raw = Array.from(this.db.approvalRequests.values());
    const tenantRequests = this.db.rlsGuard(raw, tenantId);
    return tenantRequests.map((r) => this.mapDbRequestToModel(r));
  }

  public getApprovalDetails(tenantId: string, requestId: string): { request: ApprovalRequest; steps: ApprovalStep[] } | undefined {
    const req = this.db.approvalRequests.get(requestId);
    if (!req || req.tenantId !== tenantId) return undefined;
    const steps = this.db.approvalSteps.get(requestId) || [];
    return {
      request: this.mapDbRequestToModel(req),
      steps: steps.map((s) => ({ ...s })),
    };
  }

  private mapDbRequestToModel(r: DbApprovalRequest): ApprovalRequest {
    return {
      id: r.id,
      tenantId: r.tenantId,
      targetType: r.targetType,
      targetId: r.targetId,
      status: r.status,
      workflowStage: r.workflowStage,
      submitterId: r.submitterId,
      submitterRole: r.submitterRole,
      currentStepOrder: r.currentStepOrder,
      totalSteps: r.totalSteps,
      thresholdAmount: r.thresholdAmount,
      currency: r.currency,
      notes: r.notes,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      finalizedAt: r.finalizedAt,
    };
  }
}
