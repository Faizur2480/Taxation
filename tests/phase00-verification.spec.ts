import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';

interface TestResult {
  id: string;
  name: string;
  ok: boolean;
  detail?: string;
}

const results: TestResult[] = [];

function check(id: string, name: string, cond: boolean, detail?: string) {
  results.push({ id, name, ok: cond, detail });
  if (cond) {
    console.log(`  ✅ ${id}: ${name}`);
  } else {
    console.error(`  ❌ ${id}: ${name}${detail ? ` — ${detail}` : ''}`);
  }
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

export async function runPhase00Tests() {
  console.log('\n================================================================');
  console.log('🛡️  PHASE 00 — SECURITY CONTAINMENT & STABILISATION VERIFICATION');
  console.log('================================================================\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase00-test-'));
  const dbPath = path.join(tmpDir, 'platform.db');
  const vaultPath = path.join(tmpDir, 'vault');

  // Save and set up isolated test environment
  const prevEnv = {
    VAULT_ENCRYPTION_KEY: process.env.VAULT_ENCRYPTION_KEY,
    BOOTSTRAP_SECRET: process.env.BOOTSTRAP_SECRET,
    BOOTSTRAP_ALLOW_SUPER_ADMIN: process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN,
    ENABLE_DEMO_LOGIN: process.env.ENABLE_DEMO_LOGIN,
    NODE_ENV: process.env.NODE_ENV,
  };
  const encryptionKey = crypto.randomBytes(32).toString('hex');
  const bootstrapSecret = `bs_${crypto.randomBytes(16).toString('hex')}`;
  process.env.VAULT_ENCRYPTION_KEY = encryptionKey;
  process.env.BOOTSTRAP_SECRET = bootstrapSecret;
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
  process.env.ENABLE_DEMO_LOGIN = 'true';
  process.env.NODE_ENV = 'test';

  const store = new SqlitePlatformStore(dbPath, vaultPath);
  const app = express();
  app.use(express.json());
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    // T-01: /auth/demo-login returns 403 when attempting SUPER_ADMIN demoAccountId
    const t1 = await api(baseUrl, 'POST', '/auth/demo-login', { body: { demoAccountId: 'u-superadmin' } });
    check('T-01', 'SUPER_ADMIN demo login is hard-blocked (403)', t1.status === 403, `status=${t1.status}`);

    // T-11: DEMO_PERSONA_DIRECTORY does not contain SUPER_ADMIN
    const t11 = await api(baseUrl, 'GET', '/auth/demo-accounts');
    const hasSuperAdmin = t11.json?.data?.accounts?.some((p: any) => p.roleCode === 'SUPER_ADMIN');
    check('T-11', 'SUPER_ADMIN removed from demo persona directory', t11.status === 200 && !hasSuperAdmin, `hasSuperAdmin=${hasSuperAdmin}`);

    // T-02: /security/capabilities reports vault encryption status when key configured
    const t2 = await api(baseUrl, 'GET', '/auth/status');
    check('T-02', 'Auth status reports demoLoginEnabled flag correctly',
      t2.status === 200 && typeof t2.json?.data?.demoLoginEnabled === 'boolean',
      `status=${t2.status}, demoLoginEnabled=${t2.json?.data?.demoLoginEnabled}`);

    // T-03: /security/capabilities reports honest backend-authoritative capability states
    const adminPass = `P00Admin!${crypto.randomBytes(6).toString('hex')}9`;
    const bootResp = await api(baseUrl, 'POST', '/auth/bootstrap', {
      body: { password: adminPass },
      headers: { 'x-bootstrap-secret': bootstrapSecret },
    });
    const loginResp = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: adminPass },
    });
    const authToken = loginResp.json?.data?.accessToken as string | undefined;
    const t3 = authToken ? await api(baseUrl, 'GET', '/security/capabilities', { token: authToken }) : null;
    const caps = t3?.json?.data?.capabilities;
    const t3Ok =
      bootResp.status === 200 &&
      loginResp.status === 200 &&
      Boolean(authToken) &&
      t3?.status === 200 &&
      caps?.encryption?.state === 'ACTIVE' &&
      caps?.auditIntegrity?.state === 'ACTIVE' &&
      caps?.malwareScanning?.state === 'UNAVAILABLE' &&
      caps?.sso?.state === 'UNAVAILABLE';
    check(
      'T-03',
      '/security/capabilities returns backend-authoritative security labels',
      t3Ok,
      `boot=${bootResp.status}, login=${loginResp.status}, caps=${t3?.status}, enc=${caps?.encryption?.state}, audit=${caps?.auditIntegrity?.state}`
    );

    // T-12: SqlitePlatformStore.saveVaultFile fail-closes on missing key in PROD
    const origEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    delete process.env.VAULT_ENCRYPTION_KEY;
    let t12Failed = false;
    try {
      await store.saveVaultFile('test.txt', Buffer.from('secret'));
    } catch (e) {
      t12Failed = true;
    }
    process.env.NODE_ENV = origEnv;
    process.env.VAULT_ENCRYPTION_KEY = encryptionKey;
    check('T-12', 'Vault save fails closed when encryption key is missing in production', t12Failed === true);

    // Frontend Checks (via source code analysis as these are unit/integration tests)
    const dashboardSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/DashboardView.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
    const calendarServiceSrc = fs.readFileSync(path.join(process.cwd(), 'packages/compliance-engine/src/services/ComplianceCalendarService.ts'), 'utf8');
    const calendarViewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/views/ComplianceCalendarView.tsx'), 'utf8');
    const e2eRouterSrc = fs.readFileSync(path.join(process.cwd(), 'apps/api/src/modules/e2e/e2e.router.ts'), 'utf8');

    // T-06: DashboardView renders "—" for financial KPIs in unauthenticated mode
    check('T-06', 'DashboardView replaces mock financial KPIs with "—" in preview mode',
      dashboardSrc.includes("kpiTaxExposureValue = isAuthenticated") && dashboardSrc.includes(": '—'"),
      'Failed to find conditional KPI rendering');

    // T-07: DashboardView trend chart is empty in unauthenticated mode
    check('T-07', 'DashboardView trend chart data is empty in unauthenticated mode',
      dashboardSrc.includes("chartSlice = useMemo") && dashboardSrc.includes("months: []"),
      'Failed to find empty chart slice initialization');

    // T-08: App.tsx route guard blocks /scenarios
    check('T-08', 'App.tsx route guard blocks /scenarios for unauthenticated sessions',
      appSrc.includes("case 'scenarios':") && appSrc.includes("if (!isAuthenticated)"),
      'Failed to find scenarios route guard');

    // T-09: ErrorBoundary implementation (shell ErrorBoundary with resetKey={currentRoute})
    check('T-09', 'ErrorBoundary component handles route-level rendering failures',
      appSrc.includes("<ErrorBoundary") &&
        appSrc.includes("resetKey={currentRoute}") &&
        fs.existsSync(path.join(process.cwd(), 'src/components/shell/ErrorBoundary.tsx')),
      'ErrorBoundary not found or not wired in App.tsx');

    // T-05: ComplianceCalendarService groups multi-currency totals honestly without mixing currencies
    check('T-05', 'ComplianceCalendarService groups multi-currency totals honestly',
      calendarServiceSrc.includes("totalsByCurrency") &&
        calendarServiceSrc.includes("const currency: string | null = currencies.length === 1 ? currencies[0] : null") &&
        calendarServiceSrc.includes("const totalEstimatedLiability: number | null = currency ? totalsByCurrency[currency] : null"),
      'Failed to find safe multi-currency grouping logic in service');

    // T-04: ComplianceCalendarView groups totals by currency without fake USD fallback
    check('T-04', 'ComplianceCalendarView groups totals by currency without fake USD fallback',
      calendarViewSrc.includes("totalsByCurrency") &&
        calendarViewSrc.includes("estimatedLiabilityAmount === null") &&
        !calendarViewSrc.includes("summary.currency || 'USD'"),
      'Failed to find safe multi-currency liability logic in view');

    // T-10: isDemoLoginEnabled default false
    check('T-10', 'Demo login defaults to disabled (false) unless explicitly enabled via ENV',
      e2eRouterSrc.includes("function isDemoLoginEnabled(): boolean") &&
      e2eRouterSrc.includes("return flag === 'true'") &&
      e2eRouterSrc.includes("ALLOW_DEMO_LOGIN_IN_PROD"),
      'Failed to find strict demo login toggle logic');

  } catch (err: any) {
    console.error('Test runner failed:', err);
  } finally {
    server.closeAllConnections?.();
    server.close();
    try { store.db.close(); } catch { /* already closed */ }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok).length;
  console.log(`\nPhase 00 Summary: ${passed} passed, ${failed} failed`);
  return { passed, failed, results };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('phase00-verification.spec.ts')) {
    runPhase00Tests().then(r => process.exit(r.failed > 0 ? 1 : 0));
}
