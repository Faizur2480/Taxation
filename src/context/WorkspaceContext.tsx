import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  WorkspaceContext as IWorkspaceContext,
  AppRole,
  PermissionCode,
  WorkspaceCurrencyInfo,
} from '../../packages/types/src';
import { AuthorizationService } from '../../packages/auth/src/rbac/AuthorizationService';
import { formatMoney as formatMoneyUtil } from '../../packages/transaction-engine/src/services/FinancialFormatter';
import { ConsultancyUserPersona } from '../types/rbac';
import { WorkspaceMode } from '../types/navigation';
import { CONSULTANCY_PERSONAS } from '../data/consultancyData';
import type { AuthSessionPayload } from '../components/auth/AuthGate';

export type AuthMode = 'signed_out' | 'authenticated' | 'restricted_preview';

export interface UserOrganizationMembership {
  id: string;
  tenantCode: string;
  tenantName: string;
  tenantType: string;
  operatingModel: 'CONSULTANCY' | 'SELF_SERVICE_CORPORATE';
  primaryCountry: string;
  defaultCurrency: string;
  timezone: string;
  defaultLocale: string;
  dataResidencyRegion: string;
  subscriptionTier: string;
  status: string;
  roleCode: string;
  activeEntityCount: number;
  isCurrent: boolean;
}

export interface WorkspaceContextValue {
  workspace: IWorkspaceContext;
  jurisdictions: IWorkspaceContext['allAuthorizedJurisdictions'];
  activeJurisdictionCode: string;
  switchJurisdiction: (code: string) => Promise<boolean>;
  can: (permission: PermissionCode) => boolean;
  formatMoney: (amount: number | string, customCurrency?: string) => string;
  isSuperAdmin: boolean;
  currentRole: AppRole;
  currentCurrency: WorkspaceCurrencyInfo;
  currentLang: 'en' | 'ar';
  toggleLang: () => void;
  currentPersona: ConsultancyUserPersona;
  switchPersona: (persona: ConsultancyUserPersona) => boolean;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  financialPeriod: string;
  setFinancialPeriod: (period: string) => void;
  // Auth gate state (token strictly in JS memory — never localStorage/sessionStorage)
  authMode: AuthMode;
  isAuthenticated: boolean;
  isRestrictedPreview: boolean;
  authToken: string | null;
  authEmail: string | null;
  completeSignIn: (session: AuthSessionPayload) => void;
  enterRestrictedPreview: () => void;
  signOut: () => Promise<void>;
  canSwitchPersonas: boolean;
  // Multi-tenant organization state & switching (real backend session re-issuance)
  organizations: UserOrganizationMembership[];
  activeOrganization: UserOrganizationMembership | null;
  refreshOrganizations: (overrideToken?: string) => Promise<void>;
  switchOrganization: (tenantId: string) => Promise<{ ok: boolean; error?: string }>;
}

const authService = AuthorizationService.getInstance();
const defaultTenantId = 'a0000000-0000-0000-0000-000000000001';

// Non-privileged least-privilege persona used when unauthenticated or in restricted read-only preview.
// NEVER defaults to SUPER_ADMIN.
const PREVIEW_PERSONA: ConsultancyUserPersona = {
  id: 'usr-ae-acc-01',
  nameEn: 'Read-Only Preview',
  nameAr: 'معاينة للعرض فقط',
  email: 'preview@gulftax.local',
  avatar: '',
  initials: 'PV',
  role: 'CLIENT_USER',
  roleLabelEn: 'Restricted Read-Only Preview',
  roleLabelAr: 'معاينة محدودة (قراءة فقط)',
  roleCategory: 'EXTERNAL_CLIENT',
  assignedCountry: 'ALL',
  canSelectCountry: true,
  hasFullCountryClientAccess: false,
  assignedClientIds: [],
  permissions: ['dashboard:read', 'reports:read'],
  responsibilitiesEn: ['Inspect consolidated KPI summaries and tax analytics in read-only mode'],
  responsibilitiesAr: ['استعراض المؤشرات والتحليلات الضريبية بوضع القراءة فقط'],
};

