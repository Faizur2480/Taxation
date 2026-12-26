import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Shield,
  CheckCircle2,
  Lock,
  Sparkles,
  Loader2,
  Building2,
  UserCheck,
  AlertTriangle,
  RefreshCw,
  Search,
  Layers,
} from 'lucide-react';
import { Language } from '../../i18n/translations';
import { CountryFlagIcon, getCountryMeta } from '../country';
import type { AuthSessionPayload } from '../auth/AuthGate';

/**
 * TEMPORARY ISOLATED DEMO COMPONENT (96-Persona GCC Demonstration Orchestration)
 * 16 authoritative RBAC roles x 6 GCC countries = 96 synthetic .demo identities.
 * Only active when backend ENABLE_DEMO_LOGIN=true (disabled in production).
 * To decommission: remove this component and its imports from AuthGate.tsx / App.tsx / TopNav.tsx.
 */

export interface Demo96CountryInfo {
  code: 'AE' | 'SA' | 'QA' | 'BH' | 'OM' | 'KW';
  nameEn: string;
  nameAr: string;
  currency: string;
  taxAuthority: string;
  regulatoryStatus: 'PENDING_FINAL_APPROVAL' | 'PENDING_LEGAL_SME_REVIEW';
}

export interface Demo96RoleInfo {
  roleCode: string;
  roleLabelEn: string;
  roleLabelAr: string;
  category: string;
  rbacBridgeRole: string;
  isReadOnly: boolean;
}

export interface Demo96PersonaCard {
  id: string;
  handle: string;
  fullNameEn: string;
  fullNameAr: string;
  countryCode: Demo96CountryInfo['code'];
  countryNameEn: string;
  countryNameAr: string;
  currency: string;
  taxAuthority: string;
  regulatoryStatus: 'PENDING_FINAL_APPROVAL' | 'PENDING_LEGAL_SME_REVIEW';
  tenantId: string;
  tenantLabel: string;
  legalEntityId: string;
  legalEntityNameEn: string;
  legalEntityNameAr: string;
  roleCode: string;
  roleLabelEn: string;
  roleLabelAr: string;
  rbacBridgeRole: string;
  category: string;
  scopeType: string;
  isReadOnly: boolean;
  accent: string;
  permissions: string[];
  isDemoOnly: boolean;
  classification: string;
}

interface ActiveContextPayload {
  isDemoSession: boolean;
  persona: Demo96PersonaCard | null;
  tenantId: string;
  countryCode: string;
  roleCode: string;
  backendPermissions: string[];
  moduleSegregation: {
    accessibleModules: Array<{ id: string; groupName: string; nameEn: string; nameAr: string }>;
    restrictedModules: Array<{ id: string; groupName: string; nameEn: string; nameAr: string }>;
  };
}

interface DemoPersonaControlPanelProps {
  currentLang: Language;
  isAuthenticated?: boolean;
  authToken?: string | null;
  activeUserId?: string | null;
  activeCountryCode?: string;
  onActivated: (session: AuthSessionPayload) => void;
  onClose?: () => void;
}

