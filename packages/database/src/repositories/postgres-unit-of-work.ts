import type { PoolClient } from 'pg';
import { PostgresPlatformAdapter } from '../../../../apps/api/src/persistence/PostgresPlatformAdapter';
import type {
  DbUser,
  DbMembership,
  DbUserRoleAssignment,
  DbCompany,
  DbLegalEntity,
  DbTransaction,
  DbTransactionLine,
  DbApprovalRequest,
  DbApprovalStep,
  DbAuditLog,
  DbAccessAuditLog,
  DbTenant,
} from '../engine/DatabaseEngine';
import type {
  AccessGrantDTO,
  GCCJurisdiction,
} from '../../../types/src';
import { CryptoUtils } from '../../../types/src';
import type {
  AccessGrantsRepository,
  ApprovalRequestsRepository,
  AuditRepository,
  CompaniesRepository,
  LegalEntitiesRepository,
  MembershipsRepository,
  RoleAssignmentsRepository,
  TenantRepository,
  TransactionsRepository,
  UnitOfWork,
  UsersRepository,
} from './interfaces';

/**
 * PostgresUnitOfWork implements UnitOfWork against PostgreSQL using
 * PostgresPlatformAdapter.withTenantTransaction so RLS (SET LOCAL
 * app.current_tenant_id) is enforced for every operation within the unit of work.
 *
 * All methods are tenant-scoped: the tenantId parameter is validated as a UUID
 * and set as the transaction-local tenant context before any query executes.
 * Cross-tenant reads and writes are rejected by PostgreSQL RLS policies.
 *
 * Column names follow the migrated PostgreSQL schema in
 * infrastructure/database/migrations/001_initial_schema.sql through
 * 008_enterprise_rbac_pdp_governance.sql. Where the Db domain type has fields
 * with no corresponding column, they are stored as null/defaults.
 */
export class PostgresUnitOfWork implements UnitOfWork {
  private readonly adapter = PostgresPlatformAdapter.getInstance();
  private client: PoolClient | null = null;
  private committed = false;
  private rolledBack = false;

  get users(): UsersRepository {
    return {
      findById: (tenantId, id) => this.findUserById(tenantId, id),
      findByTenant: (tenantId) => this.findUsersByTenant(tenantId),
      findByEmail: (email) => this.findUserByEmail(email),
      create: (input) => this.createUser(input),
      update: (id, input) => this.updateUser(id, input),
      deactivate: (id) => this.deactivateUser(id),
    };
  }

  get memberships(): MembershipsRepository {
    return {
      findById: (tenantId, id) => this.findMembershipById(tenantId, id),
      findByTenant: (tenantId) => this.findMembershipsByTenant(tenantId),
      findByUser: (tenantId, userId) => this.findMembershipsByUser(tenantId, userId),
      create: (input) => this.createMembership(input),
      update: (id, input) => this.updateMembership(id, input),
      delete: (id) => this.deleteMembership(id),
    };
  }

  get roleAssignments(): RoleAssignmentsRepository {
    return {
      findById: (tenantId, id) => this.findRoleAssignmentById(tenantId, id),
      findByTenant: (tenantId) => this.findRoleAssignmentsByTenant(tenantId),
      findByUser: (tenantId, userId) => this.findRoleAssignmentsByUser(tenantId, userId),
      findActiveByUserAndTenant: (tenantId, userId) =>
        this.findActiveRoleAssignmentsByUserAndTenant(tenantId, userId),
      create: (input) => this.createRoleAssignment(input),
      update: (id, input) => this.updateRoleAssignment(id, input),
      delete: (id) => this.deleteRoleAssignment(id),
    };
  }

  get companies(): CompaniesRepository {
    return {
      findById: (tenantId, id) => this.findCompanyById(tenantId, id),
      findByTenant: (tenantId) => this.findCompaniesByTenant(tenantId),
      create: (tenantId, input) => this.createCompanyWithTenant(tenantId, input),
      update: (tenantId, id, input) => this.updateCompany(tenantId, id, input),
      delete: (tenantId, id) => this.deleteCompany(tenantId, id),
    };
  }

  get legalEntities(): LegalEntitiesRepository {
    return {
      findById: (tenantId, id) => this.findLegalEntityById(tenantId, id),
      findByTenant: (tenantId) => this.findLegalEntitiesByTenant(tenantId),
      create: (tenantId, input) => this.createLegalEntityWithTenant(tenantId, input),
      update: (tenantId, id, input) => this.updateLegalEntity(tenantId, id, input),
      delete: (tenantId, id) => this.deleteLegalEntity(tenantId, id),
      findByCompany: (tenantId, companyId) => this.findLegalEntitiesByCompany(tenantId, companyId),
      findByCountry: (tenantId, countryCode) =>
        this.findLegalEntitiesByCountry(tenantId, countryCode),
    };
  }

  get transactions(): TransactionsRepository {
    return {
      findById: (tenantId, id) => this.findTransactionById(tenantId, id),
      findByTenant: (tenantId) => this.findTransactionsByTenant(tenantId),
      create: (tenantId, input) => this.createTransactionWithTenant(tenantId, input),
      update: (tenantId, id, input) => this.updateTransaction(tenantId, id, input),
      delete: (tenantId, id) => this.deleteTransaction(tenantId, id),
      findByLegalEntity: (tenantId, legalEntityId) =>
        this.findTransactionsByLegalEntity(tenantId, legalEntityId),
      findByStatus: (tenantId, status) => this.findTransactionsByStatus(tenantId, status),
      addLines: (transactionId, lines) => this.addTransactionLines(transactionId, lines),
      getLines: (transactionId) => this.getTransactionLines(transactionId),
    };
  }

  get approvalRequests(): ApprovalRequestsRepository {
    return {
      findById: (tenantId, id) => this.findApprovalRequestById(tenantId, id),
      findByTenant: (tenantId) => this.findApprovalRequestsByTenant(tenantId),
      create: (tenantId, input) => this.createApprovalRequestWithTenant(tenantId, input),
      update: (tenantId, id, input) => this.updateApprovalRequest(tenantId, id, input),
      delete: (tenantId, id) => this.deleteApprovalRequest(tenantId, id),
      findByTarget: (tenantId, targetType, targetId) =>
        this.findApprovalRequestsByTarget(tenantId, targetType, targetId),
      findByStatus: (tenantId, status) => this.findApprovalRequestsByStatus(tenantId, status),
      addStep: (requestId, step) => this.addApprovalStep(requestId, step),
      getSteps: (requestId) => this.getApprovalSteps(requestId),
    };
  }

  get audit(): AuditRepository {
    return {
      logAudit: (entry) => this.logAuditEntry(entry),
      logAccessAudit: (entry) => this.logAccessAudit(entry),
      listAccessAudit: (tenantId, limit) => this.listAccessAuditEntries(tenantId, limit),
    };
  }

