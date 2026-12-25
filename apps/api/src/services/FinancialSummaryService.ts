import { SqlitePlatformStore, minorToDecimalString } from '../persistence/SqlitePlatformStore';

export type MetricStatus = 'OK' | 'NO_DATA' | 'MULTI_CURRENCY' | 'UNAVAILABLE';

export interface ScopedMetricValue {
  amount: string | null;
  currency: string | null;
  status: MetricStatus;
  source?: string;
}

export interface CurrencyTaxExposure {
  currency: string;
  vat: string;
  wht: string;
  total: string;
  calculationCount: number;
  postedCalculationCount: number;
  ruleVersions: string[];
}

export interface LedgerSummary {
  status: MetricStatus;
  currency: string | null;
  postedJournalCount: number;
  unpostedJournalCount: number;
  reversedJournalCount: number;
  postedDebits: string | null;
  postedCredits: string | null;
  balanced: boolean | null;
  accountsReceivable: string | null;
  accountsPayable: string | null;
  inputVatRecoverable: string | null;
  outputVatPayable: string | null;
  netVatPayable: string | null;
  whtPayable: string | null;
  accountLines: Array<{
    code: string;
    nameEn: string;
    accountType: string;
    debit: string;
    credit: string;
  }>;
}

export interface ReconciliationSummary {
  legalEntityId: string;
  currency: string;
  status: 'NO_DATA' | 'RECONCILED' | 'VARIANCE_DETECTED';
  reconciled: boolean;
  balanced: boolean | null;
  postedJournalCount: number;
  postedCalculationCount: number;
  gl: {
    inputVatReceivable: string;
    outputVatPayable: string;
    netVatPosition: string;
    whtPayable: string;
  };
  taxEngine: {
    inputVatRecoverable: string;
    outputVatCalculated: string;
    netVatPosition: string;
    whtCalculated: string;
  };
  variance: {
    vatVariance: string;
    whtVariance: string;
    reconciled: boolean;
  };
}

export interface ObligationLifecycleSummary {
  total: number;
  open: number;
  overdue: number;
  upcomingDue7Days: number;
  upcomingDue30Days: number;
  pendingSubmission: number;
  submitted: number;
  accepted: number;
  rejected: number;
  paidSettled: number;
  cancelled: number;
}

export interface UnifiedFinancialSummary {
  schemaVersion: '1.0';
  source: 'SQLITE_PERSISTED';
  tenantId: string;
  entityId: string | null;
  entityName: string | null;
  jurisdictionFilter: string;
  currency: string | null;
  financialPeriod: {
    periodId: string | null;
    periodCode: string | null;
    startDate: string | null;
    endDate: string | null;
    status: string | null;
  };
  taxExposure: ScopedMetricValue;
  taxExposureByCurrency: CurrencyTaxExposure[];
  obligations: ObligationLifecycleSummary | null;
  ledger: LedgerSummary | null;
  reconciliation: ReconciliationSummary | null;
  counts: {
    entityCount: number;
    scopedEntityCount: number;
    transactionsCount: number | null;
    postedTransactionsCount: number | null;
    documentsCount: number | null;
    pendingApprovalsCount: number | null;
    openRisksCount: number | null;
  };
  freshness: {
    generatedAt: string;
    source: 'SQLITE_PERSISTED';
    staleThresholdMinutes: number;
    isStale: boolean;
  };
  sourceReferences: {
    ledgerTable: string;
    taxCalculationTable: string;
    obligationTable: string;
    deduplicationRule: string;
  };
  unavailableMetrics: string[];
}

export interface FinancialSummaryRequest {
  tenantId: string;
  userId: string;
  permissions: string[];
  legalEntityId?: string | null;
  periodId?: string | null;
  periodCode?: string | null;
  jurisdiction?: string | null;
}

const CLOSED_OBLIGATION_STATUSES = new Set([
  'FILED',
  'ACCEPTED',
  'PAID',
  'PAID_RECONCILED',
  'PAID_SETTLED',
  'COMPLETED',
  'CLOSED',
  'WAIVED',
  'CANCELLED',
]);

