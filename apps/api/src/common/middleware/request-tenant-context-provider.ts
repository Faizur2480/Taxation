import type { AuthenticatedRequest } from './auth-tenant.middleware';
import type { TenantContextProvider } from '../../../../../packages/database/src/repositories/tenant-context';
import type { TenantContext } from '../../../../../packages/types/src';

/**
 * RequestTenantContextProvider adapts an Express AuthenticatedRequest's
 * tenantContext (built by auth-tenant.middleware) into the canonical
 * TenantContextProvider seam used by repositories.
 *
 * Never trusts client-supplied tenant or jurisdiction values; all context is
 * derived from the authenticated JWT subject and persisted role assignments
 * by the middleware.
 */
export class RequestTenantContextProvider implements TenantContextProvider {
  constructor(private readonly req: AuthenticatedRequest) {}

  resolveContext(): TenantContext {
    const ctx = this.req.tenantContext;
    if (!ctx) {
      throw {
        statusCode: 401,
        code: 'TENANT_CONTEXT_MISSING',
        message: 'No tenant context resolved for this request. Authentication is required.',
      };
    }
    return ctx;
  }

  resolveWorkspaceContext(
    userId: string,
    tenantId: string,
    requestedJurisdictionId?: string,
  ): import('../../../../../packages/types/src').WorkspaceContext {
    const ctx = this.req.workspaceContext;
    if (!ctx) {
      throw {
        statusCode: 401,
        code: 'WORKSPACE_CONTEXT_MISSING',
        message: 'No workspace context resolved for this request.',
      };
    }
    return ctx;
  }
}
