import React from 'react';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  variant?: 'default' | 'elevated' | 'bordered';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  children,
  title,
  subtitle,
  headerAction,
  footer,
  variant = 'default',
  padding = 'md',
  className = '',
  ...props
}) => {
  const variantStyles = {
    default: 'bg-[var(--color-surface)] border border-[var(--color-border)]',
    elevated: 'bg-[var(--color-surface)] border border-[var(--color-border-strong)]',
    bordered: 'bg-[var(--color-surface)] border border-[var(--color-border-strong)]',
  };

  const paddingStyles = {
    none: '',
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-5',
  };

  return (
    <div
      className={`rounded-lg transition-colors ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {(title || subtitle || headerAction) && (
        <div
          className={`flex items-start justify-between border-b border-[var(--color-border)] ${
            padding === 'none' ? 'px-4 py-3' : 'px-4 py-3'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            {title && (
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)] leading-tight">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          {headerAction && <div className="ms-3 shrink-0">{headerAction}</div>}
        </div>
      )}

      <div className={padding !== 'none' ? paddingStyles[padding] : ''}>
        {children}
      </div>

      {footer && (
        <div className="border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] rounded-b-lg px-4 py-2.5">
          {footer}
        </div>
      )}
    </div>
  );
};

export interface KPICardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  change?: React.ReactNode;
  changeDirection?: 'up' | 'down' | 'neutral';
  period?: React.ReactNode;
  trend?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

export const KPICard: React.FC<KPICardProps> = ({
  label,
  value,
  change,
  changeDirection = 'neutral',
  period,
  trend,
  icon,
  onClick,
  className = '',
}) => {
  const isClickable = !!onClick;

  const directionColor =
    changeDirection === 'up'
      ? 'text-[var(--status-success-fg)] bg-[var(--status-success-bg)] border border-[var(--status-success-border)]'
      : changeDirection === 'down'
      ? 'text-[var(--status-warning-fg)] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)]'
      : 'text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)]';

  return (
    <div
      onClick={onClick}
      className={`p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] transition-colors ${
        isClickable ? 'cursor-pointer hover:border-[var(--color-accent-primary)]' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--color-text-muted)] truncate">
          {label}
        </span>
        {icon && <span className="text-[var(--color-text-muted)] shrink-0">{icon}</span>}
      </div>

      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <span className="font-display text-xl font-bold text-[var(--color-text-primary)] tabular-nums tracking-tight">
          {value}
        </span>
        {change && (
          <span className={`text-[10px] font-semibold tabular-nums shrink-0 ${
            changeDirection === 'up'
              ? 'text-[var(--status-success-fg)]'
              : changeDirection === 'down'
              ? 'text-[var(--status-warning-fg)]'
              : 'text-[var(--color-text-secondary)]'
          }`}>
            {change}
          </span>
        )}
      </div>

      {(period || trend) && (
        <div className="mt-1 text-[11px] text-[var(--color-text-muted)] truncate flex items-center justify-between">
          <span>{period}</span>
          {trend && <span className="font-mono text-[10px]">{trend}</span>}
        </div>
      )}
    </div>
  );
};
