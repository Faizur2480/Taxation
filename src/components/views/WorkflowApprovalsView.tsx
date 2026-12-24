import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { CheckSquare, CheckCircle2, XCircle, AlertTriangle, Clock } from 'lucide-react';
import { WorkflowEngineService } from '../../../packages/workflow-engine/src/engine/WorkflowEngineService';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';

interface WorkflowApprovalsViewProps {
  currentLang: Language;
}

interface LocalApprovalItem {
  id: string;
  ref: string;
  title: string;
  jurisdiction: string;
  category: string;
  amount: string;
  submitter: string;
  dueDate: string;
  tier: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';
}

const INITIAL_QUEUE: LocalApprovalItem[] = [
  {
    id: 'wf-q-01',
    ref: 'INV-2026-QA-089',
    title: 'Cross-border cloud contract WHT (5%) journal posting',
    jurisdiction: 'QA',
    category: 'WHT / Journal',
    amount: '100,000 QAR',
    submitter: 'Senior Accountant',
    dueDate: '2026-10-16',
    tier: 'Tier 2 · Tax Director',
    status: 'PENDING',
  },
  {
    id: 'wf-q-02',
    ref: 'TX-SA-2026-412',
    title: 'Management fee remittance to German parent (20% ZATCA WHT)',
    jurisdiction: 'SA',
    category: 'WHT / TP',
    amount: '1,000,000 SAR',
    submitter: 'Finance Manager',
    dueDate: '2026-10-19',
    tier: 'Tier 3 · CFO Sign-Off',
    status: 'PENDING',
  },
  {
    id: 'wf-q-03',
    ref: 'VAT-AE-2026-Q3',
    title: 'UAE EmaraTax VAT 201 quarterly return filing package',
    jurisdiction: 'AE',
    category: 'VAT Filing',
    amount: '245,800 AED',
    submitter: 'Tax Consultant',
    dueDate: '2026-10-28',
    tier: 'Tier 2 · Tax Manager',
    status: 'PENDING',
  },
];

