import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';

const results: Array<{ name: string; passed: boolean; detail?: string }> = [];
function record(name: string, passed: boolean, detail?: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function httpJson(url: string, method = 'GET', body?: unknown, headers?: Record<string, string>) {
  const res = await fetch(url, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBootstrap = process.env.BOOTSTRAP_SECRET;
  const prevAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  process.env.NODE_ENV = 'test';
  process.env.BOOTSTRAP_SECRET = 'isolated-s1-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-s1-verify-'));
  const dbPath = path.join(tmpDir, 's1-isolated.db');
  const store = new SqlitePlatformStore(dbPath, path.join(tmpDir, 'vault'));

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    await httpJson(
      `${base}/auth/bootstrap`,
      'POST',
      { password: 'StrongTestPassword!2026' },
      { 'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET }
    );

    const loginSuper = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'superadmin@gccholdings.demo',
      password: 'StrongTestPassword!2026',
    });
    const superTok = loginSuper.json?.data?.accessToken as string;
    record('platform_super_admin_login', loginSuper.status === 200 && Boolean(superTok));

    // 1. Provision SaaS Tenant + Tenant Admin via /organizations/register
    const createTenant = await httpJson(
      `${base}/organizations/register`,
      'POST',
      {
        tenantCode: 'SAAS_CORP_01',
        tenantName: 'Gulf Retail SaaS Corp',
        operatingModel: 'SELF_SERVICE_CORPORATE',
        primaryCountry: 'AE',
        defaultCurrency: 'AED',
        adminName: 'Tenant Admin',
        adminEmail: 'tadmin@gulfretail.test',
        adminPassword: 'TenantPassword!2026',
      }
    );
    const saasTenantId = createTenant.json?.data?.tenant?.id as string;
    record('super_admin_creates_saas_tenant', createTenant.status === 201 && Boolean(saasTenantId), `tenantId=${saasTenantId}`);

    // 2. Tenant Admin logs in
    const loginTA = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'tadmin@gulfretail.test',
      password: 'TenantPassword!2026',
    });
    const taTok = loginTA.json?.data?.accessToken as string;
    record('tenant_admin_login', loginTA.status === 200 && Boolean(taTok));

    // 3. Tenant Admin invites employee -> Employee accepts
    const invRes = await httpJson(
      `${base}/organizations/invitations`,
      'POST',
      { email: 'emp@gulfretail.test', fullName: 'Gulf Employee', roleCode: 'ACCOUNTANT' },
      { Authorization: `Bearer ${taTok}` }
    );
    const inviteToken = invRes.json?.data?.inviteToken as string;
    record('tenant_admin_invites_employee', invRes.status === 201 && Boolean(inviteToken));

    // 4. Disable 'kyc' module subscription for SaaS Tenant (only Super Admin can update)
    const taAttemptSub = await httpJson(
      `${base}/rbac/tenants/${saasTenantId}/subscriptions/kyc`,
      'PUT',
      { isSubscribed: false, tier: 'STARTER' },
      { Authorization: `Bearer ${taTok}` }
    );
    record('tenant_admin_cannot_self_grant_subscription_403', taAttemptSub.status === 403, `status=${taAttemptSub.status}`);

    const superDisableTp = await httpJson(
      `${base}/rbac/tenants/${saasTenantId}/subscriptions/kyc`,
      'PUT',
      { isSubscribed: false, tier: 'STARTER' },
      { Authorization: `Bearer ${superTok}` }
    );
    record('super_admin_disables_module_entitlement', superDisableTp.status === 200);

    const effAfterDisable = await httpJson(`${base}/rbac/effective-access?countryCode=ALL`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    const modules1 = (effAfterDisable.json?.data?.enabledModules || []) as string[];
    record('effective_access_excludes_unentitled_module', !modules1.includes('kyc'));

    const superEnableTp = await httpJson(
      `${base}/rbac/tenants/${saasTenantId}/subscriptions/kyc`,
      'PUT',
      { isSubscribed: true, tier: 'ENTERPRISE' },
      { Authorization: `Bearer ${superTok}` }
    );
    const effAfterEnable = await httpJson(`${base}/rbac/effective-access?countryCode=ALL`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    const modules2 = (effAfterEnable.json?.data?.enabledModules || []) as string[];
    record('effective_access_restores_entitled_module', superEnableTp.status === 200 && modules2.includes('kyc'));

    // 5. Suspend Tenant -> Active sessions revoked (401) & re-login blocked (403 TENANT_SUSPENDED)
    const suspRes = await httpJson(
      `${base}/organizations/${saasTenantId}/suspend`,
      'POST',
      { reason: 'Non-payment test' },
      { Authorization: `Bearer ${superTok}` }
    );
    const suspendedEntities = await httpJson(`${base}/entities`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    const suspendedLogin = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'tadmin@gulfretail.test',
      password: 'TenantPassword!2026',
    });
    record(
      'suspended_tenant_blocked',
      suspRes.status === 200 && suspendedEntities.status === 401 && suspendedLogin.status === 403,
      `entities=${suspendedEntities.status}, relogin=${suspendedLogin.status}`
    );

    await httpJson(`${base}/organizations/${saasTenantId}/reactivate`, 'POST', {}, { Authorization: `Bearer ${superTok}` });
    const reloginTA = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'tadmin@gulfretail.test',
      password: 'TenantPassword!2026',
    });
    const reactivatedEntities = await httpJson(`${base}/entities`, 'GET', undefined, { Authorization: `Bearer ${reloginTA.json?.data?.accessToken}` });
    record('reactivated_tenant_restored_200', reactivatedEntities.status === 200);
  } finally {
    server.close();
    store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.env.NODE_ENV = prevNodeEnv;
    process.env.BOOTSTRAP_SECRET = prevBootstrap;
    if (prevAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = prevAllowSuper;
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nS1 MULTI-TENANT SAAS FOUNDATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