/**
 * Authoritative single source of truth for entity and tenant financial summaries.
 * - Uses integer minor-unit arithmetic exclusively (no binary float sums).
 * - Deduplicates tax calculations by selecting ONLY the latest calculation per transaction.
 * - Excludes DRAFT / PENDING_APPROVAL / REJECTED / REVERSED journal entries from posted balances.
 * - Never labels an empty ledger as reconciled or balanced.
 * - Never silently converts missing data to zero.
 */
export class FinancialSummaryService {
  constructor(private readonly store: SqlitePlatformStore) {}

  public computeEntityReconciliation(
    tenantId: string,
    entityId: string,
    currency: string,
    periodId?: string | null
  ): ReconciliationSummary {
    const cur = String(currency || 'AED').toUpperCase();

    const jeFilter = periodId ? 'AND je.period_id = ?' : '';
    const jeArgs: any[] = periodId ? [tenantId, entityId, periodId] : [tenantId, entityId];

    const jeCountRow = this.store.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM e2e_journal_entries je
         WHERE je.tenant_id = ? AND je.legal_entity_id = ? AND je.status = 'POSTED' ${jeFilter}`
      )
      .get(...jeArgs) as { cnt: number };
    const postedJournalCount = Number(jeCountRow?.cnt || 0);

    const glTaxRows = this.store.db
      .prepare(
        `SELECT jl.account_code, SUM(jl.debit_minor) AS dr, SUM(jl.credit_minor) AS cr
         FROM e2e_journal_lines jl
         JOIN e2e_journal_entries je ON je.id = jl.journal_entry_id AND je.tenant_id = jl.tenant_id
         WHERE je.tenant_id = ? AND je.legal_entity_id = ? AND je.status = 'POSTED' ${jeFilter}
           AND jl.account_code IN ('1200', '2100', '2150')
         GROUP BY jl.account_code`
      )
      .all(...jeArgs) as any[];

    const map: Record<string, { dr: number; cr: number }> = {};
    for (const r of glTaxRows) map[r.account_code] = { dr: Number(r.dr || 0), cr: Number(r.cr || 0) };

    const glInputVat = (map['1200']?.dr || 0) - (map['1200']?.cr || 0);
    const glOutputVat = (map['2100']?.cr || 0) - (map['2100']?.dr || 0);
    const glWhtPayable = (map['2150']?.cr || 0) - (map['2150']?.dr || 0);
    const glNetVat = glOutputVat - glInputVat;

    // Deduplicate to ONLY the latest tax calculation per posted transaction
    const calcSum = this.store.db
      .prepare(
        `SELECT
           COUNT(*) AS calc_cnt,
           COALESCE(SUM(CASE WHEN t.direction = 'OUTBOUND' THEN tc.vat_minor ELSE 0 END), 0) AS std_out,
           COALESCE(SUM(tc.rcm_output_minor), 0) AS rcm_out,
           COALESCE(SUM(CASE WHEN t.direction = 'INBOUND' AND tc.is_reverse_charge = 0 THEN tc.vat_minor ELSE 0 END), 0) AS dom_in,
           COALESCE(SUM(tc.rcm_input_minor), 0) AS rcm_in,
           COALESCE(SUM(tc.wht_minor), 0) AS wht_total
         FROM e2e_tax_calculations tc
         JOIN e2e_transactions t ON t.id = tc.transaction_id AND t.tenant_id = tc.tenant_id
         WHERE tc.tenant_id = ? AND tc.legal_entity_id = ? AND t.status = 'POSTED'
           AND tc.id = (
             SELECT tc2.id
             FROM e2e_tax_calculations tc2
             WHERE tc2.tenant_id = tc.tenant_id AND tc2.transaction_id = tc.transaction_id
             ORDER BY tc2.created_at DESC, tc2.rowid DESC
             LIMIT 1
           )`
      )
      .get(tenantId, entityId) as any;

    const postedCalculationCount = Number(calcSum?.calc_cnt || 0);
    const calcOutVat = Number(calcSum?.std_out || 0) + Number(calcSum?.rcm_out || 0);
    const calcInVat = Number(calcSum?.dom_in || 0) + Number(calcSum?.rcm_in || 0);
    const calcNetVat = calcOutVat - calcInVat;
    const calcWht = Number(calcSum?.wht_total || 0);

    const vatVariance = glNetVat - calcNetVat;
    const whtVariance = glWhtPayable - calcWht;
    const hasEvidence = postedJournalCount > 0 || postedCalculationCount > 0;
    const reconciled = hasEvidence && vatVariance === 0 && whtVariance === 0;

    return {
      legalEntityId: entityId,
      currency: cur,
      status: !hasEvidence ? 'NO_DATA' : reconciled ? 'RECONCILED' : 'VARIANCE_DETECTED',
      reconciled,
      balanced: hasEvidence ? vatVariance === 0 && whtVariance === 0 : null,
      postedJournalCount,
      postedCalculationCount,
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
        reconciled,
      },
    };
  }

  public computeEntityLedgerSummary(
    tenantId: string,
    entityId: string,
    currency: string,
    periodId?: string | null
  ): LedgerSummary {
    const cur = String(currency || 'AED').toUpperCase();
    const periodFilter = periodId ? 'AND je.period_id = ?' : '';
    const args: any[] = periodId ? [tenantId, entityId, periodId] : [tenantId, entityId];

    const counts = this.store.db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'POSTED' THEN 1 ELSE 0 END) AS posted_cnt,
           SUM(CASE WHEN status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED') THEN 1 ELSE 0 END) AS unposted_cnt,
           SUM(CASE WHEN status = 'REVERSED' THEN 1 ELSE 0 END) AS reversed_cnt
         FROM e2e_journal_entries je
         WHERE je.tenant_id = ? AND je.legal_entity_id = ? ${periodFilter}`
      )
      .get(...args) as any;

