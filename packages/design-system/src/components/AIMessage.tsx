import React from 'react';
import { Sparkles, ShieldCheck } from 'lucide-react';

export interface AIMessageProps {
  content: string;
  confidenceScore?: number;
  deterministicCitation?: string;
  explanationType?: 'tax_law' | 'reconciliation' | 'anomaly_detection';
  isVerificationPending?: boolean;
}

export const AIMessage: React.FC<AIMessageProps> = ({
  content,
  confidenceScore = 0.98,
  deterministicCitation,
  explanationType = 'tax_law',
  isVerificationPending = false,
}) => {
  return (
    <div className="p-4 rounded-xl border border-[var(--color-accent-primary)]/20 bg-[var(--color-surface-elevated)] text-start space-y-3 shadow-2xs">
      <div className="flex items-center justify-between border-b border-[var(--color-border)]/60 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)]">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-xs font-semibold text-[var(--color-text-primary)]">
            AI Statutory Intelligence Copilot
          </span>
          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
            {explanationType.replace('_', ' ')}
          </span>
        </div>

        {confidenceScore !== undefined && (
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-medium text-[var(--color-success)] bg-[var(--color-success)]/10 px-2 py-0.5 rounded-md border border-[var(--color-success)]/20">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{(confidenceScore * 100).toFixed(0)}% Confidence</span>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--color-text-primary)] leading-relaxed whitespace-pre-line">
        {content}
      </p>

      {(deterministicCitation || isVerificationPending) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]/40 text-[11px]">
          {deterministicCitation && (
            <div className="text-[var(--color-text-secondary)]">
              <span className="font-semibold text-[var(--color-text-primary)]">Statutory Anchor:</span>{' '}
              <span className="font-mono text-[var(--color-accent-primary)]">{deterministicCitation}</span>
            </div>
          )}

          {isVerificationPending && (
            <span className="text-[10px] font-medium text-[var(--color-accent-secondary)] bg-[var(--color-accent-secondary)]/10 px-2 py-0.5 rounded border border-[var(--color-accent-secondary)]/20">
              Deterministic Verification Required
            </span>
          )}
        </div>
      )}
    </div>
  );
};
