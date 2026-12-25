import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { SqlitePlatformStore, E2ERole } from '../../persistence/SqlitePlatformStore';
import {
  ALL_GCC_COUNTRIES,
  GccCountryCode,
  PLATFORM_SUPER_ADMIN_ROLE,
  RBAC_ACTIONS,
  RBAC_MODULE_CATALOGUE,
  getCountryRoleCatalogue,
} from './rbac.catalogue';
import {
  RbacPermissionEngine,
  isValidCountryCode,
  moduleIdToPermissionPrefix,
  permissionCodeToModuleId,
} from './rbac.engine';

interface E2EAuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: E2ERole;
  permissions: string[];
  tokenHash: string;
}

interface E2ERequest extends Request {
  e2eUser?: E2EAuthUser;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function registerRbacRoutes(
  router: Router,
  store: SqlitePlatformStore,
  requireE2EAuth: (req: E2ERequest, res: Response, next: NextFunction) => any
): void {
  const engine = new RbacPermissionEngine(store);

  const authOr401 = (req: E2ERequest, res: Response): E2EAuthUser | null => {
    const u = req.e2eUser;
    if (!u) {
      res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
      return null;
    }
    return u;
  };

  /** Safe tenant scoping: only Platform Super Admin can specify another tenantId. */
  const resolveTargetTenantId = (u: E2EAuthUser, requested?: string | null): { tenantId: string } | { error: string; status: number } => {
    if (!requested || requested === u.tenantId) {
      return { tenantId: u.tenantId };
    }
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return { error: 'Cross-tenant access denied.', status: 403 };
    }
    const exists = store.db.prepare(`SELECT id FROM e2e_tenants WHERE id = ?`).get(requested) as { id: string } | undefined;
    if (!exists) {
      return { error: 'Target tenant not found.', status: 404 };
    }
    return { tenantId: requested };
  };

  const canViewRbacAdmin = (u: E2EAuthUser, tenantId: string): boolean => {
    if (engine.isPlatformSuperAdmin(u.id, u.role)) return true;
    if (engine.getFirmAdminCountries(u.id, tenantId, u.role).length > 0) return true;
    const eff = engine.getEffectiveAccess({ userId: u.id, tenantId, legacyRole: u.role });
    return eff.permissions.includes('roles.read') || eff.permissions.includes('users.read');
  };

