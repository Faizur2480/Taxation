import React from 'react';

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  width?: string;
  sortable?: boolean;
}

export interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string | number;
  isLoading?: boolean;
  emptyMessage?: string;
  density?: 'compact' | 'normal' | 'relaxed';
  onRowClick?: (row: T) => void;
  className?: string;
}

export function Table<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  emptyMessage = 'No data available',
  density = 'normal',
  onRowClick,
  className = '',
}: TableProps<T>) {
  const densityPadding = {
    compact: 'px-3 py-2 text-xs',
    normal: 'px-4 py-3 text-sm',
    relaxed: 'px-5 py-4 text-sm',
  };

  const alignClass = (align?: 'left' | 'center' | 'right') => {
    switch (align) {
      case 'right':
        return 'text-end';
      case 'center':
        return 'text-center';
      case 'left':
      default:
        return 'text-start';
    }
  };

  if (isLoading) {
    return (
      <div className="w-full border border-[var(--color-border)] rounded-lg overflow-hidden bg-[var(--color-surface)]">
        <div className="space-y-2 p-3">
          <div className="h-5 bg-[var(--surface-muted)] rounded w-1/4"></div>
          <div className="space-y-1.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-8 bg-[var(--color-surface-elevated)] rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full border border-[var(--color-border)] rounded-lg overflow-hidden bg-[var(--color-surface)] ${className}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={{ width: col.width }}
                  className={`${densityPadding[density]} ${alignClass(
                    col.align
                  )} font-semibold text-[var(--color-text-muted)] tracking-wider uppercase text-[10px] select-none`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text-primary)]">
            {data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-xs text-[var(--color-text-muted)]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, index) => {
                const isClickable = !!onRowClick;
                return (
                  <tr
                    key={keyExtractor(row, index)}
                    onClick={() => isClickable && onRowClick(row)}
                    className={`
                      transition-colors
                      ${isClickable ? 'cursor-pointer hover:bg-[var(--color-surface-elevated)]' : 'hover:bg-[var(--color-surface-elevated)]/40'}
                    `}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`${densityPadding[density]} ${alignClass(
                          col.align
                        )} whitespace-nowrap`}
                      >
                        {col.render
                          ? col.render(row, index)
                          : ((row as Record<string, unknown>)[col.key] as React.ReactNode)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
