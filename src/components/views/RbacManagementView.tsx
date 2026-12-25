import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Shield,
  ShieldCheck,
  Globe,
  Users,
  Lock,
  ChevronDown,
  ChevronRight,
  Sliders,
  Plus,
  RotateCcw,
  Save,
  X,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Layers,
  Trash2,
  Eye,
  FileWarning,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CountryFlagIcon, CountrySelect } from '../country';

interface RbacManagementViewProps {
  currentLang: 'en' | 'ar';
}

interface OverviewPlatformRole {
  id: string;
  roleCode: string;
  nameEn: string;
  nameAr: string;
  scopeLevel: string;
  description: string;
  allowsClientDataByDefault: boolean;
  permissionCount: number;
  assignedUserCount: number;
  tenantCount: number;
  activeCountryCount: number;
  canManage: boolean;
}

interface OverviewCountry {
  code: string;
  nameEn: string;
  nameAr: string;
  currency: string;
  taxAuthority: string;
  vatEnabled: boolean;
  citEnabled: boolean;
  zakatEnabled: boolean;
  exciseEnabled: boolean;
  tpEnabled: boolean;
  notes: string;
  enabledModuleCount: number;
  roleCount: number;
  canManage: boolean;
}

interface OverviewRoleCard {
  id: string;
  countryCode: string;
  roleCode: string;
  nameEn: string;
  nameAr: string;
  category: 'FIRM' | 'CLIENT';
  scopeLevel: string;
  description: string;
  isSystem: boolean;
  permissionCount: number;
  enabledModuleCount: number;
  assignedUserCount: number;
  canManage: boolean;
}

interface OverviewData {
  tenantId: string;
  isPlatformSuperAdmin: boolean;
  firmAdminCountries: string[];
  totalModules: number;
  tenants: Array<{ id: string; name: string; slug: string; subscription_tier: string; primary_jurisdiction: string; status: string }>;
  platformRole: OverviewPlatformRole | null;
  countries: OverviewCountry[];
  countryRoles: Record<string, OverviewRoleCard[]>;
}

interface PermEditorData {
  role: {
    id: string;
    roleCode: string;
    nameEn: string;
    nameAr: string;
    roleType: 'PLATFORM' | 'COUNTRY';
    countryCode: string;
    category?: string;
    scopeLevel: string;
    description: string;
    isSystem: boolean;
  };
  tenantId: string;
  canEdit: boolean;
  groups: Array<{
    groupName: string;
    groupLabelAr: string;
    modules: Array<{
      moduleId: string;
      nameEn: string;
      nameAr: string;
      description: string;
      isPlatformOnly: boolean;
      countryEnabled: boolean;
      tenantSubscribed: boolean;
      permissions: Array<{
        code: string;
        action: string;
        granted: boolean;
        sourceType: 'INHERITED' | 'EXPLICIT';
      }>;
    }>;
  }>;
}

const ACTION_ORDER = ['read', 'create', 'update', 'delete', 'prepare', 'review', 'approve', 'submit', 'export'];
const ACTION_SHORT_EN: Record<string, string> = {
  read: 'Read',
  create: 'Create',
  update: 'Update',
  delete: 'Delete',
  prepare: 'Prepare',
  review: 'Review',
  approve: 'Approve',
  submit: 'Submit',
  export: 'Export',
};
const ACTION_SHORT_AR: Record<string, string> = {
  read: 'عرض',
  create: 'إنشاء',
  update: 'تعديل',
  delete: 'حذف',
  prepare: 'إعداد',
  review: 'مراجعة',
  approve: 'اعتماد',
  submit: 'تقديم',
  export: 'تصدير',
};

type TabId = 'catalogue' | 'assignments' | 'modules' | 'audit';