    const postedJournalCount = Number(counts?.posted_cnt || 0);
    const unpostedJournalCount = Number(counts?.unposted_cnt || 0);
    const reversedJournalCount = Number(counts?.reversed_cnt || 0);

    // Strictly sum ONLY lines whose parent journal entry is POSTED (fixes LEFT JOIN leakage bug)
    const rows = this.store.db
      .prepare(
        `SELECT a.code, a.name_en, a.account_type,
                COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit_minor ELSE 0 END), 0) AS debit_minor,
                COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit_minor ELSE 0 END), 0) AS credit_minor
         FROM e2e_accounts a
         LEFT JOIN e2e_journal_lines jl ON jl.account_id = a.id AND jl.tenant_id = a.tenant_id
         LEFT JOIN e2e_journal_entries je
           ON je.id = jl.journal_entry_id
          AND je.tenant_id = jl.tenant_id
          AND je.status = 'POSTED'
          ${periodId ? 'AND je.period_id = ?' : ''}
         WHERE a.tenant_id = ? AND a.legal_entity_id = ?
         GROUP BY a.id, a.code, a.name_en, a.account_type
         ORDER BY a.code ASC`
      )
      .all(...(periodId ? [periodId, tenantId, entityId] : [tenantId, entityId])) as any[];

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

    const hasPostedData = postedJournalCount > 0;

