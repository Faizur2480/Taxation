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

export async function runFinanceOperationsPersistenceTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-finance-test-'));
  const password = `FinanceTest!${Math.random().toString(36).slice(2)}9Z`;
  const origDemoPw = process.env.DEMO_USER_PASSWORD;
  const origNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'test';
  process.env.DEMO_USER_PASSWORD = password;

  const store = new SqlitePlatformStore(path.join(tmpDir, 'finance.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    console.log('\nFinance Operations (AP/AR/Banking) Persistence Regression Tests\n');

    const unauth = await api(baseUrl, 'GET', '/finance/bills');
    check('Supplier bill register requires authentication', unauth.status === 401, `status=${unauth.status}`);

    const superToken = await login(baseUrl, 'superadmin@gccholdings.demo', password);
    const directorToken = await login(baseUrl, 'director@gccholdings.demo', password);
    const accountantToken = await login(baseUrl, 'accountant@gccholdings.demo', password);
    const auditorToken = await login(baseUrl, 'auditor@gccholdings.demo', password);

    check('SUPER_ADMIN can authenticate for finance tests', Boolean(superToken));
    check('Tax Director can authenticate for finance tests', Boolean(directorToken));
    check('Accountant can authenticate for finance tests', Boolean(accountantToken));
    check('Auditor can authenticate for finance tests', Boolean(auditorToken));

    const auditorVendor = await api(baseUrl, 'POST', '/finance/vendors', {
      token: auditorToken,
      body: { vendorCode: 'AUD-V01', vendorName: 'Auditor Vendor Ltd' },
    });
    check('Auditor cannot create vendors without transaction.create', auditorVendor.status === 403, `status=${auditorVendor.status}`);

    const createVendor = await api(baseUrl, 'POST', '/finance/vendors', {
      token: accountantToken,
      body: { vendorCode: 'VND-100', vendorName: 'Gulf Facilities Management', countryCode: 'AE', currencyCode: 'AED' },
    });
    const vendorId = createVendor.json?.data?.id as string | undefined;
    check('Vendor onboarding is persisted', createVendor.status === 201 && Boolean(vendorId), `status=${createVendor.status}`);

    const createBill = await api(baseUrl, 'POST', '/finance/bills', {
      token: accountantToken,
      body: { vendorId, billNumber: 'BILL-2026-001', amount: 2400, tax: 120, currencyCode: 'AED', dueDate: '2026-12-31' },
    });
    const billId = createBill.json?.data?.id as string | undefined;
    check('Supplier bill draft is persisted', createBill.status === 201 && createBill.json?.data?.status === 'DRAFT' && Boolean(billId), `status=${createBill.status}`);

    const createBill2 = await api(baseUrl, 'POST', '/finance/bills', {
      token: superToken,
      body: { vendorId, billNumber: 'BILL-2026-002', amount: 500, tax: 0, currencyCode: 'AED' },
    });
    const bill2Id = createBill2.json?.data?.id as string | undefined;
    check('Second supplier bill draft is persisted', createBill2.status === 201 && Boolean(bill2Id), `status=${createBill2.status}`);

    const sodApprove = await api(baseUrl, 'POST', `/finance/bills/${bill2Id}/approve`, { token: superToken });
    check('Bill creator cannot approve own bill (SoD)', sodApprove.status === 403 && sodApprove.json?.error?.code === 'SOD_VIOLATION', `status=${sodApprove.status}`);

    const approve = await api(baseUrl, 'POST', `/finance/bills/${billId}/approve`, { token: directorToken });
    check('Authorized approver can approve a DRAFT bill', approve.status === 200 && approve.json?.data?.status === 'APPROVED', `status=${approve.status}`);

    const earlyPay = await api(baseUrl, 'POST', `/finance/bills/${bill2Id}/pay`, {
      token: directorToken,
      body: { paymentReference: 'AP-EARLY-001' },
    });
    check('Unapproved bill cannot be paid', earlyPay.status === 409 && earlyPay.json?.error?.code === 'APPROVAL_REQUIRED', `status=${earlyPay.status}`);

    const pay = await api(baseUrl, 'POST', `/finance/bills/${billId}/pay`, {
      token: directorToken,
      body: { paymentReference: 'WIRE-AP-2026-001' },
    });
    check('Approved bill can be settled with a payment reference', pay.status === 200 && pay.json?.data?.status === 'PAID', `status=${pay.status}`);

    const bills = await api(baseUrl, 'GET', '/finance/bills', { token: directorToken });
    const billRows = bills.json?.data?.bills || [];
    check(
      'Bill register reflects approval and payment lifecycle',
      bills.status === 200 && billRows.some((b: any) => b.id === billId && b.status === 'PAID') && billRows.some((b: any) => b.id === bill2Id && b.status === 'DRAFT'),
      `status=${bills.status}`
    );

    const createBankAccount = await api(baseUrl, 'POST', '/finance/bank-accounts', {
      token: accountantToken,
      body: { accountName: 'Main Operating AED', bankName: 'Gulf Commercial Bank', iban: 'AE000000000000000000001', currencyCode: 'AED' },
    });
    const bankAccountId = createBankAccount.json?.data?.id as string | undefined;
    check('Bank account linking is persisted', createBankAccount.status === 201 && Boolean(bankAccountId), `status=${createBankAccount.status}`);

    const importTx = await api(baseUrl, 'POST', '/finance/bank-transactions/import', {
      token: accountantToken,
      body: {
        bankAccountId,
        transactions: [{ txDate: '2026-12-20', direction: 'CREDIT', amount: 5250, reference: 'WIRE-IN-001', description: 'Client receipt' }],
      },
    });
    check('Bank statement import persists transactions', importTx.status === 201 && importTx.json?.data?.importedCount === 1, `status=${importTx.status}`);

    const bankData = await api(baseUrl, 'GET', '/finance/bank-accounts', { token: directorToken });
    const bankTxs = bankData.json?.data?.transactions || [];
    const importedTx = bankTxs.find((t: any) => t.reference === 'WIRE-IN-001');
    check('Imported transaction is visible and unreconciled', bankData.status === 200 && Boolean(importedTx) && !importedTx.reconciled, `status=${bankData.status}`);

    const auditorReconcile = await api(baseUrl, 'POST', `/finance/bank-transactions/${importedTx?.id}/reconcile`, { token: auditorToken, body: {} });
    check('Auditor cannot reconcile bank transactions', auditorReconcile.status === 403, `status=${auditorReconcile.status}`);

    const reconcile = await api(baseUrl, 'POST', `/finance/bank-transactions/${importedTx?.id}/reconcile`, { token: directorToken, body: {} });
    check('Authorized reconciler can mark a bank transaction matched', reconcile.status === 200 && reconcile.json?.data?.reconciled === true, `status=${reconcile.status}`);

    const receivables = await api(baseUrl, 'GET', '/practice/receivables-summary', { token: auditorToken });
    check('Receivables summary is readable with report.read', receivables.status === 200 && Array.isArray(receivables.json?.data?.byCurrency), `status=${receivables.status}`);

    const audit = await api(baseUrl, 'GET', '/audit', { token: superToken });
    const auditText = JSON.stringify(audit.json?.data || []);
    check(
      'AP and banking actions are written to the tenant audit trail',
      audit.status === 200 &&
        auditText.includes('AP_BILL_APPROVED') &&
        auditText.includes('AP_BILL_PAID') &&
        auditText.includes('BANK_TRANSACTION_RECONCILED'),
      `status=${audit.status}`
    );

    const verify = await api(baseUrl, 'GET', '/audit/verify', { token: superToken });
    check('Tenant audit chain verifies after finance operations', verify.status === 200 && verify.json?.data?.isValid === true, `status=${verify.status}`);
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
