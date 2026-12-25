import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import express from 'express';
import {
  SqlitePlatformStore,
  SEEDED_TENANT_A,
  SEEDED_ENTITY_AE,
} from '../../apps/api/src/persistence/SqlitePlatformStore';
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
  opts: { token?: string; body?: any } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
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

async function login(baseUrl: string, email: string, password: string) {
  const res = await api(baseUrl, 'POST', '/auth/login', { body: { email, password } });
  return res.json?.data?.accessToken as string | undefined;
}

export async function runTaxComplianceAiPersistenceTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-taxcomp-test-'));
  const password = `TaxComp!${Math.random().toString(36).slice(2)}9Z`;
  const origDemoPw = process.env.DEMO_USER_PASSWORD;
  const origNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'test';
  process.env.DEMO_USER_PASSWORD = password;

  const store = new SqlitePlatformStore(path.join(tmpDir, 'taxcomp.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    console.log('\nTax, Compliance & AI Persistence Regression Tests\n');

    const unauthAsm = await api(baseUrl, 'GET', `/tax-assessments?legalEntityId=${SEEDED_ENTITY_AE}`);
    check('Tax assessments require authentication', unauthAsm.status === 401, `status=${unauthAsm.status}`);
    const unauthLogs = await api(baseUrl, 'GET', '/ai/logs');
    check('AI operation logs require authentication', unauthLogs.status === 401, `status=${unauthLogs.status}`);
    const unauthReg = await api(baseUrl, 'GET', '/regulatory/sources');
    check('Regulatory sources require authentication', unauthReg.status === 401, `status=${unauthReg.status}`);

    const accountantToken = await login(baseUrl, 'accountant@gccholdings.demo', password);
    const directorToken = await login(baseUrl, 'director@gccholdings.demo', password);
    const consultantToken = await login(baseUrl, 'consultant.ae@advisory.demo', password);
    const auditorToken = await login(baseUrl, 'auditor@gccholdings.demo', password);
    const superToken = await login(baseUrl, 'superadmin@gccholdings.demo', password);

    check('Accountant can authenticate for tax tests', Boolean(accountantToken));
    check('Tax Director can authenticate for tax tests', Boolean(directorToken));
    check('Entity consultant can authenticate for tax tests', Boolean(consultantToken));
    check('Auditor can authenticate for tax tests', Boolean(auditorToken));
    check('Super Admin can authenticate for tax tests', Boolean(superToken));

    // --- Tax assessment lifecycle (DRAFT → DATA_COLLECTED → CALCULATED → APPROVED → FILING_PREPARED → FILED) ---
    const createAsm = await api(baseUrl, 'POST', '/tax-assessments', {
      token: accountantToken,
      body: { legalEntityId: SEEDED_ENTITY_AE, taxType: 'VAT', taxPeriod: '2026-Q4' },
    });
    const asmId = createAsm.json?.data?.id as string | undefined;
    check('VAT assessment draft is persisted', createAsm.status === 201 && createAsm.json?.data?.status === 'DRAFT' && Boolean(asmId), `status=${createAsm.status}`);

    const collect = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/collect-data`, {
      token: accountantToken,
      body: { taxableAmount: 250000, deductibleInputTax: 12500, currency: 'AED' },
    });
    check('Assessment data collection persists input snapshot', collect.status === 200 && collect.json?.data?.status === 'DATA_COLLECTED', `status=${collect.status}`);

    const calc = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/calculate`, { token: accountantToken });
    check(
      'Server-side tax calculation produces a rule-versioned result',
      calc.status === 200 && calc.json?.data?.status === 'CALCULATED' && Boolean(calc.json?.data?.ruleVersion) && typeof calc.json?.data?.calculationResult?.netTaxPayableMinor === 'number',
      `status=${calc.status}`
    );

    const accountantApprove = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/review`, {
      token: accountantToken,
      body: { decision: 'APPROVED' },
    });
    check('Calculator cannot approve own assessment (missing tax.review)', accountantApprove.status === 403, `status=${accountantApprove.status}`);

    const selfApprove = await api(baseUrl, 'POST', `/tax-assessments`, {
      token: directorToken,
      body: { legalEntityId: SEEDED_ENTITY_AE, taxType: 'VAT', taxPeriod: '2026-Q4' },
    });
    const selfAsmId = selfApprove.json?.data?.id as string | undefined;
    await api(baseUrl, 'POST', `/tax-assessments/${selfAsmId}/collect-data`, {
      token: directorToken,
      body: { taxableAmount: 100000, deductibleInputTax: 0, currency: 'AED' },
    });
    await api(baseUrl, 'POST', `/tax-assessments/${selfAsmId}/calculate`, { token: directorToken });
    const directorSelfApprove = await api(baseUrl, 'POST', `/tax-assessments/${selfAsmId}/review`, {
      token: directorToken,
      body: { decision: 'APPROVED' },
    });
    check('Assessment creator cannot approve own assessment (SoD)', directorSelfApprove.status === 403 && directorSelfApprove.json?.error?.code === 'SOD_VIOLATION', `status=${directorSelfApprove.status}`);

    const approve = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/review`, {
      token: directorToken,
      body: { decision: 'APPROVED', note: 'Figures verified against trial balance.' },
    });
    check('Independent reviewer can approve a calculated assessment', approve.status === 200 && approve.json?.data?.status === 'APPROVED', `status=${approve.status}`);

    const earlyFiling = await api(baseUrl, 'POST', `/tax-assessments/${selfAsmId}/prepare-filing`, { token: directorToken, body: {} });
    check('Unapproved assessment cannot prepare filing', earlyFiling.status === 409 && earlyFiling.json?.error?.code === 'APPROVAL_REQUIRED', `status=${earlyFiling.status}`);

    const prepare = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/prepare-filing`, {
      token: directorToken,
      body: { dueDate: '2027-01-28' },
    });
    const obligationId = prepare.json?.data?.complianceObligationId as string | undefined;
    check('Approved assessment prepares filing and spawns compliance obligation', prepare.status === 200 && prepare.json?.data?.status === 'FILING_PREPARED' && Boolean(obligationId), `status=${prepare.status}`);

    const recordNoRefs = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/record-filing`, {
      token: directorToken,
      body: { outcome: 'ACCEPTED' },
    });
    check('Filing outcome requires authority references', recordNoRefs.status === 400 && recordNoRefs.json?.error?.code === 'FILING_REFERENCE_REQUIRED', `status=${recordNoRefs.status}`);

    const record = await api(baseUrl, 'POST', `/tax-assessments/${asmId}/record-filing`, {
      token: directorToken,
      body: { filingReference: 'FTA-VAT-2026Q4-001', authorityAckRef: 'ACK-778812', outcome: 'ACCEPTED' },
    });
    check('Accepted filing outcome is persisted with references', record.status === 200 && record.json?.data?.status === 'FILED' && record.json?.data?.filingReference === 'FTA-VAT-2026Q4-001', `status=${record.status}`);

    const asmList = await api(baseUrl, 'GET', `/tax-assessments?legalEntityId=${SEEDED_ENTITY_AE}`, { token: auditorToken });
    const asmRows = asmList.json?.data?.assessments || [];
    check(
      'Assessment register reflects the full persisted lifecycle',
      asmList.status === 200 && asmRows.some((a: any) => a.id === asmId && a.status === 'FILED' && a.filingReference === 'FTA-VAT-2026Q4-001'),
      `status=${asmList.status}`
    );

    const obligations = await api(baseUrl, 'GET', '/compliance/obligations', { token: auditorToken });
    const oblRows = obligations.json?.data || [];
    const linkedObl = oblRows.find((o: any) => o.id === obligationId);
    check(
      'Linked compliance obligation is marked FILED after accepted outcome',
      obligations.status === 200 && linkedObl?.status === 'FILED' && linkedObl?.filing_reference === 'FTA-VAT-2026Q4-001',
      `status=${obligations.status}`
    );

    // --- Compliance obligation manual lifecycle (SoD + filing reference enforcement) ---
    const createObl = await api(baseUrl, 'POST', '/compliance/obligations', {
      token: accountantToken,
      body: { legalEntityId: SEEDED_ENTITY_AE, taxType: 'VAT', obligationName: 'Manual VAT Return 2026-Q4', periodCode: '2026-Q4', dueDate: '2027-01-28' },
    });
    const manualOblId = createObl.json?.data?.id as string | undefined;
    check('Manual compliance obligation is persisted', createObl.status === 201 && Boolean(manualOblId), `status=${createObl.status}`);

    const createObl2 = await api(baseUrl, 'POST', '/compliance/obligations', {
      token: directorToken,
      body: { legalEntityId: SEEDED_ENTITY_AE, taxType: 'CIT', obligationName: 'Director CIT Filing 2026', periodCode: '2026', dueDate: '2027-09-30' },
    });
    const manualObl2Id = createObl2.json?.data?.id as string | undefined;
    const oblSelfApprove = await api(baseUrl, 'POST', `/compliance/obligations/${manualObl2Id}/transition`, {
      token: directorToken,
      body: { status: 'APPROVED' },
    });
    check('Obligation creator cannot approve own filing (SoD)', oblSelfApprove.status === 403 && oblSelfApprove.json?.error?.code === 'SOD_VIOLATION', `status=${oblSelfApprove.status}`);

    const oblFileNoRef = await api(baseUrl, 'POST', `/compliance/obligations/${manualOblId}/transition`, {
      token: directorToken,
      body: { status: 'FILED' },
    });
    check('Marking obligation FILED requires a filing reference', oblFileNoRef.status === 400 && oblFileNoRef.json?.error?.code === 'FILING_REFERENCE_REQUIRED', `status=${oblFileNoRef.status}`);

    const oblApprove = await api(baseUrl, 'POST', `/compliance/obligations/${manualOblId}/transition`, {
      token: directorToken,
      body: { status: 'APPROVED' },
    });
    check('Independent reviewer can approve a compliance obligation', oblApprove.status === 200 && oblApprove.json?.data?.status === 'APPROVED', `status=${oblApprove.status}`);

    const oblFile = await api(baseUrl, 'POST', `/compliance/obligations/${manualOblId}/transition`, {
      token: directorToken,
      body: { status: 'FILED', filingReference: 'FTA-VAT-MANUAL-001' },
    });
    check('Approved obligation can be filed with reference', oblFile.status === 200 && oblFile.json?.data?.status === 'FILED', `status=${oblFile.status}`);

    // --- Regulatory intelligence lifecycle (DETECTED → ANALYSED → REVIEWED → APPROVED → PUBLISHED) ---
    const consultantCreateReg = await api(baseUrl, 'POST', '/regulatory/sources', {
      token: consultantToken,
      body: {
        sourceCode: 'REG-AE-VAT-TEST',
        authorityName: 'Federal Tax Authority',
        country: 'AE',
        taxArea: 'VAT',
        decreeOrLawNumber: 'FTA/DEC/2026/TEST',
        gazetteUrl: 'https://tax.gov.ae/gazette/test.pdf',
        publicationDate: '2026-12-01',
        effectiveDate: '2027-01-01',
        version: '2.0',
        summaryEn: 'Test regulatory amendment for persistence regression.',
      },
    });
    check('Consultant without tax rules permission cannot register sources', consultantCreateReg.status === 403, `status=${consultantCreateReg.status}`);

    const createReg = await api(baseUrl, 'POST', '/regulatory/sources', {
      token: directorToken,
      body: {
        sourceCode: 'REG-AE-VAT-TEST',
        authorityName: 'Federal Tax Authority',
        country: 'AE',
        taxArea: 'VAT',
        decreeOrLawNumber: 'FTA/DEC/2026/TEST',
        gazetteUrl: 'https://tax.gov.ae/gazette/test.pdf',
        publicationDate: '2026-12-01',
        effectiveDate: '2027-01-01',
        version: '2.0',
        summaryEn: 'Test regulatory amendment for persistence regression.',
      },
    });
    const regId = createReg.json?.data?.id as string | undefined;
    check('Regulatory source enters as DETECTED/UNVERIFIED (never auto-activated)', createReg.status === 201 && createReg.json?.data?.reviewStatus === 'DETECTED' && createReg.json?.data?.autoActivatedStatutoryRule === false, `status=${createReg.status}`);

    const assessReg = await api(baseUrl, 'POST', `/regulatory/sources/${regId}/assess`, { token: directorToken, body: {} });
    check('Impact assessment persists affected entity/rule counts', assessReg.status === 201 && Number(assessReg.json?.data?.affectedEntityCount) >= 1 && Array.isArray(assessReg.json?.data?.affectedRuleIds), `status=${assessReg.status}`);

    const regReviewed = await api(baseUrl, 'POST', `/regulatory/sources/${regId}/transition`, {
      token: directorToken,
      body: { targetStatus: 'REVIEWED' },
    });
    check('Director can mark regulatory source REVIEWED', regReviewed.status === 200 && regReviewed.json?.data?.reviewStatus === 'REVIEWED', `status=${regReviewed.status}`);

    const regSelfApprove = await api(baseUrl, 'POST', `/regulatory/sources/${regId}/transition`, {
      token: directorToken,
      body: { targetStatus: 'APPROVED' },
    });
    check('Source ingestor cannot approve own regulatory update (SoD)', regSelfApprove.status === 403 && regSelfApprove.json?.error?.code === 'SOD_VIOLATION', `status=${regSelfApprove.status}`);

    const regApprove = await api(baseUrl, 'POST', `/regulatory/sources/${regId}/transition`, {
      token: superToken,
      body: { targetStatus: 'APPROVED' },
    });
    check('Independent approver can approve regulatory update', regApprove.status === 200 && regApprove.json?.data?.reviewStatus === 'APPROVED', `status=${regApprove.status}`);

    const earlyPublish = await api(baseUrl, 'POST', `/regulatory/sources/REG-NONEXIST/transition`, {
      token: superToken,
      body: { targetStatus: 'PUBLISHED' },
    });
    check('Unknown regulatory source is rejected', earlyPublish.status === 404, `status=${earlyPublish.status}`);

    const regPublish = await api(baseUrl, 'POST', `/regulatory/sources/${regId}/transition`, {
      token: superToken,
      body: { targetStatus: 'PUBLISHED' },
    });
    check('Approved regulatory source can be published', regPublish.status === 200 && regPublish.json?.data?.reviewStatus === 'PUBLISHED', `status=${regPublish.status}`);

    const regList = await api(baseUrl, 'GET', '/regulatory/sources?country=AE', { token: auditorToken });
    const regRows = regList.json?.data?.sources || [];
    check(
      'Regulatory register reflects published lifecycle',
      regList.status === 200 && regRows.some((s: any) => s.sourceCode === 'REG-AE-VAT-TEST' && s.reviewStatus === 'PUBLISHED'),
      `status=${regList.status}`
    );

    // --- AI operation telemetry surface used by the AI Employees view ---
    const accountantLogs = await api(baseUrl, 'GET', '/ai/logs', { token: accountantToken });
    check('Accountant without audit.read cannot read AI logs', accountantLogs.status === 403, `status=${accountantLogs.status}`);
    const auditorLogs = await api(baseUrl, 'GET', '/ai/logs?limit=25', { token: auditorToken });
    check('Auditor can read tenant AI operation logs', auditorLogs.status === 200 && Array.isArray(auditorLogs.json?.data?.logs), `status=${auditorLogs.status}`);

    // --- Audit trail integrity ---
    const audit = await api(baseUrl, 'GET', '/audit', { token: superToken });
    const auditText = JSON.stringify(audit.json?.data || []);
    check(
      'Tax, compliance and regulatory actions are written to the tenant audit trail',
      audit.status === 200 &&
        auditText.includes('TAX_ASSESSMENT_CREATED') &&
        auditText.includes('TAX_ASSESSMENT_APPROVED') &&
        auditText.includes('TAX_FILING_OUTCOME_RECORDED') &&
        auditText.includes('COMPLIANCE_FILED') &&
        auditText.includes('REGULATORY_IMPACT_ASSESSED') &&
        auditText.includes('REGULATORY_PUBLISHED'),
      `status=${audit.status}`
    );

    const verify = await api(baseUrl, 'GET', '/audit/verify', { token: superToken });
    check('Tenant audit chain verifies after tax/compliance/AI operations', verify.status === 200 && verify.json?.data?.isValid === true, `status=${verify.status}`);
  } finally {
    if (server) {
      server.closeAllConnections?.();
      server.close();
    }
    if (store?.db) store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (origDemoPw === undefined) delete process.env.DEMO_USER_PASSWORD; else process.env.DEMO_USER_PASSWORD = origDemoPw;
    if (origNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = origNodeEnv;
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  return { passed, failed, results: results.map((r) => ({ name: r.name, status: r.ok ? 'PASSED' : 'FAILED', details: r.detail })) };
}
