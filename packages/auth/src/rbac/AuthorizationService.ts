import {
  AppRole,
  PermissionCode,
  ScopeType,
  WorkspaceContext,
  WorkspaceCurrencyInfo,
  AuthorizationDecision,
  AuthorizationContext,
  UserRoleAssignmentDTO,
  CryptoUtils,
} from '../../../types/src';
import { DatabaseEngine, DbUserRoleAssignment } from '../../../database/src/engine/DatabaseEngine';
import { GCC_CURRENCIES_META } from '../../../transaction-engine/src/services/FinancialFormatter';

export class AuthorizationService {
  private static instance: AuthorizationService;
  private readonly db: DatabaseEngine;

  constructor(db?: DatabaseEngine) {
    this.db = db || DatabaseEngine.getInstance();
  }

  public static getInstance(): AuthorizationService {
    if (!AuthorizationService.instance) {
      AuthorizationService.instance = new AuthorizationService();
    }
    return AuthorizationService.instance;
  }

  /**
   * Normalizes jurisdiction codes between 2-letter ('AE') and 3-letter ('UAE').
   */
  public normalizeJurisdictionCode(code?: string): string {
    if (!code) return 'ALL';
    const c = code.toUpperCase().trim();
    if (c === 'ALL' || c === 'ALL_GCC') return 'ALL';
    if (c === 'AE' || c === 'UAE') return 'UAE';
    if (c === 'QA' || c === 'QAT') return 'QAT';
    if (c === 'SA' || c === 'SAU') return 'SAU';
    if (c === 'BH' || c === 'BHR') return 'BHR';
    if (c === 'OM' || c === 'OMN') return 'OMN';
    if (c === 'KW' || c === 'KWT') return 'KWT';
    return c;
  }

  /**
   * Central Authoritative Decision Point:
   * User -> Tenant -> Role Assignment -> Jurisdiction -> Entity Scope -> Permission
   */
  public authorize(ctx: AuthorizationContext): AuthorizationDecision {
    const { userId, tenantId, requestedJurisdictionId, permission, resourceType, resourceId, legalEntityId, companyId } = ctx;

    // 1. Verify User exists and is active (fail closed — never auto-enroll unknown users!)
    const user = this.db.users.get(userId);
    if (!user || !user.isActive) {
      return {
        allowed: false,
        reason: 'UNAUTHENTICATED: User account does not exist or is inactive',
      };
    }

    // 2. Verify Tenant exists and is active
    const tenant = this.db.tenants.get(tenantId);
    if (!tenant || tenant.status !== 'ACTIVE') {
      return {
        allowed: false,
        reason: 'FORBIDDEN: Tenant does not exist or is suspended',
      };
    }

    // 3. Verify Tenant Membership
    const membership = Array.from(this.db.memberships.values()).find(
      (m) => m.userId === userId && m.tenantId === tenantId && m.isActive
    );
    if (!membership) {
      return {
        allowed: false,
        reason: 'TENANT_ACCESS_DENIED: User has no active membership in requested tenant',
      };
    }

    const now = new Date().toISOString();

    // 4. Check if User is SUPER_ADMIN
    const allAssignments = Array.from(this.db.userRoleAssignments.values()).filter(
      (a) => a.userId === userId && a.tenantId === tenantId
    );
    const superAdminAssignment = allAssignments.find(
      (a) => a.role === 'SUPER_ADMIN' && a.status === 'ACTIVE' && a.startsAt <= now && (!a.expiresAt || a.expiresAt >= now)
    );

    const normRequestedJurisdiction = this.normalizeJurisdictionCode(requestedJurisdictionId);

    if (superAdminAssignment) {
      const superPerms = this.db.rolePermissions.get('SUPER_ADMIN') || [];
      if (permission && !superPerms.includes(permission)) {
        return {
          allowed: false,
          role: 'SUPER_ADMIN',
          jurisdiction: normRequestedJurisdiction,
          scope: 'ALL_TENANT',
          reason: `PERMISSION_DENIED: Role 'SUPER_ADMIN' lacks permission '${permission}'`,
        };
      }
      return {
        allowed: true,
        role: 'SUPER_ADMIN',
        jurisdiction: normRequestedJurisdiction,
        scope: 'ALL_TENANT',
        permissions: superPerms,
        accessibleEntityIds: Array.from(this.db.legalEntities.values())
          .filter((e) => e.tenantId === tenantId)
          .map((e) => e.id),
        assignmentId: superAdminAssignment.id,
      };
    }

    // 5. Normal User: Resolve active role assignments for the requested jurisdiction
    const activeAssignments = allAssignments.filter((a) => {
      if (a.status !== 'ACTIVE') return false;
      if (a.startsAt > now) return false;
      if (a.expiresAt && a.expiresAt < now) return false;
      return true;
    });

    if (activeAssignments.length === 0) {
      return {
        allowed: false,
        reason: 'ROLE_ASSIGNMENT_NOT_FOUND: No active role assignments found for user',
      };
    }

    // Normal users cannot arbitrarily select 'ALL' / 'ALL_GCC'
    if (normRequestedJurisdiction === 'ALL') {
      // Find default active assignment
      const first = activeAssignments[0];
      return this.authorize({
        ...ctx,
        requestedJurisdictionId: first.jurisdictionCode,
      });
    }

    // Match assignment for the specific requested jurisdiction
    const matchedAssignment = activeAssignments.find((a) => {
      const normAssigned = this.normalizeJurisdictionCode(a.jurisdictionCode || a.jurisdictionId);
      return normAssigned === normRequestedJurisdiction || a.scopeType === 'ALL_TENANT';
    });

    if (!matchedAssignment) {
      return {
        allowed: false,
        reason: `JURISDICTION_ACCESS_DENIED: User is not authorized to access jurisdiction '${requestedJurisdictionId}'`,
      };
    }

    const effectiveRole = matchedAssignment.role;
    const permissions = this.db.rolePermissions.get(effectiveRole) || [];

    // 6. Entity Scope Verification
    const entityScopeResult = this.verifyEntityScope(matchedAssignment, tenantId, normRequestedJurisdiction, {
      legalEntityId,
      companyId,
      resourceType,
      resourceId,
    });

    if (!entityScopeResult.allowed) {
      return {
        allowed: false,
        role: effectiveRole,
        jurisdiction: normRequestedJurisdiction,
        scope: matchedAssignment.scopeType,
        reason: entityScopeResult.reason || 'ENTITY_SCOPE_DENIED: Resource is outside user authorized entity scope',
      };
    }

    // 7. Permission Verification
    if (permission) {
      const hasPerm = permissions.includes(permission);
      if (!hasPerm) {
        return {
          allowed: false,
          role: effectiveRole,
          jurisdiction: normRequestedJurisdiction,
          scope: matchedAssignment.scopeType,
          reason: `PERMISSION_DENIED: Role '${effectiveRole}' lacks permission '${permission}'`,
        };
      }
    }

    return {
      allowed: true,
      role: effectiveRole,
      jurisdiction: normRequestedJurisdiction,
      scope: matchedAssignment.scopeType,
      permissions,
      accessibleEntityIds: entityScopeResult.accessibleEntityIds,
      assignmentId: matchedAssignment.id,
    };
  }

