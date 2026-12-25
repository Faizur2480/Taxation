/**
 * Isolated end-to-end verification suite for all 16 canonical roles,
 * read-only invariants, P0 write-permission fixes, tenant isolation,
 * Separation of Duties, live /risks endpoint, and audit hash chain integrity.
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

const EXPECTED_16_ROLES = [
  'SUPER_ADMIN',
  'COMPANY_ADMIN',
  'CFO',
  'TAX_DIRECTOR',
  'PRACTICE_MANAGER',
  'TAX_MANAGER',
  'SENIOR_TAX_CONSULTANT',
  'TAX_CONSULTANT',
  'FINANCE_MANAGER',
  'ACCOUNTANT',
  'COMPLIANCE_OFFICER',
  'AUDITOR',
  'CLIENT_RELATIONSHIP_MANAGER',
  'OPERATIONS_EXECUTIVE',
  'EMPLOYEE',
  'CLIENT_USER',
] as const;

let passed = 0;
let failed = 0;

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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-16roles-verify-'));
  const dbPath = path.join(tmpDir, 'roles16-test.db');
  const prevDemoFlag = process.env.ENABLE_DEMO_LOGIN;
  const prevBootstrapSecret = process.env.BOOTSTRAP_SECRET;
  const prevAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  process.env.ENABLE_DEMO_LOGIN = 'true';
  process.env.BOOTSTRAP_SECRET = 'isolated-16roles-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const store = new SqlitePlatformStore(dbPath);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  const tokensByRole = new Map<string, { token: string; user: any }>();

  try {
    console.log('\n=== 16-Role Canonical RBAC & Security Verification Suite ===\n');

    let demoAccounts: any[] = [];
    const expectedDemoRoles = EXPECTED_16_ROLES.filter((r) => r !== 'SUPER_ADMIN');
    await checkAsync('GET /auth/demo-accounts returns 15 non-SUPER_ADMIN demo personas and excludes SUPER_ADMIN', async () => {
      const r = await apiJson(baseUrl, 'GET', '/auth/demo-accounts');
      assert.equal(r.status, 200, `Expected 200, got ${r.status}`);
      demoAccounts = r.data?.data?.accounts || [];
      assert.equal(demoAccounts.length, 15, `Expected 15 non-SUPER_ADMIN accounts, got ${demoAccounts.length}`);
      const roleSet = new Set(demoAccounts.map((a) => a.roleCode));
      assert.equal(roleSet.has('SUPER_ADMIN'), false, 'SUPER_ADMIN must never appear in demo directory');
      for (const expectedRole of expectedDemoRoles) {
        assert.ok(roleSet.has(expectedRole), `Missing canonical role in demo directory: ${expectedRole}`);
      }
      const blockedDemo = await apiJson(baseUrl, 'POST', '/auth/demo-login', undefined, { demoAccountId: 'u-superadmin' });
      assert.equal(blockedDemo.status, 403, `Expected 403 when attempting SUPER_ADMIN demo login, got ${blockedDemo.status}`);
    });

    await checkAsync('SUPER_ADMIN authenticates via isolated bootstrap + /auth/login (not demo-login)', async () => {
      const adminPw = 'Strong16RolesAdmin!2026';
      const bootRes = await fetch(`${baseUrl}/auth/bootstrap`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET!,
        },
        body: JSON.stringify({ password: adminPw }),
      });
      assert.equal(bootRes.status, 200, `Bootstrap failed: ${bootRes.status}`);
      const login = await apiJson(baseUrl, 'POST', '/auth/login', undefined, {
        email: 'superadmin@gccholdings.demo',
        password: adminPw,
      });
      assert.equal(login.status, 200, `SUPER_ADMIN login failed: ${JSON.stringify(login.data)}`);
      const token = login.data?.data?.accessToken;
      const user = login.data?.data?.user;
      assert.ok(typeof token === 'string' && token.length > 20, 'Missing JWT for SUPER_ADMIN');
      assert.equal(user?.role, 'SUPER_ADMIN');
      tokensByRole.set('SUPER_ADMIN', { token, user });
    });

    for (const acc of demoAccounts) {
      await checkAsync(`Demo login + /auth/me + /rbac/effective-access for ${acc.roleCode} (${acc.id})`, async () => {
        const login = await apiJson(baseUrl, 'POST', '/auth/demo-login', undefined, { demoAccountId: acc.id });
        assert.equal(login.status, 200, `Login failed for ${acc.id}: ${JSON.stringify(login.data)}`);
        const token = login.data?.data?.accessToken;
        const user = login.data?.data?.user;
        assert.ok(typeof token === 'string' && token.length > 20, `Missing JWT for ${acc.id}`);
        assert.equal(user?.role, acc.roleCode, `Role mismatch for ${acc.id}`);
        tokensByRole.set(acc.roleCode, { token, user });

        const me = await apiJson(baseUrl, 'GET', '/auth/me', token);
        assert.equal(me.status, 200, `/auth/me failed for ${acc.roleCode}: ${me.status}`);
        assert.equal(me.data?.data?.user?.role, acc.roleCode);

        const eff = await apiJson(baseUrl, 'GET', '/rbac/effective-access', token);
        assert.equal(eff.status, 200, `/rbac/effective-access failed for ${acc.roleCode}: ${eff.status}`);
        assert.equal(eff.data?.data?.userId, acc.id);
      });
    }

    // Grab Tenant A entity/client reference for task/timesheet & isolation tests
    const superToken = tokensByRole.get('SUPER_ADMIN')!.token;
    const tenantBToken = tokensByRole.get('COMPANY_ADMIN')!.token;
    const auditorToken = tokensByRole.get('AUDITOR')!.token;
    const clientUserToken = tokensByRole.get('CLIENT_USER')!.token;
    const accountantToken = tokensByRole.get('ACCOUNTANT')!.token;

    const entRes = await apiJson(baseUrl, 'GET', '/entities', superToken);
    const tenantAEntities: any[] = entRes.data?.data || [];
    const tenantAEntityId = tenantAEntities[0]?.id;
    assert.ok(tenantAEntityId, 'Expected at least one seeded Tenant A legal entity');

    // Create a Tenant A task as SUPER_ADMIN so PATCH/isolation tests have a real target
    let createdTaskId = '';
    await checkAsync('SUPER_ADMIN can create a task (POST /tasks requires task.write)', async () => {
      const r = await apiJson(baseUrl, 'POST', '/tasks', superToken, {
        title: '16-Role RBAC Audit Task',
        legalEntityId: tenantAEntityId,
        priority: 'HIGH',
        jurisdiction: 'AE',
      });
      assert.ok(r.status === 200 || r.status === 201, `Expected 200/201, got ${r.status}: ${JSON.stringify(r.data)}`);
      createdTaskId = r.data?.data?.id || '';
      assert.ok(createdTaskId, 'Expected created task id');
    });

    // Verify P0 read-only defense-in-depth for AUDITOR and CLIENT_USER
    for (const roRole of ['AUDITOR', 'CLIENT_USER'] as const) {
      const roToken = tokensByRole.get(roRole)!.token;
      await checkAsync(`P0 read-only block: ${roRole} denied 403 on POST /tasks`, async () => {
        const r = await apiJson(baseUrl, 'POST', '/tasks', roToken, { title: 'Blocked task' });
        assert.equal(r.status, 403, `Expected 403, got ${r.status}`);
      });
      await checkAsync(`P0 read-only block: ${roRole} denied 403 on PATCH /tasks/:id`, async () => {
        const r = await apiJson(baseUrl, 'PATCH', `/tasks/${createdTaskId}`, roToken, { status: 'DONE' });
        assert.equal(r.status, 403, `Expected 403, got ${r.status}`);
      });
      await checkAsync(`P0 read-only block: ${roRole} denied 403 on POST /timesheets`, async () => {
        const r = await apiJson(baseUrl, 'POST', '/timesheets', roToken, {
          workDate: '2026-12-20',
          hours: 2,
          description: 'Blocked entry',
        });
        assert.equal(r.status, 403, `Expected 403, got ${r.status}`);
      });
      await checkAsync(`P0 read-only block: ${roRole} denied 403 on POST /timesheets/:id/submit`, async () => {
        const r = await apiJson(baseUrl, 'POST', '/timesheets/nonexistent-ts/submit', roToken, {});
        assert.equal(r.status, 403, `Expected 403, got ${r.status}`);
      });
      await checkAsync(`P0 read-only block: ${roRole} denied 403 on POST /companies`, async () => {
        const r = await apiJson(baseUrl, 'POST', '/companies', roToken, { nameEn: 'Unauthorized Co' });
        assert.equal(r.status, 403, `Expected 403, got ${r.status}`);
      });
      await checkAsync(`P0 read-only block: ${roRole} denied 403 on POST /documents/upload`, async () => {
        const r = await apiJson(baseUrl, 'POST', '/documents/upload', roToken, { fileName: 'blocked.pdf' });
        assert.equal(r.status, 403, `Expected 403, got ${r.status}`);
      });
    }

    // Verify authorized internal roles can write tasks & timesheets (and cannot self-approve)
    const writeRoles = [
      'EMPLOYEE',
      'ACCOUNTANT',
      'TAX_MANAGER',
      'PRACTICE_MANAGER',
      'CLIENT_RELATIONSHIP_MANAGER',
      'OPERATIONS_EXECUTIVE',
    ] as const;

    for (const wRole of writeRoles) {
      const wToken = tokensByRole.get(wRole)!.token;
      await checkAsync(`${wRole} allowed to create a task (task.write)`, async () => {
        const r = await apiJson(baseUrl, 'POST', '/tasks', wToken, {
          title: `Task by ${wRole}`,
          priority: 'MEDIUM',
          jurisdiction: 'AE',
        });
        assert.ok(r.status === 200 || r.status === 201, `Expected 200/201 for ${wRole}, got ${r.status}: ${JSON.stringify(r.data)}`);
      });
    }

    await checkAsync('Timesheet SoD: ACCOUNTANT cannot approve; TAX_MANAGER cannot self-approve submitted timesheet', async () => {
      const created = await apiJson(baseUrl, 'POST', '/timesheets', accountantToken, {
        workDate: '2026-12-21',
        hours: 3.5,
        billable: true,
        description: 'VAT reconciliation preparation',
      });
      assert.ok(created.status === 200 || created.status === 201, `Create TS failed: ${created.status} ${JSON.stringify(created.data)}`);
      const tsId = created.data?.data?.id;
      assert.ok(tsId, 'Missing timesheet id');

      const submitted = await apiJson(baseUrl, 'POST', `/timesheets/${tsId}/submit`, accountantToken, {});
      assert.equal(submitted.status, 200, `Submit TS failed: ${submitted.status} ${JSON.stringify(submitted.data)}`);

      const accApprove = await apiJson(baseUrl, 'POST', `/timesheets/${tsId}/decision`, accountantToken, { decision: 'APPROVED' });
      assert.equal(accApprove.status, 403, `Expected 403 for ACCOUNTANT decision, got ${accApprove.status}`);

      // Also verify self-approval SoD for a role that holds approval.approve (TAX_MANAGER)
      const mgrToken = tokensByRole.get('TAX_MANAGER')!.token;
      const mgrTs = await apiJson(baseUrl, 'POST', '/timesheets', mgrToken, {
        workDate: '2026-12-22',
        hours: 2,
        billable: true,
        description: 'Tax memo review',
      });
      const mgrTsId = mgrTs.data?.data?.id;
      await apiJson(baseUrl, 'POST', `/timesheets/${mgrTsId}/submit`, mgrToken, {});
      const mgrSelfApprove = await apiJson(baseUrl, 'POST', `/timesheets/${mgrTsId}/decision`, mgrToken, { decision: 'APPROVED' });
      assert.equal(mgrSelfApprove.status, 403, `Expected 403 on TAX_MANAGER self-approval, got ${mgrSelfApprove.status}`);
    });

    // Live GET /risks endpoint & tenant isolation
    await checkAsync('GET /risks works for SUPER_ADMIN and AUDITOR (read-only allowed)', async () => {
      const r1 = await apiJson(baseUrl, 'GET', '/risks', superToken);
      assert.equal(r1.status, 200, `Expected 200 for SUPER_ADMIN, got ${r1.status}`);
      assert.ok(Array.isArray(r1.data?.data), 'Expected risks array');

      const r2 = await apiJson(baseUrl, 'GET', '/risks', auditorToken);
      assert.equal(r2.status, 200, `Expected 200 for AUDITOR, got ${r2.status}`);
    });

    await checkAsync('Tenant isolation: Tenant B COMPANY_ADMIN cannot read Tenant A entities, risks, or tasks', async () => {
      const crossEnt = await apiJson(baseUrl, 'GET', `/entities/${tenantAEntityId}/accounts`, tenantBToken);
      assert.ok(crossEnt.status === 403 || crossEnt.status === 404, `Cross-tenant accounts leaked: ${crossEnt.status}`);

      const crossRisk = await apiJson(baseUrl, 'GET', `/risks?legalEntityId=${encodeURIComponent(tenantAEntityId)}`, tenantBToken);
      assert.ok(crossRisk.status === 403 || crossRisk.status === 404, `Cross-tenant risks leaked: ${crossRisk.status}`);

      const tenantBTasks = await apiJson(baseUrl, 'GET', '/tasks', tenantBToken);
      assert.equal(tenantBTasks.status, 200);
      const taskRows = Array.isArray(tenantBTasks.data?.data?.tasks) ? tenantBTasks.data.data.tasks : [];
      const ids = taskRows.map((t: any) => t.id);
      assert.ok(!ids.includes(createdTaskId), 'Tenant B received Tenant A task!');
    });

    await checkAsync('GET /audit/verify validates cryptographic SHA-256 audit hash chain', async () => {
      const r = await apiJson(baseUrl, 'GET', '/audit/verify', superToken);
      assert.equal(r.status, 200, `Expected 200, got ${r.status}`);
      assert.equal(r.data?.data?.isValid, true, `Audit chain invalid: ${JSON.stringify(r.data)}`);
    });

    await checkAsync('SUPER_ADMIN can inspect global organizations (/organizations/all); non-superadmin denied', async () => {
      const okRes = await apiJson(baseUrl, 'GET', '/organizations/all', superToken);
      assert.equal(okRes.status, 200, `Expected 200 for SUPER_ADMIN, got ${okRes.status}`);
      const deniedRes = await apiJson(baseUrl, 'GET', '/organizations/all', clientUserToken);
      assert.equal(deniedRes.status, 403, `Expected 403 for CLIENT_USER, got ${deniedRes.status}`);
    });
  } finally {
    if (prevDemoFlag === undefined) delete process.env.ENABLE_DEMO_LOGIN;
    else process.env.ENABLE_DEMO_LOGIN = prevDemoFlag;
    if (prevBootstrapSecret === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = prevBootstrapSecret;
    if (prevAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = prevAllowSuper;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      store.db.close();
    } catch {
      // ignore
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\n16-Role RBAC Verification Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal error in verify-16-roles-rbac:', err);
  process.exit(1);
});