    return {
      status: hasPostedData ? 'OK' : 'NO_DATA',
      currency: cur,
      postedJournalCount,
      unpostedJournalCount,
      reversedJournalCount,
      postedDebits: minorToDecimalString(totalDebit, cur),
      postedCredits: minorToDecimalString(totalCredit, cur),
      balanced: hasPostedData ? totalDebit === totalCredit : null,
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
    };
  }

  public getUnifiedSummary(req: FinancialSummaryRequest): UnifiedFinancialSummary {
    const canReadEntities = req.permissions.includes('entity.read');
    const canReadReports = req.permissions.includes('report.read');
    const canReadWorkflows = req.permissions.includes('workflow.read');
    const canReadTx = req.permissions.includes('transaction.read') || canReadReports;
    const canReadTax = req.permissions.includes('tax.read') || canReadTx;

    const rawJur = String(req.jurisdiction || 'ALL').trim().toUpperCase();
    const allowedJurisdictions = new Set(['ALL', 'AE', 'SA', 'QA', 'BH', 'OM', 'KW']);
    const jurisdictionFilter = allowedJurisdictions.has(rawJur) ? rawJur : 'ALL';

    let explicitEntity: any = null;
    if (req.legalEntityId && req.legalEntityId.trim()) {
      const access = this.store.assertEntityAccess(req.tenantId, req.userId, req.legalEntityId.trim());
      explicitEntity = access.entity;
    }

    const tenantEntities = canReadEntities
      ? (this.store.db
          .prepare(
            `SELECT e.id, e.tenant_id, e.legal_name_en, e.country_code, e.base_currency
             FROM e2e_legal_entities e
             WHERE e.tenant_id = ?
             ORDER BY e.created_at ASC`
          )
          .all(req.tenantId) as any[])
      : [];

    const accessibleEntities = tenantEntities.filter((e) => {
      try {
        this.store.assertEntityAccess(req.tenantId, req.userId, e.id);
        return true;
      } catch {
        return false;
      }
    });

    const scopedEntities = explicitEntity
      ? [explicitEntity]
      : jurisdictionFilter !== 'ALL'
        ? accessibleEntities.filter((e) => String(e.country_code).toUpperCase() === jurisdictionFilter)
        : accessibleEntities;

    const targetEntity = explicitEntity || (scopedEntities.length === 1 ? scopedEntities[0] : null);
    const scopedEntityIds = scopedEntities.map((e) => e.id);
    const unavailableMetrics: string[] = [];

    // Resolve reporting period context if requested
    let resolvedPeriod: UnifiedFinancialSummary['financialPeriod'] = {
      periodId: null,
      periodCode: null,
      startDate: null,
      endDate: null,
      status: null,
    };
    if (targetEntity && (req.periodId || req.periodCode)) {
      const periodIdStr = req.periodId ? String(req.periodId).trim() : '';
      const periodCodeStr = req.periodCode ? String(req.periodCode).trim() : '';
      const pRow = periodIdStr
        ? (this.store.db
            .prepare(`SELECT id, period_code, start_date, end_date, status FROM e2e_accounting_periods WHERE tenant_id = ? AND legal_entity_id = ? AND id = ?`)
            .get(req.tenantId, targetEntity.id, periodIdStr) as any)
        : (this.store.db
            .prepare(`SELECT id, period_code, start_date, end_date, status FROM e2e_accounting_periods WHERE tenant_id = ? AND legal_entity_id = ? AND period_code = ?`)
            .get(req.tenantId, targetEntity.id, periodCodeStr) as any);
      if (pRow) {
        resolvedPeriod = {
          periodId: pRow.id,
          periodCode: pRow.period_code,
          startDate: pRow.start_date,
          endDate: pRow.end_date,
          status: pRow.status,
        };
      }
    }

    let transactionsCount: number | null = canReadTx ? 0 : null;
    let postedTransactionsCount: number | null = canReadTx ? 0 : null;
    let documentsCount: number | null = canReadTx ? 0 : null;
    let pendingApprovalsCount: number | null = canReadWorkflows ? 0 : null;
    let openRisksCount: number | null = canReadTx ? 0 : null;

    if (!canReadTx) unavailableMetrics.push('transactionsCount', 'documentsCount', 'openRisksCount');
    if (!canReadWorkflows) unavailableMetrics.push('pendingApprovalsCount');

    const taxExposureByCurrency: CurrencyTaxExposure[] = [];
    let obligationsSummary: ObligationLifecycleSummary | null = null;

    if (scopedEntityIds.length > 0) {
      const ph = scopedEntityIds.map(() => '?').join(', ');
      const scopeArgs = [req.tenantId, ...scopedEntityIds];

      if (canReadTx) {
        const txAgg = this.store.db
          .prepare(
            `SELECT COUNT(*) AS total_cnt, SUM(CASE WHEN status = 'POSTED' THEN 1 ELSE 0 END) AS posted_cnt
             FROM e2e_transactions
             WHERE tenant_id = ? AND legal_entity_id IN (${ph})`
          )
          .get(...scopeArgs) as any;
        transactionsCount = Number(txAgg?.total_cnt || 0);
        postedTransactionsCount = Number(txAgg?.posted_cnt || 0);

        const docAgg = this.store.db
          .prepare(`SELECT COUNT(*) AS cnt FROM e2e_documents WHERE tenant_id = ? AND legal_entity_id IN (${ph})`)
          .get(...scopeArgs) as any;
        documentsCount = Number(docAgg?.cnt || 0);

        const riskAgg = this.store.db
          .prepare(`SELECT COUNT(*) AS cnt FROM e2e_tax_risks WHERE tenant_id = ? AND status = 'OPEN' AND legal_entity_id IN (${ph})`)
          .get(...scopeArgs) as any;
        openRisksCount = Number(riskAgg?.cnt || 0);
      }

      if (canReadWorkflows) {
        const wfAgg = this.store.db
          .prepare(`SELECT COUNT(*) AS cnt FROM e2e_workflows WHERE tenant_id = ? AND status = 'PENDING_APPROVAL' AND legal_entity_id IN (${ph})`)
          .get(...scopeArgs) as any;
        pendingApprovalsCount = Number(wfAgg?.cnt || 0);
      }

      if (canReadTax) {
        // Deduplicate to ONLY the latest tax calculation per transaction
        const taxRows = this.store.db
          .prepare(
            `SELECT tc.currency, tc.vat_minor, tc.rcm_output_minor, tc.wht_minor, tc.rule_id, tc.rule_pack_version, t.status AS tx_status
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

        const aggByCur: Record<string, { vat: number; wht: number; total: number; cnt: number; postedCnt: number; rules: Set<string> }> = {};
        for (const r of taxRows) {
          const cur = String(r.currency || 'AED').toUpperCase();
          if (!aggByCur[cur]) aggByCur[cur] = { vat: 0, wht: 0, total: 0, cnt: 0, postedCnt: 0, rules: new Set() };
          const vat = Number(r.vat_minor || 0) + Number(r.rcm_output_minor || 0);
          const wht = Number(r.wht_minor || 0);
          aggByCur[cur].vat += vat;
          aggByCur[cur].wht += wht;
          aggByCur[cur].total += vat + wht;
          aggByCur[cur].cnt += 1;
          if (r.tx_status === 'POSTED') aggByCur[cur].postedCnt += 1;
          if (r.rule_id) aggByCur[cur].rules.add(`${r.rule_id}@${r.rule_pack_version || 'v1'}`);
        }

        for (const [currency, agg] of Object.entries(aggByCur)) {
          taxExposureByCurrency.push({
            currency,
            vat: minorToDecimalString(agg.vat, currency),
            wht: minorToDecimalString(agg.wht, currency),
            total: minorToDecimalString(agg.total, currency),
            calculationCount: agg.cnt,
            postedCalculationCount: agg.postedCnt,
            ruleVersions: Array.from(agg.rules).sort(),
          });
        }

        const todayIso = new Date().toISOString().slice(0, 10);
        const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
        const obs = this.store.db
          .prepare(
            `SELECT id, due_date, status
             FROM e2e_compliance_obligations
             WHERE tenant_id = ? AND legal_entity_id IN (${ph})`
          )
          .all(...scopeArgs) as any[];

        const summary: ObligationLifecycleSummary = {
          total: obs.length,
          open: 0,
          overdue: 0,
          upcomingDue7Days: 0,
          upcomingDue30Days: 0,
          pendingSubmission: 0,
          submitted: 0,
          accepted: 0,
          rejected: 0,
          paidSettled: 0,
          cancelled: 0,
        };
        for (const ob of obs) {
          const st = String(ob.status || '').toUpperCase();
          if (st === 'CANCELLED') { summary.cancelled += 1; continue; }
          if (st === 'ACCEPTED' || st === 'FILED') summary.accepted += 1;
          if (st === 'SUBMITTED') summary.submitted += 1;
          if (st === 'REJECTED') summary.rejected += 1;
          if (st === 'PAID_RECONCILED' || st === 'PAID_SETTLED' || st === 'PAID') summary.paidSettled += 1;
          if (st === 'APPROVED' || st === 'READY_FOR_SUBMISSION') summary.pendingSubmission += 1;
          if (!CLOSED_OBLIGATION_STATUSES.has(st)) {
            summary.open += 1;
            const dueStr = String(ob.due_date || '').slice(0, 10);
            const dueMs = Date.parse(`${dueStr}T00:00:00Z`);
            if (!Number.isNaN(dueMs)) {
              const diffDays = Math.round((dueMs - todayMs) / 86_400_000);
              if (diffDays < 0) summary.overdue += 1;
              else {
                if (diffDays <= 7) summary.upcomingDue7Days += 1;
                if (diffDays <= 30) summary.upcomingDue30Days += 1;
              }
            }
          }
        }
        obligationsSummary = summary;
      } else {
        unavailableMetrics.push('taxExposure', 'obligations');
      }
    } else if (canReadTax) {
      obligationsSummary = {
        total: 0, open: 0, overdue: 0, upcomingDue7Days: 0, upcomingDue30Days: 0,
        pendingSubmission: 0, submitted: 0, accepted: 0, rejected: 0, paidSettled: 0, cancelled: 0,
      };
    } else {
      unavailableMetrics.push('taxExposure', 'obligations');
    }

    // Build top-level taxExposure scalar cleanly (NEVER sum mixed currencies, NEVER fake 0 for NO_DATA)
    let taxExposure: ScopedMetricValue;
    if (!canReadTax) {
      taxExposure = { amount: null, currency: null, status: 'UNAVAILABLE' };
    } else if (taxExposureByCurrency.length === 0) {
      taxExposure = {
        amount: null,
        currency: targetEntity ? String(targetEntity.base_currency || 'AED').toUpperCase() : null,
        status: 'NO_DATA',
        source: 'e2e_tax_calculations',
      };
    } else if (taxExposureByCurrency.length > 1) {
      taxExposure = {
        amount: null,
        currency: null,
        status: 'MULTI_CURRENCY',
        source: 'e2e_tax_calculations',
      };
    } else {
      taxExposure = {
        amount: taxExposureByCurrency[0].total,
        currency: taxExposureByCurrency[0].currency,
        status: 'OK',
        source: 'e2e_tax_calculations',
      };
    }

    // Entity-scoped ledger & reconciliation (only when report.read and single target entity)
    let ledger: LedgerSummary | null = null;
    let reconciliation: ReconciliationSummary | null = null;
    if (targetEntity && canReadReports) {
      const entityCur = String(targetEntity.base_currency || 'AED').toUpperCase();
      ledger = this.computeEntityLedgerSummary(req.tenantId, targetEntity.id, entityCur, resolvedPeriod.periodId);
      reconciliation = this.computeEntityReconciliation(req.tenantId, targetEntity.id, entityCur, resolvedPeriod.periodId);
    } else {
      if (!canReadReports) unavailableMetrics.push('ledger', 'reconciliation');
    }

    const activeCurrency = targetEntity
      ? String(targetEntity.base_currency || 'AED').toUpperCase()
      : taxExposureByCurrency.length === 1
        ? taxExposureByCurrency[0].currency
        : null;

    return {
      schemaVersion: '1.0',
      source: 'SQLITE_PERSISTED',
      tenantId: req.tenantId,
      entityId: targetEntity?.id || null,
      entityName: targetEntity?.legal_name_en || null,
      jurisdictionFilter,
      currency: activeCurrency,
      financialPeriod: resolvedPeriod,
      taxExposure,
      taxExposureByCurrency,
      obligations: obligationsSummary,
      ledger,
      reconciliation,
      counts: {
        entityCount: accessibleEntities.length,
        scopedEntityCount: scopedEntities.length,
        transactionsCount,
        postedTransactionsCount,
        documentsCount,
        pendingApprovalsCount,
        openRisksCount,
      },
      freshness: {
        generatedAt: new Date().toISOString(),
        source: 'SQLITE_PERSISTED',
        staleThresholdMinutes: 15,
        isStale: false,
      },
      sourceReferences: {
        ledgerTable: 'e2e_journal_entries + e2e_journal_lines (status=POSTED only)',
        taxCalculationTable: 'e2e_tax_calculations (latest calculation per transaction_id)',
        obligationTable: 'e2e_compliance_obligations',
        deduplicationRule: 'MAX(created_at, rowid) per transaction_id',
      },
      unavailableMetrics,
    };
  }
}
