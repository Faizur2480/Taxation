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
  process.env.NODE_ENV = 'test';
  process.env.BOOTSTRAP_SECRET = 'isolated-a4-test-bootstrap-secret-2026';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-a4-verify-'));
  const dbPath = path.join(tmpDir, 'a4-isolated.db');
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

    // 1. Tenant A (Preparer + Reviewer) and Tenant B
    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTA_A4',
      tenantName: 'Alpha Holdings A4',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Reviewer',
      adminEmail: 'reviewer@alpha-a4.test',
      adminPassword: 'AlphaPassword!2026',
    });
    const loginRev = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'reviewer@alpha-a4.test',
      password: 'AlphaPassword!2026',
    });
    const revToken = loginRev.json?.data?.accessToken as string;
    const tenantAId = loginRev.json?.data?.user?.tenantId as string;

    const prepUserId = 'usr-prep-a4-01';
    const now = new Date().toISOString();
    store.db
      .prepare(`INSERT INTO e2e_users (id, email, full_name, password_hash, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`)
      .run(prepUserId, 'preparer@alpha-a4.test', 'Alpha Preparer', hashPasswordScrypt('PrepPassword!2026'), now);
    store.db
      .prepare(`INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at) VALUES (?, ?, ?, 'TAX_MANAGER', 1, ?)`)
      .run('mem-prep-a4-01', tenantAId, prepUserId, now);
    store.db
      .prepare(`INSERT INTO e2e_role_assignments (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, status, starts_at, created_at) VALUES (?, ?, ?, 'TAX_MANAGER', 'ALL', 'ALL_TENANT', 'ACTIVE', ?, ?)`)
      .run('asg-prep-a4-01', tenantAId, prepUserId, now, now);

    const loginPrep = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'preparer@alpha-a4.test',
      password: 'PrepPassword!2026',
    });
    const prepToken = loginPrep.json?.data?.accessToken as string;

    await httpJson(`${base}/organizations/register`, 'POST', {
      tenantCode: 'TENANTB_A4',
      tenantName: 'Beta Org A4',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'admin@beta-a4.test',
      adminPassword: 'BetaPassword!2026',
    });
    const loginB = await httpJson(`${base}/auth/login`, 'POST', {
      email: 'admin@beta-a4.test',
      password: 'BetaPassword!2026',
    });
    const tokenB = loginB.json?.data?.accessToken as string;

    // Entity + Evidence Doc in Tenant A
    const entRes = await httpJson(
      `${base}/entities`,
      'POST',
      { countryCode: 'AE', legalNameEn: 'Alpha UAE Operating LLC', crNumber: 'CR-AE-A4-01' },
      { Authorization: `Bearer ${revToken}` }
    );
    const entityId = entRes.json?.data?.id as string;

    const docRes = await httpJson(
      `${base}/documents/upload`,
      'POST',
      {
        legalEntityId: entityId,
        documentType: 'TAX_RETURN',
        fileName: 'uae-vat-2026-q3-workpaper.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('UAE VAT Q3 2026 WORKPAPER', 'utf8').toString('base64'),
      },
      { Authorization: `Bearer ${prepToken}` }
    );
    const docId = docRes.json?.data?.id as string;

    // 2. Create Assessment -> Collect Data -> Calculate (UAE 5% VAT)
    const createAsm = await httpJson(
      `${base}/tax-assessments`,
      'POST',
      { legalEntityId: entityId, taxType: 'VAT', taxPeriod: '2026-Q3' },
      { Authorization: `Bearer ${prepToken}` }
    );
    const asmId = createAsm.json?.data?.id as string;
    record('create_tax_assessment', createAsm.status === 201 && Boolean(asmId), `asmId=${asmId}`);

    const collectRes = await httpJson(
      `${base}/tax-assessments/${asmId}/collect-data`,
      'POST',
      { taxableAmount: 1000000, deductibleInputTax: 12000, currency: 'AED', notes: 'Q3 sales & input VAT' },
      { Authorization: `Bearer ${prepToken}` }
    );
    record('collect_tax_data', collectRes.status === 200 && collectRes.json?.data?.status === 'DATA_COLLECTED');

    const calcRes = await httpJson(
      `${base}/tax-assessments/${asmId}/calculate`,
      'POST',
      {},
      { Authorization: `Bearer ${prepToken}` }
    );
    // 5% of 1,000,000 = 50,000 - 12,000 = 38,000.00 AED
    record(
      'execute_deterministic_calculation',
      calcRes.status === 200 &&
        calcRes.json?.data?.status === 'CALCULATED' &&
        calcRes.json?.data?.calculationResult?.netTaxPayableFormatted === '38000.00',
      `netPayable=${calcRes.json?.data?.calculationResult?.netTaxPayableFormatted}, rule=${calcRes.json?.data?.ruleVersion}`
    );

    // 3. Attach Evidence
    const evRes = await httpJson(
      `${base}/tax-assessments/${asmId}/evidence`,
      'POST',
      { documentId: docId },
      { Authorization: `Bearer ${prepToken}` }
    );
    record('attach_evidence_document', evRes.status === 200 && (evRes.json?.data?.evidenceDocumentIds || []).includes(docId));

    // 4. Review & SoD Enforcement
    const inRevRes = await httpJson(
      `${base}/tax-assessments/${asmId}/review`,
      'POST',
      { decision: 'IN_REVIEW' },
      { Authorization: `Bearer ${prepToken}` }
    );
    record('submit_for_review', inRevRes.status === 200 && inRevRes.json?.data?.status === 'IN_REVIEW');

    const selfApprove = await httpJson(
      `${base}/tax-assessments/${asmId}/review`,
      'POST',
      { decision: 'APPROVED' },
      { Authorization: `Bearer ${prepToken}` }
    );
    record('assessment_sod_blocks_self_approval_403', selfApprove.status === 403, `status=${selfApprove.status}`);

    const revApprove = await httpJson(
      `${base}/tax-assessments/${asmId}/review`,
      'POST',
      { decision: 'APPROVED', note: 'Verified EmaraTax VAT 201 workpapers.' },
      { Authorization: `Bearer ${revToken}` }
    );
    record('reviewer_approves_assessment', revApprove.status === 200 && revApprove.json?.data?.status === 'APPROVED');

    // 5. Prepare Filing -> Record Verified Filing Outcome
    const prepFiling = await httpJson(
      `${base}/tax-assessments/${asmId}/prepare-filing`,
      'POST',
      { dueDate: '2026-10-28' },
      { Authorization: `Bearer ${revToken}` }
    );
    const oblId = prepFiling.json?.data?.complianceObligationId as string;
    record('prepare_filing_creates_obligation', prepFiling.status === 200 && prepFiling.json?.data?.status === 'FILING_PREPARED' && Boolean(oblId));

    const recFiling = await httpJson(
      `${base}/tax-assessments/${asmId}/record-filing`,
      'POST',
      {
        filingReference: 'FTA-VAT201-2026-88421',
        authorityAckRef: 'EMARATAX-ACK-991204',
        outcome: 'ACCEPTED',
      },
      { Authorization: `Bearer ${revToken}` }
    );
    record(
      'record_verified_filing_outcome',
      recFiling.status === 200 && recFiling.json?.data?.status === 'FILED' && recFiling.json?.data?.filingOutcome === 'ACCEPTED'
    );

    // 6. Cross-tenant isolation check
    const crossList = await httpJson(`${base}/tax-assessments`, 'GET', undefined, { Authorization: `Bearer ${tokenB}` });
    const crossCalc = await httpJson(`${base}/tax-assessments/${asmId}/calculate`, 'POST', {}, { Authorization: `Bearer ${tokenB}` });
    record(
      'cross_tenant_assessments_isolated',
      (crossList.json?.data?.assessments || []).length === 0 && crossCalc.status === 404,
      `crossCalc=${crossCalc.status}`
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
  console.log(`\nA4 TAX ASSESSMENT & FILING SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
