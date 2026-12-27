import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import {
  SqlitePlatformStore,
  E2ERole,
  ROLE_PERMISSIONS_MAP,
  decimalToMinor,
  minorToDecimalString,
  currencyDecimals,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  validatePasswordPolicy,
  sha256Hex,
  computeMerkleRoot,
  generateBase32Secret,
  verifyTotpCode,
} from '../../persistence/SqlitePlatformStore';
import { GeminiIntelligenceService } from '../../services/GeminiIntelligenceService';
import { registerEnterpriseRoutes, registerPluginWebhookRoutes } from './enterprise.router';
import { registerOperationsRoutes } from './operations.router';
import { registerRbacRoutes } from './rbac.router';
import { registerCertificateRoutes } from './certificates.router';
import { registerDemo96Routes } from '../demo-personas/demo96.router';
import {
  registerPublicOrganizationRoutes,
  registerOrganizationRoutes,
  listTenantMembershipsForUser,
} from './organizations.router';
import { OidcSsoAdapter } from '../../common/auth/OidcSsoAdapter';
import { getCachedRs256SigningKeys } from '../../common/auth/jwt-key-manager';
import {
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  readRefreshTokenCookie,
} from '../../common/auth/refresh-cookie';
import { createAuthRateLimiter } from '../../common/middleware/auth-rate-limit.middleware';
import { buildSecurityCapabilities, isScenarioModelerEnabled } from '../security/securityCapabilities';
import { FinancialSummaryService } from '../../services/FinancialSummaryService';
import { TaxRuleGovernanceService } from '../../services/TaxRuleGovernanceService';

interface E2EAuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: E2ERole;
  permissions: string[];
  tokenHash: string;
}

interface E2ERequest extends Request {
  e2eUser?: E2EAuthUser;
}

const DUMMY_SCRYPT_HASH = hashPasswordScrypt('timing-equalization-placeholder-never-valid');

