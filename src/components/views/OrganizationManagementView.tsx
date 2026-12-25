import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  GitBranch,
  MapPin,
  Users,
  Settings,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Trash2,
  ArrowRightLeft,
  ShieldAlert,
  Copy,
  Mail,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Language } from '../../i18n/translations';
import { PageHeader } from '../ui';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { CountrySelect } from '../country';

type OrgTab = 'overview' | 'structure' | 'branches' | 'organizations' | 'members';

interface OrganizationManagementViewProps {
  currentLang: Language;
  initialTab?: OrgTab;
}

const GCC_COUNTRIES = [
  { code: 'AE', en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة', cur: 'AED' },
  { code: 'SA', en: 'Saudi Arabia', ar: 'المملكة العربية السعودية', cur: 'SAR' },
  { code: 'QA', en: 'Qatar', ar: 'دولة قطر', cur: 'QAR' },
  { code: 'BH', en: 'Bahrain', ar: 'مملكة البحرين', cur: 'BHD' },
  { code: 'OM', en: 'Oman', ar: 'سلطنة عُمان', cur: 'OMR' },
  { code: 'KW', en: 'Kuwait', ar: 'دولة الكويت', cur: 'KWD' },
] as const;

const INVITE_ROLES = [
  'COMPANY_ADMIN',
  'CFO',
  'TAX_DIRECTOR',
  'TAX_MANAGER',
  'FINANCE_MANAGER',
  'ACCOUNTANT',
  'TAX_CONSULTANT',
  'AUDITOR',
  'EMPLOYEE',
] as const;

const ENTITY_TYPES = [
  'HOLDING',
  'SUBSIDIARY',
  'BRANCH_OFFICE',
  'FREE_ZONE',
  'JOINT_VENTURE',
  'SOLE_PROPRIETORSHIP',
] as const;

export const OrganizationManagementView: React.FC<OrganizationManagementViewProps> = ({
  currentLang,
  initialTab = 'overview',
}) => {
  const isAr = currentLang === 'ar';
  const {
    authToken,
    isAuthenticated,
    isSuperAdmin,
    workspace,
    organizations,
    refreshOrganizations,
    switchOrganization,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<OrgTab>(initialTab);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Live DB state
  const [currentTenant, setCurrentTenant] = useState<any>(null);
  const [companies, setCompanies] = useState<any[]>([]);
  const [entities, setEntities] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [platformTenants, setPlatformTenants] = useState<any[]>([]);
  const [lastInviteToken, setLastInviteToken] = useState<string | null>(null);

  // Settings form state
  const [orgName, setOrgName] = useState('');
  const [orgModel, setOrgModel] = useState<'CONSULTANCY' | 'SELF_SERVICE_CORPORATE'>('SELF_SERVICE_CORPORATE');
  const [orgCountry, setOrgCountry] = useState('AE');
  const [orgCurrency, setOrgCurrency] = useState('AED');
  const [orgTimezone, setOrgTimezone] = useState('Asia/Dubai');
  const [orgLocale, setOrgLocale] = useState<'en' | 'ar'>('en');
  const [orgRetention, setOrgRetention] = useState(10);
  const [orgContactEmail, setOrgContactEmail] = useState('');
  const [orgWebsite, setOrgWebsite] = useState('');

  // Create company form
  const [cmpCode, setCmpCode] = useState('');
  const [cmpNameEn, setCmpNameEn] = useState('');
  const [cmpNameAr, setCmpNameAr] = useState('');
  const [cmpCurrency, setCmpCurrency] = useState('AED');
  const [cmpParentId, setCmpParentId] = useState('');

  // Create entity form
  const [entCompanyId, setEntCompanyId] = useState('');
  const [entParentId, setEntParentId] = useState('');
  const [entName, setEntName] = useState('');
  const [entCountry, setEntCountry] = useState('AE');
  const [entCr, setEntCr] = useState('');
  const [entTaxNo, setEntTaxNo] = useState('');
  const [entType, setEntType] = useState('SUBSIDIARY');

  // Create branch form
  const [brEntityId, setBrEntityId] = useState('');
  const [brCode, setBrCode] = useState('');
  const [brNameEn, setBrNameEn] = useState('');
  const [brCity, setBrCity] = useState('');
  const [brLicense, setBrLicense] = useState('');

  // Create department form
  const [deptEntityId, setDeptEntityId] = useState('');
  const [deptBranchId, setDeptBranchId] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptNameEn, setDeptNameEn] = useState('');
  const [deptCostCenter, setDeptCostCenter] = useState('');

  // Create additional org form
  const [newOrgCode, setNewOrgCode] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgModel, setNewOrgModel] = useState<'CONSULTANCY' | 'SELF_SERVICE_CORPORATE'>('CONSULTANCY');
  const [newOrgCountry, setNewOrgCountry] = useState('AE');

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState('ACCOUNTANT');
  const [invJur, setInvJur] = useState('ALL');
  const [acceptToken, setAcceptToken] = useState('');

  // Suspend modal/inline state
  const [suspendTargetId, setSuspendTargetId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('Compliance review suspension');

  const apiCall = useCallback(
    async (path: string, options: RequestInit = {}) => {
      if (!authToken) throw new Error('Authentication required');
      const res = await fetch(`/api/v1/e2e${path}`, {
        ...options,
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message || `Request failed (${res.status})`);
      }
      return body?.data;
    },
    [authToken]
  );

  const loadAll = useCallback(async () => {
    if (!isAuthenticated || !authToken) return;
    setError(null);
    try {
      const [cur, cmps, ents, brs, depts] = await Promise.all([
        apiCall('/organizations/current'),
        apiCall('/companies'),
        apiCall('/entities'),
        apiCall('/branches'),
        apiCall('/departments'),
      ]);
      setCurrentTenant(cur);
      setOrgName(cur.tenantName || '');
      setOrgModel(cur.operatingModel === 'CONSULTANCY' ? 'CONSULTANCY' : 'SELF_SERVICE_CORPORATE');
      setOrgCountry(cur.primaryCountry || 'AE');
      setOrgCurrency(cur.defaultCurrency || 'AED');
      setOrgTimezone(cur.timezone || 'Asia/Dubai');
      setOrgLocale(cur.defaultLocale === 'ar' ? 'ar' : 'en');
      setOrgRetention(Number(cur.retentionYears || 10));
      setOrgContactEmail(cur.contactEmail || '');
      setOrgWebsite(cur.website || '');

      const cmpList = Array.isArray(cmps) ? cmps : [];
      const entList = Array.isArray(ents) ? ents : [];
      setCompanies(cmpList);
      setEntities(entList);
      setBranches(Array.isArray(brs) ? brs : []);
      setDepartments(Array.isArray(depts) ? depts : []);
      if (cmpList.length > 0 && !entCompanyId) setEntCompanyId(cmpList[0].id);
      if (entList.length > 0 && !brEntityId) setBrEntityId(entList[0].id);
      if (entList.length > 0 && !deptEntityId) setDeptEntityId(entList[0].id);

      await refreshOrganizations();

      if (workspace.permissions.includes('user.read') || isSuperAdmin) {
        apiCall('/organizations/members')
          .then((m) => setMembers(Array.isArray(m) ? m : []))
          .catch(() => setMembers([]));
      }
      if (workspace.permissions.includes('admin.users.manage') || isSuperAdmin) {
        apiCall('/organizations/invitations')
          .then((inv) => setInvitations(Array.isArray(inv) ? inv : []))
          .catch(() => setInvitations([]));
      }
      if (isSuperAdmin) {
        apiCall('/organizations/all')
          .then((all) => setPlatformTenants(Array.isArray(all) ? all : []))
          .catch(() => setPlatformTenants([]));
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load organization workspace');
    }
  }, [isAuthenticated, authToken, apiCall, refreshOrganizations, workspace.permissions, isSuperAdmin, entCompanyId, brEntityId, deptEntityId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, workspace.tenantId]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e: any) {
      setError(e?.message || 'Operation failed');
    } finally {
      setBusy(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={isAr ? 'إدارة المؤسسة والمستأجرين' : 'Organization & Multi-Tenancy Workspace'}
          subtitle={
            isAr
              ? 'يتطلب عرض وتعديل بيانات المؤسسة الحقيقية تسجيل الدخول المعتمد.'
              : 'Viewing and managing live tenant records requires an authenticated workspace session.'
          }
        />
        <Card>
          <div className="flex items-start gap-3 text-sm text-[var(--color-text-secondary)]">
            <Lock className="w-5 h-5 text-[var(--brand-gold)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-[var(--color-text-primary)]">
                {isAr ? 'وضع المعاينة المقيدة (قراءة فقط)' : 'Restricted Preview Mode'}
              </p>
              <p className="text-xs leading-relaxed">
                {isAr
                  ? 'لا يتم حفظ أي تغييرات محلية وهمية. قم بتسجيل الدخول أو استخدام حساب تجريبي معتمد لإدارة المؤسسات والمجموعات والكيانات والفروع والأقسام.'
                  : 'To prevent fake local-only state, organization settings, corporate groups, legal entities, branches, departments, and tenant invitations are strictly backed by the server database and require verified sign-in.'}
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const canEditOrg = ['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(workspace.role);
  const canCreateEntity = isSuperAdmin || workspace.permissions.includes('entity.create');
  const canCreateCompany = isSuperAdmin || workspace.permissions.includes('company.create');
  const canManageUsers = isSuperAdmin || workspace.permissions.includes('admin.users.manage');

  const tabs: Array<{ id: OrgTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: isAr ? 'الملف والإعدادات' : 'Overview & Settings', icon: <Settings className="w-3.5 h-3.5" /> },
    { id: 'structure', label: isAr ? 'المجموعات والكيانات' : 'Groups & Legal Entities', icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'branches', label: isAr ? 'الفروع والأقسام' : 'Branches & Departments', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'organizations', label: isAr ? 'المؤسسات والتبديل' : 'Organizations & Switch', icon: <ArrowRightLeft className="w-3.5 h-3.5" /> },
    { id: 'members', label: isAr ? 'الأعضاء والدعوات' : 'Members & Invitations', icon: <Users className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAr ? 'إدارة المؤسسة والهيكل التنظيمي' : 'Organization & Multi-Tenancy Workspace'}
        subtitle={
          currentTenant
            ? `${currentTenant.tenantName} · ${currentTenant.tenantCode} · ${currentTenant.operatingModel === 'CONSULTANCY' ? (isAr ? 'مكتب استشارات ضريبية' : 'Tax Consultancy Tenant') : (isAr ? 'شركة ذاتية الخدمة' : 'Self-Service Corporate Tenant')}`
            : isAr
            ? 'تحميل بيانات المؤسسة من قاعدة البيانات...'
            : 'Loading persisted organization workspace...'
        }
        meta={
          currentTenant
            ? [
                `${currentTenant.counts?.companies ?? 0} ${isAr ? 'مجموعات' : 'groups'}`,
                `${currentTenant.counts?.entities ?? 0} ${isAr ? 'كيانات' : 'entities'}`,
                `${currentTenant.counts?.branches ?? 0} ${isAr ? 'فروع' : 'branches'}`,
                `${currentTenant.counts?.departments ?? 0} ${isAr ? 'أقسام' : 'departments'}`,
              ]
            : undefined
        }
        actions={
          <StatusBadge
            status={currentTenant?.status === 'ACTIVE' ? 'active' : 'rejected'}
            label={currentTenant?.status || 'ACTIVE'}
          />
        }
      />

      {error && (
        <div role="alert" className="px-4 py-2.5 rounded-lg bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-xs text-[var(--status-critical-fg)] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">{isAr ? 'إغلاق' : 'Dismiss'}</button>
        </div>
      )}

      {notice && (
        <div role="status" className="px-4 py-2.5 rounded-lg bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-xs text-[var(--status-success-fg)] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">{isAr ? 'إغلاق' : 'Dismiss'}</button>
        </div>
      )}

      {/* Horizontal Module Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-2">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & SETTINGS */}
      {activeTab === 'overview' && currentTenant && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              { label: isAr ? 'المجموعات' : 'Groups', value: currentTenant.counts?.companies ?? 0 },
              { label: isAr ? 'الكيانات' : 'Entities', value: currentTenant.counts?.entities ?? 0 },
              { label: isAr ? 'الفروع' : 'Branches', value: currentTenant.counts?.branches ?? 0 },
              { label: isAr ? 'الأقسام' : 'Departments', value: currentTenant.counts?.departments ?? 0 },
              { label: isAr ? 'الأعضاء' : 'Members', value: currentTenant.counts?.members ?? 0 },
              { label: isAr ? 'دعوات معلقة' : 'Pending Invites', value: currentTenant.counts?.pendingInvitations ?? 0 },
            ].map((kpi) => (
              <div key={kpi.label} className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="text-[11px] font-medium text-[var(--color-text-muted)]">{kpi.label}</div>
                <div className="font-mono text-2xl font-bold text-[var(--color-text-primary)] mt-1 tabular-nums">{kpi.value}</div>
              </div>
            ))}
          </div>

          <Card title={isAr ? 'إعدادات وملف المؤسسة (محفوظ في قاعدة البيانات)' : 'Organization Profile & Governance Settings'}>
            <form
              className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction('save-org', async () => {
                  await apiCall('/organizations/current', {
                    method: 'PATCH',
                    body: JSON.stringify({
                      tenantName: orgName,
                      operatingModel: orgModel,
                      primaryCountry: orgCountry,
                      defaultCurrency: orgCurrency,
                      timezone: orgTimezone,
                      defaultLocale: orgLocale,
                      retentionYears: orgRetention,
                      contactEmail: orgContactEmail,
                      website: orgWebsite,
                    }),
                  });
                  await loadAll();
                  setNotice(isAr ? 'تم تحديث إعدادات المؤسسة بنجاح.' : 'Organization settings saved to database.');
                });
              }}
            >
              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'اسم المؤسسة' : 'Organization Name'}</span>
                <input disabled={!canEditOrg} value={orgName} onChange={(e) => setOrgName(e.target.value)} required className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm disabled:opacity-60" />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'نموذج التشغيل' : 'Operating Model'}</span>
                <select disabled={!canEditOrg} value={orgModel} onChange={(e) => setOrgModel(e.target.value as any)} className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm disabled:opacity-60">
                  <option value="SELF_SERVICE_CORPORATE">{isAr ? 'شركة ذاتية الخدمة (Corporate SaaS)' : 'Self-Service Corporate SaaS'}</option>
                  <option value="CONSULTANCY">{isAr ? 'مكتب استشارات ضريبية (Consultancy)' : 'Tax Consultancy Practice'}</option>
                </select>
              </label>

              <div className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'الدولة الأساسية' : 'Primary Jurisdiction'}</span>
                <CountrySelect
                  disabled={!canEditOrg}
                  value={orgCountry}
                  onChange={setOrgCountry}
                  currentLang={currentLang}
                  labelFormat="code-name"
                  compact
                  ariaLabel={isAr ? 'الدولة الأساسية' : 'Primary Jurisdiction'}
                />
              </div>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'العملة الافتراضية' : 'Default Reporting Currency'}</span>
                <select disabled={!canEditOrg} value={orgCurrency} onChange={(e) => setOrgCurrency(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-mono disabled:opacity-60">
                  {['AED', 'SAR', 'QAR', 'BHD', 'OMR', 'KWD', 'USD'].map((cur) => <option key={cur} value={cur}>{cur}</option>)}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'المنطقة الزمنية' : 'Timezone'}</span>
                <input disabled={!canEditOrg} value={orgTimezone} onChange={(e) => setOrgTimezone(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-mono disabled:opacity-60" />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'مدة حفظ السجلات (سنوات)' : 'Statutory Retention (Years)'}</span>
                <input disabled={!canEditOrg} type="number" min={5} max={25} value={orgRetention} onChange={(e) => setOrgRetention(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-mono disabled:opacity-60" />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'البريد الرسمي للتواصل' : 'Primary Contact Email'}</span>
                <input disabled={!canEditOrg} type="email" value={orgContactEmail} onChange={(e) => setOrgContactEmail(e.target.value)} placeholder="finance@company.com" className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm disabled:opacity-60" />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--color-text-primary)]">{isAr ? 'الموقع الإلكتروني' : 'Website'}</span>
                <input disabled={!canEditOrg} type="url" value={orgWebsite} onChange={(e) => setOrgWebsite(e.target.value)} placeholder="https://company.com" className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm disabled:opacity-60" />
              </label>

              <div className="md:col-span-2 flex items-center justify-between pt-2 border-t border-[var(--color-border)]">
                <div className="text-[11px] text-[var(--color-text-muted)] font-mono">
                  Configured Residency Preference: {currentTenant.dataResidencyRegion} (infra unverified) · Tier: {currentTenant.subscriptionTier}
                </div>
                {canEditOrg ? (
                  <Button type="submit" variant="primary" size="sm" disabled={busy === 'save-org'}>
                    {busy === 'save-org' ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الإعدادات' : 'Save Settings'}
                  </Button>
                ) : (
                  <span className="text-[11px] text-[var(--color-text-muted)]">{isAr ? 'يتطلب صلاحية مدير المؤسسة' : 'Admin role required to edit settings'}</span>
                )}
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* TAB 2: CORPORATE GROUPS & LEGAL ENTITIES */}
      {activeTab === 'structure' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card title={isAr ? 'المجموعات القابضة والشركات' : 'Corporate Groups & Companies'}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-start text-[var(--color-text-muted)]">
                      <th className="py-2 text-start font-semibold">{isAr ? 'الرمز' : 'Code'}</th>
                      <th className="py-2 text-start font-semibold">{isAr ? 'الاسم' : 'Name'}</th>
                      <th className="py-2 text-start font-semibold">{isAr ? 'المجموعة الأم' : 'Parent'}</th>
                      <th className="py-2 text-end font-semibold">{isAr ? 'الكيانات' : 'Entities'}</th>
                      <th className="py-2 text-end font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]/60">
                    {companies.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد مجموعات مسجلة.' : 'No corporate groups yet.'}</td></tr>
                    ) : companies.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 font-mono font-semibold text-[var(--color-text-primary)]">{c.company_code}</td>
                        <td className="py-2.5">{c.name_en}</td>
                        <td className="py-2.5 text-[var(--color-text-muted)]">{c.parent_company_name || '—'}</td>
                        <td className="py-2.5 text-end font-mono tabular-nums">{c.entity_count ?? 0}</td>
                        <td className="py-2.5 text-end"><StatusBadge status={c.status === 'ACTIVE' ? 'active' : 'inactive'} label={c.status || 'ACTIVE'} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canCreateCompany && (
                <form
                  className="mt-4 pt-4 border-t border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction('add-cmp', async () => {
                      await apiCall('/companies', {
                        method: 'POST',
                        body: JSON.stringify({ companyCode: cmpCode, nameEn: cmpNameEn, nameAr: cmpNameAr || undefined, baseCurrency: cmpCurrency }),
                      });
                      if (cmpParentId) {
                        const createdList = await apiCall('/companies');
                        const newlyCreated = (createdList || []).find((x: any) => x.company_code === cmpCode.trim().toUpperCase());
                        if (newlyCreated) {
                          await apiCall(`/companies/${newlyCreated.id}`, { method: 'PATCH', body: JSON.stringify({ parentCompanyId: cmpParentId }) });
                        }
                      }
                      setCmpCode(''); setCmpNameEn(''); setCmpNameAr(''); setCmpParentId('');
                      await loadAll();
                      setNotice(isAr ? 'تم إنشاء المجموعة القابضة.' : 'Corporate group created and persisted.');
                    });
                  }}
                >
                  <input required value={cmpCode} onChange={(e) => setCmpCode(e.target.value)} placeholder="Code (e.g. GCC-SUB)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
                  <input required value={cmpNameEn} onChange={(e) => setCmpNameEn(e.target.value)} placeholder="Company name (EN)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                  <select value={cmpCurrency} onChange={(e) => setCmpCurrency(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono">
                    {['AED', 'SAR', 'QAR', 'BHD', 'OMR', 'KWD', 'USD'].map((cur) => <option key={cur} value={cur}>{cur}</option>)}
                  </select>
                  <select value={cmpParentId} onChange={(e) => setCmpParentId(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <option value="">{isAr ? 'بدون شركة أم (جذر)' : 'No parent (Root group)'}</option>
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                  </select>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} disabled={busy === 'add-cmp'}>
                      {isAr ? 'إضافة مجموعة' : 'Add Corporate Group'}
                    </Button>
                  </div>
                </form>
              )}
            </Card>

            <Card title={isAr ? 'الكيانات القانونية والتسلسل الهرمي' : 'Legal Entities & Parent-Subsidiary Hierarchy'}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                      <th className="py-2 text-start font-semibold">{isAr ? 'الكيان' : 'Entity'}</th>
                      <th className="py-2 text-start font-semibold">{isAr ? 'الدولة' : 'Jurisdiction'}</th>
                      <th className="py-2 text-start font-semibold">{isAr ? 'النوع' : 'Type'}</th>
                      <th className="py-2 text-start font-semibold">{isAr ? 'السجل التجاري' : 'CR #'}</th>
                      <th className="py-2 text-end font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]/60">
                    {entities.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد كيانات قانونية.' : 'No legal entities visible in your scope.'}</td></tr>
                    ) : entities.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 font-medium">
                          {e.legal_name_en}
                          {e.parent_entity_id && <span className="ms-1 text-[10px] text-[var(--color-text-muted)]">↳ subsidiary</span>}
                        </td>
                        <td className="py-2.5 font-mono">{e.country_code} · {e.base_currency}</td>
                        <td className="py-2.5 font-mono text-[11px]">{e.entity_type || 'SUBSIDIARY'}</td>
                        <td className="py-2.5 font-mono text-[11px]">{e.cr_number}</td>
                        <td className="py-2.5 text-end"><StatusBadge status={e.status === 'ACTIVE' ? 'active' : 'inactive'} label={e.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canCreateEntity && (
                <form
                  className="mt-4 pt-4 border-t border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction('add-ent', async () => {
                      const created = await apiCall('/entities', {
                        method: 'POST',
                        body: JSON.stringify({
                          companyId: entCompanyId || undefined,
                          countryCode: entCountry,
                          legalNameEn: entName,
                          crNumber: entCr,
                          taxNumber: entTaxNo || undefined,
                        }),
                      });
                      if (created?.id && (entParentId || entType !== 'SUBSIDIARY')) {
                        await apiCall(`/entities/${created.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            entityType: entType,
                            parentEntityId: entParentId || null,
                          }),
                        });
                      }
                      setEntName(''); setEntCr(''); setEntTaxNo(''); setEntParentId('');
                      await loadAll();
                      setNotice(isAr ? 'تم إنشاء الكيان القانوني مع دليل الحسابات.' : 'Legal entity created with default GCC CoA and periods.');
                    });
                  }}
                >
                  <input required value={entName} onChange={(e) => setEntName(e.target.value)} placeholder="Legal entity name (EN)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                  <input required value={entCr} onChange={(e) => setEntCr(e.target.value)} placeholder="CR / License number" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
                  <CountrySelect
                    value={entCountry}
                    onChange={setEntCountry}
                    currentLang={currentLang}
                    labelFormat="code-name-currency"
                    compact
                    ariaLabel={isAr ? 'دولة الكيان القانوني' : 'Legal entity country'}
                  />
                  <select value={entType} onChange={(e) => setEntType(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono">
                    {ENTITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={entCompanyId} onChange={(e) => setEntCompanyId(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                  </select>
                  <select value={entParentId} onChange={(e) => setEntParentId(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <option value="">{isAr ? 'كيان مستقل (بدون أم)' : 'Top-level entity (no parent)'}</option>
                    {entities.map((ent) => <option key={ent.id} value={ent.id}>{ent.legal_name_en}</option>)}
                  </select>
                  <input value={entTaxNo} onChange={(e) => setEntTaxNo(e.target.value)} placeholder="TRN / VAT number (optional)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono sm:col-span-2" />
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} disabled={busy === 'add-ent'}>
                      {isAr ? 'إنشاء كيان قانوني' : 'Add Legal Entity'}
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: BRANCHES & DEPARTMENTS */}
      {activeTab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title={isAr ? 'الفروع التشغيلية' : 'Operating Branches'}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                    <th className="py-2 text-start font-semibold">{isAr ? 'الرمز' : 'Code'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'الفرع' : 'Branch'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'الكيان' : 'Entity'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'المدينة' : 'City'}</th>
                    <th className="py-2 text-end font-semibold">{isAr ? 'إجراء' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/60">
                  {branches.length === 0 ? (
                    <tr><td colSpan={5} className="py-6 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد فروع بعد.' : 'No branches configured yet.'}</td></tr>
                  ) : branches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 font-mono font-semibold text-[var(--color-text-primary)]">{b.branch_code}</td>
                      <td className="py-2.5">{b.name_en}</td>
                      <td className="py-2.5 text-[var(--color-text-muted)]">{b.legal_entity_name}</td>
                      <td className="py-2.5">{b.city || b.country_code}</td>
                      <td className="py-2.5 text-end flex items-center justify-end gap-2">
                        <StatusBadge status={b.status === 'ACTIVE' ? 'active' : 'inactive'} label={b.status} />
                        {canCreateEntity && b.status === 'ACTIVE' && (
                          <button
                            type="button"
                            title="Deactivate branch"
                            className="text-[var(--status-critical-fg)] hover:opacity-75 cursor-pointer"
                            onClick={() => void runAction(`del-br-${b.id}`, async () => {
                              await apiCall(`/branches/${b.id}`, { method: 'DELETE' });
                              await loadAll();
                              setNotice(isAr ? 'تم إيقاف الفرع.' : `Branch ${b.branch_code} deactivated.`);
                            })}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {canCreateEntity && entities.length > 0 && (
              <form
                className="mt-4 pt-4 border-t border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction('add-br', async () => {
                    await apiCall('/branches', {
                      method: 'POST',
                      body: JSON.stringify({ legalEntityId: brEntityId, branchCode: brCode, nameEn: brNameEn, city: brCity || undefined, licenseNumber: brLicense || undefined }),
                    });
                    setBrCode(''); setBrNameEn(''); setBrCity(''); setBrLicense('');
                    await loadAll();
                    setNotice(isAr ? 'تم إضافة الفرع.' : 'Branch created and persisted.');
                  });
                }}
              >
                <select required value={brEntityId} onChange={(e) => setBrEntityId(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] sm:col-span-2">
                  {entities.map((ent) => <option key={ent.id} value={ent.id}>{ent.legal_name_en} ({ent.country_code})</option>)}
                </select>
                <input required value={brCode} onChange={(e) => setBrCode(e.target.value)} placeholder="Branch code (e.g. AE-SHJ-01)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
                <input required value={brNameEn} onChange={(e) => setBrNameEn(e.target.value)} placeholder="Branch name (EN)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                <input value={brCity} onChange={(e) => setBrCity(e.target.value)} placeholder="City (e.g. Sharjah)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                <input value={brLicense} onChange={(e) => setBrLicense(e.target.value)} placeholder="Trade license #" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} disabled={busy === 'add-br'}>
                    {isAr ? 'إضافة فرع' : 'Add Branch'}
                  </Button>
                </div>
              </form>
            )}
          </Card>

          <Card title={isAr ? 'الأقسام ومراكز التكلفة' : 'Departments & Cost Centers'}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                    <th className="py-2 text-start font-semibold">{isAr ? 'الرمز' : 'Code'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'القسم' : 'Department'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'الفرع' : 'Branch'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'مركز التكلفة' : 'Cost Center'}</th>
                    <th className="py-2 text-end font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/60">
                  {departments.length === 0 ? (
                    <tr><td colSpan={5} className="py-6 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد أقسام مسجلة.' : 'No departments configured yet.'}</td></tr>
                  ) : departments.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 font-mono font-semibold text-[var(--color-text-primary)]">{d.department_code}</td>
                      <td className="py-2.5">{d.name_en}</td>
                      <td className="py-2.5 text-[var(--color-text-muted)]">{d.branch_name || '—'}</td>
                      <td className="py-2.5 font-mono text-[11px]">{d.cost_center || '—'}</td>
                      <td className="py-2.5 text-end flex items-center justify-end gap-2">
                        <StatusBadge status={d.status === 'ACTIVE' ? 'active' : 'inactive'} label={d.status} />
                        {canCreateEntity && d.status === 'ACTIVE' && (
                          <button
                            type="button"
                            title="Deactivate department"
                            className="text-[var(--status-critical-fg)] hover:opacity-75 cursor-pointer"
                            onClick={() => void runAction(`del-dept-${d.id}`, async () => {
                              await apiCall(`/departments/${d.id}`, { method: 'DELETE' });
                              await loadAll();
                              setNotice(isAr ? 'تم إيقاف القسم.' : `Department ${d.department_code} deactivated.`);
                            })}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {canCreateEntity && (
              <form
                className="mt-4 pt-4 border-t border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction('add-dept', async () => {
                    await apiCall('/departments', {
                      method: 'POST',
                      body: JSON.stringify({
                        legalEntityId: deptEntityId || undefined,
                        branchId: deptBranchId || undefined,
                        departmentCode: deptCode,
                        nameEn: deptNameEn,
                        costCenter: deptCostCenter || undefined,
                      }),
                    });
                    setDeptCode(''); setDeptNameEn(''); setDeptCostCenter(''); setDeptBranchId('');
                    await loadAll();
                    setNotice(isAr ? 'تم إنشاء القسم بنجاح.' : 'Department created and persisted.');
                  });
                }}
              >
                <input required value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="Code (e.g. FIN-AUDIT)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
                <input required value={deptNameEn} onChange={(e) => setDeptNameEn(e.target.value)} placeholder="Department name (EN)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                <select value={deptEntityId} onChange={(e) => setDeptEntityId(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <option value="">{isAr ? 'بدون كيان محدد' : 'Organization-wide'}</option>
                  {entities.map((ent) => <option key={ent.id} value={ent.id}>{ent.legal_name_en}</option>)}
                </select>
                <select value={deptBranchId} onChange={(e) => setDeptBranchId(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <option value="">{isAr ? 'بدون فرع محدد' : 'No specific branch'}</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name_en}</option>)}
                </select>
                <input value={deptCostCenter} onChange={(e) => setDeptCostCenter(e.target.value)} placeholder="Cost center (e.g. CC-AUD-01)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono sm:col-span-2" />
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} disabled={busy === 'add-dept'}>
                    {isAr ? 'إضافة قسم' : 'Add Department'}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: ORGANIZATIONS & SWITCHING */}
      {activeTab === 'organizations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card title={isAr ? 'مؤسساتي المعتمدة (تبديل الجلسة الفعلية)' : 'My Organizations (Server-Verified Switch)'}>
              <div className="space-y-2.5">
                {organizations.map((org) => (
                  <div
                    key={org.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      org.isCurrent
                        ? 'border-[var(--brand-gold)] bg-[var(--brand-gold-soft)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[var(--color-text-primary)] truncate">{org.tenantName}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)] font-mono mt-0.5">
                        {org.tenantCode} · {org.operatingModel} · {org.roleCode} · {org.primaryCountry}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={org.status === 'ACTIVE' ? 'active' : 'rejected'} label={org.status} />
                      {org.isCurrent ? (
                        <span className="text-[11px] font-semibold text-[var(--brand-gold-dark)]">{isAr ? 'نشطة' : 'Active'}</span>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy === `sw-${org.id}`}
                          onClick={() => void runAction(`sw-${org.id}`, async () => {
                            const res = await switchOrganization(org.id);
                            if (!res.ok) throw new Error(res.error);
                            setNotice(isAr ? `تم التبديل إلى ${org.tenantName}.` : `Switched active RS256 session to ${org.tenantName}.`);
                          })}
                        >
                          {isAr ? 'تبديل' : 'Switch'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title={isAr ? 'إنشاء مساحة مؤسسة جديدة' : 'Create New Organization Workspace'}>
              <form
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction('create-org', async () => {
                    const created = await apiCall('/organizations', {
                      method: 'POST',
                      body: JSON.stringify({
                        tenantCode: newOrgCode,
                        tenantName: newOrgName,
                        operatingModel: newOrgModel,
                        primaryCountry: newOrgCountry,
                      }),
                    });
                    setNewOrgCode(''); setNewOrgName('');
                    await refreshOrganizations();
                    setNotice(isAr ? `تم إنشاء المؤسسة ${created.tenantName}.` : `Created isolated workspace "${created.tenantName}" (${created.tenantCode}).`);
                  });
                }}
              >
                <input required value={newOrgCode} onChange={(e) => setNewOrgCode(e.target.value)} placeholder="Org code (e.g. GULF-TAX-ADV)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
                <input required value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} placeholder="Organization name" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                <select value={newOrgModel} onChange={(e) => setNewOrgModel(e.target.value as any)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <option value="CONSULTANCY">{isAr ? 'مكتب استشارات ضريبية' : 'Tax Consultancy'}</option>
                  <option value="SELF_SERVICE_CORPORATE">{isAr ? 'شركة ذاتية الخدمة' : 'Self-Service Corporate'}</option>
                </select>
                <CountrySelect
                  value={newOrgCountry}
                  onChange={setNewOrgCountry}
                  currentLang={currentLang}
                  labelFormat="code-name-currency"
                  compact
                  ariaLabel={isAr ? 'الدولة الأساسية للمؤسسة الجديدة' : 'New organization country'}
                />
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} disabled={busy === 'create-org'}>
                    {isAr ? 'إنشاء المؤسسة' : 'Create Organization'}
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          {isSuperAdmin && (
            <Card title={isAr ? 'إدارة المستأجرين على مستوى المنصة (Super Admin)' : 'Platform Tenant Governance (Metadata Only)'}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                      <th className="py-2 text-start font-semibold">Tenant</th>
                      <th className="py-2 text-start font-semibold">Model</th>
                      <th className="py-2 text-start font-semibold">Residency</th>
                      <th className="py-2 text-end font-semibold">Entities</th>
                      <th className="py-2 text-end font-semibold">Members</th>
                      <th className="py-2 text-end font-semibold">Status</th>
                      <th className="py-2 text-end font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]/60">
                    {platformTenants.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5">
                          <div className="font-semibold text-[var(--color-text-primary)]">{t.tenant_name}</div>
                          <div className="font-mono text-[10px] text-[var(--color-text-muted)]">{t.tenant_code}</div>
                        </td>
                        <td className="py-2.5 font-mono text-[11px]">{t.operating_model}</td>
                        <td className="py-2.5 font-mono text-[11px]">{t.data_residency_region}</td>
                        <td className="py-2.5 text-end font-mono">{t.entity_count}</td>
                        <td className="py-2.5 text-end font-mono">{t.member_count}</td>
                        <td className="py-2.5 text-end"><StatusBadge status={t.status === 'ACTIVE' ? 'active' : 'rejected'} label={t.status} /></td>
                        <td className="py-2.5 text-end">
                          {t.id === workspace.tenantId ? (
                            <span className="text-[10px] text-[var(--color-text-muted)]">Current</span>
                          ) : t.status === 'ACTIVE' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setSuspendTargetId(t.id)}
                            >
                              Suspend
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={busy === `react-${t.id}`}
                              onClick={() => void runAction(`react-${t.id}`, async () => {
                                await apiCall(`/organizations/${t.id}/reactivate`, { method: 'POST' });
                                await loadAll();
                                setNotice(`Reactivated ${t.tenant_name}.`);
                              })}
                            >
                              Reactivate
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {suspendTargetId && (
                <div className="mt-3 p-3 rounded-lg border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] flex flex-wrap items-center gap-2 text-xs">
                  <ShieldAlert className="w-4 h-4 text-[var(--status-critical-fg)]" />
                  <input value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="Mandatory suspension reason" className="flex-1 min-w-[200px] h-8 px-2.5 rounded border border-[var(--status-critical-border)] bg-[var(--color-surface)]" />
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy === 'suspend'}
                    onClick={() => void runAction('suspend', async () => {
                      await apiCall(`/organizations/${suspendTargetId}/suspend`, { method: 'POST', body: JSON.stringify({ reason: suspendReason }) });
                      setSuspendTargetId(null);
                      await loadAll();
                      setNotice('Organization suspended and all active sessions revoked.');
                    })}
                  >
                    Confirm Suspend
                  </Button>
                  <button type="button" onClick={() => setSuspendTargetId(null)} className="underline text-[var(--status-critical-fg)] cursor-pointer">Cancel</button>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 5: MEMBERS & INVITATIONS */}
      {activeTab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title={isAr ? 'أعضاء المؤسسة' : 'Active Organization Members'}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                    <th className="py-2 text-start font-semibold">{isAr ? 'المستخدم' : 'User'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'الدور' : 'Role'}</th>
                    <th className="py-2 text-center font-semibold">MFA</th>
                    <th className="py-2 text-end font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]/60">
                  {members.length === 0 ? (
                    <tr><td colSpan={4} className="py-6 text-center text-[var(--color-text-muted)]">{isAr ? 'لا توجد صلاحية عرض الأعضاء أو قائمة فارغة.' : 'No member records visible in your permission scope.'}</td></tr>
                  ) : members.map((m) => (
                    <tr key={m.membershipId}>
                      <td className="py-2.5">
                        <div className="font-medium text-[var(--color-text-primary)]">{m.fullName}</div>
                        <div className="font-mono text-[10px] text-[var(--color-text-muted)]">{m.email}</div>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">{m.roleCode}</td>
                      <td className="py-2.5 text-center">{m.mfaEnabled ? '✓' : '—'}</td>
                      <td className="py-2.5 text-end"><StatusBadge status={m.isActive ? 'active' : 'rejected'} label={m.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title={isAr ? 'الدعوات والانضمام متعدد المؤسسات' : 'Organization Invitations'}>
            {lastInviteToken && (
              <div className="mb-3 p-3 rounded-lg bg-[var(--brand-gold-soft)] border border-[var(--status-warning-border)] text-xs space-y-1">
                <div className="font-semibold text-[var(--brand-gold-dark)] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{isAr ? 'رمز الدعوة (يظهر مرة واحدة فقط):' : 'One-Time Invite Token (shown once only):'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[11px] bg-[var(--color-surface)] px-2 py-1 rounded border border-[var(--status-warning-border)] break-all flex-1">{lastInviteToken}</code>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(lastInviteToken).catch(() => {})}
                    className="p-1.5 rounded border border-[var(--status-warning-border)] bg-[var(--color-surface)] cursor-pointer"
                    title="Copy token"
                  >
                    <Copy className="w-3.5 h-3.5 text-[var(--brand-gold-dark)]" />
                  </button>
                </div>
              </div>
            )}

            {canManageUsers && (
              <form
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs mb-4 pb-4 border-b border-[var(--color-border)]"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction('send-inv', async () => {
                    const created = await apiCall('/organizations/invitations', {
                      method: 'POST',
                      body: JSON.stringify({ email: invEmail, fullName: invName || undefined, roleCode: invRole, jurisdictionCode: invJur, scopeType: invJur === 'ALL' ? 'ALL_TENANT' : 'ALL_JURISDICTION' }),
                    });
                    setLastInviteToken(created.inviteToken);
                    setInvEmail(''); setInvName('');
                    await loadAll();
                    setNotice(isAr ? 'تم إنشاء الدعوة.' : `Invitation created for ${created.email}.`);
                  });
                }}
              >
                <input required type="email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="user@company.com" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                <input value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Full name (optional)" className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]" />
                <select value={invRole} onChange={(e) => setInvRole(e.target.value)} className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono">
                  {INVITE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <CountrySelect
                  value={invJur}
                  onChange={setInvJur}
                  includeAll
                  allLabelEn="All GCC"
                  allLabelAr="جميع دول الخليج"
                  labelFormat="code-name"
                  currentLang={currentLang}
                  compact
                  ariaLabel={isAr ? 'نطاق الدولة للدعوة' : 'Invitation jurisdiction'}
                />
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} disabled={busy === 'send-inv'}>
                    {isAr ? 'إرسال دعوة' : 'Create Invitation'}
                  </Button>
                </div>
              </form>
            )}

            <div className="space-y-2 mb-4">
              {invitations.length === 0 ? (
                <div className="text-xs text-[var(--color-text-muted)] py-2">{isAr ? 'لا توجد دعوات.' : 'No invitations recorded.'}</div>
              ) : invitations.map((inv) => (
                <div key={inv.id} className="p-2.5 rounded-lg border border-[var(--color-border)] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono font-medium truncate">{inv.email}</div>
                    <div className="text-[10px] text-[var(--color-text-muted)]">{inv.role_code} · {inv.jurisdiction_code}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={inv.status === 'ACCEPTED' ? 'active' : inv.status === 'PENDING' ? 'pending' : 'inactive'} label={inv.status} />
                    {canManageUsers && inv.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => void runAction(`rev-${inv.id}`, async () => {
                          await apiCall(`/organizations/invitations/${inv.id}`, { method: 'DELETE' });
                          await loadAll();
                          setNotice('Invitation revoked.');
                        })}
                        className="text-[var(--status-critical-fg)] hover:opacity-75 cursor-pointer"
                        title="Revoke invitation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form
              className="pt-3 border-t border-[var(--color-border)] flex flex-wrap gap-2 text-xs"
              onSubmit={(e) => {
                e.preventDefault();
                void runAction('accept-inv', async () => {
                  await apiCall('/organizations/invitations/accept', { method: 'POST', body: JSON.stringify({ inviteToken: acceptToken }) });
                  setAcceptToken('');
                  await refreshOrganizations();
                  setNotice(isAr ? 'تم قبول الدعوة وإضافة المؤسسة لقائمتك.' : 'Invitation accepted! The organization is now available in your switcher.');
                });
              }}
            >
              <input required value={acceptToken} onChange={(e) => setAcceptToken(e.target.value)} placeholder="Paste invite token to join another org" className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono" />
              <Button type="submit" variant="secondary" size="sm" disabled={busy === 'accept-inv'}>
                {isAr ? 'قبول دعوة' : 'Accept Invite'}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
