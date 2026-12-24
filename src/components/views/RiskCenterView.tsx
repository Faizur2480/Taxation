import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, CheckCircle2, RefreshCw, AlertCircle } from 'lucide-react';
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
  resolutionNote?: string | null;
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
  const { isAuthenticated, authUser, selectedEntity, apiFetch, canPerform } = useWorkspace();
  const accounting = useMemo(() => AccountingEngine.getInstance(), []);
  const isReadOnlyRole = authUser?.role === 'AUDITOR' || authUser?.role === 'CLIENT_USER';
  const canResolve = !isReadOnlyRole && (!isAuthenticated || canPerform('risk.resolve'));

  const [risks, setRisks] = useState<RiskRow[]>(isAuthenticated ? [] : BASELINE_RISKS);
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [lastScan, setLastScan] = useState<string>('Initialized');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const loadLiveRisks = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedEntity?.id) qs.set('legalEntityId', selectedEntity.id);
      if (severityFilter !== 'ALL') qs.set('severity', severityFilter);
      const res = await apiFetch(`/api/v1/e2e/risks${qs.toString() ? `?${qs.toString()}` : ''}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error?.message || body?.message || `HTTP ${res.status}`);
      }
      const rows = Array.isArray(body?.data) ? body.data : [];
      setRisks(
        rows.map((r: any) => ({
          id: r.id,
          category: r.category,
          title: r.title,
          jurisdiction: r.jurisdiction || 'AE',
          severity: r.severity,
          exposure: `${r.penaltyExposure} ${r.currency}`,
          evidenceGap: r.description || r.transactionReference || 'Evidence linked in vault',
          status: r.status,
          resolutionNote: r.resolutionNote || null,
        }))
      );
      setLastScan(new Date().toLocaleTimeString());
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Unable to load risk register.' });
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, selectedEntity?.id, severityFilter, apiFetch]);

  useEffect(() => {
    if (isAuthenticated) {
      loadLiveRisks();
    } else {
      setRisks(BASELINE_RISKS);
    }
  }, [isAuthenticated, loadLiveRisks]);

  const runLiveScan = () => {
    if (isAuthenticated) {
      loadLiveRisks();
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

  const handleResolveLive = async (id: string) => {
    if (!resolutionNote.trim()) {
      setFeedback({ type: 'err', text: isAr ? 'ملاحظة المعالجة مطلوبة.' : 'Resolution note is required for audit trail.' });
      return;
    }
    try {
      const res = await apiFetch(`/api/v1/e2e/risks/${encodeURIComponent(id)}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolutionNote: resolutionNote.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message || body?.message || `HTTP ${res.status}`);
      setResolvingId(null);
      setResolutionNote('');
      setFeedback({ type: 'ok', text: `Risk ${id} marked RESOLVED in SQLite.` });
      loadLiveRisks();
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Failed to resolve risk.' });
    }
  };

  const transition = (id: string, status: RiskRow['status']) => {
    if (isAuthenticated) {
      if (status === 'RESOLVED') {
        setResolvingId(resolvingId === id ? null : id);
        setResolutionNote('');
      }
      return;
    }
    setRisks((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const filtered = risks.filter((r) => severityFilter === 'ALL' || r.severity === severityFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isAr ? 'مركز المخاطر والرقابة المالية' : 'Risk & Control Register'}</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isAuthenticated ? 'LIVE SQLITE' : 'PREVIEW'} · Last sync: {lastScan} · Statutory tax rule checks and ledger control exceptions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <button
            type="button"
            onClick={runLiveScan}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg bg-[var(--color-navy)] text-white text-xs font-medium hover:opacity-90 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> {isAuthenticated ? 'Refresh Register' : 'Run Control Scan'}
          </button>
        </div>
      </div>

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

      <div className="rounded-[var(--radius-large)] bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
              <tr>
                <th className="py-2.5 px-4 text-start font-medium">ID / Jurisdiction</th>
                <th className="py-2.5 px-4 text-start font-medium">Finding &amp; Evidence Gap</th>
                <th className="py-2.5 px-4 text-start font-medium">Severity</th>
                <th className="py-2.5 px-4 text-end font-medium">Exposure</th>
                <th className="py-2.5 px-4 text-start font-medium">Status</th>
                <th className="py-2.5 px-4 text-end font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-xs text-[var(--color-text-muted)]">
                    {loading
                      ? isAr ? 'جاري التحميل...' : 'Loading persisted risk findings...'
                      : isAuthenticated
                        ? isAr ? 'لا توجد مخاطر مفتوحة مسجلة لهذا الكيان.' : 'No persisted tax risk flags found for this entity yet.'
                        : isAr ? 'لا توجد نتائج مطابقة.' : 'No findings match the selected severity.'}
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <React.Fragment key={r.id}>
                    <tr className="hover:bg-[var(--color-surface-elevated)]/40">
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <div className="font-medium text-[var(--color-text-primary)]">{r.id}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">{r.jurisdiction} · {r.category}</div>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-[var(--color-text-primary)]">{r.title}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">{r.evidenceGap}</div>
                        {r.resolutionNote && (
                          <div className="text-[11px] text-[var(--color-teal)] mt-0.5">Resolution: {r.resolutionNote}</div>
                        )}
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
                          canResolve ? (
                            <div className="inline-flex items-center gap-2">
                              {!isAuthenticated && r.status === 'OPEN' && (
                                <button type="button" onClick={() => transition(r.id, 'UNDER_REVIEW')} className="text-[var(--color-navy)] dark:text-[var(--color-gold)] font-medium hover:underline cursor-pointer">
                                  Review
                                </button>
                              )}
                              <button type="button" onClick={() => transition(r.id, 'RESOLVED')} className="text-[var(--color-teal)] font-medium hover:underline cursor-pointer">
                                Resolve
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[var(--color-text-muted)]">Read-Only</span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--color-teal)]"><CheckCircle2 className="w-3.5 h-3.5" /> Closed</span>
                        )}
                      </td>
                    </tr>
                    {isAuthenticated && resolvingId === r.id && (
                      <tr className="bg-[var(--color-surface-elevated)]/40">
                        <td colSpan={6} className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={resolutionNote}
                              onChange={(e) => setResolutionNote(e.target.value)}
                              placeholder="Enter mandatory resolution note for audit log..."
                              className="flex-1 min-w-[240px] h-8 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleResolveLive(r.id)}
                              className="h-8 px-3 rounded-lg bg-[var(--color-teal)] text-white text-xs font-medium cursor-pointer"
                            >
                              Confirm Resolve
                            </button>
                            <button
                              type="button"
                              onClick={() => setResolvingId(null)}
                              className="h-8 px-2.5 rounded-lg border border-[var(--color-border)] text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
