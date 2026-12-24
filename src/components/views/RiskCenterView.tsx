import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, CheckCircle2, RefreshCw } from 'lucide-react';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

interface RiskCenterViewProps {
  currentLang: Language;
  tenantId: string;
}

interface RiskRow {
  id: string;
  category: string;
  title: string;
  jurisdiction: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  exposure: string;
  evidenceGap: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';
  live?: boolean;
}

const BASELINE_RISKS: RiskRow[] = [
  {
    id: 'RSK-SA-001',
    category: 'WHT / Transfer Pricing',
    title: 'Cross-border management fee lacks updated benchmarking local file',
    jurisdiction: 'SA',
    severity: 'CRITICAL',
    exposure: '200,000 SAR',
    evidenceGap: 'ZATCA WHT Monthly Slip & Local File',
    status: 'OPEN',
  },
  {
    id: 'RSK-QA-002',
    category: 'PE Threshold',
    title: 'Foreign engineering contract exceeds QAR 250,000 Service PE indicator',
    jurisdiction: 'QA',
    severity: 'HIGH',
    exposure: '15,000 QAR',
    evidenceGap: 'On-the-ground personnel day-count log & Vendor TRC',
    status: 'UNDER_REVIEW',
  },
  {
    id: 'RSK-AE-003',
    category: 'Reverse Charge VAT',
    title: 'Imported cloud services require RCM self-accounting voucher verification',
    jurisdiction: 'AE',
    severity: 'MEDIUM',
    exposure: '10,000 AED',
    evidenceGap: 'FTA RCM Voucher',
    status: 'OPEN',
  },
  {
    id: 'RSK-KW-004',
    category: 'Contract Retention',
    title: 'Mandatory 5% contract payment retention pending MoF Tax Clearance Certificate',
    jurisdiction: 'KW',
    severity: 'HIGH',
    exposure: '10,000 KWD',
    evidenceGap: 'MoF TCC Certificate',
    status: 'OPEN',
  },
];

