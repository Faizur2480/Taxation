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
      const jCode = String(entity.country_code).toUpperCase();
      const isCrossBorder = String(tx.counterparty_country).toUpperCase() !== jCode;
      const isRcm = tx.tax_treatment === 'REVERSE_CHARGE' || (isCrossBorder && tx.direction === 'INBOUND' && (jCode === 'AE' || jCode === 'SA') && tx.tax_treatment !== 'EXEMPT' && tx.tax_treatment !== 'ZERO_RATED');

      const vatRule = store.db
        .prepare(
          `SELECT * FROM e2e_tax_rules
           WHERE (tenant_id IS NULL OR tenant_id = ?)
             AND jurisdiction = ?
             AND tax_type IN ('VAT', 'EXEMPTION')
             AND approval_status = 'PUBLISHED'
             AND effective_from <= ?
             AND (effective_to IS NULL OR effective_to >= ?)
           ORDER BY CASE WHEN tenant_id IS NOT NULL THEN 0 ELSE 1 END, effective_from DESC
           LIMIT 1`
        )
        .get(u.tenantId, jCode, asOfDate, asOfDate) as any;

      const vatRate = tx.tax_treatment === 'ZERO_RATED' || tx.tax_treatment === 'EXEMPT' || tx.tax_treatment === 'OUT_OF_SCOPE'
        ? 0
        : Number(vatRule?.rate ?? 0);

      const taxableMinor = Number(tx.net_minor);
      const vatMinor = Math.round((taxableMinor * Math.round(vatRate * 100)) / 10000);
      const rcmOutputMinor = isRcm ? vatMinor : 0;
      const rcmInputMinor = isRcm ? vatMinor : 0;

      let whtRate = 0;
      if (isCrossBorder && tx.direction === 'INBOUND') {
        if (jCode === 'SA') {
          if (tx.category === 'MANAGEMENT_FEES') whtRate = 20;
          else if (tx.category === 'ROYALTIES_IP') whtRate = 15;
          else if (tx.category === 'TECHNICAL_SERVICES') whtRate = 5;
        } else if (jCode === 'QA' || jCode === 'KW') {
          whtRate = 5;
        } else if (jCode === 'OM') {
          whtRate = tx.category === 'ROYALTIES_IP' || tx.category === 'TECHNICAL_SERVICES' ? 10 : 0;
        }
      }
      const whtMinor = Math.round((taxableMinor * Math.round(whtRate * 100)) / 10000);
      const netPayableMinor = isRcm ? taxableMinor - whtMinor : taxableMinor + vatMinor - whtMinor;

      const calcId = `calc-${crypto.randomUUID()}`;
      const breakdown = {
        jurisdiction: jCode,
        asOfDate,
        rulePackVersion: vatRule ? `${jCode}_${vatRule.version}` : 'UNCONFIGURED',
        ruleId: vatRule?.rule_id || `${jCode}-NONE`,
        statutoryCitation: vatRule?.statutory_citation || 'No published rule effective on requested date',
        certificationStatus: vatRule?.certification_status || 'PENDING_LEGAL_SME_REVIEW',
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
    const rows = store.db
      .prepare(`SELECT * FROM e2e_journal_entries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 200`)
      .all(u.tenantId) as any[];
    const visible = rows.filter((j) => {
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
      if (!period || period.status === 'LOCKED') {
        throw { statusCode: 409, code: 'PERIOD_LOCKED', message: 'Cannot post reversal entry in a LOCKED accounting period.' };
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

      const glTaxRows = store.db
        .prepare(
          `SELECT jl.account_code, SUM(jl.debit_minor) AS dr, SUM(jl.credit_minor) AS cr
           FROM e2e_journal_lines jl
           JOIN e2e_journal_entries je ON je.id = jl.journal_entry_id
           WHERE je.tenant_id = ? AND je.legal_entity_id = ? AND je.status = 'POSTED'
             AND jl.account_code IN ('1200', '2100', '2150')
           GROUP BY jl.account_code`
        )
        .all(u.tenantId, entity.id) as any[];

      const map: Record<string, { dr: number; cr: number }> = {};
      for (const r of glTaxRows) map[r.account_code] = { dr: Number(r.dr || 0), cr: Number(r.cr || 0) };

      const glInputVat = (map['1200']?.dr || 0) - (map['1200']?.cr || 0);
      const glOutputVat = (map['2100']?.cr || 0) - (map['2100']?.dr || 0);
      const glWhtPayable = (map['2150']?.cr || 0) - (map['2150']?.dr || 0);
      const glNetVat = glOutputVat - glInputVat;

      const calcSum = store.db
        .prepare(
          `SELECT
             SUM(CASE WHEN t.direction = 'OUTBOUND' THEN tc.vat_minor ELSE 0 END) AS std_out,
             SUM(tc.rcm_output_minor) AS rcm_out,
             SUM(CASE WHEN t.direction = 'INBOUND' AND tc.is_reverse_charge = 0 THEN tc.vat_minor ELSE 0 END) AS dom_in,
             SUM(tc.rcm_input_minor) AS rcm_in,
             SUM(tc.wht_minor) AS wht_total
           FROM e2e_tax_calculations tc
           JOIN e2e_transactions t ON t.id = tc.transaction_id
           WHERE tc.tenant_id = ? AND tc.legal_entity_id = ? AND t.status = 'POSTED'`
        )
        .get(u.tenantId, entity.id) as any;

      const calcOutVat = Number(calcSum?.std_out || 0) + Number(calcSum?.rcm_out || 0);
      const calcInVat = Number(calcSum?.dom_in || 0) + Number(calcSum?.rcm_in || 0);
      const calcNetVat = calcOutVat - calcInVat;
      const calcWht = Number(calcSum?.wht_total || 0);

      const vatVariance = glNetVat - calcNetVat;
      const whtVariance = glWhtPayable - calcWht;

      res.json({
        success: true,
        data: {
          legalEntityId: entity.id,
          currency: cur,
          gl: {
            inputVatReceivable: minorToDecimalString(glInputVat, cur),
            outputVatPayable: minorToDecimalString(glOutputVat, cur),
            netVatPosition: minorToDecimalString(glNetVat, cur),
            whtPayable: minorToDecimalString(glWhtPayable, cur),
          },
          taxEngine: {
            inputVatRecoverable: minorToDecimalString(calcInVat, cur),
            outputVatCalculated: minorToDecimalString(calcOutVat, cur),
            netVatPosition: minorToDecimalString(calcNetVat, cur),
            whtCalculated: minorToDecimalString(calcWht, cur),
          },
          variance: {
            vatVariance: minorToDecimalString(vatVariance, cur),
            whtVariance: minorToDecimalString(whtVariance, cur),
            reconciled: vatVariance === 0 && whtVariance === 0,
          },
        },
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
        const daysUntilDue = Math.ceil((new Date(o.due_date).getTime() - new Date(today).getTime()) / 86_400_000);
        const isClosed = o.status === 'FILED' || o.status === 'PAID_RECONCILED';
        return {
          ...o,
          daysUntilDue,
          reminderLevel: isClosed ? 'NONE' : daysUntilDue < 0 ? 'OVERDUE' : daysUntilDue <= 14 ? 'URGENT' : daysUntilDue <= 30 ? 'UPCOMING' : 'NORMAL',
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
      const allowed = new Set(['IN_PREPARATION', 'PENDING_APPROVAL', 'APPROVED', 'FILED', 'PAID_RECONCILED', 'ESCALATED', 'EXCEPTION']);
      if (!allowed.has(targetStatus)) {
        throw { statusCode: 400, code: 'INVALID_STATUS', message: `Unsupported compliance status '${targetStatus}'.` };
      }

      if (targetStatus === 'APPROVED' && obl.created_by === u.id) {
        throw { statusCode: 403, code: 'SOD_VIOLATION', message: 'Segregation of Duties: creator cannot approve their own compliance filing.' };
      }
      if (targetStatus === 'FILED' && !String(req.body?.filingReference || '').trim()) {
        throw { statusCode: 400, code: 'FILING_REFERENCE_REQUIRED', message: 'filingReference is required when marking an obligation FILED.' };
      }
      if (targetStatus === 'EXCEPTION' && !String(req.body?.exceptionNote || '').trim()) {
        throw { statusCode: 400, code: 'EXCEPTION_NOTE_REQUIRED', message: 'exceptionNote is required when logging a compliance exception.' };
      }
      let payMinor: number | null = obl.payment_amount_minor;
      if (targetStatus === 'PAID_RECONCILED') {
        if (!String(req.body?.paymentReference || '').trim()) {
          throw { statusCode: 400, code: 'PAYMENT_REFERENCE_REQUIRED', message: 'paymentReference is required to reconcile payment.' };
        }
        payMinor = decimalToMinor(req.body?.paymentAmount || 0, obl.currency || 'AED');
        if (payMinor < 0) throw { statusCode: 400, code: 'INVALID_PAYMENT_AMOUNT', message: 'paymentAmount cannot be negative.' };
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
}
