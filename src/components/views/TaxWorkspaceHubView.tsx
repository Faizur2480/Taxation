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
  const { workspace, isAuthenticated, selectedEntity, apiFetch, canPerform } = useWorkspace();
  const reportingCurrency = workspace.reportingCurrency.isoCode || 'USD';
  const liveMode = isAuthenticated && canPerform('tax.read');
  const [liveObligations, setLiveObligations] = useState<any[] | null>(null);
  const [liveSummary, setLiveSummary] = useState<any | null>(null);

  useEffect(() => {
    if (!liveMode) return;
    let active = true;
    const params = new URLSearchParams();
    if (selectedEntity?.id) params.set('legalEntityId', selectedEntity.id);
    if (selectedCountry && selectedCountry !== 'ALL') params.set('jurisdiction', selectedCountry);
    const qs = params.toString();

    void Promise.all([
      apiFetch('/api/v1/e2e/compliance/obligations'),
      apiFetch(`/api/v1/e2e/financial-summary${qs ? `?${qs}` : ''}`),
    ])
      .then(async ([obRes, sumRes]) => {
        const obBody = await obRes.json().catch(() => null);
        const sumBody = await sumRes.json().catch(() => null);
        if (!active) return;
        if (obRes.ok && obBody?.success && Array.isArray(obBody.data)) {
          setLiveObligations(obBody.data);
        }
        if (sumRes.ok && sumBody?.success) {
          setLiveSummary(sumBody.data);
        }
      })
      .catch(() => {
        if (!active) return;
        setLiveObligations([]);
        setLiveSummary(null);
      });
    return () => {
      active = false;
    };
  }, [liveMode, selectedEntity?.id, selectedCountry, apiFetch]);

  const filteredLive = useMemo(
    () =>
      (liveObligations || []).filter((o) => {
        if (selectedEntity?.id && o.legal_entity_id !== selectedEntity.id) return false;
        return selectedCountry === 'ALL' || String(o.jurisdiction || '').toUpperCase() === selectedCountry;
      }),
    [liveObligations, selectedEntity?.id, selectedCountry]
  );

  const liveIsClosed = (s: string) =>
    ['FILED', 'ACCEPTED', 'PAID_RECONCILED', 'PAID_SETTLED', 'CANCELLED'].includes(String(s || '').toUpperCase());

  const data = useMemo(() => {
    if (isAuthenticated) return null;
    return new CommandCenterService().getCommandCenterData(
      workspace.tenantId,
      null,
      selectedCountry,
      reportingCurrency
    );
  }, [isAuthenticated, workspace.tenantId, selectedCountry, reportingCurrency]);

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
          isAuthenticated
            ? liveMode && (liveSummary?.obligations || liveObligations !== null)
              ? [
                  {
                    label: isAr ? 'التعرض الضريبي' : 'Tax Exposure',
                    value:
                      liveSummary?.taxExposure?.status === 'OK' && liveSummary.taxExposure.amount !== null
                        ? `${liveSummary.taxExposure.currency} ${liveSummary.taxExposure.amount}`
                        : liveSummary?.taxExposure?.status === 'MULTI_CURRENCY'
                          ? isAr
                            ? 'متعدد العملات'
                            : 'Multi-currency'
                          : isAr
                            ? 'لا توجد بيانات'
                            : 'No data',
                    tone: 'brand',
                  },
                  {
                    label: isAr ? 'الالتزامات المفتوحة' : 'Open Obligations',
                    value: liveSummary?.obligations?.open ?? filteredLive.filter((o) => !liveIsClosed(o.status)).length,
                    tone: 'brand',
                  },
                  {
                    label: isAr ? 'مستحقة خلال 7 أيام' : 'Due Within 7 Days',
                    value:
                      liveSummary?.obligations?.upcomingDue7Days ??
                      filteredLive.filter((o) => !liveIsClosed(o.status) && o.daysUntilDue >= 0 && o.daysUntilDue <= 7).length,
                    tone: 'warning',
                  },
                  {
                    label: isAr ? 'متأخرة' : 'Overdue',
                    value:
                      liveSummary?.obligations?.overdue ??
                      filteredLive.filter((o) => !liveIsClosed(o.status) && o.daysUntilDue < 0).length,
                    tone:
                      (liveSummary?.obligations?.overdue ??
                        filteredLive.filter((o) => !liveIsClosed(o.status) && o.daysUntilDue < 0).length) > 0
                        ? 'critical'
                        : 'positive',
                  },
                ]
              : [
                  {
                    label: isAr ? 'الالتزامات المفتوحة' : 'Open Obligations',
                    value: liveMode ? '—' : isAr ? 'غير متاح' : 'Unavailable',
                    tone: 'brand',
                  },
                  {
                    label: isAr ? 'مستحقة خلال 7 أيام' : 'Due Within 7 Days',
                    value: liveMode ? '—' : isAr ? 'غير متاح' : 'Unavailable',
                    tone: 'warning',
                  },
                  {
                    label: isAr ? 'متأخرة' : 'Overdue',
                    value: liveMode ? '—' : isAr ? 'غير متاح' : 'Unavailable',
                    tone: 'brand',
                  },
                  {
                    label: isAr ? 'تم الإيداع' : 'Filed / Reconciled',
                    value: liveMode ? '—' : isAr ? 'غير متاح' : 'Unavailable',
                    tone: 'positive',
                  },
                ]
            : [
                {
                  label: isAr ? 'إجمالي التعرض الضريبي (معاينة)' : 'Preview Tax Exposure',
                  value: <CurrencyAmount amount={data?.summary.totalTaxExposure ?? 0} currency={reportingCurrency} decimals={0} />,
                  tone: 'brand',
                },
                {
                  label: isAr ? 'نسبة الامتثال (معاينة)' : 'Preview Compliance Score',
                  value: `${data?.summary.complianceScorePct ?? 0}%`,
                  tone: 'positive',
                },
                {
                  label: isAr ? 'المواعيد القادمة (معاينة)' : 'Preview Open Obligations',
                  value: data?.summary.upcomingDeadlinesCount ?? 0,
                  tone: (data?.summary.upcomingDeadlinesCount ?? 0) > 0 ? 'warning' : 'positive',
                },
                {
                  label: isAr ? 'مراجعات حرجة (معاينة)' : 'Preview Critical Reviews',
                  value: data?.summary.criticalReviewCount ?? 0,
                  tone: (data?.summary.criticalReviewCount ?? 0) > 0 ? 'critical' : 'positive',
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
          {isAuthenticated ? (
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
                {!liveMode ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'يتطلب عرض الالتزامات صلاحية القراءة الضريبية.' : 'Viewing obligations requires tax.read permission.'}
                    </td>
                  </tr>
                ) : liveObligations === null ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'جارٍ تحميل الالتزامات أو البيانات غير متوفرة حالياً.' : 'Loading persisted obligations or data is currently unavailable.'}
                    </td>
                  </tr>
                ) : filteredLive.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'لا توجد التزامات مسجلة.' : 'No persisted obligations found.'}
                    </td>
                  </tr>
                ) : (
                  filteredLive.slice(0, 12).map((o) => (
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
                        {o.due_date} · {o.daysUntilDue < 0 ? `Overdue by ${Math.abs(o.daysUntilDue)}d` : `${o.daysUntilDue}d`}
                      </td>
                      <td className="py-2.5 px-4 text-end whitespace-nowrap">
                        <StatusBadge
                          size="compact"
                          status={liveIsClosed(o.status) ? 'approved' : o.daysUntilDue < 0 ? 'overdue' : 'pending'}
                          label={o.status}
                        />
                      </td>
                    </tr>
                  ))
                )}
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
                {(data?.upcomingObligations || []).map((obl) => (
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
