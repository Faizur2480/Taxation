import React, { useState } from 'react';
import { Card } from './Card';
import { Table, Column } from './Table';
import { EChartsWrapper } from '../../../../src/components/charts/EChartsWrapper';
import type { EChartsOption } from 'echarts';
import { BarChart3, Table as TableIcon } from 'lucide-react';

export interface FinancialChartProps {
  title: string;
  subtitle?: string;
  options: EChartsOption;
  tableData?: Record<string, unknown>[];
  tableColumns?: Column<Record<string, unknown>>[];
  height?: string | number;
  className?: string;
}

export const FinancialChart: React.FC<FinancialChartProps> = ({
  title,
  subtitle,
  options,
  tableData,
  tableColumns,
  height = '350px',
  className = '',
}) => {
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const hasTableData = !!tableData && !!tableColumns && tableData.length > 0;

  const headerAction = hasTableData ? (
    <div className="inline-flex p-0.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-lg">
      <button
        type="button"
        onClick={() => setViewMode('chart')}
        className={`p-1.5 rounded-md text-xs transition-colors cursor-pointer ${
          viewMode === 'chart'
            ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-2xs'
            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
        }`}
        title="Chart View"
        aria-label="Switch to Chart View"
      >
        <BarChart3 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setViewMode('table')}
        className={`p-1.5 rounded-md text-xs transition-colors cursor-pointer ${
          viewMode === 'table'
            ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-2xs'
            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
        }`}
        title="Accessible Table View"
        aria-label="Switch to Accessible Table View"
      >
        <TableIcon className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  return (
    <Card
      title={title}
      subtitle={subtitle}
      headerAction={headerAction}
      className={className}
      padding="none"
    >
      <div className="p-4">
        {viewMode === 'chart' || !hasTableData ? (
          <div style={{ height }}>
            <EChartsWrapper option={options} height="100%" />
          </div>
        ) : (
          <div className="overflow-y-auto max-h-[350px]">
            <Table
              columns={tableColumns}
              data={tableData}
              keyExtractor={(_, i) => i}
              density="compact"
            />
          </div>
        )}
      </div>
    </Card>
  );
};
