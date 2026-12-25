import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Briefcase,
  History,
  MessageSquarePlus,
  Save,
} from 'lucide-react';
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

const LIFECYCLE_STAGES = ['PROSPECT', 'ONBOARDING', 'ACTIVE', 'REVIEW', 'OFFBOARDED', 'ARCHIVED'] as const;
const RISK_TIERS = ['LOW', 'MEDIUM', 'HIGH'] as const;
const SERVICE_SCOPE_OPTIONS = ['VAT', 'CIT', 'WHT', 'ZAKAT', 'TP', 'ESR'] as const;

type LiveClientItem = Omit<ConsultancyClient, 'annualRevenueLocal'> & {
  annualRevenueLocal: number | null;
  lifecycleStage: string;
  riskTier: string;
  kycStatus?: string;
  kycRiskRating?: string;
  engagementCount?: number;
  openCaseCount?: number;
  notes?: string | null;
};

interface ClientEngagementItem {
  id: string;
  engagementNumber: string;
  title: string;
  engagementType: string;
  countryCode: string;
  status: string;
  legalEntityId: string | null;
  legalEntityName: string | null;
}

interface ClientCaseItem {
  id: string;
  caseNumber: string;
  title: string;
  category: string;
  jurisdiction: string;
  priority: string;
  status: string;
  dueDate: string | null;
}

interface ClientActivityItem {
  id: string;
  actorRole: string;
  action: string;
  entityType: string;
  details: Record<string, any>;
  createdAt: string;
}

