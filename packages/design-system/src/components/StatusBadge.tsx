import React from 'react';

export type StatusType =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'filed'
  | 'paid'
  | 'audited'
  | 'overdue'
  | 'active'
  | 'inactive'
  | 'in_review';

export interface StatusBadgeProps {
  status: StatusType | string;
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'default' | 'compact';
  variant?: 'solid' | 'subtle' | 'outline';
  dot?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  size = 'md',
  variant = 'subtle',
  dot = false,
  className = '',
}) => {
  const norm = String(status).toLowerCase();

  const getStatusColor = (st: string) => {
    switch (st) {
      case 'approved':
      case 'paid':
      case 'filed':
      case 'active':
        return {
          bg: 'bg-[var(--status-success-bg)]',
          text: 'text-[var(--status-success-fg)]',
          border: 'border-[var(--status-success-border)]',
          dot: 'bg-[var(--color-success)]',
        };
      case 'pending':
      case 'in_review':
      case 'draft':
        return {
          bg: 'bg-[var(--status-warning-bg)]',
          text: 'text-[var(--status-warning-fg)]',
          border: 'border-[var(--status-warning-border)]',
          dot: 'bg-[var(--color-warning)]',
        };
      case 'rejected':
      case 'overdue':
        return {
          bg: 'bg-[var(--status-critical-bg)]',
          text: 'text-[var(--status-critical-fg)]',
          border: 'border-[var(--status-critical-border)]',
          dot: 'bg-[var(--color-error)]',
        };
      case 'audited':
        return {
          bg: 'bg-[var(--status-info-bg)]',
          text: 'text-[var(--status-info-fg)]',
          border: 'border-[var(--status-info-border)]',
          dot: 'bg-[var(--color-accent-primary)]',
        };
      case 'inactive':
      default:
        return {
          bg: 'bg-[var(--status-neutral-bg)]',
          text: 'text-[var(--status-neutral-fg)]',
          border: 'border-[var(--status-neutral-border)]',
          dot: 'bg-[var(--color-text-muted)]',
        };
    }
  };

  const colors = getStatusColor(norm);
  const displayLabel = label || norm.replace(/_/g, ' ').toUpperCase();

  const sizeClass =
    size === 'sm' || size === 'compact'
      ? 'px-1.5 py-0.5 text-[10px]'
      : size === 'lg'
      ? 'px-2.5 py-1 text-xs'
      : 'px-2 py-0.5 text-[11px]';

  return (
    <span
      className={`
        inline-flex items-center gap-1.5 font-medium rounded border select-none
        ${sizeClass}
        ${colors.bg}
        ${colors.text}
        ${colors.border}
        ${className}
      `}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colors.dot}`} />}
      <span>{displayLabel}</span>
    </span>
  );
};

export interface RiskBadgeProps {
  level: string;
  className?: string;
  size?: 'sm' | 'md' | 'compact';
}

export const RiskBadge: React.FC<RiskBadgeProps> = ({ level, className = '', size = 'md' }) => {
  const norm = String(level).toUpperCase();
  const isLow = norm === 'LOW';
  const isMedium = norm === 'MEDIUM';

  const badgeColor = isLow
    ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border-[var(--status-success-border)]'
    : isMedium
    ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-border)]'
    : 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border-[var(--status-critical-border)]';

  const sizeClass = size === 'sm' || size === 'compact' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]';

  return (
    <span
      className={`inline-flex items-center font-mono font-semibold rounded border ${sizeClass} ${badgeColor} ${className}`}
    >
      {norm}
    </span>
  );
};
