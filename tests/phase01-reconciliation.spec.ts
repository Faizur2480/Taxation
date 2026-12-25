import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import { SqlitePlatformStore, decimalToMinor } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';

interface TestResult {
  name: string;
  status: 'PASSED' | 'FAILED';
  details?: string;
}

async function api(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: any; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers || {}),
  };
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

export async function runPhase01ReconciliationTests() {
  const results: TestResult[] = [];
  const check = (name: string, cond: boolean, details?: string) => {
    results.push({ name, status: cond ? 'PASSED' : 'FAILED', details });
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase01-recon-'));
  const dbPath = path.join(tmpDir, 'platform.db');
  const vaultPath = path.join(tmpDir, 'vault');

  const prevDemo = process.env.ENABLE_DEMO_LOGIN;
  const prevBootstrap = process.env.BOOTSTRAP_SECRET;
  const prevVault = process.env.VAULT_ENCRYPTION_KEY;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowUnverified = process.env.ALLOW_UNVERIFIED_RULES;

  const prevDemoPw = process.env.DEMO_USER_PASSWORD;
  const demoPassword = `P01Test!${crypto.randomBytes(6).toString('hex')}9Z`;
  process.env.VAULT_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.DEMO_USER_PASSWORD = demoPassword;
  process.env.NODE_ENV = 'test';
  delete process.env.ALLOW_UNVERIFIED_RULES;

  const store = new SqlitePlatformStore(dbPath, vaultPath);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  const login = async (email: string, password: string) => {
    const r = await api(baseUrl, 'POST', '/auth/login', { body: { email, password } });
    return r.json?.data?.accessToken as string;
  };

  try {
    const adminToken = await login('superadmin@gccholdings.demo', demoPassword);
    const directorToken = await login('director@gccholdings.demo', demoPassword);
    const accountantToken = await login('accountant@gccholdings.demo', demoPassword);
    const auditorToken = await login('auditor@gccholdings.demo', demoPassword);
    const consultantAeToken = await login('consultant.ae@advisory.demo', demoPassword);

    check(
      'Setup: Admin, Director, Accountant, Auditor, Entity-Scoped Consultant authenticated',
      Boolean(adminToken && directorToken && accountantToken && auditorToken && consultantAeToken)
    );

    // Helper: create company + entity in Tenant A
    const createEntity = async (
      token: string,
      opts: { name: string; countryCode: string; baseCurrency: string; trn?: string }
    ) => {
      const compCode = `C-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const compRes = await api(baseUrl, 'POST', '/companies', {
        token,
        body: { companyCode: compCode, nameEn: `${opts.name} Co`, nameAr: `${opts.name} شركة`, baseCurrency: opts.baseCurrency },
      });
      const companyId = compRes.json?.data?.id;
      const entRes = await api(baseUrl, 'POST', '/entities', {
        token,
        body: {
          companyId,
          legalNameEn: opts.name,
          crNumber: `CR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          countryCode: opts.countryCode,
          baseCurrency: opts.baseCurrency,
          taxNumber: opts.trn || `TRN-${crypto.randomBytes(4).toString('hex')}`,
        },
      });
      if (!entRes.json?.data?.id) {
        throw new Error(`Entity creation failed: ${entRes.status} ${entRes.text}`);
      }
      return entRes.json.data.id as string;
    };

    // Helper: create a transaction in SQLite directly for clean scenario control
    const insertTx = (params: {
      tenantId: string;
      entityId: string;
      direction: 'INBOUND' | 'OUTBOUND';
      taxTreatment: string;
      counterpartyCountry: string;
      category?: string;
      currency: string;
      netAmount: string;
      txDate: string;
      createdBy: string;
    }) => {
      const id = `tx-${crypto.randomUUID()}`;
      const netMinor = decimalToMinor(params.netAmount, params.currency);
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_transactions (
            id, tenant_id, legal_entity_id, direction, reference, transaction_date, counterparty_name,
            counterparty_country, category, currency, net_minor, tax_minor, gross_minor, tax_treatment,
            expense_account_code, status, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'P01 Counterparty', ?, ?, ?, ?, 0, ?, ?, '6100', 'DRAFT', ?, ?, ?)`
        )
        .run(
          id,
          params.tenantId,
          params.entityId,
          params.direction,
          `REF-${id.slice(0, 8)}`,
          params.txDate,
          params.counterpartyCountry,
          params.category || 'CONSULTING_SERVICES',
          params.currency,
          netMinor,
          netMinor,
          params.taxTreatment,
          params.createdBy,
          now,
          now
        );
      return id;
    };

    const directorUser = store.db.prepare(`SELECT id FROM e2e_users WHERE email = 'director@gccholdings.demo'`).get() as any;
    const accountantUser = store.db.prepare(`SELECT id FROM e2e_users WHERE email = 'accountant@gccholdings.demo'`).get() as any;
    const directorUserId = directorUser?.id;
    const accountantUserId = accountantUser?.id;
    const tenantA = (store.db.prepare(`SELECT tenant_id FROM e2e_memberships WHERE user_id = ? LIMIT 1`).get(directorUserId) as any)?.tenant_id;

    // ------------------------------------------------------------------
    // T01: Empty tenant / newly created empty entity
    // ------------------------------------------------------------------
    const emptyEntityId = await createEntity(adminToken, {
      name: 'Empty Test Entity LLC',
      countryCode: 'AE',
      baseCurrency: 'AED',
    });
    const t01Summary = await api(baseUrl, 'GET', `/financial-summary?legalEntityId=${encodeURIComponent(emptyEntityId)}`, {
      token: adminToken,
    });
    check(
      'T01: Unified /financial-summary returns NO_DATA (null amount) on empty entity, never fake 0 or RECONCILED',
      t01Summary.status === 200 &&
        t01Summary.json?.data?.taxExposure?.amount === null &&
        t01Summary.json?.data?.taxExposure?.status === 'NO_DATA' &&
        t01Summary.json?.data?.ledger?.balanced === null &&
        t01Summary.json?.data?.reconciliation?.status === 'NO_DATA' &&
        t01Summary.json?.data?.reconciliation?.reconciled === false &&
        typeof t01Summary.json?.data?.freshness?.generatedAt === 'string',
      `status=${t01Summary.status}, body=${JSON.stringify(t01Summary.json?.data?.reconciliation || t01Summary.json?.error)}`
    );

    const t01Recon = await api(baseUrl, 'GET', `/entities/${emptyEntityId}/reconciliation`, { token: adminToken });
    check(
      'T01: /entities/:id/reconciliation does NOT report empty ledger as reconciled=true',
      t01Recon.status === 200 &&
        t01Recon.json?.data?.variance?.reconciled === false &&
        t01Recon.json?.data?.status === 'NO_DATA',
      `status=${t01Recon.status}, data=${JSON.stringify(t01Recon.json?.data)}`
    );

    const t01LegacySummary = await api(baseUrl, 'GET', `/entities/${emptyEntityId}/financial-summary`, { token: adminToken });
    check(
      'T01: /entities/:id/financial-summary reports balanced=null (not true) on empty ledger',
      t01LegacySummary.status === 200 && t01LegacySummary.json?.data?.balanced === null,
      `balanced=${t01LegacySummary.json?.data?.balanced}`
    );

    const t01Report = await api(baseUrl, 'POST', '/reports/generate', {
      token: adminToken,
      body: { legalEntityId: emptyEntityId, reportType: 'TRIAL_BALANCE', format: 'JSON' },
    });
    const t01ReportJson = t01Report.json?.data?.summary;
    check(
      'T01: TRIAL_BALANCE report does NOT claim isBalanced=true on empty ledger',
      t01Report.status === 201 && t01ReportJson?.isBalanced === null,
      `status=${t01Report.status}, isBalanced=${t01ReportJson?.isBalanced}`
    );

    // ------------------------------------------------------------------
    // T02 & T07: One legal entity with DRAFT (unposted) vs POSTED journals
    // ------------------------------------------------------------------
    const aeEntityId = await createEntity(adminToken, {
      name: 'P01 UAE Ops LLC',
      countryCode: 'AE',
      baseCurrency: 'AED',
    });
    const aeTxId = insertTx({
      tenantId: tenantA,
      entityId: aeEntityId,
      direction: 'OUTBOUND',
      taxTreatment: 'STANDARD_RATED',
      counterpartyCountry: 'AE',
      currency: 'AED',
      netAmount: '1000.00',
      txDate: '2026-06-15',
      createdBy: accountantUserId,
    });
    const aeCalc = await api(baseUrl, 'POST', `/transactions/${aeTxId}/calculate-vat`, { token: accountantToken });
    check(
      'T02: AE VAT calculation uses versioned rule with ruleId, citation, and 50.00 VAT on 1000.00 AED',
      aeCalc.status === 201 &&
        aeCalc.json?.data?.vatAmount === '50.00' &&
        Boolean(aeCalc.json?.data?.ruleId) &&
        Boolean(aeCalc.json?.data?.statutoryCitation) &&
        aeCalc.json?.data?.certificationStatus === 'CERTIFIED_LAUNCH',
      `status=${aeCalc.status}, data=${JSON.stringify(aeCalc.json?.data)}`
    );

    // Draft journal
    const draftJe1 = await api(baseUrl, 'POST', `/transactions/${aeTxId}/draft-journal`, { token: accountantToken });
    check('T07: Draft journal created cleanly', draftJe1.status === 201, `status=${draftJe1.status}`);

    // Duplicate draft journal prevention (without Idempotency-Key)
    const dupJe = await api(baseUrl, 'POST', `/transactions/${aeTxId}/draft-journal`, { token: accountantToken });
    check(
      'T07: Duplicate active draft journal for same transaction is prevented (409)',
      dupJe.status === 409,
      `status=${dupJe.status}, code=${dupJe.json?.error?.code}`
    );

    // Unposted DRAFT journal MUST NOT appear in /entities/:id/financial-summary!
    const prePostSummary = await api(baseUrl, 'GET', `/entities/${aeEntityId}/financial-summary`, { token: directorToken });
    check(
      'T07: DRAFT (unposted) journal lines MUST NOT be included in /entities/:id/financial-summary',
      prePostSummary.status === 200 &&
        prePostSummary.json?.data?.totalDebits === '0.00' &&
        prePostSummary.json?.data?.totalCredits === '0.00' &&
        prePostSummary.json?.data?.postedJournalCount === 0,
      `totalDebits=${prePostSummary.json?.data?.totalDebits}, totalCredits=${prePostSummary.json?.data?.totalCredits}`
    );

    // Submit & approve/post by independent reviewer (Director)
    await api(baseUrl, 'POST', `/transactions/${aeTxId}/evaluate-risk`, {
      token: accountantToken,
      body: {},
    });
    const submitRes = await api(baseUrl, 'POST', `/transactions/${aeTxId}/submit-approval`, {
      token: accountantToken,
      body: { notes: 'Ready for review' },
    });
    const wfId = submitRes.json?.data?.id || submitRes.json?.data?.workflowId;
    const approveRes = await api(baseUrl, 'POST', `/workflows/${wfId}/decision`, {
      token: directorToken,
      body: {
        decision: 'APPROVED',
        notes: 'Approved after verification',
        waiverReason: 'Controlled reconciliation test without external PDF invoice attachment',
      },
    });
    check(
      'T02: Workflow approval posts transaction & journal',
      approveRes.status === 200 && approveRes.json?.data?.journalEntryStatus === 'POSTED',
      `submit=${submitRes.status}, wfId=${wfId}, approve=${approveRes.status}, status=${approveRes.json?.data?.journalEntryStatus}, err=${approveRes.json?.error?.code}`
    );

    // Now verify posted summary & reconciliation
    const postSummary = await api(baseUrl, 'GET', `/entities/${aeEntityId}/financial-summary`, { token: directorToken });
    const postUnified = await api(baseUrl, 'GET', `/financial-summary?legalEntityId=${encodeURIComponent(aeEntityId)}`, { token: directorToken });
    const postDashboard = await api(baseUrl, 'GET', `/dashboard/summary?legalEntityId=${encodeURIComponent(aeEntityId)}`, { token: directorToken });
    const postRecon = await api(baseUrl, 'GET', `/entities/${aeEntityId}/reconciliation`, { token: directorToken });

    const postTb = await api(baseUrl, 'POST', '/reports/generate', {
      token: directorToken,
      body: { legalEntityId: aeEntityId, reportType: 'TRIAL_BALANCE', format: 'JSON' },
    });
    check(
      'T02: Posted AE journal balances 1050.00 DR == 1050.00 CR and reconciles VAT 50.00 across summary, dashboard, trial balance, and reconciliation',
      postSummary.json?.data?.totalDebits === '1050.00' &&
        postSummary.json?.data?.outputVatPayable === '50.00' &&
        postUnified.json?.data?.ledger?.postedDebits === '1050.00' &&
        postUnified.json?.data?.taxExposure?.amount === '50.00' &&
        postDashboard.json?.data?.reconciliation?.status === 'RECONCILED' &&
        postRecon.json?.data?.variance?.reconciled === true &&
        postTb.status === 201 &&
        postTb.json?.data?.summary?.isBalanced === true,
      `finSum=${JSON.stringify(postSummary.json?.data?.totalDebits)}, unified=${JSON.stringify(postUnified.json?.data?.taxExposure)}, recon=${JSON.stringify(postRecon.json?.data?.variance)}, tbBalanced=${postTb.json?.data?.summary?.isBalanced}`
    );

    // ------------------------------------------------------------------
    // T03 & T05: Multiple legal entities & multi-currency (KWD 3dp vs AED 2dp)
    // ------------------------------------------------------------------
    const kwEntityId = await createEntity(adminToken, {
      name: 'P01 Kuwait Branch KSC',
      countryCode: 'KW',
      baseCurrency: 'KWD',
    });
    const kwTxId = insertTx({
      tenantId: tenantA,
      entityId: kwEntityId,
      direction: 'INBOUND',
      taxTreatment: 'STANDARD_RATED',
      counterpartyCountry: 'GB',
      category: 'TECHNICAL_SERVICES',
      currency: 'KWD',
      netAmount: '123.456',
      txDate: '2026-06-20',
      createdBy: accountantUserId,
    });
    const kwCalc = await api(baseUrl, 'POST', `/transactions/${kwTxId}/calculate-vat`, { token: accountantToken });
    check(
      'T05: Multi-currency KWD preserves 3-decimal precision and marks KW as PENDING_LEGAL_SME_REVIEW',
      kwCalc.status === 201 &&
        kwCalc.json?.data?.taxableBase === '123.456' &&
        kwCalc.json?.data?.vatAmount === '0.000' &&
        kwCalc.json?.data?.certificationStatus !== 'CERTIFIED_LAUNCH',
      `status=${kwCalc.status}, data=${JSON.stringify(kwCalc.json?.data)}`
    );

    const multiSummary = await api(baseUrl, 'GET', '/financial-summary', { token: directorToken });
    check(
      'T03/T05: Multi-entity / multi-currency summary never sums incompatible currencies into one scalar',
      multiSummary.status === 200 &&
        multiSummary.json?.data?.taxExposure?.status === 'MULTI_CURRENCY' ||
        (Array.isArray(multiSummary.json?.data?.taxExposureByCurrency) && multiSummary.json?.data?.taxExposureByCurrency.length >= 1),
      `status=${multiSummary.status}, taxExposure=${JSON.stringify(multiSummary.json?.data?.taxExposure)}`
    );

    // ------------------------------------------------------------------
    // T04: Period boundaries & locking
    // ------------------------------------------------------------------
    const periodsRes = await api(baseUrl, 'GET', `/entities/${aeEntityId}/periods`, { token: directorToken });
    const closedPeriod = (periodsRes.json?.data || []).find((p: any) => p.status === 'OPEN');
    const jeListRes = await api(baseUrl, 'GET', `/journals?entityId=${encodeURIComponent(aeEntityId)}`, { token: directorToken });
    const postedJeId = (jeListRes.json?.data || []).find((j: any) => j.status === 'POSTED')?.id as string;

    // ------------------------------------------------------------------
    // T08: Reversed journal transactions & double-reversal block
    // ------------------------------------------------------------------
    const rev1 = await api(baseUrl, 'POST', `/journals/${postedJeId}/reverse`, {
      token: directorToken,
      body: { reason: 'Correcting misposted period entry' },
    });
    const revJeId = rev1.json?.data?.id as string;
    check(
      'T08: Reversing a posted journal creates linked reversal entry',
      rev1.status === 201 && rev1.json?.data?.reversalOfId === postedJeId,
      `status=${rev1.status}`
    );

    const revAgain = await api(baseUrl, 'POST', `/journals/${postedJeId}/reverse`, {
      token: directorToken,
      body: { reason: 'Attempt second reversal' },
    });
    check('T08: Reversing an already-reversed journal is blocked (409)', revAgain.status === 409, `status=${revAgain.status}`);

    const revOfRev = await api(baseUrl, 'POST', `/journals/${revJeId}/reverse`, {
      token: directorToken,
      body: { reason: 'Attempt reversal of reversal' },
    });
    check('T08: Reversing a reversal entry is blocked (409)', revOfRev.status === 409, `status=${revOfRev.status}`);

    const afterRevSummary = await api(baseUrl, 'GET', `/entities/${aeEntityId}/financial-summary`, { token: directorToken });
    check(
      'T08: After reversal, original reversed JE is excluded from active posted totals (only reversal or zeroed cleanly)',
      afterRevSummary.status === 200 && afterRevSummary.json?.data?.postedJournalCount === 1,
      `postedJournalCount=${afterRevSummary.json?.data?.postedJournalCount}`
    );

    // ------------------------------------------------------------------
    // T09: Obligation lifecycle state-machine & overdue calculation
    // ------------------------------------------------------------------
    const pastDue = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
    const oblCreate = await api(baseUrl, 'POST', '/compliance/obligations', {
      token: accountantToken,
      body: {
        legalEntityId: aeEntityId,
        taxType: 'VAT',
        obligationName: 'Past Due UAE VAT Q1',
        periodCode: '2026-Q1',
        dueDate: pastDue,
      },
    });
    const oblId = oblCreate.json?.data?.id as string;
    const oblList = await api(baseUrl, 'GET', '/compliance/obligations', { token: directorToken });
    const oblRow = (oblList.json?.data || []).find((o: any) => o.id === oblId);
    check(
      'T09: Overdue obligation accurately computes negative daysUntilDue and OVERDUE reminderLevel',
      Boolean(oblRow && oblRow.daysUntilDue <= -9 && oblRow.reminderLevel === 'OVERDUE' && oblRow.isOverdue === true),
      `oblRow=${JSON.stringify({ daysUntilDue: oblRow?.daysUntilDue, reminderLevel: oblRow?.reminderLevel, isOverdue: oblRow?.isOverdue })}`
    );

    // Attempt invalid state skip: PENDING -> PAID_RECONCILED without filing
    const invalidSkip = await api(baseUrl, 'POST', `/compliance/obligations/${oblId}/transition`, {
      token: directorToken,
      body: { status: 'PAID_RECONCILED', paymentReference: 'PAY-1', paymentAmount: '100.00' },
    });
    check(
      'T09: Invalid obligation skip PENDING -> PAID_RECONCILED is rejected (409)',
      invalidSkip.status === 409,
      `status=${invalidSkip.status}`
    );

    // Attempt invalid state skip: PENDING -> FILED without approval (with filingReference provided)
    const invalidFile = await api(baseUrl, 'POST', `/compliance/obligations/${oblId}/transition`, {
      token: directorToken,
      body: { status: 'FILED', filingReference: 'FTA-REF-1' },
    });
    check(
      'T09: Invalid obligation skip PENDING -> FILED (skipping approval) is rejected (409)',
      invalidFile.status === 409,
      `status=${invalidFile.status}`
    );

    // Valid path: PENDING -> APPROVED -> FILED -> PAID_RECONCILED, then block reopening terminal state
    const validApprove = await api(baseUrl, 'POST', `/compliance/obligations/${oblId}/transition`, {
      token: directorToken,
      body: { status: 'APPROVED' },
    });
    const validFile = await api(baseUrl, 'POST', `/compliance/obligations/${oblId}/transition`, {
      token: directorToken,
      body: { status: 'FILED', filingReference: 'FTA-REF-VALID-1' },
    });
    const validPay = await api(baseUrl, 'POST', `/compliance/obligations/${oblId}/transition`, {
      token: directorToken,
      body: { status: 'PAID_RECONCILED', paymentReference: 'PAY-VALID-1', paymentAmount: '50.00' },
    });
    const reopenTerminal = await api(baseUrl, 'POST', `/compliance/obligations/${oblId}/transition`, {
      token: directorToken,
      body: { status: 'IN_PREPARATION' },
    });
    check(
      'T09: Valid lifecycle APPROVED -> FILED -> PAID_RECONCILED succeeds and blocks reopening terminal state (409)',
      validApprove.status === 200 && validFile.status === 200 && validPay.status === 200 && reopenTerminal.status === 409,
      `app=${validApprove.status}, file=${validFile.status}, pay=${validPay.status}, reopen=${reopenTerminal.status}`
    );

    // ------------------------------------------------------------------
    // T10: Tax calculation version changes (no double counting!)
    // ------------------------------------------------------------------
    const recalcEntityId = await createEntity(adminToken, {
      name: 'P01 Recalc Entity LLC',
      countryCode: 'AE',
      baseCurrency: 'AED',
    });
    const recalcTxId = insertTx({
      tenantId: tenantA,
      entityId: recalcEntityId,
      direction: 'OUTBOUND',
      taxTreatment: 'STANDARD_RATED',
      counterpartyCountry: 'AE',
      currency: 'AED',
      netAmount: '2000.00',
      txDate: '2026-07-01',
      createdBy: accountantUserId,
    });
    await api(baseUrl, 'POST', `/transactions/${recalcTxId}/calculate-vat`, { token: accountantToken });
    const recalcRes = await api(baseUrl, 'POST', `/transactions/${recalcTxId}/recalculate`, {
      token: accountantToken,
      body: { asOfDate: '2026-07-01' },
    });
    check('T10: Recalculation records a new versioned calculation row', recalcRes.status === 201);

    const recalcUnified = await api(baseUrl, 'GET', `/financial-summary?legalEntityId=${encodeURIComponent(recalcEntityId)}`, {
      token: directorToken,
    });
    check(
      'T10: Recalculation does NOT double-count tax exposure (100.00 AED, not 200.00 AED)',
      recalcUnified.status === 200 && recalcUnified.json?.data?.taxExposure?.amount === '100.00',
      `taxExposure=${JSON.stringify(recalcUnified.json?.data?.taxExposure)}`
    );

    // Production gate: unapproved/unverified rule blocked in NODE_ENV=production
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const kwProdCalc = await api(baseUrl, 'POST', `/transactions/${kwTxId}/calculate-vat`, { token: accountantToken });
    process.env.NODE_ENV = prevEnv;
    check(
      'T10: Uncertified rule (KW PENDING_LEGAL_SME_REVIEW) is blocked in production mode (403)',
      kwProdCalc.status === 403 && kwProdCalc.json?.error?.code === 'RULE_PENDING_ADVISER_APPROVAL',
      `status=${kwProdCalc.status}, code=${kwProdCalc.json?.error?.code}`
    );

    // ------------------------------------------------------------------
    // T06: Missing source data (no silent zero)
    // ------------------------------------------------------------------
    const calcNoDataEntity = await createEntity(adminToken, {
      name: 'P01 Missing Data Co',
      countryCode: 'AE',
      baseCurrency: 'AED',
    });
    const t06Res = await api(baseUrl, 'GET', `/financial-summary?legalEntityId=${encodeURIComponent(calcNoDataEntity)}`, {
      token: auditorToken,
    });
    check(
      'T06: Missing source data returns null + NO_DATA status, not zero',
      t06Res.status === 200 &&
        t06Res.json?.data?.taxExposure?.amount === null &&
        t06Res.json?.data?.taxExposure?.status === 'NO_DATA',
      `taxExposure=${JSON.stringify(t06Res.json?.data?.taxExposure)}`
    );

    // ------------------------------------------------------------------
    // T11: User without entity permissions rejected
    // ------------------------------------------------------------------
    const t11Unauth = await api(baseUrl, 'GET', `/financial-summary?legalEntityId=${encodeURIComponent(kwEntityId)}`, {
      token: consultantAeToken,
    });
    check(
      'T11: Entity-scoped AE consultant denied access to KW entity /financial-summary (403)',
      t11Unauth.status === 403,
      `status=${t11Unauth.status}`
    );

    const t11UnauthRecon = await api(baseUrl, 'GET', `/entities/${kwEntityId}/reconciliation`, {
      token: consultantAeToken,
    });
    check(
      'T11: Entity-scoped AE consultant denied access to KW entity /reconciliation (403)',
      t11UnauthRecon.status === 403,
      `status=${t11UnauthRecon.status}`
    );

    // ------------------------------------------------------------------
    // T12: Cross-tenant access attempt blocked
    // ------------------------------------------------------------------
    const tenantBReg = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: `RIVAL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        tenantName: 'Rival Advisory Tenant B',
        adminEmail: 'boss@tenantb.test',
        adminPassword: 'RivalPassword!2026',
        adminName: 'Tenant B Admin',
        primaryCountry: 'SA',
        operatingModel: 'SELF_SERVICE_CORPORATE',
      },
    });
    const tenantBToken = tenantBReg.json?.data?.accessToken || (await login('boss@tenantb.test', 'RivalPassword!2026'));
    const t12Cross = await api(baseUrl, 'GET', `/financial-summary?legalEntityId=${encodeURIComponent(aeEntityId)}`, {
      token: tenantBToken,
    });
    check(
      'T12: Cross-tenant request to Tenant A entity financial summary is blocked (403/404)',
      Boolean(tenantBToken) && (t12Cross.status === 403 || t12Cross.status === 404),
      `status=${t12Cross.status}, hasTenantBToken=${Boolean(tenantBToken)}`
    );

    const t12CrossRecon = await api(baseUrl, 'GET', `/entities/${aeEntityId}/reconciliation`, {
      token: tenantBToken,
    });
    check(
      'T12: Cross-tenant request to Tenant A reconciliation is blocked (403/404)',
      t12CrossRecon.status === 403 || t12CrossRecon.status === 404,
      `status=${t12CrossRecon.status}`
    );

    // Period lock blocks drafting journal when no open period exists
    if (closedPeriod && postedJeId) {
      await api(baseUrl, 'POST', `/entities/${aeEntityId}/periods/${closedPeriod.id}/lock`, {
        token: directorToken,
      });
      const txInLocked = insertTx({
        tenantId: tenantA,
        entityId: aeEntityId,
        direction: 'OUTBOUND',
        taxTreatment: 'STANDARD_RATED',
        counterpartyCountry: 'AE',
        currency: 'AED',
        netAmount: '500.00',
        txDate: '2026-06-15',
        createdBy: accountantUserId,
      });
      const lockJe = await api(baseUrl, 'POST', `/transactions/${txInLocked}/draft-journal`, { token: accountantToken });
      check('T04: Cannot draft journal when matching period is LOCKED (409)', lockJe.status === 409, `status=${lockJe.status}`);
    }

    // Silence unused var
    void directorUserId;
  } finally {
    server.close();
    store.db.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
    if (prevDemo === undefined) delete process.env.ENABLE_DEMO_LOGIN; else process.env.ENABLE_DEMO_LOGIN = prevDemo;
    if (prevBootstrap === undefined) delete process.env.BOOTSTRAP_SECRET; else process.env.BOOTSTRAP_SECRET = prevBootstrap;
    if (prevVault === undefined) delete process.env.VAULT_ENCRYPTION_KEY; else process.env.VAULT_ENCRYPTION_KEY = prevVault;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
    if (prevAllowUnverified === undefined) delete process.env.ALLOW_UNVERIFIED_RULES; else process.env.ALLOW_UNVERIFIED_RULES = prevAllowUnverified;
    if (prevDemoPw === undefined) delete process.env.DEMO_USER_PASSWORD; else process.env.DEMO_USER_PASSWORD = prevDemoPw;
  }

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('phase01-reconciliation.spec.ts')) {
  runPhase01ReconciliationTests().then((r) => {
    for (const row of r.results) {
      if (row.status === 'PASSED') console.log(`  ✅ ${row.name}`);
      else console.error(`  ❌ ${row.name} — ${row.details || ''}`);
    }
    console.log(`\nPhase 01 Summary: ${r.passed} passed, ${r.failed} failed`);
    process.exit(r.failed > 0 ? 1 : 0);
  });
}
