import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { ArrowRight } from 'lucide-react';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { AppRoute } from '../../types/navigation';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { PageHeader, FilterBar, MetricStrip, CurrencyAmount } from '../ui';

interface BusinessFinanceViewProps {
  section: 'accounts-payable' | 'accounts-receivable' | 'banking';
  tenantId: string;
  currentLang: Language;
  onNavigate: (route: AppRoute) => void;
}

export const BusinessFinanceView: React.FC<BusinessFinanceViewProps> = ({
  section,
  tenantId,
  currentLang,
  onNavigate,
}) => {
  const isAr = currentLang === 'ar';
  const { isAuthenticated, apiFetch } = useWorkspace();
  const [search, setSearch] = useState('');
  const [currency, setCurrency] = useState<'AED' | 'SAR'>('AED');
  const [liveBills, setLiveBills] = useState<any[]>([]);
  const [liveBankAccounts, setLiveBankAccounts] = useState<any[]>([]);
  const [liveBankTxs, setLiveBankTxs] = useState<any[]>([]);
  const [liveReceivables, setLiveReceivables] = useState<any[]>([]);

  const loadFinanceData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [recRes, bilRes, bnkRes] = await Promise.all([
        apiFetch('/api/v1/e2e/practice/receivables-summary'),
        apiFetch('/api/v1/e2e/finance/bills'),
        apiFetch('/api/v1/e2e/finance/bank-accounts'),
      ]);
      const recBody = await recRes.json().catch(() => null);
      if (recRes.ok && recBody?.success) setLiveReceivables(recBody.data?.byCurrency || []);
      const bilBody = await bilRes.json().catch(() => null);
      if (bilRes.ok && bilBody?.success) setLiveBills(bilBody.data?.bills || []);
      const bnkBody = await bnkRes.json().catch(() => null);
      if (bnkRes.ok && bnkBody?.success) {
        setLiveBankAccounts(bnkBody.data?.accounts || []);
        setLiveBankTxs(bnkBody.data?.transactions || []);
      }
    } catch {
      // Keep UI responsive
    }
  }, [isAuthenticated, apiFetch]);

  useEffect(() => {
    void loadFinanceData();
  }, [loadFinanceData]);

  const engine = useMemo(() => AccountingEngine.getInstance(), []);
  const trialBalance = useMemo(
    () => engine.getTrialBalance(tenantId, { currency }),
    [engine, tenantId, currency]
  );
  const journals = useMemo(() => engine.listJournals(tenantId), [engine, tenantId]);

  const matchingAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trialBalance.rows.filter((row) => {
      const code = row.accountCode;
      const name = row.accountNameEn.toLowerCase();
      const inSection =
        section === 'accounts-payable'
          ? code.startsWith('2') || name.includes('payable') || name.includes('tax') || name.includes('accrual')
          : section === 'accounts-receivable'
          ? code.startsWith('12') || code.startsWith('4') || name.includes('receivable') || name.includes('revenue')
          : code.startsWith('10') || code.startsWith('11') || name.includes('cash') || name.includes('bank');
      if (!inSection) return false;
      if (!q) return true;
      return code.toLowerCase().includes(q) || name.includes(q) || row.accountNameAr.toLowerCase().includes(q);
    });
  }, [trialBalance.rows, section, search]);

  const relevantJournals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return journals
      .filter((j) => j.currency === currency)
      .filter((j) => !q || j.entryNumber.toLowerCase().includes(q) || j.description.toLowerCase().includes(q));
  }, [journals, currency, search]);

  const netSectionTotal = useMemo(
    () => matchingAccounts.reduce((sum, r) => sum + (r.closingDebit - r.closingCredit), 0),
    [matchingAccounts]
  );

  const sectionMeta = {
    'accounts-payable': {
      titleEn: 'Accounts Payable',
      titleAr: 'الذمم الدائنة',
      subtitleEn: 'Vendor liabilities and tax accruals.',
      subtitleAr: 'أرصدة الموردين والمستحقات الضريبية.',
      kpiLabelEn: 'Net Payable Balance',
      kpiLabelAr: 'صافي الذمم الدائنة',
    },
    'accounts-receivable': {
      titleEn: 'Accounts Receivable',
      titleAr: 'الذمم المدينة',
      subtitleEn: 'Customer balances and revenue.',
      subtitleAr: 'أرصدة العملاء والإيرادات.',
      kpiLabelEn: 'Net Receivable Balance',
      kpiLabelAr: 'صافي الذمم المدينة',
    },
    banking: {
      titleEn: 'Banking & Cash',
      titleAr: 'البنوك والنقدية',
      subtitleEn: 'Cash balances and reconciliation.',
      subtitleAr: 'الأرصدة النقدية والمطابقة.',
      kpiLabelEn: 'Net Cash Position',
      kpiLabelAr: 'صافي النقدية',
    },
  }[section];

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? sectionMeta.titleAr : sectionMeta.titleEn}
        subtitle={isAr ? sectionMeta.subtitleAr : sectionMeta.subtitleEn}
        meta={[
          `${currency}`,
          `${trialBalance.postedJournalCount} ${isAr ? 'قيد مرحل' : 'posted journals'}`,
          trialBalance.isBalanced ? (isAr ? 'ميزان متوازن' : 'Trial balance verified') : 'Variance detected',
        ]}
        actions={
          <>
            <div className="inline-flex rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-0.5">
              {(['AED', 'SAR'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-[var(--radius-small)] cursor-pointer transition-colors ${
                    currency === cur
                      ? 'bg-[var(--color-surface)] text-[var(--color-accent-primary)] shadow-[var(--shadow-standard)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
            <Button variant="primary" size="sm" onClick={() => onNavigate('accounting')}>
              {isAr ? 'فتح دفتر الأستاذ' : 'Open General Ledger'}
            </Button>
          </>
        }
      />

      <MetricStrip
        items={[
          {
            label: isAr ? sectionMeta.kpiLabelAr : sectionMeta.kpiLabelEn,
            value: <CurrencyAmount amount={Math.abs(netSectionTotal)} currency={currency} />,
            tone: 'brand',
          },
          {
            label: isAr ? 'الحسابات الرقابية' : isAuthenticated ? 'Persisted Subledger Records' : 'Control Accounts',
            value: isAuthenticated
              ? section === 'accounts-payable'
                ? liveBills.length
                : section === 'banking'
                  ? liveBankAccounts.length + liveBankTxs.length
                  : liveReceivables.reduce((s, r) => s + Number(r.invoiceCount || 0), 0)
              : matchingAccounts.length,
          },
          {
            label: isAr ? 'إجمالي مدين الأستاذ' : 'GL Total Debits',
            value: <CurrencyAmount amount={trialBalance.totalDebits} currency={currency} />,
          },
          {
            label: isAr ? 'حالة التوازن' : 'Reconciliation',
            value: trialBalance.isBalanced ? (isAr ? 'متوازن' : 'Balanced') : (isAr ? 'فرق' : 'Variance'),
            tone: trialBalance.isBalanced ? 'positive' : 'critical',
          },
        ]}
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'بحث بالكود أو اسم الحساب...' : 'Search account code, name, or journal...'}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6">
          <Card
            title={isAr ? 'أرصدة الحسابات' : 'Control Account Balances'}
            subtitle={`${currency} · ${matchingAccounts.length} accounts`}
            padding="none"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                    <th className="py-2.5 px-4 text-start">{isAr ? 'الحساب' : 'Account'}</th>
                    <th className="py-2.5 px-4 text-end">{isAr ? 'مدين' : 'Debit'}</th>
                    <th className="py-2.5 px-4 text-end">{isAr ? 'دائن' : 'Credit'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {matchingAccounts.map((row) => (
                    <tr key={row.accountCode} className="hover:bg-[var(--color-surface-elevated)]/60">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[var(--color-text-primary)]">{isAr ? row.accountNameAr : row.accountNameEn}</div>
                        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                          {row.accountCode} · {row.accountType}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-end">
                        <CurrencyAmount amount={row.closingDebit} />
                      </td>
                      <td className="py-2.5 px-4 text-end">
                        <CurrencyAmount amount={row.closingCredit} />
                      </td>
                    </tr>
                  ))}
                  {matchingAccounts.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[var(--color-text-muted)]">
                        {isAr ? 'لا توجد حسابات مطابقة' : 'No matching ledger accounts for this filter.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <Card
            title={isAr ? 'القيود المرتبطة' : 'Related Ledger Journals'}
            subtitle={`${currency}`}
            padding="none"
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('journals')}
                className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isAr ? 'جميع القيود' : 'All Journals'}</span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                    <th className="py-2.5 px-4 text-start">{isAr ? 'القيد' : 'Entry'}</th>
                    <th className="py-2.5 px-4 text-end">{isAr ? 'القيمة' : 'Amount'}</th>
                    <th className="py-2.5 px-4 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {relevantJournals.slice(0, 8).map((j) => (
                    <tr key={j.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                      <td className="py-2.5 px-4 max-w-[260px]">
                        <div className="font-mono font-semibold text-[var(--color-text-primary)]">
                          {j.entryNumber}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                          {j.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-end">
                        <CurrencyAmount amount={j.totalDebit} currency={j.currency} />
                      </td>
                      <td className="py-2.5 px-4 text-end whitespace-nowrap">
                        <StatusBadge
                          size="compact"
                          status={j.status === 'POSTED' ? 'approved' : j.status === 'PENDING_APPROVAL' ? 'pending' : 'draft'}
                          label={j.status.replace(/_/g, ' ')}
                        />
                      </td>
                    </tr>
                  ))}
                  {relevantJournals.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[var(--color-text-muted)]">
                        {isAr ? 'لا توجد قيود لهذه العملة' : 'No journal entries found for this currency.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
