import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { BarChart3, Download, FilePlus2, RefreshCw } from 'lucide-react';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { GCCCountry } from '../../types/architecture';
import { ConsultancyClient } from '../../types/rbac';
import { Language } from '../../i18n/translations';
import { CountryDisplay, CountrySelect } from '../country';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { COLOR_TOKENS, getChartPalette } from '../../../packages/design-system/src/tokens/colors';

interface ExecutiveReportsViewProps {
  currentLang: Language;
  tenantId: string;
  clients: ConsultancyClient[];
}

const JUR_COLORS: Record<string, string> = {
  AE: COLOR_TOKENS.charts.light.categorical[0],
  SA: COLOR_TOKENS.charts.light.categorical[1],
  QA: COLOR_TOKENS.charts.light.categorical[2],
  BH: COLOR_TOKENS.charts.light.categorical[3],
  OM: COLOR_TOKENS.charts.light.categorical[4],
  KW: COLOR_TOKENS.charts.light.categorical[5],
};

export const ExecutiveReportsView: React.FC<ExecutiveReportsViewProps> = ({
  currentLang,
  tenantId,
  clients,
}) => {
  const isAr = currentLang === 'ar';
  const { isDark } = useTheme();
  const { isAuthenticated, selectedEntity, apiFetch, canPerform } = useWorkspace();
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const accounting = useMemo(() => AccountingEngine.getInstance(), []);
  const tbAed = useMemo(() => accounting.getTrialBalance(tenantId, { currency: 'AED' }), [accounting, tenantId]);

  const [liveReports, setLiveReports] = useState<any[]>([]);
  const [liveSummary, setLiveSummary] = useState<any | null>(null);
  const [reportMsg, setReportMsg] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const loadLiveReports = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const params = new URLSearchParams();
      if (selectedEntity?.id) params.set('legalEntityId', selectedEntity.id);
      if (countryFilter && countryFilter !== 'ALL') params.set('jurisdiction', countryFilter);
      const qs = params.toString();
      const [repRes, sumRes] = await Promise.all([
        canPerform('report.read') ? apiFetch('/api/v1/e2e/reports') : Promise.resolve(null),
        apiFetch(`/api/v1/e2e/financial-summary${qs ? `?${qs}` : ''}`),
      ]);
      if (repRes && repRes.ok) {
        const body = await repRes.json();
        setLiveReports(Array.isArray(body?.data) ? body.data : []);
      }
      if (sumRes.ok) {
        const body = await sumRes.json();
        setLiveSummary(body?.data || null);
      }
    } catch {
      // Keep UI responsive; message shown only on user-initiated generation failure
    }
  }, [isAuthenticated, selectedEntity?.id, countryFilter, apiFetch, canPerform]);

  useEffect(() => {
    if (isAuthenticated) loadLiveReports();
  }, [isAuthenticated, loadLiveReports]);

  const handleGenerateServerReport = async (reportType: 'TRIAL_BALANCE' | 'VAT_RETURN') => {
    if (!selectedEntity?.id) {
      setReportMsg(isAr ? 'اختر كياناً قانونياً أولاً.' : 'Select a legal entity first to generate a report.');
      return;
    }
    setGenerating(true);
    setReportMsg(null);
    try {
      const res = await apiFetch('/api/v1/e2e/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ legalEntityId: selectedEntity.id, reportType, format: 'CSV' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message || body?.message || `HTTP ${res.status}`);
      setReportMsg(`Generated ${reportType} report (${body?.data?.id || 'saved'}).`);
      await loadLiveReports();
    } catch (e: any) {
      setReportMsg(e?.message || 'Report generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadLiveReport = async (reportId: string, filename: string) => {
    try {
      const res = await apiFetch(`/api/v1/e2e/reports/${encodeURIComponent(reportId)}/download`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      triggerDownload(filename, text, 'text/csv;charset=utf-8;');
    } catch (e: any) {
      setReportMsg(e?.message || 'Download failed.');
    }
  };

  const byCountry = useMemo(() => {
    return (['AE', 'SA', 'QA', 'KW', 'BH', 'OM'] as GCCCountry[]).map((code) => {
      const cfg = GCC_COUNTRY_CONFIGS[code];
      const list = clients.filter((c) => c.country === code);
      const totalExposure = list.reduce((sum, c) => sum + c.annualRevenueLocal, 0);
      return {
        code,
        country: cfg.countryNameEn,
        currency: cfg.currency,
        authority: cfg.taxAuthorityShort,
        vatRate: cfg.standardVatRate,
        citRate: cfg.standardCitRate,
        clientCount: list.length,
        mandateCount: list.reduce((sum, c) => sum + (c.taxTypes?.length || 0), 0),
        totalExposure,
      };
    });
  }, [clients]);

  const filteredCountries = useMemo(() => {
    return countryFilter === 'ALL' ? byCountry : byCountry.filter((r) => r.code === countryFilter);
  }, [byCountry, countryFilter]);

  const chartPalette = useMemo(() => getChartPalette(isDark), [isDark]);
  const axisColor = chartPalette.axis;
  const gridColor = chartPalette.grid;

  const barOption: echarts.EChartsOption = useMemo(() => ({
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
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: axisColor, fontSize: 11 },
    },
    grid: { left: 12, right: 12, top: 32, bottom: 10, containLabel: true },
    xAxis: {
      type: 'category',
      data: filteredCountries.map((r) => r.code),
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
    series: [
      {
        name: isAr ? 'العملاء' : 'Clients',
        type: 'bar',
        barMaxWidth: 26,
        itemStyle: { color: chartPalette.primary, borderRadius: [3, 3, 0, 0] },
        data: filteredCountries.map((r) => r.clientCount),
      },
      {
        name: isAr ? 'التفويضات الضريبية' : 'Tax Mandates',
        type: 'bar',
        barMaxWidth: 26,
        itemStyle: { color: chartPalette.secondary, borderRadius: [3, 3, 0, 0] },
        data: filteredCountries.map((r) => r.mandateCount),
      },
    ],
  }), [filteredCountries, isAr, axisColor, gridColor, chartPalette]);

  const donutOption: echarts.EChartsOption = useMemo(() => {
    const items = filteredCountries
      .filter((r) => r.clientCount > 0)
      .map((r) => ({
        value: r.clientCount,
        name: `${r.code} (${r.authority})`,
        itemStyle: { color: JUR_COLORS[r.code] || chartPalette.primary },
      }));
    if (items.length === 0) {
      items.push({ value: 1, name: isAr ? 'لا توجد بيانات' : 'No Clients', itemStyle: { color: chartPalette.neutral } });
    }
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
        textStyle: { color: axisColor, fontSize: 10.5 },
      },
      series: [
        {
          name: isAr ? 'توزيع العملاء' : 'Client Distribution',
          type: 'pie',
          radius: ['48%', '72%'],
          center: ['50%', '43%'],
          label: { show: false },
          itemStyle: { borderColor: isDark ? COLOR_TOKENS.palette.dark.surface : COLOR_TOKENS.palette.light.surface, borderWidth: 2 },
          data: items,
        },
      ],
    };
  }, [filteredCountries, isAr, isDark, axisColor, chartPalette]);

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const escapeCsvCell = (value: string | number): string => {
    const str = String(value);
    const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const exportCsv = () => {
    const header = 'Jurisdiction,Authority,Currency,VAT Rate %,CIT Rate,Clients,Mandates,Annual Exposure\n';
    const rows = filteredCountries
      .map((r) =>
        [
          escapeCsvCell(r.country),
          escapeCsvCell(r.authority),
          escapeCsvCell(r.currency),
          r.vatRate,
          escapeCsvCell(r.citRate),
          r.clientCount,
          r.mandateCount,
          r.totalExposure,
        ].join(',')
      )
      .join('\n');
    triggerDownload('gcc-tax-executive-summary.csv', header + rows, 'text/csv;charset=utf-8;');
  };

  const exportJson = () => {
    const ledgerSummary = isAuthenticated
      ? {
          source: 'SQLITE_PERSISTED',
          currency: liveSummary?.ledger?.currency || liveSummary?.currency || null,
          status: liveSummary?.ledger?.status || 'NO_DATA',
          isBalanced: liveSummary?.ledger?.balanced ?? null,
          postedJournalCount: liveSummary?.ledger?.postedJournalCount ?? 0,
          totalDebits: liveSummary?.ledger?.postedDebits ?? null,
          totalCredits: liveSummary?.ledger?.postedCredits ?? null,
        }
      : {
          source: 'PREVIEW_IN_MEMORY',
          currency: 'AED',
          isBalanced: tbAed.postedJournalCount > 0 ? tbAed.isBalanced : null,
          postedJournalCount: tbAed.postedJournalCount,
          totalDebits: tbAed.totalDebits,
          totalCredits: tbAed.totalCredits,
        };
    const payload = {
      generatedAt: new Date().toISOString(),
      tenantId,
      countryFilter,
      ledgerSummary,
      jurisdictions: filteredCountries,
    };
    triggerDownload('gcc-tax-executive-summary.json', JSON.stringify(payload, null, 2), 'application/json');
  };

  const totalMandates = filteredCountries.reduce((s, r) => s + r.mandateCount, 0);
  const vatEnabledCount = filteredCountries.filter((r) => r.vatRate > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isAr ? 'التقارير الضريبية والمحاسبية' : 'Executive Tax & Ledger Reports'}</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isAr ? 'ملخص الولايات القضائية الخليجية الست وإجمالي دفتر الأستاذ.' : 'Six GCC jurisdictions and posted double-entry ledger totals.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CountrySelect
            value={countryFilter}
            onChange={setCountryFilter}
            includeAll
            allLabelEn="All GCC"
            allLabelAr="جميع دول الخليج"
            labelFormat="short"
            currentLang={currentLang}
            compact
            ariaLabel={isAr ? 'تصفية حسب الدولة' : 'Filter by jurisdiction'}
            className="min-w-[130px]"
            buttonClassName="h-8 text-xs"
          />
          {isAuthenticated && canPerform('report.generate') && (
            <button
              type="button"
              disabled={generating || !selectedEntity?.id}
              onClick={() => handleGenerateServerReport('TRIAL_BALANCE')}
              className="h-8 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> {generating ? 'Generating...' : 'Generate Trial Balance'}
            </button>
          )}
          {isAuthenticated && (
            <button
              type="button"
              onClick={loadLiveReports}
              className="h-8 px-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-xs flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="h-8 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="h-8 px-3 rounded-md bg-[var(--color-accent-primary)] text-white hover:bg-[var(--color-accent-hover)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {reportMsg && (
        <div className="px-4 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text-primary)]">
          {reportMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            {isAuthenticated ? 'Entity Ledger Status' : 'AED Ledger Status (Preview)'}
          </div>
          <div
            className={`text-lg font-semibold mt-1 ${
              isAuthenticated
                ? liveSummary?.ledger?.balanced === true
                  ? 'text-[var(--status-success-fg)]'
                  : liveSummary?.ledger?.balanced === false
                    ? 'text-[var(--status-critical-fg)]'
                    : 'text-[var(--color-text-muted)]'
                : tbAed.postedJournalCount === 0
                  ? 'text-[var(--color-text-muted)]'
                  : tbAed.isBalanced
                    ? 'text-[var(--status-success-fg)]'
                    : 'text-[var(--status-critical-fg)]'
            }`}
          >
            {isAuthenticated
              ? !liveSummary
                ? '—'
                : !liveSummary.ledger
                  ? selectedEntity
                    ? 'Unavailable'
                    : 'Select entity'
                  : liveSummary.ledger.balanced === null
                    ? 'No data'
                    : liveSummary.ledger.balanced
                      ? 'Balanced'
                      : 'Variance'
              : tbAed.postedJournalCount === 0
                ? 'No data'
                : tbAed.isBalanced
                  ? 'Balanced'
                  : 'Variance'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            {isAuthenticated ? 'Posted Ledger Volume' : 'Posted AED Volume (Preview)'}
          </div>
          <div className="text-lg font-semibold tabular-nums text-[var(--color-text-primary)] mt-1">
            {isAuthenticated
              ? liveSummary?.ledger?.status === 'OK' && liveSummary.ledger.postedDebits !== null
                ? `${liveSummary.ledger.postedDebits} ${liveSummary.ledger.currency || ''}`.trim()
                : liveSummary?.ledger?.status === 'NO_DATA'
                  ? 'No data'
                  : '—'
              : tbAed.postedJournalCount === 0
                ? 'No data'
                : `${tbAed.totalDebits.toLocaleString()} AED`}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">Active Clients / Mandates</div>
          <div className="text-lg font-semibold tabular-nums text-[var(--color-text-primary)] mt-1">
            {filteredCountries.reduce((s, r) => s + r.clientCount, 0)} / {totalMandates}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">VAT-Enabled Jurisdictions</div>
          <div className="text-lg font-semibold tabular-nums text-[var(--color-text-primary)] mt-1">
            {vatEnabledCount} / {filteredCountries.length}
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">
            {isAr ? 'العملاء والتفويضات الضريبية حسب الدولة' : 'Clients & Tax Mandates by Jurisdiction'}
          </div>
          <EChartsWrapper option={barOption} height={240} ariaLabel="Clients and mandates bar chart" isRTL={isAr} />
        </div>
        <div className="lg:col-span-5 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">
            {isAr ? 'توزيع محفظة العملاء' : 'Portfolio Distribution by Authority'}
          </div>
          <EChartsWrapper option={donutOption} height={240} ariaLabel="Client portfolio donut chart" isRTL={isAr} />
        </div>
      </div>

      {/* Six-Country Table */}
      <div className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--color-border)] text-sm font-semibold text-[var(--color-text-primary)]">
          Six-Jurisdiction Tax Summary
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              <tr>
                <th className="py-2.5 px-4 text-start font-medium">Jurisdiction</th>
                <th className="py-2.5 px-4 text-start font-medium">Authority</th>
                <th className="py-2.5 px-4 text-start font-medium">Currency</th>
                <th className="py-2.5 px-4 text-end font-medium">Standard VAT</th>
                <th className="py-2.5 px-4 text-start font-medium">Corporate Tax</th>
                <th className="py-2.5 px-4 text-end font-medium">Clients</th>
                <th className="py-2.5 px-4 text-end font-medium">Exposure (Local)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/60">
              {filteredCountries.map((r) => (
                <tr key={r.code} className="hover:bg-[var(--color-surface-elevated)]/40">
                  <td className="py-3 px-4 font-medium text-[var(--color-text-primary)] whitespace-nowrap">
                    <CountryDisplay code={r.code} variant="code-name" size="xs" currentLang={currentLang} />
                  </td>
                  <td className="py-3 px-4 text-[var(--color-text-secondary)]">{r.authority}</td>
                  <td className="py-3 px-4 font-mono">{r.currency}</td>
                  <td className="py-3 px-4 text-end tabular-nums">{r.vatRate > 0 ? `${r.vatRate}%` : '—'}</td>
                  <td className="py-3 px-4 text-[var(--color-text-secondary)]">{r.citRate}</td>
                  <td className="py-3 px-4 text-end tabular-nums">{r.clientCount}</td>
                  <td className="py-3 px-4 text-end tabular-nums font-medium">{r.totalExposure.toLocaleString()} {r.currency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Persisted Server Reports Archive (Live SQLite mode) */}
      {isAuthenticated && (
        <div className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
              {isAr ? 'أرشيف التقارير المحفوظة' : 'Persisted Reports Archive (SQLite)'}
            </span>
            {liveSummary?.counts && (
              <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                TX: {liveSummary.counts.transactionsCount ?? '—'} · Docs: {liveSummary.counts.documentsCount ?? '—'}
              </span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                <tr>
                  <th className="py-2.5 px-4 text-start font-medium">ID</th>
                  <th className="py-2.5 px-4 text-start font-medium">Type</th>
                  <th className="py-2.5 px-4 text-start font-medium">Format</th>
                  <th className="py-2.5 px-4 text-start font-medium">Created</th>
                  <th className="py-2.5 px-4 text-end font-medium">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]/60">
                {liveReports.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 px-4 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'لا توجد تقارير محفوظة بعد.' : 'No generated reports stored yet. Use "Generate Trial Balance" above.'}
                    </td>
                  </tr>
                ) : (
                  liveReports.map((rep) => (
                    <tr key={rep.id} className="hover:bg-[var(--color-surface-elevated)]/40">
                      <td className="py-2.5 px-4 font-mono">{rep.id}</td>
                      <td className="py-2.5 px-4 font-medium">{rep.report_type}</td>
                      <td className="py-2.5 px-4 font-mono">{rep.format}</td>
                      <td className="py-2.5 px-4 font-mono text-[var(--color-text-muted)]">{String(rep.created_at || '').slice(0, 19).replace('T', ' ')}</td>
                      <td className="py-2.5 px-4 text-end">
                        {canPerform('report.export') ? (
                          <button
                            type="button"
                            onClick={() => handleDownloadLiveReport(rep.id, `${rep.report_type}-${rep.id}.${String(rep.format || 'csv').toLowerCase()}`)}
                            className="inline-flex items-center gap-1 text-[var(--color-accent-primary)] font-medium hover:underline cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </button>
                        ) : (
                          <span className="text-[var(--color-text-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

