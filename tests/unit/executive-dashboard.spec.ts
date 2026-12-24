import fs from 'node:fs';
import path from 'node:path';

export interface ExecutiveDashboardTestResult {
  name: string;
  status: 'PASSED' | 'FAILED';
  details?: string;
}

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
}

export function runExecutiveDashboardTests(): {
  passed: number;
  failed: number;
  results: ExecutiveDashboardTestResult[];
} {
  const results: ExecutiveDashboardTestResult[] = [];
  const dashboard = readSrc('src/components/views/DashboardView.tsx');
  const liveBand = readSrc('src/components/dashboard/LiveAnalyticsBand.tsx');
  const drawer = readSrc('src/components/ui/DrawerPanel.tsx');
  const modal = readSrc('src/components/dashboard/CreateTaxTaskModal.tsx');

  const check = (name: string, assertions: Array<[string, boolean]>) => {
    const failed = assertions.filter(([, ok]) => !ok);
    results.push(
      failed.length === 0
        ? { name, status: 'PASSED' }
        : {
            name,
            status: 'FAILED',
            details: failed.map(([label]) => label).join('; '),
          }
    );
  };

  check('Executive Dashboard separates persisted live metrics from restricted preview reference data', [
    ['live summary endpoint', dashboard.includes('/api/v1/e2e/dashboard/summary')],
    ['authenticated action selection', dashboard.includes('isAuthenticated ? liveActionRecords : previewActions')],
    ['preview disclosure', dashboard.includes('READ_ONLY_PREVIEW')],
    ['persisted disclosure', dashboard.includes('SQLITE_PERSISTED')],
    ['demo session disclosure', dashboard.includes('DEMO_SESSION')],
  ]);

  check('Priority Actions table is keyboard accessible, sortable, filterable, and horizontally scrollable', [
    ['row keyboard role', dashboard.includes('role="button"') && dashboard.includes('tabIndex={0}')],
    ['row keyboard activation', dashboard.includes("e.key === 'Enter' || e.key === ' '")],
    ['row accessible label', dashboard.includes('aria-label={`${isArabic ? row.actionAr : row.actionEn}')],
    ['sort state', dashboard.includes('aria-sort={sortKey ===')],
    ['filter pressed state', dashboard.includes('aria-pressed={actionFilter === f.id}')],
    ['responsive overflow', dashboard.includes('overflow-x-auto')],
    ['numeric tabular figures', dashboard.includes('tabular-nums')],
  ]);

  check('Priority Action drawer uses the shared accessible DrawerPanel contract', [
    ['shared drawer import', dashboard.includes("import { DrawerPanel } from '../ui'")],
    ['localized close label', dashboard.includes('closeLabel={isArabic')],
    ['modal semantics', drawer.includes('role="dialog"') && drawer.includes('aria-modal="true"')],
    ['labelledby title', drawer.includes('aria-labelledby={titleId}') && drawer.includes('useId()')],
    ['escape close', drawer.includes("e.key === 'Escape'")],
    ['focus trap', drawer.includes("e.key !== 'Tab'") && drawer.includes('last.focus()')],
    ['scroll lock and restore', drawer.includes("document.body.style.overflow = 'hidden'") && drawer.includes('previousActiveElement.current?.focus()')],
  ]);

  check('Executive Dashboard responsive grid and RTL/Arabic presentation are preserved', [
    ['mobile-first KPI grid', dashboard.includes('grid-cols-1 sm:grid-cols-2 xl:grid-cols-4')],
    ['split executive bands', dashboard.includes('lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]')],
    ['Arabic copy', dashboard.includes('مركز القيادة المالية والضريبية')],
    ['RTL icon handling', dashboard.includes('rtl:rotate-180')],
    ['theme-aware charts', dashboard.includes('COLOR_TOKENS.charts')],
  ]);

  check('Live analytics band uses persisted backend metrics and accessible chart controls', [
    ['platform admin gate', liveBand.includes('isPlatformSuperAdmin')],
    ['range tablist', liveBand.includes('role="tablist"') && liveBand.includes('role="tab"')],
    ['selected range state', liveBand.includes('aria-selected={active}')],
    ['chart aria labels', liveBand.includes('ariaLabel="Compliance and filing status donut chart"')],
    ['jurisdiction chart', liveBand.includes('Activity Comparison by Jurisdiction')],
  ]);

  check('Preview-only task modal remains labelled, escapable, and tokenized', [
    ['dialog label', modal.includes('aria-labelledby="create-tax-task-title"')],
    ['escape handler', modal.includes("e.key === 'Escape'")],
    ['required title validation', modal.includes('at least 3 characters')],
    ['tokenized focus', modal.includes('focus:ring-[var(--focus-ring)]')],
  ]);

  const passed = results.filter((r) => r.status === 'PASSED').length;
  const failed = results.filter((r) => r.status === 'FAILED').length;
  return { passed, failed, results };
}
