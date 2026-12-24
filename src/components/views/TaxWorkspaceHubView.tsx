import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppRoute } from '../../types/navigation';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';
import { CommandCenterService } from '../../services/commandCenterService';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { PageHeader, MetricStrip, CurrencyAmount } from '../ui';

interface TaxWorkspaceHubViewProps {
  selectedCountry: GCCCountry | 'ALL';
  currentLang: Language;
  onNavigate: (route: AppRoute) => void;
}

const TAX_MODULES: Array<{
  route: AppRoute;
  code: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
}> = [
  {
    route: 'tax-vat',
    code: 'VAT',
    titleEn: 'Value Added Tax',
    titleAr: 'ضريبة القيمة المضافة',
    descEn: 'Returns, reverse-charge self-accounting, input apportionment and filing evidence.',
    descAr: 'الإقرارات وآلية الاحتساب العكسي والخصم النسبي وأدلة الإيداع.',
  },
  {
    route: 'tax-cit',
    code: 'CIT',
    titleEn: 'Corporate Income Tax',
    titleAr: 'ضريبة دخل الشركات',
    descEn: 'UAE 9%, KSA 20% / Zakat 2.5%, Qatar 10%, Oman 15% and Pillar 2 GloBE.',
    descAr: 'الإمارات 9%، السعودية 20% والزكاة 2.5%، قطر 10%، عُمان 15%.',
  },
  {
    route: 'tax-wht',
    code: 'WHT',
    titleEn: 'Withholding Tax',
    titleAr: 'ضريبة الاستقطاع',
    descEn: 'Cross-border services, royalties, management fees and TRC treaty relief.',
    descAr: 'المدفوعات عبر الحدود والإتاوات وشهادات الإقامة الضريبية.',
  },
  {
    route: 'tax-tp',
    code: 'TP',
    titleEn: 'Transfer Pricing',
    titleAr: 'التسعير التحويلي',
    descEn: 'Intercompany benchmarking, Master/Local files and CbCR governance.',
    descAr: 'التسعير بين الأطراف المرتبطة والملف الرئيسي والمحلي.',
  },
  {
    route: 'tax-pe',
    code: 'PE',
    titleEn: 'Permanent Establishment',
    titleAr: 'المنشأة الدائمة',
    descEn: 'Service PE day-count monitoring and cross-border presence exposure.',
    descAr: 'رصد أيام التواجد ومخاطر المنشأة الدائمة للخدمات.',
  },
  {
    route: 'tax-treaties',
    code: 'DTT',
    titleEn: 'Tax Treaties',
    titleAr: 'الاتفاقيات الضريبية',
    descEn: 'Double tax avoidance treaties, MLI provisions and relief schedules.',
    descAr: 'اتفاقيات تفادي الازدواج الضريبي وأحكام المعاهدة متعددة الأطراف.',
  },
];

