import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import {
  SqlitePlatformStore,
  SEEDED_ENTITY_AE,
} from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';
import { HealthController } from '../apps/api/src/modules/health/health.controller';
import { createApiApp } from '../apps/api/src/main';
import {
  resolveRs256SigningKeys,
  resetCachedRs256Keys,
  JwtKeyConfigurationError,
} from '../apps/api/src/common/auth/jwt-key-manager';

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

const SAMPLE_AE_UBL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>INV-DAY3-OPS-2026-001</cbc:ID>
  <cbc:IssueDate>2026-10-12</cbc:IssueDate>
  <cbc:DueDate>2026-11-12</cbc:DueDate>
  <cbc:DocumentCurrencyCode>AED</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyTaxScheme><cbc:CompanyID>100293847500003</cbc:CompanyID></cac:PartyTaxScheme>
      <cac:PostalAddress><cac:Country><cbc:IdentificationCode>AE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
      <cac:PartyLegalEntity><cbc:RegistrationName>Gulf Advisory Partners LLC</cbc:RegistrationName></cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyTaxScheme><cbc:CompanyID>100293847500003</cbc:CompanyID></cac:PartyTaxScheme>
      <cac:PartyLegalEntity><cbc:RegistrationName>UAE Cloud &amp; Tech Advisory LLC</cbc:RegistrationName></cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal><cbc:TaxAmount currencyID="AED">1000.00</cbc:TaxAmount></cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="AED">20000.00</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="AED">20000.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="AED">21000.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="AED">21000.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine><cac:Item><cbc:Name>Annual Tax Compliance Audit</cbc:Name></cac:Item></cac:InvoiceLine>
</Invoice>`;

async function httpReq(
  baseUrl: string,
  p: string,
  method = 'GET',
  body?: unknown,
  token?: string,
  extraHeaders?: Record<string, string>
) {
  const res = await fetch(`${baseUrl}${p}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

