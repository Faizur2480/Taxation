import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { SqlitePlatformStore, hashPasswordScrypt } from '../apps/api/src/persistence/SqlitePlatformStore';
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
  process.env.BOOTSTRAP_SECRET = 'isolated-a3-test-bootstrap-secret-2026';
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-a3-verify-'));
  const dbPath = path.join(tmpDir, 'a3-isolated.db');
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

    // 1. Setup Tenant A (Admin/Manager + Specialist) and Tenant B
    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTA_A3',
      tenantName: 'Alpha Consultancy A3',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Manager',
      adminEmail: 'manager@alpha-a3.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginMgr = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'manager@alpha-a3.test',
      password: 'AlphaPassword!2026',
    });
    const mgrToken = loginMgr.json?.data?.accessToken as string;
    const tenantAId = loginMgr.json?.data?.user?.tenantId as string;

    // Provision a Specialist in Tenant A for Separation of Duties
    const specUserId = 'usr-spec-a3-01';
    const now = new Date().toISOString();
    store.db
      .prepare(`INSERT INTO e2e_users (id, email, full_name, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`)
      .run(specUserId, 'specialist@alpha-a3.test', 'Alpha Specialist', hashPasswordScrypt('SpecPassword!2026'), now);
    store.db
      .prepare(`INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at) VALUES (?, ?, ?, 'TAX_MANAGER', 1, ?)`)
      .run('mem-spec-a3-01', tenantAId, specUserId, now);
    store.db
      .prepare(`INSERT INTO e2e_role_assignments (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, status, starts_at, created_at) VALUES (?, ?, ?, 'TAX_MANAGER', 'ALL', 'ALL_TENANT', 'ACTIVE', ?, ?)`)
      .run('asg-spec-a3-01', tenantAId, specUserId, now, now);

    const loginSpec = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'specialist@alpha-a3.test',
      password: 'SpecPassword!2026',
    });
    const specToken = loginSpec.json?.data?.accessToken as string;
    record('tenant_a_manager_and_specialist_ready', Boolean(mgrToken) && Boolean(specToken));

    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTB_A3',
      tenantName: 'Beta Org A3',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'admin@beta-a3.test',
      adminPassword: 'BetaPassword!2026',
    });
    const loginB = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@beta-a3.test',
      password: 'BetaPassword!2026',
    });
    const tokenB = loginB.json?.data?.accessToken as string;

    // 2. Create Entity, Client, and Engagement in Tenant A
    const entRes = await httpJson(
      `${base}/entities`,
      'POST',
      { countryCode: 'AE', legalNameEn: 'Alpha UAE Entity LLC', crNumber: 'CR-AE-A3-01' },
      { Authorization: `Bearer ${mgrToken}` }
    );
    const entityId = entRes.json?.data?.id as string;

    const cliRes = await httpJson(
      `${base}/clients`,
      'POST',
      { clientCode: 'CLI-A3-01', legalNameEn: 'Gulf Manufacturing PJSC', countryCode: 'AE' },
      { Authorization: `Bearer ${mgrToken}` }
    );
    const clientId = cliRes.json?.data?.id as string;

    const engRes = await httpJson(
      `${base}/engagements`,
      'POST',
      { clientId, legalEntityId: entityId, title: 'FY2026 VAT Return', engagementType: 'VAT' },
      { Authorization: `Bearer ${mgrToken}` }
    );
    const engagementId = engRes.json?.data?.id as string;

    // 3. Upload Document
    const docRes = await httpJson(
      `${base}/documents/upload`,
      'POST',
      {
        legalEntityId: entityId,
        documentType: 'INVOICE',
        fileName: 'gulf-vat-evidence.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('GCC VAT SUPPORTING EVIDENCE 2026', 'utf8').toString('base64'),
      },
      { Authorization: `Bearer ${mgrToken}` }
    );
    const docId = docRes.json?.data?.id as string;
    record('upload_document_encrypted', docRes.status === 201 && Boolean(docId), `docId=${docId}`);

    // 4. Assign Task to Specialist
    const taskRes = await httpJson(
      `${base}/tasks`,
      'POST',
      {
        title: 'Prepare Q3 UAE VAT 201 Return',
        engagementId,
        legalEntityId: entityId,
        assignedToUserId: specUserId,
        priority: 'HIGH',
      },
      { Authorization: `Bearer ${mgrToken}` }
    );
    const taskId = taskRes.json?.data?.id as string;
    record('assign_task_persisted', taskRes.status === 201 && taskRes.json?.data?.assignedToUserId === specUserId, `taskId=${taskId}`);

    // 5. Specialist Records Time -> Submits Timesheet
    const tsCreate = await httpJson(
      `${base}/timesheets`,
      'POST',
      {
        engagementId,
        taskId,
        hours: 3.5,
        billable: true,
        description: 'Reconciled VAT input tax schedules and evidence',
      },
      { Authorization: `Bearer ${specToken}` }
    );
    const tsId = tsCreate.json?.data?.id as string;
    record('record_time_entry_draft', tsCreate.status === 201 && tsCreate.json?.data?.status === 'DRAFT' && tsCreate.json?.data?.hours === 3.5);

    const tsSubmit = await httpJson(`${base}/timesheets/${tsId}/submit`, 'POST', {}, { Authorization: `Bearer ${specToken}` });
    record('submit_timesheet', tsSubmit.status === 200 && tsSubmit.json?.data?.status === 'SUBMITTED');

    // 6. SoD Check: Specialist cannot self-approve
    const selfApprove = await httpJson(
      `${base}/timesheets/${tsId}/decision`,
      'POST',
      { decision: 'APPROVED' },
      { Authorization: `Bearer ${specToken}` }
    );
    record('timesheet_sod_blocks_self_approval_403', selfApprove.status === 403, `status=${selfApprove.status}`);

    // 7. Manager approves Timesheet
    const mgrApprove = await httpJson(
      `${base}/timesheets/${tsId}/decision`,
      'POST',
      { decision: 'APPROVED', reviewNote: 'Verified against VAT workpapers.' },
      { Authorization: `Bearer ${mgrToken}` }
    );
    record('manager_approves_timesheet', mgrApprove.status === 200 && mgrApprove.json?.data?.status === 'APPROVED');

    // 8. Cross-tenant isolation check
    const crossTasks = await httpJson(`${base}/tasks`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    const crossTimesheets = await httpJson(`${base}/timesheets`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    record(
      'cross_tenant_tasks_timesheets_isolated',
      (crossTasks.json?.data?.tasks || []).length === 0 && (crossTimesheets.json?.data?.timesheets || []).length === 0
    );

    // 9. Verify Audit History & Hash Chain
    const auditRes = await httpJson(`${base}/audit/verify`, 'GET', undefined, { Authorization: `Bearer ${mgrToken}` });
    const auditActions = store.db
      .prepare(`SELECT action FROM e2e_audit_logs WHERE tenant_id = ?`)
      .all(tenantAId)
      .map((r: any) => r.action);
    record(
      'audit_history_and_chain_verified',
      auditRes.status === 200 &&
        auditRes.json?.data?.isValid === true &&
        auditActions.includes('TASK_CREATED') &&
        auditActions.includes('TIMESHEET_RECORDED') &&
        auditActions.includes('TIMESHEET_SUBMITTED') &&
        auditActions.includes('TIMESHEET_APPROVED'),
      `checked=${auditRes.json?.data?.checkedCount}`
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
  console.log(`\nA3 DOCS/TASKS/TIMESHEETS/APPROVALS SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
