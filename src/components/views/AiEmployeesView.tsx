import React, { useState } from 'react';
import { AppRoute } from '../../types/navigation';
import { Language } from '../../i18n/translations';
import { Button } from '../../../packages/design-system/src/components/Button';
import { PageHeader, MetricStrip, AiExecutionCard, FilterBar } from '../ui';

interface AiEmployeesViewProps {
  currentLang: Language;
  onNavigate: (route: AppRoute) => void;
}

interface EmployeeTrace {
  id: string;
  roleEn: string;
  roleAr: string;
  modelId: string;
  request: string;
  interpretation: string;
  proposedAction: string;
  evidenceRefs: Array<{ label: string; verification?: string }>;
  confidence?: number;
  executionStatus: 'PROPOSED' | 'PENDING_APPROVAL' | 'EXECUTED' | 'REVIEW_REQUIRED';
  approvalRequired: boolean;
  result?: string;
  auditHistory: Array<{ timestamp: string; actor: string; event: string }>;
}

const AI_EMPLOYEE_TRACES: EmployeeTrace[] = [
  {
    id: 'emp-doc',
    roleEn: 'Document Processing Specialist',
    roleAr: 'مساعد معالجة المستندات',
    modelId: 'Gemini Document Extraction',
    request: 'Extract supplier TIN, net, VAT, and gross totals from uploaded ZATCA Phase 2 XML batch.',
    interpretation: 'Parsed UBL 2.1 XML structure and verified arithmetic consistency across invoice totals.',
    proposedAction: 'Queue extracted invoice record for human classification review before GL draft entry.',
    evidenceRefs: [
      { label: 'ZATCA-UBL-2.1', verification: 'SCHEMA_OK' },
      { label: 'SHA-256 Digest', verification: 'VERIFIED' },
    ],
    confidence: 0.94,
    executionStatus: 'REVIEW_REQUIRED',
    approvalRequired: true,
    result: '1 low-confidence line item description flagged for accountant review. Nothing posted to GL.',
    auditHistory: [
      { timestamp: '2026-10-28 09:12', actor: 'Document Pipeline', event: 'Extraction completed (draft only)' },
    ],
  },
  {
    id: 'emp-acc',
    roleEn: 'Accounting Reconciliation Assistant',
    roleAr: 'مساعد المحاسبة والمطابقة',
    modelId: 'Deterministic GL Guard + AI Assist',
    request: 'Prepare draft double-entry journal for cross-border cloud services accrual.',
    interpretation: 'Identified imported service subject to reverse-charge VAT mapping under local rule pack.',
    proposedAction: 'Submit balanced draft journal entry to independent Tax Manager for Segregation of Duties approval.',
    evidenceRefs: [
      { label: 'CoA 5210 / 2100', verification: 'BALANCED' },
      { label: 'RCM-Rule-v3', verification: 'RULE_CHECKED' },
    ],
    confidence: 0.91,
    executionStatus: 'PENDING_APPROVAL',
    approvalRequired: true,
    result: 'Draft journal prepared. Awaiting human approval in Workflows Queue.',
    auditHistory: [
      { timestamp: '2026-10-28 08:45', actor: 'Accounting Assistant', event: 'Draft journal queued' },
    ],
  },
  {
    id: 'emp-tax',
    roleEn: 'Statutory Research Analyst',
    roleAr: 'محلل المراجع الضريبية',
    modelId: 'Deterministic Rule Retrieval',
    request: 'Cross-check UAE–UK double tax treaty relief eligibility for software licensing fee.',
    interpretation: 'Verified statutory WHT rate and treaty documentation prerequisites (TRC & beneficial ownership).',
    proposedAction: 'Attach treaty citation pack and TRC verification checklist to transaction approval dossier.',
    evidenceRefs: [
      { label: 'UAE-DTAA-UK', verification: 'VERIFIED_RULE' },
      { label: 'TRC-2026', verification: 'REQUIRED' },
    ],
    confidence: 0.97,
    executionStatus: 'PROPOSED',
    approvalRequired: true,
    result: 'Advisory analysis attached; final treaty relief election requires authorized Tax Director sign-off.',
    auditHistory: [
      { timestamp: '2026-10-28 08:15', actor: 'Statutory Analyst', event: 'Citation pack generated' },
    ],
  },
];

