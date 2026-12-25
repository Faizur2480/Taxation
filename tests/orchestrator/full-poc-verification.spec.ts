import http from 'node:http';
import crypto from 'node:crypto';
import { DatabaseEngine } from '../../packages/database/src/engine/DatabaseEngine';
import { JwtService } from '../../packages/auth/src/jwt/JwtService';
import { MfaService } from '../../packages/auth/src/mfa/mfaService';
import { hashLegacyPasswordScrypt } from '../../packages/auth/src/providers/LocalAuthProvider';
import { AuthorizationService } from '../../packages/auth/src/rbac/AuthorizationService';
import { ROLE_DEFINITIONS } from '../../packages/auth/src/rbac/roles';
import { AccountingEngine } from '../../packages/accounting-core/src';
import { RiskLifecycleService } from '../../packages/risk-engine/src/lifecycle/RiskLifecycleService';
import { WorkflowEngineService } from '../../packages/workflow-engine/src/engine/WorkflowEngineService';
import { EvidenceGraphService } from '../../packages/evidence-audit/src/graph/EvidenceGraphService';
import { SaudiRulePack } from '../../services/tax-engine/src/rules/sa/SaudiRulePack';
import { OmanRulePack } from '../../services/tax-engine/src/rules/om/OmanRulePack';
import { KuwaitRulePack } from '../../services/tax-engine/src/rules/kw/KuwaitRulePack';
import { QatarRulePack } from '../../services/tax-engine/src/rules/qa/QatarRulePack';
import { UAERulePack } from '../../services/tax-engine/src/rules/ae/UAERulePack';
import { BahrainRulePack } from '../../services/tax-engine/src/rules/bh/BahrainRulePack';

interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function test(suite: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ suite, name, passed: true });
    console.log(`PASS [${suite}] ${name}`);
  } catch (err: any) {
    const detail = err?.message || JSON.stringify(err);
    results.push({ suite, name, passed: false, detail });
    console.error(`FAIL [${suite}] ${name} -> ${detail}`);
  }
}

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function httpReq(
  baseUrl: string,
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; headers: Headers; rawText: string; json: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    signal: AbortSignal.timeout(5000),
  });
  const rawText = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(rawText);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, rawText, json };
}

