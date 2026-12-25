import React, { useEffect, useMemo, useState } from 'react';
import * as echarts from 'echarts';
import {
  Building2,
  FileText,
  ShieldCheck,
  Calendar,
  DollarSign,
  Download,
  Upload,
  Send,
  AlertCircle,
  CheckCircle2,
  Lock,
  Clock,
  ExternalLink,
  MessageSquare,
  FileCheck,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { CountryFlagIcon } from '../country';
import { Button } from '../../../packages/design-system/src/components/Button';
import { ConsultancyClient, ConsultancyUserPersona } from '../../types/rbac';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { Language } from '../../i18n/translations';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { COLOR_TOKENS, getChartPalette } from '../../../packages/design-system/src/tokens/colors';

interface ClientPortalViewProps {
  client: ConsultancyClient;
  persona: ConsultancyUserPersona;
  currentLang: Language;
}

export const ClientPortalView: React.FC<ClientPortalViewProps> = ({
  client,
  persona,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isDark } = useTheme();
  const { isAuthenticated, authUser, selectedEntity, apiFetch } = useWorkspace();
  const isReadOnlyLive = isAuthenticated && (authUser?.role === 'CLIENT_USER' || authUser?.role === 'AUDITOR');
  const countryCode = (isAuthenticated && selectedEntity?.countryCode
    ? selectedEntity.countryCode
    : client.country) as keyof typeof GCC_COUNTRY_CONFIGS;
  const countryConfig = GCC_COUNTRY_CONFIGS[countryCode] || GCC_COUNTRY_CONFIGS[client.country];

  const [activeTab, setActiveTab] = useState<'overview' | 'tax_returns' | 'documents' | 'service_requests'>('overview');
  const [liveDocs, setLiveDocs] = useState<any[]>([]);
  const [liveObligations, setLiveObligations] = useState<any[]>([]);
  const [liveInvoices, setLiveInvoices] = useState<any[]>([]);
  const [requestText, setRequestText] = useState('');
  const [requestType, setRequestType] = useState('TAX_ADVISORY');
  const [requestsList, setRequestsList] = useState([
    {
      id: 'REQ-2026-081',
      title: 'FY2026 Withholding Tax Treaty Relief Confirmation (UK Remittance)',
      type: 'WHT Treaty Exemption',
      date: '2026-10-24',
      status: 'UNDER_REVIEW_BY_LEAD',
      assignedLead: 'Ahmed Al-Ghamdi (Tax Consultant)',
    },
    {
      id: 'REQ-2026-049',
      title: 'ZATCA Phase 2 E-Invoicing Cryptographic Stamp Audit Renewal',
      type: 'E-Invoicing Compliance',
      date: '2026-10-12',
      status: 'COMPLETED_APPROVED',
      assignedLead: 'Tariq Al-Harbi (Practice Manager)',
    },
  ]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    Promise.all([
      apiFetch('/api/v1/e2e/documents').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      apiFetch('/api/v1/e2e/compliance/obligations').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      apiFetch('/api/v1/e2e/practice/invoices').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([docs, obl, inv]) => {
      if (!active) return;
      setLiveDocs(Array.isArray(docs?.data) ? docs.data : []);
      setLiveObligations(Array.isArray(obl?.data) ? obl.data : []);
      setLiveInvoices(
        Array.isArray(inv?.data?.invoices)
          ? inv.data.invoices
          : Array.isArray(inv?.data)
            ? inv.data
            : []
      );
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, apiFetch]);

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestText.trim()) return;

    setRequestsList((prev) => [
      {
        id: `REQ-2026-${(typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 6) : String(Date.now()).slice(-6)).toUpperCase()}`,
        title: requestText,
        type: requestType,
        date: new Date().toISOString().split('T')[0],
        status: 'SUBMITTED_PENDING_TRIAGE',
        assignedLead: 'Consultancy Tax Practice Team',
      },
      ...prev,
    ]);
    setRequestText('');
  };

  const chartPalette = useMemo(() => getChartPalette(isDark), [isDark]);

  const clientStatusDonutOption = useMemo<echarts.EChartsOption>(() => {
    const sourceItems = isAuthenticated
      ? liveObligations.map((o) => ({ status: String(o.status || '').toUpperCase() }))
      : requestsList;
    const completed = sourceItems.filter((r) =>
      r.status.includes('COMPLETED') || r.status === 'FILED' || r.status === 'PAID_SETTLED'
    ).length;
    const review = sourceItems.filter((r) =>
      r.status.includes('REVIEW') || r.status === 'PREPARED'
    ).length;
    const pending = Math.max(0, sourceItems.length - completed - review);
    return {
      tooltip: { trigger: 'item', backgroundColor: chartPalette.tooltipBg, borderColor: chartPalette.tooltipBorder, borderWidth: 1, textStyle: { color: chartPalette.tooltipText, fontSize: 11.5 } },
      legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: { color: chartPalette.axis, fontSize: 10.5 } },
      series: [{
        type: 'pie',
        radius: ['48%', '72%'],
        center: ['50%', '42%'],
        label: { show: false },
        itemStyle: { borderColor: isDark ? COLOR_TOKENS.palette.dark.surface : COLOR_TOKENS.palette.light.surface, borderWidth: 2 },
        data: [
          { value: completed, name: isArabic ? 'مكتمل' : 'Completed', itemStyle: { color: chartPalette.positive } },
          { value: review, name: isArabic ? 'قيد المراجعة' : 'Under Review', itemStyle: { color: chartPalette.secondary } },
          { value: pending, name: isArabic ? 'بانتظار الفرز' : 'Submitted', itemStyle: { color: chartPalette.primary } },
        ].filter((d) => d.value > 0),
      }],
    };
  }, [isAuthenticated, liveObligations, requestsList, isDark, isArabic, chartPalette]);

  const clientFilingsBarOption = useMemo<echarts.EChartsOption>(() => {
    const mods = client.taxTypes && client.taxTypes.length > 0 ? client.taxTypes : ['VAT', 'CIT', 'WHT'];
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: chartPalette.tooltipBg, borderColor: chartPalette.tooltipBorder, borderWidth: 1, textStyle: { color: chartPalette.tooltipText, fontSize: 11.5 } },
      grid: { left: 10, right: 10, top: 18, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: mods, axisLabel: { color: chartPalette.axis, fontSize: 11, fontWeight: 600 }, axisTick: { show: false } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: { color: chartPalette.axis, fontSize: 10.5 }, splitLine: { lineStyle: { color: chartPalette.grid } } },
      series: [{
        name: isArabic ? 'إقرارات سنوية' : 'Annual Filings',
        type: 'bar',
        barMaxWidth: 28,
        itemStyle: { color: chartPalette.primary, borderRadius: [3, 3, 0, 0] },
        data: mods.map((m) => (m === 'WHT' ? 12 : m === 'VAT' ? 4 : 1)),
      }],
    };
  }, [client.taxTypes, isArabic, chartPalette]);

  return (
    <div className="space-y-6">
      {/* Client Header */}
      <div className="p-5 sm:p-6 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--color-accent-primary)]/10 border border-[var(--color-accent-primary)]/20 flex items-center justify-center text-[var(--color-accent-primary)] shadow-sm shrink-0">
            <Building2 className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
                {isArabic ? client.nameAr : client.nameEn}
              </h2>
              <CountryFlagIcon code={countryConfig.countryCode} size="md" />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-secondary)] mt-1">
              <span>{isArabic ? 'السجل التجاري:' : 'CR Number:'} <strong className="font-mono text-[var(--color-text-primary)]">{client.commercialRegNumber}</strong></span>
              <span>•</span>
              <span>{isArabic ? 'الرقم الضريبي:' : 'TIN / TRN:'} <strong className="font-mono text-[var(--color-accent-primary)]">{client.tinOrTrn}</strong></span>
              <span>•</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                {client.status.replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>

        {/* Ethical Isolation Guarantee */}
        <div className="px-3 py-2 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[11px] text-[var(--color-text-secondary)] flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0" />
          <span>
            {isReadOnlyLive
              ? isArabic ? 'وصول عميل للقراءة فقط (بيانات الشركة فقط)' : 'Read-Only Client Portal (Scoped to your entity)'
              : isArabic ? 'وصول مقتصر على بيانات شركتك' : 'Scoped to your organization only'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-2 overflow-x-auto text-xs font-semibold">
        {[
          { id: 'overview', labelEn: 'Overview & Filings', labelAr: 'نظرة عامة والإقرارات' },
          { id: 'tax_returns', labelEn: 'Tax Returns & Certificates', labelAr: 'الإقرارات الضريبية والشهادات' },
          { id: 'documents', labelEn: 'Document Vault & Invoices', labelAr: 'خزينة الوثائق والفواتير' },
          { id: 'service_requests', labelEn: 'Advisory Requests & Consultations', labelAr: 'طلبات الاستشارة والخدمات' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
              activeTab === tab.id
                ? 'bg-[var(--color-accent-primary)] text-white shadow-2xs'
                : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            {isArabic ? tab.labelAr : tab.labelEn}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Statutory Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs space-y-1">
              <div className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase">
                {isArabic ? 'الهيئة الضريبية المعتمدة' : 'Competent Tax Authority'}
              </div>
              <div className="text-sm font-bold text-[var(--color-text-primary)]">{countryConfig.taxAuthorityShort}</div>
              <div className="text-[10px] text-[var(--color-text-muted)] font-mono">{countryConfig.electronicPortal}</div>
            </div>

            <div className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs space-y-1">
              <div className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase">
                {isArabic ? 'العملة الأساسية للحسابات' : 'Statutory Currency'}
              </div>
              <div className="text-sm font-bold text-[var(--color-accent-primary)]">
                {countryConfig.currency} ({countryConfig.currencySymbol})
              </div>
              <div className="text-[10px] text-[var(--color-text-muted)]">{countryConfig.countryNameEn}</div>
            </div>

            <div className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs space-y-1">
              <div className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase">
                {isArabic ? 'سجل الامتثال وسداد الضرائب' : 'Compliance Rating'}
              </div>
              <div className="text-sm font-bold text-[var(--color-success)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>100% On-Time</span>
              </div>
              <div className="text-[10px] text-[var(--color-text-muted)]">Zero Audit Penalties</div>
            </div>

            <div className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs space-y-1">
              <div className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase">
                {isArabic ? 'المستشار الضريبي المسؤول' : 'Assigned Lead Consultant'}
              </div>
              <div className="text-sm font-bold text-[var(--color-text-primary)]">Ahmed Al-Ghamdi</div>
              <div className="text-[10px] text-[var(--color-text-muted)]">Gulf Tax Advisory Practice</div>
            </div>
          </div>

          {/* Client-Scoped Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
              <div className="text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {isArabic ? 'حالة طلبات الاستشارة والإقرارات' : 'Advisory & Filing Status'}
              </div>
              <EChartsWrapper
                option={clientStatusDonutOption}
                height={185}
                ariaLabel="Client request status donut chart"
                isRTL={isArabic}
              />
            </div>

            <div className="lg:col-span-7 p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
              <div className="text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {isArabic ? 'التزامات الشركة حسب نوع الضريبة' : 'Client Tax Modules & Quarterly Filings'}
              </div>
              <EChartsWrapper
                option={clientFilingsBarOption}
                height={185}
                ariaLabel="Client annual filings by tax module bar chart"
                isRTL={isArabic}
              />
            </div>
          </div>

          {/* Upcoming Obligations for this client */}
          <Card
            title={isArabic ? 'الالتزامات الضريبية القادمة لشركتكم' : 'Upcoming Statutory Filings & Deadlines'}
            subtitle={isArabic ? 'متابعة مباشرة عبر فريق الاستشارات الضريبية' : 'Directly tracked and filed by your dedicated tax consultancy team'}
          >
            <div className="space-y-3">
              {(isAuthenticated && liveObligations.length > 0
                ? liveObligations.slice(0, 6).map((o) => ({
                    title: o.title || o.obligation_type || 'Statutory Filing',
                    authority: o.authority || countryConfig.taxAuthorityShort,
                    due: o.due_date || '—',
                    status: o.status || 'OPEN',
                    preparedBy: o.legal_entity_id || 'Assigned Tax Team',
                  }))
                : isAuthenticated
                  ? []
                  : [
                      {
                        title: `${countryConfig.countryCode} Q3 2026 VAT Return Submission`,
                        authority: countryConfig.taxAuthorityShort,
                        due: '2026-10-31',
                        status: 'READY_TO_FILE',
                        preparedBy: 'Ahmed Al-Ghamdi (Tax Consultant)',
                      },
                      {
                        title: 'Annual Income Tax & Zakat Declaration (FY2026)',
                        authority: countryConfig.taxAuthorityShort,
                        due: '2026-12-31',
                        status: 'WORKING_PAPERS_PREPARED',
                        preparedBy: 'Tariq Al-Harbi (Practice Manager)',
                      },
                      {
                        title: 'Withholding Tax (WHT) Monthly Return & Form 11',
                        authority: countryConfig.taxAuthorityShort,
                        due: '2026-11-15',
                        status: 'PENDING_FINAL_SIGN_OFF',
                        preparedBy: 'Ahmed Al-Ghamdi (Tax Consultant)',
                      },
                    ]
              ).map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <CountryFlagIcon code={countryConfig.countryCode} size="md" />
                    <div>
                      <div className="font-bold text-[var(--color-text-primary)]">{item.title}</div>
                      <div className="text-[11px] text-[var(--color-text-secondary)]">
                        {item.authority} • <span className="font-mono text-[var(--color-accent-primary)]">{item.preparedBy}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-end">
                      <div className="text-[10px] text-[var(--color-text-muted)] uppercase">Due Date</div>
                      <div className="font-mono font-bold text-[var(--color-text-primary)]">{item.due}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                      {String(item.status).replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              ))}
              {isAuthenticated && liveObligations.length === 0 && (
                <div className="p-4 text-center text-xs text-[var(--color-text-muted)]">
                  {isArabic ? 'لا توجد التزامات مسجلة لهذا الكيان حالياً.' : 'No live statutory obligations recorded for your scoped entity yet.'}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Tax Returns & Certificates */}
      {activeTab === 'tax_returns' && (
        <Card
          title={isArabic ? 'سجل الإقرارات والشهادات الضريبية الرسمية' : 'Official Tax Returns & Certificates'}
          subtitle={isArabic ? 'شهادات الإيداع، الرقم الضريبي، وبراءة الذمة الضريبية' : 'Official authority clearance certificates, tax returns, and signed audit letters'}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
                <tr>
                  <th className="py-2.5 px-3 text-start">Document / Filing Name</th>
                  <th className="py-2.5 px-3 text-start">Tax Authority</th>
                  <th className="py-2.5 px-3 text-start">Period</th>
                  <th className="py-2.5 px-3 text-start">Filing Reference No.</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]/50 text-[var(--color-text-primary)]">
                {[
                  {
                    name: 'ZATCA VAT Filing Acknowledgement (Q2 2026)',
                    authority: 'ZATCA',
                    period: 'Q2 2026',
                    ref: 'ZAT-VAT-2026-99182',
                    status: 'FILED_CONFIRMED',
                  },
                  {
                    name: 'Annual Tax & Zakat Clearance Certificate (1447H / 2025)',
                    authority: 'ZATCA',
                    period: 'FY 2025',
                    ref: 'CERT-ZAT-881920',
                    status: 'OFFICIAL_ACTIVE',
                  },
                  {
                    name: 'Transfer Pricing Local File Submission Receipt',
                    authority: 'ZATCA',
                    period: 'FY 2025',
                    ref: 'TP-LF-2025-1029',
                    status: 'SUBMITTED',
                  },
                ].map((doc, idx) => (
                  <tr key={idx} className="hover:bg-[var(--color-surface-elevated)]/40 transition-colors">
                    <td className="py-3 px-3 font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-[var(--color-accent-primary)]" />
                      <span>{doc.name}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[var(--color-text-secondary)]">{doc.authority}</td>
                    <td className="py-3 px-3 font-mono">{doc.period}</td>
                    <td className="py-3 px-3 font-mono text-[var(--color-accent-primary)] font-semibold">{doc.ref}</td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                        {doc.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-end">
                      <button
                        type="button"
                        disabled
                        title={isArabic ? 'تصدير PDF عبر الخادم غير متاح في هذه النسخة' : 'Server-side PDF export is not wired in this build'}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] font-semibold text-[11px] opacity-60 cursor-not-allowed"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isArabic ? 'PDF غير متاح' : 'PDF N/A'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 3: Documents & Invoices */}
      {activeTab === 'documents' && (
        <Card
          title={isArabic ? 'خزينة الوثائق والفواتير الإلكترونية' : 'Evidence Vault & Electronic Invoices'}
          subtitle={isArabic ? 'الوثائق الداعمة والفواتير' : 'Supporting documents and e-invoices'}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/30 space-y-3">
              <div className="font-bold text-xs text-[var(--color-text-primary)] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--color-accent-primary)]" />
                <span>{isReadOnlyLive ? (isArabic ? 'المستندات المشتركة (قراءة فقط)' : 'Shared Vault Documents (Read-Only)') : (isArabic ? 'رفع وثيقة داعمة' : 'Upload Document')}</span>
              </div>
              {isReadOnlyLive ? (
                <div className="space-y-2 text-xs">
                  {liveDocs.length === 0 ? (
                    <div className="p-4 rounded-lg border border-dashed border-[var(--color-border)] text-center text-[var(--color-text-muted)]">
                      {isArabic ? 'لا توجد مستندات مشاركة بعد.' : 'No documents shared for your entity yet.'}
                    </div>
                  ) : (
                    liveDocs.slice(0, 6).map((d) => (
                      <div key={d.id} className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{d.file_name}</div>
                          <div className="text-[10px] font-mono text-[var(--color-text-muted)]">{d.document_type}</div>
                        </div>
                        <span className="text-[10px] font-mono text-[var(--color-success)] shrink-0">{d.ocr_status || 'VERIFIED'}</span>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {isArabic
                      ? 'عقود أو فواتير أو قوائم مالية مدققة.'
                      : 'Contracts, invoices, or audited statements.'}
                  </p>
                  <div className="border-2 border-dashed border-[var(--color-border)] rounded-xl p-6 text-center text-xs text-[var(--color-text-muted)] bg-[var(--color-surface)] opacity-80">
                    <FileText className="w-8 h-8 mx-auto text-[var(--color-text-muted)] mb-2" />
                    <div className="font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'رفع الملفات غير متاح في بوابة المعاينة' : 'Direct upload unavailable in portal preview'}
                    </div>
                    <div className="text-[10px] mt-1">
                      {isArabic
                        ? 'استخدم صفحة معالجة المستندات لرفع الملفات الفعلية إلى الخزينة المشفرة.'
                        : 'Use Document Intelligence while signed in to upload real files to the encrypted vault.'}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/30 space-y-3">
              <div className="font-bold text-xs text-[var(--color-text-primary)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--color-success)]" />
                <span>{isArabic ? 'الفواتير المسجلة' : 'Scoped Invoices'}</span>
              </div>
              <div className="space-y-2 text-xs">
                {(isAuthenticated
                  ? liveInvoices.slice(0, 6).map((inv) => ({
                      no: inv.invoice_number || inv.id,
                      desc: inv.description || inv.client_id || 'Advisory invoice',
                      amt: `${inv.currency || countryConfig.currency} ${inv.total_decimal ?? inv.total_amount ?? '—'}`,
                      status: inv.status || 'ISSUED',
                    }))
                  : [
                      {
                        no: 'INV-2026-9018',
                        desc: 'Heavy Machinery Maintenance (Industrial)',
                        amt: `SAR 480,000`,
                        status: 'ZATCA Phase 2 Cleared',
                      },
                      {
                        no: 'INV-2026-9019',
                        desc: 'Petrochemical Raw Material Supply Batch 4',
                        amt: `SAR 1,250,000`,
                        status: 'ZATCA Phase 2 Cleared',
                      },
                    ]
                ).map((inv, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between"
                  >
                    <div>
                      <div className="font-mono font-bold text-[var(--color-text-primary)]">{inv.no}</div>
                      <div className="text-[11px] text-[var(--color-text-secondary)]">{inv.desc}</div>
                    </div>
                    <div className="text-end">
                      <div className="font-mono font-bold text-[var(--color-accent-primary)]">{inv.amt}</div>
                      <div className="text-[9px] font-mono text-[var(--color-success)] font-bold">{inv.status}</div>
                    </div>
                  </div>
                ))}
                {isAuthenticated && liveInvoices.length === 0 && (
                  <div className="p-4 text-center text-[var(--color-text-muted)]">
                    {isArabic ? 'لا توجد فواتير مسجلة حالياً.' : 'No live invoices recorded for your scoped entity yet.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Tab 4: Service Requests */}
      {activeTab === 'service_requests' && (
        <div className="space-y-4">
          {isReadOnlyLive ? (
            <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/40 text-xs text-[var(--color-text-secondary)]">
              {isArabic
                ? 'صلاحية حساب العميل الحالي للقراءة فقط. لتقديم طلبات جديدة، تواصل مع مدير الحساب المعين.'
                : 'Your CLIENT_USER session enforces read-only server authorization. Contact your assigned tax manager to open new advisory requests.'}
            </div>
          ) : (
            <Card
              title={isArabic ? 'طلب استشارة جديد' : 'New Advisory Request'}
              subtitle={isArabic ? 'يوجه مباشرة إلى فريق الحساب' : 'Routed to your account team'}
            >
              <form onSubmit={handleCreateRequest} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                      {isArabic ? 'عنوان الطلب أو موضوع الاستشارة' : 'Request Subject / Advisory Topic'}
                    </label>
                    <input
                      type="text"
                      value={requestText}
                      onChange={(e) => setRequestText(e.target.value)}
                      placeholder={
                        isArabic
                          ? 'مثال: طلب دراسة اتفاقية تفادي الازدواج الضريبي لعقد بريطاني جديد...'
                          : 'e.g. Request double tax treaty relief evaluation for upcoming overseas contract...'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[var(--color-text-primary)] mb-1">
                      {isArabic ? 'نوع الخدمة' : 'Service Category'}
                    </label>
                    <select
                      value={requestType}
                      onChange={(e) => setRequestType(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)]"
                    >
                      <option value="TAX_ADVISORY">Cross-Border Tax Advisory</option>
                      <option value="VAT_ZAKAT_FILING">VAT / Zakat Filing Review</option>
                      <option value="TP_STUDY">Transfer Pricing Benchmark</option>
                      <option value="AUDIT_DEFENSE">ZATCA / GTA Audit Defense</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="sm">
                    <Send className="w-3.5 h-3.5 me-1.5" />
                    <span>{isArabic ? 'إرسال الطلب إلى الفريق' : 'Send Request to Tax Team'}</span>
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card
            title={isArabic ? 'سجل طلبات الاستشارة والخدمات' : 'Service Requests History & Engagement Status'}
          >
            {isAuthenticated ? (
              <div className="p-4 rounded-xl border border-dashed border-[var(--color-border)] text-center text-xs text-[var(--color-text-muted)]">
                {isArabic
                  ? 'لا توجد طلبات خدمة محفوظة في قاعدة البيانات لهذه الجلسة بعد.'
                  : 'No persisted client service requests are recorded for this entity yet.'}
              </div>
            ) : (
              <div className="space-y-3">
                {requestsList.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[var(--color-accent-primary)]">{req.id}</span>
                        <span className="px-2 py-0.2 rounded text-[9px] font-mono bg-[var(--color-surface)] border border-[var(--color-border)]">
                          {req.type}
                        </span>
                      </div>
                      <div className="font-bold text-sm text-[var(--color-text-primary)] mt-0.5">{req.title}</div>
                      <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                        Assigned to: <strong className="text-[var(--color-text-primary)]">{req.assignedLead}</strong> • Date: {req.date}
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20 shrink-0 self-start sm:self-auto">
                      {req.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
