import { SqlitePlatformStore } from '../../persistence/SqlitePlatformStore';
import {
  ALL_GCC_COUNTRIES,
  GccCountryCode,
  LEGACY_ROLE_BRIDGE_MAP,
  RBAC_MODULE_CATALOGUE,
} from './rbac.catalogue';

export type RbacOverrideType = 'CLIENT_DATA_ACCESS' | 'SOD_SELF_APPROVAL';

export interface ActiveRoleAssignment {
  assignmentId: string;
  userId: string;
  tenantId: string;
  countryCode: string; // 'ALL' | 'AE' | 'SA' | 'QA' | 'BH' | 'OM' | 'KW'
  roleId: string;
  roleCode: string;
  roleNameEn: string;
  roleNameAr: string;
  roleType: 'PLATFORM' | 'COUNTRY';
  roleCategory: 'PLATFORM' | 'FIRM' | 'CLIENT';
  scopeType: 'GLOBAL' | 'TENANT' | 'COUNTRY' | 'CLIENT' | 'ENGAGEMENT';
  source: 'EXPLICIT_ASSIGNMENT' | 'LEGACY_BRIDGE';
  expiresAt: string | null;
}

export interface EffectiveAccessResult {
  userId: string;
  tenantId: string;
  countryCode: string;
  isPlatformSuperAdmin: boolean;
  isFirmAdminCountries: GccCountryCode[];
  hasClientDataOverride: boolean;
  roles: ActiveRoleAssignment[];
  permissions: string[];
  enabledModules: string[];
  authorizedRoutes: string[];
  clientScope: {
    mode: 'ALL_COUNTRY' | 'ASSIGNED' | 'NONE';
    clientIds: string[];
    engagementIds: string[];
  };
}

export interface PermissionCheckResult {
  allowed: boolean;
  reason: string;
  scopeMode: 'PLATFORM' | 'ALL_COUNTRY' | 'ASSIGNED' | 'NONE' | 'OVERRIDE';
  overrideId?: string;
}

export interface SodCheckResult {
  allowed: boolean;
  reason: string;
  overrideUsed: boolean;
  overrideId?: string;
}

const CONFIDENTIAL_CLIENT_MODULE_PREFIXES = new Set([
  'clients',
  'client_onboarding',
  'kyc',
  'client_groups',
  'engagements',
  'service_requests',
  'vat',
  'cit',
  'zakat',
  'excise',
  'tp',
  'returns',
  'filing',
  'assessments',
  'penalties',
  'invoices',
  'payments',
  'expenses',
  'receivables',
  'documents',
  'evidence',
  'doc_approvals',
  'advisory_requests',
  'cases',
  'recommendations',
  'correspondence',
  'client_reports',
  'tax_reports',
]);

export function moduleIdToPermissionPrefix(moduleId: string): string {
  return moduleId.startsWith('platform_') ? `platform.${moduleId.slice('platform_'.length)}` : moduleId;
}

export function permissionCodeToModuleId(permissionCode: string): string {
  if (permissionCode.startsWith('platform.')) {
    const parts = permissionCode.split('.');
    return parts.length >= 2 ? `platform_${parts[1]}` : permissionCode;
  }
  return permissionCode.split('.')[0];
}

export function isValidCountryCode(code: string): code is GccCountryCode {
  return (ALL_GCC_COUNTRIES as string[]).includes(code);
}

export class RbacPermissionEngine {
  constructor(private readonly store: SqlitePlatformStore) {}

  private get db() {
    return this.store.db;
  }

  /**
   * Ensures a tenant created after migration 006 has default subscription rows.
   * Non-destructive: uses INSERT OR IGNORE so existing toggles are never overwritten.
   */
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

  public isConfidentialClientModule(moduleId: string): boolean {
    return CONFIDENTIAL_CLIENT_MODULE_PREFIXES.has(moduleId);
  }

  /** Returns active, unexpired Platform Super Admin assignment status. */
  public isPlatformSuperAdmin(userId: string, legacyRole?: string): boolean {
    if (legacyRole === 'SUPER_ADMIN') return true;
    const now = new Date().toISOString();
    const row = this.db
      .prepare(
        `SELECT 1 AS ok
         FROM rbac_user_role_assignments ura
         JOIN rbac_platform_roles pr ON pr.id = ura.role_id
         WHERE ura.user_id = ?
           AND ura.role_type = 'PLATFORM'
           AND pr.role_code = 'PLATFORM_SUPER_ADMIN'
           AND ura.status = 'ACTIVE'
           AND ura.deleted_at IS NULL
           AND (ura.expires_at IS NULL OR ura.expires_at > ?)
         LIMIT 1`
      )
      .get(userId, now) as { ok?: number } | undefined;
    return Boolean(row?.ok);
  }

