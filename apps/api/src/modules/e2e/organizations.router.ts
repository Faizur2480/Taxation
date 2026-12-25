import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import {
  SqlitePlatformStore,
  E2ERole,
  ROLE_PERMISSIONS_MAP,
  hashPasswordScrypt,
  validatePasswordPolicy,
  sha256Hex,
} from '../../persistence/SqlitePlatformStore';
import { createAuthRateLimiter } from '../../common/middleware/auth-rate-limit.middleware';
import { setRefreshTokenCookie } from '../../common/auth/refresh-cookie';

export interface OrgAuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: E2ERole;
  permissions: string[];
  tokenHash: string;
}

export interface OrgRequest extends Request {
  e2eUser?: OrgAuthUser;
}

const VALID_OPERATING_MODELS = new Set(['CONSULTANCY', 'SELF_SERVICE_CORPORATE']);
const VALID_GCC_COUNTRIES = new Set(['AE', 'SA', 'QA', 'BH', 'OM', 'KW']);
const VALID_CURRENCIES = new Set(['AED', 'SAR', 'QAR', 'BHD', 'OMR', 'KWD', 'USD', 'EUR', 'GBP']);
const VALID_ENTITY_TYPES = new Set([
  'HOLDING',
  'SUBSIDIARY',
  'BRANCH_OFFICE',
  'FREE_ZONE',
  'JOINT_VENTURE',
  'SOLE_PROPRIETORSHIP',
]);
const VALID_INVITE_ROLES = new Set<E2ERole>([
  'COMPANY_ADMIN',
  'CFO',
  'TAX_DIRECTOR',
  'TAX_MANAGER',
  'FINANCE_MANAGER',
  'ACCOUNTANT',
  'TAX_CONSULTANT',
  'AUDITOR',
  'EMPLOYEE',
]);
const VALID_SCOPE_TYPES = new Set(['ALL_TENANT', 'ALL_JURISDICTION', 'COMPANY', 'LEGAL_ENTITY']);
const VALID_SUBSCRIPTION_TIERS = new Set(['STARTER', 'GROWTH', 'ENTERPRISE', 'HOLDING_GROUP']);

function handleError(res: Response, err: any) {
  const statusCode = Number(err?.statusCode || 500);
  const code = err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message =
    statusCode >= 500 && !err?.code
      ? 'Unexpected server error'
      : String(err?.message || 'Request failed');
  res.status(statusCode).json({ success: false, error: { code, message, statusCode } });
}

function wouldCreateCycle(
  store: SqlitePlatformStore,
  table: 'e2e_companies' | 'e2e_legal_entities',
  parentCol: 'parent_company_id' | 'parent_entity_id',
  tenantId: string,
  nodeId: string,
  candidateParentId: string
): boolean {
  if (nodeId === candidateParentId) return true;
  let current: string | null = candidateParentId;
  const visited = new Set<string>([nodeId]);
  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    const row = store.db
      .prepare(`SELECT ${parentCol} AS pid FROM ${table} WHERE id = ? AND tenant_id = ?`)
      .get(current, tenantId) as { pid: string | null } | undefined;
    current = row?.pid || null;
  }
  return false;
}

export function listTenantMembershipsForUser(store: SqlitePlatformStore, userId: string) {
  return store.db
    .prepare(
      `SELECT t.id, t.tenant_code, t.tenant_name, t.tenant_type, t.operating_model,
              t.primary_country, t.default_currency, t.timezone, t.default_locale,
              t.data_residency_region, t.subscription_tier, t.status, t.suspended_at,
              m.role_code, m.is_active AS membership_active, m.created_at AS joined_at,
              (SELECT COUNT(*) FROM e2e_legal_entities e WHERE e.tenant_id = t.id AND e.status = 'ACTIVE') AS active_entity_count
       FROM e2e_memberships m
       JOIN e2e_tenants t ON t.id = m.tenant_id
       WHERE m.user_id = ? AND m.is_active = 1
       ORDER BY m.created_at ASC`
    )
    .all(userId) as Array<any>;
}

/**
 * Registers public self-service organization registration endpoint BEFORE requireE2EAuth.
 * Always creates a brand-new isolated tenant workspace and assigns COMPANY_ADMIN strictly inside that tenant.
 */