  private verifyEntityScope(
    assignment: DbUserRoleAssignment,
    tenantId: string,
    jurisdictionCode: string,
    targets: { legalEntityId?: string; companyId?: string; resourceType?: string; resourceId?: string }
  ): { allowed: boolean; accessibleEntityIds: string[]; reason?: string } {
    const allEntities = Array.from(this.db.legalEntities.values()).filter((e) => e.tenantId === tenantId);
    let jurisdictionEntities = allEntities.filter(
      (e) => this.normalizeJurisdictionCode(e.countryCode) === jurisdictionCode
    );

    if (assignment.scopeType === 'ALL_TENANT') {
      return { allowed: true, accessibleEntityIds: allEntities.map((e) => e.id) };
    }

    if (assignment.scopeType === 'ALL_JURISDICTION') {
      const allowedIds = jurisdictionEntities.map((e) => e.id);
      if (targets.legalEntityId && !allowedIds.includes(targets.legalEntityId)) {
        return { allowed: false, accessibleEntityIds: allowedIds, reason: 'ENTITY_SCOPE_DENIED: Legal entity belongs to another jurisdiction' };
      }
      return { allowed: true, accessibleEntityIds: allowedIds };
    }

    if (assignment.scopeType === 'COMPANY') {
      const targetCompanyId = assignment.scopeId;
      const companyEntities = jurisdictionEntities.filter((e) => e.companyId === targetCompanyId);
      const allowedIds = companyEntities.map((e) => e.id);

      if (targets.companyId && targets.companyId !== targetCompanyId) {
        return { allowed: false, accessibleEntityIds: allowedIds, reason: 'ENTITY_SCOPE_DENIED: Access restricted to assigned company' };
      }
      if (targets.legalEntityId && !allowedIds.includes(targets.legalEntityId)) {
        return { allowed: false, accessibleEntityIds: allowedIds, reason: 'ENTITY_SCOPE_DENIED: Legal entity outside company scope' };
      }
      return { allowed: true, accessibleEntityIds: allowedIds };
    }

    if (assignment.scopeType === 'LEGAL_ENTITY') {
      const targetEntityId = assignment.scopeId;
      const allowedIds = targetEntityId ? [targetEntityId] : [];
      if (targets.legalEntityId && targets.legalEntityId !== targetEntityId) {
        return { allowed: false, accessibleEntityIds: allowedIds, reason: 'ENTITY_SCOPE_DENIED: Access restricted to single assigned legal entity' };
      }
      return { allowed: true, accessibleEntityIds: allowedIds };
    }

    return { allowed: true, accessibleEntityIds: jurisdictionEntities.map((e) => e.id) };
  }