  /** Finds an active, unexpired audited override for this user & tenant. */
  public getActiveOverride(
    tenantId: string,
    userId: string,
    overrideType: RbacOverrideType,
    targetType?: string,
    targetId?: string
  ): { id: string; target_type: string; target_id: string | null; expires_at: string; reason: string } | null {
    const now = new Date().toISOString();
    const rows = this.db
      .prepare(
        `SELECT id, target_type, target_id, expires_at, reason
         FROM rbac_sensitive_access_overrides
         WHERE tenant_id = ?
           AND user_id = ?
           AND override_type = ?
           AND is_active = 1
           AND expires_at > ?
         ORDER BY created_at DESC`
      )
      .all(tenantId, userId, overrideType, now) as Array<{
      id: string;
      target_type: string;
      target_id: string | null;
      expires_at: string;
      reason: string;
    }>;

    for (const r of rows) {
      if (r.target_type === 'ALL' || !r.target_id) return r;
      if (targetType && targetId && r.target_type === targetType && r.target_id === targetId) return r;
      if (!targetType && !targetId) return r;
    }
    return null;
  }

  /**
   * Lists active role assignments for a user in a tenant.
   * If the user has zero explicit `rbac_user_role_assignments` rows in this tenant,
   * falls back non-destructively via `LEGACY_ROLE_BRIDGE_MAP` so pre-existing logins continue working.
   */
  public getUserAssignments(
    userId: string,
    tenantId: string,
    legacyRole?: string,
    countryFilter?: string
  ): ActiveRoleAssignment[] {
    const now = new Date().toISOString();
    const explicitRows = this.db
      .prepare(
        `SELECT ura.id, ura.user_id, ura.tenant_id, ura.country_code, ura.role_id, ura.role_type, ura.scope_type, ura.expires_at,
                COALESCE(pr.role_code, cr.role_code) AS role_code,
                COALESCE(pr.name_en, cr.name_en) AS role_name_en,
                COALESCE(pr.name_ar, cr.name_ar) AS role_name_ar,
                COALESCE(CASE WHEN ura.role_type = 'PLATFORM' THEN 'PLATFORM' ELSE cr.role_category END, 'FIRM') AS role_category
         FROM rbac_user_role_assignments ura
         LEFT JOIN rbac_platform_roles pr ON ura.role_type = 'PLATFORM' AND pr.id = ura.role_id
         LEFT JOIN rbac_country_roles cr ON ura.role_type = 'COUNTRY' AND cr.id = ura.role_id AND cr.deleted_at IS NULL AND cr.is_active = 1
         WHERE ura.user_id = ?
           AND ura.tenant_id = ?
           AND ura.status = 'ACTIVE'
           AND ura.deleted_at IS NULL
           AND (ura.expires_at IS NULL OR ura.expires_at > ?)
           AND (pr.id IS NOT NULL OR cr.id IS NOT NULL)`
      )
      .all(userId, tenantId, now) as Array<{
      id: string;
      user_id: string;
      tenant_id: string;
      country_code: string;
      role_id: string;
      role_type: 'PLATFORM' | 'COUNTRY';
      scope_type: 'GLOBAL' | 'TENANT' | 'COUNTRY' | 'CLIENT' | 'ENGAGEMENT';
      expires_at: string | null;
      role_code: string;
      role_name_en: string;
      role_name_ar: string;
      role_category: 'PLATFORM' | 'FIRM' | 'CLIENT';
    }>;

    // Also include global PLATFORM assignments even if stored under a different home tenant
    const globalPlatRows = this.db
      .prepare(
        `SELECT ura.id, ura.user_id, ura.tenant_id, ura.country_code, ura.role_id, ura.role_type, ura.scope_type, ura.expires_at,
                pr.role_code AS role_code, pr.name_en AS role_name_en, pr.name_ar AS role_name_ar, 'PLATFORM' AS role_category
         FROM rbac_user_role_assignments ura
         JOIN rbac_platform_roles pr ON pr.id = ura.role_id
         WHERE ura.user_id = ?
           AND ura.role_type = 'PLATFORM'
           AND ura.tenant_id != ?
           AND ura.status = 'ACTIVE'
           AND ura.deleted_at IS NULL
           AND (ura.expires_at IS NULL OR ura.expires_at > ?)`
      )
      .all(userId, tenantId, now) as typeof explicitRows;

    const combined = [...explicitRows, ...globalPlatRows];
    const hasExplicitCountryRole = explicitRows.some((r) => r.role_type === 'COUNTRY');

    const result: ActiveRoleAssignment[] = combined.map((r) => ({
      assignmentId: r.id,
      userId: r.user_id,
      tenantId: r.tenant_id,
      countryCode: r.country_code,
      roleId: r.role_id,
      roleCode: r.role_code,
      roleNameEn: r.role_name_en,
      roleNameAr: r.role_name_ar,
      roleType: r.role_type,
      roleCategory: r.role_category,
      scopeType: r.scope_type,
      source: 'EXPLICIT_ASSIGNMENT',
      expiresAt: r.expires_at,
    }));

    // Check if the user has ANY explicit assignments at all in this tenant (even inactive/other countries)
    const anyExplicitCount = (
      this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM rbac_user_role_assignments
           WHERE user_id = ? AND tenant_id = ? AND role_type = 'COUNTRY' AND deleted_at IS NULL`
        )
        .get(userId, tenantId) as { cnt: number }
    ).cnt;

    // Non-destructive legacy bridge for users created before RBAC assignments were set
    if (!hasExplicitCountryRole && anyExplicitCount === 0 && legacyRole && legacyRole !== 'SUPER_ADMIN') {
      const mappedRoleCode = LEGACY_ROLE_BRIDGE_MAP[legacyRole];
      if (mappedRoleCode && mappedRoleCode !== 'PLATFORM_SUPER_ADMIN') {
        const countries =
          countryFilter && isValidCountryCode(countryFilter)
            ? [countryFilter]
            : this.getTenantActiveCountries(tenantId);
        for (const cc of countries) {
          const cr = this.db
            .prepare(
              `SELECT id, role_code, name_en, name_ar, role_category, scope_level
               FROM rbac_country_roles
               WHERE country_code = ? AND role_code = ? AND is_active = 1 AND deleted_at IS NULL`
            )
            .get(cc, mappedRoleCode) as
            | {
                id: string;
                role_code: string;
                name_en: string;
                name_ar: string;
                role_category: 'FIRM' | 'CLIENT';
                scope_level: 'GLOBAL' | 'TENANT' | 'COUNTRY' | 'CLIENT' | 'ENGAGEMENT';
              }
            | undefined;
          if (cr) {
            result.push({
              assignmentId: `legacy-${tenantId}-${cc}-${userId}`,
              userId,
              tenantId,
              countryCode: cc,
              roleId: cr.id,
              roleCode: cr.role_code,
              roleNameEn: cr.name_en,
              roleNameAr: cr.name_ar,
              roleType: 'COUNTRY',
              roleCategory: cr.role_category,
              scopeType: cr.scope_level,
              source: 'LEGACY_BRIDGE',
              expiresAt: null,
            });
          }
        }
      }
    }

    // Legacy SUPER_ADMIN bridge
    if (legacyRole === 'SUPER_ADMIN' && !result.some((r) => r.roleCode === 'PLATFORM_SUPER_ADMIN')) {
      const pr = this.db
        .prepare(`SELECT id, role_code, name_en, name_ar FROM rbac_platform_roles WHERE role_code = 'PLATFORM_SUPER_ADMIN'`)
        .get() as { id: string; role_code: string; name_en: string; name_ar: string } | undefined;
      if (pr) {
        result.push({
          assignmentId: `legacy-plat-${userId}`,
          userId,
          tenantId,
          countryCode: 'ALL',
          roleId: pr.id,
          roleCode: pr.role_code,
          roleNameEn: pr.name_en,
          roleNameAr: pr.name_ar,
          roleType: 'PLATFORM',
          roleCategory: 'PLATFORM',
          scopeType: 'GLOBAL',
          source: 'LEGACY_BRIDGE',
          expiresAt: null,
        });
      }
    }

    if (countryFilter && isValidCountryCode(countryFilter)) {
      return result.filter((r) => r.roleType === 'PLATFORM' || r.countryCode === countryFilter);
    }
    return result;
  }

  /** Determines tenant's active countries from its persisted legal entities (defaults to AE, SA if none). */
  private getTenantActiveCountries(tenantId: string): GccCountryCode[] {
    const rows = this.db
      .prepare(`SELECT DISTINCT country_code FROM e2e_legal_entities WHERE tenant_id = ?`)
      .all(tenantId) as Array<{ country_code: string }>;
    const valid = rows.map((r) => r.country_code).filter(isValidCountryCode);
    if (valid.length > 0) return valid;
    const t = this.db
      .prepare(`SELECT primary_country FROM e2e_tenants WHERE id = ?`)
      .get(tenantId) as { primary_country?: string } | undefined;
    if (t?.primary_country && isValidCountryCode(t.primary_country)) {
      return [t.primary_country];
    }
    return ['AE'];
  }

  public getFirmAdminCountries(userId: string, tenantId: string, legacyRole?: string): GccCountryCode[] {
    const assignments = this.getUserAssignments(userId, tenantId, legacyRole);
    const countries = new Set<GccCountryCode>();
    for (const a of assignments) {
      if (a.roleType === 'COUNTRY' && a.roleCode === 'FIRM_ADMIN' && isValidCountryCode(a.countryCode)) {
        countries.add(a.countryCode);
      }
    }
    return Array.from(countries);
  }

  public isFirmAdminForCountry(userId: string, tenantId: string, countryCode: string, legacyRole?: string): boolean {
    if (!isValidCountryCode(countryCode)) return false;
    return this.getFirmAdminCountries(userId, tenantId, legacyRole).includes(countryCode);
  }

  public canAdministerCountry(userId: string, tenantId: string, countryCode: string, legacyRole?: string): boolean {
    if (this.isPlatformSuperAdmin(userId, legacyRole)) return true;
    return this.isFirmAdminForCountry(userId, tenantId, countryCode, legacyRole);
  }

  public getUserClientAndEngagementScope(userId: string, tenantId: string, countryCode?: string): {
    clientIds: string[];
    engagementIds: string[];
  } {
    const clientRows =
      countryCode && isValidCountryCode(countryCode)
        ? (this.db
            .prepare(
              `SELECT client_id FROM rbac_user_client_assignments
               WHERE tenant_id = ? AND user_id = ? AND country_code = ? AND deleted_at IS NULL`
            )
            .all(tenantId, userId, countryCode) as Array<{ client_id: string }>)
        : (this.db
            .prepare(
              `SELECT client_id FROM rbac_user_client_assignments
               WHERE tenant_id = ? AND user_id = ? AND deleted_at IS NULL`
            )
            .all(tenantId, userId) as Array<{ client_id: string }>);

    const engRows =
      countryCode && isValidCountryCode(countryCode)
        ? (this.db
            .prepare(
              `SELECT engagement_id, client_id FROM rbac_engagement_assignments
               WHERE tenant_id = ? AND user_id = ? AND country_code = ? AND deleted_at IS NULL`
            )
            .all(tenantId, userId, countryCode) as Array<{ engagement_id: string; client_id: string | null }>)
        : (this.db
            .prepare(
              `SELECT engagement_id, client_id FROM rbac_engagement_assignments
               WHERE tenant_id = ? AND user_id = ? AND deleted_at IS NULL`
            )
            .all(tenantId, userId) as Array<{ engagement_id: string; client_id: string | null }>);

    const clientSet = new Set(clientRows.map((r) => r.client_id));
    for (const e of engRows) {
      if (e.client_id) clientSet.add(e.client_id);
    }

    return {
      clientIds: Array.from(clientSet),
      engagementIds: engRows.map((r) => r.engagement_id),
    };
  }

  public getEffectiveAccess(params: {
    userId: string;
    tenantId: string;
    legacyRole?: string;
    countryCode?: string;
  }): EffectiveAccessResult {
    const { userId, tenantId, legacyRole } = params;
    const countryCode =
      params.countryCode && (params.countryCode === 'ALL' || isValidCountryCode(params.countryCode))
        ? params.countryCode
        : 'ALL';

    this.ensureTenantSubscriptions(tenantId);

    const isSuper = this.isPlatformSuperAdmin(userId, legacyRole);
    const firmAdminCountries = this.getFirmAdminCountries(userId, tenantId, legacyRole);
    const clientDataOverride = this.getActiveOverride(tenantId, userId, 'CLIENT_DATA_ACCESS');
    const hasClientDataOverride = Boolean(clientDataOverride);

    const allAssignments = this.getUserAssignments(
      userId,
      tenantId,
      legacyRole,
      countryCode === 'ALL' ? undefined : countryCode
    );

    // Load subscribed modules for this tenant
    const subRows = this.db
      .prepare(`SELECT module_id, is_subscribed FROM rbac_tenant_module_subscriptions WHERE tenant_id = ?`)
      .all(tenantId) as Array<{ module_id: string; is_subscribed: number }>;
    const subscribedSet = new Set(subRows.filter((s) => s.is_subscribed === 1).map((s) => s.module_id));

    // Load country module enablement map
    const cmRows = this.db
      .prepare(`SELECT country_code, module_id, is_enabled FROM rbac_country_module_config`)
      .all() as Array<{ country_code: string; module_id: string; is_enabled: number }>;
    const countryModMap = new Map<string, boolean>();
    for (const r of cmRows) {
      countryModMap.set(`${r.country_code}:${r.module_id}`, r.is_enabled === 1);
    }

    const activeCountriesForAll =
      countryCode === 'ALL' ? this.getTenantActiveCountries(tenantId) : [countryCode as GccCountryCode];

    const isModuleEnabledInCountry = (modId: string, roleCountry: string): boolean => {
      if (roleCountry === 'ALL') {
        return activeCountriesForAll.some((cc) => countryModMap.get(`${cc}:${modId}`) === true);
      }
      return countryModMap.get(`${roleCountry}:${modId}`) === true;
    };

    // Load module metadata for sidebar route mapping
    const modMetaRows = this.db
      .prepare(`SELECT id, sidebar_routes_json, is_platform_only FROM rbac_module_catalogue WHERE is_active = 1`)
      .all() as Array<{ id: string; sidebar_routes_json: string; is_platform_only: number }>;
    const modMetaMap = new Map<string, { routes: string[]; isPlatformOnly: boolean }>();
    for (const m of modMetaRows) {
      let routes: string[] = [];
      try {
        routes = JSON.parse(m.sidebar_routes_json || '[]');
      } catch {
        routes = [];
      }
      if (m.id === 'audit_logs') {
        routes = routes.filter((rt) => rt !== 'settings');
      }
      modMetaMap.set(m.id, { routes, isPlatformOnly: m.is_platform_only === 1 });
    }

    const effectivePerms = new Set<string>();
    const enabledModules = new Set<string>();
    const authorizedRoutes = new Set<string>(['dashboard']);

    const permQuery = this.db.prepare(
      `SELECT rp.permission_code, p.module_id
       FROM rbac_role_permissions rp
       JOIN rbac_permissions p ON p.code = rp.permission_code
       WHERE rp.role_id = ? AND rp.role_type = ? AND rp.granted = 1 AND p.is_active = 1`
    );

    let hasCountryWideClientScope = false;
    let hasScopedClientRole = false;

    for (const a of allAssignments) {
      if (a.roleType === 'COUNTRY') {
        if (a.scopeType === 'COUNTRY' || a.scopeType === 'TENANT' || a.roleCode === 'FIRM_ADMIN' || a.roleCode === 'TAX_PARTNER_DIRECTOR' || a.roleCode === 'INTERNAL_REVIEWER_AUDITOR') {
          hasCountryWideClientScope = true;
        } else {
          hasScopedClientRole = true;
        }
      }

      const rolePerms = permQuery.all(a.roleId, a.roleType) as Array<{
        permission_code: string;
        module_id: string;
      }>;

      for (const rp of rolePerms) {
        const meta = modMetaMap.get(rp.module_id);
        if (!meta) continue;

        // Platform-only modules strictly require PLATFORM_SUPER_ADMIN
        if (meta.isPlatformOnly && !isSuper) continue;

        // Non-platform modules require BOTH country enablement AND tenant subscription
        if (!meta.isPlatformOnly) {
          if (!subscribedSet.has(rp.module_id)) continue;
          if (!isModuleEnabledInCountry(rp.module_id, a.countryCode)) continue;
        }

        // Platform Super Admin without country roles does NOT get confidential client tax data without explicit override
        if (
          a.roleType === 'PLATFORM' &&
          this.isConfidentialClientModule(rp.module_id) &&
          !hasClientDataOverride
        ) {
          continue;
        }

        effectivePerms.add(rp.permission_code);
        enabledModules.add(rp.module_id);
        for (const rt of meta.routes) authorizedRoutes.add(rt);
      }
    }

    // Always allow Platform Super Admin to open 'settings' and access platform configuration
    if (isSuper) {
      authorizedRoutes.add('settings');
      if (hasClientDataOverride) {
        // Explicit, time-bound audited override grants read access to client documents & filings for troubleshooting
        const overridePerms = [
          'clients.read',
          'documents.read',
          'evidence.read',
          'vat.read',
          'cit.read',
          'zakat.read',
          'returns.read',
          'filing.read',
          'tax_reports.read',
        ];
        for (const p of overridePerms) {
          const modId = permissionCodeToModuleId(p);
          if (subscribedSet.has(modId)) {
            effectivePerms.add(p);
            enabledModules.add(modId);
            const meta = modMetaMap.get(modId);
            if (meta) {
              for (const rt of meta.routes) authorizedRoutes.add(rt);
            }
          }
        }
      }
    }

    const { clientIds, engagementIds } = this.getUserClientAndEngagementScope(
      userId,
      tenantId,
      countryCode === 'ALL' ? undefined : countryCode
    );

    const clientScopeMode: 'ALL_COUNTRY' | 'ASSIGNED' | 'NONE' = hasCountryWideClientScope
      ? 'ALL_COUNTRY'
      : hasClientDataOverride
      ? 'ALL_COUNTRY'
      : hasScopedClientRole || clientIds.length > 0 || engagementIds.length > 0
      ? 'ASSIGNED'
      : 'NONE';

    return {
      userId,
      tenantId,
      countryCode,
      isPlatformSuperAdmin: isSuper,
      isFirmAdminCountries: firmAdminCountries,
      hasClientDataOverride,
      roles: allAssignments,
      permissions: Array.from(effectivePerms).sort(),
      enabledModules: Array.from(enabledModules).sort(),
      authorizedRoutes: Array.from(authorizedRoutes).sort(),
      clientScope: {
        mode: clientScopeMode,
        clientIds,
        engagementIds,
      },
    };
  }

  /**
   * Authoritative permission check intersecting:
   *  - Platform role (independent of client tax data)
   *  - Country-scoped role
   *  - Tenant assignment & subscription
   *  - Country module enablement
   *  - Individual action permission
   *  - Client / engagement scope
   */
  public checkPermission(params: {
    userId: string;
    tenantId: string;
    legacyRole?: string;
    permissionCode: string;
    countryCode?: string;
    clientId?: string;
    engagementId?: string;
  }): PermissionCheckResult {
    const { userId, tenantId, legacyRole, permissionCode, countryCode, clientId, engagementId } = params;
    const moduleId = permissionCodeToModuleId(permissionCode);
    this.ensureTenantSubscriptions(tenantId);

    const modMeta = this.db
      .prepare(`SELECT id, is_platform_only, is_active FROM rbac_module_catalogue WHERE id = ?`)
      .get(moduleId) as { id: string; is_platform_only: number; is_active: number } | undefined;

    if (!modMeta || modMeta.is_active !== 1) {
      return { allowed: false, reason: `MODULE_NOT_AVAILABLE: ${moduleId}`, scopeMode: 'NONE' };
    }

    const isSuper = this.isPlatformSuperAdmin(userId, legacyRole);

    // 1. Platform-only modules: strictly Platform Super Admin
    if (modMeta.is_platform_only === 1) {
      if (!isSuper) {
        return { allowed: false, reason: 'PLATFORM_SUPER_ADMIN_REQUIRED', scopeMode: 'NONE' };
      }
      const platPerm = this.db
        .prepare(
          `SELECT 1 AS ok
           FROM rbac_role_permissions rp
           JOIN rbac_platform_roles pr ON pr.id = rp.role_id
           WHERE rp.role_type = 'PLATFORM' AND pr.role_code = 'PLATFORM_SUPER_ADMIN'
             AND rp.permission_code = ? AND rp.granted = 1 LIMIT 1`
        )
        .get(permissionCode) as { ok?: number } | undefined;
      if (!platPerm?.ok) {
        return { allowed: false, reason: `PERMISSION_NOT_GRANTED: ${permissionCode}`, scopeMode: 'NONE' };
      }
      return { allowed: true, reason: 'PLATFORM_ROLE_GRANTED', scopeMode: 'PLATFORM' };
    }

    // 2. Check Tenant Subscription (cannot be overridden by role permissions!)
    const subRow = this.db
      .prepare(`SELECT is_subscribed FROM rbac_tenant_module_subscriptions WHERE tenant_id = ? AND module_id = ?`)
      .get(tenantId, moduleId) as { is_subscribed: number } | undefined;
    if (!subRow || subRow.is_subscribed !== 1) {
      return { allowed: false, reason: `TENANT_MODULE_NOT_SUBSCRIBED: ${moduleId}`, scopeMode: 'NONE' };
    }

    // 3. Determine effective country code for country-level check
    let effectiveCountry = countryCode && isValidCountryCode(countryCode) ? countryCode : undefined;
    if (!effectiveCountry && clientId) {
      const clientRow = this.db
        .prepare(`SELECT country_code FROM e2e_clients WHERE id = ? AND tenant_id = ?`)
        .get(clientId, tenantId) as { country_code: string } | undefined;
      if (!clientRow) {
        return { allowed: false, reason: 'CLIENT_NOT_FOUND_IN_TENANT', scopeMode: 'NONE' };
      }
      if (isValidCountryCode(clientRow.country_code)) effectiveCountry = clientRow.country_code;
    }

    // 4. Check Country Module Config (cannot be overridden by role permissions!)
    if (effectiveCountry) {
      const cmRow = this.db
        .prepare(`SELECT is_enabled FROM rbac_country_module_config WHERE country_code = ? AND module_id = ?`)
        .get(effectiveCountry, moduleId) as { is_enabled: number } | undefined;
      if (!cmRow || cmRow.is_enabled !== 1) {
        return { allowed: false, reason: `MODULE_DISABLED_IN_COUNTRY: ${effectiveCountry}:${moduleId}`, scopeMode: 'NONE' };
      }
    }

    // 5. Evaluate role assignments (scoped to tenant & country)
    const assignments = this.getUserAssignments(userId, tenantId, legacyRole, effectiveCountry);
    const hasGrantStmt = this.db.prepare(
      `SELECT 1 AS ok FROM rbac_role_permissions WHERE role_id = ? AND role_type = ? AND permission_code = ? AND granted = 1 LIMIT 1`
    );

    const isConfidential = this.isConfidentialClientModule(moduleId);

    // Check explicit country roles first
    let grantedCountryWide = false;
    let grantedScoped = false;
    for (const a of assignments) {
      if (a.roleType !== 'COUNTRY') continue;
      const hasGrant = Boolean((hasGrantStmt.get(a.roleId, 'COUNTRY', permissionCode) as { ok?: number } | undefined)?.ok);
      if (!hasGrant) continue;
      if (effectiveCountry) {
        const cmRow = this.db
          .prepare(`SELECT is_enabled FROM rbac_country_module_config WHERE country_code = ? AND module_id = ?`)
          .get(effectiveCountry, moduleId) as { is_enabled: number } | undefined;
        if (!cmRow || cmRow.is_enabled !== 1) continue;
      } else {
        const cmRow = this.db
          .prepare(`SELECT is_enabled FROM rbac_country_module_config WHERE country_code = ? AND module_id = ?`)
          .get(a.countryCode, moduleId) as { is_enabled: number } | undefined;
        if (!cmRow || cmRow.is_enabled !== 1) continue;
      }

      if (
        a.scopeType === 'COUNTRY' ||
        a.scopeType === 'TENANT' ||
        a.roleCode === 'FIRM_ADMIN' ||
        a.roleCode === 'TAX_PARTNER_DIRECTOR' ||
        a.roleCode === 'INTERNAL_REVIEWER_AUDITOR'
      ) {
        grantedCountryWide = true;
      } else {
        grantedScoped = true;
      }
    }

    if (grantedCountryWide) {
      // Ensure client belongs to this tenant if clientId was passed
      if (clientId) {
        const clientExists = this.db
          .prepare(`SELECT id, country_code FROM e2e_clients WHERE id = ? AND tenant_id = ?`)
          .get(clientId, tenantId) as { id: string; country_code: string } | undefined;
        if (!clientExists) {
          return { allowed: false, reason: 'CROSS_TENANT_CLIENT_DENIED', scopeMode: 'NONE' };
        }
        if (effectiveCountry && clientExists.country_code !== effectiveCountry) {
          return { allowed: false, reason: 'CROSS_COUNTRY_CLIENT_DENIED', scopeMode: 'NONE' };
        }
      }
      return { allowed: true, reason: 'COUNTRY_ROLE_GRANTED', scopeMode: 'ALL_COUNTRY' };
    }

    if (grantedScoped) {
      if (!clientId && !engagementId) {
        return { allowed: true, reason: 'SCOPED_ROLE_GRANTED', scopeMode: 'ASSIGNED' };
      }
      const { clientIds, engagementIds } = this.getUserClientAndEngagementScope(userId, tenantId, effectiveCountry);
      if (engagementId && engagementIds.includes(engagementId)) {
        return { allowed: true, reason: 'ENGAGEMENT_ASSIGNMENT_GRANTED', scopeMode: 'ASSIGNED' };
      }
      if (clientId && clientIds.includes(clientId)) {
        return { allowed: true, reason: 'CLIENT_ASSIGNMENT_GRANTED', scopeMode: 'ASSIGNED' };
      }
      return { allowed: false, reason: 'CLIENT_OR_ENGAGEMENT_NOT_ASSIGNED', scopeMode: 'NONE' };
    }

    // Platform Super Admin non-confidential platform/admin permissions (audit_logs, country_config, users.read, roles.read/update)
    if (isSuper && !isConfidential) {
      const platGrant = this.db
        .prepare(
          `SELECT 1 AS ok
           FROM rbac_role_permissions rp
           JOIN rbac_platform_roles pr ON pr.id = rp.role_id
           WHERE rp.role_type = 'PLATFORM' AND pr.role_code = 'PLATFORM_SUPER_ADMIN'
             AND rp.permission_code = ? AND rp.granted = 1 LIMIT 1`
        )
        .get(permissionCode) as { ok?: number } | undefined;
      if (platGrant?.ok) {
        return { allowed: true, reason: 'PLATFORM_ADMIN_GRANTED', scopeMode: 'PLATFORM' };
      }
    }

    // Platform Super Admin confidential client data strictly requires an active, time-bound, audited override!
    if (isSuper && isConfidential) {
      const action = permissionCode.split('.').pop();
      const override = this.getActiveOverride(
        tenantId,
        userId,
        'CLIENT_DATA_ACCESS',
        clientId ? 'CLIENT' : undefined,
        clientId
      );
      if (override && action === 'read') {
        return {
          allowed: true,
          reason: 'AUDITED_CLIENT_DATA_OVERRIDE',
          scopeMode: 'OVERRIDE',
          overrideId: override.id,
        };
      }
      return {
        allowed: false,
        reason: 'PLATFORM_ADMIN_NO_DEFAULT_CLIENT_DATA_ACCESS',
        scopeMode: 'NONE',
      };
    }

    return { allowed: false, reason: `PERMISSION_DENIED: ${permissionCode}`, scopeMode: 'NONE' };
  }

  /**
   * Separation of Duties (SoD): prevents the preparer of a record from approving or submitting it
   * unless an explicit, time-bound, audited SOD_SELF_APPROVAL override is active.
   */
  public checkSeparationOfDuties(params: {
    tenantId: string;
    userId: string;
    preparerUserId?: string | null;
    action: string;
    targetType?: string;
    targetId?: string;
  }): SodCheckResult {
    const { tenantId, userId, preparerUserId, action, targetType, targetId } = params;
    const isRestrictedAction = action === 'approve' || action === 'submit';
    if (!isRestrictedAction || !preparerUserId || preparerUserId !== userId) {
      return { allowed: true, reason: 'SOD_CHECK_PASSED', overrideUsed: false };
    }

    const override = this.getActiveOverride(tenantId, userId, 'SOD_SELF_APPROVAL', targetType, targetId);
    if (override) {
      return {
        allowed: true,
        reason: 'SOD_SELF_APPROVAL_OVERRIDE_ACTIVE',
        overrideUsed: true,
        overrideId: override.id,
      };
    }

    return {
      allowed: false,
      reason: 'SEPARATION_OF_DUTIES_VIOLATION: Preparer cannot self-approve or self-submit without an audited override.',
      overrideUsed: false,
    };
  }

  public logRbacAudit(params: {
    tenantId: string;
    userId: string;
    role: string;
    action: string;
    entityType: string;
    entityId: string;
    details: Record<string, unknown>;
  }): void {
    this.store.appendAudit(
      params.tenantId,
      params.userId,
      params.role,
      params.action,
      params.entityType,
      params.entityId,
      params.details
    );
  }
}
