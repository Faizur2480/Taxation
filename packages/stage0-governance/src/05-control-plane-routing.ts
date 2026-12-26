/**
 * Deliverable 5: Control-Plane Routing Contract (Executable Typed Module)
 *
 * Implements:
 * - Correction #2: Entity-level routing by (tenant_id, legal_entity_id, jurisdiction_code)
 *   supporting OQ-03-02 Option B (one global tenant_id across multiple cells).
 * - Correction #3: Trusted server-side JWT & routing verification; client-supplied
 *   cell_id values are strictly ignored/rejected.
 * - Migration state machine (ACTIVE | MIGRATING | SUSPENDED) with atomic
 *   routing_version bump on cutover.
 */

import type { GccJurisdiction } from './01-global-assumptions.ts';

export type RoutingStatus = 'ACTIVE' | 'MIGRATING' | 'SUSPENDED';

export interface EntityCellBinding {
  readonly tenantId: string;
  readonly legalEntityId: string;
  readonly jurisdictionCode: GccJurisdiction;
  readonly cellId: string;
  readonly cellBaseUrl: string;
  readonly deploymentTier: 'DEDICATED' | 'SHARED';
  readonly routingStatus: RoutingStatus;
  readonly routingVersion: number;
  readonly trustedKid: string;
}

export interface TrustedJwtClaims {
  readonly sub: string;
  readonly tenant_id: string;
  readonly cell_id: string;
  readonly legal_entity_ids: readonly string[];
  readonly jurisdiction_scope: readonly GccJurisdiction[];
  readonly routing_version: number;
  readonly kid: string;
  readonly exp: number; // epoch seconds
}

export interface CellServerConfig {
  readonly cellId: string;
  readonly jurisdictionCodes: readonly GccJurisdiction[];
  readonly trustedKids: readonly string[];
}

export interface RoutingResolution {
  readonly ok: boolean;
  readonly httpStatus: 200 | 401 | 403 | 404 | 503;
  readonly errorCode?:
    | 'ENTITY_BINDING_NOT_FOUND'
    | 'CELL_MIGRATING'
    | 'TENANT_SUSPENDED'
    | 'CLIENT_CELL_OVERRIDE_REJECTED'
    | 'UNTRUSTED_SIGNING_KEY'
    | 'TOKEN_EXPIRED'
    | 'CELL_MISMATCH'
    | 'ENTITY_NOT_IN_TOKEN_SCOPE'
    | 'JURISDICTION_NOT_IN_TOKEN_SCOPE'
    | 'STALE_ROUTING_VERSION';
  readonly cellId?: string;
  readonly cellBaseUrl?: string;
  readonly routingVersion?: number;
  readonly pgSessionBindings?: {
    readonly appCurrentTenantId: string;
    readonly appCurrentJurisdiction: GccJurisdiction;
  };
  readonly retryAfterSeconds?: number;
}

/**
 * In-memory authoritative control-plane routing registry for deterministic
 * validation and unit testing. Stores zero business payloads or PII.
 */
export class ControlPlaneRoutingRegistry {
  private readonly bindings = new Map<string, EntityCellBinding>();

  private static makeKey(tenantId: string, legalEntityId: string, jurisdictionCode: GccJurisdiction): string {
    return `${tenantId}::${legalEntityId}::${jurisdictionCode}`;
  }

  registerBinding(binding: EntityCellBinding): void {
    const key = ControlPlaneRoutingRegistry.makeKey(
      binding.tenantId,
      binding.legalEntityId,
      binding.jurisdictionCode,
    );
    this.bindings.set(key, { ...binding });
  }

  getBinding(
    tenantId: string,
    legalEntityId: string,
    jurisdictionCode: GccJurisdiction,
  ): EntityCellBinding | undefined {
    return this.bindings.get(
      ControlPlaneRoutingRegistry.makeKey(tenantId, legalEntityId, jurisdictionCode),
    );
  }

  /**
   * List all distinct cells serving a global tenant (OQ-03-02 Option B).
   */
  getCellsForTenant(tenantId: string): readonly string[] {
    const cells = new Set<string>();
    for (const b of this.bindings.values()) {
      if (b.tenantId === tenantId) cells.add(b.cellId);
    }
    return [...cells];
  }

  /**
   * Transition an entity binding to a new cell during shared-to-dedicated cutover.
   * Atomically increments routingVersion to force JWT re-issuance.
   */
  cutoverEntityCell(params: {
    readonly tenantId: string;
    readonly legalEntityId: string;
    readonly jurisdictionCode: GccJurisdiction;
    readonly newCellId: string;
    readonly newCellBaseUrl: string;
    readonly newDeploymentTier: 'DEDICATED' | 'SHARED';
    readonly newTrustedKid: string;
  }): EntityCellBinding {
    const existing = this.getBinding(params.tenantId, params.legalEntityId, params.jurisdictionCode);
    if (!existing) {
      throw new Error('Cannot cut over non-existent entity binding.');
    }
    const updated: EntityCellBinding = {
      ...existing,
      cellId: params.newCellId,
      cellBaseUrl: params.newCellBaseUrl,
      deploymentTier: params.newDeploymentTier,
      trustedKid: params.newTrustedKid,
      routingStatus: 'ACTIVE',
      routingVersion: existing.routingVersion + 1,
    };
    this.registerBinding(updated);
    return updated;
  }

