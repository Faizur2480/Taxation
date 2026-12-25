import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { SqlitePlatformStore, hashPasswordScrypt } from '../apps/api/src/persistence/SqlitePlatformStore';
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
  process.env.BOOTSTRAP_SECRET = 'isolated-audit-remediation-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-audit-rem-'));
  const dbPath = path.join(tmpDir, 'audit-rem.db');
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

    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'AUDIT_A',
      tenantName: 'Audit Alpha Corp',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Audit Admin',
      adminEmail: 'admin@audit-a.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginA = await httpJson(`${base}/auth/login`, 'POST', { email: 'admin@audit-a.test', password: 'AlphaPassword!2026' });
    const tokenA = loginA.json?.data?.accessToken as string;
    const tenantAId = loginA.json?.data?.user?.tenantId as string;

    // Approver user for AP Bill SoD
    const approverId = 'usr-ap-approver-01';
    const now = new Date().toISOString();
    store.db.prepare(`INSERT INTO e2e_users (id, email, full_name, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`).run(approverId, 'approver@audit-a.test', 'AP Approver', hashPasswordScrypt('ApproverPass!2026'), now);
    store.db.prepare(`INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at) VALUES (?, ?, ?, 'COMPANY_ADMIN', 1, ?)`).run('mem-ap-01', tenantAId, approverId, now);
    store.db.prepare(`INSERT INTO e2e_role_assignments (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, status, starts_at, created_at) VALUES (?, ?, ?, 'COMPANY_ADMIN', 'ALL', 'ALL_TENANT', 'ACTIVE', ?, ?)`).run('asg-ap-01', tenantAId, approverId, now, now);
    const loginApp = await httpJson(`${base}/auth/login`, 'POST', { email: 'approver@audit-a.test', password: 'ApproverPass!2026' });
    const appTok = loginApp.json?.data?.accessToken as string;

    // 1. Consultancy Invoice -> Credit Note with GL reversal
    const entRes = await httpJson(`${base}/entities`, 'POST', { countryCode: 'AE', legalNameEn: 'Audit Alpha UAE LLC', crNumber: 'CR-AUD-01' }, { Authorization: `Bearer ${tokenA}` });
    const cliRes = await httpJson(`${base}/clients`, 'POST', { clientCode: 'CLI-AUD-01', legalNameEn: 'Falcon Aerospace PJSC', countryCode: 'AE' }, { Authorization: `Bearer ${tokenA}` });
    const clientId = cliRes.json?.data?.id as string;
    const invRes = await httpJson(`${base}/practice/invoices`, 'POST', { clientId, description: 'Audit Advisory', subtotal: 10000, tax: 0, currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    const invId = invRes.json?.data?.id as string;
    await httpJson(`${base}/practice/invoices/${invId}/issue`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });

    const cnRes = await httpJson(`${base}/practice/invoices/${invId}/credit-note`, 'POST', { amount: 2500, reason: 'Scope reduction' }, { Authorization: `Bearer ${tokenA}` });
    const finSum = await httpJson(`${base}/entities/${entRes.json.data.id}/financial-summary`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    record('consultancy_credit_note_and_gl_balance', cnRes.status === 201 && cnRes.json?.data?.newTotal === '7500.00' && finSum.json?.data?.balanced === true);

    // 2. AP Bill Approval (SoD) & Payment
    const vndRes = await httpJson(`${base}/finance/vendors`, 'POST', { vendorCode: 'VND-AUD', vendorName: 'Vendor X', countryCode: 'AE', currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    const bilRes = await httpJson(`${base}/finance/bills`, 'POST', { vendorId: vndRes.json.data.id, billNumber: 'BILL-AUD-1', amount: 1000, currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    const billId = bilRes.json?.data?.id as string;
    const selfApp = await httpJson(`${base}/finance/bills/${billId}/approve`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });
    const sodApp = await httpJson(`${base}/finance/bills/${billId}/approve`, 'POST', {}, { Authorization: `Bearer ${appTok}` });
    const payBil = await httpJson(`${base}/finance/bills/${billId}/pay`, 'POST', { paymentReference: 'AP-WIRE-001' }, { Authorization: `Bearer ${appTok}` });
    record('ap_bill_sod_approval_and_payment', selfApp.status === 403 && sodApp.status === 200 && payBil.status === 200 && payBil.json?.data?.status === 'PAID');

    // 3. SaaS Invoice Refund + Seat Limit Enforcement
    await httpJson(`${base}/saas/tenants/${tenantAId}/subscription`, 'POST', { action: 'ASSIGN', planCode: 'STARTER', billingCycle: 'MONTHLY' }, { Authorization: `Bearer ${superTok}` });
    const sInv = await httpJson(`${base}/saas/invoices`, 'POST', { tenantId: tenantAId }, { Authorization: `Bearer ${superTok}` });
    await httpJson(`${base}/saas/invoices/${sInv.json.data.id}/record-payment`, 'POST', { paymentReference: 'SBX-PAY-1' }, { Authorization: `Bearer ${superTok}` });
    const sRef = await httpJson(`${base}/saas/invoices/${sInv.json.data.id}/refund`, 'POST', { reason: 'Duplicate charge' }, { Authorization: `Bearer ${superTok}` });
    record('saas_invoice_refund_lifecycle', sRef.status === 200 && sRef.json?.data?.status === 'REFUNDED');

    const repayRefunded = await httpJson(`${base}/saas/invoices/${sInv.json.data.id}/record-payment`, 'POST', { paymentReference: 'SBX-PAY-RETRY' }, { Authorization: `Bearer ${superTok}` });
    record('saas_refunded_invoice_cannot_be_repaid_409', repayRefunded.status === 409 && repayRefunded.json?.error?.code === 'INVALID_STATE', `status=${repayRefunded.status}`);

    const badSubAction = await httpJson(`${base}/saas/tenants/${tenantAId}/subscription`, 'POST', { action: 'DELETE', planCode: 'STARTER' }, { Authorization: `Bearer ${superTok}` });
    record('saas_invalid_subscription_action_400', badSubAction.status === 400 && badSubAction.json?.error?.code === 'INVALID_ACTION', `status=${badSubAction.status}`);

    // Taxed consultancy credit note reverses Output VAT (2100) proportionally
    const taxedInvRes = await httpJson(`${base}/practice/invoices`, 'POST', { clientId, description: 'VAT Advisory', subtotal: 1000, tax: 50, currencyCode: 'AED' }, { Authorization: `Bearer ${tokenA}` });
    const taxedInvId = taxedInvRes.json?.data?.id as string;
    await httpJson(`${base}/practice/invoices/${taxedInvId}/issue`, 'POST', {}, { Authorization: `Bearer ${tokenA}` });
    const taxedCnRes = await httpJson(`${base}/practice/invoices/${taxedInvId}/credit-note`, 'POST', { amount: 210, reason: 'Partial fee credit' }, { Authorization: `Bearer ${tokenA}` });
    const finSumAfterTaxedCn = await httpJson(`${base}/entities/${entRes.json.data.id}/financial-summary`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    record(
      'consultancy_credit_note_reverses_output_vat_proportionally',
      taxedCnRes.status === 201 &&
        taxedCnRes.json?.data?.reversedSubtotal === '200.00' &&
        taxedCnRes.json?.data?.reversedTax === '10.00' &&
        taxedCnRes.json?.data?.newTotal === '840.00' &&
        finSumAfterTaxedCn.json?.data?.balanced === true,
      `revSub=${taxedCnRes.json?.data?.reversedSubtotal}, revTax=${taxedCnRes.json?.data?.reversedTax}`
    );

    // Seat limit = 5 on STARTER (currently 2 members -> invite 3 ok, 4th blocked 403)
    await httpJson(`${base}/organizations/invitations`, 'POST', { email: 'u3@audit-a.test', roleCode: 'ACCOUNTANT' }, { Authorization: `Bearer ${tokenA}` });
    await httpJson(`${base}/organizations/invitations`, 'POST', { email: 'u4@audit-a.test', roleCode: 'ACCOUNTANT' }, { Authorization: `Bearer ${tokenA}` });
    await httpJson(`${base}/organizations/invitations`, 'POST', { email: 'u5@audit-a.test', roleCode: 'ACCOUNTANT' }, { Authorization: `Bearer ${tokenA}` });
    const overSeat = await httpJson(`${base}/organizations/invitations`, 'POST', { email: 'u6@audit-a.test', roleCode: 'ACCOUNTANT' }, { Authorization: `Bearer ${tokenA}` });
    record('saas_seat_limit_enforced_403', overSeat.status === 403 && overSeat.json?.error?.code === 'SEAT_LIMIT_EXCEEDED', `status=${overSeat.status}`);

    // Cancelled subscription cannot receive new SaaS invoice
    await httpJson(`${base}/saas/tenants/${tenantAId}/subscription`, 'POST', { action: 'CANCEL', planCode: 'STARTER' }, { Authorization: `Bearer ${superTok}` });
    const invCancelled = await httpJson(`${base}/saas/invoices`, 'POST', { tenantId: tenantAId }, { Authorization: `Bearer ${superTok}` });
    record('saas_cancelled_subscription_invoice_blocked_409', invCancelled.status === 409 && invCancelled.json?.error?.code === 'SUBSCRIPTION_INACTIVE', `status=${invCancelled.status}`);

    // 4. Permission-aware Global Search
    const searchRes = await httpJson(`${base}/search?q=falcon`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const searchResults = (searchRes.json?.data?.results || []) as any[];
    record('global_search_returns_persisted_client', searchRes.status === 200 && searchResults.some((r) => r.kind === 'CLIENT' && r.id === clientId));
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
  console.log(`\nAUDIT REMEDIATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
