import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Plus, ArrowRight, Download, Users, CheckCircle2, AlertCircle } from 'lucide-react';
import * as echarts from 'echarts';
import { ConsultancyClient } from '../../types/rbac';
import { AppRoute } from '../../types/navigation';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ComplianceCalendarService } from '../../../packages/compliance-engine/src/index';
import { GCCJurisdiction } from '../../../packages/types/src';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { COLOR_TOKENS } from '../../../packages/design-system/src/tokens/colors';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { PageHeader, FilterBar, MetricStrip, CurrencyAmount } from '../ui';

interface PracticeOperationsViewProps {
  section: 'engagements' | 'tasks-timesheets' | 'billing' | 'practice-analytics';
  clients: ConsultancyClient[];
  selectedCountry: GCCCountry | 'ALL';
  currentLang: Language;
  onNavigate: (route: AppRoute) => void;
}

interface TimeLogEntry {
  id: string;
  clientCode: string;
  clientName: string;
  workstream: string;
  hours: number;
  date: string;
  billable: boolean;
}

export const PracticeOperationsView: React.FC<PracticeOperationsViewProps> = ({
  section,
  clients,
  selectedCountry,
  currentLang,
  onNavigate,
}) => {
  const isAr = currentLang === 'ar';
  const { isDark } = useTheme();
  const { isAuthenticated, apiFetch } = useWorkspace();
  const chartTokens = isDark ? COLOR_TOKENS.charts.dark : COLOR_TOKENS.charts.light;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DUE_SOON' | 'AUDIT_IN_PROGRESS'>('ALL');
  const [liveEngagements, setLiveEngagements] = useState<any[]>([]);
  const [liveClients, setLiveClients] = useState<any[]>([]);
  const [liveInvoices, setLiveInvoices] = useState<any[]>([]);
  const [invClientId, setInvClientId] = useState('');
  const [invEngId, setInvEngId] = useState('');
  const [invAmount, setInvAmount] = useState('15000');
  const [invDesc, setInvDesc] = useState('GCC Tax Advisory & Filing Retainer');
  const [liveTasks, setLiveTasks] = useState<any[]>([]);
  const [liveTimesheets, setLiveTimesheets] = useState<any[]>([]);
  const [orgMembers, setOrgMembers] = useState<Array<{ id: string; fullName: string; roleCode: string }>>([]);
  const [showCreateEng, setShowCreateEng] = useState(false);
  const [engClientId, setEngClientId] = useState('');
  const [engTitle, setEngTitle] = useState('');
  const [engType, setEngType] = useState('VAT');
  const [engManagerId, setEngManagerId] = useState('');
  const [engNotice, setEngNotice] = useState<string | null>(null);
  const [engError, setEngError] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskEngId, setNewTaskEngId] = useState('');
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState('');
  const [timeLogs, setTimeLogs] = useState<TimeLogEntry[]>([]);
  const [logClientId, setLogClientId] = useState<string>(clients[0]?.id || '');
  const [logEngId, setLogEngId] = useState<string>('');
  const [logWorkstream, setLogWorkstream] = useState('VAT Return Review');
  const [logHours, setLogHours] = useState('1.5');
  const [logBillable, setLogBillable] = useState(true);

  const fetchPracticeData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [engRes, cliRes, memRes, tskRes, tsRes, invRes] = await Promise.all([
        apiFetch('/api/v1/e2e/engagements'),
        apiFetch('/api/v1/e2e/clients'),
        apiFetch('/api/v1/e2e/organizations/members'),
        apiFetch('/api/v1/e2e/tasks'),
        apiFetch('/api/v1/e2e/timesheets'),
        apiFetch('/api/v1/e2e/practice/invoices'),
      ]);
      const engBody = await engRes.json().catch(() => null);
      if (engRes.ok && engBody?.success) {
        const engs = engBody.data?.engagements || [];
        setLiveEngagements(engs);
        setLogEngId((prev) => prev || engs[0]?.id || '');
        setNewTaskEngId((prev) => prev || engs[0]?.id || '');
      } else {
        setLiveEngagements([]);
      }
      const cliBody = await cliRes.json().catch(() => null);
      if (cliRes.ok && cliBody?.success) {
        const list = cliBody.data?.clients || [];
        setLiveClients(list);
        setEngClientId((prev) => prev || list[0]?.id || '');
        setLogClientId((prev) => prev || list[0]?.id || '');
        setInvClientId((prev) => prev || list[0]?.id || '');
      } else {
        setLiveClients([]);
      }
      const invBody = await invRes.json().catch(() => null);
      setLiveInvoices(invRes.ok && invBody?.success ? invBody.data?.invoices || [] : []);
      const memBody = await memRes.json().catch(() => null);
      if (memRes.ok && memBody?.success) {
        const memberRows = Array.isArray(memBody.data) ? memBody.data : memBody.data?.members || [];
        setOrgMembers(
          memberRows.map((m: any) => ({
            id: m.userId || m.id,
            fullName: m.fullName || m.email,
            roleCode: m.roleCode || 'USER',
          }))
        );
      } else {
        setOrgMembers([]);
      }
      const tskBody = await tskRes.json().catch(() => null);
      setLiveTasks(tskRes.ok && tskBody?.success ? tskBody.data?.tasks || [] : []);
      const tsBody = await tsRes.json().catch(() => null);
      setLiveTimesheets(tsRes.ok && tsBody?.success ? tsBody.data?.timesheets || [] : []);
    } catch {
      setEngError(isAr ? 'تعذر تحميل بيانات الممارسة.' : 'Failed to load practice data.');
    }
  }, [isAuthenticated, apiFetch, isAr]);

  useEffect(() => {
    void fetchPracticeData();
  }, [fetchPracticeData]);

  const handleCreateEngagement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !engClientId || !engTitle.trim()) return;
    setEngError(null);
    try {
      const res = await apiFetch('/api/v1/e2e/engagements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: engClientId,
          title: engTitle.trim(),
          engagementType: engType,
          managerId: engManagerId || undefined,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setEngError(body?.error?.message || 'Failed to create engagement.');
        return;
      }
      setEngTitle('');
      setShowCreateEng(false);
      setEngNotice(`Created engagement ${body.data.engagementNumber}`);
      await fetchPracticeData();
    } catch {
      setEngError('Network error creating engagement.');
    }
  };

  const handleAssignManager = async (engagementId: string, managerId: string) => {
    if (!isAuthenticated || !managerId) return;
    const res = await apiFetch(`/api/v1/e2e/engagements/${engagementId}/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ managerId }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success !== false) {
      setEngNotice('Updated engagement team assignment.');
      await fetchPracticeData();
    } else {
      setEngError(body?.error?.message || 'Failed to update engagement team.');
    }
  };

  const complianceSummary = useMemo(() => {
    return ComplianceCalendarService.getInstance().getCalendarSummary({
      jurisdiction: selectedCountry === 'ALL' ? 'ALL' : (selectedCountry as GCCJurisdiction),
    });
  }, [selectedCountry]);

  // Persisted engagements in live mode; derived preview engagements in restricted preview
  const engagements = useMemo(() => {
    if (isAuthenticated) {
      return liveEngagements.map((e) => {
        const cc = (e.countryCode || 'AE') as GCCCountry;
        const cfg = GCC_COUNTRY_CONFIGS[cc] || GCC_COUNTRY_CONFIGS.AE;
        return {
          id: e.engagementNumber || e.id,
          rawId: e.id,
          title: e.title,
          managerId: e.managerId || '',
          managerName: e.managerName || 'Unassigned',
          client: {
            id: e.clientId,
            code: e.clientCode,
            nameEn: e.clientNameEn,
            nameAr: e.clientNameAr || e.clientNameEn,
            country: cc,
            industry: e.engagementType,
          } as ConsultancyClient,
          scope: Array.isArray(e.taxScope) ? e.taxScope.join(' / ') : e.engagementType,
          authority: cfg.taxAuthorityShort,
          status: e.status === 'IN_REVIEW' ? 'in_review' : e.status === 'DRAFT' ? 'draft' : 'active',
          statusRaw: e.status,
        };
      });
    }
    return clients.map((c) => {
      const cfg = GCC_COUNTRY_CONFIGS[c.country];
      return {
        id: `ENG-${c.code}`,
        rawId: c.id,
        title: c.nameEn,
        managerId: '',
        managerName: 'Preview',
        client: c,
        scope: c.taxTypes.join(' / '),
        authority: cfg.taxAuthorityShort,
        status: c.status === 'AUDIT_IN_PROGRESS' ? 'in_review' : c.status === 'ONBOARDING' ? 'draft' : 'active',
        statusRaw: c.status,
      };
    });
  }, [isAuthenticated, liveEngagements, clients]);

  const filteredEngagements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return engagements.filter((e) => {
      const matchSearch =
        !q ||
        e.client.nameEn.toLowerCase().includes(q) ||
        e.client.code.toLowerCase().includes(q) ||
        e.scope.toLowerCase().includes(q);
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'AUDIT_IN_PROGRESS' && e.statusRaw === 'AUDIT_IN_PROGRESS') ||
        (statusFilter === 'ACTIVE' && e.statusRaw === 'ACTIVE');
      return matchSearch && matchStatus;
    });
  }, [engagements, search, statusFilter]);

  // Derived billing view from authorized client revenue/tier context (no fabricated invoice payments)
  const billingRows = useMemo(() => {
    return clients.map((c) => ({
      id: `RET-${c.code}`,
      client: c,
      currency: c.primaryCurrency,
      revenueBase: c.annualRevenueLocal,
      modules: c.taxTypes.length,
      schedule: c.taxTypes.includes('VAT') ? (isAr ? 'ربع سنوي' : 'Quarterly') : (isAr ? 'سنوي' : 'Annual'),
    }));
  }, [clients, isAr]);

  const handleAddTimeLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const hrs = Number(logHours);
    if (!hrs || hrs <= 0) return;
    if (isAuthenticated) {
      setEngError(null);
      const res = await apiFetch('/api/v1/e2e/timesheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: logClientId || undefined,
          engagementId: logEngId || undefined,
          hours: hrs,
          billable: logBillable,
          description: logWorkstream.trim() || 'Advisory Review',
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setEngError(body?.error?.message || 'Failed to record timesheet entry.');
        return;
      }
      setEngNotice('Recorded persisted timesheet entry (DRAFT).');
      await fetchPracticeData();
      return;
    }
    const client = clients.find((c) => c.id === logClientId) || clients[0];
    if (!client) return;
    setTimeLogs((prev) => [
      {
        id: `TL-${Date.now().toString().slice(-5)}`,
        clientCode: client.code,
        clientName: isAr ? client.nameAr : client.nameEn,
        workstream: logWorkstream.trim() || 'Advisory Review',
        hours: hrs,
        date: new Date().toISOString().slice(0, 10),
        billable: logBillable,
      },
      ...prev,
    ]);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !newTaskTitle.trim()) return;
    setEngError(null);
    const res = await apiFetch('/api/v1/e2e/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTaskTitle.trim(),
        engagementId: newTaskEngId || undefined,
        assignedToUserId: newTaskAssigneeId || undefined,
      }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setEngError(body?.error?.message || 'Failed to create task.');
      return;
    }
    setNewTaskTitle('');
    setEngNotice(`Created task "${body.data.title}".`);
    await fetchPracticeData();
  };

  const handleSubmitTimesheet = async (id: string) => {
    setEngError(null);
    const res = await apiFetch(`/api/v1/e2e/timesheets/${id}/submit`, { method: 'POST' });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success !== false) {
      setEngNotice('Timesheet submitted for manager approval.');
      await fetchPracticeData();
    } else {
      setEngError(body?.error?.message || 'Timesheet submission failed.');
    }
  };

  const handleTimesheetDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setEngError(null);
    const res = await apiFetch(`/api/v1/e2e/timesheets/${id}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setEngError(body?.error?.message || 'Timesheet decision failed.');
      return;
    }
    setEngNotice(`Timesheet ${decision}.`);
    await fetchPracticeData();
  };

  // Portfolio view model: persisted clients in live mode, persona-scoped preview clients otherwise
  const portfolioClients = useMemo(() => {
    if (!isAuthenticated) return clients;
    return liveClients.map((c: any) => ({
      id: c.id,
      code: c.clientCode,
      nameEn: c.legalNameEn,
      nameAr: c.legalNameAr || c.legalNameEn,
      country: (c.countryCode || 'AE') as GCCCountry,
      industry: c.industrySector || 'Professional Services',
      taxTypes: Array.isArray(c.serviceScope) ? c.serviceScope : [],
      status: c.lifecycleStage || 'ACTIVE',
      primaryCurrency: 'AED',
      annualRevenueLocal: 0,
    })) as unknown as ConsultancyClient[];
  }, [isAuthenticated, liveClients, clients]);

  const clientCountByCountryOption: echarts.EChartsOption = useMemo(() => {
    const counts = (['AE', 'SA', 'QA', 'KW', 'BH', 'OM'] as GCCCountry[]).map((code) => ({
      code,
      count: portfolioClients.filter((c) => c.country === code).length,
    }));
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: chartTokens.tooltipBg,
        borderColor: chartTokens.tooltipBorder,
        textStyle: { color: chartTokens.tooltipText, fontSize: 11 },
      },
      grid: { left: '3%', right: '5%', bottom: '8%', top: '12%', containLabel: true },
      xAxis: {
        type: 'category',
        data: counts.map((c) => c.code),
        axisLine: { lineStyle: { color: chartTokens.axisLine } },
        axisLabel: { color: chartTokens.axis, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: chartTokens.grid } },
        axisLabel: { color: chartTokens.axis, fontSize: 11 },
      },
      series: [
        {
          name: isAr ? 'العملاء' : 'Clients',
          type: 'bar',
          barWidth: '48%',
          data: counts.map((c) => c.count),
          itemStyle: { color: chartTokens.primary, borderRadius: [2, 2, 0, 0] },
        },
      ],
    };
  }, [portfolioClients, chartTokens, isAr]);

  const taxModuleCoverageOption: echarts.EChartsOption = useMemo(() => {
    const modules = ['CIT', 'VAT', 'WHT', 'ZAKAT', 'TP', 'ESR'];
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: chartTokens.tooltipBg,
        borderColor: chartTokens.tooltipBorder,
        textStyle: { color: chartTokens.tooltipText, fontSize: 11 },
      },
      grid: { left: '3%', right: '5%', bottom: '8%', top: '12%', containLabel: true },
      xAxis: {
        type: 'category',
        data: modules,
        axisLine: { lineStyle: { color: chartTokens.axisLine } },
        axisLabel: { color: chartTokens.axis, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: chartTokens.grid } },
        axisLabel: { color: chartTokens.axis, fontSize: 11 },
      },
      series: [
        {
          name: isAr ? 'نطاق التعاقد' : 'Mandates',
          type: 'bar',
          barWidth: '48%',
          data: modules.map((m) => portfolioClients.filter((c) => c.taxTypes.includes(m as any)).length),
          itemStyle: { color: chartTokens.secondary, borderRadius: [2, 2, 0, 0] },
        },
      ],
    };
  }, [portfolioClients, chartTokens, isAr]);

  const exportBillingCsv = () => {
    const header = 'Engagement ID,Client,Jurisdiction,Currency,Tax Modules,Annual Client Revenue,Billing Schedule\n';
    const rows = billingRows
      .map((r) =>
        [
          `"${r.id}"`,
          `"${r.client.nameEn.replace(/"/g, '""')}"`,
          r.client.country,
          r.currency,
          r.modules,
          r.revenueBase,
          r.schedule,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'practice-retainer-scope.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (section === 'engagements') {
    const auditCount = isAuthenticated
      ? engagements.filter((e) => e.statusRaw === 'IN_REVIEW').length
      : clients.filter((c) => c.status === 'AUDIT_IN_PROGRESS').length;
    const vatMandateCount = isAuthenticated
      ? engagements.filter((e) => e.scope.toUpperCase().includes('VAT')).length
      : clients.filter((c) => c.taxTypes.includes('VAT')).length;
    const tpMandateCount = isAuthenticated
      ? engagements.filter((e) => /TRANSFER_PRICING|\bTP\b/.test(e.scope.toUpperCase())).length
      : clients.filter((c) => c.taxTypes.includes('TP')).length;
    return (
      <div className="space-y-5">
        <PageHeader
          title={isAr ? 'التعاقدات والمشاريع الاستشارية' : 'Client Engagements'}
          subtitle={
            isAr
              ? 'إدارة نطاق الخدمات الضريبية والمحاسبية والجهات النظامية لكل عميل'
              : 'Active advisory mandates, statutory scope coverage, and assigned authority oversight'
          }
          meta={[
            `${engagements.length} ${isAr ? 'تعاقد نشط' : 'authorized mandates'}`,
            `${auditCount} ${isAr ? 'قيد المراجعة' : 'in audit'}`,
            selectedCountry === 'ALL' ? (isAr ? 'جميع دول الخليج' : 'All GCC') : selectedCountry,
          ]}
          actions={
            <div className="flex items-center gap-2">
              {isAuthenticated && (
                <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setShowCreateEng((p) => !p)}>
                  {isAr ? 'تعاقد جديد' : 'New Engagement'}
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => onNavigate('clients')}>
                {isAr ? 'إدارة محفظة العملاء' : 'Open Client Portfolio'}
              </Button>
            </div>
          }
        />

        {engNotice && (
          <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{engNotice}</span>
            <button type="button" onClick={() => setEngNotice(null)} className="underline cursor-pointer">Dismiss</button>
          </div>
        )}
        {engError && (
          <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /><span>{engError}</span>
          </div>
        )}

        {showCreateEng && isAuthenticated && (
          <Card title={isAr ? 'إنشاء تعاقد استشاري جديد' : 'Create Persisted Engagement'}>
            <form onSubmit={handleCreateEngagement} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">{isAr ? 'العميل' : 'Client'}</span>
                <select value={engClientId} onChange={(e) => setEngClientId(e.target.value)} required className="w-full h-9 px-2 input-enterprise text-xs">
                  <option value="">{isAr ? 'اختر عميل...' : 'Select client...'}</option>
                  {liveClients.map((c) => (
                    <option key={c.id} value={c.id}>{c.legalNameEn} ({c.clientCode})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 lg:col-span-2">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">{isAr ? 'عنوان التعاقد' : 'Engagement Title'}</span>
                <input value={engTitle} onChange={(e) => setEngTitle(e.target.value)} required placeholder="FY2026 UAE VAT & CIT Compliance" className="w-full h-9 px-2.5 input-enterprise text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">{isAr ? 'نوع الخدمة' : 'Service Type'}</span>
                <select value={engType} onChange={(e) => setEngType(e.target.value)} className="w-full h-9 px-2 input-enterprise text-xs">
                  <option value="VAT">VAT</option>
                  <option value="CORPORATE_TAX">Corporate Tax</option>
                  <option value="TRANSFER_PRICING">Transfer Pricing</option>
                  <option value="TAX_FILING">Tax Filing</option>
                  <option value="ADVISORY">Advisory</option>
                </select>
              </label>
              <Button type="submit" variant="primary" size="sm" className="h-9">{isAr ? 'إنشاء' : 'Create'}</Button>
            </form>
          </Card>
        )}

        <MetricStrip
          items={[
            { label: isAr ? 'إجمالي التعاقدات' : 'Active Mandates', value: engagements.length },
            {
              label: isAr ? 'تغطية القيمة المضافة' : 'VAT Mandates',
              value: vatMandateCount,
              tone: 'brand',
            },
            {
              label: isAr ? 'التسعير التحويلي' : 'Transfer Pricing',
              value: tpMandateCount,
            },
            {
              label: isAr ? 'عمليات قيد التدقيق' : 'Under Audit',
              value: auditCount,
              tone: auditCount > 0 ? 'warning' : 'positive',
            },
          ]}
        />

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={isAr ? 'بحث باسم العميل أو الكود...' : 'Search client, code, or tax scope...'}
          tabs={[
            { id: 'ALL', label: isAr ? 'الكل' : 'All', count: engagements.length },
            {
              id: 'ACTIVE',
              label: isAr ? 'نشط' : 'Active',
              count: engagements.filter((e) => e.statusRaw === 'ACTIVE').length,
            },
            { id: 'AUDIT_IN_PROGRESS', label: isAr ? 'تدقيق' : 'In Audit', count: auditCount },
          ]}
          activeTab={statusFilter}
          onTabChange={setStatusFilter}
        />

        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start">{isAr ? 'المرجع / العميل' : 'Mandate / Client'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الدولة' : 'Jurisdiction'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'النطاق الضريبي' : 'Statutory Scope'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الجهة الرقابية' : 'Authority'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الإجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredEngagements.map((eng) => (
                  <tr key={eng.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--color-text-primary)]">
                        {isAr ? eng.client.nameAr : eng.client.nameEn}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                        {eng.id} · {eng.client.industry}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono">{eng.client.country}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--color-text-secondary)]">
                      {eng.scope}
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                      {eng.authority}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge size="compact" status={eng.status as any} label={eng.statusRaw.replace(/_/g, ' ')} />
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {isAuthenticated && orgMembers.length > 0 && (
                          <select
                            aria-label="Assign team manager"
                            value={eng.managerId}
                            onChange={(e) => void handleAssignManager(eng.rawId, e.target.value)}
                            className="h-7 px-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[11px]"
                          >
                            <option value="">{eng.managerName}</option>
                            {orgMembers.map((m) => (
                              <option key={m.id} value={m.id}>{m.fullName} ({m.roleCode})</option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate('compliance')}
                          className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{isAr ? 'الالتزامات' : 'Filings'}</span>
                          <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredEngagements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'لا توجد تعاقدات مطابقة للبحث' : 'No engagements match the current filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  if (section === 'tasks-timesheets') {
    const activeTimeRows = isAuthenticated ? liveTimesheets : timeLogs;
    const totalHours = activeTimeRows.reduce((sum, l) => sum + Number(l.hours || 0), 0);
    const billableHours = activeTimeRows.filter((l) => l.billable).reduce((sum, l) => sum + Number(l.hours || 0), 0);

    return (
      <div className="space-y-5">
        <PageHeader
          title={isAr ? 'المهام وساعات العمل' : 'Tasks & Timesheets'}
          subtitle={
            isAr
              ? 'المهام الضريبية وساعات العمل'
              : 'Filing tasks and billable hours.'
          }
          meta={[
            `${complianceSummary.totalObligations} ${isAr ? 'مهمة نظامية' : 'statutory tasks'}`,
            `${totalHours.toFixed(1)}h ${isAr ? (isAuthenticated ? 'مسجلة' : 'مسجلة بالجلسة') : (isAuthenticated ? 'recorded' : 'logged this session')}`,
          ]}
        />

        <MetricStrip
          items={[
            { label: isAr ? 'مهام قادمة' : 'Open Filing Tasks', value: complianceSummary.totalObligations },
            {
              label: isAr ? 'مستحقة خلال 7 أيام' : 'Due Within 7 Days',
              value: complianceSummary.dueWithin7DaysCount,
              tone: complianceSummary.dueWithin7DaysCount > 0 ? 'warning' : 'positive',
            },
            {
              label: isAr
                ? (isAuthenticated ? 'ساعات مسجلة' : 'ساعات بالجلسة')
                : (isAuthenticated ? 'Recorded Hours' : 'Session Hours Logged'),
              value: `${totalHours.toFixed(1)}h`,
            },
            {
              label: isAr ? 'ساعات قابلة للفوترة' : 'Billable Hours',
              value: `${billableHours.toFixed(1)}h`,
              tone: 'brand',
            },
          ]}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            {isAuthenticated && (
              <Card title={isAr ? 'مهام الممارسة المسندة' : 'Persisted Engagement Tasks'} padding="none">
                <form onSubmit={handleCreateTask} className="p-3 border-b border-[var(--color-border)] flex flex-wrap gap-2 items-center text-xs">
                  <input
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder={isAr ? 'عنوان المهمة الجديدة...' : 'New task title...'}
                    required
                    className="flex-1 min-w-[160px] h-8 px-2.5 input-enterprise text-xs"
                  />
                  <select value={newTaskEngId} onChange={(e) => setNewTaskEngId(e.target.value)} className="h-8 px-2 input-enterprise text-xs">
                    <option value="">{isAr ? 'بدون تعاقد' : 'No engagement'}</option>
                    {liveEngagements.map((eng) => (
                      <option key={eng.id} value={eng.id}>{eng.engagementNumber}</option>
                    ))}
                  </select>
                  <select value={newTaskAssigneeId} onChange={(e) => setNewTaskAssigneeId(e.target.value)} className="h-8 px-2 input-enterprise text-xs">
                    <option value="">{isAr ? 'تعيين لنفسي' : 'Assign to me'}</option>
                    {orgMembers.map((m) => (
                      <option key={m.id} value={m.id}>{m.fullName}</option>
                    ))}
                  </select>
                  <Button type="submit" variant="primary" size="sm" className="h-8">{isAr ? 'إسناد' : 'Assign Task'}</Button>
                </form>
                <div className="divide-y divide-[var(--color-border)] text-xs">
                  {liveTasks.length === 0 ? (
                    <div className="px-4 py-5 text-center text-[var(--color-text-muted)]">No persisted practice tasks yet.</div>
                  ) : (
                    liveTasks.map((t) => (
                      <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--color-text-primary)] truncate">{t.title}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">
                            {t.engagementNumber || 'General'} · {t.assigneeName || 'Unassigned'}
                          </div>
                        </div>
                        <StatusBadge size="compact" status={t.status === 'COMPLETED' ? 'active' : 'pending'} label={t.status} />
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}
            <Card
              title={isAr ? 'قائمة المهام النظامية' : 'Active Compliance Tasks'}
              subtitle={isAr ? 'مرتبطة بتقويم الامتثال' : 'Derived from Compliance Calendar Engine'}
              padding="none"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                      <th className="py-2.5 px-4 text-start">{isAr ? 'المهمة' : 'Task'}</th>
                      <th className="py-2.5 px-4 text-start">{isAr ? 'الدولة' : 'Jurisdiction'}</th>
                      <th className="py-2.5 px-4 text-start">{isAr ? 'الاستحقاق' : 'Due Date'}</th>
                      <th className="py-2.5 px-4 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {complianceSummary.obligations.map((obl) => (
                      <tr key={obl.taskId} className="hover:bg-[var(--color-surface-elevated)]/60">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[var(--color-text-primary)]">
                            {isAr ? obl.titleAr : obl.titleEn}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">{obl.entityName}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">{obl.jurisdiction}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{obl.statutoryDeadline}</td>
                        <td className="py-2.5 px-4 text-end whitespace-nowrap">
                          <StatusBadge
                            size="compact"
                            status={obl.status === 'FILED' ? 'filed' : obl.daysRemaining <= 7 ? 'overdue' : 'pending'}
                            label={obl.status === 'FILED' ? 'FILED' : `${obl.daysRemaining}d`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <Card
              title={isAr ? 'تسجيل ساعات عمل جديدة' : 'Log Time Entry'}
              subtitle={isAr ? 'محفوظ محلياً في جلسة العمل الحالية' : 'Captured in current browser session'}
            >
              <form onSubmit={handleAddTimeLog} className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                    {isAr ? 'العميل' : 'Client'}
                  </span>
                  <select
                    value={logClientId}
                    onChange={(e) => setLogClientId(e.target.value)}
                    className="w-full h-9 px-2.5 input-enterprise text-xs"
                  >
                    {(isAuthenticated ? liveClients : clients).map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {isAuthenticated ? `${c.clientCode} — ${c.legalNameEn}` : `${c.code} — ${isAr ? c.nameAr : c.nameEn}`}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {isAr ? 'نوع العمل' : 'Workstream'}
                    </span>
                    <input
                      value={logWorkstream}
                      onChange={(e) => setLogWorkstream(e.target.value)}
                      className="w-full h-9 px-2.5 input-enterprise text-xs"
                      required
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {isAr ? 'الساعات' : 'Hours'}
                    </span>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={logHours}
                      onChange={(e) => setLogHours(e.target.value)}
                      className="w-full h-9 px-2.5 input-enterprise text-xs font-mono tabular-nums"
                      required
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={logBillable}
                    onChange={(e) => setLogBillable(e.target.checked)}
                    className="accent-[var(--color-accent-primary)]"
                  />
                  <span className="text-[var(--color-text-secondary)]">
                    {isAr ? 'قابل للفوترة' : 'Billable time'}
                  </span>
                </label>

                <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />}>
                  {isAr ? 'إضافة قيد الوقت' : 'Add Time Entry'}
                </Button>
              </form>
            </Card>

            <Card title={isAr ? 'سجل ساعات العمل' : isAuthenticated ? 'Persisted Timesheets' : 'Session Entries'} padding="none">
              {activeTimeRows.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[var(--color-text-muted)]">
                  {isAr ? 'لم يتم تسجيل ساعات بعد.' : 'No time entries logged yet.'}
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-border)] text-xs">
                  {activeTimeRows.map((l: any) => (
                    <div key={l.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--color-text-primary)] truncate">
                          {isAuthenticated ? l.description : l.workstream}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                          {isAuthenticated ? `${l.engagementNumber || l.clientName || 'General'} · ${l.workDate} · ${l.status}` : `${l.clientCode} · ${l.date} · ${l.billable ? 'Billable' : 'Internal'}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {Number(l.hours || 0).toFixed(2)}h
                        </span>
                        {isAuthenticated && l.status === 'DRAFT' && (
                          <Button variant="outline" size="sm" onClick={() => void handleSubmitTimesheet(l.id)}>Submit</Button>
                        )}
                        {isAuthenticated && l.status === 'SUBMITTED' && (
                          <Button variant="primary" size="sm" onClick={() => void handleTimesheetDecision(l.id, 'APPROVED')}>Approve</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const handleCreatePracticeInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !invClientId) return;
    setEngError(null);
    const res = await apiFetch('/api/v1/e2e/practice/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: invClientId,
        engagementId: invEngId || undefined,
        description: invDesc,
        subtotal: Number(invAmount),
        tax: Number((Number(invAmount) * 0.05).toFixed(2)),
        currencyCode: 'AED',
      }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      setEngError(body?.error?.message || 'Failed to create practice invoice.');
      return;
    }
    setEngNotice(`Created consultancy invoice ${body.data.invoiceNumber} (DRAFT).`);
    await fetchPracticeData();
  };

  const handleIssuePracticeInvoice = async (id: string) => {
    setEngError(null);
    const res = await apiFetch(`/api/v1/e2e/practice/invoices/${id}/issue`, { method: 'POST' });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success !== false) {
      setEngNotice('Issued consultancy invoice & posted GL journal entry.');
      await fetchPracticeData();
    } else {
      setEngError(body?.error?.message || 'Failed to issue invoice.');
    }
  };

  const handleRecordPracticeReceipt = async (id: string, amount: number) => {
    setEngError(null);
    const res = await apiFetch(`/api/v1/e2e/practice/invoices/${id}/receipts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, paymentReference: `WIRE-${Date.now().toString().slice(-6)}` }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success !== false) {
      setEngNotice('Recorded receipt & posted Cash/AR journal entry.');
      await fetchPracticeData();
    } else {
      setEngError(body?.error?.message || 'Failed to record receipt.');
    }
  };

  if (section === 'billing') {
    if (isAuthenticated) {
      return (
        <div className="space-y-5">
          <PageHeader
            title={isAr ? 'الفوترة والتحصيل الاستشاري' : 'Consultancy Practice Billing & AR'}
            subtitle={isAr ? 'إصدار فواتير الخدمات المهنية وتسجيل المقبوضات والربط المحاسبي' : 'Persisted engagement invoices, authorized receipts, and GL integration'}
          />
          {engNotice && (
            <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] text-xs">
              {engNotice}
            </div>
          )}
          {engError && (
            <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /><span>{engError}</span>
            </div>
          )}
          <Card title={isAr ? 'إنشاء فاتورة استشارية' : 'Generate Consultancy Invoice'}>
            <form onSubmit={handleCreatePracticeInvoice} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Client</span>
                <select value={invClientId} onChange={(e) => setInvClientId(e.target.value)} required className="w-full h-9 px-2 input-enterprise text-xs">
                  {liveClients.map((c) => <option key={c.id} value={c.id}>{c.legalNameEn}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Engagement</span>
                <select value={invEngId} onChange={(e) => setInvEngId(e.target.value)} className="w-full h-9 px-2 input-enterprise text-xs">
                  <option value="">Optional</option>
                  {liveEngagements.map((eng) => <option key={eng.id} value={eng.id}>{eng.engagementNumber}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Description</span>
                <input value={invDesc} onChange={(e) => setInvDesc(e.target.value)} className="w-full h-9 px-2.5 input-enterprise text-xs" required />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--color-text-secondary)]">Subtotal (AED)</span>
                <input type="number" min="1" value={invAmount} onChange={(e) => setInvAmount(e.target.value)} className="w-full h-9 px-2.5 input-enterprise text-xs font-mono" required />
              </label>
              <Button type="submit" variant="primary" size="sm" className="h-9">Create Invoice</Button>
            </form>
          </Card>
          <Card padding="none">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                    <th className="py-2.5 px-4 text-start">Invoice</th>
                    <th className="py-2.5 px-4 text-start">Client / Engagement</th>
                    <th className="py-2.5 px-4 text-end">Total</th>
                    <th className="py-2.5 px-4 text-end">Outstanding</th>
                    <th className="py-2.5 px-4 text-start">Status</th>
                    <th className="py-2.5 px-4 text-end">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {liveInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 px-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="py-3 px-4">{inv.clientName} {inv.engagementNumber ? `· ${inv.engagementNumber}` : ''}</td>
                      <td className="py-3 px-4 text-end font-mono">{inv.total} {inv.currencyCode}</td>
                      <td className="py-3 px-4 text-end font-mono">{inv.outstanding} {inv.currencyCode}</td>
                      <td className="py-3 px-4"><StatusBadge size="compact" status={inv.status === 'PAID' ? 'active' : 'pending'} label={inv.status} /></td>
                      <td className="py-3 px-4 text-end">
                        {inv.status === 'DRAFT' && <Button variant="outline" size="sm" onClick={() => void handleIssuePracticeInvoice(inv.id)}>Issue &amp; Post GL</Button>}
                        {inv.status === 'ISSUED' && <Button variant="primary" size="sm" onClick={() => void handleRecordPracticeReceipt(inv.id, Number(inv.outstanding))}>Record Receipt</Button>}
                      </td>
                    </tr>
                  ))}
                  {liveInvoices.length === 0 && (
                    <tr><td colSpan={6} className="py-8 text-center text-[var(--color-text-muted)]">No consultancy invoices created yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      );
    }
    return (
      <div className="space-y-5">
        <PageHeader
          title={isAr ? 'الفوترة والتحصيل ونطاق الأتعاب' : 'Billing & Retainer Oversight'}
          subtitle={
            isAr
              ? 'دورات الفوترة ونطاق خدمات العملاء'
              : 'Client billing cycles and active tax modules.'
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={exportBillingCsv}
            >
              {isAr ? 'تصدير CSV' : 'Export Scope CSV'}
            </Button>
          }
        />

        <MetricStrip
          items={[
            { label: isAr ? 'حسابات نشطة' : 'Billable Clients', value: billingRows.length },
            {
              label: isAr ? 'دورات ربع سنوية' : 'Quarterly Cycles',
              value: billingRows.filter((b) => b.client.taxTypes.includes('VAT')).length,
              tone: 'brand',
            },
            {
              label: isAr ? 'إجمالي الوحدات الضريبية' : 'Active Tax Modules',
              value: billingRows.reduce((s, r) => s + r.modules, 0),
            },
            {
              label: isAr ? 'حالة الربط' : 'Ledger Sync',
              value: isAr ? 'يدوي' : 'Manual',
              tone: 'default',
            },
          ]}
        />

        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start">{isAr ? 'العميل' : 'Client'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الدورة' : 'Billing Cadence'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'عدد الوحدات' : 'Modules'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'حجم إيرادات العميل' : 'Client Revenue Base'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {billingRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--color-text-primary)]">
                        {isAr ? row.client.nameAr : row.client.nameEn}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                        {row.id} · {row.client.taxTypes.join(', ')}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)]">{row.schedule}</td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums">{row.modules}</td>
                    <td className="py-3 px-4 text-end">
                      <CurrencyAmount amount={row.revenueBase} currency={row.currency} decimals={0} />
                    </td>
                    <td className="py-3 px-4 text-end">
                      <StatusBadge size="compact" status="active" label={row.client.status.replace(/_/g, ' ')} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  // Practice Analytics
  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? 'تحليلات الممارسة الاستشارية' : 'Practice Analytics'}
        subtitle={
          isAr
            ? 'توزيع المحفظة والالتزام حسب الدولة'
            : 'Portfolio coverage and filing timeliness.'
        }
      />

      <MetricStrip
        items={[
          { label: isAr ? 'العملاء ضمن النطاق' : 'Authorized Clients', value: portfolioClients.length },
          {
            label: isAr ? 'الدول المغطاة' : 'Active Jurisdictions',
            value: new Set(portfolioClients.map((c) => c.country)).size,
            tone: 'brand',
          },
          {
            label: isAr ? 'إقرارات متأخرة' : 'Overdue Filings',
            value: complianceSummary.overdueCount,
            tone: complianceSummary.overdueCount === 0 ? 'positive' : 'critical',
          },
          {
            label: isAr ? 'إجمالي التزامات الفترة' : 'Upcoming Obligations',
            value: complianceSummary.totalObligations,
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title={isAr ? 'العملاء حسب الدولة' : 'Client Count by GCC Jurisdiction'}>
          <EChartsWrapper
            option={clientCountByCountryOption}
            height={250}
            ariaLabel="Client count by jurisdiction"
            isRTL={isAr}
          />
        </Card>

        <Card title={isAr ? 'تغطية الوحدات الضريبية' : 'Statutory Mandate Coverage'}>
          <EChartsWrapper
            option={taxModuleCoverageOption}
            height={250}
            ariaLabel="Mandate coverage by tax type"
            isRTL={isAr}
          />
        </Card>
      </div>
    </div>
  );
};
