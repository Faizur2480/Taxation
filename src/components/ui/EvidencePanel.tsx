import React from 'react';
import { ShieldCheck, FileText, Hash } from 'lucide-react';

export interface EvidencePanelProps {
  title?: string;
  sha256Hash?: string;
  merkleRoot?: string;
  ruleVersion?: string;
  authorityRef?: string;
  signedBy?: string;
  timestamp?: string;
  status?: string;
  className?: string;
}

export const EvidencePanel: React.FC<EvidencePanelProps> = ({
  title = 'Audit Evidence Record',
  sha256Hash,
  merkleRoot,
  ruleVersion,
  authorityRef,
  signedBy,
  timestamp,
  status,
  className = '',
}) => {
  return (
    <div
      className={`rounded-[var(--radius-large)] border border-[var(--color-border)] bg-[var(--surface-pearl)] dark:bg-[var(--color-surface-elevated)] p-3.5 text-xs space-y-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" aria-hidden="true" />
          <span>{title}</span>
        </div>
        {status && (
          <span className="font-mono text-[10px] font-semibold text-[var(--status-success-fg)]">
            {status}
          </span>
        )}
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
        {ruleVersion && (
          <div className="flex items-center gap-1.5 min-w-0">
            <dt className="text-[var(--color-text-muted)] shrink-0">Rule:</dt>
            <dd className="font-mono text-[var(--color-text-primary)] truncate">{ruleVersion}</dd>
          </div>
        )}
        {authorityRef && (
          <div className="flex items-center gap-1.5 min-w-0">
            <FileText className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" aria-hidden="true" />
            <dt className="text-[var(--color-text-muted)] shrink-0">Ref:</dt>
            <dd className="font-mono text-[var(--color-text-primary)] truncate">{authorityRef}</dd>
          </div>
        )}
        {sha256Hash && (
          <div className="flex items-center gap-1.5 min-w-0 sm:col-span-2">
            <Hash className="w-3 h-3 text-[var(--color-text-muted)] shrink-0" aria-hidden="true" />
            <dt className="text-[var(--color-text-muted)] shrink-0">SHA-256:</dt>
            <dd className="font-mono text-[var(--color-text-primary)] truncate">{sha256Hash}</dd>
          </div>
        )}
        {merkleRoot && (
          <div className="flex items-center gap-1.5 min-w-0 sm:col-span-2">
            <dt className="text-[var(--color-text-muted)] shrink-0">Merkle Root:</dt>
            <dd className="font-mono text-[var(--color-text-primary)] truncate">{merkleRoot}</dd>
          </div>
        )}
        {(signedBy || timestamp) && (
          <div className="sm:col-span-2 text-[var(--color-text-muted)] pt-1 border-t border-[var(--color-border)] flex flex-wrap justify-between gap-2">
            {signedBy && <span>Signed: {signedBy}</span>}
            {timestamp && <span className="font-mono tabular-nums">{timestamp}</span>}
          </div>
        )}
      </dl>
    </div>
  );
};
