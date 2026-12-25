import { ConsultantAssignmentDTO } from '../../../types/src';

export class ConsultantAccessManager {
  private readonly assignments = new Map<string, ConsultantAssignmentDTO>();

  registerAssignment(assignment: ConsultantAssignmentDTO): void {
    this.assignments.set(assignment.assignmentId, assignment);
  }

  getAssignmentsForConsultant(consultantUserId: string): ConsultantAssignmentDTO[] {
    return [...(this.assignments ? this.assignments.values() : [])].filter(
      (a) => a.consultantUserId === consultantUserId && a.status === 'ACTIVE'
    );
  }

  /**
   * Evaluates if a consultant is authorized to access a given tenant and entity.
   */
  validateConsultantAccess(
    consultantUserId: string,
    targetTenantId: string,
    targetEntityId?: string
  ): { isAllowed: boolean; reason?: string } {
    const activeAssignments = this.getAssignmentsForConsultant(consultantUserId);
    
    // 1. Check if assigned to the target client tenant
    const tenantAssignment = activeAssignments.find((a) => a.assignedTenantId === targetTenantId);
    if (!tenantAssignment) {
      return {
        isAllowed: false,
        reason: `Ethical Wall Block: Consultant '${consultantUserId}' has no active assignment with tenant '${targetTenantId}'.`,
      };
    }

    // 2. Check time validity
    const now = new Date().toISOString();
    if (now < tenantAssignment.effectiveFrom || now > tenantAssignment.effectiveTo) {
      return {
        isAllowed: false,
        reason: `Assignment Expired: Consultant assignment expired on ${tenantAssignment.effectiveTo}.`,
      };
    }

    // 3. Check specific legal entity restriction
    if (targetEntityId) {
      const isEntityAllowed = tenantAssignment.assignedLegalEntityIds.includes(targetEntityId);
      if (!isEntityAllowed) {
        return {
          isAllowed: false,
          reason: `Ethical Wall Entity Restriction: Consultant is authorized for entities [${tenantAssignment.assignedLegalEntityIds.join(', ')}] but not '${targetEntityId}'.`,
        };
      }
    }

    return { isAllowed: true };
  }
}
