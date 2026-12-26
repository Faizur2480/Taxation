import {
  IEntitlementService,
  TenantEntitlementSnapshot,
} from '../../../../packages/domain-contracts/src';
import { SqlitePlatformStore } from '../persistence/SqlitePlatformStore';
import { RBAC_MODULE_CATALOGUE } from '../modules/e2e/rbac.catalogue';

/**
 * Central Entitlement Service (AR-5).
 * Single authoritative entry point for tenant module subscription checks and updates.
 */
export class EntitlementService implements IEntitlementService {
  constructor(private readonly store: SqlitePlatformStore) {}

  private get db() {
    return this.store.db;
  }

  public ensureTenantSubscriptions(tenantId: string): void {
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM rbac_tenant_module_subscriptions WHERE tenant_id = ?`)
      .get(tenantId) as { cnt: number } | undefined;
    if ((countRow?.cnt || 0) >= RBAC_MODULE_CATALOGUE.length) return;

    const tenant = this.db
      .prepare(`SELECT id, subscription_tier FROM e2e_tenants WHERE id = ?`)
      .get(tenantId) as { id: string; subscription_tier?: string } | undefined;
    if (!tenant) return;

    const now = new Date().toISOString();
    const tier = tenant.subscription_tier || 'ENTERPRISE';
    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO rbac_tenant_module_subscriptions (id, tenant_id, module_id, is_subscribed, tier, updated_by, updated_at)
       VALUES (?, ?, ?, 1, ?, 'system-lazy-init', ?)`
    );
    for (const m of RBAC_MODULE_CATALOGUE) {
      stmt.run(`sub-${tenantId}-${m.id}`, tenantId, m.id, tier, now);
    }
  }

  public getSubscribedModules(tenantId: string): Set<string> {
    this.ensureTenantSubscriptions(tenantId);
    const rows = this.db
      .prepare(`SELECT module_id, is_subscribed FROM rbac_tenant_module_subscriptions WHERE tenant_id = ?`)
      .all(tenantId) as Array<{ module_id: string; is_subscribed: number }>;
    return new Set(rows.filter((r) => r.is_subscribed === 1).map((r) => r.module_id));
  }

  public isModuleSubscribed(tenantId: string, moduleId: string): boolean {
    this.ensureTenantSubscriptions(tenantId);
    const row = this.db
      .prepare(`SELECT is_subscribed FROM rbac_tenant_module_subscriptions WHERE tenant_id = ? AND module_id = ?`)
      .get(tenantId, moduleId) as { is_subscribed: number } | undefined;
    return Boolean(row && row.is_subscribed === 1);
  }

  public setModuleSubscription(
    tenantId: string,
    moduleId: string,
    isSubscribed: boolean,
    updatedBy: string,
    overrideTier?: string
  ): void {
    const now = new Date().toISOString();
    const tenant = this.db
      .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
      .get(tenantId) as { subscription_tier?: string } | undefined;
    const tier = overrideTier || tenant?.subscription_tier || 'ENTERPRISE';
    this.db
      .prepare(
        `INSERT INTO rbac_tenant_module_subscriptions (id, tenant_id, module_id, is_subscribed, tier, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(tenant_id, module_id)
         DO UPDATE SET is_subscribed = excluded.is_subscribed, tier = excluded.tier, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      )
      .run(`sub-${tenantId}-${moduleId}`, tenantId, moduleId, isSubscribed ? 1 : 0, tier, updatedBy, now);
  }

  public getTenantEntitlementSnapshot(tenantId: string): TenantEntitlementSnapshot | null {
    const tenant = this.db
      .prepare(`SELECT id, subscription_tier, operating_model, status FROM e2e_tenants WHERE id = ?`)
      .get(tenantId) as
      | { id: string; subscription_tier?: string; operating_model?: string; status?: string }
      | undefined;
    if (!tenant) return null;
    const subscribedModules = Array.from(this.getSubscribedModules(tenantId)).sort();
    return {
      tenantId: tenant.id,
      planTier: tenant.subscription_tier || 'ENTERPRISE',
      operatingModel:
        tenant.operating_model === 'CONSULTANCY' ? 'CONSULTANCY' : 'SELF_SERVICE_CORPORATE',
      status: tenant.status || 'ACTIVE',
      subscribedModules,
    };
  }
}
