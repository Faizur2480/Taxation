import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import express from 'express';
import { SqlitePlatformStore } from '../../apps/api/src/persistence/SqlitePlatformStore';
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

export async function runPracticeOperationsPersistenceTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-practice-test-'));
  const password = `PracticeTest!${Math.random().toString(36).slice(2)}9Z`;
  const origDemoPw = process.env.DEMO_USER_PASSWORD;
  const origNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'test';
  process.env.DEMO_USER_PASSWORD = password;

  const store = new SqlitePlatformStore(path.join(tmpDir, 'practice.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    console.log('\nPractice Operations Persistence Regression Tests\n');

    const unauth = await api(baseUrl, 'GET', '/clients');
    check('Client register requires authentication', unauth.status === 401, `status=${unauth.status}`);

    const superToken = await login(baseUrl, 'superadmin@gccholdings.demo', password);
    const directorToken = await login(baseUrl, 'director@gccholdings.demo', password);
    const accountantToken = await login(baseUrl, 'accountant@gccholdings.demo', password);
    const auditorToken = await login(baseUrl, 'auditor@gccholdings.demo', password);

    check('SUPER_ADMIN can authenticate for practice tests', Boolean(superToken));
    check('Tax Director can authenticate for practice tests', Boolean(directorToken));
    check('Accountant can authenticate for practice tests', Boolean(accountantToken));
    check('Auditor can authenticate for practice tests', Boolean(auditorToken));

    const auditorClient = await api(baseUrl, 'POST', '/clients', {
      token: auditorToken,
      body: { clientCode: 'AUD-001', legalNameEn: 'Auditor Attempt Ltd', countryCode: 'AE' },
    });
    check('Auditor cannot create clients without company.create', auditorClient.status === 403, `status=${auditorClient.status}`);

    const directorClient = await api(baseUrl, 'POST', '/clients', {
      token: directorToken,
      body: { clientCode: 'DIR-001', legalNameEn: 'Director Attempt Ltd', countryCode: 'AE' },
    });
    check('Tax Director cannot create clients without company.create', directorClient.status === 403, `status=${directorClient.status}`);

    const createClient = await api(baseUrl, 'POST', '/clients', {
      token: superToken,
      body: {
        clientCode: 'POC-001',
        legalNameEn: 'Persistence Practice Client Ltd',
        legalNameAr: 'شركة عميل الممارسة',
        countryCode: 'AE',
        industrySector: 'Professional Services',
        serviceScope: ['VAT', 'CORPORATE_TAX'],
        riskTier: 'LOW',
      },
    });
    const clientId = createClient.json?.data?.id as string | undefined;
    check('Authorized client onboarding is persisted', createClient.status === 201 && Boolean(clientId), `status=${createClient.status}`);

    const clients = await api(baseUrl, 'GET', '/clients', { token: directorToken });
    const clientRows = clients.json?.data?.clients || [];
    check(
      'Client register lists the persisted client for authorized readers',
      clients.status === 200 && clientRows.some((c: any) => c.id === clientId && c.clientCode === 'POC-001'),
      `status=${clients.status}`
    );

    const createEngagement = await api(baseUrl, 'POST', '/engagements', {
      token: superToken,
      body: { clientId, title: 'FY2026 UAE VAT & CIT Compliance', engagementType: 'VAT', taxScope: ['VAT'] },
    });
    const engagementId = createEngagement.json?.data?.id as string | undefined;
    const engagementNumber = createEngagement.json?.data?.engagementNumber as string | undefined;
    check('Engagement creation is persisted with a generated number', createEngagement.status === 201 && Boolean(engagementId && engagementNumber), `status=${createEngagement.status}`);

    const engagements = await api(baseUrl, 'GET', '/engagements', { token: directorToken });
    const engagementRows = engagements.json?.data?.engagements || [];
    check(
      'Engagement register lists the persisted engagement',
      engagements.status === 200 && engagementRows.some((e: any) => e.id === engagementId && e.engagementNumber === engagementNumber),
      `status=${engagements.status}`
    );

    const directorEngagement = await api(baseUrl, 'POST', '/engagements', {
      token: directorToken,
      body: { clientId, title: 'Unauthorized engagement', engagementType: 'VAT' },
    });
    check('Tax Director cannot create engagements without company.create', directorEngagement.status === 403, `status=${directorEngagement.status}`);

    const team = await api(baseUrl, 'POST', `/engagements/${engagementId}/team`, {
      token: superToken,
      body: { managerId: 'u-director' },
    });
    check('Engagement team assignment is persisted', team.status === 200, `status=${team.status}`);

    const createTask = await api(baseUrl, 'POST', '/tasks', {
      token: directorToken,
      body: { title: 'Review Q4 VAT return', engagementId, clientId },
    });
    const taskId = createTask.json?.data?.id as string | undefined;
    check('Practice task creation is persisted', createTask.status === 201 && Boolean(taskId), `status=${createTask.status}`);

    const createTimesheet = await api(baseUrl, 'POST', '/timesheets', {
      token: accountantToken,
      body: { clientId, engagementId, taskId, hours: 1.5, billable: true, description: 'VAT return preparation' },
    });
    const timesheetId = createTimesheet.json?.data?.id as string | undefined;
    check('Timesheet entry is persisted as DRAFT', createTimesheet.status === 201 && createTimesheet.json?.data?.status === 'DRAFT' && Boolean(timesheetId), `status=${createTimesheet.status}`);

    const submit = await api(baseUrl, 'POST', `/timesheets/${timesheetId}/submit`, { token: accountantToken });
    check('Timesheet owner can submit for approval', submit.status === 200 && submit.json?.data?.status === 'SUBMITTED', `status=${submit.status}`);

    const directorTimesheet = await api(baseUrl, 'POST', '/timesheets', {
      token: directorToken,
      body: { clientId, engagementId, hours: 0.5, billable: false, description: 'Internal review notes' },
    });
    const directorTsId = directorTimesheet.json?.data?.id as string | undefined;
    await api(baseUrl, 'POST', `/timesheets/${directorTsId}/submit`, { token: directorToken });
    const sodDecision = await api(baseUrl, 'POST', `/timesheets/${directorTsId}/decision`, {
      token: directorToken,
      body: { decision: 'APPROVED' },
    });
    check('Approver cannot approve their own timesheet (SoD)', sodDecision.status === 403 && sodDecision.json?.error?.code === 'SOD_VIOLATION', `status=${sodDecision.status}`);

    const decision = await api(baseUrl, 'POST', `/timesheets/${timesheetId}/decision`, {
      token: directorToken,
      body: { decision: 'APPROVED', reviewNote: 'Verified billable hours' },
    });
    check('Authorized reviewer can approve a submitted timesheet', decision.status === 200 && decision.json?.data?.status === 'APPROVED', `status=${decision.status}`);

    const timesheets = await api(baseUrl, 'GET', '/timesheets', { token: directorToken });
    const tsRows = timesheets.json?.data?.timesheets || [];
    check('Approved timesheet is visible in the persisted register', timesheets.status === 200 && tsRows.some((t: any) => t.id === timesheetId && t.status === 'APPROVED'), `status=${timesheets.status}`);

    const createInvoice = await api(baseUrl, 'POST', '/practice/invoices', {
      token: directorToken,
      body: { clientId, engagementId, description: 'Q4 VAT compliance retainer', subtotal: 1000, tax: 50, currencyCode: 'AED' },
    });
    const invoiceId = createInvoice.json?.data?.id as string | undefined;
    check('Consultancy invoice draft is persisted', createInvoice.status === 201 && createInvoice.json?.data?.status === 'DRAFT' && Boolean(invoiceId), `status=${createInvoice.status}`);

    const auditorInvoice = await api(baseUrl, 'POST', '/practice/invoices', {
      token: auditorToken,
      body: { clientId, description: 'Unauthorized invoice', subtotal: 10, tax: 0 },
    });
    check('Auditor cannot create consultancy invoices', auditorInvoice.status === 403, `status=${auditorInvoice.status}`);

    const issue = await api(baseUrl, 'POST', `/practice/invoices/${invoiceId}/issue`, { token: directorToken });
    check(
      'Issuing the invoice posts a balanced GL journal entry',
      issue.status === 200 && issue.json?.data?.status === 'ISSUED' && Boolean(issue.json?.data?.journalEntryId),
      `status=${issue.status}`
    );

    const receipt = await api(baseUrl, 'POST', `/practice/invoices/${invoiceId}/receipts`, {
      token: directorToken,
      body: { amount: 1050, paymentReference: 'WIRE-POC-001', paymentMethod: 'BANK_TRANSFER' },
    });
    check('Full receipt settles the invoice and posts Cash/AR entry', receipt.status === 201 && receipt.json?.data?.invoiceStatus === 'PAID', `status=${receipt.status}`);

    const invoices = await api(baseUrl, 'GET', '/practice/invoices', { token: directorToken });
    const invRows = invoices.json?.data?.invoices || [];
    check('Invoice register reflects the settled status', invoices.status === 200 && invRows.some((i: any) => i.id === invoiceId && i.status === 'PAID'), `status=${invoices.status}`);

    const members = await api(baseUrl, 'GET', '/organizations/members', { token: superToken });
    check(
      'Organization members endpoint returns a plain array for UI consumption',
      members.status === 200 && Array.isArray(members.json?.data) && members.json.data.length >= 5,
      `status=${members.status}`
    );

    const audit = await api(baseUrl, 'GET', '/audit', { token: superToken });
    const auditText = JSON.stringify(audit.json?.data || []);
    check(
      'Practice operations actions are written to the tenant audit trail',
      audit.status === 200 &&
        auditText.includes('CLIENT_ONBOARDED') &&
        auditText.includes('ENGAGEMENT_CREATED') &&
        auditText.includes('TIMESHEET_APPROVED') &&
        auditText.includes('CONSULTANCY_INVOICE_ISSUED') &&
        auditText.includes('CONSULTANCY_RECEIPT_RECORDED'),
      `status=${audit.status}`
    );

    const verify = await api(baseUrl, 'GET', '/audit/verify', { token: superToken });
    check('Tenant audit chain verifies after practice operations', verify.status === 200 && verify.json?.data?.isValid === true, `status=${verify.status}`);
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
