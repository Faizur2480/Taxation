import { PermissionCode, TenantContext } from '../../../types/src';
import { PERMISSION_CATALOG } from './permissions';

export interface AuthorizationResult {
  isAuthorized: boolean;
  reason?: string;
  enforcedLayer: 'UI' | 'API_GUARD' | 'APPLICATION_SERVICE' | 'DOMAIN_BOUNDARY' | 'DATABASE_RLS';
}

export class AuthorizationGuard {
  /**
   * Evaluates if the current tenant context possesses the required permission.
   * Enforces Auditor Read-Only invariant and permission-based checks.
   */
  static evaluatePermission(
    context: TenantContext,
    requiredPermission: PermissionCode,
    targetEntityId?: string
  ): AuthorizationResult {
    const permDef = PERMISSION_CATALOG[requiredPermission];

    // 1. Auditor Invariant: Auditors are strictly read-only by default
    if (context.userRole === 'AUDITOR' && permDef?.isMutatingAction) {
      return {
        isAuthorized: false,
        reason: `Auditor role is restricted to read-only operations. Mutating action '${requiredPermission}' is prohibited.`,
        enforcedLayer: 'DOMAIN_BOUNDARY',
      };
    }

    // 2. Consultant Ethical Wall Scope Check
    if (context.userRole === 'TAX_CONSULTANT' && targetEntityId) {
      const allowedEntities = context.consultantAllowedEntityIds || [];
      if (!allowedEntities.includes(targetEntityId)) {
        return {
          isAuthorized: false,
          reason: `Ethical Wall Violation: Consultant is not authorized to access legal entity '${targetEntityId}'.`,
          enforcedLayer: 'DOMAIN_BOUNDARY',
        };
      }
    }

    // 3. SuperAdmin Bypass (Global governance rights)
    if (context.userRole === 'SUPER_ADMIN') {
      return {
        isAuthorized: true,
        enforcedLayer: 'APPLICATION_SERVICE',
      };
    }

    // 4. Permission-based verification
    const hasPermission = context.userPermissions.includes(requiredPermission);
    if (!hasPermission) {
      return {
        isAuthorized: false,
        reason: `Access Denied: Missing required permission '${requiredPermission}'. User holds role '${context.userRole}'.`,
        enforcedLayer: 'APPLICATION_SERVICE',
      };
    }

    return {
      isAuthorized: true,
      enforcedLayer: 'APPLICATION_SERVICE',
    };
  }

  /**
   * Throwing assertion for backend application services.
   */
  static assertPermission(
    context: TenantContext,
    requiredPermission: PermissionCode,
    targetEntityId?: string
  ): void {
    const result = this.evaluatePermission(context, requiredPermission, targetEntityId);
    if (!result.isAuthorized) {
      const error: any = new Error(result.reason || 'Forbidden');
      error.statusCode = 403;
      error.code = 'FORBIDDEN_AUTHORIZATION_FAILURE';
      error.details = { requiredPermission, userRole: context.userRole, layer: result.enforcedLayer };
      throw error;
    }
  }

  /**
   * Helper for UI components to check permission rendering.
   */
  static can(context: TenantContext, permission: PermissionCode, targetEntityId?: string): boolean {
    return this.evaluatePermission(context, permission, targetEntityId).isAuthorized;
  }
}
