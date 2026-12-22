import React from 'react';
import { Cpu, CheckCircle2, AlertTriangle, Clock, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';

export interface AiExecutionCardProps {
  modelId: string;
  request: string;
  interpretation: string;
  proposedAction: string;
  evidenceRefs?: Array<{ label: string; verification?: string }>;
  confidence?: number;
  executionStatus: 'PROPOSED' | 'PENDING_APPROVAL' | 'EXECUTED' | 'FAILED' | 'REVIEW_REQUIRED';
  approvalRequired?: boolean;
  result?: string;
  auditHistory?: Array<{ timestamp: string; actor: string; event: string }>;
  actions?: React.ReactNode;
  className?: string;
}

export const AiExecutionCard: React.FC<AiExecutionCardProps> = ({
  modelId,
  request,
  interpretation,
  proposedAction,
  evidenceRefs = [],
  confidence,
  executionStatus,
  approvalRequired = true,
  result,
  auditHistory = [],
  actions,
  className = '',
}) => {
  const statusMap = {
    PROPOSED: 'in_review',
    PENDING_APPROVAL: 'pending',
    EXECUTED: 'approved',
    FAILED: 'rejected',
    REVIEW_REQUIRED: 'in_review',
  } as const;

  const statusIcon =
    executionStatus === 'EXECUTED' ? (
      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-success-fg)]" aria-hidden="true" />
    ) : executionStatus === 'FAILED' ? (
      <AlertTriangle className="w-3.5 h-3.5 text-[var(--status-critical-fg)]" aria-hidden="true" />
    ) : (
      <Clock className="w-3.5 h-3.5 text-[var(--status-warning-fg)]" aria-hidden="true" />
    );

  return (
    <section
      className={`rounded-[var(--radius-large)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] overflow-hidden ${className}`}
    >
      <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-semibold text-[var(--color-text-primary)] truncate">
            AI Decision Trace
          </span>
          <span className="text-[11px] font-mono text-[var(--color-text-muted)]">· {modelId}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {typeof confidence === 'number' && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--color-text-secondary)]">
              Conf: {(confidence * (confidence <= 1 ? 100 : 1)).toFixed(0)}%
            </span>
          )}
          <StatusBadge
            size="compact"
            status={statusMap[executionStatus]}
            label={executionStatus.replace(/_/g, ' ')}
          />
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">User Request</div>
          <p className="text-[var(--color-text-primary)] leading-relaxed">{request}</p>
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">AI Interpretation</div>
          <p className="text-[var(--color-text-secondary)] leading-relaxed">{interpretation}</p>
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-[var(--color-text-muted)]">Proposed Action</div>
          <p className="text-[var(--color-text-primary)] font-medium leading-relaxed">{proposedAction}</p>
        </div>
      </div>

      {(evidenceRefs.length > 0 || result) && (
        <div className="px-4 py-3 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {evidenceRefs.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-[var(--color-text-muted)]">Evidence References</div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[var(--color-text-secondary)]">
                {evidenceRefs.map((ref, idx) => (
                  <React.Fragment key={`${ref.label}-${idx}`}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>
                      {ref.label}
                      {ref.verification ? ` [${ref.verification}]` : ''}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-[var(--color-text-muted)] flex items-center gap-1">
                {statusIcon}
                <span>Execution Result</span>
              </div>
              <p className="text-[var(--color-text-primary)]">{result}</p>
            </div>
          )}
        </div>
      )}

      {auditHistory.length > 0 && (
        <div className="px-4 py-2.5 border-t border-[var(--color-border)] bg-[var(--surface-pearl)] dark:bg-[var(--color-surface-elevated)]/60 space-y-1 text-[11px]">
          <div className="font-medium text-[var(--color-text-muted)]">Audit History</div>
          {auditHistory.map((h, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between gap-2 text-[var(--color-text-secondary)]">
              <span>{h.event} · {h.actor}</span>
              <span className="font-mono tabular-nums text-[var(--color-text-muted)]">{h.timestamp}</span>
            </div>
          ))}
        </div>
      )}

      <div className="px-4 py-2.5 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-secondary)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" aria-hidden="true" />
          {approvalRequired
            ? 'Human review and approval required before ledger posting or filing.'
            : 'Read-only advisory output — no operational action executed.'}
        </span>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </section>
  );
};