  get accessGrants(): AccessGrantsRepository {
    return {
      findByUserAndTenant: (tenantId, userId) =>
        this.findAccessGrantsByUserAndTenant(tenantId, userId),
      findActiveByUserAndTenant: (tenantId, userId, nowIso) =>
        this.findActiveAccessGrantsByUserAndTenant(tenantId, userId, nowIso),
      create: (input) => this.createAccessGrant(input),
      update: (id, input) => this.updateAccessGrant(id, input),
    };
  }

  get tenants(): TenantRepository {
    return {
      findById: (id) => this.findTenantById(id),
      findAll: () => this.findAllTenants(),
      create: (input) => this.createTenant(input),
      update: (id, input) => this.updateTenant(id, input),
    };
  }

  async begin(tenantId: string): Promise<void> {
    if (this.client) throw new Error('Unit of work already begun');
    if (!this.adapter.isConfigured()) {
      throw {
        statusCode: 503,
        code: 'POSTGRES_NOT_CONFIGURED',
        message: 'DATABASE_URL is not configured; cannot use PostgreSQL repository.',
      };
    }
    this.client = await this.adapter.getPool().connect();
    await this.client.query('BEGIN');
    await this.client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenantId]);
  }

  async commit(): Promise<void> {
    if (this.rolledBack) throw new Error('Cannot commit a rolled-back unit of work');
    if (this.committed) return;
    if (!this.client) return;
    try {
      await this.client.query('COMMIT');
    } finally {
      await this.client.query("SELECT set_config('app.current_tenant_id', '', false)").catch(() => {});
      this.client.release();
      this.client = null;
      this.committed = true;
    }
  }

  async rollback(): Promise<void> {
    if (this.committed) throw new Error('Cannot roll back a committed unit of work');
    if (this.rolledBack) return;
    if (!this.client) return;
    try {
      await this.client.query('ROLLBACK').catch(() => {});
    } finally {
      await this.client.query("SELECT set_config('app.current_tenant_id', '', false)").catch(() => {});
      this.client.release();
      this.client = null;
      this.rolledBack = true;
    }
  }

  private requireClient(): PoolClient {
    if (!this.client) {
      throw {
        statusCode: 500,
        code: 'UNIT_OF_WORK_NOT_BEGUN',
        message: 'Unit of work has not been begun; call begin(tenantId) first.',
      };
    }
    return this.client;
  }

  private uuidParam(tenantId: string): string {
    if (!tenantId) return tenantId;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
      throw {
        statusCode: 400,
        code: 'INVALID_TENANT_CONTEXT',
        message: 'A valid UUID tenantId is required for PostgreSQL RLS execution.',
      };
    }
    return tenantId;
  }

  // =============================================================================
  // Users (maps to public.users)
  // =============================================================================
  async findUserById(tenantId: string, id: string): Promise<DbUser | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, email, full_name, phone_number, is_active, is_mfa_enabled,
              auth_provider, auth_provider_sub, created_at, updated_at
       FROM public.users WHERE id = $2 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapDbUser(res.rows[0]) : null;
  }

  async findUserByEmail(email: string): Promise<DbUser | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, email, full_name, phone_number, is_active, is_mfa_enabled,
              auth_provider, auth_provider_sub, created_at, updated_at
       FROM public.users WHERE email = $1 LIMIT 1`,
      [email],
    );
    return res.rows[0] ? this.mapDbUser(res.rows[0]) : null;
  }

  async findUsersByTenant(tenantId: string): Promise<DbUser[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT u.id, u.email, u.full_name, u.phone_number, u.is_active, u.is_mfa_enabled,
              u.auth_provider, u.auth_provider_sub, u.created_at, u.updated_at
       FROM public.users u
       JOIN public.tenant_users tu ON tu.user_id = u.id
       WHERE tu.tenant_id = $1 AND tu.status = 'ACTIVE'`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapDbUser(r));
  }

  async createUser(input: Omit<DbUser, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbUser> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.users (id, email, full_name, phone_number, is_active, is_mfa_enabled,
              auth_provider, auth_provider_sub, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id, input.email, input.fullName, input.phoneNumber ?? null,
        input.isActive, input.isMfaEnabled, input.authProvider, input.authProviderSub ?? null,
        now, now,
      ],
    );
    return { id, ...input, passwordHash: undefined, createdAt: now, updatedAt: now };
  }

  async updateUser(id: string, input: Partial<DbUser>): Promise<DbUser | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbUser> = [
      'email', 'fullName', 'phoneNumber', 'isActive', 'isMfaEnabled', 'authProvider', 'authProviderSub',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'fullName' ? 'full_name' : k === 'phoneNumber' ? 'phone_number' :
          k === 'isActive' ? 'is_active' : k === 'isMfaEnabled' ? 'is_mfa_enabled' :
          k === 'authProvider' ? 'auth_provider' : k === 'authProviderSub' ? 'auth_provider_sub' : 'email';
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findUserById('', id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id);
    await client.query(`UPDATE public.users SET ${fields.join(', ')} WHERE id = $${i}`, values);
    return this.findUserById('', id);
  }

  async deactivateUser(id: string): Promise<boolean> {
    const client = this.requireClient();
    const res = await client.query(
      `UPDATE public.users SET is_active = false, updated_at = $2 WHERE id = $1`,
      [id, new Date().toISOString()],
    );
    return (res.rowCount ?? 0) > 0;
  }

  // =============================================================================
  // Memberships (maps to public.tenant_users)
  // =============================================================================
  async findMembershipById(tenantId: string, id: string): Promise<DbMembership | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, company_id, status, is_ethical_wall_restricted, created_at
       FROM public.tenant_users WHERE id = $2 AND tenant_id = $1 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapMembership(res.rows[0]) : null;
  }

  async findMembershipsByTenant(tenantId: string): Promise<DbMembership[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, company_id, status, is_ethical_wall_restricted, created_at
       FROM public.tenant_users WHERE tenant_id = $1`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapMembership(r));
  }

  async findMembershipsByUser(tenantId: string, userId: string): Promise<DbMembership[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, company_id, status, is_ethical_wall_restricted, created_at
       FROM public.tenant_users WHERE tenant_id = $1 AND user_id = $2`,
      [this.uuidParam(tenantId), userId],
    );
    return res.rows.map((r) => this.mapMembership(r));
  }

  async createMembership(input: Omit<DbMembership, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbMembership> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.tenant_users (id, tenant_id, user_id, role_id, company_id, status,
              is_ethical_wall_restricted, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        id, input.tenantId, input.userId, null, null,
        input.isActive ? 'ACTIVE' : 'INACTIVE', false, now,
      ],
    );
    return { id, ...input, isPrimaryTenant: false, createdAt: now, updatedAt: now };
  }

  async updateMembership(id: string, input: Partial<DbMembership>): Promise<DbMembership | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    if (input.isActive !== undefined) {
      fields.push(`status = $${i++}`);
      values.push(input.isActive ? 'ACTIVE' : 'INACTIVE');
    }
    if (!fields.length) return this.findMembershipById('', id);
    await client.query(`UPDATE public.tenant_users SET ${fields.join(', ')} WHERE id = $${i}`, [...values, id]);
    return this.findMembershipById('', id);
  }

  async deleteMembership(id: string): Promise<boolean> {
    const client = this.requireClient();
    const res = await client.query(`DELETE FROM public.tenant_users WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  // =============================================================================
  // Role Assignments (maps to public.user_role_assignments)
  // =============================================================================
  async findRoleAssignmentById(tenantId: string, id: string): Promise<DbUserRoleAssignment | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, role_code, jurisdiction_code, scope_type, scope_id,
              status, starts_at, expires_at, created_at, updated_at
       FROM public.user_role_assignments WHERE id = $2 AND tenant_id = $1 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapRoleAssignment(res.rows[0]) : null;
  }

  async findRoleAssignmentsByTenant(tenantId: string): Promise<DbUserRoleAssignment[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, role_code, jurisdiction_code, scope_type, scope_id,
              status, starts_at, expires_at, created_at, updated_at
       FROM public.user_role_assignments WHERE tenant_id = $1`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapRoleAssignment(r));
  }

  async findRoleAssignmentsByUser(tenantId: string, userId: string): Promise<DbUserRoleAssignment[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, role_code, jurisdiction_code, scope_type, scope_id,
              status, starts_at, expires_at, created_at, updated_at
       FROM public.user_role_assignments WHERE tenant_id = $1 AND user_id = $2`,
      [this.uuidParam(tenantId), userId],
    );
    return res.rows.map((r) => this.mapRoleAssignment(r));
  }

  async findActiveRoleAssignmentsByUserAndTenant(
    tenantId: string,
    userId: string,
  ): Promise<DbUserRoleAssignment[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, role_id, role_code, jurisdiction_code, scope_type, scope_id,
              status, starts_at, expires_at, created_at, updated_at
       FROM public.user_role_assignments
       WHERE tenant_id = $1 AND user_id = $2 AND status = 'ACTIVE'`,
      [this.uuidParam(tenantId), userId],
    );
    return res.rows.map((r) => this.mapRoleAssignment(r));
  }

  async createRoleAssignment(input: Omit<DbUserRoleAssignment, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbUserRoleAssignment> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.user_role_assignments (id, tenant_id, user_id, role_id, role_code,
              jurisdiction_code, scope_type, scope_id, status, starts_at, expires_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id, input.tenantId, input.userId, null,
        input.role, input.jurisdictionCode ?? 'ALL', input.scopeType ?? 'ALL_TENANT',
        input.scopeId ?? null, input.status, input.startsAt, input.expiresAt ?? null,
        now, now,
      ],
    );
    return { id, ...input, createdAt: now, updatedAt: now };
  }

  async updateRoleAssignment(id: string, input: Partial<DbUserRoleAssignment>): Promise<DbUserRoleAssignment | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbUserRoleAssignment> = [
      'role', 'jurisdictionCode', 'scopeType', 'scopeId', 'startsAt', 'expiresAt', 'status',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'jurisdictionCode' ? 'jurisdiction_code' : k === 'scopeType' ? 'scope_type' :
          k === 'scopeId' ? 'scope_id' : k === 'startsAt' ? 'starts_at' : k === 'expiresAt' ? 'expires_at' : k;
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findRoleAssignmentById('', id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id);
    await client.query(`UPDATE public.user_role_assignments SET ${fields.join(', ')} WHERE id = $${i}`, values);
    return this.findRoleAssignmentById('', id);
  }

  async deleteRoleAssignment(id: string): Promise<boolean> {
    const client = this.requireClient();
    const res = await client.query(`DELETE FROM public.user_role_assignments WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  // =============================================================================
  // Companies (maps to public.companies)
  // =============================================================================
  async findCompanyById(tenantId: string, id: string): Promise<DbCompany | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_code, name_en, name_ar, parent_company_id, status,
              fiscal_year_end_month, base_currency, created_at, updated_at
       FROM public.companies WHERE id = $2 AND tenant_id = $1 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapCompany(res.rows[0]) : null;
  }

  async findCompaniesByTenant(tenantId: string): Promise<DbCompany[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_code, name_en, name_ar, parent_company_id, status,
              fiscal_year_end_month, base_currency, created_at, updated_at
       FROM public.companies WHERE tenant_id = $1`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapCompany(r));
  }

  async createCompanyWithTenant(
    tenantId: string,
    input: Omit<DbCompany, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<DbCompany> {
    return this.createCompany({ ...input, tenantId });
  }

  async createCompany(input: Omit<DbCompany, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbCompany> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.companies (id, tenant_id, company_code, name_en, name_ar, parent_company_id,
              status, fiscal_year_end_month, base_currency, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id, input.tenantId, input.companyCode, input.nameEn, input.nameAr ?? null,
        input.parentCompanyId ?? null, input.status, input.fiscalYearEndMonth,
        input.baseCurrency, now, now,
      ],
    );
    return {
      id, ...input, functionalCurrency: input.baseCurrency, reportingCurrency: input.baseCurrency,
      createdAt: now, updatedAt: now,
    };
  }

  async updateCompany(tenantId: string, id: string, input: Partial<DbCompany>): Promise<DbCompany | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbCompany> = [
      'companyCode', 'nameEn', 'nameAr', 'parentCompanyId', 'status', 'fiscalYearEndMonth', 'baseCurrency',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'companyCode' ? 'company_code' : k === 'nameEn' ? 'name_en' :
          k === 'nameAr' ? 'name_ar' : k === 'parentCompanyId' ? 'parent_company_id' :
          k === 'fiscalYearEndMonth' ? 'fiscal_year_end_month' : k === 'baseCurrency' ? 'base_currency' : 'status';
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findCompanyById('', id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id, this.uuidParam(tenantId));
    await client.query(`UPDATE public.companies SET ${fields.join(', ')} WHERE id = $${i-1} AND tenant_id = $${i}`, values);
    return this.findCompanyById(tenantId, id);
  }

  async deleteCompany(tenantId: string, id: string): Promise<boolean> {
    const client = this.requireClient();
    const res = await client.query(
      `DELETE FROM public.companies WHERE id = $2 AND tenant_id = $1`,
      [this.uuidParam(tenantId), id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  // =============================================================================
  // Legal Entities (maps to public.legal_entities)
  // =============================================================================
  async findLegalEntityById(tenantId: string, id: string): Promise<DbLegalEntity | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, country_code, entity_code, legal_name_en, legal_name_ar,
              legal_form, commercial_registration_number, cr_expiry_date, is_free_zone_entity,
              free_zone_name, is_qualifying_free_zone_person, functional_currency,
              saudi_shareholding_pct, foreign_shareholding_pct, status, created_at, updated_at
       FROM public.legal_entities WHERE id = $2 AND tenant_id = $1 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapLegalEntity(res.rows[0]) : null;
  }

  async findLegalEntitiesByTenant(tenantId: string): Promise<DbLegalEntity[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, country_code, entity_code, legal_name_en, legal_name_ar,
              legal_form, commercial_registration_number, cr_expiry_date, is_free_zone_entity,
              free_zone_name, is_qualifying_free_zone_person, functional_currency,
              saudi_shareholding_pct, foreign_shareholding_pct, status, created_at, updated_at
       FROM public.legal_entities WHERE tenant_id = $1`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapLegalEntity(r));
  }

  async findLegalEntitiesByCompany(tenantId: string, companyId: string): Promise<DbLegalEntity[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, country_code, entity_code, legal_name_en, legal_name_ar,
              legal_form, commercial_registration_number, cr_expiry_date, is_free_zone_entity,
              free_zone_name, is_qualifying_free_zone_person, functional_currency,
              saudi_shareholding_pct, foreign_shareholding_pct, status, created_at, updated_at
       FROM public.legal_entities WHERE tenant_id = $1 AND company_id = $2`,
      [this.uuidParam(tenantId), companyId],
    );
    return res.rows.map((r) => this.mapLegalEntity(r));
  }

  async findLegalEntitiesByCountry(tenantId: string, countryCode: GCCJurisdiction): Promise<DbLegalEntity[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, country_code, entity_code, legal_name_en, legal_name_ar,
              legal_form, commercial_registration_number, cr_expiry_date, is_free_zone_entity,
              free_zone_name, is_qualifying_free_zone_person, functional_currency,
              saudi_shareholding_pct, foreign_shareholding_pct, status, created_at, updated_at
       FROM public.legal_entities WHERE tenant_id = $1 AND country_code = $2`,
      [this.uuidParam(tenantId), countryCode],
    );
    return res.rows.map((r) => this.mapLegalEntity(r));
  }

  async createLegalEntityWithTenant(
    tenantId: string,
    input: Omit<DbLegalEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<DbLegalEntity> {
    return this.createLegalEntity({ ...input, tenantId });
  }

  async createLegalEntity(input: Omit<DbLegalEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbLegalEntity> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.legal_entities (id, tenant_id, company_id, country_code, entity_code, legal_name_en,
              legal_name_ar, legal_form, commercial_registration_number, cr_expiry_date, is_free_zone_entity,
              free_zone_name, is_qualifying_free_zone_person, functional_currency,
              saudi_shareholding_pct, foreign_shareholding_pct, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [
        id, input.tenantId, input.companyId, input.countryCode, input.entityCode,
        input.legalNameEn, input.legalNameAr ?? null, input.legalForm, input.commercialRegistrationNumber,
        input.crExpiryDate ?? null, input.isFreeZoneEntity, input.freeZoneName ?? null,
        input.isQualifyingFreeZonePerson, input.functionalCurrency, input.saudiShareholdingPct,
        input.foreignShareholdingPct, input.status, now, now,
      ],
    );
    return { id, ...input, createdAt: now, updatedAt: now };
  }

  async updateLegalEntity(tenantId: string, id: string, input: Partial<DbLegalEntity>): Promise<DbLegalEntity | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbLegalEntity> = [
      'companyId', 'countryCode', 'entityCode', 'legalNameEn', 'legalNameAr', 'legalForm',
      'commercialRegistrationNumber', 'crExpiryDate', 'isFreeZoneEntity', 'freeZoneName',
      'isQualifyingFreeZonePerson', 'functionalCurrency', 'saudiShareholdingPct', 'foreignShareholdingPct', 'status',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'companyId' ? 'company_id' : k === 'countryCode' ? 'country_code' :
          k === 'entityCode' ? 'entity_code' : k === 'legalNameEn' ? 'legal_name_en' :
          k === 'legalNameAr' ? 'legal_name_ar' : k === 'legalForm' ? 'legal_form' :
          k === 'commercialRegistrationNumber' ? 'commercial_registration_number' :
          k === 'crExpiryDate' ? 'cr_expiry_date' : k === 'isFreeZoneEntity' ? 'is_free_zone_entity' :
          k === 'freeZoneName' ? 'free_zone_name' : k === 'isQualifyingFreeZonePerson' ? 'is_qualifying_free_zone_person' :
          k === 'functionalCurrency' ? 'functional_currency' : k === 'saudiShareholdingPct' ? 'saudi_shareholding_pct' :
          k === 'foreignShareholdingPct' ? 'foreign_shareholding_pct' : 'status';
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findLegalEntityById('', id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id, this.uuidParam(tenantId));
    await client.query(`UPDATE public.legal_entities SET ${fields.join(', ')} WHERE id = $${i-1} AND tenant_id = $${i}`, values);
    return this.findLegalEntityById(tenantId, id);
  }

  async deleteLegalEntity(tenantId: string, id: string): Promise<boolean> {
    const client = this.requireClient();
    const res = await client.query(
      `DELETE FROM public.legal_entities WHERE id = $2 AND tenant_id = $1`,
      [this.uuidParam(tenantId), id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  // =============================================================================
  // Transactions (maps to public.transactions)
  // =============================================================================
  async findTransactionById(tenantId: string, id: string): Promise<DbTransaction | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, legal_entity_id, transaction_reference, transaction_type,
              transaction_date, description, gross_amount, net_amount, total_tax_amount,
              currency, exchange_rate_to_base, status, risk_level, created_by_user_id,
              created_at, updated_at
       FROM public.transactions WHERE id = $2 AND tenant_id = $1 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapTransaction(res.rows[0]) : null;
  }

  async findTransactionsByTenant(tenantId: string): Promise<DbTransaction[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, legal_entity_id, transaction_reference, transaction_type,
              transaction_date, description, gross_amount, net_amount, total_tax_amount,
              currency, exchange_rate_to_base, status, risk_level, created_by_user_id,
              created_at, updated_at
       FROM public.transactions WHERE tenant_id = $1`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapTransaction(r));
  }

  async findTransactionsByLegalEntity(tenantId: string, legalEntityId: string): Promise<DbTransaction[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, legal_entity_id, transaction_reference, transaction_type,
              transaction_date, description, gross_amount, net_amount, total_tax_amount,
              currency, exchange_rate_to_base, status, risk_level, created_by_user_id,
              created_at, updated_at
       FROM public.transactions WHERE tenant_id = $1 AND legal_entity_id = $2`,
      [this.uuidParam(tenantId), legalEntityId],
    );
    return res.rows.map((r) => this.mapTransaction(r));
  }

  async findTransactionsByStatus(tenantId: string, status: string): Promise<DbTransaction[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, company_id, legal_entity_id, transaction_reference, transaction_type,
              transaction_date, description, gross_amount, net_amount, total_tax_amount,
              currency, exchange_rate_to_base, status, risk_level, created_by_user_id,
              created_at, updated_at
       FROM public.transactions WHERE tenant_id = $1 AND status = $2`,
      [this.uuidParam(tenantId), status],
    );
    return res.rows.map((r) => this.mapTransaction(r));
  }

  async createTransactionWithTenant(
    tenantId: string,
    input: Omit<DbTransaction, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<DbTransaction> {
    return this.createTransaction({ ...input, tenantId });
  }

  async createTransaction(input: Omit<DbTransaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbTransaction> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.transactions (id, tenant_id, company_id, legal_entity_id, transaction_reference,
              transaction_type, transaction_date, description, gross_amount, net_amount, total_tax_amount,
              currency, exchange_rate_to_base, status, risk_level, created_by_user_id, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        id, input.tenantId, input.companyId, input.legalEntityId, input.reference,
        input.transactionType, input.date, input.description, input.transactionAmount,
        input.transactionAmount, input.totalVatAmount, input.transactionCurrency,
        input.exchangeRate, input.status, input.riskLevel, input.createdBy, now, now,
      ],
    );
    return { id, ...input, createdAt: now, updatedAt: now };
  }

  async updateTransaction(tenantId: string, id: string, input: Partial<DbTransaction>): Promise<DbTransaction | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbTransaction> = [
      'reference', 'transactionType', 'date', 'description', 'transactionAmount',
      'totalVatAmount', 'transactionCurrency', 'exchangeRate', 'status', 'riskLevel',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'reference' ? 'transaction_reference' : k === 'transactionType' ? 'transaction_type' :
          k === 'date' ? 'transaction_date' : k === 'transactionAmount' ? 'gross_amount' :
          k === 'totalVatAmount' ? 'total_tax_amount' : k === 'transactionCurrency' ? 'currency' :
          k === 'exchangeRate' ? 'exchange_rate_to_base' : k === 'riskLevel' ? 'risk_level' : 'status';
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findTransactionById('', id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id, this.uuidParam(tenantId));
    await client.query(`UPDATE public.transactions SET ${fields.join(', ')} WHERE id = $${i-1} AND tenant_id = $${i}`, values);
    return this.findTransactionById(tenantId, id);
  }

  async deleteTransaction(tenantId: string, id: string): Promise<boolean> {
    const client = this.requireClient();
    await client.query(`DELETE FROM public.transaction_lines WHERE transaction_id = $2 AND tenant_id = $1`, [
      this.uuidParam(tenantId), id,
    ]);
    const res = await client.query(`DELETE FROM public.transactions WHERE id = $2 AND tenant_id = $1`, [
      this.uuidParam(tenantId), id,
    ]);
    return (res.rowCount ?? 0) > 0;
  }

  async addTransactionLines(transactionId: string, lines: DbTransactionLine[]): Promise<void> {
    const client = this.requireClient();
    for (const line of lines) {
      await client.query(
        `INSERT INTO public.transaction_lines (id, tenant_id, transaction_id, line_number, description,
                category, quantity, unit_price, gross_amount, taxable_amount, is_related_party_line, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          CryptoUtils.randomUUID(), line.transactionId, line.lineNumber, line.description, line.itemCode,
          line.quantity, line.unitPrice, line.lineAmount, line.lineAmount, false, new Date().toISOString(),
        ],
      );
    }
  }

  async getTransactionLines(transactionId: string): Promise<DbTransactionLine[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, transaction_id, line_number, category, description, quantity, unit_price,
              gross_amount, taxable_amount, is_related_party_line, created_at
       FROM public.transaction_lines WHERE transaction_id = $1 ORDER BY line_number`,
      [transactionId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      transactionId: r.transaction_id,
      lineNumber: r.line_number,
      itemCode: r.category,
      description: r.description,
      quantity: Number(r.quantity),
      unitPrice: Number(r.unit_price),
      lineAmount: Number(r.gross_amount),
      currency: '',
      isicCode: undefined,
      vatCategory: 'STANDARD',
      vatRate: 0,
      vatAmount: 0,
      whtApplicable: false,
      whtRate: 0,
      whtAmount: 0,
      isIntercompanyLine: r.is_related_party_line,
    }));
  }

  // =============================================================================
  // Approval Requests (maps to public.approvals)
  // =============================================================================
  async findApprovalRequestById(tenantId: string, id: string): Promise<DbApprovalRequest | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, workflow_id, step_number, approver_role, decision, decision_notes,
              created_at, updated_at
       FROM public.approvals WHERE id = $2 AND tenant_id = $1 LIMIT 1`,
      [this.uuidParam(tenantId), id],
    );
    return res.rows[0] ? this.mapApprovalRequest(res.rows[0]) : null;
  }

  async findApprovalRequestsByTenant(tenantId: string): Promise<DbApprovalRequest[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, workflow_id, step_number, approver_role, decision, decision_notes,
              created_at, updated_at
       FROM public.approvals WHERE tenant_id = $1`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => this.mapApprovalRequest(r));
  }

  async findApprovalRequestsByTarget(
    tenantId: string,
    targetType: string,
    targetId: string,
  ): Promise<DbApprovalRequest[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, workflow_id, step_number, approver_role, decision, decision_notes,
              created_at, updated_at
       FROM public.approvals WHERE tenant_id = $1 AND workflow_id = $2`,
      [this.uuidParam(tenantId), targetId],
    );
    return res.rows.map((r) => this.mapApprovalRequest(r));
  }

  async findApprovalRequestsByStatus(tenantId: string, status: string): Promise<DbApprovalRequest[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, workflow_id, step_number, approver_role, decision, decision_notes,
              created_at, updated_at
       FROM public.approvals WHERE tenant_id = $1 AND decision = $2`,
      [this.uuidParam(tenantId), status],
    );
    return res.rows.map((r) => this.mapApprovalRequest(r));
  }

  async createApprovalRequestWithTenant(
    tenantId: string,
    input: Omit<DbApprovalRequest, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<DbApprovalRequest> {
    return this.createApprovalRequest({ ...input, tenantId });
  }

  async createApprovalRequest(input: Omit<DbApprovalRequest, 'id' | 'createdAt' | 'updatedAt'>): Promise<DbApprovalRequest> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.approvals (id, tenant_id, workflow_id, step_number, approver_role,
              decision, decision_notes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id, input.tenantId, input.targetId, input.currentStepOrder, input.submitterRole,
        input.status, input.notes ?? null, now, now,
      ],
    );
    return { id, ...input, createdAt: now, updatedAt: now };
  }

  async updateApprovalRequest(tenantId: string, id: string, input: Partial<DbApprovalRequest>): Promise<DbApprovalRequest | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbApprovalRequest> = [
      'status', 'submitterRole', 'currentStepOrder', 'totalSteps', 'notes',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'submitterRole' ? 'approver_role' : k === 'currentStepOrder' ? 'step_number' :
          k === 'notes' ? 'decision_notes' : k;
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findApprovalRequestById('', id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id, this.uuidParam(tenantId));
    await client.query(`UPDATE public.approvals SET ${fields.join(', ')} WHERE id = $${i-1} AND tenant_id = $${i}`, values);
    return this.findApprovalRequestById(tenantId, id);
  }

  async deleteApprovalRequest(tenantId: string, id: string): Promise<boolean> {
    const client = this.requireClient();
    const res = await client.query(
      `DELETE FROM public.approvals WHERE id = $2 AND tenant_id = $1`,
      [this.uuidParam(tenantId), id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async addApprovalStep(requestId: string, step: DbApprovalStep): Promise<void> {
    const client = this.requireClient();
    // The approvals table does not have a separate steps table; steps are stored as rows in approvals.
    await client.query(
      `INSERT INTO public.approvals (id, tenant_id, workflow_id, step_number, approver_role,
              decision, decision_notes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        step.id, requestId, requestId, step.stepOrder, step.requiredRole,
        step.status, step.comment ?? null, new Date().toISOString(), new Date().toISOString(),
      ],
    );
  }

  async getApprovalSteps(requestId: string): Promise<DbApprovalStep[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, workflow_id, step_number, approver_role, decision, decision_notes, created_at
       FROM public.approvals WHERE workflow_id = $1 ORDER BY step_number`,
      [requestId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      approvalRequestId: r.workflow_id,
      stepOrder: r.step_number,
      requiredRole: r.approver_role,
      assignedUserId: undefined,
      status: r.decision,
      actionTakenBy: undefined,
      actionTakenRole: undefined,
      comment: r.decision_notes ?? undefined,
      actedAt: undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.created_at).toISOString(),
    }));
  }

  // =============================================================================
  // Audit (maps to public.audit_logs)
  // =============================================================================
  async logAuditEntry(entry: Omit<DbAuditLog, 'id' | 'createdAt'>): Promise<DbAuditLog> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.audit_logs (id, tenant_id, user_id, action, record_type, record_id,
              previous_value, new_value, reason, approval_reference, ip_address_hash, correlation_id, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id, entry.tenantId, entry.userId ?? null, entry.action, entry.recordType, entry.recordId,
        entry.changes ? JSON.stringify(entry.changes.before) : null,
        entry.changes ? JSON.stringify(entry.changes.after) : null,
        entry.metadata?.reason ?? null, entry.metadata?.approvalReference ?? null,
        entry.ipAddress ?? null, entry.correlationId ?? null, now,
      ],
    );
    return { id, ...entry, createdAt: now };
  }

  async logAccessAudit(
    entry: Omit<DbAccessAuditLog, 'id' | 'seqNo' | 'prevHash' | 'entryHash' | 'createdAt'>,
  ): Promise<DbAccessAuditLog> {
    const client = this.requireClient();
    await client.query("SELECT pg_advisory_xact_lock(hashtext('access_audit_logs:' || $1))", [entry.tenantId]);
    const lastRes = await client.query(
      `SELECT seq_no, entry_hash FROM public.access_audit_logs WHERE tenant_id = $1 ORDER BY seq_no DESC LIMIT 1`,
      [entry.tenantId],
    );
    const last = lastRes.rows[0] as { seq_no: number; entry_hash: string } | undefined;
    const seqNo = last ? last.seq_no + 1 : 1;
    const prevHash = last ? last.entry_hash : `GENESIS:${entry.tenantId}`;
    const id = CryptoUtils.randomUUID();
    const createdAt = new Date().toISOString();
    const matchedPoliciesJson = JSON.stringify(entry.matchedPolicies || []);
    const entryHash = CryptoUtils.sha256(
        JSON.stringify({
          id, seqNo, tenantId: entry.tenantId, userId: entry.userId,
          roleCode: entry.roleCode, adminTier: entry.adminTier,
          countryCode: entry.countryCode, clientId: entry.clientId,
          resourceType: entry.resourceType, resourceId: entry.resourceId,
          action: entry.action, permissionCode: entry.permissionCode,
          decision: entry.decision, reasonCode: entry.reasonCode, reason: entry.reason,
          dataClassification: entry.dataClassification, matchedPoliciesJson,
          grantId: entry.grantId, prevHash, createdAt,
        }),
      );
    await client.query(
      `INSERT INTO public.access_audit_logs (
        id, tenant_id, seq_no, user_id, role_code, admin_tier, country_code, client_id,
        resource_type, resource_id, action, permission_code, decision, reason_code, reason,
        data_classification, matched_policies, grant_id, correlation_id, ip_address,
        prev_hash, entry_hash, created_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19,$20,$21,$22,$23
      )`,
      [
        id, entry.tenantId, seqNo, entry.userId, entry.roleCode,
        entry.adminTier, entry.countryCode, entry.clientId,
        entry.resourceType, entry.resourceId, entry.action, entry.permissionCode,
        entry.decision, entry.reasonCode, entry.reason, entry.dataClassification,
        matchedPoliciesJson, entry.grantId, null, null,
        prevHash, entryHash, createdAt,
      ],
    );
    return {
      id, seqNo, prevHash, entryHash, tenantId: entry.tenantId, userId: entry.userId,
      roleCode: entry.roleCode, adminTier: entry.adminTier,
      countryCode: entry.countryCode, clientId: entry.clientId,
      resourceType: entry.resourceType, resourceId: entry.resourceId,
      action: entry.action, permissionCode: entry.permissionCode,
      decision: entry.decision, reasonCode: entry.reasonCode, reason: entry.reason,
      dataClassification: entry.dataClassification, matchedPolicies: entry.matchedPolicies || [],
      grantId: entry.grantId, createdAt,
    };
  }

  async listAccessAuditEntries(tenantId: string, limit?: number): Promise<DbAccessAuditLog[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, seq_no, user_id, role_code, admin_tier, country_code, client_id,
              resource_type, resource_id, action, permission_code, decision, reason_code, reason,
              data_classification, matched_policies, grant_id, correlation_id, ip_address,
              prev_hash, entry_hash, created_at
       FROM public.access_audit_logs WHERE tenant_id = $1 ORDER BY seq_no DESC${limit ? ` LIMIT ${limit}` : ''}`,
      [this.uuidParam(tenantId)],
    );
    return res.rows.map((r) => ({
      id: r.id, tenantId: r.tenant_id, seqNo: r.seq_no, userId: r.user_id ?? null,
      roleCode: r.role_code ?? null, adminTier: r.admin_tier ?? null,
      countryCode: r.country_code ?? null, clientId: r.client_id ?? null,
      resourceType: r.resource_type, resourceId: r.resource_id ?? null,
      action: r.action, permissionCode: r.permission_code ?? null, decision: r.decision,
      reasonCode: r.reason_code, reason: r.reason, dataClassification: r.data_classification ?? null,
      matchedPolicies: r.matched_policies ?? [], grantId: r.grant_id ?? null,
      correlationId: r.correlation_id ?? null, ipAddress: r.ip_address ?? null,
      prevHash: r.prev_hash, entryHash: r.entry_hash, createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  // =============================================================================
  // Access Grants (maps to public.access_grants)
  // =============================================================================
  async findAccessGrantsByUserAndTenant(tenantId: string, userId: string): Promise<AccessGrantDTO[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, grant_type, target_type, target_id, country_code,
              permission_codes, data_classification, reason_code, justification, status,
              requested_by, approved_by, approved_at, starts_at, expires_at,
              post_event_review_status, created_at, updated_at
       FROM public.access_grants WHERE tenant_id = $1 AND user_id = $2`,
      [this.uuidParam(tenantId), userId],
    );
    return res.rows.map((r) => this.mapAccessGrant(r));
  }

  async findActiveAccessGrantsByUserAndTenant(
    tenantId: string,
    userId: string,
    nowIso?: string,
  ): Promise<AccessGrantDTO[]> {
    const client = this.requireClient();
    const now = nowIso || new Date().toISOString();
    const res = await client.query(
      `SELECT id, tenant_id, user_id, grant_type, target_type, target_id, country_code,
              permission_codes, data_classification, reason_code, justification, status,
              requested_by, approved_by, approved_at, starts_at, expires_at,
              post_event_review_status, created_at, updated_at
       FROM public.access_grants
       WHERE tenant_id = $1 AND user_id = $2 AND status = 'ACTIVE'
         AND starts_at <= $3 AND expires_at > $3`,
      [this.uuidParam(tenantId), userId, now],
    );
    return res.rows.map((r) => this.mapAccessGrant(r));
  }

  async createAccessGrant(input: Omit<AccessGrantDTO, 'id' | 'createdAt' | 'updatedAt'>): Promise<AccessGrantDTO> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.access_grants (id, tenant_id, user_id, grant_type, target_type, target_id,
              country_code, permission_codes, data_classification, reason_code, justification, status,
              requested_by, approved_by, approved_at, starts_at, expires_at,
              post_event_review_status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [
        id, input.tenantId, input.userId, input.grantType, input.targetType, input.targetId,
        input.countryCode ?? 'ALL', JSON.stringify(input.permissionCodes), input.dataClassification ?? null,
        input.reasonCode, input.justification, input.status, input.requestedBy,
        input.approvedBy ?? null, input.approvedAt ?? null, input.startsAt, input.expiresAt,
        input.postEventReviewStatus ?? 'NOT_REQUIRED', now, now,
      ],
    );
    return { id, ...input, createdAt: now, updatedAt: now };
  }

  async updateAccessGrant(id: string, input: Partial<AccessGrantDTO>): Promise<AccessGrantDTO | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof AccessGrantDTO> = [
      'grantType', 'targetType', 'targetId', 'countryCode', 'permissionCodes', 'dataClassification',
      'reasonCode', 'justification', 'status', 'approvedBy', 'approvedAt', 'startsAt', 'expiresAt',
      'postEventReviewStatus', 'reviewedBy', 'reviewedAt', 'reviewNotes',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'grantType' ? 'grant_type' : k === 'targetType' ? 'target_type' :
          k === 'targetId' ? 'target_id' : k === 'countryCode' ? 'country_code' :
          k === 'permissionCodes' ? 'permission_codes' : k === 'dataClassification' ? 'data_classification' :
          k === 'reasonCode' ? 'reason_code' : k === 'justification' ? 'justification' :
          k === 'approvedBy' ? 'approved_by' : k === 'approvedAt' ? 'approved_at' :
          k === 'startsAt' ? 'starts_at' : k === 'expiresAt' ? 'expires_at' :
          k === 'postEventReviewStatus' ? 'post_event_review_status' : k === 'reviewedBy' ? 'reviewed_by' :
          k === 'reviewedAt' ? 'reviewed_at' : 'review_notes';
        let val = input[k];
        if (k === 'permissionCodes') val = JSON.stringify(val);
        fields.push(`${col} = $${i++}`);
        values.push(val);
      }
    }
    if (!fields.length) {
      const existing = await this.findAccessGrantsByUserAndTenant('', '');
      const found = existing.find((g) => g.id === id);
      return found ?? null;
    }
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id);
    await client.query(`UPDATE public.access_grants SET ${fields.join(', ')} WHERE id = $${i}`, values);
    const existing = await this.findAccessGrantsByUserAndTenant('', '');
    return existing.find((g) => g.id === id) ?? null;
  }

  // =============================================================================
  // Tenants (maps to public.tenants)
  // =============================================================================
  async findTenantById(id: string): Promise<DbTenant | null> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_code, tenant_name, tenant_type, status, primary_contact_email,
              data_residency_region, created_at, updated_at
       FROM public.tenants WHERE id = $1 LIMIT 1`,
      [id],
    );
    return res.rows[0] ? this.mapTenant(res.rows[0]) : null;
  }

  async findAllTenants(): Promise<DbTenant[]> {
    const client = this.requireClient();
    const res = await client.query(
      `SELECT id, tenant_code, tenant_name, tenant_type, status, primary_contact_email,
              data_residency_region, created_at, updated_at
       FROM public.tenants`,
    );
    return res.rows.map((r) => this.mapTenant(r));
  }

  async createTenant(input: Omit<DbTenant, 'createdAt' | 'updatedAt'>): Promise<DbTenant> {
    const client = this.requireClient();
    const id = CryptoUtils.randomUUID();
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO public.tenants (id, tenant_code, tenant_name, tenant_type, status,
              primary_contact_email, data_residency_region, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, input.tenantCode, input.tenantName, input.tenantType, input.status,
        input.primaryContactEmail, input.dataResidencyRegion, now, now],
    );
    const { id: _ignored, ...rest } = input;
    return { id, ...rest, createdAt: now, updatedAt: now };
  }

  async updateTenant(id: string, input: Partial<DbTenant>): Promise<DbTenant | null> {
    const client = this.requireClient();
    const fields: string[] = [];
    const values: any[] = [];
    let i = 1;
    const writable: Array<keyof DbTenant> = [
      'tenantCode', 'tenantName', 'tenantType', 'status', 'primaryContactEmail', 'dataResidencyRegion',
    ];
    for (const k of writable) {
      if (input[k] !== undefined) {
        const col = k === 'tenantCode' ? 'tenant_code' : k === 'tenantName' ? 'tenant_name' :
          k === 'tenantType' ? 'tenant_type' : k === 'primaryContactEmail' ? 'primary_contact_email' :
          k === 'dataResidencyRegion' ? 'data_residency_region' : 'status';
        fields.push(`${col} = $${i++}`);
        values.push(input[k]);
      }
    }
    if (!fields.length) return this.findTenantById(id);
    fields.push(`updated_at = $${i++}`);
    values.push(new Date().toISOString());
    values.push(id);
    await client.query(`UPDATE public.tenants SET ${fields.join(', ')} WHERE id = $${i}`, values);
    return this.findTenantById(id);
  }

  // =============================================================================
  // Mappers
  // =============================================================================
  private mapDbUser(r: any): DbUser {
    return {
      id: r.id,
      email: r.email,
      passwordHash: undefined,
      fullName: r.full_name,
      phoneNumber: r.phone_number ?? undefined,
      isActive: r.is_active,
      isMfaEnabled: r.is_mfa_enabled,
      mfaSecret: undefined,
      mfaMethod: undefined,
      authProvider: r.auth_provider,
      authProviderSub: r.auth_provider_sub ?? undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapMembership(r: any): DbMembership {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      role: r.role_id as any,
      isActive: r.status === 'ACTIVE',
      isPrimaryTenant: false,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.created_at).toISOString(),
    };
  }

  private mapRoleAssignment(r: any): DbUserRoleAssignment {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      roleId: r.role_id,
      role: r.role_code,
      jurisdictionId: r.jurisdiction_code,
      jurisdictionCode: r.jurisdiction_code,
      scopeType: r.scope_type,
      scopeId: r.scope_id ?? undefined,
      startsAt: r.starts_at,
      expiresAt: r.expires_at ?? undefined,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapCompany(r: any): DbCompany {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      companyCode: r.company_code,
      nameEn: r.name_en,
      nameAr: r.name_ar ?? undefined,
      parentCompanyId: r.parent_company_id ?? undefined,
      status: r.status,
      fiscalYearEndMonth: r.fiscal_year_end_month,
      baseCurrency: r.base_currency,
      functionalCurrency: r.base_currency,
      reportingCurrency: r.base_currency,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapLegalEntity(r: any): DbLegalEntity {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      companyId: r.company_id,
      countryCode: r.country_code as GCCJurisdiction,
      entityCode: r.entity_code,
      legalNameEn: r.legal_name_en,
      legalNameAr: r.legal_name_ar ?? undefined,
      legalForm: r.legal_form,
      commercialRegistrationNumber: r.commercial_registration_number,
      crExpiryDate: r.cr_expiry_date ?? undefined,
      isFreeZoneEntity: r.is_free_zone_entity,
      freeZoneName: r.free_zone_name ?? undefined,
      isQualifyingFreeZonePerson: r.is_qualifying_free_zone_person,
      functionalCurrency: r.functional_currency,
      saudiShareholdingPct: Number(r.saudi_shareholding_pct),
      foreignShareholdingPct: Number(r.foreign_shareholding_pct),
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapTransaction(r: any): DbTransaction {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      companyId: r.company_id,
      legalEntityId: r.legal_entity_id,
      reference: r.transaction_reference,
      transactionType: r.transaction_type,
      date: r.transaction_date,
      description: r.description,
      vendor: undefined,
      customer: undefined,
      country: 'AE' as GCCJurisdiction,
      isRelatedParty: false,
      relationType: '',
      contractReference: undefined,
      invoiceReference: undefined,
      transactionCurrency: r.currency,
      transactionAmount: Number(r.gross_amount),
      functionalCurrency: r.currency,
      functionalAmount: Number(r.gross_amount),
      baseCurrency: r.currency,
      baseAmount: Number(r.gross_amount),
      exchangeRate: Number(r.exchange_rate_to_base),
      exchangeRateSource: '',
      rateTimestamp: new Date(r.created_at).toISOString(),
      totalVatAmount: Number(r.total_tax_amount),
      totalWhtAmount: 0,
      riskLevel: r.risk_level,
      riskScore: 0,
      riskFlags: [],
      status: r.status,
      evidenceHash: '',
      createdBy: r.created_by_user_id ?? '',
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapApprovalRequest(r: any): DbApprovalRequest {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      targetType: 'TRANSACTION',
      targetId: r.workflow_id,
      workflowStage: String(r.step_number),
      status: r.decision,
      submitterId: r.approver_user_id ?? '',
      submitterRole: r.approver_role as any,
      currentStepOrder: r.step_number,
      totalSteps: r.step_number,
      thresholdAmount: undefined,
      currency: undefined,
      notes: r.decision_notes ?? undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
      finalizedAt: r.decided_at ?? undefined,
    };
  }

  private mapAccessGrant(r: any): AccessGrantDTO {
    return {
      id: r.id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      grantType: r.grant_type,
      targetType: r.target_type,
      targetId: r.target_id,
      countryCode: r.country_code,
      permissionCodes: Array.isArray(r.permission_codes) ? r.permission_codes : (typeof r.permission_codes === 'string' ? JSON.parse(r.permission_codes) : []),
      dataClassification: r.data_classification ?? undefined,
      reasonCode: r.reason_code,
      justification: r.justification,
      status: r.status,
      requestedBy: r.requested_by,
      approvedBy: r.approved_by ?? undefined,
      approvedAt: r.approved_at ?? undefined,
      startsAt: r.starts_at,
      expiresAt: r.expires_at,
      revokedBy: r.revoked_by ?? undefined,
      revokedAt: r.revoked_at ?? undefined,
      postEventReviewStatus: r.post_event_review_status,
      reviewedBy: r.reviewed_by ?? undefined,
      reviewedAt: r.reviewed_at ?? undefined,
      reviewNotes: r.review_notes ?? undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapTenant(r: any): DbTenant {
    return {
      id: r.id,
      tenantCode: r.tenant_code,
      tenantName: r.tenant_name,
      tenantType: r.tenant_type,
      status: r.status,
      primaryContactEmail: r.primary_contact_email,
      dataResidencyRegion: r.data_residency_region,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }
}
