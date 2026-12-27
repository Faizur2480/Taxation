import type { Request, Response } from 'express';
import { ApiResponseBuilder } from '../common/responses/api-response.builder';
import { parsePaginationQuery, paginateArray } from '../common/dto/pagination-query.dto';
import { GlobalHttpExceptionFilter } from '../common/filters/http-exception.filter';
import { CompanyEntityService } from '../../../../packages/company-entity/src/services/CompanyEntityService';
import { DeterministicTaxEngine } from '../../../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { LocalAuthProvider } from '../../../../packages/auth/src/providers/LocalAuthProvider';
import { SessionManager } from '../../../../packages/auth/src/session/sessionManager';
import { ROLE_DEFINITIONS } from '../../../../packages/auth/src/rbac/roles';
import { AuthorizationService } from '../../../../packages/auth/src/rbac/AuthorizationService';
import { TransactionService } from '../../../../packages/transaction-engine/src/services/TransactionService';
import { CurrencyService, DecimalMath } from '../../../../packages/transaction-engine/src/services/CurrencyService';
import { formatMoney, GCC_CURRENCIES_META } from '../../../../packages/transaction-engine/src/services/FinancialFormatter';
import { WorkflowService } from '../../../../packages/transaction-engine/src/services/WorkflowService';
import { DatabaseEngine, DbUserRoleAssignment } from '../../../../packages/database/src/engine/DatabaseEngine';
import { MfaService } from '../../../../packages/auth/src/mfa/mfaService';
import { GCCJurisdiction, TransactionPayloadDTO, DashboardMetricsDTO, AppRole, ScopeType, CryptoUtils } from '../../../../packages/types/src';
import { AuthenticatedRequest } from '../common/middleware/auth-tenant.middleware';
import {
  setTenantOverride,
  getTenantOverride,
  resolveTenantConfig,
  COUNTRY_PACKS,
  getCountryPack,
  isCountryCertified,
  jurisdictionCode3ToCode2,
  type TenantConfigOverride,
} from '../../../../packages/config/src';

import { RuleRegistry } from '../../../../packages/rules-engine/src/registry/RuleRegistry';
import { DeterministicRulesEngine } from '../../../../packages/rules-engine/src/engine/DeterministicRulesEngine';
import { ExplainableRiskEngine } from '../../../../packages/risk-engine/src/engine/ExplainableRiskEngine';
import { RiskLifecycleService } from '../../../../packages/risk-engine/src/lifecycle/RiskLifecycleService';
import { EvidenceGraphService } from '../../../../packages/evidence-audit/src/graph/EvidenceGraphService';
import { ImmutableAuditLedger } from '../../../../packages/evidence-audit/src/audit/ImmutableAuditLedger';
import { WorkflowEngineService } from '../../../../packages/workflow-engine/src/engine/WorkflowEngineService';
import { TaxTransactionVerticalSlice } from '../../../../packages/workflow-engine/src/vertical-slice/TaxTransactionVerticalSlice';

import { MobileAuthService } from '../../../../packages/mobile-core/src/auth/MobileAuthService';
import { NotificationQueueService } from '../../../../packages/notifications/src/services/NotificationQueueService';
import { DocumentIngestionPipeline } from '../../../../packages/document-intelligence/src/pipeline/DocumentIngestionPipeline';
import { AiRagOrchestratorService } from '../../../../packages/ai-rag-orchestrator/src/services/AiRagOrchestratorService';
import { ComplianceCalendarService } from '../../../../packages/compliance-engine/src/services/ComplianceCalendarService';
import { WhtModuleService } from '../../../../packages/tax-modules/src/wht/WhtModuleService';
import { VatModuleService } from '../../../../packages/tax-modules/src/vat/VatModuleService';
import { TransferPricingModuleService } from '../../../../packages/tax-modules/src/tp/TransferPricingModuleService';
import { ScenarioModelerService } from '../../../../packages/scenario-engine/src/services/ScenarioModelerService';
import { RegulatoryMonitoringService } from '../../../../packages/regulatory-engine/src/services/RegulatoryMonitoringService';
import { AccountingEngine } from '../../../../packages/accounting-core/src';
import { SqlitePlatformStore } from '../persistence/SqlitePlatformStore';

// Singletons backed by the persistent Database Engine
const db = DatabaseEngine.getInstance();
const companyService = new CompanyEntityService(db);
const taxEngine = new DeterministicTaxEngine();
const authProvider = new LocalAuthProvider();
const authService = AuthorizationService.getInstance();
const currencyService = CurrencyService.getInstance();
const sessionManager = new SessionManager();
const transactionService = new TransactionService(db, taxEngine, currencyService);
const workflowService = new WorkflowService(db);
const mfaService = new MfaService();
const ruleRegistry = RuleRegistry.getInstance();
const rulesEngine = new DeterministicRulesEngine(ruleRegistry);
const riskEngine = ExplainableRiskEngine.getInstance();
const riskLifecycleService = RiskLifecycleService.getInstance();
const evidenceGraphService = EvidenceGraphService.getInstance();
const immutableAuditLedger = ImmutableAuditLedger.getInstance();
const advancedWorkflowService = WorkflowEngineService.getInstance();
const verticalSliceOrchestrator = TaxTransactionVerticalSlice.getInstance();
const mobileAuthService = MobileAuthService.getInstance();
const notificationQueueService = NotificationQueueService.getInstance();
const documentIngestionPipeline = DocumentIngestionPipeline.getInstance();
const aiRagOrchestratorService = AiRagOrchestratorService.getInstance();
const complianceCalendarService = ComplianceCalendarService.getInstance();
const whtModuleService = WhtModuleService.getInstance();
const vatModuleService = VatModuleService.getInstance();
const transferPricingModuleService = TransferPricingModuleService.getInstance();
const scenarioModelerService = ScenarioModelerService.getInstance();
const regulatoryMonitoringService = RegulatoryMonitoringService.getInstance();
const accountingEngine = AccountingEngine.getInstance();

function requireTenantId(req: AuthenticatedRequest): string {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    throw { statusCode: 401, code: 'UNAUTHORIZED', message: 'Authenticated tenant context is required' };
  }
  return tenantId;
}

function requireUserId(req: AuthenticatedRequest): string {
  const userId = req.user?.id;
  if (!userId) {
    throw { statusCode: 401, code: 'UNAUTHORIZED', message: 'Authenticated user identity is required' };
  }
  return userId;
}

function requireActor(req: AuthenticatedRequest): { id: string; role: AppRole; name: string; email: string } {
  if (!req.user?.id || !req.user?.roles?.[0]) {
    throw { statusCode: 401, code: 'UNAUTHORIZED', message: 'Authenticated actor identity is required' };
  }
  return {
    id: req.user.id,
    role: req.user.roles[0],
    name: req.user.fullName || req.user.email,
    email: req.user.email,
  };
}

// ==============================================================================
// 1. AUTHENTICATION CONTROLLER
// ==============================================================================
export class AuthController {
  static async login(req: Request, res: Response) {
    try {
      const { email, password, otpCode, mfaCode } = req.body || {};
      if (!email || typeof password !== 'string' || password.length === 0) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Email and password fields are required' };
      }
      const result = await authProvider.authenticate({ email, password, otpCode, mfaCode });
      res.json(ApiResponseBuilder.success(result, (req as any).requestId, (req as any).correlationId, (req as any).locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static async me(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'No active session token provided',
            statusCode: 401,
            correlationId: req.correlationId || `corr-${Date.now()}`,
            timestamp: new Date().toISOString(),
          },
        });
      }

