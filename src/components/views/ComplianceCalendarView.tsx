import React, { useState, useMemo, useEffect, useCallback } from 'react';
import * as echarts from 'echarts';
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ExternalLink,
  ShieldCheck,
  Building2,
  Filter,
  Check,
  Search,
  Bell,
  Download,
  Send,
  Sparkles,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { ComplianceCalendarService } from '../../../packages/compliance-engine/src/index';
import { ComplianceObligationItem, ComplianceTaskStatus } from '../../../packages/compliance-engine/src/types';
import { GCCCountry } from '../../types/architecture';
import { GCCJurisdiction } from '../../../packages/types/src';
import { Language } from '../../i18n/translations';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { CountryFlagIcon } from '../country';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { COLOR_TOKENS } from '../../../packages/design-system/src/tokens/colors';
import { useWorkspace } from '../../context/WorkspaceContext';

interface ComplianceCalendarViewProps {
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  currentLang: Language;
}

export const ComplianceCalendarView: React.FC<ComplianceCalendarViewProps> = ({
  selectedCountry = 'ALL',
  onSelectCountry,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isDark } = useTheme();
  const { isAuthenticated, apiFetch } = useWorkspace();
  const complianceService = ComplianceCalendarService.getInstance();

  const [activeViewMode, setActiveViewMode] = useState<'MONTH' | 'QUARTER' | 'YEAR' | 'MOBILE_TIMELINE'>('MONTH');
  const [mobileFilterTab, setMobileFilterTab] = useState<'today' | 'thisWeek' | 'thisMonth' | 'upcoming'>('thisWeek');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [filingReferenceInput, setFilingReferenceInput] = useState<string>('');
  const [isFilingModalOpen, setIsFilingModalOpen] = useState<boolean>(false);
  const [activeFilingTask, setActiveFilingTask] = useState<ComplianceObligationItem | null>(null);
  const [liveObligations, setLiveObligations] = useState<ComplianceObligationItem[]>([]);
  const [filingError, setFilingError] = useState<string | null>(null);

  const fetchLiveObligations = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await apiFetch('/api/v1/e2e/compliance/obligations');
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success && Array.isArray(body.data)) {
        const mapped: ComplianceObligationItem[] = body.data.map((o: any) => ({
          taskId: o.id,
          titleEn: o.obligation_name,
          titleAr: o.obligation_name,
          entityName: o.legal_name_en || o.legal_entity_id,
          jurisdiction: (o.jurisdiction || 'AE') as GCCJurisdiction,
          taxType: o.tax_type || 'VAT',
          period: o.period_code || '',
          statutoryDeadline: o.due_date,
          daysRemaining: Number(o.daysUntilDue ?? 0),
          status: (o.status === 'FILED' || o.status === 'PAID_RECONCILED'
            ? 'FILED'
            : o.reminderLevel === 'OVERDUE'
              ? 'OVERDUE'
              : o.reminderLevel === 'URGENT'
                ? 'DUE_SOON'
                : 'UPCOMING') as ComplianceTaskStatus,
          authorityName: o.jurisdiction,
          portalName: 'Authority Portal',
          filingReference: o.filing_reference || undefined,
          estimatedLiabilityAmount:
            o.paymentAmountDecimal !== null && o.paymentAmountDecimal !== undefined && o.paymentAmountDecimal !== '' && Number.isFinite(Number(o.paymentAmountDecimal))
              ? Number(o.paymentAmountDecimal)
              : o.estimated_liability_amount !== null && o.estimated_liability_amount !== undefined && Number.isFinite(Number(o.estimated_liability_amount))
                ? Number(o.estimated_liability_amount)
                : null,
          currency: typeof o.currency === 'string' && o.currency.trim() ? o.currency.trim().toUpperCase() : null,
        }));
        setLiveObligations(mapped);
      }
    } catch {
      // Keep UI responsive
    }
  }, [isAuthenticated, apiFetch]);

  useEffect(() => {
    void fetchLiveObligations();
  }, [fetchLiveObligations]);

  // Fetch summary and items: persisted API in authenticated mode, ComplianceCalendarService in preview
  const summary = useMemo(() => {
    if (isAuthenticated) {
      const filtered = liveObligations.filter((o) => selectedCountry === 'ALL' || o.jurisdiction === selectedCountry);
      const totalsByCurrency: Record<string, number> = {};
      for (const o of filtered) {
        if (o.estimatedLiabilityAmount === null || o.estimatedLiabilityAmount === undefined) continue;
        if (!Number.isFinite(o.estimatedLiabilityAmount)) continue;
        const code = (o.currency || '').trim().toUpperCase();
        if (!code) continue;
        totalsByCurrency[code] = (totalsByCurrency[code] || 0) + o.estimatedLiabilityAmount;
      }
      const currencies = Object.keys(totalsByCurrency);
      const singleCurrency = currencies.length === 1 ? currencies[0] : null;
      return {
        totalObligations: filtered.length,
        filedCount: filtered.filter((o) => o.status === 'FILED').length,
        dueWithin7DaysCount: filtered.filter((o) => o.daysRemaining >= 0 && o.daysRemaining <= 7 && o.status !== 'FILED').length,
        overdueCount: filtered.filter((o) => o.status === 'OVERDUE').length,
        totalEstimatedLiability: singleCurrency ? totalsByCurrency[singleCurrency] : null,
        totalsByCurrency,
        currency: singleCurrency,
        obligations: filtered,
      };
    }
    return complianceService.getCalendarSummary({
      jurisdiction: selectedCountry === 'ALL' ? 'ALL' : (selectedCountry as GCCJurisdiction),
    });
  }, [isAuthenticated, liveObligations, selectedCountry, activeFilingTask]);

  const mobileView = useMemo(() => {
    if (isAuthenticated) {
      const scoped = liveObligations.filter((o) => selectedCountry === 'ALL' || o.jurisdiction === selectedCountry);
      return {
        today: scoped.filter((o) => o.daysRemaining <= 0 && o.status !== 'FILED'),
        thisWeek: scoped.filter((o) => o.daysRemaining <= 7 && o.status !== 'FILED'),
        thisMonth: scoped.filter((o) => o.daysRemaining <= 30 && o.status !== 'FILED'),
        upcoming: scoped.filter((o) => o.daysRemaining > 30 || o.status === 'FILED'),
      };
    }
    return complianceService.getMobileCalendarView(selectedCountry === 'ALL' ? 'ALL' : (selectedCountry as GCCJurisdiction));
  }, [isAuthenticated, liveObligations, selectedCountry, activeFilingTask]);

  const displayedObligations = useMemo(() => {
    if (activeViewMode === 'MOBILE_TIMELINE') {
      return mobileView[mobileFilterTab];
    }
    return summary.obligations;
  }, [activeViewMode, mobileFilterTab, summary, mobileView]);

  const chartTokens = isDark ? COLOR_TOKENS.charts.dark : COLOR_TOKENS.charts.light;
  const paletteTokens = isDark ? COLOR_TOKENS.palette.dark : COLOR_TOKENS.palette.light;
  const axisColor = chartTokens.axis;
  const gridColor = chartTokens.grid;

  const statusDonutOption: echarts.EChartsOption = useMemo(() => {
    const counts = { FILED: 0, DUE_SOON: 0, OVERDUE: 0, OTHER: 0 };
    for (const o of summary.obligations) {
      if (o.status === 'FILED') counts.FILED++;
      else if (o.status === 'DUE_SOON') counts.DUE_SOON++;
      else if (o.status === 'OVERDUE') counts.OVERDUE++;
      else counts.OTHER++;
    }
    const data = [
      { value: counts.FILED, name: isArabic ? 'تم التقديم' : 'Filed', itemStyle: { color: chartTokens.positive } },
      { value: counts.DUE_SOON, name: isArabic ? 'مستحق قريباً' : 'Due Soon', itemStyle: { color: paletteTokens.warning } },
      { value: counts.OVERDUE, name: isArabic ? 'متأخر' : 'Overdue', itemStyle: { color: chartTokens.negative } },
      { value: counts.OTHER, name: isArabic ? 'مجدول' : 'Scheduled', itemStyle: { color: chartTokens.primary } },
    ].filter((d) => d.value > 0);
    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: chartTokens.tooltipBg,
        borderColor: chartTokens.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartTokens.tooltipText, fontSize: 11.5 },
        formatter: '{b}: <b>{c}</b> ({d}%)',
      },
      legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: { color: axisColor, fontSize: 10.5 } },
      series: [{
        type: 'pie',
        radius: ['48%', '72%'],
        center: ['50%', '42%'],
        label: { show: false },
        itemStyle: { borderColor: paletteTokens.surface, borderWidth: 2 },
        data: data.length > 0 ? data : [{ value: 1, name: 'None', itemStyle: { color: chartTokens.neutral } }],
      }],
    };
  }, [summary.obligations, isArabic, chartTokens, paletteTokens, axisColor]);

  const byJurBarOption: echarts.EChartsOption = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of summary.obligations) {
      map.set(o.jurisdiction, (map.get(o.jurisdiction) || 0) + 1);
    }
    const keys = Array.from(map.keys()).sort();
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: chartTokens.tooltipBg,
        borderColor: chartTokens.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartTokens.tooltipText, fontSize: 11.5 },
      },
      grid: { left: 10, right: 10, top: 18, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: keys,
        axisLabel: { color: axisColor, fontSize: 11, fontWeight: 600 },
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: axisColor, fontSize: 11 },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [{
        name: isArabic ? 'الالتزامات' : 'Obligations',
        type: 'bar',
        barMaxWidth: 28,
        itemStyle: { color: chartTokens.secondary, borderRadius: [3, 3, 0, 0] },
        data: keys.map((k) => map.get(k) || 0),
      }],
    };
  }, [summary.obligations, isArabic, chartTokens, axisColor, gridColor]);

  const handleOpenFiling = (task: ComplianceObligationItem) => {
    setActiveFilingTask(task);
    setFilingReferenceInput(`REF-${task.jurisdiction}-${Date.now().toString().slice(-6)}`);
    setIsFilingModalOpen(true);
  };

  const handleConfirmFiling = async () => {
    if (activeFilingTask && filingReferenceInput.trim()) {
      if (isAuthenticated) {
        setFilingError(null);
        const res = await apiFetch(`/api/v1/e2e/compliance/obligations/${activeFilingTask.taskId}/transition`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'FILED', filingReference: filingReferenceInput.trim() }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success) {
          setFilingError(body?.error?.message || 'Failed to record filing outcome.');
          return;
        }
        await fetchLiveObligations();
        setIsFilingModalOpen(false);
        setActiveFilingTask(null);
        return;
      }
      complianceService.completeObligation(activeFilingTask.taskId, filingReferenceInput);
      setIsFilingModalOpen(false);
      setActiveFilingTask(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isArabic ? 'تقويم الامتثال والالتزامات النظامية' : 'Compliance Calendar & Filing Obligations'}</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isArabic
              ? 'مواعيد الإقرارات الضريبية عبر دول مجلس التعاون الخليجي'
              : 'Statutory return deadlines derived from entity registrations across 6 GCC jurisdictions'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[var(--color-surface-elevated)] rounded-md border border-[var(--color-border)] self-start md:self-auto">
          {(['MONTH', 'QUARTER', 'YEAR', 'MOBILE_TIMELINE'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setActiveViewMode(mode)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                activeViewMode === mode
                  ? 'bg-[var(--color-accent-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {mode === 'MONTH' ? (isArabic ? 'شهري' : 'Month') : mode === 'QUARTER' ? (isArabic ? 'ربع سنوي' : 'Quarter') : mode === 'YEAR' ? (isArabic ? 'سنوي' : 'Year') : (isArabic ? 'عرض الهاتف' : 'Timeline')}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--color-border)] rounded-[var(--radius-large)] bg-[var(--color-surface)] divide-y sm:divide-y-0 sm:divide-x rtl:divide-x-reverse divide-[var(--color-border)]">
        <div className="px-4 py-3.5">
          <div className="text-[11px] text-[var(--color-text-muted)] font-medium">{isArabic ? 'إجمالي الالتزامات' : 'Total obligations'}</div>
          <div className="font-display text-lg font-semibold tabular-nums text-[var(--color-text-primary)] mt-1">{summary.totalObligations}</div>
          <div className="text-[11px] text-[var(--color-accent-primary)] mt-0.5">Active GCC schedules</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] text-[var(--color-text-muted)] font-medium">{isArabic ? 'مستحق خلال 7 أيام' : 'Due within 7 days'}</div>
          <div className="font-display text-lg font-semibold tabular-nums text-[var(--status-warning-fg)] mt-1">{summary.dueWithin7DaysCount}</div>
          <div className="text-[11px] text-[var(--status-warning-fg)] mt-0.5">Action required</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] text-[var(--color-text-muted)] font-medium">{isArabic ? 'إقرارات متأخرة' : 'Overdue filings'}</div>
          <div
            className={`font-display text-lg font-semibold tabular-nums mt-1 ${
              summary.overdueCount > 0 ? 'text-[var(--status-critical-fg)]' : 'text-[var(--color-text-primary)]'
            }`}
          >
            {summary.overdueCount}
          </div>
          <div
            className={`text-[11px] mt-0.5 ${
              summary.overdueCount > 0 ? 'text-[var(--status-critical-fg)]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {summary.overdueCount > 0
              ? isArabic ? 'يتطلب إجراءً فورياً' : 'Immediate action required'
              : isArabic ? 'لا توجد إقرارات متأخرة' : 'No overdue filings'}
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] text-[var(--color-text-muted)] font-medium">{isArabic ? 'الالتزام المالي المقدر' : 'Estimated tax due'}</div>
          <div className="font-display text-sm font-semibold tabular-nums financial-isolate text-[var(--color-accent-primary)] mt-1">
            {summary.totalEstimatedLiability !== null && summary.currency
              ? `${summary.totalEstimatedLiability.toLocaleString()} ${summary.currency}`
              : Object.keys(summary.totalsByCurrency || {}).length > 0
                ? Object.entries(summary.totalsByCurrency)
                    .map(([ccy, amt]) => `${amt.toLocaleString()} ${ccy}`)
                    .join(' · ')
                : '—'}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
            {Object.keys(summary.totalsByCurrency || {}).length > 1
              ? isArabic ? 'مجمّع حسب العملة (دون تحويل)' : 'Grouped by currency (no FX sum)'
              : summary.currency || (isArabic ? 'غير محدد' : 'Not provided')}
          </div>
        </div>
      </div>

      {/* Compliance Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
            {isArabic ? 'حالة الإقرارات والالتزامات' : 'Filing Status Distribution'}
          </div>
          <EChartsWrapper option={statusDonutOption} height={195} ariaLabel="Compliance filing status donut chart" isRTL={isArabic} />
        </div>
        <div className="lg:col-span-7 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
            {isArabic ? 'الالتزامات حسب الدولة الخليجية' : 'Obligations by GCC Jurisdiction'}
          </div>
          <EChartsWrapper option={byJurBarOption} height={195} ariaLabel="Obligations by GCC jurisdiction bar chart" isRTL={isArabic} />
        </div>
      </div>

      {/* Mobile Sub-Tab Bar if in MOBILE_TIMELINE mode */}
      {activeViewMode === 'MOBILE_TIMELINE' && (
        <div className="flex items-center gap-1 p-1 bg-[var(--color-surface)] rounded-[var(--radius-standard)] border border-[var(--color-border)]">
          {(['today', 'thisWeek', 'thisMonth', 'upcoming'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setMobileFilterTab(tab)}
              className={`flex-1 py-1.5 px-3 rounded-[var(--radius-small)] text-xs font-medium transition-colors cursor-pointer ${
                mobileFilterTab === tab
                  ? 'bg-[var(--color-accent-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab === 'today' ? (isArabic ? 'اليوم' : 'Today') : tab === 'thisWeek' ? (isArabic ? 'هذا الأسبوع' : 'This Week') : tab === 'thisMonth' ? (isArabic ? 'هذا الشهر' : 'This Month') : (isArabic ? 'القادم' : 'Upcoming')}
              <span className="ms-1.5 font-mono text-[10px] opacity-80">({mobileView[tab].length})</span>
            </button>
          ))}
        </div>
      )}

      {/* Obligations List */}
      <div className="space-y-2.5">
        {displayedObligations.map((item) => (
          <div
            key={item.taskId}
            className={`p-4 rounded-[var(--radius-large)] bg-[var(--color-surface)] border transition-colors ${
              item.status === 'DUE_SOON'
                ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]/50'
                : item.status === 'FILED'
                ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)]/50'
                : 'border-[var(--color-border)] hover:border-[var(--color-accent-primary)]/40'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
                    <CountryFlagIcon code={item.jurisdiction} size="xs" decorative />
                    <span>{item.jurisdiction}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border border-[var(--color-border)]">
                    {item.frequency}
                  </span>
                  <span className="text-xs font-mono font-bold text-[var(--color-text-muted)]">{item.taxType}</span>
                </div>

                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{isArabic ? item.titleAr : item.titleEn}</h3>
                <p className="text-xs text-[var(--color-text-secondary)] max-w-3xl">{item.descriptionEn}</p>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-text-muted)] pt-1 font-mono">
                  <span>Authority: <strong className="text-[var(--color-text-primary)]">{item.statutoryAuthority}</strong></span>
                  <span>•</span>
                  <span>Entity: <strong className="text-[var(--color-text-primary)]">{item.entityName}</strong></span>
                  <span>•</span>
                  <span>
                    Estimated:{' '}
                    <strong className="text-[var(--color-accent-primary)]">
                      {item.estimatedLiabilityAmount === null || item.estimatedLiabilityAmount === undefined
                        ? isArabic ? 'غير محدد' : 'Not provided'
                        : `${item.estimatedLiabilityAmount.toLocaleString()}${item.currency ? ` ${item.currency}` : ''}`}
                    </strong>
                  </span>
                </div>

                {/* Reminder Intervals */}
                {(item.reminderMilestonesDays || []).length > 0 && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-[var(--color-text-muted)] font-mono">Reminders:</span>
                    {(item.reminderMilestonesDays || []).map((d) => (
                      <span
                        key={d}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          item.daysRemaining <= d
                            ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] font-semibold border border-[var(--status-warning-border)]'
                            : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]'
                        }`}
                      >
                        {d}d
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Column */}
              <div className="flex lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--color-border)]">
                <div className="text-start lg:text-end">
                  <div className="text-[11px] text-[var(--color-text-muted)] font-medium">Statutory deadline</div>
                  <div className="font-mono font-semibold text-sm text-[var(--color-text-primary)]">{item.statutoryDeadline}</div>
                  <div
                    className={`text-[11px] font-medium font-mono mt-0.5 ${
                      item.status === 'FILED'
                        ? 'text-[var(--status-success-fg)]'
                        : item.daysRemaining < 0
                          ? 'text-[var(--status-critical-fg)]'
                          : 'text-[var(--status-warning-fg)]'
                    }`}
                  >
                    {item.status === 'FILED'
                      ? isArabic ? 'تم التقديم' : 'Filed'
                      : item.daysRemaining < 0
                        ? `Overdue by ${Math.abs(item.daysRemaining)} day${Math.abs(item.daysRemaining) === 1 ? '' : 's'}`
                        : item.daysRemaining === 0
                          ? isArabic ? 'مستحق اليوم' : 'Due today'
                          : `${item.daysRemaining} days remaining`}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {item.authorityPortalUrl && (
                    <a
                      href={item.authorityPortalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] text-xs font-medium flex items-center gap-1 transition-colors"
                    >
                      <span>Portal</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {item.status === 'FILED' ? (
                    <StatusBadge
                      size="compact"
                      status="active"
                      label={`Filed (${item.filingConfirmationRef})`}
                    />
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleOpenFiling(item)}
                      leftIcon={<Check className="w-3.5 h-3.5" />}
                    >
                      {isArabic ? 'تسجيل الإيداع' : 'Complete Filing'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Complete Filing Modal */}
      {isFilingModalOpen && activeFilingTask && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-lg max-w-md w-full p-5 space-y-4 shadow-lg">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--color-success)]" />
              <span>Record Statutory Return Filing</span>
            </h3>

            <div className="text-xs text-[var(--color-text-secondary)] space-y-1">
              <div>Task: <strong className="text-[var(--color-text-primary)]">{activeFilingTask.titleEn}</strong></div>
              <div>Authority: <strong className="text-[var(--color-text-primary)]">{activeFilingTask.statutoryAuthority}</strong></div>
              <div>Entity: <strong className="text-[var(--color-text-primary)]">{activeFilingTask.entityName}</strong></div>
            </div>

            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-semibold text-[var(--color-text-primary)]">
                Filing Confirmation / SADAD / Dhareeba Reference:
              </label>
              <input
                type="text"
                value={filingReferenceInput}
                onChange={(e) => setFilingReferenceInput(e.target.value)}
                className="w-full p-2.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <Button variant="outline" size="sm" onClick={() => setIsFilingModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmFiling}>
                Confirm Filing
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
