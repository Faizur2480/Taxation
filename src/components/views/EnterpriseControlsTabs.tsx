import React, { useState, useCallback, useEffect } from 'react';
import {
  Scale,
  CalendarClock,
  BookOpenCheck,
  SearchCheck,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Undo2,
  FileCheck2,
  Trash2,
  Plus,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';

export type EnterpriseTab =
  | 'tax-rules'
  | 'compliance'
  | 'journals'
  | 'rag'
  | 'vault';

interface EnterpriseControlsPanelProps {
  activeTab: EnterpriseTab;
  apiCall: (path: string, options?: RequestInit) => Promise<any>;
  user: { id: string; role: string; permissions: string[] };
  entities: any[];
  selectedEntityId: string;
  documents: any[];
  refreshWorkspace: () => Promise<void>;
  setErrorMsg: (m: string | null) => void;
  setNoticeMsg: (m: string | null) => void;
  isRTL?: boolean;
}

const GCC_CODES = ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'] as const;

export const EnterpriseControlsPanel: React.FC<EnterpriseControlsPanelProps> = ({
  activeTab,
  apiCall,
  user,
  entities,
  selectedEntityId,
  documents,
  refreshWorkspace,
  setErrorMsg,
  setNoticeMsg,
}) => {
  const [busy, setBusy] = useState<string | null>(null);

  // Tax rules state
  const [rules, setRules] = useState<any[]>([]);
  const [matrix, setMatrix] = useState<any[]>([]);
  const [ruleJurFilter, setRuleJurFilter] = useState<string>('');
  const [newRuleId, setNewRuleId] = useState('');
  const [newRuleJur, setNewRuleJur] = useState('AE');
  const [newRuleType, setNewRuleType] = useState('VAT');
  const [newRuleRate, setNewRuleRate] = useState('5');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleSource, setNewRuleSource] = useState('');
  const [newRuleCitation, setNewRuleCitation] = useState('');
  const [newRuleEffective, setNewRuleEffective] = useState('2026-01-01');

  // Compliance state
  const [obligations, setObligations] = useState<any[]>([]);
  const [oblName, setOblName] = useState('');
  const [oblTaxType, setOblTaxType] = useState('VAT');
  const [oblPeriod, setOblPeriod] = useState('2026-Q4');
  const [oblDue, setOblDue] = useState('2027-01-28');
  const [filingRef, setFilingRef] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentAmt, setPaymentAmt] = useState('0.00');

  // Journals & reconciliation state
  const [journals, setJournals] = useState<any[]>([]);
  const [recon, setRecon] = useState<any>(null);
  const [reversalReason, setReversalReason] = useState('Correction requested after reconciliation review');
  const [lockPeriodId, setLockPeriodId] = useState('');

  // RAG state
  const [ragQuery, setRagQuery] = useState('UAE VAT reverse charge imported services');
  const [ragJur, setRagJur] = useState('AE');
  const [ragDate, setRagDate] = useState(new Date().toISOString().slice(0, 10));
  const [ragResponse, setRagResponse] = useState<any>(null);
  const [ragSources, setRagSources] = useState<any[]>([]);
  const [newRagTitle, setNewRagTitle] = useState('');
  const [newRagContent, setNewRagContent] = useState('');

  // Document vault state
  const [integrityMap, setIntegrityMap] = useState<Record<string, any>>({});
  const [versionMap, setVersionMap] = useState<Record<string, any>>({});
  const [holdReason, setHoldReason] = useState('Regulatory audit retention hold');
  const [securityCapabilities, setSecurityCapabilities] = useState<Record<string, any> | null>(null);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await fn();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Operation failed');
    } finally {
      setBusy(null);
    }
  };

  const loadRules = useCallback(async () => {
    const qs = ruleJurFilter ? `?jurisdiction=${encodeURIComponent(ruleJurFilter)}` : '';
    const data = await apiCall(`/tax-rules${qs}`);
    setRules(data.rules || []);
    setMatrix(data.jurisdictionMatrix || []);
  }, [apiCall, ruleJurFilter]);

  const loadObligations = useCallback(async () => {
    const data = await apiCall('/compliance/obligations');
    setObligations(Array.isArray(data) ? data : []);
  }, [apiCall]);

  const loadJournalsAndRecon = useCallback(async () => {
    const jData = await apiCall('/journals');
    setJournals(Array.isArray(jData) ? jData : []);
    if (selectedEntityId && user.permissions.includes('report.read')) {
      try {
        const rData = await apiCall(`/entities/${selectedEntityId}/reconciliation`);
        setRecon(rData);
      } catch {
        setRecon(null);
      }
    }
  }, [apiCall, selectedEntityId, user.permissions]);

  const loadRagSources = useCallback(async () => {
    const s = await apiCall('/rag/sources');
    setRagSources(Array.isArray(s) ? s : []);
  }, [apiCall]);

  const loadSecurityCapabilities = useCallback(async () => {
    try {
      const data = await apiCall('/security/capabilities');
      setSecurityCapabilities(data.capabilities || data);
    } catch {
      // Security capability endpoint unavailable — leave null so UI shows unverified
    }
  }, [apiCall]);

  useEffect(() => {
    const onLoadErr = (label: string) => (e: any) => {
      setErrorMsg(e?.message || `Failed to load ${label}.`);
    };
    if (activeTab === 'tax-rules') loadRules().catch(onLoadErr('tax rules'));
    if (activeTab === 'compliance') loadObligations().catch(onLoadErr('compliance obligations'));
    if (activeTab === 'journals') loadJournalsAndRecon().catch(onLoadErr('journals and reconciliation'));
    if (activeTab === 'rag') loadRagSources().catch(onLoadErr('RAG sources'));
    if (activeTab === 'vault') void loadSecurityCapabilities();
  }, [activeTab, loadRules, loadObligations, loadJournalsAndRecon, loadRagSources, loadSecurityCapabilities]);

  if (activeTab === 'tax-rules') {
    return (
      <div className="space-y-4">
        <Card title="6-GCC Tax Rule Certification Matrix">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {matrix.map((m) => (
              <div
                key={m.jurisdiction}
                className="border border-[var(--color-border)] rounded-[var(--radius-standard)] p-2.5 bg-[var(--color-surface-elevated)]/40 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-semibold text-[var(--color-text-primary)]">{m.jurisdiction}</span>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)]">{m.totalRules} rules</span>
                </div>
                <StatusBadge
                  size="compact"
                  status={m.launchStatus === 'CERTIFIED_LAUNCH' ? 'active' : 'pending'}
                  label={m.launchStatus === 'CERTIFIED_LAUNCH' ? 'Certified' : 'SME Pending'}
                />
                <div className="text-[10px] text-[var(--color-text-muted)]">
                  Cert: {m.certifiedLaunchCount} · Review: {m.pendingSmeReviewCount}
                </div>
              </div>
            ))}
            {matrix.length === 0 && (
              <div className="col-span-full text-xs text-[var(--color-text-muted)]">Loading rule matrix…</div>
            )}
          </div>
        </Card>

        {user.permissions.includes('admin.tax_rules.manage') && (
          <Card title="Draft New Tax Rule (Governance Required)">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
              <input value={newRuleId} onChange={(e) => setNewRuleId(e.target.value)} placeholder="Rule ID (e.g. AE-VAT-STD-V2)" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <select value={newRuleJur} onChange={(e) => setNewRuleJur(e.target.value)} className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
                {GCC_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={newRuleType} onChange={(e) => setNewRuleType(e.target.value)} className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
                {['VAT', 'CIT', 'WHT', 'TRANSFER_PRICING', 'EXEMPTION', 'FILING_DEADLINE'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <input value={newRuleRate} onChange={(e) => setNewRuleRate(e.target.value)} type="number" step="0.01" placeholder="Rate %" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <input value={newRuleTitle} onChange={(e) => setNewRuleTitle(e.target.value)} placeholder="Rule title" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] md:col-span-2" />
              <input value={newRuleSource} onChange={(e) => setNewRuleSource(e.target.value)} placeholder="Official source authority" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <input value={newRuleEffective} onChange={(e) => setNewRuleEffective(e.target.value)} type="date" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <input value={newRuleCitation} onChange={(e) => setNewRuleCitation(e.target.value)} placeholder="Statutory citation" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] md:col-span-3" />
              <Button
                variant="primary"
                size="compact"
                disabled={busy === 'create-rule' || !newRuleId || !newRuleTitle || !newRuleSource || !newRuleCitation}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => run('create-rule', async () => {
                  await apiCall('/tax-rules', {
                    method: 'POST',
                    body: JSON.stringify({
                      ruleId: newRuleId,
                      jurisdiction: newRuleJur,
                      taxType: newRuleType,
                      rate: Number(newRuleRate),
                      title: newRuleTitle,
                      officialSource: newRuleSource,
                      statutoryCitation: newRuleCitation,
                      effectiveFrom: newRuleEffective,
                    }),
                  });
                  setNewRuleId('');
                  setNewRuleTitle('');
                  setNewRuleSource('');
                  setNewRuleCitation('');
                  await loadRules();
                  setNoticeMsg('Tax rule draft created. Submit for independent review before publishing.');
                })}
              >
                Create Draft
              </Button>
            </div>
          </Card>
        )}

        <Card
          title={`Versioned Tax Rules (${rules.length})`}
          padding="none"
          headerAction={
            <select value={ruleJurFilter} onChange={(e) => setRuleJurFilter(e.target.value)} className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
              <option value="">All GCC</option>
              {GCC_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-medium text-[var(--color-text-secondary)]">
                  <th className="py-2 px-4 text-start">Rule</th>
                  <th className="py-2 px-4 text-start">Jur / Type</th>
                  <th className="py-2 px-4 text-end">Rate</th>
                  <th className="py-2 px-4 text-start">Effective</th>
                  <th className="py-2 px-4 text-start">Governance</th>
                  <th className="py-2 px-4 text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {rules.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--color-surface-elevated)]/50">
                    <td className="py-2 px-4">
                      <div className="font-mono font-semibold text-[var(--color-text-primary)]">{r.rule_id} v{r.version}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">{r.title}</div>
                    </td>
                    <td className="py-2 px-4 font-mono">{r.jurisdiction} · {r.tax_type}</td>
                    <td className="py-2 px-4 text-end font-mono tabular-nums">{Number(r.rate).toFixed(2)}%</td>
                    <td className="py-2 px-4 font-mono text-[11px]">{r.effective_from}{r.effective_to ? ` → ${r.effective_to}` : '+'}</td>
                    <td className="py-2 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge size="compact" status={r.approval_status === 'PUBLISHED' ? 'active' : 'pending'} label={r.approval_status} />
                        <StatusBadge size="compact" status={r.certification_status === 'CERTIFIED_LAUNCH' ? 'active' : 'pending'} label={r.certification_status === 'CERTIFIED_LAUNCH' ? 'Certified' : 'SME Pending'} />
                      </div>
                    </td>
                    <td className="py-2 px-4">
                      <div className="flex justify-end gap-1.5">
                        {user.permissions.includes('admin.tax_rules.manage') && r.approval_status === 'DRAFT' && (
                          <Button size="compact" variant="outline" onClick={() => run(`sub-${r.id}`, async () => { await apiCall(`/tax-rules/${r.id}/submit-review`, { method: 'POST' }); await loadRules(); setNoticeMsg('Rule submitted for review.'); })}>Submit</Button>
                        )}
                        {user.permissions.includes('admin.tax_rules.manage') && r.approval_status === 'IN_REVIEW' && (
                          <Button size="compact" variant="primary" onClick={() => run(`app-${r.id}`, async () => { await apiCall(`/tax-rules/${r.id}/approve`, { method: 'POST', body: JSON.stringify({}) }); await loadRules(); setNoticeMsg('Rule approved.'); })}>Approve</Button>
                        )}
                        {user.permissions.includes('admin.tax_rules.manage') && r.approval_status === 'APPROVED' && (
                          <Button size="compact" variant="secondary" onClick={() => run(`pub-${r.id}`, async () => { await apiCall(`/tax-rules/${r.id}/publish`, { method: 'POST' }); await loadRules(); setNoticeMsg('Rule published.'); })}>Publish</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  if (activeTab === 'compliance') {
    return (
      <div className="space-y-4">
        {user.permissions.includes('approval.create') && (
          <Card title="Add Compliance Obligation">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
              <input value={oblName} onChange={(e) => setOblName(e.target.value)} placeholder="Obligation title" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] md:col-span-2" />
              <select value={oblTaxType} onChange={(e) => setOblTaxType(e.target.value)} className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
                {['VAT', 'CIT', 'WHT', 'TRANSFER_PRICING', 'ZAKAT'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <input value={oblPeriod} onChange={(e) => setOblPeriod(e.target.value)} placeholder="Period (2026-Q4)" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <input value={oblDue} onChange={(e) => setOblDue(e.target.value)} type="date" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <Button
                variant="primary"
                size="compact"
                disabled={!selectedEntityId || !oblName || busy === 'add-obl'}
                leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                onClick={() => run('add-obl', async () => {
                  await apiCall('/compliance/obligations', {
                    method: 'POST',
                    body: JSON.stringify({
                      legalEntityId: selectedEntityId,
                      taxType: oblTaxType,
                      obligationName: oblName,
                      periodCode: oblPeriod,
                      dueDate: oblDue,
                    }),
                  });
                  setOblName('');
                  await loadObligations();
                  setNoticeMsg('Compliance obligation created.');
                })}
              >
                Schedule Obligation
              </Button>
            </div>
          </Card>
        )}

        <Card
          title={`Compliance Obligations & Filing Calendar (${obligations.length})`}
          headerAction={
            <div className="flex flex-wrap gap-2">
              <input value={filingRef} onChange={(e) => setFilingRef(e.target.value)} placeholder="Filing ref" className="h-7 px-2 text-[11px] border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] w-28" />
              <input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="Payment ref" className="h-7 px-2 text-[11px] border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] w-28" />
              <input value={paymentAmt} onChange={(e) => setPaymentAmt(e.target.value)} placeholder="Amount" className="h-7 px-2 text-[11px] border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] w-20" />
            </div>
          }
          padding="none"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-medium text-[var(--color-text-secondary)]">
                  <th className="py-2 px-4 text-start">Obligation</th>
                  <th className="py-2 px-4 text-start">Entity / Period</th>
                  <th className="py-2 px-4 text-start">Due</th>
                  <th className="py-2 px-4 text-start">Status / Reminder</th>
                  <th className="py-2 px-4 text-end">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {obligations.map((o) => (
                  <tr key={o.id} className="hover:bg-[var(--color-surface-elevated)]/50">
                    <td className="py-2 px-4">
                      <div className="font-semibold text-[var(--color-text-primary)]">{o.obligation_name}</div>
                      <div className="text-[11px] font-mono text-[var(--color-text-muted)]">{o.jurisdiction} · {o.tax_type}</div>
                    </td>
                    <td className="py-2 px-4 text-[11px]">
                      <div>{o.legal_name_en}</div>
                      <div className="font-mono text-[var(--color-text-muted)]">{o.period_code}</div>
                    </td>
                    <td className="py-2 px-4 font-mono text-[11px]">{o.due_date} ({o.daysUntilDue}d)</td>
                    <td className="py-2 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge size="compact" status={o.status === 'PAID_RECONCILED' || o.status === 'FILED' ? 'active' : o.reminderLevel === 'OVERDUE' ? 'overdue' : 'pending'} label={o.status} />
                        {o.reminderLevel !== 'NONE' && (
                          <StatusBadge size="compact" status={o.reminderLevel === 'OVERDUE' ? 'overdue' : o.reminderLevel === 'URGENT' ? 'pending' : 'active'} label={o.reminderLevel} />
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-4">
                      <div className="flex flex-wrap justify-end gap-1">
                        {user.permissions.includes('tax.review') && o.status === 'PENDING' && (
                          <Button size="compact" variant="outline" onClick={() => run(`o-prep-${o.id}`, async () => { await apiCall(`/compliance/obligations/${o.id}/transition`, { method: 'POST', body: JSON.stringify({ status: 'IN_PREPARATION' }) }); await loadObligations(); setNoticeMsg('Moved to IN_PREPARATION.'); })}>Start</Button>
                        )}
                        {user.permissions.includes('tax.review') && o.status === 'IN_PREPARATION' && (
                          <Button size="compact" variant="primary" onClick={() => run(`o-app-${o.id}`, async () => { await apiCall(`/compliance/obligations/${o.id}/transition`, { method: 'POST', body: JSON.stringify({ status: 'APPROVED' }) }); await loadObligations(); setNoticeMsg('Obligation approved.'); })}>Approve</Button>
                        )}
                        {user.permissions.includes('tax.review') && o.status === 'APPROVED' && (
                          <Button size="compact" variant="secondary" onClick={() => run(`o-file-${o.id}`, async () => { await apiCall(`/compliance/obligations/${o.id}/transition`, { method: 'POST', body: JSON.stringify({ status: 'FILED', filingReference: filingRef }) }); await loadObligations(); setNoticeMsg('Marked FILED with reference.'); })}>File</Button>
                        )}
                        {user.permissions.includes('tax.review') && o.status === 'FILED' && (
                          <Button size="compact" variant="primary" onClick={() => run(`o-pay-${o.id}`, async () => { await apiCall(`/compliance/obligations/${o.id}/transition`, { method: 'POST', body: JSON.stringify({ status: 'PAID_RECONCILED', paymentReference: paymentRef, paymentAmount: paymentAmt }) }); await loadObligations(); setNoticeMsg('Payment reconciled.'); })}>Reconcile</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {obligations.length === 0 && (
                  <tr><td colSpan={5} className="py-6 text-center text-[var(--color-text-muted)]">No obligations found for this tenant.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  if (activeTab === 'journals') {
    return (
      <div className="space-y-4">
        <Card
          title="GL vs Tax Engine Reconciliation"
          headerAction={
            recon ? (
              <StatusBadge
                size="compact"
                status={recon.variance.reconciled ? 'active' : 'overdue'}
                label={recon.variance.reconciled ? 'RECONCILED (0.00)' : 'VARIANCE DETECTED'}
              />
            ) : undefined
          }
        >
          {recon ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="border border-[var(--color-border)] rounded-[var(--radius-standard)] p-3 space-y-1">
                <div className="font-semibold text-[var(--color-text-secondary)]">General Ledger ({recon.currency})</div>
                <div className="font-mono">Input VAT (1200): {recon.gl.inputVatReceivable}</div>
                <div className="font-mono">Output VAT (2100): {recon.gl.outputVatPayable}</div>
                <div className="font-mono font-semibold">Net VAT: {recon.gl.netVatPosition}</div>
                <div className="font-mono">WHT Payable (2150): {recon.gl.whtPayable}</div>
              </div>
              <div className="border border-[var(--color-border)] rounded-[var(--radius-standard)] p-3 space-y-1">
                <div className="font-semibold text-[var(--color-text-secondary)]">Tax Engine ({recon.currency})</div>
                <div className="font-mono">Recoverable Input: {recon.taxEngine.inputVatRecoverable}</div>
                <div className="font-mono">Output Calculated: {recon.taxEngine.outputVatCalculated}</div>
                <div className="font-mono font-semibold">Net VAT: {recon.taxEngine.netVatPosition}</div>
                <div className="font-mono">WHT Calculated: {recon.taxEngine.whtCalculated}</div>
              </div>
              <div className="border border-[var(--color-border)] rounded-[var(--radius-standard)] p-3 space-y-1">
                <div className="font-semibold text-[var(--color-text-secondary)]">Variance ({recon.currency})</div>
                <div className="font-mono">VAT Variance: {recon.variance.vatVariance}</div>
                <div className="font-mono">WHT Variance: {recon.variance.whtVariance}</div>
                {user.permissions.includes('transaction.approve') && (
                  <div className="pt-2 flex gap-1.5">
                    <input value={lockPeriodId} onChange={(e) => setLockPeriodId(e.target.value)} placeholder="Period ID to lock" className="h-7 px-2 flex-1 text-[11px] border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)]" />
                    <Button size="compact" variant="outline" leftIcon={<Lock className="w-3 h-3" />} onClick={() => run('lock-period', async () => { await apiCall(`/entities/${selectedEntityId}/periods/${lockPeriodId}/lock`, { method: 'POST' }); setNoticeMsg('Accounting period locked.'); })}>Lock</Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-[var(--color-text-muted)]">Select an entity with posted journal entries to reconcile.</div>
          )}
        </Card>

        <Card
          title={`Journal Entries (${journals.length})`}
          headerAction={
            <input value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} placeholder="Reversal reason" className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] w-64" />
          }
          padding="none"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-medium text-[var(--color-text-secondary)]">
                  <th className="py-2 px-4 text-start">Entry</th>
                  <th className="py-2 px-4 text-start">Date / Period</th>
                  <th className="py-2 px-4 text-end">DR / CR</th>
                  <th className="py-2 px-4 text-start">Status</th>
                  <th className="py-2 px-4 text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {journals.map((j) => (
                  <tr key={j.id} className="hover:bg-[var(--color-surface-elevated)]/50">
                    <td className="py-2 px-4">
                      <div className="font-mono font-semibold">{j.entry_number}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)] truncate max-w-xs">{j.description}</div>
                    </td>
                    <td className="py-2 px-4 font-mono text-[11px]">{j.entry_date} · {j.period_id}</td>
                    <td className="py-2 px-4 text-end font-mono tabular-nums">{j.currency} {j.totalDebitDecimal} / {j.totalCreditDecimal}</td>
                    <td className="py-2 px-4">
                      <StatusBadge size="compact" status={j.status === 'POSTED' ? 'active' : j.status === 'REVERSED' ? 'overdue' : 'pending'} label={j.status} />
                    </td>
                    <td className="py-2 px-4 text-end">
                      {user.permissions.includes('accounting.je.post') && j.status === 'POSTED' && (
                        <Button
                          size="compact"
                          variant="outline"
                          leftIcon={<Undo2 className="w-3 h-3" />}
                          onClick={() => run(`rev-${j.id}`, async () => {
                            await apiCall(`/journals/${j.id}/reverse`, { method: 'POST', body: JSON.stringify({ reason: reversalReason }) });
                            await loadJournalsAndRecon();
                            await refreshWorkspace();
                            setNoticeMsg(`Reversed ${j.entry_number}.`);
                          })}
                        >
                          Reverse
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {journals.length === 0 && (
                  <tr><td colSpan={5} className="py-6 text-center text-[var(--color-text-muted)]">No journal entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  if (activeTab === 'rag') {
    return (
      <div className="space-y-4">
        <Card title="Statutory & Internal Knowledge Retrieval (Hybrid BM25 + Cosine)">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 text-xs mb-3">
            <input value={ragQuery} onChange={(e) => setRagQuery(e.target.value)} placeholder="Search GCC tax law or internal policy..." className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] md:col-span-2" />
            <select value={ragJur} onChange={(e) => setRagJur(e.target.value)} className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
              <option value="">All GCC</option>
              {GCC_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input value={ragDate} onChange={(e) => setRagDate(e.target.value)} type="date" className="h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
            <Button
              variant="primary"
              size="compact"
              leftIcon={<SearchCheck className="w-3.5 h-3.5" />}
              disabled={!ragQuery.trim() || busy === 'rag-search'}
              onClick={() => run('rag-search', async () => {
                const res = await apiCall('/rag/search', {
                  method: 'POST',
                  body: JSON.stringify({ query: ragQuery, jurisdiction: ragJur || undefined, effectiveDate: ragDate, topK: 5 }),
                });
                setRagResponse(res);
              })}
            >
              Retrieve
            </Button>
          </div>

          {ragResponse && (
            <div className="space-y-2.5 text-xs">
              {ragResponse.requiresHumanReview && (
                <div className="bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning-fg)] rounded-[var(--radius-standard)] px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Human review required ({ragResponse.escalationReason || 'UNVERIFIED_SOURCE'}). Autonomous filing is disabled.
                  </span>
                </div>
              )}
              {(ragResponse.results || []).map((r: any, idx: number) => (
                <div key={idx} className="border border-[var(--color-border)] rounded-[var(--radius-standard)] p-3 bg-[var(--color-surface-elevated)]/30 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">{r.title} ({r.sourceCode})</span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge size="compact" status={r.verificationStatus === 'VERIFIED' ? 'active' : 'pending'} label={r.verificationStatus} />
                      <span className="font-mono text-[11px] text-[var(--color-text-muted)]">score: {Number(r.score).toFixed(3)}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-[var(--color-text-secondary)]">{r.officialReference} · {r.sourceType} · Effective {r.effectiveFrom}</div>
                  <p className="text-xs text-[var(--color-text-primary)] leading-relaxed">{r.snippet}</p>
                </div>
              ))}
              {(!ragResponse.results || ragResponse.results.length === 0) && (
                <div className="text-xs text-[var(--color-text-muted)] py-2">No matching statutory or internal excerpts found (zero fabricated citations returned).</div>
              )}
            </div>
          )}
        </Card>

        {user.permissions.includes('document.upload') && (
          <Card title={`Ingest Tenant Internal Policy (${ragSources.length} visible sources)`}>
            <div className="space-y-2 text-xs">
              <input value={newRagTitle} onChange={(e) => setNewRagTitle(e.target.value)} placeholder="Policy title" className="w-full h-8 px-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <textarea value={newRagContent} onChange={(e) => setNewRagContent(e.target.value)} rows={3} placeholder="Policy text (minimum 20 characters, strictly tenant-scoped as INTERNAL_COMPANY_DATA)..." className="w-full p-2.5 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
              <Button
                variant="secondary"
                size="compact"
                disabled={!newRagTitle.trim() || newRagContent.trim().length < 20}
                onClick={() => run('rag-add', async () => {
                  await apiCall('/rag/sources', {
                    method: 'POST',
                    body: JSON.stringify({ jurisdiction: ragJur || 'AE', title: newRagTitle, contentText: newRagContent }),
                  });
                  setNewRagTitle('');
                  setNewRagContent('');
                  await loadRagSources();
                  setNoticeMsg('Tenant-scoped internal policy indexed for RAG.');
                })}
              >
                Index Internal Source
              </Button>
            </div>
          </Card>
        )}
      </div>
    );
  }

  return (
    <>
      <Card
        title="Security Capability Labels (authoritative from /security/capabilities)"
        padding="none"
      >
        <div className="space-y-2 p-4">
          {securityCapabilities ? (
            Object.entries(securityCapabilities).map(([key, cap]: [string, any]) => (
              <div key={key} className="p-3 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <span className="font-semibold text-[var(--color-text-primary)] text-xs">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                  <StatusBadge
                    size="compact"
                    status={cap.status === 'ENABLED' ? 'active' : cap.status === 'DISABLED' ? 'pending' : 'overdue'}
                    label={cap.status || 'UNKNOWN'}
                  />
                </div>
                <div className="text-[11px] text-[var(--color-text-secondary)]">{cap.label}</div>
                {cap.note && <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">{cap.note}</div>}
              </div>
            ))
          ) : (
            <div className="p-4 text-center text-xs text-[var(--color-text-muted)]">
              Security capability labels not available — backend /security/capabilities endpoint unreachable.
            </div>
          )}
        </div>
      </Card>

      <Card
        title={`Document Vault Integrity, Versions & Legal Hold (${documents.length})`}
        headerAction={
          <input value={holdReason} onChange={(e) => setHoldReason(e.target.value)} placeholder="Legal hold reason" className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] w-64" />
        }
        padding="none"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-medium text-[var(--color-text-secondary)]">
                <th className="py-2 px-4 text-start">Document</th>
                <th className="py-2 px-4 text-start">Retention / Hold</th>
                <th className="py-2 px-4 text-start">Integrity Result</th>
                <th className="py-2 px-4 text-end">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {documents.map((d) => {
                const check = integrityMap[d.id];
                const ver = versionMap[d.id];
                return (
                  <tr key={d.id} className="hover:bg-[var(--color-surface-elevated)]/50">
                    <td className="py-2 px-4">
                      <div className="font-medium text-[var(--color-text-primary)]">{d.file_name} (v{d.version || 1})</div>
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)]">{d.sha256_hash.slice(0, 20)}… · {d.encrypted ? 'AES-256-GCM' : 'Plain vault'}</div>
                      {ver && (
                        <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                          {ver.versions.length} stored version(s)
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-4">
                      <div className="flex flex-wrap gap-1.5 items-center">
                        <span className="font-mono text-[11px] text-[var(--color-text-muted)]">{d.retention_until || '10y policy'}</span>
                        {Boolean(d.legal_hold) && <StatusBadge size="compact" status="overdue" label="LEGAL HOLD" />}
                      </div>
                    </td>
                    <td className="py-2 px-4">
                      {check ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          {check.intact ? <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-success-fg)]" /> : <ShieldAlert className="w-3.5 h-3.5 text-[var(--status-critical-fg)]" />}
                          {check.intact ? 'SHA-256 MATCH' : 'MISMATCH'}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--color-text-muted)]">Not checked</span>
                      )}
                    </td>
                    <td className="py-2 px-4">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button size="compact" variant="outline" leftIcon={<FileCheck2 className="w-3 h-3" />} onClick={() => run(`int-${d.id}`, async () => { const res = await apiCall(`/documents/${d.id}/verify-integrity`); setIntegrityMap((p) => ({ ...p, [d.id]: res })); setNoticeMsg(res.intact ? 'SHA-256 integrity verified.' : 'Integrity mismatch detected!'); })}>Verify</Button>
                        <Button size="compact" variant="outline" onClick={() => run(`ver-${d.id}`, async () => { const res = await apiCall(`/documents/${d.id}/versions`); setVersionMap((p) => ({ ...p, [d.id]: res })); })}>Versions</Button>
                        {user.permissions.includes('transaction.approve') && (
                          <Button size="compact" variant="secondary" onClick={() => run(`hold-${d.id}`, async () => { await apiCall(`/documents/${d.id}/legal-hold`, { method: 'POST', body: JSON.stringify({ legalHold: !d.legal_hold, reason: holdReason }) }); await refreshWorkspace(); setNoticeMsg(!d.legal_hold ? 'Legal hold placed.' : 'Legal hold released.'); })}>{d.legal_hold ? 'Release' : 'Hold'}</Button>
                        )}
                        {user.permissions.includes('document.upload') && (
                          <Button size="compact" variant="outline" leftIcon={<Trash2 className="w-3 h-3" />} onClick={() => run(`del-${d.id}`, async () => { await apiCall(`/documents/${d.id}`, { method: 'DELETE' }); await refreshWorkspace(); setNoticeMsg('Document deleted.'); })}>Delete</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {documents.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-[var(--color-text-muted)]">No documents in vault yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
};