export const TaxWorkspaceHubView: React.FC<TaxWorkspaceHubViewProps> = ({
  selectedCountry,
  currentLang,
  onNavigate,
}) => {
  const isAr = currentLang === 'ar';
  const { workspace, isAuthenticated, apiFetch, canPerform } = useWorkspace();
  const reportingCurrency = workspace.reportingCurrency.isoCode || 'USD';
  const liveMode = isAuthenticated && canPerform('tax.read');
  const [liveObligations, setLiveObligations] = useState<any[] | null>(null);

  useEffect(() => {
    if (!liveMode) return;
    let active = true;
    void apiFetch('/api/v1/e2e/compliance/obligations')
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (active && res.ok && body?.success && Array.isArray(body.data)) {
          setLiveObligations(body.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [liveMode, apiFetch]);

  const filteredLive = useMemo(
    () =>
      (liveObligations || []).filter(
        (o) => selectedCountry === 'ALL' || String(o.jurisdiction || '').toUpperCase() === selectedCountry
      ),
    [liveObligations, selectedCountry]
  );

  const liveIsClosed = (s: string) => s === 'FILED' || s === 'PAID_RECONCILED';

  const data = useMemo(
    () =>
      new CommandCenterService().getCommandCenterData(
        workspace.tenantId,
        null,
        selectedCountry,
        reportingCurrency
      ),
    [workspace.tenantId, selectedCountry, reportingCurrency]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? 'مساحة العمل الضريبية الموحدة' : 'Tax Workspace'}
        subtitle={
          isAr
            ? 'الالتزامات الضريبية والحسابات الحتمية ومراجعات المخاطر وأدلة التدقيق عبر دول الخليج'
            : 'Deterministic tax modules, statutory obligations, approval gates, and audit evidence across GCC jurisdictions'
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => onNavigate('compliance')}>
              {isAr ? 'تقويم الامتثال' : 'Compliance Calendar'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigate('tax-precheck')}>
              {isAr ? 'تشغيل الفحص المسبق' : 'Run 12-Stage Pre-Check'}
            </Button>
          </>
        }
      />

      <MetricStrip
        items={
          liveMode && liveObligations !== null
            ? [
                {
                  label: isAr ? 'الالتزامات المفتوحة' : 'Open Obligations',
                  value: filteredLive.filter((o) => !liveIsClosed(o.status)).length,
                  tone: 'brand',
                },
                {
                  label: isAr ? 'مستحقة خلال 7 أيام' : 'Due Within 7 Days',
                  value: filteredLive.filter((o) => !liveIsClosed(o.status) && o.daysUntilDue >= 0 && o.daysUntilDue <= 7).length,
                  tone: 'warning',
                },
                {
                  label: isAr ? 'متأخرة' : 'Overdue',
                  value: filteredLive.filter((o) => !liveIsClosed(o.status) && o.daysUntilDue < 0).length,
                  tone: filteredLive.some((o) => !liveIsClosed(o.status) && o.daysUntilDue < 0) ? 'critical' : 'positive',
                },
                {
                  label: isAr ? 'تم الإيداع' : 'Filed / Reconciled',
                  value: filteredLive.filter((o) => liveIsClosed(o.status)).length,
                  tone: 'positive',
                },
              ]
            : [
                {
                  label: isAr ? 'إجمالي التعرض الضريبي' : 'Consolidated Tax Exposure',
                  value: <CurrencyAmount amount={data.summary.totalTaxExposure} currency={reportingCurrency} decimals={0} />,
                  tone: 'brand',
                },
                {
                  label: isAr ? 'نسبة الامتثال' : 'Compliance Score',
                  value: `${data.summary.complianceScorePct}%`,
                  tone: 'positive',
                },
                {
                  label: isAr ? 'المواعيد القادمة' : 'Open Obligations',
                  value: data.summary.upcomingDeadlinesCount,
                  tone: data.summary.upcomingDeadlinesCount > 0 ? 'warning' : 'positive',
                },
                {
                  label: isAr ? 'مراجعات حرجة' : 'Critical Reviews',
                  value: data.summary.criticalReviewCount,
                  tone: data.summary.criticalReviewCount > 0 ? 'critical' : 'positive',
                },
              ]
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {TAX_MODULES.map((mod) => (
          <button
            key={mod.route}
            type="button"
            onClick={() => onNavigate(mod.route)}
            className="text-start p-4 rounded-[var(--radius-large)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-accent-primary)] transition-colors cursor-pointer flex flex-col justify-between gap-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-[var(--color-accent-primary)]">
                  {mod.code}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--color-text-muted)] rtl:rotate-180" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)]">
                {isAr ? mod.titleAr : mod.titleEn}
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                {isAr ? mod.descAr : mod.descEn}
              </p>
            </div>
          </button>
        ))}
      </div>

      <Card
        title={isAr ? 'الالتزامات والإقرارات القادمة' : 'Upcoming Statutory Obligations'}
        subtitle={
          liveMode && liveObligations !== null
            ? isAr
              ? 'بيانات مباشرة من سجل الامتثال المحفوظ'
              : 'Live data from the persisted compliance register'
            : isAr
              ? 'مرتبة حسب تاريخ الاستحقاق'
              : 'Ordered by statutory deadline'
        }
        padding="none"
      >
        <div className="overflow-x-auto">
          {liveMode && liveObligations !== null ? (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الالتزام / الجهة' : 'Obligation / Authority'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الاختصاص' : 'Jurisdiction'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredLive.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'لا توجد التزامات مسجلة.' : 'No persisted obligations found.'}
                    </td>
                  </tr>
                )}
                {filteredLive.slice(0, 12).map((o) => (
                  <tr key={o.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-[var(--color-text-primary)]">{o.obligation_name}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {o.legal_name_en || o.legal_entity_id} · {o.tax_type}
                        {o.period_code ? ` · ${o.period_code}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono">{o.jurisdiction}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      {o.due_date} · {o.daysUntilDue}d
                    </td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap">
                      <StatusBadge
                        size="compact"
                        status={liveIsClosed(o.status) ? 'approved' : o.daysUntilDue < 0 ? 'overdue' : 'pending'}
                        label={o.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الالتزام / الجهة' : 'Obligation / Authority'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'المبلغ المقدر' : 'Estimated Amount'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'المخاطرة' : 'Risk'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {data.upcomingObligations.map((obl) => (
                  <tr key={obl.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-[var(--color-text-primary)]">
                        {isAr ? obl.titleAr : obl.titleEn}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {obl.authority} · {obl.entityName}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      {obl.dueDate} · {obl.daysRemaining}d
                    </td>
                    <td className="py-2.5 px-4 text-end">
                      <CurrencyAmount amount={obl.estimatedAmount} currency={obl.currency} decimals={0} />
                    </td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap">
                      <StatusBadge
                        size="compact"
                        status={obl.riskLevel === 'HIGH' ? 'overdue' : obl.riskLevel === 'MEDIUM' ? 'pending' : 'approved'}
                        label={obl.riskLevel}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
};
