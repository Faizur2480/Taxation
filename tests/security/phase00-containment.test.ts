import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import { SqlitePlatformStore } from '../../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../../apps/api/src/modules/e2e/e2e.router';
import { createApiApp } from '../../apps/api/src/main';
import { ComplianceCalendarService } from '../../packages/compliance-engine/src/services/ComplianceCalendarService';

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

async function reqJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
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

function saveEnv(keys: string[]) {
  const snap: Record<string, string | undefined> = {};
  for (const k of keys) snap[k] = process.env[k];
  return snap;
}

function restoreEnv(snap: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(snap)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

export async function runPhase00ContainmentTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-phase00-'));
  const envKeys = [
    'NODE_ENV',
    'BOOTSTRAP_SECRET',
    'ALLOW_BOOTSTRAP_IN_PROD',
    'BOOTSTRAP_ALLOW_SUPER_ADMIN',
    'ALLOW_SHARED_TEST_BOOTSTRAP',
    'ENABLE_DEMO_LOGIN',
    'ALLOW_DEMO_LOGIN_IN_PROD',
    'DEMO_USER_PASSWORD',
    'VAULT_ENCRYPTION_KEY',
    'REQUIRE_VAULT_ENCRYPTION',
    'ENABLE_SCENARIO_MODELER',
    'MALWARE_SCANNER_ENDPOINT',
    'VERIFIED_INFRA_RESIDENCY_REGION',
    'MFA_ENFORCED',
    'OIDC_ISSUER_URL',
  ];
  const saved = saveEnv(envKeys);

  // Clean default configuration
  process.env.NODE_ENV = 'test';
  delete process.env.BOOTSTRAP_SECRET;
  delete process.env.ALLOW_BOOTSTRAP_IN_PROD;
  delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
  delete process.env.ENABLE_DEMO_LOGIN;
  delete process.env.ALLOW_DEMO_LOGIN_IN_PROD;
  delete process.env.DEMO_USER_PASSWORD;
  delete process.env.VAULT_ENCRYPTION_KEY;
  delete process.env.REQUIRE_VAULT_ENCRYPTION;
  delete process.env.ENABLE_SCENARIO_MODELER;
  delete process.env.MALWARE_SCANNER_ENDPOINT;
  delete process.env.VERIFIED_INFRA_RESIDENCY_REGION;
  delete process.env.MFA_ENFORCED;
  delete process.env.OIDC_ISSUER_URL;

  const vaultDir = path.join(tmpDir, 'vault');
  const store = new SqlitePlatformStore(path.join(tmpDir, 'phase00.db'), vaultDir);
  const e2eApp = express();
  e2eApp.use(express.json({ limit: '5mb' }));
  e2eApp.use('/api/v1/e2e', createE2ERouter(store));
  const e2eServer = http.createServer(e2eApp);
  await new Promise<void>((resolve) => e2eServer.listen(0, '127.0.0.1', () => resolve()));
  const e2eBase = `http://127.0.0.1:${(e2eServer.address() as { port: number }).port}/api/v1/e2e`;

  const apiApp = createApiApp();
  const apiServer = http.createServer(apiApp);
  await new Promise<void>((resolve) => apiServer.listen(0, '127.0.0.1', () => resolve()));
  const apiBase = `http://127.0.0.1:${(apiServer.address() as { port: number }).port}`;

  try {
    console.log('\nPhase 00 — Security Containment & Stabilisation Tests\n');

    // T-01: Default config disables demo login & bootstrap, /auth/status does not enumerate accounts
    const st = await reqJson(e2eBase, 'GET', '/auth/status');
    const stLower = st.text.toLowerCase();
    const t01StatusClean =
      st.status === 200 &&
      st.json?.data?.authenticated === false &&
      st.json?.data?.demoLoginEnabled === false &&
      st.json?.data?.bootstrapEnabled === false &&
      st.json?.data?.scenarioModelerEnabled === false &&
      !stLower.includes('@') &&
      !stLower.includes('superadmin') &&
      !stLower.includes('tenant') &&
      !stLower.includes('role');
    const demoDefault = await reqJson(e2eBase, 'POST', '/auth/demo-login', { body: { demoAccountId: 'u-accountant' } });
    const bootDefault = await reqJson(e2eBase, 'POST', '/auth/bootstrap', { body: { password: 'StrongPassword!2026' } });
    check(
      'T-01: Default config denies /auth/demo-login (403) and /auth/bootstrap (403) and /auth/status does not enumerate accounts',
      t01StatusClean && demoDefault.status === 403 && bootDefault.status === 403,
      `statusClean=${t01StatusClean}, demo=${demoDefault.status}, boot=${bootDefault.status}`
    );

    // T-02: Bootstrap single-use secret check + prod guard + never resets existing hashes
    const secret = `p00_${crypto.randomBytes(16).toString('hex')}`;
    const strongPass = `P00Admin!${crypto.randomBytes(6).toString('hex')}9`;
    process.env.BOOTSTRAP_SECRET = secret;
    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

    process.env.NODE_ENV = 'production';
    const bootProdBlocked = await reqJson(e2eBase, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': secret },
      body: { password: strongPass },
    });
    process.env.NODE_ENV = 'test';

    // Pre-seed a password hash for accountant to verify bootstrap never resets it
    const acctHashBefore = 'scrypt$preserve$existing_hash_marker';
    store.db.prepare(`UPDATE e2e_users SET password_hash = ? WHERE id = 'u-accountant'`).run(acctHashBefore);

    const bootWrong = await reqJson(e2eBase, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': 'wrong-secret-0123456789' },
      body: { password: strongPass },
    });
    const bootOk = await reqJson(e2eBase, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': secret },
      body: { password: strongPass },
    });
    const bootSecond = await reqJson(e2eBase, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': secret },
      body: { password: 'AnotherStrongPassword!2026' },
    });
    const acctHashAfter = (store.db.prepare(`SELECT password_hash FROM e2e_users WHERE id = 'u-accountant'`).get() as any)?.password_hash;
    check(
      'T-02: Bootstrap rejects prod without ALLOW_BOOTSTRAP_IN_PROD (403), invalid secret (403), repeats (409), and preserves existing password hashes',
      bootProdBlocked.status === 403 &&
        bootWrong.status === 403 &&
        bootOk.status === 200 &&
        bootSecond.status === 409 &&
        acctHashAfter === acctHashBefore,
      `prod=${bootProdBlocked.status}, wrong=${bootWrong.status}, ok=${bootOk.status}, repeat=${bootSecond.status}, hashPreserved=${acctHashAfter === acctHashBefore}`
    );

    // T-03: SUPER_ADMIN protection on bootstrap & demo-login
    const store2 = new SqlitePlatformStore(path.join(tmpDir, 'phase00-super.db'), path.join(tmpDir, 'vault2'));
    const app2 = express();
    app2.use(express.json());
    app2.use('/api/v1/e2e', createE2ERouter(store2));
    const srv2 = http.createServer(app2);
    await new Promise<void>((resolve) => srv2.listen(0, '127.0.0.1', () => resolve()));
    const base2 = `http://127.0.0.1:${(srv2.address() as { port: number }).port}/api/v1/e2e`;
    try {
      delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
      const bootSuperDenied = await reqJson(base2, 'POST', '/auth/bootstrap', {
        headers: { 'x-bootstrap-secret': secret },
        body: { password: strongPass, role: 'SUPER_ADMIN' },
      });
      const bootNoFlagDenied = await reqJson(base2, 'POST', '/auth/bootstrap', {
        headers: { 'x-bootstrap-secret': secret },
        body: { password: strongPass },
      });
      process.env.ENABLE_DEMO_LOGIN = 'true';
      const demoAccounts = await reqJson(base2, 'GET', '/auth/demo-accounts');
      const hasSuperInDir = JSON.stringify(demoAccounts.json || {}).toUpperCase().includes('SUPER_ADMIN') || JSON.stringify(demoAccounts.json || {}).includes('u-superadmin');
      const demoSuperDenied = await reqJson(base2, 'POST', '/auth/demo-login', {
        body: { demoAccountId: 'u-superadmin' },
      });
      check(
        'T-03: SUPER_ADMIN blocked in bootstrap without BOOTSTRAP_ALLOW_SUPER_ADMIN and excluded/blocked in demo-login even when enabled',
        bootSuperDenied.status === 403 &&
          bootNoFlagDenied.status === 403 &&
          !hasSuperInDir &&
          demoSuperDenied.status === 403,
        `bootRole=${bootSuperDenied.status}, bootDefault=${bootNoFlagDenied.status}, superInDir=${hasSuperInDir}, demoSuper=${demoSuperDenied.status}`
      );
    } finally {
      srv2.closeAllConnections?.();
      srv2.close();
      store2.db.close();
      delete process.env.ENABLE_DEMO_LOGIN;
    }

    // Obtain valid SUPER_ADMIN token via authorized login for authenticated tests
    const superLogin = await reqJson(e2eBase, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: strongPass },
    });
    const superToken = superLogin.json?.data?.accessToken as string | undefined;

    // T-04: Unauthenticated requests to privileged routes return 401/403
    const unauthPaths = [
      `${e2eBase}/auth/me`,
      `${e2eBase}/tenants`,
      `${e2eBase}/documents`,
      `${e2eBase}/security/capabilities`,
      `${apiBase}/api/v1/security/capabilities`,
      `${apiBase}/api/v1/users`,
    ];
    const unauthResults = await Promise.all(unauthPaths.map((u) => fetch(u).then((r) => r.status)));
    check(
      'T-04: Unauthenticated privileged endpoints return 401/403',
      unauthResults.every((code) => code === 401 || code === 403),
      `statuses=${unauthResults.join(',')}`
    );

    // T-05: Vault encryption-at-rest & honest malware status on upload
    process.env.NODE_ENV = 'production';
    delete process.env.VAULT_ENCRYPTION_KEY;
    const filesBefore = fs.existsSync(vaultDir) ? fs.readdirSync(vaultDir).length : 0;
    let prodVaultRejected = false;
    try {
      store.saveVaultFile('t-probe/secret.pdf', Buffer.from('%PDF-1.4\nSENSITIVE_PAYLOAD_12345'));
    } catch (err: any) {
      prodVaultRejected = err?.code === 'VAULT_ENCRYPTION_REQUIRED' || err?.statusCode === 503;
    }
    const filesAfterFail = fs.existsSync(vaultDir) ? fs.readdirSync(vaultDir).length : 0;

    process.env.NODE_ENV = 'test';
    process.env.VAULT_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    const plainBytes = Buffer.from('%PDF-1.4\nTOP_SECRET_TAX_RETURN_DATA');
    const savedKey = 't-probe/tax.pdf';
    const savedDoc = store.saveVaultFile(savedKey, plainBytes);
    const diskBytes = fs.readFileSync(savedDoc.path);
    const readBack = store.readVaultFile(savedKey, { encrypted: savedDoc.encrypted, iv: savedDoc.iv, tag: savedDoc.tag });

    const superTenantId = String(superLogin.json?.data?.user?.tenantId || '');
    const entityRow = store.db
      .prepare(`SELECT id FROM e2e_legal_entities WHERE tenant_id = ? LIMIT 1`)
      .get(superTenantId) as { id: string } | undefined;
    const uploadRes = await reqJson(e2eBase, 'POST', '/documents/upload', {
      token: superToken,
      body: {
        legalEntityId: entityRow?.id || '',
        documentType: 'TAX_RETURN',
        fileName: 'invoice-p00.pdf',
        mimeType: 'application/pdf',
        contentBase64: plainBytes.toString('base64'),
      },
    });
    const uploadDoc = uploadRes.json?.data;
    const dbDoc = uploadDoc?.id
      ? (store.db.prepare(`SELECT encrypted, malware_status, malware_scan_status FROM e2e_documents WHERE id = ?`).get(uploadDoc.id) as any)
      : null;
    check(
      'T-05: Vault requires encryption key in production, encrypts bytes at rest (ciphertext != plaintext), and records SIGNATURE_VERIFIED + NOT_SCANNED',
      prodVaultRejected &&
        filesAfterFail === filesBefore &&
        savedDoc.encrypted === true &&
        !diskBytes.includes(Buffer.from('TOP_SECRET_TAX_RETURN_DATA')) &&
        readBack.equals(plainBytes) &&
        uploadRes.status === 201 &&
        uploadDoc?.encryptedAtRest === true &&
        uploadDoc?.malwareStatus === 'SIGNATURE_VERIFIED' &&
        uploadDoc?.malwareScanStatus === 'NOT_SCANNED' &&
        dbDoc?.encrypted === 1 &&
        dbDoc?.malware_status === 'SIGNATURE_VERIFIED' &&
        dbDoc?.malware_scan_status === 'NOT_SCANNED',
      `prodReject=${prodVaultRejected}, diskPlain=${diskBytes.includes(Buffer.from('TOP_SECRET_TAX_RETURN_DATA'))}, upload=${uploadRes.status}, mStatus=${uploadDoc?.malwareStatus}, scanStatus=${uploadDoc?.malwareScanStatus}, dbEnc=${dbDoc?.encrypted}`
    );

    // T-06: Security capabilities endpoint reflects honest runtime state
    const caps = await reqJson(e2eBase, 'GET', '/security/capabilities', { token: superToken });
    const c = caps.json?.data?.capabilities || {};
    check(
      'T-06: /security/capabilities reports honest states (malwareScanning=UNAVAILABLE, sso=UNAVAILABLE, encryption=ACTIVE with valid key)',
      caps.status === 200 &&
        c.malwareScanning?.state === 'UNAVAILABLE' &&
        c.sso?.state === 'UNAVAILABLE' &&
        c.encryption?.state === 'ACTIVE' &&
        c.auditIntegrity?.state === 'ACTIVE',
      `status=${caps.status}, malware=${c.malwareScanning?.state}, sso=${c.sso?.state}, enc=${c.encryption?.state}, audit=${c.auditIntegrity?.state}`
    );

    // T-07: ComplianceCalendarService handles multi-currency honestly without fake USD sum
    const calSvc = ComplianceCalendarService.getInstance();
    const calSummary = calSvc.getCalendarSummary({ jurisdiction: 'ALL' });
    const hasMultipleCurrencies = Object.keys(calSummary.totalsByCurrency || {}).length > 1;
    const calViewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/ComplianceCalendarView.tsx'), 'utf8');
    const handlesNullLiability =
      calViewSrc.includes('estimatedLiabilityAmount === null') &&
      calViewSrc.includes('paymentAmountDecimal') &&
      !calViewSrc.includes("summary.currency || 'USD'") &&
      calViewSrc.includes('totalsByCurrency');
    check(
      'T-07: Compliance calendar groups multi-currency totals honestly (totalEstimatedLiability=null, no fake USD label) and guards null/0 amounts',
      hasMultipleCurrencies && calSummary.totalEstimatedLiability === null && calSummary.currency === null && handlesNullLiability,
      `currencies=${Object.keys(calSummary.totalsByCurrency || {}).join(',')}, combined=${calSummary.totalEstimatedLiability}, viewGuards=${handlesNullLiability}`
    );

    // T-08: Past-due obligation renders OVERDUE (not success colour / "Due today") + Scenario Modeler gated
    const overdueObls = calSummary.obligations.filter((o) => o.daysRemaining < 0);
    const hasOverdueStatusCheck = overdueObls.every((o) => o.status === 'OVERDUE');
    const overdueCopyFixed =
      calViewSrc.includes('Overdue by') &&
      !calViewSrc.includes("daysRemaining <= 0 ? 'Due today'") &&
      calViewSrc.includes('summary.overdueCount > 0') &&
      calViewSrc.includes('var(--status-critical-fg)');
    const featRes = await reqJson(e2eBase, 'GET', '/features');
    const scenarioBlocked = await reqJson(e2eBase, 'POST', '/scenarios/run', { token: superToken, body: {} });
    check(
      'T-08: Overdue calendar copy/colour hardened and Scenario Modeler disabled by default on server (403 even for SUPER_ADMIN)',
      hasOverdueStatusCheck &&
        overdueCopyFixed &&
        featRes.status === 200 &&
        featRes.json?.data?.scenarioModelerEnabled === false &&
        scenarioBlocked.status === 403 &&
        scenarioBlocked.json?.error?.code === 'SCENARIO_MODELER_DISABLED',
      `overdueOk=${hasOverdueStatusCheck}, copyFixed=${overdueCopyFixed}, feat=${featRes.json?.data?.scenarioModelerEnabled}, scenarioStatus=${scenarioBlocked.status}`
    );

    // T-12: Signed-in Dashboard & Tax Workspace never fall back to CommandCenterService/DEMO_TENANT + ErrorBoundary wired
    const dashSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/DashboardView.tsx'), 'utf8');
    const taxHubSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/TaxWorkspaceHubView.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
    const sidebarSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/shell/Sidebar.tsx'), 'utf8');
    const ebExists = fs.existsSync(path.join(process.cwd(), 'src/components/shell/ErrorBoundary.tsx'));
    const noDemoTenantInDash = !dashSrc.includes('DEMO_TENANT');
    const taxHubGated = /if\s*\(\s*isAuthenticated\s*\)\s*return\s+null;[\s\S]{0,80}CommandCenterService/.test(taxHubSrc);
    const appHasEB = appSrc.includes('<ErrorBoundary') && appSrc.includes('resetKey={currentRoute}');
    const appGatesScenarios = appSrc.includes('!scenarioModelerEnabled') && sidebarSrc.includes('scenarioModelerEnabled');
    check(
      'T-12: Dashboard removes DEMO_TENANT, TaxWorkspaceHub gates CommandCenterService off when signed in, ErrorBoundary wraps routes, Sidebar gates scenarios',
      ebExists && noDemoTenantInDash && taxHubGated && appHasEB && appGatesScenarios,
      `eb=${ebExists}, noDemo=${noDemoTenantInDash}, taxHubGated=${taxHubGated}, appEB=${appHasEB}, scenariosGated=${appGatesScenarios}`
    );
  } finally {
    e2eServer.closeAllConnections?.();
    e2eServer.close();
    apiServer.closeAllConnections?.();
    apiServer.close();
    store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    restoreEnv(saved);
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  return {
    passed,
    failed,
    results: results.map((r) => ({ name: r.name, status: r.ok ? 'PASSED' : 'FAILED', details: r.detail })),
  };
}

// Allow direct execution via `npx tsx tests/security/phase00-containment.test.ts`
const isDirectRun = process.argv[1]?.includes('phase00-containment.test');
if (isDirectRun) {
  runPhase00ContainmentTests().then((outcome) => {
    console.log(`\nPhase 00 Suite Finished: ${outcome.passed} passed, ${outcome.failed} failed`);
    process.exit(outcome.failed > 0 ? 1 : 0);
  });
}
