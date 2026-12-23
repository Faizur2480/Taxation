import { Router, Response } from 'express';
import crypto from 'crypto';
import {
  SqlitePlatformStore,
  decimalToMinor,
  minorToDecimalString,
  sha256Hex,
} from '../../persistence/SqlitePlatformStore';
import type { EnterpriseAuthUser } from './enterprise.router';

const VALID_GCC_COUNTRIES = new Set(['AE', 'SA', 'QA', 'BH', 'OM', 'KW']);
const CLIENT_LIFECYCLE_STAGES = new Set(['PROSPECT', 'ONBOARDING', 'ACTIVE', 'REVIEW', 'OFFBOARDED', 'ARCHIVED']);
const CASE_STATUSES = new Set(['OPEN', 'IN_PROGRESS', 'PENDING_CLIENT', 'ESCALATED', 'RESOLVED', 'CLOSED']);
const KYC_STATUSES = new Set(['PENDING', 'IN_REVIEW', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'EXPIRED']);
const KYC_RISK_RATINGS = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const ENGAGEMENT_TYPES = new Set([
  'CORPORATE_TAX',
  'VAT',
  'TAX_REGISTRATION',
  'TAX_RETURN',
  'TAX_FILING',
  'ADVISORY',
  'TRANSFER_PRICING',
  'HEALTH_CHECK',
  'AUDIT_ASSESSMENT',
  'REPRESENTATION',
  'OTHER',
]);
const FEE_STRUCTURES = new Set(['FIXED', 'TIME_BASED', 'MILESTONE', 'RETAINER']);
const ENGAGEMENT_STATUSES = new Set(['DRAFT', 'ACTIVE', 'IN_REVIEW', 'COMPLETED', 'ARCHIVED']);

function buildDefaultKycChecklist(countryCode: string) {
  return [
    { id: 'kyc-cr', label: `Commercial Registration / Trade License (${countryCode})`, category: 'CORPORATE', completed: false, evidenceNote: '' },
    { id: 'kyc-trn', label: 'Tax Registration Certificate (VAT / CIT)', category: 'TAX_IDENTITY', completed: false, evidenceNote: '' },
    { id: 'kyc-ubo', label: 'Ultimate Beneficial Ownership (UBO) Declaration', category: 'OWNERSHIP', completed: false, evidenceNote: '' },
    { id: 'kyc-id', label: 'Authorized Signatory Passport / National ID', category: 'IDENTITY', completed: false, evidenceNote: '' },
    { id: 'kyc-aml', label: 'AML / Sanctions Screening & Risk Assessment', category: 'AML', completed: false, evidenceNote: '' },
  ];
}
const REG_STAGES = ['DETECTED', 'ANALYSED', 'REVIEWED', 'APPROVED', 'PUBLISHED'] as const;
type RegStage = (typeof REG_STAGES)[number];

const NOTIFICATION_TEMPLATES: Record<string, { titleEn: string; titleAr: string; category: string; urgency: string }> = {
  TAX_FILING_DUE: {
    titleEn: 'Tax Filing Deadline Approaching',
    titleAr: 'اقتراب موعد تقديم الإقرار الضريبي',
    category: 'TAX_DEADLINE',
    urgency: 'HIGH',
  },
  REGULATORY_PUBLISHED: {
    titleEn: 'Approved Regulatory Update Published',
    titleAr: 'نشر تحديث تنظيمي معتمد',
    category: 'REGULATORY_CHANGE',
    urgency: 'NORMAL',
  },
  APPROVAL_REQUIRED: {
    titleEn: 'Approval Action Required',
    titleAr: 'مطلوب اتخاذ إجراء اعتماد',
    category: 'APPROVAL_REQUEST',
    urgency: 'HIGH',
  },
  HIGH_RISK_ALERT: {
    titleEn: 'High-Risk Transaction Flagged',
    titleAr: 'تم رصد معاملة عالية المخاطر',
    category: 'HIGH_RISK_TRANSACTION',
    urgency: 'CRITICAL',
  },
};