function timingSafeSecretEqual(supplied: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(supplied, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function getConfiguredBootstrapSecret(): string | null {
  const secret = process.env.BOOTSTRAP_SECRET?.trim() || '';
  return secret.length >= 16 ? secret : null;
}

/**
 * Demo login feature flag — fail-closed by default.
 * - Default: disabled (false) in all environments.
 * - Enabled only when ENABLE_DEMO_LOGIN=true is explicitly set.
 * - In production, additionally requires ALLOW_DEMO_LOGIN_IN_PROD=true.
 * - SUPER_ADMIN entries are strictly removed from DEMO_PERSONA_DIRECTORY;
 *   demo login never grants SUPER_ADMIN privileges.
 */
function isDemoLoginEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_LOGIN?.trim().toLowerCase();
  if (flag === 'false' || flag === '0') return false;
  if (process.env.NODE_ENV === 'production') {
    const prodOptIn = process.env.ALLOW_DEMO_LOGIN_IN_PROD?.trim().toLowerCase();
    return flag === 'true' && prodOptIn === 'true';
  }
  // Development: only enable if explicitly flagged; never default-on
  return flag === 'true';
}

const DEMO_LOGIN_EMAIL = 'director@gccholdings.demo';
const DEMO_LOGIN_ROLE: E2ERole = 'TAX_DIRECTOR';

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signRs256Jwt(payload: Record<string, any>, expiresInSec = 3600): string {
  const { privateKey, keyId } = getCachedRs256SigningKeys();
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + expiresInSec, iss: 'gcc-tax-e2e', aud: 'gcc-tax-api' };
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: keyId }));
  const body = b64url(JSON.stringify(fullPayload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  const sig = b64url(signer.sign(privateKey));
  return `${header}.${body}.${sig}`;
}

function verifyRs256Jwt(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    if (header.alg !== 'RS256') return null;
    const { publicKey } = getCachedRs256SigningKeys();
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${bodyB64}`);
    const ok = verifier.verify(publicKey, Buffer.from(sigB64, 'base64url'));
    if (!ok) return null;
    const payload = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp < now) return null;
    if (payload.iss !== 'gcc-tax-e2e' || payload.aud !== 'gcc-tax-api') return null;
    return payload;
  } catch {
    return null;
  }
}

function validateMagicBytes(buffer: Buffer, declaredMime: string): boolean {
  if (buffer.length < 4) return false;
  if (declaredMime === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (declaredMime === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (declaredMime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (declaredMime === 'application/xml' || declaredMime === 'text/xml') {
    const head = buffer.subarray(0, 200).toString('utf8').trimStart();
    return head.startsWith('<?xml') || head.startsWith('<Invoice') || head.startsWith('<ubl:Invoice') || head.startsWith('<');
  }
  if (declaredMime === 'text/plain') {
    // Reject binary NUL bytes in plain-text invoices
    return !buffer.subarray(0, Math.min(buffer.length, 1024)).includes(0x00);
  }
  return false;
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  const neutralized = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function handleError(res: Response, err: any) {
  const statusCode = Number(err?.statusCode || 500);
  const code = err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message = statusCode >= 500 && !err?.code ? 'Unexpected server error' : String(err?.message || 'Request failed');
  res.status(statusCode).json({ success: false, error: { code, message, statusCode } });
}

export function createE2ERouter(customStore?: SqlitePlatformStore): Router {
  const store = customStore || SqlitePlatformStore.getInstance();
  const router = Router();

  const loginRateLimit = createAuthRateLimiter({
    scope: 'e2e-login',
    maxPerIp: 60,
    maxPerIpAndAccount: 10,
    maxPerAccount: 25,
    windowMs: 15 * 60 * 1000,
    maxEntries: 10_000,
  });
  const bootstrapRateLimit = createAuthRateLimiter({
    scope: 'e2e-bootstrap',
    maxPerIp: 10,
    windowMs: 15 * 60 * 1000,
    maxEntries: 2_000,
  });
  const refreshRateLimit = createAuthRateLimiter({
    scope: 'e2e-refresh',
    maxPerIp: 30,
    windowMs: 60 * 1000,
    maxEntries: 5_000,
  });

  // Middleware: Require valid RS256 Bearer session backed by e2e_sessions
  const requireE2EAuth = (req: E2ERequest, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Bearer access token required.' } });
    }
    const token = auth.slice(7).trim();
    const payload = verifyRs256Jwt(token);
    if (!payload) {
      return res.status(401).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid or expired RS256 token.' } });
    }
    const tokenHash = sha256Hex(token);
    const session = store.db
      .prepare(`SELECT * FROM e2e_sessions WHERE token_hash = ? AND is_revoked = 0`)
      .get(tokenHash) as any;

    if (!session || session.expires_at < new Date().toISOString()) {
      return res.status(401).json({ success: false, error: { code: 'SESSION_REVOKED', message: 'Session is revoked or expired.' } });
    }

    const user = store.db
      .prepare(`SELECT id, email, full_name, is_active, must_change_password FROM e2e_users WHERE id = ?`)
      .get(session.user_id) as any;

    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, error: { code: 'USER_INACTIVE', message: 'User account is inactive.' } });
    }

    const role = session.role_code as E2ERole;
    const activeTenant = store.db
      .prepare(`SELECT status FROM e2e_tenants WHERE id = ?`)
      .get(session.tenant_id) as { status: string } | undefined;
    if (!activeTenant) {
      return res.status(401).json({ success: false, error: { code: 'TENANT_NOT_FOUND', message: 'Organization not found.' } });
    }
    if (activeTenant.status === 'SUSPENDED' && role !== 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, error: { code: 'TENANT_SUSPENDED', message: 'This organization is currently suspended.' } });
    }

    // Enforce mandatory password rotation server-side before allowing general API access
    const pwdChangeAllowedPaths = new Set(['/auth/me', '/auth/change-password', '/auth/logout', '/auth/logout-all']);
    if (Boolean(user.must_change_password) && !pwdChangeAllowedPaths.has(req.path)) {
      store.appendAudit(session.tenant_id, user.id, role, 'PASSWORD_CHANGE_REQUIRED_BLOCKED', 'ROUTE', req.path, {});
      return res.status(403).json({
        success: false,
        error: {
          code: 'PASSWORD_CHANGE_REQUIRED',
          message: 'Password change is required before accessing platform resources. Use POST /auth/change-password.',
        },
      });
    }

    req.e2eUser = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      tenantId: session.tenant_id,
      role,
      permissions: ROLE_PERMISSIONS_MAP[role] || [],
      tokenHash,
    };
    next();
  };

  const requirePerm = (perm: string) => (req: E2ERequest, res: Response, next: NextFunction) => {
    if (!req.e2eUser) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
    }
    if (!req.e2eUser.permissions.includes(perm)) {
      store.appendAudit(req.e2eUser.tenantId, req.e2eUser.id, req.e2eUser.role, 'AUTHZ_DENIED', 'ROUTE', req.path, { requiredPermission: perm });
      return res.status(403).json({
        success: false,
        error: { code: 'PERMISSION_DENIED', message: `Role '${req.e2eUser.role}' lacks required permission '${perm}'.` },
      });
    }
    next();
  };

  // =========================================================================
  // PUBLIC AUTH & FIRST-RUN BOOTSTRAP
  // =========================================================================
  // Minimal public initialization status — never exposes accounts, roles, tenants, or secrets (P00-01).
  router.get('/auth/status', (req: E2ERequest, res) => {
    const auth = req.headers.authorization;
    let authenticated = false;
    let account: { id: string; email: string; role: string } | undefined;
    if (auth && auth.startsWith('Bearer ')) {
      const token = auth.slice(7).trim();
      const payload = verifyRs256Jwt(token);
      if (payload?.sub) {
        const session = store.db
          .prepare(`SELECT user_id, role_code, expires_at FROM e2e_sessions WHERE token_hash = ? AND is_revoked = 0`)
          .get(sha256Hex(token)) as any;
        if (session && session.expires_at >= new Date().toISOString()) {
          authenticated = true;
          account = { id: session.user_id, email: String(payload.email || ''), role: String(session.role_code || '') };
        }
      }
    }
    res.json({
      success: true,
      data: authenticated
        ? {
            authenticated: true,
            account,
            bootstrapClaimed: store.isBootstrapClaimed(),
            bootstrapEnabled: Boolean(getConfiguredBootstrapSecret()),
            demoLoginEnabled: isDemoLoginEnabled(),
            scenarioModelerEnabled: isScenarioModelerEnabled(),
          }
        : {
            authenticated: false,
            bootstrapClaimed: store.isBootstrapClaimed(),
            bootstrapEnabled: Boolean(getConfiguredBootstrapSecret()),
            demoLoginEnabled: isDemoLoginEnabled(),
            scenarioModelerEnabled: isScenarioModelerEnabled(),
          },
    });
  });

  // Public non-sensitive feature flags (fail-closed defaults)
  router.get('/features', (_req, res) => {
    res.json({
      success: true,
      data: {
        scenarioModelerEnabled: isScenarioModelerEnabled(),
      },
    });
  });

  // One-time bootstrap strictly gated by server-side BOOTSTRAP_SECRET (>= 16 chars)
  // In production, also requires ALLOW_BOOTSTRAP_IN_PROD=true.
  // SUPER_ADMIN initialization requires BOOTSTRAP_ALLOW_SUPER_ADMIN=true.
  router.post('/auth/bootstrap', bootstrapRateLimit, (req, res) => {
    try {
      const isProd = process.env.NODE_ENV === 'production';
      if (isProd && process.env.ALLOW_BOOTSTRAP_IN_PROD?.trim().toLowerCase() !== 'true') {
        throw {
          statusCode: 403,
          code: 'BOOTSTRAP_PROHIBITED_IN_PROD',
          message: 'Workspace bootstrap is prohibited in production unless ALLOW_BOOTSTRAP_IN_PROD=true is explicitly set.',
        };
      }
      const configuredSecret = getConfiguredBootstrapSecret();
      if (!configuredSecret) {
        throw {
          statusCode: 403,
          code: 'BOOTSTRAP_DISABLED',
          message: 'Workspace bootstrap is disabled until a strong BOOTSTRAP_SECRET (>= 16 chars) is configured on the server.',
        };
      }
      if (store.isBootstrapClaimed()) {
        throw {
          statusCode: 409,
          code: 'BOOTSTRAP_ALREADY_CLAIMED',
          message: 'Workspace bootstrap has already been completed.',
        };
      }
      const headerSecret = typeof req.headers['x-bootstrap-secret'] === 'string' ? req.headers['x-bootstrap-secret'].trim() : '';
      const bodySecret = typeof req.body?.bootstrapSecret === 'string' ? req.body.bootstrapSecret.trim() : '';
      const suppliedSecret = headerSecret || bodySecret;

      if (!suppliedSecret || !timingSafeSecretEqual(suppliedSecret, configuredSecret)) {
        throw {
          statusCode: 403,
          code: 'INVALID_BOOTSTRAP_SECRET',
          message: 'Bootstrap authorization failed.',
        };
      }

      const allowSuperAdmin = process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN?.trim().toLowerCase() === 'true';
      const requestedRole = String(req.body?.role || '').trim().toUpperCase();
      if (requestedRole === 'SUPER_ADMIN' && !allowSuperAdmin) {
        throw {
          statusCode: 403,
          code: 'BOOTSTRAP_SUPER_ADMIN_PROHIBITED',
          message: 'SUPER_ADMIN provisioning via bootstrap is disabled without BOOTSTRAP_ALLOW_SUPER_ADMIN=true.',
        };
      }

      const password = String(req.body?.password || '');
      const sharedTestMode =
        !isProd &&
        process.env.ALLOW_SHARED_TEST_BOOTSTRAP?.trim().toLowerCase() === 'true';
      const result = store.claimBootstrapPassword(password, { sharedTestMode, allowSuperAdmin });
      res.status(200).json({
        success: true,
        data: {
          claimed: true,
          scope: result.scope,
          usersInitialized: result.usersInitialized,
          message: 'Workspace initialized successfully.',
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // TEMPORARY DEMO-ONLY PERSONA DIRECTORY (remove after demo review completes)
  // Strictly gated by isDemoLoginEnabled() and allowlisted to synthetic .demo accounts.
  // ---------------------------------------------------------------------------
  const DEMO_PERSONA_DIRECTORY = [
    {
      id: 'u-tenant-b',
      email: 'admin@competitor.demo',
      roleCode: 'COMPANY_ADMIN' as E2ERole,
      handle: '@companyadmin',
      name: 'Rashid Al-Kuwari',
      nameAr: 'راشد الكواري',
      roleLabel: 'Company Administrator (Tenant B)',
      roleLabelAr: 'مدير الشركة (مستأجر معزول B)',
      category: 'PLATFORM_ADMIN',
      scopeLabel: 'Tenant B',
      scopeLabelAr: 'مستأجر B',
      accent: 'slate',
    },
    {
      id: 'u-director',
      email: 'director@gccholdings.demo',
      roleCode: 'TAX_DIRECTOR' as E2ERole,
      handle: '@director',
      name: 'Tariq Al-Mansoor',
      nameAr: 'طارق المنصور',
      roleLabel: 'Group Tax Director (Approver)',
      roleLabelAr: 'مدير الضرائب للمجموعة (معتمد)',
      category: 'EXECUTIVE_TAX',
      scopeLabel: 'Executive',
      scopeLabelAr: 'تنفيذي',
      accent: 'blue',
    },
    {
      id: 'u-consultant-ae',
      email: 'consultant.ae@advisory.demo',
      roleCode: 'TAX_CONSULTANT' as E2ERole,
      handle: '@consultant',
      name: 'Sarah Jenkins',
      nameAr: 'سارة جينكينز',
      roleLabel: 'UAE Tax Consultant (Entity Scoped)',
      roleLabelAr: 'مستشار ضريبي للإمارات',
      category: 'EXECUTIVE_TAX',
      scopeLabel: 'Advisory',
      scopeLabelAr: 'استشارات',
      accent: 'emerald',
    },
    {
      id: 'u-accountant',
      email: 'accountant@gccholdings.demo',
      roleCode: 'ACCOUNTANT' as E2ERole,
      handle: '@accountant',
      name: 'Fatima Al-Zahra',
      nameAr: 'فاطمة الزهراء',
      roleLabel: 'Senior Accountant (Preparer)',
      roleLabelAr: 'محاسب أول (معدّ)',
      category: 'FINANCE_AUDIT',
      scopeLabel: 'Finance',
      scopeLabelAr: 'المالية',
      accent: 'orange',
    },
    {
      id: 'u-auditor',
      email: 'auditor@gccholdings.demo',
      roleCode: 'AUDITOR' as E2ERole,
      handle: '@auditor',
      name: 'Elena Rostova',
      nameAr: 'إيلينا روستوفا',
      roleLabel: 'Internal Auditor (Read Only)',
      roleLabelAr: 'مدقق داخلي (قراءة فقط)',
      category: 'FINANCE_AUDIT',
      scopeLabel: 'Assurance',
      scopeLabelAr: 'تدقيق',
      accent: 'teal',
    },
    {
      id: 'u-cfo',
      email: 'cfo@gccholdings.demo',
      roleCode: 'CFO' as E2ERole,
      handle: '@cfo',
      name: 'Nadia Al-Qasimi (CFO)',
      nameAr: 'نادية القاسمي (المدير المالي)',
      roleLabel: 'Group CFO',
      roleLabelAr: 'المدير المالي للمجموعة',
      category: 'EXECUTIVE_TAX',
      scopeLabel: 'Executive',
      scopeLabelAr: 'تنفيذي',
      accent: 'blue',
    },
    {
      id: 'u-practice-mgr',
      email: 'practice.manager@gccholdings.demo',
      roleCode: 'PRACTICE_MANAGER' as E2ERole,
      handle: '@practicemanager',
      name: 'Tariq Al-Harbi (Practice Manager)',
      nameAr: 'طارق الحربي (مدير الممارسة)',
      roleLabel: 'Practice Manager',
      roleLabelAr: 'مدير الممارسة المهنية',
      category: 'EXECUTIVE_TAX',
      scopeLabel: 'Practice',
      scopeLabelAr: 'الممارسة',
      accent: 'emerald',
    },
    {
      id: 'u-tax-mgr',
      email: 'tax.manager@gccholdings.demo',
      roleCode: 'TAX_MANAGER' as E2ERole,
      handle: '@taxmanager',
      name: 'Fatima Al-Kuwari (Tax Manager)',
      nameAr: 'فاطمة الكواري (مديرة الضرائب)',
      roleLabel: 'Tax Manager',
      roleLabelAr: 'مدير الضرائب',
      category: 'EXECUTIVE_TAX',
      scopeLabel: 'Tax',
      scopeLabelAr: 'الضرائب',
      accent: 'emerald',
    },
    {
      id: 'u-sr-consultant',
      email: 'senior.consultant@advisory.demo',
      roleCode: 'SENIOR_TAX_CONSULTANT' as E2ERole,
      handle: '@srconsultant',
      name: 'Omar Al-Otaibi (Senior Tax Consultant)',
      nameAr: 'عمر العتيبي (مستشار ضريبي أول)',
      roleLabel: 'Senior Tax Consultant',
      roleLabelAr: 'مستشار ضريبي أول',
      category: 'EXECUTIVE_TAX',
      scopeLabel: 'Advisory',
      scopeLabelAr: 'استشارات',
      accent: 'emerald',
    },
    {
      id: 'u-finance-mgr',
      email: 'finance.manager@gccholdings.demo',
      roleCode: 'FINANCE_MANAGER' as E2ERole,
      handle: '@financemanager',
      name: 'Khalid Mansoor (Finance Manager)',
      nameAr: 'خالد منصور (مدير المالية)',
      roleLabel: 'Finance Manager',
      roleLabelAr: 'مدير الشؤون المالية',
      category: 'FINANCE_AUDIT',
      scopeLabel: 'Finance',
      scopeLabelAr: 'المالية',
      accent: 'orange',
    },
    {
      id: 'u-compliance',
      email: 'compliance@gccholdings.demo',
      roleCode: 'COMPLIANCE_OFFICER' as E2ERole,
      handle: '@compliance',
      name: 'Sarah Al-Thani (Compliance Officer)',
      nameAr: 'سارة الثاني (مسؤولة الامتثال)',
      roleLabel: 'Compliance Officer',
      roleLabelAr: 'مسؤول الامتثال',
      category: 'FINANCE_AUDIT',
      scopeLabel: 'Compliance',
      scopeLabelAr: 'الامتثال',
      accent: 'teal',
    },
    {
      id: 'u-crm',
      email: 'crm@gccholdings.demo',
      roleCode: 'CLIENT_RELATIONSHIP_MANAGER' as E2ERole,
      handle: '@crm',
      name: 'Zaid Al-Shammari (CRM Manager)',
      nameAr: 'زيد الشمري (مدير علاقات العملاء)',
      roleLabel: 'Client Relationship Manager',
      roleLabelAr: 'مدير علاقات العملاء',
      category: 'PLATFORM_ADMIN',
      scopeLabel: 'Clients',
      scopeLabelAr: 'العملاء',
      accent: 'slate',
    },
    {
      id: 'u-ops',
      email: 'ops@gccholdings.demo',
      roleCode: 'OPERATIONS_EXECUTIVE' as E2ERole,
      handle: '@ops',
      name: 'Hassan Al-Nuaimi (Operations Executive)',
      nameAr: 'حسن النعيمي (تنفيذي العمليات)',
      roleLabel: 'Operations Executive',
      roleLabelAr: 'تنفيذي العمليات',
      category: 'PLATFORM_ADMIN',
      scopeLabel: 'Operations',
      scopeLabelAr: 'العمليات',
      accent: 'slate',
    },
    {
      id: 'u-employee',
      email: 'employee@gccholdings.demo',
      roleCode: 'EMPLOYEE' as E2ERole,
      handle: '@employee',
      name: 'Mariam Al-Mazrouei (Employee)',
      nameAr: 'مريم المزروعي (موظفة)',
      roleLabel: 'Employee',
      roleLabelAr: 'موظف',
      category: 'FINANCE_AUDIT',
      scopeLabel: 'Self-Service',
      scopeLabelAr: 'الخدمة الذاتية',
      accent: 'orange',
    },
    {
      id: 'u-client-user',
      email: 'client@saudioperations.demo',
      roleCode: 'CLIENT_USER' as E2ERole,
      handle: '@clientuser',
      name: 'Dr. Nasser Al-Dosari (Client User)',
      nameAr: 'د. ناصر الدوسري (مستخدم العميل)',
      roleLabel: 'Client User (External)',
      roleLabelAr: 'مستخدم العميل (خارجي)',
      category: 'FINANCE_AUDIT',
      scopeLabel: 'Client Portal',
      scopeLabelAr: 'بوابة العميل',
      accent: 'teal',
    },
  ];

  // Safe public metadata list for temporary demo persona cards (no emails, passwords, or secrets)
  router.get('/auth/demo-accounts', (_req, res) => {
    try {
      if (!isDemoLoginEnabled()) {
        throw {
          statusCode: 403,
          code: 'DEMO_LOGIN_DISABLED',
          message: 'Demo login is disabled in this environment.',
        };
      }

      const activeAccounts = DEMO_PERSONA_DIRECTORY.filter((p) => {
        // SUPER_ADMIN is never allowed through demo login, even if somehow present
        if (p.roleCode === 'SUPER_ADMIN') return false;
        const row = store.db
          .prepare(
            `SELECT u.id
             FROM e2e_users u
             JOIN e2e_memberships m ON m.user_id = u.id
             WHERE u.id = ? AND LOWER(u.email) = ? AND u.is_active = 1
               AND m.role_code = ? AND m.is_active = 1
             LIMIT 1`
          )
          .get(p.id, p.email, p.roleCode);
        return Boolean(row);
      }).map(({ email: _email, ...safeMeta }) => safeMeta);

      res.json({ success: true, data: { accounts: activeAccounts } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Temporary, configurable single-click Demo Login (isolated to allowlisted synthetic .demo accounts)
  router.post('/auth/demo-login', loginRateLimit, (req, res) => {
    try {
      if (!isDemoLoginEnabled()) {
        throw {
          statusCode: 403,
          code: 'DEMO_LOGIN_DISABLED',
          message: 'Demo login is disabled in this environment. Please sign in with your enterprise credentials.',
        };
      }

      const requestedId =
        typeof req.body?.demoAccountId === 'string' && req.body.demoAccountId.trim()
          ? req.body.demoAccountId.trim()
          : null;

      let targetEmail = DEMO_LOGIN_EMAIL;
      let targetRole: E2ERole = DEMO_LOGIN_ROLE;

      if (requestedId) {
        const allowed = DEMO_PERSONA_DIRECTORY.find((p) => p.id === requestedId);
        if (!allowed || !allowed.email.endsWith('.demo')) {
          throw {
            statusCode: 403,
            code: 'DEMO_ACCOUNT_NOT_ALLOWED',
            message: 'Requested account is not an approved synthetic demo profile.',
          };
        }
        targetEmail = allowed.email;
        targetRole = allowed.roleCode;
      }

      const user = store.db
        .prepare(`SELECT * FROM e2e_users WHERE LOWER(email) = ? AND is_active = 1`)
        .get(targetEmail) as any;
      if (!user || !String(user.email || '').toLowerCase().endsWith('.demo')) {
        throw {
          statusCode: 404,
          code: 'DEMO_ACCOUNT_UNAVAILABLE',
          message: 'Synthetic demo account is not provisioned in this workspace.',
        };
      }

      const mem = store.db
        .prepare(`SELECT * FROM e2e_memberships WHERE user_id = ? AND role_code = ? AND is_active = 1 LIMIT 1`)
        .get(user.id, targetRole) as any;
      if (!mem) {
        throw {
          statusCode: 403,
          code: 'DEMO_ROLE_MISMATCH',
          message: 'Demo account membership does not match the approved demo role.',
        };
      }

      // DENY: Demo login must never grant SUPER_ADMIN privileges
      if (mem.role_code === 'SUPER_ADMIN') {
        throw {
          statusCode: 403,
          code: 'SUPER_ADMIN_DEMO_BLOCKED',
          message: 'Demo login cannot authenticate SUPER_ADMIN accounts.',
        };
      }

      const role = mem.role_code as E2ERole;
      const accessToken = signRs256Jwt({
        sub: user.id,
        email: user.email,
        tenantId: mem.tenant_id,
        role,
        isDemoSession: true,
        jti: crypto.randomUUID(),
      });
      const tokenHash = sha256Hex(accessToken);
      const refreshToken = crypto.randomBytes(40).toString('base64url');
      const refreshHash = sha256Hex(refreshToken);
      const familyId = `fam-demo-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
      const refreshExpiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

      store.db
        .prepare(
          `INSERT INTO e2e_sessions (id, tenant_id, user_id, token_hash, role_code, is_revoked, issued_at, expires_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
        )
        .run(`ses-${crypto.randomUUID()}`, mem.tenant_id, user.id, tokenHash, role, now, expiresAt);

      store.db
        .prepare(
          `INSERT INTO e2e_refresh_tokens (id, tenant_id, user_id, family_id, token_hash, replaced_by_hash, access_token_hash, role_code, is_revoked, issued_at, expires_at)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?)`
        )
        .run(`rft-${crypto.randomUUID()}`, mem.tenant_id, user.id, familyId, refreshHash, tokenHash, role, now, refreshExpiresAt);

      store.appendAudit(mem.tenant_id, user.id, role, 'DEMO_LOGIN_SUCCESS', 'SESSION', tokenHash.slice(0, 12), {
        email: user.email,
        role,
        demoAccountId: user.id,
        isDemoSession: true,
      });

      setRefreshTokenCookie(req, res, refreshToken, 24 * 3600 * 1000);
      res.json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          tokenType: 'Bearer',
          expiresAt,
          isDemoSession: true,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            tenantId: mem.tenant_id,
            role,
            mfaEnabled: Boolean(user.mfa_enabled),
            permissions: ROLE_PERMISSIONS_MAP[role] || [],
          },
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/auth/login', loginRateLimit, (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const mfaCode = req.body?.mfaCode ? String(req.body.mfaCode) : undefined;

      if (!email || !password) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Email and password are required.' };
      }

      if (!store.isBootstrapClaimed()) {
        throw { statusCode: 409, code: 'BOOTSTRAP_REQUIRED', message: 'Workspace initialization is required before sign-in.' };
      }

      const user = store.db.prepare(`SELECT * FROM e2e_users WHERE LOWER(email) = ?`).get(email) as any;
      if (!user || !user.is_active || !user.password_hash) {
        verifyPasswordScrypt(password, DUMMY_SCRYPT_HASH);
        throw { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' };
      }

      if (!verifyPasswordScrypt(password, user.password_hash)) {
        const memAny = store.db.prepare(`SELECT tenant_id, role_code FROM e2e_memberships WHERE user_id = ? LIMIT 1`).get(user.id) as any;
        if (memAny) store.appendAudit(memAny.tenant_id, user.id, memAny.role_code, 'AUTH_LOGIN_FAILED', 'USER', user.id, {});
        throw { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' };
      }

      const mem = store.db
        .prepare(`SELECT m.*, t.status AS tenant_status FROM e2e_memberships m JOIN e2e_tenants t ON t.id = m.tenant_id WHERE m.user_id = ? AND m.is_active = 1 AND (t.status != 'SUSPENDED' OR m.role_code = 'SUPER_ADMIN') ORDER BY m.created_at ASC LIMIT 1`)
        .get(user.id) as any;
      if (!mem) {
        const anyMem = store.db
          .prepare(`SELECT t.status FROM e2e_memberships m JOIN e2e_tenants t ON t.id = m.tenant_id WHERE m.user_id = ? AND m.is_active = 1 LIMIT 1`)
          .get(user.id) as any;
        if (anyMem && anyMem.status === 'SUSPENDED') {
          throw { statusCode: 403, code: 'TENANT_SUSPENDED', message: 'Your organization is currently suspended. Contact your platform administrator.' };
        }
        throw { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' };
      }

      if (user.mfa_enabled) {
        if (!user.mfa_secret) {
          return res.json({
            success: true,
            data: { requiresMfaEnrollment: true, userId: user.id, email: user.email },
          });
        }
        const plainMfaSecret = store.decryptFieldSecret(user.mfa_secret);
        if (!plainMfaSecret || !mfaCode || !verifyTotpCode(plainMfaSecret, mfaCode)) {
          return res.status(401).json({
            success: false,
            error: { code: 'MFA_REQUIRED', message: 'Valid 6-digit TOTP MFA code required.' },
          });
        }
      }

      const role = mem.role_code as E2ERole;
      const accessToken = signRs256Jwt({
        sub: user.id,
        email: user.email,
        tenantId: mem.tenant_id,
        role,
        jti: crypto.randomUUID(),
      });
      const tokenHash = sha256Hex(accessToken);
      const refreshToken = crypto.randomBytes(40).toString('base64url');
      const refreshHash = sha256Hex(refreshToken);
      const familyId = `fam-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
      const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      store.db
        .prepare(`INSERT INTO e2e_sessions (id, tenant_id, user_id, token_hash, role_code, is_revoked, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`)
        .run(`ses-${crypto.randomUUID()}`, mem.tenant_id, user.id, tokenHash, role, now, expiresAt);

      store.db
        .prepare(`INSERT INTO e2e_refresh_tokens (id, tenant_id, user_id, family_id, token_hash, replaced_by_hash, access_token_hash, role_code, is_revoked, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?)`)
        .run(`rft-${crypto.randomUUID()}`, mem.tenant_id, user.id, familyId, refreshHash, tokenHash, role, now, refreshExpiresAt);

      store.appendAudit(mem.tenant_id, user.id, role, 'AUTH_LOGIN_SUCCESS', 'SESSION', tokenHash.slice(0, 12), { email });

      setRefreshTokenCookie(req, res, refreshToken, 7 * 24 * 3600 * 1000);
      res.json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          tokenType: 'Bearer',
          expiresAt,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            tenantId: mem.tenant_id,
            role,
            mfaEnabled: Boolean(user.mfa_enabled),
            mustChangePassword: Boolean(user.must_change_password),
            permissions: ROLE_PERMISSIONS_MAP[role] || [],
          },
          mustChangePassword: Boolean(user.must_change_password),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Public Refresh Token Rotation with Family Reuse Detection
  router.post('/auth/refresh', refreshRateLimit, (req, res) => {
    try {
      const supplied = String(req.body?.refreshToken || readRefreshTokenCookie(req) || '').trim();
      if (!supplied) {
        clearRefreshTokenCookie(req, res);
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'refreshToken is required.' };
      }
      const oldHash = sha256Hex(supplied);
      const rec = store.db.prepare(`SELECT * FROM e2e_refresh_tokens WHERE token_hash = ?`).get(oldHash) as any;
      if (!rec) {
        clearRefreshTokenCookie(req, res);
        throw { statusCode: 401, code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token not recognized.' };
      }

      if (rec.is_revoked || rec.replaced_by_hash) {
        // Reuse detected! Revoke entire token family immediately.
        store.db.prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE family_id = ?`).run(rec.family_id);
        store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE user_id = ? AND tenant_id = ?`).run(rec.user_id, rec.tenant_id);
        store.appendAudit(rec.tenant_id, rec.user_id, rec.role_code, 'REFRESH_TOKEN_REUSE_DETECTED', 'SESSION', rec.family_id, { revokedFamily: true });
        clearRefreshTokenCookie(req, res);
        throw { statusCode: 401, code: 'REFRESH_TOKEN_REUSED', message: 'Refresh token reuse detected. All sessions in this family have been revoked.' };
      }

      if (rec.expires_at < new Date().toISOString()) {
        clearRefreshTokenCookie(req, res);
        throw { statusCode: 401, code: 'REFRESH_TOKEN_EXPIRED', message: 'Refresh token expired. Sign in again.' };
      }

      const user = store.db.prepare(`SELECT * FROM e2e_users WHERE id = ? AND is_active = 1`).get(rec.user_id) as any;
      if (!user) {
        clearRefreshTokenCookie(req, res);
        throw { statusCode: 401, code: 'USER_INACTIVE', message: 'User account inactive.' };
      }

      const role = rec.role_code as E2ERole;
      const isDemoSession = String(rec.family_id || '').startsWith('fam-demo-');
      const newAccess = signRs256Jwt({
        sub: user.id,
        email: user.email,
        tenantId: rec.tenant_id,
        role,
        ...(isDemoSession ? { isDemoSession: true } : {}),
        jti: crypto.randomUUID(),
      });
      const newAccessHash = sha256Hex(newAccess);
      const newRefresh = crypto.randomBytes(40).toString('base64url');
      const newRefreshHash = sha256Hex(newRefresh);
      const now = new Date().toISOString();
      const accessExp = new Date(Date.now() + 3600 * 1000).toISOString();
      const refreshExp = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      store.runInTransaction(() => {
        store.db.prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1, replaced_by_hash = ? WHERE id = ?`).run(newRefreshHash, rec.id);
        // DEF-D4-003: Revoke the previous access token linked to the rotated refresh token.
        if (rec.access_token_hash) {
          store.db
            .prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE token_hash = ? AND tenant_id = ?`)
            .run(rec.access_token_hash, rec.tenant_id);
        }
        store.db
          .prepare(`INSERT INTO e2e_refresh_tokens (id, tenant_id, user_id, family_id, token_hash, replaced_by_hash, access_token_hash, role_code, is_revoked, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?)`)
          .run(`rft-${crypto.randomUUID()}`, rec.tenant_id, user.id, rec.family_id, newRefreshHash, newAccessHash, role, now, refreshExp);
        store.db
          .prepare(`INSERT INTO e2e_sessions (id, tenant_id, user_id, token_hash, role_code, is_revoked, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`)
          .run(`ses-${crypto.randomUUID()}`, rec.tenant_id, user.id, newAccessHash, role, now, accessExp);
      });

      store.appendAudit(rec.tenant_id, user.id, role, 'AUTH_TOKEN_ROTATED', 'SESSION', rec.family_id, {});
      setRefreshTokenCookie(req, res, newRefresh, isDemoSession ? 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000);
      res.json({
        success: true,
        data: {
          accessToken: newAccess,
          refreshToken: newRefresh,
          tokenType: 'Bearer',
          expiresAt: accessExp,
          isDemoSession,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            tenantId: rec.tenant_id,
            role,
            mfaEnabled: Boolean(user.mfa_enabled),
            permissions: ROLE_PERMISSIONS_MAP[role] || [],
          },
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Public OIDC / SSO readiness status (no secrets exposed)
  router.get('/auth/oidc/status', (_req, res) => {
    res.json({ success: true, data: OidcSsoAdapter.getStatus() });
  });

  // Public self-service organization registration (always creates isolated new tenant)
  registerPublicOrganizationRoutes(router, store);

  // Public Password Reset Request (rate-limited, non-enumerating; never returns token in production)
  router.post('/auth/password-reset/request', refreshRateLimit, (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Valid email address is required.' };
      }
      const user = store.db.prepare(`SELECT id, is_active FROM e2e_users WHERE LOWER(email) = ?`).get(email) as any;
      if (user && user.is_active) {
        const mem = store.db
          .prepare(`SELECT tenant_id, role_code FROM e2e_memberships WHERE user_id = ? AND is_active = 1 LIMIT 1`)
          .get(user.id) as any;
        if (mem) {
          const rawToken = crypto.randomBytes(32).toString('base64url');
          const tokenHash = sha256Hex(rawToken);
          const now = new Date().toISOString();
          const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
          store.db
            .prepare(`INSERT INTO e2e_password_reset_tokens (id, user_id, tenant_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
            .run(`pwr-${crypto.randomUUID()}`, user.id, mem.tenant_id, tokenHash, expiresAt, now);
          store.appendAudit(mem.tenant_id, user.id, mem.role_code, 'AUTH_PASSWORD_RESET_REQUESTED', 'USER', user.id, { expiresAt });
          // Notification queue entry recorded without exposing token in API response body
          const notifId = `ntf-${crypto.randomUUID()}`;
          store.db
            .prepare(
              `INSERT INTO e2e_notifications (id, tenant_id, recipient_user_id, category, urgency, title_en, message_en, channels_json, template_code, idempotency_key, status, delivery_attempts, delivered_at, created_by, created_at, updated_at)
               VALUES (?, ?, ?, 'APPROVAL_REQUEST', 'HIGH', 'Password Reset Requested', 'A single-use password reset link was generated and expires in 15 minutes.', '["EMAIL"]', 'PASSWORD_RESET', ?, 'QUEUED', 0, NULL, 'system', ?, ?)`
            )
            .run(notifId, mem.tenant_id, user.id, `pwreset-${tokenHash.slice(0, 16)}`, now, now);
        }
      }
      // Identical response whether or not account exists (anti-enumeration)
      res.status(202).json({
        success: true,
        data: {
          accepted: true,
          message: 'If an active account matches that email, a password reset instruction has been queued.',
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Public Password Reset Confirmation (single-use hashed token + strict password policy)
  router.post('/auth/password-reset/confirm', refreshRateLimit, (req, res) => {
    try {
      const token = String(req.body?.token || '').trim();
      const newPassword = String(req.body?.newPassword || '');
      if (!token) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Reset token is required.' };
      const policy = validatePasswordPolicy(newPassword);
      if (!policy.valid) {
        throw { statusCode: 400, code: 'WEAK_PASSWORD', message: policy.errors.join(' ') };
      }
      const tokenHash = sha256Hex(token);
      const rec = store.db
        .prepare(`SELECT * FROM e2e_password_reset_tokens WHERE token_hash = ? AND used_at IS NULL`)
        .get(tokenHash) as any;
      if (!rec || rec.expires_at < new Date().toISOString()) {
        throw { statusCode: 400, code: 'INVALID_RESET_TOKEN', message: 'Password reset token is invalid or expired.' };
      }
      const now = new Date().toISOString();
      store.runInTransaction(() => {
        store.db
          .prepare(`UPDATE e2e_users SET password_hash = ?, must_change_password = 0, password_changed_at = ? WHERE id = ?`)
          .run(hashPasswordScrypt(newPassword), now, rec.user_id);
        store.db.prepare(`UPDATE e2e_password_reset_tokens SET used_at = ? WHERE id = ?`).run(now, rec.id);
        // Revoke all existing sessions & refresh tokens upon password reset
        store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE user_id = ?`).run(rec.user_id);
        store.db.prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE user_id = ?`).run(rec.user_id);
      });
      store.appendAudit(rec.tenant_id, rec.user_id, 'USER', 'AUTH_PASSWORD_RESET_COMPLETED', 'USER', rec.user_id, { sessionsRevoked: true });
      res.json({ success: true, data: { passwordUpdated: true, sessionsRevoked: true } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // TEMPORARY ISOLATED DEMO LAYER: 96-Persona GCC Demonstration Orchestration (16 roles x 6 countries)
  // Registered before router.use(requireE2EAuth) because matrix & activate are demo entrypoints (context & decommission enforce requireE2EAuth internally).
  registerDemo96Routes(router, store, requireE2EAuth);

  // Public HMAC-SHA256 authenticated webhook receiver (registered before JWT auth middleware)
  registerPluginWebhookRoutes(router, store);

  // Protected routes below
  router.use(requireE2EAuth);

  // P00-08: Scenario Modeler is disabled by default for all roles including SUPER_ADMIN
  router.use('/scenarios', (_req, res, next) => {
    if (!isScenarioModelerEnabled()) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'SCENARIO_MODELER_DISABLED',
          message: 'Scenario Modeler is disabled in this environment until explicitly approved and enabled via ENABLE_SCENARIO_MODELER=true.',
        },
      });
    }
    return next();
  });

  router.post('/auth/logout', (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    store.runInTransaction(() => {
      store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE token_hash = ? AND tenant_id = ?`).run(u.tokenHash, u.tenantId);
      // DEF-D4-002: Revoke refresh token(s) linked to this session so logout invalidates refresh capability too.
      store.db
        .prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE access_token_hash = ? AND tenant_id = ?`)
        .run(u.tokenHash, u.tenantId);
      const suppliedRefresh =
        (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken.trim() : '') ||
        readRefreshTokenCookie(req);
      if (suppliedRefresh) {
        const refreshHash = sha256Hex(suppliedRefresh);
        store.db
          .prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE token_hash = ? AND user_id = ? AND tenant_id = ?`)
          .run(refreshHash, u.id, u.tenantId);
      }
    });
    clearRefreshTokenCookie(req, res);
    store.appendAudit(u.tenantId, u.id, u.role, 'AUTH_LOGOUT', 'SESSION', u.tokenHash.slice(0, 12), {});
    res.json({ success: true, data: { loggedOut: true } });
  });

  router.post('/auth/logout-all', (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE user_id = ? AND tenant_id = ?`).run(u.id, u.tenantId);
    store.db.prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE user_id = ? AND tenant_id = ?`).run(u.id, u.tenantId);
    clearRefreshTokenCookie(req, res);
    store.appendAudit(u.tenantId, u.id, u.role, 'AUTH_LOGOUT_ALL_SESSIONS', 'USER', u.id, {});
    res.json({ success: true, data: { allSessionsRevoked: true } });
  });

  router.get('/auth/me', (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const tenant = store.db
      .prepare(`SELECT id, tenant_code, tenant_name, tenant_type, operating_model, primary_country, default_currency, timezone, default_locale, data_residency_region, retention_years, subscription_tier, status FROM e2e_tenants WHERE id = ?`)
      .get(u.tenantId) as any;
    const assignments = store.db
      .prepare(`SELECT role_code, jurisdiction_code, scope_type, scope_id, status, starts_at, expires_at FROM e2e_role_assignments WHERE tenant_id = ? AND user_id = ?`)
      .all(u.tenantId, u.id);
    const memberships = listTenantMembershipsForUser(store, u.id);
    const entitlements = tenant
      ? {
          planTier: tenant.subscription_tier || 'STARTER',
          operatingModel: tenant.operating_model || 'SELF_SERVICE_CORPORATE',
          status: tenant.status || 'ACTIVE',
          commercialRelationship: tenant.operating_model === 'CONSULTANCY' ? 'CONSULTANCY' : 'SAAS_SUBSCRIPTION',
        }
      : null;
    const userFlags = store.db
      .prepare(`SELECT must_change_password, mfa_enabled FROM e2e_users WHERE id = ?`)
      .get(u.id) as { must_change_password?: number; mfa_enabled?: number } | undefined;
    res.json({
      success: true,
      data: {
        user: {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          mfaEnabled: Boolean(userFlags?.mfa_enabled),
          mustChangePassword: Boolean(userFlags?.must_change_password),
          permissions: u.permissions,
        },
        tenant,
        assignments,
        memberships,
        entitlements,
      },
    });
  });

  router.post('/auth/mfa/enroll', (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const secret = generateBase32Secret(20);
      const storedSecret = store.encryptFieldSecret(secret);
      store.db.prepare(`UPDATE e2e_users SET mfa_secret = ?, mfa_enabled = 1 WHERE id = ?`).run(storedSecret, u.id);
      store.appendAudit(u.tenantId, u.id, u.role, 'MFA_ENROLLED', 'USER', u.id, {
        method: 'TOTP_RFC6238',
        encryptedAtRest: storedSecret.startsWith('enc:v1:'),
      });
      const otpauthUri = `otpauth://totp/GCCTax:${encodeURIComponent(u.email)}?secret=${secret}&issuer=GCCTax`;
      res.json({ success: true, data: { secret, otpauthUri, encryptedAtRest: storedSecret.startsWith('enc:v1:') } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/auth/change-password', (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (!currentPassword || !newPassword) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'currentPassword and newPassword are required.' };
      }
      const policy = validatePasswordPolicy(newPassword);
      if (!policy.valid) {
        throw { statusCode: 400, code: 'WEAK_PASSWORD', message: policy.errors.join(' ') };
      }
      const row = store.db.prepare(`SELECT password_hash FROM e2e_users WHERE id = ?`).get(u.id) as any;
      if (!row || !verifyPasswordScrypt(currentPassword, row.password_hash)) {
        throw { statusCode: 401, code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect.' };
      }
      const now = new Date().toISOString();
      store.runInTransaction(() => {
        store.db
          .prepare(`UPDATE e2e_users SET password_hash = ?, must_change_password = 0, password_changed_at = ? WHERE id = ?`)
          .run(hashPasswordScrypt(newPassword), now, u.id);
        // Revoke all other sessions for security while keeping current token active
        store.db
          .prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE user_id = ? AND token_hash != ?`)
          .run(u.id, u.tokenHash);
        store.db
          .prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE user_id = ? AND (access_token_hash IS NULL OR access_token_hash != ?)`)
          .run(u.id, u.tokenHash);
      });
      store.appendAudit(u.tenantId, u.id, u.role, 'AUTH_PASSWORD_CHANGED', 'USER', u.id, { otherSessionsRevoked: true });
      res.json({ success: true, data: { passwordChanged: true, otherSessionsRevoked: true } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/auth/sessions', (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db
      .prepare(`SELECT id, role_code, issued_at, expires_at, is_revoked, token_hash FROM e2e_sessions WHERE user_id = ? AND tenant_id = ? ORDER BY issued_at DESC LIMIT 50`)
      .all(u.id, u.tenantId) as any[];
    const sessions = rows.map((r) => ({
      id: r.id,
      role: r.role_code,
      issuedAt: r.issued_at,
      expiresAt: r.expires_at,
      isRevoked: Boolean(r.is_revoked),
      isCurrent: r.token_hash === u.tokenHash,
    }));
    res.json({ success: true, data: { sessions } });
  });

  router.delete('/auth/sessions/:sessionId', (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const session = store.db
      .prepare(`SELECT id, token_hash FROM e2e_sessions WHERE id = ? AND user_id = ? AND tenant_id = ?`)
      .get(req.params.sessionId, u.id, u.tenantId) as any;
    if (!session) {
      return res.status(404).json({ success: false, error: { code: 'SESSION_NOT_FOUND', message: 'Session not found.' } });
    }
    store.runInTransaction(() => {
      store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE id = ? AND tenant_id = ?`).run(session.id, u.tenantId);
      store.db
        .prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE access_token_hash = ? AND tenant_id = ?`)
        .run(session.token_hash, u.tenantId);
    });
    store.appendAudit(u.tenantId, u.id, u.role, 'AUTH_SESSION_REVOKED', 'SESSION', session.id, {});
    res.json({ success: true, data: { sessionId: session.id, revoked: true } });
  });

  // =========================================================================
  // STEP 1 — CLIENT ONBOARDING (TENANTS)
  // =========================================================================
  router.get('/tenants', requirePerm('company.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db
      .prepare(`SELECT * FROM e2e_tenants WHERE id = ?`)
      .all(u.tenantId);
    res.json({ success: true, data: rows });
  });

  router.post('/tenants', requirePerm('admin.tenant.manage'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const tenantCode = String(req.body?.tenantCode || '').trim().toUpperCase();
      const tenantName = String(req.body?.tenantName || '').trim();
      const tenantType = String(req.body?.tenantType || 'ENTERPRISE_CLIENT');
      const region = String(req.body?.dataResidencyRegion || 'me-central-1');
      const rawRetention = req.body?.retentionYears !== undefined ? Number(req.body.retentionYears) : 10;
      if (!Number.isFinite(rawRetention) || !Number.isInteger(rawRetention) || rawRetention < 5 || rawRetention > 25) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'retentionYears must be an integer between 5 and 25.' };
      }
      const retentionYears = rawRetention;
      const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
      const adminName = String(req.body?.adminName || 'Client Admin').trim();
      const adminPassword = String(req.body?.adminPassword || '');

      if (!tenantCode || !tenantName) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'tenantCode and tenantName are required.' };
      }

      const dup = store.db.prepare(`SELECT id FROM e2e_tenants WHERE tenant_code = ?`).get(tenantCode);
      if (dup) throw { statusCode: 409, code: 'TENANT_CODE_EXISTS', message: `Tenant code '${tenantCode}' already exists.` };

      if (adminEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
          throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'adminEmail must be a valid email address.' };
        }
        const dupUser = store.db.prepare(`SELECT id FROM e2e_users WHERE LOWER(email) = ?`).get(adminEmail);
        if (dupUser) {
          throw { statusCode: 409, code: 'EMAIL_ALREADY_EXISTS', message: 'An account with this adminEmail already exists.' };
        }
        const pwPolicy = validatePasswordPolicy(adminPassword);
        if (!pwPolicy.valid) {
          throw { statusCode: 400, code: 'WEAK_PASSWORD', message: pwPolicy.errors.join(' ') };
        }
      }

      const id = `tnt-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      let adminUserId: string | null = null;
      store.runInTransaction(() => {
        store.db
          .prepare(`INSERT INTO e2e_tenants (id, tenant_code, tenant_name, tenant_type, data_residency_region, retention_years, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`)
          .run(id, tenantCode, tenantName, tenantType, region, retentionYears, now);

        if (adminEmail) {
          adminUserId = `usr-${crypto.randomUUID()}`;
          store.db
            .prepare(`INSERT INTO e2e_users (id, email, full_name, password_hash, mfa_enabled, is_active, created_at) VALUES (?, ?, ?, ?, 0, 1, ?)`)
            .run(adminUserId, adminEmail, adminName, hashPasswordScrypt(adminPassword), now);
          store.db
            .prepare(`INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at) VALUES (?, ?, ?, 'COMPANY_ADMIN', 1, ?)`)
            .run(`mem-${crypto.randomUUID()}`, id, adminUserId, now);
          store.db
            .prepare(`INSERT INTO e2e_role_assignments (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, status, starts_at, created_at) VALUES (?, ?, ?, 'COMPANY_ADMIN', 'ALL', 'ALL_TENANT', 'ACTIVE', ?, ?)`)
            .run(`asg-${crypto.randomUUID()}`, id, adminUserId, now, now);
        }

        store.appendAudit(id, u.id, u.role, 'TENANT_CREATED', 'TENANT', id, { tenantCode, tenantName, retentionYears, adminUserId });
      });
      res.status(201).json({ success: true, data: { id, tenantCode, tenantName, dataResidencyRegion: region, retentionYears, adminUserId } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 2 — COMPANY & LEGAL ENTITY SETUP
  // =========================================================================
  router.get('/entities', requirePerm('entity.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db
      .prepare(`SELECT e.*, c.name_en AS company_name FROM e2e_legal_entities e JOIN e2e_companies c ON c.id = e.company_id WHERE e.tenant_id = ? ORDER BY e.created_at ASC`)
      .all(u.tenantId) as any[];
    // Filter strictly by ethical-wall entity scope
    const visible = rows.filter((e) => {
      try {
        store.assertEntityAccess(u.tenantId, u.id, e.id);
        return true;
      } catch {
        return false;
      }
    });
    res.json({ success: true, data: visible });
  });

  router.post('/companies', requirePerm('company.create'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const companyCode = String(req.body?.companyCode || '').trim().toUpperCase();
      const nameEn = String(req.body?.nameEn || '').trim();
      const nameAr = String(req.body?.nameAr || '').trim() || null;
      const baseCurrency = String(req.body?.baseCurrency || 'AED').toUpperCase();
      if (!companyCode || !nameEn) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'companyCode and nameEn are required.' };
      if (!/^[A-Z]{3}$/.test(baseCurrency)) throw { statusCode: 400, code: 'INVALID_CURRENCY', message: 'baseCurrency must be a 3-letter ISO currency code.' };

      const id = `cmp-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(`INSERT INTO e2e_companies (id, tenant_id, company_code, name_en, name_ar, base_currency, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(id, u.tenantId, companyCode, nameEn, nameAr, baseCurrency, now);
      store.appendAudit(u.tenantId, u.id, u.role, 'COMPANY_CREATED', 'COMPANY', id, { companyCode, nameEn, baseCurrency });
      res.status(201).json({ success: true, data: { id, companyCode, nameEn, nameAr, baseCurrency } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/entities', requirePerm('entity.create'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      let companyId = String(req.body?.companyId || '').trim();
      if (!companyId) {
        const defaultCmp = store.db.prepare(`SELECT id FROM e2e_companies WHERE tenant_id = ? LIMIT 1`).get(u.tenantId) as any;
        if (!defaultCmp) {
          companyId = `cmp-${crypto.randomUUID()}`;
          store.db
            .prepare(`INSERT INTO e2e_companies (id, tenant_id, company_code, name_en, base_currency, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
            .run(companyId, u.tenantId, 'DEFAULT-GRP', 'Default Corporate Group', String(req.body?.baseCurrency || 'AED').toUpperCase(), new Date().toISOString());
        } else {
          companyId = defaultCmp.id;
        }
      } else {
        // DEF-D4-001: Strictly enforce tenant ownership on supplied companyId
        const ownedCmp = store.db
          .prepare(`SELECT id FROM e2e_companies WHERE id = ? AND tenant_id = ?`)
          .get(companyId, u.tenantId) as any;
        if (!ownedCmp) {
          store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_COMPANY_BLOCKED', 'COMPANY', companyId, {});
          throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Specified company does not belong to the active tenant.' };
        }
      }
      const countryCode = String(req.body?.countryCode || 'AE').toUpperCase();
      if (!['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].includes(countryCode)) {
        throw { statusCode: 400, code: 'INVALID_COUNTRY', message: 'countryCode must be one of AE, SA, QA, BH, OM, KW.' };
      }
      const legalNameEn = String(req.body?.legalNameEn || '').trim();
      const crNumber = String(req.body?.crNumber || '').trim();
      const taxNumber = String(req.body?.taxNumber || '').trim() || null;
      const defaultCurrencyMap: Record<string, string> = { AE: 'AED', SA: 'SAR', QA: 'QAR', BH: 'BHD', OM: 'OMR', KW: 'KWD' };
      const baseCurrency = String(req.body?.baseCurrency || defaultCurrencyMap[countryCode] || 'AED').toUpperCase();
      if (!/^[A-Z]{3}$/.test(baseCurrency)) {
        throw { statusCode: 400, code: 'INVALID_CURRENCY', message: 'baseCurrency must be a 3-letter ISO currency code.' };
      }
      const certStatus = countryCode === 'AE' || countryCode === 'SA' ? 'CERTIFIED_LAUNCH' : 'NON_CERTIFIED_SME_PENDING';

      if (!legalNameEn || !crNumber) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'legalNameEn and crNumber are required.' };

      const id = `ent-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_legal_entities (id, tenant_id, company_id, country_code, legal_name_en, cr_number, tax_number, base_currency, certification_status, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
        )
        .run(id, u.tenantId, companyId, countryCode, legalNameEn, crNumber, taxNumber, baseCurrency, certStatus, now);

      store.seedEntityCoaAndPeriods(u.tenantId, id, baseCurrency);
      store.appendAudit(u.tenantId, u.id, u.role, 'LEGAL_ENTITY_CREATED', 'LEGAL_ENTITY', id, { countryCode, legalNameEn, crNumber, baseCurrency, certStatus });
      res.status(201).json({ success: true, data: { id, companyId, countryCode, legalNameEn, crNumber, taxNumber, baseCurrency, certificationStatus: certStatus } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/entities/:entityId/accounts', requirePerm('entity.read'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      store.assertEntityAccess(u.tenantId, u.id, req.params.entityId);
      const rows = store.db.prepare(`SELECT * FROM e2e_accounts WHERE tenant_id = ? AND legal_entity_id = ? ORDER BY code ASC`).all(u.tenantId, req.params.entityId);
      res.json({ success: true, data: rows });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/entities/:entityId/periods', requirePerm('entity.read'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      store.assertEntityAccess(u.tenantId, u.id, req.params.entityId);
      const rows = store.db.prepare(`SELECT * FROM e2e_accounting_periods WHERE tenant_id = ? AND legal_entity_id = ? ORDER BY start_date ASC`).all(u.tenantId, req.params.entityId);
      res.json({ success: true, data: rows });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Authoritative server-derived security capabilities (P00-03)
  router.get('/security/capabilities', (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const payload = buildSecurityCapabilities(store, {
        tenantId: u.tenantId,
        userId: u.id,
      });
      res.json({ success: true, data: payload });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 3 — DOCUMENT UPLOAD & REAL DISK VAULT
  // =========================================================================
  router.get('/documents', requirePerm('document.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db.prepare(`SELECT id, legal_entity_id, document_type, file_name, mime_type, file_size_bytes, sha256_hash, ocr_status, malware_status, malware_scan_status, encrypted, uploaded_by, created_at FROM e2e_documents WHERE tenant_id = ? ORDER BY created_at DESC`).all(u.tenantId) as any[];
    const visible = rows.filter((d) => {
      try {
        store.assertEntityAccess(u.tenantId, u.id, d.legal_entity_id);
        return true;
      } catch {
        return false;
      }
    });
    res.json({ success: true, data: visible });
  });

  router.post('/documents/upload', requirePerm('document.upload'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const legalEntityId = String(req.body?.legalEntityId || '').trim();
      const documentType = String(req.body?.documentType || 'INVOICE').toUpperCase();
      const fileName = String(req.body?.fileName || 'invoice.txt').replace(/[^a-zA-Z0-9._-]/g, '_');
      const mimeType = String(req.body?.mimeType || 'application/pdf').toLowerCase();
      const contentBase64 = String(req.body?.contentBase64 || '');

      store.assertEntityAccess(u.tenantId, u.id, legalEntityId);

      const allowedMimes = new Set(['application/pdf', 'image/png', 'image/jpeg', 'application/xml', 'text/xml', 'text/plain']);
      if (!allowedMimes.has(mimeType)) {
        throw { statusCode: 400, code: 'UNSUPPORTED_FILE_TYPE', message: `Unsupported MIME type '${mimeType}'. Allowed: PDF, PNG, JPEG, XML, TXT.` };
      }

      if (!contentBase64) {
        throw { statusCode: 400, code: 'EMPTY_FILE', message: 'File content (contentBase64) is required.' };
      }

      const buffer = Buffer.from(contentBase64, 'base64');
      if (buffer.length === 0) throw { statusCode: 400, code: 'EMPTY_FILE', message: 'Decoded file is empty.' };
      if (buffer.length > 15 * 1024 * 1024) throw { statusCode: 400, code: 'FILE_TOO_LARGE', message: 'File exceeds 15 MB limit.' };

      // Enforce SaaS storage_limit_mb when a subscription is active
      const saasSub = store.db
        .prepare(`SELECT storage_limit_mb, status FROM e2e_saas_subscriptions WHERE tenant_id = ?`)
        .get(u.tenantId) as { storage_limit_mb: number; status: string } | undefined;
      if (saasSub && saasSub.status === 'ACTIVE') {
        const usedBytes = (store.db.prepare(`SELECT COALESCE(SUM(file_size_bytes), 0) AS total FROM e2e_documents WHERE tenant_id = ?`).get(u.tenantId) as any)?.total ?? 0;
        if (Number(usedBytes) + buffer.length > Number(saasSub.storage_limit_mb) * 1024 * 1024) {
          throw {
            statusCode: 403,
            code: 'STORAGE_LIMIT_EXCEEDED',
            message: `SaaS plan storage limit (${saasSub.storage_limit_mb} MB) exceeded.`,
          };
        }
      }

      if (!validateMagicBytes(buffer, mimeType)) {
        throw { statusCode: 400, code: 'FILE_SIGNATURE_MISMATCH', message: `File binary header does not match declared MIME type '${mimeType}'.` };
      }

      const sha256 = sha256Hex(buffer);
      const dup = store.db.prepare(`SELECT id FROM e2e_documents WHERE tenant_id = ? AND sha256_hash = ?`).get(u.tenantId, sha256) as any;
      if (dup) {
        store.appendAudit(u.tenantId, u.id, u.role, 'DOCUMENT_DUPLICATE_BLOCKED', 'DOCUMENT', dup.id, { sha256 });
        throw { statusCode: 409, code: 'DUPLICATE_DOCUMENT_HASH', message: `Identical document already exists (id=${dup.id}, sha256=${sha256.slice(0, 12)}...).` };
      }

      const id = `doc-${crypto.randomUUID()}`;
      const storageKey = `tenants/${u.tenantId}/entities/${legalEntityId}/${id}-${fileName}`;
      const vaultMeta = store.saveVaultFile(storageKey, buffer);
      const retentionUntil = new Date(Date.now() + 10 * 365 * 86_400_000).toISOString().slice(0, 10);

      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_documents (
             id, tenant_id, legal_entity_id, document_type, file_name, mime_type, file_size_bytes,
             sha256_hash, storage_key, ocr_status, malware_status, malware_scan_status, uploaded_by, created_at,
             version, retention_until, legal_hold, encrypted, encryption_iv, encryption_tag
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'SIGNATURE_VERIFIED', 'NOT_SCANNED', ?, ?, 1, ?, 0, ?, ?, ?)`
        )
        .run(
          id, u.tenantId, legalEntityId, documentType, fileName, mimeType, buffer.length,
          sha256, storageKey, u.id, now,
          retentionUntil, vaultMeta.encrypted ? 1 : 0, vaultMeta.iv, vaultMeta.tag
        );

      store.db
        .prepare(
          `INSERT INTO e2e_document_versions (id, tenant_id, document_id, version_number, file_name, sha256_hash, storage_key, encrypted, encryption_iv, encryption_tag, uploaded_by, created_at)
           VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(`docv-${crypto.randomUUID()}`, u.tenantId, id, fileName, sha256, storageKey, vaultMeta.encrypted ? 1 : 0, vaultMeta.iv, vaultMeta.tag, u.id, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'DOCUMENT_UPLOADED', 'DOCUMENT', id, { fileName, mimeType, size: buffer.length, sha256, encrypted: vaultMeta.encrypted, malwareScanStatus: 'NOT_SCANNED', retentionUntil });

      res.status(201).json({
        success: true,
        data: {
          id,
          legalEntityId,
          documentType,
          fileName,
          mimeType,
          fileSizeBytes: buffer.length,
          sha256Hash: sha256,
          ocrStatus: 'PENDING',
          signatureStatus: 'SIGNATURE_VERIFIED',
          malwareStatus: 'SIGNATURE_VERIFIED',
          malwareScanStatus: 'NOT_SCANNED',
          encryptedAtRest: vaultMeta.encrypted,
          retentionUntil,
          version: 1,
          uploadedBy: u.id,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/documents/:id/download', requirePerm('document.read'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);
      const bytes = store.readVaultFile(doc.storage_key, { encrypted: doc.encrypted, iv: doc.encryption_iv, tag: doc.encryption_tag });
      store.appendAudit(u.tenantId, u.id, u.role, 'DOCUMENT_DOWNLOADED', 'DOCUMENT', doc.id, { sha256: doc.sha256_hash });
      res.setHeader('Content-Type', doc.mime_type);
      res.setHeader('Content-Disposition', `attachment; filename="${doc.file_name}"`);
      res.setHeader('X-Content-SHA256', doc.sha256_hash);
      res.send(bytes);
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 4 — REAL OCR / ZATCA XML EXTRACTION
  // =========================================================================
  router.get('/invoices', requirePerm('invoice.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db.prepare(`SELECT * FROM e2e_invoices WHERE tenant_id = ? ORDER BY created_at DESC`).all(u.tenantId) as any[];
    const visible = rows.filter((inv) => {
      if (!inv.legal_entity_id) return true;
      try {
        store.assertEntityAccess(u.tenantId, u.id, inv.legal_entity_id);
        return true;
      } catch {
        return false;
      }
    });
    res.json({ success: true, data: visible });
  });

  router.post('/documents/:id/ocr', requirePerm('invoice.create'), async (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);

      const bytes = store.readVaultFile(doc.storage_key, { encrypted: doc.encrypted, iv: doc.encryption_iv, tag: doc.encryption_tag });
      const extracted = await GeminiIntelligenceService.extractInvoiceDocument({
        fileBuffer: bytes,
        mimeType: doc.mime_type,
        jurisdictionHint: entity.country_code,
      });

      const invoiceId = `inv-${crypto.randomUUID()}`;
      const netMinor = decimalToMinor(extracted.netAmount, extracted.currency);
      const taxMinor = decimalToMinor(extracted.taxAmount, extracted.currency);
      const grossMinor = decimalToMinor(extracted.grossAmount, extracted.currency);
      const status = !extracted.arithmeticValid || extracted.minConfidence < 0.88 ? 'NEEDS_REVIEW' : 'EXTRACTED';
      const now = new Date().toISOString();

      store.db
        .prepare(
          `INSERT INTO e2e_invoices (
            id, tenant_id, legal_entity_id, document_id, provider, model_id,
            supplier_name, supplier_tax_number, supplier_country, customer_name, customer_tax_number,
            invoice_number, invoice_date, due_date, currency, net_minor, tax_minor, gross_minor,
            zatca_uuid, field_confidences_json, min_confidence, arithmetic_valid, warnings_json,
            original_ocr_json, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          invoiceId, u.tenantId, doc.legal_entity_id, doc.id, extracted.provider, extracted.modelId,
          extracted.supplierName, extracted.supplierTaxNumber, extracted.supplierCountry, extracted.customerName, extracted.customerTaxNumber,
          extracted.invoiceNumber, extracted.invoiceDate, extracted.dueDate, extracted.currency, netMinor, taxMinor, grossMinor,
          extracted.zatcaUuid || null, JSON.stringify(extracted.fieldConfidences), extracted.minConfidence,
          extracted.arithmeticValid ? 1 : 0, JSON.stringify(extracted.warnings), JSON.stringify(extracted), status, now
        );

      store.db.prepare(`UPDATE e2e_documents SET ocr_status = ? WHERE id = ? AND tenant_id = ?`).run(
        status === 'NEEDS_REVIEW' ? 'NEEDS_REVIEW' : 'COMPLETED', doc.id, u.tenantId
      );

      store.db
        .prepare(
          `INSERT INTO e2e_ai_logs (id, tenant_id, user_id, operation_type, model_id, prompt_sha256, firewall_decision, min_confidence, latency_ms, created_at)
           VALUES (?, ?, ?, 'OCR_EXTRACTION', ?, ?, 'ALLOWED', ?, ?, ?)`
        )
        .run(`ail-${crypto.randomUUID()}`, u.tenantId, u.id, extracted.modelId, doc.sha256_hash, extracted.minConfidence, extracted.latencyMs, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'OCR_COMPLETED', 'INVOICE', invoiceId, {
        documentId: doc.id,
        provider: extracted.provider,
        modelId: extracted.modelId,
        arithmeticValid: extracted.arithmeticValid,
        minConfidence: extracted.minConfidence,
        warnings: extracted.warnings,
      });

      res.status(201).json({
        success: true,
        data: {
          id: invoiceId,
          documentId: doc.id,
          legalEntityId: doc.legal_entity_id,
          status,
          ...extracted,
          netAmountDecimal: minorToDecimalString(netMinor, extracted.currency),
          taxAmountDecimal: minorToDecimalString(taxMinor, extracted.currency),
          grossAmountDecimal: minorToDecimalString(grossMinor, extracted.currency),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 5 — LIVE AI CLASSIFICATION & HUMAN CONFIRMATION
  // =========================================================================
  router.get('/transactions', requirePerm('transaction.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db.prepare(`SELECT * FROM e2e_transactions WHERE tenant_id = ? ORDER BY created_at DESC`).all(u.tenantId) as any[];
    const visible = rows.filter((t) => {
      try {
        store.assertEntityAccess(u.tenantId, u.id, t.legal_entity_id);
        return true;
      } catch {
        return false;
      }
    });
    res.json({ success: true, data: visible });
  });

  router.post('/invoices/:id/create-transaction', requirePerm('transaction.create'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const inv = store.db.prepare(`SELECT * FROM e2e_invoices WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!inv) throw { statusCode: 404, code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' };
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, inv.legal_entity_id);

      const direction = String(req.body?.direction || 'INBOUND').toUpperCase() === 'OUTBOUND' ? 'OUTBOUND' : 'INBOUND';
      const isCrossBorder = String(inv.supplier_country).toUpperCase() !== String(entity.country_code).toUpperCase();
      const taxTreatment = String(
        req.body?.taxTreatment || (isCrossBorder && direction === 'INBOUND' ? 'REVERSE_CHARGE' : 'STANDARD')
      ).toUpperCase();
      const category = String(req.body?.category || 'GENERAL_GOODS_SERVICES').toUpperCase();
      const expenseAccountCode = String(req.body?.expenseAccountCode || (direction === 'OUTBOUND' ? '4000' : '6200'));

      const txId = `tx-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_transactions (
            id, tenant_id, legal_entity_id, document_id, invoice_id, reference, transaction_date,
            direction, counterparty_name, counterparty_country, category, tax_treatment,
            expense_account_code, currency, net_minor, tax_minor, gross_minor,
            ai_proposal_json, classification_confirmed, status, risk_level, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 'DRAFT', 'LOW', ?, ?, ?)`
        )
        .run(
          txId, u.tenantId, inv.legal_entity_id, inv.document_id, inv.id, inv.invoice_number, inv.invoice_date,
          direction, inv.supplier_name, inv.supplier_country, category, taxTreatment,
          expenseAccountCode, inv.currency, inv.net_minor, inv.tax_minor, inv.gross_minor,
          u.id, now, now
        );

      const doc = store.db.prepare(`SELECT sha256_hash FROM e2e_documents WHERE id = ?`).get(inv.document_id) as any;
      store.linkEvidence(u.tenantId, txId, 'DOCUMENT', inv.document_id, 'INVOICE', inv.id, doc?.sha256_hash || '');
      store.linkEvidence(u.tenantId, txId, 'INVOICE', inv.id, 'TRANSACTION', txId, sha256Hex(`${direction}:${taxTreatment}:${category}`));
      store.appendAudit(u.tenantId, u.id, u.role, 'MANUAL_CLASSIFICATION_CREATED', 'TRANSACTION', txId, {
        invoiceId: inv.id, direction, category, taxTreatment, expenseAccountCode,
      });

      res.status(201).json({
        success: true,
        data: { transactionId: txId, status: 'DRAFT', classificationConfirmed: true, source: 'MANUAL_ACCOUNTANT' },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/invoices/:id/classify', requirePerm('tax.precheck'), async (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const inv = store.db.prepare(`SELECT * FROM e2e_invoices WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!inv) throw { statusCode: 404, code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' };
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, inv.legal_entity_id);

      const original = JSON.parse(inv.original_ocr_json || '{}');
      const description = String(req.body?.description || original.lineItems?.[0]?.description || `Invoice ${inv.invoice_number} from ${inv.supplier_name}`);
      const userContext = req.body?.userContext ? String(req.body.userContext) : undefined;

      const netAmt = Number(minorToDecimalString(inv.net_minor, inv.currency));
      const taxAmt = Number(minorToDecimalString(inv.tax_minor, inv.currency));
      const grossAmt = Number(minorToDecimalString(inv.gross_minor, inv.currency));

      const proposal = await GeminiIntelligenceService.classifyTransactionWithCitations({
        entityJurisdiction: entity.country_code,
        entityCurrency: entity.base_currency,
        invoiceNumber: inv.invoice_number,
        supplierName: inv.supplier_name,
        supplierCountry: inv.supplier_country,
        description,
        netAmount: netAmt,
        taxAmount: taxAmt,
        grossAmount: grossAmt,
        currency: inv.currency,
        userContext,
      });

      const txId = `tx-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_transactions (
            id, tenant_id, legal_entity_id, document_id, invoice_id, reference, transaction_date,
            direction, counterparty_name, counterparty_country, category, tax_treatment,
            expense_account_code, currency, net_minor, tax_minor, gross_minor,
            ai_proposal_json, classification_confirmed, status, risk_level, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'DRAFT', 'LOW', ?, ?, ?)`
        )
        .run(
          txId, u.tenantId, inv.legal_entity_id, inv.document_id, inv.id, inv.invoice_number, inv.invoice_date,
          proposal.direction, inv.supplier_name, inv.supplier_country, proposal.suggestedCategory, proposal.taxTreatment,
          proposal.expenseOrRevenueAccountCode, inv.currency, inv.net_minor, inv.tax_minor, inv.gross_minor,
          JSON.stringify(proposal), u.id, now, now
        );

      const doc = store.db.prepare(`SELECT sha256_hash FROM e2e_documents WHERE id = ?`).get(inv.document_id) as any;
      store.linkEvidence(u.tenantId, txId, 'DOCUMENT', inv.document_id, 'INVOICE', inv.id, doc?.sha256_hash || '');
      store.linkEvidence(u.tenantId, txId, 'INVOICE', inv.id, 'TRANSACTION', txId, proposal.promptSha256);

      store.db
        .prepare(
          `INSERT INTO e2e_ai_logs (id, tenant_id, user_id, operation_type, model_id, prompt_sha256, firewall_decision, min_confidence, latency_ms, created_at)
           VALUES (?, ?, ?, 'CLASSIFICATION', ?, ?, ?, ?, ?, ?)`
        )
        .run(`ail-${crypto.randomUUID()}`, u.tenantId, u.id, proposal.modelId, proposal.promptSha256, proposal.firewallDecision, proposal.minConfidence, proposal.latencyMs, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'AI_CLASSIFICATION_GENERATED', 'TRANSACTION', txId, {
        invoiceId: inv.id,
        modelId: proposal.modelId,
        taxTreatment: proposal.taxTreatment,
        minConfidence: proposal.minConfidence,
      });

      res.status(201).json({ success: true, data: { transactionId: txId, status: 'DRAFT', requiresHumanConfirmation: true, proposal } });
    } catch (err: any) {
      if (err?.code === 'PROMPT_POLICY_BLOCKED' && req.e2eUser) {
        store.appendAudit(req.e2eUser.tenantId, req.e2eUser.id, req.e2eUser.role, 'AI_FIREWALL_BLOCKED', 'INVOICE', req.params.id, { reason: err.message });
      }
      handleError(res, err);
    }
  });

  router.post('/transactions/:id/confirm-classification', requirePerm('transaction.update'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const tx = store.db.prepare(`SELECT * FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!tx) throw { statusCode: 404, code: 'TRANSACTION_NOT_FOUND', message: 'Transaction not found.' };
      store.assertEntityAccess(u.tenantId, u.id, tx.legal_entity_id);
      if (tx.status === 'APPROVED' || tx.status === 'POSTED') {
        throw { statusCode: 409, code: 'TRANSACTION_LOCKED', message: 'Cannot modify locked transaction.' };
      }

      const direction = String(req.body?.direction || tx.direction).toUpperCase();
      if (direction !== 'INBOUND' && direction !== 'OUTBOUND') {
        throw { statusCode: 400, code: 'INVALID_DIRECTION', message: 'direction must be INBOUND or OUTBOUND.' };
      }
      const category = req.body?.category || tx.category;
      const taxTreatment = req.body?.taxTreatment || tx.tax_treatment;
      const expenseAccountCode = req.body?.expenseAccountCode || tx.expense_account_code;
      const overridden = direction !== tx.direction || category !== tx.category || taxTreatment !== tx.tax_treatment || expenseAccountCode !== tx.expense_account_code;

      store.db
        .prepare(
          `UPDATE e2e_transactions SET direction = ?, category = ?, tax_treatment = ?, expense_account_code = ?, classification_confirmed = 1, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(direction, category, taxTreatment, expenseAccountCode, new Date().toISOString(), tx.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, overridden ? 'AI_PROPOSAL_OVERRIDDEN' : 'AI_PROPOSAL_ACCEPTED', 'TRANSACTION', tx.id, {
        before: { direction: tx.direction, category: tx.category, taxTreatment: tx.tax_treatment, expenseAccountCode: tx.expense_account_code },
        after: { direction, category, taxTreatment, expenseAccountCode },
      });

      res.json({ success: true, data: { transactionId: tx.id, classificationConfirmed: true, overridden, direction, category, taxTreatment, expenseAccountCode } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 7 — DETERMINISTIC VAT & TAX CALCULATION (VERSIONED RULE GOVERNANCE)
  // =========================================================================
  router.post('/transactions/:id/calculate-vat', requirePerm('tax.calculate'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const tx = store.db.prepare(`SELECT * FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!tx) throw { statusCode: 404, code: 'TRANSACTION_NOT_FOUND', message: 'Transaction not found.' };
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, tx.legal_entity_id);

      if (tx.status === 'APPROVED' || tx.status === 'POSTED') {
        throw { statusCode: 409, code: 'TRANSACTION_LOCKED', message: 'Cannot recalculate VAT on a locked/posted transaction.' };
      }
      const jCode = String(entity.country_code).toUpperCase();
      const asOfDate = String(req.body?.asOfDate || tx.transaction_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) {
        throw { statusCode: 400, code: 'INVALID_DATE', message: 'asOfDate must be YYYY-MM-DD.' };
      }
      const isCrossBorder = String(tx.counterparty_country).toUpperCase() !== jCode;
      const isRcm =
        tx.tax_treatment === 'REVERSE_CHARGE' ||
        (isCrossBorder &&
          tx.direction === 'INBOUND' &&
          (jCode === 'AE' || jCode === 'SA') &&
          tx.tax_treatment !== 'EXEMPT' &&
          tx.tax_treatment !== 'ZERO_RATED' &&
          tx.tax_treatment !== 'OUT_OF_SCOPE');

      const taxRules = new TaxRuleGovernanceService(store);
      const resolvedVatRule = taxRules.resolveRule({
        tenantId: u.tenantId,
        jurisdiction: jCode,
        taxType: 'VAT',
        taxTreatment: tx.tax_treatment,
        isReverseCharge: isRcm,
        asOfDate,
        taxpayerClassification: entity.is_qfzp ? 'QUALIFYING_FREE_ZONE_PERSON' : 'STANDARD_CORPORATE',
      });

      const vatRate = resolvedVatRule.rate;
      const rulePackVersion = resolvedVatRule.rulePackVersion;
      const ruleId = resolvedVatRule.ruleId;
      const citation = resolvedVatRule.statutoryCitation;
      const certStatus = resolvedVatRule.certificationStatus;

      // Exact integer minor-unit math (half-up rounding)
      const taxableMinor = Number(tx.net_minor);
      const vatMinor = Math.round((taxableMinor * Math.round(vatRate * 100)) / 10000);
      const rcmOutputMinor = isRcm ? vatMinor : 0;
      const rcmInputMinor = isRcm ? vatMinor : 0;

      // Cross-border WHT via versioned rule governance
      let whtRate = 0;
      let resolvedWhtRuleId: string | null = null;
      if (isCrossBorder && tx.direction === 'INBOUND') {
        const whtRule = taxRules.resolveRule({
          tenantId: u.tenantId,
          jurisdiction: jCode,
          taxType: 'WHT',
          category: tx.category,
          asOfDate,
          requireCertifiedInProd: false,
        });
        if (whtRule.id) {
          whtRate = whtRule.rate;
          resolvedWhtRuleId = whtRule.ruleId;
        }
      }
      const whtMinor = Math.round((taxableMinor * Math.round(whtRate * 100)) / 10000);

      // Supplier cash payable: domestic adds VAT; RCM does NOT inflate supplier payable; WHT deducts at source.
      const netPayableMinor = isRcm ? taxableMinor - whtMinor : taxableMinor + vatMinor - whtMinor;

      const calcId = `calc-${crypto.randomUUID()}`;
      const breakdown = {
        jurisdiction: jCode,
        asOfDate,
        rulePackVersion,
        ruleId,
        ruleVersion: resolvedVatRule.version,
        effectiveFrom: resolvedVatRule.effectiveFrom,
        statutoryCitation: citation,
        officialSource: resolvedVatRule.officialSource,
        certificationStatus: certStatus,
        adviserApprovalStatus: resolvedVatRule.adviserApprovalStatus,
        productionReleased: resolvedVatRule.productionReleased,
        taxpayerClassification: resolvedVatRule.taxpayerClassification,
        formula: isRcm
          ? 'vatMinor = round(taxableMinor * rateBps / 10000); rcmOutput = rcmInput = vatMinor; netPayable = taxableMinor - whtMinor'
          : 'vatMinor = round(taxableMinor * rateBps / 10000); netPayable = taxableMinor + vatMinor - whtMinor',
        taxableBase: minorToDecimalString(taxableMinor, tx.currency),
        vatRate,
        vatAmount: minorToDecimalString(vatMinor, tx.currency),
        isReverseCharge: isRcm,
        rcmOutputVat: minorToDecimalString(rcmOutputMinor, tx.currency),
        rcmInputVat: minorToDecimalString(rcmInputMinor, tx.currency),
        whtRate,
        whtRuleId: resolvedWhtRuleId,
        whtAmount: minorToDecimalString(whtMinor, tx.currency),
        netPayableToSupplier: minorToDecimalString(netPayableMinor, tx.currency),
        currency: tx.currency,
      };
      const calcHash = sha256Hex(JSON.stringify(breakdown));
      const now = new Date().toISOString();

      store.db
        .prepare(
          `INSERT INTO e2e_tax_calculations (
            id, tenant_id, legal_entity_id, transaction_id, rule_pack_version, rule_id, statutory_citation,
            certification_status, currency, taxable_base_minor, vat_rate, vat_minor, is_reverse_charge,
            rcm_output_minor, rcm_input_minor, wht_rate, wht_minor, net_payable_minor, calculation_hash,
            breakdown_json, calculated_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          calcId, u.tenantId, tx.legal_entity_id, tx.id, rulePackVersion, ruleId, citation,
          certStatus, tx.currency, taxableMinor, vatRate, vatMinor, isRcm ? 1 : 0,
          rcmOutputMinor, rcmInputMinor, whtRate, whtMinor, netPayableMinor, calcHash,
          JSON.stringify(breakdown), u.id, now
        );

      store.db.prepare(`UPDATE e2e_transactions SET status = 'PRECHECKED', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, tx.id, u.tenantId);
      store.linkEvidence(u.tenantId, tx.id, 'TRANSACTION', tx.id, 'TAX_CALCULATION', calcId, calcHash);
      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_CALCULATION_EXECUTED', 'TAX_CALCULATION', calcId, { ruleId, rulePackVersion, vatAmount: breakdown.vatAmount, isRcm, whtAmount: breakdown.whtAmount, calcHash, adviserApprovalStatus: resolvedVatRule.adviserApprovalStatus });

      res.status(201).json({ success: true, data: { id: calcId, calculationHash: calcHash, ...breakdown } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 6 — DECIMAL-SAFE DOUBLE-ENTRY DRAFT JOURNAL
  // =========================================================================
  router.post('/transactions/:id/draft-journal', requirePerm('accounting.je.draft'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const idemKey = String(req.headers['idempotency-key'] || '').trim();
      const idemScope = `draft-journal:${req.params.id}`;
      if (idemKey) {
        const existing = store.db
          .prepare(`SELECT response_status, response_json FROM e2e_idempotency_keys WHERE tenant_id = ? AND scope = ? AND idempotency_key = ?`)
          .get(u.tenantId, idemScope, idemKey) as { response_status: number; response_json: string } | undefined;
        if (existing) {
          res.setHeader('X-Idempotent-Replay', 'true');
          return res.status(existing.response_status).json(JSON.parse(existing.response_json));
        }
      }
      const tx = store.db.prepare(`SELECT * FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!tx) throw { statusCode: 404, code: 'TRANSACTION_NOT_FOUND', message: 'Transaction not found.' };
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, tx.legal_entity_id);

      // Prevent duplicate active journal entries for the same transaction unless explicitly allowed
      if (!req.body?.allowMultiple) {
        const existingJe = store.db
          .prepare(
            `SELECT id, entry_number, status FROM e2e_journal_entries
             WHERE tenant_id = ? AND transaction_id = ? AND status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED')
             LIMIT 1`
          )
          .get(u.tenantId, tx.id) as any;
        if (existingJe) {
          throw {
            statusCode: 409,
            code: 'DUPLICATE_JOURNAL_ENTRY',
            message: `Transaction already has an active journal entry (${existingJe.entry_number}, status=${existingJe.status}).`,
          };
        }
      }

      if (tx.currency !== entity.base_currency && !req.body?.fxRate) {
        throw { statusCode: 400, code: 'MISSING_FX_RATE', message: `Transaction currency '${tx.currency}' differs from entity currency '${entity.base_currency}'. Explicit fxRate required.` };
      }

      const period = store.db
        .prepare(
          `SELECT * FROM e2e_accounting_periods
           WHERE tenant_id = ? AND legal_entity_id = ? AND start_date <= ? AND end_date >= ? LIMIT 1`
        )
        .get(u.tenantId, tx.legal_entity_id, tx.transaction_date, tx.transaction_date) as any;

      const fallbackPeriod = period || (store.db.prepare(`SELECT * FROM e2e_accounting_periods WHERE tenant_id = ? AND legal_entity_id = ? AND status = 'OPEN' ORDER BY start_date DESC LIMIT 1`).get(u.tenantId, tx.legal_entity_id) as any);
      if (!fallbackPeriod) throw { statusCode: 409, code: 'NO_OPEN_PERIOD', message: 'No open accounting period found for legal entity.' };
      if (fallbackPeriod.status !== 'OPEN') throw { statusCode: 409, code: 'PERIOD_CLOSED', message: `Accounting period '${fallbackPeriod.period_code}' is ${fallbackPeriod.status}.` };

      const calc = store.db
        .prepare(`SELECT * FROM e2e_tax_calculations WHERE transaction_id = ? AND tenant_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`)
        .get(tx.id, u.tenantId) as any;

      const netMinor = Number(tx.net_minor);
      const vatMinor = calc ? Number(calc.vat_minor) : Number(tx.tax_minor);
      const isRcm = calc ? Boolean(calc.is_reverse_charge) : tx.tax_treatment === 'REVERSE_CHARGE';
      const whtMinor = calc ? Number(calc.wht_minor) : 0;

      const accLookup = (code: string) => {
        const row = store.db
          .prepare(`SELECT * FROM e2e_accounts WHERE tenant_id = ? AND legal_entity_id = ? AND code = ?`)
          .get(u.tenantId, tx.legal_entity_id, code) as any;
        if (!row) throw { statusCode: 400, code: 'ACCOUNT_NOT_FOUND', message: `Account code '${code}' not found for entity.` };
        return row;
      };

      const lines: Array<{ account: any; desc: string; debitMinor: number; creditMinor: number; taxCode: string }> = [];

      if (Array.isArray(req.body?.customLines) && req.body.customLines.length >= 2) {
        for (let idx = 0; idx < req.body.customLines.length; idx++) {
          const cl = req.body.customLines[idx];
          const acc = accLookup(String(cl.accountCode));
          const debitMinor = decimalToMinor(cl.debit || 0, tx.currency);
          const creditMinor = decimalToMinor(cl.credit || 0, tx.currency);
          if (debitMinor < 0 || creditMinor < 0) {
            throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `Line ${idx + 1}: debit and credit cannot be negative.` };
          }
          if (debitMinor > 0 && creditMinor > 0) {
            throw { statusCode: 400, code: 'DOUBLE_ENTRY_VIOLATION', message: `Line ${idx + 1}: a single journal line cannot carry both debit and credit.` };
          }
          if (debitMinor === 0 && creditMinor === 0) {
            throw { statusCode: 400, code: 'DOUBLE_ENTRY_VIOLATION', message: `Line ${idx + 1}: debit or credit must be greater than zero.` };
          }
          lines.push({
            account: acc,
            desc: String(cl.description || tx.reference),
            debitMinor,
            creditMinor,
            taxCode: String(cl.taxCode || tx.tax_treatment),
          });
        }
      } else if (tx.direction === 'OUTBOUND') {
        const ar = accLookup('1100');
        const rev = accLookup('4000');
        const outVat = accLookup('2100');
        lines.push({ account: ar, desc: `AR – ${tx.counterparty_name}`, debitMinor: netMinor + vatMinor, creditMinor: 0, taxCode: tx.tax_treatment });
        lines.push({ account: rev, desc: `Revenue – ${tx.reference}`, debitMinor: 0, creditMinor: netMinor, taxCode: tx.tax_treatment });
        if (vatMinor > 0) {
          lines.push({ account: outVat, desc: `Output VAT (${entity.country_code})`, debitMinor: 0, creditMinor: vatMinor, taxCode: 'OUTPUT_VAT' });
        }
      } else {
        const exp = accLookup(tx.expense_account_code || '6100');
        const ap = accLookup('2000');
        lines.push({ account: exp, desc: `Expense – ${tx.counterparty_name} (${tx.reference})`, debitMinor: netMinor, creditMinor: 0, taxCode: tx.tax_treatment });
        if (isRcm && vatMinor > 0) {
          const inVat = accLookup('1200');
          const outVat = accLookup('2100');
          lines.push({ account: inVat, desc: `RCM Input VAT Recoverable`, debitMinor: vatMinor, creditMinor: 0, taxCode: 'RCM_INPUT' });
          lines.push({ account: outVat, desc: `RCM Output VAT Self-Accounted`, debitMinor: 0, creditMinor: vatMinor, taxCode: 'RCM_OUTPUT' });
        } else if (vatMinor > 0) {
          const inVat = accLookup('1200');
          lines.push({ account: inVat, desc: `Input VAT Recoverable`, debitMinor: vatMinor, creditMinor: 0, taxCode: 'INPUT_VAT' });
        }
        if (whtMinor > 0) {
          const wht = accLookup('2150');
          lines.push({ account: wht, desc: `WHT Payable at Source`, debitMinor: 0, creditMinor: whtMinor, taxCode: 'WHT' });
        }
        const apCredit = isRcm ? netMinor - whtMinor : netMinor + vatMinor - whtMinor;
        lines.push({ account: ap, desc: `AP – ${tx.counterparty_name}`, debitMinor: 0, creditMinor: apCredit, taxCode: 'AP' });
      }

      const totalDebitMinor = lines.reduce((s, l) => s + l.debitMinor, 0);
      const totalCreditMinor = lines.reduce((s, l) => s + l.creditMinor, 0);
      if (totalDebitMinor <= 0 || totalDebitMinor !== totalCreditMinor) {
        throw {
          statusCode: 400,
          code: 'UNBALANCED_ENTRY',
          message: `Journal entry unbalanced: DR=${minorToDecimalString(totalDebitMinor, tx.currency)} != CR=${minorToDecimalString(totalCreditMinor, tx.currency)}`,
        };
      }

      const jeId = `je-${crypto.randomUUID()}`;
      const seq = ((store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_journal_entries WHERE tenant_id = ?`).get(u.tenantId) as any)?.cnt || 0) + 1;
      const entryNumber = `JE-2026-${String(seq).padStart(5, '0')}`;
      const now = new Date().toISOString();

      store.db
        .prepare(
          `INSERT INTO e2e_journal_entries (
            id, tenant_id, legal_entity_id, period_id, transaction_id, entry_number, entry_date,
            currency, fx_rate, description, status, total_debit_minor, total_credit_minor, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?)`
        )
        .run(jeId, u.tenantId, tx.legal_entity_id, fallbackPeriod.id, tx.id, entryNumber, tx.transaction_date, tx.currency, String(req.body?.fxRate || '1.0'), `Draft JE for ${tx.reference} (${tx.counterparty_name})`, totalDebitMinor, totalCreditMinor, u.id, now);

      const insLine = store.db.prepare(
        `INSERT INTO e2e_journal_lines (id, tenant_id, journal_entry_id, account_id, account_code, account_name, line_number, description, debit_minor, credit_minor, tax_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      lines.forEach((l, i) => {
        insLine.run(`jel-${crypto.randomUUID()}`, u.tenantId, jeId, l.account.id, l.account.code, l.account.name_en, i + 1, l.desc, l.debitMinor, l.creditMinor, l.taxCode);
      });

      store.linkEvidence(u.tenantId, tx.id, 'TRANSACTION', tx.id, 'JOURNAL_ENTRY', jeId, sha256Hex(`${entryNumber}:${totalDebitMinor}`));
      store.appendAudit(u.tenantId, u.id, u.role, 'JE_DRAFT_CREATED', 'JOURNAL_ENTRY', jeId, { entryNumber, isRcm, totalDebit: minorToDecimalString(totalDebitMinor, tx.currency), totalCredit: minorToDecimalString(totalCreditMinor, tx.currency) });

      const payload = {
        success: true,
        data: {
          id: jeId,
          entryNumber,
          periodCode: fallbackPeriod.period_code,
          status: 'DRAFT',
          currency: tx.currency,
          isReverseChargeEntry: isRcm,
          totalDebit: minorToDecimalString(totalDebitMinor, tx.currency),
          totalCredit: minorToDecimalString(totalCreditMinor, tx.currency),
          createdBy: u.id,
          lines: lines.map((l, idx) => ({
            lineNumber: idx + 1,
            accountCode: l.account.code,
            accountName: l.account.name_en,
            description: l.desc,
            debit: minorToDecimalString(l.debitMinor, tx.currency),
            credit: minorToDecimalString(l.creditMinor, tx.currency),
            taxCode: l.taxCode,
          })),
        },
      };
      if (idemKey) {
        store.db
          .prepare(`INSERT OR IGNORE INTO e2e_idempotency_keys (id, tenant_id, scope, idempotency_key, response_status, response_json, created_at) VALUES (?, ?, ?, ?, 201, ?, ?)`)
          .run(`idem-${crypto.randomUUID()}`, u.tenantId, idemScope, idemKey, JSON.stringify(payload), now);
      }
      res.status(201).json(payload);
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 8 — DETERMINISTIC COMPLIANCE & RISK EVALUATION
  // =========================================================================
  router.post('/transactions/:id/evaluate-risk', requirePerm('risk.evaluate'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const tx = store.db.prepare(`SELECT * FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!tx) throw { statusCode: 404, code: 'TRANSACTION_NOT_FOUND', message: 'Transaction not found.' };
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, tx.legal_entity_id);

      // Clear previous OPEN automated flags for idempotency
      store.db.prepare(`DELETE FROM e2e_tax_risks WHERE transaction_id = ? AND tenant_id = ? AND status = 'OPEN'`).run(tx.id, u.tenantId);

      const newRisks: Array<{ category: string; severity: string; title: string; description: string; penaltyMinor: number }> = [];
      const doc = tx.document_id ? (store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(tx.document_id, u.tenantId) as any) : null;
      const inv = tx.invoice_id ? (store.db.prepare(`SELECT * FROM e2e_invoices WHERE id = ? AND tenant_id = ?`).get(tx.invoice_id, u.tenantId) as any) : null;
      const calc = store.db.prepare(`SELECT * FROM e2e_tax_calculations WHERE transaction_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 1`).get(tx.id, u.tenantId) as any;

      if (!doc) {
        newRisks.push({ category: 'MISSING_EVIDENCE', severity: 'CRITICAL', title: 'Missing supporting invoice document', description: 'No vaulted invoice artifact linked to transaction.', penaltyMinor: Math.round(Number(tx.net_minor) * 0.05) });
      }
      if (inv && !inv.arithmetic_valid) {
        newRisks.push({ category: 'INVOICE_INTEGRITY', severity: 'CRITICAL', title: 'OCR arithmetic mismatch', description: 'Extracted net + tax does not equal gross amount.', penaltyMinor: Math.round(Number(tx.tax_minor) * 0.2) });
      }
      if (inv && inv.min_confidence < 0.88) {
        newRisks.push({ category: 'OCR_CONFIDENCE', severity: 'MEDIUM', title: 'Low OCR field confidence (<0.88)', description: 'Verify extracted fields manually before posting.', penaltyMinor: 0 });
      }
      if (tx.ai_proposal_json) {
        const ai = JSON.parse(tx.ai_proposal_json);
        if (ai.minConfidence < 0.88) {
          newRisks.push({ category: 'UNVERIFIED_AI_CITATION', severity: 'HIGH', title: 'Unverified AI statutory citation (<0.88)', description: 'AI cited source below 0.88 confidence threshold; consultant verification required.', penaltyMinor: 0 });
        }
      }
      if (entity.country_code === 'AE' && inv?.supplier_country === 'AE' && (!inv.supplier_tax_number || !/^\d{15}$/.test(inv.supplier_tax_number))) {
        newRisks.push({ category: 'TRN_VALIDATION', severity: 'HIGH', title: 'Invalid or missing UAE TRN (15 digits)', description: 'Domestic UAE tax invoices require a valid 15-digit FTA TRN.', penaltyMinor: 500000 });
      }
      if (entity.country_code === 'SA' && inv?.supplier_country === 'SA' && (!inv.supplier_tax_number || !/^3\d{13}3$/.test(inv.supplier_tax_number))) {
        newRisks.push({ category: 'TRN_VALIDATION', severity: 'HIGH', title: 'Invalid or missing KSA VAT ID (15 digits, 3...3)', description: 'ZATCA requires a 15-digit VAT number starting and ending with 3.', penaltyMinor: 500000 });
      }
      if (calc?.is_reverse_charge) {
        newRisks.push({ category: 'RCM_COMPLIANCE', severity: 'MEDIUM', title: 'Cross-border Reverse Charge Mechanism triggered', description: 'Verify self-accounting VAT entry and service import documentation.', penaltyMinor: 0 });
      }
      if (entity.certification_status !== 'CERTIFIED_LAUNCH') {
        newRisks.push({ category: 'NON_CERTIFIED_JURISDICTION', severity: 'HIGH', title: 'Non-certified jurisdiction rule pack', description: 'Licensed GCC tax SME sign-off required prior to statutory filing.', penaltyMinor: 0 });
      }

      const now = new Date().toISOString();
      const insRisk = store.db.prepare(
        `INSERT INTO e2e_tax_risks (id, tenant_id, legal_entity_id, transaction_id, risk_category, severity, title, description, penalty_exposure_minor, currency, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`
      );
      const inserted = newRisks.map((r) => {
        const id = `rsk-${crypto.randomUUID()}`;
        insRisk.run(id, u.tenantId, tx.legal_entity_id, tx.id, r.category, r.severity, r.title, r.description, r.penaltyMinor, tx.currency, now);
        store.linkEvidence(u.tenantId, tx.id, 'TAX_CALCULATION', calc?.id || tx.id, 'RISK', id, sha256Hex(`${r.category}:${r.severity}`));
        return { id, ...r, penaltyExposure: minorToDecimalString(r.penaltyMinor, tx.currency), status: 'OPEN' };
      });

      const severities = inserted.map((r) => r.severity);
      const aggLevel = severities.includes('CRITICAL') ? 'CRITICAL' : severities.includes('HIGH') ? 'HIGH' : severities.includes('MEDIUM') ? 'MEDIUM' : 'LOW';
      store.db.prepare(`UPDATE e2e_transactions SET risk_level = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(aggLevel, now, tx.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'RISK_EVALUATION_EXECUTED', 'TRANSACTION', tx.id, { riskLevel: aggLevel, riskCount: inserted.length });

      res.json({ success: true, data: { transactionId: tx.id, riskLevel: aggLevel, risks: inserted, blockingCriticalCount: inserted.filter((r) => r.severity === 'CRITICAL').length } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/risks', requirePerm('risk.read'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const entityFilter = typeof req.query?.legalEntityId === 'string' ? req.query.legalEntityId.trim() : '';
      if (entityFilter) {
        // Throws 404 (cross-tenant) or 403 (ethical wall) before any data is read
        store.assertEntityAccess(u.tenantId, u.id, entityFilter);
      }
      const rows = store.db
        .prepare(
          `SELECT r.*, e.legal_name_en AS entity_name, e.country_code AS jurisdiction_code,
                  t.reference AS transaction_reference, t.counterparty_name
           FROM e2e_tax_risks r
           JOIN e2e_legal_entities e ON e.id = r.legal_entity_id
           JOIN e2e_transactions t ON t.id = r.transaction_id
           WHERE r.tenant_id = ? ${entityFilter ? 'AND r.legal_entity_id = ?' : ''}
           ORDER BY r.created_at DESC`
        )
        .all(...(entityFilter ? [u.tenantId, entityFilter] : [u.tenantId])) as any[];
    const visible = rows
      .filter((r) => {
        try {
          store.assertEntityAccess(u.tenantId, u.id, r.legal_entity_id);
          return true;
        } catch {
          return false;
        }
      })
      .map((r) => ({
        ...r,
        category: r.risk_category,
        jurisdiction: String(r.jurisdiction_code || '').toUpperCase(),
        exposure: `${minorToDecimalString(Number(r.penalty_exposure_minor || 0), r.currency)} ${r.currency}`,
      }));
      res.json({ success: true, data: visible });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/risks/:id/resolve', requirePerm('risk.resolve'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const risk = store.db.prepare(`SELECT * FROM e2e_tax_risks WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!risk) throw { statusCode: 404, code: 'RISK_NOT_FOUND', message: 'Risk not found.' };
      store.assertEntityAccess(u.tenantId, u.id, risk.legal_entity_id);
      if (risk.status === 'RESOLVED') {
        throw { statusCode: 409, code: 'INVALID_STATE', message: 'Risk is already RESOLVED.' };
      }
      const note = String(req.body?.resolutionNote || '').trim();
      if (!note) throw { statusCode: 400, code: 'NOTES_REQUIRED', message: 'Resolution note is required.' };
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tax_risks SET status = 'RESOLVED', resolution_note = ?, resolved_by = ?, resolved_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(note, u.id, now, risk.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'RISK_RESOLVED', 'RISK', risk.id, { note });
      res.json({ success: true, data: { id: risk.id, status: 'RESOLVED', resolutionNote: note, resolvedBy: u.id } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 9 — APPROVAL WORKFLOW, ETHICAL WALLS & STRICT SoD
  // =========================================================================
  router.get('/workflows', requirePerm('workflow.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db
      .prepare(
        `SELECT w.*, t.reference, t.counterparty_name, t.currency, t.net_minor, t.risk_level, t.created_by AS tx_created_by, j.entry_number, j.status AS je_status
         FROM e2e_workflows w
         JOIN e2e_transactions t ON t.id = w.transaction_id
         LEFT JOIN e2e_journal_entries j ON j.id = w.journal_entry_id
         WHERE w.tenant_id = ?
         ORDER BY w.created_at DESC`
      )
      .all(u.tenantId) as any[];
    const visible = rows.filter((w) => {
      try {
        store.assertEntityAccess(u.tenantId, u.id, w.legal_entity_id);
        return true;
      } catch {
        return false;
      }
    });
    res.json({ success: true, data: visible });
  });

  router.post('/transactions/:id/submit-approval', requirePerm('approval.create'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const tx = store.db.prepare(`SELECT * FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!tx) throw { statusCode: 404, code: 'TRANSACTION_NOT_FOUND', message: 'Transaction not found.' };
      store.assertEntityAccess(u.tenantId, u.id, tx.legal_entity_id);

      if (tx.status === 'POSTED') {
        throw { statusCode: 409, code: 'ALREADY_POSTED', message: 'Posted transactions cannot be resubmitted for approval.' };
      }
      const existingPending = store.db
        .prepare(`SELECT id FROM e2e_workflows WHERE transaction_id = ? AND tenant_id = ? AND status = 'PENDING_APPROVAL' LIMIT 1`)
        .get(tx.id, u.tenantId) as { id: string } | undefined;
      if (existingPending) {
        throw { statusCode: 409, code: 'ALREADY_SUBMITTED', message: 'A pending approval workflow already exists for this transaction.' };
      }
      const je = store.db.prepare(`SELECT * FROM e2e_journal_entries WHERE transaction_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 1`).get(tx.id, u.tenantId) as any;
      if (!je) throw { statusCode: 400, code: 'DRAFT_JE_REQUIRED', message: 'Create a balanced draft journal entry before submitting for approval.' };

      const wfId = `wf-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(`INSERT INTO e2e_workflows (id, tenant_id, legal_entity_id, transaction_id, journal_entry_id, submitted_by, status, submitted_notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?, ?, ?)`)
        .run(wfId, u.tenantId, tx.legal_entity_id, tx.id, je.id, u.id, String(req.body?.notes || 'Submitted for independent consultant review.'), now, now);
      store.db.prepare(`UPDATE e2e_journal_entries SET status = 'PENDING_APPROVAL' WHERE id = ? AND tenant_id = ?`).run(je.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'WORKFLOW_SUBMITTED', 'WORKFLOW', wfId, { transactionId: tx.id, journalEntryId: je.id });
      res.status(201).json({ success: true, data: { id: wfId, transactionId: tx.id, journalEntryId: je.id, status: 'PENDING_APPROVAL', submittedBy: u.id } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/workflows/:id/decision', requirePerm('approval.approve'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const wf = store.db.prepare(`SELECT * FROM e2e_workflows WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!wf) throw { statusCode: 404, code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' };

      // 1. Ethical Wall check
      store.assertEntityAccess(u.tenantId, u.id, wf.legal_entity_id);

      if (wf.status !== 'PENDING_APPROVAL') {
        throw { statusCode: 409, code: 'INVALID_WORKFLOW_STATE', message: `Workflow is already '${wf.status}'.` };
      }

      const tx = store.db.prepare(`SELECT * FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(wf.transaction_id, u.tenantId) as any;
      const je = wf.journal_entry_id ? (store.db.prepare(`SELECT * FROM e2e_journal_entries WHERE id = ? AND tenant_id = ?`).get(wf.journal_entry_id, u.tenantId) as any) : null;

      // 2. STRICT SERVER-SIDE SEGREGATION OF DUTIES
      if (u.id === wf.submitted_by || u.id === tx?.created_by || (je && u.id === je.created_by)) {
        store.appendAudit(u.tenantId, u.id, u.role, 'SOD_VIOLATION_BLOCKED', 'WORKFLOW', wf.id, { userId: u.id });
        throw {
          statusCode: 403,
          code: 'SOD_VIOLATION',
          message: 'Segregation of Duties violation: preparer/submitter cannot approve their own transaction or journal entry.',
        };
      }

      const decision = String(req.body?.decision || '').toUpperCase();
      const notes = String(req.body?.notes || '').trim();
      const waiverReason = req.body?.waiverReason ? String(req.body.waiverReason).trim() : null;

      if (!['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(decision)) {
        throw { statusCode: 400, code: 'INVALID_DECISION', message: 'Decision must be APPROVED, REJECTED, or CHANGES_REQUESTED.' };
      }
      if (!notes) {
        throw { statusCode: 400, code: 'NOTES_REQUIRED', message: 'Decision notes are required.' };
      }

      // 3. Critical risk gate
      if (decision === 'APPROVED') {
        const openCrit = store.db
          .prepare(`SELECT COUNT(*) AS cnt FROM e2e_tax_risks WHERE transaction_id = ? AND tenant_id = ? AND severity = 'CRITICAL' AND status = 'OPEN'`)
          .get(wf.transaction_id, u.tenantId) as { cnt: number };
        if (openCrit.cnt > 0) {
          const canWaive = u.role === 'TAX_DIRECTOR' || u.role === 'CFO' || u.role === 'SUPER_ADMIN';
          if (!canWaive || !waiverReason) {
            throw {
              statusCode: 409,
              code: 'UNRESOLVED_CRITICAL_RISK',
              message: `${openCrit.cnt} unresolved CRITICAL risk(s). Resolve risks or provide written waiver (TAX_DIRECTOR/CFO only).`,
            };
          }
        }
        if (je) {
          const totals = store.db
            .prepare(`SELECT COALESCE(SUM(debit_minor), 0) AS dr, COALESCE(SUM(credit_minor), 0) AS cr FROM e2e_journal_lines WHERE journal_entry_id = ?`)
            .get(je.id) as { dr: number; cr: number };
          if (Number(totals.dr) <= 0 || Number(totals.dr) !== Number(totals.cr)) {
            throw { statusCode: 409, code: 'UNBALANCED_JOURNAL', message: 'Cannot post an unbalanced or zero-value journal entry.' };
          }
        }
      }

      const now = new Date().toISOString();
      const appId = `apr-${crypto.randomUUID()}`;
      store.db.exec('BEGIN IMMEDIATE;');
      try {
        store.db
          .prepare(`INSERT INTO e2e_approvals (id, tenant_id, workflow_id, decided_by, decider_role, decision, notes, waiver_reason, decided_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(appId, u.tenantId, wf.id, u.id, u.role, decision, notes, waiverReason, now);
        store.db.prepare(`UPDATE e2e_workflows SET status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(decision, now, wf.id, u.tenantId);

        if (decision === 'APPROVED') {
          store.db.prepare(`UPDATE e2e_transactions SET status = 'POSTED', approved_by = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(u.id, now, wf.transaction_id, u.tenantId);
          if (je) {
            store.db.prepare(`UPDATE e2e_journal_entries SET status = 'POSTED', approved_by = ?, posted_by = ?, posted_at = ? WHERE id = ? AND tenant_id = ?`).run(u.id, u.id, now, je.id, u.tenantId);
          }
        } else {
          store.db.prepare(`UPDATE e2e_transactions SET status = 'DRAFT', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, wf.transaction_id, u.tenantId);
          if (je) {
            store.db.prepare(`UPDATE e2e_journal_entries SET status = 'DRAFT' WHERE id = ? AND tenant_id = ?`).run(je.id, u.tenantId);
          }
        }
        store.db.exec('COMMIT;');
      } catch (txErr) {
        store.db.exec('ROLLBACK;');
        throw txErr;
      }

      store.linkEvidence(u.tenantId, wf.transaction_id, 'WORKFLOW', wf.id, 'APPROVAL', appId, sha256Hex(`${decision}:${u.id}:${now}`));
      const auditRec = store.appendAudit(u.tenantId, u.id, u.role, `WORKFLOW_${decision}`, 'WORKFLOW', wf.id, { approvalId: appId, journalEntryId: je?.id, notes, waiverReason });

      res.json({
        success: true,
        data: {
          approvalId: appId,
          workflowId: wf.id,
          decision,
          decidedBy: u.id,
          deciderRole: u.role,
          journalEntryStatus: decision === 'APPROVED' ? 'POSTED' : 'DRAFT',
          auditHash: auditRec.entryHash,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // STEP 10 — REAL PERSISTED FINANCIAL & VAT REPORTING
  // =========================================================================
  router.get('/reports', requirePerm('report.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db.prepare(`SELECT * FROM e2e_reports WHERE tenant_id = ? ORDER BY created_at DESC`).all(u.tenantId) as any[];
    const visible = rows.filter((r) => {
      if (!r.legal_entity_id) return true;
      try {
        store.assertEntityAccess(u.tenantId, u.id, r.legal_entity_id);
        return true;
      } catch {
        return false;
      }
    });
    res.json({ success: true, data: visible });
  });

  router.post('/reports/generate', requirePerm('report.generate'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const legalEntityId = String(req.body?.legalEntityId || '').trim();
      const reportType = String(req.body?.reportType || 'TRIAL_BALANCE').toUpperCase();
      const format = String(req.body?.format || 'CSV').toUpperCase() === 'JSON' ? 'JSON' : 'CSV';

      const { entity } = store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      const cur = entity.base_currency;

      const postedLines = store.db
        .prepare(
          `SELECT jl.account_code, jl.account_name, a.account_type, a.normal_balance,
                  SUM(jl.debit_minor) AS debit_minor, SUM(jl.credit_minor) AS credit_minor
           FROM e2e_journal_lines jl
           JOIN e2e_journal_entries je ON je.id = jl.journal_entry_id
           JOIN e2e_accounts a ON a.id = jl.account_id
           WHERE je.tenant_id = ? AND je.legal_entity_id = ? AND je.status = 'POSTED' AND je.currency = ?
           GROUP BY jl.account_code, jl.account_name, a.account_type, a.normal_balance
           ORDER BY jl.account_code ASC`
        )
        .all(u.tenantId, legalEntityId, cur) as any[];

      const postedTxCount = (store.db
        .prepare(`SELECT COUNT(*) AS cnt FROM e2e_transactions WHERE tenant_id = ? AND legal_entity_id = ? AND status = 'POSTED'`)
        .get(u.tenantId, legalEntityId) as { cnt: number }).cnt;

      const evidenceHashes = (store.db
        .prepare(`SELECT node_hash FROM e2e_evidence_links el JOIN e2e_transactions t ON t.id = el.transaction_id WHERE el.tenant_id = ? AND t.legal_entity_id = ? ORDER BY el.created_at ASC`)
        .all(u.tenantId, legalEntityId) as Array<{ node_hash: string }>).map((r) => r.node_hash);

      const merkleRoot = computeMerkleRoot(evidenceHashes);
      let summary: Record<string, any> = {};
      let csvRows: string[] = [];

      if (reportType === 'TRIAL_BALANCE') {
        const totalDr = postedLines.reduce((s, r) => s + Number(r.debit_minor), 0);
        const totalCr = postedLines.reduce((s, r) => s + Number(r.credit_minor), 0);
        if (totalDr !== totalCr) {
          throw { statusCode: 500, code: 'ACCOUNTING_INVARIANT_FAILED', message: 'Trial balance DR != CR.' };
        }
        const rows = postedLines.map((r) => ({
          accountCode: r.account_code,
          accountName: r.account_name,
          accountType: r.account_type,
          debit: minorToDecimalString(Number(r.debit_minor), cur),
          credit: minorToDecimalString(Number(r.credit_minor), cur),
        }));
        summary = {
          currency: cur,
          postedLineCount: postedLines.length,
          isBalanced: postedLines.length > 0 ? totalDr === totalCr : null,
          status: postedLines.length > 0 ? (totalDr === totalCr ? 'BALANCED' : 'UNBALANCED') : 'NO_DATA',
          totalDebit: minorToDecimalString(totalDr, cur),
          totalCredit: minorToDecimalString(totalCr, cur),
          rows,
        };
        csvRows = [['Account Code', 'Account Name', 'Type', `Debit (${cur})`, `Credit (${cur})`].map(csvCell).join(',')];
        for (const row of rows) {
          csvRows.push([row.accountCode, row.accountName, row.accountType, row.debit, row.credit].map(csvCell).join(','));
        }
        csvRows.push(['TOTAL', '', '', summary.totalDebit, summary.totalCredit].map(csvCell).join(','));
      } else if (reportType === 'PROFIT_AND_LOSS') {
        let revMinor = 0;
        let expMinor = 0;
        const rows: any[] = [];
        for (const r of postedLines) {
          if (r.account_type === 'REVENUE') {
            const amt = Number(r.credit_minor) - Number(r.debit_minor);
            revMinor += amt;
            rows.push({ accountCode: r.account_code, accountName: r.account_name, section: 'REVENUE', amount: minorToDecimalString(amt, cur) });
          } else if (r.account_type === 'EXPENSE') {
            const amt = Number(r.debit_minor) - Number(r.credit_minor);
            expMinor += amt;
            rows.push({ accountCode: r.account_code, accountName: r.account_name, section: 'EXPENSE', amount: minorToDecimalString(amt, cur) });
          }
        }
        summary = { currency: cur, totalRevenue: minorToDecimalString(revMinor, cur), totalExpense: minorToDecimalString(expMinor, cur), netIncome: minorToDecimalString(revMinor - expMinor, cur), rows };
        csvRows = [['Account Code', 'Account Name', 'Section', `Amount (${cur})`].map(csvCell).join(',')];
        for (const row of rows) csvRows.push([row.accountCode, row.accountName, row.section, row.amount].map(csvCell).join(','));
        csvRows.push(['NET_INCOME', 'Net Income / (Loss)', '', summary.netIncome].map(csvCell).join(','));
      } else if (reportType === 'BALANCE_SHEET') {
        let assets = 0, liabilities = 0, equity = 0, rev = 0, exp = 0;
        for (const r of postedLines) {
          if (r.account_type === 'ASSET') assets += Number(r.debit_minor) - Number(r.credit_minor);
          else if (r.account_type === 'LIABILITY') liabilities += Number(r.credit_minor) - Number(r.debit_minor);
          else if (r.account_type === 'EQUITY') equity += Number(r.credit_minor) - Number(r.debit_minor);
          else if (r.account_type === 'REVENUE') rev += Number(r.credit_minor) - Number(r.debit_minor);
          else if (r.account_type === 'EXPENSE') exp += Number(r.debit_minor) - Number(r.credit_minor);
        }
        const netIncome = rev - exp;
        const eqTotal = equity + netIncome;
        summary = {
          currency: cur,
          assets: minorToDecimalString(assets, cur),
          liabilities: minorToDecimalString(liabilities, cur),
          equity: minorToDecimalString(equity, cur),
          currentPeriodNetIncome: minorToDecimalString(netIncome, cur),
          liabilitiesAndEquity: minorToDecimalString(liabilities + eqTotal, cur),
          isBalanced: postedLines.length > 0 ? assets === liabilities + eqTotal : null,
          status: postedLines.length > 0 ? (assets === liabilities + eqTotal ? 'BALANCED' : 'UNBALANCED') : 'NO_DATA',
        };
        csvRows = [
          ['Line', `Amount (${cur})`].map(csvCell).join(','),
          ['Total Assets', summary.assets].map(csvCell).join(','),
          ['Total Liabilities', summary.liabilities].map(csvCell).join(','),
          ['Equity + Net Income', summary.liabilitiesAndEquity].map(csvCell).join(','),
        ];
      } else if (reportType === 'VAT_RETURN_DRAFT') {
        const calcs = store.db
          .prepare(
            `SELECT tc.*, t.direction, t.tax_treatment
             FROM e2e_tax_calculations tc
             JOIN e2e_transactions t ON t.id = tc.transaction_id
             WHERE tc.tenant_id = ? AND tc.legal_entity_id = ? AND t.status = 'POSTED'
               AND tc.id = (
                 SELECT tc2.id
                 FROM e2e_tax_calculations tc2
                 WHERE tc2.tenant_id = tc.tenant_id AND tc2.transaction_id = tc.transaction_id
                 ORDER BY tc2.created_at DESC, tc2.rowid DESC
                 LIMIT 1
               )`
          )
          .all(u.tenantId, legalEntityId) as any[];

        let stdSalesBase = 0, stdOutputVat = 0, zeroRatedBase = 0, rcmBase = 0, rcmOut = 0, rcmIn = 0, domInBase = 0, domInVat = 0, whtTotal = 0;
        for (const c of calcs) {
          if (c.direction === 'OUTBOUND') {
            if (c.tax_treatment === 'ZERO_RATED') zeroRatedBase += Number(c.taxable_base_minor);
            else { stdSalesBase += Number(c.taxable_base_minor); stdOutputVat += Number(c.vat_minor); }
          } else if (c.is_reverse_charge) {
            rcmBase += Number(c.taxable_base_minor);
            rcmOut += Number(c.rcm_output_minor);
            rcmIn += Number(c.rcm_input_minor);
          } else {
            domInBase += Number(c.taxable_base_minor);
            domInVat += Number(c.vat_minor);
          }
          whtTotal += Number(c.wht_minor);
        }
        const totalOutput = stdOutputVat + rcmOut;
        const totalInput = domInVat + rcmIn;
        const netVat = totalOutput - totalInput;
        summary = {
          jurisdiction: entity.country_code,
          currency: cur,
          certificationStatus: entity.certification_status,
          postedCalculationCount: calcs.length,
          box1StandardRatedSupplies: minorToDecimalString(stdSalesBase, cur),
          box1OutputVat: minorToDecimalString(stdOutputVat, cur),
          box2ZeroRatedSupplies: minorToDecimalString(zeroRatedBase, cur),
          box3ReverseChargeBase: minorToDecimalString(rcmBase, cur),
          box3RcmOutputVat: minorToDecimalString(rcmOut, cur),
          box4DomesticRecoverableInputBase: minorToDecimalString(domInBase, cur),
          box4DomesticInputVat: minorToDecimalString(domInVat, cur),
          box5RcmRecoverableInputVat: minorToDecimalString(rcmIn, cur),
          totalOutputVat: minorToDecimalString(totalOutput, cur),
          totalRecoverableInputVat: minorToDecimalString(totalInput, cur),
          netVatPayableOrRefundable: minorToDecimalString(netVat, cur),
          whtPayableSummary: minorToDecimalString(whtTotal, cur),
        };
        csvRows = [
          ['VAT Return Box', `Amount (${cur})`].map(csvCell).join(','),
          ['Box 1 - Standard Rated Supplies Base', summary.box1StandardRatedSupplies].map(csvCell).join(','),
          ['Box 1 - Standard Output VAT', summary.box1OutputVat].map(csvCell).join(','),
          ['Box 2 - Zero-Rated Supplies Base', summary.box2ZeroRatedSupplies].map(csvCell).join(','),
          ['Box 3 - Reverse Charge Base', summary.box3ReverseChargeBase].map(csvCell).join(','),
          ['Box 3 - RCM Output VAT', summary.box3RcmOutputVat].map(csvCell).join(','),
          ['Box 4 - Domestic Input Base', summary.box4DomesticRecoverableInputBase].map(csvCell).join(','),
          ['Box 4 - Domestic Recoverable Input VAT', summary.box4DomesticInputVat].map(csvCell).join(','),
          ['Box 5 - RCM Recoverable Input VAT', summary.box5RcmRecoverableInputVat].map(csvCell).join(','),
          ['Total Output VAT', summary.totalOutputVat].map(csvCell).join(','),
          ['Total Recoverable Input VAT', summary.totalRecoverableInputVat].map(csvCell).join(','),
          ['Net VAT Payable / (Refundable)', summary.netVatPayableOrRefundable].map(csvCell).join(','),
          ['WHT Payable Summary', summary.whtPayableSummary].map(csvCell).join(','),
        ];
      } else {
        // EVIDENCE_PACK
        summary = { entityId: legalEntityId, currency: cur, postedTransactionCount: postedTxCount, evidenceNodeCount: evidenceHashes.length, merkleRoot, hashes: evidenceHashes };
        csvRows = [['Evidence Node Hash'].map(csvCell).join(','), ...evidenceHashes.map((h) => csvCell(h))];
      }

      const reportId = `rpt-${crypto.randomUUID()}`;
      const ext = format === 'JSON' ? 'json' : 'csv';
      const artifactBytes = Buffer.from(
        format === 'JSON' ? JSON.stringify({ reportId, reportType, entity: entity.legal_name_en, merkleRoot, summary }, null, 2) : csvRows.join('\n'),
        'utf8'
      );
      const artifactSha256 = sha256Hex(artifactBytes);
      const storageKey = `tenants/${u.tenantId}/reports/${reportId}.${ext}`;
      const rptVault = store.saveVaultFile(storageKey, artifactBytes);

      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_reports (id, tenant_id, legal_entity_id, report_type, format, storage_key, sha256_hash, merkle_root, source_transaction_count, summary_json, generated_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(reportId, u.tenantId, legalEntityId, reportType, format, storageKey, artifactSha256, merkleRoot, postedTxCount, JSON.stringify({ ...summary, _vaultEnc: rptVault.encrypted ? { iv: rptVault.iv, tag: rptVault.tag } : null }), u.id, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'REPORT_GENERATED', 'REPORT', reportId, { reportType, format, sha256Hash: artifactSha256, merkleRoot, postedTxCount, encryptedAtRest: rptVault.encrypted });

      res.status(201).json({
        success: true,
        data: {
          id: reportId,
          reportType,
          format,
          sha256Hash: artifactSha256,
          merkleRoot,
          sourceTransactionCount: postedTxCount,
          byteSize: artifactBytes.length,
          encryptedAtRest: rptVault.encrypted,
          summary,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/reports/:id/download', requirePerm('report.export'), (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const rpt = store.db.prepare(`SELECT * FROM e2e_reports WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!rpt) throw { statusCode: 404, code: 'REPORT_NOT_FOUND', message: 'Report not found.' };
      store.assertEntityAccess(u.tenantId, u.id, rpt.legal_entity_id);
      let parsedSummary: Record<string, any>;
      try {
        parsedSummary = JSON.parse(rpt.summary_json || '{}');
      } catch {
        throw { statusCode: 500, code: 'VAULT_DECRYPT_ERROR', message: 'Report encryption metadata is corrupted or unreadable.' };
      }
      const vaultEnc = parsedSummary?._vaultEnc;
      const bytes = store.readVaultFile(rpt.storage_key, vaultEnc ? { encrypted: true, iv: vaultEnc.iv, tag: vaultEnc.tag } : undefined);
      store.appendAudit(u.tenantId, u.id, u.role, 'REPORT_EXPORTED', 'REPORT', rpt.id, { sha256: rpt.sha256_hash });
      res.setHeader('Content-Type', rpt.format === 'JSON' ? 'application/json' : 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${rpt.report_type.toLowerCase()}-${rpt.id.slice(0, 8)}.${rpt.format.toLowerCase()}"`);
      res.setHeader('X-Content-SHA256', rpt.sha256_hash);
      res.setHeader('X-Merkle-Root', rpt.merkle_root);
      res.send(bytes);
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // EVIDENCE GRAPH & IMMUTABLE AUDIT CHAIN
  // =========================================================================
  router.get('/evidence/:transactionId', requirePerm('audit.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const tx = store.db.prepare(`SELECT legal_entity_id FROM e2e_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.transactionId, u.tenantId) as any;
    if (!tx) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Transaction not found.' } });
    try {
      store.assertEntityAccess(u.tenantId, u.id, tx.legal_entity_id);
    } catch (err) {
      return handleError(res, err);
    }
    const links = store.db.prepare(`SELECT * FROM e2e_evidence_links WHERE tenant_id = ? AND transaction_id = ? ORDER BY created_at ASC`).all(u.tenantId, req.params.transactionId);
    res.json({ success: true, data: links });
  });

  router.get('/audit', requirePerm('audit.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const rows = store.db.prepare(`SELECT * FROM e2e_audit_logs WHERE tenant_id = ? ORDER BY seq_no DESC LIMIT 200`).all(u.tenantId);
    res.json({ success: true, data: rows });
  });

  router.get('/audit/verify', requirePerm('audit.read'), (req: E2ERequest, res) => {
    const u = req.e2eUser!;
    const result = store.verifyAuditChain(u.tenantId);
    res.json({ success: true, data: result });
  });

  // =========================================================================
  // AUTHORITATIVE TENANT- & ENTITY-SCOPED DASHBOARD SUMMARY (Read-Only)
  // =========================================================================
  router.get('/dashboard/summary', requireE2EAuth, (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const requestedEntityId = typeof req.query.legalEntityId === 'string' ? req.query.legalEntityId.trim() : '';
      const rawJur = typeof req.query.jurisdiction === 'string' ? req.query.jurisdiction.trim().toUpperCase() : 'ALL';
      const allowedJurisdictions = new Set(['ALL', 'AE', 'SA', 'QA', 'BH', 'OM', 'KW']);
      const jurisdictionFilter = allowedJurisdictions.has(rawJur) ? rawJur : 'ALL';

      const canReadEntities = u.permissions.includes('entity.read');
      const canReadReports = u.permissions.includes('report.read');
      const canReadWorkflows = u.permissions.includes('workflow.read');
      const canReadAudit = u.permissions.includes('audit.read');
      const canReadTx = u.permissions.includes('transaction.read') || canReadReports;

      // Enforce strict entity ownership + ethical wall if caller specifies legalEntityId
      let explicitEntity: any = null;
      if (requestedEntityId) {
        const access = store.assertEntityAccess(u.tenantId, u.id, requestedEntityId);
        explicitEntity = access.entity;
      }

      const tenantEntities = canReadEntities
        ? (store.db
            .prepare(
              `SELECT e.id, e.tenant_id, e.company_id, e.legal_name_en, e.legal_name_ar, e.country_code,
                      e.base_currency, e.cr_number, e.tax_number, e.is_free_zone, e.is_qfzp,
                      e.certification_status, e.status, e.entity_type, c.name_en AS company_name
               FROM e2e_legal_entities e
               JOIN e2e_companies c ON c.id = e.company_id
               WHERE e.tenant_id = ?
               ORDER BY e.created_at ASC`
            )
            .all(u.tenantId) as any[])
        : [];

      const accessibleEntities = tenantEntities.filter((e) => {
        try {
          store.assertEntityAccess(u.tenantId, u.id, e.id);
          return true;
        } catch {
          return false;
        }
      });

      const scopedEntities = explicitEntity
        ? accessibleEntities.filter((e) => e.id === explicitEntity.id)
        : jurisdictionFilter !== 'ALL'
          ? accessibleEntities.filter((e) => String(e.country_code).toUpperCase() === jurisdictionFilter)
          : accessibleEntities;

      const scopedEntityIds = scopedEntities.map((e) => e.id);
      const makePlaceholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

      let transactionsCount: number | null = canReadTx ? 0 : null;
      let postedTransactionsCount: number | null = canReadTx ? 0 : null;
      let documentsCount: number | null = canReadTx ? 0 : null;
      let pendingApprovalsCount: number | null = canReadWorkflows ? 0 : null;
      let dueIn7DaysCount: number | null = canReadWorkflows || canReadReports ? 0 : null;
      let openObligationsCount: number | null = canReadWorkflows || canReadReports ? 0 : null;
      let overdueObligationsCount: number | null = canReadWorkflows || canReadReports ? 0 : null;
      let openRisksCount: number | null = canReadTx ? 0 : null;

      const exposureMinorByCurrency: Record<string, { vatMinor: number; whtMinor: number; totalMinor: number; calcCount: number; postedCalcCount: number }> = {};
      const jurisdictionMap: Record<string, { countryCode: string; currency: string; entityCount: number; transactionCount: number; openObligations: number; taxExposureMinor: number }> = {};
      const priorityActions: Array<{
        id: string;
        kind: 'APPROVAL' | 'OBLIGATION';
        jurisdiction: string;
        entityId: string;
        entityName: string;
        title: string;
        status: string;
        dueDate: string | null;
        priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
        routeTarget: string;
      }> = [];

      const entityNameById: Record<string, { name: string; country: string; currency: string }> = {};
      for (const e of scopedEntities) {
        entityNameById[e.id] = {
          name: e.legal_name_en,
          country: String(e.country_code || '').toUpperCase(),
          currency: String(e.base_currency || 'AED').toUpperCase(),
        };
        const key = `${entityNameById[e.id].country}:${entityNameById[e.id].currency}`;
        if (!jurisdictionMap[key]) {
          jurisdictionMap[key] = {
            countryCode: entityNameById[e.id].country,
            currency: entityNameById[e.id].currency,
            entityCount: 0,
            transactionCount: 0,
            openObligations: 0,
            taxExposureMinor: 0,
          };
        }
        jurisdictionMap[key].entityCount += 1;
      }

      if (scopedEntityIds.length > 0) {
        const ph = makePlaceholders(scopedEntityIds.length);
        const scopeArgs = [u.tenantId, ...scopedEntityIds];

        if (canReadTx) {
          const txCounts = store.db
            .prepare(
              `SELECT legal_entity_id,
                      COUNT(*) AS total_cnt,
                      SUM(CASE WHEN status = 'POSTED' THEN 1 ELSE 0 END) AS posted_cnt
               FROM e2e_transactions
               WHERE tenant_id = ? AND legal_entity_id IN (${ph})
               GROUP BY legal_entity_id`
            )
            .all(...scopeArgs) as any[];

          transactionsCount = 0;
          postedTransactionsCount = 0;
          for (const row of txCounts) {
            const total = Number(row.total_cnt || 0);
            const posted = Number(row.posted_cnt || 0);
            transactionsCount += total;
            postedTransactionsCount += posted;
            const meta = entityNameById[row.legal_entity_id];
            if (meta) {
              const jKey = `${meta.country}:${meta.currency}`;
              if (jurisdictionMap[jKey]) jurisdictionMap[jKey].transactionCount += total;
            }
          }

          const docRow = store.db
            .prepare(`SELECT COUNT(*) AS cnt FROM e2e_documents WHERE tenant_id = ? AND legal_entity_id IN (${ph})`)
            .get(...scopeArgs) as any;
          documentsCount = Number(docRow?.cnt || 0);

          const riskRow = store.db
            .prepare(`SELECT COUNT(*) AS cnt FROM e2e_tax_risks WHERE tenant_id = ? AND status = 'OPEN' AND legal_entity_id IN (${ph})`)
            .get(...scopeArgs) as any;
          openRisksCount = Number(riskRow?.cnt || 0);

          const taxRows = store.db
            .prepare(
              `SELECT tc.legal_entity_id, tc.currency, t.status AS tx_status,
                      tc.vat_minor, tc.rcm_output_minor, tc.wht_minor
               FROM e2e_tax_calculations tc
               JOIN e2e_transactions t ON t.id = tc.transaction_id AND t.tenant_id = tc.tenant_id
               WHERE tc.tenant_id = ? AND tc.legal_entity_id IN (${ph})
                 AND tc.id = (
                   SELECT tc2.id
                   FROM e2e_tax_calculations tc2
                   WHERE tc2.tenant_id = tc.tenant_id AND tc2.transaction_id = tc.transaction_id
                   ORDER BY tc2.created_at DESC, tc2.rowid DESC
                   LIMIT 1
                 )`
            )
            .all(...scopeArgs) as any[];

          for (const r of taxRows) {
            const cur = String(r.currency || 'AED').toUpperCase();
            if (!exposureMinorByCurrency[cur]) {
              exposureMinorByCurrency[cur] = { vatMinor: 0, whtMinor: 0, totalMinor: 0, calcCount: 0, postedCalcCount: 0 };
            }
            const vat = Number(r.vat_minor || 0) + Number(r.rcm_output_minor || 0);
            const wht = Number(r.wht_minor || 0);
            exposureMinorByCurrency[cur].vatMinor += vat;
            exposureMinorByCurrency[cur].whtMinor += wht;
            exposureMinorByCurrency[cur].totalMinor += vat + wht;
            exposureMinorByCurrency[cur].calcCount += 1;
            if (r.tx_status === 'POSTED') exposureMinorByCurrency[cur].postedCalcCount += 1;

            const meta = entityNameById[r.legal_entity_id];
            if (meta) {
              const jKey = `${meta.country}:${meta.currency}`;
              if (jurisdictionMap[jKey] && meta.currency === cur) {
                jurisdictionMap[jKey].taxExposureMinor += vat + wht;
              }
            }
          }
        }

        if (canReadWorkflows) {
          const wfRows = store.db
            .prepare(
              `SELECT w.id, w.legal_entity_id, w.status, w.submitted_notes, w.created_at
               FROM e2e_workflows w
               WHERE w.tenant_id = ? AND w.status = 'PENDING_APPROVAL' AND w.legal_entity_id IN (${ph})
               ORDER BY w.created_at DESC`
            )
            .all(...scopeArgs) as any[];
          pendingApprovalsCount = wfRows.length;

          for (const wf of wfRows.slice(0, 6)) {
            const meta = entityNameById[wf.legal_entity_id];
            priorityActions.push({
              id: wf.id,
              kind: 'APPROVAL',
              jurisdiction: meta?.country || 'ALL',
              entityId: wf.legal_entity_id,
              entityName: meta?.name || wf.legal_entity_id,
              title: wf.submitted_notes ? `Approval required: ${wf.submitted_notes}` : 'Tax workflow pending sign-off',
              status: wf.status,
              dueDate: null,
              priority: 'HIGH',
              routeTarget: 'live-workflow',
            });
          }
        }

        if (canReadWorkflows || canReadReports) {
          const todayIso = new Date().toISOString().slice(0, 10);
          const plus7Iso = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);

          const obs = store.db
            .prepare(
              `SELECT id, legal_entity_id, jurisdiction, tax_type, obligation_name, period_code, due_date, status
               FROM e2e_compliance_obligations
               WHERE tenant_id = ? AND legal_entity_id IN (${ph})
                 AND status NOT IN ('FILED', 'PAID', 'COMPLETED', 'CLOSED', 'WAIVED')
               ORDER BY due_date ASC`
            )
            .all(...scopeArgs) as any[];

          openObligationsCount = obs.length;
          overdueObligationsCount = 0;
          dueIn7DaysCount = 0;

          for (const ob of obs) {
            const due = String(ob.due_date || '').slice(0, 10);
            const meta = entityNameById[ob.legal_entity_id];
            if (meta) {
              const jKey = `${meta.country}:${meta.currency}`;
              if (jurisdictionMap[jKey]) jurisdictionMap[jKey].openObligations += 1;
            }
            if (due && due < todayIso) {
              overdueObligationsCount += 1;
            } else if (due && due >= todayIso && due <= plus7Iso) {
              dueIn7DaysCount += 1;
            }
          }

          for (const ob of obs.slice(0, 6)) {
            const due = String(ob.due_date || '').slice(0, 10);
            const isOverdue = Boolean(due && due < todayIso);
            const isDueSoon = Boolean(due && due >= todayIso && due <= plus7Iso);
            const meta = entityNameById[ob.legal_entity_id];
            priorityActions.push({
              id: ob.id,
              kind: 'OBLIGATION',
              jurisdiction: String(ob.jurisdiction || meta?.country || 'ALL').toUpperCase(),
              entityId: ob.legal_entity_id,
              entityName: meta?.name || ob.legal_entity_id,
              title: `${ob.obligation_name} (${ob.period_code})`,
              status: ob.status,
              dueDate: due || null,
              priority: isOverdue ? 'CRITICAL' : isDueSoon ? 'HIGH' : 'MEDIUM',
              routeTarget: 'live-workflow',
            });
          }
        }
      }

      // Authoritative GL vs Tax Engine Reconciliation delegated to FinancialSummaryService
      const finSummarySvc = new FinancialSummaryService(store);
      let reconciliation: {
        legalEntityId: string;
        currency: string;
        status: 'NO_DATA' | 'RECONCILED' | 'VARIANCE_DETECTED';
        glNetVat: string;
        taxEngineNetVat: string;
        vatVariance: string;
        whtVariance: string;
        balanced: boolean | null;
        reconciled: boolean;
      } | null = null;

      const reconEntity = explicitEntity || (scopedEntities.length === 1 ? scopedEntities[0] : null);
      if (reconEntity && canReadReports) {
        const cur = String(reconEntity.base_currency || 'AED').toUpperCase();
        const r = finSummarySvc.computeEntityReconciliation(u.tenantId, reconEntity.id, cur);
        reconciliation = {
          legalEntityId: r.legalEntityId,
          currency: r.currency,
          status: r.status,
          glNetVat: r.gl.netVatPosition,
          taxEngineNetVat: r.taxEngine.netVatPosition,
          vatVariance: r.variance.vatVariance,
          whtVariance: r.variance.whtVariance,
          balanced: r.balanced,
          reconciled: r.reconciled,
        };
      }

      const auditIntegrity = canReadAudit ? store.verifyAuditChain(u.tenantId) : null;

      const unavailableMetrics: string[] = ['historicalMonthlyTrend', 'periodOverPeriodDeltas'];
      if (!canReadEntities) unavailableMetrics.push('entities');
      if (!canReadTx) unavailableMetrics.push('taxExposureByCurrency', 'transactionsCount', 'documentsCount', 'openRisksCount');
      if (!canReadWorkflows) unavailableMetrics.push('pendingApprovalsCount');
      if (!canReadWorkflows && !canReadReports) unavailableMetrics.push('dueIn7DaysCount', 'openObligationsCount');
      if (!reconciliation) unavailableMetrics.push('reconciliation');
      if (!canReadAudit) unavailableMetrics.push('auditIntegrity');

      const taxExposureByCurrency = Object.entries(exposureMinorByCurrency).map(([currency, agg]) => ({
        currency,
        vat: minorToDecimalString(agg.vatMinor, currency),
        wht: minorToDecimalString(agg.whtMinor, currency),
        total: minorToDecimalString(agg.totalMinor, currency),
        calculationCount: agg.calcCount,
        postedCalculationCount: agg.postedCalcCount,
      }));

      const jurisdictionBreakdown = Object.values(jurisdictionMap).map((j) => ({
        countryCode: j.countryCode,
        currency: j.currency,
        entityCount: j.entityCount,
        transactionCount: j.transactionCount,
        openObligations: j.openObligations,
        taxExposure: minorToDecimalString(j.taxExposureMinor, j.currency),
      }));

      const activeClientsCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_clients WHERE tenant_id = ? AND lifecycle_stage != 'ARCHIVED'`).get(u.tenantId) as any)?.cnt ?? 0;
      const activeEngagementsCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_engagements WHERE tenant_id = ? AND status IN ('ACTIVE','IN_REVIEW')`).get(u.tenantId) as any)?.cnt ?? 0;
      const approvedMinutes = (store.db.prepare(`SELECT COALESCE(SUM(minutes), 0) AS mins FROM e2e_timesheets WHERE tenant_id = ? AND status = 'APPROVED'`).get(u.tenantId) as any)?.mins ?? 0;
      const practiceByCurrencyRows = store.db
        .prepare(
          `SELECT currency_code, COALESCE(SUM(total_minor), 0) AS billed, COALESCE(SUM(paid_minor), 0) AS collected
           FROM e2e_consultancy_invoices WHERE tenant_id = ? AND status != 'VOID' GROUP BY currency_code`
        )
        .all(u.tenantId) as Array<{ currency_code: string; billed: number; collected: number }>;
      const practiceFin = store.db.prepare(`SELECT COALESCE(SUM(total_minor), 0) AS billed, COALESCE(SUM(paid_minor), 0) AS collected FROM e2e_consultancy_invoices WHERE tenant_id = ? AND status != 'VOID'`).get(u.tenantId) as any;
      const isSinglePracticeCurrency = practiceByCurrencyRows.length <= 1;
      const activeUsersCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_memberships WHERE tenant_id = ? AND is_active = 1`).get(u.tenantId) as any)?.cnt ?? 0;
      const tenantMeta = store.db.prepare(`SELECT operating_model, subscription_tier, status FROM e2e_tenants WHERE id = ?`).get(u.tenantId) as any;

      res.json({
        success: true,
        data: {
          generatedAt: new Date().toISOString(),
          source: 'SQLITE_PERSISTED',
          tenantId: u.tenantId,
          jurisdictionFilter,
          entityCount: accessibleEntities.length,
          scopedEntityCount: scopedEntities.length,
          selectedEntity: reconEntity
            ? {
                id: reconEntity.id,
                legalNameEn: reconEntity.legal_name_en,
                countryCode: reconEntity.country_code,
                baseCurrency: reconEntity.base_currency,
                certificationStatus: reconEntity.certification_status,
              }
            : null,
          transactionsCount,
          postedTransactionsCount,
          documentsCount,
          pendingApprovalsCount,
          dueIn7DaysCount,
          openObligationsCount,
          overdueObligationsCount,
          openRisksCount,
          taxExposureByCurrency,
          jurisdictionBreakdown,
          reconciliation,
          priorityActions,
          practiceMetrics: {
            activeClientsCount: Number(activeClientsCount),
            activeEngagementsCount: Number(activeEngagementsCount),
            approvedTimesheetHours: Number((Number(approvedMinutes) / 60).toFixed(2)),
            practiceBilledMinor: isSinglePracticeCurrency ? Number(practiceFin?.billed || 0) : null,
            practiceCollectedMinor: isSinglePracticeCurrency ? Number(practiceFin?.collected || 0) : null,
            practiceByCurrency: practiceByCurrencyRows.map((p) => ({
              currency: p.currency_code,
              billedMinor: Number(p.billed || 0),
              collectedMinor: Number(p.collected || 0),
            })),
          },
          tenantMetrics: {
            operatingModel: tenantMeta?.operating_model || 'SELF_SERVICE_CORPORATE',
            subscriptionTier: tenantMeta?.subscription_tier || 'STARTER',
            tenantStatus: tenantMeta?.status || 'ACTIVE',
            activeUsersCount: Number(activeUsersCount),
          },
          auditIntegrity: auditIntegrity
            ? {
                valid: Boolean(auditIntegrity.isValid),
                checkedEvents: Number(auditIntegrity.checkedCount || 0),
                brokenAtId: auditIntegrity.brokenAtId ?? null,
              }
            : null,
          unavailableMetrics,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // UNIFIED AUTHORITATIVE FINANCIAL SUMMARY API (P01-02 Single Source of Truth)
  // =========================================================================
  router.get('/financial-summary', requireE2EAuth, (req: E2ERequest, res) => {
    try {
      const u = req.e2eUser!;
      const finService = new FinancialSummaryService(store);
      const summary = finService.getUnifiedSummary({
        tenantId: u.tenantId,
        userId: u.id,
        permissions: u.permissions,
        legalEntityId: typeof req.query.legalEntityId === 'string' ? req.query.legalEntityId : null,
        periodId: typeof req.query.periodId === 'string' ? req.query.periodId : null,
        periodCode: typeof req.query.periodCode === 'string' ? req.query.periodCode : null,
        jurisdiction: typeof req.query.jurisdiction === 'string' ? req.query.jurisdiction : null,
      });
      res.json({ success: true, data: summary });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Register Multi-Tenancy & Organization Management routes
  registerOrganizationRoutes(router, store, requirePerm, signRs256Jwt);

  // Register Wave C-F enterprise routes (tax rules, FX, reversals, locking, reconciliation, compliance, legal hold, RAG, backup)
  registerEnterpriseRoutes(router, store, requirePerm);

  // Register P1 Operations & Governance routes (Client Ops, Regulatory Intelligence, Idempotent Notifications, Workflow Assignment/Escalation, AI Logs, Financial Summary)
  registerOperationsRoutes(router, store, requirePerm);

  // Register Global & Country-Wise RBAC & Module Visibility Management routes
  registerRbacRoutes(router, store, requireE2EAuth);

  // Register Certificate Management & Company Seal/Signature Branding routes
  registerCertificateRoutes(router, store, requirePerm);

  // Exposed for automated test inspection only via explicit reference
  void currencyDecimals;
  return router;
}
