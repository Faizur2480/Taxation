import React, { useEffect, useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CountryFlagIcon } from '../country';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { COLOR_TOKENS, getChartPalette } from '../../../packages/design-system/src/tokens/colors';
import { Layers, Shield, Globe, Users } from 'lucide-react';

export interface LiveJurisdictionRow {
  countryCode: string;
  currency: string;
  entityCount: number;
  transactionCount: number;
  openObligations: number;
  taxExposure: string;
}

export interface LivePriorityActionRow {
  id: string;
  kind: 'APPROVAL' | 'OBLIGATION' | 'RISK';
  jurisdiction: string;
  entityId: string | null;
  entityName: string;
  title: string;
  status: string;
  dueDate: string | null;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  routeTarget: string;
}

export interface LiveAnalyticsSummaryInput {
  transactionsCount: number | null;
  postedTransactionsCount: number | null;
  documentsCount: number | null;
  openRisksCount: number | null;
  openObligationsCount: number | null;
  overdueObligationsCount: number | null;
  dueIn7DaysCount: number | null;
  pendingApprovalsCount: number | null;
  jurisdictionBreakdown: LiveJurisdictionRow[];
  priorityActions: LivePriorityActionRow[];
}

export type LiveRangeFilter = 'ALL' | '30D' | '90D' | '12M' | 'YTD';

interface PlatformOverviewMini {
  tenantCount: number;
  activeCountryCount: number;
  totalModules: number;
  totalRoles: number;
  countries: Array<{
    code: string;
    enabledModuleCount: number;
    roleCount: number;
  }>;
}

interface LiveAnalyticsBandProps {
  summary: LiveAnalyticsSummaryInput | null;
  loading: boolean;
  isArabic: boolean;
  rangeFilter: LiveRangeFilter;
  onRangeChange: (r: LiveRangeFilter) => void;
}