async function main() {
  const prevAllowLegacy = process.env.ALLOW_LEGACY_V1_AUTH;
  const prevJwtSecret = process.env.JWT_SECRET;
  const testJwtSecret = crypto.randomBytes(32).toString('hex');
  const testPassword = `Test_${crypto.randomBytes(8).toString('hex')}!`;
  process.env.ALLOW_LEGACY_V1_AUTH = 'true';
  process.env.JWT_SECRET = testJwtSecret;

  const db = DatabaseEngine.getInstance();
  const mfaSetup = new MfaService();
  for (const email of ['tariq.mansoor@gccdemoholdings.com', 'fatima.zahra@gccdemoholdings.com', 'cfo@competitorcorp.com']) {
    const user = Array.from(db.users.values()).find((u) => u.email === email);
    if (user) {
      user.passwordHash = hashLegacyPasswordScrypt(testPassword);
      if (email === 'tariq.mansoor@gccdemoholdings.com') {
        user.isMfaEnabled = true;
        user.mfaSecret = mfaSetup.generateSecret(20);
      }
    }
  }

  const { createApiApp } = await import('../../apps/api/src/main');
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const tenant1 = 'a0000000-0000-0000-0000-000000000001';
  const tenant2 = 'a0000000-0000-0000-0000-000000000002';

  let t1DirectorToken = '';
  let t1DirectorRefresh = '';
  let t1AccountantToken = '';
  let t2CfoToken = '';
  let t1TxId = '';
  let t1RiskId = '';
  let t1WorkflowId = '';
  let t1GraphId = '';

  try {
    // =========================================================================
    // 1. HEALTH, READINESS & MIDDLEWARE HARDENING
    // =========================================================================
    await test('Health', 'GET /health returns 200 JSON promptly with truthful POC status', async () => {
      const r = await httpReq(baseUrl, '/health');
      assert(r.status === 200, `Expected 200, got ${r.status}`);
      assert(r.json && typeof r.json.status === 'string', 'Missing status field');
      assert(r.json.database !== 'UP' && r.json.database !== 'OK', `Should not fake DB UP: ${JSON.stringify(r.json)}`);
    });

    await test('Health', 'GET /readiness returns 200 JSON promptly with truthful SQLite persistence status', async () => {
      const r = await httpReq(baseUrl, '/readiness');
      assert(r.status === 200, `Expected 200, got ${r.status}`);
      assert(
        r.json && r.json.checks && r.json.checks.sqlitePersistence === 'OK (SQLITE_WAL)' && r.json.checks.vaultWritable === true,
        `Expected checks.sqlitePersistence='OK (SQLITE_WAL)' and vaultWritable=true: ${JSON.stringify(r.json)}`
      );
    });

    await test('Middleware', 'Malformed JSON returns 400 BAD_REQUEST without stack trace leak', async () => {
      const r = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      assert(r.status === 400, `Expected 400, got ${r.status}`);
      assert(!r.rawText.includes('node_modules') && !r.rawText.includes('SyntaxError'), `Stack trace leaked: ${r.rawText}`);
    });

    await test('Middleware', 'Untrusted x-tenant-id client header is not echoed back in response headers', async () => {
      const r = await httpReq(baseUrl, '/health', {
        headers: { 'x-tenant-id': 'spoofed-tenant-999' },
      });
      assert(r.headers.get('x-tenant-id') !== 'spoofed-tenant-999', 'Untrusted x-tenant-id echoed back');
    });

    // =========================================================================
    // 2. AUTHENTICATION, JWT & RBAC HARDENING (DEF-001, DEF-002, DEF-003, DEF-008, DEF-009)
    // =========================================================================
    await test('Auth', 'DEF-001: Login without password rejected (400)', async () => {
      const r = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'tariq.mansoor@gccdemoholdings.com' }),
      });
      assert(r.status === 400 || r.status === 401, `Expected 400/401, got ${r.status}`);
      assert(!r.json?.data?.accessToken, 'Must not issue token without password');
    });

    await test('Auth', 'DEF-001: Login with wrong password rejected (401)', async () => {
      const r = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'tariq.mansoor@gccdemoholdings.com', password: 'WrongPassword!' }),
      });
      assert(r.status === 401, `Expected 401, got ${r.status}`);
    });

    await test('Auth', 'DEF-001: Login with unknown email rejected (401)', async () => {
      const r = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@nonexistent.example', password: 'AnyPassword123!' }),
      });
      assert(r.status === 401, `Expected 401, got ${r.status}`);
    });

    await test('Auth', 'Valid logins succeed (MFA TOTP challenge verified for Director, direct for Accountant, Tenant 2 MFA-gated)', async () => {
      const mfa = new MfaService();
      const d1Challenge = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'tariq.mansoor@gccdemoholdings.com', password: testPassword }),
      });
      assert(
        d1Challenge.status === 200 && d1Challenge.json?.data?.requiresMfa === true && d1Challenge.json?.data?.mfaChallengeToken,
        `Director MFA challenge expected: ${d1Challenge.status} ${d1Challenge.rawText}`
      );
      const directorUser = Array.from(db.users.values()).find((u) => u.email === 'tariq.mansoor@gccdemoholdings.com');
      assert(Boolean(directorUser?.mfaSecret), 'Director demo user missing mfaSecret');
      const d1Verify = await httpReq(baseUrl, '/api/v1/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken: d1Challenge.json.data.mfaChallengeToken,
          mfaCode: mfa.computeTotpCode(directorUser!.mfaSecret!),
        }),
      });
      assert(d1Verify.status === 200 && d1Verify.json?.data?.accessToken, `Director MFA verify failed: ${d1Verify.status} ${d1Verify.rawText}`);
      t1DirectorToken = d1Verify.json.data.accessToken;
      t1DirectorRefresh = d1Verify.json.data.refreshToken;

      const a1 = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'fatima.zahra@gccdemoholdings.com', password: testPassword }),
      });
      const a1Token = a1.json?.data?.tokens?.accessToken || a1.json?.data?.accessToken;
      assert(a1.status === 200 && a1Token, `Accountant login failed: ${a1.status} ${a1.rawText}`);
      t1AccountantToken = a1Token;

      // Verify Tenant 2 CFO login is MFA-gated (also documents seeded users lacking mfaSecret)
      const c2 = await httpReq(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'cfo@competitorcorp.com', password: testPassword }),
      });
      assert(c2.status === 200 && c2.json?.data?.requiresMfa === true, `Tenant 2 CFO MFA gate expected: ${c2.status} ${c2.rawText}`);

      // Mint authentic signed Tenant 2 JWT for HTTP cross-tenant isolation testing
      const c2User = Array.from(db.users.values()).find((u) => u.email === 'cfo@competitorcorp.com')!;
      t2CfoToken = new JwtService().sign({
        sub: c2User.id,
        email: c2User.email,
        fullName: c2User.fullName,
        tenantId: tenant2,
        roles: ['CFO'],
        permissions: ROLE_DEFINITIONS.CFO.defaultPermissions,
        authProvider: 'LOCAL',
      });
    });

    await test('Auth', 'DEF-002: Arbitrary refresh token rejected (401)', async () => {
      const r = await httpReq(baseUrl, '/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }),
      });
      assert(r.status === 401, `Expected 401, got ${r.status}`);
    });

    await test('Auth', 'DEF-002: Refresh token rotates once and rejects replay (401)', async () => {
      const first = await httpReq(baseUrl, '/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: t1DirectorRefresh }),
      });
      assert(first.status === 200 && first.json?.data?.accessToken, `First refresh failed: ${first.status}`);
      assert(first.json.data.refreshToken !== t1DirectorRefresh, 'Refresh token did not rotate');

      const replay = await httpReq(baseUrl, '/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: t1DirectorRefresh }),
      });
      assert(replay.status === 401, `Expected 401 on refresh token replay, got ${replay.status}`);
    });

    await test('JWT', 'DEF-009: JwtService rejects alg:none and tokens missing exp/iss/aud', () => {
      const jwt = new JwtService();
      const b64u = (obj: any) => Buffer.from(JSON.stringify(obj)).toString('base64url');
      const algNone = `${b64u({ alg: 'none', typ: 'JWT' })}.${b64u({ sub: 'u1', iss: 'gcc-tax-platform', aud: 'gcc-tax-api', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
      assert(!jwt.verify(algNone).valid, 'alg:none token must be rejected');

      // Missing exp/iss/aud signed with valid secret
      const header = b64u({ alg: 'HS256', typ: 'JWT' });
      const payload = b64u({ sub: 'u1', tenantId: tenant1 });
      const secret = testJwtSecret;
      const sig = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
      const missingClaims = `${header}.${payload}.${sig}`;
      assert(!jwt.verify(missingClaims).valid, 'Token missing exp/iss/aud must be rejected');
    });

    await test('RBAC', 'DEF-003: Unknown usr-global-evil cannot auto-enroll as SUPER_ADMIN', () => {
      const authz = AuthorizationService.getInstance();
      let denied = false;
      try {
        const decision = authz.authorize({
          userId: 'usr-global-evil-999',
          tenantId: tenant1,
          permission: 'transaction.approve',
        });
        denied = !decision.allowed;
      } catch {
        denied = true;
      }
      assert(denied, 'Unknown usr-global-* user must be denied');
      assert(!db.users.has('usr-global-evil-999'), 'Unknown user must NOT be created in db.users');
    });

    await test('Auth', 'DEF-008: Unauthenticated MFA enroll rejected (401)', async () => {
      const r = await httpReq(baseUrl, '/api/v1/auth/mfa/enroll', { method: 'POST' });
      assert(r.status === 401, `Expected 401, got ${r.status}`);
    });

    // =========================================================================
    // 3. CROSS-TENANT ISOLATION & MASS ASSIGNMENT (DEF-004, DEF-007, DEF-008)
    // =========================================================================
    await test('Transactions', 'Tenant 1 Accountant creates QA transaction and negative/zero rejected', async () => {
      const badZero = await httpReq(baseUrl, '/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1AccountantToken}` },
        body: JSON.stringify({ transactionType: 'INVOICE', transactionAmount: 0, country: 'QA', description: 'Zero' }),
      });
      assert(badZero.status === 400, `Expected 400 for zero amount, got ${badZero.status}`);

      const badNeg = await httpReq(baseUrl, '/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1AccountantToken}` },
        body: JSON.stringify({ transactionType: 'INVOICE', transactionAmount: -500, country: 'QA', description: 'Neg' }),
      });
      assert(badNeg.status === 400, `Expected 400 for negative amount, got ${badNeg.status}`);

      const wrongJur = await httpReq(baseUrl, '/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1AccountantToken}` },
        body: JSON.stringify({ transactionType: 'PURCHASE', transactionAmount: 10000, country: 'AE', description: 'Wrong jur' }),
      });
      assert(wrongJur.status === 403, `Expected 403 for cross-jurisdiction create, got ${wrongJur.status}`);

      const ok = await httpReq(baseUrl, '/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1AccountantToken}` },
        body: JSON.stringify({
          transactionType: 'PURCHASE',
          transactionAmount: 10000,
          transactionCurrency: 'QAR',
          country: 'QA',
          description: 'Orchestrator T1 E2E Invoice',
        }),
      });
      assert(ok.status === 201 && ok.json?.data?.id, `Expected 201, got ${ok.status}: ${ok.rawText}`);
      t1TxId = ok.json.data.id;
    });

    await test('Transactions', 'DEF-004: Tenant 2 cannot read, update, or approve Tenant 1 transaction (404)', async () => {
      const rGet = await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}`, {
        headers: { Authorization: `Bearer ${t2CfoToken}` },
      });
      assert(rGet.status === 404 || rGet.status === 403, `Expected 404/403 on cross-tenant GET, got ${rGet.status}`);

      const rPut = await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t2CfoToken}` },
        body: JSON.stringify({ transactionAmount: 1, tenantId: tenant2 }),
      });
      assert(rPut.status === 404 || rPut.status === 403, `Expected 404/403 on cross-tenant PUT, got ${rPut.status}`);

      const rApp = await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${t2CfoToken}` },
      });
      assert(rApp.status === 404 || rApp.status === 403, `Expected 404/403 on cross-tenant APPROVE, got ${rApp.status}`);
    });

    await test('Transactions', 'DEF-004: Material update recalculates tax/evidenceHash & blocks mass assignment', async () => {
      const before = (await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}`, {
        headers: { Authorization: `Bearer ${t1AccountantToken}` },
      })).json.data;

      // TAX_DIRECTOR lacks transaction.update permission -> strictly denied (403)
      const dirDenied = await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1DirectorToken}` },
        body: JSON.stringify({ transactionAmount: 20000 }),
      });
      assert(dirDenied.status === 403, `Expected 403 when TAX_DIRECTOR updates transaction, got ${dirDenied.status}`);

      const updated = await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1AccountantToken}` },
        body: JSON.stringify({
          transactionAmount: 20000,
          tenantId: 'injected-tenant',
          createdBy: 'injected-user',
          evidenceHash: 'fakehash',
        }),
      });
      assert(updated.status === 200, `Expected 200 on PUT, got ${updated.status}`);
      const after = updated.json.data;
      assert(after.tenantId === tenant1, `tenantId must remain immutable: ${after.tenantId}`);
      assert(after.auditTrail.createdBy === before.auditTrail.createdBy, `createdBy must remain immutable: ${after.auditTrail.createdBy}`);
      assert(
        after.auditTrail.verifiedHash !== 'fakehash' && after.auditTrail.verifiedHash !== before.auditTrail.verifiedHash,
        'verifiedHash must recompute on material update'
      );
      assert(after.whtStatus.withheldAmount === 1000, `Expected recalculated QA WHT 1000 (5% of 20000), got ${after.whtStatus.withheldAmount}`);
    });

    await test('Workflow & SoD', 'DEF-007: WorkflowEngine enforces submitter SoD, required role, and tenant isolation', async () => {
      const wf = WorkflowEngineService.getInstance();
      const inst = wf.createInstance({
        tenantId: tenant1,
        entityId: 'e0000000-0000-0000-0000-000000000001',
        transactionId: `wf-tx-${Date.now()}`,
        title: 'Orchestrator SoD Test',
        amount: 75000,
        currency: 'USD',
        isTaxSensitive: true,
        isCrossBorder: true,
        calculatedTaxExposure: 3750,
        submitter: { id: 'usr-submitter-sod', name: 'Submitter', email: 'sub@example.com', role: 'TAX_MANAGER' },
      });
      t1WorkflowId = inst.instanceId;

      // Submitter tries to self-approve -> 403 SOD_VIOLATION
      let sodBlocked = false;
      try {
        wf.executeAction({
          instanceId: inst.instanceId,
          stepNumber: 1,
          action: 'APPROVE',
          actor: { id: 'usr-submitter-sod', name: 'Submitter', email: 'sub@example.com', role: 'TAX_MANAGER' },
          comments: 'Self approve attempt',
        });
      } catch (e: any) {
        sodBlocked = e.code === 'SOD_VIOLATION' && e.statusCode === 403;
      }
      assert(sodBlocked, 'Workflow submitter self-approval must throw 403 SOD_VIOLATION');

      // Wrong role tries to approve step 1 (requires TAX_MANAGER) -> 403 FORBIDDEN_ROLE
      let roleBlocked = false;
      try {
        wf.executeAction({
          instanceId: inst.instanceId,
          stepNumber: 1,
          action: 'APPROVE',
          actor: { id: 'usr-other-emp', name: 'Employee', email: 'emp@example.com', role: 'EMPLOYEE' },
          comments: 'Unauthorized role attempt',
        });
      } catch (e: any) {
        roleBlocked = e.code === 'FORBIDDEN_ROLE' && e.statusCode === 403;
      }
      assert(roleBlocked, 'Wrong role must throw 403 FORBIDDEN_ROLE');

      // Tenant 2 tries via HTTP to execute action on Tenant 1 workflow -> 404/403
      const cross = await httpReq(baseUrl, `/api/v1/workflows/${t1WorkflowId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t2CfoToken}` },
        body: JSON.stringify({ stepNumber: 1, action: 'APPROVE', comments: 'Cross tenant' }),
      });
      assert(cross.status === 404 || cross.status === 403, `Expected 404/403 cross-tenant workflow, got ${cross.status}`);
    });

    await test('Risk & Evidence', 'DEF-007: Risk transition and Evidence graph enforce tenant isolation', async () => {
      const riskSvc = RiskLifecycleService.getInstance();
      t1RiskId = `risk-orch-${Date.now()}`;
      riskSvc.registerRisk({
        riskId: t1RiskId,
        tenantId: tenant1,
        entityId: 'e0000000-0000-0000-0000-000000000001',
        jurisdiction: 'AE',
        category: 'VAT',
        title: 'Test Risk',
        description: 'Cross-tenant test',
        trigger: 'Orchestrator cross-tenant test',
        evidence: [],
        impact: 'HIGH',
        financialExposureAmount: 10000,
        currency: 'AED',
        likelihood: 'MEDIUM',
        status: 'OPEN',
        dueDate: '2026-12-31',
        source: 'TAX_ENGINE',
        tags: ['test'],
        history: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const rCross = await httpReq(baseUrl, `/api/v1/risks/${t1RiskId}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t2CfoToken}` },
        body: JSON.stringify({ targetStatus: 'UNDER_REVIEW' }),
      });
      assert(rCross.status === 404 || rCross.status === 403, `Expected 404/403 cross-tenant risk, got ${rCross.status}`);

      // Same transactionId across two tenants must NOT overwrite tenant1's evidence graph
      const ev = EvidenceGraphService.getInstance();
      const sharedTxId = `shared-tx-${Date.now()}`;
      const g1 = ev.buildTraceGraph({
        tenantId: tenant1,
        entityId: 'e1',
        jurisdiction: 'AE',
        taxPosition: { id: 'p1', taxType: 'VAT', statutoryLiability: 500, currency: 'AED', positionSummary: 'T1' },
        calculation: { evaluationId: 'c1', taxableBase: 10000, appliedRate: 5, taxAmount: 500, formulaTrace: '10000*0.05', engineVersion: '1' },
        transaction: { id: sharedTxId, reference: 'REF-T1', grossAmount: 10000, currency: 'AED', date: '2026-10-01', description: 'T1' },
        taxRule: { ruleId: 'R1', ruleVersion: '1', ruleName: 'VAT', parameters: {} },
        officialSource: { citation: 'Law', gazetteUrl: 'https://example.com', articleNumber: 'Art 1', promulgationDate: '2026-01-01' },
      });
      t1GraphId = g1.graphId;
      ev.buildTraceGraph({
        tenantId: tenant2,
        entityId: 'e2',
        jurisdiction: 'SA',
        taxPosition: { id: 'p2', taxType: 'VAT', statutoryLiability: 1500, currency: 'SAR', positionSummary: 'T2' },
        calculation: { evaluationId: 'c2', taxableBase: 10000, appliedRate: 15, taxAmount: 1500, formulaTrace: '10000*0.15', engineVersion: '1' },
        transaction: { id: sharedTxId, reference: 'REF-T2', grossAmount: 10000, currency: 'SAR', date: '2026-10-01', description: 'T2' },
        taxRule: { ruleId: 'R2', ruleVersion: '1', ruleName: 'VAT', parameters: {} },
        officialSource: { citation: 'Law', gazetteUrl: 'https://example.com', articleNumber: 'Art 2', promulgationDate: '2026-01-01' },
      });

      const foundT1 = ev.getGraphByTransactionId(sharedTxId, tenant1);
      const foundT2 = ev.getGraphByTransactionId(sharedTxId, tenant2);
      assert(foundT1?.graphId === g1.graphId, 'Tenant 1 graph must not be overwritten by Tenant 2');
      assert(foundT2 && foundT2.graphId !== g1.graphId, 'Tenant 2 must get its own graph');

      const verifyCross = await httpReq(baseUrl, `/api/v1/evidence/verify/${t1GraphId}`, {
        headers: { Authorization: `Bearer ${t2CfoToken}` },
      });
      assert(verifyCross.status === 404 || verifyCross.status === 403, `Expected 404/403 cross-tenant verify, got ${verifyCross.status}`);
    });

    await test('RoleAssignments', 'DEF-008: Rejects invalid role and non-member user', async () => {
      const badRole = await httpReq(baseUrl, `/api/v1/users/usr-00000000-0000-0000-0000-000000000003/role-assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1DirectorToken}` },
        body: JSON.stringify({ role: 'GOD_MODE', jurisdictionId: 'AE' }),
      });
      assert(badRole.status === 400 || badRole.status === 403, `Expected 400/403 for invalid role, got ${badRole.status}`);

      const nonMember = await httpReq(baseUrl, `/api/v1/users/usr-nonexistent-999/role-assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1DirectorToken}` },
        body: JSON.stringify({ role: 'ACCOUNTANT', jurisdictionId: 'AE' }),
      });
      assert(nonMember.status === 404 || nonMember.status === 403, `Expected 404/403 for non-member, got ${nonMember.status}`);
    });

    // =========================================================================
    // 4. ACCOUNTING ENGINE REGRESSION (DEF-010)
    // =========================================================================
    await test('Accounting', 'DEF-010: Rejects entryDate outside period, negative VAT/WHT, handles 100% WHT & 3-decimal KWD', () => {
      const acc = new AccountingEngine(false);
      const t = 'acc-test-tenant';
      const p = acc.createPeriod({
        tenantId: t,
        code: '2026-Q1',
        name: 'Q1 2026',
        startDate: '2026-01-01',
        endDate: '2026-03-31',
        actor: { id: 'admin' },
      });

      // entryDate out of period
      let outOfPeriod = false;
      try {
        acc.createJournalEntry({
          tenantId: t,
          entityId: 'E1',
          jurisdiction: 'AE',
          periodId: p.id,
          entryDate: '2026-06-15',
          currency: 'AED',
          reference: 'OOP-1',
          description: 'Out of period',
          lines: [
            { accountCode: '6100', description: 'Exp', debit: 100, credit: 0 },
            { accountCode: '2000', description: 'AP', debit: 0, credit: 100 },
          ],
          actor: { id: 'creator' },
        });
      } catch (e: any) {
        outOfPeriod = e.code === 'DATE_OUT_OF_PERIOD' && e.statusCode === 400;
      }
      assert(outOfPeriod, 'entryDate outside period must fail with 400 DATE_OUT_OF_PERIOD');

      // Negative VAT
      let negVat = false;
      try {
        acc.draftJournalFromInvoice({
          tenantId: t,
          entityId: 'E1',
          jurisdiction: 'AE',
          periodId: p.id,
          invoiceDate: '2026-02-01',
          invoiceNumber: 'NEG-1',
          supplierName: 'Supplier',
          currency: 'AED',
          netAmount: 1000,
          vatAmount: -50,
          actor: { id: 'creator' },
        });
      } catch (e: any) {
        negVat = e.statusCode === 400;
      }
      assert(negVat, 'Negative VAT must fail with 400');

      // 100% WHT omits zero AP credit line and stays balanced
      const wht100 = acc.draftJournalFromInvoice({
        tenantId: t,
        entityId: 'E1',
        jurisdiction: 'SA',
        periodId: p.id,
        invoiceDate: '2026-02-10',
        invoiceNumber: 'WHT100',
        supplierName: 'Vendor',
        currency: 'SAR',
        netAmount: 1000,
        whtAmount: 1000,
        actor: { id: 'creator' },
      });
      assert(wht100.isBalanced && wht100.lines.length === 2, `100% WHT must produce 2 balanced lines, got ${wht100.lines.length}`);
      assert(wht100.lines.every((l) => l.accountCode !== '2000'), 'Zero AP line should be omitted');

      // 3-decimal KWD lifecycle + duplicate posting prevention + SoD
      const kwd = acc.draftJournalFromInvoice({
        tenantId: t,
        entityId: 'E1',
        jurisdiction: 'KW',
        periodId: p.id,
        invoiceDate: '2026-02-15',
        invoiceNumber: 'KWD-001',
        supplierName: 'Kuwait Vendor',
        currency: 'KWD',
        netAmount: 123.456,
        whtAmount: 6.173,
        actor: { id: 'creator' },
      });
      assert(kwd.currencyDecimals === 3 && kwd.totalDebit === 123.456 && kwd.totalCredit === 123.456, 'KWD 3-decimal mismatch');
      acc.submitJournal(t, kwd.id, { id: 'creator' });
      let selfApprove = false;
      try {
        acc.approveJournal(t, kwd.id, { id: 'creator' });
      } catch (e: any) {
        selfApprove = e.code === 'SOD_VIOLATION';
      }
      assert(selfApprove, 'Creator cannot approve own journal');
      acc.approveJournal(t, kwd.id, { id: 'director' });
      acc.postJournal(t, kwd.id, { id: 'director' });

      let dupPost = false;
      try {
        acc.postJournal(t, kwd.id, { id: 'director' });
      } catch (e: any) {
        dupPost = e.statusCode === 400;
      }
      assert(dupPost, 'Duplicate posting must be rejected');

      const tb = acc.getTrialBalance(t, { currency: 'KWD' });
      assert(tb.isBalanced && tb.totalDebits === 123.456 && tb.totalCredits === 123.456, 'KWD Trial balance must reconcile');
    });

    // =========================================================================
    // 5. GCC TAX RULES REGRESSION (DEF-006, DEF-013)
    // =========================================================================
    await test('TaxRules', 'DEF-006: Saudi multi-line WHT sums ALL WHT liabilities in netPayableAmount', () => {
      const sa = new SaudiRulePack();
      const res = sa.evaluateTransaction({
        transactionId: 'sa-multi',
        tenantId: tenant1,
        legalEntityId: 'e1',
        sourceJurisdiction: 'SA',
        counterpartyJurisdiction: 'GB',
        counterpartyName: 'UK Group',
        isRelatedParty: false,
        transactionDate: '2026-05-01',
        totalGrossAmount: 200000,
        currency: 'SAR',
        lineItems: [
          { id: '1', lineNumber: 1, description: 'Tech', category: 'TECHNICAL_SERVICES', quantity: 1, unitPrice: 100000, grossAmount: 100000, currency: 'SAR' },
          { id: '2', lineNumber: 2, description: 'Mgmt', category: 'MANAGEMENT_FEES', quantity: 1, unitPrice: 100000, grossAmount: 100000, currency: 'SAR' },
        ],
      });
      // WHT = 5,000 + 20,000 = 25,000 -> netPayable = 175,000
      assert(res.netPayableAmount === 175000, `Expected Saudi netPayableAmount 175000, got ${res.netPayableAmount}`);
    });

    await test('TaxRules', 'DEF-006: Oman multi-line WHT sums ALL WHT liabilities and rounds OMR to 3 decimals', () => {
      const om = new OmanRulePack();
      const res = om.evaluateTransaction({
        transactionId: 'om-multi',
        tenantId: tenant1,
        legalEntityId: 'e1',
        sourceJurisdiction: 'OM',
        counterpartyJurisdiction: 'US',
        counterpartyName: 'US Vendor',
        isRelatedParty: false,
        transactionDate: '2026-05-01',
        totalGrossAmount: 200.555,
        currency: 'OMR',
        lineItems: [
          { id: '1', lineNumber: 1, description: 'Tech', category: 'TECHNICAL_SERVICES', quantity: 1, unitPrice: 100.222, grossAmount: 100.222, currency: 'OMR' },
          { id: '2', lineNumber: 2, description: 'Royalty', category: 'ROYALTIES_IP', quantity: 1, unitPrice: 100.333, grossAmount: 100.333, currency: 'OMR' },
        ],
      });
      const expectedWht = 10.022 + 10.033;
      const expectedNet = Math.round((200.555 - expectedWht) * 1000) / 1000;
      assert(res.netPayableAmount === expectedNet, `Expected Oman netPayableAmount ${expectedNet}, got ${res.netPayableAmount}`);
    });

    await test('TaxRules', 'DEF-013: Kuwait evaluatePERisk consistent, Qatar PENDING_SME_CONFIRMATION, negative rejected across all 6 packs', () => {
      const kw = new KuwaitRulePack();
      const payloadKw = {
        transactionId: 'kw-pe',
        tenantId: tenant1,
        legalEntityId: 'e1',
        sourceJurisdiction: 'KW' as const,
        counterpartyJurisdiction: 'GB' as const,
        counterpartyName: 'UK Contractor',
        isRelatedParty: false,
        transactionDate: '2026-05-01',
        totalGrossAmount: 1234.567,
        currency: 'KWD',
        lineItems: [{ id: '1', lineNumber: 1, description: 'Svc', category: 'TECHNICAL_SERVICES' as const, quantity: 1, unitPrice: 1234.567, grossAmount: 1234.567, currency: 'KWD' }],
      };
      const kwRes = kw.evaluateTransaction(payloadKw);
      assert(kw.evaluatePERisk(payloadKw).hasPERisk === kwRes.peRiskDetected, 'Kuwait evaluatePERisk must match evaluateTransaction');
      assert(kwRes.totalTaxAmount === 61.728, `Expected KWD 61.728, got ${kwRes.totalTaxAmount}`);

      const qa = new QatarRulePack();
      assert(qa.verificationStatus === 'PENDING_SME_CONFIRMATION', 'Qatar rule pack must be flagged PENDING_SME_CONFIRMATION');

      const packs = [new UAERulePack(), new SaudiRulePack(), qa, new BahrainRulePack(), new OmanRulePack(), kw];
      for (const p of packs) {
        let threw = false;
        try {
          p.evaluateTransaction({
            ...payloadKw,
            sourceJurisdiction: p.jurisdictionCode,
            totalGrossAmount: -100,
            lineItems: [{ ...payloadKw.lineItems[0], grossAmount: -100 }],
          });
        } catch (e: any) {
          threw = e.statusCode === 400;
        }
        assert(threw, `${p.jurisdictionCode} must reject negative grossAmount with 400`);
      }
    });

    // =========================================================================
    // 6. END-TO-END JOURNEY CHECK (Vertical Slice + Approval)
    // =========================================================================
    await test('E2E', 'Journey B/C/D: Director approves Accountant T1 transaction & Tax Precheck endpoint works', async () => {
      const approve = await httpReq(baseUrl, `/api/v1/transactions/${t1TxId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${t1DirectorToken}` },
      });
      assert(approve.status === 200 && approve.json?.data?.approvalStatus === 'APPROVED', `Expected APPROVED, got ${approve.status} ${approve.rawText}`);

      const precheck = await httpReq(baseUrl, '/api/v1/tax/precheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1DirectorToken}` },
        body: JSON.stringify({
          transactionId: 'e2e-precheck',
          tenantId: tenant1,
          legalEntityId: 'e0000000-0000-0000-0000-000000000001',
          sourceJurisdiction: 'AE',
          counterpartyJurisdiction: 'GB',
          counterpartyName: 'UK Partner',
          isRelatedParty: false,
          transactionDate: '2026-10-15',
          totalGrossAmount: 50000,
          currency: 'AED',
          lineItems: [{ id: '1', lineNumber: 1, description: 'Consulting', category: 'TECHNICAL_SERVICES', quantity: 1, unitPrice: 50000, grossAmount: 50000, currency: 'AED' }],
        }),
      });
      assert(precheck.status === 200 && precheck.json?.data?.totalTaxAmount === 2500, `Precheck failed: ${precheck.status} ${precheck.rawText}`);
    });

    // =========================================================================
    // 7. REAL MEASURED PERFORMANCE BENCHMARK (100 requests each)
    // =========================================================================
    await test('Perf', 'Measured HTTP latency for /health and /api/v1/tax/precheck (100 req each)', async () => {
      const healthLat: number[] = [];
      for (let i = 0; i < 100; i++) {
        const t0 = performance.now();
        const r = await httpReq(baseUrl, '/health');
        healthLat.push(performance.now() - t0);
        assert(r.status === 200, `Health req ${i} returned ${r.status}`);
      }
      healthLat.sort((a, b) => a - b);

      const precheckLat: number[] = [];
      const payload = JSON.stringify({
        transactionId: 'perf-tx',
        tenantId: tenant1,
        legalEntityId: 'e0000000-0000-0000-0000-000000000001',
        sourceJurisdiction: 'SA',
        counterpartyJurisdiction: 'US',
        counterpartyName: 'Perf Vendor',
        isRelatedParty: false,
        transactionDate: '2026-10-15',
        totalGrossAmount: 100000,
        currency: 'SAR',
        lineItems: [{ id: '1', lineNumber: 1, description: 'Tech', category: 'TECHNICAL_SERVICES', quantity: 1, unitPrice: 100000, grossAmount: 100000, currency: 'SAR' }],
      });
      for (let i = 0; i < 100; i++) {
        const t0 = performance.now();
        const r = await httpReq(baseUrl, '/api/v1/tax/precheck', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t1DirectorToken}` },
          body: payload,
        });
        precheckLat.push(performance.now() - t0);
        assert(r.status === 200, `Precheck req ${i} returned ${r.status}`);
      }
      precheckLat.sort((a, b) => a - b);

      console.log(
        `PERF /health (n=100): p50=${percentile(healthLat, 50)}ms p95=${percentile(healthLat, 95)}ms max=${percentile(healthLat, 100)}ms`
      );
      console.log(
        `PERF /api/v1/tax/precheck (n=100): p50=${percentile(precheckLat, 50)}ms p95=${percentile(precheckLat, 95)}ms max=${percentile(precheckLat, 100)}ms`
      );
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevAllowLegacy === undefined) delete process.env.ALLOW_LEGACY_V1_AUTH;
    else process.env.ALLOW_LEGACY_V1_AUTH = prevAllowLegacy;
    if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwtSecret;
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nORCHESTRATOR SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED (total ${results.length})`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal orchestrator error:', err);
  process.exit(1);
});