  // ---------------------------------------------------------------------------
  // 1. EFFECTIVE ACCESS (used by Sidebar, App route guard, WorkspaceContext)
  // ---------------------------------------------------------------------------
  router.get('/rbac/effective-access', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const rawCc = typeof req.query.countryCode === 'string' ? req.query.countryCode.toUpperCase() : 'ALL';
    const countryCode = rawCc === 'ALL' || isValidCountryCode(rawCc) ? rawCc : 'ALL';
    const eff = engine.getEffectiveAccess({
      userId: u.id,
      tenantId: u.tenantId,
      legacyRole: u.role,
      countryCode,
    });
    res.json({ success: true, data: eff });
  });

  // ---------------------------------------------------------------------------
  // 2. RBAC OVERVIEW (Platform Super Admin + 6 Countries + Role Summary Cards)
  // ---------------------------------------------------------------------------
  router.get('/rbac/overview', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;

    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const tenantId = scoped.tenantId;

    if (!canViewRbacAdmin(u, tenantId)) {
      return res.status(403).json({
        success: false,
        error: { code: 'RBAC_ADMIN_REQUIRED', message: 'You do not have permission to view Role & Access Management.' },
      });
    }

    engine.ensureTenantSubscriptions(tenantId);
    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);
    const firmAdminCountries = engine.getFirmAdminCountries(u.id, tenantId, u.role);

    // Platform Super Admin card stats
    const platRole = store.db
      .prepare(`SELECT * FROM rbac_platform_roles WHERE role_code = 'PLATFORM_SUPER_ADMIN'`)
      .get() as any;
    const platPermCount = (
      store.db
        .prepare(`SELECT COUNT(*) AS cnt FROM rbac_role_permissions WHERE role_id = ? AND role_type = 'PLATFORM' AND granted = 1`)
        .get(platRole?.id || '') as { cnt: number }
    ).cnt;
    const platUserCount = (
      store.db
        .prepare(
          `SELECT COUNT(DISTINCT user_id) AS cnt
           FROM rbac_user_role_assignments
           WHERE role_id = ? AND role_type = 'PLATFORM' AND status = 'ACTIVE' AND deleted_at IS NULL`
        )
        .get(platRole?.id || '') as { cnt: number }
    ).cnt;
    const tenantCount = isSuper
      ? (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_tenants`).get() as { cnt: number }).cnt
      : 1;
    const activeCountryCount = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM rbac_countries WHERE is_active = 1`).get() as { cnt: number }
    ).cnt;

    const countries = store.db
      .prepare(`SELECT * FROM rbac_countries ORDER BY CASE code WHEN 'AE' THEN 1 WHEN 'SA' THEN 2 WHEN 'QA' THEN 3 WHEN 'BH' THEN 4 WHEN 'OM' THEN 5 WHEN 'KW' THEN 6 ELSE 9 END`)
      .all() as any[];

    const roleRows = store.db
      .prepare(
        `SELECT cr.*,
                (SELECT COUNT(*) FROM rbac_role_permissions rp WHERE rp.role_id = cr.id AND rp.role_type = 'COUNTRY' AND rp.granted = 1) AS permission_count,
                (SELECT COUNT(DISTINCT p.module_id)
                 FROM rbac_role_permissions rp
                 JOIN rbac_permissions p ON p.code = rp.permission_code
                 JOIN rbac_country_module_config cm ON cm.country_code = cr.country_code AND cm.module_id = p.module_id AND cm.is_enabled = 1
                 JOIN rbac_tenant_module_subscriptions ts ON ts.tenant_id = ? AND ts.module_id = p.module_id AND ts.is_subscribed = 1
                 WHERE rp.role_id = cr.id AND rp.role_type = 'COUNTRY' AND rp.granted = 1) AS enabled_module_count,
                (SELECT COUNT(DISTINCT ura.user_id)
                 FROM rbac_user_role_assignments ura
                 WHERE ura.role_id = cr.id AND ura.role_type = 'COUNTRY' AND ura.tenant_id = ?
                   AND ura.status = 'ACTIVE' AND ura.deleted_at IS NULL) AS assigned_user_count
         FROM rbac_country_roles cr
         WHERE cr.deleted_at IS NULL AND cr.is_active = 1
         ORDER BY cr.country_code, CASE cr.role_category WHEN 'FIRM' THEN 1 ELSE 2 END, cr.is_system DESC, cr.name_en`
      )
      .all(tenantId, tenantId) as any[];

    const countryModCounts = store.db
      .prepare(`SELECT country_code, COUNT(*) AS cnt FROM rbac_country_module_config WHERE is_enabled = 1 GROUP BY country_code`)
      .all() as Array<{ country_code: string; cnt: number }>;
    const ccModMap = new Map(countryModCounts.map((r) => [r.country_code, r.cnt]));

    const groupedRoles: Record<string, any[]> = {};
    for (const cc of ALL_GCC_COUNTRIES) groupedRoles[cc] = [];
    for (const r of roleRows) {
      if (!groupedRoles[r.country_code]) groupedRoles[r.country_code] = [];
      groupedRoles[r.country_code].push({
        id: r.id,
        countryCode: r.country_code,
        roleCode: r.role_code,
        nameEn: r.name_en,
        nameAr: r.name_ar,
        category: r.role_category,
        scopeLevel: r.scope_level,
        description: r.description,
        isSystem: r.is_system === 1,
        permissionCount: Number(r.permission_count || 0),
        enabledModuleCount: Number(r.enabled_module_count || 0),
        assignedUserCount: Number(r.assigned_user_count || 0),
        canManage: isSuper || firmAdminCountries.includes(r.country_code),
      });
    }

    const totalModules = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM rbac_module_catalogue WHERE is_active = 1`).get() as { cnt: number }
    ).cnt;
    const tenantsList = isSuper
      ? (store.db.prepare(`SELECT id, tenant_name AS name, tenant_code AS slug, subscription_tier, primary_country AS primary_jurisdiction, status FROM e2e_tenants ORDER BY tenant_name`).all() as any[])
      : (store.db.prepare(`SELECT id, tenant_name AS name, tenant_code AS slug, subscription_tier, primary_country AS primary_jurisdiction, status FROM e2e_tenants WHERE id = ?`).all(tenantId) as any[]);

    res.json({
      success: true,
      data: {
        tenantId,
        isPlatformSuperAdmin: isSuper,
        firmAdminCountries,
        totalModules,
        tenants: tenantsList,
        platformRole: platRole
          ? {
              id: platRole.id,
              roleCode: platRole.role_code,
              nameEn: platRole.name_en,
              nameAr: platRole.name_ar,
              scopeLevel: platRole.scope_level,
              description: platRole.description,
              allowsClientDataByDefault: platRole.allows_client_data_by_default === 1,
              permissionCount: platPermCount,
              assignedUserCount: platUserCount,
              tenantCount,
              activeCountryCount,
              canManage: isSuper,
            }
          : null,
        countries: countries.map((c) => ({
          code: c.code,
          nameEn: c.name_en,
          nameAr: c.name_ar,
          currency: c.currency,
          taxAuthority: c.tax_authority,
          vatEnabled: c.vat_enabled === 1,
          citEnabled: c.cit_enabled === 1,
          zakatEnabled: c.zakat_enabled === 1,
          exciseEnabled: c.excise_enabled === 1,
          tpEnabled: c.tp_enabled === 1,
          notes: c.notes,
          enabledModuleCount: ccModMap.get(c.code) || 0,
          roleCount: (groupedRoles[c.code] || []).length,
          canManage: isSuper || firmAdminCountries.includes(c.code),
        })),
        countryRoles: groupedRoles,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // 3. COUNTRY ROLES LIST & CUSTOM ROLE CREATION
  // ---------------------------------------------------------------------------
  router.get('/rbac/countries/:countryCode/roles', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const cc = String(req.params.countryCode || '').toUpperCase();
    if (!isValidCountryCode(cc)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_COUNTRY', message: 'Invalid GCC country code.' } });
    }
    if (!canViewRbacAdmin(u, u.tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }
    const rows = store.db
      .prepare(
        `SELECT * FROM rbac_country_roles WHERE country_code = ? AND deleted_at IS NULL AND is_active = 1
         ORDER BY CASE role_category WHEN 'FIRM' THEN 1 ELSE 2 END, is_system DESC, name_en`
      )
      .all(cc);
    res.json({ success: true, data: rows });
  });

  router.post('/rbac/countries/:countryCode/roles', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const cc = String(req.params.countryCode || '').toUpperCase();
    if (!isValidCountryCode(cc)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_COUNTRY', message: 'Invalid GCC country code.' } });
    }
    if (!engine.canAdministerCountry(u.id, u.tenantId, cc, u.role)) {
      return res.status(403).json({
        success: false,
        error: { code: 'COUNTRY_ADMIN_REQUIRED', message: `Only Platform Super Admin or ${cc} Firm Admin can create roles in ${cc}.` },
      });
    }

    const { roleCode, nameEn, nameAr, category, scopeLevel, description } = req.body || {};
    const cleanCode = String(roleCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    if (!cleanCode || !nameEn) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'roleCode and nameEn are required.' } });
    }
    const roleCat = category === 'CLIENT' ? 'CLIENT' : 'FIRM';
    const validScopes = ['COUNTRY', 'CLIENT', 'ENGAGEMENT'];
    const scope = validScopes.includes(scopeLevel) ? scopeLevel : 'CLIENT';

    const existing = store.db
      .prepare(`SELECT id FROM rbac_country_roles WHERE country_code = ? AND role_code = ?`)
      .get(cc, cleanCode) as { id: string } | undefined;
    if (existing) {
      return res.status(409).json({ success: false, error: { code: 'ROLE_EXISTS', message: `Role ${cleanCode} already exists in ${cc}.` } });
    }

    const now = new Date().toISOString();
    const roleId = `crole-${cc.toLowerCase()}-${cleanCode.toLowerCase()}-${crypto.randomBytes(2).toString('hex')}`;
    store.db
      .prepare(
        `INSERT INTO rbac_country_roles (id, country_code, role_code, name_en, name_ar, role_category, scope_level, description, is_system, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`
      )
      .run(roleId, cc, cleanCode, String(nameEn).trim(), String(nameAr || nameEn).trim(), roleCat, scope, String(description || 'Custom country role.').trim(), now, now);

    engine.logRbacAudit({
      tenantId: u.tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_ROLE_CREATED',
      entityType: 'rbac_country_roles',
      entityId: roleId,
      details: { countryCode: cc, roleCode: cleanCode, category: roleCat, scopeLevel: scope },
    });

    res.status(201).json({ success: true, data: { id: roleId, countryCode: cc, roleCode: cleanCode, nameEn, nameAr: nameAr || nameEn, category: roleCat, scopeLevel: scope } });
  });

  // ---------------------------------------------------------------------------
  // 4. ROLE PERMISSION MATRIX (READ, UPDATE, RESET)
  // ---------------------------------------------------------------------------
  router.get('/rbac/roles/:roleId/permissions', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const roleId = String(req.params.roleId || '');
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const tenantId = scoped.tenantId;

    if (!canViewRbacAdmin(u, tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized to inspect role permissions.' } });
    }

    engine.ensureTenantSubscriptions(tenantId);
    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);

    const platRole = store.db.prepare(`SELECT * FROM rbac_platform_roles WHERE id = ?`).get(roleId) as any;
    const countryRole = !platRole
      ? (store.db.prepare(`SELECT * FROM rbac_country_roles WHERE id = ? AND deleted_at IS NULL`).get(roleId) as any)
      : null;

    if (!platRole && !countryRole) {
      return res.status(404).json({ success: false, error: { code: 'ROLE_NOT_FOUND', message: 'Role not found.' } });
    }

    const roleType: 'PLATFORM' | 'COUNTRY' = platRole ? 'PLATFORM' : 'COUNTRY';
    const roleCountry: string = platRole ? 'ALL' : countryRole.country_code;
    const canEdit = platRole ? isSuper : engine.canAdministerCountry(u.id, tenantId, roleCountry, u.role);

    const rpRows = store.db
      .prepare(`SELECT permission_code, source_type, granted FROM rbac_role_permissions WHERE role_id = ? AND role_type = ?`)
      .all(roleId, roleType) as Array<{ permission_code: string; source_type: string; granted: number }>;
    const rpMap = new Map(rpRows.map((r) => [r.permission_code, { sourceType: r.source_type, granted: r.granted === 1 }]));

    const subRows = store.db
      .prepare(`SELECT module_id, is_subscribed FROM rbac_tenant_module_subscriptions WHERE tenant_id = ?`)
      .all(tenantId) as Array<{ module_id: string; is_subscribed: number }>;
    const subMap = new Map(subRows.map((s) => [s.module_id, s.is_subscribed === 1]));

    const cmRows =
      roleType === 'COUNTRY'
        ? (store.db
            .prepare(`SELECT module_id, is_enabled FROM rbac_country_module_config WHERE country_code = ?`)
            .all(roleCountry) as Array<{ module_id: string; is_enabled: number }>)
        : [];
    const cmMap = new Map(cmRows.map((c) => [c.module_id, c.is_enabled === 1]));

    const modRows = store.db
      .prepare(`SELECT * FROM rbac_module_catalogue WHERE is_active = 1 ORDER BY rowid`)
      .all() as any[];

    const groupsMap = new Map<string, { groupName: string; groupLabelAr: string; modules: any[] }>();
    for (const m of modRows) {
      // Hide platform-only modules when editing a country role
      if (roleType === 'COUNTRY' && m.is_platform_only === 1) continue;

      const actions: string[] = JSON.parse(m.actions_json || '[]');
      const prefix = moduleIdToPermissionPrefix(m.id);
      const perms = RBAC_ACTIONS.filter((a) => actions.includes(a)).map((action) => {
        const code = `${prefix}.${action}`;
        const existing = rpMap.get(code);
        return {
          code,
          action,
          granted: existing ? existing.granted : false,
          sourceType: existing ? existing.sourceType : 'INHERITED',
        };
      });

      if (!groupsMap.has(m.group_name)) {
        groupsMap.set(m.group_name, { groupName: m.group_name, groupLabelAr: m.group_label_ar, modules: [] });
      }
      groupsMap.get(m.group_name)!.modules.push({
        moduleId: m.id,
        nameEn: m.name_en,
        nameAr: m.name_ar,
        description: m.description,
        isPlatformOnly: m.is_platform_only === 1,
        countryEnabled: roleType === 'PLATFORM' ? true : cmMap.get(m.id) === true,
        tenantSubscribed: roleType === 'PLATFORM' ? true : subMap.get(m.id) === true,
        permissions: perms,
      });
    }

    res.json({
      success: true,
      data: {
        role: platRole
          ? {
              id: platRole.id,
              roleCode: platRole.role_code,
              nameEn: platRole.name_en,
              nameAr: platRole.name_ar,
              roleType: 'PLATFORM',
              countryCode: 'ALL',
              scopeLevel: platRole.scope_level,
              description: platRole.description,
              isSystem: true,
            }
          : {
              id: countryRole.id,
              roleCode: countryRole.role_code,
              nameEn: countryRole.name_en,
              nameAr: countryRole.name_ar,
              roleType: 'COUNTRY',
              countryCode: countryRole.country_code,
              category: countryRole.role_category,
              scopeLevel: countryRole.scope_level,
              description: countryRole.description,
              isSystem: countryRole.is_system === 1,
            },
        tenantId,
        canEdit,
        groups: Array.from(groupsMap.values()),
      },
    });
  });

  router.put('/rbac/roles/:roleId/permissions', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const roleId = String(req.params.roleId || '');
    const { updates } = req.body || {};
    if (!Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'updates array is required.' } });
    }

    const platRole = store.db.prepare(`SELECT * FROM rbac_platform_roles WHERE id = ?`).get(roleId) as any;
    const countryRole = !platRole
      ? (store.db.prepare(`SELECT * FROM rbac_country_roles WHERE id = ? AND deleted_at IS NULL`).get(roleId) as any)
      : null;

    if (!platRole && !countryRole) {
      return res.status(404).json({ success: false, error: { code: 'ROLE_NOT_FOUND', message: 'Role not found.' } });
    }

    const roleType: 'PLATFORM' | 'COUNTRY' = platRole ? 'PLATFORM' : 'COUNTRY';
    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);

    if (roleType === 'PLATFORM' && !isSuper) {
      return res.status(403).json({
        success: false,
        error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can edit platform role permissions.' },
      });
    }
    if (roleType === 'COUNTRY' && !engine.canAdministerCountry(u.id, u.tenantId, countryRole.country_code, u.role)) {
      return res.status(403).json({
        success: false,
        error: { code: 'COUNTRY_ADMIN_REQUIRED', message: `Not authorized to modify ${countryRole.country_code} role permissions.` },
      });
    }

    const now = new Date().toISOString();
    const validPermStmt = store.db.prepare(`SELECT code, module_id FROM rbac_permissions WHERE code = ?`);
    const modStmt = store.db.prepare(`SELECT is_platform_only FROM rbac_module_catalogue WHERE id = ?`);
    const prevStmt = store.db.prepare(
      `SELECT granted, source_type FROM rbac_role_permissions WHERE role_id = ? AND role_type = ? AND permission_code = ?`
    );
    const upsertStmt = store.db.prepare(
      `INSERT INTO rbac_role_permissions (id, role_id, role_type, permission_code, source_type, granted, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'EXPLICIT', ?, ?, ?, ?)
       ON CONFLICT(role_id, role_type, permission_code)
       DO UPDATE SET granted = excluded.granted, source_type = 'EXPLICIT', updated_by = excluded.updated_by, updated_at = excluded.updated_at`
    );

    const changes: Array<{ permissionCode: string; from: boolean; to: boolean }> = [];
    const rejected: string[] = [];

    for (const item of updates) {
      const code = String(item?.permissionCode || '').trim();
      const granted = Boolean(item?.granted);
      const valid = validPermStmt.get(code) as { code: string; module_id: string } | undefined;
      if (!valid) {
        rejected.push(code);
        continue;
      }
      // Prevent assigning platform-only permissions to country roles
      if (roleType === 'COUNTRY') {
        const mod = modStmt.get(valid.module_id) as { is_platform_only: number } | undefined;
        if (mod?.is_platform_only === 1) {
          rejected.push(code);
          continue;
        }
      }
      // Prevent accidentally granting confidential client tax data to Platform Super Admin default matrix
      if (roleType === 'PLATFORM' && granted && engine.isConfidentialClientModule(valid.module_id)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'CONFIDENTIAL_DATA_SEPARATION',
            message: `Platform Super Admin cannot be granted default access to confidential client module '${valid.module_id}'. Use an audited time-bound override instead.`,
          },
        });
      }

      const prev = prevStmt.get(roleId, roleType, code) as { granted: number; source_type: string } | undefined;
      const prevGranted = prev ? prev.granted === 1 : false;
      upsertStmt.run(`rp-${roleId}-${code}`, roleId, roleType, code, granted ? 1 : 0, u.id, now, now);
      if (prevGranted !== granted) {
        changes.push({ permissionCode: code, from: prevGranted, to: granted });
      }
    }

    engine.logRbacAudit({
      tenantId: u.tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_ROLE_PERMISSIONS_UPDATED',
      entityType: roleType === 'PLATFORM' ? 'rbac_platform_roles' : 'rbac_country_roles',
      entityId: roleId,
      details: {
        roleCode: platRole ? platRole.role_code : countryRole.role_code,
        countryCode: platRole ? 'ALL' : countryRole.country_code,
        updatedCount: changes.length,
        changes: changes.slice(0, 60),
        rejected,
      },
    });

    res.json({ success: true, data: { roleId, updatedCount: changes.length, rejected } });
  });

  router.post('/rbac/roles/:roleId/reset-permissions', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const roleId = String(req.params.roleId || '');

    const platRole = store.db.prepare(`SELECT * FROM rbac_platform_roles WHERE id = ?`).get(roleId) as any;
    const countryRole = !platRole
      ? (store.db.prepare(`SELECT * FROM rbac_country_roles WHERE id = ? AND deleted_at IS NULL`).get(roleId) as any)
      : null;

    if (!platRole && !countryRole) {
      return res.status(404).json({ success: false, error: { code: 'ROLE_NOT_FOUND', message: 'Role not found.' } });
    }
    const roleType: 'PLATFORM' | 'COUNTRY' = platRole ? 'PLATFORM' : 'COUNTRY';
    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);
    if (roleType === 'PLATFORM' && !isSuper) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can reset platform permissions.' } });
    }
    if (roleType === 'COUNTRY' && !engine.canAdministerCountry(u.id, u.tenantId, countryRole.country_code, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'COUNTRY_ADMIN_REQUIRED', message: `Not authorized to reset ${countryRole.country_code} role permissions.` } });
    }

    const defaultPerms: string[] = platRole
      ? PLATFORM_SUPER_ADMIN_ROLE.permissions
      : getCountryRoleCatalogue(countryRole.country_code as GccCountryCode).find((t) => t.roleCode === countryRole.role_code)?.permissions || [];

    const now = new Date().toISOString();
    store.db.prepare(`DELETE FROM rbac_role_permissions WHERE role_id = ? AND role_type = ?`).run(roleId, roleType);
    const validStmt = store.db.prepare(`SELECT code FROM rbac_permissions WHERE code = ?`);
    const ins = store.db.prepare(
      `INSERT OR IGNORE INTO rbac_role_permissions (id, role_id, role_type, permission_code, source_type, granted, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'INHERITED', 1, ?, ?, ?)`
    );
    let restored = 0;
    for (const p of defaultPerms) {
      if (validStmt.get(p)) {
        ins.run(`rp-${roleId}-${p}`, roleId, roleType, p, u.id, now, now);
        restored++;
      }
    }

    engine.logRbacAudit({
      tenantId: u.tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_ROLE_PERMISSIONS_RESET',
      entityType: roleType === 'PLATFORM' ? 'rbac_platform_roles' : 'rbac_country_roles',
      entityId: roleId,
      details: { roleCode: platRole ? platRole.role_code : countryRole.role_code, restoredCount: restored },
    });

    res.json({ success: true, data: { roleId, restoredCount: restored } });
  });

  // ---------------------------------------------------------------------------
  // 5. USERS / CLIENTS / ENGAGEMENTS PICKERS & ROLE ASSIGNMENTS
  // ---------------------------------------------------------------------------
  router.get('/rbac/roles/:roleId/users', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const roleId = String(req.params.roleId || '');
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    if (!canViewRbacAdmin(u, scoped.tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }

    const rows = store.db
      .prepare(
        `SELECT ura.id AS assignment_id, ura.user_id, ura.tenant_id, ura.country_code, ura.scope_type, ura.status, ura.expires_at, ura.created_at,
                usr.email, usr.full_name, t.tenant_name AS tenant_name
         FROM rbac_user_role_assignments ura
         JOIN e2e_users usr ON usr.id = ura.user_id
         JOIN e2e_tenants t ON t.id = ura.tenant_id
         WHERE ura.role_id = ? AND ura.deleted_at IS NULL AND ura.status = 'ACTIVE'
           AND (? = 1 OR ura.tenant_id = ?)
         ORDER BY usr.full_name`
      )
      .all(roleId, engine.isPlatformSuperAdmin(u.id, u.role) && !req.query.tenantId ? 1 : 0, scoped.tenantId) as any[];

    res.json({ success: true, data: rows });
  });

  router.get('/rbac/users', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    if (!canViewRbacAdmin(u, scoped.tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }
    const rows = store.db
      .prepare(
        `SELECT DISTINCT usr.id, usr.email, usr.full_name, usr.is_active, m.role_code AS legacy_role
         FROM e2e_users usr
         JOIN e2e_memberships m ON m.user_id = usr.id
         WHERE m.tenant_id = ? AND m.is_active = 1
         ORDER BY usr.full_name`
      )
      .all(scoped.tenantId);
    res.json({ success: true, data: rows });
  });

  router.get('/rbac/clients', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    if (!canViewRbacAdmin(u, scoped.tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }
    const cc = typeof req.query.countryCode === 'string' ? req.query.countryCode.toUpperCase() : '';
    const clients = isValidCountryCode(cc)
      ? store.db
          .prepare(`SELECT id, client_code, legal_name_en, country_code, lifecycle_stage FROM e2e_clients WHERE tenant_id = ? AND country_code = ? ORDER BY legal_name_en`)
          .all(scoped.tenantId, cc)
      : store.db
          .prepare(`SELECT id, client_code, legal_name_en, country_code, lifecycle_stage FROM e2e_clients WHERE tenant_id = ? ORDER BY legal_name_en`)
          .all(scoped.tenantId);

    const engagements = isValidCountryCode(cc)
      ? store.db
          .prepare(`SELECT id, client_id, case_number, title, jurisdiction, status FROM e2e_client_cases WHERE tenant_id = ? AND jurisdiction = ? ORDER BY created_at DESC`)
          .all(scoped.tenantId, cc)
      : store.db
          .prepare(`SELECT id, client_id, case_number, title, jurisdiction, status FROM e2e_client_cases WHERE tenant_id = ? ORDER BY created_at DESC`)
          .all(scoped.tenantId);

    res.json({ success: true, data: { clients, engagements } });
  });

  router.get('/rbac/assignments', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const tenantId = scoped.tenantId;
    if (!canViewRbacAdmin(u, tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }

    const rows = store.db
      .prepare(
        `SELECT ura.id, ura.user_id, usr.full_name, usr.email, ura.tenant_id, t.tenant_name AS tenant_name,
                ura.country_code, ura.role_id, ura.role_type, ura.scope_type, ura.status, ura.starts_at, ura.expires_at, ura.created_at,
                COALESCE(pr.role_code, cr.role_code) AS role_code,
                COALESCE(pr.name_en, cr.name_en) AS role_name_en,
                COALESCE(CASE WHEN ura.role_type = 'PLATFORM' THEN 'PLATFORM' ELSE cr.role_category END, 'FIRM') AS role_category
         FROM rbac_user_role_assignments ura
         JOIN e2e_users usr ON usr.id = ura.user_id
         JOIN e2e_tenants t ON t.id = ura.tenant_id
         LEFT JOIN rbac_platform_roles pr ON ura.role_type = 'PLATFORM' AND pr.id = ura.role_id
         LEFT JOIN rbac_country_roles cr ON ura.role_type = 'COUNTRY' AND cr.id = ura.role_id
         WHERE ura.tenant_id = ? AND ura.deleted_at IS NULL
         ORDER BY ura.created_at DESC`
      )
      .all(tenantId) as any[];

    const clientAssigns = store.db
      .prepare(
        `SELECT uca.user_id, uca.country_code, uca.client_id, c.legal_name_en
         FROM rbac_user_client_assignments uca
         LEFT JOIN e2e_clients c ON c.id = uca.client_id
         WHERE uca.tenant_id = ? AND uca.deleted_at IS NULL`
      )
      .all(tenantId) as any[];

    const engAssigns = store.db
      .prepare(
        `SELECT ea.user_id, ea.country_code, ea.engagement_id, ea.client_id
         FROM rbac_engagement_assignments ea
         WHERE ea.tenant_id = ? AND ea.deleted_at IS NULL`
      )
      .all(tenantId) as any[];

    res.json({
      success: true,
      data: rows.map((r) => ({
        ...r,
        clients: clientAssigns.filter((c) => c.user_id === r.user_id && c.country_code === r.country_code),
        engagements: engAssigns.filter((e) => e.user_id === r.user_id && e.country_code === r.country_code),
      })),
    });
  });

  router.post('/rbac/assignments', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;

    const { userId, tenantId: reqTenantId, countryCode, roleId, clientIds, engagementIds, scopeType, expiresAt } = req.body || {};
    const scoped = resolveTargetTenantId(u, reqTenantId);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const tenantId = scoped.tenantId;

    if (!userId || !roleId) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'userId and roleId are required.' } });
    }

    const userRow = store.db
      .prepare(`SELECT id, email FROM e2e_users WHERE id = ?`)
      .get(String(userId)) as { id: string; email: string } | undefined;
    if (!userRow) {
      return res.status(404).json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'Target user not found.' } });
    }

    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);
    const platRole = store.db.prepare(`SELECT * FROM rbac_platform_roles WHERE id = ?`).get(String(roleId)) as any;

    if (platRole) {
      if (!isSuper) {
        return res.status(403).json({
          success: false,
          error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can assign the Platform Super Admin role.' },
        });
      }
      let validPlatExpiry: string | null = null;
      if (expiresAt !== undefined && expiresAt !== null && String(expiresAt).trim() !== '') {
        const expD = new Date(String(expiresAt));
        if (Number.isNaN(expD.getTime()) || expD.getTime() <= Date.now()) {
          return res.status(400).json({ success: false, error: { code: 'INVALID_EXPIRY', message: 'expiresAt must be a valid future ISO timestamp.' } });
        }
        validPlatExpiry = expD.toISOString();
      }
      const now = new Date().toISOString();
      const id = makeId('ura');
      store.db
        .prepare(
          `INSERT INTO rbac_user_role_assignments (id, user_id, tenant_id, country_code, role_id, role_type, scope_type, status, assigned_by, starts_at, expires_at, created_at, updated_at)
           VALUES (?, ?, ?, 'ALL', ?, 'PLATFORM', 'GLOBAL', 'ACTIVE', ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, tenant_id, country_code, role_id)
           DO UPDATE SET status = 'ACTIVE', deleted_at = NULL, expires_at = excluded.expires_at, assigned_by = excluded.assigned_by, updated_at = excluded.updated_at`
        )
        .run(id, userRow.id, tenantId, platRole.id, u.id, now, validPlatExpiry, now, now);

      engine.logRbacAudit({
        tenantId,
        userId: u.id,
        role: u.role,
        action: 'RBAC_PLATFORM_ROLE_ASSIGNED',
        entityType: 'rbac_user_role_assignments',
        entityId: id,
        details: { targetUserId: userRow.id, roleCode: platRole.role_code, expiresAt: expiresAt || null },
      });
      return res.status(201).json({ success: true, data: { id, roleType: 'PLATFORM', countryCode: 'ALL', roleCode: platRole.role_code } });
    }

    // Country role assignment validation
    const cc = String(countryCode || '').toUpperCase();
    if (!isValidCountryCode(cc)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_COUNTRY', message: 'Valid GCC countryCode (AE, SA, QA, BH, OM, KW) is required.' } });
    }

    const countryRole = store.db
      .prepare(`SELECT * FROM rbac_country_roles WHERE id = ? AND deleted_at IS NULL AND is_active = 1`)
      .get(String(roleId)) as any;
    if (!countryRole) {
      return res.status(404).json({ success: false, error: { code: 'ROLE_NOT_FOUND', message: 'Country role not found.' } });
    }
    if (countryRole.country_code !== cc) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'COUNTRY_ROLE_MISMATCH',
          message: `Role '${countryRole.name_en}' belongs to ${countryRole.country_code} and cannot be assigned under ${cc}.`,
        },
      });
    }

    if (!engine.canAdministerCountry(u.id, tenantId, cc, u.role)) {
      return res.status(403).json({
        success: false,
        error: { code: 'COUNTRY_ADMIN_REQUIRED', message: `Only Platform Super Admin or ${cc} Firm Admin can assign roles in ${cc}.` },
      });
    }

    // Verify user belongs to target tenant (unless Platform Super Admin)
    const member = store.db
      .prepare(`SELECT id FROM e2e_memberships WHERE user_id = ? AND tenant_id = ? AND is_active = 1`)
      .get(userRow.id, tenantId);
    if (!member && !isSuper) {
      return res.status(403).json({
        success: false,
        error: { code: 'CROSS_TENANT_USER_DENIED', message: 'User does not belong to the active tenant organization.' },
      });
    }

    // Validate clientIds belong to exact tenant AND country
    const validClientIds: string[] = [];
    if (Array.isArray(clientIds)) {
      for (const cid of clientIds) {
        const cRow = store.db
          .prepare(`SELECT id, country_code FROM e2e_clients WHERE id = ? AND tenant_id = ?`)
          .get(String(cid), tenantId) as { id: string; country_code: string } | undefined;
        if (!cRow) {
          return res.status(400).json({
            success: false,
            error: { code: 'INVALID_CLIENT_SCOPE', message: `Client '${cid}' does not belong to this tenant.` },
          });
        }
        if (cRow.country_code !== cc) {
          return res.status(400).json({
            success: false,
            error: { code: 'CROSS_COUNTRY_CLIENT_SCOPE', message: `Client '${cid}' is registered in ${cRow.country_code}, not ${cc}.` },
          });
        }
        validClientIds.push(cRow.id);
      }
    }

    // Validate engagementIds belong to exact tenant AND country before writing any assignment
    const validEngagements: Array<{ id: string; clientId: string | null }> = [];
    if (Array.isArray(engagementIds) && engagementIds.length > 0) {
      for (const eid of engagementIds) {
        const cleanEid = String(eid).trim();
        if (!cleanEid) continue;
        const eRow = store.db
          .prepare(`SELECT id, client_id, jurisdiction FROM e2e_client_cases WHERE id = ? AND tenant_id = ?`)
          .get(cleanEid, tenantId) as { id: string; client_id: string | null; jurisdiction: string } | undefined;
        if (!eRow) {
          return res.status(400).json({
            success: false,
            error: { code: 'INVALID_ENGAGEMENT_SCOPE', message: `Engagement '${cleanEid}' does not belong to this tenant.` },
          });
        }
        if (String(eRow.jurisdiction).toUpperCase() !== cc) {
          return res.status(400).json({
            success: false,
            error: { code: 'CROSS_COUNTRY_ENGAGEMENT_SCOPE', message: `Engagement '${cleanEid}' is in ${eRow.jurisdiction}, not ${cc}.` },
          });
        }
        validEngagements.push({ id: eRow.id, clientId: eRow.client_id });
      }
    }

    let validExpiry: string | null = null;
    if (expiresAt !== undefined && expiresAt !== null && String(expiresAt).trim() !== '') {
      const expD = new Date(String(expiresAt));
      if (Number.isNaN(expD.getTime()) || expD.getTime() <= Date.now()) {
        return res.status(400).json({ success: false, error: { code: 'INVALID_EXPIRY', message: 'expiresAt must be a valid future ISO timestamp.' } });
      }
      validExpiry = expD.toISOString();
    }

    const validScope = ['COUNTRY', 'CLIENT', 'ENGAGEMENT'].includes(scopeType) ? scopeType : countryRole.scope_level;
    const now = new Date().toISOString();
    const assignmentId = makeId('ura');

    store.db
      .prepare(
        `INSERT INTO rbac_user_role_assignments (id, user_id, tenant_id, country_code, role_id, role_type, scope_type, status, assigned_by, starts_at, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'COUNTRY', ?, 'ACTIVE', ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, tenant_id, country_code, role_id)
         DO UPDATE SET scope_type = excluded.scope_type, status = 'ACTIVE', deleted_at = NULL, expires_at = excluded.expires_at, assigned_by = excluded.assigned_by, updated_at = excluded.updated_at`
      )
      .run(assignmentId, userRow.id, tenantId, cc, countryRole.id, validScope, u.id, now, validExpiry, now, now);

    // Sync client assignments for this user + tenant + country
    if (Array.isArray(clientIds)) {
      const insClient = store.db.prepare(
        `INSERT INTO rbac_user_client_assignments (id, tenant_id, user_id, client_id, country_code, access_level, assigned_by, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'ASSIGNED', ?, NULL, ?, ?)
         ON CONFLICT(tenant_id, user_id, client_id)
         DO UPDATE SET country_code = excluded.country_code, deleted_at = NULL, assigned_by = excluded.assigned_by, updated_at = excluded.updated_at`
      );
      for (const cid of validClientIds) {
        insClient.run(makeId('uca'), tenantId, userRow.id, cid, cc, u.id, now, now);
      }
    }

    // Sync engagement assignments
    if (validEngagements.length > 0) {
      const insEng = store.db.prepare(
        `INSERT INTO rbac_engagement_assignments (id, tenant_id, user_id, engagement_id, client_id, country_code, role_in_engagement, assigned_by, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
         ON CONFLICT(tenant_id, user_id, engagement_id)
         DO UPDATE SET client_id = excluded.client_id, deleted_at = NULL, assigned_by = excluded.assigned_by, updated_at = excluded.updated_at`
      );
      for (const eng of validEngagements) {
        insEng.run(makeId('ea'), tenantId, userRow.id, eng.id, eng.clientId, cc, countryRole.role_code, u.id, now, now);
      }
    }

    engine.logRbacAudit({
      tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_ROLE_ASSIGNED',
      entityType: 'rbac_user_role_assignments',
      entityId: assignmentId,
      details: {
        targetUserId: userRow.id,
        countryCode: cc,
        roleCode: countryRole.role_code,
        scopeType: validScope,
        clientIds: validClientIds,
        engagementIds: Array.isArray(engagementIds) ? engagementIds : [],
        expiresAt: expiresAt || null,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: assignmentId,
        userId: userRow.id,
        tenantId,
        countryCode: cc,
        roleId: countryRole.id,
        roleCode: countryRole.role_code,
        scopeType: validScope,
        clientIds: validClientIds,
      },
    });
  });

  router.delete('/rbac/assignments/:id', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const id = String(req.params.id || '');
    const row = store.db.prepare(`SELECT * FROM rbac_user_role_assignments WHERE id = ? AND deleted_at IS NULL`).get(id) as any;
    if (!row) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    }
    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);
    if (row.role_type === 'PLATFORM' && !isSuper) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can revoke platform roles.' } });
    }
    if (row.role_type === 'COUNTRY') {
      if (row.tenant_id !== u.tenantId && !isSuper) {
        return res.status(403).json({ success: false, error: { code: 'CROSS_TENANT_DENIED', message: 'Cross-tenant revocation denied.' } });
      }
      if (!engine.canAdministerCountry(u.id, row.tenant_id, row.country_code, u.role)) {
        return res.status(403).json({ success: false, error: { code: 'COUNTRY_ADMIN_REQUIRED', message: `Not authorized to revoke ${row.country_code} assignments.` } });
      }
    }

    const now = new Date().toISOString();
    store.db.prepare(`UPDATE rbac_user_role_assignments SET deleted_at = ?, status = 'REVOKED', updated_at = ? WHERE id = ?`).run(now, now, id);
    engine.logRbacAudit({
      tenantId: row.tenant_id,
      userId: u.id,
      role: u.role,
      action: 'RBAC_ROLE_REVOKED',
      entityType: 'rbac_user_role_assignments',
      entityId: id,
      details: { targetUserId: row.user_id, countryCode: row.country_code, roleId: row.role_id, roleType: row.role_type },
    });
    res.json({ success: true, data: { id, status: 'REVOKED' } });
  });

  // ---------------------------------------------------------------------------
  // 6. MODULE CATALOGUE, COUNTRY AVAILABILITY & TENANT SUBSCRIPTIONS
  // ---------------------------------------------------------------------------
  router.get('/rbac/modules', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const tenantId = scoped.tenantId;
    if (!canViewRbacAdmin(u, tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }
    engine.ensureTenantSubscriptions(tenantId);

    const mods = store.db.prepare(`SELECT * FROM rbac_module_catalogue WHERE is_active = 1 ORDER BY rowid`).all() as any[];
    const cmRows = store.db.prepare(`SELECT country_code, module_id, is_enabled FROM rbac_country_module_config`).all() as Array<{
      country_code: string;
      module_id: string;
      is_enabled: number;
    }>;
    const subRows = store.db
      .prepare(`SELECT module_id, is_subscribed, tier FROM rbac_tenant_module_subscriptions WHERE tenant_id = ?`)
      .all(tenantId) as Array<{ module_id: string; is_subscribed: number; tier: string }>;

    const cmMap = new Map<string, boolean>();
    for (const r of cmRows) cmMap.set(`${r.country_code}:${r.module_id}`, r.is_enabled === 1);
    const subMap = new Map(subRows.map((s) => [s.module_id, { subscribed: s.is_subscribed === 1, tier: s.tier }]));

    const groups = new Map<string, { groupName: string; groupLabelAr: string; modules: any[] }>();
    for (const m of mods) {
      if (!groups.has(m.group_name)) {
        groups.set(m.group_name, { groupName: m.group_name, groupLabelAr: m.group_label_ar, modules: [] });
      }
      const countryFlags: Record<string, boolean> = {};
      for (const cc of ALL_GCC_COUNTRIES) countryFlags[cc] = cmMap.get(`${cc}:${m.id}`) === true;
      const sub = subMap.get(m.id);
      groups.get(m.group_name)!.modules.push({
        id: m.id,
        nameEn: m.name_en,
        nameAr: m.name_ar,
        description: m.description,
        isPlatformOnly: m.is_platform_only === 1,
        actions: JSON.parse(m.actions_json || '[]'),
        countries: countryFlags,
        tenantSubscribed: sub ? sub.subscribed : false,
        tier: sub ? sub.tier : 'ENTERPRISE',
      });
    }

    res.json({
      success: true,
      data: {
        tenantId,
        canManageEntitlements: engine.isPlatformSuperAdmin(u.id, u.role),
        totalModules: RBAC_MODULE_CATALOGUE.length,
        groups: Array.from(groups.values()),
      },
    });
  });

  router.put('/rbac/countries/:countryCode/modules/:moduleId', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can toggle country module availability.' } });
    }
    const cc = String(req.params.countryCode || '').toUpperCase();
    const moduleId = String(req.params.moduleId || '');
    if (!isValidCountryCode(cc)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_COUNTRY', message: 'Invalid GCC country code.' } });
    }
    const mod = store.db.prepare(`SELECT id FROM rbac_module_catalogue WHERE id = ?`).get(moduleId);
    if (!mod) {
      return res.status(404).json({ success: false, error: { code: 'MODULE_NOT_FOUND', message: 'Module not found.' } });
    }

    const enabled = Boolean(req.body?.isEnabled);
    const now = new Date().toISOString();
    store.db
      .prepare(
        `INSERT INTO rbac_country_module_config (id, country_code, module_id, is_enabled, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(country_code, module_id)
         DO UPDATE SET is_enabled = excluded.is_enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      )
      .run(`cmc-${cc}-${moduleId}`, cc, moduleId, enabled ? 1 : 0, u.id, now);

    engine.logRbacAudit({
      tenantId: u.tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_COUNTRY_MODULE_TOGGLED',
      entityType: 'rbac_country_module_config',
      entityId: `${cc}:${moduleId}`,
      details: { countryCode: cc, moduleId, isEnabled: enabled },
    });

    res.json({ success: true, data: { countryCode: cc, moduleId, isEnabled: enabled } });
  });

  router.put('/rbac/tenants/:tenantId/subscriptions/:moduleId', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can update tenant subscriptions.' } });
    }
    const tenantId = String(req.params.tenantId || '');
    const moduleId = String(req.params.moduleId || '');
    const tExists = store.db.prepare(`SELECT id FROM e2e_tenants WHERE id = ?`).get(tenantId);
    if (!tExists) return res.status(404).json({ success: false, error: { code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' } });
    const mod = store.db.prepare(`SELECT id FROM rbac_module_catalogue WHERE id = ?`).get(moduleId);
    if (!mod) return res.status(404).json({ success: false, error: { code: 'MODULE_NOT_FOUND', message: 'Module not found.' } });

    const isSubscribed = Boolean(req.body?.isSubscribed);
    const tier = String(req.body?.tier || 'ENTERPRISE').toUpperCase();
    if (!['STARTER', 'GROWTH', 'ENTERPRISE', 'HOLDING_GROUP'].includes(tier)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_TIER', message: 'tier must be STARTER, GROWTH, ENTERPRISE, or HOLDING_GROUP.' } });
    }
    const now = new Date().toISOString();
    store.db
      .prepare(
        `INSERT INTO rbac_tenant_module_subscriptions (id, tenant_id, module_id, is_subscribed, tier, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(tenant_id, module_id)
         DO UPDATE SET is_subscribed = excluded.is_subscribed, tier = excluded.tier, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      )
      .run(`sub-${tenantId}-${moduleId}`, tenantId, moduleId, isSubscribed ? 1 : 0, tier, u.id, now);

    engine.logRbacAudit({
      tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_TENANT_SUBSCRIPTION_UPDATED',
      entityType: 'rbac_tenant_module_subscriptions',
      entityId: `${tenantId}:${moduleId}`,
      details: { tenantId, moduleId, isSubscribed, tier },
    });

    res.json({ success: true, data: { tenantId, moduleId, isSubscribed, tier } });
  });

  // ---------------------------------------------------------------------------
  // 7. AUDITED SENSITIVE-ACCESS & SEPARATION-OF-DUTIES OVERRIDES
  // ---------------------------------------------------------------------------
  router.get('/rbac/overrides', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const scoped = resolveTargetTenantId(u, typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    if (!canViewRbacAdmin(u, scoped.tenantId)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }
    const rows = store.db
      .prepare(
        `SELECT o.*, usr.full_name AS user_name, usr.email AS user_email, auth.full_name AS authorized_by_name
         FROM rbac_sensitive_access_overrides o
         JOIN e2e_users usr ON usr.id = o.user_id
         JOIN e2e_users auth ON auth.id = o.authorized_by
         WHERE o.tenant_id = ?
         ORDER BY o.created_at DESC
         LIMIT 50`
      )
      .all(scoped.tenantId);

    const audits = store.db
      .prepare(
        `SELECT id, user_id, user_role AS role_code, action, record_type AS entity_type, record_id AS entity_id, payload_json AS details_json, created_at
         FROM e2e_audit_logs
         WHERE tenant_id = ? AND action LIKE 'RBAC_%'
         ORDER BY seq_no DESC
         LIMIT 40`
      )
      .all(scoped.tenantId);

    res.json({ success: true, data: { overrides: rows, auditEvents: audits } });
  });

  router.post('/rbac/overrides', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const { tenantId: reqTenantId, userId, overrideType, targetType, targetId, reason, expiresAt } = req.body || {};
    const scoped = resolveTargetTenantId(u, reqTenantId);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const tenantId = scoped.tenantId;

    if (overrideType !== 'CLIENT_DATA_ACCESS' && overrideType !== 'SOD_SELF_APPROVAL') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_OVERRIDE_TYPE', message: 'overrideType must be CLIENT_DATA_ACCESS or SOD_SELF_APPROVAL.' } });
    }

    const isSuper = engine.isPlatformSuperAdmin(u.id, u.role);
    const isAnyFirmAdmin = engine.getFirmAdminCountries(u.id, tenantId, u.role).length > 0;
    if (overrideType === 'CLIENT_DATA_ACCESS' && !isSuper) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can authorize audited client-data overrides.' } });
    }
    if (overrideType === 'SOD_SELF_APPROVAL' && !isSuper && !isAnyFirmAdmin) {
      return res.status(403).json({ success: false, error: { code: 'ADMIN_REQUIRED', message: 'Only Platform Super Admin or Firm Admin can authorize SoD overrides.' } });
    }

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 10) {
      return res.status(400).json({ success: false, error: { code: 'REASON_REQUIRED', message: 'A documented business reason (minimum 10 characters) is required for any audited override.' } });
    }
    const expDate = expiresAt ? new Date(String(expiresAt)) : new Date(Date.now() + 2 * 60 * 60 * 1000);
    if (Number.isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_EXPIRY', message: 'Override expiry must be a valid future timestamp.' } });
    }

    const targetUser = String(userId || u.id).trim();
    const targetUserRow = store.db.prepare(`SELECT id FROM e2e_users WHERE id = ?`).get(targetUser) as { id: string } | undefined;
    if (!targetUserRow) {
      return res.status(404).json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'Override target user not found.' } });
    }
    if (!isSuper) {
      const targetMem = store.db
        .prepare(`SELECT id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`)
        .get(tenantId, targetUser);
      if (!targetMem) {
        return res.status(403).json({ success: false, error: { code: 'CROSS_TENANT_USER_DENIED', message: 'Override target user is not an active member of this tenant.' } });
      }
    }
    const id = makeId('ovr');
    const now = new Date().toISOString();
    store.db
      .prepare(
        `INSERT INTO rbac_sensitive_access_overrides (id, tenant_id, user_id, override_type, target_type, target_id, reason, authorized_by, expires_at, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(id, tenantId, targetUser, overrideType, String(targetType || 'ALL'), targetId ? String(targetId) : null, cleanReason, u.id, expDate.toISOString(), now);

    engine.logRbacAudit({
      tenantId,
      userId: u.id,
      role: u.role,
      action: 'RBAC_SENSITIVE_OVERRIDE_GRANTED',
      entityType: 'rbac_sensitive_access_overrides',
      entityId: id,
      details: { overrideType, targetUserId: targetUser, targetType: targetType || 'ALL', targetId: targetId || null, reason: cleanReason, expiresAt: expDate.toISOString() },
    });

    res.status(201).json({ success: true, data: { id, overrideType, targetUserId: targetUser, expiresAt: expDate.toISOString() } });
  });

  // ---------------------------------------------------------------------------
  // 8. AUTHORITATIVE PERMISSION & SOD CHECK ENDPOINT
  // ---------------------------------------------------------------------------
  router.get('/rbac/check', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const permissionCode = String(req.query.permission || '').trim();
    if (!permissionCode) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'permission query param is required.' } });
    }
    const countryCode = typeof req.query.countryCode === 'string' ? req.query.countryCode.toUpperCase() : undefined;
    const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
    const engagementId = typeof req.query.engagementId === 'string' ? req.query.engagementId : undefined;
    const preparerUserId = typeof req.query.preparerUserId === 'string' ? req.query.preparerUserId : undefined;
    const targetType = typeof req.query.targetType === 'string' ? req.query.targetType : undefined;
    const targetId = typeof req.query.targetId === 'string' ? req.query.targetId : undefined;

    const permCheck = engine.checkPermission({
      userId: u.id,
      tenantId: u.tenantId,
      legacyRole: u.role,
      permissionCode,
      countryCode,
      clientId,
      engagementId,
    });

    const action = permissionCode.split('.').pop() || '';
    const sodCheck = preparerUserId
      ? engine.checkSeparationOfDuties({
          tenantId: u.tenantId,
          userId: u.id,
          preparerUserId,
          action,
          targetType,
          targetId,
        })
      : { allowed: true, reason: 'SOD_NOT_APPLICABLE', overrideUsed: false };

    // Also audit when an override was actually relied upon
    if (permCheck.allowed && permCheck.overrideId) {
      engine.logRbacAudit({
        tenantId: u.tenantId,
        userId: u.id,
        role: u.role,
        action: 'RBAC_CLIENT_DATA_OVERRIDE_USED',
        entityType: permissionCodeToModuleId(permissionCode),
        entityId: clientId || targetId || 'ALL',
        details: { permissionCode, overrideId: permCheck.overrideId },
      });
    }

    res.json({
      success: true,
      data: {
        allowed: permCheck.allowed && sodCheck.allowed,
        permission: permCheck,
        sod: sodCheck,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // S3: SAAS SUBSCRIPTION & COMMERCIAL BILLING MANAGEMENT (SEPARATE FROM CONSULTANCY)
  // ---------------------------------------------------------------------------
  const SAAS_PLAN_CATALOGUE: Record<
    string,
    {
      code: string;
      name: string;
      monthlyPriceMinor: number;
      annualPriceMinor: number;
      seatLimit: number;
      storageLimitMb: number;
      entitledModules: string[];
    }
  > = {
    STARTER: {
      code: 'STARTER',
      name: 'Starter',
      monthlyPriceMinor: 49900,
      annualPriceMinor: 499000,
      seatLimit: 5,
      storageLimitMb: 2048,
      entitledModules: ['firm_settings', 'users', 'roles', 'clients', 'documents', 'vat', 'reports'],
    },
    GROWTH: {
      code: 'GROWTH',
      name: 'Growth',
      monthlyPriceMinor: 149900,
      annualPriceMinor: 1499000,
      seatLimit: 25,
      storageLimitMb: 10240,
      entitledModules: ['firm_settings', 'users', 'roles', 'clients', 'client_onboarding', 'kyc', 'documents', 'vat', 'cit', 'wht', 'compliance', 'reports'],
    },
    ENTERPRISE: {
      code: 'ENTERPRISE',
      name: 'Enterprise',
      monthlyPriceMinor: 399900,
      annualPriceMinor: 3999000,
      seatLimit: 200,
      storageLimitMb: 102400,
      entitledModules: RBAC_MODULE_CATALOGUE.filter((m) => !m.isPlatformOnly).map((m) => m.id),
    },
  };

  router.get('/saas/plans', requireE2EAuth, (_req: E2ERequest, res: Response) => {
    res.json({ success: true, data: { plans: Object.values(SAAS_PLAN_CATALOGUE) } });
  });

  router.get('/saas/tenants/:tenantId/subscription', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    const scoped = resolveTargetTenantId(u, req.params.tenantId);
    if ('error' in scoped) return res.status(scoped.status).json({ success: false, error: { code: 'FORBIDDEN', message: scoped.error } });
    const sub = store.db.prepare(`SELECT * FROM e2e_saas_subscriptions WHERE tenant_id = ?`).get(scoped.tenantId) as any;
    const invoices = store.db.prepare(`SELECT * FROM e2e_saas_invoices WHERE tenant_id = ? ORDER BY created_at DESC`).all(scoped.tenantId) as any[];
    res.json({ success: true, data: { subscription: sub || null, invoices } });
  });

  router.post('/saas/tenants/:tenantId/subscription', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can manage SaaS subscriptions.' } });
    }
    const tenantId = String(req.params.tenantId || '').trim();
    const tenant = store.db.prepare(`SELECT id, default_currency FROM e2e_tenants WHERE id = ?`).get(tenantId) as any;
    if (!tenant) return res.status(404).json({ success: false, error: { code: 'TENANT_NOT_FOUND', message: 'Tenant not found.' } });

    const action = String(req.body?.action || 'ASSIGN').toUpperCase();
    const allowedActions = new Set(['ASSIGN', 'UPGRADE', 'DOWNGRADE', 'RENEW', 'CANCEL']);
    if (!allowedActions.has(action)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_ACTION', message: `Unsupported subscription action '${action}'.` } });
    }
    const planCode = String(req.body?.planCode || 'STARTER').toUpperCase();
    const rawCycle = req.body?.billingCycle !== undefined ? String(req.body.billingCycle).trim().toUpperCase() : 'MONTHLY';
    if (rawCycle !== 'MONTHLY' && rawCycle !== 'ANNUAL') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_BILLING_CYCLE', message: `Unsupported billingCycle '${rawCycle}'. Use MONTHLY or ANNUAL.` } });
    }
    const billingCycle: 'MONTHLY' | 'ANNUAL' = rawCycle;
    const plan = SAAS_PLAN_CATALOGUE[planCode];
    if (!plan) return res.status(400).json({ success: false, error: { code: 'INVALID_PLAN', message: `Unsupported planCode '${planCode}'.` } });

    const now = new Date();
    const nowIso = now.toISOString();
    const periodDays = billingCycle === 'ANNUAL' ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 86_400_000).toISOString();
    const priceMinor = billingCycle === 'ANNUAL' ? plan.annualPriceMinor : plan.monthlyPriceMinor;
    const existing = store.db.prepare(`SELECT id FROM e2e_saas_subscriptions WHERE tenant_id = ?`).get(tenantId) as any;
    const subId = existing?.id || `ssub-${crypto.randomUUID()}`;
    const nextStatus = action === 'CANCEL' ? 'CANCELLED' : 'ACTIVE';

    store.runInTransaction(() => {
      if (existing) {
        store.db
          .prepare(
            `UPDATE e2e_saas_subscriptions
             SET plan_code = ?, billing_cycle = ?, status = ?, seat_limit = ?, storage_limit_mb = ?, price_minor = ?,
                 current_period_start = ?, current_period_end = ?, cancelled_at = CASE WHEN ? = 'CANCELLED' THEN ? ELSE NULL END,
                 updated_by = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(plan.code, billingCycle, nextStatus, plan.seatLimit, plan.storageLimitMb, priceMinor, nowIso, periodEnd, nextStatus, nowIso, u.id, nowIso, subId);
      } else {
        store.db
          .prepare(
            `INSERT INTO e2e_saas_subscriptions (
              id, tenant_id, plan_code, billing_cycle, status, seat_limit, storage_limit_mb, price_minor, currency_code,
              current_period_start, current_period_end, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(subId, tenantId, plan.code, billingCycle, nextStatus, plan.seatLimit, plan.storageLimitMb, priceMinor, tenant.default_currency || 'AED', nowIso, periodEnd, u.id, nowIso, nowIso);
      }

      store.db.prepare(`UPDATE e2e_tenants SET subscription_tier = ?, updated_at = ? WHERE id = ?`).run(plan.code, nowIso, tenantId);

      // Sync module entitlements strictly to plan
      engine.ensureTenantSubscriptions(tenantId);
      const entitledSet = new Set(nextStatus === 'CANCELLED' ? [] : plan.entitledModules);
      for (const mod of RBAC_MODULE_CATALOGUE) {
        if (mod.isPlatformOnly) continue;
        store.db
          .prepare(`UPDATE rbac_tenant_module_subscriptions SET is_subscribed = ?, tier = ?, updated_by = ?, updated_at = ? WHERE tenant_id = ? AND module_id = ?`)
          .run(entitledSet.has(mod.id) ? 1 : 0, plan.code, u.id, nowIso, tenantId, mod.id);
      }
    });

    engine.logRbacAudit({
      tenantId,
      userId: u.id,
      role: u.role,
      action: `SAAS_SUBSCRIPTION_${action}`,
      entityType: 'e2e_saas_subscriptions',
      entityId: subId,
      details: { planCode: plan.code, billingCycle, status: nextStatus, priceMinor },
    });

    res.json({
      success: true,
      data: {
        id: subId,
        tenantId,
        planCode: plan.code,
        billingCycle,
        status: nextStatus,
        seatLimit: plan.seatLimit,
        storageLimitMb: plan.storageLimitMb,
        priceMinor,
        entitledModules: nextStatus === 'CANCELLED' ? [] : plan.entitledModules,
      },
    });
  });

  router.post('/saas/invoices', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can generate SaaS invoices.' } });
    }
    const tenantId = String(req.body?.tenantId || '').trim();
    const sub = store.db.prepare(`SELECT * FROM e2e_saas_subscriptions WHERE tenant_id = ?`).get(tenantId) as any;
    if (!sub) return res.status(404).json({ success: false, error: { code: 'SUBSCRIPTION_NOT_FOUND', message: 'Tenant has no active SaaS subscription.' } });
    if (sub.status !== 'ACTIVE') {
      return res.status(409).json({ success: false, error: { code: 'SUBSCRIPTION_INACTIVE', message: `Cannot generate invoice for ${sub.status} subscription.` } });
    }

    const id = `sinv-${crypto.randomUUID()}`;
    const invoiceNumber = `SAAS-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const dueDate = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

    store.db
      .prepare(
        `INSERT INTO e2e_saas_invoices (
          id, tenant_id, subscription_id, invoice_number, plan_code, billing_cycle, amount_minor, currency_code, status, due_date, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ISSUED', ?, ?, ?, ?)`
      )
      .run(id, tenantId, sub.id, invoiceNumber, sub.plan_code, sub.billing_cycle, sub.price_minor, sub.currency_code, dueDate, u.id, now, now);

    engine.logRbacAudit({
      tenantId,
      userId: u.id,
      role: u.role,
      action: 'SAAS_INVOICE_CREATED',
      entityType: 'e2e_saas_invoices',
      entityId: id,
      details: { invoiceNumber, planCode: sub.plan_code, amountMinor: Number(sub.price_minor), currencyCode: sub.currency_code },
    });

    res.status(201).json({
      success: true,
      data: { id, tenantId, subscriptionId: sub.id, invoiceNumber, planCode: sub.plan_code, amountMinor: Number(sub.price_minor), currencyCode: sub.currency_code, status: 'ISSUED', dueDate },
    });
  });

  router.post('/saas/invoices/:id/record-payment', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can record SaaS payments.' } });
    }
    const inv = store.db.prepare(`SELECT * FROM e2e_saas_invoices WHERE id = ?`).get(req.params.id) as any;
    if (!inv) return res.status(404).json({ success: false, error: { code: 'INVOICE_NOT_FOUND', message: 'SaaS invoice not found.' } });
    if (inv.status !== 'ISSUED') {
      return res.status(409).json({ success: false, error: { code: 'INVALID_STATE', message: `Only ISSUED SaaS invoices can be paid (current: ${inv.status}).` } });
    }
    const paymentReference = String(req.body?.paymentReference || '').trim();
    if (!paymentReference) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'paymentReference is required.' } });
    }
    const now = new Date().toISOString();
    store.db
      .prepare(`UPDATE e2e_saas_invoices SET status = 'PAID', payment_reference = ?, payment_provider = 'SANDBOX_MANUAL', paid_at = ?, updated_at = ? WHERE id = ?`)
      .run(paymentReference, now, now, inv.id);

    engine.logRbacAudit({
      tenantId: inv.tenant_id,
      userId: u.id,
      role: u.role,
      action: 'SAAS_INVOICE_PAYMENT_RECORDED',
      entityType: 'e2e_saas_invoices',
      entityId: inv.id,
      details: { invoiceNumber: inv.invoice_number, amountMinor: Number(inv.amount_minor), paymentReference },
    });

    res.json({ success: true, data: { id: inv.id, invoiceNumber: inv.invoice_number, status: 'PAID', paymentReference, paidAt: now } });
  });

  router.post('/saas/invoices/:id/refund', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = authOr401(req, res);
    if (!u) return;
    if (!engine.isPlatformSuperAdmin(u.id, u.role)) {
      return res.status(403).json({ success: false, error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Only Platform Super Admin can issue SaaS refunds.' } });
    }
    const inv = store.db.prepare(`SELECT * FROM e2e_saas_invoices WHERE id = ?`).get(req.params.id) as any;
    if (!inv) return res.status(404).json({ success: false, error: { code: 'INVOICE_NOT_FOUND', message: 'SaaS invoice not found.' } });
    if (inv.status !== 'PAID') {
      return res.status(409).json({ success: false, error: { code: 'INVALID_STATE', message: 'Only PAID SaaS invoices can be refunded.' } });
    }
    const refundReason = String(req.body?.reason || '').trim();
    if (!refundReason) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Refund reason is required.' } });
    }
    const now = new Date().toISOString();
    store.db
      .prepare(`UPDATE e2e_saas_invoices SET status = 'REFUNDED', updated_at = ? WHERE id = ?`)
      .run(now, inv.id);
    engine.logRbacAudit({
      tenantId: inv.tenant_id,
      userId: u.id,
      role: u.role,
      action: 'SAAS_INVOICE_REFUNDED',
      entityType: 'e2e_saas_invoices',
      entityId: inv.id,
      details: { invoiceNumber: inv.invoice_number, amountMinor: inv.amount_minor, reason: refundReason },
    });
    res.json({ success: true, data: { id: inv.id, invoiceNumber: inv.invoice_number, status: 'REFUNDED', refundedAt: now } });
  });
}
