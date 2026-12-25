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
  process.env.BOOTSTRAP_SECRET = 'isolated-s3-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-s3-verify-'));
  const dbPath = path.join(tmpDir, 's3-isolated.db');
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
    const loginSuper = await httpJson(`${base}/auth/login`, 'POST', { email: 'superadmin@gccholdings.demo', password: 'StrongTestPassword!2026' });
    const superTok = loginSuper.json?.data?.accessToken as string;

    const reg = await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'SAAS_BILL_01',
      tenantName: 'Crescent SaaS Corp',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Crescent Admin',
      adminEmail: 'admin@crescent.test',
      adminPassword: 'CrescentPassword!2026',
    });
    const tenantId = reg.json?.data?.tenant?.id as string;
    const loginTA = await httpJson(`${base}/auth/login`, 'POST', { email: 'admin@crescent.test', password: 'CrescentPassword!2026' });
    const taTok = loginTA.json?.data?.accessToken as string;

    // 1. Assign STARTER plan -> verify KYC excluded, VAT included
    const assignStarter = await httpJson(
      `${base}/saas/tenants/${tenantId}/subscription`,
      'POST',
      { action: 'ASSIGN', planCode: 'STARTER', billingCycle: 'MONTHLY' },
      { Authorization: `Bearer ${superTok}` }
    );
    const effStarter = await httpJson(`${base}/rbac/effective-access?countryCode=AE`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    const modsStarter = (effStarter.json?.data?.enabledModules || []) as string[];
    record('assign_starter_plan_enforces_entitlements', assignStarter.status === 200 && modsStarter.includes('clients') && !modsStarter.includes('kyc'), `mods=${modsStarter.join(',')}`);

    // 2. Generate SaaS Invoice & Record Verified Payment (separate from consultancy invoices)
    const invRes = await httpJson(`${base}/saas/invoices`, 'POST', { tenantId }, { Authorization: `Bearer ${superTok}` });
    const invId = invRes.json?.data?.id as string;
    const payRes = await httpJson(`${base}/saas/invoices/${invId}/record-payment`, 'POST', { paymentReference: 'STRIPE-SANDBOX-9011' }, { Authorization: `Bearer ${superTok}` });
    const consultancyInvs = await httpJson(`${base}/practice/invoices`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    record(
      'saas_invoice_and_payment_independent_from_consultancy',
      invRes.status === 201 && payRes.status === 200 && payRes.json?.data?.status === 'PAID' && (consultancyInvs.json?.data?.invoices || []).length === 0
    );

    // 3. Upgrade to GROWTH -> KYC becomes available
    const upgRes = await httpJson(
      `${base}/saas/tenants/${tenantId}/subscription`,
      'POST',
      { action: 'UPGRADE', planCode: 'GROWTH', billingCycle: 'ANNUAL' },
      { Authorization: `Bearer ${superTok}` }
    );
    const effGrowth = await httpJson(`${base}/rbac/effective-access?countryCode=AE`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    const modsGrowth = (effGrowth.json?.data?.enabledModules || []) as string[];
    record('upgrade_to_growth_grants_new_entitlements', upgRes.status === 200 && modsGrowth.includes('kyc') && modsGrowth.includes('client_onboarding'), `mods=${modsGrowth.join(',')}`);

    // 4. Cancel subscription -> entitlements revoked
    const cancelRes = await httpJson(
      `${base}/saas/tenants/${tenantId}/subscription`,
      'POST',
      { action: 'CANCEL', planCode: 'GROWTH', billingCycle: 'ANNUAL' },
      { Authorization: `Bearer ${superTok}` }
    );
    const effCancelled = await httpJson(`${base}/rbac/effective-access?countryCode=ALL`, 'GET', undefined, { Authorization: `Bearer ${taTok}` });
    const modsCancelled = (effCancelled.json?.data?.enabledModules || []) as string[];
    record('cancel_subscription_revokes_entitlements', cancelRes.status === 200 && modsCancelled.length === 0);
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
  console.log(`\nS3 SUBSCRIPTION & COMMERCIAL BILLING SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
