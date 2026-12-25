import {
  TaxRiskItem,
  RiskLifecycleStatus,
  RiskAuditTransition,
  RiskCategory,
  RiskSeverity,
} from '../types';

export class RiskLifecycleService {
  private static instance: RiskLifecycleService;
  private risksStore: Map<string, TaxRiskItem> = new Map();
  private transitionSeq = 0;

  public static getInstance(): RiskLifecycleService {
    if (!RiskLifecycleService.instance) {
      RiskLifecycleService.instance = new RiskLifecycleService();
    }
    return RiskLifecycleService.instance;
  }

  public registerRisk(risk: TaxRiskItem): TaxRiskItem {
    this.risksStore.set(risk.riskId, { ...risk });
    return risk;
  }

  public getRisk(riskId: string): TaxRiskItem {
    const risk = this.risksStore.get(riskId);
    if (!risk) {
      throw new Error(`Tax Risk with ID '${riskId}' not found.`);
    }
    return risk;
  }

  /**
   * Transitions a risk through its authoritative lifecycle:
   * OPEN -> ASSIGNED -> UNDER_REVIEW -> MITIGATED -> RESOLVED -> CLOSED
   */
  public transitionStatus(
    riskId: string,
    targetStatus: RiskLifecycleStatus,
    actor: { id: string; role: string; name?: string },
    options?: {
      ownerId?: string;
      ownerName?: string;
      ownerRole?: string;
      resolutionNotes?: string;
      remediationEvidenceId?: string;
      tenantId?: string;
    }
  ): TaxRiskItem {
    const risk = this.getRisk(riskId);
    if (options?.tenantId && risk.tenantId !== options.tenantId) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: `Tax Risk with ID '${riskId}' not found.` };
    }
    const fromStatus = risk.status;
    const now = new Date().toISOString();

    // Validate Valid State Transitions
    const allowedTransitions: Record<RiskLifecycleStatus, RiskLifecycleStatus[]> = {
      OPEN: ['ASSIGNED', 'UNDER_REVIEW', 'MITIGATED'],
      ASSIGNED: ['UNDER_REVIEW', 'MITIGATED', 'OPEN'],
      UNDER_REVIEW: ['MITIGATED', 'RESOLVED', 'ASSIGNED'],
      MITIGATED: ['RESOLVED', 'UNDER_REVIEW', 'CLOSED'],
      RESOLVED: ['CLOSED', 'UNDER_REVIEW'],
      CLOSED: ['OPEN'], // Re-open on recurrence
    };

    if (!allowedTransitions[fromStatus]?.includes(targetStatus)) {
      throw new Error(`Illegal risk transition from '${fromStatus}' to '${targetStatus}'.`);
    }

    // Business Rules for Transitions
    if (targetStatus === 'ASSIGNED') {
      if (!options?.ownerId && !risk.ownerId) {
        throw new Error('Cannot assign risk without specifying ownerId.');
      }
      if (options?.ownerId) risk.ownerId = options.ownerId;
      if (options?.ownerName) risk.ownerName = options.ownerName;
      if (options?.ownerRole) risk.ownerRole = options.ownerRole;
    }

    if (targetStatus === 'MITIGATED' || targetStatus === 'RESOLVED') {
      if (!options?.resolutionNotes && !risk.resolutionNotes) {
        throw new Error(`Cannot transition risk to '${targetStatus}' without remediation / resolution notes.`);
      }
      if (options?.resolutionNotes) risk.resolutionNotes = options.resolutionNotes;
    }

    const transition: RiskAuditTransition = {
      transitionId: `trans-${Date.now()}-${++this.transitionSeq}`,
      fromStatus,
      toStatus: targetStatus,
      actorId: actor.id,
      actorRole: actor.role,
      timestamp: now,
      note: options?.resolutionNotes,
      remediationEvidenceId: options?.remediationEvidenceId,
    };

    risk.status = targetStatus;
    risk.history.push(transition);
    risk.updatedAt = now;

    this.risksStore.set(riskId, risk);
    return risk;
  }

  public listRisks(filters?: {
    tenantId?: string;
    entityId?: string;
    jurisdiction?: string;
    category?: RiskCategory;
    severity?: RiskSeverity;
    status?: RiskLifecycleStatus;
  }): TaxRiskItem[] {
    let all = Array.from(this.risksStore.values());

    if (filters?.tenantId) {
      all = all.filter((r) => r.tenantId === filters.tenantId);
    }
    if (filters?.entityId) {
      all = all.filter((r) => r.entityId === filters.entityId);
    }
    if (filters?.jurisdiction && filters.jurisdiction !== 'ALL') {
      all = all.filter((r) => r.jurisdiction === filters.jurisdiction);
    }
    if (filters?.category) {
      all = all.filter((r) => r.category === filters.category);
    }
    if (filters?.severity) {
      all = all.filter((r) => r.impact === filters.severity);
    }
    if (filters?.status) {
      all = all.filter((r) => r.status === filters.status);
    }

    return all;
  }
}