export const DemoPersonaControlPanel: React.FC<DemoPersonaControlPanelProps> = ({
  currentLang,
  isAuthenticated = false,
  authToken = null,
  activeUserId = null,
  activeCountryCode = 'AE',
  onActivated,
  onClose,
}) => {
  const isArabic = currentLang === 'ar';
  const [loadingMatrix, setLoadingMatrix] = useState(true);
  const [countries, setCountries] = useState<Demo96CountryInfo[]>([]);
  const [roles, setRoles] = useState<Demo96RoleInfo[]>([]);
  const [personas, setPersonas] = useState<Demo96PersonaCard[]>([]);
  const [selectedCountry, setSelectedCountry] = useState<Demo96CountryInfo['code']>(
    (['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].includes(activeCountryCode)
      ? activeCountryCode
      : 'AE') as Demo96CountryInfo['code']
  );
  const [selectedRoleCode, setSelectedRoleCode] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeContext, setActiveContext] = useState<ActiveContextPayload | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingMatrix(true);
    fetch('/api/v1/e2e/demo-personas/matrix')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active || !body?.success || !body?.data) return;
        setCountries(body.data.countries || []);
        setRoles(body.data.roles || []);
        setPersonas(body.data.personas || []);
      })
      .catch(() => {
        if (active) setPersonas([]);
      })
      .finally(() => {
        if (active) setLoadingMatrix(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      setActiveContext(null);
      return;
    }
    let active = true;
    fetch(`/api/v1/e2e/demo-personas/context?countryCode=${encodeURIComponent(selectedCountry)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (active && body?.success && body?.data) {
          setActiveContext(body.data);
        }
      })
      .catch(() => {
        if (active) setActiveContext(null);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, authToken, activeUserId, selectedCountry]);

  const filteredPersonas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personas.filter((p) => {
      if (p.countryCode !== selectedCountry) return false;
      if (selectedRoleCode !== 'ALL' && p.roleCode !== selectedRoleCode) return false;
      if (!q) return true;
      return (
        p.fullNameEn.toLowerCase().includes(q) ||
        p.fullNameAr.toLowerCase().includes(q) ||
        p.roleLabelEn.toLowerCase().includes(q) ||
        p.roleCode.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q)
      );
    });
  }, [personas, selectedCountry, selectedRoleCode, search]);

  const currentCountryMeta = useMemo(
    () => countries.find((c) => c.code === selectedCountry) || null,
    [countries, selectedCountry]
  );

  const handleActivate = async (persona: Demo96PersonaCard) => {
    setError(null);
    setActivatingId(persona.id);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/v1/e2e/demo-personas/activate', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ personaId: persona.id }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success || !body?.data?.accessToken) {
        setError(
          body?.error?.message ||
            (isArabic ? 'تعذر تفعيل شخصية العرض.' : 'Failed to activate demonstration persona.')
        );
        return;
      }
      onActivated({
        accessToken: body.data.accessToken,
        refreshToken: body.data.refreshToken,
        isDemoSession: true,
        demoCountryCode: persona.countryCode,
        demoPersonaId: persona.id,
        user: body.data.user,
      });
      if (onClose) onClose();
    } catch {
      setError(isArabic ? 'تعذر الاتصال بخادم العرض التجريبي.' : 'Unable to reach demo orchestration server.');
    } finally {
      setActivatingId(null);
    }
  };

  if (loadingMatrix) {
    return (
      <div className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>{isArabic ? 'جارٍ تحميل مصفوفة 96 شخصية خليجية...' : 'Loading 96-persona GCC demonstration matrix...'}</span>
      </div>
    );
  }

  if (personas.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="demo-96-control-panel"
      aria-label={isArabic ? 'لوحة التحكم في شخصيات العرض (96 شخصية)' : '96-Persona GCC Demonstration Control Panel'}
      className="w-full rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-standard)] space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--brand-gold)] shrink-0" aria-hidden="true" />
          <div>
            <h3 className="font-display text-xs sm:text-[13px] font-bold uppercase tracking-wide text-[var(--color-text-primary)]">
              {isArabic
                ? `لوحة العرض التجريبي لدول الخليج (${personas.length} شخصية = 16 دوراً × 6 دول)`
                : `GCC Country-Wise Demo Control Panel (${personas.length} Personas = 16 Roles × 6 Countries)`}
            </h3>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              {isArabic
                ? 'مصادقة خادم حقيقية (RS256) · بيانات اصطناعية معزولة · طبقة مؤقتة قابلة للإزالة'
                : 'Backend-authenticated RS256 sessions · Isolated synthetic data · Removable demo layer'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--brand-gold-tint)] text-[var(--brand-gold-dark)] border border-[var(--brand-gold)]/40 self-start sm:self-auto">
          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
          {isArabic ? 'وضع العرض الاصطناعي فقط' : 'SYNTHETIC DEMO ONLY'}
        </span>
      </div>

      {/* Country Selector (6 GCC Countries) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--color-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            {isArabic ? '1. اختر الدولة الخليجية (6 دول)' : '1. Select GCC Country (6 Countries)'}
          </span>
          {currentCountryMeta && (
            <span className="text-[10.5px] font-normal text-[var(--color-text-muted)]">
              {currentCountryMeta.taxAuthority} · {currentCountryMeta.currency} ·{' '}
              {currentCountryMeta.regulatoryStatus === 'PENDING_FINAL_APPROVAL'
                ? isArabic ? 'بانتظار الاعتماد النهائي' : 'Pending Final Approval'
                : isArabic ? 'بانتظار المراجعة القانونية' : 'Pending Legal SME Review'}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2" role="group" aria-label="GCC Country Selector">
          {countries.map((c) => {
            const active = selectedCountry === c.code;
            const meta = getCountryMeta(c.code);
            const displayName = meta
              ? isArabic
                ? meta.shortNameAr
                : meta.shortNameEn
              : isArabic
              ? c.nameAr
              : c.nameEn;
            return (
              <button
                key={c.code}
                type="button"
                data-testid={`demo-country-${c.code}`}
                aria-pressed={active}
                aria-label={isArabic ? c.nameAr : c.nameEn}
                title={isArabic ? c.nameAr : `${c.nameEn} (${c.currency})`}
                onClick={() => setSelectedCountry(c.code)}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  active
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] shadow-sm ring-1 ring-[var(--brand-primary)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-strong)]'
                }`}
              >
                <CountryFlagIcon
                  code={c.code}
                  size="md"
                  countryName={isArabic ? c.nameAr : c.nameEn}
                />
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    active ? 'text-[var(--brand-primary)]' : 'text-[var(--color-text-primary)]'
                  }`}
                >
                  {displayName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Role Selector & Search */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
            {isArabic ? '2. تصفية حسب الدور (16 دوراً معتمداً)' : '2. Filter by Authoritative RBAC Role (16 Roles)'}
          </label>
          <select
            aria-label={isArabic ? 'اختر الدور' : 'Select RBAC Role'}
            data-testid="demo-role-select"
            value={selectedRoleCode}
            onChange={(e) => setSelectedRoleCode(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
          >
            <option value="ALL">{isArabic ? 'جميع الأدوار الـ 16' : 'All 16 Authoritative Roles'}</option>
            {roles.map((r) => (
              <option key={r.roleCode} value={r.roleCode}>
                {isArabic ? r.roleLabelAr : r.roleLabelEn} ({r.roleCode})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
            {isArabic ? 'بحث سريع' : 'Quick Search'}
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isArabic ? 'ابحث بالاسم أو الدور...' : 'Search by name, role, or handle...'}
              className="w-full h-9 ps-8 pe-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-2.5 rounded-lg border border-[var(--color-error)]/40 bg-[var(--status-error-bg)] text-[11.5px] text-[var(--status-error-fg)]">
          {error}
        </div>
      )}

      {/* Active Session & Module Segregation Summary (when authenticated in demo mode) */}
      {isAuthenticated && activeContext && (
        <div
          data-testid="demo-active-context-summary"
          className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3 space-y-2.5 text-[11px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)]">
              <UserCheck className="w-4 h-4 text-[var(--status-success-fg)]" aria-hidden="true" />
              <span>
                {isArabic ? 'الجلسة النشطة:' : 'Active Demo Session:'}{' '}
                {activeContext.persona
                  ? isArabic ? activeContext.persona.fullNameAr : activeContext.persona.fullNameEn
                  : activeUserId}
              </span>
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--color-text-secondary)]">
              {activeContext.roleCode} · {activeContext.countryCode}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10.5px] text-[var(--color-text-secondary)]">
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {activeContext.persona?.tenantLabel || activeContext.tenantId}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {activeContext.persona
                  ? isArabic ? activeContext.persona.legalEntityNameAr : activeContext.persona.legalEntityNameEn
                  : 'Entity Scope'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {activeContext.backendPermissions.length}{' '}
                {isArabic ? 'صلاحية خلفية' : 'backend permissions'}
              </span>
            </div>
          </div>

          {/* Module Segregation Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-[var(--color-border)]">
            <div>
              <div className="text-[10px] font-semibold uppercase text-[var(--status-success-fg)] mb-1">
                {isArabic
                  ? `الوحدات المتاحة (${activeContext.moduleSegregation.accessibleModules.length})`
                  : `Accessible Modules (${activeContext.moduleSegregation.accessibleModules.length})`}
              </div>
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {activeContext.moduleSegregation.accessibleModules.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--status-success-bg)] text-[var(--status-success-fg)] text-[9.5px]"
                  >
                    <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                    {isArabic ? m.nameAr : m.nameEn}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">
                {isArabic
                  ? `الوحدات المقيدة (${activeContext.moduleSegregation.restrictedModules.length})`
                  : `Restricted Modules (${activeContext.moduleSegregation.restrictedModules.length})`}
              </div>
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {activeContext.moduleSegregation.restrictedModules.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--color-text-muted)] text-[9.5px]"
                  >
                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                    {isArabic ? m.nameAr : m.nameEn}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Persona Grid (16 personas for the selected country) */}
      <div className="max-h-[300px] overflow-y-auto pe-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {filteredPersonas.map((p) => {
            const isCurrent = activeUserId === p.id;
            const isLoading = activatingId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`demo-persona-${p.id}`}
                disabled={Boolean(activatingId)}
                onClick={() => handleActivate(p)}
                className={`text-start rounded-xl border p-2.5 transition-all flex flex-col justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60 ${
                  isCurrent
                    ? 'border-[var(--status-success-fg)] bg-[var(--status-success-bg)]/40 ring-1 ring-[var(--status-success-fg)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]/40'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[9.5px] font-semibold text-[var(--brand-primary)] truncate">
                      {p.roleCode}
                    </span>
                    {p.isReadOnly && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--color-text-muted)]">
                        READ-ONLY
                      </span>
                    )}
                  </div>
                  <div className="text-[11.5px] font-semibold text-[var(--color-text-primary)] line-clamp-1">
                    {isArabic ? p.roleLabelAr : p.roleLabelEn}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-muted)] truncate">
                    {p.tenantLabel}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-muted)] truncate">
                    {isArabic ? p.legalEntityNameAr : p.legalEntityNameEn}
                  </div>
                </div>

                <div className="pt-1 border-t border-[var(--color-border)] flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-[var(--color-text-muted)]">{p.permissions.length} perms</span>
                  <span className="text-[var(--brand-primary)] inline-flex items-center gap-1">
                    {isLoading ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        <span>{isArabic ? 'تبديل...' : 'Switching...'}</span>
                      </>
                    ) : isCurrent ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-[var(--status-success-fg)]" aria-hidden="true" />
                        <span className="text-[var(--status-success-fg)]">{isArabic ? 'نشط' : 'Active'}</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3 h-3" aria-hidden="true" />
                        <span>{isArabic ? 'تفعيل' : 'Activate'}</span>
                      </>
                    )}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
