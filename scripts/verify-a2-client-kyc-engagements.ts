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
  process.env.NODE_ENV = 'test';
  process.env.BOOTSTRAP_SECRET = 'isolated-a2-test-bootstrap-secret-2026';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-a2-verify-'));
  const dbPath = path.join(tmpDir, 'a2-isolated.db');
  let store = new SqlitePlatformStore(dbPath, path.join(tmpDir, 'vault'));

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/e2e', (req, res, next) => createE2ERouter(store)(req, res, next));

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

    // 1. Register & login Tenant A (Consultancy) and Tenant B
    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTA_A2',
      tenantName: 'Alpha Tax Consultancy LLP',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Partner',
      adminEmail: 'partner@alpha-a2.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginA = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'partner@alpha-a2.test',
      password: 'AlphaPassword!2026',
    });
    const tokenA = loginA.json?.data?.accessToken as string;
    const userAId = loginA.json?.data?.user?.id as string;
    record('tenant_a_login', loginA.status === 200 && Boolean(tokenA));

    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTB_A2',
      tenantName: 'Beta Corporate Group',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'admin@beta-a2.test',
      adminPassword: 'BetaPassword!2026',
    });
    const loginB = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@beta-a2.test',
      password: 'BetaPassword!2026',
    });
    const tokenB = loginB.json?.data?.accessToken as string;
    const userBId = loginB.json?.data?.user?.id as string;
    record('tenant_b_login', loginB.status === 200 && Boolean(tokenB));

    // 2. Create Client in Tenant A
    const createCli = await httpJson(
      `${base}/clients`,
      'POST',
      {
        clientCode: 'CLI-AE-001',
        legalNameEn: 'Emirates Logistics Holding PJSC',
        countryCode: 'AE',
        taxRegistrationNumber: '100456789012345',
        industrySector: 'Logistics',
        primaryContactName: 'Tariq Al Mansoor',
        primaryContactEmail: 'tariq@emirateslogistics.test',
        serviceScope: ['VAT', 'CORPORATE_TAX'],
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    const clientId = createCli.json?.data?.id as string;
    record('create_client_persisted', createCli.status === 201 && Boolean(clientId), `clientId=${clientId}`);

    // 3. Complete KYC checklist & approve KYC
    const getKyc = await httpJson(`${base}/clients/${clientId}/kyc`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    const checklist = (getKyc.json?.data?.checklist || []).map((item: any) => ({ ...item, completed: true, evidenceNote: 'Verified' }));
    const putKyc = await httpJson(
      `${base}/clients/${clientId}/kyc`,
      'PUT',
      {
        riskRating: 'MEDIUM',
        checklist,
        uboInfo: [{ name: 'Tariq Al Mansoor', nationality: 'AE', ownershipPct: 100 }],
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('update_kyc_checklist', putKyc.status === 200 && putKyc.json?.data?.status === 'IN_REVIEW');

    const approveKyc = await httpJson(
      `${base}/clients/${clientId}/kyc/decision`,
      'POST',
      { decision: 'APPROVED', reviewDecisionNote: 'All UAE trade license & UBO docs verified.' },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('approve_kyc_activates_client', approveKyc.status === 200 && approveKyc.json?.data?.status === 'APPROVED');

    // 4. Create Engagement & Assign Team
    const createEng = await httpJson(
      `${base}/engagements`,
      'POST',
      {
        clientId,
        title: 'FY2026 UAE Corporate Tax & VAT Filing Mandate',
        engagementType: 'CORPORATE_TAX',
        countryCode: 'AE',
        feeStructure: 'RETAINER',
        budgetMinor: 15000000,
        currencyCode: 'AED',
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    const engId = createEng.json?.data?.id as string;
    record('create_engagement_persisted', createEng.status === 201 && Boolean(engId), `engNo=${createEng.json?.data?.engagementNumber}`);

    const assignTeam = await httpJson(
      `${base}/engagements/${engId}/team`,
      'POST',
      { partnerId: userAId, managerId: userAId, specialistIds: [userAId] },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('assign_engagement_team', assignTeam.status === 200 && assignTeam.json?.data?.partnerId === userAId);

    // Cross-tenant team member assignment rejected
    const crossMemberAssign = await httpJson(
      `${base}/engagements/${engId}/team`,
      'POST',
      { managerId: userBId },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('cross_tenant_assignee_rejected_400', crossMemberAssign.status === 400, `status=${crossMemberAssign.status}`);

    // Cross-tenant access to Client, KYC, and Engagement rejected
    const crossClientGet = await httpJson(`${base}/clients/${clientId}`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    const crossKycGet = await httpJson(`${base}/clients/${clientId}/kyc`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    const crossEngList = await httpJson(`${base}/engagements`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    record(
      'cross_tenant_client_kyc_engagement_isolated',
      crossClientGet.status === 404 && crossKycGet.status === 404 && (crossEngList.json?.data?.engagements || []).length === 0,
      `cli=${crossClientGet.status}, kyc=${crossKycGet.status}`
    );

    // 5. Simulate Reload (re-open SQLite DB from disk) & verify persisted records and ownership
    store.db.close();
    store = new SqlitePlatformStore(dbPath, path.join(tmpDir, 'vault'));

    const reloadedClient = await httpJson(`${base}/clients/${clientId}`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const reloadedEngs = await httpJson(`${base}/engagements?clientId=${clientId}`, 'GET', undefined, { Authorization: `Bearer ${tokenA}` });
    const engRow = (reloadedEngs.json?.data?.engagements || [])[0];
    record(
      'reload_verifies_persisted_client_kyc_engagement_and_team',
      reloadedClient.status === 200 &&
        reloadedClient.json?.data?.client?.lifecycleStage === 'ACTIVE' &&
        reloadedClient.json?.data?.kyc?.status === 'APPROVED' &&
        Boolean(engRow) &&
        engRow.partnerId === userAId &&
        engRow.managerId === userAId,
      `stage=${reloadedClient.json?.data?.client?.lifecycleStage}, kyc=${reloadedClient.json?.data?.kyc?.status}`
    );
  } finally {
    server.close();
    store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.env.NODE_ENV = prevNodeEnv;
    process.env.BOOTSTRAP_SECRET = prevBootstrap;
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nA2 CLIENT/KYC/ENGAGEMENT SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
