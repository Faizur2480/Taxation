import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import { SqlitePlatformStore, generateTotpCode } from '../../apps/api/src/persistence/SqlitePlatformStore';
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

function jwtAlg(token: string): string | null {
  try {
    const part = token.split('.')[0];
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')).alg || null;
  } catch {
    return null;
  }
}

export async function runAuthenticationSessionTests() {
  results.length = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-auth-test-'));
  const bootstrapSecret = `bs_${crypto.randomBytes(16).toString('hex')}`;
  const bootstrapPassword = `BootStrap!${crypto.randomBytes(6).toString('hex')}9`;
  const origBoot = process.env.BOOTSTRAP_SECRET;
  const origDemoPw = process.env.DEMO_USER_PASSWORD;
  const origShared = process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
  const origAllowSuper = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  const origDemoLogin = process.env.ENABLE_DEMO_LOGIN;
  const origNodeEnv = process.env.NODE_ENV;
  const origVaultKey = process.env.VAULT_ENCRYPTION_KEY;

  process.env.NODE_ENV = 'test';
  process.env.BOOTSTRAP_SECRET = bootstrapSecret;
  process.env.VAULT_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  delete process.env.DEMO_USER_PASSWORD;
  delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;
  delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN;
  delete process.env.ENABLE_DEMO_LOGIN;

  const store = new SqlitePlatformStore(path.join(tmpDir, 'auth.db'), path.join(tmpDir, 'vault'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  try {
    console.log('\nAuthentication & Session Lifecycle Integration Tests\n');

    const statusBefore = await api(baseUrl, 'GET', '/auth/status');
    check(
      'Auth status exposes minimal flags with default-off demo login and no secrets',
      statusBefore.status === 200 &&
        statusBefore.json?.data?.authenticated === false &&
        statusBefore.json?.data?.bootstrapClaimed === false &&
        statusBefore.json?.data?.demoLoginEnabled === false &&
        !JSON.stringify(statusBefore.json).includes(bootstrapSecret),
      `status=${statusBefore.status}`
    );

    const earlyLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: bootstrapPassword },
    });
    check('Login is blocked until first-run bootstrap completes', earlyLogin.status === 409 && earlyLogin.json?.error?.code === 'BOOTSTRAP_REQUIRED', `status=${earlyLogin.status}`);

    const badBootstrap = await api(baseUrl, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': 'wrong-secret-value-123' },
      body: { password: bootstrapPassword },
    });
    check('Bootstrap rejects invalid server secret', badBootstrap.status === 403 && badBootstrap.json?.error?.code === 'INVALID_BOOTSTRAP_SECRET', `status=${badBootstrap.status}`);

    const unflaggedBootstrap = await api(baseUrl, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': bootstrapSecret },
      body: { password: bootstrapPassword },
    });
    check('Bootstrap rejects SUPER_ADMIN initialization without BOOTSTRAP_ALLOW_SUPER_ADMIN=true', unflaggedBootstrap.status === 403 && unflaggedBootstrap.json?.error?.code === 'BOOTSTRAP_SUPER_ADMIN_PROHIBITED', `status=${unflaggedBootstrap.status}`);

    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
    const bootstrap = await api(baseUrl, 'POST', '/auth/bootstrap', {
      headers: { 'x-bootstrap-secret': bootstrapSecret },
      body: { password: bootstrapPassword },
    });
    check('Bootstrap claims workspace with SUPER_ADMIN-only scope when explicitly allowed', bootstrap.status === 200 && bootstrap.json?.data?.claimed === true && bootstrap.json?.data?.scope === 'SUPER_ADMIN_ONLY', `status=${bootstrap.status}, scope=${bootstrap.json?.data?.scope}`);

    const superLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: bootstrapPassword },
    });
    const superAccess = superLogin.json?.data?.accessToken as string | undefined;
    const superRefresh = superLogin.json?.data?.refreshToken as string | undefined;
    check(
      'SUPER_ADMIN login returns RS256 access token and refresh token',
      superLogin.status === 200 && Boolean(superAccess) && Boolean(superRefresh) && jwtAlg(superAccess || '') === 'RS256',
      `status=${superLogin.status}, alg=${jwtAlg(superAccess || '')}`
    );
    check(
      'Login response carries tenant-scoped RBAC handoff',
      superLogin.json?.data?.user?.role === 'SUPER_ADMIN' &&
        Boolean(superLogin.json?.data?.user?.tenantId) &&
        (superLogin.json?.data?.user?.permissions || []).includes('admin.roles.manage'),
      `role=${superLogin.json?.data?.user?.role}`
    );

    const badLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: 'WrongPassword!2026' },
    });
    check('Invalid credentials are rejected without enumeration detail', badLogin.status === 401 && badLogin.json?.error?.code === 'INVALID_CREDENTIALS', `status=${badLogin.status}`);

    const me = await api(baseUrl, 'GET', '/auth/me', { token: superAccess });
    check(
      '/auth/me returns tenant, role assignments, memberships, and entitlements',
      me.status === 200 && me.json?.data?.user?.role === 'SUPER_ADMIN' && me.json?.data?.tenant?.tenant_code === 'TNT-GCC-HOLDINGS' && Array.isArray(me.json?.data?.memberships),
      `status=${me.status}`
    );

    const refresh1 = await api(baseUrl, 'POST', '/auth/refresh', { body: { refreshToken: superRefresh } });
    const rotatedAccess = refresh1.json?.data?.accessToken as string | undefined;
    const rotatedRefresh = refresh1.json?.data?.refreshToken as string | undefined;
    check(
      'Refresh rotates access and refresh tokens',
      refresh1.status === 200 && Boolean(rotatedAccess) && Boolean(rotatedRefresh) && rotatedRefresh !== superRefresh,
      `status=${refresh1.status}`
    );

    const reuse = await api(baseUrl, 'POST', '/auth/refresh', { body: { refreshToken: superRefresh } });
    check('Refresh-token reuse revokes the entire family', reuse.status === 401 && reuse.json?.error?.code === 'REFRESH_TOKEN_REUSED', `status=${reuse.status}, code=${reuse.json?.error?.code}`);

    const postReuseRefresh = await api(baseUrl, 'POST', '/auth/refresh', { body: { refreshToken: rotatedRefresh } });
    check('Rotated refresh token is also revoked after reuse detection', postReuseRefresh.status === 401, `status=${postReuseRefresh.status}`);

    const relogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: bootstrapPassword },
    });
    const logoutAccess = relogin.json?.data?.accessToken as string;
    const logoutRefresh = relogin.json?.data?.refreshToken as string;
    const logout = await api(baseUrl, 'POST', '/auth/logout', {
      token: logoutAccess,
      body: { refreshToken: logoutRefresh },
    });
    check('Logout revokes access and refresh sessions', logout.status === 200 && logout.json?.data?.loggedOut === true, `status=${logout.status}`);

    const meAfterLogout = await api(baseUrl, 'GET', '/auth/me', { token: logoutAccess });
    check('Revoked access token cannot call protected auth endpoints', meAfterLogout.status === 401, `status=${meAfterLogout.status}`);
    const refreshAfterLogout = await api(baseUrl, 'POST', '/auth/refresh', { body: { refreshToken: logoutRefresh } });
    check('Revoked refresh token cannot mint a new session', refreshAfterLogout.status === 401, `status=${refreshAfterLogout.status}`);

    const reg = await api(baseUrl, 'POST', '/organizations/register', {
      body: {
        tenantCode: 'AUTH-PRACTICE',
        tenantName: 'Auth Practice Advisory',
        operatingModel: 'CONSULTANCY',
        primaryCountry: 'SA',
        adminName: 'Layla Admin',
        adminEmail: 'layla@authpractice.demo',
        adminPassword: 'LaylaStrong#2026!',
      },
    });
    check(
      'Public organization registration provisions isolated tenant and COMPANY_ADMIN',
      reg.status === 201 && reg.json?.data?.tenant?.operatingModel === 'CONSULTANCY' && reg.json?.data?.adminUser?.role === 'COMPANY_ADMIN',
      `status=${reg.status}`
    );

    const orgLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'layla@authpractice.demo', password: 'LaylaStrong#2026!' },
    });
    const orgAccess = orgLogin.json?.data?.accessToken as string;
    check('Registered organization admin can sign in', orgLogin.status === 200 && Boolean(orgAccess), `status=${orgLogin.status}`);

    const orgMe = await api(baseUrl, 'GET', '/auth/me', { token: orgAccess });
    check(
      'RBAC handoff exposes consultancy entitlements to the new tenant',
      orgMe.status === 200 && orgMe.json?.data?.tenant?.operating_model === 'CONSULTANCY' && orgMe.json?.data?.entitlements?.commercialRelationship === 'CONSULTANCY',
      `status=${orgMe.status}`
    );

    const mfaEnroll = await api(baseUrl, 'POST', '/auth/mfa/enroll', { token: orgAccess });
    const mfaSecret = mfaEnroll.json?.data?.secret as string | undefined;
    check('Authenticated user can enroll TOTP MFA with encrypted-at-rest secret flag', mfaEnroll.status === 200 && Boolean(mfaSecret) && mfaEnroll.json?.data?.encryptedAtRest === true, `status=${mfaEnroll.status}`);

    const mfaBlocked = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'layla@authpractice.demo', password: 'LaylaStrong#2026!' },
    });
    check('MFA-enabled account requires authenticator code', mfaBlocked.status === 401 && mfaBlocked.json?.error?.code === 'MFA_REQUIRED', `status=${mfaBlocked.status}, code=${mfaBlocked.json?.error?.code}`);

    const mfaLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'layla@authpractice.demo', password: 'LaylaStrong#2026!', mfaCode: generateTotpCode(mfaSecret || '') },
    });
    check('Valid TOTP code completes MFA login', mfaLogin.status === 200 && Boolean(mfaLogin.json?.data?.accessToken), `status=${mfaLogin.status}`);

    const demoLoginBlockedByDefault = await api(baseUrl, 'POST', '/auth/demo-login', {
      body: { demoAccountId: 'u-accountant' },
    });
    check('Demo login is disabled (403) by default without ENABLE_DEMO_LOGIN=true', demoLoginBlockedByDefault.status === 403, `status=${demoLoginBlockedByDefault.status}`);

    process.env.ENABLE_DEMO_LOGIN = 'true';
    const demoSuperBlocked = await api(baseUrl, 'POST', '/auth/demo-login', {
      body: { demoAccountId: 'u-superadmin' },
    });
    check('Demo login strictly forbids SUPER_ADMIN even when ENABLE_DEMO_LOGIN=true', demoSuperBlocked.status === 403, `status=${demoSuperBlocked.status}`);

    const demoLogin = await api(baseUrl, 'POST', '/auth/demo-login', {
      body: { demoAccountId: 'u-accountant' },
    });
    const demoRefresh = demoLogin.json?.data?.refreshToken as string | undefined;
    check(
      'Opt-in allowlisted non-privileged demo persona can start an isolated demo session',
      demoLogin.status === 200 && demoLogin.json?.data?.isDemoSession === true && demoLogin.json?.data?.user?.role === 'ACCOUNTANT',
      `status=${demoLogin.status}, role=${demoLogin.json?.data?.user?.role}`
    );

    const demoRefreshRes = await api(baseUrl, 'POST', '/auth/refresh', { body: { refreshToken: demoRefresh } });
    check('Demo session refresh preserves demo-session metadata', demoRefreshRes.status === 200 && demoRefreshRes.json?.data?.isDemoSession === true, `status=${demoRefreshRes.status}`);

    // Verify server-side must_change_password enforcement
    const tempPw = 'LaylaStrong#2026!';
    const rotatedPw = 'LaylaRotated#2027!';
    store.db.prepare(`UPDATE e2e_users SET must_change_password = 1 WHERE LOWER(email) = ?`).run('layla@authpractice.demo');
    const mcpLogin = await api(baseUrl, 'POST', '/auth/login', {
      body: { email: 'layla@authpractice.demo', password: tempPw, mfaCode: generateTotpCode(mfaSecret || '') },
    });
    const mcpToken = mcpLogin.json?.data?.accessToken as string | undefined;
    const mcpMe = mcpToken ? await api(baseUrl, 'GET', '/auth/me', { token: mcpToken }) : null;
    const mcpBlocked = mcpToken ? await api(baseUrl, 'GET', '/entities', { token: mcpToken }) : null;
    const mcpChanged = mcpToken
      ? await api(baseUrl, 'POST', '/auth/change-password', {
          token: mcpToken,
          body: { currentPassword: tempPw, newPassword: rotatedPw },
        })
      : null;
    const mcpUnblocked = mcpToken ? await api(baseUrl, 'GET', '/entities', { token: mcpToken }) : null;
    check(
      'must_change_password restricts protected API access (403) until password is changed',
      mcpLogin.status === 200 &&
        mcpLogin.json?.data?.mustChangePassword === true &&
        mcpMe?.status === 200 &&
        mcpMe?.json?.data?.user?.mustChangePassword === true &&
        mcpBlocked?.status === 403 &&
        mcpBlocked?.json?.error?.code === 'PASSWORD_CHANGE_REQUIRED' &&
        mcpChanged?.status === 200 &&
        mcpUnblocked?.status === 200,
      `login=${mcpLogin.status}, flag=${mcpLogin.json?.data?.mustChangePassword}, blocked=${mcpBlocked?.status}/${mcpBlocked?.json?.error?.code}, changed=${mcpChanged?.status}, after=${mcpUnblocked?.status}`
    );
  } finally {
    if (server) {
      server.closeAllConnections?.();
      server.close();
    }
    if (store?.db) store.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (origBoot === undefined) delete process.env.BOOTSTRAP_SECRET; else process.env.BOOTSTRAP_SECRET = origBoot;
    if (origDemoPw === undefined) delete process.env.DEMO_USER_PASSWORD; else process.env.DEMO_USER_PASSWORD = origDemoPw;
    if (origShared === undefined) delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP; else process.env.ALLOW_SHARED_TEST_BOOTSTRAP = origShared;
    if (origAllowSuper === undefined) delete process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN; else process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = origAllowSuper;
    if (origDemoLogin === undefined) delete process.env.ENABLE_DEMO_LOGIN; else process.env.ENABLE_DEMO_LOGIN = origDemoLogin;
    if (origNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = origNodeEnv;
    if (origVaultKey === undefined) delete process.env.VAULT_ENCRYPTION_KEY; else process.env.VAULT_ENCRYPTION_KEY = origVaultKey;
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  return { passed, failed, results: results.map((r) => ({ name: r.name, status: r.ok ? 'PASSED' : 'FAILED', details: r.detail })) };
}
