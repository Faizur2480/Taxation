import React, { useMemo } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { GCCCountry } from '../../types/architecture';
import { ConsultancyClient } from '../../types/rbac';
import { Language } from '../../i18n/translations';
import { CountryDisplay } from '../country';

interface ExecutiveReportsViewProps {
  currentLang: Language;
  tenantId: string;
  clients: ConsultancyClient[];
}

export const ExecutiveReportsView: React.FC<ExecutiveReportsViewProps> = ({
  currentLang,
  tenantId,
  clients,
}) => {
  const isAr = currentLang === 'ar';
  const accounting = useMemo(() => AccountingEngine.getInstance(), []);
  const tbAed = useMemo(() => accounting.getTrialBalance(tenantId, { currency: 'AED' }), [accounting, tenantId]);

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
        totalExposure,
      };
    });
  }, [clients]);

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
    const header = 'Jurisdiction,Authority,Currency,VAT Rate %,CIT Rate,Clients,Annual Exposure\n';
    const rows = byCountry
      .map((r) =>
        [
          escapeCsvCell(r.country),
          escapeCsvCell(r.authority),
          escapeCsvCell(r.currency),
          r.vatRate,
          escapeCsvCell(r.citRate),
          r.clientCount,
          r.totalExposure,
        ].join(',')
      )
      .join('\n');
    triggerDownload('gcc-tax-executive-summary.csv', header + rows, 'text/csv;charset=utf-8;');
  };

  const exportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      tenantId,
      trialBalanceSummaryAED: {
        isBalanced: tbAed.isBalanced,
        postedJournalCount: tbAed.postedJournalCount,
        totalDebits: tbAed.totalDebits,
        totalCredits: tbAed.totalCredits,
      },
      jurisdictions: byCountry,
    };
    triggerDownload('gcc-tax-executive-summary.json', JSON.stringify(payload, null, 2), 'application/json');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isAr ? 'التقارير الضريبية والمحاسبية' : 'Executive Tax & Ledger Reports'}</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Six GCC jurisdictions and posted double-entry ledger totals.
          </p>
        </div>

        <div className="flex items-center gap-2">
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

      {/* Trial Balance Roll-up */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">AED Ledger Status</div>
          <div className="text-lg font-semibold text-[var(--status-success-fg)] mt-1">{tbAed.isBalanced ? 'Reconciled' : 'Variance'}</div>
        </div>
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">Posted AED Volume</div>
          <div className="text-lg font-semibold tabular-nums text-[var(--color-text-primary)] mt-1">{tbAed.totalDebits.toLocaleString()} AED</div>
        </div>
        <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">Active GCC Clients</div>
          <div className="text-lg font-semibold tabular-nums text-[var(--color-text-primary)] mt-1">{clients.length}</div>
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
              {byCountry.map((r) => (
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
    </div>
  );
};
