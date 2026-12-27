import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import {
  ALL_GCC_COUNTRIES,
  PLATFORM_SUPER_ADMIN_ROLE,
  RBAC_COUNTRIES,
  RBAC_MODULE_CATALOGUE,
  getCountryRoleCatalogue,
} from './rbac.catalogue';

/**
 * Backward-compatible, idempotent migration 006_global_country_rbac.
 * - Never deletes or modifies existing users, roles, memberships, or business records.
 * - Reuses existing e2e_tenants, e2e_users, e2e_clients, e2e_client_cases, and immutable e2e_audit_logs.
 */
function syncMissingCatalogueModules(db: DatabaseSync): void {
  const existingRows = db
    .prepare(`SELECT id FROM rbac_module_catalogue`)
    .all() as Array<{ id: string }>;
  const existingIds = new Set(existingRows.map((r) => r.id));
  const missing = RBAC_MODULE_CATALOGUE.filter((m) => !existingIds.has(m.id));
  if (missing.length === 0) {
    return;
  }

  const now = new Date().toISOString();
  const insertMod = db.prepare(
    `INSERT OR IGNORE INTO rbac_module_catalogue (id, group_name, group_label_ar, name_en, name_ar, description, actions_json, sidebar_routes_json, is_platform_only, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  const insertPerm = db.prepare(
    `INSERT OR IGNORE INTO rbac_permissions (id, code, module_id, action, description, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  );
  const insertCountryMod = db.prepare(
    `INSERT OR IGNORE INTO rbac_country_module_config (id, country_code, module_id, is_enabled, updated_by, updated_at)
     VALUES (?, ?, ?, ?, 'system-migration', ?)`
  );

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const m of missing) {
      insertMod.run(
        m.id,
        m.groupName,
        m.groupLabelAr,
        m.nameEn,
        m.nameAr,
        m.description,
        JSON.stringify(m.actions),
        JSON.stringify(m.sidebarRoutes),
        m.isPlatformOnly ? 1 : 0,
        now,
        now
      );

      const codePrefix = m.id.startsWith('platform_') ? `platform.${m.id.slice('platform_'.length)}` : m.id;
      for (const act of m.actions) {
        const code = `${codePrefix}.${act}`;
        insertPerm.run(`prm-${code.replace(/[^a-z0-9_]/gi, '-')}`, code, m.id, act, `${m.nameEn} — ${act}`, now);
      }

      for (const cc of ALL_GCC_COUNTRIES) {
        const enabled = m.defaultCountries.includes(cc) ? 1 : 0;
        insertCountryMod.run(`cmc-${cc}-${m.id}`, cc, m.id, enabled, now);
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function runRbacMigration(db: DatabaseSync): void {
  // Fast-path: skip full seed checks on subsequent server startups (< 1ms),
  // while still syncing any newly added catalogue modules to avoid FK errors.
  const applied = db
    .prepare(`SELECT 1 AS ok FROM schema_migrations WHERE version = '006_global_country_rbac' LIMIT 1`)
    .get() as { ok?: number } | undefined;
  if (applied?.ok) {
    syncMissingCatalogueModules(db);
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rbac_platform_roles (
      id TEXT PRIMARY KEY,
      role_code TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      scope_level TEXT NOT NULL DEFAULT 'GLOBAL',
      description TEXT NOT NULL,
      allows_client_data_by_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rbac_countries (
      code TEXT PRIMARY KEY,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      currency TEXT NOT NULL,
      tax_authority TEXT NOT NULL,
      vat_enabled INTEGER NOT NULL DEFAULT 1,
      cit_enabled INTEGER NOT NULL DEFAULT 1,
      zakat_enabled INTEGER NOT NULL DEFAULT 0,
      excise_enabled INTEGER NOT NULL DEFAULT 0,
      tp_enabled INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rbac_module_catalogue (
      id TEXT PRIMARY KEY,
      group_name TEXT NOT NULL,
      group_label_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      description TEXT NOT NULL,
      actions_json TEXT NOT NULL,
      sidebar_routes_json TEXT NOT NULL,
      is_platform_only INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rbac_permissions (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      module_id TEXT NOT NULL REFERENCES rbac_module_catalogue(id),
      action TEXT NOT NULL,
      description TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rbac_country_roles (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL REFERENCES rbac_countries(code),
      role_code TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      role_category TEXT NOT NULL DEFAULT 'FIRM',
      scope_level TEXT NOT NULL DEFAULT 'CLIENT',
      description TEXT NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(country_code, role_code)
    );

    CREATE TABLE IF NOT EXISTS rbac_role_permissions (
      id TEXT PRIMARY KEY,
      role_id TEXT NOT NULL,
      role_type TEXT NOT NULL DEFAULT 'COUNTRY', -- 'PLATFORM' | 'COUNTRY'
      permission_code TEXT NOT NULL REFERENCES rbac_permissions(code),
      source_type TEXT NOT NULL DEFAULT 'INHERITED', -- 'INHERITED' | 'EXPLICIT'
      granted INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(role_id, role_type, permission_code)
    );

    CREATE TABLE IF NOT EXISTS rbac_country_module_config (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL REFERENCES rbac_countries(code),
      module_id TEXT NOT NULL REFERENCES rbac_module_catalogue(id),
      is_enabled INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(country_code, module_id)
    );

    CREATE TABLE IF NOT EXISTS rbac_tenant_module_subscriptions (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
      module_id TEXT NOT NULL REFERENCES rbac_module_catalogue(id),
      is_subscribed INTEGER NOT NULL DEFAULT 1,
      tier TEXT NOT NULL DEFAULT 'ENTERPRISE',
      updated_by TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, module_id)
    );

    CREATE TABLE IF NOT EXISTS rbac_user_role_assignments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES e2e_users(id),
      tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
      country_code TEXT NOT NULL, -- 'ALL' for global platform role, or 'AE'|'SA'|'QA'|'BH'|'OM'|'KW'
      role_id TEXT NOT NULL,
      role_type TEXT NOT NULL DEFAULT 'COUNTRY', -- 'PLATFORM' | 'COUNTRY'
      scope_type TEXT NOT NULL DEFAULT 'COUNTRY', -- 'GLOBAL' | 'TENANT' | 'COUNTRY' | 'CLIENT' | 'ENGAGEMENT'
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      assigned_by TEXT,
      starts_at TEXT NOT NULL,
      expires_at TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, tenant_id, country_code, role_id)
    );

    CREATE TABLE IF NOT EXISTS rbac_user_client_assignments (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
      user_id TEXT NOT NULL REFERENCES e2e_users(id),
      client_id TEXT NOT NULL,
      country_code TEXT NOT NULL REFERENCES rbac_countries(code),
      access_level TEXT NOT NULL DEFAULT 'ASSIGNED',
      assigned_by TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, user_id, client_id)
    );

    CREATE TABLE IF NOT EXISTS rbac_engagement_assignments (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
      user_id TEXT NOT NULL REFERENCES e2e_users(id),
      engagement_id TEXT NOT NULL,
      client_id TEXT,
      country_code TEXT NOT NULL REFERENCES rbac_countries(code),
      role_in_engagement TEXT NOT NULL DEFAULT 'TEAM_MEMBER',
      assigned_by TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, user_id, engagement_id)
    );

    CREATE TABLE IF NOT EXISTS rbac_sensitive_access_overrides (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
      user_id TEXT NOT NULL REFERENCES e2e_users(id),
      override_type TEXT NOT NULL, -- 'CLIENT_DATA_ACCESS' | 'SOD_SELF_APPROVAL'
      target_type TEXT NOT NULL,
      target_id TEXT,
      reason TEXT NOT NULL,
      authorized_by TEXT NOT NULL REFERENCES e2e_users(id),
      expires_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_rbac_country_roles_cc ON rbac_country_roles(country_code, is_active);
    CREATE INDEX IF NOT EXISTS idx_rbac_role_perms_role ON rbac_role_permissions(role_id, role_type);
    CREATE INDEX IF NOT EXISTS idx_rbac_ura_lookup ON rbac_user_role_assignments(user_id, tenant_id, country_code, status);
    CREATE INDEX IF NOT EXISTS idx_rbac_uca_lookup ON rbac_user_client_assignments(tenant_id, user_id, client_id);
    CREATE INDEX IF NOT EXISTS idx_rbac_ea_lookup ON rbac_engagement_assignments(tenant_id, user_id, engagement_id);
    CREATE INDEX IF NOT EXISTS idx_rbac_sub_lookup ON rbac_tenant_module_subscriptions(tenant_id, module_id);
    CREATE INDEX IF NOT EXISTS idx_rbac_override_lookup ON rbac_sensitive_access_overrides(tenant_id, user_id, override_type, is_active);
  `);

  const now = new Date().toISOString();

  // 1. Seed Platform Super Admin role
  const platRoleId = 'prole-platform-super-admin';
  db.prepare(
    `INSERT OR IGNORE INTO rbac_platform_roles (id, role_code, name_en, name_ar, scope_level, description, allows_client_data_by_default, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`
  ).run(
    platRoleId,
    PLATFORM_SUPER_ADMIN_ROLE.code,
    PLATFORM_SUPER_ADMIN_ROLE.nameEn,
    PLATFORM_SUPER_ADMIN_ROLE.nameAr,
    PLATFORM_SUPER_ADMIN_ROLE.scopeLevel,
    PLATFORM_SUPER_ADMIN_ROLE.description,
    now,
    now
  );

  // 2. Seed six GCC countries
  const insertCountry = db.prepare(
    `INSERT OR IGNORE INTO rbac_countries (code, name_en, name_ar, currency, tax_authority, vat_enabled, cit_enabled, zakat_enabled, excise_enabled, tp_enabled, notes, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  for (const c of RBAC_COUNTRIES) {
    insertCountry.run(
      c.code,
      c.nameEn,
      c.nameAr,
      c.currency,
      c.taxAuthority,
      c.vatEnabled ? 1 : 0,
      c.citEnabled ? 1 : 0,
      c.zakatEnabled ? 1 : 0,
      c.exciseEnabled ? 1 : 0,
      c.tpEnabled ? 1 : 0,
      c.notes,
      now,
      now
    );
  }

  // 3. Seed centralized module catalogue & standardized permissions
  const insertMod = db.prepare(
    `INSERT OR IGNORE INTO rbac_module_catalogue (id, group_name, group_label_ar, name_en, name_ar, description, actions_json, sidebar_routes_json, is_platform_only, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  const insertPerm = db.prepare(
    `INSERT OR IGNORE INTO rbac_permissions (id, code, module_id, action, description, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  );
  const insertCountryMod = db.prepare(
    `INSERT OR IGNORE INTO rbac_country_module_config (id, country_code, module_id, is_enabled, updated_by, updated_at)
     VALUES (?, ?, ?, ?, 'system-migration', ?)`
  );

  const validPermCodes = new Set<string>();
  for (const m of RBAC_MODULE_CATALOGUE) {
    insertMod.run(
      m.id,
      m.groupName,
      m.groupLabelAr,
      m.nameEn,
      m.nameAr,
      m.description,
      JSON.stringify(m.actions),
      JSON.stringify(m.sidebarRoutes),
      m.isPlatformOnly ? 1 : 0,
      now,
      now
    );

    const codePrefix = m.id.startsWith('platform_') ? `platform.${m.id.slice('platform_'.length)}` : m.id;
    for (const act of m.actions) {
      const code = `${codePrefix}.${act}`;
      validPermCodes.add(code);
      insertPerm.run(`prm-${code.replace(/[^a-z0-9_]/gi, '-')}`, code, m.id, act, `${m.nameEn} — ${act}`, now);
    }

    for (const cc of ALL_GCC_COUNTRIES) {
      const enabled = m.defaultCountries.includes(cc) ? 1 : 0;
      insertCountryMod.run(`cmc-${cc}-${m.id}`, cc, m.id, enabled, now);
    }
  }

  // 4. Seed Platform Super Admin inherited permissions (does NOT include confidential client tax modules)
  const insertRolePerm = db.prepare(
    `INSERT OR IGNORE INTO rbac_role_permissions (id, role_id, role_type, permission_code, source_type, granted, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'INHERITED', 1, 'system-migration', ?, ?)`
  );
  for (const p of PLATFORM_SUPER_ADMIN_ROLE.permissions) {
    if (validPermCodes.has(p)) {
      insertRolePerm.run(`rp-plat-${p}`, platRoleId, 'PLATFORM', p, now, now);
    }
  }

  // 5. Seed six country-wise role catalogues & inherited default permissions
  const insertCountryRole = db.prepare(
    `INSERT OR IGNORE INTO rbac_country_roles (id, country_code, role_code, name_en, name_ar, role_category, scope_level, description, is_system, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
  );

  for (const cc of ALL_GCC_COUNTRIES) {
    const roles = getCountryRoleCatalogue(cc);
    for (const r of roles) {
      const roleId = `crole-${cc}-${r.roleCode}`.toLowerCase();
      insertCountryRole.run(
        roleId,
        cc,
        r.roleCode,
        r.nameEn,
        r.nameAr,
        r.category,
        r.scopeLevel,
        r.description,
        now,
        now
      );
      for (const perm of r.permissions) {
        if (validPermCodes.has(perm)) {
          insertRolePerm.run(`rp-${roleId}-${perm}`, roleId, 'COUNTRY', perm, now, now);
        }
      }
    }
  }

  // 6. Seed default tenant module subscriptions for existing tenants (non-destructive)
  const tenants = db.prepare(`SELECT id, subscription_tier FROM e2e_tenants`).all() as Array<{
    id: string;
    subscription_tier?: string;
  }>;
  const insertSub = db.prepare(
    `INSERT OR IGNORE INTO rbac_tenant_module_subscriptions (id, tenant_id, module_id, is_subscribed, tier, updated_by, updated_at)
     VALUES (?, ?, ?, 1, ?, 'system-migration', ?)`
  );
  for (const t of tenants) {
    const tier = t.subscription_tier || 'ENTERPRISE';
    for (const m of RBAC_MODULE_CATALOGUE) {
      insertSub.run(`sub-${t.id}-${m.id}`, t.id, m.id, tier, now);
    }
  }

  // 7. Bridge existing SUPER_ADMIN memberships to PLATFORM_SUPER_ADMIN assignment (idempotent, never removes legacy rows)
  const superAdminMembers = db
    .prepare(`SELECT user_id, tenant_id FROM e2e_memberships WHERE role_code = 'SUPER_ADMIN' AND is_active = 1`)
    .all() as Array<{ user_id: string; tenant_id: string }>;
  const insertAssignment = db.prepare(
    `INSERT OR IGNORE INTO rbac_user_role_assignments (id, user_id, tenant_id, country_code, role_id, role_type, scope_type, status, assigned_by, starts_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'system-migration', ?, ?, ?)`
  );
  for (const m of superAdminMembers) {
    insertAssignment.run(
      `ura-plat-${crypto.createHash('sha256').update(`${m.user_id}:${m.tenant_id}`).digest('hex').slice(0, 12)}`,
      m.user_id,
      m.tenant_id,
      'ALL',
      platRoleId,
      'PLATFORM',
      'GLOBAL',
      now,
      now,
      now
    );
  }

  // 8. Record schema migration version
  db.prepare(`INSERT OR IGNORE INTO schema_migrations (version, description, applied_at) VALUES (?, ?, ?)`).run(
    '006_global_country_rbac',
    'Global Platform Super Admin, 6 GCC country role catalogues, 12-group module catalogue, country module config, tenant subscriptions, client/engagement assignments, and sensitive-access/SoD overrides',
    now
  );
  db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error if transaction already closed
    }
    throw err;
  }
}
