import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../apps/api/src/modules/e2e/e2e.router';
import { createApiApp } from '../apps/api/src/main';
import {
  resolveRs256SigningKeys,
  resetCachedRs256Keys,
  getCachedRs256SigningKeys,
  JwtKeyConfigurationError,
} from '../apps/api/src/common/auth/jwt-key-manager';
import { createAuthRateLimiter } from '../apps/api/src/common/middleware/auth-rate-limit.middleware';
import { JwtService } from '../packages/auth/src/jwt/JwtService';
import {
  hashLegacyPasswordScrypt,
  verifyLegacyPasswordScrypt,
} from '../packages/auth/src/providers/LocalAuthProvider';
import { DatabaseEngine } from '../packages/database/src/engine/DatabaseEngine';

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
): Promise<{ status: number; headers: Headers; json: any; text: string }> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers || {}),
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

function generateRsaPairPem(): { privateKey: string; publicKey: string } {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

function expectCode(fn: () => unknown, expectedCode: string): { ok: boolean; actual: string; leaked: boolean } {
  try {
    fn();
    return { ok: false, actual: 'NO_ERROR', leaked: false };
  } catch (err: any) {
    const msg = String(err?.message || '');
    const code = err instanceof JwtKeyConfigurationError ? err.code : String(err?.code || err?.message || '');
    const leaked = msg.includes('PRIVATE KEY') || msg.includes('BEGIN RSA') || msg.includes('MII');
    return { ok: code === expectedCode || msg.includes(expectedCode), actual: code, leaked };
  }
}

async function main() {
  const savedEnv = {
    BOOTSTRAP_SECRET: process.env.BOOTSTRAP_SECRET,
    NODE_ENV: process.env.NODE_ENV,
    ALLOW_LEGACY_V1_AUTH: process.env.ALLOW_LEGACY_V1_AUTH,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_PRIVATE_KEY_PEM: process.env.JWT_PRIVATE_KEY_PEM,
    JWT_PUBLIC_KEY_PEM: process.env.JWT_PUBLIC_KEY_PEM,
    JWT_PRIVATE_KEY_PATH: process.env.JWT_PRIVATE_KEY_PATH,
    JWT_PUBLIC_KEY_PATH: process.env.JWT_PUBLIC_KEY_PATH,
    REQUIRE_PERSISTENT_JWT_KEYS: process.env.REQUIRE_PERSISTENT_JWT_KEYS,
    TRUST_PROXY: process.env.TRUST_PROXY,
    BOOTSTRAP_ALLOW_SUPER_ADMIN: process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN,
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-tax-day2-sec-'));
  const dbPath = path.join(tmpDir, 'day2.db');
  const vaultDir = path.join(tmpDir, 'vault');
  const store = new SqlitePlatformStore(dbPath, vaultDir);

  const e2eApp = express();
  e2eApp.disable('x-powered-by');
  e2eApp.use(express.json({ limit: '2mb' }));
  e2eApp.use('/api/v1/e2e', createE2ERouter(store));
  const e2eServer = http.createServer(e2eApp);
  await new Promise<void>((resolve) => e2eServer.listen(0, '127.0.0.1', resolve));
  const e2ePort = (e2eServer.address() as any).port;
  const e2eBase = `http://127.0.0.1:${e2ePort}/api/v1/e2e`;

  const apiApp = createApiApp();
  const apiServer = http.createServer(apiApp);
  await new Promise<void>((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
  const apiPort = (apiServer.address() as any).port;
  const apiBase = `http://127.0.0.1:${apiPort}`;

  const secret = crypto.randomBytes(24).toString('base64url');
  const strongPass = `Sec_${crypto.randomBytes(8).toString('hex')}!`;

  try {
    // -----------------------------------------------------------------------
    // 1. Bootstrap Protection (Step 2)
    // -----------------------------------------------------------------------
    delete process.env.BOOTSTRAP_SECRET;
    delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    const bootDisabled = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: strongPass });
    record(
      '1a. Bootstrap disabled (403 BOOTSTRAP_DISABLED) when BOOTSTRAP_SECRET unset',
      bootDisabled.status === 403 && bootDisabled.json?.error?.code === 'BOOTSTRAP_DISABLED',
      `status=${bootDisabled.status}, code=${bootDisabled.json?.error?.code}`
    );

    process.env.BOOTSTRAP_SECRET = 'too-short';
    const bootWeakSecret = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: strongPass }, {
      'x-bootstrap-secret': 'too-short',
    });
    record(
      '1b. Bootstrap disabled (403) when server BOOTSTRAP_SECRET < 16 chars',
      bootWeakSecret.status === 403 && bootWeakSecret.json?.error?.code === 'BOOTSTRAP_DISABLED',
      `status=${bootWeakSecret.status}`
    );

    process.env.BOOTSTRAP_SECRET = secret;
    const bootNoHdr = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: strongPass });
    const bootWrongHdr = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: strongPass }, {
      'x-bootstrap-secret': 'wrong-secret-value-123456',
    });
    const leakCheck =
      !bootWrongHdr.text.includes('superadmin') &&
      !bootWrongHdr.text.includes('gccholdings') &&
      !bootWrongHdr.text.includes(secret) &&
      !bootWrongHdr.text.includes('wrong-secret-value');
    record(
      '1c. Bootstrap rejects missing/invalid secret (403) without leaking secret or account info',
      bootNoHdr.status === 403 && bootWrongHdr.status === 403 && leakCheck,
      `missing=${bootNoHdr.status}, wrong=${bootWrongHdr.status}, noLeak=${leakCheck}`
    );

    const bootWeakPass = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: 'short' }, {
      'x-bootstrap-secret': secret,
    });
    record(
      '1d. Bootstrap rejects passwords shorter than 12 chars (400)',
      bootWeakPass.status === 400,
      `status=${bootWeakPass.status}`
    );

    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
    const bootOk = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: strongPass }, {
      'x-bootstrap-secret': secret,
    });
    const hashRows = store.db.prepare(`SELECT id, password_hash FROM e2e_users WHERE password_hash IS NOT NULL`).all() as any[];
    const uniqueHashes = new Set(hashRows.map((r) => r.password_hash));
    const allScrypt = hashRows.length > 0 && hashRows.every((r) => String(r.password_hash).startsWith('scrypt$'));
    record(
      '1e. Authorized bootstrap succeeds (200), uses unique salted scrypt hashes, never returns secret',
      bootOk.status === 200 &&
        allScrypt &&
        uniqueHashes.size === hashRows.length &&
        !bootOk.text.includes(secret),
      `status=${bootOk.status}, users=${hashRows.length}, uniqueHashes=${uniqueHashes.size}`
    );

    const bootRepeat = await httpJson(`${e2eBase}/auth/bootstrap`, 'POST', { password: `Other_${crypto.randomBytes(8).toString('hex')}!` }, {
      'x-bootstrap-secret': secret,
    });
    record(
      '1f. Repeated bootstrap rejected (409 BOOTSTRAP_ALREADY_CLAIMED)',
      bootRepeat.status === 409 && bootRepeat.json?.error?.code === 'BOOTSTRAP_ALREADY_CLAIMED',
      `status=${bootRepeat.status}`
    );

    // Confirm existing password hashes are NEVER overwritten even if bootstrap_claimed flag were reset
    const beforeHash = (store.db.prepare(`SELECT password_hash FROM e2e_users WHERE id = 'u-superadmin'`).get() as any).password_hash;
    store.db.prepare(`DELETE FROM e2e_meta WHERE key = 'bootstrap_claimed'`).run();
    const bootAttemptReset = await httpJson(
      `${e2eBase}/auth/bootstrap`,
      'POST',
      { password: `ResetAttempt_${crypto.randomBytes(8).toString('hex')}!` },
      { 'x-bootstrap-secret': secret }
    );
    const afterHash = (store.db.prepare(`SELECT password_hash FROM e2e_users WHERE id = 'u-superadmin'`).get() as any).password_hash;
    record(
      '1g. Bootstrap never overwrites existing user password hashes',
      beforeHash === afterHash && (bootAttemptReset.status === 200 || bootAttemptReset.status === 409),
      `hashUnchanged=${beforeHash === afterHash}, status=${bootAttemptReset.status}`
    );

    // -----------------------------------------------------------------------
    // 2. Account Enumeration Protection on /auth/status (Step 3)
    // -----------------------------------------------------------------------
    const statusRes = await httpJson(`${e2eBase}/auth/status`);
    const statusData = statusRes.json?.data || {};
    const statusKeys = Object.keys(statusData).sort();
    const allowedKeys = [
      'authenticated',
      'bootstrapClaimed',
      'bootstrapEnabled',
      'demoLoginEnabled',
      'scenarioModelerEnabled',
    ].sort();
    const keysExact = JSON.stringify(statusKeys) === JSON.stringify(allowedKeys);
    const bodyLower = statusRes.text.toLowerCase();
    const noSensitiveFields =
      !bodyLower.includes('@') &&
      !bodyLower.includes('superadmin') &&
      !bodyLower.includes('competitor') &&
      !bodyLower.includes('holdings') &&
      !bodyLower.includes('faizur') &&
      !bodyLower.includes('accounts') &&
      !bodyLower.includes('u-') &&
      !bodyLower.includes('t-');
    record(
      '2a. GET /api/v1/e2e/auth/status exposes only minimal initialization metadata',
      statusRes.status === 200 && keysExact && noSensitiveFields,
      `keys=${statusKeys.join(',')}, noSensitive=${noSensitiveFields}`
    );

    // -----------------------------------------------------------------------
    // 3. Uniform Login Errors (Step 3 & Step 5)
    // -----------------------------------------------------------------------
    const unknownLogin = await httpJson(`${e2eBase}/auth/login`, 'POST', {
      email: 'nonexistent.user@example.invalid',
      password: 'WrongPassword123!',
    });
    const wrongPassLogin = await httpJson(`${e2eBase}/auth/login`, 'POST', {
      email: 'accountant@gccholdings.demo',
      password: 'WrongPassword123!',
    });
    const inactiveEmail = 'inactive.test@gccholdings.demo';
    store.db.prepare(
      `INSERT INTO e2e_users (id, email, full_name, is_active, password_hash, created_at) VALUES (?, ?, ?, 0, ?, ?)`
    ).run('u-inactive-test', inactiveEmail, 'Inactive User', (store.db.prepare(`SELECT password_hash FROM e2e_users WHERE id = 'u-superadmin'`).get() as any).password_hash, new Date().toISOString());
    const inactiveLogin = await httpJson(`${e2eBase}/auth/login`, 'POST', {
      email: inactiveEmail,
      password: strongPass,
    });
    const uniformErrors =
      unknownLogin.status === 401 &&
      wrongPassLogin.status === 401 &&
      inactiveLogin.status === 401 &&
      unknownLogin.json?.error?.code === 'INVALID_CREDENTIALS' &&
      wrongPassLogin.json?.error?.code === 'INVALID_CREDENTIALS' &&
      inactiveLogin.json?.error?.code === 'INVALID_CREDENTIALS' &&
      unknownLogin.json?.error?.message === wrongPassLogin.json?.error?.message &&
      wrongPassLogin.json?.error?.message === inactiveLogin.json?.error?.message;
    record(
      '3a. Unknown email, wrong password, and inactive account return identical 401 responses',
      uniformErrors,
      `statuses=${unknownLogin.status}/${wrongPassLogin.status}/${inactiveLogin.status}, msg="${unknownLogin.json?.error?.message}"`
    );

    // -----------------------------------------------------------------------
    // 4. Legacy /api/v1/auth Disablement & Weak Credential Removal (Step 4)
    // -----------------------------------------------------------------------
    delete process.env.ALLOW_LEGACY_V1_AUTH;
    delete process.env.NODE_ENV;
    const legLoginDefault = await httpJson(`${apiBase}/api/v1/auth/login`, 'POST', {
      email: 'tariq.mansoor@gccdemoholdings.com',
      password: 'AnyPassword123!',
    });
    const legRefreshDefault = await httpJson(`${apiBase}/api/v1/auth/refresh`, 'POST', { refreshToken: 'dummy' });
    const legMfaDefault = await httpJson(`${apiBase}/api/v1/auth/mfa/verify`, 'POST', {
      challengeToken: 'dummy',
      mfaCode: '123456',
    });
    record(
      '4a. Legacy /api/v1/auth/{login,refresh,mfa/verify} return 410 LEGACY_AUTH_DISABLED by default',
      legLoginDefault.status === 410 &&
        legLoginDefault.json?.error?.code === 'LEGACY_AUTH_DISABLED' &&
        legRefreshDefault.status === 410 &&
        legMfaDefault.status === 410,
      `statuses=${legLoginDefault.status}/${legRefreshDefault.status}/${legMfaDefault.status}`
    );

    process.env.NODE_ENV = 'production';
    process.env.ALLOW_LEGACY_V1_AUTH = 'true';
    const legLoginProd = await httpJson(`${apiBase}/api/v1/auth/login`, 'POST', {
      email: 'tariq.mansoor@gccdemoholdings.com',
      password: 'AnyPassword123!',
    });
    record(
      '4b. Legacy /api/v1/auth/login stays disabled (410) in NODE_ENV=production even with ALLOW_LEGACY_V1_AUTH=true',
      legLoginProd.status === 410,
      `status=${legLoginProd.status}`
    );
    delete process.env.NODE_ENV;
    delete process.env.ALLOW_LEGACY_V1_AUTH;

    const seededUsers = Array.from(DatabaseEngine.getInstance().users.values());
    const anySeededHash = seededUsers.some((u) => Boolean(u.passwordHash));
    const anySeededMfa = seededUsers.some((u) => Boolean(u.mfaSecret));
    const anyFounderEmail = seededUsers.some((u) => u.email.toLowerCase().includes('faizurrah2801'));
    const sqliteUsers = store.db.prepare(`SELECT email, full_name FROM e2e_users`).all() as any[];
    const anyFounderInSqlite = sqliteUsers.some(
      (u) => String(u.email).toLowerCase().includes('faizurrah2801') || String(u.full_name).toLowerCase().includes('faizur')
    );
    record(
      '4c. Seeded users contain zero hardcoded password hashes, zero default MFA secrets, zero founder email/name',
      !anySeededHash && !anySeededMfa && !anyFounderEmail && !anyFounderInSqlite,
      `hash=${anySeededHash}, mfa=${anySeededMfa}, founderEmail=${anyFounderEmail}, founderSqlite=${anyFounderInSqlite}`
    );

    const sha256Hash = crypto.createHash('sha256').update('TestPassword123!').digest('hex');
    const scryptHash = hashLegacyPasswordScrypt('TestPassword123!');
    record(
      '4d. Legacy password verifier rejects unsalted SHA-256 and accepts salted scrypt',
      verifyLegacyPasswordScrypt('TestPassword123!', sha256Hash) === false &&
        verifyLegacyPasswordScrypt('TestPassword123!', scryptHash) === true &&
        verifyLegacyPasswordScrypt('WrongPassword!', scryptHash) === false
    );

    record(
      '4e. X-Powered-By header is suppressed on API responses',
      apiApp.get('x-powered-by') === false && legLoginDefault.headers.get('x-powered-by') === null
    );

    // -----------------------------------------------------------------------
    // 5. Bounded Rate Limiting & Shared-IP / Spoofed-Header Safety (Step 5)
    // -----------------------------------------------------------------------
    const limiter = createAuthRateLimiter({
      scope: 'test-auth',
      maxPerIp: 20,
      maxPerIpAndAccount: 3,
      maxPerAccount: 10,
      windowMs: 60_000,
      maxEntries: 5,
    });
    const rlApp = express();
    rlApp.use(express.json());
    rlApp.post('/login', limiter, (_req, res) => res.status(401).json({ error: 'INVALID_CREDENTIALS' }));
    const rlServer = http.createServer(rlApp);
    await new Promise<void>((resolve) => rlServer.listen(0, '127.0.0.1', resolve));
    const rlBase = `http://127.0.0.1:${(rlServer.address() as any).port}`;

    try {
      const statusesA: number[] = [];
      let retryAfterHdr: string | null = null;
      for (let i = 0; i < 4; i++) {
        const r = await httpJson(
          `${rlBase}/login`,
          'POST',
          { email: 'alice@example.com', password: 'x' },
          // Attempt spoofed X-Forwarded-For rotation on each request
          { 'X-Forwarded-For': `203.0.113.${i + 10}` }
        );
        statusesA.push(r.status);
        if (r.status === 429) retryAfterHdr = r.headers.get('retry-after');
      }
      // Second user on the exact same shared IP must still NOT be locked out
      const bobRes = await httpJson(`${rlBase}/login`, 'POST', { email: 'bob@example.com', password: 'x' });
      record(
        '5a. Rate limiter returns 429 + Retry-After, ignores spoofed X-Forwarded-For, and isolates shared-IP users',
        statusesA[0] === 401 &&
          statusesA[1] === 401 &&
          statusesA[2] === 401 &&
          statusesA[3] === 429 &&
          Boolean(retryAfterHdr && Number(retryAfterHdr) >= 1) &&
          bobRes.status === 401,
        `alice=${statusesA.join(',')}, retryAfter=${retryAfterHdr}, bob=${bobRes.status}`
      );

      // Spray many distinct accounts to prove bounded memory cap
      for (let i = 0; i < 20; i++) {
        await httpJson(`${rlBase}/login`, 'POST', { email: `spray${i}@example.com`, password: 'x' });
      }
      record(
        '5b. Rate limiter map size remains strictly bounded <= maxEntries under spray',
        limiter._size() <= 5,
        `size=${limiter._size()}, maxEntries=5`
      );
    } finally {
      await new Promise<void>((resolve) => rlServer.close(() => resolve()));
    }

    // -----------------------------------------------------------------------
    // 6. Persistent JWT Signing Keys Validation (Step 6)
    // -----------------------------------------------------------------------
    const pairA = generateRsaPairPem();
    const pairB = generateRsaPairPem();

    const missRs = expectCode(
      () => resolveRs256SigningKeys({ NODE_ENV: 'production' }),
      'JWT_KEYS_MISSING'
    );
    const partialRs = expectCode(
      () => resolveRs256SigningKeys({ JWT_PRIVATE_KEY_PEM: pairA.privateKey }),
      'JWT_KEYS_INCOMPLETE'
    );
    const invalidPemRs = expectCode(
      () => resolveRs256SigningKeys({ JWT_PRIVATE_KEY_PEM: 'not-a-pem', JWT_PUBLIC_KEY_PEM: pairA.publicKey }),
      'JWT_PRIVATE_KEY_INVALID'
    );
    const mismatchRs = expectCode(
      () => resolveRs256SigningKeys({ JWT_PRIVATE_KEY_PEM: pairA.privateKey, JWT_PUBLIC_KEY_PEM: pairB.publicKey }),
      'JWT_KEY_PAIR_MISMATCH'
    );
    record(
      '6a. RS256 key manager fails closed on missing/partial/invalid/mismatched keys without leaking PEM material',
      missRs.ok &&
        partialRs.ok &&
        invalidPemRs.ok &&
        mismatchRs.ok &&
        !missRs.leaked &&
        !partialRs.leaked &&
        !invalidPemRs.leaked &&
        !mismatchRs.leaked,
      `miss=${missRs.actual}, partial=${partialRs.actual}, invalid=${invalidPemRs.actual}, mismatch=${mismatchRs.actual}`
    );

    // Restart compatibility: issue token with pairA, clear cache, reload pairA, verify token
    process.env.JWT_PRIVATE_KEY_PEM = pairA.privateKey;
    process.env.JWT_PUBLIC_KEY_PEM = pairA.publicKey;
    process.env.REQUIRE_PERSISTENT_JWT_KEYS = 'true';
    resetCachedRs256Keys();
    const loaded1 = getCachedRs256SigningKeys();
    const testPayload = Buffer.from(JSON.stringify({ sub: 'restart-test', kid: loaded1.keyId }));
    const sig = crypto.sign('RSA-SHA256', testPayload, loaded1.privateKey);
    resetCachedRs256Keys();
    const loaded2 = getCachedRs256SigningKeys();
    const verifiedAfterRestart =
      loaded2.source === 'ENV_PEM' &&
      loaded1.keyId === loaded2.keyId &&
      crypto.verify('RSA-SHA256', testPayload, loaded2.publicKey, sig);
    record(
      '6b. Persistent RS256 PEM keys preserve token verification and keyId across cache reset / restart',
      verifiedAfterRestart,
      `source=${loaded2.source}, keyIdMatch=${loaded1.keyId === loaded2.keyId}`
    );

    // File-path key loading check
    const privFile = path.join(tmpDir, 'jwt-priv.pem');
    const pubFile = path.join(tmpDir, 'jwt-pub.pem');
    fs.writeFileSync(privFile, pairB.privateKey, { mode: 0o600 });
    fs.writeFileSync(pubFile, pairB.publicKey, { mode: 0o644 });
    const fileLoaded = resolveRs256SigningKeys({
      NODE_ENV: 'production',
      JWT_PRIVATE_KEY_PATH: privFile,
      JWT_PUBLIC_KEY_PATH: pubFile,
    });
    record(
      '6c. Persistent RS256 file-path keys load and validate in production mode',
      fileLoaded.source === 'FILE_PATH' && fileLoaded.keyId !== loaded1.keyId
    );

    // JwtService fail-closed in production / strict mode
    const prevSecret = process.env.JWT_SECRET;
    const prevNodeEnv = process.env.NODE_ENV;
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    const jwtMissingErr = expectCode(() => new JwtService(), 'JWT_SECRET_MISSING');
    process.env.JWT_SECRET = 'too-short-secret';
    const jwtShortErr = expectCode(() => new JwtService(), 'JWT_SECRET_TOO_SHORT');
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    record(
      '6d. JwtService fails closed in production when JWT_SECRET is missing or < 32 chars',
      jwtMissingErr.ok && jwtShortErr.ok,
      `missing=${jwtMissingErr.actual}, short=${jwtShortErr.actual}`
    );
  } finally {
    resetCachedRs256Keys();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await new Promise<void>((resolve) => e2eServer.close(() => resolve()));
    await new Promise<void>((resolve) => apiServer.close(() => resolve()));
    try { store.db.close(); } catch { /* already closed */ }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== DAY 2 SECURITY VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Day 2 security verification crashed:', err);
  process.exit(1);
});