      const user = db.users.get(req.user.id);
      const profile = {
        id: req.user.id,
        email: req.user.email,
        fullName: req.user.fullName,
        roles: req.user.roles,
        permissions: req.user.permissions,
        tenantId: req.user.tenantId,
        effectiveJurisdiction: req.user.effectiveJurisdiction,
        isSuperAdmin: req.user.isSuperAdmin,
        isActive: user?.isActive ?? true,
        isMfaEnabled: user?.isMfaEnabled ?? false,
      };

      res.json(ApiResponseBuilder.success(profile, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static async refresh(req: Request, res: Response) {
    try {
      const { refreshToken } = req.body || {};
      if (!refreshToken) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'refreshToken is required' };
      }
      const tokens = await authProvider.refreshToken(refreshToken);
      res.json(ApiResponseBuilder.success(tokens, (req as any).requestId, (req as any).correlationId, (req as any).locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static async enrollMfa(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = requireUserId(req);
      const email = req.user?.email;
      if (!email) {
        throw { statusCode: 401, code: 'UNAUTHORIZED', message: 'Authenticated user email is required' };
      }
      const enrollment = mfaService.generateEnrollment(userId, email);
      res.json(ApiResponseBuilder.success(enrollment, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static async verifyMfa(req: Request, res: Response) {
    try {
      const { challengeToken, mfaCode } = req.body || {};
      if (!challengeToken || !mfaCode) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'challengeToken and mfaCode are required' };
      }
      const result = await authProvider.verifyMfaChallenge(challengeToken, mfaCode);
      res.json(ApiResponseBuilder.success(result, (req as any).requestId, (req as any).correlationId, (req as any).locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 2. WORKSPACES CONTROLLER (Section 14, 15, 30, 37)
// ==============================================================================
export class WorkspacesController {
  static getCurrentWorkspace(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = requireUserId(req);
      const tenantId = requireTenantId(req);
      const requestedJurisdiction = (req.query.jurisdiction as string) || req.user?.effectiveJurisdiction;

      const workspace = authService.resolveWorkspaceContext(userId, tenantId, requestedJurisdiction);
      res.json(ApiResponseBuilder.success(workspace, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static switchWorkspace(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = requireUserId(req);
      const tenantId = requireTenantId(req);
      const targetJurisdiction = req.body?.jurisdictionId || req.body?.jurisdictionCode;

      if (!targetJurisdiction) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'target jurisdictionId or jurisdictionCode is required' };
      }

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
      const userAgent = req.headers['user-agent'] || 'API Client';

      const updated = authService.switchWorkspace(
        userId,
        tenantId,
        targetJurisdiction,
        req.user?.effectiveJurisdiction,
        ip,
        userAgent
      );

      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 3. JURISDICTIONS & CURRENCIES CONTROLLER (Section 4 & 5)
// ==============================================================================
export class JurisdictionsController {
  static list(req: AuthenticatedRequest, res: Response) {
    const list = Array.from(db.jurisdictions.values()).filter((j) => j.active);
    // Deduplicate by code3
    const unique = new Map<string, typeof list[0]>();
    for (const item of list) {
      unique.set(item.code3, item);
    }
    res.json(ApiResponseBuilder.success(Array.from(unique.values()), req.requestId, req.correlationId, req.locale));
  }

  static get(req: AuthenticatedRequest, res: Response) {
    const jur = db.jurisdictions.get(req.params.id) || db.jurisdictions.get(req.params.id.toUpperCase());
    if (!jur) {
      return GlobalHttpExceptionFilter.handle(
        { statusCode: 404, code: 'NOT_FOUND', message: `Jurisdiction '${req.params.id}' not found` },
        req,
        res
      );
    }
    res.json(ApiResponseBuilder.success(jur, req.requestId, req.correlationId, req.locale));
  }
}

export class CurrenciesController {
  static list(req: AuthenticatedRequest, res: Response) {
    const currencies = currencyService.getCurrencies();
    res.json(ApiResponseBuilder.success(currencies, req.requestId, req.correlationId, req.locale));
  }

  static get(req: AuthenticatedRequest, res: Response) {
    const cur = currencyService.getCurrency(req.params.id);
    if (!cur) {
      return GlobalHttpExceptionFilter.handle(
        { statusCode: 404, code: 'NOT_FOUND', message: `Currency '${req.params.id}' not found` },
        req,
        res
      );
    }
    res.json(ApiResponseBuilder.success(cur, req.requestId, req.correlationId, req.locale));
  }
}

// ==============================================================================
// 4. ME CONTROLLER (Section 37)
// ==============================================================================
export class MeController {
  static getRoles(req: AuthenticatedRequest, res: Response) {
    const userId = requireUserId(req);
    const tenantId = requireTenantId(req);

    const assignments = Array.from(db.userRoleAssignments.values()).filter(
      (a) => a.userId === userId && a.tenantId === tenantId && a.status === 'ACTIVE'
    );

    res.json(ApiResponseBuilder.success(assignments, req.requestId, req.correlationId, req.locale));
  }

  static getPermissions(req: AuthenticatedRequest, res: Response) {
    const perms = req.user?.permissions || [];
    res.json(ApiResponseBuilder.success(perms, req.requestId, req.correlationId, req.locale));
  }

  static getEntityScopes(req: AuthenticatedRequest, res: Response) {
    const entityIds = req.workspaceContext?.accessibleEntityIds || [];
    res.json(ApiResponseBuilder.success(entityIds, req.requestId, req.correlationId, req.locale));
  }
}

// ==============================================================================
// 5. ROLE ASSIGNMENTS ADMIN CONTROLLER (Section 38)
// ==============================================================================
export class RoleAssignmentsController {
  static listForUser(req: AuthenticatedRequest, res: Response) {
    const targetUserId = req.params.id;
    const tenantId = requireTenantId(req);

    const list = Array.from(db.userRoleAssignments.values()).filter(
      (a) => a.userId === targetUserId && a.tenantId === tenantId
    );
    res.json(ApiResponseBuilder.success(list, req.requestId, req.correlationId, req.locale));
  }

  static create(req: AuthenticatedRequest, res: Response) {
    try {
      const targetUserId = req.params.id;
      const tenantId = requireTenantId(req);
      const payload = req.body || {};

      if (!payload.role || !payload.jurisdictionId) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'role and jurisdictionId are required' };
      }
      if (!(payload.role in ROLE_DEFINITIONS)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `Invalid role '${payload.role}'` };
      }
      const targetMembership = Array.from(db.memberships.values()).find(
        (m) => m.userId === targetUserId && m.tenantId === tenantId && m.isActive
      );
      if (!targetMembership) {
        throw { statusCode: 404, code: 'NOT_FOUND', message: `User '${targetUserId}' does not have an active membership in this tenant` };
      }

      const id = `ura-${CryptoUtils.randomUUID()}`;
      const now = new Date().toISOString();

      const newAssignment: DbUserRoleAssignment = {
        id,
        tenantId,
        userId: targetUserId,
        roleId: payload.role,
        role: payload.role as AppRole,
        jurisdictionId: payload.jurisdictionId,
        jurisdictionCode: payload.jurisdictionId,
        scopeType: (payload.scopeType as ScopeType) || 'ALL_JURISDICTION',
        scopeId: payload.scopeId,
        startsAt: payload.startsAt || now,
        expiresAt: payload.expiresAt,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      };

      db.userRoleAssignments.set(id, newAssignment);

      db.logAudit({
        tenantId,
        recordType: 'ROLE_ASSIGNMENT',
        recordId: id,
        action: 'CREATE',
        userId: req.user?.id,
        changes: { assignment: { before: null, after: newAssignment } },
      });

      res.status(201).json(ApiResponseBuilder.success(newAssignment, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static update(req: AuthenticatedRequest, res: Response) {
    try {
      const assignmentId = req.params.assignmentId;
      const existing = db.userRoleAssignments.get(assignmentId);

      if (!existing || existing.tenantId !== requireTenantId(req)) {
        throw { statusCode: 404, code: 'NOT_FOUND', message: `Role assignment '${assignmentId}' not found` };
      }

      const payload = req.body || {};
      if (payload.role !== undefined && !(payload.role in ROLE_DEFINITIONS)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `Invalid role '${payload.role}'` };
      }
      const updated: DbUserRoleAssignment = {
        ...existing,
        role: payload.role !== undefined ? (payload.role as AppRole) : existing.role,
        roleId: payload.role !== undefined ? payload.role : existing.roleId,
        jurisdictionId: payload.jurisdictionId !== undefined ? payload.jurisdictionId : existing.jurisdictionId,
        jurisdictionCode: payload.jurisdictionId !== undefined ? payload.jurisdictionId : existing.jurisdictionCode,
        scopeType: payload.scopeType !== undefined ? (payload.scopeType as ScopeType) : existing.scopeType,
        scopeId: payload.scopeId !== undefined ? payload.scopeId : existing.scopeId,
        expiresAt: payload.expiresAt !== undefined ? payload.expiresAt : existing.expiresAt,
        status: payload.status === 'ACTIVE' || payload.status === 'REVOKED' ? payload.status : existing.status,
        updatedAt: new Date().toISOString(),
      };

      db.userRoleAssignments.set(assignmentId, updated);

      db.logAudit({
        tenantId: existing.tenantId,
        recordType: 'ROLE_ASSIGNMENT',
        recordId: assignmentId,
        action: 'UPDATE',
        userId: req.user?.id,
        changes: { assignment: { before: existing, after: updated } },
      });

      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static delete(req: AuthenticatedRequest, res: Response) {
    try {
      const assignmentId = req.params.assignmentId;
      const existing = db.userRoleAssignments.get(assignmentId);

      if (!existing || existing.tenantId !== requireTenantId(req)) {
        throw { statusCode: 404, code: 'NOT_FOUND', message: `Role assignment '${assignmentId}' not found` };
      }

      db.userRoleAssignments.delete(assignmentId);

      db.logAudit({
        tenantId: existing.tenantId,
        recordType: 'ROLE_ASSIGNMENT',
        recordId: assignmentId,
        action: 'DELETE',
        userId: req.user?.id,
        changes: { assignment: { before: existing, after: null } },
      });

      res.json(ApiResponseBuilder.success({ deleted: true }, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 6. USERS CONTROLLER
// ==============================================================================
export class UsersController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);

    const tenantMemberships = Array.from(db.memberships.values()).filter((m) => m.tenantId === tenantId);
    const tenantUsers = tenantMemberships
      .map((m) => {
        const u = db.users.get(m.userId);
        if (!u) return null;
        const userAssignments = Array.from(db.userRoleAssignments.values()).filter(
          (a) => a.userId === u.id && a.tenantId === tenantId && a.status === 'ACTIVE'
        );
        return {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: m.role,
          roleAssignments: userAssignments,
          isActive: u.isActive,
          isMfaEnabled: u.isMfaEnabled,
        };
      })
      .filter((u): u is NonNullable<typeof u> => u !== null);

    const { paginatedItems, total } = paginateArray(
      tenantUsers,
      query,
      (u, s) => u.fullName.toLowerCase().includes(s.toLowerCase()) || u.email.toLowerCase().includes(s.toLowerCase())
    );

    res.json(
      ApiResponseBuilder.paginated(
        paginatedItems,
        query.page,
        query.limit,
        total,
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }
}

// ==============================================================================
// 7. COMPANIES CONTROLLER
// ==============================================================================
export class CompaniesController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    const companies = companyService.listCompanies(tenantId);
    const { paginatedItems, total } = paginateArray(
      companies,
      query,
      (c, s) => c.nameEn.toLowerCase().includes(s.toLowerCase()) || c.companyCode.toLowerCase().includes(s.toLowerCase())
    );
    res.json(
      ApiResponseBuilder.paginated(
        paginatedItems,
        query.page,
        query.limit,
        total,
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }

  static get(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const company = companyService.getCompany(tenantId, req.params.id);
    if (!company) {
      return GlobalHttpExceptionFilter.handle(
        { statusCode: 404, code: 'NOT_FOUND', message: `Company '${req.params.id}' not found` },
        req,
        res
      );
    }
    res.json(ApiResponseBuilder.success(company, req.requestId, req.correlationId, req.locale));
  }

  static create(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actorId = req.user?.id;
      const company = companyService.createCompany(tenantId, req.body || {}, actorId);
      res.status(201).json(ApiResponseBuilder.success(company, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static update(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actorId = req.user?.id;
      const updated = companyService.updateCompany(tenantId, req.params.id, req.body || {}, actorId);
      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static delete(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actorId = req.user?.id;
      companyService.archiveCompany(tenantId, req.params.id, actorId);
      res.json(ApiResponseBuilder.success({ archived: true }, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 8. ENTITIES CONTROLLER
// ==============================================================================
export class EntitiesController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    const entities = companyService.listEntities(
      tenantId,
      req.query.companyId as string | undefined,
      req.query.countryCode as any
    );
    const { paginatedItems, total } = paginateArray(
      entities,
      query,
      (e, s) =>
        e.legalNameEn.toLowerCase().includes(s.toLowerCase()) ||
        e.entityCode.toLowerCase().includes(s.toLowerCase()) ||
        e.commercialRegistrationNumber.toLowerCase().includes(s.toLowerCase())
    );
    res.json(
      ApiResponseBuilder.paginated(
        paginatedItems,
        query.page,
        query.limit,
        total,
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }

  static get(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const entity = companyService.getEntity(tenantId, req.params.id);
    if (!entity) {
      return GlobalHttpExceptionFilter.handle(
        { statusCode: 404, code: 'NOT_FOUND', message: `Legal entity '${req.params.id}' not found` },
        req,
        res
      );
    }
    res.json(ApiResponseBuilder.success(entity, req.requestId, req.correlationId, req.locale));
  }

  static create(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const companyId = req.body?.companyId || 'c0000000-0000-0000-0000-000000000001';
      const actorId = req.user?.id;
      const entity = companyService.createEntity(tenantId, companyId, req.body || {}, actorId);
      res.status(201).json(ApiResponseBuilder.success(entity, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static update(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actorId = req.user?.id;
      const updated = companyService.updateEntity(tenantId, req.params.id, req.body || {}, actorId);
      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static delete(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actorId = req.user?.id;
      companyService.archiveEntity(tenantId, req.params.id, actorId);
      res.json(ApiResponseBuilder.success({ archived: true }, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

export class BranchesController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    const entities = companyService.listEntities(tenantId);
    const branches = entities.flatMap((e) => e.branches || []);
    const { paginatedItems, total } = paginateArray(
      branches,
      query,
      (b, s) => b.nameEn.toLowerCase().includes(s.toLowerCase()) || b.city.toLowerCase().includes(s.toLowerCase())
    );
    res.json(
      ApiResponseBuilder.paginated(
        paginatedItems,
        query.page,
        query.limit,
        total,
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }
}

// ==============================================================================
// 9. TRANSACTIONS CONTROLLER (Section 20 & 21 Multi-Currency)
// ==============================================================================
export class TransactionsController {
  static list(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const pagination = parsePaginationQuery(req.query);
      const query = {
        tenantId,
        legalEntityId: req.query.legalEntityId as string | undefined,
        transactionType: (req.query.transactionType as any) || 'ALL',
        country: (req.query.country as string) || (req.user?.isSuperAdmin ? undefined : req.user?.effectiveJurisdiction),
        search: (req.query.search as string) || pagination.search,
        isRelatedParty: req.query.isRelatedParty !== undefined ? req.query.isRelatedParty === 'true' : undefined,
        riskLevel: req.query.riskLevel as any,
        approvalStatus: req.query.approvalStatus as any,
        dateFrom: req.query.dateFrom as string | undefined,
        dateTo: req.query.dateTo as string | undefined,
        page: pagination.page,
        limit: pagination.limit,
        sortBy: (req.query.sortBy as any) || pagination.sortBy,
        sortOrder: (req.query.sortOrder as any) || pagination.sortOrder,
      };

      const result = transactionService.listTransactions(query);
      res.json(
        ApiResponseBuilder.paginated(
          result.data,
          result.page,
          result.limit,
          result.total,
          req.requestId,
          req.correlationId,
          req.locale
        )
      );
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static get(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const tx = transactionService.getTransaction(tenantId, req.params.id);
      if (!tx) {
        return GlobalHttpExceptionFilter.handle(
          { statusCode: 404, code: 'NOT_FOUND', message: `Transaction '${req.params.id}' not found` },
          req,
          res
        );
      }

      // Check jurisdiction authorization for normal users
      if (!req.user?.isSuperAdmin) {
        const normCountry = authService.normalizeJurisdictionCode(tx.country);
        const normUserJur = authService.normalizeJurisdictionCode(req.user?.effectiveJurisdiction);
        if (normCountry !== normUserJur) {
          return res.status(403).json({
            success: false,
            error: {
              code: 'JURISDICTION_ACCESS_DENIED',
              message: `Forbidden: Transaction belongs to jurisdiction '${tx.country}'. User is restricted to '${req.user?.effectiveJurisdiction}'`,
              statusCode: 403,
              correlationId: req.correlationId,
              timestamp: new Date().toISOString(),
            },
          });
        }
      }

      res.json(ApiResponseBuilder.success(tx, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static create(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.body || {};
      const tenantId = requireTenantId(req);
      const companyId = payload.companyId || 'c0000000-0000-0000-0000-000000000001';

      const parsedAmount = Number(payload.transactionAmount);
      if (!payload.transactionType || payload.transactionAmount === undefined || payload.transactionAmount === null || !payload.country) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Missing mandatory transaction fields: transactionType, transactionAmount, country',
        };
      }
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'transactionAmount must be a finite positive number',
        };
      }

      // If normal user, enforce transaction country matches their active authorized jurisdiction
      if (!req.user?.isSuperAdmin) {
        const normCountry = authService.normalizeJurisdictionCode(payload.country);
        const normUserJur = authService.normalizeJurisdictionCode(req.user?.effectiveJurisdiction);
        if (normCountry !== normUserJur) {
          return res.status(403).json({
            success: false,
            error: {
              code: 'JURISDICTION_ACCESS_DENIED',
              message: `Forbidden: Cannot create transaction in '${payload.country}'. Active jurisdiction is '${req.user?.effectiveJurisdiction}'`,
              statusCode: 403,
              correlationId: req.correlationId,
              timestamp: new Date().toISOString(),
            },
          });
        }
      }

      const tx = transactionService.createTransaction({
        tenantId,
        companyId,
        legalEntityId: payload.legalEntityId || 'e0000000-0000-0000-0000-000000000001',
        transactionType: payload.transactionType,
        date: payload.date || new Date().toISOString().split('T')[0],
        description: payload.description || 'Ledger transaction entry',
        transactionCurrency: payload.transactionCurrency || req.workspaceContext?.defaultCurrency.isoCode || 'USD',
        transactionAmount: Number(payload.transactionAmount),
        functionalCurrency: payload.functionalCurrency,
        baseCurrency: payload.baseCurrency || req.workspaceContext?.reportingCurrency.isoCode || 'USD',
        customExchangeRate: payload.customExchangeRate ? Number(payload.customExchangeRate) : undefined,
        exchangeRateSource: payload.exchangeRateSource,
        vendor: payload.vendor,
        customer: payload.customer,
        country: payload.country,
        isRelatedParty: !!payload.isRelatedParty,
        relationType: payload.relationType,
        contractReference: payload.contractReference,
        invoiceReference: payload.invoiceReference,
        lines: payload.lines,
        createdBy: req.user?.email || 'API Client',
      });

      res.status(201).json(ApiResponseBuilder.success(tx, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static update(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actorId = requireUserId(req);
      const existing = transactionService.getTransaction(tenantId, req.params.id);
      if (!existing) {
        return GlobalHttpExceptionFilter.handle(
          { statusCode: 404, code: 'NOT_FOUND', message: `Transaction '${req.params.id}' not found` },
          req,
          res
        );
      }
      if (!req.user?.isSuperAdmin) {
        const normCountry = authService.normalizeJurisdictionCode(existing.country);
        const normUserJur = authService.normalizeJurisdictionCode(req.user?.effectiveJurisdiction);
        if (normCountry !== normUserJur) {
          return res.status(403).json({
            success: false,
            error: {
              code: 'JURISDICTION_ACCESS_DENIED',
              message: `Forbidden: Transaction belongs to '${existing.country}', outside active jurisdiction '${req.user?.effectiveJurisdiction}'`,
              statusCode: 403,
              correlationId: req.correlationId,
              timestamp: new Date().toISOString(),
            },
          });
        }
      }
      const updated = transactionService.updateTransaction(req.params.id, req.body || {}, actorId, tenantId);
      if (!updated) {
        return GlobalHttpExceptionFilter.handle(
          { statusCode: 404, code: 'NOT_FOUND', message: `Transaction '${req.params.id}' not found` },
          req,
          res
        );
      }
      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static approve(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const existing = transactionService.getTransaction(tenantId, req.params.id);
      if (!existing) {
        return GlobalHttpExceptionFilter.handle(
          { statusCode: 404, code: 'NOT_FOUND', message: `Transaction '${req.params.id}' not found` },
          req,
          res
        );
      }
      if (!req.user?.isSuperAdmin) {
        const normCountry = authService.normalizeJurisdictionCode(existing.country);
        const normUserJur = authService.normalizeJurisdictionCode(req.user?.effectiveJurisdiction);
        if (normCountry !== normUserJur) {
          return res.status(403).json({
            success: false,
            error: {
              code: 'JURISDICTION_ACCESS_DENIED',
              message: `Forbidden: Transaction belongs to '${existing.country}', outside active jurisdiction '${req.user?.effectiveJurisdiction}'`,
              statusCode: 403,
              correlationId: req.correlationId,
              timestamp: new Date().toISOString(),
            },
          });
        }
      }
      const approved = transactionService.approveTransaction(req.params.id, actor.id, actor.role, tenantId, actor.email);
      if (!approved) {
        return GlobalHttpExceptionFilter.handle(
          { statusCode: 404, code: 'NOT_FOUND', message: `Transaction '${req.params.id}' not found` },
          req,
          res
        );
      }
      res.json(ApiResponseBuilder.success(approved, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 10. TAX CONTROLLER (Section 18 & 19 Explicit Jurisdiction)
// ==============================================================================
export class TaxController {
  static listRulePacks(req: AuthenticatedRequest, res: Response) {
    const packs = taxEngine.listActiveRulePacks();
    res.json(ApiResponseBuilder.success(packs, req.requestId, req.correlationId, req.locale));
  }

  static precheck(req: AuthenticatedRequest, res: Response) {
    try {
      const payload: TransactionPayloadDTO = req.body;
      if (!payload.sourceJurisdiction || !payload.lineItems || payload.lineItems.length === 0) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Transaction payload must contain sourceJurisdiction and at least one lineItem.',
        };
      }
      const result = taxEngine.evaluate(payload);
      res.json(ApiResponseBuilder.success(result, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 11. APPROVALS / WORKFLOW CONTROLLER
// ==============================================================================
export class ApprovalsController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    const requests = workflowService.listApprovalRequests(tenantId);
    const { paginatedItems, total } = paginateArray(
      requests,
      query,
      (a, s) => a.targetId.toLowerCase().includes(s.toLowerCase()) || a.workflowStage.toLowerCase().includes(s.toLowerCase())
    );
    res.json(
      ApiResponseBuilder.paginated(
        paginatedItems,
        query.page,
        query.limit,
        total,
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }

  static get(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const details = workflowService.getApprovalDetails(tenantId, req.params.id);
    if (!details) {
      return GlobalHttpExceptionFilter.handle(
        { statusCode: 404, code: 'NOT_FOUND', message: `Approval request '${req.params.id}' not found` },
        req,
        res
      );
    }
    res.json(ApiResponseBuilder.success(details, req.requestId, req.correlationId, req.locale));
  }

  static create(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const submitter = requireActor(req);
      const submitterId = submitter.id;
      const submitterRole: AppRole = submitter.role;

      const result = workflowService.createApprovalRequest({
        tenantId,
        targetType: req.body?.targetType || 'TRANSACTION',
        targetId: req.body?.targetId,
        submitterId,
        submitterRole,
        amountUSD: req.body?.amountUSD,
        notes: req.body?.notes,
      });

      res.status(201).json(ApiResponseBuilder.success(result, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static takeAction(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const actorId = actor.id;
      const actorRole: AppRole = actor.role;

      const result = workflowService.processAction({
        tenantId,
        approvalRequestId: req.params.id,
        action: req.body?.action,
        actorId,
        actorRole,
        comment: req.body?.comment,
      });

      res.json(ApiResponseBuilder.success(result, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 12. DASHBOARD CONTROLLER (Section 27 Context-Aware Dashboard)
// ==============================================================================
export class DashboardController {
  static getMetrics(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const workspace = req.workspaceContext;
      const reportingCurrency = workspace?.reportingCurrency.isoCode || 'USD';
      const currencyMeta = GCC_CURRENCIES_META[reportingCurrency] || GCC_CURRENCIES_META.USD;

      let transactions = db.rlsGuard(Array.from(db.transactions.values()), tenantId);
      let entities = db.rlsGuard(Array.from(db.legalEntities.values()), tenantId);
      const approvals = db.rlsGuard(Array.from(db.approvalRequests.values()), tenantId);

      const activeJurisdiction = workspace?.jurisdictionCode || 'UAE';
      const isMultiJurisdictionView = workspace?.isConsolidatedAllGCC || false;

      // Filter transactions and entities by jurisdiction if not in consolidated multi-jurisdiction mode
      if (!isMultiJurisdictionView) {
        transactions = transactions.filter((t) => {
          const normT = authService.normalizeJurisdictionCode(t.country);
          return normT === activeJurisdiction;
        });
        entities = entities.filter((e) => {
          const normE = authService.normalizeJurisdictionCode(e.countryCode);
          return normE === activeJurisdiction;
        });
      }

      // Convert exposures to reporting currency
      let totalVat = 0;
      let totalWht = 0;
      let totalCit = 0;
      let totalVatUSD = 0;
      let totalWhtUSD = 0;
      let totalCitUSD = 0;

      for (const tx of transactions) {
        const txCur = tx.transactionCurrency;
        // VAT & WHT in transaction currency
        const vatTx = tx.totalVatAmount;
        const whtTx = tx.totalWhtAmount;
        const citTx = tx.baseAmount * 0.15; // Estimated 15% CIT

        // Convert to Workspace Reporting Currency
        const vatInReporting = currencyService.convert(vatTx, txCur, reportingCurrency).targetAmount;
        const whtInReporting = currencyService.convert(whtTx, txCur, reportingCurrency).targetAmount;
        const citInReporting = currencyService.convert(citTx, tx.baseCurrency || 'USD', reportingCurrency).targetAmount;

        totalVat += vatInReporting;
        totalWht += whtInReporting;
        totalCit += citInReporting;

        // USD Anchor
        totalVatUSD += currencyService.convert(vatTx, txCur, 'USD').targetAmount;
        totalWhtUSD += currencyService.convert(whtTx, txCur, 'USD').targetAmount;
        totalCitUSD += citTx;
      }

      const totalTaxExposure = totalVat + totalWht + totalCit;
      const totalTaxExposureUSD = totalVatUSD + totalWhtUSD + totalCitUSD;

      const pendingApprovalsCount = approvals.filter((a) => a.status === 'PENDING_REVIEW' || a.status === 'UNDER_REVIEW').length;
      const openRisksCount = transactions.filter((t) => t.riskLevel === 'CRITICAL' || t.riskLevel === 'HIGH').length;

      const allCountries: GCCJurisdiction[] = ['QA', 'AE', 'SA', 'BH', 'OM', 'KW'];
      const countryNames: Record<GCCJurisdiction, string> = {
        QA: 'Qatar (GTA Dhareeba)',
        AE: 'UAE (FTA EmaraTax)',
        SA: 'Saudi Arabia (ZATCA)',
        BH: 'Bahrain (NBR Portal)',
        OM: 'Oman (Tax Authority)',
        KW: 'Kuwait (Ministry of Finance)',
      };

      const allTenantTxs = db.rlsGuard(Array.from(db.transactions.values()), tenantId);
      const allTenantEntities = db.rlsGuard(Array.from(db.legalEntities.values()), tenantId);

      const jurisdictionBreakdown = allCountries.map((c) => {
        const countryTxs = allTenantTxs.filter((t) => t.country === c);
        const countryEntities = allTenantEntities.filter((e) => e.countryCode === c);
        const jur = db.jurisdictions.get(c);
        const countryCur = jur?.defaultCurrencyCode || 'USD';

        let countryTaxExposureInReporting = 0;
        let countryTaxExposureUSD = 0;

        for (const t of countryTxs) {
          const taxAmt = t.totalVatAmount + t.totalWhtAmount;
          countryTaxExposureInReporting += currencyService.convert(taxAmt, t.transactionCurrency, reportingCurrency).targetAmount;
          countryTaxExposureUSD += currencyService.convert(taxAmt, t.transactionCurrency, 'USD').targetAmount;
        }

        const highRisks = countryTxs.filter((t) => t.riskLevel === 'CRITICAL' || t.riskLevel === 'HIGH').length;

        return {
          countryCode: c,
          countryName: countryNames[c],
          taxExposure: DecimalMath.roundCurrency(countryTaxExposureInReporting, reportingCurrency),
          taxExposureUSD: DecimalMath.roundCurrency(countryTaxExposureUSD, 'USD'),
          currency: countryCur,
          entityCount: countryEntities.length,
          complianceStatus: highRisks > 0 ? ('WARNING' as const) : ('COMPLIANT' as const),
          openRisks: highRisks,
        };
      });

      const metrics: DashboardMetricsDTO = {
        reportingCurrency,
        currencySymbol: currencyMeta.symbolEn,
        currencyDecimalPlaces: currencyMeta.decimalPlaces,
        totalTaxExposure: DecimalMath.roundCurrency(totalTaxExposure, reportingCurrency),
        totalTaxExposureUSD: DecimalMath.roundCurrency(totalTaxExposureUSD, 'USD'),
        citExposure: DecimalMath.roundCurrency(totalCit, reportingCurrency),
        vatExposure: DecimalMath.roundCurrency(totalVat, reportingCurrency),
        whtExposure: DecimalMath.roundCurrency(totalWht, reportingCurrency),
        citExposureUSD: DecimalMath.roundCurrency(totalCitUSD, 'USD'),
        vatExposureUSD: DecimalMath.roundCurrency(totalVatUSD, 'USD'),
        whtExposureUSD: DecimalMath.roundCurrency(totalWhtUSD, 'USD'),
        activeLegalEntitiesCount: entities.filter((e) => e.status === 'ACTIVE').length,
        pendingFilingsCount: 3,
        openRisksCount,
        pendingApprovalsCount,
        activeJurisdiction,
        isMultiJurisdictionView,
        jurisdictionBreakdown,
        riskDistribution: {
          critical: transactions.filter((t) => t.riskLevel === 'CRITICAL').length,
          high: transactions.filter((t) => t.riskLevel === 'HIGH').length,
          medium: transactions.filter((t) => t.riskLevel === 'MEDIUM').length,
          low: transactions.filter((t) => t.riskLevel === 'LOW').length,
        },
      };

      res.json(ApiResponseBuilder.success(metrics, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static getJurisdictions(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const entities = db.rlsGuard(Array.from(db.legalEntities.values()), tenantId);
      const jurisdictions = ['QA', 'AE', 'SA', 'BH', 'OM', 'KW'].map((code) => {
        const countryEntities = entities.filter((e) => e.countryCode === code);
        return {
          countryCode: code,
          entityCount: countryEntities.length,
          status: 'ACTIVE',
        };
      });
      res.json(ApiResponseBuilder.success(jurisdictions, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 13. RISKS, COMPLIANCE, DOCUMENTS, AUDIT LOGS, NOTIFICATIONS
// ==============================================================================
export class RisksController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    const txs = db.rlsGuard(Array.from(db.transactions.values()), tenantId);

    const risks = txs
      .filter((t) => t.riskFlags.length > 0)
      .map((t) => ({
        id: `rsk-${t.id}`,
        tenantId: t.tenantId,
        transactionId: t.id,
        category: t.transactionType.toUpperCase(),
        title: t.riskFlags[0] || 'Tax Compliance Risk',
        riskLevel: t.riskLevel,
        penaltyExposure: t.totalWhtAmount > 0 ? t.totalWhtAmount : t.totalVatAmount * 0.5,
        currency: t.transactionCurrency,
        status: 'OPEN',
        createdAt: t.createdAt,
      }));

    const { paginatedItems, total } = paginateArray(risks, query, (r, s) => r.title.toLowerCase().includes(s.toLowerCase()));
    res.json(ApiResponseBuilder.paginated(paginatedItems, query.page, query.limit, total, req.requestId, req.correlationId, req.locale));
  }
}

export class ComplianceController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    try {
      const store = SqlitePlatformStore.getInstance();
      const rows = store.db
        .prepare(`SELECT id, jurisdiction AS countryCode, tax_type AS taxType, obligation_name AS title, period_code AS periodCode, due_date AS dueDate, status FROM e2e_compliance_obligations WHERE tenant_id = ? ORDER BY due_date ASC`)
        .all(tenantId) as any[];
      const { paginatedItems, total } = paginateArray(rows, query, (c, s) => String(c.title || '').toLowerCase().includes(s.toLowerCase()));
      res.json(ApiResponseBuilder.paginated(paginatedItems, query.page, query.limit, total, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

export class DocumentsController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    try {
      const store = SqlitePlatformStore.getInstance();
      const rows = store.db
        .prepare(`SELECT id, tenant_id AS tenantId, file_name AS fileName, document_type AS documentType, sha256_hash AS sha256, file_size_bytes AS fileSizeBytes, ocr_status AS ocrStatus, legal_hold AS legalHold, version, created_at AS createdAt FROM e2e_documents WHERE tenant_id = ? ORDER BY created_at DESC`)
        .all(tenantId) as any[];
      const { paginatedItems, total } = paginateArray(rows, query, (d, s) => String(d.fileName || '').toLowerCase().includes(s.toLowerCase()));
      res.json(ApiResponseBuilder.paginated(paginatedItems, query.page, query.limit, total, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

export class AuditLogsController {
  static list(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const query = parsePaginationQuery(req.query);
    const logs = db.auditLogs.filter((l) => l.tenantId === tenantId);
    const { paginatedItems, total } = paginateArray(logs, query, (l, s) => l.recordType.toLowerCase().includes(s.toLowerCase()) || l.action.toLowerCase().includes(s.toLowerCase()));
    res.json(ApiResponseBuilder.paginated(paginatedItems, query.page, query.limit, total, req.requestId, req.correlationId, req.locale));
  }
}

export class NotificationsController {
  static list(req: AuthenticatedRequest, res: Response) {
    const locale = req.locale || 'en';
    const tenantId = requireTenantId(req);
    const store = SqlitePlatformStore.getInstance();
    const today = new Date().toISOString().slice(0, 10);
    const rows = store.db
      .prepare(
        `SELECT id, jurisdiction, tax_type, obligation_name, period_code, due_date, status, created_at
         FROM e2e_compliance_obligations
         WHERE tenant_id = ? AND status NOT IN ('FILED', 'PAID_RECONCILED')
         ORDER BY due_date ASC
         LIMIT 50`
      )
      .all(tenantId) as any[];

    const notifs = rows.map((o) => {
      const daysUntilDue = Math.ceil((new Date(o.due_date).getTime() - new Date(today).getTime()) / 86_400_000);
      const isOverdue = daysUntilDue < 0;
      const title =
        locale === 'ar'
          ? isOverdue
            ? `تأخر موعد الالتزام الضريبي: ${o.obligation_name}`
            : `اقتراب موعد الالتزام الضريبي: ${o.obligation_name}`
          : isOverdue
            ? `Overdue Compliance Obligation: ${o.obligation_name}`
            : `Filing Deadline Approaching: ${o.obligation_name}`;
      const message =
        locale === 'ar'
          ? `${o.jurisdiction} (${o.tax_type} - ${o.period_code}) يستحق في ${o.due_date}.`
          : `${o.jurisdiction} (${o.tax_type} · ${o.period_code}) is due on ${o.due_date}.`;
      return {
        id: `notif-${o.id}`,
        title,
        message,
        severity: isOverdue ? 'CRITICAL' : daysUntilDue <= 14 ? 'HIGH' : 'INFO',
        dueDate: o.due_date,
        isRead: false,
        createdAt: o.created_at,
      };
    });

    res.json(ApiResponseBuilder.paginated(notifs, 1, 50, notifs.length, req.requestId, req.correlationId, req.locale));
  }
}

// ==============================================================================
// 15. SEGMENT 11: DETERMINISTIC TAX RULES ENGINE CONTROLLER
// ==============================================================================
export class RulesEngineController {
  static listRules(req: AuthenticatedRequest, res: Response) {
    try {
      const jurisdiction = req.query.jurisdiction as any;
      const taxType = req.query.taxType as any;
      const taxPointDate = req.query.taxPointDate as string;
      const rules = ruleRegistry.queryApplicableRules({
        jurisdiction,
        taxType,
        taxPointDate,
        includeNonPublished: req.query.includeAll === 'true',
      });
      res.json(ApiResponseBuilder.success(rules, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static getRule(req: AuthenticatedRequest, res: Response) {
    try {
      const { ruleId } = req.params;
      const version = req.query.version as string;
      const rule = ruleRegistry.getRule(ruleId, version);
      res.json(ApiResponseBuilder.success(rule, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static evaluate(req: AuthenticatedRequest, res: Response) {
    try {
      const output = rulesEngine.evaluate(req.body);
      res.json(ApiResponseBuilder.success(output, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 16. SEGMENT 12: EXPLAINABLE RISK ENGINE CONTROLLER
// ==============================================================================
export class RiskEngineController {
  static evaluateRisks(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const entityId = req.body.entityId || 'e0000000-0000-0000-0000-000000000001';
      const jurisdiction = req.body.jurisdiction || req.workspaceContext?.jurisdictionCode || 'UAE';

      const summary = riskEngine.evaluateRisks({
        ...req.body,
        tenantId,
        entityId,
        jurisdiction,
      });

      // Automatically register generated risks in the lifecycle store
      summary.risks.forEach((r) => riskLifecycleService.registerRisk(r));

      res.json(ApiResponseBuilder.success(summary, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static listRisks(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const jurisdiction = req.query.jurisdiction as string;
      const category = req.query.category as any;
      const severity = req.query.severity as any;
      const status = req.query.status as any;

      const risks = riskLifecycleService.listRisks({
        tenantId,
        jurisdiction,
        category,
        severity,
        status,
      });
      res.json(ApiResponseBuilder.success(risks, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static transitionRisk(req: AuthenticatedRequest, res: Response) {
    try {
      const { riskId } = req.params;
      const { targetStatus, ownerId, ownerName, ownerRole, resolutionNotes, remediationEvidenceId } = req.body || {};
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);

      const updated = riskLifecycleService.transitionStatus(riskId, targetStatus, actor, {
        ownerId,
        ownerName,
        ownerRole,
        resolutionNotes,
        remediationEvidenceId,
        tenantId,
      });
      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 17. SEGMENT 13: EVIDENCE GRAPH & IMMUTABLE AUDIT CONTROLLER
// ==============================================================================
export class EvidenceAuditController {
  static getTraceGraph(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const { transactionId } = req.params;
      const direction = (req.query.direction as 'DOWNSTREAM' | 'UPSTREAM') || 'DOWNSTREAM';
      const graph = evidenceGraphService.getGraphByTransactionId(transactionId, tenantId);
      if (!graph) {
        throw { statusCode: 404, code: 'NOT_FOUND', message: `Evidence graph for transaction '${transactionId}' not found.` };
      }
      const lineage = evidenceGraphService.traceLineage(graph.graphId, direction);
      res.json(ApiResponseBuilder.success({ graph, lineage }, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static verifyIntegrity(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const { graphId } = req.params;
      const result = evidenceGraphService.verifyGraphIntegrity(graphId, tenantId);
      res.json(ApiResponseBuilder.success(result, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static getLedgerLogs(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const recordId = req.query.recordId as string;
      const recordType = req.query.recordType as string;
      const action = req.query.action as any;

      const entries = immutableAuditLedger.query({
        tenantId,
        recordId,
        recordType,
        action,
      });
      res.json(ApiResponseBuilder.success(entries, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static verifyLedger(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const result = immutableAuditLedger.verifyTenantIntegrity(tenantId);
      res.json(ApiResponseBuilder.success(result, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 18. SEGMENT 14: ADVANCED WORKFLOW & TAX-SENSITIVE APPROVALS CONTROLLER
// ==============================================================================
export class WorkflowEngineController {
  static listInstances(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const instances = advancedWorkflowService.listInstances(tenantId);
      res.json(ApiResponseBuilder.success(instances, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static getInstance(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const { instanceId } = req.params;
      const instance = advancedWorkflowService.getInstance(instanceId);
      if (!instance || instance.tenantId !== tenantId) {
        throw { statusCode: 404, code: 'NOT_FOUND', message: `Workflow instance '${instanceId}' not found.` };
      }
      res.json(ApiResponseBuilder.success(instance, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static executeAction(req: AuthenticatedRequest, res: Response) {
    try {
      const { instanceId } = req.params;
      const { stepNumber, action, comments, explicitConfirmation, requestedDocumentTypes, reassignToUserId } = req.body || {};
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);

      const updated = advancedWorkflowService.executeAction({
        instanceId,
        stepNumber: Number(stepNumber) || 1,
        action,
        actor,
        comments: comments || `Action ${action} executed`,
        explicitConfirmation: Boolean(explicitConfirmation),
        requestedDocumentTypes,
        reassignToUserId,
        tenantId,
      });

      res.json(ApiResponseBuilder.success(updated, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 19. SEGMENT 14: FIRST VERTICAL SLICE ORCHESTRATION CONTROLLER
// ==============================================================================
export class VerticalSliceController {
  static execute(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const entityId = req.body.entityId || 'e0000000-0000-0000-0000-000000000001';
      const jurisdiction = req.body.jurisdiction || req.workspaceContext?.jurisdictionCode || 'UAE';

      const submitter = requireActor(req);

      const result = verticalSliceOrchestrator.execute({
        tenantId,
        entityId,
        jurisdiction,
        transaction: req.body.transaction,
        submitter,
      });

      res.json(ApiResponseBuilder.success(result, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 20. DOUBLE-ENTRY ACCOUNTING ENGINE CONTROLLER
// ==============================================================================
export class AccountingController {
  static listAccounts(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const accounts = accountingEngine.listAccounts(tenantId);
      res.json(ApiResponseBuilder.success(accounts, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static createAccount(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const account = accountingEngine.createAccount({
        tenantId,
        code: req.body?.code || '',
        nameEn: req.body?.nameEn || '',
        nameAr: req.body?.nameAr,
        type: req.body?.type || 'EXPENSE',
        actor,
      });
      res.status(201).json(ApiResponseBuilder.success(account, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static listPeriods(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const periods = accountingEngine.listPeriods(tenantId);
      res.json(ApiResponseBuilder.success(periods, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static createPeriod(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const period = accountingEngine.createPeriod({
        tenantId,
        code: req.body?.code || '',
        name: req.body?.name || '',
        startDate: req.body?.startDate || '',
        endDate: req.body?.endDate || '',
        actor,
      });
      res.status(201).json(ApiResponseBuilder.success(period, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static closePeriod(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const period = accountingEngine.closePeriod(tenantId, req.params.id, actor);
      res.json(ApiResponseBuilder.success(period, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static listJournals(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const journals = accountingEngine.listJournals(tenantId, {
        entityId: req.query.entityId as string | undefined,
        periodId: req.query.periodId as string | undefined,
        status: req.query.status as any,
      });
      res.json(ApiResponseBuilder.success(journals, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static createJournal(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const entry = accountingEngine.createJournalEntry({
        tenantId,
        entityId: req.body?.entityId || 'ENT-AE-001',
        jurisdiction: (req.body?.jurisdiction || req.workspaceContext?.jurisdictionCode || 'UAE') as GCCJurisdiction,
        periodId: req.body?.periodId || '',
        entryDate: req.body?.entryDate || new Date().toISOString().split('T')[0]!,
        currency: req.body?.currency || 'AED',
        reference: req.body?.reference || '',
        description: req.body?.description || '',
        sourceType: req.body?.sourceType || 'MANUAL',
        sourceDocumentId: req.body?.sourceDocumentId,
        lines: req.body?.lines || [],
        actor,
      });
      res.status(201).json(ApiResponseBuilder.success(entry, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static draftFromInvoice(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const entry = accountingEngine.draftJournalFromInvoice({
        tenantId,
        entityId: req.body?.entityId || 'ENT-AE-001',
        jurisdiction: (req.body?.jurisdiction || req.workspaceContext?.jurisdictionCode || 'UAE') as GCCJurisdiction,
        periodId: req.body?.periodId || '',
        invoiceDate: req.body?.invoiceDate || new Date().toISOString().split('T')[0]!,
        invoiceNumber: req.body?.invoiceNumber || '',
        supplierName: req.body?.supplierName || '',
        currency: req.body?.currency || 'AED',
        netAmount: Number(req.body?.netAmount || 0),
        vatAmount: Number(req.body?.vatAmount || 0),
        whtAmount: Number(req.body?.whtAmount || 0),
        expenseAccountCode: req.body?.expenseAccountCode,
        sourceDocumentId: req.body?.sourceDocumentId,
        actor,
      });
      res.status(201).json(ApiResponseBuilder.success(entry, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static submitJournal(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const entry = accountingEngine.submitJournal(tenantId, req.params.id, actor);
      res.json(ApiResponseBuilder.success(entry, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static approveJournal(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const entry = accountingEngine.approveJournal(tenantId, req.params.id, actor);
      res.json(ApiResponseBuilder.success(entry, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static postJournal(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const actor = requireActor(req);
      const entry = accountingEngine.postJournal(tenantId, req.params.id, actor);
      res.json(ApiResponseBuilder.success(entry, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }

  static trialBalance(req: AuthenticatedRequest, res: Response) {
    try {
      const tenantId = requireTenantId(req);
      const report = accountingEngine.getTrialBalance(tenantId, {
        entityId: req.query.entityId as string | undefined,
        periodId: req.query.periodId as string | undefined,
        currency: req.query.currency as string | undefined,
      });
      res.json(ApiResponseBuilder.success(report, req.requestId, req.correlationId, req.locale));
    } catch (e: any) {
      GlobalHttpExceptionFilter.handle(e, req, res);
    }
  }
}

// ==============================================================================
// 21. TENANT CONFIG CONTROLLER (Country Packs & Tenant Overrides)
// ==============================================================================
export class TenantConfigController {
  static getCountryPacks(_req: Request, res: Response) {
    const packs = Object.entries(COUNTRY_PACKS).map(([code, pack]) => ({
      code,
      name: pack.taxAuthorityName,
      taxAuthorityCode: pack.taxAuthorityCode,
      defaultCurrency: pack.defaultCurrency,
      enabledTaxRegimes: pack.enabledTaxRegimes,
      eInvoicingEnabled: pack.eInvoicingEnabled,
      eInvoicingStandard: pack.eInvoicingStandard,
      dataResidencyRegion: pack.dataResidencyRegion,
      requireInCountryResidency: pack.requireInCountryResidency,
      isCertified: isCountryCertified(code as GCCJurisdiction),
      version: pack.version,
    }));
    res.json(ApiResponseBuilder.success(packs, undefined, undefined, undefined));
  }

  static getTenantConfig(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const primaryCountry = jurisdictionCode3ToCode2(req.user?.effectiveJurisdiction || 'AE');
    const config = resolveTenantConfig(tenantId, primaryCountry);
    const override = getTenantOverride(tenantId);

    res.json(
      ApiResponseBuilder.success(
        {
          tenantId,
          primaryCountry,
          countryPack: config.countryPack,
          global: config.global,
          override: override || null,
          resolved: {
            locale: config.locale,
            timezone: config.timezone,
            defaultCurrency: config.defaultCurrency,
            enabledFeatures: config.enabledFeatures,
            enabledPaymentRails: config.enabledPaymentRails,
            aiProvider: config.aiProvider,
            aiModel: config.aiModel,
            adminTier: config.adminTier,
            allowedJurisdictions: config.allowedJurisdictions,
            isCountryCertified: config.isCountryCertified,
          },
        },
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }

  static setTenantConfig(req: AuthenticatedRequest, res: Response) {
    const tenantId = requireTenantId(req);
    const payload = req.body || {};
    const primaryCountry =
      (payload.primaryCountry as GCCJurisdiction) || jurisdictionCode3ToCode2(req.user?.effectiveJurisdiction || 'AE');

    const override: TenantConfigOverride = {
      tenantId,
      primaryCountry,
      locale: payload.locale,
      timezone: payload.timezone,
      defaultCurrency: payload.defaultCurrency,
      enabledTaxRegimes: payload.enabledTaxRegimes,
      enabledFeatures: payload.enabledFeatures,
      enabledPaymentRails: payload.enabledPaymentRails,
      complianceRules: payload.complianceRules,
      aiProvider: payload.aiProvider,
      aiModel: payload.aiModel,
      adminTier: payload.adminTier,
      customBranding: payload.customBranding,
      allowedJurisdictions: payload.allowedJurisdictions ?? [primaryCountry],
      updatedAt: new Date().toISOString(),
      updatedBy: req.user?.id,
    };

    setTenantOverride(override);

    const config = resolveTenantConfig(tenantId, primaryCountry);
    res.status(201).json(
      ApiResponseBuilder.success(
        {
          tenantId,
          primaryCountry,
          resolved: {
            locale: config.locale,
            timezone: config.timezone,
            defaultCurrency: config.defaultCurrency,
            enabledFeatures: config.enabledFeatures,
            enabledPaymentRails: config.enabledPaymentRails,
            aiProvider: config.aiProvider,
            aiModel: config.aiModel,
            adminTier: config.adminTier,
            allowedJurisdictions: config.allowedJurisdictions,
            isCountryCertified: config.isCountryCertified,
          },
        },
        req.requestId,
        req.correlationId,
        req.locale
      )
    );
  }
}


