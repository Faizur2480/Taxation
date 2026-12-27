import type { Request, Response, NextFunction } from 'express';
import { JwtService } from '../../../../../packages/auth/src/jwt/JwtService';
import { DatabaseEngine } from '../../../../../packages/database/src/engine/DatabaseEngine';
import { TenantContext, AppRole, PermissionCode, WorkspaceContext, GCCJurisdiction } from '../../../../../packages/types/src';
import { AuthorizationService } from '../../../../../packages/auth/src/rbac/AuthorizationService';
import type {
  GlobalCoreConfig,
  ResolvedTenantConfig,
  CountryPack,
} from '../../../../../packages/config/src';
import {
  resolveTenantConfig,
  isFeatureEnabled,
  getAIProviderForTenant,
  jurisdictionCode3ToCode2,
} from '../../../../../packages/config/src';

const jwtService = new JwtService();
const db = DatabaseEngine.getInstance();
const authService = AuthorizationService.getInstance();

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    fullName: string;
    tenantId: string;
    roles: AppRole[];
    permissions: PermissionCode[];
    effectiveJurisdiction: string;
    isSuperAdmin: boolean;
  };
  workspaceContext?: WorkspaceContext;
  tenantContext?: TenantContext;
  requestId?: string;
  correlationId?: string;
  locale?: 'en' | 'ar';
  tenantConfig?: {
    countryPack: CountryPack;
    global: GlobalCoreConfig;
    enabledFeatures: Record<string, boolean>;
    aiProvider: ReturnType<typeof getAIProviderForTenant>;
    primaryCountry: GCCJurisdiction;
  };
}

/**
 * Extracts and verifies JWT from Bearer Authorization header.
 * Derives trusted User, Tenant, and Jurisdiction Context strictly from the database and AuthorizationService.
 * Never trusts frontend-supplied roles or arbitrary jurisdiction requests without validation.
 */
export function authenticateAndResolveTenantContext(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  // Generate Request & Correlation IDs
  req.requestId = req.requestId || (req.headers['x-request-id'] as string) || `req-${Date.now()}`;
  req.correlationId = req.correlationId || (req.headers['x-correlation-id'] as string) || `corr-${Date.now()}`;
  req.locale = (req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // For unauthenticated public endpoints (like login / health), allow through
    return next();
  }

  const token = authHeader.substring(7).trim();
  const verification = jwtService.verify(token);

  if (!verification.valid || !verification.payload) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: verification.error || 'Invalid or expired Bearer access token',
        statusCode: 401,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      },
    });
  }

  const payload = verification.payload;
  const user = db.users.get(payload.sub);

  if (!user || !user.isActive) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'User account is inactive or no longer exists',
        statusCode: 401,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      },
    });
  }

  // Requested jurisdiction from headers or query parameters (REQUESTED context, not granted authority!)
  const requestedJurisdiction =
    (req.headers['x-jurisdiction-id'] as string) ||
    (req.headers['x-jurisdiction'] as string) ||
    (req.query.jurisdiction as string) ||
    undefined;

  try {
    // Authorize and resolve workspace context
    const workspaceCtx = authService.resolveWorkspaceContext(user.id, payload.tenantId, requestedJurisdiction);

    req.workspaceContext = workspaceCtx;

    // Resolve tenant configuration (country pack + feature flags + AI provider)
    // Precedence: tenant override > country pack > global core.
    const primaryCountry = jurisdictionCode3ToCode2(workspaceCtx.jurisdictionCode);
    const tenantConfig = resolveTenantConfig(payload.tenantId, primaryCountry);

    req.tenantConfig = {
      countryPack: tenantConfig.countryPack,
      global: tenantConfig.global,
      enabledFeatures: tenantConfig.enabledFeatures,
      aiProvider: getAIProviderForTenant(payload.tenantId, primaryCountry, tenantConfig.aiProvider),
      primaryCountry,
    };

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId: payload.tenantId,
      roles: [workspaceCtx.role],
      permissions: workspaceCtx.permissions,
      effectiveJurisdiction: workspaceCtx.jurisdictionCode,
      isSuperAdmin: workspaceCtx.isSuperAdmin,
    };

    req.tenantContext = {
      tenantId: payload.tenantId,
      organizationId: payload.tenantId,
      legalEntityId: '',
      jurisdictionId: workspaceCtx.jurisdictionCode,
      userId: user.id,
      userRole: workspaceCtx.role,
      userPermissions: workspaceCtx.permissions,
      correlationId: req.correlationId,
      isAuditorReadOnly: workspaceCtx.role === 'AUDITOR',
    };

    next();
  } catch (err: any) {
    const statusCode = err?.statusCode || 403;
    const errorCode = err?.code || 'JURISDICTION_ACCESS_DENIED';

    return res.status(statusCode).json({
      success: false,
      error: {
        code: errorCode,
        message: err?.message || 'Access Denied to requested jurisdiction',
        statusCode,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      },
    });
  }
}

/**
 * Middleware requiring active authentication
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || !req.workspaceContext) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication is required to access this resource',
        statusCode: 401,
        correlationId: req.correlationId || `corr-${Date.now()}`,
        timestamp: new Date().toISOString(),
      },
    });
  }
  next();
}

/**
 * Middleware requiring specific permission code in the active jurisdiction
 */
export function requirePermission(permission: PermissionCode) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !req.workspaceContext) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication is required',
          statusCode: 401,
          correlationId: req.correlationId || `corr-${Date.now()}`,
          timestamp: new Date().toISOString(),
        },
      });
    }

    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'PERMISSION_DENIED',
          message: `Forbidden: Action requires '${permission}' permission in active jurisdiction '${req.user.effectiveJurisdiction}'`,
          statusCode: 403,
          correlationId: req.correlationId || `corr-${Date.now()}`,
          timestamp: new Date().toISOString(),
        },
      });
    }

    next();
  };
}