export const LiveAnalyticsBand: React.FC<LiveAnalyticsBandProps> = ({
  summary,
  loading,
  isArabic,
  rangeFilter,
  onRangeChange,
}) => {
  const { isDark } = useTheme();
  const { effectiveAccess, apiFetch } = useWorkspace();
  const isPlatformSuperAdmin = Boolean(effectiveAccess?.isPlatformSuperAdmin);

  const [platformStats, setPlatformStats] = useState<PlatformOverviewMini | null>(null);

  useEffect(() => {
    if (!isPlatformSuperAdmin) {
      setPlatformStats(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await apiFetch('/api/v1/e2e/rbac/overview');
        const body = await res.json().catch(() => null);
        if (!active || !res.ok || !body?.success || !body?.data) return;
        const d = body.data;
        const totalRoles = Object.values(d.countryRoles || {}).reduce<number>(
          (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
          d.platformRole ? 1 : 0
        );
        setPlatformStats({
          tenantCount: Number(d.platformRole?.tenantCount ?? d.tenants?.length ?? 0),
          activeCountryCount: Number(d.platformRole?.activeCountryCount ?? d.countries?.length ?? 0),
          totalModules: Number(d.totalModules ?? 0),
          totalRoles,
          countries: (d.countries || []).map((c: any) => ({
            code: String(c.code),
            enabledModuleCount: Number(c.enabledModuleCount ?? 0),
            roleCount: Number(c.roleCount ?? 0),
          })),
        });
      } catch {
        // Keep null gracefully if unavailable
      }
    })();
    return () => {
      active = false;
    };
  }, [isPlatformSuperAdmin, apiFetch]);

  const chartPalette = getChartPalette(isDark);
  const themePalette = isDark ? COLOR_TOKENS.palette.dark : COLOR_TOKENS.palette.light;
  const axisColor = chartPalette.axis;
  const gridColor = chartPalette.grid;

  // Filter priority actions by selected range window relative to today
  const filteredActions = useMemo(() => {
    const actions = summary?.priorityActions || [];
    if (rangeFilter === 'ALL') return actions;
    const now = Date.now();
    const yearStart = new Date(new Date().getFullYear(), 0, 1).getTime();
    return actions.filter((a) => {
      if (!a.dueDate) return true;
      const t = new Date(a.dueDate).getTime();
      if (Number.isNaN(t)) return true;
      const diffDays = (t - now) / (1000 * 60 * 60 * 24);
      if (rangeFilter === '30D') return diffDays <= 30;
      if (rangeFilter === '90D') return diffDays <= 90;
      if (rangeFilter === '12M') return diffDays <= 365;
      if (rangeFilter === 'YTD') return t >= yearStart && t <= new Date(new Date().getFullYear(), 11, 31).getTime();
      return true;
    });
  }, [summary?.priorityActions, rangeFilter]);

  // 1. Donut Chart: Real Filing & Obligation Status Distribution
  const statusDonutOption: echarts.EChartsOption = useMemo(() => {
    const overdue = summary?.overdueObligationsCount ?? 0;
    const due7 = summary?.dueIn7DaysCount ?? 0;
    const openOther = Math.max(0, (summary?.openObligationsCount ?? 0) - overdue - due7);
    const approvals = summary?.pendingApprovalsCount ?? 0;
    const posted = summary?.postedTransactionsCount ?? 0;
    const data: Array<{ value: number; name: string; itemStyle: { color: string } }> = [
      { value: overdue, name: isArabic ? 'متأخر' : 'Overdue', itemStyle: { color: chartPalette.negative } },
      { value: due7, name: isArabic ? 'مستحق خلال 7 أيام' : 'Due ≤ 7d', itemStyle: { color: chartPalette.warning } },
      { value: openOther, name: isArabic ? 'قيد الانتظار' : 'Upcoming Open', itemStyle: { color: chartPalette.primary } },
      { value: approvals, name: isArabic ? 'موافقات معلقة' : 'Approvals', itemStyle: { color: chartPalette.blue } },
      { value: posted, name: isArabic ? 'معاملات مرحّلة' : 'Posted Tx', itemStyle: { color: chartPalette.green } },
    ].filter((d) => d.value > 0);

    const hasData = data.length > 0;
    if (!hasData) return { series: [] };

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: chartPalette.tooltipBg,
        borderColor: chartPalette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartPalette.tooltipText, fontSize: 11.5 },
        formatter: '{b}: <b>{c}</b> ({d}%)',
      },
      legend: {
        bottom: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 10,
        textStyle: { color: axisColor, fontSize: 10.5 },
      },
      series: [
        {
          name: isArabic ? 'حالة الالتزامات' : 'Compliance Status',
          type: 'pie',
          radius: ['48%', '72%'],
          center: ['50%', '42%'],
          avoidLabelOverlap: true,
          label: { show: false },
          itemStyle: { borderColor: themePalette.surface, borderWidth: 2 },
          data,
        },
      ],
    };
  }, [summary, isArabic, axisColor, chartPalette, themePalette]);

  const hasStatusDonutData = Boolean(
    summary &&
      ((summary.overdueObligationsCount ?? 0) > 0 ||
        (summary.dueIn7DaysCount ?? 0) > 0 ||
        Math.max(
          0,
          (summary.openObligationsCount ?? 0) -
            (summary.overdueObligationsCount ?? 0) -
            (summary.dueIn7DaysCount ?? 0)
        ) > 0 ||
        (summary.pendingApprovalsCount ?? 0) > 0 ||
        (summary.postedTransactionsCount ?? 0) > 0)
  );

  // 2. Bar Chart: Jurisdiction Activity Comparison (Entities vs Open Obligations vs Tx)
  const jurisdictionBarOption: echarts.EChartsOption = useMemo(() => {
    const rows = summary?.jurisdictionBreakdown || [];
    const labels = rows.map((r) => r.countryCode);
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: chartPalette.tooltipBg,
        borderColor: chartPalette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartPalette.tooltipText, fontSize: 11.5 },
      },
      legend: {
        top: 0,
        icon: 'roundRect',
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { color: axisColor, fontSize: 10.5 },
      },
      grid: { left: 10, right: 10, top: 30, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: labels.length > 0 ? labels : ['—'],
        axisLabel: { color: axisColor, fontSize: 11, fontWeight: 600 },
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: axisColor, fontSize: 10.5 },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        {
          name: isArabic ? 'الكيانات' : 'Entities',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: chartPalette.primary, borderRadius: [3, 3, 0, 0] },
          data: rows.map((r) => r.entityCount),
        },
        {
          name: isArabic ? 'الالتزامات' : 'Obligations',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: chartPalette.secondary, borderRadius: [3, 3, 0, 0] },
          data: rows.map((r) => r.openObligations),
        },
        {
          name: isArabic ? 'المعاملات' : 'Tx',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: chartPalette.green, borderRadius: [3, 3, 0, 0] },
          data: rows.map((r) => r.transactionCount),
        },
      ],
    };
  }, [summary?.jurisdictionBreakdown, isArabic, axisColor, gridColor, chartPalette]);

  // 3. Line Chart: Statutory Filing Deadline Schedule (derived strictly from real persisted dueDates)
  const deadlineLineOption: echarts.EChartsOption = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const act of filteredActions) {
      if (!act.dueDate) continue;
      const d = new Date(act.dueDate);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      byMonth.set(key, (byMonth.get(key) || 0) + 1);
    }
    const keys = Array.from(byMonth.keys()).sort();
    const monthly = keys.map((k) => byMonth.get(k) || 0);
    let cum = 0;
    const cumulative = monthly.map((v) => {
      cum += v;
      return cum;
    });

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: chartPalette.tooltipBg,
        borderColor: chartPalette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartPalette.tooltipText, fontSize: 11.5 },
      },
      legend: {
        top: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: axisColor, fontSize: 10.5 },
      },
      grid: { left: 10, right: 12, top: 30, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: keys.length > 0 ? keys : [isArabic ? 'لا يوجد' : 'None'],
        axisLabel: { color: axisColor, fontSize: 10.5 },
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: axisColor, fontSize: 10.5 },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        {
          name: isArabic ? 'استحقاقات الشهر' : 'Due in Month',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: chartPalette.warning, borderRadius: [3, 3, 0, 0] },
          data: monthly.length > 0 ? monthly : [0],
        },
        {
          name: isArabic ? 'التراكمي' : 'Cumulative Due',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          itemStyle: { color: chartPalette.primary },
          lineStyle: { width: 2.2, color: chartPalette.primary },
          areaStyle: {
            color: chartPalette.primary,
            opacity: isDark ? 0.14 : 0.08,
          },
          data: cumulative.length > 0 ? cumulative : [0],
        },
      ],
    };
  }, [filteredActions, isArabic, axisColor, gridColor, isDark, chartPalette]);

  const hasDeadlinePoints = useMemo(() => {
    return filteredActions.some((act) => {
      if (!act.dueDate) return false;
      return !Number.isNaN(new Date(act.dueDate).getTime());
    });
  }, [filteredActions]);

  // 4. Platform Governance Bar Chart (Platform Super Admin only)
  const platformBarOption: echarts.EChartsOption = useMemo(() => {
    const cs = platformStats?.countries || [];
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: chartPalette.tooltipBg,
        borderColor: chartPalette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartPalette.tooltipText, fontSize: 11.5 },
      },
      legend: {
        top: 0,
        icon: 'roundRect',
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { color: axisColor, fontSize: 10.5 },
      },
      grid: { left: 10, right: 10, top: 30, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: cs.map((c) => c.code),
        axisLabel: { color: axisColor, fontSize: 11, fontWeight: 600 },
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: axisColor, fontSize: 10.5 },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        {
          name: isArabic ? 'الوحدات المفعلة' : 'Enabled Modules',
          type: 'bar',
          barMaxWidth: 22,
          itemStyle: { color: chartPalette.primary, borderRadius: [3, 3, 0, 0] },
          data: cs.map((c) => c.enabledModuleCount),
        },
        {
          name: isArabic ? 'الأدوار المعرّفة' : 'Country Roles',
          type: 'bar',
          barMaxWidth: 22,
          itemStyle: { color: chartPalette.secondary, borderRadius: [3, 3, 0, 0] },
          data: cs.map((c) => c.roleCount),
        },
      ],
    };
  }, [platformStats, isArabic, axisColor, gridColor, chartPalette]);

  return (
    <div className="flex-1 flex flex-col justify-between gap-4">
      {/* KPI Stat Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-busy={loading ? 'true' : 'false'}>
        {[
          {
            label: isArabic ? 'المعاملات' : 'Transactions',
            value: summary?.transactionsCount ?? null,
          },
          {
            label: isArabic ? 'المرحّلة' : 'Posted Tx',
            value: summary?.postedTransactionsCount ?? null,
          },
          {
            label: isArabic ? 'المستندات' : 'Documents',
            value: summary?.documentsCount ?? null,
          },
          {
            label: isArabic ? 'المخاطر المفتوحة' : 'Open Risks',
            value: summary?.openRisksCount ?? null,
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2.5"
          >
            <div className="text-[11px] text-[var(--color-text-muted)]">{stat.label}</div>
            {loading ? (
              <div className="h-6 w-12 rounded bg-[var(--surface-muted)] animate-pulse mt-1" aria-hidden="true" />
            ) : (
              <div className="font-mono text-[20px] font-semibold text-[var(--color-text-primary)] tabular-nums mt-0.5">
                {stat.value === null ? (isArabic ? 'غير متاح' : 'N/A') : stat.value}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Platform Admin Governance Strip & Country Matrix Chart */}
      {isPlatformSuperAdmin && platformStats && (
        <div className="rounded-lg border border-[var(--brand-gold)]/30 bg-[var(--brand-gold-tint)]/40 dark:bg-[var(--surface-elevated)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12px] font-bold text-[var(--color-text-primary)] inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[var(--brand-gold)]" />
              <span>{isArabic ? 'تحليلات حوكمة المنصة (6 دول)' : 'Platform Governance Analytics (6 GCC Countries)'}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--color-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[var(--brand-gold)]" /> {platformStats.tenantCount} {isArabic ? 'مؤسسة' : 'tenants'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Globe className="w-3 h-3 text-[var(--color-accent-primary)]" /> {platformStats.activeCountryCount} {isArabic ? 'دول' : 'countries'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3 h-3 text-[var(--color-success)]" /> {platformStats.totalModules} {isArabic ? 'وحدة' : 'modules'} · {platformStats.totalRoles} {isArabic ? 'دور' : 'roles'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {platformStats.countries.map((c) => (
              <span
                key={c.code}
                title={`${c.code}: ${c.enabledModuleCount}m / ${c.roleCount}r`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[10.5px] font-mono text-[var(--color-text-primary)]"
              >
                <CountryFlagIcon code={c.code} size="xs" />
                <span className="text-[var(--color-text-muted)]">{c.enabledModuleCount}m / {c.roleCount}r</span>
              </span>
            ))}
          </div>
          <EChartsWrapper
            option={platformBarOption}
            height={170}
            ariaLabel={isArabic ? 'الوحدات المفعلة والأدوار لكل دولة خليجية' : 'Enabled modules and configured roles per GCC country'}
            isRTL={isArabic}
          />
        </div>
      )}

      {/* Operational Charts Grid: Donut + Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)]/40 p-3 flex flex-col">
          <div className="text-[11.5px] font-semibold mb-1 text-[var(--color-text-primary)]">
            {isArabic ? 'توزيع حالة الالتزامات والإقرارات' : 'Compliance & Filing Status Mix'}
          </div>
          {loading ? (
            <div className="h-[190px] rounded bg-[var(--surface-muted)]/60 animate-pulse" aria-hidden="true" />
          ) : hasStatusDonutData ? (
            <EChartsWrapper
              option={statusDonutOption}
              height={190}
              ariaLabel={isArabic ? 'مخطط توزيع حالة الالتزامات والإقرارات' : 'Compliance and filing status donut chart'}
              isRTL={isArabic}
            />
          ) : (
            <div className="h-[190px] flex items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-xs text-[var(--color-text-muted)] px-4 text-center">
              {isArabic
                ? 'لا توجد التزامات أو معاملات مرحّلة في هذا النطاق بعد.'
                : 'No active obligations, approvals, or posted transactions in this scope.'}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)]/40 p-3 flex flex-col">
          <div className="text-[11.5px] font-semibold mb-1 text-[var(--color-text-primary)]">
            {isArabic ? 'مقارنة النشاط حسب الدولة' : 'Activity Comparison by Jurisdiction'}
          </div>
          {loading ? (
            <div className="h-[190px] rounded bg-[var(--surface-muted)]/60 animate-pulse" aria-hidden="true" />
          ) : (summary?.jurisdictionBreakdown?.length ?? 0) > 0 ? (
            <EChartsWrapper
              option={jurisdictionBarOption}
              height={190}
              ariaLabel={isArabic ? 'مخطط مقارنة النشاط حسب الدولة الخليجية' : 'Activity comparison bar chart by GCC jurisdiction'}
              isRTL={isArabic}
            />
          ) : (
            <div className="h-[190px] flex items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-xs text-[var(--color-text-muted)] px-4 text-center">
              {isArabic
                ? 'لا توجد بيانات دولية لعرضها حالياً.'
                : 'No jurisdiction activity available for the selected filter.'}
            </div>
          )}
        </div>
      </div>

      {/* Deadline Trend Line + Range Filter */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)]/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="text-[11.5px] font-semibold text-[var(--color-text-primary)]">
            {isArabic ? 'الجدول الزمني لاستحقاقات الإقرارات (تراكمي)' : 'Statutory Filing Deadline Timeline (Persisted Obligations)'}
          </div>
          <div
            role="tablist"
            aria-label={isArabic ? 'نطاق الفترة الزمنية' : 'Deadline range filter'}
            className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5"
          >
            {(['30D', '90D', 'YTD', '12M', 'ALL'] as LiveRangeFilter[]).map((rng) => {
              const active = rangeFilter === rng;
              return (
                <button
                  key={rng}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onRangeChange(rng)}
                  className={`px-2 py-0.5 rounded text-[10.5px] font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    active
                      ? 'bg-[var(--brand-gold)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {rng}
                </button>
              );
            })}
          </div>
        </div>
        {loading ? (
          <div className="h-[175px] rounded bg-[var(--surface-muted)]/60 animate-pulse" aria-hidden="true" />
        ) : hasDeadlinePoints ? (
          <EChartsWrapper
            option={deadlineLineOption}
            height={175}
            ariaLabel={isArabic ? 'الجدول الزمني لاستحقاقات الإقرارات' : 'Statutory filing deadlines line and bar chart'}
            isRTL={isArabic}
          />
        ) : (
          <div className="h-[175px] flex items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-xs text-[var(--color-text-muted)] px-4 text-center">
            {isArabic
              ? 'لا توجد مواعيد استحقاق محفوظة ضمن النطاق الزمني المحدد.'
              : 'No persisted filing due dates fall within the selected range.'}
          </div>
        )}
      </div>
    </div>
  );
};
