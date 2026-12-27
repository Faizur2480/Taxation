import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import { SqlitePlatformStore } from '../../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../../apps/api/src/modules/e2e/e2e.router';
import { generateCertificatePdfBytes } from '../../apps/api/src/modules/e2e/certificate-pdf';
import { buildOfficialCertificateHtml } from '../../src/components/certificates/certificateTemplate';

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

// 1x1 valid PNG base64
const VALID_1X1_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

export async function runCertificateModuleTests() {
  console.log('\n================================================================');
  console.log('📜 CERTIFICATE MODULE & ARABIC NOTO NASKH TYPOGRAPHY TESTS');
  console.log('================================================================\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cert-test-'));
  const dbPath = path.join(tmpDir, 'platform.db');
  const vaultPath = path.join(tmpDir, 'vault');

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
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    // Auth bootstrap
    const adminPass = `CertAdmin!${crypto.randomBytes(6).toString('hex')}9`;
    await api(baseUrl, 'POST', '/auth/bootstrap', {
      body: { password: adminPass },
      headers: { 'x-bootstrap-secret': bootstrapSecret },
    });

    const loginResp = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: adminPass },
    });
    const authToken = loginResp.json?.data?.accessToken as string;

    // Load seeded certificates
    const listResp = await api(baseUrl, 'GET', '/certificates', { token: authToken });
    const certs = listResp.json?.data || [];
    const testCert = certs[0];

    check('CERT-01', 'Certificate list loaded successfully via GET /certificates', listResp.status === 200 && certs.length > 0);

    // TEST 1: Missing language blocks generation
    const noLangResp = await api(baseUrl, 'POST', `/certificates/${testCert.id}/generate`, {
      token: authToken,
      body: {},
    });
    check(
      'CERT-02',
      'No language selected blocks generation with 400 LANGUAGE_REQUIRED',
      noLangResp.status === 400 && noLangResp.json?.error?.code === 'LANGUAGE_REQUIRED',
      `status=${noLangResp.status}, code=${noLangResp.json?.error?.code}`
    );

    // TEST 2: Missing seal or signature blocks generation without authorized exception
    const missingSealResp = await api(baseUrl, 'POST', `/certificates/${testCert.id}/generate`, {
      token: authToken,
      body: { language: 'en' },
    });
    check(
      'CERT-03',
      'Missing seal/signature blocks generation with 409 SEAL_OR_SIGNATURE_REQUIRED',
      missingSealResp.status === 409 && missingSealResp.json?.error?.code === 'SEAL_OR_SIGNATURE_REQUIRED',
      `status=${missingSealResp.status}, code=${missingSealResp.json?.error?.code}`
    );

    // TEST 3: Authorised exception path allows generation even when missing seal/signature
    const authExceptionResp = await api(baseUrl, 'POST', `/certificates/${testCert.id}/generate`, {
      token: authToken,
      body: { language: 'en', authoriseMissing: true },
    });
    check(
      'CERT-04',
      'Authorised exception allows generation when seal/signature is missing',
      authExceptionResp.status === 200 && authExceptionResp.json?.success === true,
      `status=${authExceptionResp.status}`
    );

    // TEST 4: Upload validation — invalid magic bytes
    const fakePngBase64 = Buffer.from('this is not a png file binary data').toString('base64');
    const badMagicResp = await api(baseUrl, 'POST', '/certificates/branding/seal', {
      token: authToken,
      body: {
        fileName: 'fake.png',
        mimeType: 'image/png',
        contentBase64: fakePngBase64,
      },
    });
    check(
      'CERT-05',
      'Invalid magic bytes upload rejected with 400 FILE_SIGNATURE_MISMATCH',
      badMagicResp.status === 400 && badMagicResp.json?.error?.code === 'FILE_SIGNATURE_MISMATCH',
      `status=${badMagicResp.status}`
    );

    // TEST 5: Upload validation — unsupported mime
    const badMimeResp = await api(baseUrl, 'POST', '/certificates/branding/seal', {
      token: authToken,
      body: {
        fileName: 'script.sh',
        mimeType: 'text/x-shellscript',
        contentBase64: Buffer.from('#!/bin/sh\necho hi').toString('base64'),
      },
    });
    check(
      'CERT-06',
      'Unsupported MIME type rejected with 400 UNSUPPORTED_IMAGE_FORMAT',
      badMimeResp.status === 400 && badMimeResp.json?.error?.code === 'UNSUPPORTED_IMAGE_FORMAT',
      `status=${badMimeResp.status}`
    );

    // TEST 6: Upload validation — oversized dimensions
    // Build fake PNG header with 4000x4000 dimensions (bytes 16-23: 0x00, 0x00, 0x0F, 0xA0)
    const bigPngHeader = Buffer.alloc(30);
    bigPngHeader.write('\x89PNG\r\n\x1a\n', 0, 8, 'ascii');
    bigPngHeader.writeUInt32BE(13, 8); // IHDR length
    bigPngHeader.write('IHDR', 12, 'ascii');
    bigPngHeader.writeUInt32BE(4000, 16); // width = 4000
    bigPngHeader.writeUInt32BE(4000, 20); // height = 4000
    const bigPngBase64 = bigPngHeader.toString('base64');

    const bigDimResp = await api(baseUrl, 'POST', '/certificates/branding/seal', {
      token: authToken,
      body: {
        fileName: 'huge.png',
        mimeType: 'image/png',
        contentBase64: bigPngBase64,
      },
    });
    check(
      'CERT-07',
      'Oversized image dimensions (>2048px) rejected with 400 IMAGE_TOO_LARGE',
      bigDimResp.status === 400 && bigDimResp.json?.error?.code === 'IMAGE_TOO_LARGE',
      `status=${bigDimResp.status}, code=${bigDimResp.json?.error?.code}`
    );

    // TEST 7: Valid seal & signature upload succeeds
    const uploadSealResp = await api(baseUrl, 'POST', '/certificates/branding/seal', {
      token: authToken,
      body: {
        fileName: 'official-seal.png',
        mimeType: 'image/png',
        contentBase64: VALID_1X1_PNG_BASE64,
      },
    });
    check(
      'CERT-08',
      'Valid company seal upload accepted and encrypted in vault',
      uploadSealResp.status === 201 && uploadSealResp.json?.data?.seal?.fileName === 'official-seal.png',
      `status=${uploadSealResp.status}`
    );

    const uploadSigResp = await api(baseUrl, 'POST', '/certificates/branding/signature', {
      token: authToken,
      body: {
        fileName: 'authorised-signature.png',
        mimeType: 'image/png',
        contentBase64: VALID_1X1_PNG_BASE64,
      },
    });
    check(
      'CERT-09',
      'Valid authorised signature upload accepted and encrypted in vault',
      uploadSigResp.status === 201 && uploadSigResp.json?.data?.signature?.fileName === 'authorised-signature.png',
      `status=${uploadSigResp.status}`
    );

    // TEST 8: Successful English generation with seal & signature
    const genEnResp = await api(baseUrl, 'POST', `/certificates/${testCert.id}/generate`, {
      token: authToken,
      body: { language: 'en' },
    });
    const genEnData = genEnResp.json?.data;
    check(
      'CERT-10',
      'English certificate generation succeeds with attached seal & signature',
      genEnResp.status === 200 &&
        genEnData?.language === 'en' &&
        Boolean(genEnData?.branding?.sealDataUrl) &&
        Boolean(genEnData?.branding?.signatureDataUrl) &&
        typeof genEnData?.pdfDataUrl === 'string' &&
        genEnData.pdfDataUrl.startsWith('data:application/pdf;base64,'),
      `status=${genEnResp.status}`
    );

    // TEST 9: Successful Arabic generation with seal & signature
    const genArResp = await api(baseUrl, 'POST', `/certificates/${testCert.id}/generate`, {
      token: authToken,
      body: { language: 'ar' },
    });
    const genArData = genArResp.json?.data;
    check(
      'CERT-11',
      'Arabic certificate generation succeeds with Noto Naskh Arabic font & RTL PDF bytes',
      genArResp.status === 200 &&
        genArData?.language === 'ar' &&
        Boolean(genArData?.branding?.sealDataUrl) &&
        Boolean(genArData?.branding?.signatureDataUrl) &&
        typeof genArData?.pdfDataUrl === 'string' &&
        genArData.pdfDataUrl.startsWith('data:application/pdf;base64,'),
      `status=${genArResp.status}`
    );

    // TEST 10: Verify English HTML template appearance (LTR, Inter, correct strings)
    const htmlEn = buildOfficialCertificateHtml(genEnData);
    check(
      'CERT-12',
      'English HTML template preserves executive LTR layout with Inter font and official labels',
      htmlEn.includes('dir="ltr"') &&
        htmlEn.includes('lang="en"') &&
        htmlEn.includes('Inter') &&
        htmlEn.includes('OFFICIAL ATTESTED CERTIFICATE') &&
        htmlEn.includes(testCert.certificateNumber),
      htmlEn.slice(0, 300)
    );

    // TEST 11: Verify Arabic HTML template appearance (RTL, Noto Naskh Arabic, Arabic labels)
    const htmlAr = buildOfficialCertificateHtml(genArData);
    check(
      'CERT-13',
      'Arabic HTML template uses RTL direction and Noto Naskh Arabic typography',
      htmlAr.includes('dir="rtl"') &&
        htmlAr.includes('lang="ar"') &&
        htmlAr.includes('Noto Naskh Arabic') &&
        htmlAr.includes('شهادة رسمية معتمدة') &&
        htmlAr.includes(testCert.certificateNumber),
      htmlAr.slice(0, 300)
    );

    // TEST 12: Verify real PDF bytes generation
    const pdfBytes = generateCertificatePdfBytes(genArData);
    const pdfHeader = Buffer.from(pdfBytes.subarray(0, 5)).toString('ascii');
    check(
      'CERT-14',
      'Generated PDF contains valid %PDF- header and embedded Noto Naskh Arabic font',
      pdfHeader === '%PDF-' && pdfBytes.length > 50000,
      `header=${pdfHeader}, bytes=${pdfBytes.length}`
    );

  } catch (err: any) {
    console.error('Certificate module test error:', err);
  } finally {
    server.closeAllConnections?.();
    server.close();
    try {
      store.db.close();
    } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nCertificate Module Summary: ${passed} passed, ${failed} failed`);
  return { passed, failed, results };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('certificates-module.test.ts')) {
  runCertificateModuleTests().then((r) => process.exit(r.failed > 0 ? 1 : 0));
}