export const WorkflowApprovalsView: React.FC<WorkflowApprovalsViewProps> = ({ currentLang }) => {
  const isAr = currentLang === 'ar';
  const { currentPersona, workspace, isAuthenticated, isRestrictedPreview, apiFetch } = useWorkspace();
  const wfService = useMemo(() => WorkflowEngineService.getInstance(), []);
  const engineInstances = useMemo(
    () => (workspace.tenantId ? wfService.listInstances(workspace.tenantId) : []),
    [wfService, workspace.tenantId]
  );

  const [queue, setQueue] = useState<LocalApprovalItem[]>(isRestrictedPreview ? INITIAL_QUEUE : []);
  const [explicitAck, setExplicitAck] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchLiveWorkflows = useCallback(async () => {
    if (!isAuthenticated) {
      setQueue(isRestrictedPreview ? INITIAL_QUEUE : []);
      return;
    }
    try {
      const res = await apiFetch('/api/v1/e2e/workflows');
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        const rows = (body.data || []) as any[];
        setQueue(
          rows.map((w) => ({
            id: w.id,
            ref: w.reference_id || w.id,
            title: w.title || `${w.workflow_type || 'APPROVAL'} · ${w.current_step || 'REVIEW'}`,
            jurisdiction: w.jurisdiction_code || 'AE',
            category: w.workflow_type || 'APPROVAL',
            amount: w.amount_formatted || '—',
            submitter: w.created_by_email || w.created_by || 'System',
            dueDate: (w.created_at || '').slice(0, 10) || '—',
            tier: `Step: ${w.current_step || 'REVIEW'}`,
            status: (w.status === 'APPROVED' ? 'APPROVED' : w.status === 'REJECTED' ? 'REJECTED' : 'PENDING') as LocalApprovalItem['status'],
          }))
        );
      }
    } catch {
      // Keep existing state
    }
  }, [isAuthenticated, isRestrictedPreview, apiFetch]);

  useEffect(() => {
    void fetchLiveWorkflows();
  }, [fetchLiveWorkflows]);

  const visibleItems = queue.filter((i) => filter === 'ALL' || i.status === filter);

  const takeAction = async (item: LocalApprovalItem, action: LocalApprovalItem['status']) => {
    if (action === 'APPROVED' && !explicitAck[item.id]) {
      setFeedback(`Confirm review checkbox before approving ${item.ref}.`);
      return;
    }
    if (isAuthenticated) {
      const res = await apiFetch(`/api/v1/e2e/workflows/${item.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: action === 'APPROVED' ? 'APPROVE' : action === 'REJECTED' ? 'REJECT' : 'REQUEST_CHANGES',
          comment: notes[item.id] || `Decision ${action} via Approvals Queue`,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setFeedback(body?.error?.message || `Unable to update ${item.ref}.`);
        return;
      }
      setFeedback(`${item.ref} ${action} (persisted).`);
      await fetchLiveWorkflows();
      return;
    }
    setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: action } : q)));
    setFeedback(`${item.ref} marked ${action} by ${currentPersona.nameEn}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isAr ? 'طابور الاعتمادات وسير العمل' : 'Workflow & Approvals Queue'}</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {engineInstances.length} engine-tracked instances · Review confirmation required before approval.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`h-8 px-2.5 rounded-md border cursor-pointer font-medium transition-colors ${
                filter === f
                  ? 'bg-[var(--color-accent-primary)] text-white border-[var(--color-accent-primary)]'
                  : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg border border-[var(--color-success)]/40 bg-[var(--color-surface)] text-xs text-[var(--color-success)] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">Dismiss</button>
        </div>
      )}

      <div className="space-y-3">
        {visibleItems.map((item) => (
          <div key={item.id} className="p-4 rounded-[var(--radius-large)] bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-muted)]">
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">{item.ref}</span>
                  <span>·</span>
                  <span className="font-mono">{item.jurisdiction}</span>
                  <span>·</span>
                  <span>{item.category}</span>
                  <span>·</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Due {item.dueDate}</span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mt-1">{item.title}</h3>
                <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                  Submitted by {item.submitter} · {item.tier}
                </div>
              </div>

              <div className="text-end space-y-1">
                <div className="font-display text-base font-semibold tabular-nums financial-isolate text-[var(--color-text-primary)]">{item.amount}</div>
                <StatusBadge
                  size="compact"
                  status={item.status === 'APPROVED' ? 'active' : item.status === 'REJECTED' ? 'overdue' : 'pending'}
                  label={item.status}
                />
              </div>
            </div>

            {item.status === 'PENDING' && (
              <div className="pt-3 border-t border-[var(--color-border)]/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                  <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(explicitAck[item.id])}
                      onChange={(e) => setExplicitAck((p) => ({ ...p, [item.id]: e.target.checked }))}
                      className="rounded border-[var(--color-border)] accent-[var(--color-accent-primary)]"
                    />
                    <span>I verify supporting documents &amp; statutory rule citation</span>
                  </label>
                  <input
                    value={notes[item.id] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                    placeholder="Reviewer comment (optional)"
                    className="h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--color-background)] text-xs flex-1 max-w-xs"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => takeAction(item, 'CHANGES_REQUESTED')}
                    className="h-8 px-3 rounded-[var(--radius-standard)] border border-[var(--color-border)] text-xs font-medium hover:bg-[var(--color-surface-elevated)] flex items-center gap-1 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-[var(--status-warning-fg)]" /> Request Docs
                  </button>
                  <button
                    type="button"
                    onClick={() => takeAction(item, 'REJECTED')}
                    className="h-8 px-3 rounded-[var(--radius-standard)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] text-xs font-medium hover:opacity-90 flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => takeAction(item, 'APPROVED')}
                    className="h-8 px-3.5 rounded-[var(--radius-standard)] bg-[var(--color-accent-primary)] text-white text-xs font-medium hover:bg-[var(--color-accent-hover)] flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
