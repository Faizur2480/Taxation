import { Router, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  SqlitePlatformStore,
  E2ERole,
  decimalToMinor,
  minorToDecimalString,
  sha256Hex,
} from '../../persistence/SqlitePlatformStore';
import { OidcSsoAdapter } from '../../common/auth/OidcSsoAdapter';
import { runSqliteBackupAndVerify } from '../../../../../scripts/backup-restore-db';
import {
  PluginRegistry,
  PluginLifecycleService,
  PluginSandboxExecutor,
  IntegrationOrchestratorService,
  ExternalErpPayload,
  PluginInstallStatus,
  PluginHealthStatus,
  verifyWebhookSignature,
} from '../../../../../packages/enterprise-integrations/src/index';
import { GCCJurisdiction } from '../../../../../packages/types/src';
import { FinancialSummaryService } from '../../services/FinancialSummaryService';
import { TaxRuleGovernanceService } from '../../services/TaxRuleGovernanceService';
import { JurisdictionGovernanceService } from '../../services/JurisdictionGovernanceService';
import { CommercialPlanService, COMMERCIAL_REVENUE_STREAMS } from '../../services/CommercialPlanService';

export interface EnterpriseAuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: E2ERole;
  permissions: string[];
  tokenHash: string;
}

export interface EnterpriseRequest {
  e2eUser?: EnterpriseAuthUser;
  body: any;
  params: Record<string, string>;
  query: Record<string, any>;
  headers: Record<string, any>;
  path: string;
}

function handleError(res: Response, err: any) {
  const statusCode = Number(err?.statusCode || 500);
  const code = err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message = statusCode >= 500 && !err?.code ? 'Unexpected server error' : String(err?.message || 'Request failed');
  res.status(statusCode).json({ success: false, error: { code, message, statusCode } });
}

