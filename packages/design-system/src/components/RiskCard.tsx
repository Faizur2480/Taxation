import React from 'react';
import { AlertCircle, ShieldAlert, CheckCircle2 } from 'lucide-react';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface RiskCardProps {
  level: RiskLevel;
  title: string;
  description: string;
  ruleReference?: string;
  remediationAction?: string;
  onRemediate?: () => void;
  className?: string;
}

export const RiskCard: React.FC<RiskCardProps> = ({
  level,
  title,
  description,
  ruleReference,
  remediationAction,
  onRemediate,
  className = '',
}) => {
  const levelConfig = {
    low: {
      border: 'border-[var(--color-success)]/40',
      bg: 'bg-[var(--color-success)]/5',
      badge: 'bg-[var(--color-success)]/10 text-[var(--color-success)]',
      icon: <CheckCircle2 className="w-5 h-5 text-[var(--color-success)]" />,
      label: 'Low Risk',
    },
    medium: {
      border: 'border-[var(--color-accent-secondary)]/40',
      bg: 'bg-[var(--color-accent-secondary)]/5',
      badge: 'bg-[var(--color-accent-secondary)]/10 text-[var(--color-accent-secondary)]',
      icon: <AlertCircle className="w-5 h-5 text-[var(--color-accent-secondary)]" />,
      label: 'Medium Risk',
    },
    high: {
      border: 'border-[var(--color-accent-primary)]/40',
      bg: 'bg-[var(--color-accent-primary)]/5',
      badge: 'bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)]',
      icon: <ShieldAlert className="w-5 h-5 text-[var(--color-accent-primary)]" />,
      label: 'High Risk',
    },
    critical: {
      border: 'border-[var(--color-error)]/40',
      bg: 'bg-[var(--color-error)]/5',
      badge: 'bg-[var(--color-error)]/10 text-[var(--color-error)]',
      icon: <ShieldAlert className="w-5 h-5 text-[var(--color-error)]" />,
      label: 'Critical Audit Risk',
    },
  };

  const config = levelConfig[level];

  return (
    <div
      className={`rounded-xl border p-4.5 transition-colors ${config.border} ${config.bg} ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0 mt-0.5">{config.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
              {title}
            </h4>
            <span
              className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md tracking-wider ${config.badge}`}
            >
              {config.label}
            </span>
          </div>

          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed mb-3">
            {description}
          </p>

          {(ruleReference || remediationAction) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]/60 text-xs">
              {ruleReference && (
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Ref: {ruleReference}
                </span>
              )}
              {remediationAction && onRemediate && (
                <button
                  type="button"
                  onClick={onRemediate}
                  className="font-medium text-[var(--color-accent-primary)] hover:underline cursor-pointer"
                >
                  {remediationAction} &rarr;
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
