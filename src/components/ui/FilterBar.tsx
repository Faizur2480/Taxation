import React from 'react';
import { Search, X } from 'lucide-react';

export interface FilterTabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface FilterBarProps<T extends string = string> {
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  tabs?: FilterTabOption<T>[];
  activeTab?: T;
  onTabChange?: (tab: T) => void;
  children?: React.ReactNode;
  className?: string;
}

export function FilterBar<T extends string = string>({
  search,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  tabs,
  activeTab,
  onTabChange,
  children,
  className = '',
}: FilterBarProps<T>) {
  return (
    <div className={`flex flex-col md:flex-row md:items-center justify-between gap-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
        {tabs && tabs.length > 0 && onTabChange && (
          <div
            role="tablist"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] overflow-x-auto max-w-full"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onTabChange(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-small)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[var(--color-surface)] text-[var(--color-accent-primary)] shadow-[var(--shadow-standard)] font-semibold'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span className="ms-1.5 text-[10px] font-mono tabular-nums opacity-75">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {onSearchChange !== undefined && (
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search || ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-8 ps-8 pe-7 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute end-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {children && <div className="flex flex-wrap items-center gap-2 shrink-0">{children}</div>}
    </div>
  );
}