export function registerPublicOrganizationRoutes(
  router: Router,
  store: SqlitePlatformStore
): void {
  const registerRateLimit = createAuthRateLimiter({
    scope: 'org-register',
    maxPerIp: 15,
    windowMs: 15 * 60 * 1000,
    maxEntries: 5_000,
  });

  router.post('/organizations/register', registerRateLimit, (req: Request, res: Response) => {
    try {
      const tenantCode = String(req.body?.tenantCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const tenantName = String(req.body?.tenantName || '').trim();
      const operatingModel = String(req.body?.operatingModel || 'SELF_SERVICE_CORPORATE').toUpperCase();
      const primaryCountry = String(req.body?.primaryCountry || 'AE').toUpperCase();
      const defaultCurrencyMap: Record<string, string> = {
        AE: 'AED',
        SA: 'SAR',
        QA: 'QAR',
        BH: 'BHD',
        OM: 'OMR',
        KW: 'KWD',
      };
      const defaultCurrency = String(
        req.body?.defaultCurrency || defaultCurrencyMap[primaryCountry] || 'AED'
      ).toUpperCase();
      const timezone = String(req.body?.timezone || 'Asia/Dubai').trim();
      const dataResidencyRegion = String(req.body?.dataResidencyRegion || 'me-central-1').trim();
      const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
      const adminName = String(req.body?.adminName || '').trim();
      const adminPassword = String(req.body?.adminPassword || '');

      if (!tenantCode || tenantCode.length < 3 || tenantCode.length > 40) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'tenantCode (3-40 alphanumeric/dash characters) is required.',
        };
      }
      if (!tenantName || tenantName.length < 2) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'tenantName is required.' };
      }
      if (!VALID_OPERATING_MODELS.has(operatingModel)) {
        throw {
          statusCode: 400,
          code: 'INVALID_OPERATING_MODEL',
          message: 'operatingModel must be CONSULTANCY or SELF_SERVICE_CORPORATE.',
        };
      }
      if (!VALID_GCC_COUNTRIES.has(primaryCountry)) {
        throw {
          statusCode: 400,
          code: 'INVALID_COUNTRY',
          message: 'primaryCountry must be one of AE, SA, QA, BH, OM, KW.',
        };
      }
      if (!VALID_CURRENCIES.has(defaultCurrency)) {
        throw {
          statusCode: 400,
          code: 'INVALID_CURRENCY',
          message: 'Unsupported defaultCurrency.',
        };
      }
      if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'A valid adminEmail is required.',
        };
      }
      if (!adminName || adminName.length < 2) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'adminName is required.' };
      }
      const passwordPolicy = validatePasswordPolicy(adminPassword);
      if (!passwordPolicy.valid) {
        throw {
          statusCode: 400,
          code: 'WEAK_PASSWORD',
          message: passwordPolicy.errors.join(' '),
        };
      }

      const dupTenant = store.db
        .prepare(`SELECT id FROM e2e_tenants WHERE tenant_code = ?`)
        .get(tenantCode);
      if (dupTenant) {
        throw {
          statusCode: 409,
          code: 'TENANT_CODE_EXISTS',
          message: `Organization code '${tenantCode}' is already registered.`,
        };
      }
      const dupUser = store.db
        .prepare(`SELECT id FROM e2e_users WHERE LOWER(email) = ?`)
        .get(adminEmail);
      if (dupUser) {
        throw {
          statusCode: 409,
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'An account with this email already exists. Sign in and create or join an organization.',
        };
      }

      const tenantId = `tnt-${crypto.randomUUID()}`;
      const userId = `usr-${crypto.randomUUID()}`;
      const companyId = `cmp-${crypto.randomUUID()}`;
      const tenantType = operatingModel === 'CONSULTANCY' ? 'TAX_CONSULTANCY' : 'ENTERPRISE_CLIENT';
      const now = new Date().toISOString();
      const pwHash = hashPasswordScrypt(adminPassword);

      store.runInTransaction(() => {
        store.db
          .prepare(
            `INSERT INTO e2e_tenants (
               id, tenant_code, tenant_name, tenant_type, operating_model, primary_country,
               default_currency, timezone, default_locale, data_residency_region,
               retention_years, subscription_tier, contact_email, status, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'en', ?, 10, 'ENTERPRISE', ?, 'ACTIVE', ?, ?)`
          )
          .run(
            tenantId,
            tenantCode,
            tenantName,
            tenantType,
            operatingModel,
            primaryCountry,
            defaultCurrency,
            timezone,
            dataResidencyRegion,
            adminEmail,
            now,
            now
          );

        store.db
          .prepare(
            `INSERT INTO e2e_users (id, email, full_name, password_hash, mfa_enabled, is_active, created_at)
             VALUES (?, ?, ?, ?, 0, 1, ?)`
          )
          .run(userId, adminEmail, adminName, pwHash, now);

        store.db
          .prepare(
            `INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at)
             VALUES (?, ?, ?, 'COMPANY_ADMIN', 1, ?)`
          )
          .run(`mem-${crypto.randomUUID()}`, tenantId, userId, now);

        store.db
          .prepare(
            `INSERT INTO e2e_role_assignments (
               id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, status, starts_at, created_at
             ) VALUES (?, ?, ?, 'COMPANY_ADMIN', 'ALL', 'ALL_TENANT', 'ACTIVE', ?, ?)`
          )
          .run(`asg-${crypto.randomUUID()}`, tenantId, userId, now, now);

        store.db
          .prepare(
            `INSERT INTO e2e_companies (id, tenant_id, company_code, name_en, base_currency, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
          )
          .run(companyId, tenantId, `${tenantCode}-GRP`, `${tenantName} Group`, defaultCurrency, now, now);

        store.appendAudit(tenantId, userId, 'COMPANY_ADMIN', 'ORGANIZATION_REGISTERED', 'TENANT', tenantId, {
          tenantCode,
          tenantName,
          operatingModel,
          primaryCountry,
          defaultCurrency,
        });
      });

      res.status(201).json({
        success: true,
        data: {
          tenant: {
            id: tenantId,
            tenantCode,
            tenantName,
            tenantType,
            operatingModel,
            primaryCountry,
            defaultCurrency,
            timezone,
            dataResidencyRegion,
            status: 'ACTIVE',
          },
          adminUser: {
            id: userId,
            email: adminEmail,
            fullName: adminName,
            role: 'COMPANY_ADMIN',
          },
          defaultCompanyId: companyId,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });
}

/**
 * Registers authenticated Multi-Tenancy & Organization Management routes.
 */
export function registerOrganizationRoutes(
  router: Router,
  store: SqlitePlatformStore,
  requirePerm: (perm: string) => any,
  signRs256Jwt: (payload: Record<string, any>, expiresInSec?: number) => string
): void {
  // List all organizations where the authenticated user holds active membership
  router.get('/organizations/mine', (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const rows = listTenantMembershipsForUser(store, u.id);
      res.json({
        success: true,
        data: {
          activeTenantId: u.tenantId,
          organizations: rows.map((r) => ({
            id: r.id,
            tenantCode: r.tenant_code,
            tenantName: r.tenant_name,
            tenantType: r.tenant_type,
            operatingModel: r.operating_model,
            primaryCountry: r.primary_country,
            defaultCurrency: r.default_currency,
            timezone: r.timezone,
            defaultLocale: r.default_locale,
            dataResidencyRegion: r.data_residency_region,
            subscriptionTier: r.subscription_tier,
            status: r.status,
            suspendedAt: r.suspended_at,
            roleCode: r.role_code,
            activeEntityCount: Number(r.active_entity_count || 0),
            isCurrent: r.id === u.tenantId,
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Switch active organization (issues a NEW RS256 session token bound to the target tenant & role)
  router.post('/organizations/switch', (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const targetTenantId = String(req.body?.tenantId || '').trim();
      if (!targetTenantId) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'tenantId is required.' };
      }

      const targetTenant = store.db
        .prepare(`SELECT * FROM e2e_tenants WHERE id = ?`)
        .get(targetTenantId) as any;
      if (!targetTenant) {
        throw { statusCode: 404, code: 'TENANT_NOT_FOUND', message: 'Organization not found.' };
      }

      const membership = store.db
        .prepare(
          `SELECT * FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`
        )
        .get(targetTenantId, u.id) as any;
      if (!membership) {
        store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_SWITCH_DENIED', 'TENANT', targetTenantId, {});
        throw {
          statusCode: 403,
          code: 'MEMBERSHIP_REQUIRED',
          message: 'You do not have an active membership in the requested organization.',
        };
      }

      const role = membership.role_code as E2ERole;
      if (targetTenant.status === 'SUSPENDED' && role !== 'SUPER_ADMIN') {
        throw {
          statusCode: 403,
          code: 'TENANT_SUSPENDED',
          message: 'This organization is currently suspended.',
        };
      }

      const accessToken = signRs256Jwt({
        sub: u.id,
        email: u.email,
        tenantId: targetTenantId,
        role,
        jti: crypto.randomUUID(),
      });
      const tokenHash = sha256Hex(accessToken);
      const refreshToken = crypto.randomBytes(40).toString('base64url');
      const refreshHash = sha256Hex(refreshToken);
      const familyId = `fam-sw-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
      const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      store.runInTransaction(() => {
        store.db
          .prepare(
            `INSERT INTO e2e_sessions (id, tenant_id, user_id, token_hash, role_code, is_revoked, issued_at, expires_at)
             VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
          )
          .run(`ses-${crypto.randomUUID()}`, targetTenantId, u.id, tokenHash, role, now, expiresAt);
        store.db
          .prepare(
            `INSERT INTO e2e_refresh_tokens (id, tenant_id, user_id, family_id, token_hash, replaced_by_hash, access_token_hash, role_code, is_revoked, issued_at, expires_at)
             VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?)`
          )
          .run(
            `rft-${crypto.randomUUID()}`,
            targetTenantId,
            u.id,
            familyId,
            refreshHash,
            tokenHash,
            role,
            now,
            refreshExpiresAt
          );
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'ORGANIZATION_SWITCHED_OUT', 'TENANT', targetTenantId, {});
      store.appendAudit(targetTenantId, u.id, role, 'ORGANIZATION_SWITCHED_IN', 'TENANT', u.tenantId, {});

      setRefreshTokenCookie(req, res, refreshToken, 7 * 24 * 3600 * 1000);
      res.json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          tokenType: 'Bearer',
          expiresAt,
          user: {
            id: u.id,
            email: u.email,
            fullName: u.fullName,
            tenantId: targetTenantId,
            role,
            permissions: ROLE_PERMISSIONS_MAP[role] || [],
          },
          tenant: {
            id: targetTenant.id,
            tenantCode: targetTenant.tenant_code,
            tenantName: targetTenant.tenant_name,
            operatingModel: targetTenant.operating_model,
            primaryCountry: targetTenant.primary_country,
            defaultCurrency: targetTenant.default_currency,
            status: targetTenant.status,
          },
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Create a new additional organization while signed in (creator becomes COMPANY_ADMIN inside the new tenant)
  router.post('/organizations', (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const tenantCode = String(req.body?.tenantCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const tenantName = String(req.body?.tenantName || '').trim();
      const operatingModel = String(req.body?.operatingModel || 'SELF_SERVICE_CORPORATE').toUpperCase();
      const primaryCountry = String(req.body?.primaryCountry || 'AE').toUpperCase();
      const defaultCurrencyMap: Record<string, string> = {
        AE: 'AED',
        SA: 'SAR',
        QA: 'QAR',
        BH: 'BHD',
        OM: 'OMR',
        KW: 'KWD',
      };
      const defaultCurrency = String(
        req.body?.defaultCurrency || defaultCurrencyMap[primaryCountry] || 'AED'
      ).toUpperCase();
      const timezone = String(req.body?.timezone || 'Asia/Dubai').trim();
      const dataResidencyRegion = String(req.body?.dataResidencyRegion || 'me-central-1').trim();

      if (!tenantCode || tenantCode.length < 3 || !tenantName) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'tenantCode (>=3 chars) and tenantName are required.',
        };
      }
      if (!VALID_OPERATING_MODELS.has(operatingModel)) {
        throw {
          statusCode: 400,
          code: 'INVALID_OPERATING_MODEL',
          message: 'operatingModel must be CONSULTANCY or SELF_SERVICE_CORPORATE.',
        };
      }
      if (!VALID_GCC_COUNTRIES.has(primaryCountry)) {
        throw {
          statusCode: 400,
          code: 'INVALID_COUNTRY',
          message: 'primaryCountry must be one of AE, SA, QA, BH, OM, KW.',
        };
      }
      if (!VALID_CURRENCIES.has(defaultCurrency)) {
        throw { statusCode: 400, code: 'INVALID_CURRENCY', message: 'Unsupported defaultCurrency.' };
      }

      const dup = store.db.prepare(`SELECT id FROM e2e_tenants WHERE tenant_code = ?`).get(tenantCode);
      if (dup) {
        throw {
          statusCode: 409,
          code: 'TENANT_CODE_EXISTS',
          message: `Organization code '${tenantCode}' already exists.`,
        };
      }

      const tenantId = `tnt-${crypto.randomUUID()}`;
      const companyId = `cmp-${crypto.randomUUID()}`;
      const tenantType = operatingModel === 'CONSULTANCY' ? 'TAX_CONSULTANCY' : 'ENTERPRISE_CLIENT';
      const now = new Date().toISOString();

      store.runInTransaction(() => {
        store.db
          .prepare(
            `INSERT INTO e2e_tenants (
               id, tenant_code, tenant_name, tenant_type, operating_model, primary_country,
               default_currency, timezone, default_locale, data_residency_region,
               retention_years, subscription_tier, contact_email, status, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'en', ?, 10, 'ENTERPRISE', ?, 'ACTIVE', ?, ?)`
          )
          .run(
            tenantId,
            tenantCode,
            tenantName,
            tenantType,
            operatingModel,
            primaryCountry,
            defaultCurrency,
            timezone,
            dataResidencyRegion,
            u.email,
            now,
            now
          );

        store.db
          .prepare(
            `INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at)
             VALUES (?, ?, ?, 'COMPANY_ADMIN', 1, ?)`
          )
          .run(`mem-${crypto.randomUUID()}`, tenantId, u.id, now);

        store.db
          .prepare(
            `INSERT INTO e2e_role_assignments (
               id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, status, starts_at, created_at
             ) VALUES (?, ?, ?, 'COMPANY_ADMIN', 'ALL', 'ALL_TENANT', 'ACTIVE', ?, ?)`
          )
          .run(`asg-${crypto.randomUUID()}`, tenantId, u.id, now, now);

        store.db
          .prepare(
            `INSERT INTO e2e_companies (id, tenant_id, company_code, name_en, base_currency, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
          )
          .run(companyId, tenantId, `${tenantCode}-GRP`, `${tenantName} Group`, defaultCurrency, now, now);

        store.appendAudit(tenantId, u.id, 'COMPANY_ADMIN', 'ORGANIZATION_CREATED', 'TENANT', tenantId, {
          tenantCode,
          tenantName,
          operatingModel,
        });
      });

      res.status(201).json({
        success: true,
        data: {
          id: tenantId,
          tenantCode,
          tenantName,
          tenantType,
          operatingModel,
          primaryCountry,
          defaultCurrency,
          timezone,
          dataResidencyRegion,
          status: 'ACTIVE',
          defaultCompanyId: companyId,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Current tenant profile & structural summary
  router.get('/organizations/current', requirePerm('company.read'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const tenant = store.db.prepare(`SELECT * FROM e2e_tenants WHERE id = ?`).get(u.tenantId) as any;
      if (!tenant) throw { statusCode: 404, code: 'TENANT_NOT_FOUND', message: 'Active organization not found.' };
      const counts = {
        companies: (store.db.prepare(`SELECT COUNT(*) AS c FROM e2e_companies WHERE tenant_id = ? AND status = 'ACTIVE'`).get(u.tenantId) as any).c,
        entities: (store.db.prepare(`SELECT COUNT(*) AS c FROM e2e_legal_entities WHERE tenant_id = ? AND status = 'ACTIVE'`).get(u.tenantId) as any).c,
        branches: (store.db.prepare(`SELECT COUNT(*) AS c FROM e2e_branches WHERE tenant_id = ? AND status = 'ACTIVE'`).get(u.tenantId) as any).c,
        departments: (store.db.prepare(`SELECT COUNT(*) AS c FROM e2e_departments WHERE tenant_id = ? AND status = 'ACTIVE'`).get(u.tenantId) as any).c,
        members: (store.db.prepare(`SELECT COUNT(*) AS c FROM e2e_memberships WHERE tenant_id = ? AND is_active = 1`).get(u.tenantId) as any).c,
        pendingInvitations: (store.db.prepare(`SELECT COUNT(*) AS c FROM e2e_organization_invitations WHERE tenant_id = ? AND status = 'PENDING'`).get(u.tenantId) as any).c,
      };
      res.json({
        success: true,
        data: {
          id: tenant.id,
          tenantCode: tenant.tenant_code,
          tenantName: tenant.tenant_name,
          tenantType: tenant.tenant_type,
          operatingModel: tenant.operating_model,
          primaryCountry: tenant.primary_country,
          defaultCurrency: tenant.default_currency,
          timezone: tenant.timezone,
          defaultLocale: tenant.default_locale,
          dataResidencyRegion: tenant.data_residency_region,
          retentionYears: tenant.retention_years,
          subscriptionTier: tenant.subscription_tier,
          contactEmail: tenant.contact_email,
          website: tenant.website,
          status: tenant.status,
          suspendedAt: tenant.suspended_at,
          suspensionReason: tenant.suspension_reason,
          createdAt: tenant.created_at,
          updatedAt: tenant.updated_at,
          counts,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Update active organization profile & settings
  router.patch('/organizations/current', requirePerm('company.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (!['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(u.role)) {
        throw {
          statusCode: 403,
          code: 'ADMIN_ROLE_REQUIRED',
          message: 'Only SUPER_ADMIN or COMPANY_ADMIN may update organization settings.',
        };
      }
      const existing = store.db.prepare(`SELECT * FROM e2e_tenants WHERE id = ?`).get(u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'TENANT_NOT_FOUND', message: 'Organization not found.' };

      const tenantName = req.body?.tenantName !== undefined ? String(req.body.tenantName).trim() : existing.tenant_name;
      const operatingModel = req.body?.operatingModel !== undefined ? String(req.body.operatingModel).toUpperCase() : existing.operating_model;
      const primaryCountry = req.body?.primaryCountry !== undefined ? String(req.body.primaryCountry).toUpperCase() : existing.primary_country;
      const defaultCurrency = req.body?.defaultCurrency !== undefined ? String(req.body.defaultCurrency).toUpperCase() : existing.default_currency;
      const timezone = req.body?.timezone !== undefined ? String(req.body.timezone).trim() : existing.timezone;
      const defaultLocale = req.body?.defaultLocale !== undefined ? String(req.body.defaultLocale).toLowerCase() : existing.default_locale;
      const rawRetention = req.body?.retentionYears !== undefined ? Number(req.body.retentionYears) : existing.retention_years;
      if (req.body?.retentionYears !== undefined && (!Number.isFinite(rawRetention) || !Number.isInteger(rawRetention) || rawRetention < 5 || rawRetention > 25)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'retentionYears must be an integer between 5 and 25.' };
      }
      const retentionYears = Math.max(5, Math.min(25, rawRetention));
      const contactEmail = req.body?.contactEmail !== undefined ? String(req.body.contactEmail).trim().toLowerCase() || null : existing.contact_email;
      const website = req.body?.website !== undefined ? String(req.body.website).trim() || null : existing.website;
      const subscriptionTier = req.body?.subscriptionTier !== undefined && u.role === 'SUPER_ADMIN'
        ? String(req.body.subscriptionTier).toUpperCase()
        : existing.subscription_tier;

      if (!tenantName || tenantName.length < 2) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'tenantName must be at least 2 characters.' };
      }
      if (!VALID_OPERATING_MODELS.has(operatingModel)) {
        throw { statusCode: 400, code: 'INVALID_OPERATING_MODEL', message: 'operatingModel must be CONSULTANCY or SELF_SERVICE_CORPORATE.' };
      }
      if (!VALID_GCC_COUNTRIES.has(primaryCountry)) {
        throw { statusCode: 400, code: 'INVALID_COUNTRY', message: 'Invalid primaryCountry.' };
      }
      if (!VALID_CURRENCIES.has(defaultCurrency)) {
        throw { statusCode: 400, code: 'INVALID_CURRENCY', message: 'Invalid defaultCurrency.' };
      }
      if (!['en', 'ar'].includes(defaultLocale)) {
        throw { statusCode: 400, code: 'INVALID_LOCALE', message: 'defaultLocale must be en or ar.' };
      }
      if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'contactEmail must be a valid email address.' };
      }
      if (website && !/^https?:\/\//i.test(website)) {
        throw { statusCode: 400, code: 'INVALID_WEBSITE', message: 'website must start with http:// or https://.' };
      }
      if (!VALID_SUBSCRIPTION_TIERS.has(subscriptionTier)) {
        throw { statusCode: 400, code: 'INVALID_TIER', message: 'Invalid subscriptionTier.' };
      }

      const tenantType = operatingModel === 'CONSULTANCY' ? 'TAX_CONSULTANCY' : 'ENTERPRISE_CLIENT';
      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_tenants
           SET tenant_name = ?, tenant_type = ?, operating_model = ?, primary_country = ?,
               default_currency = ?, timezone = ?, default_locale = ?, retention_years = ?,
               contact_email = ?, website = ?, subscription_tier = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          tenantName,
          tenantType,
          operatingModel,
          primaryCountry,
          defaultCurrency,
          timezone,
          defaultLocale,
          retentionYears,
          contactEmail,
          website,
          subscriptionTier,
          now,
          u.tenantId
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'ORGANIZATION_SETTINGS_UPDATED', 'TENANT', u.tenantId, {
        tenantName,
        operatingModel,
        primaryCountry,
        defaultCurrency,
        timezone,
        defaultLocale,
        retentionYears,
      });

      res.json({
        success: true,
        data: {
          id: u.tenantId,
          tenantCode: existing.tenant_code,
          tenantName,
          tenantType,
          operatingModel,
          primaryCountry,
          defaultCurrency,
          timezone,
          defaultLocale,
          retentionYears,
          contactEmail,
          website,
          subscriptionTier,
          updatedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Platform-level tenant directory (metadata only — SUPER_ADMIN strictly)
  router.get('/organizations/all', requirePerm('admin.tenant.manage'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (u.role !== 'SUPER_ADMIN') {
        throw {
          statusCode: 403,
          code: 'SUPER_ADMIN_REQUIRED',
          message: 'Platform-wide tenant directory requires SUPER_ADMIN role.',
        };
      }
      const rows = store.db
        .prepare(
          `SELECT t.id, t.tenant_code, t.tenant_name, t.tenant_type, t.operating_model,
                  t.primary_country, t.default_currency, t.data_residency_region,
                  t.subscription_tier, t.status, t.suspended_at, t.suspension_reason, t.created_at,
                  (SELECT COUNT(*) FROM e2e_legal_entities e WHERE e.tenant_id = t.id) AS entity_count,
                  (SELECT COUNT(*) FROM e2e_memberships m WHERE m.tenant_id = t.id AND m.is_active = 1) AS member_count
           FROM e2e_tenants t
           ORDER BY t.created_at ASC`
        )
        .all();
      res.json({ success: true, data: rows });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Platform suspend tenant (SUPER_ADMIN only — revokes active sessions immediately)
  router.post('/organizations/:tenantId/suspend', requirePerm('admin.tenant.manage'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (u.role !== 'SUPER_ADMIN') {
        throw { statusCode: 403, code: 'SUPER_ADMIN_REQUIRED', message: 'Only SUPER_ADMIN may suspend organizations.' };
      }
      const targetId = req.params.tenantId;
      if (targetId === u.tenantId) {
        throw { statusCode: 409, code: 'CANNOT_SUSPEND_ACTIVE_ADMIN_TENANT', message: 'Cannot suspend the organization of your active session.' };
      }
      const target = store.db.prepare(`SELECT * FROM e2e_tenants WHERE id = ?`).get(targetId) as any;
      if (!target) throw { statusCode: 404, code: 'TENANT_NOT_FOUND', message: 'Organization not found.' };
      const reason = String(req.body?.reason || '').trim();
      if (!reason) throw { statusCode: 400, code: 'REASON_REQUIRED', message: 'Suspension reason is required.' };
      const now = new Date().toISOString();
      store.runInTransaction(() => {
        store.db
          .prepare(`UPDATE e2e_tenants SET status = 'SUSPENDED', suspended_at = ?, suspension_reason = ?, updated_at = ? WHERE id = ?`)
          .run(now, reason, now, targetId);
        store.db.prepare(`UPDATE e2e_sessions SET is_revoked = 1 WHERE tenant_id = ?`).run(targetId);
        store.db.prepare(`UPDATE e2e_refresh_tokens SET is_revoked = 1 WHERE tenant_id = ?`).run(targetId);
      });
      store.appendAudit(u.tenantId, u.id, u.role, 'ORGANIZATION_SUSPENDED', 'TENANT', targetId, { reason });
      store.appendAudit(targetId, u.id, u.role, 'ORGANIZATION_SUSPENDED', 'TENANT', targetId, { reason });
      res.json({ success: true, data: { id: targetId, status: 'SUSPENDED', suspendedAt: now, reason } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Platform reactivate tenant (SUPER_ADMIN only)
  router.post('/organizations/:tenantId/reactivate', requirePerm('admin.tenant.manage'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (u.role !== 'SUPER_ADMIN') {
        throw { statusCode: 403, code: 'SUPER_ADMIN_REQUIRED', message: 'Only SUPER_ADMIN may reactivate organizations.' };
      }
      const targetId = req.params.tenantId;
      const target = store.db.prepare(`SELECT * FROM e2e_tenants WHERE id = ?`).get(targetId) as any;
      if (!target) throw { statusCode: 404, code: 'TENANT_NOT_FOUND', message: 'Organization not found.' };
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tenants SET status = 'ACTIVE', suspended_at = NULL, suspension_reason = NULL, updated_at = ? WHERE id = ?`)
        .run(now, targetId);
      store.appendAudit(u.tenantId, u.id, u.role, 'ORGANIZATION_REACTIVATED', 'TENANT', targetId, {});
      store.appendAudit(targetId, u.id, u.role, 'ORGANIZATION_REACTIVATED', 'TENANT', targetId, {});
      res.json({ success: true, data: { id: targetId, status: 'ACTIVE', reactivatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // CORPORATE GROUPS / COMPANIES (FULL CRUD + HIERARCHY)
  // =========================================================================
  router.get('/companies', requirePerm('company.read'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const rows = store.db
        .prepare(
          `SELECT c.*,
                  p.name_en AS parent_company_name,
                  (SELECT COUNT(*) FROM e2e_legal_entities e WHERE e.company_id = c.id AND e.tenant_id = c.tenant_id AND e.status = 'ACTIVE') AS entity_count
           FROM e2e_companies c
           LEFT JOIN e2e_companies p ON p.id = c.parent_company_id AND p.tenant_id = c.tenant_id
           WHERE c.tenant_id = ?
           ORDER BY c.created_at ASC`
        )
        .all(u.tenantId);
      res.json({ success: true, data: rows });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/companies/:id', requirePerm('company.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const existing = store.db
        .prepare(`SELECT * FROM e2e_companies WHERE id = ? AND tenant_id = ?`)
        .get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'COMPANY_NOT_FOUND', message: 'Company not found in active organization.' };

      const nameEn = req.body?.nameEn !== undefined ? String(req.body.nameEn).trim() : existing.name_en;
      const nameAr = req.body?.nameAr !== undefined ? String(req.body.nameAr).trim() || null : existing.name_ar;
      const baseCurrency = req.body?.baseCurrency !== undefined ? String(req.body.baseCurrency).toUpperCase() : existing.base_currency;
      const status = req.body?.status !== undefined ? String(req.body.status).toUpperCase() : existing.status;
      const parentCompanyId = req.body?.parentCompanyId !== undefined ? (req.body.parentCompanyId ? String(req.body.parentCompanyId).trim() : null) : existing.parent_company_id;

      if (!nameEn) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'nameEn cannot be empty.' };
      if (!VALID_CURRENCIES.has(baseCurrency)) throw { statusCode: 400, code: 'INVALID_CURRENCY', message: 'Unsupported baseCurrency.' };
      if (!['ACTIVE', 'ARCHIVED'].includes(status)) throw { statusCode: 400, code: 'INVALID_STATUS', message: 'Status must be ACTIVE or ARCHIVED.' };

      if (parentCompanyId) {
        const parent = store.db
          .prepare(`SELECT id FROM e2e_companies WHERE id = ? AND tenant_id = ?`)
          .get(parentCompanyId, u.tenantId);
        if (!parent) {
          store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_COMPANY_BLOCKED', 'COMPANY', parentCompanyId, {});
          throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Parent company does not belong to active organization.' };
        }
        if (wouldCreateCycle(store, 'e2e_companies', 'parent_company_id', u.tenantId, existing.id, parentCompanyId)) {
          throw { statusCode: 409, code: 'HIERARCHY_CYCLE', message: 'Circular parent-child company relationship is not allowed.' };
        }
      }

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_companies SET name_en = ?, name_ar = ?, base_currency = ?, parent_company_id = ?, status = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(nameEn, nameAr, baseCurrency, parentCompanyId, status, now, existing.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'COMPANY_UPDATED', 'COMPANY', existing.id, { nameEn, baseCurrency, parentCompanyId, status });
      res.json({ success: true, data: { id: existing.id, nameEn, nameAr, baseCurrency, parentCompanyId, status, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/companies/:id', requirePerm('company.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (!['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(u.role)) {
        throw {
          statusCode: 403,
          code: 'ADMIN_ROLE_REQUIRED',
          message: 'Only SUPER_ADMIN or COMPANY_ADMIN may archive companies.',
        };
      }
      const existing = store.db
        .prepare(`SELECT * FROM e2e_companies WHERE id = ? AND tenant_id = ?`)
        .get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'COMPANY_NOT_FOUND', message: 'Company not found in active organization.' };

      const activeEntities = (store.db
        .prepare(`SELECT COUNT(*) AS c FROM e2e_legal_entities WHERE tenant_id = ? AND company_id = ? AND status = 'ACTIVE'`)
        .get(u.tenantId, existing.id) as any).c;
      if (activeEntities > 0) {
        throw {
          statusCode: 409,
          code: 'COMPANY_HAS_ACTIVE_ENTITIES',
          message: `Cannot archive company with ${activeEntities} active legal entity record(s).`,
        };
      }
      const now = new Date().toISOString();
      store.db.prepare(`UPDATE e2e_companies SET status = 'ARCHIVED', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, existing.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'COMPANY_ARCHIVED', 'COMPANY', existing.id, { companyCode: existing.company_code });
      res.json({ success: true, data: { id: existing.id, status: 'ARCHIVED' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // LEGAL ENTITY DETAIL & HIERARCHY UPDATE
  // =========================================================================
  router.get('/entities/:id', requirePerm('entity.read'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, req.params.id);
      const branches = store.db
        .prepare(`SELECT * FROM e2e_branches WHERE tenant_id = ? AND legal_entity_id = ? ORDER BY created_at ASC`)
        .all(u.tenantId, entity.id);
      const departments = store.db
        .prepare(`SELECT * FROM e2e_departments WHERE tenant_id = ? AND legal_entity_id = ? ORDER BY created_at ASC`)
        .all(u.tenantId, entity.id);
      const children = store.db
        .prepare(`SELECT id, legal_name_en, country_code, entity_type, status FROM e2e_legal_entities WHERE tenant_id = ? AND parent_entity_id = ?`)
        .all(u.tenantId, entity.id);
      res.json({ success: true, data: { ...entity, branches, departments, subsidiaries: children } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/entities/:id', requirePerm('entity.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, req.params.id);

      const legalNameEn = req.body?.legalNameEn !== undefined ? String(req.body.legalNameEn).trim() : entity.legal_name_en;
      const legalNameAr = req.body?.legalNameAr !== undefined ? String(req.body.legalNameAr).trim() || null : entity.legal_name_ar;
      const taxNumber = req.body?.taxNumber !== undefined ? String(req.body.taxNumber).trim() || null : entity.tax_number;
      const entityType = req.body?.entityType !== undefined ? String(req.body.entityType).toUpperCase() : (entity.entity_type || 'SUBSIDIARY');
      const isFreeZone = req.body?.isFreeZone !== undefined ? (req.body.isFreeZone ? 1 : 0) : entity.is_free_zone;
      const isQfzp = req.body?.isQfzp !== undefined ? (req.body.isQfzp ? 1 : 0) : entity.is_qfzp;
      const status = req.body?.status !== undefined ? String(req.body.status).toUpperCase() : entity.status;
      const parentEntityId = req.body?.parentEntityId !== undefined ? (req.body.parentEntityId ? String(req.body.parentEntityId).trim() : null) : entity.parent_entity_id;

      if (!legalNameEn) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'legalNameEn cannot be empty.' };
      if (!VALID_ENTITY_TYPES.has(entityType)) throw { statusCode: 400, code: 'INVALID_ENTITY_TYPE', message: 'Invalid entityType.' };
      if (!['ACTIVE', 'INACTIVE', 'ARCHIVED'].includes(status)) throw { statusCode: 400, code: 'INVALID_STATUS', message: 'Invalid status.' };

      if (parentEntityId) {
        const parent = store.db
          .prepare(`SELECT id FROM e2e_legal_entities WHERE id = ? AND tenant_id = ?`)
          .get(parentEntityId, u.tenantId);
        if (!parent) {
          store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_ENTITY_BLOCKED', 'LEGAL_ENTITY', parentEntityId, {});
          throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Parent entity does not belong to active organization.' };
        }
        if (wouldCreateCycle(store, 'e2e_legal_entities', 'parent_entity_id', u.tenantId, entity.id, parentEntityId)) {
          throw { statusCode: 409, code: 'HIERARCHY_CYCLE', message: 'Circular parent-subsidiary relationship is not allowed.' };
        }
      }

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_legal_entities
           SET legal_name_en = ?, legal_name_ar = ?, tax_number = ?, entity_type = ?,
               parent_entity_id = ?, is_free_zone = ?, is_qfzp = ?, status = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(legalNameEn, legalNameAr, taxNumber, entityType, parentEntityId, isFreeZone, isQfzp, status, now, entity.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'LEGAL_ENTITY_UPDATED', 'LEGAL_ENTITY', entity.id, {
        legalNameEn,
        entityType,
        parentEntityId,
        status,
      });

      res.json({
        success: true,
        data: {
          id: entity.id,
          legalNameEn,
          legalNameAr,
          taxNumber,
          entityType,
          parentEntityId,
          isFreeZone: Boolean(isFreeZone),
          isQfzp: Boolean(isQfzp),
          status,
          updatedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // BRANCHES (FULL CRUD)
  // =========================================================================
  router.get('/branches', requirePerm('entity.read'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const entityFilter = req.query.legalEntityId ? String(req.query.legalEntityId).trim() : null;
      const rows = store.db
        .prepare(
          `SELECT b.*, e.legal_name_en AS legal_entity_name,
                  (SELECT COUNT(*) FROM e2e_departments d WHERE d.branch_id = b.id AND d.tenant_id = b.tenant_id AND d.status = 'ACTIVE') AS department_count
           FROM e2e_branches b
           JOIN e2e_legal_entities e ON e.id = b.legal_entity_id
           WHERE b.tenant_id = ? AND (? IS NULL OR b.legal_entity_id = ?)
           ORDER BY b.created_at ASC`
        )
        .all(u.tenantId, entityFilter, entityFilter) as any[];
      const visible = rows.filter((b) => {
        try {
          store.assertEntityAccess(u.tenantId, u.id, b.legal_entity_id);
          return true;
        } catch {
          return false;
        }
      });
      res.json({ success: true, data: visible });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/branches', requirePerm('entity.create'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const legalEntityId = String(req.body?.legalEntityId || '').trim();
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      const branchCode = String(req.body?.branchCode || '').trim().toUpperCase();
      const nameEn = String(req.body?.nameEn || '').trim();
      const nameAr = req.body?.nameAr ? String(req.body.nameAr).trim() : null;
      const countryCode = String(req.body?.countryCode || entity.country_code).toUpperCase();
      const city = req.body?.city ? String(req.body.city).trim() : null;
      const address = req.body?.address ? String(req.body.address).trim() : null;
      const licenseNumber = req.body?.licenseNumber ? String(req.body.licenseNumber).trim() : null;

      if (!branchCode || !nameEn) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'legalEntityId, branchCode, and nameEn are required.' };
      }
      if (!VALID_GCC_COUNTRIES.has(countryCode)) {
        throw { statusCode: 400, code: 'INVALID_COUNTRY', message: 'Invalid countryCode.' };
      }
      const dup = store.db
        .prepare(`SELECT id FROM e2e_branches WHERE tenant_id = ? AND branch_code = ?`)
        .get(u.tenantId, branchCode);
      if (dup) throw { statusCode: 409, code: 'BRANCH_CODE_EXISTS', message: `Branch code '${branchCode}' already exists.` };

      const id = `br-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_branches (id, tenant_id, legal_entity_id, branch_code, name_en, name_ar, country_code, city, address, license_number, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
        )
        .run(id, u.tenantId, legalEntityId, branchCode, nameEn, nameAr, countryCode, city, address, licenseNumber, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'BRANCH_CREATED', 'BRANCH', id, { legalEntityId, branchCode, nameEn, countryCode });
      res.status(201).json({
        success: true,
        data: { id, legalEntityId, branchCode, nameEn, nameAr, countryCode, city, address, licenseNumber, status: 'ACTIVE', createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/branches/:id', requirePerm('entity.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const existing = store.db
        .prepare(`SELECT * FROM e2e_branches WHERE id = ? AND tenant_id = ?`)
        .get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'BRANCH_NOT_FOUND', message: 'Branch not found in active organization.' };
      store.assertEntityAccess(u.tenantId, u.id, existing.legal_entity_id);

      const nameEn = req.body?.nameEn !== undefined ? String(req.body.nameEn).trim() : existing.name_en;
      const nameAr = req.body?.nameAr !== undefined ? String(req.body.nameAr).trim() || null : existing.name_ar;
      const city = req.body?.city !== undefined ? String(req.body.city).trim() || null : existing.city;
      const address = req.body?.address !== undefined ? String(req.body.address).trim() || null : existing.address;
      const licenseNumber = req.body?.licenseNumber !== undefined ? String(req.body.licenseNumber).trim() || null : existing.license_number;
      const status = req.body?.status !== undefined ? String(req.body.status).toUpperCase() : existing.status;

      if (!nameEn) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'nameEn cannot be empty.' };
      if (!['ACTIVE', 'INACTIVE'].includes(status)) throw { statusCode: 400, code: 'INVALID_STATUS', message: 'Status must be ACTIVE or INACTIVE.' };

      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_branches SET name_en = ?, name_ar = ?, city = ?, address = ?, license_number = ?, status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(nameEn, nameAr, city, address, licenseNumber, status, now, existing.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'BRANCH_UPDATED', 'BRANCH', existing.id, { nameEn, city, status });
      res.json({ success: true, data: { id: existing.id, nameEn, nameAr, city, address, licenseNumber, status, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/branches/:id', requirePerm('entity.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const existing = store.db
        .prepare(`SELECT * FROM e2e_branches WHERE id = ? AND tenant_id = ?`)
        .get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'BRANCH_NOT_FOUND', message: 'Branch not found in active organization.' };
      store.assertEntityAccess(u.tenantId, u.id, existing.legal_entity_id);
      const activeDepts = (store.db
        .prepare(`SELECT COUNT(*) AS c FROM e2e_departments WHERE tenant_id = ? AND branch_id = ? AND status = 'ACTIVE'`)
        .get(u.tenantId, existing.id) as any).c;
      if (activeDepts > 0) {
        throw { statusCode: 409, code: 'BRANCH_HAS_ACTIVE_DEPARTMENTS', message: `Cannot deactivate branch with ${activeDepts} active department(s).` };
      }
      const now = new Date().toISOString();
      store.db.prepare(`UPDATE e2e_branches SET status = 'INACTIVE', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, existing.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'BRANCH_DEACTIVATED', 'BRANCH', existing.id, { branchCode: existing.branch_code });
      res.json({ success: true, data: { id: existing.id, status: 'INACTIVE' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // DEPARTMENTS (FULL CRUD)
  // =========================================================================
  router.get('/departments', requirePerm('entity.read'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const entityFilter = req.query.legalEntityId ? String(req.query.legalEntityId).trim() : null;
      const branchFilter = req.query.branchId ? String(req.query.branchId).trim() : null;
      const rows = store.db
        .prepare(
          `SELECT d.*,
                  e.legal_name_en AS legal_entity_name,
                  b.name_en AS branch_name,
                  usr.full_name AS head_user_name
           FROM e2e_departments d
           LEFT JOIN e2e_legal_entities e ON e.id = d.legal_entity_id AND e.tenant_id = d.tenant_id
           LEFT JOIN e2e_branches b ON b.id = d.branch_id AND b.tenant_id = d.tenant_id
           LEFT JOIN e2e_users usr ON usr.id = d.head_user_id
           WHERE d.tenant_id = ?
             AND (? IS NULL OR d.legal_entity_id = ?)
             AND (? IS NULL OR d.branch_id = ?)
           ORDER BY d.created_at ASC`
        )
        .all(u.tenantId, entityFilter, entityFilter, branchFilter, branchFilter) as any[];
      const visible = rows.filter((d) => {
        if (!d.legal_entity_id) return true;
        try {
          store.assertEntityAccess(u.tenantId, u.id, d.legal_entity_id);
          return true;
        } catch {
          return false;
        }
      });
      res.json({ success: true, data: visible });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/departments', requirePerm('entity.create'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const departmentCode = String(req.body?.departmentCode || '').trim().toUpperCase();
      const nameEn = String(req.body?.nameEn || '').trim();
      const nameAr = req.body?.nameAr ? String(req.body.nameAr).trim() : null;
      const legalEntityId = req.body?.legalEntityId ? String(req.body.legalEntityId).trim() : null;
      const branchId = req.body?.branchId ? String(req.body.branchId).trim() : null;
      const headUserId = req.body?.headUserId ? String(req.body.headUserId).trim() : null;
      const costCenter = req.body?.costCenter ? String(req.body.costCenter).trim() : null;

      if (!departmentCode || !nameEn) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'departmentCode and nameEn are required.' };
      }
      if (legalEntityId) {
        store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      }
      if (branchId) {
        const br = store.db.prepare(`SELECT id, legal_entity_id FROM e2e_branches WHERE id = ? AND tenant_id = ?`).get(branchId, u.tenantId) as { id: string; legal_entity_id: string } | undefined;
        if (!br) {
          store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_BRANCH_BLOCKED', 'BRANCH', branchId, {});
          throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Branch does not belong to active organization.' };
        }
        store.assertEntityAccess(u.tenantId, u.id, br.legal_entity_id);
        if (legalEntityId && br.legal_entity_id !== legalEntityId) {
          throw { statusCode: 400, code: 'BRANCH_ENTITY_MISMATCH', message: 'Selected branch does not belong to the specified legal entity.' };
        }
      }
      if (headUserId) {
        const mem = store.db.prepare(`SELECT id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`).get(u.tenantId, headUserId);
        if (!mem) throw { statusCode: 400, code: 'INVALID_HEAD_USER', message: 'Department head must be an active member of this organization.' };
      }
      const dup = store.db.prepare(`SELECT id FROM e2e_departments WHERE tenant_id = ? AND department_code = ?`).get(u.tenantId, departmentCode);
      if (dup) throw { statusCode: 409, code: 'DEPARTMENT_CODE_EXISTS', message: `Department code '${departmentCode}' already exists.` };

      const id = `dept-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_departments (id, tenant_id, legal_entity_id, branch_id, department_code, name_en, name_ar, head_user_id, cost_center, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
        )
        .run(id, u.tenantId, legalEntityId, branchId, departmentCode, nameEn, nameAr, headUserId, costCenter, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'DEPARTMENT_CREATED', 'DEPARTMENT', id, { departmentCode, nameEn, legalEntityId, branchId });
      res.status(201).json({
        success: true,
        data: { id, departmentCode, nameEn, nameAr, legalEntityId, branchId, headUserId, costCenter, status: 'ACTIVE', createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/departments/:id', requirePerm('entity.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const existing = store.db.prepare(`SELECT * FROM e2e_departments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'Department not found in active organization.' };
      if (existing.legal_entity_id) store.assertEntityAccess(u.tenantId, u.id, existing.legal_entity_id);

      const nameEn = req.body?.nameEn !== undefined ? String(req.body.nameEn).trim() : existing.name_en;
      const nameAr = req.body?.nameAr !== undefined ? String(req.body.nameAr).trim() || null : existing.name_ar;
      const costCenter = req.body?.costCenter !== undefined ? String(req.body.costCenter).trim() || null : existing.cost_center;
      const status = req.body?.status !== undefined ? String(req.body.status).toUpperCase() : existing.status;

      if (!nameEn) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'nameEn cannot be empty.' };
      if (!['ACTIVE', 'INACTIVE'].includes(status)) throw { statusCode: 400, code: 'INVALID_STATUS', message: 'Status must be ACTIVE or INACTIVE.' };

      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_departments SET name_en = ?, name_ar = ?, cost_center = ?, status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(nameEn, nameAr, costCenter, status, now, existing.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'DEPARTMENT_UPDATED', 'DEPARTMENT', existing.id, { nameEn, costCenter, status });
      res.json({ success: true, data: { id: existing.id, nameEn, nameAr, costCenter, status, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/departments/:id', requirePerm('entity.update'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const existing = store.db.prepare(`SELECT * FROM e2e_departments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'Department not found in active organization.' };
      if (existing.legal_entity_id) store.assertEntityAccess(u.tenantId, u.id, existing.legal_entity_id);
      const now = new Date().toISOString();
      store.db.prepare(`UPDATE e2e_departments SET status = 'INACTIVE', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, existing.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'DEPARTMENT_DEACTIVATED', 'DEPARTMENT', existing.id, { departmentCode: existing.department_code });
      res.json({ success: true, data: { id: existing.id, status: 'INACTIVE' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // ORGANIZATION MEMBERS & INVITATIONS (MULTI-ORG MEMBERSHIP SUPPORT)
  // =========================================================================
  router.get('/organizations/members', requirePerm('user.read'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const rows = store.db
        .prepare(
          `SELECT m.id AS membership_id, m.role_code, m.is_active AS membership_active, m.created_at AS joined_at,
                  usr.id AS user_id, usr.email, usr.full_name, usr.mfa_enabled, usr.is_active AS user_active
           FROM e2e_memberships m
           JOIN e2e_users usr ON usr.id = m.user_id
           WHERE m.tenant_id = ?
           ORDER BY m.created_at ASC`
        )
        .all(u.tenantId) as any[];
      const withScopes = rows.map((r) => ({
        membershipId: r.membership_id,
        userId: r.user_id,
        email: r.email,
        fullName: r.full_name,
        roleCode: r.role_code,
        mfaEnabled: Boolean(r.mfa_enabled),
        isActive: Boolean(r.membership_active) && Boolean(r.user_active),
        joinedAt: r.joined_at,
        scopes: store.db
          .prepare(
            `SELECT id, role_code, jurisdiction_code, scope_type, scope_id, status, expires_at
             FROM e2e_role_assignments WHERE tenant_id = ? AND user_id = ?`
          )
          .all(u.tenantId, r.user_id),
      }));
      res.json({ success: true, data: withScopes });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/organizations/invitations', requirePerm('admin.users.manage'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const rows = store.db
        .prepare(
          `SELECT i.id, i.email, i.full_name, i.role_code, i.jurisdiction_code, i.scope_type, i.scope_id,
                  i.status, i.expires_at, i.accepted_at, i.created_at,
                  usr.full_name AS invited_by_name
           FROM e2e_organization_invitations i
           JOIN e2e_users usr ON usr.id = i.invited_by
           WHERE i.tenant_id = ?
           ORDER BY i.created_at DESC`
        )
        .all(u.tenantId);
      res.json({ success: true, data: rows });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/organizations/invitations', requirePerm('admin.users.manage'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const email = String(req.body?.email || '').trim().toLowerCase();
      const fullName = req.body?.fullName ? String(req.body.fullName).trim() : null;
      const roleCode = String(req.body?.roleCode || 'ACCOUNTANT').toUpperCase() as E2ERole;
      const jurisdictionCode = String(req.body?.jurisdictionCode || 'ALL').toUpperCase();
      const scopeType = String(req.body?.scopeType || 'ALL_TENANT').toUpperCase();
      const scopeId = req.body?.scopeId ? String(req.body.scopeId).trim() : null;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Valid email is required.' };
      }
      if (!VALID_INVITE_ROLES.has(roleCode)) {
        throw { statusCode: 400, code: 'INVALID_ROLE', message: `Role '${roleCode}' cannot be assigned via organization invitation.` };
      }
      if (!VALID_SCOPE_TYPES.has(scopeType)) {
        throw { statusCode: 400, code: 'INVALID_SCOPE', message: 'Invalid scopeType.' };
      }
      if (jurisdictionCode !== 'ALL' && !VALID_GCC_COUNTRIES.has(jurisdictionCode)) {
        throw { statusCode: 400, code: 'INVALID_JURISDICTION', message: 'jurisdictionCode must be ALL or a valid GCC country code (AE, SA, QA, BH, OM, KW).' };
      }
      if ((scopeType === 'COMPANY' || scopeType === 'LEGAL_ENTITY') && !scopeId) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `scopeId is required when scopeType is ${scopeType}.` };
      }
      if (scopeType === 'COMPANY' && scopeId) {
        const cmp = store.db.prepare(`SELECT id FROM e2e_companies WHERE id = ? AND tenant_id = ?`).get(scopeId, u.tenantId);
        if (!cmp) throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Target company does not belong to active organization.' };
      }
      if (scopeType === 'LEGAL_ENTITY' && scopeId) {
        const ent = store.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ? AND tenant_id = ?`).get(scopeId, u.tenantId);
        if (!ent) throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Target legal entity does not belong to active organization.' };
        store.assertEntityAccess(u.tenantId, u.id, scopeId);
      }

      const dupPending = store.db
        .prepare(`SELECT id FROM e2e_organization_invitations WHERE tenant_id = ? AND LOWER(email) = ? AND status = 'PENDING'`)
        .get(u.tenantId, email);
      if (dupPending) {
        throw { statusCode: 409, code: 'INVITATION_ALREADY_PENDING', message: 'A pending invitation already exists for this email.' };
      }

      // Enforce SaaS seat_limit if a subscription is active for this tenant
      const saasSub = store.db
        .prepare(`SELECT seat_limit, status FROM e2e_saas_subscriptions WHERE tenant_id = ?`)
        .get(u.tenantId) as { seat_limit: number; status: string } | undefined;
      if (saasSub && saasSub.status === 'ACTIVE') {
        const activeMembers = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_memberships WHERE tenant_id = ? AND is_active = 1`).get(u.tenantId) as any)?.cnt ?? 0;
        const pendingInvites = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_organization_invitations WHERE tenant_id = ? AND status = 'PENDING'`).get(u.tenantId) as any)?.cnt ?? 0;
        if (Number(activeMembers) + Number(pendingInvites) >= Number(saasSub.seat_limit)) {
          throw {
            statusCode: 403,
            code: 'SEAT_LIMIT_EXCEEDED',
            message: `SaaS plan seat limit (${saasSub.seat_limit}) reached. Upgrade your subscription to invite more users.`,
          };
        }
      }

      const id = `inv-${crypto.randomUUID()}`;
      const rawToken = crypto.randomBytes(24).toString('base64url');
      const tokenHash = sha256Hex(rawToken);
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      store.db
        .prepare(
          `INSERT INTO e2e_organization_invitations (
             id, tenant_id, email, full_name, role_code, jurisdiction_code, scope_type, scope_id,
             token_hash, status, invited_by, expires_at, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`
        )
        .run(id, u.tenantId, email, fullName, roleCode, jurisdictionCode, scopeType, scopeId, tokenHash, u.id, expiresAt, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'ORGANIZATION_INVITATION_CREATED', 'INVITATION', id, {
        email,
        roleCode,
        jurisdictionCode,
        scopeType,
      });

      res.status(201).json({
        success: true,
        data: {
          id,
          email,
          fullName,
          roleCode,
          jurisdictionCode,
          scopeType,
          scopeId,
          status: 'PENDING',
          expiresAt,
          inviteToken: rawToken, // Returned once only; stored solely as SHA-256 hash
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/organizations/invitations/accept', (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const rawToken = String(req.body?.inviteToken || '').trim();
      if (!rawToken) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'inviteToken is required.' };
      }
      const tokenHash = sha256Hex(rawToken);
      const invite = store.db
        .prepare(`SELECT * FROM e2e_organization_invitations WHERE token_hash = ?`)
        .get(tokenHash) as any;
      if (!invite) {
        throw { statusCode: 404, code: 'INVITATION_NOT_FOUND', message: 'Invitation token not found.' };
      }
      if (invite.status !== 'PENDING') {
        throw { statusCode: 409, code: 'INVITATION_NOT_ACTIVE', message: `Invitation is already ${invite.status}.` };
      }
      if (invite.expires_at < new Date().toISOString()) {
        store.db.prepare(`UPDATE e2e_organization_invitations SET status = 'EXPIRED' WHERE id = ?`).run(invite.id);
        throw { statusCode: 410, code: 'INVITATION_EXPIRED', message: 'Invitation token has expired.' };
      }
      if (invite.email.toLowerCase() !== u.email.toLowerCase()) {
        throw {
          statusCode: 403,
          code: 'INVITATION_EMAIL_MISMATCH',
          message: 'This invitation was issued to a different email address.',
        };
      }
      const targetTenant = store.db
        .prepare(`SELECT status FROM e2e_tenants WHERE id = ?`)
        .get(invite.tenant_id) as { status: string } | undefined;
      if (!targetTenant || targetTenant.status === 'SUSPENDED') {
        throw {
          statusCode: 403,
          code: 'TENANT_SUSPENDED',
          message: 'Cannot accept an invitation for a suspended organization.',
        };
      }

      const now = new Date().toISOString();
      store.runInTransaction(() => {
        const existingMem = store.db
          .prepare(`SELECT id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ?`)
          .get(invite.tenant_id, u.id) as any;
        if (existingMem) {
          store.db
            .prepare(`UPDATE e2e_memberships SET role_code = ?, is_active = 1 WHERE id = ?`)
            .run(invite.role_code, existingMem.id);
        } else {
          store.db
            .prepare(
              `INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at)
               VALUES (?, ?, ?, ?, 1, ?)`
            )
            .run(`mem-${crypto.randomUUID()}`, invite.tenant_id, u.id, invite.role_code, now);
        }

        store.db
          .prepare(
            `INSERT INTO e2e_role_assignments (
               id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, scope_id, status, starts_at, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
          )
          .run(
            `asg-${crypto.randomUUID()}`,
            invite.tenant_id,
            u.id,
            invite.role_code,
            invite.jurisdiction_code,
            invite.scope_type,
            invite.scope_id,
            now,
            now
          );

        store.db
          .prepare(`UPDATE e2e_organization_invitations SET status = 'ACCEPTED', accepted_at = ? WHERE id = ?`)
          .run(now, invite.id);
      });

      store.appendAudit(invite.tenant_id, u.id, invite.role_code, 'ORGANIZATION_INVITATION_ACCEPTED', 'INVITATION', invite.id, {
        email: u.email,
        roleCode: invite.role_code,
      });

      res.json({
        success: true,
        data: {
          tenantId: invite.tenant_id,
          roleCode: invite.role_code,
          status: 'ACCEPTED',
          acceptedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/organizations/invitations/:id', requirePerm('admin.users.manage'), (req: OrgRequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const existing = store.db
        .prepare(`SELECT * FROM e2e_organization_invitations WHERE id = ? AND tenant_id = ?`)
        .get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'INVITATION_NOT_FOUND', message: 'Invitation not found.' };
      if (existing.status !== 'PENDING') {
        throw { statusCode: 409, code: 'INVALID_STATUS', message: `Only PENDING invitations can be revoked (current: ${existing.status}).` };
      }
      store.db.prepare(`UPDATE e2e_organization_invitations SET status = 'REVOKED' WHERE id = ? AND tenant_id = ?`).run(existing.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'ORGANIZATION_INVITATION_REVOKED', 'INVITATION', existing.id, { email: existing.email });
      res.json({ success: true, data: { id: existing.id, status: 'REVOKED' } });
    } catch (err) {
      handleError(res, err);
    }
  });
}