function handleError(res: Response, err: any) {
  const statusCode = Number(err?.statusCode || 500);
  const code = err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message = statusCode >= 500 && !err?.code ? 'Unexpected server error' : String(err?.message || 'Request failed');
  res.status(statusCode).json({ success: false, error: { code, message, statusCode } });
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function registerOperationsRoutes(
  router: Router,
  store: SqlitePlatformStore,
  requirePerm: (perm: string) => any
): void {
  // =========================================================================
  // MODULE 10: CLIENT OPERATIONS (PROFILES, LIFECYCLE, CASES, REPORTING)
  // =========================================================================
  router.get('/clients', requirePerm('company.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const stage = req.query.stage ? String(req.query.stage).toUpperCase() : null;
      const country = req.query.country ? String(req.query.country).toUpperCase() : null;
      const rows = store.db
        .prepare(
          `SELECT c.*,
             (SELECT COUNT(*) FROM e2e_client_cases cc WHERE cc.client_id = c.id AND cc.tenant_id = c.tenant_id AND cc.status NOT IN ('RESOLVED','CLOSED')) AS open_case_count,
             (SELECT COUNT(*) FROM e2e_engagements eng WHERE eng.client_id = c.id AND eng.tenant_id = c.tenant_id) AS engagement_count,
             k.status AS kyc_status,
             k.risk_rating AS kyc_risk_rating
           FROM e2e_clients c
           LEFT JOIN e2e_client_kyc k ON k.client_id = c.id AND k.tenant_id = c.tenant_id
           WHERE c.tenant_id = ?
             AND (? IS NULL OR c.lifecycle_stage = ?)
             AND (? IS NULL OR c.country_code = ?)
           ORDER BY c.updated_at DESC`
        )
        .all(u.tenantId, stage, stage, country, country) as any[];

      const clients = rows.map((r) => ({
        id: r.id,
        clientCode: r.client_code,
        legalNameEn: r.legal_name_en,
        legalNameAr: r.legal_name_ar,
        countryCode: r.country_code,
        taxRegistrationNumber: r.tax_registration_number,
        industrySector: r.industry_sector,
        primaryContactName: r.primary_contact_name,
        primaryContactEmail: r.primary_contact_email,
        lifecycleStage: r.lifecycle_stage,
        riskTier: r.risk_tier,
        assignedManagerId: r.assigned_manager_id,
        serviceScope: safeJsonParse<string[]>(r.service_scope_json, []),
        notes: r.notes,
        openCaseCount: Number(r.open_case_count || 0),
        engagementCount: Number(r.engagement_count || 0),
        kycStatus: r.kyc_status || 'PENDING',
        kycRiskRating: r.kyc_risk_rating || r.risk_tier || 'LOW',
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
      res.json({ success: true, data: { clients } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/clients', requirePerm('company.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const clientCode = String(req.body?.clientCode || '').trim().toUpperCase();
      const legalNameEn = String(req.body?.legalNameEn || '').trim();
      const legalNameAr = req.body?.legalNameAr ? String(req.body.legalNameAr).trim() : null;
      const countryCode = String(req.body?.countryCode || 'AE').trim().toUpperCase();
      const taxRegistrationNumber = req.body?.taxRegistrationNumber ? String(req.body.taxRegistrationNumber).trim() : null;
      const industrySector = req.body?.industrySector ? String(req.body.industrySector).trim() : null;
      const primaryContactName = req.body?.primaryContactName ? String(req.body.primaryContactName).trim() : null;
      const primaryContactEmail = req.body?.primaryContactEmail ? String(req.body.primaryContactEmail).trim().toLowerCase() : null;
      const riskTier = ['LOW', 'MEDIUM', 'HIGH'].includes(String(req.body?.riskTier || 'LOW').toUpperCase())
        ? String(req.body?.riskTier || 'LOW').toUpperCase()
        : 'LOW';
      const serviceScope = Array.isArray(req.body?.serviceScope)
        ? req.body.serviceScope.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 20)
        : [];
      const notes = req.body?.notes ? String(req.body.notes).trim() : null;

      if (!clientCode || !legalNameEn) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'clientCode and legalNameEn are required.' };
      }
      if (!VALID_GCC_COUNTRIES.has(countryCode)) {
        throw { statusCode: 400, code: 'INVALID_COUNTRY', message: 'countryCode must be one of AE, SA, QA, BH, OM, KW.' };
      }

      const assignedManagerId = req.body?.assignedManagerId ? String(req.body.assignedManagerId).trim() : u.id;
      const mgrMember = store.db
        .prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`)
        .get(u.tenantId, assignedManagerId) as any;
      if (!mgrMember) {
        throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'assignedManagerId must be an active member of this tenant.' };
      }

      const id = `cli-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_clients (
            id, tenant_id, client_code, legal_name_en, legal_name_ar, country_code, tax_registration_number,
            industry_sector, primary_contact_name, primary_contact_email, lifecycle_stage, risk_tier,
            assigned_manager_id, service_scope_json, notes, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ONBOARDING', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id, u.tenantId, clientCode, legalNameEn, legalNameAr, countryCode, taxRegistrationNumber,
          industrySector, primaryContactName, primaryContactEmail, riskTier, assignedManagerId,
          JSON.stringify(serviceScope), notes, u.id, now, now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'CLIENT_ONBOARDED', 'CLIENT', id, { clientCode, countryCode, riskTier });
      res.status(201).json({
        success: true,
        data: { id, clientCode, legalNameEn, legalNameAr, countryCode, lifecycleStage: 'ONBOARDING', riskTier, assignedManagerId, serviceScope, createdAt: now },
      });
    } catch (err: any) {
      if (String(err?.message || '').includes('UNIQUE')) {
        return handleError(res, { statusCode: 409, code: 'DUPLICATE_CLIENT_CODE', message: 'A client with this clientCode already exists in your organization.' });
      }
      handleError(res, err);
    }
  });

  router.post('/clients/:id/lifecycle', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const client = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const stage = String(req.body?.lifecycleStage || '').toUpperCase();
      if (!CLIENT_LIFECYCLE_STAGES.has(stage)) {
        throw { statusCode: 400, code: 'INVALID_LIFECYCLE_STAGE', message: `Invalid lifecycle stage '${stage}'.` };
      }
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_clients SET lifecycle_stage = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(stage, now, client.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'CLIENT_LIFECYCLE_UPDATED', 'CLIENT', client.id, { from: client.lifecycle_stage, to: stage });
      res.json({ success: true, data: { id: client.id, lifecycleStage: stage, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/clients/:id/cases', requirePerm('company.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const client = store.db.prepare(`SELECT id FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId);
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const rows = store.db
        .prepare(`SELECT * FROM e2e_client_cases WHERE tenant_id = ? AND client_id = ? ORDER BY updated_at DESC`)
        .all(u.tenantId, req.params.id) as any[];
      res.json({
        success: true,
        data: {
          cases: rows.map((r) => ({
            id: r.id,
            clientId: r.client_id,
            caseNumber: r.case_number,
            title: r.title,
            category: r.category,
            jurisdiction: r.jurisdiction,
            priority: r.priority,
            status: r.status,
            assignedToUserId: r.assigned_to_user_id,
            dueDate: r.due_date,
            resolutionNote: r.resolution_note,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/clients/:id/cases', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const client = store.db.prepare(`SELECT id, country_code FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };

      const title = String(req.body?.title || '').trim();
      const category = String(req.body?.category || 'VAT_FILING').trim().toUpperCase();
      const jurisdiction = String(req.body?.jurisdiction || client.country_code || 'AE').trim().toUpperCase();
      const priority = ['LOW', 'NORMAL', 'HIGH', 'CRITICAL'].includes(String(req.body?.priority || 'NORMAL').toUpperCase())
        ? String(req.body?.priority || 'NORMAL').toUpperCase()
        : 'NORMAL';
      const dueDate = req.body?.dueDate ? String(req.body.dueDate).trim() : null;
      if (!title) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Case title is required.' };
      if (!VALID_GCC_COUNTRIES.has(jurisdiction)) {
        throw { statusCode: 400, code: 'INVALID_JURISDICTION', message: 'Invalid GCC jurisdiction.' };
      }
      const assignedTo = req.body?.assignedToUserId ? String(req.body.assignedToUserId).trim() : u.id;
      const member = store.db
        .prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`)
        .get(u.tenantId, assignedTo);
      if (!member) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'Assignee must belong to this tenant.' };

      const id = `cas-${crypto.randomUUID()}`;
      const caseNumber = `CASE-${jurisdiction}-${Date.now().toString().slice(-6)}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_client_cases (
            id, tenant_id, client_id, case_number, title, category, jurisdiction, priority,
            status, assigned_to_user_id, due_date, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)`
        )
        .run(id, u.tenantId, client.id, caseNumber, title, category, jurisdiction, priority, assignedTo, dueDate, u.id, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'CLIENT_CASE_CREATED', 'CLIENT_CASE', id, { clientId: client.id, caseNumber, category, priority });
      res.status(201).json({
        success: true,
        data: { id, clientId: client.id, caseNumber, title, category, jurisdiction, priority, status: 'OPEN', assignedToUserId: assignedTo, dueDate, createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/client-cases/:caseId/transition', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const c = store.db.prepare(`SELECT * FROM e2e_client_cases WHERE id = ? AND tenant_id = ?`).get(req.params.caseId, u.tenantId) as any;
      if (!c) throw { statusCode: 404, code: 'CASE_NOT_FOUND', message: 'Client case not found.' };
      const status = String(req.body?.status || '').toUpperCase();
      if (!CASE_STATUSES.has(status)) {
        throw { statusCode: 400, code: 'INVALID_CASE_STATUS', message: `Unsupported case status '${status}'.` };
      }
      const note = req.body?.resolutionNote ? String(req.body.resolutionNote).trim() : null;
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_client_cases SET status = ?, resolution_note = COALESCE(?, resolution_note), updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(status, note, now, c.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, `CLIENT_CASE_${status}`, 'CLIENT_CASE', c.id, { from: c.status, to: status });
      res.json({ success: true, data: { id: c.id, status, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/clients/operations/summary', requirePerm('company.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const byStage = store.db
        .prepare(`SELECT lifecycle_stage, COUNT(*) AS count FROM e2e_clients WHERE tenant_id = ? GROUP BY lifecycle_stage`)
        .all(u.tenantId) as Array<{ lifecycle_stage: string; count: number }>;
      const byCaseStatus = store.db
        .prepare(`SELECT status, COUNT(*) AS count FROM e2e_client_cases WHERE tenant_id = ? GROUP BY status`)
        .all(u.tenantId) as Array<{ status: string; count: number }>;
      const highRiskClients = (
        store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_clients WHERE tenant_id = ? AND risk_tier = 'HIGH'`).get(u.tenantId) as { cnt: number }
      ).cnt;
      res.json({
        success: true,
        data: {
          clientsByStage: Object.fromEntries(byStage.map((r) => [r.lifecycle_stage, Number(r.count)])),
          casesByStatus: Object.fromEntries(byCaseStatus.map((r) => [r.status, Number(r.count)])),
          highRiskClients,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // A2: CLIENT DETAIL, KYC/AML DUE DILIGENCE & ENGAGEMENT MANAGEMENT
  // =========================================================================
  router.get('/clients/:id', requirePerm('company.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const r = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!r) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const kyc = store.db.prepare(`SELECT * FROM e2e_client_kyc WHERE client_id = ? AND tenant_id = ?`).get(r.id, u.tenantId) as any;
      const engagements = store.db
        .prepare(`SELECT * FROM e2e_engagements WHERE client_id = ? AND tenant_id = ? ORDER BY updated_at DESC`)
        .all(r.id, u.tenantId) as any[];
      res.json({
        success: true,
        data: {
          client: {
            id: r.id,
            clientCode: r.client_code,
            legalNameEn: r.legal_name_en,
            legalNameAr: r.legal_name_ar,
            countryCode: r.country_code,
            taxRegistrationNumber: r.tax_registration_number,
            industrySector: r.industry_sector,
            primaryContactName: r.primary_contact_name,
            primaryContactEmail: r.primary_contact_email,
            lifecycleStage: r.lifecycle_stage,
            riskTier: r.risk_tier,
            assignedManagerId: r.assigned_manager_id,
            serviceScope: safeJsonParse<string[]>(r.service_scope_json, []),
            notes: r.notes,
            kycStatus: kyc?.status || 'PENDING',
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          },
          kyc: kyc
            ? {
                id: kyc.id,
                clientId: kyc.client_id,
                countryCode: kyc.country_code,
                status: kyc.status,
                riskRating: kyc.risk_rating,
                checklist: safeJsonParse(kyc.checklist_json, []),
                uboInfo: safeJsonParse(kyc.ubo_info_json, []),
                assignedReviewerId: kyc.assigned_reviewer_id,
                reviewedBy: kyc.reviewed_by,
                reviewDecisionNote: kyc.review_decision_note,
                reviewedAt: kyc.reviewed_at,
                expiresAt: kyc.expires_at,
                updatedAt: kyc.updated_at,
              }
            : null,
          engagementsCount: engagements.length,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/clients/:id', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const existing = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!existing) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const legalNameEn = req.body?.legalNameEn !== undefined ? String(req.body.legalNameEn).trim() : existing.legal_name_en;
      const primaryContactName = req.body?.primaryContactName !== undefined ? String(req.body.primaryContactName).trim() : existing.primary_contact_name;
      const primaryContactEmail = req.body?.primaryContactEmail !== undefined ? String(req.body.primaryContactEmail).trim().toLowerCase() : existing.primary_contact_email;
      const riskTier = req.body?.riskTier && KYC_RISK_RATINGS.has(String(req.body.riskTier).toUpperCase())
        ? String(req.body.riskTier).toUpperCase()
        : existing.risk_tier;
      const notes = req.body?.notes !== undefined ? String(req.body.notes).trim() : existing.notes;
      let assignedManagerId = existing.assigned_manager_id;
      if (req.body?.assignedManagerId) {
        const mgr = store.db
          .prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`)
          .get(u.tenantId, String(req.body.assignedManagerId).trim());
        if (!mgr) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'assignedManagerId must be an active member of this tenant.' };
        assignedManagerId = String(req.body.assignedManagerId).trim();
      }
      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_clients SET legal_name_en = ?, primary_contact_name = ?, primary_contact_email = ?, risk_tier = ?, assigned_manager_id = ?, notes = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(legalNameEn, primaryContactName, primaryContactEmail, riskTier, assignedManagerId, notes, now, existing.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'CLIENT_UPDATED', 'CLIENT', existing.id, { riskTier, assignedManagerId });
      res.json({ success: true, data: { id: existing.id, legalNameEn, riskTier, assignedManagerId, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/clients/:id/kyc', requirePerm('company.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const client = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const kyc = store.db.prepare(`SELECT * FROM e2e_client_kyc WHERE client_id = ? AND tenant_id = ?`).get(client.id, u.tenantId) as any;
      if (!kyc) {
        return res.json({
          success: true,
          data: {
            id: null,
            clientId: client.id,
            countryCode: client.country_code,
            status: 'PENDING',
            riskRating: client.risk_tier || 'LOW',
            checklist: buildDefaultKycChecklist(client.country_code),
            uboInfo: [],
            assignedReviewerId: null,
            reviewedBy: null,
            reviewDecisionNote: null,
            reviewedAt: null,
            expiresAt: null,
          },
        });
      }
      res.json({
        success: true,
        data: {
          id: kyc.id,
          clientId: kyc.client_id,
          countryCode: kyc.country_code,
          status: kyc.status,
          riskRating: kyc.risk_rating,
          checklist: safeJsonParse(kyc.checklist_json, []),
          uboInfo: safeJsonParse(kyc.ubo_info_json, []),
          assignedReviewerId: kyc.assigned_reviewer_id,
          reviewedBy: kyc.reviewed_by,
          reviewDecisionNote: kyc.review_decision_note,
          reviewedAt: kyc.reviewed_at,
          expiresAt: kyc.expires_at,
          updatedAt: kyc.updated_at,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.put('/clients/:id/kyc', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const client = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const existing = store.db.prepare(`SELECT * FROM e2e_client_kyc WHERE client_id = ? AND tenant_id = ?`).get(client.id, u.tenantId) as any;
      const riskRating = req.body?.riskRating && KYC_RISK_RATINGS.has(String(req.body.riskRating).toUpperCase())
        ? String(req.body.riskRating).toUpperCase()
        : existing?.risk_rating || client.risk_tier || 'LOW';
      const checklist = Array.isArray(req.body?.checklist)
        ? req.body.checklist
        : existing
          ? safeJsonParse(existing.checklist_json, buildDefaultKycChecklist(client.country_code))
          : buildDefaultKycChecklist(client.country_code);
      const uboInfo = Array.isArray(req.body?.uboInfo)
        ? req.body.uboInfo
        : existing
          ? safeJsonParse(existing.ubo_info_json, [])
          : [];
      const requestedStatus = req.body?.status ? String(req.body.status).toUpperCase() : null;
      const nextStatus = requestedStatus && ['PENDING', 'IN_REVIEW'].includes(requestedStatus)
        ? requestedStatus
        : existing?.status === 'APPROVED'
          ? 'APPROVED'
          : 'IN_REVIEW';

      let assignedReviewerId = existing?.assigned_reviewer_id || null;
      if (req.body?.assignedReviewerId) {
        const rev = store.db
          .prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`)
          .get(u.tenantId, String(req.body.assignedReviewerId).trim());
        if (!rev) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'assignedReviewerId must belong to this tenant.' };
        assignedReviewerId = String(req.body.assignedReviewerId).trim();
      }
      const now = new Date().toISOString();
      const kycId = existing?.id || `kyc-${crypto.randomUUID()}`;
      if (existing) {
        store.db
          .prepare(
            `UPDATE e2e_client_kyc SET status = ?, risk_rating = ?, checklist_json = ?, ubo_info_json = ?, assigned_reviewer_id = ?, updated_at = ?
             WHERE id = ? AND tenant_id = ?`
          )
          .run(nextStatus, riskRating, JSON.stringify(checklist), JSON.stringify(uboInfo), assignedReviewerId, now, existing.id, u.tenantId);
      } else {
        store.db
          .prepare(
            `INSERT INTO e2e_client_kyc (
              id, tenant_id, client_id, country_code, status, risk_rating, checklist_json, ubo_info_json,
              assigned_reviewer_id, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(kycId, u.tenantId, client.id, client.country_code, nextStatus, riskRating, JSON.stringify(checklist), JSON.stringify(uboInfo), assignedReviewerId, u.id, now, now);
      }
      store.appendAudit(u.tenantId, u.id, u.role, 'CLIENT_KYC_UPDATED', 'CLIENT_KYC', kycId, { clientId: client.id, status: nextStatus, riskRating });
      res.json({
        success: true,
        data: { id: kycId, clientId: client.id, countryCode: client.country_code, status: nextStatus, riskRating, checklist, uboInfo, assignedReviewerId, updatedAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/clients/:id/kyc/decision', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const client = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      const decision = String(req.body?.decision || '').toUpperCase();
      if (!KYC_STATUSES.has(decision) || !['APPROVED', 'REJECTED', 'INFO_REQUESTED'].includes(decision)) {
        throw { statusCode: 400, code: 'INVALID_KYC_DECISION', message: 'decision must be APPROVED, REJECTED, or INFO_REQUESTED.' };
      }
      const note = req.body?.reviewDecisionNote ? String(req.body.reviewDecisionNote).trim() : null;
      const expiresAt = req.body?.expiresAt
        ? String(req.body.expiresAt).trim()
        : decision === 'APPROVED'
          ? new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10)
          : null;
      const now = new Date().toISOString();
      const existing = store.db.prepare(`SELECT * FROM e2e_client_kyc WHERE client_id = ? AND tenant_id = ?`).get(client.id, u.tenantId) as any;
      const kycId = existing?.id || `kyc-${crypto.randomUUID()}`;

      store.runInTransaction(() => {
        if (existing) {
          store.db
            .prepare(
              `UPDATE e2e_client_kyc SET status = ?, reviewed_by = ?, review_decision_note = ?, reviewed_at = ?, expires_at = COALESCE(?, expires_at), updated_at = ?
               WHERE id = ? AND tenant_id = ?`
            )
            .run(decision, u.id, note, now, expiresAt, now, existing.id, u.tenantId);
        } else {
          store.db
            .prepare(
              `INSERT INTO e2e_client_kyc (
                id, tenant_id, client_id, country_code, status, risk_rating, checklist_json, ubo_info_json,
                reviewed_by, review_decision_note, reviewed_at, expires_at, created_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(kycId, u.tenantId, client.id, client.country_code, decision, client.risk_tier || 'LOW', JSON.stringify(buildDefaultKycChecklist(client.country_code)), u.id, note, now, expiresAt, u.id, now, now);
        }
        if (decision === 'APPROVED' && client.lifecycle_stage === 'ONBOARDING') {
          store.db.prepare(`UPDATE e2e_clients SET lifecycle_stage = 'ACTIVE', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, client.id, u.tenantId);
        }
      });

      store.appendAudit(u.tenantId, u.id, u.role, `CLIENT_KYC_${decision}`, 'CLIENT_KYC', kycId, { clientId: client.id, decision, expiresAt });
      res.json({ success: true, data: { id: kycId, clientId: client.id, status: decision, reviewedBy: u.id, reviewDecisionNote: note, reviewedAt: now, expiresAt } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/engagements', requirePerm('company.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const clientId = req.query.clientId ? String(req.query.clientId).trim() : null;
      const countryCode = req.query.countryCode ? String(req.query.countryCode).trim().toUpperCase() : null;
      const status = req.query.status ? String(req.query.status).trim().toUpperCase() : null;
      const rows = store.db
        .prepare(
          `SELECT e.*, c.client_code, c.legal_name_en AS client_name_en, c.legal_name_ar AS client_name_ar,
                  p.full_name AS partner_name, m.full_name AS manager_name
           FROM e2e_engagements e
           JOIN e2e_clients c ON c.id = e.client_id AND c.tenant_id = e.tenant_id
           LEFT JOIN e2e_users p ON p.id = e.partner_id
           LEFT JOIN e2e_users m ON m.id = e.manager_id
           WHERE e.tenant_id = ?
             AND (? IS NULL OR e.client_id = ?)
             AND (? IS NULL OR e.country_code = ?)
             AND (? IS NULL OR e.status = ?)
           ORDER BY e.updated_at DESC`
        )
        .all(u.tenantId, clientId, clientId, countryCode, countryCode, status, status) as any[];

      const engagements = rows.map((r) => ({
        id: r.id,
        clientId: r.client_id,
        clientCode: r.client_code,
        clientNameEn: r.client_name_en,
        clientNameAr: r.client_name_ar,
        legalEntityId: r.legal_entity_id,
        engagementNumber: r.engagement_number,
        title: r.title,
        engagementType: r.engagement_type,
        countryCode: r.country_code,
        taxScope: safeJsonParse<string[]>(r.tax_scope_json, []),
        serviceDescription: r.service_description,
        feeStructure: r.fee_structure,
        budgetMinor: Number(r.budget_minor || 0),
        currencyCode: r.currency_code,
        partnerId: r.partner_id,
        partnerName: r.partner_name || null,
        managerId: r.manager_id,
        managerName: r.manager_name || null,
        specialistIds: safeJsonParse<string[]>(r.specialist_ids_json, []),
        startDate: r.start_date,
        endDate: r.end_date,
        status: r.status,
        deliverables: safeJsonParse(r.deliverables_json, []),
        milestones: safeJsonParse(r.milestones_json, []),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
      res.json({ success: true, data: { engagements } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/engagements', requirePerm('company.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const clientId = String(req.body?.clientId || '').trim();
      const title = String(req.body?.title || '').trim();
      if (!clientId || !title) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'clientId and title are required.' };
      }
      const client = store.db.prepare(`SELECT * FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(clientId, u.tenantId) as any;
      if (!client) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found in your organization.' };

      const legalEntityId = req.body?.legalEntityId ? String(req.body.legalEntityId).trim() : null;
      if (legalEntityId) {
        store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      }

      const engagementType = String(req.body?.engagementType || 'VAT').trim().toUpperCase();
      if (!ENGAGEMENT_TYPES.has(engagementType)) {
        throw { statusCode: 400, code: 'INVALID_ENGAGEMENT_TYPE', message: `Unsupported engagementType '${engagementType}'.` };
      }
      const countryCode = String(req.body?.countryCode || client.country_code || 'AE').trim().toUpperCase();
      if (!VALID_GCC_COUNTRIES.has(countryCode)) {
        throw { statusCode: 400, code: 'INVALID_COUNTRY', message: 'countryCode must be one of AE, SA, QA, BH, OM, KW.' };
      }
      const feeStructure = FEE_STRUCTURES.has(String(req.body?.feeStructure || 'FIXED').toUpperCase())
        ? String(req.body?.feeStructure || 'FIXED').toUpperCase()
        : 'FIXED';
      const budgetMinor = Math.max(0, Math.round(Number(req.body?.budgetMinor || 0)));
      const currencyCode = String(req.body?.currencyCode || 'AED').trim().toUpperCase();
      const taxScope = Array.isArray(req.body?.taxScope) ? req.body.taxScope.map((s: any) => String(s).trim()).filter(Boolean) : [engagementType];
      const serviceDescription = req.body?.serviceDescription ? String(req.body.serviceDescription).trim() : null;

      const validateMember = (userId: string | null) => {
        if (!userId) return null;
        const m = store.db.prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`).get(u.tenantId, userId);
        if (!m) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: `Team member '${userId}' is not an active member of this tenant.` };
        return userId;
      };
      const partnerId = validateMember(req.body?.partnerId ? String(req.body.partnerId).trim() : null);
      const managerId = validateMember(req.body?.managerId ? String(req.body.managerId).trim() : u.id);
      const specialistIds = Array.isArray(req.body?.specialistIds)
        ? req.body.specialistIds.map((id: any) => validateMember(String(id).trim())).filter(Boolean)
        : [];

      const id = `eng-${crypto.randomUUID()}`;
      const engagementNumber = `ENG-${countryCode}-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const now = new Date().toISOString();
      const status = req.body?.status && ENGAGEMENT_STATUSES.has(String(req.body.status).toUpperCase())
        ? String(req.body.status).toUpperCase()
        : 'ACTIVE';

      store.db
        .prepare(
          `INSERT INTO e2e_engagements (
            id, tenant_id, client_id, legal_entity_id, engagement_number, title, engagement_type,
            country_code, tax_scope_json, service_description, fee_structure, budget_minor, currency_code,
            partner_id, manager_id, specialist_ids_json, start_date, end_date, status,
            deliverables_json, milestones_json, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id, u.tenantId, client.id, legalEntityId, engagementNumber, title, engagementType,
          countryCode, JSON.stringify(taxScope), serviceDescription, feeStructure, budgetMinor, currencyCode,
          partnerId, managerId, JSON.stringify(specialistIds),
          req.body?.startDate || now.slice(0, 10), req.body?.endDate || null, status,
          JSON.stringify(Array.isArray(req.body?.deliverables) ? req.body.deliverables : []),
          JSON.stringify(Array.isArray(req.body?.milestones) ? req.body.milestones : []),
          u.id, now, now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'ENGAGEMENT_CREATED', 'ENGAGEMENT', id, { clientId: client.id, engagementNumber, engagementType, partnerId, managerId, specialistIds });
      res.status(201).json({
        success: true,
        data: {
          id,
          clientId: client.id,
          legalEntityId,
          engagementNumber,
          title,
          engagementType,
          countryCode,
          taxScope,
          feeStructure,
          budgetMinor,
          currencyCode,
          partnerId,
          managerId,
          specialistIds,
          status,
          createdAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/engagements/:id/team', requirePerm('company.update'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const eng = store.db.prepare(`SELECT * FROM e2e_engagements WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!eng) throw { statusCode: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

      const validateMember = (userId: string | null) => {
        if (!userId) return null;
        const m = store.db.prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`).get(u.tenantId, userId);
        if (!m) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: `Team member '${userId}' is not an active member of this tenant.` };
        return userId;
      };

      const partnerId = req.body?.partnerId !== undefined ? validateMember(req.body.partnerId ? String(req.body.partnerId).trim() : null) : eng.partner_id;
      const managerId = req.body?.managerId !== undefined ? validateMember(req.body.managerId ? String(req.body.managerId).trim() : null) : eng.manager_id;
      const specialistIds = Array.isArray(req.body?.specialistIds)
        ? req.body.specialistIds.map((id: any) => validateMember(String(id).trim())).filter(Boolean)
        : safeJsonParse<string[]>(eng.specialist_ids_json, []);

      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_engagements SET partner_id = ?, manager_id = ?, specialist_ids_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(partnerId, managerId, JSON.stringify(specialistIds), now, eng.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'ENGAGEMENT_TEAM_ASSIGNED', 'ENGAGEMENT', eng.id, { partnerId, managerId, specialistIds });
      res.json({ success: true, data: { id: eng.id, partnerId, managerId, specialistIds, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // A3: TASKS & TIMESHEETS (PERSISTED PRACTICE OPERATIONS & SOD APPROVALS)
  // =========================================================================
  const TASK_STATUSES = new Set(['OPEN', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED', 'CANCELLED']);
  const TASK_PRIORITIES = new Set(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']);

  router.get('/tasks', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const clientId = req.query.clientId ? String(req.query.clientId).trim() : null;
      const engagementId = req.query.engagementId ? String(req.query.engagementId).trim() : null;
      const status = req.query.status ? String(req.query.status).trim().toUpperCase() : null;
      const rows = store.db
        .prepare(
          `SELECT t.*, u.full_name AS assignee_name, e.engagement_number, c.legal_name_en AS client_name
           FROM e2e_tasks t
           LEFT JOIN e2e_users u ON u.id = t.assigned_to_user_id
           LEFT JOIN e2e_engagements e ON e.id = t.engagement_id AND e.tenant_id = t.tenant_id
           LEFT JOIN e2e_clients c ON c.id = t.client_id AND c.tenant_id = t.tenant_id
           WHERE t.tenant_id = ?
             AND (? IS NULL OR t.client_id = ?)
             AND (? IS NULL OR t.engagement_id = ?)
             AND (? IS NULL OR t.status = ?)
           ORDER BY t.updated_at DESC`
        )
        .all(u.tenantId, clientId, clientId, engagementId, engagementId, status, status) as any[];

      res.json({
        success: true,
        data: {
          tasks: rows.map((r) => ({
            id: r.id,
            clientId: r.client_id,
            clientName: r.client_name || null,
            engagementId: r.engagement_id,
            engagementNumber: r.engagement_number || null,
            legalEntityId: r.legal_entity_id,
            title: r.title,
            description: r.description,
            category: r.category,
            priority: r.priority,
            status: r.status,
            assignedToUserId: r.assigned_to_user_id,
            assigneeName: r.assignee_name || null,
            dueDate: r.due_date,
            createdBy: r.created_by,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tasks', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const title = String(req.body?.title || '').trim();
      if (!title) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Task title is required.' };

      let clientId = req.body?.clientId ? String(req.body.clientId).trim() : null;
      const engagementId = req.body?.engagementId ? String(req.body.engagementId).trim() : null;
      const legalEntityId = req.body?.legalEntityId ? String(req.body.legalEntityId).trim() : null;

      if (engagementId) {
        const eng = store.db.prepare(`SELECT id, client_id FROM e2e_engagements WHERE id = ? AND tenant_id = ?`).get(engagementId, u.tenantId) as any;
        if (!eng) throw { statusCode: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };
        if (!clientId) clientId = eng.client_id;
      }
      if (clientId) {
        const cli = store.db.prepare(`SELECT id FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(clientId, u.tenantId);
        if (!cli) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      }
      if (legalEntityId) {
        store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      }

      const assignedTo = req.body?.assignedToUserId ? String(req.body.assignedToUserId).trim() : u.id;
      const member = store.db.prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`).get(u.tenantId, assignedTo);
      if (!member) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'Assignee must be an active member of this tenant.' };

      const priority = TASK_PRIORITIES.has(String(req.body?.priority || 'NORMAL').toUpperCase())
        ? String(req.body?.priority || 'NORMAL').toUpperCase()
        : 'NORMAL';
      const category = String(req.body?.category || 'TAX_COMPLIANCE').trim().toUpperCase();
      const description = req.body?.description ? String(req.body.description).trim() : null;
      const dueDate = req.body?.dueDate ? String(req.body.dueDate).trim() : null;

      const id = `tsk-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_tasks (
            id, tenant_id, client_id, engagement_id, legal_entity_id, title, description, category,
            priority, status, assigned_to_user_id, due_date, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)`
        )
        .run(id, u.tenantId, clientId, engagementId, legalEntityId, title, description, category, priority, assignedTo, dueDate, u.id, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'TASK_CREATED', 'TASK', id, { engagementId, clientId, assignedTo, priority });
      res.status(201).json({
        success: true,
        data: { id, clientId, engagementId, legalEntityId, title, category, priority, status: 'OPEN', assignedToUserId: assignedTo, dueDate, createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/tasks/:id', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const t = store.db.prepare(`SELECT * FROM e2e_tasks WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!t) throw { statusCode: 404, code: 'TASK_NOT_FOUND', message: 'Task not found.' };

      const status = req.body?.status ? String(req.body.status).toUpperCase() : t.status;
      if (!TASK_STATUSES.has(status)) throw { statusCode: 400, code: 'INVALID_TASK_STATUS', message: `Invalid status '${status}'.` };

      let assignedTo = t.assigned_to_user_id;
      if (req.body?.assignedToUserId) {
        const candidate = String(req.body.assignedToUserId).trim();
        const member = store.db.prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`).get(u.tenantId, candidate);
        if (!member) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'Assignee must be an active member of this tenant.' };
        assignedTo = candidate;
      }

      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tasks SET status = ?, assigned_to_user_id = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(status, assignedTo, now, t.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'TASK_UPDATED', 'TASK', t.id, { fromStatus: t.status, toStatus: status, assignedTo });
      res.json({ success: true, data: { id: t.id, status, assignedToUserId: assignedTo, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/timesheets', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const engagementId = req.query.engagementId ? String(req.query.engagementId).trim() : null;
      const status = req.query.status ? String(req.query.status).trim().toUpperCase() : null;
      const rows = store.db
        .prepare(
          `SELECT ts.*, u.full_name AS user_name, rv.full_name AS reviewer_name, e.engagement_number, c.legal_name_en AS client_name, t.title AS task_title
           FROM e2e_timesheets ts
           JOIN e2e_users u ON u.id = ts.user_id
           LEFT JOIN e2e_users rv ON rv.id = ts.reviewed_by
           LEFT JOIN e2e_engagements e ON e.id = ts.engagement_id AND e.tenant_id = ts.tenant_id
           LEFT JOIN e2e_clients c ON c.id = ts.client_id AND c.tenant_id = ts.tenant_id
           LEFT JOIN e2e_tasks t ON t.id = ts.task_id AND t.tenant_id = ts.tenant_id
           WHERE ts.tenant_id = ?
             AND (? IS NULL OR ts.engagement_id = ?)
             AND (? IS NULL OR ts.status = ?)
           ORDER BY ts.work_date DESC, ts.created_at DESC`
        )
        .all(u.tenantId, engagementId, engagementId, status, status) as any[];

      res.json({
        success: true,
        data: {
          timesheets: rows.map((r) => ({
            id: r.id,
            userId: r.user_id,
            userName: r.user_name,
            clientId: r.client_id,
            clientName: r.client_name || null,
            engagementId: r.engagement_id,
            engagementNumber: r.engagement_number || null,
            taskId: r.task_id,
            taskTitle: r.task_title || null,
            workDate: r.work_date,
            minutes: Number(r.minutes),
            hours: Number((Number(r.minutes) / 60).toFixed(2)),
            billable: Boolean(r.billable),
            category: r.category,
            description: r.description,
            status: r.status,
            submittedAt: r.submitted_at,
            reviewedBy: r.reviewed_by,
            reviewerName: r.reviewer_name || null,
            reviewNote: r.review_note,
            reviewedAt: r.reviewed_at,
            createdAt: r.created_at,
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/timesheets', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const hours = Number(req.body?.hours || 0);
      if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'hours must be between 0.01 and 24.' };
      }
      const minutes = Math.round(hours * 60);
      const description = String(req.body?.description || '').trim();
      if (!description) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'description is required.' };

      let clientId = req.body?.clientId ? String(req.body.clientId).trim() : null;
      let engagementId = req.body?.engagementId ? String(req.body.engagementId).trim() : null;
      const taskId = req.body?.taskId ? String(req.body.taskId).trim() : null;

      if (taskId) {
        const t = store.db.prepare(`SELECT id, client_id, engagement_id FROM e2e_tasks WHERE id = ? AND tenant_id = ?`).get(taskId, u.tenantId) as any;
        if (!t) throw { statusCode: 404, code: 'TASK_NOT_FOUND', message: 'Task not found.' };
        if (!engagementId) engagementId = t.engagement_id;
        if (!clientId) clientId = t.client_id;
      }
      if (engagementId) {
        const eng = store.db.prepare(`SELECT id, client_id FROM e2e_engagements WHERE id = ? AND tenant_id = ?`).get(engagementId, u.tenantId) as any;
        if (!eng) throw { statusCode: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };
        if (!clientId) clientId = eng.client_id;
      }
      if (clientId) {
        const cli = store.db.prepare(`SELECT id FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(clientId, u.tenantId);
        if (!cli) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      }

      const workDate = req.body?.workDate ? String(req.body.workDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
      const billable = req.body?.billable === false ? 0 : 1;
      const category = String(req.body?.category || 'TAX_FILING').trim().toUpperCase();

      const id = `ts-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_timesheets (
            id, tenant_id, user_id, client_id, engagement_id, task_id, work_date, minutes, billable, category, description, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?)`
        )
        .run(id, u.tenantId, u.id, clientId, engagementId, taskId, workDate, minutes, billable, category, description, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'TIMESHEET_RECORDED', 'TIMESHEET', id, { engagementId, taskId, minutes, billable: Boolean(billable) });
      res.status(201).json({
        success: true,
        data: { id, userId: u.id, clientId, engagementId, taskId, workDate, minutes, hours: Number((minutes / 60).toFixed(2)), billable: Boolean(billable), category, description, status: 'DRAFT', createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/timesheets/:id/submit', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const ts = store.db.prepare(`SELECT * FROM e2e_timesheets WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!ts) throw { statusCode: 404, code: 'TIMESHEET_NOT_FOUND', message: 'Timesheet entry not found.' };
      if (ts.user_id !== u.id) throw { statusCode: 403, code: 'FORBIDDEN', message: 'Only the entry owner can submit this timesheet.' };
      if (!['DRAFT', 'REJECTED'].includes(ts.status)) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Cannot submit timesheet in status '${ts.status}'.` };
      }
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_timesheets SET status = 'SUBMITTED', submitted_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(now, now, ts.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'TIMESHEET_SUBMITTED', 'TIMESHEET', ts.id, { minutes: ts.minutes });
      res.json({ success: true, data: { id: ts.id, status: 'SUBMITTED', submittedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/timesheets/:id/decision', requirePerm('approval.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const ts = store.db.prepare(`SELECT * FROM e2e_timesheets WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!ts) throw { statusCode: 404, code: 'TIMESHEET_NOT_FOUND', message: 'Timesheet entry not found.' };
      if (ts.status !== 'SUBMITTED') {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Timesheet must be SUBMITTED before review (current: ${ts.status}).` };
      }
      if (ts.user_id === u.id) {
        store.appendAudit(u.tenantId, u.id, u.role, 'TIMESHEET_SOD_BLOCKED', 'TIMESHEET', ts.id, {});
        throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Separation of duties: cannot approve your own timesheet entry.' };
      }
      const decision = String(req.body?.decision || '').toUpperCase();
      if (!['APPROVED', 'REJECTED'].includes(decision)) {
        throw { statusCode: 400, code: 'INVALID_DECISION', message: 'decision must be APPROVED or REJECTED.' };
      }
      const reviewNote = req.body?.reviewNote ? String(req.body.reviewNote).trim() : null;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_timesheets SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(decision, u.id, reviewNote, now, now, ts.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, `TIMESHEET_${decision}`, 'TIMESHEET', ts.id, { submitterId: ts.user_id, reviewNote });
      res.json({ success: true, data: { id: ts.id, status: decision, reviewedBy: u.id, reviewNote, reviewedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // MODULE 12: REGULATORY INTELLIGENCE (PROVENANCE, HUMAN VALIDATION, NO AUTO-ACTIVATION)
  // =========================================================================
  router.get('/regulatory/sources', requirePerm('tax.read'), (req: any, res: Response) => {
    try {
      const country = req.query.country ? String(req.query.country).toUpperCase() : null;
      const status = req.query.status ? String(req.query.status).toUpperCase() : null;
      const rows = store.db
        .prepare(
          `SELECT * FROM e2e_regulatory_sources
           WHERE (? IS NULL OR country_code = ?)
             AND (? IS NULL OR review_status = ?)
           ORDER BY updated_at DESC`
        )
        .all(country, country, status, status) as any[];
      res.json({
        success: true,
        data: {
          sources: rows.map((r) => ({
            id: r.id,
            sourceCode: r.source_code,
            authorityName: r.authority_name,
            country: r.country_code,
            taxArea: r.tax_area,
            decreeOrLawNumber: r.decree_number,
            gazetteUrl: r.gazette_url,
            publicationDate: r.publication_date,
            effectiveDate: r.effective_date,
            version: r.version,
            previousVersion: r.previous_version,
            summaryEn: r.summary_en,
            summaryAr: r.summary_ar,
            contentHash: r.content_hash,
            provenanceStatus: r.provenance_status,
            reviewStatus: r.review_status,
            reviewedBy: r.reviewed_by,
            reviewedAt: r.reviewed_at,
            approvedBy: r.approved_by,
            approvedAt: r.approved_at,
            publishedAt: r.published_at,
            linkedRuleId: r.linked_rule_id,
            autoActivatedStatutoryRule: false,
            updatedAt: r.updated_at,
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/regulatory/sources', requirePerm('admin.tax_rules.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const sourceCode = String(req.body?.sourceCode || '').trim().toUpperCase();
      const authorityName = String(req.body?.authorityName || '').trim();
      const countryCode = String(req.body?.country || '').trim().toUpperCase();
      const taxArea = String(req.body?.taxArea || 'VAT').trim().toUpperCase();
      const decreeNumber = String(req.body?.decreeOrLawNumber || '').trim();
      const gazetteUrl = String(req.body?.gazetteUrl || '').trim();
      const publicationDate = String(req.body?.publicationDate || '').trim();
      const effectiveDate = String(req.body?.effectiveDate || '').trim();
      const version = String(req.body?.version || '1.0.0').trim();
      const summaryEn = String(req.body?.summaryEn || '').trim();
      const summaryAr = req.body?.summaryAr ? String(req.body.summaryAr).trim() : null;

      if (!sourceCode || !authorityName || !decreeNumber || !gazetteUrl || !summaryEn || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'sourceCode, authorityName, decreeOrLawNumber, gazetteUrl, summaryEn, and effectiveDate (YYYY-MM-DD) are required.' };
      }
      if (!VALID_GCC_COUNTRIES.has(countryCode)) {
        throw { statusCode: 400, code: 'INVALID_COUNTRY', message: 'country must be one of AE, SA, QA, BH, OM, KW.' };
      }
      try {
        const parsed = new URL(gazetteUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Invalid protocol');
      } catch {
        throw { statusCode: 400, code: 'INVALID_GAZETTE_URL', message: 'gazetteUrl must be a valid http/https URL.' };
      }

      const id = `reg-${crypto.randomUUID()}`;
      const contentHash = sha256Hex(`${sourceCode}|${decreeNumber}|${version}|${summaryEn}`);
      const now = new Date().toISOString();
      // Unverified regulatory content ALWAYS enters as DETECTED / UNVERIFIED_EXTERNAL — never auto-converted to an active rule.
      store.db
        .prepare(
          `INSERT INTO e2e_regulatory_sources (
            id, source_code, authority_name, country_code, tax_area, decree_number, gazette_url,
            publication_date, effective_date, version, summary_en, summary_ar, content_hash,
            provenance_status, review_status, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNVERIFIED_EXTERNAL', 'DETECTED', ?, ?, ?)`
        )
        .run(
          id, sourceCode, authorityName, countryCode, taxArea, decreeNumber, gazetteUrl,
          publicationDate || effectiveDate, effectiveDate, version, summaryEn, summaryAr,
          contentHash, u.id, now, now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'REGULATORY_SOURCE_INGESTED', 'REGULATORY_SOURCE', id, {
        sourceCode, countryCode, taxArea, contentHash, autoActivatedStatutoryRule: false,
      });

      res.status(201).json({
        success: true,
        data: { id, sourceCode, reviewStatus: 'DETECTED', provenanceStatus: 'UNVERIFIED_EXTERNAL', contentHash, autoActivatedStatutoryRule: false },
      });
    } catch (err: any) {
      if (String(err?.message || '').includes('UNIQUE')) {
        return handleError(res, { statusCode: 409, code: 'DUPLICATE_SOURCE_CODE', message: 'A regulatory source with this sourceCode already exists.' });
      }
      handleError(res, err);
    }
  });

  router.post('/regulatory/sources/:id/assess', requirePerm('tax.review'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const src = store.db.prepare(`SELECT * FROM e2e_regulatory_sources WHERE id = ? OR source_code = ?`).get(req.params.id, req.params.id) as any;
      if (!src) throw { statusCode: 404, code: 'SOURCE_NOT_FOUND', message: 'Regulatory source not found.' };

      const entityCount = (
        store.db
          .prepare(`SELECT COUNT(*) AS cnt FROM e2e_legal_entities WHERE tenant_id = ? AND country_code = ?`)
          .get(u.tenantId, src.country_code) as { cnt: number }
      ).cnt;
      const matchingRules = store.db
        .prepare(`SELECT rule_id FROM e2e_tax_rules WHERE (tenant_id IS NULL OR tenant_id = ?) AND jurisdiction = ? AND tax_type = ?`)
        .all(u.tenantId, src.country_code, src.tax_area) as Array<{ rule_id: string }>;

      const assessmentId = `asmt-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const keyChanges = [`Regulatory update v${src.version} (${src.decree_number}) effective ${src.effective_date}.`];
      const actionItems = [
        'Validate statutory text against official government gazette.',
        'Submit impact assessment to qualified local tax SME.',
        'Draft versioned tax rule update separately if approved.',
      ];
      const summary = String(req.body?.impactSummary || `${entityCount} tenant legal entit${entityCount === 1 ? 'y' : 'ies'} and ${matchingRules.length} statutory rule(s) in ${src.country_code} require review.`).trim();

      store.db
        .prepare(
          `INSERT INTO e2e_regulatory_assessments (
            id, tenant_id, source_id, country_code, tax_area, affected_entity_count,
            affected_rule_ids_json, key_changes_json, impact_summary, action_items_json,
            status, assessed_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ANALYSED', ?, ?, ?)`
        )
        .run(
          assessmentId, u.tenantId, src.id, src.country_code, src.tax_area, entityCount,
          JSON.stringify(matchingRules.map((r) => r.rule_id)),
          JSON.stringify(keyChanges), summary, JSON.stringify(actionItems), u.id, now, now
        );

      if (src.review_status === 'DETECTED') {
        store.db.prepare(`UPDATE e2e_regulatory_sources SET review_status = 'ANALYSED', updated_at = ? WHERE id = ?`).run(now, src.id);
      }

      store.appendAudit(u.tenantId, u.id, u.role, 'REGULATORY_IMPACT_ASSESSED', 'REGULATORY_SOURCE', src.id, {
        assessmentId, affectedEntityCount: entityCount, affectedRuleCount: matchingRules.length,
      });

      res.status(201).json({
        success: true,
        data: { assessmentId, sourceId: src.id, affectedEntityCount: entityCount, affectedRuleIds: matchingRules.map((r) => r.rule_id), impactSummary: summary, actionItems },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/regulatory/sources/:id/transition', requirePerm('admin.tax_rules.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const src = store.db.prepare(`SELECT * FROM e2e_regulatory_sources WHERE id = ? OR source_code = ?`).get(req.params.id, req.params.id) as any;
      if (!src) throw { statusCode: 404, code: 'SOURCE_NOT_FOUND', message: 'Regulatory source not found.' };

      const targetStatus = String(req.body?.targetStatus || '').toUpperCase() as RegStage;
      if (!REG_STAGES.includes(targetStatus)) {
        throw { statusCode: 400, code: 'INVALID_STATUS', message: `targetStatus must be one of ${REG_STAGES.join(', ')}.` };
      }

      // Segregation of Duties: creator/ingestor cannot APPROVE or PUBLISH their own regulatory update
      if ((targetStatus === 'APPROVED' || targetStatus === 'PUBLISHED') && src.created_by && src.created_by === u.id) {
        throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Segregation of Duties: source ingestor cannot independently approve or publish regulatory updates.' };
      }

      // Prevent jumping straight to PUBLISHED without prior APPROVED step
      if (targetStatus === 'PUBLISHED' && src.review_status !== 'APPROVED') {
        throw { statusCode: 409, code: 'APPROVAL_REQUIRED', message: 'Regulatory source must be APPROVED by a qualified reviewer before publishing.' };
      }

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_regulatory_sources
           SET review_status = ?,
               provenance_status = CASE WHEN ? = 'PUBLISHED' THEN 'VERIFIED_HUMAN_APPROVED' ELSE provenance_status END,
               reviewed_by = CASE WHEN ? = 'REVIEWED' THEN ? ELSE reviewed_by END,
               reviewed_at = CASE WHEN ? = 'REVIEWED' THEN ? ELSE reviewed_at END,
               approved_by = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_by END,
               approved_at = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_at END,
               published_at = CASE WHEN ? = 'PUBLISHED' THEN ? ELSE published_at END,
               updated_at = ?
           WHERE id = ?`
        )
        .run(
          targetStatus, targetStatus,
          targetStatus, u.id, targetStatus, now,
          targetStatus, u.id, targetStatus, now,
          targetStatus, now, now, src.id
        );

      // When PUBLISHED, emit an idempotent tenant notification so compliance teams are informed (still never auto-mutating active statutory tax rules)
      if (targetStatus === 'PUBLISHED') {
        const notifId = `ntf-${crypto.randomUUID()}`;
        store.db
          .prepare(
            `INSERT OR IGNORE INTO e2e_notifications (
              id, tenant_id, recipient_user_id, category, urgency, title_en, title_ar, message_en,
              deep_link, channels_json, template_code, idempotency_key, status, delivery_attempts,
              delivered_at, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, 'REGULATORY_CHANGE', 'HIGH', ?, ?, ?, ?, '["IN_APP","EMAIL"]', 'REGULATORY_PUBLISHED', ?, 'DELIVERED', 1, ?, ?, ?, ?)`
          )
          .run(
            notifId, u.tenantId, u.id,
            `Regulatory Update Published: ${src.source_code}`,
            `تم نشر تحديث تنظيمي: ${src.source_code}`,
            `${src.authority_name} — ${src.decree_number} (effective ${src.effective_date}). Review statutory rule impact before activating rule changes.`,
            `/regulatory/${src.source_code}`,
            `reg-pub-${src.id}-${src.version}`,
            now, u.id, now, now
          );
      }

      store.appendAudit(u.tenantId, u.id, u.role, `REGULATORY_${targetStatus}`, 'REGULATORY_SOURCE', src.id, {
        fromStatus: src.review_status,
        toStatus: targetStatus,
        autoActivatedStatutoryRule: false,
      });

      res.json({ success: true, data: { id: src.id, sourceCode: src.source_code, reviewStatus: targetStatus, autoActivatedStatutoryRule: false, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // MODULE 15: NOTIFICATIONS (PERSISTENT, IDEMPOTENT, PREFERENCES, RETRY)
  // =========================================================================
  router.get('/notifications', (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const unreadOnly = String(req.query.unreadOnly || '') === 'true';
      const rows = store.db
        .prepare(
          `SELECT * FROM e2e_notifications
           WHERE tenant_id = ?
             AND (recipient_user_id = ? OR recipient_user_id = 'ALL_TENANT')
             AND (? = 0 OR is_read = 0)
           ORDER BY created_at DESC LIMIT 100`
        )
        .all(u.tenantId, u.id, unreadOnly ? 1 : 0) as any[];

      res.json({
        success: true,
        data: {
          notifications: rows.map((r) => ({
            id: r.id,
            recipientUserId: r.recipient_user_id,
            category: r.category,
            urgency: r.urgency,
            titleEn: r.title_en,
            titleAr: r.title_ar,
            messageEn: r.message_en,
            messageAr: r.message_ar,
            deepLink: r.deep_link,
            channels: safeJsonParse<string[]>(r.channels_json, ['IN_APP']),
            templateCode: r.template_code,
            idempotencyKey: r.idempotency_key,
            status: r.status,
            deliveryAttempts: Number(r.delivery_attempts || 0),
            maxRetries: Number(r.max_retries || 3),
            lastError: r.last_error,
            isRead: Boolean(r.is_read),
            readAt: r.read_at,
            deliveredAt: r.delivered_at,
            createdAt: r.created_at,
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/notifications/dispatch', requirePerm('approval.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const idemHeader = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim() : '';
      const idempotencyKey = idemHeader || (req.body?.idempotencyKey ? String(req.body.idempotencyKey).trim() : null);

      if (idempotencyKey) {
        const existing = store.db
          .prepare(`SELECT * FROM e2e_notifications WHERE tenant_id = ? AND idempotency_key = ?`)
          .get(u.tenantId, idempotencyKey) as any;
        if (existing) {
          res.setHeader('X-Idempotent-Replay', 'true');
          return res.status(200).json({
            success: true,
            data: { id: existing.id, status: existing.status, deduplicated: true, idempotencyKey },
          });
        }
      }

      const tplCode = req.body?.templateCode ? String(req.body.templateCode).toUpperCase() : null;
      const tpl = tplCode ? NOTIFICATION_TEMPLATES[tplCode] : undefined;
      const recipientUserId = String(req.body?.recipientUserId || u.id).trim();
      const category = String(req.body?.category || tpl?.category || 'APPROVAL_REQUEST').toUpperCase();
      const urgency = String(req.body?.urgency || tpl?.urgency || 'NORMAL').toUpperCase();
      const titleEn = String(req.body?.titleEn || tpl?.titleEn || '').trim();
      const titleAr = req.body?.titleAr ? String(req.body.titleAr).trim() : tpl?.titleAr || null;
      const messageEn = String(req.body?.messageEn || '').trim();
      const messageAr = req.body?.messageAr ? String(req.body.messageAr).trim() : null;
      const deepLink = req.body?.deepLink ? String(req.body.deepLink).trim() : null;
      const channels = Array.isArray(req.body?.channels) && req.body.channels.length > 0
        ? req.body.channels.map((c: any) => String(c).toUpperCase())
        : ['IN_APP'];

      if (!titleEn || !messageEn) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'titleEn and messageEn are required.' };
      }

      // Check recipient user preferences (quiet hours / disabled category)
      const prefRow = store.db
        .prepare(`SELECT * FROM e2e_notification_preferences WHERE tenant_id = ? AND user_id = ?`)
        .get(u.tenantId, recipientUserId) as any;
      let effectiveChannels = channels;
      if (prefRow) {
        const subs = safeJsonParse<Record<string, boolean>>(prefRow.category_subscriptions_json, {});
        const quiet = safeJsonParse<{ enabled?: boolean; startHourUTC?: number; endHourUTC?: number; allowCriticalBypass?: boolean }>(prefRow.quiet_hours_json, {});
        if (subs[category] === false && urgency !== 'CRITICAL') {
          effectiveChannels = ['IN_APP'];
        }
        if (quiet.enabled) {
          const hr = new Date().getUTCHours();
          const inQuiet = hr >= Number(quiet.startHourUTC ?? 20) || hr < Number(quiet.endHourUTC ?? 5);
          if (inQuiet && !(quiet.allowCriticalBypass && urgency === 'CRITICAL')) {
            effectiveChannels = ['IN_APP'];
          }
        }
      }

      const id = `ntf-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      // In-app notifications deliver deterministically; external email/push channels remain truthfully QUEUED unless configured.
      const onlyInApp = effectiveChannels.every((c: string) => c === 'IN_APP');
      const status = onlyInApp ? 'DELIVERED' : 'QUEUED';
      const deliveredAt = onlyInApp ? now : null;

      store.db
        .prepare(
          `INSERT INTO e2e_notifications (
            id, tenant_id, recipient_user_id, category, urgency, title_en, title_ar, message_en, message_ar,
            deep_link, channels_json, template_code, idempotency_key, status, delivery_attempts,
            max_retries, is_read, delivered_at, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 3, 0, ?, ?, ?, ?)`
        )
        .run(
          id, u.tenantId, recipientUserId, category, urgency, titleEn, titleAr, messageEn, messageAr,
          deepLink, JSON.stringify(effectiveChannels), tplCode, idempotencyKey, status, deliveredAt, u.id, now, now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'NOTIFICATION_DISPATCHED', 'NOTIFICATION', id, {
        category, urgency, status, channels: effectiveChannels, deduplicated: false,
      });

      res.status(201).json({
        success: true,
        data: { id, status, channels: effectiveChannels, deduplicated: false, idempotencyKey, createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/notifications/:id/read', (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const now = new Date().toISOString();
      const result = store.db
        .prepare(`UPDATE e2e_notifications SET is_read = 1, read_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ? AND (recipient_user_id = ? OR recipient_user_id = 'ALL_TENANT')`)
        .run(now, now, req.params.id, u.tenantId, u.id);
      if (Number(result.changes || 0) === 0) {
        throw { statusCode: 404, code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found.' };
      }
      res.json({ success: true, data: { id: req.params.id, isRead: true, readAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/notifications/:id/retry', requirePerm('approval.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const row = store.db.prepare(`SELECT * FROM e2e_notifications WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!row) throw { statusCode: 404, code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found.' };
      const attempts = Number(row.delivery_attempts || 0) + 1;
      const maxRetries = Number(row.max_retries || 3);
      const nextStatus = attempts > maxRetries ? 'FAILED' : 'DELIVERED';
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_notifications SET delivery_attempts = ?, status = ?, delivered_at = CASE WHEN ? = 'DELIVERED' THEN ? ELSE delivered_at END, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(attempts, nextStatus, nextStatus, now, now, row.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'NOTIFICATION_RETRY', 'NOTIFICATION', row.id, { attempts, status: nextStatus });
      res.json({ success: true, data: { id: row.id, deliveryAttempts: attempts, status: nextStatus } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/notifications/preferences', (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const row = store.db
      .prepare(`SELECT * FROM e2e_notification_preferences WHERE tenant_id = ? AND user_id = ?`)
      .get(u.tenantId, u.id) as any;
    if (!row) {
      return res.json({
        success: true,
        data: {
          channels: { IN_APP: true, EMAIL: true, PUSH: false, WEBHOOK: false },
          categorySubscriptions: { TAX_DEADLINE: true, WHT_ISSUE: true, VAT_ISSUE: true, HIGH_RISK_TRANSACTION: true, APPROVAL_REQUEST: true, REGULATORY_CHANGE: true },
          quietHours: { enabled: false, startHourUTC: 20, endHourUTC: 5, allowCriticalBypass: true },
          minUrgency: 'LOW',
        },
      });
    }
    res.json({
      success: true,
      data: {
        channels: safeJsonParse(row.channels_json, {}),
        categorySubscriptions: safeJsonParse(row.category_subscriptions_json, {}),
        quietHours: safeJsonParse(row.quiet_hours_json, {}),
        minUrgency: row.min_urgency,
        updatedAt: row.updated_at,
      },
    });
  });

  router.put('/notifications/preferences', (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const now = new Date().toISOString();
      const channels = req.body?.channels && typeof req.body.channels === 'object' ? req.body.channels : { IN_APP: true, EMAIL: true };
      const categorySubscriptions = req.body?.categorySubscriptions && typeof req.body.categorySubscriptions === 'object' ? req.body.categorySubscriptions : {};
      const quietHours = req.body?.quietHours && typeof req.body.quietHours === 'object' ? req.body.quietHours : { enabled: false, startHourUTC: 20, endHourUTC: 5, allowCriticalBypass: true };
      const minUrgency = String(req.body?.minUrgency || 'LOW').toUpperCase();
      const id = `npref-${u.tenantId.slice(0, 8)}-${u.id}`;
      store.db
        .prepare(
          `INSERT INTO e2e_notification_preferences (id, tenant_id, user_id, channels_json, category_subscriptions_json, quiet_hours_json, min_urgency, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(tenant_id, user_id) DO UPDATE SET
             channels_json = excluded.channels_json,
             category_subscriptions_json = excluded.category_subscriptions_json,
             quiet_hours_json = excluded.quiet_hours_json,
             min_urgency = excluded.min_urgency,
             updated_at = excluded.updated_at`
        )
        .run(id, u.tenantId, u.id, JSON.stringify(channels), JSON.stringify(categorySubscriptions), JSON.stringify(quietHours), minUrgency, now);
      res.json({ success: true, data: { channels, categorySubscriptions, quietHours, minUrgency, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/notifications/metrics', (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const requestedScope = String(req.query.scope || 'self').trim().toUpperCase();
      if (requestedScope !== 'SELF' && requestedScope !== 'TENANT') {
        throw { statusCode: 400, code: 'INVALID_SCOPE', message: "scope must be 'self' or 'tenant'." };
      }

      const canViewTenantWide =
        u.permissions.includes('admin.users.manage') || u.permissions.includes('admin.tenant.manage');

      if (requestedScope === 'TENANT' && !canViewTenantWide) {
        store.appendAudit(u.tenantId, u.id, u.role, 'AUTHZ_DENIED', 'NOTIFICATION_METRICS', 'tenant', {
          requestedScope: 'TENANT',
          requiredAnyPermission: ['admin.users.manage', 'admin.tenant.manage'],
        });
        return res.status(403).json({
          success: false,
          error: {
            code: 'PERMISSION_DENIED',
            message: `Role '${u.role}' is not authorized to view tenant-wide notification metrics.`,
            statusCode: 403,
          },
        });
      }

      const rows =
        requestedScope === 'TENANT'
          ? (store.db
              .prepare(`SELECT status, COUNT(*) AS cnt FROM e2e_notifications WHERE tenant_id = ? GROUP BY status`)
              .all(u.tenantId) as Array<{ status: string; cnt: number }>)
          : (store.db
              .prepare(
                `SELECT status, COUNT(*) AS cnt FROM e2e_notifications
                 WHERE tenant_id = ? AND (recipient_user_id = ? OR recipient_user_id = 'ALL_TENANT')
                 GROUP BY status`
              )
              .all(u.tenantId, u.id) as Array<{ status: string; cnt: number }>);

      const unread =
        requestedScope === 'TENANT'
          ? (
              store.db
                .prepare(`SELECT COUNT(*) AS cnt FROM e2e_notifications WHERE tenant_id = ? AND is_read = 0`)
                .get(u.tenantId) as { cnt: number }
            ).cnt
          : (
              store.db
                .prepare(
                  `SELECT COUNT(*) AS cnt FROM e2e_notifications
                   WHERE tenant_id = ? AND is_read = 0 AND (recipient_user_id = ? OR recipient_user_id = 'ALL_TENANT')`
                )
                .get(u.tenantId, u.id) as { cnt: number }
            ).cnt;

      res.json({
        success: true,
        data: {
          scope: requestedScope,
          byStatus: Object.fromEntries(rows.map((r) => [r.status, Number(r.cnt)])),
          unreadCount: Number(unread),
          templatesAvailable: Object.keys(NOTIFICATION_TEMPLATES),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // MODULE 8: WORKFLOW ASSIGNMENT, ESCALATION & HISTORY
  // =========================================================================
  router.get('/workflows/:id/history', requirePerm('workflow.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const wf = store.db.prepare(`SELECT * FROM e2e_workflows WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!wf) throw { statusCode: 404, code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' };
      const approvals = store.db
        .prepare(`SELECT * FROM e2e_approvals WHERE tenant_id = ? AND workflow_id = ? ORDER BY decided_at ASC`)
        .all(u.tenantId, wf.id);
      const audits = store.db
        .prepare(`SELECT seq_no, user_id, user_role, action, payload_json, entry_hash, created_at FROM e2e_audit_logs WHERE tenant_id = ? AND record_type = 'WORKFLOW' AND record_id = ? ORDER BY seq_no ASC`)
        .all(u.tenantId, wf.id);
      res.json({ success: true, data: { workflow: wf, approvals, auditEvents: audits } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/workflows/:id/assign', requirePerm('approval.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const wf = store.db.prepare(`SELECT * FROM e2e_workflows WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!wf) throw { statusCode: 404, code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' };
      const assigneeId = String(req.body?.assignedToUserId || '').trim();
      const member = store.db
        .prepare(`SELECT user_id FROM e2e_memberships WHERE tenant_id = ? AND user_id = ? AND is_active = 1`)
        .get(u.tenantId, assigneeId);
      if (!member) throw { statusCode: 400, code: 'INVALID_ASSIGNEE', message: 'Assignee must be an active member of this tenant.' };
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_workflows SET assigned_to_user_id = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(assigneeId, now, wf.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'WORKFLOW_ASSIGNED', 'WORKFLOW', wf.id, { assignedToUserId: assigneeId });
      res.json({ success: true, data: { id: wf.id, assignedToUserId: assigneeId, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/workflows/:id/escalate', requirePerm('approval.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const wf = store.db.prepare(`SELECT * FROM e2e_workflows WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!wf) throw { statusCode: 404, code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' };
      const reason = String(req.body?.reason || '').trim();
      if (!reason) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Escalation reason is required.' };
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_workflows SET escalated_at = ?, escalation_reason = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(now, reason, now, wf.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'WORKFLOW_ESCALATED', 'WORKFLOW', wf.id, { reason });
      res.json({ success: true, data: { id: wf.id, escalatedAt: now, escalationReason: reason } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // MODULE 7: AI USAGE LOGS & RAG EVALUATION TELEMETRY
  // =========================================================================
  router.get('/ai/logs', requirePerm('audit.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const rows = store.db
      .prepare(`SELECT * FROM e2e_ai_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?`)
      .all(u.tenantId, limit) as any[];
    res.json({ success: true, data: { logs: rows } });
  });

  // =========================================================================
  // MODULE 9: ACCOUNTING AP/AR SUBLEDGER & FINANCIAL SUMMARY
  // =========================================================================
  router.get('/entities/:entityId/financial-summary', requirePerm('report.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const entity = store.db
        .prepare(`SELECT id, legal_name_en, country_code, base_currency FROM e2e_legal_entities WHERE id = ? AND tenant_id = ?`)
        .get(req.params.entityId, u.tenantId) as any;
      if (!entity) throw { statusCode: 404, code: 'ENTITY_NOT_FOUND', message: 'Legal entity not found.' };
      store.assertEntityAccess(u.tenantId, u.id, entity.id);
      const cur = entity.base_currency || 'AED';

      const rows = store.db
        .prepare(
          `SELECT a.code, a.name_en, a.account_type,
                  COALESCE(SUM(jl.debit_minor), 0) AS debit_minor,
                  COALESCE(SUM(jl.credit_minor), 0) AS credit_minor
           FROM e2e_accounts a
           LEFT JOIN e2e_journal_lines jl ON jl.account_id = a.id AND jl.tenant_id = a.tenant_id
           LEFT JOIN e2e_journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'POSTED'
           WHERE a.tenant_id = ? AND a.legal_entity_id = ?
           GROUP BY a.id, a.code, a.name_en, a.account_type
           ORDER BY a.code ASC`
        )
        .all(u.tenantId, entity.id) as any[];

      let totalDebit = 0;
      let totalCredit = 0;
      let arMinor = 0;
      let apMinor = 0;
      let inputVatMinor = 0;
      let outputVatMinor = 0;
      let whtPayableMinor = 0;
      for (const r of rows) {
        const d = Number(r.debit_minor || 0);
        const c = Number(r.credit_minor || 0);
        totalDebit += d;
        totalCredit += c;
        if (r.code === '1100') arMinor = d - c;
        if (r.code === '1200') inputVatMinor = d - c;
        if (r.code === '2000') apMinor = c - d;
        if (r.code === '2100') outputVatMinor = c - d;
        if (r.code === '2150') whtPayableMinor = c - d;
      }

      res.json({
        success: true,
        data: {
          entityId: entity.id,
          legalNameEn: entity.legal_name_en,
          currency: cur,
          balanced: totalDebit === totalCredit,
          totalDebits: minorToDecimalString(totalDebit, cur),
          totalCredits: minorToDecimalString(totalCredit, cur),
          accountsReceivable: minorToDecimalString(arMinor, cur),
          accountsPayable: minorToDecimalString(apMinor, cur),
          inputVatRecoverable: minorToDecimalString(inputVatMinor, cur),
          outputVatPayable: minorToDecimalString(outputVatMinor, cur),
          netVatPayable: minorToDecimalString(outputVatMinor - inputVatMinor, cur),
          whtPayable: minorToDecimalString(whtPayableMinor, cur),
          accountLines: rows.map((r) => ({
            code: r.code,
            nameEn: r.name_en,
            accountType: r.account_type,
            debit: minorToDecimalString(Number(r.debit_minor || 0), cur),
            credit: minorToDecimalString(Number(r.credit_minor || 0), cur),
          })),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // A5: PRACTICE BILLING, RECEIPTS, AP, BANKING & GL ACCOUNTING INTEGRATION
  // =========================================================================
  function postBalancedPracticeJournal(params: {
    tenantId: string;
    legalEntityId: string;
    userId: string;
    currency: string;
    description: string;
    lines: Array<{ accountCode: string; debitMinor: number; creditMinor: number; lineDesc: string }>;
  }): string | null {
    const { tenantId, legalEntityId, userId, currency, description, lines } = params;
    const period = store.db
      .prepare(`SELECT id FROM e2e_accounting_periods WHERE tenant_id = ? AND legal_entity_id = ? AND status = 'OPEN' ORDER BY start_date DESC LIMIT 1`)
      .get(tenantId, legalEntityId) as { id: string } | undefined;
    if (!period) return null;

    const totalDebit = lines.reduce((s, l) => s + l.debitMinor, 0);
    const totalCredit = lines.reduce((s, l) => s + l.creditMinor, 0);
    if (totalDebit <= 0 || totalDebit !== totalCredit) return null;

    const jeId = `je-${crypto.randomUUID()}`;
    const entryNumber = `JE-PRC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();

    store.db
      .prepare(
        `INSERT INTO e2e_journal_entries (
          id, tenant_id, legal_entity_id, period_id, entry_number, entry_date, currency, fx_rate,
          description, status, total_debit_minor, total_credit_minor, created_by, approved_by, posted_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '1.0', ?, 'POSTED', ?, ?, ?, ?, ?, ?)`
      )
      .run(jeId, tenantId, legalEntityId, period.id, entryNumber, now.slice(0, 10), currency, description, totalDebit, totalCredit, userId, userId, userId, now);

    lines.forEach((l, idx) => {
      const acct = store.db
        .prepare(`SELECT id, code, name_en FROM e2e_accounts WHERE tenant_id = ? AND legal_entity_id = ? AND code = ? LIMIT 1`)
        .get(tenantId, legalEntityId, l.accountCode) as any;
      if (!acct) return;
      store.db
        .prepare(
          `INSERT INTO e2e_journal_lines (
            id, tenant_id, journal_entry_id, account_id, account_code, account_name, line_number, description, debit_minor, credit_minor
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(`jl-${crypto.randomUUID()}`, tenantId, jeId, acct.id, acct.code, acct.name_en, idx + 1, l.lineDesc, l.debitMinor, l.creditMinor);
    });

    return jeId;
  }

  router.get('/practice/invoices', requirePerm('invoice.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const rows = store.db
      .prepare(
        `SELECT inv.*, c.legal_name_en AS client_name, c.client_code, eng.engagement_number
         FROM e2e_consultancy_invoices inv
         JOIN e2e_clients c ON c.id = inv.client_id AND c.tenant_id = inv.tenant_id
         LEFT JOIN e2e_engagements eng ON eng.id = inv.engagement_id AND eng.tenant_id = inv.tenant_id
         WHERE inv.tenant_id = ?
         ORDER BY inv.created_at DESC`
      )
      .all(u.tenantId) as any[];

    res.json({
      success: true,
      data: {
        invoices: rows.map((r) => ({
          id: r.id,
          clientId: r.client_id,
          clientCode: r.client_code,
          clientName: r.client_name,
          engagementId: r.engagement_id,
          engagementNumber: r.engagement_number || null,
          invoiceNumber: r.invoice_number,
          feeStructure: r.fee_structure,
          description: r.description,
          subtotal: minorToDecimalString(Number(r.subtotal_minor), r.currency_code),
          tax: minorToDecimalString(Number(r.tax_minor), r.currency_code),
          total: minorToDecimalString(Number(r.total_minor), r.currency_code),
          paid: minorToDecimalString(Number(r.paid_minor), r.currency_code),
          outstanding: minorToDecimalString(Math.max(0, Number(r.total_minor) - Number(r.paid_minor)), r.currency_code),
          subtotalMinor: Number(r.subtotal_minor),
          taxMinor: Number(r.tax_minor),
          totalMinor: Number(r.total_minor),
          paidMinor: Number(r.paid_minor),
          currencyCode: r.currency_code,
          status: r.status,
          dueDate: r.due_date,
          issuedAt: r.issued_at,
          journalEntryId: r.journal_entry_id,
          createdAt: r.created_at,
        })),
      },
    });
  });

  router.post('/practice/invoices', requirePerm('invoice.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const clientId = String(req.body?.clientId || '').trim();
      const engagementId = req.body?.engagementId ? String(req.body.engagementId).trim() : null;
      const description = String(req.body?.description || 'Tax Consultancy Services').trim();
      const currencyCode = String(req.body?.currencyCode || 'AED').trim().toUpperCase();
      const subtotal = Number(req.body?.subtotal || 0);
      const tax = Number(req.body?.tax ?? 0);
      if (!clientId || !Number.isFinite(subtotal) || subtotal <= 0 || !Number.isFinite(tax) || tax < 0) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'clientId and positive subtotal are required.' };
      }
      const cli = store.db.prepare(`SELECT id FROM e2e_clients WHERE id = ? AND tenant_id = ?`).get(clientId, u.tenantId);
      if (!cli) throw { statusCode: 404, code: 'CLIENT_NOT_FOUND', message: 'Client not found.' };
      let feeStructure = String(req.body?.feeStructure || 'FIXED').toUpperCase();
      if (engagementId) {
        const eng = store.db.prepare(`SELECT id, fee_structure FROM e2e_engagements WHERE id = ? AND tenant_id = ?`).get(engagementId, u.tenantId) as any;
        if (!eng) throw { statusCode: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };
        feeStructure = eng.fee_structure || feeStructure;
      }

      const subtotalMinor = decimalToMinor(subtotal, currencyCode);
      const taxMinor = decimalToMinor(tax, currencyCode);
      const totalMinor = subtotalMinor + taxMinor;
      const id = `cinv-${crypto.randomUUID()}`;
      const invoiceNumber = `CINV-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const dueDate = req.body?.dueDate || new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      const now = new Date().toISOString();

      store.db
        .prepare(
          `INSERT INTO e2e_consultancy_invoices (
            id, tenant_id, client_id, engagement_id, invoice_number, fee_structure, description,
            subtotal_minor, tax_minor, total_minor, paid_minor, currency_code, status, due_date, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'DRAFT', ?, ?, ?, ?)`
        )
        .run(id, u.tenantId, clientId, engagementId, invoiceNumber, feeStructure, description, subtotalMinor, taxMinor, totalMinor, currencyCode, dueDate, u.id, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'CONSULTANCY_INVOICE_CREATED', 'CONSULTANCY_INVOICE', id, { clientId, engagementId, invoiceNumber, totalMinor, currencyCode });
      res.status(201).json({
        success: true,
        data: { id, clientId, engagementId, invoiceNumber, feeStructure, total: minorToDecimalString(totalMinor, currencyCode), currencyCode, status: 'DRAFT', dueDate },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/practice/invoices/:id/issue', requirePerm('invoice.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const inv = store.db.prepare(`SELECT * FROM e2e_consultancy_invoices WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!inv) throw { statusCode: 404, code: 'INVOICE_NOT_FOUND', message: 'Consultancy invoice not found.' };
      if (inv.status !== 'DRAFT') {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Invoice is already ${inv.status}.` };
      }

      const entity = store.db.prepare(`SELECT id FROM e2e_legal_entities WHERE tenant_id = ? ORDER BY created_at ASC LIMIT 1`).get(u.tenantId) as { id: string } | undefined;
      let jeId: string | null = null;
      const now = new Date().toISOString();

      store.runInTransaction(() => {
        if (entity) {
          const lines: Array<{ accountCode: string; debitMinor: number; creditMinor: number; lineDesc: string }> = [
            { accountCode: '1100', debitMinor: Number(inv.total_minor), creditMinor: 0, lineDesc: `AR ${inv.invoice_number}` },
            { accountCode: '4000', debitMinor: 0, creditMinor: Number(inv.subtotal_minor), lineDesc: `Consultancy Revenue ${inv.invoice_number}` },
          ];
          if (Number(inv.tax_minor) > 0) {
            lines.push({ accountCode: '2100', debitMinor: 0, creditMinor: Number(inv.tax_minor), lineDesc: `Output VAT ${inv.invoice_number}` });
          }
          jeId = postBalancedPracticeJournal({
            tenantId: u.tenantId,
            legalEntityId: entity.id,
            userId: u.id,
            currency: inv.currency_code,
            description: `Issue consultancy invoice ${inv.invoice_number}`,
            lines,
          });
        }
        store.db
          .prepare(`UPDATE e2e_consultancy_invoices SET status = 'ISSUED', issued_at = ?, journal_entry_id = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
          .run(now, jeId, now, inv.id, u.tenantId);
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'CONSULTANCY_INVOICE_ISSUED', 'CONSULTANCY_INVOICE', inv.id, { journalEntryId: jeId });
      res.json({ success: true, data: { id: inv.id, status: 'ISSUED', issuedAt: now, journalEntryId: jeId } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/practice/invoices/:id/receipts', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const inv = store.db.prepare(`SELECT * FROM e2e_consultancy_invoices WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!inv) throw { statusCode: 404, code: 'INVOICE_NOT_FOUND', message: 'Consultancy invoice not found.' };
      if (!['ISSUED', 'PARTIALLY_PAID'].includes(inv.status)) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: 'Invoice must be ISSUED before recording receipts.' };
      }
      const amount = Number(req.body?.amount || 0);
      const paymentReference = String(req.body?.paymentReference || '').trim();
      const paymentMethod = String(req.body?.paymentMethod || 'BANK_TRANSFER').toUpperCase();
      if (!Number.isFinite(amount) || amount <= 0 || !paymentReference) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Positive amount and paymentReference are required.' };
      }
      const amountMinor = decimalToMinor(amount, inv.currency_code);
      const remaining = Number(inv.total_minor) - Number(inv.paid_minor);
      if (amountMinor > remaining) {
        throw { statusCode: 400, code: 'OVERPAYMENT', message: 'Receipt amount exceeds remaining invoice balance.' };
      }

      const newPaidMinor = Number(inv.paid_minor) + amountMinor;
      const nextStatus = newPaidMinor >= Number(inv.total_minor) ? 'PAID' : 'PARTIALLY_PAID';
      const receiptId = `rcp-${crypto.randomUUID()}`;
      const receiptNumber = `RCP-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const entity = store.db.prepare(`SELECT id FROM e2e_legal_entities WHERE tenant_id = ? ORDER BY created_at ASC LIMIT 1`).get(u.tenantId) as { id: string } | undefined;
      let jeId: string | null = null;
      const now = new Date().toISOString();

      store.runInTransaction(() => {
        if (entity) {
          jeId = postBalancedPracticeJournal({
            tenantId: u.tenantId,
            legalEntityId: entity.id,
            userId: u.id,
            currency: inv.currency_code,
            description: `Receipt ${receiptNumber} for ${inv.invoice_number}`,
            lines: [
              { accountCode: '1000', debitMinor: amountMinor, creditMinor: 0, lineDesc: `Cash/Bank ${receiptNumber}` },
              { accountCode: '1100', debitMinor: 0, creditMinor: amountMinor, lineDesc: `Clear AR ${inv.invoice_number}` },
            ],
          });
        }
        store.db
          .prepare(
            `INSERT INTO e2e_consultancy_receipts (
              id, tenant_id, invoice_id, receipt_number, amount_minor, currency_code, payment_method, payment_reference, journal_entry_id, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(receiptId, u.tenantId, inv.id, receiptNumber, amountMinor, inv.currency_code, paymentMethod, paymentReference, jeId, u.id, now);
        store.db
          .prepare(`UPDATE e2e_consultancy_invoices SET paid_minor = ?, status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
          .run(newPaidMinor, nextStatus, now, inv.id, u.tenantId);
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'CONSULTANCY_RECEIPT_RECORDED', 'CONSULTANCY_RECEIPT', receiptId, {
        invoiceId: inv.id,
        amountMinor,
        paymentReference,
        journalEntryId: jeId,
      });
      res.status(201).json({
        success: true,
        data: {
          receiptId,
          receiptNumber,
          invoiceId: inv.id,
          invoiceStatus: nextStatus,
          paid: minorToDecimalString(newPaidMinor, inv.currency_code),
          outstanding: minorToDecimalString(Number(inv.total_minor) - newPaidMinor, inv.currency_code),
          journalEntryId: jeId,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/practice/receivables-summary', requirePerm('report.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const invTotals = store.db
      .prepare(
        `SELECT currency_code,
                COALESCE(SUM(total_minor), 0) AS billed_minor,
                COALESCE(SUM(paid_minor), 0) AS collected_minor,
                COUNT(*) AS invoice_count
         FROM e2e_consultancy_invoices
         WHERE tenant_id = ? AND status != 'VOID'
         GROUP BY currency_code`
      )
      .all(u.tenantId) as any[];
    const receipts = store.db
      .prepare(`SELECT r.*, i.invoice_number FROM e2e_consultancy_receipts r JOIN e2e_consultancy_invoices i ON i.id = r.invoice_id WHERE r.tenant_id = ? ORDER BY r.created_at DESC LIMIT 50`)
      .all(u.tenantId) as any[];
    res.json({
      success: true,
      data: {
        byCurrency: invTotals.map((t) => ({
          currencyCode: t.currency_code,
          invoiceCount: Number(t.invoice_count),
          billed: minorToDecimalString(Number(t.billed_minor), t.currency_code),
          collected: minorToDecimalString(Number(t.collected_minor), t.currency_code),
          outstanding: minorToDecimalString(Number(t.billed_minor) - Number(t.collected_minor), t.currency_code),
        })),
        recentReceipts: receipts.map((r) => ({
          id: r.id,
          receiptNumber: r.receipt_number,
          invoiceNumber: r.invoice_number,
          amount: minorToDecimalString(Number(r.amount_minor), r.currency_code),
          currencyCode: r.currency_code,
          paymentReference: r.payment_reference,
          reconciled: Boolean(r.reconciled),
          journalEntryId: r.journal_entry_id,
          createdAt: r.created_at,
        })),
      },
    });
  });

  // AP Vendors & Supplier Bills
  router.get('/finance/vendors', requirePerm('transaction.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const rows = store.db.prepare(`SELECT * FROM e2e_ap_vendors WHERE tenant_id = ? ORDER BY created_at DESC`).all(u.tenantId);
    res.json({ success: true, data: { vendors: rows } });
  });

  router.post('/finance/vendors', requirePerm('transaction.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const vendorCode = String(req.body?.vendorCode || '').trim().toUpperCase();
      const vendorName = String(req.body?.vendorName || '').trim();
      if (!vendorCode || !vendorName) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'vendorCode and vendorName are required.' };
      const id = `vnd-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(`INSERT INTO e2e_ap_vendors (id, tenant_id, vendor_code, vendor_name, country_code, tax_number, currency_code, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`)
        .run(id, u.tenantId, vendorCode, vendorName, String(req.body?.countryCode || 'AE').toUpperCase(), req.body?.taxNumber || null, String(req.body?.currencyCode || 'AED').toUpperCase(), u.id, now);
      res.status(201).json({ success: true, data: { id, vendorCode, vendorName } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/finance/bills', requirePerm('transaction.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const rows = store.db
      .prepare(`SELECT b.*, v.vendor_name FROM e2e_ap_bills b JOIN e2e_ap_vendors v ON v.id = b.vendor_id WHERE b.tenant_id = ? ORDER BY b.created_at DESC`)
      .all(u.tenantId);
    res.json({ success: true, data: { bills: rows } });
  });

  router.post('/finance/bills', requirePerm('transaction.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const vendorId = String(req.body?.vendorId || '').trim();
      const billNumber = String(req.body?.billNumber || '').trim();
      const amount = Number(req.body?.amount || 0);
      const currencyCode = String(req.body?.currencyCode || 'AED').toUpperCase();
      if (!vendorId || !billNumber || amount <= 0) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'vendorId, billNumber, and positive amount are required.' };
      const vnd = store.db.prepare(`SELECT id FROM e2e_ap_vendors WHERE id = ? AND tenant_id = ?`).get(vendorId, u.tenantId);
      if (!vnd) throw { statusCode: 404, code: 'VENDOR_NOT_FOUND', message: 'Vendor not found.' };
      const amountMinor = decimalToMinor(amount, currencyCode);
      const taxMinor = decimalToMinor(Number(req.body?.tax || 0), currencyCode);
      const id = `bil-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(`INSERT INTO e2e_ap_bills (id, tenant_id, vendor_id, bill_number, amount_minor, tax_minor, total_minor, paid_minor, currency_code, status, due_date, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'DRAFT', ?, ?, ?, ?)`)
        .run(id, u.tenantId, vendorId, billNumber, amountMinor, taxMinor, amountMinor + taxMinor, currencyCode, req.body?.dueDate || now.slice(0, 10), u.id, now, now);
      res.status(201).json({ success: true, data: { id, vendorId, billNumber, status: 'DRAFT' } });
    } catch (err: any) {
      if (String(err?.message || '').includes('UNIQUE')) {
        return handleError(res, { statusCode: 409, code: 'DUPLICATE_BILL', message: 'Duplicate supplier bill number for this vendor.' });
      }
      handleError(res, err);
    }
  });

  // Banking & Reconciliation
  router.get('/finance/bank-accounts', requirePerm('transaction.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const accounts = store.db.prepare(`SELECT * FROM e2e_bank_accounts WHERE tenant_id = ? ORDER BY created_at DESC`).all(u.tenantId);
    const transactions = store.db.prepare(`SELECT * FROM e2e_bank_transactions WHERE tenant_id = ? ORDER BY tx_date DESC, created_at DESC LIMIT 100`).all(u.tenantId);
    res.json({ success: true, data: { accounts, transactions } });
  });

  router.post('/finance/bank-accounts', requirePerm('transaction.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const accountName = String(req.body?.accountName || '').trim();
      const bankName = String(req.body?.bankName || '').trim();
      const iban = String(req.body?.iban || '').trim();
      const currencyCode = String(req.body?.currencyCode || 'AED').toUpperCase();
      if (!accountName || !bankName || !iban) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'accountName, bankName, and iban are required.' };
      const id = `bnk-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(`INSERT INTO e2e_bank_accounts (id, tenant_id, account_name, bank_name, iban, currency_code, balance_minor, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 'ACTIVE', ?, ?)`)
        .run(id, u.tenantId, accountName, bankName, iban, currencyCode, u.id, now);
      res.status(201).json({ success: true, data: { id, accountName, bankName, iban, currencyCode } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/finance/bank-transactions/import', requirePerm('transaction.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const bankAccountId = String(req.body?.bankAccountId || '').trim();
      const acct = store.db.prepare(`SELECT * FROM e2e_bank_accounts WHERE id = ? AND tenant_id = ?`).get(bankAccountId, u.tenantId) as any;
      if (!acct) throw { statusCode: 404, code: 'BANK_ACCOUNT_NOT_FOUND', message: 'Bank account not found.' };
      const items = Array.isArray(req.body?.transactions) ? req.body.transactions : [];
      if (items.length === 0) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'transactions array is required.' };
      const now = new Date().toISOString();
      const inserted: string[] = [];
      store.runInTransaction(() => {
        for (const item of items) {
          const id = `btx-${crypto.randomUUID()}`;
          const amountMinor = decimalToMinor(Number(item.amount || 0), acct.currency_code);
          const dir = String(item.direction || 'CREDIT').toUpperCase() === 'DEBIT' ? 'DEBIT' : 'CREDIT';
          store.db
            .prepare(`INSERT INTO e2e_bank_transactions (id, tenant_id, bank_account_id, tx_date, direction, amount_minor, currency_code, reference, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(id, u.tenantId, bankAccountId, String(item.txDate || now.slice(0, 10)), dir, amountMinor, acct.currency_code, String(item.reference || id), item.description || null, now);
          inserted.push(id);
        }
      });
      res.status(201).json({ success: true, data: { importedCount: inserted.length, transactionIds: inserted } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/finance/bank-transactions/:id/reconcile', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const btx = store.db.prepare(`SELECT * FROM e2e_bank_transactions WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!btx) throw { statusCode: 404, code: 'BANK_TX_NOT_FOUND', message: 'Bank transaction not found.' };
      const receiptId = req.body?.receiptId ? String(req.body.receiptId).trim() : null;
      if (receiptId) {
        const rcp = store.db.prepare(`SELECT * FROM e2e_consultancy_receipts WHERE id = ? AND tenant_id = ?`).get(receiptId, u.tenantId) as any;
        if (!rcp) throw { statusCode: 404, code: 'RECEIPT_NOT_FOUND', message: 'Receipt not found.' };
        if (Number(rcp.amount_minor) !== Number(btx.amount_minor)) {
          throw { statusCode: 400, code: 'AMOUNT_MISMATCH', message: 'Bank transaction amount does not match receipt amount.' };
        }
      }
      const now = new Date().toISOString();
      store.runInTransaction(() => {
        store.db
          .prepare(`UPDATE e2e_bank_transactions SET matched_receipt_id = ?, reconciled = 1, reconciled_by = ?, reconciled_at = ? WHERE id = ? AND tenant_id = ?`)
          .run(receiptId, u.id, now, btx.id, u.tenantId);
        if (receiptId) {
          store.db
            .prepare(`UPDATE e2e_consultancy_receipts SET reconciled = 1, reconciled_at = ? WHERE id = ? AND tenant_id = ?`)
            .run(now, receiptId, u.tenantId);
        }
      });
      store.appendAudit(u.tenantId, u.id, u.role, 'BANK_TRANSACTION_RECONCILED', 'BANK_TRANSACTION', btx.id, { receiptId });
      res.json({ success: true, data: { id: btx.id, reconciled: true, matchedReceiptId: receiptId, reconciledAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Consultancy Credit Notes (with balanced GL reversal)
  router.post('/practice/invoices/:id/credit-note', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const inv = store.db.prepare(`SELECT * FROM e2e_consultancy_invoices WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!inv) throw { statusCode: 404, code: 'INVOICE_NOT_FOUND', message: 'Consultancy invoice not found.' };
      if (!['ISSUED', 'PARTIALLY_PAID'].includes(inv.status)) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: 'Credit note can only be issued for ISSUED or PARTIALLY_PAID invoices.' };
      }
      const amount = Number(req.body?.amount || 0);
      const reason = String(req.body?.reason || '').trim();
      if (!Number.isFinite(amount) || amount <= 0 || !reason) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Positive amount and reason are required.' };
      }
      const amountMinor = decimalToMinor(amount, inv.currency_code);
      const outstandingMinor = Number(inv.total_minor) - Number(inv.paid_minor);
      if (amountMinor > outstandingMinor) {
        throw { statusCode: 400, code: 'EXCEEDS_OUTSTANDING', message: 'Credit note amount exceeds outstanding invoice balance.' };
      }
      const cnId = `ccn-${crypto.randomUUID()}`;
      const cnNumber = `CCN-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const entity = store.db.prepare(`SELECT id FROM e2e_legal_entities WHERE tenant_id = ? ORDER BY created_at ASC LIMIT 1`).get(u.tenantId) as { id: string } | undefined;
      let jeId: string | null = null;
      const now = new Date().toISOString();
      const newTotalMinor = Number(inv.total_minor) - amountMinor;
      const nextStatus = newTotalMinor <= Number(inv.paid_minor) ? 'PAID' : inv.status;

      store.runInTransaction(() => {
        if (entity) {
          jeId = postBalancedPracticeJournal({
            tenantId: u.tenantId,
            legalEntityId: entity.id,
            userId: u.id,
            currency: inv.currency_code,
            description: `Credit Note ${cnNumber} against ${inv.invoice_number}`,
            lines: [
              { accountCode: '4000', debitMinor: amountMinor, creditMinor: 0, lineDesc: `Reverse Revenue ${cnNumber}` },
              { accountCode: '1100', debitMinor: 0, creditMinor: amountMinor, lineDesc: `Reduce AR ${inv.invoice_number}` },
            ],
          });
        }
        store.db
          .prepare(`INSERT INTO e2e_consultancy_credit_notes (id, tenant_id, invoice_id, credit_note_number, amount_minor, currency_code, reason, journal_entry_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(cnId, u.tenantId, inv.id, cnNumber, amountMinor, inv.currency_code, reason, jeId, u.id, now);
        store.db
          .prepare(`UPDATE e2e_consultancy_invoices SET total_minor = ?, status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
          .run(newTotalMinor, nextStatus, now, inv.id, u.tenantId);
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'CONSULTANCY_CREDIT_NOTE_ISSUED', 'CONSULTANCY_CREDIT_NOTE', cnId, { invoiceId: inv.id, amountMinor, journalEntryId: jeId });
      res.status(201).json({
        success: true,
        data: { id: cnId, creditNoteNumber: cnNumber, invoiceId: inv.id, invoiceStatus: nextStatus, newTotal: minorToDecimalString(newTotalMinor, inv.currency_code), journalEntryId: jeId },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // AP Bill Approval (SoD) & Payment
  router.post('/finance/bills/:id/approve', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const bill = store.db.prepare(`SELECT * FROM e2e_ap_bills WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!bill) throw { statusCode: 404, code: 'BILL_NOT_FOUND', message: 'Supplier bill not found.' };
      if (bill.status !== 'DRAFT') throw { statusCode: 409, code: 'INVALID_STATE', message: `Bill is already ${bill.status}.` };
      if (bill.created_by === u.id) throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Separation of duties: creator cannot approve their own supplier bill.' };
      const now = new Date().toISOString();
      store.db.prepare(`UPDATE e2e_ap_bills SET status = 'APPROVED', approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(u.id, now, now, bill.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'AP_BILL_APPROVED', 'AP_BILL', bill.id, {});
      res.json({ success: true, data: { id: bill.id, status: 'APPROVED', approvedBy: u.id, approvedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/finance/bills/:id/pay', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const bill = store.db.prepare(`SELECT * FROM e2e_ap_bills WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!bill) throw { statusCode: 404, code: 'BILL_NOT_FOUND', message: 'Supplier bill not found.' };
      if (bill.status !== 'APPROVED') throw { statusCode: 409, code: 'APPROVAL_REQUIRED', message: 'Bill must be APPROVED before recording payment.' };
      const paymentReference = String(req.body?.paymentReference || '').trim();
      if (!paymentReference) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'paymentReference is required.' };
      const now = new Date().toISOString();
      store.db.prepare(`UPDATE e2e_ap_bills SET paid_minor = total_minor, status = 'PAID', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(now, bill.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'AP_BILL_PAID', 'AP_BILL', bill.id, { paymentReference });
      res.json({ success: true, data: { id: bill.id, status: 'PAID', paymentReference } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Permission-Aware Global Search across all tenant-scoped business objects
  router.get('/search', (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const q = String(req.query.q || '').trim().toLowerCase();
      if (q.length < 2) {
        return res.json({ success: true, data: { query: q, results: [] } });
      }
      const like = `%${q}%`;
      const results: Array<{ kind: string; id: string; title: string; subtitle: string; route: string }> = [];

      if (u.permissions.includes('company.read')) {
        const clients = store.db
          .prepare(`SELECT id, client_code, legal_name_en, country_code FROM e2e_clients WHERE tenant_id = ? AND (LOWER(legal_name_en) LIKE ? OR LOWER(client_code) LIKE ?) LIMIT 5`)
          .all(u.tenantId, like, like) as any[];
        for (const c of clients) results.push({ kind: 'CLIENT', id: c.id, title: c.legal_name_en, subtitle: `${c.client_code} · ${c.country_code}`, route: 'clients' });

        const engs = store.db
          .prepare(`SELECT id, engagement_number, title, country_code FROM e2e_engagements WHERE tenant_id = ? AND (LOWER(title) LIKE ? OR LOWER(engagement_number) LIKE ?) LIMIT 5`)
          .all(u.tenantId, like, like) as any[];
        for (const e of engs) results.push({ kind: 'ENGAGEMENT', id: e.id, title: e.title, subtitle: `${e.engagement_number} · ${e.country_code}`, route: 'engagements' });
      }
      if (u.permissions.includes('entity.read')) {
        const ents = store.db
          .prepare(`SELECT id, legal_name_en, country_code, cr_number FROM e2e_legal_entities WHERE tenant_id = ? AND (LOWER(legal_name_en) LIKE ? OR LOWER(COALESCE(cr_number,'')) LIKE ?) LIMIT 5`)
          .all(u.tenantId, like, like) as any[];
        for (const e of ents) results.push({ kind: 'ENTITY', id: e.id, title: e.legal_name_en, subtitle: `${e.country_code} · ${e.cr_number || ''}`, route: 'entities' });
      }
      if (u.permissions.includes('document.read')) {
        const docs = store.db
          .prepare(`SELECT id, file_name, document_type FROM e2e_documents WHERE tenant_id = ? AND LOWER(file_name) LIKE ? LIMIT 5`)
          .all(u.tenantId, like) as any[];
        for (const d of docs) results.push({ kind: 'DOCUMENT', id: d.id, title: d.file_name, subtitle: d.document_type, route: 'documents' });
      }
      if (u.permissions.includes('workflow.read')) {
        const tasks = store.db
          .prepare(`SELECT id, title, status FROM e2e_tasks WHERE tenant_id = ? AND LOWER(title) LIKE ? LIMIT 5`)
          .all(u.tenantId, like) as any[];
        for (const t of tasks) results.push({ kind: 'TASK', id: t.id, title: t.title, subtitle: t.status, route: 'tasks-timesheets' });
      }
      if (u.permissions.includes('tax.read')) {
        const asms = store.db
          .prepare(`SELECT id, tax_type, tax_period, country_code FROM e2e_tax_assessments WHERE tenant_id = ? AND (LOWER(tax_period) LIKE ? OR LOWER(tax_type) LIKE ?) LIMIT 5`)
          .all(u.tenantId, like, like) as any[];
        for (const a of asms) results.push({ kind: 'TAX_ASSESSMENT', id: a.id, title: `${a.country_code} ${a.tax_type} (${a.tax_period})`, subtitle: a.id, route: 'tax-workspace' });
      }
      if (u.permissions.includes('invoice.read')) {
        const invs = store.db
          .prepare(`SELECT id, invoice_number, description, status FROM e2e_consultancy_invoices WHERE tenant_id = ? AND (LOWER(invoice_number) LIKE ? OR LOWER(description) LIKE ?) LIMIT 5`)
          .all(u.tenantId, like, like) as any[];
        for (const i of invs) results.push({ kind: 'INVOICE', id: i.id, title: i.invoice_number, subtitle: `${i.description} · ${i.status}`, route: 'billing' });
      }
      if (u.permissions.includes('user.read')) {
        const users = store.db
          .prepare(`SELECT u.id, u.full_name, u.email FROM e2e_users u JOIN e2e_memberships m ON m.user_id = u.id WHERE m.tenant_id = ? AND m.is_active = 1 AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ?) LIMIT 5`)
          .all(u.tenantId, like, like) as any[];
        for (const usr of users) results.push({ kind: 'USER', id: usr.id, title: usr.full_name, subtitle: usr.email, route: 'settings' });
      }

      res.json({ success: true, data: { query: q, results } });
    } catch (err) {
      handleError(res, err);
    }
  });
}
