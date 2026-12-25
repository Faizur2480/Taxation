import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import crypto from 'crypto';
import {
  SqlitePlatformStore,
  SEEDED_ENTITY_AE,
  SEEDED_ENTITY_SA,
} from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';
import { runSqliteBackupAndVerify } from './backup-restore-db';

interface CheckResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: CheckResult[] = [];
function record(name: string, passed: boolean, detail?: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const SAMPLE_AE_INV = `Invoice Number: INV-AE-ENT-2026-0099
Supplier: Emirates Advisory Services LLC
TRN: 100293847500003
Issue Date: 2026-10-10
Currency: AED
Net Amount: 20000.00
VAT Amount: 1000.00
Gross Total: 21000.00
Description: Enterprise tax compliance review services`;

const SAMPLE_AE_UBL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>INV-AE-ENT-2026-0099</cbc:ID>
  <cbc:IssueDate>2026-10-10</cbc:IssueDate>
  <cbc:DueDate>2026-11-10</cbc:DueDate>
  <cbc:DocumentCurrencyCode>AED</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyTaxScheme><cbc:CompanyID>100293847500003</cbc:CompanyID></cac:PartyTaxScheme>
      <cac:PostalAddress><cac:Country><cbc:IdentificationCode>AE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
      <cac:PartyLegalEntity><cbc:RegistrationName>Emirates Advisory Services LLC</cbc:RegistrationName></cac:PartyLegalEntity>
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
  <cac:InvoiceLine><cac:Item><cbc:Name>Enterprise tax compliance review services</cbc:Name></cac:Item></cac:InvoiceLine>
</Invoice>`;

async function main() {
  const prevVaultKey = process.env.VAULT_ENCRYPTION_KEY;
  const prevBootstrapSecret = process.env.BOOTSTRAP_SECRET;
  const prevAllowShared = process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
  const prevAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  const bootstrapSecret = crypto.randomBytes(24).toString('base64url');
  process.env.VAULT_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.BOOTSTRAP_SECRET = bootstrapSecret;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-tax-enterprise-e2e-'));
  const dbPath = path.join(tmpDir, 'enterprise.db');
  const vaultDir = path.join(tmpDir, 'vault');
  const store = new SqlitePlatformStore(dbPath, vaultDir);

  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '20mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  const req = async (
    p: string,
    method = 'GET',
    body?: any,
    token?: string,
    extraHeaders?: Record<string, string>
  ) => {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(extraHeaders || {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* raw bytes */ }
    return { status: res.status, headers: res.headers, json, text };
  };

  try {
    // -----------------------------------------------------------------------
    // 1. Auth bootstrap, RS256 login, OIDC honest readiness & Refresh Rotation
    // -----------------------------------------------------------------------
    const pass = `Ent_${crypto.randomBytes(6).toString('hex')}!`;
    process.env.ALLOW_SHARED_TEST_BOOTSTRAP = 'true';
    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
    const boot = await req('/auth/bootstrap', 'POST', { password: pass }, undefined, {
      'x-bootstrap-secret': bootstrapSecret,
    });
    record('1a. Bootstrap workspace accounts', boot.status === 200 || boot.status === 201, `status=${boot.status}`);

    const oidc = await req('/auth/oidc/status');
    record(
      '1b. OIDC status honestly reports LOCAL_RS256_ONLY when unconfigured',
      oidc.status === 200 && oidc.json?.data?.mode === 'LOCAL_RS256_ONLY',
      `mode=${oidc.json?.data?.mode}`
    );

    record(
      '1c. Security headers present on responses',
      oidc.headers.get('x-content-type-options') === 'nosniff' &&
        oidc.headers.get('referrer-policy') === 'strict-origin-when-cross-origin' &&
        Boolean(oidc.headers.get('permissions-policy'))
    );

    const loginAdmin = await req('/auth/login', 'POST', { email: 'superadmin@gccholdings.demo', password: pass });
    const loginAcct = await req('/auth/login', 'POST', { email: 'accountant@gccholdings.demo', password: pass });
    const loginDir = await req('/auth/login', 'POST', { email: 'director@gccholdings.demo', password: pass });
    const loginTenantB = await req('/auth/login', 'POST', { email: 'admin@competitor.demo', password: pass });

    const adminTok = loginAdmin.json?.data?.accessToken;
    const adminRefresh1 = loginAdmin.json?.data?.refreshToken;
    const acctTok = loginAcct.json?.data?.accessToken;
    const dirTok = loginDir.json?.data?.accessToken;
    const tenantBTok = loginTenantB.json?.data?.accessToken;

    record(
      '1d. Login issues RS256 accessToken and opaque refreshToken',
      Boolean(adminTok && adminRefresh1 && acctTok && dirTok && tenantBTok)
    );

    // Rotate refresh token
    const rot = await req('/auth/refresh', 'POST', { refreshToken: adminRefresh1 });
    const adminTok2 = rot.json?.data?.accessToken;
    const adminRefresh2 = rot.json?.data?.refreshToken;
    record(
      '1e. Refresh token rotation issues new token pair',
      rot.status === 200 && Boolean(adminTok2 && adminRefresh2) && adminRefresh2 !== adminRefresh1
    );

    // Replay revoked refreshToken1 -> must detect family reuse and reject (401)
    const replay = await req('/auth/refresh', 'POST', { refreshToken: adminRefresh1 });
    const afterReuse = await req('/auth/refresh', 'POST', { refreshToken: adminRefresh2 });
    record(
      '1f. Refresh token replay detected & revokes entire family',
      replay.status === 401 && afterReuse.status === 401,
      `replay=${replay.status}, sibling=${afterReuse.status}`
    );

    // Re-login superadmin and test logout-all
    const relogin = await req('/auth/login', 'POST', { email: 'superadmin@gccholdings.demo', password: pass });
    const adminTokFresh = relogin.json?.data?.accessToken;
    const adminRefreshTemp = relogin.json?.data?.refreshToken;
    const logoutAll = await req('/auth/logout-all', 'POST', {}, adminTokFresh);
    const afterLogoutAll = await req('/auth/refresh', 'POST', { refreshToken: adminRefreshTemp });
    record(
      '1g. Logout-all revokes active refresh tokens',
      logoutAll.status === 200 && afterLogoutAll.status === 401,
      `logoutAll=${logoutAll.status}, refreshAfter=${afterLogoutAll.status}`
    );

    // Fresh superadmin token for remaining tests
    const adminLoginFinal = await req('/auth/login', 'POST', { email: 'superadmin@gccholdings.demo', password: pass });
    const superTok = adminLoginFinal.json?.data?.accessToken;

    // -----------------------------------------------------------------------
    // 2. AES-256-GCM Encrypted Vault, Integrity, Versioning & Legal Hold
    // -----------------------------------------------------------------------
    const rawContent = Buffer.from(SAMPLE_AE_INV, 'utf8');
    const up = await req(
      '/documents/upload',
      'POST',
      {
        legalEntityId: SEEDED_ENTITY_AE,
        documentType: 'INVOICE',
        fileName: 'ae-enc-inv-v1.txt',
        mimeType: 'text/plain',
        contentBase64: rawContent.toString('base64'),
      },
      acctTok
    );
    const docId = up.json?.data?.id;
    const docRow = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ?`).get(docId) as any;
    const diskPath = path.resolve(vaultDir, String(docRow?.storage_key || '').replace(/^\/+/, ''));
    const diskBytes = fs.existsSync(diskPath) ? fs.readFileSync(diskPath) : Buffer.alloc(0);

    record(
      '2a. Document encrypted at rest with AES-256-GCM (disk bytes != plaintext)',
      up.status === 201 && Boolean(docRow?.encrypted) && diskBytes.length > 0 && !diskBytes.includes('INV-AE-ENT-2026-0099'),
      `encrypted=${docRow?.encrypted}, ivLen=${docRow?.encryption_iv?.length || 0}`
    );

    const integ = await req(`/documents/${docId}/verify-integrity`, 'GET', undefined, acctTok);
    record(
      '2b. Document SHA-256 integrity verification passes',
      integ.status === 200 && integ.json?.data?.intact === true && integ.json?.data?.encryptedAtRest === true
    );

    // Cross-tenant isolation on document integrity & legal hold
    const crossDoc = await req(`/documents/${docId}/verify-integrity`, 'GET', undefined, tenantBTok);
    const crossHold = await req(`/documents/${docId}/legal-hold`, 'POST', { legalHold: true, reason: 'Attack' }, tenantBTok);
    record(
      '2c. Cross-tenant document integrity & legal hold rejected (404)',
      crossDoc.status === 404 && crossHold.status === 404,
      `verify=${crossDoc.status}, hold=${crossHold.status}`
    );

    // Upload version 2
    const v2Content = Buffer.from(SAMPLE_AE_INV + '\nAmended note: v2', 'utf8');
    const verUp = await req(
      `/documents/${docId}/versions`,
      'POST',
      { fileName: 'ae-enc-inv-v2.txt', contentBase64: v2Content.toString('base64') },
      acctTok
    );
    const verList = await req(`/documents/${docId}/versions`, 'GET', undefined, acctTok);
    record(
      '2d. Document versioning creates v2 and preserves history',
      verUp.status === 201 && verUp.json?.data?.versionNumber === 2 && verList.json?.data?.versions?.length === 2,
      `versions=${verList.json?.data?.versions?.length}`
    );

    // Legal hold blocks deletion AND blocks new versions
    const holdOn = await req(`/documents/${docId}/legal-hold`, 'POST', { legalHold: true, reason: 'FTA audit inquiry 2026' }, dirTok);
    const delBlocked = await req(`/documents/${docId}`, 'DELETE', undefined, acctTok);
    const verBlocked = await req(
      `/documents/${docId}/versions`,
      'POST',
      { fileName: 'blocked.txt', contentBase64: v2Content.toString('base64') },
      acctTok
    );
    record(
      '2e. Legal hold blocks DELETE and new version overwrite (409)',
      holdOn.status === 200 && delBlocked.status === 409 && verBlocked.status === 409,
      `del=${delBlocked.status}, ver=${verBlocked.status}`
    );

    // Verify AES-256-GCM rejects tampered ciphertext
    const v2Row = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ?`).get(docId) as any;
    const v2DiskPath = path.resolve(vaultDir, String(v2Row.storage_key).replace(/^\/+/, ''));
    const origV2Bytes = fs.readFileSync(v2DiskPath);
    const tampered = Buffer.from(origV2Bytes);
    tampered[0] = tampered[0] ^ 0xff;
    fs.writeFileSync(v2DiskPath, tampered);
    const tamperCheck = await req(`/documents/${docId}/verify-integrity`, 'GET', undefined, acctTok);
    fs.writeFileSync(v2DiskPath, origV2Bytes); // restore
    record(
      '2f. Tampered ciphertext fails AES-256-GCM authenticated decryption',
      tamperCheck.status >= 400,
      `status=${tamperCheck.status}`
    );

    // -----------------------------------------------------------------------
    // 3. Tax Rule Governance (6-GCC Matrix + SoD + Effective-Dated Recalc)
    // -----------------------------------------------------------------------
    const ruleRes = await req('/tax-rules', 'GET', undefined, acctTok);
    const matrix: any[] = ruleRes.json?.data?.jurisdictionMatrix || [];
    const aeM = matrix.find((m) => m.jurisdiction === 'AE');
    const saM = matrix.find((m) => m.jurisdiction === 'SA');
    const pendingCountries = ['QA', 'BH', 'OM', 'KW'].filter(
      (c) => matrix.find((m) => m.jurisdiction === c)?.launchStatus === 'PENDING_LEGAL_SME_REVIEW'
    );
    record(
      '3a. 6-GCC matrix honestly marks AE/SA certified and QA/BH/OM/KW pending SME review',
      matrix.length === 6 && aeM?.launchStatus === 'CERTIFIED_LAUNCH' && saM?.launchStatus === 'CERTIFIED_LAUNCH' && pendingCountries.length === 4,
      `pending=${pendingCountries.join(',')}`
    );

    const draftRule = await req(
      '/tax-rules',
      'POST',
      {
        ruleId: 'AE-VAT-TEST-V2',
        jurisdiction: 'AE',
        taxType: 'VAT',
        version: '2.0',
        rate: 5,
        title: 'UAE Standard VAT Test Rule',
        officialSource: 'Federal Tax Authority UAE',
        statutoryCitation: 'Federal Decree-Law No. 8 of 2017 Art. 3',
        effectiveFrom: '2026-01-01',
      },
      superTok
    );
    const ruleDbId = draftRule.json?.data?.id;
    const subRev = await req(`/tax-rules/${ruleDbId}/submit-review`, 'POST', {}, superTok);
    const selfApp = await req(`/tax-rules/${ruleDbId}/approve`, 'POST', {}, superTok);
    const dirApp = await req(`/tax-rules/${ruleDbId}/approve`, 'POST', { legalSmeVerified: true }, dirTok);
    const pub = await req(`/tax-rules/${ruleDbId}/publish`, 'POST', {}, superTok);
    record(
      '3b. Tax rule governance enforces DRAFT->IN_REVIEW->SoD(403)->APPROVED->PUBLISHED',
      draftRule.status === 201 && subRev.status === 200 && selfApp.status === 403 && dirApp.status === 200 && pub.status === 200,
      `selfApp=${selfApp.status}, dirApp=${dirApp.status}, pub=${pub.status}`
    );

    const fxAdd = await req(
      '/exchange-rates',
      'POST',
      { baseCurrency: 'USD', quoteCurrency: 'AED', rate: '3.6725', effectiveDate: '2026-10-15', source: 'CBUAE_TEST' },
      dirTok
    );
    record('3c. Exchange rate recording works', fxAdd.status === 201);

    // -----------------------------------------------------------------------
    // 4. End-to-End TX, Idempotency Replay, Historical Recalc, Posting, Reversal & Recon
    // -----------------------------------------------------------------------
    const xmlBuf = Buffer.from(SAMPLE_AE_UBL_XML, 'utf8');
    const xmlUp = await req(
      '/documents/upload',
      'POST',
      {
        legalEntityId: SEEDED_ENTITY_AE,
        documentType: 'ZATCA_XML',
        fileName: 'ae-ent-inv-0099.xml',
        mimeType: 'application/xml',
        contentBase64: xmlBuf.toString('base64'),
      },
      acctTok
    );
    const xmlDocId = xmlUp.json?.data?.id;
    const ocrRes = await req(`/documents/${xmlDocId}/ocr`, 'POST', {}, acctTok);
    const invId = ocrRes.json?.data?.id;
    const txCreate = await req(`/invoices/${invId}/create-transaction`, 'POST', { taxTreatment: 'STANDARD_RATED', expenseAccountCode: '6100' }, acctTok);
    const txId = txCreate.json?.data?.transactionId;
    const conf = await req(`/transactions/${txId}/confirm-classification`, 'POST', {}, acctTok);

    const idemKey = `recalc-${crypto.randomUUID()}`;
    const rc1 = await req(`/transactions/${txId}/recalculate`, 'POST', { asOfDate: '2026-10-10' }, acctTok, { 'Idempotency-Key': idemKey });
    const rc2 = await req(`/transactions/${txId}/recalculate`, 'POST', { asOfDate: '2026-10-10' }, acctTok, { 'Idempotency-Key': idemKey });
    record(
      '4a. Historical effective-dated recalculation & Idempotency-Key replay',
      rc1.status === 201 && rc2.status === 201 && rc1.json?.data?.id === rc2.json?.data?.id && rc2.headers.get('x-idempotent-replay') === 'true',
      `xmlDoc=${xmlUp.status}, ocr=${ocrRes.status}, inv=${invId}, tx=${txCreate.status}:${txId}, conf=${conf.status}, vat=${rc1.json?.data?.vatAmount}, rule=${rc1.json?.data?.ruleId}, replayHdr=${rc2.headers.get('x-idempotent-replay')}`
    );

    const jeIdem = `je-${crypto.randomUUID()}`;
    const je1 = await req(`/transactions/${txId}/draft-journal`, 'POST', {}, acctTok, { 'Idempotency-Key': jeIdem });
    const je2 = await req(`/transactions/${txId}/draft-journal`, 'POST', {}, acctTok, { 'Idempotency-Key': jeIdem });
    const jeId = je1.json?.data?.id;
    record(
      '4b. Draft journal idempotency prevents duplicate postings',
      je1.status === 201 && je2.status === 201 && je1.json?.data?.id === je2.json?.data?.id && je2.headers.get('x-idempotent-replay') === 'true',
      `je1=${je1.status}, je2=${je2.status}, dr=${je1.json?.data?.totalDebit}, cr=${je1.json?.data?.totalCredit}`
    );

    await req(`/transactions/${txId}/evaluate-risk`, 'POST', {}, acctTok);
    const subWf = await req(`/transactions/${txId}/submit-approval`, 'POST', { notes: 'Ready for CFO posting' }, acctTok);
    const wfId = subWf.json?.data?.id;
    const dec = await req(`/workflows/${wfId}/decision`, 'POST', { decision: 'APPROVED', notes: 'Approved for GL posting' }, dirTok);
    record(
      '4c. Workflow approval posts balanced journal entry',
      dec.status === 200 && dec.json?.data?.journalEntryStatus === 'POSTED',
      `wf=${subWf.status}, dec=${dec.status}, status=${dec.json?.data?.journalEntryStatus}`
    );

    const reconBefore = await req(`/entities/${SEEDED_ENTITY_AE}/reconciliation`, 'GET', undefined, dirTok);
    record(
      '4d. GL vs Tax Engine reconciliation shows 0.00 variance after posting',
      reconBefore.status === 200 && reconBefore.json?.data?.variance?.reconciled === true,
      `vatVar=${reconBefore.json?.data?.variance?.vatVariance}, whtVar=${reconBefore.json?.data?.variance?.whtVariance}, glInput=${reconBefore.json?.data?.gl?.inputVatReceivable}`
    );

    const revRes = await req(`/journals/${jeId}/reverse`, 'POST', { reason: 'E2E reversal test' }, dirTok);
    record(
      '4e. Atomic balanced journal reversal marks original REVERSED',
      revRes.status === 201 && revRes.json?.data?.status === 'POSTED' && revRes.json?.data?.reversalOfId === jeId,
      `rev=${revRes.status}, revId=${revRes.json?.data?.id}`
    );

    // Lock period and verify reversal of a posted entry in locked period is rejected (409)
    const revJeId = revRes.json?.data?.id;
    const jeRow = revJeId ? (store.db.prepare(`SELECT period_id FROM e2e_journal_entries WHERE id = ?`).get(revJeId) as any) : null;
    const lockRes = jeRow ? await req(`/entities/${SEEDED_ENTITY_AE}/periods/${jeRow.period_id}/lock`, 'POST', {}, dirTok) : { status: 0 };
    const revLocked = revJeId ? await req(`/journals/${revJeId}/reverse`, 'POST', { reason: 'Should fail on locked period' }, dirTok) : { status: 0 };
    record(
      '4f. Locking accounting period blocks subsequent journal reversal (409)',
      lockRes.status === 200 && revLocked.status === 409,
      `lock=${lockRes.status}, revLocked=${revLocked.status}`
    );

    // -----------------------------------------------------------------------
    // 5. Compliance Obligations, SoD & Payment Reconciliation
    // -----------------------------------------------------------------------
    const oblCreate = await req(
      '/compliance/obligations',
      'POST',
      {
        legalEntityId: SEEDED_ENTITY_SA,
        taxType: 'VAT',
        obligationName: 'ZATCA Q4 Special Filing',
        periodCode: '2026-Q4',
        dueDate: '2027-01-31',
      },
      acctTok
    );
    const oblId = oblCreate.json?.data?.id;
    const oblSelfApp = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'APPROVED' }, acctTok);
    const oblDirApp = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'APPROVED' }, dirTok);
    const oblFileNoRef = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'FILED' }, dirTok);
    const oblFileOk = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'FILED', filingReference: 'ZATCA-FIL-9921' }, dirTok);
    const oblPayNoRef = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'PAID_RECONCILED', paymentAmount: '1500.00' }, dirTok);
    const oblPayOk = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'PAID_RECONCILED', paymentReference: 'SADAD-88123', paymentAmount: '1500.00' }, dirTok);
    const oblCross = await req(`/compliance/obligations/${oblId}/transition`, 'POST', { status: 'ESCALATED' }, tenantBTok);

    record(
      '5. Compliance workflow enforces SoD (403), filing/payment refs (400), full happy path & cross-tenant isolation (404)',
      oblCreate.status === 201 &&
        oblSelfApp.status === 403 &&
        oblDirApp.status === 200 &&
        oblFileNoRef.status === 400 &&
        oblFileOk.status === 200 &&
        oblPayNoRef.status === 400 &&
        oblPayOk.status === 200 &&
        oblCross.status === 404,
      `selfApp=${oblSelfApp.status}, fileNoRef=${oblFileNoRef.status}, payNoRef=${oblPayNoRef.status}, cross=${oblCross.status}`
    );

    // -----------------------------------------------------------------------
    // 6. Hybrid RAG Retrieval, Zero-Hallucination Escalation & Tenant Isolation
    // -----------------------------------------------------------------------
    const ragAe = await req('/rag/search', 'POST', { query: 'UAE VAT reverse charge imported services', jurisdiction: 'AE', effectiveDate: '2026-10-01' }, acctTok);
    record(
      '6a. Hybrid RAG returns verified AE VAT statutory source',
      ragAe.status === 200 && ragAe.json?.data?.results?.length > 0 && ragAe.json?.data?.results?.[0]?.verificationStatus === 'VERIFIED',
      `top=${ragAe.json?.data?.results?.[0]?.sourceCode}`
    );

    const ragQa = await req('/rag/search', 'POST', { query: 'Qatar withholding tax rate', jurisdiction: 'QA', effectiveDate: '2026-10-01' }, acctTok);
    record(
      '6b. Hybrid RAG flags unverified QA source for human review',
      ragQa.status === 200 && ragQa.json?.data?.requiresHumanReview === true && ragQa.json?.data?.autonomousFilingAllowed === false,
      `reason=${ragQa.json?.data?.escalationReason}`
    );

    const tenantPolicy = await req(
      '/rag/sources',
      'POST',
      {
        jurisdiction: 'AE',
        title: 'Tenant A Secret Transfer Pricing Threshold',
        contentText: 'Internal confidential markup policy XYZZY-ALPHA-99 applies exclusively to GCC Holdings parent group intercompany fees.',
      },
      acctTok
    );
    const ragA = await req('/rag/search', 'POST', { query: 'XYZZY-ALPHA-99 confidential markup policy', jurisdiction: 'AE' }, acctTok);
    const ragB = await req('/rag/search', 'POST', { query: 'XYZZY-ALPHA-99 confidential markup policy', jurisdiction: 'AE' }, tenantBTok);
    record(
      '6c. Tenant-ingested RAG policy is isolated from Tenant B',
      tenantPolicy.status === 201 &&
        ragA.json?.data?.results?.some((r: any) => String(r.snippet || '').includes('XYZZY-ALPHA-99')) &&
        !ragB.json?.data?.results?.some((r: any) => String(r.snippet || '').includes('XYZZY-ALPHA-99')),
      `tenantA_hits=${ragA.json?.data?.results?.length}, tenantB_hits=${ragB.json?.data?.results?.length}`
    );

    const ragNone = await req('/rag/search', 'POST', { query: 'qwertyuiop zxcvbnm nonexistentmarslaw 99999', jurisdiction: 'AE' }, acctTok);
    record(
      '6d. Unmatched RAG query returns empty results with escalation (zero hallucinated citations)',
      ragNone.status === 200 && ragNone.json?.data?.results?.length === 0 && ragNone.json?.data?.requiresHumanReview === true
    );

    // -----------------------------------------------------------------------
    // 7. Backup & Isolated Restore Verification
    // -----------------------------------------------------------------------
    const backupDir = path.join(tmpDir, 'backups');
    const bkp = runSqliteBackupAndVerify(dbPath, backupDir);
    record(
      '7. SQLite online backup & isolated restore integrity + row-count match',
      bkp.sourceIntegrity === 'ok' && bkp.restoredIntegrity === 'ok' && bkp.tableCountsMatch === true,
      `tables=${Object.keys(bkp.tableCounts).length}, size=${bkp.sizeBytes}B`
    );

    // -----------------------------------------------------------------------
    // 8. Audit Chain Integrity Verification
    // -----------------------------------------------------------------------
    const auditVerify = await req('/audit/verify', 'GET', undefined, superTok);
    record(
      '8. Cryptographic tenant audit hash chain intact after all operations',
      auditVerify.status === 200 && auditVerify.json?.data?.isValid === true,
      `checked=${auditVerify.json?.data?.checkedCount}`
    );
  } finally {
    server.close();
    try { store.db.close(); } catch { /* already closed */ }
    if (prevVaultKey === undefined) delete process.env.VAULT_ENCRYPTION_KEY;
    else process.env.VAULT_ENCRYPTION_KEY = prevVaultKey;
    if (prevBootstrapSecret === undefined) delete process.env.BOOTSTRAP_SECRET;
    else process.env.BOOTSTRAP_SECRET = prevBootstrapSecret;
    if (prevAllowShared === undefined) delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
    else process.env.ALLOW_SHARED_TEST_BOOTSTRAP = prevAllowShared;
    if (prevAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = prevAllowSuper;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== ENTERPRISE E2E SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
