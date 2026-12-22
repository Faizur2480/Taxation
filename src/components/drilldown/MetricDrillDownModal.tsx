import React from 'react';
import { Modal } from '../../../packages/design-system/src/components/Modal';
import { Table, Column } from '../../../packages/design-system/src/components/Table';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { Button } from '../../../packages/design-system/src/components/Button';
import { FileSpreadsheet } from 'lucide-react';
import { AppRoute } from '../../types/navigation';
import { Language } from '../../i18n/translations';

export interface DrillDownItem {
  id: string;
  reference: string;
  entityName: string;
  type: string;
  amount: number;
  currency: string;
  status: string;
  ruleCitation?: string;
}

export interface MetricDrillDownModalProps {
  isOpen: boolean;
  onClose: () => void;
  metricTitle?: string;
  metricValue?: string;
  metricSubtitle?: string;
  metricLabel?: string;
  items?: DrillDownItem[];
  currency?: string;
  record?: any;
  onNavigate?: (route: AppRoute) => void;
  currentLang?: Language;
}

export const MetricDrillDownModal: React.FC<MetricDrillDownModalProps> = ({
  isOpen,
  onClose,
  metricTitle,
  metricValue,
  metricSubtitle,
  metricLabel,
  items = [],
  currency = 'SAR',
  record,
}) => {
  const displayTitle = metricTitle || metricLabel || record?.title || 'Metric Drill-Down Analysis';
  const displayValue = metricValue || (record?.value ? String(record.value) : 'Consolidated Value');
  const displayItems: DrillDownItem[] = items.length > 0 ? items : (record?.items || [
    {
      id: 'item-1',
      reference: 'TX-2026-SA-001',
      entityName: 'Riyadh Energy & Infra Tech LLC',
      type: 'CIT Statutory',
      amount: 1250000,
      currency,
      status: 'approved',
    },
    {
      id: 'item-2',
      reference: 'TX-2026-AE-042',
      entityName: 'Emirates Trade Logistics FZCO',
      type: 'VAT Inbound',
      amount: 840000,
      currency,
      status: 'pending',
    },
  ]);

  const columns: Column<DrillDownItem>[] = [
    {
      key: 'reference',
      header: 'Reference',
      width: '140px',
      render: (r) => <span className="font-mono font-medium text-xs text-[var(--color-text-primary)]">{r.reference}</span>,
    },
    {
      key: 'entityName',
      header: 'Legal Entity',
      render: (r) => <span className="text-xs text-[var(--color-text-primary)] font-medium">{r.entityName}</span>,
    },
    {
      key: 'type',
      header: 'Regime / Type',
      render: (r) => <span className="text-xs text-[var(--color-text-secondary)]">{r.type}</span>,
    },
    {
      key: 'amount',
      header: 'Tax Amount',
      align: 'right',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)]">
          {currency} {r.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (r) => <StatusBadge status={r.status} size="sm" />,
    },
  ];

  const totalAmount = displayItems.reduce((sum, item) => sum + (item.amount || 0), 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={displayTitle}
      subtitle={metricSubtitle || 'Granular ledger breakdown for statutory validation'}
      size="xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--color-text-secondary)]">Calculated Sum:</span>
            <span className="font-mono text-xs font-bold text-[var(--color-text-primary)]">
              {currency} {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5" />}
              onClick={() => {}}
            >
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">Total Reconciled Aggregate:</span>
          <span className="text-base font-bold font-mono text-[var(--color-accent-primary)]">{displayValue}</span>
        </div>

        <Table
          columns={columns}
          data={displayItems}
          keyExtractor={(r) => r.id}
          density="compact"
          emptyMessage="No underlying ledger records found for this metric."
        />
      </div>
    </Modal>
  );
};