function stageBadgeStatus(stage: string): 'active' | 'in_review' | 'draft' | 'blocked' {
  switch (stage) {
    case 'ACTIVE':
      return 'active';
    case 'REVIEW':
    case 'AUDIT_IN_PROGRESS':
      return 'in_review';
    case 'OFFBOARDED':
    case 'ARCHIVED':
      return 'blocked';
    case 'PROSPECT':
    case 'ONBOARDING':
    default:
      return 'draft';
  }
}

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
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');

  const [liveClients, setLiveClients] = useState<LiveClientItem[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add client / prospect form state
  const [showAdd, setShowAdd] = useState(false);
  const [newInitialStage, setNewInitialStage] = useState<'PROSPECT' | 'ONBOARDING'>('ONBOARDING');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newCountry, setNewCountry] = useState<GCCCountry>('AE');
  const [newIndustry, setNewIndustry] = useState('Advisory Services');
  const [newCr, setNewCr] = useState('');
  const [newRiskTier, setNewRiskTier] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newServiceScope, setNewServiceScope] = useState<string[]>(['CIT', 'VAT']);
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Selected client drawer state
  const [selectedClient, setSelectedClient] = useState<LiveClientItem | null>(null);
  const [drawerTab, setDrawerTab] = useState<'profile' | 'kyc' | 'relationships' | 'cases' | 'activity'>('profile');
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerSaving, setDrawerSaving] = useState(false);

  // Editable profile fields
  const [editNameEn, setEditNameEn] = useState('');
  const [editNameAr, setEditNameAr] = useState('');
  const [editTrn, setEditTrn] = useState('');
  const [editIndustry, setEditIndustry] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editContactEmail, setEditContactEmail] = useState('');
  const [editRiskTier, setEditRiskTier] = useState('LOW');
  const [editNotes, setEditNotes] = useState('');
  const [editStage, setEditStage] = useState('ONBOARDING');

  // Relationships, Cases, Activity state
  const [clientEngagements, setClientEngagements] = useState<ClientEngagementItem[]>([]);
  const [linkedEntities, setLinkedEntities] = useState<Array<{ id: string; legalNameEn: string; countryCode: string }>>([]);
  const [clientCases, setClientCases] = useState<ClientCaseItem[]>([]);
  const [newCaseTitle, setNewCaseTitle] = useState('');
  const [newCaseCategory, setNewCaseCategory] = useState('VAT_FILING');
  const [newCasePriority, setNewCasePriority] = useState('NORMAL');
  const [activityLog, setActivityLog] = useState<ClientActivityItem[]>([]);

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
      const params = new URLSearchParams();
      if (countryFilter !== 'ALL') params.set('country', countryFilter);
      if (stageFilter !== 'ALL') params.set('stage', stageFilter);
      if (riskFilter !== 'ALL') params.set('riskTier', riskFilter);
      if (search.trim()) params.set('q', search.trim());
      const qs = params.toString();
      const res = await apiFetch(`/api/v1/e2e/clients${qs ? `?${qs}` : ''}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setClientsError(body?.error?.message || 'Unable to load clients.');
        return;
      }
      const rows = (body.data?.clients || []) as any[];
      const mapped: LiveClientItem[] = rows.map((r) => {
        const cc = (r.countryCode || 'AE') as GCCCountry;
        const cfg = GCC_COUNTRY_CONFIGS[cc] || GCC_COUNTRY_CONFIGS.AE;
        const lifecycleStage = String(r.lifecycleStage || 'ONBOARDING').toUpperCase();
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
          annualRevenueLocal: null,
          contactPerson: r.primaryContactName || '—',
          contactEmail: r.primaryContactEmail || '—',
          status: (lifecycleStage === 'ACTIVE' ? 'ACTIVE' : lifecycleStage === 'REVIEW' ? 'AUDIT_IN_PROGRESS' : 'ONBOARDING') as ConsultancyClient['status'],
          lifecycleStage,
          riskTier: String(r.riskTier || 'LOW').toUpperCase(),
          taxTypes: (Array.isArray(r.serviceScope) && r.serviceScope.length > 0 ? r.serviceScope : ['CIT', 'VAT']) as ConsultancyClient['taxTypes'],
          assignedStaffIds: r.assignedManagerId ? [r.assignedManagerId] : [],
          kycStatus: r.kycStatus || 'PENDING',
          kycRiskRating: r.kycRiskRating || r.riskTier || 'LOW',
          engagementCount: Number(r.engagementCount || 0),
          openCaseCount: Number(r.openCaseCount || 0),
          notes: r.notes || null,
        };
      });
      setLiveClients(mapped);
    } catch {
      setClientsError('Network error while loading clients.');
    } finally {
      setLoadingClients(false);
    }
  }, [isAuthenticated, mode, apiFetch, countryFilter, stageFilter, riskFilter, search]);

  useEffect(() => {
    void fetchLiveClients();
  }, [fetchLiveClients]);

  const hydrateEditForm = useCallback((c: LiveClientItem) => {
    setEditNameEn(c.nameEn || '');
    setEditNameAr(c.nameAr === c.nameEn ? '' : c.nameAr || '');
    setEditTrn(c.tinOrTrn === '—' ? '' : c.tinOrTrn || '');
    setEditIndustry(c.industry === 'Commercial' ? '' : c.industry || '');
    setEditContactName(c.contactPerson === '—' ? '' : c.contactPerson || '');
    setEditContactEmail(c.contactEmail === '—' ? '' : c.contactEmail || '');
    setEditRiskTier(c.riskTier || 'LOW');
    setEditNotes(c.notes || '');
    setEditStage(c.lifecycleStage || 'ONBOARDING');
  }, []);

  const loadClientDetails = useCallback(
    async (clientId: string) => {
      if (!isAuthenticated) return;
      setKycLoading(true);
      try {
        const [detailRes, kycRes, casesRes, actRes] = await Promise.all([
          apiFetch(`/api/v1/e2e/clients/${clientId}`),
          apiFetch(`/api/v1/e2e/clients/${clientId}/kyc`),
          apiFetch(`/api/v1/e2e/clients/${clientId}/cases`),
          apiFetch(`/api/v1/e2e/clients/${clientId}/activity`),
        ]);
        const detailBody = await detailRes.json().catch(() => null);
        if (detailRes.ok && detailBody?.success && detailBody.data) {
          setClientEngagements(Array.isArray(detailBody.data.engagements) ? detailBody.data.engagements : []);
          setLinkedEntities(Array.isArray(detailBody.data.linkedEntities) ? detailBody.data.linkedEntities : []);
        }
        const kycBody = await kycRes.json().catch(() => null);
        if (kycRes.ok && kycBody?.success && kycBody.data) {
          setKycStatus(kycBody.data.status || 'PENDING');
          setKycRiskRating(kycBody.data.riskRating || 'LOW');
          setKycChecklist(Array.isArray(kycBody.data.checklist) ? kycBody.data.checklist : []);
          setKycNote(kycBody.data.reviewDecisionNote || '');
        }
        const casesBody = await casesRes.json().catch(() => null);
        if (casesRes.ok && casesBody?.success && casesBody.data) {
          setClientCases(Array.isArray(casesBody.data.cases) ? casesBody.data.cases : []);
        }
        const actBody = await actRes.json().catch(() => null);
        if (actRes.ok && actBody?.success && actBody.data) {
          setActivityLog(Array.isArray(actBody.data.activity) ? actBody.data.activity : []);
        }
      } catch {
        setDrawerError(isAr ? 'تعذر تحميل تفاصيل العميل.' : 'Failed to load client details.');
      } finally {
        setKycLoading(false);
      }
    },
    [isAuthenticated, apiFetch, isAr]
  );

  const openClientDetail = useCallback(
    async (c: LiveClientItem) => {
      setSelectedClient(c);
      setDrawerTab('profile');
      setDrawerError(null);
      setKycNote('');
      hydrateEditForm(c);
      setClientEngagements([]);
      setLinkedEntities([]);
      setClientCases([]);
      setActivityLog([]);
      if (!isAuthenticated) {
        setKycStatus('PENDING');
        setKycChecklist([]);
        return;
      }
      await loadClientDetails(c.id);
    },
    [isAuthenticated, hydrateEditForm, loadClientDetails]
  );

  const handleSaveProfile = async () => {
    if (!selectedClient || !isAuthenticated) return;
    setDrawerSaving(true);
    setDrawerError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/clients/${selectedClient.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          legalNameEn: editNameEn.trim(),
          legalNameAr: editNameAr.trim() || null,
          taxRegistrationNumber: editTrn.trim() || null,
          industrySector: editIndustry.trim() || null,
          primaryContactName: editContactName.trim() || null,
          primaryContactEmail: editContactEmail.trim() || null,
          riskTier: editRiskTier,
          notes: editNotes.trim() || null,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setDrawerError(body?.error?.message || 'Failed to update client profile.');
        return;
      }
      setNotice(isAr ? 'تم تحديث ملف العميل بنجاح.' : `Updated profile for ${editNameEn.trim()}.`);
      await fetchLiveClients();
      await loadClientDetails(selectedClient.id);
    } catch {
      setDrawerError('Network error while saving profile.');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleLifecycleChange = async () => {
    if (!selectedClient || !isAuthenticated) return;
    if (editStage === selectedClient.lifecycleStage) return;
    setDrawerSaving(true);
    setDrawerError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/clients/${selectedClient.id}/lifecycle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lifecycleStage: editStage }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setDrawerError(body?.error?.message || 'Lifecycle transition rejected.');
        return;
      }
      setSelectedClient((prev) => (prev ? { ...prev, lifecycleStage: editStage } : prev));
      setNotice(
        isAr
          ? `تم تحديث مرحلة العميل إلى ${editStage}.`
          : `Updated lifecycle stage to ${editStage} for ${selectedClient.nameEn}.`
      );
      await fetchLiveClients();
      await loadClientDetails(selectedClient.id);
    } catch {
      setDrawerError('Network error while updating lifecycle stage.');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !isAuthenticated || !newCaseTitle.trim()) return;
    setDrawerSaving(true);
    setDrawerError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/clients/${selectedClient.id}/cases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newCaseTitle.trim(),
          category: newCaseCategory,
          priority: newCasePriority,
          jurisdiction: selectedClient.country,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setDrawerError(body?.error?.message || 'Failed to create client case.');
        return;
      }
      setNewCaseTitle('');
      await fetchLiveClients();
      await loadClientDetails(selectedClient.id);
    } catch {
      setDrawerError('Network error while creating client case.');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleCaseTransition = async (caseId: string, status: string) => {
    if (!selectedClient || !isAuthenticated) return;
    setDrawerSaving(true);
    setDrawerError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/client-cases/${caseId}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setDrawerError(body?.error?.message || 'Failed to update case status.');
        return;
      }
      await fetchLiveClients();
      await loadClientDetails(selectedClient.id);
    } catch {
      setDrawerError('Network error while updating case.');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleSaveKyc = async () => {
    if (!selectedClient || !isAuthenticated) return;
    setKycSaving(true);
    setDrawerError(null);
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
      if (!res.ok || !body?.success) {
        setDrawerError(body?.error?.message || 'Failed to save KYC checklist.');
        return;
      }
      setKycStatus(body.data.status);
      setNotice(isAr ? 'تم حفظ حالة التحقق من العميل (KYC).' : `Saved KYC checklist for ${selectedClient.nameEn}.`);
      await fetchLiveClients();
      await loadClientDetails(selectedClient.id);
    } catch {
      setDrawerError('Network error while saving KYC checklist.');
    } finally {
      setKycSaving(false);
    }
  };

  const handleKycDecision = async (decision: 'APPROVED' | 'INFO_REQUESTED' | 'REJECTED') => {
    if (!selectedClient || !isAuthenticated) return;
    setKycSaving(true);
    setDrawerError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/clients/${selectedClient.id}/kyc/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reviewDecisionNote: kycNote.trim(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setDrawerError(body?.error?.message || `KYC decision (${decision}) was rejected.`);
        return;
      }
      setKycStatus(body.data.status);
      setNotice(
        isAr
          ? `تم تحديث قرار KYC إلى ${decision}.`
          : `KYC decision recorded: ${decision} for ${selectedClient.nameEn}.`
      );
      await fetchLiveClients();
      await loadClientDetails(selectedClient.id);
    } catch {
      setDrawerError('Network error while recording KYC decision.');
    } finally {
      setKycSaving(false);
    }
  };

  const visibleClients = useMemo<LiveClientItem[]>(() => {
    if (isAuthenticated) {
      return liveClients;
    }
    if (!isRestrictedPreview) return [];
    return clients
      .map((c) => ({
        ...c,
        lifecycleStage: c.status === 'AUDIT_IN_PROGRESS' ? 'REVIEW' : c.status,
        riskTier: 'LOW',
      }))
      .filter((c) => {
        const matchCountry = countryFilter === 'ALL' || c.country === countryFilter;
        const matchStage = stageFilter === 'ALL' || c.lifecycleStage === stageFilter;
        const matchRisk = riskFilter === 'ALL' || c.riskTier === riskFilter;
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          c.nameEn.toLowerCase().includes(q) ||
          c.nameAr.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.industry.toLowerCase().includes(q) ||
          c.tinOrTrn.toLowerCase().includes(q) ||
          c.contactPerson.toLowerCase().includes(q) ||
          c.contactEmail.toLowerCase().includes(q);
        return matchCountry && matchStage && matchRisk && matchSearch;
      });
  }, [isAuthenticated, isRestrictedPreview, liveClients, clients, countryFilter, stageFilter, riskFilter, search]);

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

  const toggleServiceScope = (code: string) => {
    setNewServiceScope((prev) => (prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]));
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (!isAuthenticated) {
      setNotice(isAr ? 'وضع المعاينة للقراءة فقط. سجّل الدخول لإنشاء عملاء فعليين.' : 'Read-only preview: sign in to persist new clients.');
      return;
    }
    const cfg = GCC_COUNTRY_CONFIGS[newCountry];
    const prefix = newInitialStage === 'PROSPECT' ? 'PRS' : 'CLT';
    const generatedCode = (newCode.trim() || `${prefix}-${newCountry}-${Date.now().toString().slice(-5)}`).toUpperCase();
    setSubmitting(true);
    setClientsError(null);
    try {
      const res = await apiFetch('/api/v1/e2e/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientCode: generatedCode,
          legalNameEn: newName.trim(),
          legalNameAr: newNameAr.trim() || null,
          countryCode: newCountry,
          taxRegistrationNumber: newCr.trim() || null,
          industrySector: newIndustry.trim() || 'Commercial',
          primaryContactName: newContactName.trim() || authUser?.fullName || currentPersona.nameEn,
          primaryContactEmail: newContactEmail.trim() || authUser?.email || currentPersona.email,
          riskTier: newRiskTier,
          lifecycleStage: newInitialStage,
          serviceScope: newServiceScope,
          notes: newNotes.trim() || null,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setClientsError(body?.error?.message || 'Failed to create client.');
        return;
      }
      setNewName('');
      setNewNameAr('');
      setNewCode('');
      setNewCr('');
      setNewContactName('');
      setNewContactEmail('');
      setNewNotes('');
      setShowAdd(false);
      setNotice(
        isAr
          ? `تم تسجيل "${body.data.legalNameEn}" (${body.data.lifecycleStage}) في ${cfg.countryNameAr}.`
          : `Created ${body.data.lifecycleStage} record "${body.data.legalNameEn}" in ${cfg.countryNameEn} (${cfg.currency}).`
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
              ? 'محفظة العملاء وإدارة العلاقات (CRM)'
              : 'Client Portfolio & CRM'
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
            ? `${visibleClients.length} ${isAr ? 'عميل' : 'records'}`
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
            {isAr ? 'إضافة عميل / عميل محتمل' : 'Add Client / Prospect'}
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
        <Card title={isAr ? 'تسجيل عميل أو عميل محتمل جديد' : 'Register New Client or Prospect'}>
          <form onSubmit={handleAddClient} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'المرحلة الابتدائية' : 'Initial Stage'}
                </span>
                <select
                  value={newInitialStage}
                  onChange={(e) => setNewInitialStage(e.target.value as 'PROSPECT' | 'ONBOARDING')}
                  className="w-full h-9 px-2.5 input-enterprise text-xs"
                >
                  <option value="PROSPECT">{isAr ? 'عميل محتمل (PROSPECT)' : 'PROSPECT (Lead)'}</option>
                  <option value="ONBOARDING">{isAr ? 'قيد التأهيل (ONBOARDING)' : 'ONBOARDING'}</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'رمز العميل (اختياري)' : 'Client Code (optional)'}
                </span>
                <input
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="CLT-AE-001"
                  className="w-full h-9 px-2.5 input-enterprise text-xs font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'الاسم القانوني (EN)' : 'Legal Name (EN)'} *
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
                  {isAr ? 'الاسم القانوني (AR)' : 'Legal Name (AR)'}
                </span>
                <input
                  value={newNameAr}
                  onChange={(e) => setNewNameAr(e.target.value)}
                  placeholder="شركة الفلاح القابضة"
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
                  {isAr ? 'الرقم الضريبي / السجل' : 'TRN / CR Number'}
                </span>
                <input
                  value={newCr}
                  onChange={(e) => setNewCr(e.target.value)}
                  placeholder="100234567890003"
                  className="w-full h-9 px-2.5 input-enterprise text-xs font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'القطاع' : 'Industry Sector'}
                </span>
                <input
                  value={newIndustry}
                  onChange={(e) => setNewIndustry(e.target.value)}
                  placeholder="Logistics / Real Estate"
                  className="w-full h-9 px-2.5 input-enterprise text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'تصنيف المخاطر' : 'Risk Tier'}
                </span>
                <select
                  value={newRiskTier}
                  onChange={(e) => setNewRiskTier(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}
                  className="w-full h-9 px-2.5 input-enterprise text-xs"
                >
                  {RISK_TIERS.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'اسم جهة الاتصال' : 'Primary Contact Name'}
                </span>
                <input
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  placeholder={authUser?.fullName || 'CFO / Tax Manager'}
                  className="w-full h-9 px-2.5 input-enterprise text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'البريد الإلكتروني لجهة الاتصال' : 'Primary Contact Email'}
                </span>
                <input
                  type="email"
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                  placeholder="tax@client.example"
                  className="w-full h-9 px-2.5 input-enterprise text-xs font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'ملاحظات' : 'Notes'}
                </span>
                <input
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder={isAr ? 'مصدر العميل أو متطلبات أولية...' : 'Lead source, referral, or onboarding context...'}
                  className="w-full h-9 px-2.5 input-enterprise text-xs"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  {isAr ? 'النطاق الضريبي:' : 'Service Scope:'}
                </span>
                {SERVICE_SCOPE_OPTIONS.map((scope) => (
                  <label key={scope} className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newServiceScope.includes(scope)}
                      onChange={() => toggleServiceScope(scope)}
                    />
                    <span className="font-mono">{scope}</span>
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  {submitting
                    ? isAr
                      ? 'جارٍ الحفظ...'
                      : 'Saving...'
                    : isAr
                    ? 'حفظ السجل'
                    : 'Create Record'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'ابحث بالاسم أو الكود أو الرقم الضريبي أو جهة الاتصال...' : 'Search name, code, TRN, contact, or sector...'}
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
          className="min-w-[180px]"
          buttonClassName="h-8 text-xs"
        />

        {mode === 'clients' && (
          <>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Filter by lifecycle stage"
              className="h-8 px-2.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
            >
              <option value="ALL">{isAr ? 'كل المراحل' : 'All Stages'}</option>
              {LIFECYCLE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              aria-label="Filter by risk tier"
              className="h-8 px-2.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
            >
              <option value="ALL">{isAr ? 'كل درجات المخاطر' : 'All Risk Tiers'}</option>
              {RISK_TIERS.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          </>
        )}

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
                  <th className="py-2.5 px-4 text-start">{isAr ? 'الرقم الضريبي / السجل' : 'TRN / CR'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'النطاق' : 'Tax Scope'}</th>
                  <th className="py-2.5 px-4 text-start">{isAr ? 'المخاطر / KYC' : 'Risk / KYC'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'الإيرادات السنوية' : 'Annual Revenue'}</th>
                  <th className="py-2.5 px-4 text-end">{isAr ? 'المرحلة' : 'Stage'}</th>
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
                {!loadingClients &&
                  visibleClients.map((c) => (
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
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-[var(--color-text-secondary)]">{c.riskTier}</span>
                          {c.kycStatus && (
                            <StatusBadge
                              size="compact"
                              status={c.kycStatus === 'APPROVED' ? 'active' : c.kycStatus === 'REJECTED' ? 'blocked' : 'in_review'}
                              label={c.kycStatus}
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-end">
                        {c.annualRevenueLocal === null ? (
                          <span className="text-[var(--color-text-muted)]">—</span>
                        ) : (
                          <CurrencyAmount amount={c.annualRevenueLocal} currency={c.primaryCurrency} decimals={0} />
                        )}
                      </td>
                      <td className="py-3 px-4 text-end whitespace-nowrap">
                        <StatusBadge
                          size="compact"
                          status={stageBadgeStatus(c.lifecycleStage)}
                          label={c.lifecycleStage.replace(/_/g, ' ')}
                        />
                      </td>
                    </tr>
                  ))}
                {!loadingClients && visibleClients.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--color-text-muted)]">
                      {isAr ? 'لا يوجد عملاء مطابقون للبحث' : 'No clients or prospects match your current filter.'}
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

      {/* Client Profile, KYC, Relationships, Cases & Activity Drawer */}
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
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-1 border-b border-[var(--color-border)] pb-2">
              {(
                [
                  { id: 'profile', labelEn: 'Profile', labelAr: 'الملف' },
                  { id: 'kyc', labelEn: 'KYC / AML', labelAr: 'التحقق' },
                  { id: 'relationships', labelEn: 'Entities', labelAr: 'الكيانات' },
                  { id: 'cases', labelEn: 'Cases', labelAr: 'الحالات' },
                  { id: 'activity', labelEn: 'Activity', labelAr: 'النشاط' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDrawerTab(tab.id)}
                  className={`px-2.5 py-1.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    drawerTab === tab.id
                      ? 'bg-[var(--color-accent-primary)] text-[var(--color-surface)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)]'
                  }`}
                >
                  {isAr ? tab.labelAr : tab.labelEn}
                </button>
              ))}
            </div>

            {drawerError && (
              <div className="px-3 py-2 rounded bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-[11px] flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{drawerError}</span>
              </div>
            )}

            {drawerTab === 'profile' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                  <div className="space-y-0.5">
                    <div className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'مرحلة دورة الحياة' : 'Lifecycle Stage'}</div>
                    <StatusBadge
                      size="compact"
                      status={stageBadgeStatus(selectedClient.lifecycleStage)}
                      label={selectedClient.lifecycleStage}
                    />
                  </div>
                  {isAuthenticated && (
                    <div className="flex items-center gap-2">
                      <select
                        value={editStage}
                        onChange={(e) => setEditStage(e.target.value)}
                        className="h-8 px-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[11px]"
                      >
                        {LIFECYCLE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={drawerSaving || editStage === selectedClient.lifecycleStage}
                        onClick={() => void handleLifecycleChange()}
                      >
                        {isAr ? 'تحديث' : 'Transition'}
                      </Button>
                    </div>
                  )}
                </div>

                {isAuthenticated ? (
                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الاسم القانوني (EN)' : 'Legal Name (EN)'}</span>
                      <input value={editNameEn} onChange={(e) => setEditNameEn(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs" />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الاسم القانوني (AR)' : 'Legal Name (AR)'}</span>
                      <input value={editNameAr} onChange={(e) => setEditNameAr(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs" />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الرقم الضريبي / السجل' : 'TRN / CR'}</span>
                        <input value={editTrn} onChange={(e) => setEditTrn(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs font-mono" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'القطاع' : 'Industry'}</span>
                        <input value={editIndustry} onChange={(e) => setEditIndustry(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'جهة الاتصال' : 'Contact Name'}</span>
                        <input value={editContactName} onChange={(e) => setEditContactName(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'البريد الإلكتروني' : 'Contact Email'}</span>
                        <input type="email" value={editContactEmail} onChange={(e) => setEditContactEmail(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs font-mono" />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'تصنيف المخاطر' : 'Risk Tier'}</span>
                      <select value={editRiskTier} onChange={(e) => setEditRiskTier(e.target.value)} className="w-full h-8 px-2.5 input-enterprise text-xs">
                        {RISK_TIERS.map((rt) => (
                          <option key={rt} value={rt}>
                            {rt}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'ملاحظات' : 'Notes'}</span>
                      <textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="w-full p-2 input-enterprise text-xs" />
                    </label>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Save className="w-3.5 h-3.5" />}
                      disabled={drawerSaving}
                      onClick={() => void handleSaveProfile()}
                    >
                      {drawerSaving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديلات' : 'Save Profile Changes'}
                    </Button>
                  </div>
                ) : (
                  <dl className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الرقم الضريبي' : 'TRN / CR'}</dt>
                      <dd className="font-mono mt-0.5">{selectedClient.tinOrTrn}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'الجهة الضريبية' : 'Tax Authority'}</dt>
                      <dd className="mt-0.5">{selectedClient.taxAuthority}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'جهة الاتصال' : 'Contact'}</dt>
                      <dd className="mt-0.5">{selectedClient.contactPerson}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'البريد الإلكتروني' : 'Email'}</dt>
                      <dd className="font-mono mt-0.5">{selectedClient.contactEmail}</dd>
                    </div>
                  </dl>
                )}
              </div>
            )}

            {drawerTab === 'kyc' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--color-text-muted)] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
                    {isAr ? 'التحقق من العميل (KYC/AML)' : 'KYC / AML Due Diligence'}
                  </span>
                  <StatusBadge
                    size="compact"
                    status={kycStatus === 'APPROVED' ? 'active' : kycStatus === 'REJECTED' ? 'blocked' : 'in_review'}
                    label={kycStatus}
                  />
                </div>

                {!isAuthenticated ? (
                  <div className="text-[11px] text-[var(--color-text-muted)]">
                    {isAr ? 'سجّل الدخول لإدارة قائمة التحقق من العميل.' : 'Sign in to manage persisted KYC checklists.'}
                  </div>
                ) : kycLoading ? (
                  <div className="py-3 text-[var(--color-text-muted)] flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isAr ? 'جارٍ التحميل...' : 'Loading KYC checklist...'}</span>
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
                        <label
                          key={item.id}
                          className="flex items-start gap-2 p-2 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/40 cursor-pointer"
                        >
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
                      placeholder={isAr ? 'ملاحظات المراجع (إلزامي للرفض/طلب المعلومات/التجاوز)...' : 'Reviewer decision note (required for reject, info request, or override)...'}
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
                      <Button variant="outline" size="sm" disabled={kycSaving} onClick={() => void handleKycDecision('REJECTED')}>
                        {isAr ? 'رفض' : 'Reject'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'relationships' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[var(--color-text-muted)] flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" />
                    {isAr ? 'الكيانات القانونية المرتبطة' : 'Linked Legal Entities'} ({linkedEntities.length})
                  </div>
                  {linkedEntities.length === 0 ? (
                    <div className="text-[11px] text-[var(--color-text-muted)] p-3 rounded border border-[var(--color-border)]">
                      {isAr ? 'لا توجد كيانات قانونية مرتبطة حتى الآن.' : 'No legal entities linked via engagements yet.'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {linkedEntities.map((le) => (
                        <div key={le.id} className="p-2.5 rounded border border-[var(--color-border)] flex items-center justify-between">
                          <span className="font-medium">{le.legalNameEn}</span>
                          <CountryDisplay code={le.countryCode as GCCCountry} variant="code" size="xs" currentLang={currentLang} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                    {isAr ? 'التعاقدات' : 'Engagements'} ({clientEngagements.length})
                  </div>
                  {clientEngagements.length === 0 ? (
                    <div className="text-[11px] text-[var(--color-text-muted)] p-3 rounded border border-[var(--color-border)]">
                      {isAr ? 'لا توجد تعاقدات مسجلة.' : 'No engagements registered for this client.'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {clientEngagements.map((eng) => (
                        <div key={eng.id} className="p-2.5 rounded border border-[var(--color-border)] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{eng.title}</span>
                            <StatusBadge size="compact" status={eng.status === 'ACTIVE' ? 'active' : 'draft'} label={eng.status} />
                          </div>
                          <div className="text-[10px] font-mono text-[var(--color-text-muted)]">
                            {eng.engagementNumber} · {eng.engagementType}
                            {eng.legalEntityName ? ` · ${eng.legalEntityName}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {drawerTab === 'cases' && (
              <div className="space-y-3">
                {isAuthenticated && (
                  <form onSubmit={handleCreateCase} className="space-y-2 p-3 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/40">
                    <div className="text-[11px] font-semibold text-[var(--color-text-muted)] flex items-center gap-1.5">
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      {isAr ? 'فتح حالة عميل جديدة' : 'Open Client Case'}
                    </div>
                    <input
                      value={newCaseTitle}
                      onChange={(e) => setNewCaseTitle(e.target.value)}
                      required
                      placeholder={isAr ? 'عنوان الحالة...' : 'Case title (e.g., Q4 VAT Inquiry)...'}
                      className="w-full h-8 px-2.5 input-enterprise text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <select value={newCaseCategory} onChange={(e) => setNewCaseCategory(e.target.value)} className="h-8 px-2 input-enterprise text-[11px] flex-1">
                        <option value="VAT_FILING">VAT_FILING</option>
                        <option value="CORPORATE_TAX">CORPORATE_TAX</option>
                        <option value="KYC_REVIEW">KYC_REVIEW</option>
                        <option value="ADVISORY">ADVISORY</option>
                      </select>
                      <select value={newCasePriority} onChange={(e) => setNewCasePriority(e.target.value)} className="h-8 px-2 input-enterprise text-[11px]">
                        <option value="LOW">LOW</option>
                        <option value="NORMAL">NORMAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="CRITICAL">CRITICAL</option>
                      </select>
                      <Button type="submit" variant="primary" size="sm" disabled={drawerSaving}>
                        {isAr ? 'إنشاء' : 'Add'}
                      </Button>
                    </div>
                  </form>
                )}

                {clientCases.length === 0 ? (
                  <div className="text-[11px] text-[var(--color-text-muted)] p-3 rounded border border-[var(--color-border)]">
                    {isAr ? 'لا توجد حالات مفتوحة.' : 'No client cases recorded yet.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {clientCases.map((cs) => (
                      <div key={cs.id} className="p-2.5 rounded border border-[var(--color-border)] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{cs.title}</span>
                          <StatusBadge
                            size="compact"
                            status={cs.status === 'RESOLVED' || cs.status === 'CLOSED' ? 'active' : cs.status === 'ESCALATED' ? 'blocked' : 'in_review'}
                            label={cs.status}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--color-text-muted)]">
                          <span>
                            {cs.caseNumber} · {cs.category} · {cs.priority}
                          </span>
                          {isAuthenticated && cs.status !== 'CLOSED' && (
                            <button
                              type="button"
                              onClick={() => void handleCaseTransition(cs.id, cs.status === 'RESOLVED' ? 'CLOSED' : 'RESOLVED')}
                              className="underline text-[var(--color-accent-primary)] cursor-pointer"
                            >
                              {cs.status === 'RESOLVED' ? (isAr ? 'إغلاق' : 'Close') : isAr ? 'حل' : 'Resolve'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'activity' && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--color-text-muted)] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  {isAr ? 'سجل النشاط والتدقيق' : 'Client Activity & Audit Trail'}
                </div>
                {activityLog.length === 0 ? (
                  <div className="text-[11px] text-[var(--color-text-muted)] p-3 rounded border border-[var(--color-border)]">
                    {isAr ? 'لا يوجد سجل نشاط حتى الآن.' : 'No recorded audit activity for this client yet.'}
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-80 overflow-y-auto">
                    {activityLog.map((ev) => (
                      <div key={ev.id} className="p-2.5 rounded border border-[var(--color-border)] space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-medium">{ev.action}</span>
                          <span className="text-[10px] text-[var(--color-text-muted)] font-mono">
                            {new Date(ev.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--color-text-secondary)]">
                          {ev.entityType} · {ev.actorRole}
                        </div>
                      </div>
                    ))}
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