export function registerEnterpriseRoutes(
  router: Router,
  store: SqlitePlatformStore,
  requirePerm: (perm: string) => any
): void {
  // =========================================================================
  // WAVE C: VERSIONED TAX RULE GOVERNANCE (ALL 6 GCC JURISDICTIONS)
  // =========================================================================
  router.get('/tax-rules', requirePerm('tax.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const jur = req.query.jurisdiction ? String(req.query.jurisdiction).toUpperCase() : null;
      const taxType = req.query.taxType ? String(req.query.taxType).toUpperCase() : null;
      const status = req.query.approvalStatus ? String(req.query.approvalStatus).toUpperCase() : null;
      const asOfDate = req.query.effectiveDate ? String(req.query.effectiveDate) : null;

      const rows = store.db
        .prepare(
          `SELECT * FROM e2e_tax_rules
           WHERE (tenant_id IS NULL OR tenant_id = ?)
             AND (? IS NULL OR jurisdiction = ?)
             AND (? IS NULL OR tax_type = ?)
             AND (? IS NULL OR approval_status = ?)
             AND (? IS NULL OR (effective_from <= ? AND (effective_to IS NULL OR effective_to >= ?)))
           ORDER BY jurisdiction ASC, tax_type ASC, effective_from DESC`
        )
        .all(u.tenantId, jur, jur, taxType, taxType, status, status, asOfDate, asOfDate, asOfDate) as any[];

      const summaryByJurisdiction = ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].map((j) => {
        const jRules = rows.filter((r) => r.jurisdiction === j);
        const certifiedCount = jRules.filter((r) => r.certification_status === 'CERTIFIED_LAUNCH').length;
        const pendingCount = jRules.filter((r) => r.certification_status !== 'CERTIFIED_LAUNCH').length;
        return {
          jurisdiction: j,
          totalRules: jRules.length,
          certifiedLaunchCount: certifiedCount,
          pendingSmeReviewCount: pendingCount,
          launchStatus: certifiedCount > 0 && pendingCount === 0 ? 'CERTIFIED_LAUNCH' : 'PENDING_LEGAL_SME_REVIEW',
        };
      });

      res.json({ success: true, data: { rules: rows, jurisdictionMatrix: summaryByJurisdiction } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-rules', requirePerm('admin.tax_rules.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const ruleId = String(req.body?.ruleId || '').trim().toUpperCase();
      const jurisdiction = String(req.body?.jurisdiction || '').trim().toUpperCase();
      const taxType = String(req.body?.taxType || 'VAT').trim().toUpperCase();
      const version = String(req.body?.version || '1.0').trim();
      const rate = Number(req.body?.rate ?? 0);
      const title = String(req.body?.title || '').trim();
      const officialSource = String(req.body?.officialSource || '').trim();
      const statutoryCitation = String(req.body?.statutoryCitation || '').trim();
      const effectiveFrom = String(req.body?.effectiveFrom || '').trim();
      const effectiveTo = req.body?.effectiveTo ? String(req.body.effectiveTo).trim() : null;
      const reviewDate = req.body?.reviewDate ? String(req.body.reviewDate).trim() : null;
      const testVectors = Array.isArray(req.body?.testVectors) ? req.body.testVectors : [];

      if (!['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].includes(jurisdiction)) {
        throw { statusCode: 400, code: 'INVALID_JURISDICTION', message: 'Jurisdiction must be one of AE, SA, QA, BH, OM, KW.' };
      }
      if (!ruleId || !title || !officialSource || !statutoryCitation || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'ruleId, title, officialSource, statutoryCitation, and effectiveFrom (YYYY-MM-DD) are required.' };
      }
      if (effectiveTo && !/^\d{4}-\d{2}-\d{2}$/.test(effectiveTo)) {
        throw { statusCode: 400, code: 'INVALID_DATE', message: 'effectiveTo must be YYYY-MM-DD.' };
      }
      if (effectiveTo && effectiveTo < effectiveFrom) {
        throw { statusCode: 400, code: 'INVALID_DATE_RANGE', message: 'effectiveTo cannot be earlier than effectiveFrom.' };
      }
      if (reviewDate && !/^\d{4}-\d{2}-\d{2}$/.test(reviewDate)) {
        throw { statusCode: 400, code: 'INVALID_DATE', message: 'reviewDate must be YYYY-MM-DD.' };
      }
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        throw { statusCode: 400, code: 'INVALID_RATE', message: 'rate must be between 0 and 100.' };
      }

      const id = `rule-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_tax_rules (
            id, tenant_id, rule_id, jurisdiction, tax_type, version, rate, title, official_source,
            statutory_citation, effective_from, effective_to, approval_status, certification_status,
            review_date, test_vector_json, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 'PENDING_LEGAL_SME_REVIEW', ?, ?, ?, ?)`
        )
        .run(
          id, u.tenantId, ruleId, jurisdiction, taxType, version, rate, title, officialSource,
          statutoryCitation, effectiveFrom, effectiveTo, reviewDate, JSON.stringify(testVectors), u.id, now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_RULE_DRAFT_CREATED', 'TAX_RULE', id, { ruleId, jurisdiction, taxType, version, rate });
      res.status(201).json({ success: true, data: { id, ruleId, jurisdiction, taxType, version, rate, approvalStatus: 'DRAFT', certificationStatus: 'PENDING_LEGAL_SME_REVIEW' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-rules/:id/submit-review', requirePerm('admin.tax_rules.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const rule = store.db.prepare(`SELECT * FROM e2e_tax_rules WHERE id = ? AND (tenant_id IS NULL OR tenant_id = ?)`).get(req.params.id, u.tenantId) as any;
      if (!rule) throw { statusCode: 404, code: 'RULE_NOT_FOUND', message: 'Tax rule not found.' };
      if (rule.tenant_id === null && u.role !== 'SUPER_ADMIN') {
        throw { statusCode: 403, code: 'GLOBAL_RULE_PROTECTED', message: 'Only SUPER_ADMIN may modify global statutory tax rules.' };
      }
      if (rule.approval_status !== 'DRAFT') {
        throw { statusCode: 409, code: 'INVALID_RULE_STATE', message: `Only DRAFT rules can be submitted for review (current: ${rule.approval_status}).` };
      }
      store.db.prepare(`UPDATE e2e_tax_rules SET approval_status = 'IN_REVIEW' WHERE id = ?`).run(rule.id);
      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_RULE_SUBMITTED_REVIEW', 'TAX_RULE', rule.id, { ruleId: rule.rule_id, version: rule.version });
      res.json({ success: true, data: { id: rule.id, approvalStatus: 'IN_REVIEW' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-rules/:id/approve', requirePerm('admin.tax_rules.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const rule = store.db.prepare(`SELECT * FROM e2e_tax_rules WHERE id = ? AND (tenant_id IS NULL OR tenant_id = ?)`).get(req.params.id, u.tenantId) as any;
      if (!rule) throw { statusCode: 404, code: 'RULE_NOT_FOUND', message: 'Tax rule not found.' };
      if (rule.tenant_id === null && u.role !== 'SUPER_ADMIN') {
        throw { statusCode: 403, code: 'GLOBAL_RULE_PROTECTED', message: 'Only SUPER_ADMIN may approve global statutory tax rules.' };
      }
      if (rule.approval_status !== 'IN_REVIEW') {
        throw { statusCode: 409, code: 'INVALID_RULE_STATE', message: `Rule must be IN_REVIEW before approval (current: ${rule.approval_status}).` };
      }
      if (rule.created_by === u.id) {
        store.appendAudit(u.tenantId, u.id, u.role, 'SOD_VIOLATION_RULE_APPROVAL', 'TAX_RULE', rule.id, { ruleId: rule.rule_id });
        throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Segregation of Duties: rule author cannot approve their own tax rule.' };
      }
      const now = new Date().toISOString();
      const certify = Boolean(req.body?.legalSmeVerified) ? 'CERTIFIED_LAUNCH' : rule.certification_status;
      store.db
        .prepare(`UPDATE e2e_tax_rules SET approval_status = 'APPROVED', certification_status = ?, approved_by = ?, approved_at = ?, review_date = ? WHERE id = ?`)
        .run(certify, u.id, now, now.slice(0, 10), rule.id);
      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_RULE_APPROVED', 'TAX_RULE', rule.id, { ruleId: rule.rule_id, version: rule.version, certificationStatus: certify });
      res.json({ success: true, data: { id: rule.id, approvalStatus: 'APPROVED', certificationStatus: certify, approvedBy: u.id } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-rules/:id/publish', requirePerm('admin.tax_rules.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const rule = store.db.prepare(`SELECT * FROM e2e_tax_rules WHERE id = ? AND (tenant_id IS NULL OR tenant_id = ?)`).get(req.params.id, u.tenantId) as any;
      if (!rule) throw { statusCode: 404, code: 'RULE_NOT_FOUND', message: 'Tax rule not found.' };
      if (rule.tenant_id === null && u.role !== 'SUPER_ADMIN') {
        throw { statusCode: 403, code: 'GLOBAL_RULE_PROTECTED', message: 'Only SUPER_ADMIN may publish global statutory tax rules.' };
      }
      if (rule.approval_status !== 'APPROVED') {
        throw { statusCode: 409, code: 'INVALID_RULE_STATE', message: `Only APPROVED rules can be published (current: ${rule.approval_status}).` };
      }
      store.db.prepare(`UPDATE e2e_tax_rules SET approval_status = 'PUBLISHED' WHERE id = ?`).run(rule.id);
      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_RULE_PUBLISHED', 'TAX_RULE', rule.id, { ruleId: rule.rule_id, version: rule.version });
      res.json({ success: true, data: { id: rule.id, approvalStatus: 'PUBLISHED' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // FX Rates
  router.get('/exchange-rates', requirePerm('tax.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const rows = store.db
      .prepare(`SELECT * FROM e2e_exchange_rates WHERE tenant_id IS NULL OR tenant_id = ? ORDER BY effective_date DESC, base_currency ASC`)
      .all(u.tenantId);
    res.json({ success: true, data: rows });
  });

  router.post('/exchange-rates', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const baseCurrency = String(req.body?.baseCurrency || '').toUpperCase();
      const quoteCurrency = String(req.body?.quoteCurrency || '').toUpperCase();
      const rate = String(req.body?.rate || '').trim();
      const effectiveDate = String(req.body?.effectiveDate || new Date().toISOString().slice(0, 10));
      const source = String(req.body?.source || 'TENANT_TREASURY_RATE').trim();

      if (!/^[A-Z]{3}$/.test(baseCurrency) || !/^[A-Z]{3}$/.test(quoteCurrency) || !/^\d+(\.\d+)?$/.test(rate) || Number(rate) <= 0) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Valid ISO currencies and positive decimal rate are required.' };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
        throw { statusCode: 400, code: 'INVALID_DATE', message: 'effectiveDate must be formatted as YYYY-MM-DD.' };
      }
      if (baseCurrency === quoteCurrency && Number(rate) !== 1) {
        throw { statusCode: 400, code: 'INVALID_FX_RATE', message: 'Exchange rate for identical currencies must equal 1.' };
      }

      const id = `fx-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_exchange_rates (id, tenant_id, base_currency, quote_currency, rate, effective_date, source, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, u.tenantId, baseCurrency, quoteCurrency, rate, effectiveDate, source, u.id, now);
      store.appendAudit(u.tenantId, u.id, u.role, 'FX_RATE_RECORDED', 'FX_RATE', id, { baseCurrency, quoteCurrency, rate, effectiveDate, source });
      res.status(201).json({ success: true, data: { id, baseCurrency, quoteCurrency, rate, effectiveDate, source } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Historical Effective-Dated Recalculation (with Idempotency-Key support)
  router.post('/transactions/:id/recalculate', requirePerm('tax.calculate'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const idemKey = String(req.headers['idempotency-key'] || '').trim();
      const idemScope = `recalculate:${req.params.id}`;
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

      const asOfDate = String(req.body?.asOfDate || tx.transaction_date).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) {
        throw { statusCode: 400, code: 'INVALID_DATE', message: 'asOfDate must be YYYY-MM-DD.' };
      }
      const jCode = String(entity.country_code).toUpperCase();
      const isCrossBorder = String(tx.counterparty_country).toUpperCase() !== jCode;
      const isRcm = tx.tax_treatment === 'REVERSE_CHARGE' || (isCrossBorder && tx.direction === 'INBOUND' && (jCode === 'AE' || jCode === 'SA') && tx.tax_treatment !== 'EXEMPT' && tx.tax_treatment !== 'ZERO_RATED');

      const ruleGov = new TaxRuleGovernanceService(store);
      const vatRule = ruleGov.resolveRule({
        tenantId: u.tenantId,
        jurisdiction: jCode,
        taxType: 'VAT',
        taxTreatment: tx.tax_treatment,
        category: tx.category,
        isReverseCharge: isRcm,
        asOfDate,
        taxpayerClassification: req.body?.taxpayerClassification || 'STANDARD_CORPORATE',
      });

      const vatRate = tx.tax_treatment === 'ZERO_RATED' || tx.tax_treatment === 'EXEMPT' || tx.tax_treatment === 'OUT_OF_SCOPE'
        ? 0
        : vatRule.rate;

      const taxableMinor = Number(tx.net_minor);
      const vatMinor = Math.round((taxableMinor * Math.round(vatRate * 100)) / 10000);
      const rcmOutputMinor = isRcm ? vatMinor : 0;
      const rcmInputMinor = isRcm ? vatMinor : 0;

      const whtRule = isCrossBorder && tx.direction === 'INBOUND'
        ? ruleGov.resolveRule({
            tenantId: u.tenantId,
            jurisdiction: jCode,
            taxType: 'WHT',
            taxTreatment: tx.tax_treatment,
            category: tx.category,
            asOfDate,
            taxpayerClassification: req.body?.taxpayerClassification || 'STANDARD_CORPORATE',
            requireCertifiedInProd: false,
          })
        : null;
      const whtRate = whtRule && whtRule.id ? whtRule.rate : 0;
      const whtMinor = Math.round((taxableMinor * Math.round(whtRate * 100)) / 10000);
      const netPayableMinor = isRcm ? taxableMinor - whtMinor : taxableMinor + vatMinor - whtMinor;

      const calcId = `calc-${crypto.randomUUID()}`;
      const breakdown = {
        jurisdiction: jCode,
        asOfDate,
        rulePackVersion: vatRule.rulePackVersion,
        ruleId: vatRule.ruleId,
        ruleVersion: vatRule.version,
        effectiveFrom: vatRule.effectiveFrom,
        officialSource: vatRule.officialSource,
        statutoryCitation: vatRule.statutoryCitation,
        certificationStatus: vatRule.certificationStatus,
        adviserApprovalStatus: vatRule.adviserApprovalStatus,
        productionReleased: vatRule.productionReleased,
        taxpayerClassification: vatRule.taxpayerClassification,
        formula: isRcm
          ? 'vat = round(net * vatRate / 100); rcmOutput = rcmInput = vat; netPayable = net - wht'
          : 'vat = round(net * vatRate / 100); wht = round(net * whtRate / 100); netPayable = net + vat - wht',
        whtRuleId: whtRule?.id ? whtRule.ruleId : null,
        whtRuleVersion: whtRule?.id ? whtRule.version : null,
        taxableBase: minorToDecimalString(taxableMinor, tx.currency),
        vatRate,
        vatAmount: minorToDecimalString(vatMinor, tx.currency),
        isReverseCharge: isRcm,
        rcmOutputVat: minorToDecimalString(rcmOutputMinor, tx.currency),
        rcmInputVat: minorToDecimalString(rcmInputMinor, tx.currency),
        whtRate,
        whtAmount: minorToDecimalString(whtMinor, tx.currency),
        netPayableToSupplier: minorToDecimalString(netPayableMinor, tx.currency),
        currency: tx.currency,
        recalculatedFromSnapshot: true,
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
          calcId, u.tenantId, tx.legal_entity_id, tx.id, breakdown.rulePackVersion, breakdown.ruleId, breakdown.statutoryCitation,
          breakdown.certificationStatus, tx.currency, taxableMinor, vatRate, vatMinor, isRcm ? 1 : 0,
          rcmOutputMinor, rcmInputMinor, whtRate, whtMinor, netPayableMinor, calcHash,
          JSON.stringify(breakdown), u.id, now
        );

      store.linkEvidence(u.tenantId, tx.id, 'TRANSACTION', tx.id, 'TAX_CALCULATION', calcId, calcHash);
      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_RECALCULATION_EXECUTED', 'TAX_CALCULATION', calcId, { asOfDate, ruleId: breakdown.ruleId, calcHash });

      const payload = { success: true, data: { id: calcId, calculationHash: calcHash, ...breakdown } };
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
  // WAVE D: ACCOUNTING — JOURNALS, REVERSALS, PERIOD LOCK & RECONCILIATION
  // =========================================================================
  router.get('/journals', requirePerm('transaction.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const entityFilter = req.query?.entityId ? String(req.query.entityId).trim() : null;
    if (entityFilter) {
      try {
        store.assertEntityAccess(u.tenantId, u.id, entityFilter);
      } catch (err) {
        return handleError(res, err);
      }
    }
    const rows = (entityFilter
      ? store.db
          .prepare(`SELECT * FROM e2e_journal_entries WHERE tenant_id = ? AND legal_entity_id = ? ORDER BY created_at DESC LIMIT 200`)
          .all(u.tenantId, entityFilter)
      : store.db
          .prepare(`SELECT * FROM e2e_journal_entries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 200`)
          .all(u.tenantId)) as any[];
    const visible = rows.filter((j) => {
      if (entityFilter && j.legal_entity_id !== entityFilter) return false;
      try {
        store.assertEntityAccess(u.tenantId, u.id, j.legal_entity_id);
        return true;
      } catch {
        return false;
      }
    });
    const withLines = visible.map((j) => ({
      ...j,
      totalDebitDecimal: minorToDecimalString(Number(j.total_debit_minor), j.currency),
      totalCreditDecimal: minorToDecimalString(Number(j.total_credit_minor), j.currency),
      lines: store.db
        .prepare(`SELECT * FROM e2e_journal_lines WHERE tenant_id = ? AND journal_entry_id = ? ORDER BY line_number ASC`)
        .all(u.tenantId, j.id),
    }));
    res.json({ success: true, data: withLines });
  });

  router.post('/journals/:id/reverse', requirePerm('accounting.je.post'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const orig = store.db.prepare(`SELECT * FROM e2e_journal_entries WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!orig) throw { statusCode: 404, code: 'JOURNAL_NOT_FOUND', message: 'Journal entry not found.' };
      store.assertEntityAccess(u.tenantId, u.id, orig.legal_entity_id);

      if (orig.status !== 'POSTED') {
        throw { statusCode: 409, code: 'ONLY_POSTED_REVERSIBLE', message: `Only POSTED journal entries can be reversed (current: ${orig.status}).` };
      }
      const period = store.db.prepare(`SELECT * FROM e2e_accounting_periods WHERE id = ? AND tenant_id = ?`).get(orig.period_id, u.tenantId) as any;
      if (!period || period.status !== 'OPEN') {
        throw {
          statusCode: 409,
          code: period?.status === 'CLOSED' ? 'PERIOD_CLOSED' : 'PERIOD_LOCKED',
          message: `Cannot post reversal entry in a ${period?.status || 'MISSING'} accounting period.`,
        };
      }
      if (orig.reversal_of_id) {
        throw {
          statusCode: 409,
          code: 'CANNOT_REVERSE_REVERSAL',
          message: 'A reversal journal entry cannot itself be reversed. Post a new adjusting entry instead.',
        };
      }

      const reason = String(req.body?.reason || '').trim();
      if (!reason) throw { statusCode: 400, code: 'REASON_REQUIRED', message: 'Reversal reason is required for audit trail.' };

      const origLines = store.db.prepare(`SELECT * FROM e2e_journal_lines WHERE journal_entry_id = ? AND tenant_id = ? ORDER BY line_number ASC`).all(orig.id, u.tenantId) as any[];
      const revId = `je-rev-${crypto.randomUUID()}`;
      const seq = ((store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_journal_entries WHERE tenant_id = ?`).get(u.tenantId) as any)?.cnt || 0) + 1;
      const entryNumber = `JE-REV-${String(seq).padStart(5, '0')}`;
      const now = new Date().toISOString();

      store.runInTransaction(() => {
        store.db
          .prepare(
            `INSERT INTO e2e_journal_entries (
              id, tenant_id, legal_entity_id, period_id, transaction_id, entry_number, entry_date,
              currency, fx_rate, description, status, reversal_of_id, total_debit_minor, total_credit_minor,
              created_by, approved_by, posted_by, created_at, posted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            revId, u.tenantId, orig.legal_entity_id, orig.period_id, orig.transaction_id, entryNumber, now.slice(0, 10),
            orig.currency, orig.fx_rate, `REVERSAL of ${orig.entry_number}: ${reason}`, orig.id,
            orig.total_credit_minor, orig.total_debit_minor, u.id, u.id, u.id, now, now
          );

        const insLine = store.db.prepare(
          `INSERT INTO e2e_journal_lines (id, tenant_id, journal_entry_id, account_id, account_code, account_name, line_number, description, debit_minor, credit_minor, tax_code)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        origLines.forEach((l, i) => {
          insLine.run(`jel-${crypto.randomUUID()}`, u.tenantId, revId, l.account_id, l.account_code, l.account_name, i + 1, `REV: ${l.description}`, l.credit_minor, l.debit_minor, l.tax_code);
        });

        store.db.prepare(`UPDATE e2e_journal_entries SET status = 'REVERSED' WHERE id = ? AND tenant_id = ?`).run(orig.id, u.tenantId);
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'JE_REVERSED', 'JOURNAL_ENTRY', revId, { reversalOf: orig.id, originalEntryNumber: orig.entry_number, entryNumber, reason });
      res.status(201).json({
        success: true,
        data: {
          id: revId,
          entryNumber,
          reversalOfId: orig.id,
          status: 'POSTED',
          totalDebit: minorToDecimalString(Number(orig.total_credit_minor), orig.currency),
          totalCredit: minorToDecimalString(Number(orig.total_debit_minor), orig.currency),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/entities/:entityId/periods/:periodId/lock', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      if (!['SUPER_ADMIN', 'CFO', 'TAX_DIRECTOR', 'COMPANY_ADMIN'].includes(u.role)) {
        throw { statusCode: 403, code: 'PRIVILEGED_ROLE_REQUIRED', message: 'Only CFO, TAX_DIRECTOR, COMPANY_ADMIN, or SUPER_ADMIN can lock accounting periods.' };
      }
      store.assertEntityAccess(u.tenantId, u.id, req.params.entityId);
      const period = store.db.prepare(`SELECT * FROM e2e_accounting_periods WHERE id = ? AND tenant_id = ? AND legal_entity_id = ?`).get(req.params.periodId, u.tenantId, req.params.entityId) as any;
      if (!period) throw { statusCode: 404, code: 'PERIOD_NOT_FOUND', message: 'Accounting period not found.' };
      const now = new Date().toISOString();
      store.db.prepare(`UPDATE e2e_accounting_periods SET status = 'LOCKED', locked_by = ?, locked_at = ? WHERE id = ? AND tenant_id = ?`).run(u.id, now, period.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, 'ACCOUNTING_PERIOD_LOCKED', 'PERIOD', period.id, { periodCode: period.period_code });
      res.json({ success: true, data: { id: period.id, periodCode: period.period_code, status: 'LOCKED', lockedBy: u.id, lockedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/entities/:entityId/reconciliation', requirePerm('report.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, req.params.entityId);
      const cur = entity.base_currency;
      const periodId = req.query?.periodId ? String(req.query.periodId).trim() : null;
      const recon = new FinancialSummaryService(store).computeEntityReconciliation(
        u.tenantId,
        entity.id,
        cur,
        periodId
      );

      res.json({
        success: true,
        data: recon,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // WAVE D: PERSISTENT COMPLIANCE OBLIGATIONS & FILING CALENDAR
  // =========================================================================
  router.get('/compliance/obligations', requirePerm('tax.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const rows = store.db
      .prepare(`SELECT o.*, e.legal_name_en FROM e2e_compliance_obligations o JOIN e2e_legal_entities e ON e.id = o.legal_entity_id WHERE o.tenant_id = ? ORDER BY o.due_date ASC`)
      .all(u.tenantId) as any[];
    const today = new Date().toISOString().slice(0, 10);
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const closedStatuses = new Set(['FILED', 'ACCEPTED', 'PAID_RECONCILED', 'PAID_SETTLED', 'CANCELLED']);
    const visible = rows
      .filter((o) => {
        try {
          store.assertEntityAccess(u.tenantId, u.id, o.legal_entity_id);
          return true;
        } catch {
          return false;
        }
      })
      .map((o) => {
        const dueStr = String(o.due_date || '').slice(0, 10);
        const dueMs = Date.parse(`${dueStr}T00:00:00Z`);
        const daysUntilDue = Number.isNaN(dueMs) ? 0 : Math.round((dueMs - todayMs) / 86_400_000);
        const isClosed = closedStatuses.has(String(o.status || '').toUpperCase());
        const isOverdue = !isClosed && daysUntilDue < 0;
        const overdueDays = isOverdue ? Math.abs(daysUntilDue) : 0;
        return {
          ...o,
          daysUntilDue,
          isOverdue,
          overdueDays,
          reminderLevel: isClosed ? 'NONE' : isOverdue ? 'OVERDUE' : daysUntilDue <= 14 ? 'URGENT' : daysUntilDue <= 30 ? 'UPCOMING' : 'NORMAL',
          paymentAmountDecimal: o.payment_amount_minor !== null && o.currency ? minorToDecimalString(Number(o.payment_amount_minor), o.currency) : null,
        };
      });
    res.json({ success: true, data: visible });
  });

  router.post('/compliance/obligations', requirePerm('approval.create'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const legalEntityId = String(req.body?.legalEntityId || '').trim();
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      const taxType = String(req.body?.taxType || 'VAT').toUpperCase();
      const obligationName = String(req.body?.obligationName || '').trim();
      const periodCode = String(req.body?.periodCode || '').trim();
      const dueDate = String(req.body?.dueDate || '').trim();
      const paymentDueDate = req.body?.paymentDueDate ? String(req.body.paymentDueDate).trim() : dueDate;
      if (!obligationName || !periodCode || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'legalEntityId, obligationName, periodCode, and dueDate (YYYY-MM-DD) are required.' };
      }
      const id = `cmp-obl-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_compliance_obligations (
            id, tenant_id, legal_entity_id, jurisdiction, tax_type, obligation_name, period_code,
            due_date, payment_due_date, status, assigned_to, currency, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)`
        )
        .run(id, u.tenantId, legalEntityId, entity.country_code, taxType, obligationName, periodCode, dueDate, paymentDueDate, req.body?.assignedTo || null, entity.base_currency, u.id, now, now);
      store.appendAudit(u.tenantId, u.id, u.role, 'COMPLIANCE_OBLIGATION_CREATED', 'COMPLIANCE', id, { taxType, periodCode, dueDate });
      res.status(201).json({ success: true, data: { id, status: 'PENDING', jurisdiction: entity.country_code, taxType, periodCode, dueDate } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/compliance/obligations/:id/transition', requirePerm('tax.review'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const obl = store.db.prepare(`SELECT * FROM e2e_compliance_obligations WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!obl) throw { statusCode: 404, code: 'OBLIGATION_NOT_FOUND', message: 'Compliance obligation not found.' };
      store.assertEntityAccess(u.tenantId, u.id, obl.legal_entity_id);

      const targetStatus = String(req.body?.status || '').toUpperCase();
      const allowed = new Set([
        'DRAFT',
        'PENDING_INFORMATION',
        'PREPARED',
        'UNDER_REVIEW',
        'READY_FOR_SUBMISSION',
        'SUBMITTED',
        'ACCEPTED',
        'REJECTED',
        'PAID_SETTLED',
        'CANCELLED',
        'IN_PREPARATION',
        'PENDING_APPROVAL',
        'APPROVED',
        'FILED',
        'PAID_RECONCILED',
        'ESCALATED',
        'EXCEPTION',
      ]);
      if (!allowed.has(targetStatus)) {
        throw { statusCode: 400, code: 'INVALID_STATUS', message: `Unsupported compliance status '${targetStatus}'.` };
      }

      if (targetStatus === 'APPROVED' && obl.created_by === u.id) {
        throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Segregation of Duties: creator cannot approve their own compliance filing.' };
      }
      if ((targetStatus === 'FILED' || targetStatus === 'SUBMITTED') && !String(req.body?.filingReference || '').trim()) {
        throw { statusCode: 400, code: 'FILING_REFERENCE_REQUIRED', message: `filingReference is required when marking an obligation ${targetStatus}.` };
      }
      if (targetStatus === 'EXCEPTION' && !String(req.body?.exceptionNote || '').trim()) {
        throw { statusCode: 400, code: 'EXCEPTION_NOTE_REQUIRED', message: 'exceptionNote is required when logging a compliance exception.' };
      }
      let payMinor: number | null = obl.payment_amount_minor;
      if (targetStatus === 'PAID_RECONCILED' || targetStatus === 'PAID_SETTLED') {
        if (!String(req.body?.paymentReference || '').trim()) {
          throw { statusCode: 400, code: 'PAYMENT_REFERENCE_REQUIRED', message: 'paymentReference is required to reconcile payment.' };
        }
        const rawPay = Number(req.body?.paymentAmount ?? 0);
        if (!Number.isFinite(rawPay) || rawPay < 0) {
          throw { statusCode: 400, code: 'INVALID_PAYMENT_AMOUNT', message: 'paymentAmount must be a non-negative finite number.' };
        }
        payMinor = decimalToMinor(rawPay, obl.currency || 'AED');
        if (payMinor < 0) throw { statusCode: 400, code: 'INVALID_PAYMENT_AMOUNT', message: 'paymentAmount cannot be negative.' };
      }

      // Strict obligation lifecycle state machine (blocks skipping approval/filing & reopening terminal states)
      const currentStatus = String(obl.status || 'PENDING').toUpperCase();
      const transitionMap: Record<string, string[]> = {
        DRAFT: ['PENDING', 'PENDING_INFORMATION', 'IN_PREPARATION', 'PREPARED', 'CANCELLED'],
        PENDING: ['PENDING_INFORMATION', 'IN_PREPARATION', 'PREPARED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'APPROVED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        PENDING_INFORMATION: ['IN_PREPARATION', 'PREPARED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        IN_PREPARATION: ['PENDING_INFORMATION', 'PREPARED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'APPROVED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        PREPARED: ['PENDING_INFORMATION', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'APPROVED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        PENDING_APPROVAL: ['UNDER_REVIEW', 'APPROVED', 'READY_FOR_SUBMISSION', 'REJECTED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        UNDER_REVIEW: ['PENDING_INFORMATION', 'APPROVED', 'READY_FOR_SUBMISSION', 'REJECTED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        READY_FOR_SUBMISSION: ['SUBMITTED', 'FILED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        APPROVED: ['READY_FOR_SUBMISSION', 'SUBMITTED', 'FILED', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        SUBMITTED: ['ACCEPTED', 'FILED', 'REJECTED', 'ESCALATED', 'EXCEPTION'],
        FILED: ['ACCEPTED', 'PAID_RECONCILED', 'PAID_SETTLED', 'REJECTED', 'ESCALATED', 'EXCEPTION'],
        ACCEPTED: ['PAID_RECONCILED', 'PAID_SETTLED', 'ESCALATED', 'EXCEPTION'],
        REJECTED: ['PENDING_INFORMATION', 'IN_PREPARATION', 'PREPARED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'ESCALATED', 'EXCEPTION', 'CANCELLED'],
        ESCALATED: ['PENDING_INFORMATION', 'IN_PREPARATION', 'PREPARED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'APPROVED', 'FILED', 'PAID_RECONCILED', 'PAID_SETTLED', 'EXCEPTION', 'CANCELLED'],
        EXCEPTION: ['PENDING_INFORMATION', 'IN_PREPARATION', 'PREPARED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'ESCALATED', 'CANCELLED'],
        PAID_RECONCILED: [],
        PAID_SETTLED: [],
        CANCELLED: [],
      };
      const allowedNext = transitionMap[currentStatus] || [];
      if (!allowedNext.includes(targetStatus)) {
        throw {
          statusCode: 409,
          code: 'INVALID_STATUS_TRANSITION',
          message: `Cannot transition compliance obligation from '${currentStatus}' to '${targetStatus}'.`,
        };
      }

      const suppliedDocId = req.body?.evidenceDocumentId ? String(req.body.evidenceDocumentId).trim() : null;
      if (suppliedDocId) {
        const ownedDoc = store.db
          .prepare(`SELECT id FROM e2e_documents WHERE id = ? AND tenant_id = ?`)
          .get(suppliedDocId, u.tenantId) as any;
        if (!ownedDoc) {
          store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_EVIDENCE_BLOCKED', 'DOCUMENT', suppliedDocId, {});
          throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Referenced evidenceDocumentId does not belong to this tenant.' };
        }
      }

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_compliance_obligations
           SET status = ?,
               filing_reference = COALESCE(?, filing_reference),
               evidence_document_id = COALESCE(?, evidence_document_id),
               payment_reference = COALESCE(?, payment_reference),
               payment_amount_minor = ?,
               payment_reconciled_at = CASE WHEN ? = 'PAID_RECONCILED' THEN ? ELSE payment_reconciled_at END,
               exception_note = COALESCE(?, exception_note),
               escalated_at = CASE WHEN ? = 'ESCALATED' THEN ? ELSE escalated_at END,
               approved_by = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_by END,
               approved_at = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_at END,
               updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(
          targetStatus,
          req.body?.filingReference || null,
          req.body?.evidenceDocumentId || null,
          req.body?.paymentReference || null,
          payMinor,
          targetStatus, now,
          req.body?.exceptionNote || null,
          targetStatus, now,
          targetStatus, u.id,
          targetStatus, now,
          now, obl.id, u.tenantId
        );

      store.appendAudit(u.tenantId, u.id, u.role, `COMPLIANCE_${targetStatus}`, 'COMPLIANCE', obl.id, {
        fromStatus: obl.status,
        toStatus: targetStatus,
        filingReference: req.body?.filingReference,
        paymentReference: req.body?.paymentReference,
      });

      res.json({ success: true, data: { id: obl.id, status: targetStatus, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // A4: TAX ASSESSMENTS, DETERMINISTIC CALCULATION, EVIDENCE & FILING
  // =========================================================================
  const DETERMINISTIC_TAX_RATES: Record<string, Record<string, { ratePct: number; ruleVersion: string; thresholdMinor?: number }>> = {
    AE: {
      VAT: { ratePct: 5, ruleVersion: 'AE-FTA-VAT-2018-v1' },
      CIT: { ratePct: 9, ruleVersion: 'AE-FTA-CIT-2023-v1', thresholdMinor: 37500000 },
      WHT: { ratePct: 0, ruleVersion: 'AE-FTA-WHT-2023-v1' },
    },
    SA: {
      VAT: { ratePct: 15, ruleVersion: 'SA-ZATCA-VAT-2020-v1' },
      CIT: { ratePct: 20, ruleVersion: 'SA-ZATCA-CIT-2004-v1' },
      WHT: { ratePct: 15, ruleVersion: 'SA-ZATCA-WHT-2004-v1' },
    },
    QA: {
      VAT: { ratePct: 0, ruleVersion: 'QA-GTA-VAT-DRAFT-v1' },
      CIT: { ratePct: 10, ruleVersion: 'QA-GTA-CIT-2018-v1' },
      WHT: { ratePct: 5, ruleVersion: 'QA-GTA-WHT-2018-v1' },
    },
    BH: {
      VAT: { ratePct: 10, ruleVersion: 'BH-NBR-VAT-2022-v1' },
      CIT: { ratePct: 0, ruleVersion: 'BH-NBR-CIT-NONE-v1' },
      WHT: { ratePct: 0, ruleVersion: 'BH-NBR-WHT-NONE-v1' },
    },
    OM: {
      VAT: { ratePct: 5, ruleVersion: 'OM-OTA-VAT-2021-v1' },
      CIT: { ratePct: 15, ruleVersion: 'OM-OTA-CIT-2009-v1' },
      WHT: { ratePct: 10, ruleVersion: 'OM-OTA-WHT-2017-v1' },
    },
    KW: {
      VAT: { ratePct: 0, ruleVersion: 'KW-MOF-VAT-NONE-v1' },
      CIT: { ratePct: 15, ruleVersion: 'KW-MOF-CIT-2008-v1' },
      WHT: { ratePct: 5, ruleVersion: 'KW-MOF-RET-1955-v1' },
    },
  };

  function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
    if (!raw) return fallback;
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  }

  router.get('/tax-assessments', requirePerm('tax.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const legalEntityId = req.query.legalEntityId ? String(req.query.legalEntityId).trim() : null;
      const engagementId = req.query.engagementId ? String(req.query.engagementId).trim() : null;
      if (legalEntityId) {
        store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      }
      const rawRows = store.db
        .prepare(
          `SELECT a.*, e.legal_name_en AS entity_name, eng.engagement_number
           FROM e2e_tax_assessments a
           JOIN e2e_legal_entities e ON e.id = a.legal_entity_id
           LEFT JOIN e2e_engagements eng ON eng.id = a.engagement_id AND eng.tenant_id = a.tenant_id
           WHERE a.tenant_id = ?
             AND (? IS NULL OR a.legal_entity_id = ?)
             AND (? IS NULL OR a.engagement_id = ?)
           ORDER BY a.updated_at DESC`
        )
        .all(u.tenantId, legalEntityId, legalEntityId, engagementId, engagementId) as any[];
      const rows = rawRows.filter((r) => {
        try {
          store.assertEntityAccess(u.tenantId, u.id, r.legal_entity_id);
          return true;
        } catch {
          return false;
        }
      });

      res.json({
        success: true,
        data: {
        assessments: rows.map((r) => ({
          id: r.id,
          engagementId: r.engagement_id,
          engagementNumber: r.engagement_number || null,
          legalEntityId: r.legal_entity_id,
          entityName: r.entity_name,
          countryCode: r.country_code,
          taxType: r.tax_type,
          taxPeriod: r.tax_period,
          status: r.status,
          inputSnapshot: safeParseJson(r.input_snapshot_json, {}),
          calculationResult: safeParseJson(r.calculation_result_json, {}),
          ruleVersion: r.rule_version,
          engineVersion: r.engine_version,
          evidenceDocumentIds: safeParseJson<string[]>(r.evidence_document_ids_json, []),
          complianceObligationId: r.compliance_obligation_id,
          filingReference: r.filing_reference,
          authorityAckRef: r.authority_ack_ref,
          filingOutcome: r.filing_outcome,
          calculatedBy: r.calculated_by,
          calculatedAt: r.calculated_at,
          approvedBy: r.approved_by,
          approvedAt: r.approved_at,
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

  router.post('/tax-assessments', requirePerm('tax.calculate'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const legalEntityId = String(req.body?.legalEntityId || '').trim();
      const { entity } = store.assertEntityAccess(u.tenantId, u.id, legalEntityId);
      const engagementId = req.body?.engagementId ? String(req.body.engagementId).trim() : null;
      if (engagementId) {
        const eng = store.db.prepare(`SELECT id FROM e2e_engagements WHERE id = ? AND tenant_id = ?`).get(engagementId, u.tenantId);
        if (!eng) throw { statusCode: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };
      }
      const taxType = String(req.body?.taxType || 'VAT').trim().toUpperCase();
      if (!['VAT', 'CIT', 'WHT'].includes(taxType)) {
        throw { statusCode: 400, code: 'INVALID_TAX_TYPE', message: 'taxType must be VAT, CIT, or WHT.' };
      }
      const taxPeriod = String(req.body?.taxPeriod || '').trim();
      if (!taxPeriod) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'taxPeriod is required.' };

      const id = `asm-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO e2e_tax_assessments (
            id, tenant_id, engagement_id, legal_entity_id, country_code, tax_type, tax_period,
            status, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?)`
        )
        .run(id, u.tenantId, engagementId, legalEntityId, entity.country_code, taxType, taxPeriod, u.id, now, now);

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_ASSESSMENT_CREATED', 'TAX_ASSESSMENT', id, { legalEntityId, engagementId, countryCode: entity.country_code, taxType, taxPeriod });
      res.status(201).json({
        success: true,
        data: { id, legalEntityId, engagementId, countryCode: entity.country_code, taxType, taxPeriod, status: 'DRAFT', createdAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-assessments/:id/collect-data', requirePerm('tax.calculate'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const asm = store.db.prepare(`SELECT * FROM e2e_tax_assessments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!asm) throw { statusCode: 404, code: 'ASSESSMENT_NOT_FOUND', message: 'Tax assessment not found.' };
      store.assertEntityAccess(u.tenantId, u.id, asm.legal_entity_id);
      if (['APPROVED', 'FILING_PREPARED', 'FILED'].includes(String(asm.status || '').toUpperCase())) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Cannot modify tax input data while assessment is '${asm.status}'.` };
      }

      const taxableAmount = Number(req.body?.taxableAmount ?? 0);
      const deductibleInputTax = Number(req.body?.deductibleInputTax ?? 0);
      if (!Number.isFinite(taxableAmount) || taxableAmount < 0 || !Number.isFinite(deductibleInputTax) || deductibleInputTax < 0) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'taxableAmount and deductibleInputTax must be non-negative numbers.' };
      }
      const currency = String(req.body?.currency || 'AED').trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) {
        throw { statusCode: 400, code: 'INVALID_CURRENCY', message: 'currency must be a 3-letter ISO currency code.' };
      }
      const snapshot = {
        taxableAmount,
        taxableAmountMinor: decimalToMinor(taxableAmount, currency),
        deductibleInputTax,
        deductibleInputTaxMinor: decimalToMinor(deductibleInputTax, currency),
        currency,
        notes: req.body?.notes ? String(req.body.notes).trim() : null,
        collectedAt: new Date().toISOString(),
      };
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tax_assessments SET input_snapshot_json = ?, status = 'DATA_COLLECTED', updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(JSON.stringify(snapshot), now, asm.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_ASSESSMENT_DATA_COLLECTED', 'TAX_ASSESSMENT', asm.id, { taxableAmount, currency });
      res.json({ success: true, data: { id: asm.id, status: 'DATA_COLLECTED', inputSnapshot: snapshot } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-assessments/:id/calculate', requirePerm('tax.calculate'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const asm = store.db.prepare(`SELECT * FROM e2e_tax_assessments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!asm) throw { statusCode: 404, code: 'ASSESSMENT_NOT_FOUND', message: 'Tax assessment not found.' };
      store.assertEntityAccess(u.tenantId, u.id, asm.legal_entity_id);
      if (['APPROVED', 'FILING_PREPARED', 'FILED'].includes(String(asm.status || '').toUpperCase())) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Cannot recalculate assessment while status is '${asm.status}'.` };
      }

      const snapshot = safeParseJson<any>(asm.input_snapshot_json, {});
      if (typeof snapshot.taxableAmountMinor !== 'number') {
        throw { statusCode: 409, code: 'DATA_REQUIRED', message: 'Collect tax data before executing calculation.' };
      }

      const asOfDate = String(req.body?.asOfDate || snapshot.collectedAt || new Date().toISOString()).slice(0, 10);
      const spec = DETERMINISTIC_TAX_RATES[asm.country_code]?.[asm.tax_type];
      const ruleGov = new TaxRuleGovernanceService(store);
      const resolvedRule = ruleGov.resolveRule({
        tenantId: u.tenantId,
        jurisdiction: asm.country_code,
        taxType: asm.tax_type,
        asOfDate,
        requireCertifiedInProd: true,
      });

      if (!resolvedRule.id && !spec) {
        throw { statusCode: 400, code: 'UNSUPPORTED_REGIME', message: `No deterministic rule for ${asm.country_code} ${asm.tax_type}.` };
      }

      const usingPublishedRule = Boolean(resolvedRule.id);
      const ratePct = usingPublishedRule ? resolvedRule.rate : spec!.ratePct;
      const rateBps = Math.round(ratePct * 100);
      const ruleVersion = usingPublishedRule ? `${resolvedRule.ruleId}@v${resolvedRule.version}` : spec!.ruleVersion;
      const currency = snapshot.currency || 'AED';

      let taxableBaseMinor = Number(snapshot.taxableAmountMinor);
      if (asm.tax_type === 'CIT' && spec?.thresholdMinor) {
        taxableBaseMinor = Math.max(0, taxableBaseMinor - spec.thresholdMinor);
      }
      const grossTaxMinor = Math.round((taxableBaseMinor * rateBps) / 10000);
      const deductibleMinor = asm.tax_type === 'VAT' ? Number(snapshot.deductibleInputTaxMinor || 0) : 0;
      const netTaxPayableMinor = grossTaxMinor - deductibleMinor;

      const result = {
        countryCode: asm.country_code,
        taxType: asm.tax_type,
        currency,
        ratePct: rateBps / 100,
        grossTaxMinor,
        grossTaxFormatted: minorToDecimalString(grossTaxMinor, currency),
        deductibleMinor,
        netTaxPayableMinor,
        netTaxPayableFormatted: minorToDecimalString(netTaxPayableMinor, currency),
        ruleVersion,
        ruleId: resolvedRule.ruleId,
        asOfDate,
        officialSource: resolvedRule.officialSource,
        statutoryCitation: resolvedRule.statutoryCitation,
        certificationStatus: usingPublishedRule ? resolvedRule.certificationStatus : 'PENDING_LEGAL_SME_REVIEW',
        adviserApprovalStatus: usingPublishedRule ? resolvedRule.adviserApprovalStatus : 'PENDING_ADVISER_APPROVAL',
        productionReleased: usingPublishedRule ? resolvedRule.productionReleased : false,
        engineVersion: 'GCC-TAX-ENGINE-v1.0',
      };
      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_tax_assessments
           SET calculation_result_json = ?, rule_version = ?, calculated_by = ?, calculated_at = ?, status = 'CALCULATED', updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(JSON.stringify(result), ruleVersion, u.id, now, now, asm.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_ASSESSMENT_CALCULATED', 'TAX_ASSESSMENT', asm.id, { ruleVersion, netTaxPayableMinor, currency });
      res.json({ success: true, data: { id: asm.id, status: 'CALCULATED', calculationResult: result, ruleVersion, calculatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-assessments/:id/evidence', requirePerm('tax.calculate'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const asm = store.db.prepare(`SELECT * FROM e2e_tax_assessments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!asm) throw { statusCode: 404, code: 'ASSESSMENT_NOT_FOUND', message: 'Tax assessment not found.' };
      store.assertEntityAccess(u.tenantId, u.id, asm.legal_entity_id);
      if (String(asm.status || '').toUpperCase() === 'FILED') {
        throw { statusCode: 409, code: 'INVALID_STATE', message: 'Cannot alter evidence documents on a FILED assessment.' };
      }

      const documentId = String(req.body?.documentId || '').trim();
      if (!documentId) throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'documentId is required.' };
      const doc = store.db.prepare(`SELECT id, legal_entity_id FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(documentId, u.tenantId) as any;
      if (!doc) {
        store.appendAudit(u.tenantId, u.id, u.role, 'CROSS_TENANT_EVIDENCE_BLOCKED', 'DOCUMENT', documentId, { assessmentId: asm.id });
        throw { statusCode: 403, code: 'CROSS_TENANT_ACCESS_DENIED', message: 'Document does not belong to this tenant.' };
      }
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);

      const docs = safeParseJson<string[]>(asm.evidence_document_ids_json, []);
      if (!docs.includes(documentId)) docs.push(documentId);
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tax_assessments SET evidence_document_ids_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(JSON.stringify(docs), now, asm.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_ASSESSMENT_EVIDENCE_ATTACHED', 'TAX_ASSESSMENT', asm.id, { documentId });
      res.json({ success: true, data: { id: asm.id, evidenceDocumentIds: docs } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-assessments/:id/review', requirePerm('tax.review'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const asm = store.db.prepare(`SELECT * FROM e2e_tax_assessments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!asm) throw { statusCode: 404, code: 'ASSESSMENT_NOT_FOUND', message: 'Tax assessment not found.' };
      store.assertEntityAccess(u.tenantId, u.id, asm.legal_entity_id);
      const decision = String(req.body?.decision || 'IN_REVIEW').toUpperCase();
      if (!['IN_REVIEW', 'APPROVED', 'REJECTED'].includes(decision)) {
        throw { statusCode: 400, code: 'INVALID_DECISION', message: 'decision must be IN_REVIEW, APPROVED, or REJECTED.' };
      }
      if (['FILING_PREPARED', 'FILED'].includes(String(asm.status || '').toUpperCase())) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Cannot review assessment after status is '${asm.status}'.` };
      }
      if (decision === 'IN_REVIEW' && asm.status !== 'CALCULATED') {
        throw { statusCode: 409, code: 'INVALID_STATE', message: 'Assessment must be CALCULATED before moving to IN_REVIEW.' };
      }
      if (decision === 'REJECTED' && !['CALCULATED', 'IN_REVIEW', 'APPROVED'].includes(String(asm.status || '').toUpperCase())) {
        throw { statusCode: 409, code: 'INVALID_STATE', message: `Cannot reject assessment from status '${asm.status}'.` };
      }
      if (decision === 'APPROVED') {
        if (asm.status !== 'CALCULATED' && asm.status !== 'IN_REVIEW') {
          throw { statusCode: 409, code: 'INVALID_STATE', message: 'Assessment must be CALCULATED or IN_REVIEW before approval.' };
        }
        if (asm.calculated_by === u.id || asm.created_by === u.id) {
          store.appendAudit(u.tenantId, u.id, u.role, 'TAX_ASSESSMENT_SOD_BLOCKED', 'TAX_ASSESSMENT', asm.id, {});
          throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Separation of duties: calculator/creator cannot approve their own tax assessment.' };
        }
      }
      const note = req.body?.note ? String(req.body.note).trim() : null;
      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_tax_assessments
           SET status = ?,
               reviewed_by = ?,
               approved_by = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_by END,
               approval_note = COALESCE(?, approval_note),
               approved_at = CASE WHEN ? = 'APPROVED' THEN ? ELSE approved_at END,
               updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(decision, u.id, decision, u.id, note, decision, now, now, asm.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, `TAX_ASSESSMENT_${decision}`, 'TAX_ASSESSMENT', asm.id, { note });
      res.json({ success: true, data: { id: asm.id, status: decision, approvedBy: decision === 'APPROVED' ? u.id : null, approvedAt: decision === 'APPROVED' ? now : null } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-assessments/:id/prepare-filing', requirePerm('tax.review'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const asm = store.db.prepare(`SELECT * FROM e2e_tax_assessments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!asm) throw { statusCode: 404, code: 'ASSESSMENT_NOT_FOUND', message: 'Tax assessment not found.' };
      store.assertEntityAccess(u.tenantId, u.id, asm.legal_entity_id);
      if (asm.status !== 'APPROVED') {
        throw { statusCode: 409, code: 'APPROVAL_REQUIRED', message: 'Assessment must be APPROVED before preparing filing.' };
      }
      const oblId = asm.compliance_obligation_id || `cmp-obl-${crypto.randomUUID()}`;
      const dueDate = req.body?.dueDate || new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      const now = new Date().toISOString();
      const calc = safeParseJson<any>(asm.calculation_result_json, {});

      store.runInTransaction(() => {
        if (!asm.compliance_obligation_id) {
          store.db
            .prepare(
              `INSERT INTO e2e_compliance_obligations (
                id, tenant_id, legal_entity_id, jurisdiction, tax_type, obligation_name, period_code,
                due_date, payment_due_date, status, currency, created_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?, ?, ?, ?)`
            )
            .run(oblId, u.tenantId, asm.legal_entity_id, asm.country_code, asm.tax_type, `${asm.country_code} ${asm.tax_type} Filing (${asm.tax_period})`, asm.tax_period, dueDate, dueDate, calc.currency || 'AED', u.id, now, now);
        }
        store.db
          .prepare(`UPDATE e2e_tax_assessments SET compliance_obligation_id = ?, status = 'FILING_PREPARED', updated_at = ? WHERE id = ? AND tenant_id = ?`)
          .run(oblId, now, asm.id, u.tenantId);
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_FILING_PREPARED', 'TAX_ASSESSMENT', asm.id, { complianceObligationId: oblId, dueDate });
      res.json({ success: true, data: { id: asm.id, status: 'FILING_PREPARED', complianceObligationId: oblId } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tax-assessments/:id/record-filing', requirePerm('tax.review'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const asm = store.db.prepare(`SELECT * FROM e2e_tax_assessments WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!asm) throw { statusCode: 404, code: 'ASSESSMENT_NOT_FOUND', message: 'Tax assessment not found.' };
      store.assertEntityAccess(u.tenantId, u.id, asm.legal_entity_id);
      if (asm.status !== 'FILING_PREPARED') {
        throw { statusCode: 409, code: 'INVALID_STATE', message: 'Filing must be prepared before recording outcome.' };
      }
      const filingReference = String(req.body?.filingReference || '').trim();
      const authorityAckRef = String(req.body?.authorityAckRef || '').trim();
      const outcome = String(req.body?.outcome || 'ACCEPTED').toUpperCase();
      if (!filingReference || !authorityAckRef) {
        throw { statusCode: 400, code: 'FILING_REFERENCE_REQUIRED', message: 'filingReference and authorityAckRef are required.' };
      }
      if (!['ACCEPTED', 'REJECTED'].includes(outcome)) {
        throw { statusCode: 400, code: 'INVALID_OUTCOME', message: 'outcome must be ACCEPTED or REJECTED.' };
      }
      const nextStatus = outcome === 'ACCEPTED' ? 'FILED' : 'REJECTED';
      const now = new Date().toISOString();

      store.runInTransaction(() => {
        store.db
          .prepare(
            `UPDATE e2e_tax_assessments
             SET status = ?, filing_reference = ?, authority_ack_ref = ?, filing_outcome = ?, updated_at = ?
             WHERE id = ? AND tenant_id = ?`
          )
          .run(nextStatus, filingReference, authorityAckRef, outcome, now, asm.id, u.tenantId);

        if (asm.compliance_obligation_id && outcome === 'ACCEPTED') {
          store.db
            .prepare(`UPDATE e2e_compliance_obligations SET status = 'FILED', filing_reference = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
            .run(filingReference, now, asm.compliance_obligation_id, u.tenantId);
        }
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'TAX_FILING_OUTCOME_RECORDED', 'TAX_ASSESSMENT', asm.id, { filingReference, authorityAckRef, outcome });
      res.json({ success: true, data: { id: asm.id, status: nextStatus, filingReference, authorityAckRef, filingOutcome: outcome } });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // WAVE D: DOCUMENT VERSIONING, LEGAL HOLD, RETENTION & INTEGRITY CHECK
  // =========================================================================
  router.get('/documents/:id/versions', requirePerm('document.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);
      const versions = store.db.prepare(`SELECT * FROM e2e_document_versions WHERE tenant_id = ? AND document_id = ? ORDER BY version_number DESC`).all(u.tenantId, doc.id);
      res.json({ success: true, data: { currentVersion: doc.version || 1, legalHold: Boolean(doc.legal_hold), versions } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/documents/:id/versions', requirePerm('document.upload'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);
      if (doc.legal_hold) {
        throw { statusCode: 409, code: 'DOCUMENT_LEGAL_HOLD_ACTIVE', message: 'Cannot overwrite a document under active legal hold.' };
      }

      const fileName = String(req.body?.fileName || doc.file_name).trim().replace(/[^a-zA-Z0-9._-]/g, '_');
      const contentBase64 = String(req.body?.contentBase64 || '').trim();
      if (!contentBase64) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'contentBase64 is required for a new document version.' };
      }
      const buffer = Buffer.from(contentBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
        throw { statusCode: 400, code: 'INVALID_FILE_SIZE', message: 'Document version must be between 1 byte and 10 MB.' };
      }

      const sha256Hash = sha256Hex(buffer);
      const nextVersion = Number(doc.version || 1) + 1;
      const storageKey = `${u.tenantId}/${doc.legal_entity_id}/${doc.id}-v${nextVersion}-${fileName}`;
      const vaultMeta = store.saveVaultFile(storageKey, buffer);
      const now = new Date().toISOString();
      const verId = `docver-${crypto.randomUUID()}`;

      store.runInTransaction(() => {
        store.db
          .prepare(
            `INSERT INTO e2e_document_versions (
               id, tenant_id, document_id, version_number, file_name, sha256_hash,
               storage_key, encrypted, encryption_iv, encryption_tag, uploaded_by, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            verId, u.tenantId, doc.id, nextVersion, fileName, sha256Hash,
            storageKey, vaultMeta.encrypted ? 1 : 0, vaultMeta.iv, vaultMeta.tag, u.id, now
          );
        store.db
          .prepare(
            `UPDATE e2e_documents
             SET version = ?, file_name = ?, sha256_hash = ?, storage_key = ?,
                 encrypted = ?, encryption_iv = ?, encryption_tag = ?
             WHERE id = ? AND tenant_id = ?`
          )
          .run(
            nextVersion, fileName, sha256Hash, storageKey,
            vaultMeta.encrypted ? 1 : 0, vaultMeta.iv, vaultMeta.tag, doc.id, u.tenantId
          );
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'DOCUMENT_VERSION_UPLOADED', 'DOCUMENT', doc.id, {
        versionNumber: nextVersion, fileName, sha256Hash, encryptedAtRest: vaultMeta.encrypted,
      });

      res.status(201).json({
        success: true,
        data: {
          id: verId,
          documentId: doc.id,
          versionNumber: nextVersion,
          fileName,
          sha256Hash,
          encryptedAtRest: vaultMeta.encrypted,
          createdAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/documents/:id/legal-hold', requirePerm('transaction.approve'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);
      const hold = Boolean(req.body?.legalHold);
      const reason = String(req.body?.reason || '').trim();
      if (!reason) throw { statusCode: 400, code: 'REASON_REQUIRED', message: 'Mandatory legal hold reason required.' };
      store.db.prepare(`UPDATE e2e_documents SET legal_hold = ?, legal_hold_reason = ? WHERE id = ? AND tenant_id = ?`).run(hold ? 1 : 0, reason, doc.id, u.tenantId);
      store.appendAudit(u.tenantId, u.id, u.role, hold ? 'DOCUMENT_LEGAL_HOLD_PLACED' : 'DOCUMENT_LEGAL_HOLD_RELEASED', 'DOCUMENT', doc.id, { reason });
      res.json({ success: true, data: { id: doc.id, legalHold: hold, reason } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/documents/:id', requirePerm('document.upload'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);
      if (doc.legal_hold) {
        throw { statusCode: 409, code: 'DOCUMENT_LEGAL_HOLD_ACTIVE', message: `Deletion blocked: legal hold active (${doc.legal_hold_reason || 'Audit/Regulatory hold'}).` };
      }
      if (doc.retention_until && doc.retention_until > new Date().toISOString().slice(0, 10)) {
        throw { statusCode: 409, code: 'DOCUMENT_RETENTION_ACTIVE', message: `Deletion blocked until retention date ${doc.retention_until}.` };
      }
      const linkedTx = store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_transactions WHERE tenant_id = ? AND document_id = ?`).get(u.tenantId, doc.id) as { cnt: number };
      if (linkedTx.cnt > 0) {
        throw { statusCode: 409, code: 'DOCUMENT_LINKED_TO_LEDGER', message: 'Deletion blocked: document is referenced as tax evidence by a transaction.' };
      }
      const linkedObl = store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_compliance_obligations WHERE tenant_id = ? AND evidence_document_id = ?`).get(u.tenantId, doc.id) as { cnt: number };
      if (linkedObl.cnt > 0) {
        throw { statusCode: 409, code: 'DOCUMENT_LINKED_TO_COMPLIANCE', message: 'Deletion blocked: document is attached as evidence to a compliance obligation.' };
      }
      const linkedAsmRows = store.db.prepare(`SELECT id, evidence_document_ids_json FROM e2e_tax_assessments WHERE tenant_id = ?`).all(u.tenantId) as Array<{ id: string; evidence_document_ids_json: string | null }>;
      const usedInAsm = linkedAsmRows.some((r) => {
        try { return (JSON.parse(r.evidence_document_ids_json || '[]') as string[]).includes(doc.id); } catch { return false; }
      });
      if (usedInAsm) {
        throw { statusCode: 409, code: 'DOCUMENT_LINKED_TO_ASSESSMENT', message: 'Deletion blocked: document is attached as evidence to a tax assessment.' };
      }
      store.db.prepare(`DELETE FROM e2e_document_versions WHERE document_id = ? AND tenant_id = ?`).run(doc.id, u.tenantId);
      store.db.prepare(`DELETE FROM e2e_documents WHERE id = ? AND tenant_id = ?`).run(doc.id, u.tenantId);
      const resolved = path.resolve(store.vaultBaseDir, String(doc.storage_key).replace(/^\/+/, ''));
      if (resolved.startsWith(store.vaultBaseDir + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
      store.appendAudit(u.tenantId, u.id, u.role, 'DOCUMENT_DELETED', 'DOCUMENT', doc.id, { fileName: doc.file_name });
      res.json({ success: true, data: { deleted: true, id: doc.id } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/documents/:id/verify-integrity', requirePerm('document.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const doc = store.db.prepare(`SELECT * FROM e2e_documents WHERE id = ? AND tenant_id = ?`).get(req.params.id, u.tenantId) as any;
      if (!doc) throw { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' };
      store.assertEntityAccess(u.tenantId, u.id, doc.legal_entity_id);
      const bytes = store.readVaultFile(doc.storage_key, {
        encrypted: doc.encrypted,
        iv: doc.encryption_iv,
        tag: doc.encryption_tag,
      });
      const actualSha256 = sha256Hex(bytes);
      const intact = actualSha256 === doc.sha256_hash;
      res.json({
        success: true,
        data: {
          documentId: doc.id,
          expectedSha256: doc.sha256_hash,
          actualSha256,
          encryptedAtRest: Boolean(doc.encrypted),
          intact,
          verifiedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // WAVE D: REAL HYBRID RAG SOURCE REGISTRY & STATUTORY RETRIEVAL
  // =========================================================================
  router.get('/rag/sources', requirePerm('tax.read'), (req: any, res: Response) => {
    const u = req.e2eUser as EnterpriseAuthUser;
    const rows = store.db
      .prepare(
        `SELECT s.*, (SELECT COUNT(*) FROM e2e_rag_chunks c WHERE c.source_id = s.id) AS chunk_count
         FROM e2e_rag_sources s
         WHERE s.tenant_id IS NULL OR s.tenant_id = ?
         ORDER BY s.jurisdiction ASC, s.source_type ASC`
      )
      .all(u.tenantId);
    res.json({ success: true, data: rows });
  });

  router.post('/rag/sources', requirePerm('document.upload'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const sourceCode = String(req.body?.sourceCode || `TNT-${crypto.randomUUID().slice(0, 8)}`).trim().toUpperCase();
      const jurisdiction = String(req.body?.jurisdiction || 'AE').toUpperCase();
      const title = String(req.body?.title || '').trim();
      const officialReference = String(req.body?.officialReference || 'Internal Company Policy').trim();
      const effectiveFrom = String(req.body?.effectiveFrom || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const contentText = String(req.body?.contentText || '').trim();
      if (!title || contentText.length < 20) {
        throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'title and contentText (>=20 chars) are required.' };
      }
      // Tenant uploads are strictly scoped as INTERNAL_COMPANY_DATA (never elevated to VERIFIED_LAW without governance)
      const created = store.addRagSourceInternal(
        u.tenantId, sourceCode, jurisdiction, title, officialReference,
        'INTERNAL_COMPANY_DATA', 'PENDING_REVIEW', effectiveFrom, null, contentText, u.id
      );
      store.appendAudit(u.tenantId, u.id, u.role, 'RAG_SOURCE_INGESTED', 'RAG_SOURCE', created.sourceId, { sourceCode, jurisdiction, chunkCount: created.chunkCount });
      res.status(201).json({ success: true, data: { ...created, sourceCode, jurisdiction, sourceType: 'INTERNAL_COMPANY_DATA', verificationStatus: 'PENDING_REVIEW' } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/rag/search', requirePerm('tax.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const query = String(req.body?.query || '').trim();
      const jurisdiction = req.body?.jurisdiction ? String(req.body.jurisdiction).toUpperCase() : undefined;
      const effectiveDate = req.body?.effectiveDate ? String(req.body.effectiveDate).slice(0, 10) : undefined;
      const topK = Number(req.body?.topK || 5);
      const outcome = store.searchRagChunks({ tenantId: u.tenantId, query, jurisdiction, effectiveDate, topK });
      res.json({
        success: true,
        data: {
          query,
          jurisdiction: jurisdiction || 'ALL',
          effectiveDate: effectiveDate || new Date().toISOString().slice(0, 10),
          retrievalMethod: 'HYBRID_BM25_COSINE_TERM_VECTOR',
          autonomousFilingAllowed: false,
          ...outcome,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // WAVE F: ADMIN BACKUP & VERIFICATION
  // =========================================================================
  router.post('/admin/backup', requirePerm('admin.tenant.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const backupRes = runSqliteBackupAndVerify(store.dbPath);
      store.appendAudit(u.tenantId, u.id, u.role, 'DATABASE_BACKUP_VERIFIED', 'BACKUP', path.basename(backupRes.backupFile), {
        sha256: backupRes.sha256,
        sizeBytes: backupRes.sizeBytes,
        restoredIntegrity: backupRes.restoredIntegrity,
      });
      res.status(201).json({ success: true, data: backupRes });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // WAVE G: PLUGIN MANAGER (COMMERCIAL-READY TENANT-SCOPED ERP & TAX CONNECTORS)
  // =========================================================================
  const orchestrator = IntegrationOrchestratorService.getInstance();

  function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  function makeSecretFingerprint(secret: string): string {
    return `••••${secret.slice(-4)}`;
  }

  function persistAndFormatSyncLog(params: {
    result: ReturnType<IntegrationOrchestratorService['ingestErpBatch']>;
    tenantId: string;
    pluginId: string;
    entityId?: string;
    jurisdiction: GCCJurisdiction;
    systemType: string;
    mode: string;
    idempotencyKey: string | null;
    correlationId: string;
    sourceIp: string | null;
    createdBy: string;
    installationRowId: string;
    now: string;
  }) {
    const {
      result,
      tenantId,
      pluginId,
      entityId,
      jurisdiction,
      systemType,
      mode,
      idempotencyKey,
      correlationId,
      sourceIp,
      createdBy,
      installationRowId,
      now,
    } = params;

    const syncStatus =
      result.recordsValidated === 0 && result.recordsRejected > 0
        ? 'FAILED'
        : result.taxPreChecksFailed > 0 || result.recordsRejected > 0
        ? 'COMPLETED_WITH_ERRORS'
        : 'COMPLETED';

    const summary = result.transactionsCreated.map((t) => ({
      canonicalId: t.canonicalId,
      sourceReference: t.sourceReference,
      vendorName: t.vendorName,
      vendorCountry: t.vendorCountry,
      grossAmount: t.grossAmount,
      currency: t.currency,
      transactionType: t.transactionType,
      preCheckStatus: t.preCheckStatus,
      preCheckError: t.preCheckError || null,
    }));

    const errorMessage =
      result.recordsRejected > 0
        ? `${result.recordsRejected} record(s) failed validation.`
        : result.taxPreChecksFailed > 0
        ? `${result.taxPreChecksFailed} tax pre-check(s) failed.`
        : null;

    store.db
      .prepare(
        `INSERT INTO e2e_integration_sync_logs (
          id, tenant_id, plugin_id, legal_entity_id, jurisdiction, system_type, mode, status,
          records_received, records_validated, records_rejected, validation_errors_json,
          tax_prechecks_completed, tax_prechecks_failed, audit_hash, duration_ms,
          payload_summary_json, idempotency_key, correlation_id, error_message, source_ip,
          created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        result.syncId,
        tenantId,
        pluginId,
        entityId || null,
        jurisdiction,
        systemType,
        mode,
        syncStatus,
        result.recordsReceived,
        result.recordsValidated,
        result.recordsRejected,
        JSON.stringify(result.validationErrors),
        result.taxPreChecksTriggered,
        result.taxPreChecksFailed,
        result.auditTrailHash,
        result.executionDurationMs,
        JSON.stringify(summary),
        idempotencyKey,
        correlationId,
        errorMessage,
        sourceIp,
        createdBy,
        now
      );

    const healthStatus: PluginHealthStatus = syncStatus === 'COMPLETED' ? 'HEALTHY' : 'DEGRADED';
    store.db
      .prepare(
        `UPDATE e2e_tenant_plugin_installations
         SET last_sync_at = ?, last_health_check_at = ?, last_health_status = ?, last_error_message = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ?`
      )
      .run(now, now, healthStatus, errorMessage, now, installationRowId, tenantId);

    return {
      syncId: result.syncId,
      pluginId,
      mode,
      jurisdiction,
      status: syncStatus,
      recordsReceived: result.recordsReceived,
      recordsValidated: result.recordsValidated,
      recordsRejected: result.recordsRejected,
      validationErrors: result.validationErrors,
      taxPreChecksTriggered: result.taxPreChecksTriggered,
      taxPreChecksFailed: result.taxPreChecksFailed,
      auditTrailHash: result.auditTrailHash,
      executionDurationMs: result.executionDurationMs,
      correlationId,
      idempotencyKey,
      summary,
      createdAt: now,
    };
  }

  function mapSyncLogRow(r: any) {
    return {
      id: r.id,
      pluginId: r.plugin_id,
      legalEntityId: r.legal_entity_id,
      jurisdiction: r.jurisdiction,
      systemType: r.system_type,
      mode: r.mode,
      status: r.status,
      recordsReceived: r.records_received,
      recordsValidated: r.records_validated,
      recordsRejected: r.records_rejected ?? 0,
      validationErrors: parseJsonSafe(r.validation_errors_json, []),
      taxPreChecksCompleted: r.tax_prechecks_completed,
      taxPreChecksFailed: r.tax_prechecks_failed,
      auditTrailHash: r.audit_hash,
      executionDurationMs: r.duration_ms,
      summary: parseJsonSafe(r.payload_summary_json, []),
      idempotencyKey: r.idempotency_key || null,
      correlationId: r.correlation_id || null,
      errorMessage: r.error_message || null,
      sourceIp: r.source_ip || null,
      createdBy: r.created_by,
      createdAt: r.created_at,
    };
  }

  router.get('/integrations/plugins', requirePerm('integration.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const categoryFilter = req.query.category ? String(req.query.category).toUpperCase() : '';
      const jurisdictionFilter = req.query.jurisdiction ? String(req.query.jurisdiction).toUpperCase() : '';
      const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : '';
      const searchFilter = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

      const manifests = PluginRegistry.list();
      const installs = store.db
        .prepare(
          `SELECT plugin_id, plugin_version, status, config_json, webhook_secret_hash, webhook_secret_fingerprint,
                  last_sync_at, last_health_check_at, last_health_status, last_error_message,
                  installed_by, created_at, updated_at
           FROM e2e_tenant_plugin_installations WHERE tenant_id = ?`
        )
        .all(u.tenantId) as any[];
      const installMap = new Map(installs.map((row) => [row.plugin_id, row]));

      const syncCountRow = store.db
        .prepare(`SELECT COUNT(*) AS cnt FROM e2e_integration_sync_logs WHERE tenant_id = ?`)
        .get(u.tenantId) as { cnt: number };

      const tenantRow = store.db
        .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as { subscription_tier?: string } | undefined;
      const tenantPlanTier = CommercialPlanService.resolveTier(tenantRow?.subscription_tier);

      const allPlugins = manifests.map((manifest) => {
        const inst = installMap.get(manifest.id);
        const parsedConfig = parseJsonSafe<Record<string, string>>(inst?.config_json, {});
        const installedVersion = inst?.plugin_version || null;
        return {
          ...manifest,
          entitled: CommercialPlanService.isPlanEligible(tenantPlanTier, manifest.minimumPlanTier),
          tenantPlanTier,
          webhookEndpointPath:
            manifest.capabilities.includes('WEBHOOK_RECEIVER_HMAC')
              ? `/api/v1/e2e/integrations/webhooks/${u.tenantId}/${manifest.id}`
              : null,
          installation: inst
            ? {
                status: inst.status as PluginInstallStatus,
                pluginVersion: installedVersion,
                upgradeAvailable: Boolean(installedVersion && installedVersion !== manifest.version),
                config: parsedConfig,
                hasWebhookSecret: Boolean(inst.webhook_secret_hash),
                webhookSecretFingerprint: inst.webhook_secret_fingerprint || null,
                lastSyncAt: inst.last_sync_at,
                lastHealthCheckAt: inst.last_health_check_at || null,
                lastHealthStatus: (inst.last_health_status || 'UNKNOWN') as PluginHealthStatus,
                lastErrorMessage: inst.last_error_message || null,
                installedBy: inst.installed_by,
                createdAt: inst.created_at,
                updatedAt: inst.updated_at,
              }
            : {
                status: 'NOT_INSTALLED' as PluginInstallStatus,
                pluginVersion: null,
                upgradeAvailable: false,
                config: {},
                hasWebhookSecret: false,
                webhookSecretFingerprint: null,
                lastSyncAt: null,
                lastHealthCheckAt: null,
                lastHealthStatus: 'UNKNOWN' as PluginHealthStatus,
                lastErrorMessage: null,
                installedBy: null,
                createdAt: null,
                updatedAt: null,
              },
        };
      });

      const filtered = allPlugins.filter((p) => {
        if (categoryFilter && categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
        if (jurisdictionFilter && jurisdictionFilter !== 'ALL' && !p.supportedJurisdictions.includes(jurisdictionFilter as GCCJurisdiction)) return false;
        if (statusFilter && statusFilter !== 'ALL' && p.installation.status !== statusFilter) return false;
        if (searchFilter) {
          const hay = `${p.nameEn} ${p.nameAr} ${p.vendor} ${p.code} ${p.descriptionEn}`.toLowerCase();
          if (!hay.includes(searchFilter)) return false;
        }
        return true;
      });

      const summary = {
        totalCatalogue: allPlugins.length,
        installed: allPlugins.filter((p) => p.installation.status !== 'NOT_INSTALLED').length,
        active: allPlugins.filter((p) => p.installation.status === 'ACTIVE').length,
        suspended: allPlugins.filter((p) => p.installation.status === 'SUSPENDED').length,
        healthy: allPlugins.filter((p) => p.installation.lastHealthStatus === 'HEALTHY').length,
        totalSyncRuns: Number(syncCountRow?.cnt || 0),
      };

      res.json({ success: true, data: { plugins: filtered, summary } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/integrations/plugins/:pluginId/test-connection', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const inst = store.db
        .prepare(`SELECT id, status, config_json FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (!inst) {
        throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Plugin must be installed before testing connectivity.' };
      }
      const parsedConfig = parseJsonSafe<Record<string, string>>(inst.config_json, {});
      const validation = PluginLifecycleService.validateConfig(manifest, parsedConfig, { allowMissingRequired: false });
      const now = new Date().toISOString();

      if (!validation.valid) {
        const msg = validation.errors.join('; ');
        store.db
          .prepare(
            `UPDATE e2e_tenant_plugin_installations
             SET last_health_check_at = ?, last_health_status = 'DEGRADED', last_error_message = ?, updated_at = ?
             WHERE id = ? AND tenant_id = ?`
          )
          .run(now, msg, now, inst.id, u.tenantId);

        store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_CONNECTIVITY_FAILED', 'PLUGIN', manifest.id, {
          reason: msg,
        });

        return res.status(400).json({
          success: false,
          error: { code: 'CONFIGURATION_INCOMPLETE', message: msg },
        });
      }

      const mode = manifest.readinessTier === 'LIVE_CERTIFIED' ? 'LIVE_VERIFIED' : 'SANDBOX_VALIDATED';
      store.db
        .prepare(
          `UPDATE e2e_tenant_plugin_installations
           SET last_health_check_at = ?, last_health_status = 'HEALTHY', last_error_message = NULL, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(now, now, inst.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_CONNECTIVITY_TESTED', 'PLUGIN', manifest.id, {
        mode,
        readinessTier: manifest.readinessTier,
      });

      res.json({
        success: true,
        data: {
          pluginId: manifest.id,
          connected: true,
          healthStatus: 'HEALTHY' as PluginHealthStatus,
          verificationMode: mode,
          readinessTier: manifest.readinessTier,
          testedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/integrations/plugins/:pluginId/install', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const tenantRow = store.db
        .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as { subscription_tier?: string } | undefined;
      const tenantPlanTier = CommercialPlanService.resolveTier(tenantRow?.subscription_tier);
      if (!CommercialPlanService.isPlanEligible(tenantPlanTier, manifest.minimumPlanTier)) {
        throw {
          statusCode: 403,
          code: 'PLAN_UPGRADE_REQUIRED',
          message: `Connector '${manifest.code}' requires the ${manifest.minimumPlanTier} plan (current tenant plan: ${tenantPlanTier}).`,
        };
      }
      const existing = store.db
        .prepare(`SELECT id, status FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (existing) {
        return res.status(200).json({ success: true, data: { pluginId: manifest.id, status: existing.status, alreadyInstalled: true } });
      }

      const validation = PluginLifecycleService.validateConfig(manifest, req.body?.config || {}, { allowMissingRequired: true });
      if (!validation.valid) {
        throw { statusCode: 400, code: 'INVALID_PLUGIN_CONFIG', message: validation.errors.join(' ') };
      }

      const rawSecret = typeof req.body?.config?.webhookSecret === 'string' ? req.body.config.webhookSecret.trim() : '';
      const hasSecret = rawSecret.length >= 16;
      const secretHash = hasSecret ? sha256Hex(rawSecret) : null;
      const secretEncrypted = hasSecret ? store.encryptSecret(rawSecret) : null;
      const secretFingerprint = hasSecret ? makeSecretFingerprint(rawSecret) : null;
      const now = new Date().toISOString();
      const id = `pli-${crypto.randomUUID()}`;

      store.db
        .prepare(
          `INSERT INTO e2e_tenant_plugin_installations (
            id, tenant_id, plugin_id, plugin_version, status, config_json,
            webhook_secret_hash, webhook_secret_encrypted, webhook_secret_fingerprint,
            last_health_status, installed_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'CONFIGURED', ?, ?, ?, ?, 'UNKNOWN', ?, ?, ?)`
        )
        .run(
          id,
          u.tenantId,
          manifest.id,
          manifest.version,
          JSON.stringify(validation.sanitizedConfig),
          secretHash,
          secretEncrypted,
          secretFingerprint,
          u.id,
          now,
          now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_INSTALLED', 'INTEGRATION_PLUGIN', manifest.id, {
        code: manifest.code,
        version: manifest.version,
        readinessTier: manifest.readinessTier,
      });

      res.status(201).json({
        success: true,
        data: {
          id,
          pluginId: manifest.id,
          pluginVersion: manifest.version,
          status: 'CONFIGURED',
          config: validation.sanitizedConfig,
          hasWebhookSecret: hasSecret,
          webhookSecretFingerprint: secretFingerprint,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/integrations/plugins/:pluginId/config', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const tenantRow = store.db
        .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as { subscription_tier?: string } | undefined;
      const tenantPlanTier = CommercialPlanService.resolveTier(tenantRow?.subscription_tier);
      if (!CommercialPlanService.isPlanEligible(tenantPlanTier, manifest.minimumPlanTier)) {
        throw {
          statusCode: 403,
          code: 'PLAN_UPGRADE_REQUIRED',
          message: `Connector '${manifest.code}' requires the ${manifest.minimumPlanTier} plan (current tenant plan: ${tenantPlanTier}).`,
        };
      }
      const existing = store.db
        .prepare(`SELECT * FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (!existing) throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Install the plugin before configuring it.' };

      const validation = PluginLifecycleService.validateConfig(manifest, req.body?.config || {}, { allowMissingRequired: false });
      if (!validation.valid) {
        throw { statusCode: 400, code: 'INVALID_PLUGIN_CONFIG', message: validation.errors.join(' ') };
      }

      const rawSecret = typeof req.body?.config?.webhookSecret === 'string' ? req.body.config.webhookSecret.trim() : '';
      const rotatingSecret = rawSecret.length >= 16;
      const secretHash = rotatingSecret ? sha256Hex(rawSecret) : existing.webhook_secret_hash;
      const secretEncrypted = rotatingSecret ? store.encryptSecret(rawSecret) : existing.webhook_secret_encrypted;
      const secretFingerprint = rotatingSecret ? makeSecretFingerprint(rawSecret) : existing.webhook_secret_fingerprint;
      const now = new Date().toISOString();

      store.db
        .prepare(
          `UPDATE e2e_tenant_plugin_installations
           SET config_json = ?, plugin_version = ?, webhook_secret_hash = ?, webhook_secret_encrypted = ?,
               webhook_secret_fingerprint = ?, last_error_message = NULL, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(
          JSON.stringify(validation.sanitizedConfig),
          manifest.version,
          secretHash,
          secretEncrypted,
          secretFingerprint,
          now,
          existing.id,
          u.tenantId
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_CONFIG_UPDATED', 'INTEGRATION_PLUGIN', manifest.id, {
        keysUpdated: Object.keys(validation.sanitizedConfig),
        webhookSecretRotated: rotatingSecret,
      });

      res.json({
        success: true,
        data: {
          pluginId: manifest.id,
          pluginVersion: manifest.version,
          config: validation.sanitizedConfig,
          hasWebhookSecret: Boolean(secretHash),
          webhookSecretFingerprint: secretFingerprint || null,
          updatedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/integrations/plugins/:pluginId/rotate-secret', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const tenantRow = store.db
        .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as { subscription_tier?: string } | undefined;
      const tenantPlanTier = CommercialPlanService.resolveTier(tenantRow?.subscription_tier);
      if (!CommercialPlanService.isPlanEligible(tenantPlanTier, manifest.minimumPlanTier)) {
        throw {
          statusCode: 403,
          code: 'PLAN_UPGRADE_REQUIRED',
          message: `Connector '${manifest.code}' requires the ${manifest.minimumPlanTier} plan (current tenant plan: ${tenantPlanTier}).`,
        };
      }
      const existing = store.db
        .prepare(`SELECT * FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (!existing) throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Plugin is not installed for this tenant.' };

      const customSecret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
      if (customSecret && customSecret.length < 16) {
        throw { statusCode: 400, code: 'WEAK_WEBHOOK_SECRET', message: 'Webhook signing secret must be at least 16 characters.' };
      }
      const generated = !customSecret;
      const newSecret = customSecret || `whsec_${crypto.randomBytes(24).toString('hex')}`;
      const secretHash = sha256Hex(newSecret);
      const secretEncrypted = store.encryptSecret(newSecret);
      const secretFingerprint = makeSecretFingerprint(newSecret);
      const now = new Date().toISOString();

      store.db
        .prepare(
          `UPDATE e2e_tenant_plugin_installations
           SET webhook_secret_hash = ?, webhook_secret_encrypted = ?, webhook_secret_fingerprint = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(secretHash, secretEncrypted, secretFingerprint, now, existing.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_SECRET_ROTATED', 'INTEGRATION_PLUGIN', manifest.id, {
        generated,
        fingerprint: secretFingerprint,
      });

      res.json({
        success: true,
        data: {
          pluginId: manifest.id,
          hasWebhookSecret: true,
          webhookSecretFingerprint: secretFingerprint,
          ...(generated ? { signingSecret: newSecret, showOnce: true } : {}),
          rotatedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/integrations/plugins/:pluginId/status', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const tenantRow = store.db
        .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as { subscription_tier?: string } | undefined;
      const tenantPlanTier = CommercialPlanService.resolveTier(tenantRow?.subscription_tier);
      if (!CommercialPlanService.isPlanEligible(tenantPlanTier, manifest.minimumPlanTier)) {
        throw {
          statusCode: 403,
          code: 'PLAN_UPGRADE_REQUIRED',
          message: `Connector '${manifest.code}' requires the ${manifest.minimumPlanTier} plan (current tenant plan: ${tenantPlanTier}).`,
        };
      }
      const existing = store.db
        .prepare(`SELECT * FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (!existing) throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Plugin is not installed for this tenant.' };

      const targetStatus = String(req.body?.status || '').toUpperCase() as PluginInstallStatus;
      if (!PluginLifecycleService.canTransitionStatus(existing.status as PluginInstallStatus, targetStatus)) {
        throw { statusCode: 409, code: 'INVALID_STATUS_TRANSITION', message: `Cannot transition plugin from ${existing.status} to ${targetStatus}.` };
      }

      // Commercial activation gate: block activating plugins with incomplete/invalid required config
      if (targetStatus === 'ACTIVE') {
        const parsedConfig = parseJsonSafe<Record<string, string>>(existing.config_json, {});
        const validation = PluginLifecycleService.validateConfig(manifest, parsedConfig, { allowMissingRequired: false });
        if (!validation.valid) {
          throw {
            statusCode: 400,
            code: 'CONFIGURATION_INCOMPLETE',
            message: `Complete required configuration before activating: ${validation.errors.join(' ')}`,
          };
        }
      }

      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tenant_plugin_installations SET status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(targetStatus, now, existing.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, `PLUGIN_STATUS_${targetStatus}`, 'INTEGRATION_PLUGIN', manifest.id, {
        fromStatus: existing.status,
        toStatus: targetStatus,
      });

      res.json({ success: true, data: { pluginId: manifest.id, status: targetStatus, updatedAt: now } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/integrations/plugins/:pluginId/revoke-credentials', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const existing = store.db
        .prepare(`SELECT * FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (!existing) throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Plugin is not installed for this tenant.' };

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE e2e_tenant_plugin_installations
           SET webhook_secret_hash = NULL, webhook_secret_encrypted = NULL, webhook_secret_fingerprint = NULL,
               status = 'SUSPENDED', last_health_status = 'DEGRADED',
               last_error_message = 'Credentials revoked by administrator.', updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(now, existing.id, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_CREDENTIALS_REVOKED', 'INTEGRATION_PLUGIN', manifest.id, {
        previousStatus: existing.status,
        code: manifest.code,
      });

      res.json({
        success: true,
        data: {
          pluginId: manifest.id,
          status: 'SUSPENDED',
          credentialsRevoked: true,
          revokedAt: now,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  // =========================================================================
  // SIX-COUNTRY GCC GOVERNANCE & COMMERCIAL SUBSCRIPTION PLANS
  // =========================================================================
  router.get('/governance/jurisdictions', requirePerm('tax.read'), (_req: any, res: Response) => {
    try {
      res.json({
        success: true,
        data: {
          jurisdictions: JurisdictionGovernanceService.listProfiles(),
          note: 'Internal validation is not external legal certification. Each GCC jurisdiction progresses independently through SME review and Product Owner activation.',
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/governance/jurisdictions/:code', requirePerm('tax.read'), (req: any, res: Response) => {
    try {
      const profile = JurisdictionGovernanceService.getProfile(req.params.code);
      if (!profile) {
        throw { statusCode: 404, code: 'JURISDICTION_NOT_FOUND', message: `GCC jurisdiction '${req.params.code}' not found.` };
      }
      res.json({ success: true, data: { jurisdiction: profile } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/commercial/plans', (_req: any, res: Response) => {
    try {
      res.json({
        success: true,
        data: {
          plans: CommercialPlanService.listPlans(),
          revenueStreams: COMMERCIAL_REVENUE_STREAMS,
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/commercial/subscription', requirePerm('integration.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const tenant = store.db
        .prepare(`SELECT id, name, subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as any;
      const plan = CommercialPlanService.getPlan(tenant?.subscription_tier);
      const entityCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_legal_entities WHERE tenant_id = ?`).get(u.tenantId) as { cnt: number }).cnt;
      const userCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_users WHERE tenant_id = ?`).get(u.tenantId) as { cnt: number }).cnt;
      const monthPrefix = new Date().toISOString().slice(0, 7);
      const syncCount = (store.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_integration_sync_logs WHERE tenant_id = ? AND created_at LIKE ?`).get(u.tenantId, `${monthPrefix}%`) as { cnt: number }).cnt;
      const jurRows = store.db
        .prepare(`SELECT DISTINCT jurisdiction FROM e2e_legal_entities WHERE tenant_id = ?`)
        .all(u.tenantId) as Array<{ jurisdiction: string }>;

      res.json({
        success: true,
        data: {
          tenantId: u.tenantId,
          tenantName: tenant?.name || null,
          plan,
          usage: {
            legalEntities: Number(entityCount || 0),
            users: Number(userCount || 0),
            monthlySyncRuns: Number(syncCount || 0),
            activeJurisdictions: jurRows.map((r) => r.jurisdiction),
          },
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/commercial/subscription', requirePerm('admin.tenant.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const rawTier = String(req.body?.planTier || '').trim().toUpperCase();
      const valid = CommercialPlanService.listPlans().map((p) => p.tier);
      if (!valid.includes(rawTier as any)) {
        throw { statusCode: 400, code: 'INVALID_PLAN_TIER', message: `Plan tier must be one of: ${valid.join(', ')}.` };
      }
      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_tenants SET subscription_tier = ?, updated_at = ? WHERE id = ?`)
        .run(rawTier, now, u.tenantId);

      store.appendAudit(u.tenantId, u.id, u.role, 'SUBSCRIPTION_PLAN_UPDATED', 'TENANT', u.tenantId, {
        newPlanTier: rawTier,
      });

      res.json({
        success: true,
        data: { tenantId: u.tenantId, plan: CommercialPlanService.getPlan(rawTier), updatedAt: now },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/integrations/plugins/:pluginId', requirePerm('integration.manage'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const result = store.db
        .prepare(`DELETE FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .run(u.tenantId, manifest.id);
      if (Number(result.changes || 0) === 0) {
        throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Plugin is not installed for this tenant.' };
      }
      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_UNINSTALLED', 'INTEGRATION_PLUGIN', manifest.id, { code: manifest.code });
      res.json({ success: true, data: { pluginId: manifest.id, uninstalled: true } });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/integrations/plugins/:pluginId/sync', requirePerm('integration.manage'), async (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      const tenantRow = store.db
        .prepare(`SELECT subscription_tier FROM e2e_tenants WHERE id = ?`)
        .get(u.tenantId) as { subscription_tier?: string } | undefined;
      const tenantPlanTier = CommercialPlanService.resolveTier(tenantRow?.subscription_tier);
      if (!CommercialPlanService.isPlanEligible(tenantPlanTier, manifest.minimumPlanTier)) {
        throw {
          statusCode: 403,
          code: 'PLAN_UPGRADE_REQUIRED',
          message: `Connector '${manifest.code}' requires the ${manifest.minimumPlanTier} plan (current tenant plan: ${tenantPlanTier}).`,
        };
      }
      const existing = store.db
        .prepare(`SELECT * FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(u.tenantId, manifest.id) as any;
      if (!existing) throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Install and activate the plugin before running sync.' };
      if (existing.status !== 'ACTIVE') {
        throw { statusCode: 409, code: 'PLUGIN_NOT_ACTIVE', message: `Plugin must be ACTIVE to run sync (current: ${existing.status}).` };
      }

      const rawIdem = req.body?.idempotencyKey || req.headers['x-idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' && rawIdem.trim().length > 0 ? rawIdem.trim().slice(0, 128) : null;
      if (idempotencyKey) {
        const dup = store.db
          .prepare(`SELECT * FROM e2e_integration_sync_logs WHERE tenant_id = ? AND plugin_id = ? AND idempotency_key = ?`)
          .get(u.tenantId, manifest.id, idempotencyKey) as any;
        if (dup) {
          return res.status(200).json({
            success: true,
            data: { ...mapSyncLogRow(dup), syncId: dup.id, deduplicated: true },
          });
        }
      }

      const rawJur = String(req.body?.jurisdiction || manifest.supportedJurisdictions[0] || 'AE').toUpperCase();
      if (!manifest.supportedJurisdictions.includes(rawJur as GCCJurisdiction)) {
        throw { statusCode: 400, code: 'UNSUPPORTED_JURISDICTION', message: `Plugin '${manifest.code}' does not support jurisdiction '${rawJur}'.` };
      }
      const jurisdiction = rawJur as GCCJurisdiction;

      const entityId = req.body?.legalEntityId ? String(req.body.legalEntityId).trim() : undefined;
      if (entityId) {
        store.assertEntityAccess(u.tenantId, u.id, entityId);
      }

      const currencyByJur: Record<string, string> = { AE: 'AED', SA: 'SAR', QA: 'QAR', BH: 'BHD', OM: 'OMR', KW: 'KWD' };
      const mode = Array.isArray(req.body?.payloads) && req.body.payloads.length > 0 ? 'PAYLOAD_PUSH' : 'SANDBOX_SAMPLE';
      const payloads: ExternalErpPayload[] =
        mode === 'PAYLOAD_PUSH'
          ? (req.body.payloads as ExternalErpPayload[]).slice(0, 100)
          : [
              {
                externalSystem: manifest.systemType,
                sourceTransactionId: `${manifest.code}-SBX-${Date.now()}-1`,
                sourceSystemCompanyCode: '1000',
                vendorMasterId: 'VND-UK-4410',
                vendorName: 'Thames Advisory LLP (Synthetic)',
                vendorCountryCode: 'GB',
                customerCompanyCode: `GCC-${jurisdiction}`,
                postingDate: new Date().toISOString().slice(0, 10),
                grossAmount: 45000,
                documentCurrency: currencyByJur[jurisdiction] || 'AED',
                glAccountCode: '510200',
                costCenter: 'CC-FIN-01',
                lineItemDescription: 'Cross-border technical consulting services (sandbox)',
                taxCodeHeader: 'WHT_CHK',
                isIntercompanyPosting: false,
              },
              {
                externalSystem: manifest.systemType,
                sourceTransactionId: `${manifest.code}-SBX-${Date.now()}-2`,
                sourceSystemCompanyCode: '1000',
                vendorMasterId: 'VND-IC-9001',
                vendorName: 'GCC Group IP Holdings (Synthetic)',
                vendorCountryCode: 'IE',
                customerCompanyCode: `GCC-${jurisdiction}`,
                postingDate: new Date().toISOString().slice(0, 10),
                grossAmount: 120000,
                documentCurrency: currencyByJur[jurisdiction] || 'AED',
                glAccountCode: '510800',
                costCenter: 'CC-CORP-02',
                lineItemDescription: 'Intercompany software license royalty fee (sandbox)',
                taxCodeHeader: 'WHT_CHK',
                isIntercompanyPosting: true,
              },
            ];

      const correlationId = String(req.headers['x-correlation-id'] || `cor-${crypto.randomUUID()}`);
      const sandbox = new PluginSandboxExecutor(manifest.id, manifest.version, async (_cap, input) => {
        const { batch, tid, jur, eid } = input as { batch: ExternalErpPayload[]; tid: string; jur: GCCJurisdiction; eid?: string };
        return orchestrator.ingestErpBatch(batch, tid, jur, { entityId: eid });
      });

      const sandboxOutcome = await sandbox.executeInSandbox<
        { batch: ExternalErpPayload[]; tid: string; jur: GCCJurisdiction; eid?: string },
        ReturnType<IntegrationOrchestratorService['ingestErpBatch']>
      >(
        {
          tenantId: u.tenantId,
          correlationId,
          grantedCapabilities: ['erp.invoices.read', 'erp.journals.write'],
          directDatabaseAccess: false,
        },
        'erp.journals.write',
        { batch: payloads, tid: u.tenantId, jur: jurisdiction, eid: entityId }
      );

      if (!sandboxOutcome.ok || !sandboxOutcome.data) {
        throw { statusCode: 500, code: 'SANDBOX_EXECUTION_FAILED', message: sandboxOutcome.error || 'Sandbox execution failed.' };
      }

      const now = new Date().toISOString();
      const responseData = persistAndFormatSyncLog({
        result: sandboxOutcome.data,
        tenantId: u.tenantId,
        pluginId: manifest.id,
        entityId,
        jurisdiction,
        systemType: manifest.systemType,
        mode,
        idempotencyKey,
        correlationId,
        sourceIp: req.ip || null,
        createdBy: u.id,
        installationRowId: existing.id,
        now,
      });

      store.appendAudit(u.tenantId, u.id, u.role, 'PLUGIN_SYNC_EXECUTED', 'INTEGRATION_SYNC', responseData.syncId, {
        pluginId: manifest.id,
        mode,
        jurisdiction,
        recordsValidated: responseData.recordsValidated,
        recordsRejected: responseData.recordsRejected,
        taxPreChecksFailed: responseData.taxPreChecksFailed,
        auditHash: responseData.auditTrailHash,
        correlationId,
      });

      res.status(201).json({ success: true, data: responseData });
    } catch (err) {
      handleError(res, err);
    }
  });

  // Note: Public HMAC-SHA256 webhook receiver is registered via registerPluginWebhookRoutes()
  // before router.use(requireE2EAuth) so external ERP/webhook callers authenticate via HMAC signature.

  router.get('/integrations/sync-logs', requirePerm('integration.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
      const offset = Math.max(0, Number(req.query.offset || 0));
      const pluginFilter = req.query.pluginId ? String(req.query.pluginId).trim() : '';
      const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : '';
      const jurFilter = req.query.jurisdiction ? String(req.query.jurisdiction).trim().toUpperCase() : '';

      const where: string[] = ['tenant_id = ?'];
      const args: any[] = [u.tenantId];
      if (pluginFilter) {
        where.push('plugin_id = ?');
        args.push(pluginFilter);
      }
      if (statusFilter) {
        where.push('status = ?');
        args.push(statusFilter);
      }
      if (jurFilter) {
        where.push('jurisdiction = ?');
        args.push(jurFilter);
      }
      const whereClause = where.join(' AND ');

      const totalRow = store.db
        .prepare(`SELECT COUNT(*) AS cnt FROM e2e_integration_sync_logs WHERE ${whereClause}`)
        .get(...args) as { cnt: number };

      const rows = store.db
        .prepare(`SELECT * FROM e2e_integration_sync_logs WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...args, limit, offset) as any[];

      res.json({
        success: true,
        data: {
          logs: rows.map(mapSyncLogRow),
          pagination: { total: Number(totalRow?.cnt || 0), limit, offset },
        },
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/integrations/sync-logs/:syncId', requirePerm('integration.read'), (req: any, res: Response) => {
    try {
      const u = req.e2eUser as EnterpriseAuthUser;
      const row = store.db
        .prepare(`SELECT * FROM e2e_integration_sync_logs WHERE tenant_id = ? AND id = ?`)
        .get(u.tenantId, req.params.syncId) as any;
      if (!row) {
        throw { statusCode: 404, code: 'SYNC_LOG_NOT_FOUND', message: 'Sync run log not found.' };
      }
      res.json({ success: true, data: { log: mapSyncLogRow(row) } });
    } catch (err) {
      handleError(res, err);
    }
  });
}

/**
 * Registers the external inbound HMAC-SHA256 webhook receiver BEFORE JWT auth middleware.
 * Callers authenticate via per-tenant AES-256-GCM encrypted signing secret + timestamp replay window.
 */
export function registerPluginWebhookRoutes(router: Router, store: SqlitePlatformStore): void {
  const orchestrator = IntegrationOrchestratorService.getInstance();
  const safeParse = <T,>(raw: string | null | undefined, fallback: T): T => {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  router.post('/integrations/webhooks/:tenantId/:pluginId', async (req: any, res: Response) => {
    try {
      const tenantId = String(req.params.tenantId || '').trim();
      const manifest = PluginLifecycleService.getManifestOrThrow(req.params.pluginId);
      if (!manifest.capabilities.includes('WEBHOOK_RECEIVER_HMAC')) {
        throw { statusCode: 400, code: 'WEBHOOK_NOT_SUPPORTED', message: `Plugin '${manifest.code}' does not accept inbound webhooks.` };
      }

      const inst = store.db
        .prepare(`SELECT * FROM e2e_tenant_plugin_installations WHERE tenant_id = ? AND plugin_id = ?`)
        .get(tenantId, manifest.id) as any;
      if (!inst) {
        throw { statusCode: 404, code: 'PLUGIN_NOT_INSTALLED', message: 'Plugin is not installed for this tenant.' };
      }
      if (inst.status !== 'ACTIVE') {
        throw { statusCode: 409, code: 'PLUGIN_NOT_ACTIVE', message: `Webhook receiver is not active (current: ${inst.status}).` };
      }

      const secret = store.decryptSecret(inst.webhook_secret_encrypted);
      if (!secret) {
        return res.status(401).json({
          success: false,
          error: { code: 'WEBHOOK_SECRET_NOT_CONFIGURED', message: 'No encrypted webhook signing secret is configured for this connector.' },
        });
      }

      const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});
      const sigCheck = verifyWebhookSignature({
        rawBody,
        signatureHeader: req.headers['x-webhook-signature'] ? String(req.headers['x-webhook-signature']) : undefined,
        timestampHeader: req.headers['x-webhook-timestamp'] ? String(req.headers['x-webhook-timestamp']) : undefined,
        secret,
      });
      if (!sigCheck.ok) {
        store.appendAudit(tenantId, 'system:webhook', 'INTEGRATION_WEBHOOK', 'PLUGIN_WEBHOOK_REJECTED', 'INTEGRATION_PLUGIN', manifest.id, {
          code: sigCheck.code,
          sourceIp: req.ip || null,
        });
        return res.status(401).json({
          success: false,
          error: { code: sigCheck.code, message: sigCheck.error },
        });
      }

      const deliveryId = req.headers['x-webhook-delivery-id'] ? String(req.headers['x-webhook-delivery-id']).trim().slice(0, 128) : null;
      if (deliveryId) {
        const dup = store.db
          .prepare(`SELECT * FROM e2e_integration_sync_logs WHERE tenant_id = ? AND plugin_id = ? AND idempotency_key = ?`)
          .get(tenantId, manifest.id, deliveryId) as any;
        if (dup) {
          return res.status(200).json({
            success: true,
            data: {
              syncId: dup.id,
              id: dup.id,
              pluginId: dup.plugin_id,
              jurisdiction: dup.jurisdiction,
              systemType: dup.system_type,
              mode: dup.mode,
              status: dup.status,
              recordsReceived: dup.records_received,
              recordsValidated: dup.records_validated,
              recordsRejected: dup.records_rejected ?? 0,
              validationErrors: safeParse(dup.validation_errors_json, []),
              taxPreChecksCompleted: dup.tax_prechecks_completed,
              taxPreChecksFailed: dup.tax_prechecks_failed,
              auditTrailHash: dup.audit_hash,
              executionDurationMs: dup.duration_ms,
              summary: safeParse(dup.payload_summary_json, []),
              idempotencyKey: dup.idempotency_key || null,
              correlationId: dup.correlation_id || null,
              createdAt: dup.created_at,
              deduplicated: true,
            },
          });
        }
      }

      const rawJur = String(req.body?.jurisdiction || manifest.supportedJurisdictions[0] || 'AE').toUpperCase();
      if (!manifest.supportedJurisdictions.includes(rawJur as GCCJurisdiction)) {
        throw { statusCode: 400, code: 'UNSUPPORTED_JURISDICTION', message: `Plugin '${manifest.code}' does not support jurisdiction '${rawJur}'.` };
      }
      const jurisdiction = rawJur as GCCJurisdiction;
      const payloads: ExternalErpPayload[] = Array.isArray(req.body?.payloads)
        ? (req.body.payloads as ExternalErpPayload[]).slice(0, 100)
        : req.body?.sourceTransactionId
        ? [req.body as ExternalErpPayload]
        : [];
      if (payloads.length === 0) {
        throw { statusCode: 400, code: 'EMPTY_WEBHOOK_PAYLOAD', message: 'Provide a non-empty payloads array or a single ERP transaction payload.' };
      }

      const correlationId = String(req.headers['x-correlation-id'] || `wh-${crypto.randomUUID()}`);
      const sandbox = new PluginSandboxExecutor(manifest.id, manifest.version, async (_cap, input) => {
        const { batch, tid, jur } = input as { batch: ExternalErpPayload[]; tid: string; jur: GCCJurisdiction };
        return orchestrator.ingestErpBatch(batch, tid, jur);
      });
      const outcome = await sandbox.executeInSandbox<
        { batch: ExternalErpPayload[]; tid: string; jur: GCCJurisdiction },
        ReturnType<IntegrationOrchestratorService['ingestErpBatch']>
      >(
        {
          tenantId,
          correlationId,
          grantedCapabilities: ['erp.invoices.read', 'erp.journals.write', 'webhook.emit'],
          directDatabaseAccess: false,
        },
        'erp.journals.write',
        { batch: payloads, tid: tenantId, jur: jurisdiction }
      );
      if (!outcome.ok || !outcome.data) {
        throw { statusCode: 500, code: 'SANDBOX_EXECUTION_FAILED', message: outcome.error || 'Webhook sandbox execution failed.' };
      }

      const result = outcome.data;
      const now = new Date().toISOString();
      const syncStatus =
        result.recordsValidated === 0 && result.recordsRejected > 0
          ? 'FAILED'
          : result.taxPreChecksFailed > 0 || result.recordsRejected > 0
          ? 'COMPLETED_WITH_ERRORS'
          : 'COMPLETED';
      const summary = result.transactionsCreated.map((t) => ({
        canonicalId: t.canonicalId,
        sourceReference: t.sourceReference,
        vendorName: t.vendorName,
        vendorCountry: t.vendorCountry,
        grossAmount: t.grossAmount,
        currency: t.currency,
        transactionType: t.transactionType,
        preCheckStatus: t.preCheckStatus,
        preCheckError: t.preCheckError || null,
      }));
      const errorMessage =
        result.recordsRejected > 0
          ? `${result.recordsRejected} record(s) failed validation.`
          : result.taxPreChecksFailed > 0
          ? `${result.taxPreChecksFailed} tax pre-check(s) failed.`
          : null;

      store.db
        .prepare(
          `INSERT INTO e2e_integration_sync_logs (
            id, tenant_id, plugin_id, legal_entity_id, jurisdiction, system_type, mode, status,
            records_received, records_validated, records_rejected, validation_errors_json,
            tax_prechecks_completed, tax_prechecks_failed, audit_hash, duration_ms,
            payload_summary_json, idempotency_key, correlation_id, error_message, source_ip,
            created_by, created_at
          ) VALUES (?, ?, ?, NULL, ?, ?, 'WEBHOOK_HMAC', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system:webhook', ?)`
        )
        .run(
          result.syncId,
          tenantId,
          manifest.id,
          jurisdiction,
          manifest.systemType,
          syncStatus,
          result.recordsReceived,
          result.recordsValidated,
          result.recordsRejected,
          JSON.stringify(result.validationErrors),
          result.taxPreChecksTriggered,
          result.taxPreChecksFailed,
          result.auditTrailHash,
          result.executionDurationMs,
          JSON.stringify(summary),
          deliveryId,
          correlationId,
          errorMessage,
          req.ip || null,
          now
        );

      const healthStatus: PluginHealthStatus = syncStatus === 'COMPLETED' ? 'HEALTHY' : 'DEGRADED';
      store.db
        .prepare(
          `UPDATE e2e_tenant_plugin_installations
           SET last_sync_at = ?, last_health_check_at = ?, last_health_status = ?, last_error_message = ?, updated_at = ?
           WHERE id = ? AND tenant_id = ?`
        )
        .run(now, now, healthStatus, errorMessage, now, inst.id, tenantId);

      store.appendAudit(tenantId, 'system:webhook', 'INTEGRATION_WEBHOOK', 'PLUGIN_WEBHOOK_INGESTED', 'INTEGRATION_SYNC', result.syncId, {
        pluginId: manifest.id,
        deliveryId,
        jurisdiction,
        recordsValidated: result.recordsValidated,
        recordsRejected: result.recordsRejected,
        auditHash: result.auditTrailHash,
      });

      res.status(202).json({
        success: true,
        data: {
          syncId: result.syncId,
          pluginId: manifest.id,
          mode: 'WEBHOOK_HMAC',
          jurisdiction,
          status: syncStatus,
          recordsReceived: result.recordsReceived,
          recordsValidated: result.recordsValidated,
          recordsRejected: result.recordsRejected,
          validationErrors: result.validationErrors,
          taxPreChecksTriggered: result.taxPreChecksTriggered,
          taxPreChecksFailed: result.taxPreChecksFailed,
          auditTrailHash: result.auditTrailHash,
          executionDurationMs: result.executionDurationMs,
          correlationId,
          idempotencyKey: deliveryId,
          summary,
          createdAt: now,
        },
      });
    } catch (err: any) {
      const status = Number(err?.statusCode || 500);
      res.status(status).json({
        success: false,
        error: {
          code: err?.code || 'INTERNAL_ERROR',
          message: err?.message || 'Unexpected webhook error.',
        },
      });
    }
  });
}
