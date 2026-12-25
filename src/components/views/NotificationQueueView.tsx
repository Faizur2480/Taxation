import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Send,
  Clock,
  MessageSquare,
  FileText,
  Scale,
  FolderOpen,
  DollarSign,
  Cpu,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { NotificationQueueService } from '../../../packages/notifications/src/index';
import { NotificationCategory, NotificationUrgency } from '../../../packages/notifications/src/types';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

interface NotificationQueueViewProps {
  selectedCountry?: GCCCountry | 'ALL';
  currentLang: Language;
}

export const NotificationQueueView: React.FC<NotificationQueueViewProps> = ({
  selectedCountry = 'ALL',
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { apiFetch, isAuthenticated } = useWorkspace();
  const notifService = NotificationQueueService.getInstance();

  const [category, setCategory] = useState<NotificationCategory>('WHT_ISSUE');
  const [urgency, setUrgency] = useState<NotificationUrgency>('HIGH');
  const [recipient, setRecipient] = useState<string>('ALL_TENANT');
  const [customDeepLink, setCustomDeepLink] = useState<string>('myapp://transactions/tx-qa-101?action=precheck');
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [isLiveApi, setIsLiveApi] = useState<boolean>(false);

  const [enqueuedJobs, setEnqueuedJobs] = useState<Array<{
    jobId: string;
    category: NotificationCategory;
    urgency: NotificationUrgency;
    title: string;
    deepLink: string;
    status: 'DELIVERED' | 'QUEUED' | 'RETRYING' | 'FAILED';
    timestamp: string;
  }>>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setDispatchError(null);
    apiFetch('/api/v1/e2e/notifications')
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok || !json?.success) {
          setIsLiveApi(false);
          setEnqueuedJobs([]);
          setDispatchError(json?.error?.message || (isArabic ? 'تعذر تحميل التنبيهات.' : 'Failed to load notifications.'));
          return;
        }
        setIsLiveApi(true);
        const mapped = (json.data?.notifications || []).map((n: any) => ({
          jobId: n.id,
          category: (n.category || 'APPROVAL_REQUEST') as NotificationCategory,
          urgency: (n.urgency || 'NORMAL') as NotificationUrgency,
          title: isArabic && n.titleAr ? n.titleAr : n.titleEn,
          deepLink: n.deepLink || 'myapp://alerts',
          status: (n.status || 'QUEUED') as 'DELIVERED' | 'QUEUED' | 'RETRYING' | 'FAILED',
          timestamp: n.createdAt ? new Date(n.createdAt).toLocaleString() : '',
        }));
        setEnqueuedJobs(mapped);
      })
      .catch(() => {
        if (!active) return;
        setIsLiveApi(false);
        setEnqueuedJobs([]);
        setDispatchError(isArabic ? 'خطأ في الاتصال بالخادم.' : 'Network error loading notifications.');
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, apiFetch, isArabic]);

  const handleDispatchJob = async () => {
    setDispatchError(null);
    const titleEn = `Automated ${category.replace(/_/g, ' ')} Alert for ${selectedCountry === 'ALL' ? 'GCC Regional' : selectedCountry}`;
    if (isAuthenticated) {
      try {
        const res = await apiFetch('/api/v1/e2e/notifications/dispatch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': `ui-${category}-${Date.now()}`,
          },
          body: JSON.stringify({
            recipientUserId: recipient || 'ALL_TENANT',
            category,
            urgency,
            titleEn,
            titleAr: 'تنبيه آلي للالتزام الضريبي',
            messageEn: `Scheduled task requiring review on ${customDeepLink}`,
            messageAr: 'مهمة مجدولة تتطلب المراجعة',
            deepLink: customDeepLink,
            channels: ['IN_APP'],
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          setDispatchError(json?.error?.message || 'Unable to dispatch notification.');
          return;
        }
        setIsLiveApi(true);
        setEnqueuedJobs((prev) => [
          {
            jobId: json.data.id,
            category,
            urgency,
            title: titleEn,
            deepLink: customDeepLink,
            status: json.data.status || 'DELIVERED',
            timestamp: 'Just now',
          },
          ...prev,
        ]);
        return;
      } catch {
        setDispatchError('Network error while dispatching notification.');
        return;
      }
    }

    const job = notifService.enqueue({
      notificationId: `notif-${Date.now()}`,
      tenantId: 'preview-local',
      recipientUserId: recipient,
      category,
      urgency,
      titleEn,
      titleAr: 'تنبيه آلي للالتزام الضريبي',
      messageEn: `Scheduled task requiring review on ${customDeepLink}`,
      messageAr: 'مهمة مجدولة تتطلب المراجعة',
      deepLink: customDeepLink,
      channels: ['IN_APP'],
    });

    setEnqueuedJobs((prev) => [
      {
        jobId: job.jobId,
        category,
        urgency,
        title: job.payload.titleEn,
        deepLink: customDeepLink,
        status: 'DELIVERED',
        timestamp: 'Local preview',
      },
      ...prev,
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isArabic ? 'قائمة الإشعارات والروابط العميقة' : 'Notification Queue & Dispatch Log'}</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isArabic
              ? 'إدارة إشعارات النظام غير المتزامنة وإعادة المحاولة وعزل المستأجرين'
              : 'Tenant-isolated notification categories, idempotent dispatch, and delivery history'}
          </p>
        </div>

        <span className="px-2.5 py-1 rounded bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] text-[11px] font-mono font-medium flex items-center gap-1.5 self-start md:self-auto">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{isLiveApi ? 'LIVE SQLITE QUEUE' : 'PREVIEW MODE'}</span>
        </span>
      </div>
      {dispatchError && (
        <div className="p-3 rounded-lg bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs">
          {dispatchError}
        </div>
      )}

      {/* 9 Category Support Banner */}
      <Card title={isArabic ? 'فئات الإشعارات المدعومة' : '9 Canonical Notification Categories'}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 text-center text-xs pt-1">
          {[
            { id: 'TAX_DEADLINE', label: 'Tax Deadlines', Icon: Clock },
            { id: 'WHT_ISSUE', label: 'WHT Issues', Icon: DollarSign },
            { id: 'VAT_ISSUE', label: 'VAT Issues', Icon: FileText },
            { id: 'HIGH_RISK_TRANSACTION', label: 'High-Risk Tx', Icon: AlertTriangle },
            { id: 'MISSING_DOCUMENT', label: 'Missing Docs', Icon: FolderOpen },
            { id: 'CONTRACT_REVIEW', label: 'Contract Tax', Icon: MessageSquare },
            { id: 'APPROVAL_REQUEST', label: 'Approvals', Icon: CheckCircle2 },
            { id: 'REGULATORY_CHANGE', label: 'Reg Changes', Icon: Scale },
            { id: 'AI_PROCESSING_COMPLETE', label: 'AI Complete', Icon: Cpu },
          ].map((cat) => (
            <div
              key={cat.id}
              className="p-2.5 rounded-[var(--radius-standard)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-col items-center justify-center gap-1.5"
            >
              <cat.Icon className="w-4 h-4 text-[var(--color-accent-primary)]" />
              <span className="text-[10px] font-medium text-[var(--color-text-primary)] leading-tight">{cat.label}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Sandbox & Delivery Ledger Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Enqueue Sandbox (Col 1-5) */}
        <div className="lg:col-span-5 space-y-4">
          <Card title={isArabic ? 'إرسال مهمة إشعار جديدة' : 'Enqueue Notification Sandbox'}>
            <div className="space-y-3 text-xs pt-1">
              <div>
                <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                  Notification Category:
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-semibold"
                >
                  <option value="WHT_ISSUE">WHT Issue (Missing TRC / Deductions)</option>
                  <option value="VAT_ISSUE">VAT Issue (Reverse Charge Omission)</option>
                  <option value="TAX_DEADLINE">Statutory Filing Deadline</option>
                  <option value="HIGH_RISK_TRANSACTION">High-Risk Cross-Border Transaction</option>
                  <option value="APPROVAL_REQUEST">Executive Approval Required</option>
                  <option value="REGULATORY_CHANGE">New Regulatory Gazette Published</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                    Urgency:
                  </label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as any)}
                    className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-bold"
                  >
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                    Recipient User:
                  </label>
                  <input
                    type="text"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                  Target Deep Link (Mobile Scheme):
                </label>
                <input
                  type="text"
                  value={customDeepLink}
                  onChange={(e) => setCustomDeepLink(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-mono"
                />
              </div>

              <Button
                variant="primary"
                size="md"
                className="w-full mt-2"
                onClick={handleDispatchJob}
                leftIcon={<Send className="w-4 h-4" />}
              >
                Enqueue BullMQ Notification Job
              </Button>
            </div>
          </Card>
        </div>

        {/* Observable Delivery Stream (Col 6-12) */}
        <div className="lg:col-span-7 space-y-4">
          <Card title={isArabic ? 'سجل تسليم الإشعارات في طابور العمليات' : 'BullMQ Job Execution Ledger (Observable & Tenant-Safe)'}>
            <div className="space-y-2.5 text-xs max-h-[460px] overflow-y-auto pr-1">
              {enqueuedJobs.map((job, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-[var(--radius-large)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[var(--color-text-primary)]">{job.title}</div>
                      <div className="text-[11px] font-mono text-[var(--color-text-muted)] mt-0.5">
                        Job ID: {job.jobId} · {job.timestamp}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                        job.urgency === 'CRITICAL'
                          ? 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border-[var(--status-critical-border)]'
                          : 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border-[var(--status-success-border)]'
                      }`}
                    >
                      {job.urgency}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono p-2 rounded-[var(--radius-standard)] bg-[var(--color-surface)] border border-[var(--color-border)] gap-2">
                    <span className="text-[var(--color-accent-primary)] truncate max-w-sm">{job.deepLink}</span>
                    <span className="text-[var(--status-success-fg)] font-semibold flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" /> DELIVERED
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