export const AiEmployeesView: React.FC<AiEmployeesViewProps> = ({ currentLang, onNavigate }) => {
  const isAr = currentLang === 'ar';
  const [filter, setFilter] = useState<'ALL' | 'PENDING_APPROVAL' | 'REVIEW_REQUIRED' | 'PROPOSED'>('ALL');

  const visible = AI_EMPLOYEE_TRACES.filter((t) => filter === 'ALL' || t.executionStatus === filter);

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? 'الموظفون الرقميون والإشراف البشري' : 'AI Employees Supervision'}
        subtitle={
          isAr
            ? 'عرض شفاف للطلب والتفسير والإجراء المقترح والأدلة وبوابة الاعتماد البشري — لا يتم تنفيذ أي قيد تلقائياً'
            : 'Transparent supervision of assigned AI assistants. Recommendations never bypass Segregation of Duties or execute ledger postings autonomously.'
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => onNavigate('ai-copilot')}>
              {isAr ? 'المساعد المالي الذكي' : 'Open AI Copilot'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigate('live-workflow')}>
              {isAr ? 'تشغيل Gemini المباشر' : 'Open Live Gemini Workflow'}
            </Button>
          </>
        }
      />

      <MetricStrip
        items={[
          { label: isAr ? 'الموظفون المخصصون' : 'Assigned Assistants', value: AI_EMPLOYEE_TRACES.length },
          {
            label: isAr ? 'بانتظار الاعتماد' : 'Pending Human Approval',
            value: AI_EMPLOYEE_TRACES.filter((t) => t.executionStatus === 'PENDING_APPROVAL').length,
            tone: 'warning',
          },
          {
            label: isAr ? 'يتطلب مراجعة' : 'Review Required',
            value: AI_EMPLOYEE_TRACES.filter((t) => t.executionStatus === 'REVIEW_REQUIRED').length,
            tone: 'brand',
          },
          {
            label: isAr ? 'عمليات منفذة تلقائياً' : 'Autonomous Postings',
            value: 0,
            sublabel: isAr ? 'معطل بحكم السياسة' : 'Blocked by policy',
            tone: 'positive',
          },
        ]}
      />

      <FilterBar
        tabs={[
          { id: 'ALL', label: isAr ? 'الكل' : 'All', count: AI_EMPLOYEE_TRACES.length },
          { id: 'PENDING_APPROVAL', label: isAr ? 'بانتظار الاعتماد' : 'Pending Approval' },
          { id: 'REVIEW_REQUIRED', label: isAr ? 'مراجعة' : 'Review Required' },
          { id: 'PROPOSED', label: isAr ? 'مقترح' : 'Proposed' },
        ]}
        activeTab={filter}
        onTabChange={setFilter}
      />

      <div className="space-y-4">
        {visible.map((item) => (
          <div key={item.id} className="space-y-1.5">
            <div className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {isAr ? item.roleAr : item.roleEn}
            </div>
            <AiExecutionCard
              modelId={item.modelId}
              request={item.request}
              interpretation={item.interpretation}
              proposedAction={item.proposedAction}
              evidenceRefs={item.evidenceRefs}
              confidence={item.confidence}
              executionStatus={item.executionStatus}
              approvalRequired={item.approvalRequired}
              result={item.result}
              auditHistory={item.auditHistory}
              actions={
                <>
                  <Button
                    variant="outline"
                    size="compact"
                    onClick={() => onNavigate('workflows')}
                  >
                    {isAr ? 'طابور الموافقات' : 'Review in Queue'}
                  </Button>
                  <Button
                    variant="primary"
                    size="compact"
                    onClick={() => onNavigate('live-workflow')}
                  >
                    {isAr ? 'فحص بالتدفق المباشر' : 'Inspect Live API'}
                  </Button>
                </>
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
};
