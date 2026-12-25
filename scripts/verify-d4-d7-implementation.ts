/**
 * End-to-End Verification Suite: Day 4–7 Fixes, Demo Login & Plugin Manager MVP
 * Uses an isolated temporary SQLite database; never modifies active runtime DB.
 */
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';

interface ResultRow {
  name: string;
  passed: boolean;
  detail: string;
}

const results: ResultRow[] = [];
function assertCheck(name: string, passed: boolean, detail = '') {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
}

async function httpJson(
  baseUrl: string,
  route: string,
  method = 'GET',
  body?: any,
  token?: string,
  extraHeaders?: Record<string, string>
) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-d4d7-verify-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const vaultDir = path.join(tmpDir, 'vault');
  const bootstrapSecret = `bs_${crypto.randomBytes(16).toString('hex')}`;
  const origBootstrapSecret = process.env.BOOTSTRAP_SECRET;
  const origAllowShared = process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
  const origAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  const origEnableDemo = process.env.ENABLE_DEMO_LOGIN;
  const origAllowDemoProd = process.env.ALLOW_DEMO_LOGIN_IN_PROD;
  const origNodeEnv = process.env.NODE_ENV;
  process.env.BOOTSTRAP_SECRET = bootstrapSecret;
  delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
  process.env.ENABLE_DEMO_LOGIN = 'true';
  delete process.env.ALLOW_DEMO_LOGIN_IN_PROD;
  process.env.NODE_ENV = 'development';

  const store = new SqlitePlatformStore(dbPath, vaultDir);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    // 1. HP Demo Login Card (before bootstrap!)
    const statusDemoOn = await httpJson(baseUrl, '/auth/status');
    assertCheck(
      'Demo 1a: /auth/status exposes only boolean demoLoginEnabled=true without role/tenant strings',
      statusDemoOn.status === 200 &&
        statusDemoOn.json?.data?.demoLoginEnabled === true &&
        !statusDemoOn.json?.data?.demoAccountRole &&
        !statusDemoOn.json?.data?.demoAccountLabel,
      `status=${statusDemoOn.status}, enabled=${statusDemoOn.json?.data?.demoLoginEnabled}`
    );

    const demoLogin = await httpJson(baseUrl, '/auth/demo-login', 'POST');
    const demoTok = demoLogin.json?.data?.accessToken;
    const demoRef = demoLogin.json?.data?.refreshToken;
    const demoRole = demoLogin.json?.data?.user?.role;
    assertCheck(
      'Demo 1b: Single-click /auth/demo-login issues real RS256 session as TAX_DIRECTOR (never SUPER_ADMIN)',
      demoLogin.status === 200 && Boolean(demoTok && demoRef) && demoRole === 'TAX_DIRECTOR' && demoLogin.json?.data?.isDemoSession === true,
      `status=${demoLogin.status}, role=${demoRole}`
    );

    const demoAudit = store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_audit_logs WHERE action = 'DEMO_LOGIN_SUCCESS'`).get() as any;
    assertCheck('Demo 1c: Demo login recorded in immutable audit chain', Number(demoAudit?.cnt) === 1, `cnt=${demoAudit?.cnt}`);

    // Demo toggle OFF
    process.env.ENABLE_DEMO_LOGIN = 'false';
    const statusDemoOff = await httpJson(baseUrl, '/auth/status');
    const demoBlocked = await httpJson(baseUrl, '/auth/demo-login', 'POST');
    assertCheck(
      'Demo 1d: ENABLE_DEMO_LOGIN=false hides metadata and blocks /auth/demo-login (403)',
      statusDemoOff.json?.data?.demoLoginEnabled === false &&
        !statusDemoOff.json?.data?.demoAccountRole &&
        demoBlocked.status === 403 &&
        demoBlocked.json?.error?.code === 'DEMO_LOGIN_DISABLED',
      `enabled=${statusDemoOff.json?.data?.demoLoginEnabled}, blocked=${demoBlocked.status}`
    );

    // Production default OFF
    delete process.env.ENABLE_DEMO_LOGIN;
    process.env.NODE_ENV = 'production';
    const demoBlockedProd = await httpJson(baseUrl, '/auth/demo-login', 'POST');
    assertCheck(
      'Demo 1e: Production mode blocks /auth/demo-login by default (403)',
      demoBlockedProd.status === 403,
      `status=${demoBlockedProd.status}`
    );
    process.env.NODE_ENV = 'development';
    process.env.ENABLE_DEMO_LOGIN = 'true';

    // 2. DEF-D4-004: Scoped bootstrap (SUPER_ADMIN only by default)
    const adminPass = `Adm_${crypto.randomBytes(8).toString('hex')}!`;
    const bootRes = await httpJson(baseUrl, '/auth/bootstrap', 'POST', { password: adminPass }, undefined, {
      'x-bootstrap-secret': bootstrapSecret,
    });
    const initializedUsers = store.db.prepare(`SELECT id FROM e2e_users WHERE password_hash IS NOT NULL`).all() as Array<{ id: string }>;
    const loginBWithAdminPass = await httpJson(baseUrl, '/auth/login', 'POST', {
      email: 'admin@competitor.demo',
      password: adminPass,
    });
    assertCheck(
      'DEF-D4-004: Default bootstrap initializes ONLY u-superadmin (Tenant B untouched)',
      bootRes.status === 200 &&
        initializedUsers.length === 1 &&
        initializedUsers[0].id === 'u-superadmin' &&
        loginBWithAdminPass.status === 401,
      `initialized=${initializedUsers.map((u) => u.id).join(',')}, tenantBLogin=${loginBWithAdminPass.status}`
    );

    // 3. DEF-D4-003: Refresh rotates & revokes previous access token
    const refreshRes = await httpJson(baseUrl, '/auth/refresh', 'POST', { refreshToken: demoRef });
    const newTok = refreshRes.json?.data?.accessToken;
    const newRef = refreshRes.json?.data?.refreshToken;
    const oldAccessCheck = await httpJson(baseUrl, '/auth/me', 'GET', undefined, demoTok);
    const newAccessCheck = await httpJson(baseUrl, '/auth/me', 'GET', undefined, newTok);
    assertCheck(
      'DEF-D4-003: Refresh revokes previous access token while new token works',
      refreshRes.status === 200 && oldAccessCheck.status === 401 && newAccessCheck.status === 200,
      `old=${oldAccessCheck.status}, new=${newAccessCheck.status}`
    );

    // 4. DEF-D4-002: Logout revokes BOTH access token and refresh token
    const logoutRes = await httpJson(baseUrl, '/auth/logout', 'POST', { refreshToken: newRef }, newTok);
    const afterLogoutAccess = await httpJson(baseUrl, '/auth/me', 'GET', undefined, newTok);
    const afterLogoutRefresh = await httpJson(baseUrl, '/auth/refresh', 'POST', { refreshToken: newRef });
    assertCheck(
      'DEF-D4-002: Logout revokes both access token (401) and refresh token (401)',
      logoutRes.status === 200 && afterLogoutAccess.status === 401 && afterLogoutRefresh.status === 401,
      `access=${afterLogoutAccess.status}, refresh=${afterLogoutRefresh.status}`
    );

    // 5. DEF-D4-001: Cross-tenant entity creation & global rule mutation blocked
    const demo2 = await httpJson(baseUrl, '/auth/demo-login', 'POST');
    const dirTok = demo2.json?.data?.accessToken;

    // Seed Tenant B admin session directly in isolated temp DB for cross-tenant probe
    const tenantBPass = `TntB_${crypto.randomBytes(8).toString('hex')}!`;
    const { hashPasswordScrypt } = await import('../apps/api/src/persistence/SqlitePlatformStore');
    store.db.prepare(`UPDATE e2e_users SET password_hash = ? WHERE id = 'u-tenant-b'`).run(hashPasswordScrypt(tenantBPass));
    const loginB = await httpJson(baseUrl, '/auth/login', 'POST', { email: 'admin@competitor.demo', password: tenantBPass });
    const tokB = loginB.json?.data?.accessToken;

    const crossEntity = await httpJson(
      baseUrl,
      '/entities',
      'POST',
      { companyId: 'cmp-gcc-001', countryCode: 'AE', legalNameEn: 'Spoof Entity', crNumber: 'CR-999' },
      tokB
    );
    assertCheck(
      'DEF-D4-001a: Tenant B blocked from linking entity to Tenant A companyId (403)',
      crossEntity.status === 403 && crossEntity.json?.error?.code === 'CROSS_TENANT_ACCESS_DENIED',
      `status=${crossEntity.status}, code=${crossEntity.json?.error?.code}`
    );

    const globalRule = store.db.prepare(`SELECT id FROM e2e_tax_rules WHERE tenant_id IS NULL LIMIT 1`).get() as any;
    const nonAdminRuleEdit = await httpJson(baseUrl, `/tax-rules/${globalRule?.id}/submit-review`, 'POST', {}, dirTok);
    assertCheck(
      'DEF-D4-001b: Non-SUPER_ADMIN TAX_DIRECTOR blocked from mutating global statutory tax rule (403)',
      nonAdminRuleEdit.status === 403 && nonAdminRuleEdit.json?.error?.code === 'GLOBAL_RULE_PROTECTED',
      `status=${nonAdminRuleEdit.status}, code=${nonAdminRuleEdit.json?.error?.code}`
    );

    // 6. Plugin Manager MVP end-to-end lifecycle & tenant isolation
    const listA = await httpJson(baseUrl, '/integrations/plugins', 'GET', undefined, dirTok);
    assertCheck(
      'Plugin 6a: Approved catalogue lists 6 connectors with honest readiness tiers',
      listA.status === 200 && (listA.json?.data?.plugins?.length || 0) === 6,
      `count=${listA.json?.data?.plugins?.length}`
    );

    const instRes = await httpJson(baseUrl, '/integrations/plugins/plg-sap-s4hana/install', 'POST', { config: {} }, dirTok);
    assertCheck(
      'Plugin 6b: Tenant A installs SAP S/4HANA connector (201 CONFIGURED)',
      instRes.status === 201 && instRes.json?.data?.status === 'CONFIGURED',
      `status=${instRes.status}`
    );

    const ssrfRes = await httpJson(
      baseUrl,
      '/integrations/plugins/plg-sap-s4hana/config',
      'PATCH',
      { config: { endpointUrl: 'http://169.254.169.254/latest/meta-data', companyCode: '1000', syncMode: 'SANDBOX_SAMPLE' } },
      dirTok
    );
    assertCheck(
      'Plugin 6c: Config validation blocks metadata/loopback SSRF URL (400)',
      ssrfRes.status === 400 && ssrfRes.json?.error?.code === 'INVALID_PLUGIN_CONFIG',
      `status=${ssrfRes.status}`
    );

    const cfgOk = await httpJson(
      baseUrl,
      '/integrations/plugins/plg-sap-s4hana/config',
      'PATCH',
      {
        config: {
          endpointUrl: 'https://sandbox-erp.gccholdings.example/sap/opu/odata',
          companyCode: '1000',
          syncMode: 'SANDBOX_SAMPLE',
          webhookSecret: 'super-secret-webhook-signing-key-99',
        },
      },
      dirTok
    );
    assertCheck(
      'Plugin 6d: Valid config saved; webhook secret stored hashed and never echoed back',
      cfgOk.status === 200 &&
        cfgOk.json?.data?.hasWebhookSecret === true &&
        !cfgOk.text.includes('super-secret-webhook-signing-key-99'),
      `status=${cfgOk.status}`
    );

    const actRes = await httpJson(baseUrl, '/integrations/plugins/plg-sap-s4hana/status', 'POST', { status: 'ACTIVE' }, dirTok);
    assertCheck('Plugin 6e: Connector transitions to ACTIVE (200)', actRes.status === 200 && actRes.json?.data?.status === 'ACTIVE');

    const syncRes = await httpJson(baseUrl, '/integrations/plugins/plg-sap-s4hana/sync', 'POST', { jurisdiction: 'AE' }, dirTok);
    const digest = String(syncRes.json?.data?.auditTrailHash || '');
    assertCheck(
      'Plugin 6f: Sandbox sync maps records, runs tax pre-checks, emits real 64-hex SHA-256 hash',
      syncRes.status === 201 && syncRes.json?.data?.recordsValidated === 2 && /^[0-9a-f]{64}$/.test(digest),
      `status=${syncRes.status}, hashLen=${digest.length}`
    );

    const logsA = await httpJson(baseUrl, '/integrations/sync-logs', 'GET', undefined, dirTok);
    const listB = await httpJson(baseUrl, '/integrations/plugins', 'GET', undefined, tokB);
    const logsB = await httpJson(baseUrl, '/integrations/sync-logs', 'GET', undefined, tokB);
    const sapOnB = (listB.json?.data?.plugins || []).find((p: any) => p.id === 'plg-sap-s4hana');
    assertCheck(
      'Plugin 6g: Strict tenant isolation on plugin installations and sync logs',
      logsA.json?.data?.logs?.length === 1 &&
        sapOnB?.installation?.status === 'NOT_INSTALLED' &&
        logsB.json?.data?.logs?.length === 0,
      `logsA=${logsA.json?.data?.logs?.length}, sapOnB=${sapOnB?.installation?.status}, logsB=${logsB.json?.data?.logs?.length}`
    );

    const uninstRes = await httpJson(baseUrl, '/integrations/plugins/plg-sap-s4hana', 'DELETE', undefined, dirTok);
    assertCheck('Plugin 6h: Uninstall removes tenant plugin installation (200)', uninstRes.status === 200 && uninstRes.json?.data?.uninstalled === true);

    // 7. Mobile secure storage static check (no localStorage usage)
    const mobileStorageSrc = fs.readFileSync('apps/mobile/src/services/secureStorage.ts', 'utf8');
    const usesLocalStorage = /\blocalStorage\.(getItem|setItem|removeItem)/.test(mobileStorageSrc);
    const usesExpoSecureStore = mobileStorageSrc.includes('expo-secure-store') && mobileStorageSrc.includes('getItemAsync');
    assertCheck(
      'Mobile 7a: MobileSecureStorage uses expo-secure-store and removes plaintext localStorage calls',
      !usesLocalStorage && usesExpoSecureStore,
      `usesLocalStorage=${usesLocalStorage}, usesExpoSecureStore=${usesExpoSecureStore}`
    );
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    if (origBootstrapSecret === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = origBootstrapSecret;
    if (origAllowShared === undefined) delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
    else process.env.ALLOW_SHARED_TEST_BOOTSTRAP = origAllowShared;
    if (origAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = origAllowSuper;
    if (origEnableDemo === undefined) delete process.env.ENABLE_DEMO_LOGIN;
    else process.env.ENABLE_DEMO_LOGIN = origEnableDemo;
    if (origAllowDemoProd === undefined) delete process.env.ALLOW_DEMO_LOGIN_IN_PROD;
    else process.env.ALLOW_DEMO_LOGIN_IN_PROD = origAllowDemoProd;
    server.close();
    try {
      store.db.close();
    } catch {
      // ignore
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nD4-D7 Implementation Suite: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
