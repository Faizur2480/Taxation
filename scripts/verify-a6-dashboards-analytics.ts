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
  process.env.BOOTSTRAP_SECRET = 'isolated-a6-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-a6-verify-'));
  const dbPath = path.join(tmpDir, 'a6-isolated.db');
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
      tenantCode: 'TENANTA_A6',
      tenantName: 'Alpha Analytics LLP',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Admin',
      adminEmail: 'admin@alpha-a6.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginA = await httpJson(`${base}/auth/login`, 'POST', { email: 'admin@alpha-a6.test', password: 'AlphaPassword!2026' });
    const tokenA = loginA.json?.data?.accessToken as string;

    const dash0 = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    record(
      'initial_dashboard_zero_fabricated_metrics',
      dash0.status === 200 &&
        dash0.json?.data?.practiceMetrics?.activeClientsCount === 0 &&
        dash0.json?.data?.practiceMetrics?.practiceBilledMinor === 0
    );

    const entRes = await httpJson(`${base}/entities`, 'POST', { countryCode: 'AE', legalNameEn: 'Alpha UAE LLC', crNumber: 'CR-AE-A6-01' }, { Authorization: `Bearer ${tokenA}` });
    const entityId = entRes.json?.data?.id as string;
    const cliRes = await httpJson(`${base}/clients`, 'POST', { clientCode: 'CLI-A6-01', legalNameEn: 'Horizon Corp', countryCode: 'AE' }, { Authorization: `Bearer ${tokenA}` });
    const clientId = cliRes.json?.data?.id as string;
    const engRes = await httpJson(`${base}/engagements`, 'POST', { clientId, legalEntityId: entityId, title: 'VAT Mandate', engagementType: 'VAT' }, { Authorization: `Bearer ${tokenA}` });
    const engagementId = engRes.json?.data?.id as string;
    const invRes = await httpJson(`${base}/practice/invoices`, 'POST', { clientId, engagementId, description: 'VAT Fee', subtotal: 5000, tax: 250, currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    await httpJson(`${base}/practice/invoices/${invRes.json.data.id}/issue`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });

    const dash1 = await httpJson(`${base}/dashboard/summary?legalEntityId=${entityId}`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    record(
      'dashboard_reflects_persisted_practice_and_entity_metrics',
      dash1.status === 200 &&
        dash1.json?.data?.entityCount === 1 &&
        dash1.json?.data?.practiceMetrics?.activeClientsCount === 1 &&
        dash1.json?.data?.practiceMetrics?.activeEngagementsCount === 1 &&
        dash1.json?.data?.practiceMetrics?.practiceBilledMinor === 525000 &&
        dash1.json?.data?.tenantMetrics?.operatingModel === 'CONSULTANCY',
      `billedMinor=${dash1.json?.data?.practiceMetrics?.practiceBilledMinor}`
    );

    const invSar = await httpJson(`${base}/practice/invoices`, 'POST', { clientId, engagementId, description: 'KSA Advisory', subtotal: 1000, tax: 150, currencyCode: 'SAR' }, { Authorization: `Bearer ${tokenA}` });
    await httpJson(`${base}/practice/invoices/${invSar.json.data.id}/issue`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });
    const dash2 = await httpJson(`${base}/dashboard/summary`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const byCur = dash2.json?.data?.practiceMetrics?.practiceByCurrency || [];
    record(
      'dashboard_never_sums_mixed_currency_practice_billing',
      dash2.status === 200 &&
        dash2.json?.data?.practiceMetrics?.practiceBilledMinor === null &&
        byCur.length === 2 &&
        byCur.some((p: any) => p.currency === 'AED' && p.billedMinor === 525000) &&
        byCur.some((p: any) => p.currency === 'SAR' && p.billedMinor === 115000),
      `currencies=${byCur.map((p: any) => `${p.currency}:${p.billedMinor}`).join(',')}`
    );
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
  console.log(`\nA6 DASHBOARDS & ANALYTICS SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
