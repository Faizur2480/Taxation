import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { ArrowRight, Plus, Landmark } from 'lucide-react';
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

const CURRENCY_DECIMALS: Record<string, number> = { KWD: 3, BHD: 3 };
const decimalsFor = (cur?: string | null) => CURRENCY_DECIMALS[(cur || '').toUpperCase()] ?? 2;
const minorToAmount = (minor: any, cur?: string | null) => Number(minor || 0) / 10 ** decimalsFor(cur);
const fmtMinor = (minor: any, cur?: string | null) =>
  `${minorToAmount(minor, cur).toFixed(decimalsFor(cur))} ${cur || ''}`.trim();

const BILL_STATUS_TONE: Record<string, string> = {
  DRAFT: 'draft',
  APPROVED: 'pending',
  PAID: 'approved',
  VOID: 'inactive',
};

export const BusinessFinanceView: React.FC<BusinessFinanceViewProps> = ({
  section,
  tenantId,
  currentLang,
  onNavigate,
}) => {
  const isAr = currentLang === 'ar';
  const { isAuthenticated, apiFetch, canPerform, authUser } = useWorkspace();
  const [search, setSearch] = useState('');
  const [currency, setCurrency] = useState<'AED' | 'SAR'>('AED');
  const [liveBills, setLiveBills] = useState<any[]>([]);
  const [liveVendors, setLiveVendors] = useState<any[]>([]);
  const [liveBankAccounts, setLiveBankAccounts] = useState<any[]>([]);
  const [liveBankTxs, setLiveBankTxs] = useState<any[]>([]);
  const [liveReceivables, setLiveReceivables] = useState<any[]>([]);
  const [liveReceipts, setLiveReceipts] = useState<any[]>([]);
  const [finNotice, setFinNotice] = useState<string | null>(null);
  const [finError, setFinError] = useState<string | null>(null);

  const [showVendorForm, setShowVendorForm] = useState(false);
  const [vCode, setVCode] = useState('');
  const [vName, setVName] = useState('');
  const [vCountry, setVCountry] = useState('AE');
  const [vCurrency, setVCurrency] = useState('AED');

  const [billVendorId, setBillVendorId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billTax, setBillTax] = useState('0');
  const [billDue, setBillDue] = useState('');
  const [billCurrency, setBillCurrency] = useState('AED');

  const [baName, setBaName] = useState('');
  const [baBank, setBaBank] = useState('');
  const [baIban, setBaIban] = useState('');
  const [baCurrency, setBaCurrency] = useState('AED');

  const [impAccountId, setImpAccountId] = useState('');
  const [impDate, setImpDate] = useState(new Date().toISOString().slice(0, 10));
  const [impDir, setImpDir] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [impAmount, setImpAmount] = useState('');
  const [impRef, setImpRef] = useState('');
  const [impDesc, setImpDesc] = useState('');

  const loadFinanceData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [recRes, bilRes, bnkRes, vndRes] = await Promise.all([
        apiFetch('/api/v1/e2e/practice/receivables-summary'),
        apiFetch('/api/v1/e2e/finance/bills'),
        apiFetch('/api/v1/e2e/finance/bank-accounts'),
        apiFetch('/api/v1/e2e/finance/vendors'),
      ]);
      const recBody = await recRes.json().catch(() => null);
      if (recRes.ok && recBody?.success) {
        setLiveReceivables(recBody.data?.byCurrency || []);
        setLiveReceipts(recBody.data?.recentReceipts || []);
      } else {
        setLiveReceivables([]);
        setLiveReceipts([]);
      }
      const bilBody = await bilRes.json().catch(() => null);
      setLiveBills(bilRes.ok && bilBody?.success ? bilBody.data?.bills || [] : []);
      const bnkBody = await bnkRes.json().catch(() => null);
      if (bnkRes.ok && bnkBody?.success) {
        setLiveBankAccounts(bnkBody.data?.accounts || []);
        setLiveBankTxs(bnkBody.data?.transactions || []);
      } else {
        setLiveBankAccounts([]);
        setLiveBankTxs([]);
      }
      const vndBody = await vndRes.json().catch(() => null);
      setLiveVendors(vndRes.ok && vndBody?.success ? vndBody.data?.vendors || [] : []);
    } catch {
      setFinError(isAr ? 'تعذر تحميل البيانات المالية.' : 'Failed to load finance data.');
    }
  }, [isAuthenticated, apiFetch, isAr]);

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

  // ------------------------------------------------------------------
  // Persisted live-mode actions (Execution 07)
  // ------------------------------------------------------------------
  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setFinError(null);
    const res = await apiFetch('/api/v1/e2e/finance/vendors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendorCode: vCode, vendorName: vName, countryCode: vCountry, currencyCode: vCurrency }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Failed to create vendor.');
      return;
    }
    setFinNotice(`Vendor ${body.data.vendorCode} created.`);
    setVCode(''); setVName(''); setShowVendorForm(false);
    await loadFinanceData();
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFinError(null);
    const res = await apiFetch('/api/v1/e2e/finance/bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vendorId: billVendorId,
        billNumber: billNumber.trim(),
        amount: Number(billAmount),
        tax: Number(billTax || 0),
        currencyCode: billCurrency,
        dueDate: billDue || undefined,
      }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Failed to create supplier bill.');
      return;
    }
    setFinNotice(`Bill ${body.data.billNumber} created (DRAFT).`);
    setBillNumber(''); setBillAmount(''); setBillTax('0'); setBillDue('');
    await loadFinanceData();
  };

  const handleBillApprove = async (bill: any) => {
    setFinError(null);
    const res = await apiFetch(`/api/v1/e2e/finance/bills/${bill.id}/approve`, { method: 'POST' });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Bill approval failed.');
      return;
    }
    setFinNotice(`Bill ${bill.bill_number} approved.`);
    await loadFinanceData();
  };

  const handleBillPay = async (bill: any) => {
    setFinError(null);
    const res = await apiFetch(`/api/v1/e2e/finance/bills/${bill.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentReference: `AP-${bill.bill_number}-${Date.now().toString().slice(-6)}` }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Bill payment failed.');
      return;
    }
    setFinNotice(`Bill ${bill.bill_number} marked PAID.`);
    await loadFinanceData();
  };

  const handleCreateBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFinError(null);
    const res = await apiFetch('/api/v1/e2e/finance/bank-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountName: baName, bankName: baBank, iban: baIban, currencyCode: baCurrency }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Failed to create bank account.');
      return;
    }
    setFinNotice(`Bank account ${body.data.accountName} created.`);
    setBaName(''); setBaBank(''); setBaIban('');
    await loadFinanceData();
  };

  const handleImportTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setFinError(null);
    const amount = Number(impAmount);
    if (!impAccountId || !Number.isFinite(amount) || amount <= 0) {
      setFinError('Select an account and enter a positive amount.');
      return;
    }
    const res = await apiFetch('/api/v1/e2e/finance/bank-transactions/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bankAccountId: impAccountId,
        transactions: [{
          txDate: impDate,
          direction: impDir,
          amount,
          reference: impRef || `IMP-${Date.now().toString().slice(-6)}`,
          description: impDesc || null,
        }],
      }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Failed to import bank transaction.');
      return;
    }
    setFinNotice('Bank transaction imported.');
    setImpAmount(''); setImpRef(''); setImpDesc('');
    await loadFinanceData();
  };

  const handleReconcileTx = async (tx: any) => {
    setFinError(null);
    const res = await apiFetch(`/api/v1/e2e/finance/bank-transactions/${tx.id}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setFinError(body?.error?.message || 'Reconciliation failed.');
      return;
    }
    setFinNotice(`Transaction ${tx.reference || tx.id} reconciled.`);
    await loadFinanceData();
  };

  // ------------------------------------------------------------------
  // Persisted live mode
  // ------------------------------------------------------------------
  if (isAuthenticated) {
    const q = search.trim().toLowerCase();
    const filteredBills = liveBills.filter((b) =>
      !q || String(b.bill_number || '').toLowerCase().includes(q) || String(b.vendor_name || '').toLowerCase().includes(q)
    );
    const filteredTxs = liveBankTxs.filter((t) =>
      !q || String(t.reference || '').toLowerCase().includes(q) || String(t.description || '').toLowerCase().includes(q)
    );
    const openBills = liveBills.filter((b) => b.status === 'DRAFT' || b.status === 'APPROVED');
    const unpaidBills = liveBills.filter((b) => b.status === 'APPROVED');
    const unreconciledTxs = liveBankTxs.filter((t) => !t.reconciled);

    return (
      <div className="space-y-5">
        <PageHeader
          title={isAr ? sectionMeta.titleAr : sectionMeta.titleEn}
          subtitle={isAr ? sectionMeta.subtitleAr : sectionMeta.subtitleEn}
          meta={[
            isAr ? 'بيانات محفوظة' : 'Persisted subledger',
            `${liveBills.length + liveBankAccounts.length + liveBankTxs.length + liveReceivables.length} ${isAr ? 'سجل' : 'records'}`,
          ]}
          actions={
            section === 'accounts-payable' && canPerform('transaction.create') ? (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowVendorForm((v) => !v)}>
                  {isAr ? 'مورد جديد' : 'New Vendor'}
                </Button>
                <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => onNavigate('accounting')}>
                  {isAr ? 'فتح دفتر الأستاذ' : 'Open General Ledger'}
                </Button>
              </div>
            ) : (
              <Button variant="primary" size="sm" onClick={() => onNavigate('accounting')}>
                {isAr ? 'فتح دفتر الأستاذ' : 'Open General Ledger'}
              </Button>
            )
          }
        />

        {finNotice && (
          <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] text-xs">
            {finNotice}
          </div>
        )}
        {finError && (
          <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs">
            {finError}
          </div>
        )}

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={isAr ? 'بحث بالمرجع أو اسم الطرف...' : 'Search by reference, vendor, or description...'}
        />

        {section === 'accounts-payable' && (
          <>
            <MetricStrip
              items={[
                { label: isAr ? 'فواتير مفتوحة' : 'Open Bills', value: openBills.length, tone: openBills.length ? 'warning' : 'positive' },
                { label: isAr ? 'بانتظار السداد' : 'Approved Unpaid', value: unpaidBills.length },
                { label: isAr ? 'الموردون' : 'Vendors', value: liveVendors.length },
                { label: isAr ? 'فواتير مدفوعة' : 'Paid Bills', value: liveBills.filter((b) => b.status === 'PAID').length, tone: 'positive' },
              ]}
            />

            {showVendorForm && canPerform('transaction.create') && (
              <Card title={isAr ? 'تسجيل مورد جديد' : 'Register Vendor'}>
                <form onSubmit={handleCreateVendor} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'كود المورد' : 'Vendor Code'}</span>
                    <input value={vCode} onChange={(e) => setVCode(e.target.value)} required placeholder="VND-001" className="w-full h-9 px-2.5 input-enterprise text-xs" />
                  </label>
                  <label className="space-y-1 lg:col-span-2">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'اسم المورد' : 'Vendor Name'}</span>
                    <input value={vName} onChange={(e) => setVName(e.target.value)} required placeholder="Gulf Facilities Management" className="w-full h-9 px-2.5 input-enterprise text-xs" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'الدولة' : 'Country'}</span>
                    <select value={vCountry} onChange={(e) => setVCountry(e.target.value)} className="w-full h-9 px-2 input-enterprise text-xs">
                      {['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <Button type="submit" variant="primary" size="sm" className="h-9">{isAr ? 'إنشاء' : 'Create'}</Button>
                </form>
              </Card>
            )}

            {canPerform('transaction.create') && (
              <Card title={isAr ? 'استلام فاتورة مورد جديدة' : 'Record Supplier Bill'}>
                <form onSubmit={handleCreateBill} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'المورد' : 'Vendor'}</span>
                    <select value={billVendorId} onChange={(e) => setBillVendorId(e.target.value)} required className="w-full h-9 px-2 input-enterprise text-xs">
                      <option value="">{isAr ? 'اختر مورداً...' : 'Select vendor...'}</option>
                      {liveVendors.map((v) => <option key={v.id} value={v.id}>{v.vendor_code} — {v.vendor_name}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'رقم الفاتورة' : 'Bill Number'}</span>
                    <input value={billNumber} onChange={(e) => setBillNumber(e.target.value)} required placeholder="BILL-2026-001" className="w-full h-9 px-2.5 input-enterprise text-xs" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'المبلغ' : 'Amount'}</span>
                    <input type="number" min="0.01" step="0.01" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} required className="w-full h-9 px-2.5 input-enterprise text-xs font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'الضريبة' : 'Tax'}</span>
                    <input type="number" min="0" step="0.01" value={billTax} onChange={(e) => setBillTax(e.target.value)} className="w-full h-9 px-2.5 input-enterprise text-xs font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">{isAr ? 'الاستحقاق' : 'Due Date'}</span>
                    <input type="date" value={billDue} onChange={(e) => setBillDue(e.target.value)} className="w-full h-9 px-2 input-enterprise text-xs" />
                  </label>
                  <Button type="submit" variant="primary" size="sm" className="h-9">{isAr ? 'تسجيل' : 'Record Bill'}</Button>
                </form>
              </Card>
            )}

            <Card padding="none">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                      <th className="py-2.5 px-4 text-start">{isAr ? 'الفاتورة / المورد' : 'Bill / Vendor'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'المدفوع' : 'Paid'}</th>
                      <th className="py-2.5 px-4 text-start">{isAr ? 'الاستحقاق' : 'Due'}</th>
                      <th className="py-2.5 px-4 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'الإجراء' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {filteredBills.map((b) => (
                      <tr key={b.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-[var(--color-text-primary)]">{b.bill_number}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">{b.vendor_name}</div>
                        </td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{fmtMinor(b.total_minor, b.currency_code)}</td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{fmtMinor(b.paid_minor, b.currency_code)}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--color-text-muted)]">{b.due_date || '—'}</td>
                        <td className="py-3 px-4">
                          <StatusBadge size="compact" status={BILL_STATUS_TONE[b.status] || 'pending'} label={b.status} />
                        </td>
                        <td className="py-3 px-4 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {b.status === 'DRAFT' && canPerform('transaction.approve') && b.created_by !== authUser?.id && (
                              <Button variant="outline" size="sm" onClick={() => void handleBillApprove(b)}>{isAr ? 'اعتماد' : 'Approve'}</Button>
                            )}
                            {b.status === 'APPROVED' && canPerform('transaction.approve') && (
                              <Button variant="primary" size="sm" onClick={() => void handleBillPay(b)}>{isAr ? 'سداد' : 'Pay'}</Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredBills.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد فواتير موردين.' : 'No supplier bills found.'}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}

        {section === 'accounts-receivable' && (
          <>
            <MetricStrip
              items={[
                { label: isAr ? 'فواتير العميلة' : 'Client Invoices', value: liveReceivables.reduce((s, r) => s + Number(r.invoiceCount || 0), 0) },
                { label: isAr ? 'عملات الفوترة' : 'Billing Currencies', value: liveReceivables.length, tone: 'brand' },
                { label: isAr ? 'سندات القبض الأخيرة' : 'Recent Receipts', value: liveReceipts.length },
                { label: isAr ? 'غير مطابق' : 'Unreconciled Receipts', value: liveReceipts.filter((r) => !r.reconciled).length, tone: liveReceipts.some((r) => !r.reconciled) ? 'warning' : 'positive' },
              ]}
            />

            <Card title={isAr ? 'أرصدة الذمم المدينة حسب العملة' : 'Receivables by Currency'} padding="none">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                      <th className="py-2.5 px-4 text-start">{isAr ? 'العملة' : 'Currency'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'الفواتير' : 'Invoices'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'المفوتر' : 'Billed'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'المحصّل' : 'Collected'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'المستحق' : 'Outstanding'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {liveReceivables.map((r) => (
                      <tr key={r.currencyCode} className="hover:bg-[var(--color-surface-elevated)]/60">
                        <td className="py-3 px-4 font-mono font-semibold">{r.currencyCode}</td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{r.invoiceCount}</td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{r.billed}</td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{r.collected}</td>
                        <td className="py-3 px-4 text-end font-mono font-semibold tabular-nums">{r.outstanding}</td>
                      </tr>
                    ))}
                    {liveReceivables.length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد ذمم مدينة مسجلة.' : 'No receivables recorded yet.'}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title={isAr ? 'سندات القبض الأخيرة' : 'Recent Customer Receipts'} padding="none"
              headerAction={
                <button type="button" onClick={() => onNavigate('billing')} className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer">
                  <span>{isAr ? 'الفوترة' : 'Practice Billing'}</span>
                  <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
                </button>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                      <th className="py-2.5 px-4 text-start">{isAr ? 'السند / الفاتورة' : 'Receipt / Invoice'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'المبلغ' : 'Amount'}</th>
                      <th className="py-2.5 px-4 text-start">{isAr ? 'المرجع' : 'Reference'}</th>
                      <th className="py-2.5 px-4 text-start">{isAr ? 'المطابقة' : 'Reconciled'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {liveReceipts.map((r) => (
                      <tr key={r.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-[var(--color-text-primary)]">{r.receiptNumber}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">{r.invoiceNumber}</div>
                        </td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{r.amount} {r.currencyCode}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--color-text-muted)]">{r.paymentReference}</td>
                        <td className="py-3 px-4">
                          <StatusBadge size="compact" status={r.reconciled ? 'approved' : 'pending'} label={r.reconciled ? 'MATCHED' : 'UNMATCHED'} />
                        </td>
                      </tr>
                    ))}
                    {liveReceipts.length === 0 && (
                      <tr><td colSpan={4} className="py-8 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد سندات قبض بعد.' : 'No receipts recorded yet.'}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}

        {section === 'banking' && (
          <>
            <MetricStrip
              items={[
                { label: isAr ? 'الحسابات البنكية' : 'Bank Accounts', value: liveBankAccounts.length, tone: 'brand' },
                { label: isAr ? 'حركات مستوردة' : 'Imported Transactions', value: liveBankTxs.length },
                { label: isAr ? 'بانتظار المطابقة' : 'Unreconciled', value: unreconciledTxs.length, tone: unreconciledTxs.length ? 'warning' : 'positive' },
                { label: isAr ? 'حسابات نشطة' : 'Active Accounts', value: liveBankAccounts.filter((a) => a.status === 'ACTIVE').length, tone: 'positive' },
              ]}
            />

            {canPerform('transaction.create') && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card title={isAr ? 'ربط حساب بنكي' : 'Link Bank Account'}>
                  <form onSubmit={handleCreateBankAccount} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <input value={baName} onChange={(e) => setBaName(e.target.value)} required placeholder={isAr ? 'اسم الحساب' : 'Account name'} className="h-9 px-2.5 input-enterprise text-xs" />
                      <input value={baBank} onChange={(e) => setBaBank(e.target.value)} required placeholder={isAr ? 'البنك' : 'Bank name'} className="h-9 px-2.5 input-enterprise text-xs" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input value={baIban} onChange={(e) => setBaIban(e.target.value)} required placeholder="IBAN" className="h-9 px-2.5 input-enterprise text-xs font-mono" />
                      <select value={baCurrency} onChange={(e) => setBaCurrency(e.target.value)} className="h-9 px-2 input-enterprise text-xs">
                        {['AED', 'SAR', 'QAR', 'BHD', 'OMR', 'KWD', 'USD'].map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <Button type="submit" variant="primary" size="sm">{isAr ? 'ربط الحساب' : 'Link Account'}</Button>
                  </form>
                </Card>

                <Card title={isAr ? 'استيراد حركة بنكية' : 'Import Statement Line'}>
                  <form onSubmit={handleImportTx} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <select value={impAccountId} onChange={(e) => setImpAccountId(e.target.value)} required className="h-9 px-2 input-enterprise text-xs">
                        <option value="">{isAr ? 'اختر الحساب...' : 'Select account...'}</option>
                        {liveBankAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_name} ({a.currency_code})</option>)}
                      </select>
                      <select value={impDir} onChange={(e) => setImpDir(e.target.value as 'CREDIT' | 'DEBIT')} className="h-9 px-2 input-enterprise text-xs">
                        <option value="CREDIT">{isAr ? 'إيداع' : 'Credit'}</option>
                        <option value="DEBIT">{isAr ? 'سحب' : 'Debit'}</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input type="date" value={impDate} onChange={(e) => setImpDate(e.target.value)} className="h-9 px-2 input-enterprise text-xs" />
                      <input type="number" min="0.01" step="0.01" value={impAmount} onChange={(e) => setImpAmount(e.target.value)} required placeholder={isAr ? 'المبلغ' : 'Amount'} className="h-9 px-2.5 input-enterprise text-xs font-mono" />
                      <input value={impRef} onChange={(e) => setImpRef(e.target.value)} placeholder={isAr ? 'المرجع' : 'Reference'} className="h-9 px-2.5 input-enterprise text-xs font-mono" />
                    </div>
                    <input value={impDesc} onChange={(e) => setImpDesc(e.target.value)} placeholder={isAr ? 'الوصف' : 'Description'} className="w-full h-9 px-2.5 input-enterprise text-xs" />
                    <Button type="submit" variant="primary" size="sm">{isAr ? 'استيراد الحركة' : 'Import Transaction'}</Button>
                  </form>
                </Card>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card title={isAr ? 'الحسابات البنكية' : 'Bank Accounts'} padding="none">
                <div className="divide-y divide-[var(--color-border)] text-xs">
                  {liveBankAccounts.map((a) => (
                    <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--color-text-primary)] flex items-center gap-2">
                          <Landmark className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
                          {a.account_name}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] truncate font-mono">{a.bank_name} · {a.iban}</div>
                      </div>
                      <div className="text-end shrink-0">
                        <div className="font-mono font-semibold tabular-nums">{fmtMinor(a.balance_minor, a.currency_code)}</div>
                        <StatusBadge size="compact" status={a.status === 'ACTIVE' ? 'approved' : 'inactive'} label={a.status} />
                      </div>
                    </div>
                  ))}
                  {liveBankAccounts.length === 0 && (
                    <div className="px-4 py-6 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد حسابات بنكية مرتبطة.' : 'No bank accounts linked yet.'}</div>
                  )}
                </div>
              </Card>

              <Card title={isAr ? 'حركات الحسابات' : 'Account Transactions'} padding="none">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                        <th className="py-2.5 px-4 text-start">{isAr ? 'التاريخ / المرجع' : 'Date / Reference'}</th>
                        <th className="py-2.5 px-4 text-end">{isAr ? 'المبلغ' : 'Amount'}</th>
                        <th className="py-2.5 px-4 text-start">{isAr ? 'المطابقة' : 'Reconciled'}</th>
                        <th className="py-2.5 px-4 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {filteredTxs.map((t) => (
                        <tr key={t.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                          <td className="py-2.5 px-4">
                            <div className="font-mono text-[11px] text-[var(--color-text-muted)]">{t.tx_date}</div>
                            <div className="font-medium text-[var(--color-text-primary)] truncate max-w-[180px]">{t.reference}</div>
                            {t.description && <div className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[180px]">{t.description}</div>}
                          </td>
                          <td className="py-2.5 px-4 text-end font-mono tabular-nums">
                            <span className={t.direction === 'DEBIT' ? 'text-[var(--color-error)]' : 'text-[var(--color-success)]'}>
                              {t.direction === 'DEBIT' ? '−' : '+'}{fmtMinor(t.amount_minor, t.currency_code)}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusBadge size="compact" status={t.reconciled ? 'approved' : 'pending'} label={t.reconciled ? 'MATCHED' : 'OPEN'} />
                          </td>
                          <td className="py-2.5 px-4 text-end">
                            {!t.reconciled && canPerform('transaction.approve') && (
                              <Button variant="outline" size="sm" onClick={() => void handleReconcileTx(t)}>{isAr ? 'مطابقة' : 'Reconcile'}</Button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredTxs.length === 0 && (
                        <tr><td colSpan={4} className="py-8 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد حركات بنكية.' : 'No bank transactions found.'}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------
  // Restricted preview mode (in-memory accounting engine)
  // ------------------------------------------------------------------
  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? sectionMeta.titleAr : sectionMeta.titleEn}
        subtitle={isAr ? sectionMeta.subtitleAr : sectionMeta.subtitleEn}
        meta={[
          `${currency}`,
          `${trialBalance.postedJournalCount} ${isAr ? 'قيد مرحل' : 'posted journals'}`,
          trialBalance.isBalanced ? (isAr ? 'ميزان متوازن' : 'Trial balance verified') : 'Variance detected',
          isAr ? 'معاينة للقراءة فقط' : 'Read-only preview',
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
            label: isAr ? 'الحسابات الرقابية' : 'Control Accounts',
            value: matchingAccounts.length,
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
