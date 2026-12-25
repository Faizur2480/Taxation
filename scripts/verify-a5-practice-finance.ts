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
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBootstrap = process.env.BOOTSTRAP_SECRET;
  const prevAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  process.env.NODE_ENV = 'test';
  process.env.BOOTSTRAP_SECRET = 'isolated-a5-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-a5-verify-'));
  const dbPath = path.join(tmpDir, 'a5-isolated.db');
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

    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTA_A5',
      tenantName: 'Alpha Consultancy A5',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Partner',
      adminEmail: 'partner@alpha-a5.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginA = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'partner@alpha-a5.test',
      password: 'AlphaPassword!2026',
    });
    const tokenA = loginA.json?.data?.accessToken as string;

    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTB_A5',
      tenantName: 'Beta Org A5',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'admin@beta-a5.test',
      adminPassword: 'BetaPassword!2026',
    });
    const loginB = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@beta-a5.test',
      password: 'BetaPassword!2026',
    });
    const tokenB = loginB.json?.data?.accessToken as string;

    // 1. Provision Entity (seeds CoA & open period), Client & Engagement
    const entRes = await httpJson(
      `${base}/entities`,
      'POST',
      { countryCode: 'AE', legalNameEn: 'Alpha Practice UAE LLC', crNumber: 'CR-AE-A5-01' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const entityId = entRes.json?.data?.id as string;

    const cliRes = await httpJson(
      `${base}/clients`,
      'POST',
      { clientCode: 'CLI-A5-01', legalNameEn: 'Desert Energy PJSC', countryCode: 'AE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const clientId = cliRes.json?.data?.id as string;

    const engRes = await httpJson(
      `${base}/engagements`,
      'POST',
      { clientId, legalEntityId: entityId, title: 'FY2026 Advisory Retainer', engagementType: 'ADVISORY', feeStructure: 'RETAINER' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const engagementId = engRes.json?.data?.id as string;

    // 2. Generate Consultancy Invoice (10,000 + 500 VAT = 10,500 AED) -> Issue (GL Journal)
    const invCreate = await httpJson(
      `${base}/practice/invoices`,
      'POST',
      { clientId, engagementId, description: 'Q3 Advisory Retainer', subtotal: 10000, tax: 500, currencyCode: 'AED' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const invId = invCreate.json?.data?.id as string;
    record('create_consultancy_invoice', invCreate.status === 201 && invCreate.json?.data?.total === '10500.00', `invNo=${invCreate.json?.data?.invoiceNumber}`);

    const invIssue = await httpJson(`${base}/practice/invoices/${invId}/issue`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });
    record('issue_invoice_posts_gl_journal', invIssue.status === 200 && invIssue.json?.data?.status === 'ISSUED' && Boolean(invIssue.json?.data?.journalEntryId));

    // 3. Record Authorized Receipt -> Verify Receivables & Accounting
    const recRes = await httpJson(
      `${base}/practice/invoices/${invId}/receipts`,
      'POST',
      { amount: 10500, paymentReference: 'FT-AE-2026-9910', paymentMethod: 'BANK_TRANSFER' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const receiptId = recRes.json?.data?.receiptId as string;
    record(
      'record_receipt_clears_ar_and_posts_gl',
      recRes.status === 201 && recRes.json?.data?.invoiceStatus === 'PAID' && recRes.json?.data?.outstanding === '0.00' && Boolean(recRes.json?.data?.journalEntryId)
    );

    // 4. AP Vendor + Duplicate Bill Detection
    const vndRes = await httpJson(
      `${base}/finance/vendors`,
      'POST',
      { vendorCode: 'VND-01', vendorName: 'GCC Cloud Services LLC', countryCode: 'AE', currencyCode: 'AED' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const vendorId = vndRes.json?.data?.id as string;
    const bil1 = await httpJson(`${base}/finance/bills`, 'POST', { vendorId, billNumber: 'BILL-1001', amount: 2500, currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    const bilDup = await httpJson(`${base}/finance/bills`, 'POST', { vendorId, billNumber: 'BILL-1001', amount: 2500, currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    record('ap_vendor_bill_and_duplicate_block_409', bil1.status === 201 && bilDup.status === 409);

    // 5. Banking & Reconciliation
    const bnkRes = await httpJson(
      `${base}/finance/bank-accounts`,
      'POST',
      { accountName: 'Practice Operating AED', bankName: 'First Abu Dhabi Bank', iban: 'AE070331234567890123456', currencyCode: 'AED' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const bankAccountId = bnkRes.json?.data?.id as string;
    const impRes = await httpJson(
      `${base}/finance/bank-transactions/import`,
      'POST',
      { bankAccountId, transactions: [{ txDate: '2026-10-15', direction: 'CREDIT', amount: 10500, reference: 'FT-AE-2026-9910' }] },
      { Authorization: `Bearer ${tokenA}` }
    );
    const bankTxId = impRes.json?.data?.transactionIds?.[0] as string;
    const reconRes = await httpJson(
      `${base}/finance/bank-transactions/${bankTxId}/reconcile`,
      'POST',
      { receiptId },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('bank_statement_import_and_reconciliation', reconRes.status === 200 && reconRes.json?.data?.reconciled === true);

    // 6. Verify GL Trial Balance & Cross-tenant isolation
    const finSummary = await httpJson(`${base}/entities/${entityId}/financial-summary`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const recSummary = await httpJson(`${base}/practice/receivables-summary`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const crossInv = await httpJson(`${base}/practice/invoices`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    record(
      'gl_balanced_and_cross_tenant_isolated',
      finSummary.status === 200 &&
        finSummary.json?.data?.balanced === true &&
        recSummary.json?.data?.byCurrency?.[0]?.collected === '10500.00' &&
        (crossInv.json?.data?.invoices || []).length === 0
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
  console.log(`\nA5 PRACTICE FINANCE & BILLING SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
