import React, { useState } from 'react';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { AmountInput, GCCCurrency } from '../components/AmountInput';
import { StatusBadge } from '../components/StatusBadge';
import { Table, Column } from '../components/Table';
import { Tabs } from '../components/Tabs';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { RiskCard } from '../components/RiskCard';
import { ApprovalPanel } from '../components/ApprovalPanel';
import { TaxCalculationStepper } from '../components/TaxCalculationStepper';
import { AIMessage } from '../components/AIMessage';
import { TokenShowcaseView } from './TokenShowcaseView';

export interface DesignSystemWorkspaceProps {
  currentLang?: string;
  onSelectTab?: (tabId: string) => void;
}

export const DesignSystemWorkspace: React.FC<DesignSystemWorkspaceProps> = ({
  onSelectTab,
}) => {
  const [activeTab, setActiveTab] = useState('tokens');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [amount, setAmount] = useState(450000);
  const [curr, setCurr] = useState<GCCCurrency>('SAR');

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    if (onSelectTab) onSelectTab(tabId);
  };

  const demoTableData = [
    { id: 'TX-101', entity: 'Riyadh Energy Co.', type: 'Corporate Tax', amount: 'SAR 1,250,000', status: 'approved' },
    { id: 'TX-102', entity: 'Dubai Real Estate', type: 'VAT Standard 5%', amount: 'AED 840,000', status: 'pending' },
    { id: 'TX-103', entity: 'Doha Logistics', type: 'Withholding Tax', amount: 'QAR 310,000', status: 'rejected' },
  ];

  const demoTableColumns: Column<(typeof demoTableData)[0]>[] = [
    { key: 'id', header: 'Reference', width: '120px' },
    { key: 'entity', header: 'Operating Entity' },
    { key: 'type', header: 'Regime' },
    { key: 'amount', header: 'Statutory Amount', align: 'right' },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <div className="space-y-6 text-start">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
            Enterprise GCC Design System Showcase
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Component verification environment adhering to GCC design tokens and accessibility guidelines.
          </p>
        </div>
        <Tabs
          variant="segmented"
          activeTab={activeTab}
          onChange={handleTabChange}
          tabs={[
            { id: 'tokens', label: 'Tokens' },
            { id: 'buttons', label: 'Buttons & Inputs' },
            { id: 'data', label: 'Data & Tables' },
            { id: 'workflow', label: 'Workflows & Steppers' },
          ]}
        />
      </div>

      {activeTab === 'tokens' && <TokenShowcaseView />}

      {activeTab === 'buttons' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card title="Button Variants & States" subtitle="Focus rings, loading states, and zero pills">
            <div className="flex flex-wrap gap-3">
              <Button variant="primary">Primary Action</Button>
              <Button variant="secondary">Secondary Action</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="success">Success</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="primary" isLoading>
                Loading
              </Button>
            </div>
          </Card>

          <Card title="Input & Amount Controls" subtitle="RTL-aware inputs with GCC currency selection">
            <div className="space-y-4">
              <Input label="Taxpayer Identification (TIN)" placeholder="300012345600003" />
              <AmountInput
                label="Filing Baseline Value"
                value={amount}
                currency={curr}
                onChange={(v, c) => {
                  setAmount(v);
                  setCurr(c);
                }}
              />
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'data' && (
        <div className="space-y-6">
          <Card title="Accessible Data Table" subtitle="Logical alignment and dense row spacing">
            <Table
              columns={demoTableColumns}
              data={demoTableData}
              keyExtractor={(r) => r.id}
            />
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <EmptyState
              title="No Pending Discrepancies"
              description="All transactions have cleared automated GCC rule validations."
              actionLabel="Run Pre-Check"
              onAction={() => {}}
            />
            <ErrorState
              title="ZATCA Clearance Service Timeout"
              message="The deterministic tax engine could not contact the ZATCA Phase 2 gateway."
              errorCode="ERR_ZATCA_GW_504"
              onRetry={() => {}}
            />
          </div>
        </div>
      )}

      {activeTab === 'workflow' && (
        <div className="space-y-6">
          <Card title="Tax Filing Workflow Stepper" subtitle="Clean status indicators with no distracting animation">
            <TaxCalculationStepper
              steps={[
                { id: '1', label: 'Ingest', status: 'completed' },
                { id: '2', label: 'Classify', status: 'completed' },
                { id: '3', label: 'Reconcile', status: 'current' },
                { id: '4', label: 'Authorize', status: 'upcoming' },
              ]}
            />
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <RiskCard
              level="high"
              title="Related Party Transfer Pricing Markup"
              description="Margin of 2.1% is below the statutory arm's length range for GCC cross-border distribution."
              ruleReference="OECD-GCC-TP-Art15"
              remediationAction="Adjust Markup"
              onRemediate={() => {}}
            />
            <ApprovalPanel
              status="pending"
              requiredLevel="Level 3 Senior Tax Partner"
              currentApprover="Faizur Rahman (Lead Partner)"
              onApprove={() => {}}
              onReject={() => {}}
            />
          </div>

          <AIMessage
            content="Based on KSA ZATCA Corporate Income Tax Bylaws Article 22, depreciation on industrial assets acquired during Q3 2024 is accelerated at 20% per annum."
            confidenceScore={0.99}
            deterministicCitation="ZATCA-CIT-Art22(3)"
          />
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Verified Compliance Modal"
        subtitle="Standardized dialog component"
      >
        <p className="text-xs text-[var(--color-text-secondary)]">
          This modal dialog enforces escape key listeners, outside click detection, and strict focus trapping.
        </p>
      </Modal>
    </div>
  );
};