  /**
   * Correction #2: Resolve cell strictly from (tenant_id, legal_entity_id, jurisdiction_code).
   */
  resolveEntityCell(
    tenantId: string,
    legalEntityId: string,
    jurisdictionCode: GccJurisdiction,
    clientSuppliedCellId?: string,
  ): RoutingResolution {
    const binding = this.getBinding(tenantId, legalEntityId, jurisdictionCode);
    if (!binding) {
      return { ok: false, httpStatus: 404, errorCode: 'ENTITY_BINDING_NOT_FOUND' };
    }

    // Correction #3: Never trust client-supplied cell_id headers/params/body.
    if (clientSuppliedCellId && clientSuppliedCellId !== binding.cellId) {
      return { ok: false, httpStatus: 403, errorCode: 'CLIENT_CELL_OVERRIDE_REJECTED' };
    }

    if (binding.routingStatus === 'SUSPENDED') {
      return { ok: false, httpStatus: 403, errorCode: 'TENANT_SUSPENDED' };
    }
    if (binding.routingStatus === 'MIGRATING') {
      return {
        ok: false,
        httpStatus: 503,
        errorCode: 'CELL_MIGRATING',
        retryAfterSeconds: 30,
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      cellId: binding.cellId,
      cellBaseUrl: binding.cellBaseUrl,
      routingVersion: binding.routingVersion,
    };
  }

  /**
   * Correction #3: Cell-edge JWT verification. Validates cell binding strictly
   * against verified JWT claims, trusted cell signing keys, and authoritative
   * server-side routing state — never client-supplied values.
   */
  verifyRequestAtCell(params: {
    readonly serverConfig: CellServerConfig;
    readonly verifiedClaims: TrustedJwtClaims;
    readonly requestedLegalEntityId: string;
    readonly requestedJurisdiction: GccJurisdiction;
    readonly nowEpochSeconds: number;
    readonly clientSuppliedCellIdHeader?: string;
  }): RoutingResolution {
    const {
      serverConfig,
      verifiedClaims,
      requestedLegalEntityId,
      requestedJurisdiction,
      nowEpochSeconds,
      clientSuppliedCellIdHeader,
    } = params;

    if (verifiedClaims.exp <= nowEpochSeconds) {
      return { ok: false, httpStatus: 401, errorCode: 'TOKEN_EXPIRED' };
    }
    if (!serverConfig.trustedKids.includes(verifiedClaims.kid)) {
      return { ok: false, httpStatus: 401, errorCode: 'UNTRUSTED_SIGNING_KEY' };
    }
    if (clientSuppliedCellIdHeader && clientSuppliedCellIdHeader !== serverConfig.cellId) {
      return { ok: false, httpStatus: 403, errorCode: 'CLIENT_CELL_OVERRIDE_REJECTED' };
    }
    if (verifiedClaims.cell_id !== serverConfig.cellId) {
      return { ok: false, httpStatus: 403, errorCode: 'CELL_MISMATCH' };
    }
    if (!serverConfig.jurisdictionCodes.includes(requestedJurisdiction)) {
      return { ok: false, httpStatus: 403, errorCode: 'CELL_MISMATCH' };
    }
    if (!verifiedClaims.legal_entity_ids.includes(requestedLegalEntityId)) {
      return { ok: false, httpStatus: 403, errorCode: 'ENTITY_NOT_IN_TOKEN_SCOPE' };
    }
    if (!verifiedClaims.jurisdiction_scope.includes(requestedJurisdiction)) {
      return { ok: false, httpStatus: 403, errorCode: 'JURISDICTION_NOT_IN_TOKEN_SCOPE' };
    }

    const binding = this.getBinding(
      verifiedClaims.tenant_id,
      requestedLegalEntityId,
      requestedJurisdiction,
    );
    if (!binding) {
      return { ok: false, httpStatus: 404, errorCode: 'ENTITY_BINDING_NOT_FOUND' };
    }
    if (binding.cellId !== serverConfig.cellId) {
      return { ok: false, httpStatus: 403, errorCode: 'CELL_MISMATCH' };
    }
    if (binding.routingStatus === 'MIGRATING') {
      return { ok: false, httpStatus: 503, errorCode: 'CELL_MIGRATING', retryAfterSeconds: 30 };
    }
    if (binding.routingStatus === 'SUSPENDED') {
      return { ok: false, httpStatus: 403, errorCode: 'TENANT_SUSPENDED' };
    }
    if (verifiedClaims.routing_version < binding.routingVersion) {
      return { ok: false, httpStatus: 401, errorCode: 'STALE_ROUTING_VERSION' };
    }

    return {
      ok: true,
      httpStatus: 200,
      cellId: serverConfig.cellId,
      cellBaseUrl: binding.cellBaseUrl,
      routingVersion: binding.routingVersion,
      pgSessionBindings: {
        appCurrentTenantId: verifiedClaims.tenant_id,
        appCurrentJurisdiction: requestedJurisdiction,
      },
    };
  }
}