export const RiskCenterView: React.FC<RiskCenterViewProps> = ({ currentLang, tenantId }) => {
  const isAr = currentLang === 'ar';
  const { apiFetch, isAuthenticated, canPerform } = useWorkspace();
  const accounting = useMemo(() => AccountingEngine.getInstance(), []);
  const [risks, setRisks] = useState<RiskRow[]>(BASELINE_RISKS);
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [lastScan, setLastScan] = useState<string>('Initialized');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState<string>('');

  const loadLiveRisks = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/v1/e2e/risks');
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.error?.message || (isAr ? 'تعذر تحميل سجل المخاطر.' : 'Unable to load the risk register.'));
        setRisks([]);
        return;
      }
      const rows = (body.data || []) as any[];
      setRisks(
        rows.map((r) => ({
          id: r.id,
          category: r.category || r.risk_category || 'Tax Risk',
          title: r.title || 'Unspecified risk',
          jurisdiction: r.jurisdiction || r.jurisdiction_code || '—',
          severity: (r.severity || 'MEDIUM') as RiskRow['severity'],
          exposure: r.exposure || '—',
          evidenceGap: r.description || r.evidence_gap || 'Supporting evidence',
          status: r.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN',
          live: true,
        }))
      );
      setLastScan(new Date().toLocaleTimeString());
    } catch {
      setError(isAr ? 'خطأ في الاتصال بالخادم.' : 'Network error loading risks.');
      setRisks([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isAr, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      void loadLiveRisks();
    } else {
      setRisks(BASELINE_RISKS);
    }
  }, [isAuthenticated, loadLiveRisks]);

  const runLiveScan = () => {
    if (isAuthenticated) {
      void loadLiveRisks();
      return;
    }
    const pendingJournals = accounting.listJournals(tenantId).filter((j) => j.status === 'PENDING_APPROVAL');
    const dynamicFindings: RiskRow[] = pendingJournals.map((j) => ({
      id: `RSK-GL-${j.entryNumber}`,
      category: 'Accounting Control',
      title: `Unposted pending journal ${j.entryNumber}: ${j.description}`,
      jurisdiction: j.jurisdiction,
      severity: 'MEDIUM',
      exposure: `${j.totalDebit.toLocaleString()} ${j.currency}`,
      evidenceGap: 'Independent Partner Approval (SoD)',
      status: 'OPEN',
    }));

    setRisks([
      ...dynamicFindings,
      ...BASELINE_RISKS.filter((b) => !dynamicFindings.some((d) => d.id === b.id)),
    ]);
    setLastScan(new Date().toLocaleTimeString());
  };

  const transition = async (risk: RiskRow, status: RiskRow['status']) => {
    if (risk.live) {
      if (status !== 'RESOLVED') return;
      const note = resolutionNote.trim();
      if (!note) {
        setFeedback(isAr ? 'ملاحظة المعالجة مطلوبة قبل إغلاق الخطر.' : 'A resolution note is required before closing the risk.');
        return;
      }
      const res = await apiFetch(`/api/v1/e2e/risks/${risk.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolutionNote: note }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setFeedback(body?.error?.message || (isAr ? 'تعذر إغلاق الخطر.' : 'Unable to resolve the risk.'));
        return;
      }
      setFeedback(`${risk.id} resolved (persisted).`);
      setResolvingId(null);
      setResolutionNote('');
      await loadLiveRisks();
      return;
    }
    setRisks((prev) => prev.map((r) => (r.id === risk.id ? { ...r, status } : r)));
    setFeedback(`${risk.id} marked ${status} by ${isAr ? 'المعاينة' : 'preview'}.`);
  };

  const filtered = risks.filter((r) => severityFilter === 'ALL' || r.severity === severityFilter);
  const canResolve = isAuthenticated ? canPerform('risk.resolve') : true;

  const severityColor = (s: RiskRow['severity']) => {
    if (s === 'CRITICAL' || s === 'HIGH') return 'text-[var(--color-error)]';
    if (s === 'MEDIUM') return 'text-[var(--color-warning)]';
    return 'text-[var(--color-success)]';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isAr ? 'مركز المخاطر والرقابة المالية' : 'Risk & Control Register'}</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isAuthenticated
              ? `${loading ? (isAr ? 'جارٍ التحميل…' : 'Loading…') : `${filtered.length} visible findings`} · Last scan: ${lastScan} · Tenant/entity-scoped persisted controls.`
              : `Last scan: ${lastScan} · Statutory tax rule checks and ledger control exceptions.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label={isAr ? 'تصفية حسب الخطورة' : 'Filter by severity'}
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
          >
            <option value="ALL">{isAr ? 'كل الخطورات' : 'All Severities'}</option>
            <option value="CRITICAL">{isAr ? 'حرجة' : 'Critical'}</option>
            <option value="HIGH">{isAr ? 'عالية' : 'High'}</option>
            <option value="MEDIUM">{isAr ? 'متوسطة' : 'Medium'}</option>
          </select>
          <button
            type="button"
            onClick={runLiveScan}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-medium hover:opacity-90 disabled:opacity-60 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> {isAuthenticated ? (isAr ? 'تحديث السجل' : 'Refresh Register') : (isAr ? 'تشغيل فحص الرقابة' : 'Run Control Scan')}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg border border-[var(--color-success)]/40 bg-[var(--color-surface)] text-xs text-[var(--color-success)] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">{isAr ? 'إغلاق' : 'Dismiss'}</button>
        </div>
      )}
      {error && (
        <div className="px-4 py-2.5 rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-surface)] text-xs text-[var(--color-error)]">
          {error}
        </div>
      )}

      <div className="rounded-[var(--radius-large)] bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
              <tr>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'المعرّف / الولاية' : 'ID / Jurisdiction'}</th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'النتيجة والفجوة' : 'Finding & Evidence Gap'}</th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'الخطورة' : 'Severity'}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? 'التعرض' : 'Exposure'}</th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? 'الإجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/60">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--color-surface-elevated)]/40">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    <div className="font-medium text-[var(--color-text-primary)]">{r.id}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{r.jurisdiction} · {r.category}</div>
                  </td>
                  <td className="py-3 px-4 max-w-md">
                    <div className="font-medium text-[var(--color-text-primary)]">{r.title}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">{isAr ? 'مطلوب:' : 'Missing:'} {r.evidenceGap}</div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      size="compact"
                      status={r.severity === 'CRITICAL' || r.severity === 'HIGH' ? 'overdue' : r.severity === 'MEDIUM' ? 'pending' : 'active'}
                      label={r.severity}
                    />
                  </td>
                  <td className="py-3 px-4 text-end tabular-nums financial-isolate font-medium whitespace-nowrap">{r.exposure}</td>
                  <td className="py-3 px-4 font-medium text-[var(--color-text-secondary)]">{r.status}</td>
                  <td className="py-3 px-4 text-end whitespace-nowrap">
                    {r.status !== 'RESOLVED' ? (
                      <div className="inline-flex items-center gap-2">
                        {!r.live && r.status === 'OPEN' && (
                          <button type="button" onClick={() => transition(r, 'UNDER_REVIEW')} className="text-[var(--color-text-primary)] dark:text-[var(--brand-gold-text)] font-medium hover:underline cursor-pointer">
                            {isAr ? 'مراجعة' : 'Review'}
                          </button>
                        )}
                        {canResolve && (resolvingId === r.id ? (
                          <span className="inline-flex items-center gap-1.5">
                            <input
                              aria-label={isAr ? 'ملاحظة المعالجة' : 'Resolution note'}
                              value={resolutionNote}
                              onChange={(e) => setResolutionNote(e.target.value)}
                              placeholder={isAr ? 'ملاحظة مطلوبة' : 'Required note'}
                              className="h-7 w-44 px-2 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[11px]"
                            />
                            <button type="button" onClick={() => transition(r, 'RESOLVED')} className="text-[var(--color-success)] font-medium hover:underline cursor-pointer">
                              {isAr ? 'تأكيد' : 'Confirm'}
                            </button>
                            <button type="button" onClick={() => { setResolvingId(null); setResolutionNote(''); }} className="text-[var(--color-text-muted)] hover:underline cursor-pointer">
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          </span>
                        ) : (
                          <button type="button" onClick={() => { setResolvingId(r.id); setResolutionNote(''); setFeedback(null); }} className="text-[var(--color-success)] font-medium hover:underline cursor-pointer">
                            {isAr ? 'معالجة' : 'Resolve'}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--color-success)]"><CheckCircle2 className="w-3.5 h-3.5" /> {isAr ? 'مغلق' : 'Closed'}</span>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-[var(--color-text-muted)]">
                    {isAr ? 'لا توجد مخاطر مطابقة للفلاتر الحالية.' : 'No risks match the current filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
