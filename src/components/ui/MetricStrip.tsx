import React from 'react';

export interface MetricStripItem {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  delta?: string;
  deltaTone?: 'positive' | 'warning' | 'critical' | 'neutral';
  tone?: 'default' | 'positive' | 'warning' | 'critical' | 'brand';
  onClick?: () => void;
}

export interface MetricStripProps {
  items: MetricStripItem[];
  className?: string;
}

export const MetricStrip: React.FC<MetricStripProps> = ({ items, className = '' }) => {
  const toneClass = (tone?: MetricStripItem['tone']) => {
    switch (tone) {
      case 'positive':
        return 'text-[var(--status-success-fg)]';
      case 'warning':
        return 'text-[var(--status-warning-fg)]';
      case 'critical':
        return 'text-[var(--status-critical-fg)]';
      case 'brand':
        return 'text-[var(--color-accent-primary)]';
      default:
        return 'text-[var(--color-text-primary)]';
    }
  };

  const deltaToneClass = (tone?: MetricStripItem['deltaTone']) => {
    switch (tone) {
      case 'positive':
        return 'text-[var(--status-success-fg)]';
      case 'warning':
        return 'text-[var(--status-warning-fg)]';
      case 'critical':
        return 'text-[var(--status-critical-fg)]';
      default:
        return 'text-[var(--color-text-muted)]';
    }
  };

  const colsClass =
    items.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : items.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : items.length === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6';

  return (
    <div
      className={`rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden ${className}`}
    >
      <div className={`grid ${colsClass} divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)] rtl:divide-x-reverse`}>
        {items.map((item, idx) => {
          const inner = (
            <div className="px-5 py-4 text-start h-full flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-text-secondary)] truncate">
                  {item.label}
                </span>
                {item.delta && (
                  <span className={`text-[11px] font-medium tabular-nums shrink-0 ${deltaToneClass(item.deltaTone)}`}>
                    {item.delta}
                  </span>
                )}
              </div>
              <span className={`font-display text-2xl font-bold tabular-nums tracking-tight leading-none ${toneClass(item.tone)}`}>
                {item.value}
              </span>
              {item.sublabel && (
                <span className="text-[11px] text-[var(--color-text-muted)] truncate tabular-nums">
                  {item.sublabel}
                </span>
              )}
            </div>
          );

          return item.onClick ? (
            <button
              key={`${item.label}-${idx}`}
              type="button"
              onClick={item.onClick}
              className="group hover:bg-[var(--color-surface-elevated)]/70 transition-colors cursor-pointer w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
            >
              {inner}
            </button>
          ) : (
            <div key={`${item.label}-${idx}`}>{inner}</div>
          );
        })}
      </div>
    </div>
  );
};
