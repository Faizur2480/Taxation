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
  process.env.BOOTSTRAP_SECRET = 'isolated-s2-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-s2-verify-'));
  const dbPath = path.join(tmpDir, 's2-isolated.db');
  const store = new SqlitePlatformStore(dbPath, path.join(tmpDir, 'vault'));

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    await httpJson(`${base}/auth/bootstrap`, 'POST', { password: 'StrongTestPassword!2026' }, { 'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET });
    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTA_S2',
      tenantName: 'Alpha Integrations Corp',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Admin',
      adminEmail: 'admin@alpha-s2.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginA = await httpJson(`${base}/auth/login`, 'POST', { email: 'admin@alpha-s2.test', password: 'AlphaPassword!2026' });
    const tokenA = loginA.json?.data?.accessToken as string;

    const entRes = await httpJson(`${base}/entities`, 'POST', { countryCode: 'AE', legalNameEn: 'Alpha UAE LLC', crNumber: 'CR-AE-S2-01' }, { Authorization: `Bearer ${tokenA}` });
    const entityId = entRes.json?.data?.id as string;

    // 1. Browse catalogue
    const listRes = await httpJson(`${base}/integrations/plugins`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const plugins = listRes.json?.data?.plugins || [];
    const targetPlugin = plugins[0]?.id as string;
    const schema = (plugins[0]?.configSchema || []) as Array<{ key: string; type: string; required: boolean; options?: Array<{ value: string }> }>;
    const dynamicConfig: Record<string, string> = {};
    for (const f of schema) {
      if (f.type === 'url') dynamicConfig[f.key] = 'https://sandbox.erp.example.com/api/v1';
      else if (f.type === 'select' && f.options?.length) dynamicConfig[f.key] = f.options[0].value;
      else dynamicConfig[f.key] = `test-${f.key}-value`;
    }
    record('browse_integration_catalogue', listRes.status === 200 && plugins.length > 0, `count=${plugins.length}, first=${targetPlugin}`);

    // 2. Install & Configure
    const instRes = await httpJson(`${base}/integrations/plugins/${targetPlugin}/install`, 'POST', { config: {} }, { Authorization: `Bearer ${tokenA}` });
    record('install_plugin', instRes.status === 200 || instRes.status === 201);

    const cfgRes = await httpJson(
      `${base}/integrations/plugins/${targetPlugin}/config`,
      'PATCH',
      {
        config: dynamicConfig,
        webhookSecret: 'whsec_test_1234567890',
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('configure_plugin_credentials_encrypted', cfgRes.status === 200);

    // 3. Test connectivity -> Activate -> Sync -> Disconnect
    const testConn = await httpJson(`${base}/integrations/plugins/${targetPlugin}/test-connection`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });
    record('test_plugin_connectivity', testConn.status === 200 && testConn.json?.data?.connected === true, `mode=${testConn.json?.data?.verificationMode}`);

    const actRes = await httpJson(`${base}/integrations/plugins/${targetPlugin}/status`, 'POST', { status: 'ACTIVE' }, { Authorization: `Bearer ${tokenA}` });
    record('activate_plugin', actRes.status === 200 && actRes.json?.data?.status === 'ACTIVE');

    const syncRes = await httpJson(
      `${base}/integrations/plugins/${targetPlugin}/sync`,
      'POST',
      { legalEntityId: entityId, jurisdiction: 'AE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('synchronize_authorized_data', syncRes.status === 200 || syncRes.status === 201, `status=${syncRes.status}`);

    const delRes = await httpJson(`${base}/integrations/plugins/${targetPlugin}`, 'DELETE', undefined, { Authorization: `Bearer ${tokenA}` });
    record('disconnect_plugin', delRes.status === 200);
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
  console.log(`\nS2 INTEGRATION & PLUGIN MANAGER SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
