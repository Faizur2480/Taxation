import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  CheckCircle2,
  Lock,
  FileText,
  Scale,
  ShieldCheck,
  AlertCircle,
  Send,
  Trash2,
} from 'lucide-react';
import { AccountingEngine, getCurrencyDecimals } from '../../../packages/accounting-core/src';
import { JournalEntry, AccountType } from '../../../packages/accounting-core/src/types';
import { GCCJurisdiction } from '../../../packages/types/src';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

type AccountingTab = 'trial-balance' | 'journals' | 'coa' | 'periods' | 'audit';

interface AccountingViewProps {
  currentLang: Language;
  tenantId: string;
  initialTab?: AccountingTab;
}

export const AccountingView: React.FC<AccountingViewProps> = ({
  currentLang,
  tenantId,
  initialTab = 'trial-balance',
}) => {
  const isAr = currentLang === 'ar';
  const { currentPersona } = useWorkspace();
  const engine = useMemo(() => AccountingEngine.getInstance(), []);

  const [activeTab, setActiveTab] = useState<AccountingTab>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [version, setVersion] = useState(0);
  const [currencyFilter, setCurrencyFilter] = useState<string>('AED');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showNewJournal, setShowNewJournal] = useState(false);
  const [showInvoiceDraft, setShowInvoiceDraft] = useState(false);
  const [showNewAccount, setShowNewAccount] = useState(false);
  const [actorMode, setActorMode] = useState<'current' | 'reviewer'>('current');

  const activeActor = useMemo(() => {
    if (actorMode === 'reviewer') {
      return { id: 'usr-independent-reviewer', name: 'Independent Tax Partner' };
    }
    return { id: currentPersona.id, name: currentPersona.nameEn };
  }, [actorMode, currentPersona]);

  const accounts = useMemo(() => engine.listAccounts(tenantId), [engine, tenantId, version]);
  const periods = useMemo(() => engine.listPeriods(tenantId), [engine, tenantId, version]);
  const journals = useMemo(() => engine.listJournals(tenantId), [engine, tenantId, version]);
  const auditEvents = useMemo(() => engine.getAuditEvents(tenantId), [engine, tenantId, version]);
  const trialBalance = useMemo(
    () => engine.getTrialBalance(tenantId, { currency: currencyFilter }),
    [engine, tenantId, currencyFilter, version]
  );

  const openPeriod = periods.find((p) => p.status === 'OPEN');

  // New Journal Entry Form State
  const [jeRef, setJeRef] = useState('JE-MAN-2026-01');
  const [jeDesc, setJeDesc] = useState('Professional advisory accrual');
  const [jeCurrency, setJeCurrency] = useState('AED');
  const [jeJurisdiction, setJeJurisdiction] = useState<GCCJurisdiction>('AE');
  const [jePeriodId, setJePeriodId] = useState(openPeriod?.id || '');
  const [jeLines, setJeLines] = useState<Array<{ accountCode: string; description: string; debit: string; credit: string }>>([
    { accountCode: '6100', description: 'Consulting expense', debit: '10000', credit: '0' },
    { accountCode: '2000', description: 'Accounts payable', debit: '0', credit: '10000' },
  ]);

  // Invoice-to-Journal Drafter State
  const [invNum, setInvNum] = useState('INV-2026-GCC-501');
  const [invSupplier, setInvSupplier] = useState('Cross-Border Cloud Corp');
  const [invNet, setInvNet] = useState('40000');
  const [invVat, setInvVat] = useState('2000');
  const [invWht, setInvWht] = useState('2000');
  const [invCurrency, setInvCurrency] = useState('AED');
  const [invJurisdiction, setInvJurisdiction] = useState<GCCJurisdiction>('SA');
  const [invPeriodId, setInvPeriodId] = useState(openPeriod?.id || '');

  // New Account Form State
  const [accCode, setAccCode] = useState('');
  const [accNameEn, setAccNameEn] = useState('');
  const [accType, setAccType] = useState<AccountType>('EXPENSE');

  const decimals = getCurrencyDecimals(jeCurrency);
  const liveDebit = jeLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const liveCredit = jeLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const liveBalanced = liveDebit > 0 && Math.abs(liveDebit - liveCredit) < Math.pow(10, -decimals) / 2;

  const refresh = () => setVersion((v) => v + 1);

  const runAction = (fn: () => void, successMsg: string) => {
    try {
      fn();
      setFeedback({ type: 'ok', text: successMsg });
      refresh();
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Operation failed' });
    }
  };

  const handleCreateJournal = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(() => {
      engine.createJournalEntry({
        tenantId,
        entityId: `ENT-${jeJurisdiction}-001`,
        jurisdiction: jeJurisdiction,
        periodId: jePeriodId || openPeriod?.id || '',
        entryDate: new Date().toISOString().split('T')[0]!,
        currency: jeCurrency,
        reference: jeRef,
        description: jeDesc,
        lines: jeLines.map((l) => ({
          accountCode: l.accountCode,
          description: l.description,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
        })),
        actor: activeActor,
      });
      setShowNewJournal(false);
    }, isAr ? 'تم إنشاء القيد المزدوج بنجاح' : 'Balanced draft journal entry created.');
  };

  const handleDraftInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(() => {
      engine.draftJournalFromInvoice({
        tenantId,
        entityId: `ENT-${invJurisdiction}-001`,
        jurisdiction: invJurisdiction,
        periodId: invPeriodId || openPeriod?.id || '',
        invoiceDate: new Date().toISOString().split('T')[0]!,
        invoiceNumber: invNum,
        supplierName: invSupplier,
        currency: invCurrency,
        netAmount: Number(invNet) || 0,
        vatAmount: Number(invVat) || 0,
        whtAmount: Number(invWht) || 0,
        actor: activeActor,
      });
      setShowInvoiceDraft(false);
      setActiveTab('journals');
    }, isAr ? 'تم إنشاء مسودة قيد الفاتورة مع استقطاع الضريبة' : 'Draft journal entry generated from invoice split.');
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(() => {
      engine.createAccount({
        tenantId,
        code: accCode,
        nameEn: accNameEn,
        type: accType,
        actor: activeActor,
      });
      setAccCode('');
      setAccNameEn('');
      setShowNewAccount(false);
    }, isAr ? 'تمت إضافة الحساب إلى دليل الحسابات' : 'Account added to Chart of Accounts.');
  };

  const statusTextColor = (status: JournalEntry['status']) => {
    switch (status) {
      case 'POSTED':
        return 'text-[var(--color-success)]';
      case 'APPROVED':
        return 'text-[var(--color-teal)]';
      case 'PENDING_APPROVAL':
        return 'text-[var(--color-warning)]';
      case 'REJECTED':
        return 'text-[var(--color-error)]';
      default:
        return 'text-[var(--color-text-secondary)]';
    }
  };

  const fmt = (n: number, dec: number) =>
    n.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isAr ? 'دليل الحسابات والقيود وميزان المراجعة' : 'General Ledger & Trial Balance'}</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isAr
              ? 'القيود المزدوجة وإقفال الفترات والصلاحيات.'
              : 'Double-entry ledger, period locks, and approvals.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={actorMode}
            onChange={(e) => setActorMode(e.target.value as 'current' | 'reviewer')}
            aria-label="Acting user role for Separation of Duties"
            className="h-8 px-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
          >
            <option value="current">
              {isAr ? `المنفذ: ${currentPersona.nameEn}` : `Acting as: ${currentPersona.nameEn}`}
            </option>
            <option value="reviewer">
              {isAr ? 'المنفذ: شريك مراجعة مستقل' : 'Acting as: Independent Tax Partner (SoD)'}
            </option>
          </select>

          <button
            type="button"
            onClick={() => {
              setShowInvoiceDraft(true);
              setShowNewJournal(false);
            }}
            className="h-8 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-xs font-medium text-[var(--color-text-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[var(--color-accent-secondary)]" />
            <span>{isAr ? 'قيد من فاتورة' : 'Draft from Invoice'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowNewJournal(true);
              setShowInvoiceDraft(false);
            }}
            className="h-8 px-3 rounded-md bg-[var(--color-accent-primary)] hover:bg-[var(--color-accent-hover)] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'قيد جديد' : 'New Journal Entry'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            feedback.type === 'ok'
              ? 'bg-[var(--color-surface)] border-[var(--color-teal)]/40 text-[var(--color-teal)]'
              : 'bg-[var(--color-surface)] border-[var(--color-error)]/40 text-[var(--color-error)]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-[11px] underline cursor-pointer">
            {isAr ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--color-border)] rounded-[var(--radius-large)] bg-[var(--color-surface)] divide-y sm:divide-y-0 sm:divide-x rtl:divide-x-reverse divide-[var(--color-border)]">
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
            {isAr ? 'إجمالي المدين المرحّل' : 'Posted total debits'}
          </div>
          <div className="font-display text-lg font-semibold text-[var(--color-text-primary)] mt-1 tabular-nums financial-isolate">
            {fmt(trialBalance.totalDebits, trialBalance.currencyDecimals)} <span className="text-xs font-normal text-[var(--color-text-muted)]">{trialBalance.currency}</span>
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
            {isAr ? 'إجمالي الدائن المرحّل' : 'Posted total credits'}
          </div>
          <div className="font-display text-lg font-semibold text-[var(--color-text-primary)] mt-1 tabular-nums financial-isolate">
            {fmt(trialBalance.totalCredits, trialBalance.currencyDecimals)} <span className="text-xs font-normal text-[var(--color-text-muted)]">{trialBalance.currency}</span>
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
            {isAr ? 'حالة التوازن' : 'Ledger balance check'}
          </div>
          <div className={`font-display text-lg font-semibold mt-1 flex items-center gap-1.5 ${trialBalance.isBalanced ? 'text-[var(--color-teal)]' : 'text-[var(--color-error)]'}`}>
            <Scale className="w-4 h-4" />
            <span>{trialBalance.isBalanced ? (isAr ? 'متوازن' : 'Balanced') : (isAr ? 'غير متوازن' : 'Out of Balance')}</span>
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
            {isAr ? 'قيود بانتظار الاعتماد' : 'Pending approval'}
          </div>
          <div className="font-display text-lg font-semibold text-[var(--color-text-primary)] mt-1 tabular-nums">
            {journals.filter((j) => j.status === 'PENDING_APPROVAL').length}{' '}
            <span className="text-xs font-normal text-[var(--color-text-muted)]">/ {journals.length} total</span>
          </div>
        </div>
      </div>

      {/* New Journal Entry Drawer Card */}
      {showNewJournal && (
        <form onSubmit={handleCreateJournal} className="p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {isAr ? 'إنشاء قيد يومية مزدوج' : 'Create Balanced Double-Entry Journal'}
            </h2>
            <button type="button" onClick={() => setShowNewJournal(false)} className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer">
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Reference</span>
              <input value={jeRef} onChange={(e) => setJeRef(e.target.value)} required className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]" />
            </label>
            <label className="space-y-1 lg:col-span-2">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Description</span>
              <input value={jeDesc} onChange={(e) => setJeDesc(e.target.value)} required className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Currency / Jurisdiction</span>
              <div className="flex gap-1.5">
                <select value={jeCurrency} onChange={(e) => setJeCurrency(e.target.value)} className="flex-1 h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]">
                  {['AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select value={jeJurisdiction} onChange={(e) => setJeJurisdiction(e.target.value as GCCJurisdiction)} className="flex-1 h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]">
                  {['AE', 'SA', 'QA', 'KW', 'BH', 'OM'].map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Accounting Period</span>
              <select value={jePeriodId || openPeriod?.id || ''} onChange={(e) => setJePeriodId(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]">
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} ({p.status})</option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            {jeLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                <select
                  value={line.accountCode}
                  onChange={(e) => {
                    const next = [...jeLines];
                    next[idx] = { ...line, accountCode: e.target.value };
                    setJeLines(next);
                  }}
                  className="col-span-4 h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]"
                >
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>{a.code} · {isAr ? a.nameAr : a.nameEn}</option>
                  ))}
                </select>
                <input
                  value={line.description}
                  placeholder="Line memo"
                  onChange={(e) => {
                    const next = [...jeLines];
                    next[idx] = { ...line, description: e.target.value };
                    setJeLines(next);
                  }}
                  className="col-span-4 h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)]"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={line.debit}
                  placeholder="Debit"
                  onChange={(e) => {
                    const next = [...jeLines];
                    next[idx] = { ...line, debit: e.target.value };
                    setJeLines(next);
                  }}
                  className="col-span-2 h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)] tabular-nums text-end"
                />
                <div className="col-span-2 flex items-center gap-1">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={line.credit}
                    placeholder="Credit"
                    onChange={(e) => {
                      const next = [...jeLines];
                      next[idx] = { ...line, credit: e.target.value };
                      setJeLines(next);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-primary)] tabular-nums text-end"
                  />
                  {jeLines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setJeLines(jeLines.filter((_, i) => i !== idx))}
                      aria-label="Remove line"
                      className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-error)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--color-border)] text-xs">
            <button
              type="button"
              onClick={() => setJeLines([...jeLines, { accountCode: '6100', description: '', debit: '0', credit: '0' }])}
              className="text-[var(--color-teal)] font-medium hover:underline cursor-pointer"
            >
              + Add Journal Line
            </button>

            <div className="flex items-center gap-4 tabular-nums">
              <span>Debits: <strong>{fmt(liveDebit, decimals)}</strong></span>
              <span>Credits: <strong>{fmt(liveCredit, decimals)}</strong></span>
              <span className={liveBalanced ? 'text-[var(--color-teal)] font-medium' : 'text-[var(--color-error)] font-medium'}>
                {liveBalanced ? 'Balanced' : `Variance: ${fmt(Math.abs(liveDebit - liveCredit), decimals)}`}
              </span>
              <button type="submit" className="h-9 px-4 rounded-lg bg-[var(--color-navy)] text-white font-medium hover:opacity-90 cursor-pointer">
                Save Draft
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Invoice-to-Journal Drafter */}
      {showInvoiceDraft && (
        <form onSubmit={handleDraftInvoice} className="p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Draft Balanced Journal from Extracted Invoice (VAT & WHT Split)
            </h2>
            <button type="button" onClick={() => setShowInvoiceDraft(false)} className="text-xs text-[var(--color-text-muted)] cursor-pointer">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Invoice #</span>
              <input value={invNum} onChange={(e) => setInvNum(e.target.value)} required className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Supplier Name</span>
              <input value={invSupplier} onChange={(e) => setInvSupplier(e.target.value)} required className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Jurisdiction</span>
              <select value={invJurisdiction} onChange={(e) => setInvJurisdiction(e.target.value as GCCJurisdiction)} className="w-full h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                {['UAE', 'SA', 'QA', 'KW', 'BH', 'OM'].map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Period</span>
              <select value={invPeriodId || openPeriod?.id || ''} onChange={(e) => setInvPeriodId(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                {periods.map((p) => <option key={p.id} value={p.id}>{p.code} ({p.status})</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Net Amount</span>
              <input type="number" step="any" min="0" value={invNet} onChange={(e) => setInvNet(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Input VAT</span>
              <input type="number" step="any" min="0" value={invVat} onChange={(e) => setInvVat(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">WHT Withheld</span>
              <input type="number" step="any" min="0" value={invWht} onChange={(e) => setInvWht(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-secondary)]">Currency</span>
              <select value={invCurrency} onChange={(e) => setInvCurrency(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                {['AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="h-9 px-4 rounded-lg bg-[var(--color-teal)] text-white text-xs font-medium hover:opacity-90 cursor-pointer">
              Generate Balanced Draft
            </button>
          </div>
        </form>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-6 border-b border-[var(--color-border)] text-xs font-medium overflow-x-auto">
        {(
          [
            { id: 'trial-balance', label: isAr ? 'ميزان المراجعة' : 'Trial Balance' },
            { id: 'journals', label: isAr ? 'القيود اليومية' : `Journal Entries (${journals.length})` },
            { id: 'coa', label: isAr ? 'دليل الحسابات' : `Chart of Accounts (${accounts.length})` },
            { id: 'periods', label: isAr ? 'الفترات المحاسبية' : `Periods (${periods.length})` },
            { id: 'audit', label: isAr ? 'سجل التدقيق' : `Audit Chain (${auditEvents.length})` },
          ] as Array<{ id: AccountingTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`pb-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'border-[var(--color-teal)] text-[var(--color-teal)]'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'trial-balance' && (
        <div className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--color-border)] flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
              {isAr ? 'ميزان المراجعة للقيود المرحّلة' : 'Trial Balance — Posted Ledger Activity'}
            </span>
            <select
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
            >
              {['AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
                <tr>
                  <th className="py-2.5 px-4 text-start font-medium">Code</th>
                  <th className="py-2.5 px-4 text-start font-medium">Account</th>
                  <th className="py-2.5 px-4 text-start font-medium">Type</th>
                  <th className="py-2.5 px-4 text-end font-medium">Total Debit</th>
                  <th className="py-2.5 px-4 text-end font-medium">Total Credit</th>
                  <th className="py-2.5 px-4 text-end font-medium">Closing Dr</th>
                  <th className="py-2.5 px-4 text-end font-medium">Closing Cr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]/60">
                {trialBalance.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--color-text-muted)]">
                      No posted journal entries in {currencyFilter}. Approve and post a journal entry to populate the trial balance.
                    </td>
                  </tr>
                ) : (
                  trialBalance.rows.map((row) => (
                    <tr key={row.accountCode} className="hover:bg-[var(--color-surface-elevated)]/40">
                      <td className="py-2.5 px-4 font-mono font-medium text-[var(--color-text-primary)]">{row.accountCode}</td>
                      <td className="py-2.5 px-4 text-[var(--color-text-primary)]">{isAr ? row.accountNameAr : row.accountNameEn}</td>
                      <td className="py-2.5 px-4 text-[var(--color-text-secondary)]">{row.accountType}</td>
                      <td className="py-2.5 px-4 text-end tabular-nums">{fmt(row.totalDebits, trialBalance.currencyDecimals)}</td>
                      <td className="py-2.5 px-4 text-end tabular-nums">{fmt(row.totalCredits, trialBalance.currencyDecimals)}</td>
                      <td className="py-2.5 px-4 text-end tabular-nums font-medium">{row.closingDebit > 0 ? fmt(row.closingDebit, trialBalance.currencyDecimals) : '—'}</td>
                      <td className="py-2.5 px-4 text-end tabular-nums font-medium">{row.closingCredit > 0 ? fmt(row.closingCredit, trialBalance.currencyDecimals) : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {trialBalance.rows.length > 0 && (
                <tfoot className="bg-[var(--color-surface-elevated)]/80 border-t border-[var(--color-border)] font-semibold">
                  <tr>
                    <td colSpan={3} className="py-3 px-4">Total ({trialBalance.currency})</td>
                    <td className="py-3 px-4 text-end tabular-nums">{fmt(trialBalance.totalDebits, trialBalance.currencyDecimals)}</td>
                    <td className="py-3 px-4 text-end tabular-nums">{fmt(trialBalance.totalCredits, trialBalance.currencyDecimals)}</td>
                    <td className="py-3 px-4 text-end tabular-nums">{fmt(trialBalance.totalClosingDebits, trialBalance.currencyDecimals)}</td>
                    <td className="py-3 px-4 text-end tabular-nums">{fmt(trialBalance.totalClosingCredits, trialBalance.currencyDecimals)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {activeTab === 'journals' && (
        <div className="space-y-3">
          {journals.map((je) => (
            <div key={je.id} className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[var(--color-text-primary)]">{je.entryNumber}</span>
                    <span className="text-[var(--color-text-muted)]">·</span>
                    <span className="text-[var(--color-text-secondary)]">{je.entryDate}</span>
                    <span className="text-[var(--color-text-muted)]">·</span>
                    <span className="font-mono text-[var(--color-text-secondary)]">{je.jurisdiction}</span>
                    <span className="text-[var(--color-text-muted)]">·</span>
                    <span className={`font-semibold ${statusTextColor(je.status)}`}>{je.status}</span>
                  </div>
                  <div className="text-sm font-medium text-[var(--color-text-primary)] mt-0.5">{je.description}</div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                    Ref: {je.reference} · Created by {je.createdByName || je.createdBy}
                    {je.approvedByName ? ` · Approved by ${je.approvedByName}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-end tabular-nums">
                    <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {fmt(je.totalDebit, je.currencyDecimals)} {je.currency}
                    </div>
                    <div className="text-[11px] text-[var(--color-teal)]">Balanced ✓</div>
                  </div>

                  {je.status === 'DRAFT' && (
                    <button
                      type="button"
                      onClick={() => runAction(() => engine.submitJournal(tenantId, je.id, activeActor), `Submitted ${je.entryNumber} for approval.`)}
                      className="h-8 px-3 rounded-lg border border-[var(--color-border)] text-xs font-medium hover:bg-[var(--color-surface-elevated)] flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Submit
                    </button>
                  )}
                  {je.status === 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      onClick={() => runAction(() => engine.approveJournal(tenantId, je.id, activeActor), `Approved ${je.entryNumber}.`)}
                      className="h-8 px-3 rounded-lg bg-[var(--color-teal)] text-white text-xs font-medium hover:opacity-90 flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {je.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => runAction(() => engine.postJournal(tenantId, je.id, activeActor), `Posted ${je.entryNumber} to General Ledger.`)}
                      className="h-8 px-3 rounded-lg bg-[var(--color-navy)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      Post to GL
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto border-t border-[var(--color-border)]/60 pt-2">
                <table className="w-full text-[11px]">
                  <tbody>
                    {je.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="py-1 font-mono text-[var(--color-text-secondary)] w-16">{line.accountCode}</td>
                        <td className="py-1 text-[var(--color-text-primary)]">{line.accountName} — {line.description}</td>
                        <td className="py-1 text-end tabular-nums w-28">{line.debit > 0 ? fmt(line.debit, je.currencyDecimals) : ''}</td>
                        <td className="py-1 text-end tabular-nums w-28">{line.credit > 0 ? fmt(line.credit, je.currencyDecimals) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'coa' && (
        <div className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--color-border)] flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">GCC Chart of Accounts</span>
            <button
              type="button"
              onClick={() => setShowNewAccount(!showNewAccount)}
              className="h-8 px-3 rounded-lg bg-[var(--color-navy)] text-white text-xs font-medium cursor-pointer"
            >
              + Add Account
            </button>
          </div>
          {showNewAccount && (
            <form onSubmit={handleCreateAccount} className="p-4 border-b border-[var(--color-border)] flex flex-wrap items-end gap-3 text-xs bg-[var(--color-surface-elevated)]/40">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Code</span>
                <input value={accCode} onChange={(e) => setAccCode(e.target.value)} required placeholder="6400" className="h-9 w-28 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
              </label>
              <label className="space-y-1 flex-1 min-w-[200px]">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Account Name</span>
                <input value={accNameEn} onChange={(e) => setAccNameEn(e.target.value)} required placeholder="Audit & Legal Fees" className="h-9 w-full px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Type</span>
                <select value={accType} onChange={(e) => setAccType(e.target.value as AccountType)} className="h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                  {(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as AccountType[]).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <button type="submit" className="h-9 px-4 rounded-lg bg-[var(--color-teal)] text-white font-medium cursor-pointer">Save</button>
            </form>
          )}
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
              <tr>
                <th className="py-2.5 px-4 text-start font-medium">Code</th>
                <th className="py-2.5 px-4 text-start font-medium">Name (EN)</th>
                <th className="py-2.5 px-4 text-start font-medium">Name (AR)</th>
                <th className="py-2.5 px-4 text-start font-medium">Type</th>
                <th className="py-2.5 px-4 text-start font-medium">Normal Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/60">
              {accounts.map((a) => (
                <tr key={a.id} className="hover:bg-[var(--color-surface-elevated)]/40">
                  <td className="py-2.5 px-4 font-mono font-medium">{a.code}</td>
                  <td className="py-2.5 px-4">{a.nameEn}</td>
                  <td className="py-2.5 px-4 text-[var(--color-text-secondary)]">{a.nameAr}</td>
                  <td className="py-2.5 px-4 text-[var(--color-text-secondary)]">{a.type}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[var(--color-text-muted)]">{a.normalBalance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'periods' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {periods.map((p) => (
            <div key={p.id} className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-[var(--color-text-primary)]">{p.name}</div>
                <div className="text-xs text-[var(--color-text-muted)] font-mono mt-0.5">{p.code} · {p.startDate} to {p.endDate}</div>
              </div>
              {p.status === 'OPEN' ? (
                <button
                  type="button"
                  onClick={() => runAction(() => engine.closePeriod(tenantId, p.id, activeActor), `Closed accounting period ${p.code}. Posting is now locked.`)}
                  className="h-8 px-3 rounded-lg border border-[var(--color-border)] text-xs font-medium hover:bg-[var(--color-surface-elevated)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[var(--color-warning)]" /> Close Period
                </button>
              ) : (
                <span className="text-xs font-medium text-[var(--color-text-muted)] flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> Locked ({p.closedBy || 'Closed'})
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
              <tr>
                <th className="py-2.5 px-4 text-start font-medium">Timestamp</th>
                <th className="py-2.5 px-4 text-start font-medium">Action</th>
                <th className="py-2.5 px-4 text-start font-medium">Actor</th>
                <th className="py-2.5 px-4 text-start font-medium">Details</th>
                <th className="py-2.5 px-4 text-start font-medium">Chain Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/60">
              {auditEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2 px-4 font-mono text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">{ev.timestamp.slice(0, 19).replace('T', ' ')}</td>
                  <td className="py-2 px-4 font-mono text-[11px] font-medium text-[var(--color-navy)] dark:text-[var(--color-gold)]">{ev.action}</td>
                  <td className="py-2 px-4">{ev.actorName || ev.actorId}</td>
                  <td className="py-2 px-4 text-[var(--color-text-secondary)]">{ev.details}</td>
                  <td className="py-2 px-4 font-mono text-[10px] text-[var(--color-text-muted)]">{ev.entryHash.slice(0, 12)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
