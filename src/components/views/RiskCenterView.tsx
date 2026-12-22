import React, { useMemo, useState } from 'react';
import { ShieldAlert, CheckCircle2, RefreshCw } from 'lucide-react';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { Language } from '../../i18n/translations';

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
  const accounting = useMemo(() => AccountingEngine.getInstance(), []);
  const [risks, setRisks] = useState<RiskRow[]>(BASELINE_RISKS);
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [lastScan, setLastScan] = useState<string>('Initialized');

  const runLiveScan = () => {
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

  const transition = (id: string, status: RiskRow['status']) => {
    setRisks((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const filtered = risks.filter((r) => severityFilter === 'ALL' || r.severity === severityFilter);

  const severityColor = (s: RiskRow['severity']) => {
    if (s === 'CRITICAL' || s === 'HIGH') return 'text-[var(--color-error)]';
    if (s === 'MEDIUM') return 'text-[var(--color-warning)]';
    return 'text-[var(--color-teal)]';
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
            Last scan: {lastScan} · Statutory tax rule checks and ledger control exceptions.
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
          </select>
          <button
            type="button"
            onClick={runLiveScan}
            className="h-9 px-3.5 rounded-lg bg-[var(--color-navy)] text-white text-xs font-medium hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Run Control Scan
          </button>
        </div>
      </div>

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
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--color-surface-elevated)]/40">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    <div className="font-medium text-[var(--color-text-primary)]">{r.id}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{r.jurisdiction} · {r.category}</div>
                  </td>
                  <td className="py-3 px-4 max-w-md">
                    <div className="font-medium text-[var(--color-text-primary)]">{r.title}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Missing: {r.evidenceGap}</div>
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
                        {r.status === 'OPEN' && (
                          <button type="button" onClick={() => transition(r.id, 'UNDER_REVIEW')} className="text-[var(--color-navy)] dark:text-[var(--color-gold)] font-medium hover:underline cursor-pointer">
                            Review
                          </button>
                        )}
                        <button type="button" onClick={() => transition(r.id, 'RESOLVED')} className="text-[var(--color-teal)] font-medium hover:underline cursor-pointer">
                          Resolve
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--color-teal)]"><CheckCircle2 className="w-3.5 h-3.5" /> Closed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