const PRIVILEGED_ROLES = new Set<string>([
  'SUPER_ADMIN',
  'COMPANY_ADMIN',
  'CFO',
  'TAX_DIRECTOR',
  'PRACTICE_MANAGER',
]);

function buildSafePreviewWorkspace(lang: 'en' | 'ar', jurCode = 'ALL'): IWorkspaceContext {
  const isAll = jurCode === 'ALL' || jurCode === 'ALL_GCC';
  const curMap: Record<string, WorkspaceCurrencyInfo> = {
    ALL: { isoCode: 'AED', symbol: lang === 'ar' ? 'د.إ' : 'AED', decimalPlaces: 2 },
    ALL_GCC: { isoCode: 'AED', symbol: lang === 'ar' ? 'د.إ' : 'AED', decimalPlaces: 2 },
    UAE: { isoCode: 'AED', symbol: lang === 'ar' ? 'د.إ' : 'AED', decimalPlaces: 2 },
    AE: { isoCode: 'AED', symbol: lang === 'ar' ? 'د.إ' : 'AED', decimalPlaces: 2 },
    SAU: { isoCode: 'SAR', symbol: lang === 'ar' ? 'ر.س' : 'SAR', decimalPlaces: 2 },
    SA: { isoCode: 'SAR', symbol: lang === 'ar' ? 'ر.س' : 'SAR', decimalPlaces: 2 },
    QAT: { isoCode: 'QAR', symbol: lang === 'ar' ? 'ر.ق' : 'QAR', decimalPlaces: 2 },
    QA: { isoCode: 'QAR', symbol: lang === 'ar' ? 'ر.ق' : 'QAR', decimalPlaces: 2 },
    BHR: { isoCode: 'BHD', symbol: lang === 'ar' ? 'د.ب' : 'BHD', decimalPlaces: 3 },
    BH: { isoCode: 'BHD', symbol: lang === 'ar' ? 'د.ب' : 'BHD', decimalPlaces: 3 },
    OMN: { isoCode: 'OMR', symbol: lang === 'ar' ? 'ر.ع' : 'OMR', decimalPlaces: 3 },
    OM: { isoCode: 'OMR', symbol: lang === 'ar' ? 'ر.ع' : 'OMR', decimalPlaces: 3 },
    KWT: { isoCode: 'KWD', symbol: lang === 'ar' ? 'د.ك' : 'KWD', decimalPlaces: 3 },
    KW: { isoCode: 'KWD', symbol: lang === 'ar' ? 'د.ك' : 'KWD', decimalPlaces: 3 },
  };
  const activeCurrency = curMap[jurCode] || curMap.ALL;
  const normalizedCode = isAll ? 'ALL' : jurCode;

  return {
    tenantId: defaultTenantId,
    jurisdictionId: `jur-${normalizedCode.toLowerCase()}`,
    jurisdictionCode: normalizedCode,
    jurisdictionName: isAll ? (lang === 'ar' ? 'جميع دول الخليج' : 'All GCC') : normalizedCode,
    isConsolidatedAllGCC: isAll,
    role: 'AUDITOR',
    isSuperAdmin: false,
    permissions: ['company.read', 'entity.read', 'transaction.read', 'tax.read', 'compliance.read', 'document.read', 'risk.read', 'report.generate'] as PermissionCode[],
    accessibleEntityIds: [],
    defaultCurrency: activeCurrency,
    reportingCurrency: activeCurrency,
    allAuthorizedJurisdictions: [
      { jurisdictionId: 'jur-all', jurisdictionCode: 'ALL', jurisdictionName: 'All GCC', countryName: 'GCC Consolidated', role: 'AUDITOR', currency: curMap.ALL },
      { jurisdictionId: 'jur-uae', jurisdictionCode: 'UAE', jurisdictionName: 'United Arab Emirates', countryName: 'United Arab Emirates', role: 'AUDITOR', currency: curMap.UAE },
      { jurisdictionId: 'jur-sau', jurisdictionCode: 'SAU', jurisdictionName: 'Saudi Arabia', countryName: 'Kingdom of Saudi Arabia', role: 'AUDITOR', currency: curMap.SAU },
      { jurisdictionId: 'jur-qat', jurisdictionCode: 'QAT', jurisdictionName: 'Qatar', countryName: 'State of Qatar', role: 'AUDITOR', currency: curMap.QAT },
      { jurisdictionId: 'jur-bhr', jurisdictionCode: 'BHR', jurisdictionName: 'Bahrain', countryName: 'Kingdom of Bahrain', role: 'AUDITOR', currency: curMap.BHR },
      { jurisdictionId: 'jur-omn', jurisdictionCode: 'OMN', jurisdictionName: 'Oman', countryName: 'Sultanate of Oman', role: 'AUDITOR', currency: curMap.OMN },
      { jurisdictionId: 'jur-kwt', jurisdictionCode: 'KWT', jurisdictionName: 'Kuwait', countryName: 'State of Kuwait', role: 'AUDITOR', currency: curMap.KWT },
    ],
  };
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentLang, setCurrentLang] = useState<'en' | 'ar'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('gcc_tax_lang');
      return saved === 'ar' || saved === 'en' ? saved : 'en';
    }
    return 'en';
  });

  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('gcc_tax_workspace_mode');
      return saved === 'business' || saved === 'practice' ? saved : 'business';
    }
    return 'business';
  });

  const [financialPeriod, setFinancialPeriodState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('gcc_tax_period') || '2026-FY';
    }
    return '2026-FY';
  });

  // Authentication state (memory only — zero token persistence in web storage)
  const [authMode, setAuthMode] = useState<AuthMode>('signed_out');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<UserOrganizationMembership[]>([]);

  // Default strictly to least-privilege preview persona (NEVER SUPER_ADMIN)
  const [currentPersona, setCurrentPersona] = useState<ConsultancyUserPersona>(PREVIEW_PERSONA);
  const [workspace, setWorkspace] = useState<IWorkspaceContext>(() =>
    buildSafePreviewWorkspace(currentLang, 'ALL')
  );

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('gcc_tax_lang', currentLang);
      document.documentElement.lang = currentLang;
      document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    }
  }, [currentLang]);

  const setWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    setWorkspaceModeState(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('gcc_tax_workspace_mode', mode);
      } catch {}
    }
  }, []);

  const setFinancialPeriod = useCallback((period: string) => {
    setFinancialPeriodState(period);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('gcc_tax_period', period);
      } catch {}
    }
  }, []);

  const toggleLang = useCallback(() => {
    setCurrentLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  }, []);

  const isAuthenticated = authMode === 'authenticated' && Boolean(authToken);
  const isRestrictedPreview = authMode === 'restricted_preview';
  const canSwitchPersonas = isAuthenticated && workspace.isSuperAdmin;

  const refreshOrganizations = useCallback(
    async (overrideToken?: string) => {
      const tok = overrideToken || authToken;
      if (!tok) {
        setOrganizations([]);
        return;
      }
      try {
        const res = await fetch('/api/v1/e2e/organizations/mine', {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) return;
        const body = await res.json();
        const orgs = (body?.data?.organizations || []) as UserOrganizationMembership[];
        setOrganizations(orgs);
      } catch {
        // Keep current list on transient network error
      }
    },
    [authToken]
  );

  const completeSignIn = useCallback(
    (session: AuthSessionPayload) => {
      const serverRole = session.user.role as AppRole;
      const isServerSuperAdmin = serverRole === 'SUPER_ADMIN';
      setAuthToken(session.accessToken);
      setRefreshToken(session.refreshToken || null);
      setAuthEmail(session.user.email);
      setAuthMode('authenticated');

      const matchedPersona =
        CONSULTANCY_PERSONAS.find((p) => p.role === serverRole) || {
          ...PREVIEW_PERSONA,
          id: session.user.id,
          nameEn: session.user.fullName,
          nameAr: session.user.fullName,
          email: session.user.email,
          initials: session.user.fullName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || '')
            .join('') || 'U',
          role: serverRole as ConsultancyUserPersona['role'],
          roleLabelEn: serverRole.replace(/_/g, ' '),
          roleLabelAr: serverRole.replace(/_/g, ' '),
          assignedCountry: 'ALL' as const,
          canSelectCountry: true,
          hasFullCountryClientAccess: isServerSuperAdmin,
          permissions: session.user.permissions,
        };

      setCurrentPersona(matchedPersona);

      try {
        const resolved = authService.resolveWorkspaceContext(
          matchedPersona.id,
          defaultTenantId,
          isServerSuperAdmin ? 'ALL' : matchedPersona.assignedCountry
        );
        setWorkspace({
          ...resolved,
          tenantId: session.user.tenantId || resolved.tenantId,
          role: serverRole,
          isSuperAdmin: isServerSuperAdmin,
          permissions: (session.user.permissions as PermissionCode[]) || resolved.permissions,
        });
      } catch {
        const base = buildSafePreviewWorkspace(currentLang, 'ALL');
        setWorkspace({
          ...base,
          tenantId: session.user.tenantId || base.tenantId,
          role: serverRole,
          isSuperAdmin: isServerSuperAdmin,
          permissions: (session.user.permissions as PermissionCode[]) || base.permissions,
        });
      }

      void refreshOrganizations(session.accessToken);
    },
    [currentLang, refreshOrganizations]
  );

  const switchOrganization = useCallback(
    async (tenantId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!authToken) {
        return { ok: false, error: 'Sign in required to switch organizations.' };
      }
      try {
        const res = await fetch('/api/v1/e2e/organizations/switch', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ tenantId }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.data?.accessToken) {
          return {
            ok: false,
            error: body?.error?.message || 'Unable to switch organization.',
          };
        }
        completeSignIn({
          accessToken: body.data.accessToken,
          refreshToken: body.data.refreshToken,
          user: body.data.user,
        });
        if (body.data.tenant?.operatingModel === 'CONSULTANCY') {
          setWorkspaceMode('practice');
        } else if (body.data.tenant?.operatingModel === 'SELF_SERVICE_CORPORATE') {
          setWorkspaceMode('business');
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while switching organization.' };
      }
    },
    [authToken, completeSignIn, setWorkspaceMode]
  );

  const enterRestrictedPreview = useCallback(() => {
    setAuthToken(null);
    setRefreshToken(null);
    setAuthEmail(null);
    setAuthMode('restricted_preview');
    setCurrentPersona(PREVIEW_PERSONA);
    setWorkspace(buildSafePreviewWorkspace(currentLang, 'ALL'));
  }, [currentLang]);

  const signOut = useCallback(async () => {
    if (authToken) {
      await fetch('/api/v1/e2e/auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      }).catch(() => {});
    }
    setAuthToken(null);
    setRefreshToken(null);
    setAuthEmail(null);
    setOrganizations([]);
    setAuthMode('signed_out');
    setCurrentPersona(PREVIEW_PERSONA);
    setWorkspace(buildSafePreviewWorkspace(currentLang, 'ALL'));
  }, [authToken, refreshToken, currentLang]);

  // Prevent privilege escalation in demo/preview or non-admin sessions
  const switchPersona = useCallback(
    (persona: ConsultancyUserPersona): boolean => {
      if (!isAuthenticated) {
        if (PRIVILEGED_ROLES.has(persona.role)) {
          return false;
        }
        return false;
      }
      if (!workspace.isSuperAdmin && PRIVILEGED_ROLES.has(persona.role)) {
        return false;
      }
      setCurrentPersona(persona);
      try {
        const requestedJur = persona.role === 'SUPER_ADMIN' ? 'ALL' : persona.assignedCountry;
        const newWorkspace = authService.resolveWorkspaceContext(persona.id, defaultTenantId, requestedJur);
        setWorkspace(newWorkspace);
      } catch {
        setWorkspace(buildSafePreviewWorkspace(currentLang, persona.assignedCountry));
      }
      return true;
    },
    [isAuthenticated, workspace.isSuperAdmin, currentLang]
  );

  const switchJurisdiction = useCallback(
    async (targetCode: string): Promise<boolean> => {
      if (!isAuthenticated || isRestrictedPreview) {
        setWorkspace(buildSafePreviewWorkspace(currentLang, targetCode));
        return true;
      }
      try {
        const updated = authService.switchWorkspace(
          currentPersona.id,
          workspace.tenantId,
          targetCode,
          workspace.jurisdictionCode
        );
        setWorkspace(updated);
        return true;
      } catch {
        // Safe fallback inside authorized tenant scope only
        const allowed = workspace.allAuthorizedJurisdictions.some(
          (j) => j.jurisdictionCode === targetCode
        );
        if (allowed || workspace.isSuperAdmin) {
          setWorkspace(buildSafePreviewWorkspace(currentLang, targetCode));
          return true;
        }
        return false;
      }
    },
    [isAuthenticated, isRestrictedPreview, currentLang, currentPersona.id, workspace]
  );

  const can = useCallback(
    (permission: PermissionCode): boolean => {
      if (!isAuthenticated) {
        return permission.endsWith('.read');
      }
      if (workspace.isSuperAdmin) return true;
      return workspace.permissions.includes(permission);
    },
    [isAuthenticated, workspace.isSuperAdmin, workspace.permissions]
  );

  const formatMoney = useCallback(
    (amount: number | string, customCurrency?: string): string => {
      const cur = customCurrency || workspace.defaultCurrency.isoCode || 'AED';
      return formatMoneyUtil({
        amount,
        currency: cur,
        locale: currentLang,
        showSymbol: false,
      });
    },
    [workspace.defaultCurrency.isoCode, currentLang]
  );

  const activeOrganization = useMemo(
    () => organizations.find((o) => o.isCurrent) || organizations.find((o) => o.id === workspace.tenantId) || null,
    [organizations, workspace.tenantId]
  );

  const value = useMemo<WorkspaceContextValue>(() => {
    return {
      workspace,
      jurisdictions: workspace.allAuthorizedJurisdictions,
      activeJurisdictionCode: workspace.jurisdictionCode,
      switchJurisdiction,
      can,
      formatMoney,
      isSuperAdmin: isAuthenticated && workspace.isSuperAdmin,
      currentRole: workspace.role,
      currentCurrency: workspace.defaultCurrency,
      currentLang,
      toggleLang,
      currentPersona,
      switchPersona,
      workspaceMode,
      setWorkspaceMode,
      financialPeriod,
      setFinancialPeriod,
      authMode,
      isAuthenticated,
      isRestrictedPreview,
      authToken,
      authEmail,
      completeSignIn,
      enterRestrictedPreview,
      signOut,
      canSwitchPersonas,
      organizations,
      activeOrganization,
      refreshOrganizations,
      switchOrganization,
    };
  }, [
    workspace,
    switchJurisdiction,
    can,
    formatMoney,
    currentLang,
    toggleLang,
    currentPersona,
    switchPersona,
    workspaceMode,
    setWorkspaceMode,
    financialPeriod,
    setFinancialPeriod,
    authMode,
    isAuthenticated,
    isRestrictedPreview,
    authToken,
    authEmail,
    completeSignIn,
    enterRestrictedPreview,
    signOut,
    canSwitchPersonas,
    organizations,
    activeOrganization,
    refreshOrganizations,
    switchOrganization,
  ]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export const useWorkspace = (): WorkspaceContextValue => {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
};
