import {
  WorkflowDefinition,
  WorkflowInstance,
  WorkflowStepInstance,
  WorkflowActionType,
  WorkflowComment,
  WorkflowStatus,
} from '../types';
import { AppRole } from '../../../types/src';
import { ImmutableAuditLedger } from '../../../evidence-audit/src/audit/ImmutableAuditLedger';

export class WorkflowEngineService {
  private static instance: WorkflowEngineService;
  private definitions: Map<string, WorkflowDefinition> = new Map();
  private instances: Map<string, WorkflowInstance> = new Map();
  private readonly auditLedger: ImmutableAuditLedger;

  constructor(auditLedger?: ImmutableAuditLedger) {
    this.auditLedger = auditLedger || ImmutableAuditLedger.getInstance();
    this.seedDefaultDefinitions();
  }

  public static getInstance(): WorkflowEngineService {
    if (!WorkflowEngineService.instance) {
      WorkflowEngineService.instance = new WorkflowEngineService();
    }
    return WorkflowEngineService.instance;
  }

  private seedDefaultDefinitions(): void {
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const now = new Date().toISOString();

    // 1. Standard Operational Workflow (< $50,000)
    this.definitions.set('WF-DEF-STANDARD', {
      definitionId: 'WF-DEF-STANDARD',
      tenantId,
      name: 'Standard Operational Expense Workflow',
      description: 'Single-tier approval by Finance / Tax Manager for routine operations under $50,000',
      jurisdiction: 'ALL',
      triggerType: 'TRANSACTION_AMOUNT',
      minAmountThreshold: 0,
      maxAmountThreshold: 50000,
      currency: 'USD',
      requiresTaxManagerReview: false,
      requiresCfoSignOff: false,
      requiresPartnerApproval: false,
      steps: [
        {
          stepNumber: 1,
          name: 'Accounting & Tax Validation',
          requiredRole: 'TAX_MANAGER',
          slaHours: 24,
          requiresExplicitConfirmation: false,
        },
      ],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    // 2. Tax-Sensitive High-Value Workflow ($50,000 - $250,000)
    // Transaction -> Tax Review Required -> Tax Manager -> CFO -> Approved
    this.definitions.set('WF-DEF-HIGH-VALUE', {
      definitionId: 'WF-DEF-HIGH-VALUE',
      tenantId,
      name: 'Tax-Sensitive High-Value Tier (Tax Manager + CFO)',
      description: 'Two-tier mandatory tax review and executive sign-off for cross-border and transactions > $50,000',
      jurisdiction: 'ALL',
      triggerType: 'TAX_SENSITIVITY',
      minAmountThreshold: 50000,
      maxAmountThreshold: 250000,
      currency: 'USD',
      requiresTaxManagerReview: true,
      requiresCfoSignOff: true,
      requiresPartnerApproval: false,
      steps: [
        {
          stepNumber: 1,
          name: 'Statutory Tax Technical Review (Form 11 / WHT / VAT)',
          requiredRole: 'TAX_MANAGER',
          slaHours: 24,
          requiresExplicitConfirmation: false,
          canOverridePriorTaxPosition: true,
        },
        {
          stepNumber: 2,
          name: 'Executive Financial Sign-Off & Treasury Clearance',
          requiredRole: 'CFO',
          slaHours: 48,
          requiresExplicitConfirmation: true, // High-value explicit confirmation required
        },
      ],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    // 3. Critical Enterprise & Transfer Pricing Tier (> $250,000)
    // Tax Manager -> CFO -> Lead Tax Director / Partner
    this.definitions.set('WF-DEF-CRITICAL', {
      definitionId: 'WF-DEF-CRITICAL',
      tenantId,
      name: 'Critical Enterprise & Transfer Pricing Review Tier',
      description: 'Three-tier mandatory sign-off for high-value intragroup & cross-border transactions exceeding $250,000',
      jurisdiction: 'ALL',
      triggerType: 'TRANSACTION_AMOUNT',
      minAmountThreshold: 250000,
      currency: 'USD',
      requiresTaxManagerReview: true,
      requiresCfoSignOff: true,
      requiresPartnerApproval: true,
      steps: [
        {
          stepNumber: 1,
          name: 'Transfer Pricing & Tax Provision Technical Review',
          requiredRole: 'TAX_MANAGER',
          slaHours: 24,
          requiresExplicitConfirmation: false,
        },
        {
          stepNumber: 2,
          name: 'Executive CFO Financial Authorization',
          requiredRole: 'CFO',
          slaHours: 24,
          requiresExplicitConfirmation: true,
        },
        {
          stepNumber: 3,
          name: 'Lead Tax Partner Statutory Attestation',
          requiredRole: 'TAX_DIRECTOR',
          slaHours: 48,
          requiresExplicitConfirmation: true,
        },
      ],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Evaluates transaction amount and tax sensitivity to select the best matching workflow definition.
   */
  public selectDefinition(
    tenantId: string,
    amount: number,
    currency: string,
    isTaxSensitive: boolean,
    isCrossBorder: boolean
  ): WorkflowDefinition {
    // Check if amount > 250k
    if (amount > 250000) {
      return this.definitions.get('WF-DEF-CRITICAL')!;
    }
    // Check if amount > 50k or is tax-sensitive cross-border
    if (amount >= 50000 || isTaxSensitive || isCrossBorder) {
      return this.definitions.get('WF-DEF-HIGH-VALUE')!;
    }
    return this.definitions.get('WF-DEF-STANDARD')!;
  }

  /**
   * Instantiates a new workflow instance for a transaction and logs immutable audit record.
   */
  public createInstance(params: {
    tenantId: string;
    entityId: string;
    transactionId: string;
    title: string;
    amount: number;
    currency: string;
    isTaxSensitive: boolean;
    isCrossBorder: boolean;
    calculatedTaxExposure: number;
    submitter: { id: string; name: string; email: string; role: AppRole };
    customDefinitionId?: string;
  }): WorkflowInstance {
    const definition = params.customDefinitionId
      ? this.definitions.get(params.customDefinitionId)!
      : this.selectDefinition(params.tenantId, params.amount, params.currency, params.isTaxSensitive, params.isCrossBorder);

    const instanceId = `wf-inst-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const isHighValue = params.amount >= 50000;

    const steps: WorkflowStepInstance[] = definition.steps.map((s) => {
      const slaDate = new Date();
      slaDate.setHours(slaDate.getHours() + s.slaHours);

      return {
        stepId: `step-${instanceId}-${s.stepNumber}`,
        stepNumber: s.stepNumber,
        name: s.name,
        requiredRole: s.requiredRole,
        assignedUserId: s.specificAssigneeId,
        status: s.stepNumber === 1 ? 'UNDER_REVIEW' : 'PENDING',
        slaDueTimestamp: slaDate.toISOString(),
      };
    });

    const instance: WorkflowInstance = {
      instanceId,
      tenantId: params.tenantId,
      entityId: params.entityId,
      transactionId: params.transactionId,
      definitionId: definition.definitionId,
      title: params.title,
      status: 'IN_PROGRESS',
      currentStepNumber: 1,
      totalSteps: steps.length,
      isTaxSensitive: params.isTaxSensitive,
      isHighValue,
      transactionAmount: params.amount,
      currency: params.currency,
      calculatedTaxExposure: params.calculatedTaxExposure,
      steps,
      comments: [],
      escalationCount: 0,
      createdAt: now,
      updatedAt: now,
      submitterId: params.submitter.id,
    };

    this.instances.set(instanceId, instance);
    this.instances.set(`${params.tenantId}::${params.transactionId}`, instance);
    // Preserve backward-compatible txId key only if unset for this txId
    if (!this.instances.has(params.transactionId)) {
      this.instances.set(params.transactionId, instance);
    }

    // Record Immutable Audit Event
    this.auditLedger.record({
      tenantId: params.tenantId,
      user: params.submitter,
      action: 'CREATE',
      record: { recordType: 'WORKFLOW_STEP', recordId: instanceId, tenantId: params.tenantId },
      previousValue: null,
      newValue: {
        instanceId,
        definitionId: definition.definitionId,
        totalSteps: steps.length,
        status: 'IN_PROGRESS',
      },
      reason: `Initiated ${definition.name} for transaction ${params.transactionId} (${params.amount.toLocaleString()} ${params.currency}).`,
      approvalInstanceId: instanceId,
      workflowStepId: steps[0].stepId,
    });

    return instance;
  }

  /**
   * Action Handler: APPROVE, REJECT, REQUEST_REVIEW, REQUEST_DOCUMENTS, COMMENT, REASSIGN, ESCALATE
   */
  public executeAction(params: {
    instanceId: string;
    stepNumber: number;
    action: WorkflowActionType;
    actor: { id: string; name: string; email: string; role: AppRole };
    comments: string;
    explicitConfirmation?: boolean; // Required for high-value sign-offs
    requestedDocumentTypes?: string[];
    reassignToUserId?: string;
    tenantId?: string;
  }): WorkflowInstance {
    const instance = this.instances.get(params.instanceId);
    if (!instance || (params.tenantId && instance.tenantId !== params.tenantId)) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: `Workflow instance '${params.instanceId}' not found.` };
    }

    if (instance.status === 'APPROVED' || instance.status === 'REJECTED') {
      throw { statusCode: 400, code: 'INVALID_STATE', message: `Cannot perform action on finalized workflow in status '${instance.status}'.` };
    }

    const currentStep = instance.steps.find((s) => s.stepNumber === params.stepNumber);
    if (!currentStep) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: `Step number ${params.stepNumber} not found in instance.` };
    }

    // Role Security: Submitter cannot self-approve (Separation of Duties)
    if (params.action === 'APPROVE' && instance.submitterId && instance.submitterId === params.actor.id) {
      throw {
        statusCode: 403,
        code: 'SOD_VIOLATION',
        message: 'Separation of Duties violation: workflow submitter cannot approve their own workflow.',
      };
    }

    // Explicit Confirmation & Required Role check for step actions
    const def = this.definitions.get(instance.definitionId);
    const stepDef = def?.steps.find((s) => s.stepNumber === params.stepNumber);
    if (
      (params.action === 'APPROVE' || params.action === 'REJECT') &&
      stepDef?.requiredRole &&
      params.actor.role !== stepDef.requiredRole &&
      params.actor.role !== 'SUPER_ADMIN'
    ) {
      throw {
        statusCode: 403,
        code: 'FORBIDDEN_ROLE',
        message: `Role '${params.actor.role}' is not authorized to ${params.action} step ${params.stepNumber} (requires '${stepDef.requiredRole}').`,
      };
    }
    if (stepDef?.requiresExplicitConfirmation && !params.explicitConfirmation && params.action === 'APPROVE') {
      throw {
        statusCode: 400,
        code: 'HIGH_VALUE_CONFIRMATION_REQUIRED',
        message: 'HIGH_VALUE_CONFIRMATION_REQUIRED: High-value approval step requires explicit authorization confirmation.',
      };
    }

    const now = new Date().toISOString();
    const previousState = { ...instance };

    currentStep.actionedByUserId = params.actor.id;
    currentStep.actionedByUserName = params.actor.name;
    currentStep.actionedByUserRole = params.actor.role;
    currentStep.actionedAt = now;
    currentStep.actionTaken = params.action;
    currentStep.actionComments = params.comments;
    currentStep.explicitConfirmationProvided = params.explicitConfirmation;

    switch (params.action) {
      case 'APPROVE': {
        currentStep.status = 'APPROVED';
        if (instance.currentStepNumber < instance.totalSteps) {
          // Advance to next step
          instance.currentStepNumber += 1;
          const nextStep = instance.steps.find((s) => s.stepNumber === instance.currentStepNumber);
          if (nextStep) nextStep.status = 'UNDER_REVIEW';
          instance.status = 'IN_PROGRESS';
        } else {
          // Final step approved -> Workflow is fully APPROVED
          instance.status = 'APPROVED';
          instance.completedAt = now;
        }
        break;
      }

      case 'REJECT': {
        currentStep.status = 'REJECTED';
        instance.status = 'REJECTED';
        instance.completedAt = now;
        break;
      }

      case 'REQUEST_REVIEW': {
        currentStep.status = 'REVISION_REQUESTED';
        instance.status = 'REVISION_REQUIRED';
        break;
      }

      case 'REQUEST_DOCUMENTS': {
        currentStep.status = 'REVISION_REQUESTED';
        currentStep.requestedDocumentTypes = params.requestedDocumentTypes || ['TAX_RESIDENCE_CERTIFICATE', 'COMMERCIAL_INVOICE'];
        instance.status = 'REVISION_REQUIRED';
        break;
      }

      case 'COMMENT': {
        // Add comment without altering current step status
        break;
      }

      case 'REASSIGN': {
        if (!params.reassignToUserId) {
          throw new Error('Reassign action requires target reassignToUserId.');
        }
        currentStep.reassignedToUserId = params.reassignToUserId;
        currentStep.assignedUserId = params.reassignToUserId;
        break;
      }

      case 'ESCALATE': {
        instance.status = 'ESCALATED';
        instance.escalationCount += 1;
        instance.escalatedAt = now;
        instance.escalationReason = params.comments;
        break;
      }
    }

    if (params.comments) {
      const comment: WorkflowComment = {
        commentId: `cmt-${Date.now()}`,
        authorId: params.actor.id,
        authorName: params.actor.name,
        authorRole: params.actor.role,
        message: params.comments,
        timestamp: now,
        stepNumber: params.stepNumber,
      };
      instance.comments.push(comment);
    }

    instance.updatedAt = now;
    this.instances.set(instance.instanceId, instance);
    this.instances.set(`${instance.tenantId}::${instance.transactionId}`, instance);

    // Record Immutable Audit Event for the Workflow Action
    this.auditLedger.record({
      tenantId: instance.tenantId,
      user: params.actor,
      action: params.action === 'APPROVE' ? 'APPROVE' : params.action === 'REJECT' ? 'REJECT' : 'TRANSITION',
      record: { recordType: 'WORKFLOW_STEP', recordId: currentStep.stepId, tenantId: instance.tenantId },
      previousValue: { status: previousState.status, currentStep: previousState.currentStepNumber },
      newValue: { status: instance.status, currentStep: instance.currentStepNumber, stepStatus: currentStep.status },
      reason: params.comments || `Workflow step ${params.stepNumber} action ${params.action} executed.`,
      approvalInstanceId: instance.instanceId,
      workflowStepId: currentStep.stepId,
    });

    return instance;
  }

  public getInstance(instanceIdOrTxId: string): WorkflowInstance | undefined {
    return this.instances.get(instanceIdOrTxId);
  }

  public listInstances(tenantId?: string): WorkflowInstance[] {
    const unique = new Map<string, WorkflowInstance>();
    for (const inst of this.instances.values()) {
      if (!tenantId || inst.tenantId === tenantId) {
        unique.set(inst.instanceId, inst);
      }
    }
    return Array.from(unique.values());
  }
}
