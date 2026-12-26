import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';
import { DEMO_96_PERSONA_MATRIX } from '../apps/api/src/modules/demo-personas/demo96.catalogue';

interface CheckResult {
  name: string;
  ok: boolean;
  detail?: string;
}

const results: CheckResult[] = [];

function check(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  if (ok) {
    console.log(`  PASS  ${name}`);
  } else {
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function reqJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.headers || {}),
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-demo96-'));
  const savedDemo = process.env.ENABLE_DEMO_LOGIN;
  const savedNodeEnv = process.env.NODE_ENV;
  const savedBootstrap = process.env.BOOTSTRAP_SECRET;
  const savedBootSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;

  delete process.env.ENABLE_DEMO_LOGIN;
  delete process.env.ALLOW_DEMO_LOGIN_IN_PROD;
  process.env.NODE_ENV = 'test';

  const store = new SqlitePlatformStore(path.join(tmpDir, 'demo96.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1/e2e`;

  try {
    console.log('\n=== 96-Persona GCC Demonstration & Decommissioning Verification ===\n');

    // 1. Fail-closed when ENABLE_DEMO_LOGIN is unset
    const disabledMatrix = await reqJson(base, 'GET', '/demo-personas/matrix');
    const disabledActivate = await reqJson(base, 'POST', '/demo-personas/activate', {
      body: { personaId: 'demo-ae-cfo' },
    });
    check(
      'Fail-closed by default when ENABLE_DEMO_LOGIN is unset (403)',
      disabledMatrix.status === 403 && disabledActivate.status === 403,
      `matrix=${disabledMatrix.status}, activate=${disabledActivate.status}`
    );

    // 2. Production guard blocks demo-personas even when ENABLE_DEMO_LOGIN=true
    process.env.ENABLE_DEMO_LOGIN = 'true';
    process.env.NODE_ENV = 'production';
    const prodBlocked = await reqJson(base, 'GET', '/demo-personas/matrix');
    check('Production mode blocks /demo-personas/matrix without ALLOW_DEMO_LOGIN_IN_PROD (403)', prodBlocked.status === 403);
    process.env.NODE_ENV = 'test';

    // 3. Matrix completeness: 6 countries x 16 roles = 96 unique .demo identities
    const matrixRes = await reqJson(base, 'GET', '/demo-personas/matrix');
    const personas = matrixRes.json?.data?.personas || [];
    const countries = matrixRes.json?.data?.countries || [];
    const roles = matrixRes.json?.data?.roles || [];
    const byCountry: Record<string, number> = {};
    for (const p of personas) {
      byCountry[p.countryCode] = (byCountry[p.countryCode] || 0) + 1;
    }
    const allSixHave16 =
      ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].every((cc) => byCountry[cc] === 16);
    const uniqueIds = new Set(personas.map((p: any) => p.id)).size;

    check(
      'Matrix exposes 96 unique identities (6 countries x 16 authoritative RBAC roles)',
      matrixRes.status === 200 &&
        personas.length === 96 &&
        countries.length === 6 &&
        roles.length === 16 &&
        allSixHave16 &&
        uniqueIds === 96,
      `total=${personas.length}, countries=${countries.length}, roles=${roles.length}, uniqueIds=${uniqueIds}`
    );

    // 4. Individual backend authentication, /auth/me, /rbac/effective-access, /context, and read-only enforcement for ALL 96 personas
    let authPassedCount = 0;
    let readOnlyBlockedCount = 0;
    const authFailures: string[] = [];

    for (const p of DEMO_96_PERSONA_MATRIX) {
      const act = await reqJson(base, 'POST', '/demo-personas/activate', {
        body: { personaId: p.id },
      });
      const tok = act.json?.data?.accessToken as string | undefined;
      if (
        act.status !== 200 ||
        !tok ||
        act.json?.data?.isDemoSession !== true ||
        act.json?.data?.user?.id !== p.id ||
        act.json?.data?.user?.role !== p.roleCode ||
        act.json?.data?.user?.tenantId !== p.tenantId
      ) {
        authFailures.push(`${p.id}: activate=${act.status}`);
        continue;
      }

      const me = await reqJson(base, 'GET', '/auth/me', { token: tok });
      const eff = await reqJson(base, 'GET', `/rbac/effective-access?countryCode=${p.countryCode}`, { token: tok });
      const ctx = await reqJson(base, 'GET', `/demo-personas/context?countryCode=${p.countryCode}`, { token: tok });

      if (
        me.status !== 200 ||
        me.json?.data?.user?.id !== p.id ||
        eff.status !== 200 ||
        !Array.isArray(eff.json?.data?.enabledModules) ||
        eff.json.data.enabledModules.length === 0 ||
        ctx.status !== 200 ||
        !Array.isArray(ctx.json?.data?.moduleSegregation?.accessibleModules)
      ) {
        authFailures.push(`${p.id}: me=${me.status}, eff=${eff.status}, ctx=${ctx.status}`);
        continue;
      }

      if (p.roleCode === 'AUDITOR' || p.roleCode === 'CLIENT_USER') {
        const mutRes = await reqJson(base, 'POST', '/tasks', {
          token: tok,
          body: { title: 'Blocked Read-Only Task' },
        });
        if (mutRes.status === 403) {
          readOnlyBlockedCount += 1;
        } else {
          authFailures.push(`${p.id}: expected 403 on POST /tasks, got ${mutRes.status}`);
          continue;
        }
      }

      authPassedCount += 1;
    }

    check(
      `All 96 personas individually authenticate via RS256 JWT + /auth/me + /rbac/effective-access + /context (${authPassedCount}/96)`,
      authPassedCount === 96 && authFailures.length === 0,
      authFailures.slice(0, 5).join('; ')
    );
    check(
      `All 12 read-only personas (AUDITOR & CLIENT_USER x 6 countries) blocked with 403 on mutations (${readOnlyBlockedCount}/12)`,
      readOnlyBlockedCount === 12
    );

    // 5. Secure persona switching: previous session token is revoked upon switch
    const sw1 = await reqJson(base, 'POST', '/demo-personas/activate', { body: { personaId: 'demo-ae-cfo' } });
    const tok1 = sw1.json?.data?.accessToken as string;
    const sw2 = await reqJson(base, 'POST', '/demo-personas/activate', {
      token: tok1,
      body: { personaId: 'demo-sa-tax_manager' },
    });
    const tok2 = sw2.json?.data?.accessToken as string;
    const oldMe = await reqJson(base, 'GET', '/auth/me', { token: tok1 });
    const newMe = await reqJson(base, 'GET', '/auth/me', { token: tok2 });
    check(
      'Persona switching revokes prior demo session (401) and issues new RS256 session (200)',
      oldMe.status === 401 && newMe.status === 200 && newMe.json?.data?.user?.id === 'demo-sa-tax_manager',
      `oldMe=${oldMe.status}, newMe=${newMe.status}, newId=${newMe.json?.data?.user?.id}`
    );

    // 6. Tenant isolation across synthetic demo tenants (Tenant A vs Tenant B)
    const tenantAPractice = await reqJson(base, 'POST', '/demo-personas/activate', { body: { personaId: 'demo-ae-practice_manager' } });
    const tokA = tenantAPractice.json?.data?.accessToken as string;
    const createCompA = await reqJson(base, 'POST', '/companies', {
      token: tokA,
      body: { companyCode: 'DEMO96-AE', nameEn: 'Demo96 Tenant A Isolated Co', baseCurrency: 'AED' },
    });
    const compAId = createCompA.json?.data?.id;

    const tenantBAdmin = await reqJson(base, 'POST', '/demo-personas/activate', { body: { personaId: 'demo-ae-company_admin' } });
    const tokB = tenantBAdmin.json?.data?.accessToken as string;
    const listCompB = await reqJson(base, 'GET', '/companies', { token: tokB });
    const compBIds = (listCompB.json?.data || []).map((c: any) => c.id);
    const crossGet = compAId ? await reqJson(base, 'GET', `/companies/${compAId}`, { token: tokB }) : { status: 404 };
    check(
      'Cross-tenant isolation: Tenant B COMPANY_ADMIN cannot see Tenant A synthetic company',
      createCompA.status === 201 && !compBIds.includes(compAId) && (crossGet.status === 403 || crossGet.status === 404),
      `createA=${createCompA.status}, inB=${compBIds.includes(compAId)}, crossGet=${crossGet.status}`
    );

    // 7. Audit chain verification for Tenant A & Tenant B
    const tenantAAuditor = await reqJson(base, 'POST', '/demo-personas/activate', { body: { personaId: 'demo-ae-auditor' } });
    const tokAAudit = tenantAAuditor.json?.data?.accessToken as string;
    const auditA = await reqJson(base, 'GET', '/audit/verify', { token: tokAAudit });
    const auditB = await reqJson(base, 'GET', '/audit/verify', { token: tokB });
    check(
      'Cryptographic SHA-256 audit hash chain valid for Tenant A and Tenant B after 96-persona tests',
      auditA.status === 200 && auditA.json?.data?.isValid === true && auditB.status === 200 && auditB.json?.data?.isValid === true,
      `validA=${auditA.json?.data?.isValid}, validB=${auditB.json?.data?.isValid}`
    );

    // 8. Decommissioning & commercial auth restoration
    const superAct = await reqJson(base, 'POST', '/demo-personas/activate', { body: { personaId: 'demo-ae-super_admin' } });
    const superTok = superAct.json?.data?.accessToken as string;
    const decommRes = await reqJson(base, 'POST', '/demo-personas/decommission', { token: superTok });
    delete process.env.ENABLE_DEMO_LOGIN;

    const afterDecommMatrix = await reqJson(base, 'GET', '/demo-personas/matrix');
    const afterDecommActivate = await reqJson(base, 'POST', '/demo-personas/activate', {
      body: { personaId: 'demo-ae-cfo' },
    });
    const afterDecommTokenCheck = await reqJson(base, 'GET', '/auth/me', { token: tok2 });

    // Commercial bootstrap + login still works after demo decommissioning
    const secret = `comm_${crypto.randomBytes(12).toString('hex')}`;
    const commPass = `CommercialPass!${crypto.randomBytes(6).toString('hex')}9`;
    process.env.BOOTSTRAP_SECRET = secret;
    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
    const bootRes = await reqJson(base, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': secret },
      body: { password: commPass },
    });
    const commLogin = await reqJson(base, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: commPass },
    });

    check(
      'Demo decommissioning revokes all 96 demo identities & sessions, preserves audit logs, blocks demo routes (403), and preserves commercial auth',
      decommRes.status === 200 &&
        decommRes.json?.data?.usersDeactivated === 96 &&
        decommRes.json?.data?.auditLogsPreserved > 0 &&
        afterDecommMatrix.status === 403 &&
        afterDecommActivate.status === 403 &&
        afterDecommTokenCheck.status === 401 &&
        bootRes.status === 200 &&
        commLogin.status === 200,
      `deactivated=${decommRes.json?.data?.usersDeactivated}, auditPreserved=${decommRes.json?.data?.auditLogsPreserved}, matrixAfter=${afterDecommMatrix.status}, tokAfter=${afterDecommTokenCheck.status}, commLogin=${commLogin.status}`
    );

    const passed = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n96-Persona Demo & Decommissioning Summary: ${passed} passed, ${failed} failed\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.closeAllConnections?.();
    server.close();
    store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (savedDemo === undefined) delete process.env.ENABLE_DEMO_LOGIN;
    else process.env.ENABLE_DEMO_LOGIN = savedDemo;
    if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedNodeEnv;
    if (savedBootstrap === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = savedBootstrap;
    if (savedBootSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = savedBootSuper;
  }
}

void main();
