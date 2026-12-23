import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import {
  SqlitePlatformStore,
  SEEDED_ENTITY_AE,
  SEEDED_TENANT_A,
  SEEDED_TENANT_B,
  generateTotpCode,
  sha256Hex,
  validatePasswordPolicy,
} from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';

interface Result {
  name: string;
  passed: boolean;
  detail: string;
}

const results: Result[] = [];
function assertCheck(name: string, cond: boolean, detail: string) {
  results.push({ name, passed: cond, detail });
  if (cond) {
    console.log(`PASS ${name} — ${detail}`);
  } else {
    console.error(`FAIL ${name} — ${detail}`);
  }
}

async function run() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-modules-test-'));
  const dbPath = path.join(tmpDir, 'modules.db');
  const vaultDir = path.join(tmpDir, 'vault');
  const bootstrapSecret = crypto.randomBytes(24).toString('base64url');
  const vaultKey = crypto.randomBytes(32).toString('hex');

  process.env.BOOTSTRAP_SECRET = bootstrapSecret;
  process.env.VAULT_ENCRYPTION_KEY = vaultKey;
  process.env.NODE_ENV = 'test';

  const store = new SqlitePlatformStore(dbPath, vaultDir);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = app.listen(0);
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  const req = async (
    p: string,
    method: string,
    body?: any,
    token?: string,
    headers?: Record<string, string>
  ) => {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers || {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, headers: res.headers, json };
  };

  try {
    // Migration verification
    const mig = store.db
      .prepare(`SELECT version FROM schema_migrations WHERE version = '005_enterprise_operations_modules'`)
      .get() as any;
    assertCheck('0. Migration 005 applied', Boolean(mig?.version), `version=${mig?.version}`);

    // Password policy unit checks
    assertCheck(
      '1a. Password policy rejects weak passwords & accepts strong',
      !validatePasswordPolicy('short').valid &&
        !validatePasswordPolicy('alllowercase123!').valid &&
        validatePasswordPolicy('StrongPass!2026').valid,
      'policy checks passed'
    );

    // Bootstrap with sharedTestMode (explicit non-prod test harness)
    const initPw = `Init_${crypto.randomBytes(6).toString('hex')}!A1`;
    store.claimBootstrapPassword(initPw, { sharedTestMode: true });

    const adminLogin = await req('/auth/login', 'POST', { email: 'superadmin@gccholdings.demo', password: initPw });
    const dirLogin = await req('/auth/login', 'POST', { email: 'director@gccholdings.demo', password: initPw });
    const acctLogin = await req('/auth/login', 'POST', { email: 'accountant@gccholdings.demo', password: initPw });
    const tenantBLogin = await req('/auth/login', 'POST', { email: 'admin@competitor.demo', password: initPw });

    const adminTok = adminLogin.json?.data?.accessToken as string;
    const dirTok = dirLogin.json?.data?.accessToken as string;
    const acctTok = acctLogin.json?.data?.accessToken as string;
    const tenantBTok = tenantBLogin.json?.data?.accessToken as string;
    assertCheck(
      '1b. RS256 login succeeds for test personas',
      Boolean(adminTok && dirTok && acctTok && tenantBTok),
      `statuses=${adminLogin.status}/${dirLogin.status}/${acctLogin.status}/${tenantBLogin.status}`
    );

    // Encrypted MFA secret at rest + live login
    const mfaEnroll = await req('/auth/mfa/enroll', 'POST', {}, adminTok);
    const mfaRow = store.db.prepare(`SELECT mfa_secret FROM e2e_users WHERE id = 'u-superadmin'`).get() as any;
    const mfaCode = generateTotpCode(mfaEnroll.json?.data?.secret);
    const mfaLogin = await req('/auth/login', 'POST', {
      email: 'superadmin@gccholdings.demo',
      password: initPw,
      mfaCode,
    });
    assertCheck(
      '1c. MFA secret encrypted at rest (AES-256-GCM enc:v1) & TOTP login works',
      mfaEnroll.status === 200 &&
        String(mfaRow?.mfa_secret || '').startsWith('enc:v1:') &&
        mfaLogin.status === 200 &&
        Boolean(mfaLogin.json?.data?.accessToken),
      `encrypted=${String(mfaRow?.mfa_secret || '').startsWith('enc:v1:')}, login=${mfaLogin.status}`
    );
    const adminTok2 = mfaLogin.json?.data?.accessToken as string;

    // Session list & revoke targeted session
    const sessList = await req('/auth/sessions', 'GET', undefined, adminTok2);
    const oldSess = (sessList.json?.data?.sessions || []).find((s: any) => !s.isCurrent && !s.isRevoked);
    const revSess = oldSess ? await req(`/auth/sessions/${oldSess.id}`, 'DELETE', undefined, adminTok2) : { status: 404 };
    const oldMe = await req('/auth/me', 'GET', undefined, adminTok);
    assertCheck(
      '1d. Session listing & targeted revocation invalidates old session only',
      sessList.status === 200 && revSess.status === 200 && oldMe.status === 401,
      `list=${sessList.status}, rev=${revSess.status}, oldMe=${oldMe.status}`
    );

    // Password reset request (anti-enumeration) & confirm (single-use hashed token)
    const rstKnown = await req('/auth/password-reset/request', 'POST', { email: 'accountant@gccholdings.demo' });
    const rstUnknown = await req('/auth/password-reset/request', 'POST', { email: 'nobody@unknown.example' });
    assertCheck(
      '1e. Password reset request is non-enumerating (identical 202 response)',
      rstKnown.status === 202 && rstUnknown.status === 202 && rstKnown.json?.data?.message === rstUnknown.json?.data?.message,
      `known=${rstKnown.status}, unknown=${rstUnknown.status}`
    );

    const rawReset = crypto.randomBytes(24).toString('base64url');
    store.db
      .prepare(
        `INSERT INTO e2e_password_reset_tokens (id, user_id, tenant_id, token_hash, expires_at, created_at)
         VALUES (?, 'u-accountant', ?, ?, ?, ?)`
      )
      .run(
        `pwr-${crypto.randomUUID()}`,
        SEEDED_TENANT_A,
        sha256Hex(rawReset),
        new Date(Date.now() + 600_000).toISOString(),
        new Date().toISOString()
      );
    const weakConfirm = await req('/auth/password-reset/confirm', 'POST', { token: rawReset, newPassword: 'weak' });
    const newAcctPw = `AcctNew_${crypto.randomBytes(5).toString('hex')}!Z9`;
    const okConfirm = await req('/auth/password-reset/confirm', 'POST', { token: rawReset, newPassword: newAcctPw });
    const replayConfirm = await req('/auth/password-reset/confirm', 'POST', { token: rawReset, newPassword: newAcctPw });
    const oldAcctMe = await req('/auth/me', 'GET', undefined, acctTok);
    const newAcctLogin = await req('/auth/login', 'POST', { email: 'accountant@gccholdings.demo', password: newAcctPw });
    assertCheck(
      '1f. Password reset enforces policy, revokes sessions & prevents token reuse',
      weakConfirm.status === 400 && okConfirm.status === 200 && replayConfirm.status === 400 && oldAcctMe.status === 401 && newAcctLogin.status === 200,
      `weak=${weakConfirm.status}, ok=${okConfirm.status}, replay=${replayConfirm.status}, oldMe=${oldAcctMe.status}, relogin=${newAcctLogin.status}`
    );
    const acctTok2 = newAcctLogin.json?.data?.accessToken as string;

    // Module 10: Client Operations + Tenant Isolation
    const createClient = await req(
      '/clients',
      'POST',
      {
        clientCode: 'CLI-GCC-01',
        legalNameEn: 'Emirates Industrial Group LLC',
        countryCode: 'AE',
        taxRegistrationNumber: '100234567890003',
        riskTier: 'HIGH',
        serviceScope: ['VAT_FILING', 'CIT_ADVISORY'],
      },
      adminTok2
    );
    const dupClient = await req(
      '/clients',
      'POST',
      { clientCode: 'CLI-GCC-01', legalNameEn: 'Duplicate LLC', countryCode: 'AE' },
      adminTok2
    );
    const clientId = createClient.json?.data?.id as string;
    const lcRes = await req(`/clients/${clientId}/lifecycle`, 'POST', { lifecycleStage: 'ACTIVE' }, adminTok2);
    const caseRes = await req(
      `/clients/${clientId}/cases`,
      'POST',
      { title: 'Q4 VAT Pre-Filing Reconciliation', category: 'VAT_FILING', jurisdiction: 'AE', priority: 'HIGH' },
      adminTok2
    );
    const caseId = caseRes.json?.data?.id as string;
    const caseTrans = await req(`/client-cases/${caseId}/transition`, 'POST', { status: 'RESOLVED', resolutionNote: 'Reconciled against GL.' }, adminTok2);
    const crossClient = await req(`/clients/${clientId}/cases`, 'GET', undefined, tenantBTok);
    const crossCaseTrans = await req(`/client-cases/${caseId}/transition`, 'POST', { status: 'CLOSED' }, tenantBTok);
    const opsSummary = await req('/clients/operations/summary', 'GET', undefined, adminTok2);
    assertCheck(
      '2. Client Ops onboarding, duplicate 409, lifecycle, cases, summary & cross-tenant isolation (404)',
      createClient.status === 201 &&
        dupClient.status === 409 &&
        lcRes.status === 200 &&
        caseRes.status === 201 &&
        caseTrans.status === 200 &&
        crossClient.status === 404 &&
        crossCaseTrans.status === 404 &&
        opsSummary.json?.data?.highRiskClients === 1,
      `create=${createClient.status}, dup=${dupClient.status}, crossClient=${crossClient.status}, crossCase=${crossCaseTrans.status}`
    );

    // Module 12: Regulatory Intelligence (provenance, SoD, no auto-rule activation, notification on publish)
    const regIngest = await req(
      '/regulatory/sources',
      'POST',
      {
        sourceCode: 'REG-TEST-AE-2026',
        authorityName: 'Federal Tax Authority',
        country: 'AE',
        taxArea: 'VAT',
        decreeOrLawNumber: 'FTA Public Clarification TEST-2026',
        gazetteUrl: 'https://tax.gov.ae/en/taxes/vat.aspx',
        publicationDate: '2026-01-10',
        effectiveDate: '2026-02-01',
        version: '1.0.0',
        summaryEn: 'Synthetic clarification test entry requiring human validation.',
      },
      adminTok2
    );
    const regId = regIngest.json?.data?.id as string;
    const regAssess = await req(`/regulatory/sources/${regId}/assess`, 'POST', {}, dirTok);
    const selfApprove = await req(`/regulatory/sources/${regId}/transition`, 'POST', { targetStatus: 'APPROVED' }, adminTok2);
    const prematurePub = await req(`/regulatory/sources/${regId}/transition`, 'POST', { targetStatus: 'PUBLISHED' }, dirTok);
    const dirReview = await req(`/regulatory/sources/${regId}/transition`, 'POST', { targetStatus: 'REVIEWED' }, dirTok);
    const dirApprove = await req(`/regulatory/sources/${regId}/transition`, 'POST', { targetStatus: 'APPROVED' }, dirTok);
    const dirPublish = await req(`/regulatory/sources/${regId}/transition`, 'POST', { targetStatus: 'PUBLISHED' }, dirTok);
    assertCheck(
      '3. Regulatory Intelligence enforces unverified ingress, SoD (403), approval gate (409) & publish notification',
      regIngest.status === 201 &&
        regIngest.json?.data?.autoActivatedStatutoryRule === false &&
        regAssess.status === 201 &&
        selfApprove.status === 403 &&
        prematurePub.status === 409 &&
        dirReview.status === 200 &&
        dirApprove.status === 200 &&
        dirPublish.status === 200 &&
        dirPublish.json?.data?.autoActivatedStatutoryRule === false,
      `ingest=${regIngest.status}, selfApp=${selfApprove.status}, prematurePub=${prematurePub.status}, pub=${dirPublish.status}`
    );

    // Module 15: Notifications (Idempotency-Key deduplication, preferences, read, retry, cross-tenant block)
    const idemKey = `ntf-idem-${Date.now()}`;
    const ntf1 = await req(
      '/notifications/dispatch',
      'POST',
      {
        recipientUserId: 'ALL_TENANT',
        category: 'TAX_DEADLINE',
        urgency: 'HIGH',
        titleEn: 'VAT Return Due Soon',
        messageEn: 'Submit UAE Q4 VAT return.',
        channels: ['IN_APP'],
      },
      adminTok2,
      { 'Idempotency-Key': idemKey }
    );
    const ntf2 = await req(
      '/notifications/dispatch',
      'POST',
      {
        recipientUserId: 'ALL_TENANT',
        category: 'TAX_DEADLINE',
        urgency: 'HIGH',
        titleEn: 'VAT Return Due Soon',
        messageEn: 'Submit UAE Q4 VAT return.',
        channels: ['IN_APP'],
      },
      adminTok2,
      { 'Idempotency-Key': idemKey }
    );
    const ntfId = ntf1.json?.data?.id as string;
    const prefPut = await req(
      '/notifications/preferences',
      'PUT',
      { channels: { IN_APP: true, EMAIL: true }, categorySubscriptions: { TAX_DEADLINE: true }, quietHours: { enabled: true, startHourUTC: 21, endHourUTC: 5, allowCriticalBypass: true } },
      adminTok2
    );
    const ntfRead = await req(`/notifications/${ntfId}/read`, 'POST', {}, adminTok2);
    const ntfRetry = await req(`/notifications/${ntfId}/retry`, 'POST', {}, adminTok2);
    const crossNtfRead = await req(`/notifications/${ntfId}/read`, 'POST', {}, tenantBTok);
    const crossNtfRetry = await req(`/notifications/${ntfId}/retry`, 'POST', {}, tenantBTok);
    const ntfMetrics = await req('/notifications/metrics', 'GET', undefined, adminTok2);
    assertCheck(
      '4. Notifications idempotency replay, prefs, read, retry, metrics & cross-tenant isolation (404)',
      ntf1.status === 201 &&
        ntf2.status === 200 &&
        ntf2.json?.data?.deduplicated === true &&
        ntf2.headers.get('x-idempotent-replay') === 'true' &&
        prefPut.status === 200 &&
        ntfRead.status === 200 &&
        ntfRetry.status === 200 &&
        crossNtfRead.status === 404 &&
        crossNtfRetry.status === 404 &&
        ntfMetrics.status === 200 &&
        ntfMetrics.json?.data?.scope === 'SELF',
      `ntf1=${ntf1.status}, ntf2=${ntf2.status}(dedup=${ntf2.json?.data?.deduplicated}), crossRead=${crossNtfRead.status}, scope=${ntfMetrics.json?.data?.scope}`
    );

    // RG1-004: Notification metrics authorization (positive & negative baseline-delta tests)
    const acctBeforeRes = await req('/notifications/metrics', 'GET', undefined, acctTok2);
    const adminSelfBeforeRes = await req('/notifications/metrics', 'GET', undefined, adminTok2);
    const adminTenantBeforeRes = await req('/notifications/metrics?scope=tenant', 'GET', undefined, adminTok2);
    const auditDenialsBefore = Number(
      (
        store.db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM e2e_audit_logs
             WHERE tenant_id = ? AND action = 'AUTHZ_DENIED' AND record_type = 'NOTIFICATION_METRICS'`
          )
          .get(SEEDED_TENANT_A) as { cnt: number }
      ).cnt
    );

    const privateAlertRes = await req(
      '/notifications/dispatch',
      'POST',
      {
        recipientUserId: 'u-superadmin',
        category: 'HIGH_RISK_TRANSACTION',
        urgency: 'CRITICAL',
        titleEn: 'Private Admin-Only Alert',
        messageEn: 'Must not leak into ordinary user metrics.',
        channels: ['IN_APP'],
      },
      adminTok2
    );
    const acctSelfMetrics = await req('/notifications/metrics', 'GET', undefined, acctTok2);
    const acctTenantDenied = await req('/notifications/metrics?scope=tenant', 'GET', undefined, acctTok2);
    const dirTenantDenied = await req('/notifications/metrics?scope=tenant', 'GET', undefined, dirTok);
    const invalidScope = await req('/notifications/metrics?scope=global', 'GET', undefined, adminTok2);
    const adminSelfMetrics = await req('/notifications/metrics', 'GET', undefined, adminTok2);
    const adminTenantMetrics = await req('/notifications/metrics?scope=tenant', 'GET', undefined, adminTok2);
    const tenantBAdminTenantMetrics = await req('/notifications/metrics?scope=tenant', 'GET', undefined, tenantBTok);
    const auditDenialsAfter = Number(
      (
        store.db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM e2e_audit_logs
             WHERE tenant_id = ? AND action = 'AUTHZ_DENIED' AND record_type = 'NOTIFICATION_METRICS'`
          )
          .get(SEEDED_TENANT_A) as { cnt: number }
      ).cnt
    );

    const acctBefore = Number(acctBeforeRes.json?.data?.unreadCount ?? -1);
    const adminSelfBefore = Number(adminSelfBeforeRes.json?.data?.unreadCount ?? -1);
    const adminTenantBefore = Number(adminTenantBeforeRes.json?.data?.unreadCount ?? -1);
    const acctUnread = Number(acctSelfMetrics.json?.data?.unreadCount ?? -1);
    const adminSelfUnread = Number(adminSelfMetrics.json?.data?.unreadCount ?? -1);
    const adminTenantUnread = Number(adminTenantMetrics.json?.data?.unreadCount ?? -1);
    const tenantBUnread = Number(tenantBAdminTenantMetrics.json?.data?.unreadCount ?? -1);

    assertCheck(
      '4b. RG1-004: Notification metrics enforce SELF scope, admin-only TENANT scope (403 + audit), invalid scope (400) & tenant isolation',
      privateAlertRes.status === 201 &&
        acctSelfMetrics.status === 200 &&
        acctSelfMetrics.json?.data?.scope === 'SELF' &&
        acctUnread === acctBefore &&
        adminSelfMetrics.status === 200 &&
        adminSelfMetrics.json?.data?.scope === 'SELF' &&
        adminSelfUnread === adminSelfBefore + 1 &&
        acctTenantDenied.status === 403 &&
        dirTenantDenied.status === 403 &&
        invalidScope.status === 400 &&
        adminTenantMetrics.status === 200 &&
        adminTenantMetrics.json?.data?.scope === 'TENANT' &&
        adminTenantUnread === adminTenantBefore + 1 &&
        tenantBAdminTenantMetrics.status === 200 &&
        tenantBUnread === 0 &&
        auditDenialsAfter === auditDenialsBefore + 2,
      `acct=${acctBefore}->${acctUnread}, adminSelf=${adminSelfBefore}->${adminSelfUnread}, adminTenant=${adminTenantBefore}->${adminTenantUnread}, acctTenant=${acctTenantDenied.status}, dirTenant=${dirTenantDenied.status}, badScope=${invalidScope.status}, tenantB=${tenantBUnread}, authzAuditDelta=${auditDenialsAfter - auditDenialsBefore}`
    );

    // Module 9: Financial Summary + Cross-Tenant Block
    const finSum = await req(`/entities/${SEEDED_ENTITY_AE}/financial-summary`, 'GET', undefined, dirTok);
    const crossFinSum = await req(`/entities/${SEEDED_ENTITY_AE}/financial-summary`, 'GET', undefined, tenantBTok);
    assertCheck(
      '5. Financial AP/AR/VAT summary balanced & cross-tenant blocked (404)',
      finSum.status === 200 && finSum.json?.data?.balanced === true && crossFinSum.status === 404,
      `status=${finSum.status}, balanced=${finSum.json?.data?.balanced}, cross=${crossFinSum.status}`
    );

    // Module 7: AI Logs RBAC
    const aiLogsAdmin = await req('/ai/logs', 'GET', undefined, adminTok2);
    const aiLogsAcct = await req('/ai/logs', 'GET', undefined, acctTok2);
    assertCheck(
      '6. AI usage logs require audit.read permission (403 for ACCOUNTANT)',
      aiLogsAdmin.status === 200 && aiLogsAcct.status === 403,
      `admin=${aiLogsAdmin.status}, accountant=${aiLogsAcct.status}`
    );

    // Module 8: Workflow assignment, escalation & history (with cross-tenant isolation)
    const txId = `tx-wf-${crypto.randomUUID()}`;
    const wfId = `wf-test-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    store.db
      .prepare(
        `INSERT INTO e2e_transactions (
          id, tenant_id, legal_entity_id, reference, transaction_date, direction,
          counterparty_name, counterparty_country, category, tax_treatment, expense_account_code,
          currency, net_minor, tax_minor, gross_minor, status, risk_level, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, 'TX-WF-TEST-01', '2026-12-01', 'AP', 'Synthetic Vendor LLC', 'AE', 'CONSULTING', 'STANDARD_VAT', '6100', 'AED', 100000, 5000, 105000, 'DRAFT', 'LOW', 'u-accountant', ?, ?)`
      )
      .run(txId, SEEDED_TENANT_A, SEEDED_ENTITY_AE, now, now);
    store.db
      .prepare(
        `INSERT INTO e2e_workflows (id, tenant_id, legal_entity_id, transaction_id, submitted_by, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'u-accountant', 'PENDING_APPROVAL', ?, ?)`
      )
      .run(wfId, SEEDED_TENANT_A, SEEDED_ENTITY_AE, txId, now, now);
    const wfAssign = await req(`/workflows/${wfId}/assign`, 'POST', { assignedToUserId: 'u-director' }, adminTok2);
    const wfEsc = await req(`/workflows/${wfId}/escalate`, 'POST', { reason: 'Approaching statutory deadline' }, adminTok2);
    const wfHist = await req(`/workflows/${wfId}/history`, 'GET', undefined, adminTok2);
    const crossWf = await req(`/workflows/${wfId}/history`, 'GET', undefined, tenantBTok);
    assertCheck(
      '7. Workflow assignment, escalation, history & cross-tenant block (404)',
      wfAssign.status === 200 &&
        wfEsc.status === 200 &&
        wfHist.status === 200 &&
        (wfHist.json?.data?.auditEvents || []).length >= 2 &&
        crossWf.status === 404,
      `assign=${wfAssign.status}, esc=${wfEsc.status}, events=${wfHist.json?.data?.auditEvents?.length}, cross=${crossWf.status}`
    );

    // Verify per-tenant cryptographic audit hash chains intact
    const chainA = store.verifyAuditChain(SEEDED_TENANT_A);
    const chainB = store.verifyAuditChain(SEEDED_TENANT_B);
    assertCheck(
      '8. Cryptographic audit chains intact for Tenant A & Tenant B',
      chainA.isValid && chainB.isValid,
      `tenantA_checked=${chainA.checkedCount}, tenantB_checked=${chainB.checkedCount}`
    );
  } finally {
    server.close();
    try {
      store.db.close();
    } catch {
      /* ignore */
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== ENTERPRISE MODULES INTEGRATION SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test harness error:', err);
  process.exit(1);
});