export const RbacManagementView: React.FC<RbacManagementViewProps> = ({ currentLang }) => {
  const isArabic = currentLang === 'ar';
  const { apiFetch, workspace, refreshEffectiveAccess } = useWorkspace();

  const [activeTab, setActiveTab] = useState<TabId>('catalogue');
  const [selectedTenantId, setSelectedTenantId] = useState<string>(workspace.tenantId);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; msg: string } | null>(null);

  const [expandedCountries, setExpandedCountries] = useState<Record<string, boolean>>({
    AE: true,
    SA: true,
    QA: false,
    BH: false,
    OM: false,
    KW: false,
  });
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'FIRM' | 'CLIENT'>('ALL');

  // Permission Editor Drawer
  const [editorData, setEditorData] = useState<PermEditorData | null>(null);
  const [editorLoading, setEditorLoading] = useState<boolean>(false);
  const [editorSaving, setEditorSaving] = useState<boolean>(false);
  const [editorDraft, setEditorDraft] = useState<Record<string, boolean>>({});
  const [editorExpandedGroups, setEditorExpandedGroups] = useState<Record<string, boolean>>({});

  // Assigned Users Modal
  const [usersModalRole, setUsersModalRole] = useState<{ id: string; name: string; country: string } | null>(null);
  const [roleUsers, setRoleUsers] = useState<any[]>([]);
  const [roleUsersLoading, setRoleUsersLoading] = useState<boolean>(false);

  // Create Custom Role Modal
  const [customRoleCountry, setCustomRoleCountry] = useState<string | null>(null);
  const [customRoleForm, setCustomRoleForm] = useState({
    roleCode: '',
    nameEn: '',
    nameAr: '',
    category: 'FIRM' as 'FIRM' | 'CLIENT',
    scopeLevel: 'CLIENT' as 'COUNTRY' | 'CLIENT' | 'ENGAGEMENT',
    description: '',
  });

  // Assignments Tab
  const [assignments, setAssignments] = useState<any[]>([]);
  const [assignUsers, setAssignUsers] = useState<any[]>([]);
  const [assignClients, setAssignClients] = useState<any[]>([]);
  const [assignEngagements, setAssignEngagements] = useState<any[]>([]);
  const [assignForm, setAssignForm] = useState({
    userId: '',
    countryCode: 'AE',
    roleId: '',
    scopeType: 'CLIENT',
    clientIds: [] as string[],
    engagementId: '',
    expiresAt: '',
  });
  const [assignSaving, setAssignSaving] = useState<boolean>(false);

  // Modules & Subscriptions Tab
  const [modulesData, setModulesData] = useState<any>(null);

  // Overrides & Audit Tab
  const [overridesData, setOverridesData] = useState<{ overrides: any[]; auditEvents: any[] }>({
    overrides: [],
    auditEvents: [],
  });
  const [overrideForm, setOverrideForm] = useState({
    userId: '',
    overrideType: 'CLIENT_DATA_ACCESS' as 'CLIENT_DATA_ACCESS' | 'SOD_SELF_APPROVAL',
    targetType: 'ALL',
    targetId: '',
    reason: '',
    hours: '2',
  });

  const notify = (kind: 'success' | 'error', msg: string) => {
    setToast({ kind, msg });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (workspace.tenantId && !selectedTenantId) {
      setSelectedTenantId(workspace.tenantId);
    }
  }, [workspace.tenantId, selectedTenantId]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
      const res = await apiFetch(`/api/v1/e2e/rbac/overview${qs}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.error?.message || (isArabic ? 'تعذر تحميل إدارة الصلاحيات.' : 'Unable to load Role & Access Management.'));
        setOverview(null);
      } else {
        setOverview(body.data);
      }
    } catch {
      setError(isArabic ? 'خطأ في الاتصال بالخادم.' : 'Network error loading RBAC catalogue.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedTenantId, isArabic]);

  const loadAssignmentsTab = useCallback(async () => {
    const qs = selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
    const ccQs = assignForm.countryCode ? `&countryCode=${encodeURIComponent(assignForm.countryCode)}` : '';
    const [aRes, uRes, cRes] = await Promise.all([
      apiFetch(`/api/v1/e2e/rbac/assignments${qs}`),
      apiFetch(`/api/v1/e2e/rbac/users${qs}`),
      apiFetch(`/api/v1/e2e/rbac/clients${qs || '?x=1'}${ccQs}`),
    ]);
    const [aBody, uBody, cBody] = await Promise.all([aRes.json().catch(() => null), uRes.json().catch(() => null), cRes.json().catch(() => null)]);
    if (aBody?.success) setAssignments(aBody.data || []);
    if (uBody?.success) setAssignUsers(uBody.data || []);
    if (cBody?.success) {
      setAssignClients(cBody.data?.clients || []);
      setAssignEngagements(cBody.data?.engagements || []);
    }
  }, [apiFetch, selectedTenantId, assignForm.countryCode]);

  const loadModulesTab = useCallback(async () => {
    const qs = selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
    const res = await apiFetch(`/api/v1/e2e/rbac/modules${qs}`);
    const body = await res.json().catch(() => null);
    if (body?.success) setModulesData(body.data);
  }, [apiFetch, selectedTenantId]);

  const loadAuditTab = useCallback(async () => {
    const qs = selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
    const [oRes, uRes] = await Promise.all([
      apiFetch(`/api/v1/e2e/rbac/overrides${qs}`),
      apiFetch(`/api/v1/e2e/rbac/users${qs}`),
    ]);
    const [oBody, uBody] = await Promise.all([oRes.json().catch(() => null), uRes.json().catch(() => null)]);
    if (oBody?.success) setOverridesData(oBody.data);
    if (uBody?.success) setAssignUsers(uBody.data || []);
  }, [apiFetch, selectedTenantId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'assignments') void loadAssignmentsTab();
    if (activeTab === 'modules') void loadModulesTab();
    if (activeTab === 'audit') void loadAuditTab();
  }, [activeTab, loadAssignmentsTab, loadModulesTab, loadAuditTab]);

  const openPermissionEditor = async (roleId: string) => {
    setEditorLoading(true);
    setEditorData(null);
    setEditorDraft({});
    try {
      const qs = selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
      const res = await apiFetch(`/api/v1/e2e/rbac/roles/${encodeURIComponent(roleId)}/permissions${qs}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        notify('error', body?.error?.message || 'Unable to load role permissions.');
        return;
      }
      const data = body.data as PermEditorData;
      setEditorData(data);
      const exp: Record<string, boolean> = {};
      data.groups.forEach((g, idx) => {
        exp[g.groupName] = idx < 3;
      });
      setEditorExpandedGroups(exp);
    } finally {
      setEditorLoading(false);
    }
  };

  const pendingChangesCount = useMemo(() => Object.keys(editorDraft).length, [editorDraft]);

  const togglePermissionCell = (code: string, currentVal: boolean, nextVal: boolean) => {
    setEditorDraft((prev) => {
      const copy = { ...prev };
      if (nextVal === currentVal) {
        delete copy[code];
      } else {
        copy[code] = nextVal;
      }
      return copy;
    });
  };

  const savePermissions = async () => {
    if (!editorData || pendingChangesCount === 0) return;
    setEditorSaving(true);
    try {
      const updates = Object.entries(editorDraft).map(([permissionCode, granted]) => ({
        permissionCode,
        granted,
      }));
      const res = await apiFetch(`/api/v1/e2e/rbac/roles/${encodeURIComponent(editorData.role.id)}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        notify('error', body?.error?.message || 'Failed to save permissions.');
        return;
      }
      notify('success', isArabic ? `تم تحديث ${body.data.updatedCount} صلاحية بنجاح.` : `Saved ${body.data.updatedCount} permission change(s).`);
      await openPermissionEditor(editorData.role.id);
      await loadOverview();
      await refreshEffectiveAccess();
    } finally {
      setEditorSaving(false);
    }
  };

  const resetRolePermissions = async () => {
    if (!editorData) return;
    setEditorSaving(true);
    try {
      const res = await apiFetch(`/api/v1/e2e/rbac/roles/${encodeURIComponent(editorData.role.id)}/reset-permissions`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        notify('error', body?.error?.message || 'Failed to reset permissions.');
        return;
      }
      notify('success', isArabic ? 'تمت استعادة الصلاحيات الافتراضية.' : `Reset to ${body.data.restoredCount} default permissions.`);
      await openPermissionEditor(editorData.role.id);
      await loadOverview();
      await refreshEffectiveAccess();
    } finally {
      setEditorSaving(false);
    }
  };

  const openAssignedUsers = async (roleId: string, name: string, country: string) => {
    setUsersModalRole({ id: roleId, name, country });
    setRoleUsersLoading(true);
    try {
      const qs = selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
      const res = await apiFetch(`/api/v1/e2e/rbac/roles/${encodeURIComponent(roleId)}/users${qs}`);
      const body = await res.json().catch(() => null);
      setRoleUsers(body?.success ? body.data || [] : []);
    } finally {
      setRoleUsersLoading(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customRoleCountry) return;
    const res = await apiFetch(`/api/v1/e2e/rbac/countries/${encodeURIComponent(customRoleCountry)}/roles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(customRoleForm),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      notify('error', body?.error?.message || 'Unable to create custom role.');
      return;
    }
    notify('success', isArabic ? 'تم إنشاء الدور المخصص بنجاح.' : `Custom role ${body.data.roleCode} created.`);
    setCustomRoleCountry(null);
    setCustomRoleForm({ roleCode: '', nameEn: '', nameAr: '', category: 'FIRM', scopeLevel: 'CLIENT', description: '' });
    await loadOverview();
  };

  const handleAssignUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.userId || !assignForm.roleId) {
      notify('error', isArabic ? 'يرجى اختيار المستخدم والدور.' : 'Select both a user and a role.');
      return;
    }
    setAssignSaving(true);
    try {
      const res = await apiFetch('/api/v1/e2e/rbac/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: assignForm.userId,
          tenantId: selectedTenantId,
          countryCode: assignForm.countryCode,
          roleId: assignForm.roleId,
          scopeType: assignForm.scopeType,
          clientIds: assignForm.clientIds,
          engagementIds: assignForm.engagementId ? [assignForm.engagementId] : [],
          expiresAt: assignForm.expiresAt || undefined,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        notify('error', body?.error?.message || 'Assignment rejected.');
        return;
      }
      notify('success', isArabic ? 'تم تعيين الدور بنجاح.' : 'Role assignment saved and audited.');
      setAssignForm((prev) => ({ ...prev, clientIds: [], engagementId: '', expiresAt: '' }));
      await loadAssignmentsTab();
      await loadOverview();
      await refreshEffectiveAccess();
    } finally {
      setAssignSaving(false);
    }
  };

  const handleRevokeAssignment = async (id: string) => {
    const res = await apiFetch(`/api/v1/e2e/rbac/assignments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      notify('error', body?.error?.message || 'Unable to revoke assignment.');
      return;
    }
    notify('success', isArabic ? 'تم إلغاء التعيين.' : 'Assignment revoked.');
    await loadAssignmentsTab();
    await loadOverview();
    await refreshEffectiveAccess();
  };

  const handleToggleCountryModule = async (countryCode: string, moduleId: string, nextVal: boolean) => {
    const res = await apiFetch(`/api/v1/e2e/rbac/countries/${encodeURIComponent(countryCode)}/modules/${encodeURIComponent(moduleId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isEnabled: nextVal }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      notify('error', body?.error?.message || 'Unable to toggle country module.');
      return;
    }
    notify('success', `${countryCode} / ${moduleId}: ${nextVal ? 'Enabled' : 'Disabled'}`);
    await loadModulesTab();
    await loadOverview();
    await refreshEffectiveAccess();
  };

  const handleToggleSubscription = async (moduleId: string, nextVal: boolean) => {
    const res = await apiFetch(`/api/v1/e2e/rbac/tenants/${encodeURIComponent(selectedTenantId)}/subscriptions/${encodeURIComponent(moduleId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isSubscribed: nextVal }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      notify('error', body?.error?.message || 'Unable to update subscription.');
      return;
    }
    notify('success', `${moduleId} subscription: ${nextVal ? 'Active' : 'Disabled'}`);
    await loadModulesTab();
    await loadOverview();
    await refreshEffectiveAccess();
  };

  const handleCreateOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Math.max(1, Number(overrideForm.hours) || 2);
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
    const res = await apiFetch('/api/v1/e2e/rbac/overrides', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantId: selectedTenantId,
        userId: overrideForm.userId || undefined,
        overrideType: overrideForm.overrideType,
        targetType: overrideForm.targetType,
        targetId: overrideForm.targetId || undefined,
        reason: overrideForm.reason,
        expiresAt,
      }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      notify('error', body?.error?.message || 'Unable to grant override.');
      return;
    }
    notify('success', isArabic ? 'تم تسجيل الاستثناء المؤقت وتوثيقه.' : 'Time-bound audited override recorded.');
    setOverrideForm((prev) => ({ ...prev, reason: '', targetId: '' }));
    await loadAuditTab();
    await refreshEffectiveAccess();
  };

  const availableRolesForAssign = useMemo(() => {
    if (!overview) return [];
    if (assignForm.countryCode === 'ALL' && overview.platformRole) {
      return [{ id: overview.platformRole.id, nameEn: overview.platformRole.nameEn, nameAr: overview.platformRole.nameAr, category: 'PLATFORM', scopeLevel: 'GLOBAL' }];
    }
    return overview.countryRoles[assignForm.countryCode] || [];
  }, [overview, assignForm.countryCode]);

  if (loading && !overview) {
    return (
      <div className="p-8 flex items-center justify-center gap-3 text-[var(--color-text-secondary)]">
        <RefreshCw className="w-5 h-5 animate-spin text-[var(--accent)]" />
        <span className="text-sm font-medium">{isArabic ? 'جاري تحميل مصفوفة الصلاحيات...' : 'Loading Role & Access Management...'}</span>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--status-warning-fg)] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--color-text-primary)]">
              {isArabic ? 'الوصول مقيد إلى إدارة الصلاحيات' : 'Access Management Restricted'}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 md:p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-gold-text)]">
            <Shield className="w-3.5 h-3.5" />
            <span>{isArabic ? 'حوكمة الوصول والصلاحيات' : 'Enterprise Access Governance'}</span>
          </div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-[var(--color-text-primary)] mt-0.5">
            {isArabic ? 'إدارة الأدوار والصلاحيات حسب الدولة' : 'Role & Access Management'}
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            {isArabic
              ? 'إدارة المشرف الأعلى للمنصة، والأدوار الخاصة بكل دولة خليجية، ونطاقات العملاء والتعاقدات، والاشتراكات.'
              : 'Global platform administration, country-wise GCC role catalogues, module subscriptions, and client/engagement scoping.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {overview.tenants.length > 1 && (
            <select
              value={selectedTenantId}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="h-9 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              {overview.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.subscription_tier})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-white hover:bg-[var(--color-surface-elevated)] text-xs font-medium text-[var(--color-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isArabic ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs font-medium flex items-center justify-between border ${
            toast.kind === 'success'
              ? 'bg-[var(--status-success-bg)] border-[var(--status-success-border)] text-[var(--status-success-fg)]'
              : 'bg-[var(--status-critical-bg)] border-[var(--status-critical-border)] text-[var(--status-critical-fg)]'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.kind === 'success' ? <CheckCircle2 className="w-4 h-4 text-[var(--status-success-fg)]" /> : <AlertTriangle className="w-4 h-4 text-[var(--status-critical-fg)]" />}
            {toast.msg}
          </span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)]">
        {([
          { id: 'catalogue', labelEn: 'Roles & Country Catalogue', labelAr: 'الأدوار والدول', icon: ShieldCheck },
          { id: 'assignments', labelEn: 'User Assignments', labelAr: 'تعيينات المستخدمين', icon: Users },
          { id: 'modules', labelEn: 'Modules & Subscriptions', labelAr: 'الوحدات والاشتراكات', icon: Layers },
          { id: 'audit', labelEn: 'Overrides & Audit Trail', labelAr: 'الاستثناءات وسجل التدقيق', icon: FileWarning },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] text-[var(--color-text-primary)]'
                  : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isArabic ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ROLES & COUNTRY CATALOGUE */}
      {activeTab === 'catalogue' && (
        <div className="space-y-5">
          {/* A. Standalone Platform Super Admin Card */}
          {overview.platformRole && (
            <div className="rounded-xl bg-[var(--sidebar-bg)] text-white p-5 border border-[var(--sidebar-border)] shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--sidebar-surface)] border border-[var(--sidebar-border)] text-[var(--sidebar-accent)] text-[10.5px] font-semibold uppercase tracking-wide">
                      <Globe className="w-3 h-3" />
                      {isArabic ? 'نطاق المنصة العالمية' : 'Global Platform Scope'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10.5px] font-mono text-[var(--sidebar-text)]">
                      {overview.platformRole.roleCode}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold">
                    {isArabic ? overview.platformRole.nameAr : overview.platformRole.nameEn}
                  </h2>
                  <p className="text-xs text-[var(--sidebar-text)] leading-relaxed">
                    {overview.platformRole.description}
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-[var(--sidebar-accent)]">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isArabic
                        ? 'معزول عن مدير المكتب في الدول ولا يمنح تلقائياً صلاحية الاطلاع على مستندات العملاء الضريبية السرية.'
                        : 'Independent of country Firm Admin. Confidential client tax documents require a separate, time-bound, audited override.'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg bg-white/10 px-3 py-2">
                      <div className="font-mono text-base font-bold text-white">{overview.platformRole.tenantCount}</div>
                      <div className="text-[10px] text-[var(--sidebar-text-muted)]">{isArabic ? 'المؤسسات' : 'Tenants'}</div>
                    </div>
                    <div className="rounded-lg bg-white/10 px-3 py-2">
                      <div className="font-mono text-base font-bold text-white">{overview.platformRole.activeCountryCount}</div>
                      <div className="text-[10px] text-[var(--sidebar-text-muted)]">{isArabic ? 'الدول' : 'Countries'}</div>
                    </div>
                    <div className="rounded-lg bg-white/10 px-3 py-2">
                      <div className="font-mono text-base font-bold text-[var(--sidebar-accent)]">{overview.platformRole.permissionCount}</div>
                      <div className="text-[10px] text-[var(--sidebar-text-muted)]">{isArabic ? 'الصلاحيات' : 'Perms'}</div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openPermissionEditor(overview.platformRole!.id)}
                      className="px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-foreground)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{overview.platformRole.canManage ? (isArabic ? 'تعديل الصلاحيات' : 'Edit Permissions') : (isArabic ? 'عرض الصلاحيات' : 'View Permissions')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void openAssignedUsers(overview.platformRole!.id, overview.platformRole!.nameEn, 'ALL')}
                      className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Users className="w-3 h-3" />
                      <span>
                        {overview.platformRole.assignedUserCount} {isArabic ? 'مستخدم' : 'Users'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Category filter bar */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--color-text-muted)] font-medium me-1">{isArabic ? 'فئة الدور:' : 'Filter Role Category:'}</span>
              {(['ALL', 'FIRM', 'CLIENT'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'bg-white border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)]'
                  }`}
                >
                  {cat === 'ALL' ? (isArabic ? 'الكل' : 'All') : cat === 'FIRM' ? (isArabic ? 'أدوار المكتب' : 'Firm Roles') : (isArabic ? 'أدوار العميل' : 'Client Roles')}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setExpandedCountries({ AE: true, SA: true, QA: true, BH: true, OM: true, KW: true })}
                className="text-[var(--color-text-primary)] hover:underline font-medium cursor-pointer"
              >
                {isArabic ? 'توسيع الكل' : 'Expand All'}
              </button>
              <span className="text-[var(--color-border)]">|</span>
              <button
                type="button"
                onClick={() => setExpandedCountries({ AE: false, SA: false, QA: false, BH: false, OM: false, KW: false })}
                className="text-[var(--color-text-secondary)] hover:underline font-medium cursor-pointer"
              >
                {isArabic ? 'طي الكل' : 'Collapse All'}
              </button>
            </div>
          </div>

          {/* B. Six Collapsible Country Sections */}
          <div className="space-y-3">
            {overview.countries.map((country) => {
              const isExpanded = Boolean(expandedCountries[country.code]);
              const roles = (overview.countryRoles[country.code] || []).filter(
                (r) => categoryFilter === 'ALL' || r.category === categoryFilter
              );
              return (
                <div key={country.code} className="rounded-xl border border-[var(--color-border)] bg-white overflow-hidden shadow-xs">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpandedCountries((p) => ({ ...p, [country.code]: !p[country.code] }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExpandedCountries((p) => ({ ...p, [country.code]: !p[country.code] }));
                      }
                    }}
                    className="w-full px-4 py-3.5 bg-[var(--color-surface-elevated)] hover:bg-[var(--color-surface-elevated)] flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isExpanded ? <ChevronDown className="w-4 h-4 text-[var(--color-text-primary)]" /> : <ChevronRight className="w-4 h-4 text-[var(--color-text-muted)] rtl:rotate-180" />}
                      <CountryFlagIcon code={country.code} size="md" decorative />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)]">
                            {isArabic ? country.nameAr : country.nameEn}
                          </h3>
                          <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--color-text-primary)]">
                            {country.code}
                          </span>
                          <span className="text-[11px] text-[var(--color-text-muted)]">{country.taxAuthority}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[10.5px] text-[var(--color-text-secondary)]">
                          {country.vatEnabled && <span className="px-1.5 py-0.5 rounded bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)] font-medium">VAT</span>}
                          {country.citEnabled && <span className="px-1.5 py-0.5 rounded bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border border-[var(--status-info-border)] font-medium">CIT</span>}
                          {country.zakatEnabled && <span className="px-1.5 py-0.5 rounded bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border border-[var(--status-warning-border)] font-medium">Zakat</span>}
                          {country.exciseEnabled && <span className="px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--color-text-secondary)] border border-[var(--color-border)] font-medium">Excise</span>}
                          {country.tpEnabled && <span className="px-1.5 py-0.5 rounded bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border border-[var(--status-info-border)] font-medium">TP</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="text-[var(--color-text-secondary)]">
                        <strong className="font-mono text-[var(--color-text-primary)]">{country.roleCount}</strong> {isArabic ? 'دور' : 'roles'}
                      </span>
                      <span className="text-[var(--color-text-secondary)]">
                        <strong className="font-mono text-[var(--color-text-primary)]">{country.enabledModuleCount}</strong> {isArabic ? 'وحدة مفعّلة' : 'modules'}
                      </span>
                      {country.canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCustomRoleCountry(country.code);
                          }}
                          className="px-2.5 py-1 rounded-md border border-[var(--accent)] text-[var(--brand-gold-text)] hover:bg-[var(--accent-soft)] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{isArabic ? 'دور مخصص' : 'Custom Role'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* C. Compact Role Cards */}
                  {isExpanded && (
                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 border-t border-[var(--color-border)]">
                      {roles.map((role) => (
                        <div
                          key={role.id}
                          className="rounded-lg border border-[var(--color-border)] hover:border-[var(--accent)]/60 bg-white p-3.5 flex flex-col justify-between gap-3 transition-colors"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="font-display text-[13px] font-bold text-[var(--color-text-primary)] truncate">
                                  {isArabic ? role.nameAr : role.nameEn}
                                </h4>
                                <div className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">{role.roleCode}</div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                                    role.category === 'CLIENT'
                                      ? 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border border-[var(--status-info-border)]'
                                      : 'bg-[var(--surface-muted)] text-[var(--color-text-primary)]'
                                  }`}
                                >
                                  {role.category}
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono bg-[var(--surface-muted)] text-[var(--color-text-secondary)]">
                                  {role.scopeLevel}
                                </span>
                              </div>
                            </div>
                            <p className="text-[11px] text-[var(--color-text-secondary)] mt-1.5 line-clamp-2 leading-relaxed">
                              {role.description}
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-2 border-t border-[var(--color-border)]">
                            <div className="grid grid-cols-3 gap-2 text-center text-[10.5px]">
                              <div className="bg-[var(--color-surface-elevated)] rounded py-1">
                                <span className="font-mono font-bold text-[var(--color-text-primary)]">{role.assignedUserCount}</span>{' '}
                                <span className="text-[var(--color-text-muted)]">{isArabic ? 'مستخدم' : 'users'}</span>
                              </div>
                              <div className="bg-[var(--color-surface-elevated)] rounded py-1">
                                <span className="font-mono font-bold text-[var(--color-text-primary)]">{role.enabledModuleCount}</span>{' '}
                                <span className="text-[var(--color-text-muted)]">{isArabic ? 'وحدة' : 'mods'}</span>
                              </div>
                              <div className="bg-[var(--color-surface-elevated)] rounded py-1">
                                <span className="font-mono font-bold text-[var(--brand-gold-text)]">{role.permissionCount}</span>{' '}
                                <span className="text-[var(--color-text-muted)]">{isArabic ? 'صلاحية' : 'perms'}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void openPermissionEditor(role.id)}
                                className="flex-1 h-8 rounded-md bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                {role.canManage ? <Sliders className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                <span>{role.canManage ? (isArabic ? 'تعديل الصلاحيات' : 'Edit Permissions') : (isArabic ? 'عرض الصلاحيات' : 'View Matrix')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void openAssignedUsers(role.id, isArabic ? role.nameAr : role.nameEn, role.countryCode)}
                                className="h-8 px-2.5 rounded-md border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                title={isArabic ? 'عرض المستخدمين' : 'View Assigned Users'}
                              >
                                <Users className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: USER ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Assignment Form */}
          <form onSubmit={handleAssignUser} className="lg:col-span-4 rounded-xl border border-[var(--color-border)] bg-white p-5 space-y-3.5 h-fit">
            <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--accent)]" />
              <span>{isArabic ? 'تعيين دور ومجال وصول لمستخدم' : 'Assign User Role & Scope'}</span>
            </h3>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">{isArabic ? 'المستخدم' : 'User'}</label>
              <select
                value={assignForm.userId}
                onChange={(e) => setAssignForm((p) => ({ ...p, userId: e.target.value }))}
                className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs bg-white"
                required
              >
                <option value="">{isArabic ? 'اختر مستخدماً...' : 'Select user...'}</option>
                {assignUsers.map((usr) => (
                  <option key={usr.id} value={usr.id}>
                    {usr.full_name} ({usr.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">{isArabic ? 'الدولة' : 'Country'}</label>
                <CountrySelect
                  value={assignForm.countryCode}
                  onChange={(code) => setAssignForm((p) => ({ ...p, countryCode: code, roleId: '', clientIds: [] }))}
                  includeAll={overview.isPlatformSuperAdmin}
                  allLabelEn="GLOBAL (Platform)"
                  allLabelAr="عالمي (المنصة)"
                  currentLang={currentLang}
                  labelFormat="code-name"
                  compact
                  ariaLabel={isArabic ? 'الدولة' : 'Country'}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">{isArabic ? 'النطاق' : 'Scope Level'}</label>
                <select
                  value={assignForm.scopeType}
                  onChange={(e) => setAssignForm((p) => ({ ...p, scopeType: e.target.value }))}
                  disabled={assignForm.countryCode === 'ALL'}
                  className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs bg-white disabled:bg-[var(--surface-muted)]"
                >
                  {assignForm.countryCode === 'ALL' ? (
                    <option value="GLOBAL">GLOBAL</option>
                  ) : (
                    <>
                      <option value="COUNTRY">COUNTRY</option>
                      <option value="CLIENT">CLIENT</option>
                      <option value="ENGAGEMENT">ENGAGEMENT</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">{isArabic ? 'الدور' : 'Role'}</label>
              <select
                value={assignForm.roleId}
                onChange={(e) => setAssignForm((p) => ({ ...p, roleId: e.target.value }))}
                className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs bg-white"
                required
              >
                <option value="">{isArabic ? 'اختر دوراً...' : 'Select role...'}</option>
                {availableRolesForAssign.map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {isArabic ? r.nameAr : r.nameEn} ({r.category})
                  </option>
                ))}
              </select>
            </div>

            {assignForm.countryCode !== 'ALL' && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                  {isArabic ? 'العملاء المصرح بهم (اختياري للنطاق المحدد)' : 'Authorized Clients (scoped to country)'}
                </label>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-[var(--color-border)] p-2 space-y-1 bg-[var(--color-surface-elevated)]/50">
                  {assignClients.length === 0 ? (
                    <div className="text-[11px] text-[var(--color-text-muted)] py-2 text-center">
                      {isArabic ? 'لا يوجد عملاء مسجلون في هذه الدولة.' : `No clients registered in ${assignForm.countryCode}.`}
                    </div>
                  ) : (
                    assignClients.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-[11px] text-[var(--color-text-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={assignForm.clientIds.includes(c.id)}
                          onChange={(e) =>
                            setAssignForm((p) => ({
                              ...p,
                              clientIds: e.target.checked
                                ? [...p.clientIds, c.id]
                                : p.clientIds.filter((id) => id !== c.id),
                            }))
                          }
                        />
                        <span className="truncate">{c.legal_name_en}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}

            {assignForm.countryCode !== 'ALL' && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                  {isArabic ? 'معرّف التعاقد / الملف (اختياري)' : 'Engagement / Case ID (optional)'}
                </label>
                <input
                  list="rbac-eng-list"
                  value={assignForm.engagementId}
                  onChange={(e) => setAssignForm((p) => ({ ...p, engagementId: e.target.value }))}
                  placeholder="ENG-2026-001"
                  className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs font-mono"
                />
                <datalist id="rbac-eng-list">
                  {assignEngagements.map((eng) => (
                    <option key={eng.id} value={eng.id}>{eng.case_number} — {eng.title}</option>
                  ))}
                </datalist>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">{isArabic ? 'تاريخ الانتهاء (اختياري)' : 'Expiration Date (optional)'}</label>
              <input
                type="date"
                value={assignForm.expiresAt}
                onChange={(e) => setAssignForm((p) => ({ ...p, expiresAt: e.target.value }))}
                className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={assignSaving}
              className="w-full h-9 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {assignSaving ? (isArabic ? 'جاري الحفظ...' : 'Saving...') : (isArabic ? 'حفظ التعيين' : 'Assign Role')}
            </button>
          </form>

          {/* Active Assignments Table */}
          <div className="lg:col-span-8 rounded-xl border border-[var(--color-border)] bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'التعيينات النشطة' : 'Active Role Assignments'}
              </h3>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">{assignments.length}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                  <tr>
                    <th className="text-start px-3 py-2 font-semibold">{isArabic ? 'المستخدم' : 'User'}</th>
                    <th className="text-start px-3 py-2 font-semibold">{isArabic ? 'الدولة' : 'Country'}</th>
                    <th className="text-start px-3 py-2 font-semibold">{isArabic ? 'الدور' : 'Role'}</th>
                    <th className="text-start px-3 py-2 font-semibold">{isArabic ? 'النطاق' : 'Scope'}</th>
                    <th className="text-start px-3 py-2 font-semibold">{isArabic ? 'العملاء' : 'Clients'}</th>
                    <th className="text-end px-3 py-2 font-semibold">{isArabic ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {assignments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                        {isArabic ? 'لا توجد تعيينات صريحة بعد.' : 'No explicit RBAC assignments recorded yet. Users currently resolve via legacy bridge.'}
                      </td>
                    </tr>
                  ) : (
                    assignments.map((a) => (
                      <tr key={a.id} className="hover:bg-[var(--color-surface-elevated)]">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[var(--color-text-primary)]">{a.full_name}</div>
                          <div className="text-[10.5px] text-[var(--color-text-muted)]">{a.email}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <CountryFlagIcon code={a.country_code} size="xs" decorative />
                            <span>{a.country_code}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[var(--color-text-primary)]">{a.role_name_en}</div>
                          <div className="text-[10px] font-mono text-[var(--color-text-muted)]">{a.role_code}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[10.5px]">{a.scope_type}</td>
                        <td className="px-3 py-2.5 text-[10.5px] text-[var(--color-text-secondary)]">
                          {a.clients?.length > 0 ? a.clients.map((c: any) => c.legal_name_en || c.client_id).join(', ') : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-end">
                          <button
                            type="button"
                            onClick={() => void handleRevokeAssignment(a.id)}
                            className="p-1.5 rounded text-[var(--status-critical-fg)] hover:bg-[var(--status-critical-bg)] cursor-pointer"
                            title={isArabic ? 'إلغاء' : 'Revoke'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MODULES & SUBSCRIPTIONS */}
      {activeTab === 'modules' && modulesData && (
        <div className="space-y-4">
          {!modulesData.canManageEntitlements && (
            <div className="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-2.5 text-xs text-[var(--status-warning-fg)] flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                {isArabic
                  ? 'وضع القراءة فقط: تعديل توفر الوحدات للدول واشتراكات المؤسسات متاح للمشرف الأعلى للمنصة فقط.'
                  : 'Read-only: Country module activation and tenant subscription entitlements are managed exclusively by Platform Super Admin.'}
              </span>
            </div>
          )}

          {modulesData.groups.map((g: any) => (
            <div key={g.groupName} className="rounded-xl border border-[var(--color-border)] bg-white overflow-hidden">
              <div className="px-4 py-2.5 bg-[var(--sidebar-bg)] text-white text-xs font-bold flex items-center justify-between">
                <span>{isArabic ? g.groupLabelAr : g.groupName}</span>
                <span className="font-mono text-[10.5px] text-[var(--sidebar-accent)]">{g.modules.length} modules</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
                    <tr>
                      <th className="text-start px-3 py-2 font-semibold">{isArabic ? 'الوحدة' : 'Module'}</th>
                      <th className="text-center px-2 py-2 font-semibold">{isArabic ? 'اشتراك المؤسسة' : 'Subscribed'}</th>
                      {['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].map((cc) => (
                        <th key={cc} className="text-center px-2 py-2 font-mono font-semibold">
                          <div className="inline-flex flex-col items-center gap-1">
                            <CountryFlagIcon code={cc} size="xs" decorative />
                            <span>{cc}</span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {g.modules.map((m: any) => (
                      <tr key={m.id} className="hover:bg-[var(--color-surface-elevated)]">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[var(--color-text-primary)]">{isArabic ? m.nameAr : m.nameEn}</div>
                          <div className="text-[10.5px] text-[var(--color-text-muted)]">{m.description}</div>
                        </td>
                        <td className="text-center px-2 py-2.5">
                          <input
                            type="checkbox"
                            checked={Boolean(m.tenantSubscribed)}
                            disabled={!modulesData.canManageEntitlements}
                            onChange={(e) => void handleToggleSubscription(m.id, e.target.checked)}
                            className="w-4 h-4 accent-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
                          />
                        </td>
                        {['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].map((cc) => (
                          <td key={cc} className="text-center px-2 py-2.5">
                            <input
                              type="checkbox"
                              checked={Boolean(m.countries[cc])}
                              disabled={!modulesData.canManageEntitlements}
                              onChange={(e) => void handleToggleCountryModule(cc, m.id, e.target.checked)}
                              className="w-4 h-4 accent-[var(--primary)] cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: OVERRIDES & AUDIT */}
      {activeTab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleCreateOverride} className="lg:col-span-4 rounded-xl border border-[var(--color-border)] bg-white p-5 space-y-3 h-fit">
            <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              <span>{isArabic ? 'منح استثناء مؤقت وموثّق' : 'Grant Time-Bound Audited Override'}</span>
            </h3>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {isArabic
                ? 'مطلوب لوصول المشرف الأعلى لمستندات العملاء السرية أو لتجاوز فصل المهام في الحالات الاستثنائية.'
                : 'Required for Platform Super Admin read access to confidential client documents or emergency SoD self-approval.'}
            </p>
            <select
              value={overrideForm.overrideType}
              onChange={(e) => setOverrideForm((p) => ({ ...p, overrideType: e.target.value as any }))}
              className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs bg-white"
            >
              <option value="CLIENT_DATA_ACCESS">CLIENT_DATA_ACCESS</option>
              <option value="SOD_SELF_APPROVAL">SOD_SELF_APPROVAL</option>
            </select>
            <select
              value={overrideForm.userId}
              onChange={(e) => setOverrideForm((p) => ({ ...p, userId: e.target.value }))}
              className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs bg-white"
            >
              <option value="">{isArabic ? 'المستخدم الحالي' : 'Current authenticated user'}</option>
              {assignUsers.map((usr) => (
                <option key={usr.id} value={usr.id}>{usr.full_name} ({usr.email})</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                max={72}
                value={overrideForm.hours}
                onChange={(e) => setOverrideForm((p) => ({ ...p, hours: e.target.value }))}
                className="h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs"
                placeholder="Hours"
              />
              <input
                value={overrideForm.targetId}
                onChange={(e) => setOverrideForm((p) => ({ ...p, targetId: e.target.value }))}
                className="h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs font-mono"
                placeholder="Target ID (opt.)"
              />
            </div>
            <textarea
              required
              minLength={10}
              rows={3}
              value={overrideForm.reason}
              onChange={(e) => setOverrideForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder={isArabic ? 'مبرر العمل الإلزامي (10 أحرف على الأقل)...' : 'Mandatory documented business reason (min 10 chars)...'}
              className="w-full rounded-lg border border-[var(--color-border-strong)] p-2.5 text-xs"
            />
            <button type="submit" className="w-full h-9 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] text-xs font-semibold cursor-pointer">
              {isArabic ? 'تسجيل الاستثناء الموثّق' : 'Authorize Audited Override'}
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border border-[var(--color-border)] bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--color-border)] font-display text-sm font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'الاستثناءات المسجلة' : 'Sensitive-Access & SoD Overrides'}
              </div>
              <div className="divide-y divide-[var(--color-border)] max-h-56 overflow-y-auto">
                {overridesData.overrides.length === 0 ? (
                  <div className="p-5 text-xs text-[var(--color-text-muted)] text-center">No overrides granted.</div>
                ) : (
                  overridesData.overrides.map((o) => (
                    <div key={o.id} className="px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[var(--color-text-primary)]">{o.override_type}</span>
                        <span className="text-[var(--color-text-muted)] ms-2">→ {o.user_name}</span>
                        <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">{o.reason}</div>
                      </div>
                      <div className="text-end text-[10.5px] font-mono text-[var(--color-text-muted)]">
                        <div>Expires: {new Date(o.expires_at).toLocaleString()}</div>
                        <div>By: {o.authorized_by_name}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)] bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--color-border)] font-display text-sm font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'سجل تدقيق الصلاحيات (غير قابل للتعديل)' : 'Immutable RBAC Audit Trail'}
              </div>
              <div className="divide-y divide-[var(--color-border)] max-h-80 overflow-y-auto">
                {overridesData.auditEvents.length === 0 ? (
                  <div className="p-5 text-xs text-[var(--color-text-muted)] text-center">No RBAC audit events recorded yet.</div>
                ) : (
                  overridesData.auditEvents.map((ev) => (
                    <div key={ev.id} className="px-4 py-2.5 text-[11px] flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[var(--brand-gold-text)]">{ev.action}</span>
                        <span className="text-[var(--color-text-muted)] ms-2">{ev.entity_type}:{ev.entity_id}</span>
                        <div className="text-[10.5px] text-[var(--color-text-muted)] font-mono mt-0.5 break-all">{ev.details_json}</div>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">{new Date(ev.created_at).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PERMISSION EDITOR DRAWER */}
      {(editorLoading || editorData) && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex justify-end">
          <div className="w-full max-w-4xl bg-white h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 bg-[var(--sidebar-bg)] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10.5px] text-[var(--sidebar-accent)] font-mono uppercase">
                  <span>{editorData?.role.roleType === 'PLATFORM' ? 'GLOBAL PLATFORM' : editorData?.role.countryCode}</span>
                  <span>•</span>
                  <span>{editorData?.role.scopeLevel}</span>
                  {!editorData?.canEdit && <span>• READ ONLY</span>}
                </div>
                <h2 className="font-display text-base font-bold truncate mt-0.5">
                  {editorLoading
                    ? 'Loading...'
                    : isArabic
                    ? editorData?.role.nameAr
                    : editorData?.role.nameEn}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditorData(null);
                  setEditorDraft({});
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {editorLoading && (
                <div className="py-12 text-center text-sm text-[var(--color-text-muted)]">Loading permission matrix...</div>
              )}

              {editorData &&
                editorData.groups.map((grp) => {
                  const exp = Boolean(editorExpandedGroups[grp.groupName]);
                  return (
                    <div key={grp.groupName} className="rounded-xl border border-[var(--color-border)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setEditorExpandedGroups((p) => ({ ...p, [grp.groupName]: !p[grp.groupName] }))}
                        className="w-full px-4 py-2.5 bg-[var(--color-surface-elevated)] hover:bg-[var(--surface-muted)] flex items-center justify-between text-xs font-bold text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          {exp ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4 rtl:rotate-180" />}
                          {isArabic ? grp.groupLabelAr : grp.groupName}
                        </span>
                        <span className="font-mono text-[10.5px] text-[var(--color-text-muted)]">{grp.modules.length}</span>
                      </button>

                      {exp && (
                        <div className="overflow-x-auto border-t border-[var(--color-border)]">
                          <table className="w-full text-[11px]">
                            <thead className="bg-white border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                              <tr>
                                <th className="text-start px-3 py-2 font-semibold min-w-[180px]">{isArabic ? 'الوحدة' : 'Module'}</th>
                                {ACTION_ORDER.map((act) => (
                                  <th key={act} className="text-center px-1.5 py-2 font-semibold">
                                    {isArabic ? ACTION_SHORT_AR[act] : ACTION_SHORT_EN[act]}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--color-border)]">
                              {grp.modules.map((m) => (
                                <tr key={m.moduleId} className="hover:bg-[var(--color-surface-elevated)]">
                                  <td className="px-3 py-2">
                                    <div className="font-semibold text-[var(--color-text-primary)]">{isArabic ? m.nameAr : m.nameEn}</div>
                                    <div className="flex items-center gap-1 mt-0.5">
                                      {!m.countryEnabled && (
                                        <span className="px-1.5 py-0.2 rounded bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border border-[var(--status-critical-border)] text-[9.5px] font-semibold">
                                          {isArabic ? 'غير مفعل بالدولة' : 'Country OFF'}
                                        </span>
                                      )}
                                      {!m.tenantSubscribed && (
                                        <span className="px-1.5 py-0.2 rounded bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border border-[var(--status-warning-border)] text-[9.5px] font-semibold">
                                          {isArabic ? 'غير مشترك' : 'Unsubscribed'}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  {ACTION_ORDER.map((act) => {
                                    const p = m.permissions.find((x) => x.action === act);
                                    if (!p) {
                                      return <td key={act} className="text-center text-[var(--sidebar-text)]">—</td>;
                                    }
                                    const checked = Object.prototype.hasOwnProperty.call(editorDraft, p.code)
                                      ? editorDraft[p.code]
                                      : p.granted;
                                    const isDirty = Object.prototype.hasOwnProperty.call(editorDraft, p.code);
                                    return (
                                      <td key={act} className="text-center px-1.5 py-2">
                                        <div className="flex flex-col items-center gap-0.5">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={!editorData.canEdit}
                                            onChange={(e) => togglePermissionCell(p.code, p.granted, e.target.checked)}
                                            className={`w-4 h-4 cursor-pointer disabled:cursor-not-allowed ${
                                              isDirty ? 'accent-[var(--accent)]' : 'accent-[var(--primary)]'
                                            }`}
                                          />
                                          {checked && (
                                            <span
                                              className={`text-[8.5px] font-mono uppercase ${
                                                p.sourceType === 'EXPLICIT' || isDirty ? 'text-[var(--brand-gold-text)] font-bold' : 'text-[var(--color-text-muted)]'
                                              }`}
                                            >
                                              {isDirty ? 'edit' : p.sourceType === 'EXPLICIT' ? 'exp' : 'inh'}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            {editorData && (
              <div className="px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="text-[11px] text-[var(--color-text-secondary)] flex items-center gap-3">
                  <span><strong className="font-mono text-[var(--color-text-muted)]">inh</strong> = Inherited</span>
                  <span><strong className="font-mono text-[var(--brand-gold-text)]">exp</strong> = Explicit Override</span>
                  {pendingChangesCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] font-semibold">
                      {pendingChangesCount} unsaved
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {editorData.canEdit && (
                    <button
                      type="button"
                      disabled={editorSaving}
                      onClick={() => void resetRolePermissions()}
                      className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-white hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--color-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'استعادة الافتراضي' : 'Reset'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditorData(null);
                      setEditorDraft({});
                    }}
                    className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-white hover:bg-[var(--surface-muted)] text-xs font-medium text-[var(--color-text-secondary)] cursor-pointer"
                  >
                    {isArabic ? 'إلغاء' : 'Cancel'}
                  </button>
                  {editorData.canEdit && (
                    <button
                      type="button"
                      disabled={editorSaving || pendingChangesCount === 0}
                      onClick={() => void savePermissions()}
                      className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{editorSaving ? 'Saving...' : isArabic ? 'حفظ التغييرات' : 'Save Changes'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ASSIGNED USERS MODAL */}
      {usersModalRole && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl overflow-hidden">
            <div className="px-4 py-3 bg-[var(--sidebar-bg)] text-white flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono text-[var(--sidebar-accent)]">{usersModalRole.country}</div>
                <h3 className="font-display text-sm font-bold">{usersModalRole.name}</h3>
              </div>
              <button type="button" onClick={() => setUsersModalRole(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto">
              {roleUsersLoading ? (
                <div className="py-6 text-center text-xs text-[var(--color-text-muted)]">Loading assigned users...</div>
              ) : roleUsers.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--color-text-muted)]">No users explicitly assigned to this role yet.</div>
              ) : (
                <div className="divide-y divide-[var(--color-border)]">
                  {roleUsers.map((usr) => (
                    <div key={usr.assignment_id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-[var(--color-text-primary)]">{usr.full_name}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">{usr.email} — {usr.tenant_name}</div>
                      </div>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--color-text-secondary)]">{usr.scope_type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE CUSTOM ROLE MODAL */}
      {customRoleCountry && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateCustomRole} className="w-full max-w-md rounded-xl bg-white shadow-xl overflow-hidden">
            <div className="px-4 py-3 bg-[var(--sidebar-bg)] text-white flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                {isArabic ? `إنشاء دور مخصص — ${customRoleCountry}` : `Create Custom Role — ${customRoleCountry}`}
              </h3>
              <button type="button" onClick={() => setCustomRoleCountry(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <input
                required
                placeholder="ROLE_CODE (e.g. SENIOR_ZAKAT_REVIEWER)"
                value={customRoleForm.roleCode}
                onChange={(e) => setCustomRoleForm((p) => ({ ...p, roleCode: e.target.value.toUpperCase() }))}
                className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-3 font-mono"
              />
              <input
                required
                placeholder="Role Name (English)"
                value={customRoleForm.nameEn}
                onChange={(e) => setCustomRoleForm((p) => ({ ...p, nameEn: e.target.value }))}
                className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-3"
              />
              <input
                placeholder="اسم الدور (بالعربية)"
                value={customRoleForm.nameAr}
                onChange={(e) => setCustomRoleForm((p) => ({ ...p, nameAr: e.target.value }))}
                className="w-full h-9 rounded-lg border border-[var(--color-border-strong)] px-3"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={customRoleForm.category}
                  onChange={(e) => setCustomRoleForm((p) => ({ ...p, category: e.target.value as any }))}
                  className="h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 bg-white"
                >
                  <option value="FIRM">FIRM</option>
                  <option value="CLIENT">CLIENT</option>
                </select>
                <select
                  value={customRoleForm.scopeLevel}
                  onChange={(e) => setCustomRoleForm((p) => ({ ...p, scopeLevel: e.target.value as any }))}
                  className="h-9 rounded-lg border border-[var(--color-border-strong)] px-2.5 bg-white"
                >
                  <option value="COUNTRY">COUNTRY</option>
                  <option value="CLIENT">CLIENT</option>
                  <option value="ENGAGEMENT">ENGAGEMENT</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Description"
                value={customRoleForm.description}
                onChange={(e) => setCustomRoleForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-lg border border-[var(--color-border-strong)] p-2.5"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCustomRoleCountry(null)} className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-foreground)] font-semibold cursor-pointer">
                  Create Role
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
