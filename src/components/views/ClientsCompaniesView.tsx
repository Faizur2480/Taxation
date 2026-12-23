import React, { useMemo, useState } from 'react';
import { Plus, Lock, CheckCircle2 } from 'lucide-react';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { GCCCountry } from '../../types/architecture';
import { ConsultancyClient, ConsultancyUserPersona } from '../../types/rbac';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { Language } from '../../i18n/translations';
import { Button } from '../../../packages/design-system/src/components/Button';
import { Card } from '../../../packages/design-system/src/components/Card';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { CountryDisplay } from '../country';
import { PageHeader, FilterBar, DrawerPanel, CurrencyAmount } from '../ui';

interface ClientsCompaniesViewProps {
  mode: 'clients' | 'companies' | 'entities';
  clients: ConsultancyClient[];
  entities: LegalEntity[];
  selectedCountry: GCCCountry | 'ALL';
  currentPersona: ConsultancyUserPersona;
  currentLang: Language;
}

export const ClientsCompaniesView: React.FC<ClientsCompaniesViewProps> = ({
  mode,
  clients,
  entities,
  selectedCountry,
  currentPersona,
  currentLang,
}) => {
  const isAr = currentLang === 'ar';
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<string>(selectedCountry);
  const [localClients, setLocalClients] = useState<ConsultancyClient[]>(clients);
  const [showAdd, setShowAdd] = useState(false);
  const [selectedClient, setSelectedClient] = useState<ConsultancyClient | null>(null);
  const [newName, setNewName] = useState('');
  const [newCountry, setNewCountry] = useState<GCCCountry>('AE');
  const [newIndustry, setNewIndustry] = useState('Advisory Services');
  const [newCr, setNewCr] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const visibleClients = useMemo(() => {
    const merged = [
      ...localClients.filter((c) => !clients.some((orig) => orig.id === c.id)),
      ...clients,
    ];
    return merged.filter((c) => {
      const matchCountry = countryFilter === 'ALL' || c.country === countryFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        c.nameEn.toLowerCase().includes(q) ||
        c.nameAr.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q);
      return matchCountry && matchSearch;
    });
  }, [clients, localClients, countryFilter, search]);

  const visibleEntities = useMemo(() => {
    return entities.filter((e) => {
      const matchCountry = countryFilter === 'ALL' || e.countryCode === countryFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        e.legalNameEn.toLowerCase().includes(q) ||
        e.entityCode.toLowerCase().includes(q) ||
        e.commercialRegistrationNumber.toLowerCase().includes(q);
      return matchCountry && matchSearch;
    });
  }, [entities, countryFilter, search]);

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const cfg = GCC_COUNTRY_CONFIGS[newCountry];
    const created: ConsultancyClient = {
      id: `cli-new-${Date.now()}`,
      code: `CLT-${newCountry}-${Math.floor(100 + Math.random() * 899)}`,
      nameEn: newName.trim(),
      nameAr: newName.trim(),
      country: newCountry,
      industry: newIndustry.trim() || 'Commercial',
      commercialRegNumber: newCr.trim() || `CR-${Date.now().toString().slice(-6)}`,
      tinOrTrn: `TIN-${Date.now().toString().slice(-8)}`,
      taxAuthority: cfg.taxAuthorityShort,
      primaryCurrency: cfg.currency,
      annualRevenueLocal: 0,
      contactPerson: currentPersona.nameEn,
      contactEmail: currentPersona.email,
      status: 'ONBOARDING',
      taxTypes: ['CIT', 'VAT'],
      assignedStaffIds: [currentPersona.id],
    };
    setLocalClients((prev) => [created, ...prev]);
    setNewName('');
    setNewCr('');
    setShowAdd(false);
    setNotice(
      isAr
        ? `تم تسجيل العميل "${created.nameEn}" في ${cfg.countryNameAr} (${cfg.currency}).`
        : `Onboarded client "${created.nameEn}" in ${cfg.countryNameEn} (${cfg.currency}).`
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          mode === 'clients'
            ? isAr
              ? 'محفظة العملاء'
              : 'Client Portfolio'
            : isAr
            ? 'الشركات والكيانات القانونية'
            : 'Company Workspace & Legal Entities'
        }
        subtitle={
          currentPersona.hasFullCountryClientAccess
            ? isAr
              ? `نطاق المحفظة: ${currentPersona.nameAr}`
              : `Authorized portfolio scope for ${currentPersona.nameEn} (${currentPersona.role})`
            : isAr
            ? `العملاء المسندون فقط: ${currentPersona.nameAr}`
            : `Restricted to assigned clients under ethical wall for ${currentPersona.nameEn}`
        }
        meta={[
          mode === 'clients'
            ? `${visibleClients.length} ${isAr ? 'عميل' : 'clients'}`
            : `${visibleEntities.length} ${isAr ? 'كيان قانوني' : 'legal entities'}`,
          !currentPersona.hasFullCountryClientAccess
            ? isAr
              ? 'عزل على مستوى العميل'
              : 'Client-level ethical wall'
            : isAr
            ? 'وصول كامل ضمن النطاق'
            : 'Full scope access',
        ]}
        actions={
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setShowAdd((prev) => !prev)}
          >
            {isAr ? 'إضافة عميل' : 'Onboard Client'}
          </Button>
        }
      />

      {notice && (
        <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
            {isAr ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {showAdd && (
        <Card title={isAr ? 'تسجيل عميل جديد' : 'Onboard New Client'}>
          <form onSubmit={handleAddClient} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
            <label className="space-y-1 lg:col-span-2">
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                {isAr ? 'الاسم القانوني للعميل' : 'Client Legal Name'}
              </span>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                placeholder="Al Falah Holdings PJSC"
                className="w-full h-9 px-2.5 input-enterprise text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                {isAr ? 'الولاية الضريبية' : 'GCC Jurisdiction'}
              </span>
              <select
                value={newCountry}
                onChange={(e) => setNewCountry(e.target.value as GCCCountry)}
                className="w-full h-9 px-2 input-enterprise text-xs"
              >
                {(['AE', 'SA', 'QA', 'KW', 'BH', 'OM'] as GCCCountry[]).map((c) => (
                  <option key={c} value={c}>
                    {GCC_COUNTRY_CONFIGS[c].countryNameEn} ({GCC_COUNTRY_CONFIGS[c].currency})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                {isAr ? 'السجل التجاري' : 'CR Number'}
              </span>
              <input
                value={newCr}
                onChange={(e) => setNewCr(e.target.value)}
                placeholder="CR-1029384"
                className="w-full h-9 px-2.5 input-enterprise text-xs"
              />
            </label>
            <div className="flex items-center gap-2">
              <Button type="submit" variant="primary" size="sm" className="w-full h-9">
                {isAr ? 'حفظ' : 'Create Record'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'ابحث بالاسم أو الكود أو السجل...' : 'Search name, code, or CR number...'}
      >
        <select
          aria-label="Filter by jurisdiction"
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="h-8 px-2.5 input-enterprise text-xs"
        >
          <option value="ALL">{isAr ? 'جميع دول الخليج الست' : 'All 6 GCC Jurisdictions'}</option>
          {(['AE', 'SA', 'QA', 'KW', 'BH', 'OM'] as GCCCountry[]).map((c) => (
            <option key={c} value={c}>
              {GCC_COUNTRY_CONFIGS[c].countryNameEn} ({c})
            </option>
          ))}
        </select>

        {!currentPersona.hasFullCountryClientAccess && (
          <span className="text-[11px] text-[var(--color-text-muted)] inline-flex items-center gap-1">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            {isAr ? 'عملاء مسندون فقط' : 'Assigned only'}
          </span>
        )}
      </FilterBar>

      <Card padding="none">
        <div className="overflow-x-auto">
          {mode === 'clients' ? (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start">{isAr ? 'العميل' : 'Client'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الدولة' : 'Jurisdiction'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'السجل / الرقم الضريبي' : 'CR / TIN'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الوحدات الضريبية' : 'Tax Scope'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الإيرادات السنوية' : 'Annual Revenue'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الجهة' : 'Authority'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleClients.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedClient(c)}
                    className="hover:bg-[var(--color-surface-elevated)]/70 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--color-text-primary)]">
                        {isAr ? c.nameAr : c.nameEn}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] font-mono">
                        {c.code} · {c.industry}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <CountryDisplay code={c.country} variant="name" size="xs" currentLang={currentLang} />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--color-text-secondary)]">
                      {c.commercialRegNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--color-text-secondary)]">
                      {c.taxTypes.join(' · ')}
                    </td>
                    <td className="py-3 px-4 text-end">
                      <CurrencyAmount amount={c.annualRevenueLocal} currency={c.primaryCurrency} decimals={0} />
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">{c.taxAuthority}</td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      <StatusBadge
                        size="compact"
                        status={c.status === 'AUDIT_IN_PROGRESS' ? 'in_review' : c.status === 'ONBOARDING' ? 'draft' : 'active'}
                        label={c.status.replace(/_/g, ' ')}
                      />
                    </td>
                  </tr>
                ))}
                {visibleClients.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'لا يوجد عملاء مطابقون للبحث' : 'No clients match your current filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الكيان القانوني' : 'Legal Entity'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الدولة' : 'Country'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'السجل التجاري' : 'CR Number'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'العملة الوظيفية' : 'Functional Currency'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الشكل القانوني' : 'Legal Form'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleEntities.map((e) => (
                  <tr key={e.id} className="hover:bg-[var(--color-surface-elevated)]/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--color-text-primary)]">
                        {isAr ? e.legalNameAr : e.legalNameEn}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] font-mono">{e.entityCode}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <CountryDisplay code={e.countryCode} variant="code" size="xs" currentLang={currentLang} />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--color-text-secondary)]">
                      {e.commercialRegistrationNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">{e.functionalCurrency || '—'}</td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)]">{e.legalForm}</td>
                    <td className="py-3 px-4 text-end">
                      <StatusBadge size="compact" status="active" label={e.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Client Profile Slide-Over Drawer */}
      <DrawerPanel
        isOpen={!!selectedClient}
        onClose={() => setSelectedClient(null)}
        title={selectedClient ? (isAr ? selectedClient.nameAr : selectedClient.nameEn) : ''}
        subtitle={
          selectedClient
            ? `${selectedClient.code} · ${GCC_COUNTRY_CONFIGS[selectedClient.country]?.countryNameEn}`
            : ''
        }
        footer={
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setSelectedClient(null)}>
              {isAr ? 'إغلاق' : 'Close'}
            </Button>
          </div>
        }
      >
        {selectedClient && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">{isAr ? 'حالة الحساب' : 'Account Status'}</span>
              <StatusBadge
                status={selectedClient.status === 'AUDIT_IN_PROGRESS' ? 'in_review' : selectedClient.status === 'ONBOARDING' ? 'draft' : 'active'}
                label={selectedClient.status.replace(/_/g, ' ')}
              />
            </div>

            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'السجل التجاري' : 'Commercial Register'}</dt>
                <dd className="font-mono font-medium text-[var(--color-text-primary)] mt-0.5">
                  {selectedClient.commercialRegNumber}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الرقم الضريبي' : 'TIN / TRN'}</dt>
                <dd className="font-mono font-medium text-[var(--color-text-primary)] mt-0.5">
                  {selectedClient.tinOrTrn}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الجهة الضريبية' : 'Tax Authority'}</dt>
                <dd className="font-medium text-[var(--color-text-primary)] mt-0.5">
                  {selectedClient.taxAuthority}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الإيرادات السنوية' : 'Annual Revenue'}</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
                  <CurrencyAmount amount={selectedClient.annualRevenueLocal} currency={selectedClient.primaryCurrency} decimals={0} />
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'القطاع' : 'Industry'}</dt>
                <dd className="font-medium text-[var(--color-text-primary)] mt-0.5">
                  {selectedClient.industry}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'النطاق الضريبي المفعل' : 'Active Tax Mandates'}</dt>
                <dd className="font-mono text-[var(--color-accent-primary)] font-medium mt-0.5">
                  {selectedClient.taxTypes.join(' · ')}
                </dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-[var(--color-border)] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                {isAr ? 'جهة الاتصال الرئيسية' : 'Primary Contact'}
              </div>
              <div className="p-3 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--surface-pearl)] dark:bg-[var(--color-surface-elevated)]">
                <div className="font-semibold text-[var(--color-text-primary)]">{selectedClient.contactPerson}</div>
                <div className="text-[11px] font-mono text-[var(--color-text-secondary)] mt-0.5">
                  {selectedClient.contactEmail}
                </div>
              </div>
            </div>
          </div>
        )}
      </DrawerPanel>
    </div>
  );
};
