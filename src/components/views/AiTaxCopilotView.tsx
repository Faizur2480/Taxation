import React, { useState } from 'react';
import {
  Send,
  ShieldCheck,
  BookOpen,
  Copy,
  Check,
  AlertCircle,
  CheckCircle2,
  Play,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { AiRagOrchestratorService } from '../../../packages/ai-rag-orchestrator/src/index';
import {
  CopilotQueryResponse,
  TaggedResponseSegment,
  CitationItem,
  SuggestedActionItem,
} from '../../../packages/ai-rag-orchestrator/src/types';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';

interface AiTaxCopilotViewProps {
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  currentLang: Language;
}

type AssistantId = 'onboarding' | 'document' | 'accounting' | 'tax' | 'compliance';

interface AssistantState {
  id: AssistantId;
  nameEn: string;
  nameAr: string;
  functionEn: string;
  functionAr: string;
  currentTaskEn: string;
  currentTaskAr: string;
  status: 'active' | 'in_review' | 'pending' | 'overdue';
  statusLabel: string;
  lastActivity: string;
  attentionEn: string;
  attentionAr: string;
  defaultQuery: string;
}

const INITIAL_ASSISTANTS: AssistantState[] = [
  {
    id: 'onboarding',
    nameEn: 'Client Onboarding',
    nameAr: 'تأهيل العملاء',
    functionEn: 'KYC, CR, and tax registration validation',
    functionAr: 'التحقق من السجل التجاري والتسجيل الضريبي',
    currentTaskEn: 'Checklist verification for 2 draft clients',
    currentTaskAr: 'التحقق من قائمة مستندات عميلين',
    status: 'active',
    statusLabel: 'IDLE',
    lastActivity: '12m ago',
    attentionEn: 'None',
    attentionAr: 'لا يوجد',
    defaultQuery: 'List required KYC, CR, and tax registration documents for onboarding a new UAE LLC client.',
  },
  {
    id: 'document',
    nameEn: 'Document Processing',
    nameAr: 'معالجة المستندات',
    functionEn: 'OCR field extraction and XML evidence check',
    functionAr: 'استخراج الحقول والتحقق من الفواتير الإلكترونية',
    currentTaskEn: 'ZATCA Phase 2 invoice batch validation',
    currentTaskAr: 'التحقق من دفعة فواتير المرحلة الثانية',
    status: 'in_review',
    statusLabel: 'REVIEW_REQUIRED',
    lastActivity: '4m ago',
    attentionEn: '1 low-confidence TRN field',
    attentionAr: 'حقل رقم ضريبي يحتاج مراجعة',
    defaultQuery: 'Verify required invoice fields and ZATCA Phase 2 XML evidence before posting.',
  },
  {
    id: 'accounting',
    nameEn: 'Accounting',
    nameAr: 'المحاسبة',
    functionEn: 'Journal drafting and trial balance checks',
    functionAr: 'إعداد مسودات القيود وفحص ميزان المراجعة',
    currentTaskEn: 'Foreign service WHT accrual entry draft',
    currentTaskAr: 'مسودة قيد استحقاق ضريبة الاستقطاع',
    status: 'pending',
    statusLabel: 'PENDING_APPROVAL',
    lastActivity: '9m ago',
    attentionEn: '1 journal awaiting approval',
    attentionAr: 'قيد واحد بانتظار الاعتماد',
    defaultQuery: 'Draft a balanced double-entry journal for a 100,000 SAR foreign technical service invoice with 5% WHT.',
  },
  {
    id: 'tax',
    nameEn: 'Tax Analysis',
    nameAr: 'التحليل الضريبي',
    functionEn: 'Statutory citation retrieval and rule lookup',
    functionAr: 'استرجاع المراجع النظامية والقواعد الضريبية',
    currentTaskEn: 'Cross-border WHT and DTT eligibility check',
    currentTaskAr: 'فحص ضريبة الاستقطاع واتفاقيات الازدواج',
    status: 'active',
    statusLabel: 'READY',
    lastActivity: '2m ago',
    attentionEn: 'None',
    attentionAr: 'لا يوجد',
    defaultQuery: 'What should I check before paying this foreign vendor in Saudi Arabia?',
  },
  {
    id: 'compliance',
    nameEn: 'Compliance',
    nameAr: 'الامتثال',
    functionEn: 'Deadline monitoring and control exceptions',
    functionAr: 'متابعة المواعيد النظامية والاستثناءات',
    currentTaskEn: '45-day GCC filing window audit',
    currentTaskAr: 'مراجعة نافذة الإقرارات خلال 45 يوماً',
    status: 'overdue',
    statusLabel: 'ATTENTION',
    lastActivity: '1m ago',
    attentionEn: '2 filings due within 7 days',
    attentionAr: 'إقراران يستحقان خلال 7 أيام',
    defaultQuery: 'Summarize upcoming GCC tax filing deadlines and overdue controls.',
  },
];

const STANDARD_QUERIES = [
  'What should I check before paying this foreign vendor in Saudi Arabia?',
  'Show my biggest tax risks across GCC entities.',
  'Explain the UAE Corporate Tax Qualifying Free Zone Person (QFZP) 0% rules.',
  'Why was transaction tx-qa-101 flagged for withholding tax?',
  'Summarize our consolidated GCC tax exposure.',
];

export const AiTaxCopilotView: React.FC<AiTaxCopilotViewProps> = ({
  selectedCountry = 'ALL',
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const aiService = AiRagOrchestratorService.getInstance();

  const [assistants, setAssistants] = useState<AssistantState[]>(INITIAL_ASSISTANTS);
  const [selectedId, setSelectedId] = useState<AssistantId>('tax');
  const [queryInput, setQueryInput] = useState<string>(INITIAL_ASSISTANTS[3].defaultQuery);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [runs, setRuns] = useState<Array<{
    id: string;
    assistantName: string;
    query: string;
    timestamp: string;
    response: CopilotQueryResponse;
  }>>([]);

  const selectedAssistant = assistants.find((a) => a.id === selectedId) || assistants[0];

  const handleSelectAssistant = (assistant: AssistantState) => {
    setSelectedId(assistant.id);
    setQueryInput(assistant.defaultQuery);
    setErrorMsg(null);
  };

  const executeQuery = async (textToRun: string) => {
    if (!textToRun.trim() || isRunning) return;
    setErrorMsg(null);
    setIsRunning(true);

    const targetId = selectedId;
    const nowLabel = new Date().toISOString().replace('T', ' ').slice(11, 19);

    setAssistants((prev) =>
      prev.map((a) =>
        a.id === targetId
          ? { ...a, status: 'pending', statusLabel: 'PROCESSING', currentTaskEn: textToRun.slice(0, 60), currentTaskAr: textToRun.slice(0, 60) }
          : a
      )
    );

    try {
      const response = await aiService.orchestrate({
        query: textToRun,
        tenantId: 'tnt-gcc-holding-01',
        userId: 'usr-tax-lead',
        jurisdiction: selectedCountry === 'ALL' ? 'SA' : (selectedCountry as any),
      });

      const needsApproval = (response.suggestedActions?.length || 0) > 0;

      setAssistants((prev) =>
        prev.map((a) =>
          a.id === targetId
            ? {
                ...a,
                status: needsApproval ? 'in_review' : 'active',
                statusLabel: needsApproval ? 'REVIEW_REQUIRED' : 'COMPLETED',
                lastActivity: nowLabel,
                attentionEn: needsApproval ? `${response.suggestedActions.length} approval required` : 'None',
                attentionAr: needsApproval ? `${response.suggestedActions.length} اعتماد مطلوب` : 'لا يوجد',
              }
            : a
        )
      );

      setRuns((prev) => [
        {
          id: `run-${Date.now()}`,
          assistantName: isArabic ? selectedAssistant.nameAr : selectedAssistant.nameEn,
          query: textToRun,
          timestamp: nowLabel,
          response,
        },
        ...prev,
      ]);
    } catch (err: any) {
      const msg = err?.message || 'Execution failed.';
      setErrorMsg(msg);
      setAssistants((prev) =>
        prev.map((a) =>
          a.id === targetId
            ? {
                ...a,
                status: 'overdue',
                statusLabel: 'ERROR',
                lastActivity: nowLabel,
                attentionEn: msg.slice(0, 48),
                attentionAr: msg.slice(0, 48),
              }
            : a
        )
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const attentionCount = assistants.filter(
    (a) => a.status === 'in_review' || a.status === 'pending' || a.status === 'overdue'
  ).length;

  return (
    <div className="space-y-4">
      {/* Operational Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
        <div>
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)] tracking-tight">
            {isArabic ? 'عمليات المساعدين الآليين' : 'AI Operations & Statutory Queries'}
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isArabic
              ? 'حالة المهام الحالية، آخر نشاط، الأخطاء، وطلبات الاعتماد المطلوبة'
              : 'Assigned functions, processing statuses, last activity, errors, and approval queue'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
            {assistants.length} {isArabic ? 'مساعدين' : 'Assistants'}
          </span>
          <span className="px-2.5 py-1 rounded border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]">
            {attentionCount} {isArabic ? 'تتطلب مراجعة' : 'Require Attention'}
          </span>
        </div>
      </div>

      {/* Required Structured Operations Table */}
      <Card
        title={isArabic ? 'سجل المساعدين الآليين' : 'Assistant Status Register'}
        subtitle={isArabic ? 'اختر مساعداً لتنفيذ استعلام أو فحص مخرجاته' : 'Select a row to load its task into the execution panel'}
        padding="none"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <th className="px-3.5 py-2.5 text-start">{isArabic ? 'اسم المساعد' : 'Assistant Name'}</th>
                <th className="px-3.5 py-2.5 text-start">{isArabic ? 'الوظيفة المسندة' : 'Assigned Function'}</th>
                <th className="px-3.5 py-2.5 text-start">{isArabic ? 'المهمة الحالية' : 'Current Task'}</th>
                <th className="px-3.5 py-2.5 text-start">{isArabic ? 'حالة المعالجة' : 'Processing Status'}</th>
                <th className="px-3.5 py-2.5 text-start">{isArabic ? 'آخر نشاط' : 'Last Activity'}</th>
                <th className="px-3.5 py-2.5 text-start">{isArabic ? 'الأخطاء والاعتمادات' : 'Errors & Approvals'}</th>
                <th className="px-3.5 py-2.5 text-end">{isArabic ? 'تحديد' : 'Select'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {assistants.map((a) => {
                const isSelected = a.id === selectedId;
                return (
                  <tr
                    key={a.id}
                    onClick={() => handleSelectAssistant(a)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[var(--color-accent-soft)]'
                        : 'hover:bg-[var(--color-surface-elevated)]'
                    }`}
                  >
                    <td className="px-3.5 py-2.5 font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                      {isArabic ? a.nameAr : a.nameEn}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--color-text-secondary)] max-w-[220px]">
                      {isArabic ? a.functionAr : a.functionEn}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--color-text-primary)] max-w-[220px] truncate">
                      {isArabic ? a.currentTaskAr : a.currentTaskEn}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <StatusBadge size="compact" status={a.status} label={a.statusLabel} />
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                      {a.lastActivity}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] ${
                          a.status === 'overdue'
                            ? 'text-[var(--status-critical-fg)] font-medium'
                            : a.status === 'in_review' || a.status === 'pending'
                            ? 'text-[var(--status-warning-fg)] font-medium'
                            : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        {isArabic ? a.attentionAr : a.attentionEn}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-end whitespace-nowrap">
                      <span className="text-[11px] font-medium text-[var(--color-accent-primary)]">
                        {isSelected ? (isArabic ? 'محدد' : 'Active') : (isArabic ? 'اختيار' : 'Select')}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Execution Panel & Output Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          <Card
            title={isArabic ? `تنفيذ مهمة — ${selectedAssistant.nameAr}` : `Task Execution — ${selectedAssistant.nameEn}`}
            subtitle={isArabic ? selectedAssistant.functionAr : selectedAssistant.functionEn}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeQuery(queryInput);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                  {isArabic ? 'نص الاستعلام أو الفحص' : 'Query / Check Input'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder={
                      isArabic
                        ? 'أدخل استفساراً ضريبياً أو محاسبياً...'
                        : 'Enter tax, WHT, VAT, accounting, or compliance query...'
                    }
                    className="flex-1 px-3 py-2 text-xs rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isRunning || !queryInput.trim()}
                    leftIcon={<Send className="w-3.5 h-3.5 rtl:rotate-180" />}
                  >
                    {isRunning ? (isArabic ? 'جاري التنفيذ' : 'Running') : (isArabic ? 'تنفيذ' : 'Execute')}
                  </Button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-md border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>
          </Card>

          {/* Structured Execution Output Log */}
          <Card
            title={isArabic ? 'سجل المخرجات والتحقق' : 'Execution Output Log'}
            subtitle={isArabic ? 'المخرجات النظامية والمراجع القانونية والإجراءات المطلوبة' : 'Structured output, statutory citations, and pending approval actions'}
          >
            {runs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                {isArabic
                  ? 'لا توجد عمليات منفذة في هذه الجلسة. اضغط تنفيذ لتشغيل الاستعلام المحدد.'
                  : 'No executions recorded in this session. Submit a query above to retrieve citations and control checks.'}
              </div>
            ) : (
              <div className="space-y-4">
                {runs.map((run) => (
                  <div
                    key={run.id}
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] overflow-hidden text-xs"
                  >
                    <div className="px-3.5 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                          {run.assistantName}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
                          {run.timestamp}
                        </span>
                        {run.response.intent && (
                          <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border border-[var(--status-info-border)]">
                            {run.response.intent}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(run.id, run.response.summaryText)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                        title="Copy Output"
                      >
                        {copiedKey === run.id ? (
                          <Check className="w-3.5 h-3.5 text-[var(--color-success)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="p-3.5 space-y-3">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                          {isArabic ? 'المدخل' : 'Input'}
                        </div>
                        <div className="text-[var(--color-text-secondary)]">{run.query}</div>
                      </div>

                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                          {isArabic ? 'المخرج' : 'Output'}
                        </div>
                        <div className="text-[var(--color-text-primary)] whitespace-pre-line leading-relaxed">
                          {run.response.summaryText}
                        </div>
                      </div>

                      {run.response.taggedSegments && run.response.taggedSegments.length > 0 && (
                        <div className="pt-2 border-t border-[var(--color-border)]">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                            {isArabic ? 'تصنيف البنود' : 'Traceability Segments'}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {run.response.taggedSegments.map((seg: TaggedResponseSegment, idx: number) => (
                              <div
                                key={idx}
                                className="p-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)]"
                              >
                                <span className="inline-block px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold mb-1 bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)] border border-[var(--status-neutral-border)]">
                                  {seg.tag}
                                </span>
                                <div className="text-[11px] text-[var(--color-text-primary)]">{seg.text}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {run.response.citations && run.response.citations.length > 0 && (
                        <div className="pt-2 border-t border-[var(--color-border)]">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            <span>{isArabic ? 'المراجع النظامية' : 'Statutory Citations'}</span>
                          </div>
                          <div className="space-y-1">
                            {run.response.citations.map((c: CitationItem, idx: number) => (
                              <div
                                key={idx}
                                className="px-2.5 py-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[11px] text-[var(--color-text-secondary)]"
                              >
                                <strong className="text-[var(--color-text-primary)]">{c.title}</strong> ({c.articleCitation})
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {run.response.suggestedActions && run.response.suggestedActions.length > 0 && (
                        <div className="pt-2 border-t border-[var(--color-border)]">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--status-warning-fg)] mb-1.5 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{isArabic ? 'إجراءات تتطلب اعتماداً' : 'Actions Requiring Approval'}</span>
                          </div>
                          <div className="space-y-1">
                            {run.response.suggestedActions.map((act: SuggestedActionItem, idx: number) => (
                              <div
                                key={idx}
                                className="px-2.5 py-1.5 rounded border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] flex items-center justify-between gap-2"
                              >
                                <span className="text-[11px] text-[var(--color-text-primary)] font-medium">{act.title}</span>
                                <span className="text-[10px] font-mono text-[var(--status-warning-fg)] font-semibold shrink-0">
                                  APPROVAL REQUIRED
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Standard Checks & Guardrails */}
        <div className="lg:col-span-4 space-y-4">
          <Card title={isArabic ? 'استعلامات قياسية' : 'Standard Checks'} padding="none">
            <div className="divide-y divide-[var(--color-border)]">
              {STANDARD_QUERIES.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setQueryInput(q);
                    executeQuery(q);
                  }}
                  className="w-full px-3.5 py-2.5 text-start text-xs text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="line-clamp-2">{q}</span>
                  <Play className="w-3 h-3 text-[var(--color-accent-primary)] shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </Card>

          <Card title={isArabic ? 'ضوابط التشغيل' : 'Control Boundaries'}>
            <div className="space-y-2.5 text-xs">
              <div className="p-2.5 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                <div className="font-semibold text-[var(--color-text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-success)]" />
                  <span>{isArabic ? 'فصل الحسابات الحتمية' : 'Deterministic Rate Engine'}</span>
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)] mt-1">
                  {isArabic
                    ? 'تُنفّذ جميع الحسابات الضريبية عبر محركات القواعد الحتمية.'
                    : 'Tax rates and amounts execute solely on deterministic rule engines.'}
                </div>
              </div>

              <div className="p-2.5 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                <div className="font-semibold text-[var(--color-text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-success)]" />
                  <span>{isArabic ? 'موافقة مهنية إلزامية' : 'Mandatory Human Sign-Off'}</span>
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)] mt-1">
                  {isArabic
                    ? 'لا تُرحّل القيود أو الإقرارات آلياً دون اعتماد بشري.'
                    : 'No journal entries or tax filings post automatically without sign-off.'}
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
