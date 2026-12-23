import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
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

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-mto-test-'));
  const dbPath = path.join(tmpDir, 'mto.db');
  const vaultDir = path.join(tmpDir, 'vault');
  const bootstrapSecret = `bs_${crypto.randomBytes(16).toString('hex')}`;
  const bootstrapPassword = `StrongBoot!${crypto.randomBytes(6).toString('hex')}`;
  const origBoot = process.env.BOOTSTRAP_SECRET;
  const origNodeEnv = process.env.NODE_ENV;
  process.env.BOOTSTRAP_SECRET = bootstrapSecret;
  process.env.NODE_ENV = 'development';

  const store = new SqlitePlatformStore(dbPath, vaultDir);
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  console.log('\nMulti-Tenancy & Organization Management Integration Tests\n');

  try {
    // 0. Bootstrap platform to unlock seeded SUPER_ADMIN
    const bootRes = await api(baseUrl, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': bootstrapSecret },
      body: { password: bootstrapPassword },
    });
    check('Bootstrap initializes seeded platform users', bootRes.status === 200, `status=${bootRes.status}`);

    // Find seeded SUPER_ADMIN email
    const superRow = store.db
      .prepare(
        `SELECT u.email FROM e2e_users u
         JOIN e2e_memberships m ON m.user_id = u.id
         WHERE m.role_code = 'SUPER_ADMIN' AND m.is_active = 1 LIMIT 1`
      )
      .get() as { email: string } | undefined;
    check('Seeded SUPER_ADMIN account exists', Boolean(superRow?.email), `email=${superRow?.email}`);

    const superLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: superRow!.email, password: bootstrapPassword },
    });
    const superToken = superLogin.json?.data?.accessToken as string;
    check('SUPER_ADMIN signs in with RS256 token', superLogin.status === 200 && Boolean(superToken), `status=${superLogin.status}`);

    // 1. Public self-service organization registration
    const weakPw = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'WEAK-ORG',
        tenantName: 'Weak Password Co',
        operatingModel: 'SELF_SERVICE_CORPORATE',
        primaryCountry: 'AE',
        adminName: 'Test Admin',
        adminEmail: 'weak@example.demo',
        adminPassword: 'short',
      },
    });
    check('Register rejects weak password (<12 chars)', weakPw.status === 400 && weakPw.json?.error?.code === 'WEAK_PASSWORD', `status=${weakPw.status}`);

    const invalidModel = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'BAD-MODEL',
        tenantName: 'Bad Model Co',
        operatingModel: 'UNKNOWN_MODEL',
        primaryCountry: 'AE',
        adminName: 'Test Admin',
        adminEmail: 'badmodel@example.demo',
        adminPassword: 'SecurePassword#2026',
      },
    });
    check('Register rejects invalid operating model', invalidModel.status === 400 && invalidModel.json?.error?.code === 'INVALID_OPERATING_MODEL', `status=${invalidModel.status}`);

    const orgAReg = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'ALNOOR-GRP',
        tenantName: 'Al Noor Industrial Holdings',
        operatingModel: 'SELF_SERVICE_CORPORATE',
        primaryCountry: 'AE',
        adminName: 'Amina Al Mansoori',
        adminEmail: 'amina@alnoor.demo',
        adminPassword: 'AminaStrong#2026!',
      },
    });
    const orgAId = orgAReg.json?.data?.tenant?.id as string;
    const orgACompanyId = orgAReg.json?.data?.defaultCompanyId as string;
    check(
      'Register creates isolated SELF_SERVICE_CORPORATE tenant + COMPANY_ADMIN + default company',
      orgAReg.status === 201 && Boolean(orgAId) && Boolean(orgACompanyId) && orgAReg.json?.data?.adminUser?.role === 'COMPANY_ADMIN',
      `status=${orgAReg.status}`
    );

    const orgBReg = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'GULF-TAX-PRO',
        tenantName: 'Gulf Tax Advisory Practice',
        operatingModel: 'CONSULTANCY',
        primaryCountry: 'SA',
        adminName: 'Tariq Al Harbi',
        adminEmail: 'tariq@gulftax.demo',
        adminPassword: 'TariqStrong#2026!',
      },
    });
    const orgBId = orgBReg.json?.data?.tenant?.id as string;
    check(
      'Register creates isolated CONSULTANCY tenant with SAR currency default',
      orgBReg.status === 201 && orgBReg.json?.data?.tenant?.defaultCurrency === 'SAR',
      `status=${orgBReg.status}, currency=${orgBReg.json?.data?.tenant?.defaultCurrency}`
    );

    const dupCode = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'ALNOOR-GRP',
        tenantName: 'Duplicate Attempt',
        operatingModel: 'SELF_SERVICE_CORPORATE',
        primaryCountry: 'AE',
        adminName: 'Dup User',
        adminEmail: 'dup@alnoor.demo',
        adminPassword: 'DupStrong#2026!',
      },
    });
    check('Register rejects duplicate tenantCode (409)', dupCode.status === 409 && dupCode.json?.error?.code === 'TENANT_CODE_EXISTS', `status=${dupCode.status}`);

    const dupEmail = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'NEW-UNIQUE',
        tenantName: 'New Unique Co',
        operatingModel: 'SELF_SERVICE_CORPORATE',
        primaryCountry: 'AE',
        adminName: 'Amina Again',
        adminEmail: 'amina@alnoor.demo',
        adminPassword: 'DupEmail#2026!',
      },
    });
    check('Register rejects duplicate admin email (409)', dupEmail.status === 409 && dupEmail.json?.error?.code === 'EMAIL_ALREADY_EXISTS', `status=${dupEmail.status}`);

    // Sign in as Org A & Org B admins
    const loginA = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'amina@alnoor.demo', password: 'AminaStrong#2026!' },
    });
    const tokenA = loginA.json?.data?.accessToken as string;
    check('Org A COMPANY_ADMIN signs in', loginA.status === 200 && Boolean(tokenA));

    const loginB = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'tariq@gulftax.demo', password: 'TariqStrong#2026!' },
    });
    const tokenB = loginB.json?.data?.accessToken as string;
    check('Org B COMPANY_ADMIN signs in', loginB.status === 200 && Boolean(tokenB));

    // 2. Organization profile read & update
    const curA = await api(baseUrl, 'GET', '/organizations/current', { token: tokenA });
    check(
      'GET /organizations/current returns Org A counts and metadata',
      curA.status === 200 && curA.json?.data?.tenantCode === 'ALNOOR-GRP' && curA.json?.data?.counts?.companies === 1,
      `status=${curA.status}`
    );

    const updA = await api(baseUrl, 'PATCH', '/organizations/current', {
      token: tokenA,
      body: {
        tenantName: 'Al Noor Industrial Holdings PJSC',
        defaultLocale: 'ar',
        retentionYears: 12,
        website: 'https://alnoor.example',
      },
    });
    check(
      'PATCH /organizations/current updates allowed org settings',
      updA.status === 200 && updA.json?.data?.tenantName === 'Al Noor Industrial Holdings PJSC' && updA.json?.data?.defaultLocale === 'ar',
      `status=${updA.status}`
    );

    const badWeb = await api(baseUrl, 'PATCH', '/organizations/current', {
      token: tokenA,
      body: { website: 'javascript:alert(1)' },
    });
    check('PATCH /organizations/current rejects non-http website', badWeb.status === 400 && badWeb.json?.error?.code === 'INVALID_WEBSITE', `status=${badWeb.status}`);

    // Non-admin cannot view /organizations/all or suspend tenants
    const nonSuperAll = await api(baseUrl, 'GET', '/organizations/all', { token: tokenA });
    check('COMPANY_ADMIN blocked from GET /organizations/all (403)', nonSuperAll.status === 403, `status=${nonSuperAll.status}`);

    // 3. Company & Legal Entity hierarchy CRUD + cycle detection + archive protection
    const cmp2 = await api(baseUrl, 'POST', '/companies', {
      token: tokenA,
      body: { companyCode: 'ALNOOR-OPS', nameEn: 'Al Noor Operations', baseCurrency: 'AED' },
    });
    const cmp2Id = cmp2.json?.data?.id as string;
    check('POST /companies creates subsidiary group in Org A', cmp2.status === 201 && Boolean(cmp2Id));

    const linkCmp = await api(baseUrl, 'PATCH', `/companies/${cmp2Id}`, {
      token: tokenA,
      body: { parentCompanyId: orgACompanyId },
    });
    check('PATCH /companies/:id sets parent company', linkCmp.status === 200 && linkCmp.json?.data?.parentCompanyId === orgACompanyId);

    const cycleCmp = await api(baseUrl, 'PATCH', `/companies/${orgACompanyId}`, {
      token: tokenA,
      body: { parentCompanyId: cmp2Id },
    });
    check('PATCH /companies/:id rejects circular parent-child hierarchy (409)', cycleCmp.status === 409 && cycleCmp.json?.error?.code === 'HIERARCHY_CYCLE', `status=${cycleCmp.status}`);

    const entParent = await api(baseUrl, 'POST', '/entities', {
      token: tokenA,
      body: {
        companyId: cmp2Id,
        countryCode: 'AE',
        legalNameEn: 'Al Noor Holding LLC',
        crNumber: 'CR-AE-1001',
        taxNumber: '100200300400003',
      },
    });
    const entParentId = entParent.json?.data?.id as string;
    check('POST /entities creates parent legal entity', entParent.status === 201 && Boolean(entParentId));

    const entChild = await api(baseUrl, 'POST', '/entities', {
      token: tokenA,
      body: {
        companyId: cmp2Id,
        countryCode: 'AE',
        legalNameEn: 'Al Noor Free Zone FZCO',
        crNumber: 'CR-AE-1002',
      },
    });
    const entChildId = entChild.json?.data?.id as string;
    const updChild = await api(baseUrl, 'PATCH', `/entities/${entChildId}`, {
      token: tokenA,
      body: { parentEntityId: entParentId, entityType: 'FREE_ZONE', isFreeZone: true, isQfzp: true },
    });
    check(
      'PATCH /entities/:id sets parentEntityId, FREE_ZONE, and QFZP',
      updChild.status === 200 && updChild.json?.data?.parentEntityId === entParentId && updChild.json?.data?.isQfzp === true
    );

    const cycleEnt = await api(baseUrl, 'PATCH', `/entities/${entParentId}`, {
      token: tokenA,
      body: { parentEntityId: entChildId },
    });
    check('PATCH /entities/:id rejects circular entity hierarchy (409)', cycleEnt.status === 409 && cycleEnt.json?.error?.code === 'HIERARCHY_CYCLE');

    const delBlocked = await api(baseUrl, 'DELETE', `/companies/${cmp2Id}`, { token: tokenA });
    check('DELETE /companies/:id blocks archive when active entities exist (409)', delBlocked.status === 409 && delBlocked.json?.error?.code === 'COMPANY_HAS_ACTIVE_ENTITIES');

    // 4. Branches & Departments CRUD + cross-tenant FK guard + deactivation guard
    const brRes = await api(baseUrl, 'POST', '/branches', {
      token: tokenA,
      body: {
        legalEntityId: entParentId,
        branchCode: 'DXB-HQ',
        nameEn: 'Dubai Headquarters',
        city: 'Dubai',
      },
    });
    const branchId = brRes.json?.data?.id as string;
    check('POST /branches creates branch under legal entity', brRes.status === 201 && Boolean(branchId));

    const deptRes = await api(baseUrl, 'POST', '/departments', {
      token: tokenA,
      body: {
        legalEntityId: entParentId,
        branchId,
        departmentCode: 'TAX-GOV',
        nameEn: 'Group Tax & Governance',
        costCenter: 'CC-100',
      },
    });
    const deptId = deptRes.json?.data?.id as string;
    check('POST /departments creates department linked to branch', deptRes.status === 201 && Boolean(deptId));

    const brBlock = await api(baseUrl, 'DELETE', `/branches/${branchId}`, { token: tokenA });
    check('DELETE /branches/:id blocks deactivation with active departments (409)', brBlock.status === 409 && brBlock.json?.error?.code === 'BRANCH_HAS_ACTIVE_DEPARTMENTS');

    const deptOff = await api(baseUrl, 'DELETE', `/departments/${deptId}`, { token: tokenA });
    check('DELETE /departments/:id deactivates department', deptOff.status === 200 && deptOff.json?.data?.status === 'INACTIVE');

    const brOff = await api(baseUrl, 'DELETE', `/branches/${branchId}`, { token: tokenA });
    check('DELETE /branches/:id succeeds after department deactivation', brOff.status === 200 && brOff.json?.data?.status === 'INACTIVE');

    // Cross-tenant isolation checks (Org B tries to access/mutate Org A records)
    const crossCmp = await api(baseUrl, 'PATCH', `/companies/${cmp2Id}`, {
      token: tokenB,
      body: { nameEn: 'Hijacked Name' },
    });
    check('Cross-tenant PATCH /companies/:id denied (404)', crossCmp.status === 404);

    const crossEnt = await api(baseUrl, 'GET', `/entities/${entParentId}`, { token: tokenB });
    check('Cross-tenant GET /entities/:id denied (403/404)', crossEnt.status === 403 || crossEnt.status === 404, `status=${crossEnt.status}`);

    const crossDept = await api(baseUrl, 'POST', '/departments', {
      token: tokenB,
      body: {
        branchId,
        departmentCode: 'EVIL-DEPT',
        nameEn: 'Evil Cross-Tenant Dept',
      },
    });
    check('Cross-tenant branch FK rejected on POST /departments (403)', crossDept.status === 403 && crossDept.json?.error?.code === 'CROSS_TENANT_ACCESS_DENIED');

    const crossSwitch = await api(baseUrl, 'POST', '/organizations/switch', {
      token: tokenB,
      body: { tenantId: orgAId },
    });
    check('Cross-tenant /organizations/switch without membership denied (403)', crossSwitch.status === 403 && crossSwitch.json?.error?.code === 'MEMBERSHIP_REQUIRED');

    // 5. Invitation lifecycle (hash-only storage, accept, multi-org switch, revoke)
    const invCreate = await api(baseUrl, 'POST', '/organizations/invitations', {
      token: tokenA,
      body: {
        email: 'tariq@gulftax.demo',
        fullName: 'Tariq Al Harbi',
        roleCode: 'ACCOUNTANT',
        jurisdictionCode: 'AE',
        scopeType: 'ALL_TENANT',
      },
    });
    const invId = invCreate.json?.data?.id as string;
    const rawInviteToken = invCreate.json?.data?.inviteToken as string;
    check('POST /organizations/invitations returns one-time raw token', invCreate.status === 201 && Boolean(rawInviteToken));

    const storedInvRow = store.db
      .prepare(`SELECT token_hash FROM e2e_organization_invitations WHERE id = ?`)
      .get(invId) as { token_hash: string };
    check('Invitation token is stored hashed (never plaintext)', Boolean(storedInvRow?.token_hash) && storedInvRow.token_hash !== rawInviteToken);

    const invList = await api(baseUrl, 'GET', '/organizations/invitations', { token: tokenA });
    check(
      'GET /organizations/invitations never leaks token_hash or inviteToken',
      invList.status === 200 && !invList.text.includes(rawInviteToken) && !invList.text.includes(storedInvRow.token_hash)
    );

    const invWrongUser = await api(baseUrl, 'POST', '/organizations/invitations/accept', {
      token: tokenA,
      body: { inviteToken: rawInviteToken },
    });
    check('Invitation accept rejects email mismatch (403)', invWrongUser.status === 403 && invWrongUser.json?.error?.code === 'INVITATION_EMAIL_MISMATCH');

    const invAccept = await api(baseUrl, 'POST', '/organizations/invitations/accept', {
      token: tokenB,
      body: { inviteToken: rawInviteToken },
    });
    check('Invited user accepts Org A invitation', invAccept.status === 200 && invAccept.json?.data?.tenantId === orgAId);

    const mineB = await api(baseUrl, 'GET', '/organizations/mine', { token: tokenB });
    check(
      'GET /organizations/mine shows both Org B and Org A memberships',
      mineB.status === 200 && (mineB.json?.data?.organizations || []).length === 2
    );

    const swToA = await api(baseUrl, 'POST', '/organizations/switch', {
      token: tokenB,
      body: { tenantId: orgAId },
    });
    const switchedTokenA = swToA.json?.data?.accessToken as string;
    check(
      'POST /organizations/switch issues new RS256 token scoped to Org A as ACCOUNTANT',
      swToA.status === 200 && Boolean(switchedTokenA) && swToA.json?.data?.user?.tenantId === orgAId && swToA.json?.data?.user?.role === 'ACCOUNTANT'
    );

    // ACCOUNTANT cannot update organization settings
    const accDenied = await api(baseUrl, 'PATCH', '/organizations/current', {
      token: switchedTokenA,
      body: { tenantName: 'Unauthorized Rename' },
    });
    check('ACCOUNTANT denied PATCH /organizations/current (403)', accDenied.status === 403, `status=${accDenied.status}`);

    // Create & revoke pending invitation
    const invRev = await api(baseUrl, 'POST', '/organizations/invitations', {
      token: tokenA,
      body: { email: 'pending.revoke@alnoor.demo', roleCode: 'AUDITOR' },
    });
    const invRevDel = await api(baseUrl, 'DELETE', `/organizations/invitations/${invRev.json?.data?.id}`, { token: tokenA });
    check('DELETE /organizations/invitations/:id revokes pending invite', invRevDel.status === 200 && invRevDel.json?.data?.status === 'REVOKED');

    // Members listing never exposes secrets
    const membersA = await api(baseUrl, 'GET', '/organizations/members', { token: tokenA });
    check(
      'GET /organizations/members returns 2 members without password_hash/mfa_secret',
      membersA.status === 200 &&
        (membersA.json?.data || []).length === 2 &&
        !membersA.text.includes('password_hash') &&
        !membersA.text.includes('mfa_secret')
    );

    // 6. SUPER_ADMIN suspension & reactivation
    const allOrgs = await api(baseUrl, 'GET', '/organizations/all', { token: superToken });
    check(
      'SUPER_ADMIN lists all tenants including newly registered Org A and Org B',
      allOrgs.status === 200 && (allOrgs.json?.data || []).length >= 4
    );

    const suspendA = await api(baseUrl, 'POST', `/organizations/${orgAId}/suspend`, {
      token: superToken,
      body: { reason: 'Routine compliance hold verification' },
    });
    check('SUPER_ADMIN suspends Org A', suspendA.status === 200 && suspendA.json?.data?.status === 'SUSPENDED');

    const afterSuspendCall = await api(baseUrl, 'GET', '/organizations/current', { token: tokenA });
    check(
      'Suspended tenant active token is rejected immediately (401/403)',
      afterSuspendCall.status === 401 || afterSuspendCall.status === 403,
      `status=${afterSuspendCall.status}`
    );

    const afterSuspendLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'amina@alnoor.demo', password: 'AminaStrong#2026!' },
    });
    check(
      'Suspended tenant login blocked with TENANT_SUSPENDED (403)',
      afterSuspendLogin.status === 403 && afterSuspendLogin.json?.error?.code === 'TENANT_SUSPENDED',
      `status=${afterSuspendLogin.status}, code=${afterSuspendLogin.json?.error?.code}`
    );

    const reactivateA = await api(baseUrl, 'POST', `/organizations/${orgAId}/reactivate`, {
      token: superToken,
    });
    check('SUPER_ADMIN reactivates Org A', reactivateA.status === 200 && reactivateA.json?.data?.status === 'ACTIVE');

    const reLoginA = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'amina@alnoor.demo', password: 'AminaStrong#2026!' },
    });
    check('Reactivated tenant admin can sign in again', reLoginA.status === 200 && Boolean(reLoginA.json?.data?.accessToken));

    // 7. Audit chain integrity verification
    const chainA = store.verifyAuditChain(orgAId);
    const chainB = store.verifyAuditChain(orgBId);
    check('Audit hash chain valid for Org A', chainA.isValid === true, JSON.stringify(chainA));
    check('Audit hash chain valid for Org B', chainB.isValid === true, JSON.stringify(chainB));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.db.close();
    if (origBoot === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = origBoot;
    if (origNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = origNodeEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nSUMMARY: ${passed} PASSED, ${failed} FAILED\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
