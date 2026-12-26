import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import {
  E2ERole,
  ROLE_PERMISSIONS_MAP,
  SqlitePlatformStore,
  sha256Hex,
} from '../../persistence/SqlitePlatformStore';
import { getCachedRs256SigningKeys } from '../../common/auth/jwt-key-manager';
import { setRefreshTokenCookie } from '../../common/auth/refresh-cookie';
import { createAuthRateLimiter } from '../../common/middleware/auth-rate-limit.middleware';
import {
  ALL_GCC_COUNTRIES,
  RBAC_COUNTRIES,
  RBAC_MODULE_CATALOGUE,
} from '../e2e/rbac.catalogue';
import { RbacPermissionEngine } from '../e2e/rbac.engine';
import {
  CANONICAL_16_ROLES,
  DEMO_96_PERSONA_MATRIX,
  Demo96PersonaIdentity,
} from './demo96.catalogue';
import {
  decommissionDemo96Personas,
  ensureDemo96Seeded,
} from './demo96.seeder';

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

export function isDemo96OrchestrationEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_LOGIN?.trim().toLowerCase();
  if (flag !== 'true') return false;
  if (process.env.NODE_ENV === 'production') {
    return process.env.ALLOW_DEMO_LOGIN_IN_PROD?.trim().toLowerCase() === 'true';
  }
  return true;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signDemoRs256Jwt(payload: Record<string, any>, expiresInSec = 3600): string {
  const { privateKey, keyId } = getCachedRs256SigningKeys();
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSec,
    iss: 'gcc-tax-e2e',
    aud: 'gcc-tax-api',
  };
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: keyId }));
  const body = b64url(JSON.stringify(fullPayload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  const sig = b64url(signer.sign(privateKey));
  return `${header}.${body}.${sig}`;
}

function buildModuleSegregation(
  enabledModuleIds: string[],
  authorizedRoutes: string[]
) {
  const enabledSet = new Set(enabledModuleIds);
  const routeSet = new Set(authorizedRoutes);

  const accessibleModules = RBAC_MODULE_CATALOGUE.filter((m) => enabledSet.has(m.id)).map((m) => ({
    id: m.id,
    groupName: m.groupName,
    nameEn: m.nameEn,
    nameAr: m.nameAr,
    sidebarRoutes: m.sidebarRoutes.filter((r) => routeSet.has(r)),
  }));

  const restrictedModules = RBAC_MODULE_CATALOGUE.filter((m) => !enabledSet.has(m.id)).map((m) => ({
    id: m.id,
    groupName: m.groupName,
    nameEn: m.nameEn,
    nameAr: m.nameAr,
  }));

  return { accessibleModules, restrictedModules };
}

function sanitizePersonaCard(p: Demo96PersonaIdentity) {
  const { email: _email, ...rest } = p;
  return rest;
}

export function registerDemo96Routes(
  router: Router,
  store: SqlitePlatformStore,
  requireE2EAuth: (req: E2ERequest, res: Response, next: NextFunction) => any
): void {
  const engine = new RbacPermissionEngine(store);
  const switchRateLimit = createAuthRateLimiter({
    scope: 'demo96-switch',
    maxPerIp: 240,
    maxPerIpAndAccount: 60,
    maxPerAccount: 120,
    windowMs: 15 * 60 * 1000,
    maxEntries: 10_000,
  });

  // 1. Matrix metadata endpoint (6 countries x 16 roles = 96 identities)
  router.get('/demo-personas/matrix', (_req: Request, res: Response) => {
    if (!isDemo96OrchestrationEnabled()) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'DEMO_LOGIN_DISABLED',
          message: 'Demonstration persona orchestration is disabled in this environment.',
        },
      });
    }

    ensureDemo96Seeded(store);

    const activeRows = store.db
      .prepare(
        `SELECT u.id, m.role_code, m.tenant_id
         FROM e2e_users u
         JOIN e2e_memberships m ON m.user_id = u.id
         WHERE u.id LIKE 'demo-%' AND u.is_active = 1 AND m.is_active = 1`
      )
      .all() as Array<{ id: string; role_code: string; tenant_id: string }>;
    const activeSet = new Set(activeRows.map((r) => `${r.id}:${r.role_code}:${r.tenant_id}`));

    const personas = DEMO_96_PERSONA_MATRIX.filter((p) =>
      activeSet.has(`${p.id}:${p.roleCode}:${p.tenantId}`)
    ).map(sanitizePersonaCard);

    return res.json({
      success: true,
      data: {
        demoMode: true,
        classification: 'SYNTHETIC_DEMO_ONLY',
        totalExpected: 96,
        totalActive: personas.length,
        countries: RBAC_COUNTRIES.map((c) => ({
          code: c.code,
          nameEn: c.nameEn,
          nameAr: c.nameAr,
          currency: c.currency,
          taxAuthority: c.taxAuthority,
          regulatoryStatus:
            c.code === 'AE' || c.code === 'SA'
              ? 'PENDING_FINAL_APPROVAL'
              : 'PENDING_LEGAL_SME_REVIEW',
        })),
        roles: CANONICAL_16_ROLES.map((r) => ({
          roleCode: r.roleCode,
          roleLabelEn: r.roleLabelEn,
          roleLabelAr: r.roleLabelAr,
          category: r.category,
          rbacBridgeRole: r.rbacBridgeRole,
          isReadOnly: r.isReadOnly,
        })),
        personas,
      },
    });
  });

  // 2. Activate / Switch to any of the 96 synthetic demonstration identities
  router.post('/demo-personas/activate', switchRateLimit, (req: E2ERequest, res: Response) => {
    if (!isDemo96OrchestrationEnabled()) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'DEMO_LOGIN_DISABLED',
          message: 'Demonstration persona orchestration is disabled in this environment.',
        },
      });
    }

    ensureDemo96Seeded(store);

    const personaId = typeof req.body?.personaId === 'string' ? req.body.personaId.trim() : '';
    const persona = DEMO_96_PERSONA_MATRIX.find((p) => p.id === personaId);
    if (!persona || !persona.email.endsWith('.demo')) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'DEMO_PERSONA_NOT_ALLOWED',
          message: 'Requested persona is not an approved synthetic 96-matrix demonstration identity.',
        },
      });
    }

    // Verify provisioned DB identity (never treat frontend card as proof of auth)
    const user = store.db
      .prepare(`SELECT * FROM e2e_users WHERE id = ? AND LOWER(email) = ? AND is_active = 1`)
      .get(persona.id, persona.email.toLowerCase()) as any;
    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'DEMO_PERSONA_UNAVAILABLE',
          message: 'Synthetic demonstration persona is not active in the database.',
        },
      });
    }

    const mem = store.db
      .prepare(`SELECT * FROM e2e_memberships WHERE user_id = ? AND tenant_id = ? AND role_code = ? AND is_active = 1 LIMIT 1`)
      .get(user.id, persona.tenantId, persona.roleCode) as any;
    if (!mem) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'DEMO_ROLE_MISMATCH',
          message: 'Demonstration persona membership does not match authoritative role.',
        },
      });
    }

    // Safe session replacement: revoke caller's prior session if Bearer token provided
    let previousUserId: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const prevToken = authHeader.slice(7).trim();
      if (prevToken) {
        const prevHash = sha256Hex(prevToken);
        const prevSession = store.db
          .prepare(`SELECT user_id FROM e2e_sessions WHERE token_hash = ? AND is_revoked = 0`)
          .get(prevHash) as { user_id: string } | undefined;
        if (prevSession) {
          previousUserId = prevSession.user_id;
          store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE token_hash = ?`).run(prevHash);
          store.db
            .prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE access_token_hash = ?`)
            .run(prevHash);
        }
      }
    }

    const role = mem.role_code as E2ERole;
    const sessionId = `ses-demo96-${crypto.randomUUID()}`;
    const accessToken = signDemoRs256Jwt({
      sub: user.id,
      email: user.email,
      tenantId: mem.tenant_id,
      role,
      isDemoSession: true,
      demoPersonaId: persona.id,
      demoCountryCode: persona.countryCode,
      jti: crypto.randomUUID(),
    });
    const tokenHash = sha256Hex(accessToken);
    const refreshToken = crypto.randomBytes(40).toString('base64url');
    const refreshHash = sha256Hex(refreshToken);
    const familyId = `fam-demo96-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
    const refreshExpiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    store.db
      .prepare(
        `INSERT INTO e2e_sessions (id, tenant_id, user_id, token_hash, role_code, is_revoked, issued_at, expires_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(sessionId, mem.tenant_id, user.id, tokenHash, role, now, expiresAt);

    store.db
      .prepare(
        `INSERT INTO e2e_refresh_tokens
          (id, tenant_id, user_id, family_id, token_hash, replaced_by_hash, access_token_hash, role_code, is_revoked, issued_at, expires_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?)`
      )
      .run(`rft-${crypto.randomUUID()}`, mem.tenant_id, user.id, familyId, refreshHash, tokenHash, role, now, refreshExpiresAt);

    const eff = engine.getEffectiveAccess({
      userId: user.id,
      tenantId: mem.tenant_id,
      legacyRole: role,
      countryCode: persona.countryCode,
    });
    const segregation = buildModuleSegregation(eff.enabledModules, eff.authorizedRoutes);

    store.appendAudit(
      mem.tenant_id,
      user.id,
      role,
      previousUserId ? 'DEMO_PERSONA_SWITCH' : 'DEMO_PERSONA_ACTIVATE',
      'DEMO_SESSION',
      sessionId,
      {
        fromPersonaId: previousUserId,
        toPersonaId: persona.id,
        countryCode: persona.countryCode,
        legalEntityId: persona.legalEntityId,
        tenantId: mem.tenant_id,
        roleCode: role,
        isDemoSession: true,
      }
    );

    setRefreshTokenCookie(req, res, refreshToken, 24 * 3600 * 1000);

    return res.json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresAt,
        sessionId,
        isDemoSession: true,
        classification: 'SYNTHETIC_DEMO_ONLY',
        persona: sanitizePersonaCard(persona),
        effectiveAccess: eff,
        moduleSegregation: segregation,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          tenantId: mem.tenant_id,
          role,
          mfaEnabled: false,
          permissions: ROLE_PERMISSIONS_MAP[role] || [],
        },
      },
    });
  });

  // 3. Active demonstration session context + module segregation summary
  router.get('/demo-personas/context', requireE2EAuth, (req: E2ERequest, res: Response) => {
    if (!isDemo96OrchestrationEnabled()) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'DEMO_LOGIN_DISABLED',
          message: 'Demonstration persona orchestration is disabled in this environment.',
        },
      });
    }

    const u = req.e2eUser!;
    const persona = DEMO_96_PERSONA_MATRIX.find((p) => p.id === u.id) || null;
    const rawCc = typeof req.query.countryCode === 'string' ? req.query.countryCode.toUpperCase() : persona?.countryCode || 'ALL';
    const countryCode = (ALL_GCC_COUNTRIES as string[]).includes(rawCc) ? rawCc : persona?.countryCode || 'ALL';

    const eff = engine.getEffectiveAccess({
      userId: u.id,
      tenantId: u.tenantId,
      legacyRole: u.role,
      countryCode,
    });
    const segregation = buildModuleSegregation(eff.enabledModules, eff.authorizedRoutes);

    return res.json({
      success: true,
      data: {
        isDemoSession: u.id.startsWith('demo-') || u.email.endsWith('.demo'),
        persona: persona ? sanitizePersonaCard(persona) : null,
        tenantId: u.tenantId,
        countryCode,
        roleCode: u.role,
        backendPermissions: ROLE_PERMISSIONS_MAP[u.role] || [],
        effectiveAccess: eff,
        moduleSegregation: segregation,
      },
    });
  });

  // 4. Decommission temporary 96-persona demo layer (reversible before final cleanup)
  router.post('/demo-personas/decommission', requireE2EAuth, (req: E2ERequest, res: Response) => {
    const u = req.e2eUser!;
    if (u.role !== 'SUPER_ADMIN' && u.role !== 'COMPANY_ADMIN') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only SUPER_ADMIN or COMPANY_ADMIN may execute demonstration decommissioning.',
        },
      });
    }

    const summary = decommissionDemo96Personas(store);
    store.appendAudit(u.tenantId, u.id, u.role, 'DEMO_96_DECOMMISSIONED', 'SYSTEM', 'demo-96-layer', summary);

    return res.json({
      success: true,
      data: {
        decommissioned: true,
        ...summary,
      },
    });
  });
}
