import React, { useState, useMemo, useEffect } from 'react';
import { Check, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { PageHeader } from '../ui/PageHeader';
import { MetricStrip, MetricStripItem } from '../ui/MetricStrip';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { MetricDrillDownModal } from '../drilldown/MetricDrillDownModal';
import {
  CommandCenterService,
  CommandCenterData,
  DrillDownRecord,
} from '../../services/commandCenterService';
import { CurrencyService } from '../../../packages/transaction-engine/src/services/CurrencyService';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { CompanyEntityService } from '../../../packages/company-entity/src/services/CompanyEntityService';
import { DEMO_TENANT } from '../../../packages/database/src/seed/demoData';
import { CONSULTANCY_CLIENTS } from '../../data/consultancyData';
import { OrganizationTenant, AppRoute } from '../../types/navigation';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { COLOR_TOKENS } from '../../../packages/design-system/src/tokens/colors';
import { useWorkspace } from '../../context/WorkspaceContext';
import * as echarts from 'echarts';
import { GCCCountry } from '../../types/architecture';

interface DashboardViewProps {
  currentOrg: OrganizationTenant;
  selectedEntity: LegalEntity | null;
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  onNavigate: (route: AppRoute) => void;
  currentLang: Language;
}

type TaxSeriesFilter = 'ALL' | 'CIT' | 'VAT' | 'WHT' | 'ZAKAT';

const SHORT_COUNTRY_LABEL: Record<string, { en: string; ar: string }> = {
  SA: { en: 'KSA', ar: 'السعودية' },
  AE: { en: 'UAE', ar: 'الإمارات' },
  QA: { en: 'Qatar', ar: 'قطر' },
  KW: { en: 'Kuwait', ar: 'الكويت' },
  BH: { en: 'Bahrain', ar: 'البحرين' },
  OM: { en: 'Oman', ar: 'عُمان' },
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentOrg,
  selectedEntity,
  onNavigate,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isDark } = useTheme();
  const { workspace, workspaceMode, financialPeriod, formatMoney } = useWorkspace();
  const isPractice = workspaceMode === 'practice';
  const chartTokens = isDark ? COLOR_TOKENS.charts.dark : COLOR_TOKENS.charts.light;

  const reportingCurrency = workspace.reportingCurrency.isoCode || 'USD';
  const activeCountryCode = (
    workspace.jurisdictionCode === 'ALL' ? 'ALL' : workspace.jurisdictionCode
  ) as GCCCountry | 'ALL';

  const service = useMemo(() => new CommandCenterService(), []);
  const currencyService = useMemo(() => CurrencyService.getInstance(), []);

  const [data, setData] = useState<CommandCenterData>(() =>
    service.getCommandCenterData(
      currentOrg.id,
      selectedEntity?.id,
      activeCountryCode,
      reportingCurrency
    )
  );
  const [seriesFilter, setSeriesFilter] = useState<TaxSeriesFilter>('ALL');

  useEffect(() => {
    setData(
      service.getCommandCenterData(
        currentOrg.id,
        selectedEntity?.id,
        activeCountryCode,
        reportingCurrency
      )
    );
  }, [currentOrg.id, selectedEntity?.id, activeCountryCode, reportingCurrency, service]);

  const activeClients = useMemo(() => {
    return CONSULTANCY_CLIENTS.filter((c) =>
      activeCountryCode === 'ALL' ? true : c.country === activeCountryCode
    );
  }, [activeCountryCode]);

  const legalEntities = useMemo(() => {
    const all = new CompanyEntityService().listEntities(DEMO_TENANT.id);
    return all.filter((e) =>
      activeCountryCode === 'ALL' ? true : e.countryCode === activeCountryCode
    );
  }, [activeCountryCode]);

  const accountingSnapshot = useMemo(() => {
    const engine = AccountingEngine.getInstance();
    const aedTB = engine.getTrialBalance(DEMO_TENANT.id, { currency: 'AED' });
    const sarTB = engine.getTrialBalance(DEMO_TENANT.id, { currency: 'SAR' });
    const allJournals = engine.listJournals(DEMO_TENANT.id);
    const pendingJournals = allJournals.filter((j) => j.status === 'PENDING_APPROVAL').length;
    const postedJournals = allJournals.filter((j) => j.status === 'POSTED').length;
    const draftJournals = allJournals.filter((j) => j.status === 'DRAFT').length;
    const auditEvents = engine.getAuditEvents(DEMO_TENANT.id).slice(0, 4);
    const isReconciled = aedTB.isBalanced && sarTB.isBalanced;
    return {
      aedTB,
      sarTB,
      pendingJournals,
      postedJournals,
      draftJournals,
      totalJournals: allJournals.length,
      isReconciled,
      auditEvents,
    };
  }, []);

  // Derive genuine MoM change from monthlyExposureTrend series
  const trendTotals = useMemo(() => {
    const { cit, vat, wht, zakat } = data.monthlyExposureTrend;
    const len = cit.length;
    const sumAt = (i: number) =>
      seriesFilter === 'CIT'
        ? cit[i]
        : seriesFilter === 'VAT'
        ? vat[i]
        : seriesFilter === 'WHT'
        ? wht[i]
        : seriesFilter === 'ZAKAT'
        ? zakat[i]
        : cit[i] + vat[i] + wht[i] + zakat[i];

    const latest = len > 0 ? sumAt(len - 1) : 0;
    const previous = len > 1 ? sumAt(len - 2) : latest;
    const pctChange = previous > 0 ? ((latest - previous) / previous) * 100 : 0;
    const allLatest = len > 0 ? cit[len - 1] + vat[len - 1] + wht[len - 1] + zakat[len - 1] : 0;
    const allPrev = len > 1 ? cit[len - 2] + vat[len - 2] + wht[len - 2] + zakat[len - 2] : allLatest;
    const allPct = allPrev > 0 ? ((allLatest - allPrev) / allPrev) * 100 : 0;

    return { latest, pctChange, allPct };
  }, [data.monthlyExposureTrend, seriesFilter]);

  // Convert jurisdiction exposure accurately into selected reportingCurrency
  const jurisdictionBars = useMemo(() => {
    return data.exposureByJurisdiction
      .map((j) => {
        const converted = currencyService.convert(
          j.totalExposure,
          j.currency,
          reportingCurrency
        ).targetAmount;
        return {
          code: j.jurisdiction,
          label: isArabic
            ? SHORT_COUNTRY_LABEL[j.jurisdiction]?.ar || j.countryNameAr
            : SHORT_COUNTRY_LABEL[j.jurisdiction]?.en || j.jurisdiction,
          valueM: Number((converted / 1_000_000).toFixed(2)),
          rawAmount: converted,
          entityCount: j.entityCount,
        };
      })
      .sort((a, b) => a.valueM - b.valueM);
  }, [data.exposureByJurisdiction, currencyService, reportingCurrency, isArabic]);

  const urgentCount = useMemo(
    () => data.upcomingObligations.filter((o) => o.daysRemaining <= 7).length,
    [data.upcomingObligations]
  );

  const [isDrillDownOpen, setIsDrillDownOpen] = useState(false);
  const [activeDrillDownRecord, setActiveDrillDownRecord] = useState<DrillDownRecord | null>(null);
  const [activeMetricLabel, setActiveMetricLabel] = useState<string>('Tax Liabilities');

  const openDrillDown = (recordId: string, metricLabel: string) => {
    const record =
      data.drillDownCatalog.find((r) => r.id === recordId) || data.drillDownCatalog[0];
    setActiveDrillDownRecord(record);
    setActiveMetricLabel(metricLabel);
    setIsDrillDownOpen(true);
  };

  const handleApprove = (approvalId: string) => {
    setData((prev) => ({
      ...prev,
      pendingApprovals: prev.pendingApprovals.filter((a) => a.id !== approvalId),
      summary: {
        ...prev.summary,
        pendingApprovalsCount: Math.max(0, prev.summary.pendingApprovalsCount - 1),
      },
    }));
  };

  const totalPendingApprovals =
    data.summary.pendingApprovalsCount + accountingSnapshot.pendingJournals;

  const momLabel = `${trendTotals.allPct >= 0 ? '+' : ''}${trendTotals.allPct.toFixed(1)}% MoM`;

  const metricItems: MetricStripItem[] = isPractice
    ? [
        {
          label: isArabic ? 'الالتزامات الضريبية' : 'Tax Exposure',
          value: `${reportingCurrency} ${(data.summary.totalTaxExposure / 1_000_000).toFixed(2)}M`,
          delta: momLabel,
          deltaTone: trendTotals.allPct > 5 ? 'warning' : 'neutral',
          sublabel: isArabic ? 'ضريبة الشركات والقيمة المضافة والاستقطاع' : 'CIT, VAT, WHT & Zakat',
          onClick: () => openDrillDown('DD-EXP-001', 'Consolidated Tax Exposure'),
        },
        {
          label: isArabic ? 'الاعتمادات المعلقة' : 'Pending Approvals',
          value: String(totalPendingApprovals),
          tone: totalPendingApprovals > 0 ? 'warning' : 'positive',
          sublabel: isArabic
            ? `${data.summary.pendingApprovalsCount} ضريبي · ${accountingSnapshot.pendingJournals} قيد`
            : `${data.summary.pendingApprovalsCount} tax · ${accountingSnapshot.pendingJournals} journal`,
          onClick: () => onNavigate('workflows'),
        },
        {
          label: isArabic ? 'مستحقة خلال 7 أيام' : 'Due Within 7 Days',
          value: String(urgentCount),
          tone: urgentCount > 0 ? 'critical' : 'positive',
          sublabel: isArabic
            ? `${data.summary.upcomingDeadlinesCount} التزاماً قادماً`
            : `${data.summary.upcomingDeadlinesCount} total filings scheduled`,
          onClick: () => onNavigate('compliance'),
        },
        {
          label: isArabic ? 'العملاء النشطون' : 'Active Clients',
          value: String(activeClients.length),
          sublabel: isArabic
            ? `${legalEntities.length} كياناً قانونياً`
            : `${legalEntities.length} legal entities in scope`,
          onClick: () => onNavigate('clients'),
        },
      ]
    : [
        {
          label: isArabic ? 'الالتزامات الضريبية' : 'Tax Liabilities',
          value: `${reportingCurrency} ${(data.summary.totalTaxExposure / 1_000_000).toFixed(2)}M`,
          delta: momLabel,
          deltaTone: trendTotals.allPct > 5 ? 'warning' : 'neutral',
          sublabel: isArabic ? 'ضريبة الشركات والقيمة المضافة والاستقطاع' : 'CIT, VAT, WHT & Zakat',
          onClick: () => openDrillDown('DD-EXP-001', 'Consolidated Tax Liabilities'),
        },
        {
          label: isArabic ? 'الاعتمادات المعلقة' : 'Approvals Required',
          value: String(totalPendingApprovals),
          tone: totalPendingApprovals > 0 ? 'warning' : 'positive',
          sublabel: isArabic
            ? `${data.summary.pendingApprovalsCount} ضريبي · ${accountingSnapshot.pendingJournals} قيد`
            : `${data.summary.pendingApprovalsCount} tax · ${accountingSnapshot.pendingJournals} journal`,
          onClick: () => onNavigate('workflows'),
        },
        {
          label: isArabic ? 'مستحقة خلال 7 أيام' : 'Due Within 7 Days',
          value: String(urgentCount),
          tone: urgentCount > 0 ? 'critical' : 'positive',
          sublabel: isArabic
            ? `${data.summary.upcomingDeadlinesCount} إقراراً مجدولاً`
            : `${data.summary.upcomingDeadlinesCount} upcoming filings`,
          onClick: () => onNavigate('compliance'),
        },
        {
          label: isArabic ? 'الالتزام في الموعد' : 'On-Time Compliance',
          value: `${data.summary.complianceScorePct}%`,
          tone: 'positive',
          sublabel: accountingSnapshot.isReconciled
            ? isArabic
              ? 'الأستاذ العام متوازن'
              : `Ledger balanced (${accountingSnapshot.postedJournals}/${accountingSnapshot.totalJournals} posted)`
            : isArabic
              ? 'يوجد فرق مطابقة'
              : 'Ledger variance detected',
          onClick: () => onNavigate('accounting'),
        },
      ];

  // Primary Chart: Stacked Bar (All) or Crisp Single-Series Column/Line
  const exposureTrendOption: echarts.EChartsOption = useMemo(() => {
    const months = data.monthlyExposureTrend.months;
    const isAll = seriesFilter === 'ALL';

    const seriesDefs: Array<{
      key: Exclude<TaxSeriesFilter, 'ALL'>;
      name: string;
      values: number[];
      color: string;
    }> = [
      { key: 'CIT', name: 'CIT', values: data.monthlyExposureTrend.cit, color: chartTokens.primary },
      { key: 'VAT', name: 'VAT', values: data.monthlyExposureTrend.vat, color: chartTokens.secondary },
      { key: 'WHT', name: 'WHT', values: data.monthlyExposureTrend.wht, color: chartTokens.tertiary },
      { key: 'ZAKAT', name: 'Zakat', values: data.monthlyExposureTrend.zakat, color: chartTokens.neutral },
    ];

    const activeDefs = isAll ? seriesDefs : seriesDefs.filter((s) => s.key === seriesFilter);

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: any) => {
          const rows = Array.isArray(params) ? params : [params];
          const total = rows.reduce((acc: number, r: any) => acc + Number(r.value || 0), 0);
          const header = `<div style="font-weight:600;margin-bottom:6px;">${rows[0]?.axisValue || ''}</div>`;
          const body = rows
            .map(
              (r: any) =>
                `<div style="display:flex;justify-content:space-between;gap:16px;font-size:11px;margin-top:2px;">` +
                `<span><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${r.color};margin-right:6px;"></span>${r.seriesName}</span>` +
                `<span style="font-family:'JetBrains Mono',monospace;">${reportingCurrency} ${Number(r.value).toFixed(2)}M</span>` +
                `</div>`
            )
            .join('');
          const footer =
            rows.length > 1
              ? `<div style="display:flex;justify-content:space-between;gap:16px;font-size:11px;font-weight:600;border-top:1px solid rgba(255,255,255,0.16);margin-top:6px;padding-top:5px;"><span>Total</span><span style="font-family:'JetBrains Mono',monospace;">${reportingCurrency} ${total.toFixed(2)}M</span></div>`
              : '';
          return header + body + footer;
        },
      },
      legend: isAll
        ? {
            bottom: 0,
            itemWidth: 10,
            itemHeight: 10,
            itemGap: 18,
            textStyle: { color: chartTokens.axis, fontSize: 11 },
          }
        : undefined,
      grid: { left: 8, right: 12, top: 14, bottom: isAll ? 36 : 16, containLabel: true },
      xAxis: {
        type: 'category',
        data: months,
        axisLine: { lineStyle: { color: chartTokens.axisLine } },
        axisTick: { show: false },
        axisLabel: { color: chartTokens.axis, fontSize: 11, margin: 10 },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLabel: {
          color: chartTokens.axis,
          fontSize: 11,
          formatter: (val: number) => `${val}M`,
        },
        splitLine: { lineStyle: { color: chartTokens.grid, type: 'dashed' } },
      },
      series: activeDefs.map((s, idx) => ({
        name: s.name,
        type: 'bar',
        stack: isAll ? 'total' : undefined,
        barMaxWidth: isAll ? 34 : 38,
        data: s.values,
        itemStyle: {
          color: s.color,
          borderRadius:
            !isAll || idx === activeDefs.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0],
        },
      })),
    };
  }, [data.monthlyExposureTrend, seriesFilter, chartTokens, reportingCurrency]);

  // Secondary Chart: Accurate Currency-Converted Exposure by Jurisdiction
  const jurisdictionExposureOption: echarts.EChartsOption = useMemo(() => {
    const isSingle = jurisdictionBars.length === 1;
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: any) => {
          const p = Array.isArray(params) ? params[0] : params;
          return `<div style="font-weight:600;margin-bottom:2px;">${p.name}</div><div style="font-family:'JetBrains Mono',monospace;font-size:11px;">${reportingCurrency} ${Number(p.value).toFixed(2)}M</div>`;
        },
      },
      grid: { left: 4, right: 62, top: 8, bottom: 8, containLabel: true },
      xAxis: {
        type: 'value',
        show: false,
      },
      yAxis: {
        type: 'category',
        data: jurisdictionBars.map((j) => j.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: chartTokens.axis, fontSize: 12, fontWeight: 500 },
      },
      series: [
        {
          name: 'Exposure',
          type: 'bar',
          barWidth: isSingle ? 28 : 16,
          showBackground: true,
          backgroundStyle: {
            color: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(22,38,59,0.05)',
            borderRadius: 3,
          },
          data: jurisdictionBars.map((j) => j.valueM),
          itemStyle: {
            color: chartTokens.primary,
            borderRadius: 3,
          },
          label: {
            show: true,
            position: isArabic ? 'left' : 'right',
            distance: 8,
            color: chartTokens.axis,
            fontSize: 11,
            fontFamily: "'JetBrains Mono', monospace",
            formatter: '{c}M',
          },
        },
      ],
    };
  }, [jurisdictionBars, chartTokens, reportingCurrency, isDark, isArabic]);

  const filterTabs: Array<{ id: TaxSeriesFilter; label: string }> = [
    { id: 'ALL', label: isArabic ? 'الكل' : 'All' },
    { id: 'CIT', label: 'CIT' },
    { id: 'VAT', label: 'VAT' },
    { id: 'WHT', label: 'WHT' },
    { id: 'ZAKAT', label: isArabic ? 'الزكاة' : 'Zakat' },
  ];

  const sortedObligations = useMemo(
    () => [...data.upcomingObligations].sort((a, b) => a.daysRemaining - b.daysRemaining).slice(0, 5),
    [data.upcomingObligations]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader
        breadcrumbs={[
          { label: isPractice ? (isArabic ? 'المكتب' : 'Practice') : (isArabic ? 'الأعمال' : 'Business') },
          { label: isArabic ? 'نظرة عامة' : 'Overview' },
        ]}
        title={
          isPractice
            ? isArabic
              ? 'ملخص المكتب الاستشاري'
              : 'Practice Overview'
            : isArabic
              ? 'ملخص الضرائب والمالية'
              : 'Executive Overview'
        }
        meta={[
          workspace.isConsolidatedAllGCC
            ? isArabic
              ? 'دول الخليج (6)'
              : 'All GCC (6)'
            : `${workspace.jurisdictionName}`,
          reportingCurrency,
          financialPeriod,
        ]}
        actions={
          <>
            <Button
              variant="outline"
              size="compact"
              onClick={() => onNavigate(isPractice ? 'engagements' : 'reports')}
            >
              {isPractice
                ? isArabic
                  ? 'التعاقدات'
                  : 'Engagements'
                : isArabic
                  ? 'التقارير'
                  : 'Reports'}
            </Button>
            <Button
              variant="primary"
              size="compact"
              onClick={() => onNavigate('live-workflow')}
            >
              {isArabic ? 'سير العمل' : 'New Filing'}
            </Button>
          </>
        }
      />

      {/* Band 1: Single Executive 4-KPI Strip */}
      <MetricStrip items={metricItems} />

      {/* Band 2: Primary Visual Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8">
          <Card
            className="h-full flex flex-col"
            title={
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'اتجاه الالتزامات الضريبية' : 'Tax Liability Trend'}
                </span>
                <div className="flex items-baseline gap-2.5">
                  <span className="font-display text-xl font-bold tabular-nums text-[var(--color-text-primary)]">
                    {reportingCurrency} {trendTotals.latest.toFixed(2)}M
                  </span>
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      trendTotals.pctChange > 5
                        ? 'text-[var(--status-warning-fg)]'
                        : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {trendTotals.pctChange >= 0 ? '+' : ''}
                    {trendTotals.pctChange.toFixed(1)}% {isArabic ? 'شهرياً' : 'vs prior month'}
                  </span>
                </div>
              </div>
            }
            headerAction={
              <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                {filterTabs.map((tab) => {
                  const active = seriesFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSeriesFilter(tab.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-xs'
                          : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            }
          >
            <EChartsWrapper
              option={exposureTrendOption}
              height={240}
              ariaLabel="Tax Liability Trend Chart"
              isRTL={isArabic}
            />
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card
            className="h-full flex flex-col"
            title={isArabic ? 'حسب الدولة' : 'By Jurisdiction'}
            subtitle={`${reportingCurrency} ${isArabic ? 'مليون' : 'millions'}`}
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
              >
                <span>{isArabic ? 'التقرير' : 'View'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            }
          >
            <div className="flex-1 flex flex-col justify-center">
              <EChartsWrapper
                option={jurisdictionExposureOption}
                height={248}
                ariaLabel="Exposure by Jurisdiction Chart"
                isRTL={isArabic}
              />
            </div>
          </Card>
        </div>
      </div>

      {/* Band 3: Action Queue (Approvals & Upcoming Filings) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6">
          <Card
            className="h-full flex flex-col"
            title={isArabic ? 'بانتظار الاعتماد' : 'Approvals Required'}
            subtitle={
              data.pendingApprovals.length > 0
                ? isArabic
                  ? `${data.pendingApprovals.length} عناصر تتطلب توقيعاً`
                  : `${data.pendingApprovals.length} items pending sign-off`
                : isArabic
                  ? 'لا توجد طلبات معلقة'
                  : 'All caught up'
            }
            padding="none"
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('workflows')}
                className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <span>{isArabic ? 'الكل' : 'All'}</span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            }
          >
            <div className="divide-y divide-[var(--color-border)]">
              {data.pendingApprovals.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                  {isArabic ? 'لا توجد اعتمادات معلقة' : 'No pending approvals in queue.'}
                </div>
              ) : (
                data.pendingApprovals.map((app) => (
                  <div
                    key={app.id}
                    className="px-4 py-3.5 flex items-start justify-between gap-4 hover:bg-[var(--color-surface-elevated)]/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[13px] font-medium text-[var(--color-text-primary)] truncate">
                        {isArabic ? app.titleAr : app.titleEn}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] truncate">
                        {app.entityName}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{app.initiatedBy.split('(')[0].trim()}</span>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-2">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--color-text-primary)] financial-isolate">
                        {formatMoney(app.amount, app.currency)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="compact"
                          onClick={() => openDrillDown('DD-EXP-002', 'Approval Audit Trace')}
                        >
                          {isArabic ? 'فحص' : 'Inspect'}
                        </Button>
                        <Button
                          variant="primary"
                          size="compact"
                          leftIcon={<Check className="w-3 h-3" />}
                          onClick={() => handleApprove(app.id)}
                        >
                          {isArabic ? 'اعتماد' : 'Approve'}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <Card
            className="h-full flex flex-col"
            title={isArabic ? 'الإقرارات القادمة' : 'Upcoming Filings'}
            subtitle={isArabic ? 'مرتبة حسب تاريخ الاستحقاق' : 'Sorted by due date'}
            padding="none"
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('compliance')}
                className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <span>{isArabic ? 'التقويم' : 'Calendar'}</span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/60 text-[11px] font-medium text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5 text-start font-medium">{isArabic ? 'الإقرار' : 'Filing'}</th>
                    <th className="px-3 py-2.5 text-start font-medium whitespace-nowrap">{isArabic ? 'الاستحقاق' : 'Due'}</th>
                    <th className="px-3 py-2.5 text-end font-medium whitespace-nowrap">{isArabic ? 'المقدر' : 'Estimate'}</th>
                    <th className="px-4 py-2.5 text-end font-medium whitespace-nowrap">{isArabic ? 'المتبقي' : 'Timing'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {sortedObligations.map((obl) => {
                    const isUrgent = obl.daysRemaining <= 7;
                    const isSoon = obl.daysRemaining <= 21 && !isUrgent;
                    return (
                      <tr
                        key={obl.id}
                        className="hover:bg-[var(--color-surface-elevated)]/60 transition-colors"
                      >
                        <td className="px-4 py-2.5 min-w-[180px]">
                          <div className="font-medium text-[var(--color-text-primary)] truncate max-w-[230px]">
                            {isArabic ? obl.titleAr : obl.titleEn}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[230px]">
                            {obl.authority} · {obl.entityName}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                          {obl.dueDate}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono font-medium tabular-nums text-[var(--color-text-primary)] whitespace-nowrap">
                          <span className="financial-isolate">
                            {formatMoney(obl.estimatedAmount, obl.currency)}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-2.5 text-end font-medium whitespace-nowrap tabular-nums ${
                            isUrgent
                              ? 'text-[var(--status-critical-fg)]'
                              : isSoon
                                ? 'text-[var(--status-warning-fg)]'
                                : 'text-[var(--color-text-secondary)]'
                          }`}
                        >
                          {obl.daysRemaining}d{isUrgent ? (isArabic ? ' · عاجل' : ' · Due soon') : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      {/* Band 4: Ledger Control & Authority Filing Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5">
          <Card
            className="h-full flex flex-col"
            title={isArabic ? 'توازن الأستاذ العام' : 'Trial Balance Summary'}
            subtitle={isArabic ? 'الأرصدة المرحلة بالعملة الوظيفية' : 'Posted control totals by currency'}
            padding="none"
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('accounting')}
                className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <span>{isArabic ? 'الأستاذ العام' : 'Ledger'}</span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            }
            footer={
              <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                <span>{isArabic ? 'القيود غير المرحلة' : 'Unposted journals'}</span>
                <span className="font-mono tabular-nums text-[var(--color-text-primary)]">
                  {accountingSnapshot.pendingJournals} pending · {accountingSnapshot.draftJournals} draft
                </span>
              </div>
            }
          >
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/60 text-[11px] font-medium text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5 text-start font-medium">{isArabic ? 'العملة' : 'Currency'}</th>
                    <th className="px-3 py-2.5 text-end font-medium">{isArabic ? 'المدين' : 'Debits'}</th>
                    <th className="px-3 py-2.5 text-end font-medium">{isArabic ? 'الدائن' : 'Credits'}</th>
                    <th className="px-4 py-2.5 text-end font-medium">{isArabic ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {[accountingSnapshot.aedTB, accountingSnapshot.sarTB].map((tb) => (
                    <tr key={tb.currency} className="hover:bg-[var(--color-surface-elevated)]/60 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-[var(--color-text-primary)]">
                          {tb.currency}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                          {tb.postedJournalCount} {isArabic ? 'مرحل' : 'posted'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums text-[var(--color-text-primary)] whitespace-nowrap">
                        {tb.totalDebits.toLocaleString(undefined, {
                          minimumFractionDigits: tb.currencyDecimals,
                        })}
                      </td>
                      <td className="px-3 py-3 text-end font-mono tabular-nums text-[var(--color-text-primary)] whitespace-nowrap">
                        {tb.totalCredits.toLocaleString(undefined, {
                          minimumFractionDigits: tb.currencyDecimals,
                        })}
                      </td>
                      <td
                        className={`px-4 py-3 text-end font-medium whitespace-nowrap ${
                          tb.isBalanced
                            ? 'text-[var(--status-success-fg)]'
                            : 'text-[var(--status-critical-fg)]'
                        }`}
                      >
                        {tb.isBalanced
                          ? isArabic
                            ? 'متوازن'
                            : 'Balanced'
                          : isArabic
                            ? 'فرق'
                            : 'Variance'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card
            className="h-full flex flex-col"
            title={isArabic ? 'الالتزام لدى الجهات الضريبية' : 'Filing Performance by Authority'}
            subtitle={isArabic ? 'نسبة التسليم في الموعد المحدد' : 'On-time submission rate across GCC authorities'}
            padding="none"
            headerAction={
              <button
                type="button"
                onClick={() => onNavigate('compliance')}
                className="text-xs font-medium text-[var(--color-accent-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <span>{isArabic ? 'التفاصيل' : 'Details'}</span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/60 text-[11px] font-medium text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5 text-start font-medium">{isArabic ? 'الجهة' : 'Authority'}</th>
                    <th className="px-3 py-2.5 text-start font-medium">{isArabic ? 'التسليم في الموعد' : 'On-Time Rate'}</th>
                    <th className="px-3 py-2.5 text-end font-medium whitespace-nowrap">{isArabic ? 'الإقرارات' : 'Filings'}</th>
                    <th className="px-4 py-2.5 text-end font-medium whitespace-nowrap">{isArabic ? 'النسبة' : 'Score'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {data.complianceAuthorityStatus.map((row) => (
                    <tr
                      key={row.authority}
                      className="hover:bg-[var(--color-surface-elevated)]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-medium text-[var(--color-text-primary)] whitespace-nowrap">
                        {row.authority}
                      </td>
                      <td className="px-3 py-2.5 w-44">
                        <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--color-accent-primary)] transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, row.score))}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono tabular-nums text-[var(--color-text-secondary)] whitespace-nowrap">
                        {row.filingsOnTime} / {row.totalFilings}
                      </td>
                      <td className="px-4 py-2.5 text-end font-mono font-semibold tabular-nums text-[var(--color-text-primary)] whitespace-nowrap">
                        {row.score.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      {/* 4-Tier Metric Drill-Down Modal */}
      <MetricDrillDownModal
        isOpen={isDrillDownOpen}
        onClose={() => setIsDrillDownOpen(false)}
        record={activeDrillDownRecord}
        metricLabel={activeMetricLabel}
        onNavigate={onNavigate}
        currentLang={currentLang}
      />
    </div>
  );
};
