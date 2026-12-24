import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Plus, Lock, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { GCCCountry } from '../../types/architecture';
import { ConsultancyClient, ConsultancyUserPersona } from '../../types/rbac';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Button } from '../../../packages/design-system/src/components/Button';
import { Card } from '../../../packages/design-system/src/components/Card';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { CountryDisplay, CountrySelect } from '../country';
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
  const { isAuthenticated, isRestrictedPreview, apiFetch, authUser } = useWorkspace();
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<string>(selectedCountry);
  const [liveClients, setLiveClients] = useState<(ConsultancyClient & { kycStatus?: string; engagementCount?: number })[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [selectedClient, setSelectedClient] = useState<(ConsultancyClient & { kycStatus?: string; engagementCount?: number }) | null>(null);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newCountry, setNewCountry] = useState<GCCCountry>('AE');
  const [newIndustry, setNewIndustry] = useState('Advisory Services');
  const [newCr, setNewCr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // KYC Drawer state
  const [kycLoading, setKycLoading] = useState(false);
  const [kycSaving, setKycSaving] = useState(false);
  const [kycStatus, setKycStatus] = useState<string>('PENDING');
  const [kycRiskRating, setKycRiskRating] = useState<string>('LOW');
  const [kycChecklist, setKycChecklist] = useState<Array<{ id: string; label: string; category: string; completed: boolean; evidenceNote?: string }>>([]);
  const [kycNote, setKycNote] = useState('');

  const fetchLiveClients = useCallback(async () => {
    if (!isAuthenticated || mode !== 'clients') return;
    setLoadingClients(true);
    setClientsError(null);
    try {
      const res = await apiFetch('/api/v1/e2e/clients');
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setClientsError(body?.error?.message || 'Unable to load clients.');
        return;
      }
      const rows = (body.data?.clients || []) as any[];
      const mapped = rows.map((r) => {
        const cc = (r.countryCode || 'AE') as GCCCountry;
        const cfg = GCC_COUNTRY_CONFIGS[cc] || GCC_COUNTRY_CONFIGS.AE;
        return {
          id: r.id,
          code: r.clientCode,
          nameEn: r.legalNameEn,
          nameAr: r.legalNameAr || r.legalNameEn,
          country: cc,
          industry: r.industrySector || 'Commercial',
          commercialRegNumber: r.taxRegistrationNumber || '—',
          tinOrTrn: r.taxRegistrationNumber || '—',
          taxAuthority: cfg.taxAuthorityShort,
          primaryCurrency: cfg.currency,
          annualRevenueLocal: 0,
          contactPerson: r.primaryContactName || '—',
          contactEmail: r.primaryContactEmail || '—',
          status: (r.lifecycleStage === 'ACTIVE' ? 'ACTIVE' : r.lifecycleStage === 'REVIEW' ? 'AUDIT_IN_PROGRESS' : 'ONBOARDING') as ConsultancyClient['status'],
          taxTypes: (Array.isArray(r.serviceScope) && r.serviceScope.length > 0 ? r.serviceScope : ['CIT', 'VAT']) as ConsultancyClient['taxTypes'],
          assignedStaffIds: r.assignedManagerId ? [r.assignedManagerId] : [],
          kycStatus: r.kycStatus || 'PENDING',
          engagementCount: Number(r.engagementCount || 0),
        };
      });
      setLiveClients(mapped);
    } catch {
      setClientsError('Network error while loading clients.');
    } finally {
      setLoadingClients(false);
    }
  }, [isAuthenticated, mode, apiFetch]);

  useEffect(() => {
    void fetchLiveClients();
  }, [fetchLiveClients]);

  const openClientDetail = useCallback(
    async (c: ConsultancyClient & { kycStatus?: string; engagementCount?: number }) => {
      setSelectedClient(c);
      setKycNote('');
      if (!isAuthenticated) {
        setKycStatus('PENDING');
        setKycChecklist([]);
        return;
      }
      setKycLoading(true);
      try {
        const res = await apiFetch(`/api/v1/e2e/clients/${c.id}/kyc`);
        const body = await res.json().catch(() => null);
        if (res.ok && body?.success && body.data) {
          setKycStatus(body.data.status || 'PENDING');
          setKycRiskRating(body.data.riskRating || 'LOW');
          setKycChecklist(Array.isArray(body.data.checklist) ? body.data.checklist : []);
          setKycNote(body.data.reviewDecisionNote || '');
        }
      } finally {
        setKycLoading(false);
      }
    },
    [isAuthenticated, apiFetch]
  );

  const handleSaveKyc = async () => {
    if (!selectedClient || !isAuthenticated) return;
    setKycSaving(true);
    try {
      const res = await apiFetch(`/api/v1/e2e/clients/${selectedClient.id}/kyc`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          riskRating: kycRiskRating,
          checklist: kycChecklist,
          status: 'IN_REVIEW',
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setKycStatus(body.data.status);
        setNotice(isAr ? 'تم حفظ حالة التحقق من العميل (KYC).' : `Saved KYC checklist for ${selectedClient.nameEn}.`);
        void fetchLiveClients();
      }
    } finally {
      setKycSaving(false);
    }
  };

  const handleKycDecision = async (decision: 'APPROVED' | 'INFO_REQUESTED' | 'REJECTED') => {
    if (!selectedClient || !isAuthenticated) return;
    setKycSaving(true);
    try {
      const res = await apiFetch(`/api/v1/e2e/clients/${selectedClient.id}/kyc/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reviewDecisionNote: kycNote.trim() || `KYC ${decision} by reviewer`,
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setKycStatus(body.data.status);
        setNotice(
          isAr
            ? `تم تحديث قرار KYC إلى ${decision}.`
            : `KYC decision recorded: ${decision} for ${selectedClient.nameEn}.`
        );
        void fetchLiveClients();
      }
    } finally {
      setKycSaving(false);
    }
  };

  const visibleClients = useMemo(() => {
    const source = isAuthenticated ? liveClients : isRestrictedPreview ? clients : [];
    return source.filter((c) => {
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
  }, [isAuthenticated, isRestrictedPreview, liveClients, clients, countryFilter, search]);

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

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (!isAuthenticated) {
      setNotice(isAr ? 'وضع المعاينة للقراءة فقط. سجّل الدخول لإنشاء عملاء فعليين.' : 'Read-only preview: sign in to persist new clients.');
      return;
    }
    const cfg = GCC_COUNTRY_CONFIGS[newCountry];
    const generatedCode = (newCode.trim() || `CLT-${newCountry}-${Date.now().toString().slice(-5)}`).toUpperCase();
    setSubmitting(true);
    setClientsError(null);
    try {
      const res = await apiFetch('/api/v1/e2e/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientCode: generatedCode,
          legalNameEn: newName.trim(),
          legalNameAr: newName.trim(),
          countryCode: newCountry,
          taxRegistrationNumber: newCr.trim() || null,
          industrySector: newIndustry.trim() || 'Commercial',
          primaryContactName: authUser?.fullName || currentPersona.nameEn,
          primaryContactEmail: authUser?.email || currentPersona.email,
          serviceScope: ['CIT', 'VAT'],
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setClientsError(body?.error?.message || 'Failed to create client.');
        return;
      }
      setNewName('');
      setNewCode('');
      setNewCr('');
      setShowAdd(false);
      setNotice(
        isAr
          ? `تم تسجيل العميل "${body.data.legalNameEn}" في ${cfg.countryNameAr} (${cfg.currency}).`
          : `Onboarded persisted client "${body.data.legalNameEn}" in ${cfg.countryNameEn} (${cfg.currency}).`
      );
      await fetchLiveClients();
    } catch {
      setClientsError('Network error while creating client.');
    } finally {
      setSubmitting(false);
    }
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

      {clientsError && (
        <div className="px-4 py-2.5 rounded-[var(--radius-standard)] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{clientsError}</span>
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
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                {isAr ? 'الولاية الضريبية' : 'GCC Jurisdiction'}
              </span>
              <CountrySelect
                value={newCountry}
                onChange={(code) => setNewCountry(code as GCCCountry)}
                currentLang={currentLang}
                labelFormat="code-name-currency"
                compact
                ariaLabel={isAr ? 'الولاية الضريبية' : 'GCC Jurisdiction'}
              />
            </div>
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
        <CountrySelect
          value={countryFilter}
          onChange={setCountryFilter}
          includeAll
          allLabelEn="All 6 GCC Jurisdictions"
          allLabelAr="جميع دول الخليج الست"
          currentLang={currentLang}
          labelFormat="code-name"
          compact
          ariaLabel="Filter by jurisdiction"
          className="min-w-[190px]"
          buttonClassName="h-8 text-xs"
        />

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
                {loadingClients && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--color-text-muted)]">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {isAr ? 'جارٍ تحميل العملاء...' : 'Loading persisted clients...'}
                      </span>
                    </td>
                  </tr>
                )}
                {!loadingClients && visibleClients.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => void openClientDetail(c)}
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
                {!loadingClients && visibleClients.length === 0 && (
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

            {isAuthenticated && (
              <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--color-text-muted)] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
                    {isAr ? 'التحقق من العميل ومكافحة غسل الأموال (KYC/AML)' : 'KYC / AML Due Diligence'}
                  </span>
                  <StatusBadge
                    size="compact"
                    status={kycStatus === 'APPROVED' ? 'active' : kycStatus === 'REJECTED' ? 'blocked' : 'in_review'}
                    label={kycStatus}
                  />
                </div>

                {kycLoading ? (
                  <div className="py-3 text-[var(--color-text-muted)] flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isAr ? 'جارٍ تحميل قائمة التحقق...' : 'Loading KYC checklist...'}</span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--color-text-secondary)]">
                        {isAr ? 'تصنيف المخاطر:' : 'Risk Rating:'}
                      </span>
                      <select
                        value={kycRiskRating}
                        onChange={(e) => setKycRiskRating(e.target.value)}
                        className="h-7 px-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[11px]"
                      >
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HIGH">HIGH</option>
                        <option value="CRITICAL">CRITICAL</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      {kycChecklist.map((item, idx) => (
                        <label key={item.id} className="flex items-start gap-2 p-2 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(item.completed)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setKycChecklist((prev) => prev.map((it, i) => (i === idx ? { ...it, completed: checked } : it)));
                            }}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-[var(--color-text-primary)]">{item.label}</div>
                            <div className="text-[10px] font-mono text-[var(--color-text-muted)]">{item.category}</div>
                          </div>
                        </label>
                      ))}
                    </div>

                    <input
                      value={kycNote}
                      onChange={(e) => setKycNote(e.target.value)}
                      placeholder={isAr ? 'ملاحظات المراجع...' : 'Reviewer decision note...'}
                      className="w-full h-8 px-2.5 input-enterprise text-xs"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="outline" size="sm" disabled={kycSaving} onClick={() => void handleSaveKyc()}>
                        {isAr ? 'حفظ القائمة' : 'Save Checklist'}
                      </Button>
                      <Button variant="primary" size="sm" disabled={kycSaving} onClick={() => void handleKycDecision('APPROVED')}>
                        {isAr ? 'اعتماد KYC' : 'Approve KYC'}
                      </Button>
                      <Button variant="outline" size="sm" disabled={kycSaving} onClick={() => void handleKycDecision('INFO_REQUESTED')}>
                        {isAr ? 'طلب مستندات' : 'Request Info'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DrawerPanel>
    </div>
  );
};
