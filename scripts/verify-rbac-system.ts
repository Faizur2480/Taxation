/**
 * Isolated end-to-end verification suite for Global & Country-Wise RBAC (migration 006).
 * Uses a temporary SQLite database in os.tmpdir() — never touches data/gcc-tax-platform.db.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';
import { runRbacMigration } from '../apps/api/src/modules/e2e/rbac.migration';
import { RbacPermissionEngine } from '../apps/api/src/modules/e2e/rbac.engine';

let passed = 0;
let failed = 0;

function check(label: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${label}`);
  } catch (err: any) {
    failed++;
    console.error(`  FAIL  ${label}: ${err?.message || err}`);
  }
}

async function checkAsync(label: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${label}`);
  } catch (err: any) {
    failed++;
    console.error(`  FAIL  ${label}: ${err?.message || err}`);
  }
}

async function apiJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json };
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-rbac-verify-'));
  const dbPath = path.join(tmpDir, 'rbac-test.db');
  const store = new SqlitePlatformStore(dbPath);
  const engine = new RbacPermissionEngine(store);

  const app = express();
  app.use(express.json());
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  const prevBootstrapSecret = process.env.BOOTSTRAP_SECRET;
  const prevAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;

  try {
    console.log('\n=== RBAC System Verification Suite (Isolated Temp SQLite) ===\n');

    // 1. Migration idempotency & exact catalogue counts
    check('Migration 006 is idempotent when re-run', () => {
      runRbacMigration(store.db);
      runRbacMigration(store.db);
      const mig = store.db.prepare(`SELECT version FROM schema_migrations WHERE version = '006_global_country_rbac'`).get() as any;
      assert.equal(mig?.version, '006_global_country_rbac');
    });

    check('Seeds 1 Platform Super Admin role & 6 GCC countries', () => {
      const pCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM rbac_platform_roles`).get() as any).cnt;
      const cCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM rbac_countries`).get() as any).cnt;
      assert.equal(pCount, 1);
      assert.equal(cCount, 6);
    });

    check('Seeds exact country role counts (AE=16, SA=16, QA=14, BH=14, OM=14, KW=14 => 88 total)', () => {
      const counts = store.db
        .prepare(`SELECT country_code, COUNT(*) AS cnt FROM rbac_country_roles WHERE is_system = 1 GROUP BY country_code`)
        .all() as Array<{ country_code: string; cnt: number }>;
      const map = Object.fromEntries(counts.map((r) => [r.country_code, r.cnt]));
      assert.equal(map.AE, 16);
      assert.equal(map.SA, 16);
      assert.equal(map.QA, 14);
      assert.equal(map.BH, 14);
      assert.equal(map.OM, 14);
      assert.equal(map.KW, 14);
    });

    check('Seeds 49 centralized modules across 12 groups', () => {
      const modCnt = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM rbac_module_catalogue`).get() as any).cnt;
      const grpCnt = (store.db.prepare(`SELECT COUNT(DISTINCT group_name) AS cnt FROM rbac_module_catalogue`).get() as any).cnt;
      assert.equal(modCnt, 49);
      assert.equal(grpCnt, 12);
    });

    check('Platform Super Admin default permissions exclude confidential client tax modules', () => {
      const bad = store.db
        .prepare(
          `SELECT rp.permission_code
           FROM rbac_role_permissions rp
           JOIN rbac_platform_roles pr ON pr.id = rp.role_id
           WHERE rp.role_type = 'PLATFORM' AND rp.granted = 1
             AND (rp.permission_code LIKE 'vat.%' OR rp.permission_code LIKE 'cit.%' OR rp.permission_code LIKE 'documents.%' OR rp.permission_code LIKE 'clients.%' OR rp.permission_code LIKE 'invoices.%')`
        )
        .all();
      assert.equal(bad.length, 0);
    });

    // Initialize isolated workspace before sign-in
    process.env.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET || 'isolated-rbac-bootstrap-secret-2026';
    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
    const bootRes = await fetch(`${baseUrl}/auth/bootstrap`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET,
      },
      body: JSON.stringify({ password: 'StrongTestPassword!2026' }),
    });
    assert.equal(bootRes.status, 200, `bootstrap failed: ${bootRes.status}`);

    // Helper: register tenant admins via real public org registration + login
    const regA = await apiJson(baseUrl, 'POST', '/organizations/register', undefined, {
      tenantCode: 'TENANT_ALPHA_RBAC',
      tenantName: 'Tenant Alpha Tax Advisory',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Super Admin',
      adminEmail: 'alpha-super@test.local',
      adminPassword: 'StrongPassword!2026A',
    });
    assert.equal(regA.status, 201, `register Tenant A failed: ${JSON.stringify(regA.data)}`);
    const loginA = await apiJson(baseUrl, 'POST', '/auth/login', undefined, {
      email: 'alpha-super@test.local',
      password: 'StrongPassword!2026A',
    });
    assert.equal(loginA.status, 200, `login Tenant A failed: ${JSON.stringify(loginA.data)}`);
    const superToken = loginA.data.data.accessToken as string;
    const superUserId = loginA.data.data.user.id as string;
    const tenantA = loginA.data.data.user.tenantId as string;

    const regB = await apiJson(baseUrl, 'POST', '/organizations/register', undefined, {
      tenantCode: 'TENANT_BETA_RBAC',
      tenantName: 'Tenant Beta Holdings',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'beta-admin@test.local',
      adminPassword: 'StrongPassword!2026B',
    });
    assert.equal(regB.status, 201, `register Tenant B failed: ${JSON.stringify(regB.data)}`);
    const loginB = await apiJson(baseUrl, 'POST', '/auth/login', undefined, {
      email: 'beta-admin@test.local',
      password: 'StrongPassword!2026B',
    });
    assert.equal(loginB.status, 200, `login Tenant B failed: ${JSON.stringify(loginB.data)}`);
    const tenantBToken = loginB.data.data.accessToken as string;
    const tenantBUserId = loginB.data.data.user.id as string;
    const tenantB = loginB.data.data.user.tenantId as string;

    // Promote Alpha user explicitly to Platform Super Admin inside test DB
    store.db
      .prepare(
        `INSERT OR IGNORE INTO rbac_user_role_assignments (id, user_id, tenant_id, country_code, role_id, role_type, scope_type, status, assigned_by, starts_at, created_at, updated_at)
         VALUES ('ura-test-plat-alpha', ?, ?, 'ALL', 'prole-platform-super-admin', 'PLATFORM', 'GLOBAL', 'ACTIVE', 'test', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`
      )
      .run(superUserId, tenantA);
    // Ensure Alpha user's legacy role is set to SUPER_ADMIN for platform check parity
    store.db.prepare(`UPDATE e2e_memberships SET role_code = 'SUPER_ADMIN' WHERE user_id = ? AND tenant_id = ?`).run(superUserId, tenantA);
    store.db.prepare(`UPDATE e2e_sessions SET role_code = 'SUPER_ADMIN' WHERE user_id = ? AND tenant_id = ?`).run(superUserId, tenantA);

    // Create additional Tenant A users (AE Firm Admin, Tax Advisor, Client Viewer, Filing Officer, Partner)
    const createTenantUser = async (token: string, tenantId: string, fullName: string, email: string, legacyRole: string) => {
      const uid = `usr-${Math.random().toString(36).slice(2, 10)}`;
      const now = new Date().toISOString();
      const { hashPasswordScrypt } = await import('../apps/api/src/persistence/SqlitePlatformStore');
      const pw = 'StrongPassword!2026U';
      store.db
        .prepare(`INSERT INTO e2e_users (id, email, full_name, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`)
        .run(uid, email, fullName, hashPasswordScrypt(pw), now);
      store.db
        .prepare(`INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`)
        .run(`mem-${uid}`, tenantId, uid, legacyRole, now);
      const login = await apiJson(baseUrl, 'POST', '/auth/login', undefined, { email, password: pw });
      assert.equal(login.status, 200, `login failed for ${email}: ${JSON.stringify(login.data)}`);
      return { id: uid, token: login.data.data.accessToken as string };
    };

    const aeFirmAdmin = await createTenantUser(superToken, tenantA, 'UAE Firm Admin', 'ae-admin@test.local', 'COMPANY_ADMIN');
    const saFirmAdmin = await createTenantUser(superToken, tenantA, 'KSA Firm Admin', 'sa-admin@test.local', 'COMPANY_ADMIN');
    const taxAdvisor = await createTenantUser(superToken, tenantA, 'Tax Advisor', 'advisor@test.local', 'TAX_CONSULTANT');
    const clientViewer = await createTenantUser(superToken, tenantA, 'Client Viewer', 'viewer@test.local', 'EMPLOYEE');
    const filingOfficer = await createTenantUser(superToken, tenantA, 'Filing Officer', 'filing@test.local', 'EMPLOYEE');
    const taxManager = await createTenantUser(superToken, tenantA, 'Tax Manager', 'manager@test.local', 'TAX_MANAGER');

    // Also make Beta Admin explicit SA Firm Admin inside Tenant B (NOT Platform Super Admin!)
    await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
      userId: tenantBUserId,
      tenantId: tenantB,
      countryCode: 'SA',
      roleId: 'crole-sa-firm_admin',
      scopeType: 'COUNTRY',
    });

    // Seed two AE clients & one SA client inside Tenant A
    const nowIso = new Date().toISOString();
    store.db
      .prepare(
        `INSERT INTO e2e_clients (id, tenant_id, client_code, legal_name_en, country_code, created_by, created_at, updated_at)
         VALUES ('cli-ae-1', ?, 'AE-001', 'Alpha Emirates LLC', 'AE', ?, ?, ?),
                ('cli-ae-2', ?, 'AE-002', 'Desert Star Trading', 'AE', ?, ?, ?),
                ('cli-sa-1', ?, 'SA-001', 'Riyadh Industrial Co', 'SA', ?, ?, ?)`
      )
      .run(tenantA, superUserId, nowIso, nowIso, tenantA, superUserId, nowIso, nowIso, tenantA, superUserId, nowIso, nowIso);

    // 2. Assign explicit country roles via real API
    await checkAsync('Platform Super Admin assigns AE Firm Admin, SA Firm Admin, Advisor (Client 1), Viewer, Filing Officer, Manager', async () => {
      const r1 = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: aeFirmAdmin.id,
        tenantId: tenantA,
        countryCode: 'AE',
        roleId: 'crole-ae-firm_admin',
        scopeType: 'COUNTRY',
      });
      assert.equal(r1.status, 201);

      const r2 = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: saFirmAdmin.id,
        tenantId: tenantA,
        countryCode: 'SA',
        roleId: 'crole-sa-firm_admin',
        scopeType: 'COUNTRY',
      });
      assert.equal(r2.status, 201);

      const r3 = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: taxAdvisor.id,
        tenantId: tenantA,
        countryCode: 'AE',
        roleId: 'crole-ae-tax_advisor',
        scopeType: 'CLIENT',
        clientIds: ['cli-ae-1'],
      });
      assert.equal(r3.status, 201);

      const r4 = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: clientViewer.id,
        tenantId: tenantA,
        countryCode: 'AE',
        roleId: 'crole-ae-client_viewer',
        scopeType: 'CLIENT',
        clientIds: ['cli-ae-1'],
      });
      assert.equal(r4.status, 201);

      const r5 = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: filingOfficer.id,
        tenantId: tenantA,
        countryCode: 'AE',
        roleId: 'crole-ae-tax_filing_compliance_officer',
        scopeType: 'CLIENT',
        clientIds: ['cli-ae-1'],
      });
      assert.equal(r5.status, 201);

      const r6 = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: taxManager.id,
        tenantId: tenantA,
        countryCode: 'AE',
        roleId: 'crole-ae-tax_manager',
        scopeType: 'COUNTRY',
      });
      assert.equal(r6.status, 201);
    });

    // 3. Cross-country role mismatch rejected
    await checkAsync('Rejects assigning SA role under AE country code (400)', async () => {
      const bad = await apiJson(baseUrl, 'POST', '/rbac/assignments', superToken, {
        userId: taxAdvisor.id,
        tenantId: tenantA,
        countryCode: 'AE',
        roleId: 'crole-sa-vat_zakat_specialist',
      });
      assert.equal(bad.status, 400);
      assert.equal(bad.data.error.code, 'COUNTRY_ROLE_MISMATCH');
    });

    // 4. Platform Super Admin independence from confidential client tax docs
    await checkAsync('Platform Super Admin denied client tax documents by default (no implicit access)', async () => {
      const chk = await apiJson(baseUrl, 'GET', '/rbac/check?permission=documents.read&countryCode=AE&clientId=cli-ae-1', superToken);
      assert.equal(chk.status, 200);
      assert.equal(chk.data.data.allowed, false);
      assert.equal(chk.data.data.permission.reason, 'PLATFORM_ADMIN_NO_DEFAULT_CLIENT_DATA_ACCESS');
    });

    await checkAsync('Platform Super Admin allowed client documents ONLY with time-bound audited override', async () => {
      const ov = await apiJson(baseUrl, 'POST', '/rbac/overrides', superToken, {
        tenantId: tenantA,
        userId: superUserId,
        overrideType: 'CLIENT_DATA_ACCESS',
        targetType: 'CLIENT',
        targetId: 'cli-ae-1',
        reason: 'Customer support ticket #INC-8421 investigating missing PDF hash',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      assert.equal(ov.status, 201);

      const chkAllowed = await apiJson(baseUrl, 'GET', '/rbac/check?permission=documents.read&countryCode=AE&clientId=cli-ae-1', superToken);
      assert.equal(chkAllowed.data.data.allowed, true);
      assert.equal(chkAllowed.data.data.permission.scopeMode, 'OVERRIDE');

      const chkOtherClient = await apiJson(baseUrl, 'GET', '/rbac/check?permission=documents.read&countryCode=AE&clientId=cli-ae-2', superToken);
      assert.equal(chkOtherClient.data.data.allowed, false);
    });

    // 5. Firm Admin CANNOT access Platform Super Admin functions
    await checkAsync('Firm Admin denied Platform Super Admin permissions, role edits, and tenant subscriptions (403)', async () => {
      const r1 = await apiJson(baseUrl, 'PUT', '/rbac/roles/prole-platform-super-admin/permissions', aeFirmAdmin.token, {
        updates: [{ permissionCode: 'platform.tenants.delete', granted: false }],
      });
      assert.equal(r1.status, 403);

      const r2 = await apiJson(baseUrl, 'PUT', `/rbac/tenants/${tenantA}/subscriptions/vat`, aeFirmAdmin.token, {
        isSubscribed: false,
      });
      assert.equal(r2.status, 403);

      const r3 = await apiJson(baseUrl, 'PUT', '/rbac/countries/AE/modules/vat', aeFirmAdmin.token, {
        isEnabled: false,
      });
      assert.equal(r3.status, 403);

      const r4 = await apiJson(baseUrl, 'POST', '/rbac/assignments', aeFirmAdmin.token, {
        userId: aeFirmAdmin.id,
        tenantId: tenantA,
        countryCode: 'ALL',
        roleId: 'prole-platform-super-admin',
      });
      assert.equal(r4.status, 403);
    });

    // 6. Country isolation: UAE Firm Admin cannot manage Saudi Arabia
    await checkAsync('UAE Firm Admin cannot edit SA role permissions or assign SA roles (403)', async () => {
      const r1 = await apiJson(baseUrl, 'PUT', '/rbac/roles/crole-sa-tax_manager/permissions', aeFirmAdmin.token, {
        updates: [{ permissionCode: 'zakat.approve', granted: true }],
      });
      assert.equal(r1.status, 403);

      const r2 = await apiJson(baseUrl, 'POST', '/rbac/assignments', aeFirmAdmin.token, {
        userId: taxAdvisor.id,
        tenantId: tenantA,
        countryCode: 'SA',
        roleId: 'crole-sa-tax_analyst',
      });
      assert.equal(r2.status, 403);
    });

    // 7. Tenant isolation: Tenant B cannot inspect or modify Tenant A
    await checkAsync('Tenant B cannot inspect Tenant A overview, users, or assignments (403)', async () => {
      const r1 = await apiJson(baseUrl, 'GET', `/rbac/overview?tenantId=${tenantA}`, tenantBToken);
      assert.equal(r1.status, 403);
      const r2 = await apiJson(baseUrl, 'GET', `/rbac/assignments?tenantId=${tenantA}`, tenantBToken);
      assert.equal(r2.status, 403);
      const r3 = await apiJson(baseUrl, 'POST', '/rbac/assignments', tenantBToken, {
        userId: taxAdvisor.id,
        tenantId: tenantA,
        countryCode: 'SA',
        roleId: 'crole-sa-tax_analyst',
      });
      assert.equal(r3.status, 403);
    });

    // 8. Client isolation & read-only client viewer
    await checkAsync('Tax Advisor allowed assigned Client 1, denied unassigned Client 2', async () => {
      const ok = await apiJson(baseUrl, 'GET', '/rbac/check?permission=vat.read&countryCode=AE&clientId=cli-ae-1', taxAdvisor.token);
      assert.equal(ok.data.data.allowed, true);
      const denied = await apiJson(baseUrl, 'GET', '/rbac/check?permission=vat.read&countryCode=AE&clientId=cli-ae-2', taxAdvisor.token);
      assert.equal(denied.data.data.allowed, false);
    });

    await checkAsync('Client Viewer is strictly read-only (denied create/approve/submit)', async () => {
      const rRead = await apiJson(baseUrl, 'GET', '/rbac/check?permission=vat.read&countryCode=AE&clientId=cli-ae-1', clientViewer.token);
      const rCreate = await apiJson(baseUrl, 'GET', '/rbac/check?permission=vat.create&countryCode=AE&clientId=cli-ae-1', clientViewer.token);
      const rApprove = await apiJson(baseUrl, 'GET', '/rbac/check?permission=vat.approve&countryCode=AE&clientId=cli-ae-1', clientViewer.token);
      const rSubmit = await apiJson(baseUrl, 'GET', '/rbac/check?permission=filing.submit&countryCode=AE&clientId=cli-ae-1', clientViewer.token);
      assert.equal(rRead.data.data.allowed, true);
      assert.equal(rCreate.data.data.allowed, false);
      assert.equal(rApprove.data.data.allowed, false);
      assert.equal(rSubmit.data.data.allowed, false);
    });

    // 9. Distinct Approve vs Submit
    await checkAsync('Approve and Submit are enforced distinctly (Filing Officer can submit but NOT approve; Manager can approve but NOT submit)', async () => {
      const foApprove = await apiJson(baseUrl, 'GET', '/rbac/check?permission=filing.approve&countryCode=AE&clientId=cli-ae-1', filingOfficer.token);
      const foSubmit = await apiJson(baseUrl, 'GET', '/rbac/check?permission=filing.submit&countryCode=AE&clientId=cli-ae-1', filingOfficer.token);
      assert.equal(foApprove.data.data.allowed, false);
      assert.equal(foSubmit.data.data.allowed, true);

      const mgrApprove = await apiJson(baseUrl, 'GET', '/rbac/check?permission=vat.approve&countryCode=AE', taxManager.token);
      const mgrSubmit = await apiJson(baseUrl, 'GET', '/rbac/check?permission=filing.submit&countryCode=AE', taxManager.token);
      assert.equal(mgrApprove.data.data.allowed, true);
      assert.equal(mgrSubmit.data.data.allowed, false);
    });

    // 10. Separation of Duties (SoD) + explicit override
    await checkAsync('SoD denies preparer self-approval until audited SOD_SELF_APPROVAL override is created', async () => {
      const blocked = await apiJson(
        baseUrl,
        'GET',
        `/rbac/check?permission=vat.approve&countryCode=AE&preparerUserId=${taxManager.id}&targetType=VAT_RETURN&targetId=ret-2026-q1`,
        taxManager.token
      );
      assert.equal(blocked.data.data.allowed, false);
      assert.match(blocked.data.data.sod.reason, /SEPARATION_OF_DUTIES_VIOLATION/);

      const ov = await apiJson(baseUrl, 'POST', '/rbac/overrides', aeFirmAdmin.token, {
        tenantId: tenantA,
        userId: taxManager.id,
        overrideType: 'SOD_SELF_APPROVAL',
        targetType: 'VAT_RETURN',
        targetId: 'ret-2026-q1',
        reason: 'Emergency partner travel; documented approval by Firm Admin',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      assert.equal(ov.status, 201);

      const permitted = await apiJson(
        baseUrl,
        'GET',
        `/rbac/check?permission=vat.approve&countryCode=AE&preparerUserId=${taxManager.id}&targetType=VAT_RETURN&targetId=ret-2026-q1`,
        taxManager.token
      );
      assert.equal(permitted.data.data.allowed, true);
      assert.equal(permitted.data.data.sod.overrideUsed, true);
    });

    // 11. Country module disablement & Tenant subscription override role permissions
    await checkAsync('Country module disablement (QA VAT disabled by default) cannot be overridden by role permission', async () => {
      const res = engine.checkPermission({
        userId: superUserId,
        tenantId: tenantA,
        permissionCode: 'vat.read',
        countryCode: 'QA',
      });
      assert.equal(res.allowed, false);
      assert.match(res.reason, /MODULE_DISABLED_IN_COUNTRY/);
    });

    await checkAsync('Unsubscribing tenant from Transfer Pricing denies tp.read even when role grants it', async () => {
      const unsub = await apiJson(baseUrl, 'PUT', `/rbac/tenants/${tenantA}/subscriptions/tp`, superToken, {
        isSubscribed: false,
      });
      assert.equal(unsub.status, 200);

      const denied = await apiJson(baseUrl, 'GET', '/rbac/check?permission=tp.read&countryCode=AE', taxManager.token);
      assert.equal(denied.data.data.allowed, false);
      assert.match(denied.data.data.permission.reason, /TENANT_MODULE_NOT_SUBSCRIBED/);

      // Re-subscribe to keep state clean
      await apiJson(baseUrl, 'PUT', `/rbac/tenants/${tenantA}/subscriptions/tp`, superToken, { isSubscribed: true });
    });

    // 12. Permission Editor PUT (EXPLICIT) & Reset (INHERITED) updates effective-access immediately
    await checkAsync('Editing role permissions updates effective-access immediately and Reset restores defaults', async () => {
      const before = await apiJson(baseUrl, 'GET', '/rbac/effective-access?countryCode=AE', taxAdvisor.token);
      assert.equal(before.data.data.permissions.includes('vat.export'), false);

      const edit = await apiJson(baseUrl, 'PUT', '/rbac/roles/crole-ae-tax_advisor/permissions', aeFirmAdmin.token, {
        updates: [{ permissionCode: 'vat.export', granted: true }],
      });
      assert.equal(edit.status, 200);
      assert.equal(edit.data.data.updatedCount, 1);

      const after = await apiJson(baseUrl, 'GET', '/rbac/effective-access?countryCode=AE', taxAdvisor.token);
      assert.equal(after.data.data.permissions.includes('vat.export'), true);

      const reset = await apiJson(baseUrl, 'POST', '/rbac/roles/crole-ae-tax_advisor/reset-permissions', aeFirmAdmin.token);
      assert.equal(reset.status, 200);

      const afterReset = await apiJson(baseUrl, 'GET', '/rbac/effective-access?countryCode=AE', taxAdvisor.token);
      assert.equal(afterReset.data.data.permissions.includes('vat.export'), false);
    });

    // 13. Immutable hash-chained audit verification
    check('All RBAC operations recorded into immutable hash-chained e2e_audit_logs', () => {
      const chain = store.verifyAuditChain(tenantA);
      assert.equal(chain.isValid, true, `Audit chain broken at ${chain.brokenAtId}`);
      const rbacEvents = (
        store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_audit_logs WHERE action LIKE 'RBAC_%'`).get() as { cnt: number }
      ).cnt;
      assert.ok(rbacEvents >= 10, `Expected >=10 RBAC audit events, got ${rbacEvents}`);
    });
  } finally {
    server.close();
    store.db.close();
    if (prevBootstrapSecret === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = prevBootstrapSecret;
    if (prevAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = prevAllowSuper;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\n=== Summary: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal verification error:', err);
  process.exit(1);
});
