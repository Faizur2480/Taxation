import { SqlitePlatformStore } from '../../persistence/SqlitePlatformStore';
import {
  DEMO_96_PERSONA_MATRIX,
  getDemoCountryEntitySpecs,
} from './demo96.catalogue';

/**
 * Idempotently provisions all 6-country synthetic legal entities and all 96
 * demonstration identities (16 canonical roles x 6 GCC countries).
 * Never overwrites existing passwords, commercial tenants, or audit logs.
 */
export function ensureDemo96Seeded(store: SqlitePlatformStore): {
  entitiesSeeded: number;
  personasSeeded: number;
} {
  const db = store.db;
  const now = new Date().toISOString();

  // Ensure both Tenant A and Tenant B exist
  const tenantRows = db
    .prepare(`SELECT id FROM e2e_tenants WHERE id IN ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')`)
    .all() as Array<{ id: string }>;
  const existingTenants = new Set(tenantRows.map((r) => r.id));
  if (existingTenants.size === 0) {
    return { entitiesSeeded: 0, personasSeeded: 0 };
  }

  const insCompany = db.prepare(
    `INSERT OR IGNORE INTO e2e_companies (id, tenant_id, company_code, name_en, name_ar, base_currency, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insEntity = db.prepare(
    `INSERT OR IGNORE INTO e2e_legal_entities
      (id, tenant_id, company_id, country_code, legal_name_en, cr_number, tax_number, base_currency, is_free_zone, is_qfzp, certification_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
  );

  let entitiesSeeded = 0;
  for (const spec of getDemoCountryEntitySpecs()) {
    if (!existingTenants.has(spec.tenantId)) continue;
    insCompany.run(
      spec.companyId,
      spec.tenantId,
      spec.companyId.toUpperCase(),
      spec.companyNameEn,
      spec.companyNameAr,
      spec.currency,
      now
    );
    const res = insEntity.run(
      spec.legalEntityId,
      spec.tenantId,
      spec.companyId,
      spec.countryCode,
      spec.legalNameEn,
      spec.crNumber,
      spec.taxNumber,
      spec.currency,
      spec.regulatoryStatus === 'PENDING_FINAL_APPROVAL' ? 'CERTIFIED' : 'PENDING_SME_REVIEW',
      now
    );
    entitiesSeeded += Number(res.changes || 0);
  }

  const insUser = db.prepare(
    `INSERT OR IGNORE INTO e2e_users (id, email, full_name, password_hash, mfa_enabled, mfa_secret, is_active, created_at)
     VALUES (?, ?, ?, NULL, 0, NULL, 1, ?)`
  );
  const insMember = db.prepare(
    `INSERT OR IGNORE INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at)
     VALUES (?, ?, ?, ?, 1, ?)`
  );
  const insAssign = db.prepare(
    `INSERT OR IGNORE INTO e2e_role_assignments
      (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, scope_id, status, starts_at, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)`
  );
  const findCountryRole = db.prepare(
    `SELECT id FROM rbac_country_roles WHERE country_code = ? AND role_code = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1`
  );
  const findPlatformRole = db.prepare(
    `SELECT id FROM rbac_platform_roles WHERE role_code = 'PLATFORM_SUPER_ADMIN' AND is_active = 1 LIMIT 1`
  );
  const insRbacAssign = db.prepare(
    `INSERT OR IGNORE INTO rbac_user_role_assignments
      (id, user_id, tenant_id, country_code, role_id, role_type, scope_type, status, assigned_by, starts_at, expires_at, deleted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'system-demo96-seed', ?, NULL, NULL, ?, ?)`
  );

  const platformRole = findPlatformRole.get() as { id: string } | undefined;

  let personasSeeded = 0;
  for (const p of DEMO_96_PERSONA_MATRIX) {
    if (!existingTenants.has(p.tenantId)) continue;

    const uRes = insUser.run(p.id, p.email, p.fullNameEn, now);
    // Ensure reactivated if previously deactivated during reversible demo toggle
    db.prepare(`UPDATE e2e_users SET is_active = 1 WHERE id = ? AND email LIKE '%.demo'`).run(p.id);
    insMember.run(`mem-${p.id}`, p.tenantId, p.id, p.roleCode, now);
    db.prepare(`UPDATE e2e_memberships SET is_active = 1 WHERE user_id = ?`).run(p.id);

    const scopeId = p.scopeType === 'LEGAL_ENTITY' ? p.legalEntityId : null;
    insAssign.run(
      `asg-${p.id}`,
      p.tenantId,
      p.id,
      p.roleCode,
      p.countryCode,
      p.scopeType,
      scopeId,
      now,
      now
    );
    db.prepare(`UPDATE e2e_role_assignments SET status = 'ACTIVE' WHERE user_id = ?`).run(p.id);

    if (p.roleCode === 'SUPER_ADMIN' && platformRole?.id) {
      insRbacAssign.run(
        `rura-${p.id}-platform`,
        p.id,
        p.tenantId,
        p.countryCode,
        platformRole.id,
        'PLATFORM',
        'GLOBAL',
        now,
        now,
        now
      );
    } else {
      let cr = findCountryRole.get(p.countryCode, p.rbacBridgeRole) as { id: string } | undefined;
      if (!cr?.id && p.rbacBridgeRole === 'TAX_FILING_COMPLIANCE_OFFICER') {
        cr = findCountryRole.get(p.countryCode, 'TAX_FILING_OFFICER') as { id: string } | undefined;
      }
      if (cr?.id) {
        insRbacAssign.run(
          `rura-${p.id}-${p.countryCode}`,
          p.id,
          p.tenantId,
          p.countryCode,
          cr.id,
          'COUNTRY',
          p.rbacScopeType === 'GLOBAL' ? 'COUNTRY' : p.rbacScopeType,
          now,
          now,
          now
        );
      }
    }
    db.prepare(
      `UPDATE rbac_user_role_assignments SET status = 'ACTIVE', deleted_at = NULL WHERE user_id = ? AND assigned_by = 'system-demo96-seed'`
    ).run(p.id);

    personasSeeded += Number(uRes.changes || 0);
  }

  return { entitiesSeeded, personasSeeded };
}

/**
 * Cleanly decommissions the temporary 96-persona demonstration layer:
 * - Revokes all active sessions and refresh tokens for demo-% accounts
 * - Deactivates demo-% users, memberships, and role assignments
 * - Soft-revokes system-demo96-seed RBAC assignments
 * - Preserves immutable audit logs (e2e_audit_logs) intact for compliance
 */
export function decommissionDemo96Personas(store: SqlitePlatformStore): {
  sessionsRevoked: number;
  refreshTokensRevoked: number;
  usersDeactivated: number;
  membershipsDeactivated: number;
  roleAssignmentsRevoked: number;
  rbacAssignmentsRevoked: number;
  auditLogsPreserved: number;
} {
  const db = store.db;
  const now = new Date().toISOString();

  const sesRes = db
    .prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE user_id LIKE 'demo-%' AND is_revoked = 0`)
    .run();
  const rftRes = db
    .prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE user_id LIKE 'demo-%' AND is_revoked = 0`)
    .run();
  const usrRes = db
    .prepare(`UPDATE e2e_users SET is_active = 0 WHERE id LIKE 'demo-%' AND is_active = 1`)
    .run();
  const memRes = db
    .prepare(`UPDATE e2e_memberships SET is_active = 0 WHERE user_id LIKE 'demo-%' AND is_active = 1`)
    .run();
  const asgRes = db
    .prepare(`UPDATE e2e_role_assignments SET status = 'REVOKED' WHERE user_id LIKE 'demo-%' AND status = 'ACTIVE'`)
    .run();
  const rbacRes = db
    .prepare(
      `UPDATE rbac_user_role_assignments
       SET status = 'REVOKED', deleted_at = ?, updated_at = ?
       WHERE user_id LIKE 'demo-%' AND assigned_by = 'system-demo96-seed' AND status = 'ACTIVE'`
    )
    .run(now, now);

  const auditCount = db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_audit_logs`).get() as { cnt: number };

  return {
    sessionsRevoked: Number(sesRes.changes || 0),
    refreshTokensRevoked: Number(rftRes.changes || 0),
    usersDeactivated: Number(usrRes.changes || 0),
    membershipsDeactivated: Number(memRes.changes || 0),
    roleAssignmentsRevoked: Number(asgRes.changes || 0),
    rbacAssignmentsRevoked: Number(rbacRes.changes || 0),
    auditLogsPreserved: Number(auditCount?.cnt || 0),
  };
}
