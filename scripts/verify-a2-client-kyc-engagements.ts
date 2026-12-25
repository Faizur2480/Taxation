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
  process.env.BOOTSTRAP_SECRET = 'isolated-a2-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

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
    const bootRes = await httpJson(
      `${base}/auth/bootstrap`,
      'POST',
      { password: 'StrongTestPassword!2026' },
      { 'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET }
    );
    record('workspace_bootstrap_200', bootRes.status === 200, `status=${bootRes.status}`);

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

    // Provision a second independent reviewer in Tenant A (via register + org invitation acceptance)
    const invReviewer = await httpJson(
      `${base}/organizations/invitations`,
      'POST',
      { email: 'reviewer@alpha-a2.test', roleCode: 'COMPANY_ADMIN', jurisdictionCode: 'AE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const inviteToken = invReviewer.json?.data?.inviteToken as string;
    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'REVIEWER_TMP_A2',
      tenantName: 'Reviewer Personal Workspace',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Independent Reviewer',
      adminEmail: 'reviewer@alpha-a2.test',
      adminPassword: 'ReviewerPassword!2026',
    });
    const revLogin1 = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'reviewer@alpha-a2.test',
      password: 'ReviewerPassword!2026',
    });
    const revToken1 = revLogin1.json?.data?.accessToken as string;
    const acceptInv = await httpJson(
      `${base}/organizations/invitations/accept`,
      'POST',
      { inviteToken },
      { Authorization: `Bearer ${revToken1}` }
    );
    const switchTenant = await httpJson(
      `${base}/organizations/switch`,
      'POST',
      { tenantId: acceptInv.json?.data?.tenantId || loginA.json?.data?.user?.tenantId },
      { Authorization: `Bearer ${revToken1}` }
    );
    const reviewerTokenA = (switchTenant.json?.data?.accessToken || '') as string;
    record(
      'independent_reviewer_joined_tenant_a',
      Boolean(inviteToken) && acceptInv.status === 200 && Boolean(reviewerTokenA),
      `inv=${invReviewer.status}, acc=${acceptInv.status}, switch=${switchTenant.status}`
    );

    // 3a. Enforce KYC note requirement on INFO_REQUESTED / REJECTED
    const rejNoNote = await httpJson(
      `${base}/clients/${clientId}/kyc/decision`,
      'POST',
      { decision: 'REJECTED' },
      { Authorization: `Bearer ${reviewerTokenA}` }
    );
    record('kyc_reject_requires_note_400', rejNoNote.status === 400, `status=${rejNoNote.status}`);

    // 3b. Enforce KYC incomplete checklist guard when no override note is provided
    const incApprove = await httpJson(
      `${base}/clients/${clientId}/kyc/decision`,
      'POST',
      { decision: 'APPROVED' },
      { Authorization: `Bearer ${reviewerTokenA}` }
    );
    record('kyc_incomplete_checklist_blocked_400', incApprove.status === 400, `status=${incApprove.status}`);

    // 3c. Complete KYC checklist & confirm self-approval is BLOCKED (SoD)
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

    const selfApprove = await httpJson(
      `${base}/clients/${clientId}/kyc/decision`,
      'POST',
      { decision: 'APPROVED', reviewDecisionNote: 'Attempting self-approval' },
      { Authorization: `Bearer ${tokenA}` }
    );
    record('kyc_self_approval_blocked_sod_403', selfApprove.status === 403, `status=${selfApprove.status}`);

    // 3d. Independent reviewer approves KYC -> activates client
    const approveKyc = await httpJson(
      `${base}/clients/${clientId}/kyc/decision`,
      'POST',
      { decision: 'APPROVED', reviewDecisionNote: 'All UAE trade license & UBO docs verified.' },
      { Authorization: `Bearer ${reviewerTokenA}` }
    );
    record('approve_kyc_activates_client', approveKyc.status === 200 && approveKyc.json?.data?.status === 'APPROVED');

    // 3e. Cross-tenant KYC decision denied (404)
    const crossKycDecision = await httpJson(
      `${base}/clients/${clientId}/kyc/decision`,
      'POST',
      { decision: 'REJECTED', reviewDecisionNote: 'Cross-tenant attempt' },
      { Authorization: `Bearer ${tokenB}` }
    );
    record('cross_tenant_kyc_decision_404', crossKycDecision.status === 404, `status=${crossKycDecision.status}`);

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

    // 4b. Module 01 CRM checks: PROSPECT creation, validation, search/filter, PATCH, lifecycle guard, activity
    const badStageCreate = await httpJson(
      `${base}/clients`,
      'POST',
      { clientCode: 'PRS-BAD-01', legalNameEn: 'Bad Stage LLC', countryCode: 'AE', lifecycleStage: 'ACTIVE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const badEmailCreate = await httpJson(
      `${base}/clients`,
      'POST',
      { clientCode: 'PRS-BAD-02', legalNameEn: 'Bad Email LLC', countryCode: 'AE', primaryContactEmail: 'not-an-email' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const prospectRes = await httpJson(
      `${base}/clients`,
      'POST',
      {
        clientCode: 'PRS-SA-001',
        legalNameEn: 'Riyadh Venture Prospect Co',
        legalNameAr: 'شركة الرياض فنتشر',
        countryCode: 'SA',
        industrySector: 'FinTech',
        riskTier: 'MEDIUM',
        lifecycleStage: 'PROSPECT',
        primaryContactName: 'Noura Al Saud',
        primaryContactEmail: 'noura@riyadhventure.test',
        serviceScope: ['VAT', 'ZAKAT'],
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    const prospectId = prospectRes.json?.data?.id as string;
    record(
      'crm_prospect_creation_and_input_validation',
      badStageCreate.status === 400 &&
        badEmailCreate.status === 400 &&
        prospectRes.status === 201 &&
        prospectRes.json?.data?.lifecycleStage === 'PROSPECT',
      `badStage=${badStageCreate.status}, badEmail=${badEmailCreate.status}, prospect=${prospectRes.status}`
    );

    const prospectDirectActive = await httpJson(
      `${base}/clients/${prospectId}/lifecycle`,
      'POST',
      { lifecycleStage: 'ACTIVE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const prospectToOnboarding = await httpJson(
      `${base}/clients/${prospectId}/lifecycle`,
      'POST',
      { lifecycleStage: 'ONBOARDING', reason: 'Signed NDA' },
      { Authorization: `Bearer ${tokenA}` }
    );
    record(
      'crm_prospect_cannot_jump_to_active_409',
      prospectDirectActive.status === 409 && prospectToOnboarding.status === 200,
      `jump=${prospectDirectActive.status}, onboard=${prospectToOnboarding.status}`
    );

    const searchRes = await httpJson(`${base}/clients?q=noura&riskTier=MEDIUM`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    const patchRes = await httpJson(
      `${base}/clients/${prospectId}`,
      'PATCH',
      {
        legalNameAr: 'شركة الرياض فنتشر للتقنية',
        taxRegistrationNumber: '310123456700003',
        industrySector: 'FinTech Advisory',
        serviceScope: ['VAT', 'CIT', 'ZAKAT'],
      },
      { Authorization: `Bearer ${tokenA}` }
    );
    record(
      'crm_search_filter_and_full_profile_patch',
      searchRes.status === 200 &&
        (searchRes.json?.data?.clients || []).length === 1 &&
        searchRes.json?.data?.clients[0].id === prospectId &&
        patchRes.status === 200 &&
        patchRes.json?.data?.taxRegistrationNumber === '310123456700003' &&
        patchRes.json?.data?.legalNameAr === 'شركة الرياض فنتشر للتقنية',
      `searchCount=${(searchRes.json?.data?.clients || []).length}, patch=${patchRes.status}`
    );

    const activityRes = await httpJson(`${base}/clients/${clientId}/activity`, 'GET', undefined, {
      Authorization: `Bearer ${tokenA}`,
    });
    const crossActivity = await httpJson(`${base}/clients/${clientId}/activity`, 'GET', undefined, {
      Authorization: `Bearer ${tokenB}`,
    });
    const actActions = (activityRes.json?.data?.activity || []).map((a: any) => a.action);
    record(
      'crm_client_activity_history_and_cross_tenant_404',
      activityRes.status === 200 &&
        actActions.includes('CLIENT_ONBOARDED') &&
        actActions.includes('CLIENT_KYC_APPROVED') &&
        crossActivity.status === 404,
      `events=${actActions.length}, cross=${crossActivity.status}`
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

    // 6. Module 02 KYC hardening checks (UBO validation, PUT status guard, reopen-on-edit)
    const badUbo = await httpJson(
      `${base}/clients/${clientId}/kyc`,
      'PUT',
      { uboInfo: [{ name: 'Bad Pct', ownershipPct: 150 }] },
      { Authorization: `Bearer ${tokenA}` }
    );
    const badKycStatus = await httpJson(
      `${base}/clients/${clientId}/kyc`,
      'PUT',
      { status: 'APPROVED' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const reopenKyc = await httpJson(
      `${base}/clients/${clientId}/kyc`,
      'PUT',
      { riskRating: 'HIGH' },
      { Authorization: `Bearer ${tokenA}` }
    );
    record(
      'kyc_ubo_validation_and_reopen_on_edit',
      badUbo.status === 400 &&
        badKycStatus.status === 400 &&
        reopenKyc.status === 200 &&
        reopenKyc.json?.data?.status === 'IN_REVIEW' &&
        reopenKyc.json?.data?.reopenedFromApproved === true,
      `badUbo=${badUbo.status}, badStatus=${badKycStatus.status}, reopened=${reopenKyc.json?.data?.status}`
    );

    // 7. Module 03 Engagement validation, PATCH & status lifecycle
    const badFee = await httpJson(
      `${base}/engagements`,
      'POST',
      { clientId, title: 'Bad Fee', feeStructure: 'FREE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const badBudget = await httpJson(
      `${base}/engagements`,
      'POST',
      { clientId, title: 'Bad Budget', budgetMinor: -100 },
      { Authorization: `Bearer ${tokenA}` }
    );
    const badDates = await httpJson(
      `${base}/engagements`,
      'POST',
      { clientId, title: 'Bad Dates', startDate: '2026-06-01', endDate: '2026-05-01' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const patchEng = await httpJson(
      `${base}/engagements/${engId}`,
      'PATCH',
      { title: 'FY2026 UAE Corporate Tax & VAT (Updated)', budgetMinor: 18000000, deliverables: [{ name: 'CIT Return' }] },
      { Authorization: `Bearer ${tokenA}` }
    );
    const engArchive = await httpJson(
      `${base}/engagements/${engId}/status`,
      'POST',
      { status: 'ARCHIVED' },
      { Authorization: `Bearer ${tokenA}` }
    );
    const engReopen = await httpJson(
      `${base}/engagements/${engId}/status`,
      'POST',
      { status: 'ACTIVE' },
      { Authorization: `Bearer ${tokenA}` }
    );
    record(
      'engagement_validation_patch_and_status_lifecycle',
      badFee.status === 400 &&
        badBudget.status === 400 &&
        badDates.status === 400 &&
        patchEng.status === 200 &&
        patchEng.json?.data?.budgetMinor === 18000000 &&
        engArchive.status === 200 &&
        engReopen.status === 409,
      `badFee=${badFee.status}, badBudget=${badBudget.status}, badDates=${badDates.status}, patch=${patchEng.status}, reopen=${engReopen.status}`
    );
  } finally {
    server.close();
    store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevBootstrap === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = prevBootstrap;
    if (prevAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = prevAllowSuper;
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