  /**
   * Resolves canonical WorkspaceContext for a user and requested jurisdiction.
   */
  public resolveWorkspaceContext(
    userId: string,
    tenantId: string,
    requestedJurisdictionId?: string
  ): WorkspaceContext {
    const authDecision = this.authorize({
      userId,
      tenantId,
      requestedJurisdictionId,
      permission: 'jurisdiction.read',
    });

    if (!authDecision.allowed) {
      const error: any = new Error(authDecision.reason || 'Unauthorized workspace access');
      error.statusCode = 403;
      error.code = 'JURISDICTION_ACCESS_DENIED';
      throw error;
    }

    const normCode = authDecision.jurisdiction || 'UAE';
    const isSuperAdmin = authDecision.role === 'SUPER_ADMIN';
    const isConsolidated = normCode === 'ALL' && isSuperAdmin;

    const jurMeta = this.db.jurisdictions.get(normCode) || this.db.jurisdictions.get('UAE')!;
    const curMeta = GCC_CURRENCIES_META[jurMeta.defaultCurrencyCode] || GCC_CURRENCIES_META.USD;

    const defaultCurrency: WorkspaceCurrencyInfo = {
      isoCode: jurMeta.defaultCurrencyCode,
      symbol: curMeta.symbolEn,
      decimalPlaces: curMeta.decimalPlaces,
    };

    const reportingCurrency: WorkspaceCurrencyInfo = isConsolidated
      ? { isoCode: 'USD', symbol: '$', decimalPlaces: 2 }
      : defaultCurrency;

    // Get all authorized jurisdictions for this user
    const userAssignments = Array.from(this.db.userRoleAssignments.values()).filter(
      (a) =>
        a.userId === userId &&
        a.tenantId === tenantId &&
        a.status === 'ACTIVE' &&
        (!a.expiresAt || a.expiresAt >= new Date().toISOString())
    );

    let allAuthorizedJurisdictions: WorkspaceContext['allAuthorizedJurisdictions'] = [];

    if (isSuperAdmin) {
      // Super Admin sees all active GCC jurisdictions
      const gccCodes = ['UAE', 'QAT', 'SAU', 'BHR', 'OMN', 'KWT'];
      allAuthorizedJurisdictions = gccCodes.map((code) => {
        const j = this.db.jurisdictions.get(code)!;
        const c = GCC_CURRENCIES_META[j.defaultCurrencyCode] || GCC_CURRENCIES_META.USD;
        return {
          jurisdictionId: j.id,
          jurisdictionCode: j.code,
          jurisdictionName: j.name,
          countryName: j.countryName,
          role: 'SUPER_ADMIN',
          currency: { isoCode: j.defaultCurrencyCode, symbol: c.symbolEn, decimalPlaces: c.decimalPlaces },
        };
      });
    } else {
      const uniqueJurisdictions = new Set<string>();
      allAuthorizedJurisdictions = userAssignments
        .map((a) => {
          const code = this.normalizeJurisdictionCode(a.jurisdictionCode || a.jurisdictionId);
          if (uniqueJurisdictions.has(code)) return null;
          uniqueJurisdictions.add(code);
          const j = this.db.jurisdictions.get(code);
          if (!j) return null;
          const c = GCC_CURRENCIES_META[j.defaultCurrencyCode] || GCC_CURRENCIES_META.USD;
          return {
            jurisdictionId: j.id,
            jurisdictionCode: j.code,
            jurisdictionName: j.name,
            countryName: j.countryName,
            role: a.role,
            currency: { isoCode: j.defaultCurrencyCode, symbol: c.symbolEn, decimalPlaces: c.decimalPlaces },
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    }

    return {
      tenantId,
      jurisdictionId: isConsolidated ? 'jur-all' : jurMeta.id,
      jurisdictionCode: isConsolidated ? 'ALL' : jurMeta.code,
      jurisdictionName: isConsolidated ? 'All GCC (Consolidated)' : jurMeta.name,
      role: authDecision.role || 'EMPLOYEE',
      permissions: authDecision.permissions || [],
      defaultCurrency,
      reportingCurrency,
      accessibleEntityIds: authDecision.accessibleEntityIds,
      isSuperAdmin,
      isConsolidatedAllGCC: isConsolidated,
      allAuthorizedJurisdictions,
    };
  }

  /**
   * Switches workspace with explicit authorization check and audit logging (Section 34).
   */
  public switchWorkspace(
    userId: string,
    tenantId: string,
    targetJurisdiction: string,
    previousJurisdiction?: string,
    ipAddress?: string,
    userAgent?: string
  ): WorkspaceContext {
    const newContext = this.resolveWorkspaceContext(userId, tenantId, targetJurisdiction);

    // Record audit trail of jurisdiction switch
    this.db.logAudit({
      tenantId,
      recordType: 'WORKSPACE_CONTEXT',
      recordId: `${userId}:${newContext.jurisdictionCode}`,
      action: 'SWITCH_JURISDICTION',
      userId,
      userRole: newContext.role,
      jurisdictionId: newContext.jurisdictionCode,
      ipAddress: ipAddress || '127.0.0.1',
      userAgent: userAgent || 'Web App Client',
      changes: {
        jurisdiction: {
          before: previousJurisdiction || 'NONE',
          after: newContext.jurisdictionCode,
        },
      },
      metadata: {
        effectiveRole: newContext.role,
        isSuperAdmin: newContext.isSuperAdmin,
      },
    });

    return newContext;
  }
}
