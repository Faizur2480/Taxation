import React, { useEffect, useState } from 'react';
import { AppRoute } from '../../types/navigation';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Button } from '../../../packages/design-system/src/components/Button';
import { Card } from '../../../packages/design-system/src/components/Card';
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
  const { isAuthenticated, apiFetch, canPerform } = useWorkspace();
  const canReadAudit = canPerform('audit.read');
  const canReadWorkflows = canPerform('workflow.read');
  const [aiLogs, setAiLogs] = useState<any[] | null>(null);
  const [pendingWfCount, setPendingWfCount] = useState<number | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'PENDING_APPROVAL' | 'REVIEW_REQUIRED' | 'PROPOSED'>('ALL');

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    if (canReadAudit) {
      void apiFetch('/api/v1/e2e/ai/logs?limit=25')
        .then(async (res) => {
          const body = await res.json().catch(() => null);
          if (active && res.ok && body?.success && Array.isArray(body.data?.logs)) {
            setAiLogs(body.data.logs);
          } else if (active) {
            setAiLogs([]);
          }
        })
        .catch(() => {
          if (active) setAiLogs([]);
        });
    }
    if (canReadWorkflows) {
      void apiFetch('/api/v1/e2e/workflows')
        .then(async (res) => {
          const body = await res.json().catch(() => null);
          if (active && res.ok && body?.success && Array.isArray(body.data)) {
            setPendingWfCount(body.data.filter((w: any) => w.status === 'PENDING_APPROVAL').length);
          } else if (active) {
            setPendingWfCount(null);
          }
        })
        .catch(() => {
          if (active) setPendingWfCount(null);
        });
    }
    return () => {
      active = false;
    };
  }, [isAuthenticated, canReadAudit, canReadWorkflows, apiFetch]);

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
        items={
          isAuthenticated
            ? [
                {
                  label: isAr ? 'العمليات المسجلة' : 'Logged AI Operations',
                  value: canReadAudit ? (aiLogs === null ? '—' : aiLogs.length) : isAr ? 'غير متاح' : 'Unavailable',
                  sublabel: isAr ? 'أحدث 25 عملية' : 'Latest 25 persisted',
                },
                {
                  label: isAr ? 'بانتظار الاعتماد البشري' : 'Pending Human Approval',
                  value: canReadWorkflows ? (pendingWfCount === null ? '—' : pendingWfCount) : isAr ? 'غير متاح' : 'Unavailable',
                  tone: (pendingWfCount || 0) > 0 ? 'warning' : 'positive',
                },
                {
                  label: isAr ? 'عمليات تتطلب مراجعة' : 'Flagged for Review',
                  value: canReadAudit
                    ? aiLogs === null
                      ? '—'
                      : aiLogs.filter((l: any) => l.firewall_decision && l.firewall_decision !== 'ALLOW').length
                    : isAr
                      ? 'غير متاح'
                      : 'Unavailable',
                  tone: 'brand',
                },
                {
                  label: isAr ? 'عمليات منفذة تلقائياً' : 'Autonomous Postings',
                  value: 0,
                  sublabel: isAr ? 'معطل بحكم السياسة' : 'Blocked by policy',
                  tone: 'positive',
                },
              ]
            : [
                { label: isAr ? 'الموظفون المخصصون (معاينة)' : 'Preview Templates', value: AI_EMPLOYEE_TRACES.length },
                {
                  label: isAr ? 'بانتظار الاعتماد (معاينة)' : 'Preview Pending',
                  value: AI_EMPLOYEE_TRACES.filter((t) => t.executionStatus === 'PENDING_APPROVAL').length,
                  tone: 'warning',
                },
                {
                  label: isAr ? 'يتطلب مراجعة (معاينة)' : 'Preview Review',
                  value: AI_EMPLOYEE_TRACES.filter((t) => t.executionStatus === 'REVIEW_REQUIRED').length,
                  tone: 'brand',
                },
                {
                  label: isAr ? 'عمليات منفذة تلقائياً' : 'Autonomous Postings',
                  value: 0,
                  sublabel: isAr ? 'معطل بحكم السياسة' : 'Blocked by policy',
                  tone: 'positive',
                },
              ]
        }
      />

      {isAuthenticated && canReadAudit && (
        <Card
          title={isAr ? 'سجل عمليات الذكاء الاصطناعي المحفوظ' : 'Persisted AI Operation Log'}
          subtitle={
            isAr
              ? 'عمليات OCR والتصنيف الفعلية المسجلة في سجل التدقيق — أحدث 25 عملية'
              : 'Actual logged OCR extraction and classification operations from the tenant audit trail (latest 25)'
          }
          padding="none"
        >
          {aiLogs === null ? (
            <div className="px-4 py-3 text-xs text-[var(--color-text-muted)]">{isAr ? 'جارٍ التحميل…' : 'Loading…'}</div>
          ) : aiLogs.length === 0 ? (
            <div className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
              {isAr ? 'لا توجد عمليات ذكاء اصطناعي مسجلة بعد.' : 'No AI operations logged yet for this tenant.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                    <th className="py-2 px-4 text-start">{isAr ? 'الوقت' : 'Timestamp'}</th>
                    <th className="py-2 px-4 text-start">{isAr ? 'العملية' : 'Operation'}</th>
                    <th className="py-2 px-4 text-start">{isAr ? 'النموذج' : 'Model'}</th>
                    <th className="py-2 px-4 text-start">{isAr ? 'قرار الجدار الناري' : 'Firewall'}</th>
                    <th className="py-2 px-4 text-end">{isAr ? 'أدنى ثقة' : 'Min Confidence'}</th>
                    <th className="py-2 px-4 text-end">{isAr ? 'زمن الاستجابة' : 'Latency'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {aiLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                      <td className="py-2 px-4 font-mono whitespace-nowrap">{String(log.created_at || '').replace('T', ' ').slice(0, 19)}</td>
                      <td className="py-2 px-4 font-mono font-semibold">{log.operation_type}</td>
                      <td className="py-2 px-4">{log.model_id || '—'}</td>
                      <td className="py-2 px-4">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[10px] font-mono">
                          {log.firewall_decision || '—'}
                        </span>
                      </td>
                      <td className="py-2 px-4 text-end font-mono">{log.min_confidence != null ? `${Math.round(Number(log.min_confidence) * 100)}%` : '—'}</td>
                      <td className="py-2 px-4 text-end font-mono">{log.latency_ms != null ? `${log.latency_ms}ms` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {isAuthenticated && (
        <div className="text-[11px] font-medium text-[var(--color-text-muted)] px-1">
          {isAr
            ? 'قوالب إشراف مرجعية توضيحية (ليست صفوف عمل حية).'
            : 'Illustrative supervision templates below (not live operational queues).'}
        </div>
      )}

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

      {isAuthenticated && (
        <div className="text-[11px] text-[var(--color-text-muted)]">
          {isAr
            ? 'سيناريوهات إشرافية توضيحية — راجع السجل المحفوظ أعلاه للعمليات الفعلية.'
            : 'Illustrative supervision scenarios — see the persisted operation log above for actual logged AI activity.'}
        </div>
      )}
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
