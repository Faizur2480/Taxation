import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import express from 'express';
import {
  SqlitePlatformStore,
  SEEDED_TENANT_A,
  SEEDED_TENANT_B,
  SEEDED_ENTITY_AE,
  SEEDED_ENTITY_SA,
  SEEDED_ENTITY_B,
} from '../../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../../apps/api/src/modules/e2e/e2e.router';

interface TestResult {
  name: string;
  ok: boolean;
  detail?: string;
}

const results: TestResult[] = [];

function check(name: string, cond: boolean, detail?: string) {
  results.push({ name, ok: cond, detail });
  if (cond) {
    console.log(`  PASS  ${name}`);
  } else {
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function api(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: any } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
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

async function login(baseUrl: string, email: string, password: string) {
  const res = await api(baseUrl, 'POST', '/auth/login', { body: { email, password } });
  return res.json?.data?.accessToken as string | undefined;
}

function insertTransaction(store: SqlitePlatformStore, id: string, tenantId: string, entityId: string, createdBy: string) {
  const now = new Date().toISOString();
  store.db
    .prepare(
      `INSERT INTO e2e_transactions (
        id, tenant_id, legal_entity_id, reference, transaction_date, direction,
        counterparty_name, counterparty_country, category, tax_treatment,
        expense_account_code, currency, net_minor, tax_minor, gross_minor,
        classification_confirmed, status, risk_level, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      tenantId,
      entityId,
      `REF-${id}`,
      '2026-10-01',
      'EXPENSE',
      'Governance Test Counterparty',
      'AE',
      'SERVICES',
      'STANDARD_RATED',
      '6100',
      'AED',
      100000,
      5000,
      105000,
      1,
      'PRECHECKED',
      'LOW',
      createdBy,
      now,
      now
    );
}

function insertRisk(
  store: SqlitePlatformStore,
  id: string,
  tenantId: string,
  entityId: string,
  transactionId: string,
  title: string
) {
  store.db
    .prepare(
      `INSERT INTO e2e_tax_risks (
        id, tenant_id, legal_entity_id, transaction_id, risk_category, severity,
        title, description, penalty_exposure_minor, currency, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`
    )
    .run(
      id,
      tenantId,
      entityId,
      transactionId,
      'GOVERNANCE_TEST',
      'HIGH',
      title,
      'Evidence gap created by security governance regression test.',
      12500,
      'AED',
      new Date().toISOString()
    );
}

export async function runSecurityGovernanceTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-governance-test-'));
  const password = `GovTest!${Math.random().toString(36).slice(2)}9Z`;
  const origDemoPw = process.env.DEMO_USER_PASSWORD;
  const origNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'test';
  process.env.DEMO_USER_PASSWORD = password;

  const store = new SqlitePlatformStore(path.join(tmpDir, 'governance.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    console.log('\nSecurity & Governance Regression Tests\n');

    insertTransaction(store, 'tx-gov-ae', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'u-director');
    insertTransaction(store, 'tx-gov-sa', SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'u-director');
    insertTransaction(store, 'tx-gov-b', SEEDED_TENANT_B, SEEDED_ENTITY_B, 'u-tenant-b');
    insertRisk(store, 'rsk-gov-ae', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'tx-gov-ae', 'AE evidence gap');
    insertRisk(store, 'rsk-gov-sa', SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'tx-gov-sa', 'SA evidence gap');
    insertRisk(store, 'rsk-gov-b', SEEDED_TENANT_B, SEEDED_ENTITY_B, 'tx-gov-b', 'Tenant B evidence gap');

    const unauth = await api(baseUrl, 'GET', '/risks');
    check('Risk register requires authentication', unauth.status === 401, `status=${unauth.status}`);

    const directorToken = await login(baseUrl, 'director@gccholdings.demo', password);
    const consultantToken = await login(baseUrl, 'consultant.ae@advisory.demo', password);
    const auditorToken = await login(baseUrl, 'auditor@gccholdings.demo', password);
    const tenantBToken = await login(baseUrl, 'admin@competitor.demo', password);

    check('Tax Director can authenticate for governance tests', Boolean(directorToken));
    check('Scoped consultant can authenticate for governance tests', Boolean(consultantToken));
    check('Auditor can authenticate for governance tests', Boolean(auditorToken));
    check('Tenant B admin can authenticate for governance tests', Boolean(tenantBToken));

    const directorRisks = await api(baseUrl, 'GET', '/risks', { token: directorToken });
    const directorIds = (directorRisks.json?.data || []).map((r: any) => r.id);
    check(
      'Risk register is tenant-scoped for Tenant A',
      directorRisks.status === 200 && directorIds.includes('rsk-gov-ae') && directorIds.includes('rsk-gov-sa') && !directorIds.includes('rsk-gov-b'),
      `status=${directorRisks.status}, ids=${directorIds.join(',')}`
    );

    const consultantRisks = await api(baseUrl, 'GET', '/risks', { token: consultantToken });
    const consultantIds = (consultantRisks.json?.data || []).map((r: any) => r.id);
    check(
      'Entity-scoped consultant cannot see unassigned entity risks',
      consultantRisks.status === 200 && consultantIds.includes('rsk-gov-ae') && !consultantIds.includes('rsk-gov-sa'),
      `status=${consultantRisks.status}, ids=${consultantIds.join(',')}`
    );

    const tenantBRisks = await api(baseUrl, 'GET', '/risks', { token: tenantBToken });
    const tenantBIds = (tenantBRisks.json?.data || []).map((r: any) => r.id);
    check(
      'Tenant B admin sees only Tenant B risks',
      tenantBRisks.status === 200 && tenantBIds.includes('rsk-gov-b') && !tenantBIds.includes('rsk-gov-ae') && !tenantBIds.includes('rsk-gov-sa'),
      `status=${tenantBRisks.status}, ids=${tenantBIds.join(',')}`
    );

    const missingNote = await api(baseUrl, 'POST', '/risks/rsk-gov-ae/resolve', {
      token: directorToken,
      body: {},
    });
    check('Risk resolution requires a resolution note', missingNote.status === 400 && missingNote.json?.error?.code === 'NOTES_REQUIRED', `status=${missingNote.status}`);

    const auditorResolve = await api(baseUrl, 'POST', '/risks/rsk-gov-ae/resolve', {
      token: auditorToken,
      body: { resolutionNote: 'Auditor review complete' },
    });
    check('Auditor cannot resolve risks without risk.resolve permission', auditorResolve.status === 403, `status=${auditorResolve.status}`);

    const crossTenantResolve = await api(baseUrl, 'POST', '/risks/rsk-gov-ae/resolve', {
      token: tenantBToken,
      body: { resolutionNote: 'Cross-tenant attempt' },
    });
    check('Tenant B admin cannot resolve Tenant A risk', crossTenantResolve.status === 404, `status=${crossTenantResolve.status}`);

    const resolve = await api(baseUrl, 'POST', '/risks/rsk-gov-ae/resolve', {
      token: directorToken,
      body: { resolutionNote: 'Evidence reviewed and remediation verified.' },
    });
    check('Authorized resolver can close a risk with persisted note', resolve.status === 200 && resolve.json?.data?.status === 'RESOLVED', `status=${resolve.status}`);

    const afterResolve = await api(baseUrl, 'GET', '/risks', { token: directorToken });
    const resolved = (afterResolve.json?.data || []).find((r: any) => r.id === 'rsk-gov-ae');
    check('Resolved risk remains visible with RESOLVED status', resolved?.status === 'RESOLVED', `status=${resolved?.status}`);

    const audit = await api(baseUrl, 'GET', '/audit', { token: directorToken });
    const auditText = JSON.stringify(audit.json?.data || []);
    check('Risk resolution is written to tenant audit trail', audit.status === 200 && auditText.includes('RISK_RESOLVED') && auditText.includes('rsk-gov-ae'), `status=${audit.status}`);
  } finally {
    if (server) {
      server.closeAllConnections?.();
      server.close();
    }
    if (store?.db) store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (origDemoPw === undefined) delete process.env.DEMO_USER_PASSWORD; else process.env.DEMO_USER_PASSWORD = origDemoPw;
    if (origNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = origNodeEnv;
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  return { passed, failed, results: results.map((r) => ({ name: r.name, status: r.ok ? 'PASSED' : 'FAILED', details: r.detail })) };
}
