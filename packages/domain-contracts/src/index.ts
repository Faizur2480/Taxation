/**
 * @gcc-tax/domain-contracts
 * Authoritative Stage 03 shared contracts, domain ownership map, event standards,
 * central entitlement interface (AR-5), plugin sandbox contract (AR-3), and
 * deterministic tax rule-pack contracts (AR-6).
 */

import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO } from '../../types/src';

// ============================================================================
// 1. Tax Engine & Country-Pack Contracts (AR-6)
// ============================================================================

export interface IJurisdictionRulePack {
  readonly jurisdictionCode: GCCJurisdiction;
  readonly rulePackVersion: string;
  readonly effectiveFrom: string; // ISO date
  readonly effectiveTo?: string; // ISO date
  readonly authorityName: string;
  readonly authorityShort: string;
  readonly portalName: string;
  readonly standardVATRate: number;
  readonly primaryCITRate: string;

  /**
   * Pre-check a transaction payload deterministically against this jurisdiction's tax laws.
   */
  evaluateTransaction(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO;

  /**
   * Check for Permanent Establishment (PE) threshold risks under local law and double tax treaties.
   */
  evaluatePERisk(payload: TransactionPayloadDTO): { hasPERisk: boolean; details?: string };

  /**
   * Returns statutory documentary evidence requirements for a given transaction category.
   */
  getRequiredEvidenceTypes(category: string, isCrossBorder: boolean): string[];
}

export interface ITaxEngineService {
  registerRulePack(rulePack: IJurisdictionRulePack): void;
  getRulePack(jurisdiction: GCCJurisdiction): IJurisdictionRulePack;
  evaluate(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO;
}

// ============================================================================
// 2. Domain Ownership Registry (Step 3.3 & 3.6 — single owner per domain)
// ============================================================================

import type { DomainId } from './stage02-requirements';
export type { DomainId };

export interface DomainOwnershipSpec {
  domain: DomainId;
  ownerAgent: string;
  ownedEntities: string[];
  packageOrModulePath: string;
}

export const DOMAIN_OWNERSHIP_REGISTRY: Record<DomainId, DomainOwnershipSpec> = {
  identity: {
    domain: 'identity',
    ownerAgent: 'A5',
    ownedEntities: ['e2e_users', 'e2e_sessions', 'e2e_refresh_tokens', 'e2e_password_resets'],
    packageOrModulePath: 'packages/auth',
  },
  tenancy: {
    domain: 'tenancy',
    ownerAgent: 'A5',
    ownedEntities: ['e2e_tenants', 'e2e_memberships', 'e2e_companies', 'e2e_legal_entities'],
    packageOrModulePath: 'apps/api/src/modules/e2e/organizations.router.ts',
  },
  audit: {
    domain: 'audit',
    ownerAgent: 'A9',
    ownedEntities: ['e2e_audit_logs', 'evidence_links'],
    packageOrModulePath: 'packages/evidence-audit',
  },
  entitlements: {
    domain: 'entitlements',
    ownerAgent: 'A12',
    ownedEntities: ['rbac_tenant_module_subscriptions'],
    packageOrModulePath: 'apps/api/src/services/EntitlementService.ts',
  },
  client: {
    domain: 'client',
    ownerAgent: 'A6',
    ownedEntities: ['e2e_clients', 'e2e_client_cases', 'e2e_engagements'],
    packageOrModulePath: 'packages/company-entity',
  },
  tax: {
    domain: 'tax',
    ownerAgent: 'A8',
    ownedEntities: ['governed_tax_rules', 'tax_calculations', 'e2e_tax_assessments'],
    packageOrModulePath: 'services/tax-engine',
  },
  advisory: {
    domain: 'advisory',
    ownerAgent: 'A8',
    ownedEntities: ['e2e_ai_operation_logs', 'e2e_regulatory_sources'],
    packageOrModulePath: 'packages/ai-rag-orchestrator',
  },
  billing: {
    domain: 'billing',
    ownerAgent: 'A12',
    ownedEntities: ['e2e_consultancy_invoices', 'e2e_ap_bills', 'e2e_ar_invoices', 'e2e_bank_accounts'],
    packageOrModulePath: 'packages/transaction-engine',
  },
  workflow: {
    domain: 'workflow',
    ownerAgent: 'A6',
    ownedEntities: ['e2e_workflows', 'e2e_approvals', 'e2e_tasks', 'e2e_timesheets'],
    packageOrModulePath: 'packages/workflow-engine',
  },
  documents: {
    domain: 'documents',
    ownerAgent: 'A10',
    ownedEntities: ['e2e_documents', 'e2e_document_versions'],
    packageOrModulePath: 'packages/document-intelligence',
  },
  plugins: {
    domain: 'plugins',
    ownerAgent: 'A10',
    ownedEntities: ['e2e_integrations'],
    packageOrModulePath: 'packages/enterprise-integrations',
  },
  reporting: {
    domain: 'reporting',
    ownerAgent: 'A6',
    ownedEntities: ['e2e_reports'],
    packageOrModulePath: 'packages/reporting-engine',
  },
  notifications: {
    domain: 'notifications',
    ownerAgent: 'A10',
    ownedEntities: ['e2e_notifications', 'e2e_notification_preferences'],
    packageOrModulePath: 'packages/notifications',
  },
};

// ============================================================================
// 3. Central Entitlement Service Contract (AR-5)
// ============================================================================

export interface TenantEntitlementSnapshot {
  tenantId: string;
  planTier: string;
  operatingModel: 'CONSULTANCY' | 'SELF_SERVICE_CORPORATE';
  status: string;
  subscribedModules: string[];
}

export interface IEntitlementService {
  ensureTenantSubscriptions(tenantId: string): void;
  getSubscribedModules(tenantId: string): Set<string>;
  isModuleSubscribed(tenantId: string, moduleId: string): boolean;
  setModuleSubscription(
    tenantId: string,
    moduleId: string,
    isSubscribed: boolean,
    updatedBy: string
  ): void;
  getTenantEntitlementSnapshot(tenantId: string): TenantEntitlementSnapshot | null;
}

// ============================================================================
// 4. Plugin Sandbox Contract (AR-3 — zero direct DB access)
// ============================================================================

export type PluginCapabilityPermission =
  | 'erp.invoices.read'
  | 'erp.journals.write'
  | 'accounting.coa.read'
  | 'gov.tax.submit'
  | 'webhook.emit';

export interface PluginSandboxExecutionContext {
  tenantId: string;
  correlationId: string;
  grantedCapabilities: PluginCapabilityPermission[];
  directDatabaseAccess: false; // Enforced false by AR-3
}

export interface IPluginSandboxContract {
  readonly pluginId: string;
  readonly manifestVersion: string;
  executeInSandbox<TInput, TOutput>(
    ctx: PluginSandboxExecutionContext,
    capability: PluginCapabilityPermission,
    payload: TInput
  ): Promise<{ ok: boolean; data?: TOutput; error?: string }>;
}

// ============================================================================
// 5. Event & Messaging Contract (Step 3.7)
// ============================================================================

export interface IDomainEventEnvelope<TPayload = Record<string, unknown>> {
  eventId: string;
  eventName: `${DomainId}.${string}.${string}`;
  schemaVersion: string;
  occurredAt: string; // ISO-8601 UTC
  tenantId: string;
  correlationId: string;
  idempotencyKey: string;
  payload: TPayload;
}

export interface IEventBusContract {
  publish<TPayload>(event: IDomainEventEnvelope<TPayload>): Promise<void>;
  deadLetterPolicy: {
    maxRetries: number;
    backoffMs: number;
    dlqTopic: string;
  };
}

// ============================================================================
// 6. Audit Evidence Contract (AR-7)
// ============================================================================

export interface IAuditEvidenceRecord {
  tenantId: string;
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown>;
}

export * from './stage02-requirements';
