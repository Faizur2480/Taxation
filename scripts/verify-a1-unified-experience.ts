import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';

interface CheckResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: CheckResult[] = [];
function record(name: string, passed: boolean, detail?: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function httpJson(
  url: string,
  method = 'GET',
  body?: unknown,
  headers?: Record<string, string>
): Promise<{ status: number; json: any }> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function main() {
  const prevEnableDemo = process.env.ENABLE_DEMO_LOGIN;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBootstrap = process.env.BOOTSTRAP_SECRET;
  process.env.NODE_ENV = 'test';
  process.env.ENABLE_DEMO_LOGIN = 'true';
  process.env.BOOTSTRAP_SECRET = 'isolated-a1-test-bootstrap-secret-2026';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-a1-verify-'));
  const dbPath = path.join(tmpDir, 'a1-isolated.db');
  const store = new SqlitePlatformStore(dbPath, path.join(tmpDir, 'vault'));

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    // 1. Unauthenticated requests rejected
    const unauthDash = await httpJson(`${base}/dashboard/summary`);
    record('unauth_dashboard_summary_401', unauthDash.status === 401, `status=${unauthDash.status}`);

    const unauthEnt = await httpJson(`${base}/entities`);
    record('unauth_entities_401', unauthEnt.status === 401, `status=${unauthEnt.status}`);

    // 2. Forged bearer token rejected
    const forgedDash = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, {
      Authorization: 'Bearer forged.invalid.token',
    });
    record('forged_token_rejected_401', forgedDash.status === 401, `status=${forgedDash.status}`);

    // 3. Bootstrap isolated store so /auth/login works
    const boot = await httpJson(
      `${base}/auth/bootstrap`,
      'POST',
      { password: 'StrongTestPassword!2026' },
      { 'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET }
    );
    record('bootstrap_isolated_db', boot.status === 200 || boot.status === 201, `status=${boot.status}`);

    // 4. Register Tenant A (zero entities initially)
    const regA = await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTA_A1',
      tenantName: 'Alpha Holdings Test LLC',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Admin',
      adminEmail: 'admin@alpha-a1.test',
      adminPassword: 'AlphaPassword!2026',
    });
    record('register_tenant_a', regA.status === 201, `status=${regA.status}`);

    const loginA = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@alpha-a1.test',
      password: 'AlphaPassword!2026',
    });
    const tokenA = loginA.json?.data?.accessToken as string;
    const refreshA = loginA.json?.data?.refreshToken as string;
    const tenantAId = loginA.json?.data?.user?.tenantId as string;
    record('login_tenant_a', loginA.status === 200 && Boolean(tokenA) && Boolean(tenantAId), `tenantAId=${tenantAId}`);

    // Zero-entity dashboard summary
    const zeroDash = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    const zeroData = zeroDash.json?.data;
    record(
      'zero_entity_dashboard_honest_empty',
      zeroDash.status === 200 &&
        zeroData?.source === 'SQLITE_PERSISTED' &&
        zeroData?.tenantId === tenantAId &&
        zeroData?.entityCount === 0 &&
        zeroData?.selectedEntity === null &&
        zeroData?.reconciliation === null &&
        Array.isArray(zeroData?.unavailableMetrics) &&
        zeroData.unavailableMetrics.includes('historicalMonthlyTrend') &&
        zeroData.unavailableMetrics.includes('reconciliation'),
      `entityCount=${zeroData?.entityCount}, recon=${zeroData?.reconciliation}`
    );

    // 5. Tenant A creates legal entity AE
    const entARes = await httpJson(
      `${base}/entities`,
      'POST',
      {
        countryCode: 'AE',
        legalNameEn: 'Alpha UAE Operating LLC',
        crNumber: 'CR-AE-A1-001',
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    const entityAId = entARes.json?.data?.id as string;
    record('tenant_a_create_entity', entARes.status === 201 && Boolean(entityAId), `entityAId=${entityAId}`);

    const dashA = await httpJson(`${base}/dashboard/summary?legalEntityId=${encodeURIComponent(entityAId)}`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    record(
      'tenant_a_entity_scoped_dashboard',
      dashA.status === 200 &&
        dashA.json?.data?.entityCount === 1 &&
        dashA.json?.data?.selectedEntity?.id === entityAId &&
        dashA.json?.data?.reconciliation?.balanced === true &&
        dashA.json?.data?.transactionsCount === 0 &&
        Array.isArray(dashA.json?.data?.taxExposureByCurrency) &&
        dashA.json.data.taxExposureByCurrency.length === 0,
      `reconBalanced=${dashA.json?.data?.reconciliation?.balanced}, tx=${dashA.json?.data?.transactionsCount}`
    );

    // 6. Register Tenant B & create Entity B; confirm cross-tenant access denied
    const regB = await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTB_A1',
      tenantName: 'Beta Industrial Test CJSC',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'admin@beta-a1.test',
      adminPassword: 'BetaPassword!2026',
    });
    const loginBInit = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@beta-a1.test',
      password: 'BetaPassword!2026',
    });
    const tokenB = loginBInit.json?.data?.accessToken as string;
    record('register_and_login_tenant_b', regB.status === 201 && Boolean(tokenB), `regStatus=${regB.status}`);
    const entBRes = await httpJson(
      `${base}/entities`,
      'POST',
      {
        countryCode: 'SA',
        legalNameEn: 'Beta KSA Operations CJSC',
        crNumber: 'CR-SA-B1-001',
      },
      { Authorization: `Bearer ${tokenB}` }
    );
    const entityBId = entBRes.json?.data?.id as string;
    record('tenant_b_create_entity', entBRes.status === 201 && Boolean(entityBId), `entityBId=${entityBId}`);

    const crossTenantDash = await httpJson(
      `${base}/dashboard/summary?legalEntityId=${encodeURIComponent(entityBId)}`,
      'GET',
      undefined,
      { Authorization: `Bearer ${tokenA}` }
    );
    record(
      'cross_tenant_entity_denied',
      crossTenantDash.status === 403 || crossTenantDash.status === 404,
      `status=${crossTenantDash.status}`
    );

    // Tenant A /entities must NOT list Tenant B's entity
    const listEntA = await httpJson(`${base}/entities`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    const entAIds = (listEntA.json?.data || []).map((e: any) => e.id);
    record(
      'tenant_a_entities_isolated',
      listEntA.status === 200 && entAIds.includes(entityAId) && !entAIds.includes(entityBId),
      `count=${entAIds.length}`
    );

    // 7. Refresh token rotation & old token revocation
    const rotated = await httpJson(`${base}/auth/refresh`, 'POST', { refreshToken: refreshA });
    const newAccessA = rotated.json?.data?.accessToken as string;
    const newRefreshA = rotated.json?.data?.refreshToken as string;
    record(
      'refresh_rotation_succeeds',
      rotated.status === 200 && Boolean(newAccessA) && Boolean(newRefreshA) && newAccessA !== tokenA,
      `status=${rotated.status}, isDemoSession=${rotated.json?.data?.isDemoSession}`
    );

    const oldAccessCheck = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    record('old_access_token_revoked_after_refresh', oldAccessCheck.status === 401, `status=${oldAccessCheck.status}`);

    const newAccessCheck = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, {
      Authorization: `Bearer ${newAccessA}`,
    });
    record('new_access_token_valid_after_refresh', newAccessCheck.status === 200, `status=${newAccessCheck.status}`);

    // Reuse old refresh token → family revoked (401)
    const reuseCheck = await httpJson(`${base}/auth/refresh`, 'POST', { refreshToken: refreshA });
    record('refresh_reuse_detected_401', reuseCheck.status === 401, `status=${reuseCheck.status}`);

    // After reuse detection, rotated access token must also be revoked
    const postReuseAccess = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, {
      Authorization: `Bearer ${newAccessA}`,
    });
    record('post_reuse_session_revoked_401', postReuseAccess.status === 401, `status=${postReuseAccess.status}`);

    // 8. Demo login preserves isDemoSession across refresh
    const demoLogin = await httpJson(`${base}/auth/demo-login`, 'POST');
    const demoTok = demoLogin.json?.data?.accessToken as string;
    const demoRef = demoLogin.json?.data?.refreshToken as string;
    record(
      'demo_login_flagged',
      demoLogin.status === 200 && demoLogin.json?.data?.isDemoSession === true && Boolean(demoTok),
      `role=${demoLogin.json?.data?.user?.role}, isDemoSession=${demoLogin.json?.data?.isDemoSession}`
    );

    const demoRefreshed = await httpJson(`${base}/auth/refresh`, 'POST', { refreshToken: demoRef });
    record(
      'demo_refresh_preserves_flag',
      demoRefreshed.status === 200 && demoRefreshed.json?.data?.isDemoSession === true,
      `isDemoSession=${demoRefreshed.json?.data?.isDemoSession}`
    );

    // 9. Logout revokes active session
    const demoTok2 = demoRefreshed.json?.data?.accessToken as string;
    const demoRef2 = demoRefreshed.json?.data?.refreshToken as string;
    const logoutRes = await httpJson(
      `${base}/auth/logout`,
      'POST',
      { refreshToken: demoRef2 },
      { Authorization: `Bearer ${demoTok2}` }
    );
    record('logout_succeeds', logoutRes.status === 200, `status=${logoutRes.status}`);

    const postLogout = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, {
      Authorization: `Bearer ${demoTok2}`,
    });
    record('post_logout_access_denied_401', postLogout.status === 401, `status=${postLogout.status}`);

    // 10. Non-existent entity ID denied cleanly
    const loginB = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@beta-a1.test',
      password: 'BetaPassword!2026',
    });
    const loginBToken = loginB.json?.data?.accessToken as string;
    const missingEnt = await httpJson(
      `${base}/dashboard/summary?legalEntityId=ent-does-not-exist`,
      'GET',
      undefined,
      { Authorization: `Bearer ${loginBToken}` }
    );
    record('invalid_entity_id_denied', missingEnt.status === 403 || missingEnt.status === 404, `status=${missingEnt.status}`);
  } finally {
    server.close();
    store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.env.ENABLE_DEMO_LOGIN = prevEnableDemo;
    process.env.NODE_ENV = prevNodeEnv;
    process.env.BOOTSTRAP_SECRET = prevBootstrap;
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nA1 UNIFIED EXPERIENCE SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
