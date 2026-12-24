import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import express from 'express';
import {
  SqlitePlatformStore,
  SEEDED_TENANT_A,
  SEEDED_ENTITY_AE,
  SEEDED_ENTITY_SA,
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

function openPeriodId(store: SqlitePlatformStore, entityId: string): string {
  const row = store.db
    .prepare(`SELECT id FROM e2e_accounting_periods WHERE tenant_id = ? AND legal_entity_id = ? AND period_code = '2026-Q4'`)
    .get(SEEDED_TENANT_A, entityId) as { id: string } | undefined;
  if (!row) throw new Error(`Missing 2026-Q4 period for ${entityId}`);
  return row.id;
}

function accountId(store: SqlitePlatformStore, entityId: string, code: string): string {
  const row = store.db
    .prepare(`SELECT id, name_en FROM e2e_accounts WHERE tenant_id = ? AND legal_entity_id = ? AND code = ?`)
    .get(SEEDED_TENANT_A, entityId, code) as { id: string; name_en: string } | undefined;
  if (!row) throw new Error(`Missing account ${code} for ${entityId}`);
  return row.id;
}

function insertPostedJournal(
  store: SqlitePlatformStore,
  params: { id: string; entityId: string; entryNumber: string; currency: string }
) {
  const periodId = openPeriodId(store, params.entityId);
  const now = new Date().toISOString();
  store.db
    .prepare(
      `INSERT INTO e2e_journal_entries (
        id, tenant_id, legal_entity_id, period_id, entry_number, entry_date, currency, fx_rate,
        description, status, total_debit_minor, total_credit_minor,
        created_by, approved_by, posted_by, created_at, posted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '1.0', ?, 'POSTED', 10000, 10000, 'u-director', 'u-director', 'u-director', ?, ?)`
    )
    .run(
      params.id,
      SEEDED_TENANT_A,
      params.entityId,
      periodId,
      params.entryNumber,
      '2026-10-05',
      params.currency,
      `Accounting persistence regression ${params.entryNumber}`,
      now,
      now
    );

  const expenseAcc = accountId(store, params.entityId, '6100');
  const payableAcc = accountId(store, params.entityId, '2000');
  const insLine = store.db.prepare(
    `INSERT INTO e2e_journal_lines (
      id, tenant_id, journal_entry_id, account_id, account_code, account_name,
      line_number, description, debit_minor, credit_minor, tax_code
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insLine.run(`jel-${params.id}-1`, SEEDED_TENANT_A, params.id, expenseAcc, '6100', 'Professional & Consulting Fees', 1, 'Debit leg', 10000, 0, 'STANDARD');
  insLine.run(`jel-${params.id}-2`, SEEDED_TENANT_A, params.id, payableAcc, '2000', 'Accounts Payable', 2, 'Credit leg', 0, 10000, 'AP');
}

export async function runAccountingPersistenceTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-accounting-test-'));
  const password = `AccTest!${Math.random().toString(36).slice(2)}9Z`;
  const origDemoPw = process.env.DEMO_USER_PASSWORD;
  const origNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'test';
  process.env.DEMO_USER_PASSWORD = password;

  const store = new SqlitePlatformStore(path.join(tmpDir, 'accounting.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    console.log('\nAccounting Persistence Regression Tests\n');

    insertPostedJournal(store, { id: 'je-acc-ae', entityId: SEEDED_ENTITY_AE, entryNumber: 'JE-ACC-AE-001', currency: 'AED' });
    insertPostedJournal(store, { id: 'je-acc-sa', entityId: SEEDED_ENTITY_SA, entryNumber: 'JE-ACC-SA-001', currency: 'SAR' });

    const unauth = await api(baseUrl, 'GET', `/journals?entityId=${SEEDED_ENTITY_AE}`);
    check('Entity-scoped journals require authentication', unauth.status === 401, `status=${unauth.status}`);

    const directorToken = await login(baseUrl, 'director@gccholdings.demo', password);
    const consultantToken = await login(baseUrl, 'consultant.ae@advisory.demo', password);
    const auditorToken = await login(baseUrl, 'auditor@gccholdings.demo', password);

    check('Tax Director can authenticate for accounting tests', Boolean(directorToken));
    check('Entity-scoped consultant can authenticate for accounting tests', Boolean(consultantToken));
    check('Auditor can authenticate for accounting tests', Boolean(auditorToken));

    const accounts = await api(baseUrl, 'GET', `/entities/${SEEDED_ENTITY_AE}/accounts`, { token: directorToken });
    check('Entity chart of accounts is persisted and readable', accounts.status === 200 && (accounts.json?.data || []).length >= 12, `status=${accounts.status}, count=${accounts.json?.data?.length || 0}`);

    const periods = await api(baseUrl, 'GET', `/entities/${SEEDED_ENTITY_AE}/periods`, { token: directorToken });
    const periodRows = periods.json?.data || [];
    check('Entity accounting periods are persisted and readable', periods.status === 200 && periodRows.some((p: any) => p.period_code === '2026-Q4' && p.status === 'OPEN'), `status=${periods.status}`);

    const aeJournals = await api(baseUrl, 'GET', `/journals?entityId=${SEEDED_ENTITY_AE}`, { token: directorToken });
    const aeIds = (aeJournals.json?.data || []).map((j: any) => j.id);
    check(
      'Journal list can be filtered to the selected legal entity',
      aeJournals.status === 200 && aeIds.includes('je-acc-ae') && !aeIds.includes('je-acc-sa'),
      `status=${aeJournals.status}, ids=${aeIds.join(',')}`
    );

    const consultantCrossEntity = await api(baseUrl, 'GET', `/journals?entityId=${SEEDED_ENTITY_SA}`, { token: consultantToken });
    check('Entity-scoped consultant cannot read another entity journal register', consultantCrossEntity.status === 403, `status=${consultantCrossEntity.status}`);

    const auditorReverse = await api(baseUrl, 'POST', '/journals/je-acc-ae/reverse', {
      token: auditorToken,
      body: { reason: 'Auditor attempted reversal' },
    });
    check('Auditor cannot reverse journals without accounting.je.post', auditorReverse.status === 403, `status=${auditorReverse.status}`);

    const missingReason = await api(baseUrl, 'POST', '/journals/je-acc-ae/reverse', {
      token: directorToken,
      body: {},
    });
    check('Journal reversal requires an audit reason', missingReason.status === 400 && missingReason.json?.error?.code === 'REASON_REQUIRED', `status=${missingReason.status}`);

    const reverse = await api(baseUrl, 'POST', '/journals/je-acc-ae/reverse', {
      token: directorToken,
      body: { reason: 'Accounting persistence regression reversal' },
    });
    check('Authorized reversal posts a balanced reversing entry', reverse.status === 201 && reverse.json?.data?.status === 'POSTED' && reverse.json?.data?.reversalOfId === 'je-acc-ae', `status=${reverse.status}`);

    const journalsAfterReverse = await api(baseUrl, 'GET', `/journals?entityId=${SEEDED_ENTITY_AE}`, { token: directorToken });
    const statuses = Object.fromEntries((journalsAfterReverse.json?.data || []).map((j: any) => [j.id, j.status]));
    check('Original journal is marked REVERSED after persisted reversal', statuses['je-acc-ae'] === 'REVERSED', `statuses=${JSON.stringify(statuses)}`);

    const auditorLock = await api(baseUrl, 'POST', `/entities/${SEEDED_ENTITY_AE}/periods/${openPeriodId(store, SEEDED_ENTITY_AE)}/lock`, { token: auditorToken });
    check('Auditor cannot lock accounting periods', auditorLock.status === 403, `status=${auditorLock.status}`);

    const lock = await api(baseUrl, 'POST', `/entities/${SEEDED_ENTITY_AE}/periods/${openPeriodId(store, SEEDED_ENTITY_AE)}/lock`, { token: directorToken });
    check('Privileged role can lock an entity accounting period', lock.status === 200 && lock.json?.data?.status === 'LOCKED', `status=${lock.status}`);

    const periodsAfterLock = await api(baseUrl, 'GET', `/entities/${SEEDED_ENTITY_AE}/periods`, { token: directorToken });
    const lockedPeriod = (periodsAfterLock.json?.data || []).find((p: any) => p.period_code === '2026-Q4');
    check('Locked period status is persisted for the entity', lockedPeriod?.status === 'LOCKED', `status=${lockedPeriod?.status}`);

    const reconciliation = await api(baseUrl, 'GET', `/entities/${SEEDED_ENTITY_AE}/reconciliation`, { token: directorToken });
    check(
      'Entity reconciliation endpoint returns GL vs tax-engine variance',
      reconciliation.status === 200 && Boolean(reconciliation.json?.data?.variance?.reconciled !== undefined),
      `status=${reconciliation.status}`
    );

    const financialSummary = await api(baseUrl, 'GET', `/entities/${SEEDED_ENTITY_AE}/financial-summary`, { token: directorToken });
    check('Entity financial summary is persisted and readable', financialSummary.status === 200 && typeof financialSummary.json?.data?.balanced === 'boolean', `status=${financialSummary.status}`);

    const audit = await api(baseUrl, 'GET', '/audit', { token: directorToken });
    const auditText = JSON.stringify(audit.json?.data || []);
    check('Accounting actions are written to the tenant audit trail', audit.status === 200 && auditText.includes('JE_REVERSED') && auditText.includes('ACCOUNTING_PERIOD_LOCKED'), `status=${audit.status}`);

    const verify = await api(baseUrl, 'GET', '/audit/verify', { token: directorToken });
    check('Tenant audit chain verifies after accounting actions', verify.status === 200 && verify.json?.data?.isValid === true, `status=${verify.status}`);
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