function generateRsaPem(bits: number) {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: bits,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

async function startE2EServer(store: SqlitePlatformStore) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  return {
    server,
    baseUrl: `http://127.0.0.1:${port}/api/v1/e2e`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function captureErrorCode(fn: () => unknown): string {
  try {
    fn();
    return 'NO_ERROR';
  } catch (err: any) {
    if (err instanceof JwtKeyConfigurationError) return err.code;
    return String(err?.code || err?.message || 'UNKNOWN_ERROR');
  }
}

async function main() {
  const savedEnv: Record<string, string | undefined> = {};
  const trackedKeys = [
    'NODE_ENV',
    'VAULT_ENCRYPTION_KEY',
    'REQUIRE_VAULT_ENCRYPTION',
    'JWT_PRIVATE_KEY_PEM',
    'JWT_PUBLIC_KEY_PEM',
    'JWT_PRIVATE_KEY_PATH',
    'JWT_PUBLIC_KEY_PATH',
    'REQUIRE_PERSISTENT_JWT_KEYS',
    'BOOTSTRAP_SECRET',
    'ALLOW_LEGACY_V1_AUTH',
    'DATABASE_URL',
    'REDIS_URL',
    'OPENSEARCH_URL',
    'OBJECT_STORAGE_ENDPOINT',
    'AI_SERVICE_URL',
    'GEMINI_API_KEY',
  ];
  for (const k of trackedKeys) savedEnv[k] = process.env[k];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-tax-day3-ops-'));
  const dbPath = path.join(tmpDir, 'ops.db');
  const vaultDir = path.join(tmpDir, 'vault');
  const vaultKeyA = crypto.randomBytes(32).toString('hex');
  const vaultKeyB = crypto.randomBytes(32).toString('hex');
  const bootstrapSecret = crypto.randomBytes(24).toString('base64url');
  const userPass = `Ops_${crypto.randomBytes(8).toString('hex')}!`;
  const rsa2048 = generateRsaPem(2048);
  const rsaOther = generateRsaPem(2048);
  const rsa1024 = generateRsaPem(1024);

  let store: SqlitePlatformStore | null = null;
  let opsServer: http.Server | null = null;
  let wfServer: Awaited<ReturnType<typeof startE2EServer>> | null = null;

  try {
    // -----------------------------------------------------------------------
    // 1. Health Endpoint Accuracy (never falsely marks unprobed env vars UP)
    // -----------------------------------------------------------------------
    process.env.DATABASE_URL = '123';
    process.env.REDIS_URL = '123';
    process.env.OPENSEARCH_URL = '123';
    process.env.OBJECT_STORAGE_ENDPOINT = '123';
    process.env.GEMINI_API_KEY = 'placeholder-value-for-test';
    delete process.env.AI_SERVICE_URL;

    const hPlaceholder = HealthController.getHealth();
    record(
      '1a. /health never reports placeholder external env vars as UP',
      hPlaceholder.services.externalDatabase === 'CONFIGURED_UNVERIFIED' &&
        hPlaceholder.services.redis === 'CONFIGURED_UNVERIFIED' &&
        hPlaceholder.services.opensearch === 'CONFIGURED_UNVERIFIED' &&
        hPlaceholder.services.s3Storage === 'CONFIGURED_UNVERIFIED' &&
        hPlaceholder.services.aiService === 'CONFIGURED_UNVERIFIED',
      JSON.stringify(hPlaceholder.services)
    );

    delete process.env.DATABASE_URL;
    delete process.env.REDIS_URL;
    delete process.env.OPENSEARCH_URL;
    delete process.env.OBJECT_STORAGE_ENDPOINT;
    delete process.env.GEMINI_API_KEY;

    const hUnset = HealthController.getHealth();
    record(
      '1b. /health reports unset optional services as NOT_CONFIGURED and avoids secret values',
      hUnset.services.externalDatabase === 'NOT_CONFIGURED' &&
        hUnset.services.redis === 'NOT_CONFIGURED' &&
        hUnset.services.opensearch === 'NOT_CONFIGURED' &&
        hUnset.services.s3Storage === 'NOT_CONFIGURED' &&
        hUnset.services.aiService === 'NOT_CONFIGURED' &&
        !JSON.stringify(hUnset).includes('placeholder-value'),
      JSON.stringify(hUnset.services)
    );

    // -----------------------------------------------------------------------
    // 2. Readiness Endpoint Behavior (Vault Encryption Required / Invalid)
    // -----------------------------------------------------------------------
    delete process.env.VAULT_ENCRYPTION_KEY;
    process.env.REQUIRE_VAULT_ENCRYPTION = 'true';
    const rMissingEnc = await HealthController.getReadiness();
    record(
      '2a. /readiness returns NOT_READY when REQUIRE_VAULT_ENCRYPTION=true and key missing',
      rMissingEnc.status === 'NOT_READY' && rMissingEnc.checks.vaultEncryptionAtRest === 'REQUIRED_BUT_UNCONFIGURED',
      `status=${rMissingEnc.status}, enc=${rMissingEnc.checks.vaultEncryptionAtRest}`
    );

    process.env.VAULT_ENCRYPTION_KEY = 'too-weak-not-hex';
    const rInvalidEnc = await HealthController.getReadiness();
    record(
      '2b. /readiness returns NOT_READY when VAULT_ENCRYPTION_KEY is malformed/weak',
      rInvalidEnc.status === 'NOT_READY' && rInvalidEnc.checks.vaultEncryptionAtRest === 'INVALID_VAULT_ENCRYPTION_KEY',
      `status=${rInvalidEnc.status}, enc=${rInvalidEnc.checks.vaultEncryptionAtRest}`
    );

    process.env.VAULT_ENCRYPTION_KEY = vaultKeyA;
    const rReadyEnc = await HealthController.getReadiness();
    record(
      '2c. /readiness returns READY with AES_256_GCM_ENABLED when valid 64-hex key set',
      rReadyEnc.status === 'READY' && rReadyEnc.checks.vaultEncryptionAtRest === 'AES_256_GCM_ENABLED',
      `status=${rReadyEnc.status}, enc=${rReadyEnc.checks.vaultEncryptionAtRest}`
    );
    delete process.env.REQUIRE_VAULT_ENCRYPTION;

    // -----------------------------------------------------------------------
    // 3. Metrics Request Counting, Error Counting & Correlation ID Propagation
    // -----------------------------------------------------------------------
    let httpRequestsTotal = 0;
    let httpErrorsTotal = 0;
    const observedCorrelationIds: string[] = [];

    const isTracked = (p: string) =>
      p.startsWith('/api/') || p === '/health' || p === '/healthz' || p === '/readiness';

    const obsMiddleware: express.RequestHandler = (req, res, next) => {
      const reqPath = req.path || req.url.split('?')[0];
      if (!isTracked(reqPath)) return next();
      res.on('finish', () => {
        httpRequestsTotal += 1;
        if (res.statusCode >= 500) httpErrorsTotal += 1;
        const cid = String((req as any).correlationId || '');
        if (cid) observedCorrelationIds.push(cid);
      });
      next();
    };

    const apiApp = createApiApp({ preRouteMiddleware: obsMiddleware });
    apiApp.get('/api/test-force-500', (_req, res) => res.status(500).json({ error: 'SIMULATED_500' }));
    apiApp.get('/assets/app.js', (_req, res) => res.type('application/javascript').send('/* static */'));
    opsServer = http.createServer(apiApp);
    await new Promise<void>((resolve) => opsServer!.listen(0, '127.0.0.1', resolve));
    const opsBase = `http://127.0.0.1:${(opsServer.address() as any).port}`;

    await httpReq(opsBase, '/health');
    await httpReq(opsBase, '/readiness');
    await httpReq(opsBase, '/api/v1/e2e/auth/status');
    await httpReq(opsBase, '/assets/app.js'); // static asset must NOT increment
    await httpReq(opsBase, '/api/test-force-500'); // must increment both total & error counter

    record(
      '3a. Pre-route metrics middleware counts API/health/readiness exactly once and skips static assets',
      httpRequestsTotal === 4 && httpErrorsTotal === 1 && observedCorrelationIds.length === 4,
      `total=${httpRequestsTotal}, errors=${httpErrorsTotal}, corrIds=${observedCorrelationIds.length}`
    );

    const legacyRes = await httpReq(opsBase, '/api/v1/auth/login', 'POST', { email: 'x@y.z', password: 'abc' });
    record(
      '3b. Legacy HS256 /api/v1/auth/login remains disabled (410 LEGACY_AUTH_DISABLED)',
      legacyRes.status === 410 && legacyRes.json?.error?.code === 'LEGACY_AUTH_DISABLED',
      `status=${legacyRes.status}`
    );

    await new Promise<void>((resolve) => opsServer!.close(() => resolve()));
    opsServer = null;

    // -----------------------------------------------------------------------
    // 4. Vault Encryption Hardening (Isolated Store)
    // -----------------------------------------------------------------------
    store = new SqlitePlatformStore(dbPath, vaultDir);

    // 4a. Valid 64-hex key encrypts & decrypts
    process.env.VAULT_ENCRYPTION_KEY = vaultKeyA;
    process.env.REQUIRE_VAULT_ENCRYPTION = 'true';
    const secretPayload = Buffer.from('CONFIDENTIAL_TAX_RETURN_PAYLOAD_998877', 'utf8');
    const saved = store.saveVaultFile('test/enc-doc.txt', secretPayload);
    const onDisk = fs.readFileSync(saved.path);
    const decrypted = store.readVaultFile('test/enc-doc.txt', saved);
    record(
      '4a. Vault encrypts with AES-256-GCM (random 12-byte IV, no plaintext on disk) and decrypts identically',
      saved.encrypted === true &&
        saved.iv?.length === 24 &&
        saved.tag?.length === 32 &&
        !onDisk.includes('CONFIDENTIAL_TAX_RETURN_PAYLOAD_998877') &&
        decrypted.equals(secretPayload)
    );

    // 4b. Wrong key rejected
    process.env.VAULT_ENCRYPTION_KEY = vaultKeyB;
    const wrongKeyCode = captureErrorCode(() => store!.readVaultFile('test/enc-doc.txt', saved));
    record('4b. Vault rejects decryption with wrong 64-hex key', wrongKeyCode === 'VAULT_INTEGRITY_FAILED', `code=${wrongKeyCode}`);

    // 4c. Tampered auth tag rejected
    process.env.VAULT_ENCRYPTION_KEY = vaultKeyA;
    const badTag = saved.tag!.slice(0, -2) + (saved.tag!.endsWith('00') ? 'ff' : '00');
    const tamperTagCode = captureErrorCode(() =>
      store!.readVaultFile('test/enc-doc.txt', { ...saved, tag: badTag })
    );
    record('4c. Vault rejects tampered authentication tag', tamperTagCode === 'VAULT_INTEGRITY_FAILED', `code=${tamperTagCode}`);

    // 4d. Malformed metadata rejected
    const badIvCode = captureErrorCode(() =>
      store!.readVaultFile('test/enc-doc.txt', { ...saved, iv: 'not-hex' })
    );
    record('4d. Vault rejects malformed IV metadata', badIvCode === 'VAULT_DECRYPT_ERROR', `code=${badIvCode}`);

    // 4e. Weak / malformed key rejected (never silently SHA-256 hashed)
    process.env.VAULT_ENCRYPTION_KEY = 'my-weak-passphrase';
    const weakKeyCode = captureErrorCode(() => store!.saveVaultFile('test/weak.txt', secretPayload));
    const weakExists = fs.existsSync(path.join(vaultDir, 'test', 'weak.txt'));
    record(
      '4e. Vault rejects weak/malformed VAULT_ENCRYPTION_KEY without writing file',
      weakKeyCode === 'VAULT_KEY_INVALID' && !weakExists,
      `code=${weakKeyCode}, fileWritten=${weakExists}`
    );

    // 4f. Missing key with REQUIRE_VAULT_ENCRYPTION=true fails closed
    delete process.env.VAULT_ENCRYPTION_KEY;
    process.env.REQUIRE_VAULT_ENCRYPTION = 'true';
    const missingStrictCode = captureErrorCode(() => store!.saveVaultFile('test/strict-missing.txt', secretPayload));
    const strictExists = fs.existsSync(path.join(vaultDir, 'test', 'strict-missing.txt'));
    record(
      '4f. Vault fails closed (VAULT_ENCRYPTION_REQUIRED) with REQUIRE_VAULT_ENCRYPTION=true and writes zero plaintext',
      missingStrictCode === 'VAULT_ENCRYPTION_REQUIRED' && !strictExists,
      `code=${missingStrictCode}, fileWritten=${strictExists}`
    );

    // 4g. Missing key with NODE_ENV=production fails closed
    delete process.env.REQUIRE_VAULT_ENCRYPTION;
    process.env.NODE_ENV = 'production';
    const missingProdCode = captureErrorCode(() => store!.saveVaultFile('test/prod-missing.txt', secretPayload));
    const prodExists = fs.existsSync(path.join(vaultDir, 'test', 'prod-missing.txt'));
    delete process.env.NODE_ENV;
    record(
      '4g. Vault fails closed in NODE_ENV=production when VAULT_ENCRYPTION_KEY is missing',
      missingProdCode === 'VAULT_ENCRYPTION_REQUIRED' && !prodExists,
      `code=${missingProdCode}, fileWritten=${prodExists}`
    );

    // 4h. Path traversal blocked
    process.env.VAULT_ENCRYPTION_KEY = vaultKeyA;
    const traversalCode = captureErrorCode(() => store!.saveVaultFile('../../outside.txt', secretPayload));
    record('4h. Vault blocks path traversal writes', traversalCode === 'INVALID_STORAGE_KEY', `code=${traversalCode}`);

    // -----------------------------------------------------------------------
    // 5. Persistent RS256 JWT Key Enforcement (incl. 1024-bit weak key check)
    // -----------------------------------------------------------------------
    const weakRsaCode = captureErrorCode(() =>
      resolveRs256SigningKeys({
        NODE_ENV: 'production',
        JWT_PRIVATE_KEY_PEM: rsa1024.privateKey,
        JWT_PUBLIC_KEY_PEM: rsa1024.publicKey,
      })
    );
    const mismatchRsaCode = captureErrorCode(() =>
      resolveRs256SigningKeys({
        NODE_ENV: 'production',
        JWT_PRIVATE_KEY_PEM: rsa2048.privateKey,
        JWT_PUBLIC_KEY_PEM: rsaOther.publicKey,
      })
    );
    const privPath = path.join(tmpDir, 'jwt-priv.pem');
    const pubPath = path.join(tmpDir, 'jwt-pub.pem');
    fs.writeFileSync(privPath, rsa2048.privateKey, { mode: 0o600 });
    fs.writeFileSync(pubPath, rsa2048.publicKey, { mode: 0o644 });
    const fileKeys = resolveRs256SigningKeys({
      NODE_ENV: 'production',
      JWT_PRIVATE_KEY_PATH: privPath,
      JWT_PUBLIC_KEY_PATH: pubPath,
    });
    record(
      '5a. RS256 key manager rejects 1024-bit keys & mismatched pairs, accepts valid 2048-bit file paths',
      weakRsaCode === 'JWT_KEY_SIZE_WEAK' &&
        mismatchRsaCode === 'JWT_KEY_PAIR_MISMATCH' &&
        fileKeys.source === 'FILE_PATH' &&
        fileKeys.keyId.length === 16,
      `weak=${weakRsaCode}, mismatch=${mismatchRsaCode}, fileSource=${fileKeys.source}`
    );

    // -----------------------------------------------------------------------
    // 6. Isolated Business Workflow Smoke Test + Restart Persistence (NO Gemini)
    // -----------------------------------------------------------------------
    process.env.VAULT_ENCRYPTION_KEY = vaultKeyA;
    process.env.REQUIRE_VAULT_ENCRYPTION = 'true';
    process.env.BOOTSTRAP_SECRET = bootstrapSecret;
    process.env.JWT_PRIVATE_KEY_PEM = rsa2048.privateKey;
    process.env.JWT_PUBLIC_KEY_PEM = rsa2048.publicKey;
    process.env.REQUIRE_PERSISTENT_JWT_KEYS = 'true';
    delete process.env.GEMINI_API_KEY; // guarantee zero external Gemini calls
    resetCachedRs256Keys();

    wfServer = await startE2EServer(store);

    process.env.ALLOW_SHARED_TEST_BOOTSTRAP = 'true';
    const boot = await httpReq(wfServer.baseUrl, '/auth/bootstrap', 'POST', { password: userPass }, undefined, {
      'x-bootstrap-secret': bootstrapSecret,
    });
    const loginAcct = await httpReq(wfServer.baseUrl, '/auth/login', 'POST', {
      email: 'accountant@gccholdings.demo',
      password: userPass,
    });
    const loginDir = await httpReq(wfServer.baseUrl, '/auth/login', 'POST', {
      email: 'director@gccholdings.demo',
      password: userPass,
    });
    const loginTenantB = await httpReq(wfServer.baseUrl, '/auth/login', 'POST', {
      email: 'admin@competitor.demo',
      password: userPass,
    });
    const acctTok = loginAcct.json?.data?.accessToken;
    const dirTok = loginDir.json?.data?.accessToken;
    const tenantBTok = loginTenantB.json?.data?.accessToken;
    const jwtHeader = acctTok ? JSON.parse(Buffer.from(acctTok.split('.')[0], 'base64url').toString('utf8')) : null;
    record(
      '6a. Authenticated RS256 login issues token with kid header',
      boot.status === 200 && Boolean(acctTok && dirTok && tenantBTok) && jwtHeader?.alg === 'RS256' && Boolean(jwtHeader?.kid)
    );

    const xmlBuf = Buffer.from(SAMPLE_AE_UBL_XML, 'utf8');
    const up = await httpReq(
      wfServer.baseUrl,
      '/documents/upload',
      'POST',
      {
        legalEntityId: SEEDED_ENTITY_AE,
        documentType: 'ZATCA_XML',
        fileName: 'day3-smoke.xml',
        mimeType: 'application/xml',
        contentBase64: xmlBuf.toString('base64'),
      },
      acctTok
    );
    const docId = up.json?.data?.id;
    const docRow = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ?`).get(docId) as any;
    const diskBytes = fs.readFileSync(path.resolve(vaultDir, String(docRow.storage_key).replace(/^\/+/, '')));
    const crossRead = await httpReq(wfServer.baseUrl, `/documents/${docId}/download`, 'GET', undefined, tenantBTok);
    record(
      '6b. Uploaded invoice encrypted at rest (no plaintext on disk) & Tenant B blocked (404)',
      up.status === 201 &&
        up.json?.data?.encryptedAtRest === true &&
        !diskBytes.includes('INV-DAY3-OPS-2026-001') &&
        crossRead.status === 404,
      `up=${up.status}, cross=${crossRead.status}`
    );

    const ocr = await httpReq(wfServer.baseUrl, `/documents/${docId}/ocr`, 'POST', {}, acctTok);
    const invId = ocr.json?.data?.id;
    const txRes = await httpReq(
      wfServer.baseUrl,
      `/invoices/${invId}/create-transaction`,
      'POST',
      { direction: 'INBOUND', taxTreatment: 'STANDARD_RATED', expenseAccountCode: '6100' },
      acctTok
    );
    const txId = txRes.json?.data?.transactionId;
    await httpReq(wfServer.baseUrl, `/transactions/${txId}/confirm-classification`, 'POST', {}, acctTok);
    const vatRes = await httpReq(wfServer.baseUrl, `/transactions/${txId}/calculate-vat`, 'POST', {}, acctTok);
    const jeRes = await httpReq(wfServer.baseUrl, `/transactions/${txId}/draft-journal`, 'POST', {}, acctTok);
    await httpReq(wfServer.baseUrl, `/transactions/${txId}/evaluate-risk`, 'POST', {}, acctTok);
    const wfSub = await httpReq(wfServer.baseUrl, `/transactions/${txId}/submit-approval`, 'POST', { notes: 'Day 3 smoke' }, acctTok);
    const wfId = wfSub.json?.data?.id;
    const selfApp = await httpReq(wfServer.baseUrl, `/workflows/${wfId}/decision`, 'POST', { decision: 'APPROVED', notes: 'self' }, acctTok);
    const dirApp = await httpReq(wfServer.baseUrl, `/workflows/${wfId}/decision`, 'POST', { decision: 'APPROVED', notes: 'Director approved' }, dirTok);
    const auditBefore = await httpReq(wfServer.baseUrl, '/audit/verify', 'GET', undefined, dirTok);

    record(
      '6c. Full invoice -> deterministic VAT -> balanced JE -> SoD(403) -> approval -> audit chain succeeds (zero Gemini calls)',
      ocr.status === 201 &&
        vatRes.json?.data?.vatAmount === '1000.00' &&
        jeRes.json?.data?.totalDebit === '21000.00' &&
        jeRes.json?.data?.totalCredit === '21000.00' &&
        selfApp.status === 403 &&
        dirApp.status === 200 &&
        dirApp.json?.data?.journalEntryStatus === 'POSTED' &&
        auditBefore.json?.data?.isValid === true,
      `vat=${vatRes.json?.data?.vatAmount}, dr=${jeRes.json?.data?.totalDebit}, selfApp=${selfApp.status}, jeStatus=${dirApp.json?.data?.journalEntryStatus}`
    );

    // Simulate full process restart: close HTTP server, close SQLite DB, clear RS256 key cache, reopen everything
    await wfServer.close();
    wfServer = null;
    store.db.close();
    store = null;
    resetCachedRs256Keys();

    store = new SqlitePlatformStore(dbPath, vaultDir);
    wfServer = await startE2EServer(store);

    const meAfterRestart = await httpReq(wfServer.baseUrl, '/auth/me', 'GET', undefined, dirTok);
    const dlAfterRestart = await httpReq(wfServer.baseUrl, `/documents/${docId}/download`, 'GET', undefined, acctTok);
    const txPersisted = store.db.prepare(`SELECT status FROM e2e_transactions WHERE id = ?`).get(txId) as any;
    const auditAfter = await httpReq(wfServer.baseUrl, '/audit/verify', 'GET', undefined, dirTok);

    record(
      '6d. Persistent RS256 JWT, encrypted document retrieval, posted transaction, and audit chain survive simulated restart',
      meAfterRestart.status === 200 &&
        dlAfterRestart.status === 200 &&
        dlAfterRestart.text.includes('INV-DAY3-OPS-2026-001') &&
        txPersisted?.status === 'POSTED' &&
        auditAfter.json?.data?.isValid === true,
      `me=${meAfterRestart.status}, dl=${dlAfterRestart.status}, tx=${txPersisted?.status}, auditValid=${auditAfter.json?.data?.isValid}`
    );
  } finally {
    resetCachedRs256Keys();
    if (opsServer) await new Promise<void>((resolve) => opsServer!.close(() => resolve()));
    if (wfServer) await wfServer.close();
    if (store) {
      try { store.db.close(); } catch { /* already closed */ }
    }
    for (const k of trackedKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== DAY 3 OPS & WORKFLOW VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Day 3 ops verification crashed:', err);
  process.exit(1);
});
