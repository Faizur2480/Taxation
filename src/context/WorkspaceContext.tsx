import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import {
  WorkspaceContext as IWorkspaceContext,
  AppRole,
  PermissionCode,
  WorkspaceCurrencyInfo,
} from '../../packages/types/src';
import { AuthorizationService } from '../../packages/auth/src/rbac/AuthorizationService';
import { formatMoney as formatMoneyUtil } from '../../packages/transaction-engine/src/services/FinancialFormatter';
import { CompanyEntityService } from '../../packages/company-entity/src/services/CompanyEntityService';
import { LegalEntity } from '../../packages/company-entity/src/types';
import { DEMO_TENANT } from '../../packages/database/src/seed/demoData';
import { ConsultancyUserPersona } from '../types/rbac';
import { WorkspaceMode } from '../types/navigation';
import { CONSULTANCY_PERSONAS } from '../data/consultancyData';
import type { AuthSessionPayload } from '../components/auth/AuthGate';

export type AuthMode = 'signed_out' | 'authenticated' | 'restricted_preview';

export interface SubscriptionEntitlement {
  planTier: string;
  operatingModel: 'CONSULTANCY' | 'SELF_SERVICE_CORPORATE';
  commercialRelationship: 'CONSULTANCY' | 'SAAS_SUBSCRIPTION';
  status: string;
  enabledModules: string[];
  authorizedCountries: string[];
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: string;
  permissions: string[];
  mfaEnabled?: boolean;
}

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

export interface RawE2ELegalEntity {
  id: string;
  tenant_id: string;
  company_id: string;
  company_name?: string;
  country_code: string;
  legal_name_en: string;
  legal_name_ar?: string | null;
  cr_number?: string | null;
  tax_number?: string | null;
  base_currency?: string | null;
  is_free_zone?: number | boolean;
  is_qfzp?: number | boolean;
  certification_status?: string | null;
  status?: string | null;
  entity_type?: string | null;
  created_at?: string;
  updated_at?: string;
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
  // Auth gate state (tokens strictly in JS memory — never localStorage/sessionStorage)
  authMode: AuthMode;
  isRestoringSession: boolean;
  isAuthenticated: boolean;
  isRestrictedPreview: boolean;
  isDemoSession: boolean;
  authToken: string | null;
  authEmail: string | null;
  authUser: AuthUser | null;
  subscriptionEntitlement: SubscriptionEntitlement | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  completeSignIn: (session: AuthSessionPayload) => void;
  enterRestrictedPreview: () => void;
  signOut: (notice?: string) => Promise<void>;
  canSwitchPersonas: boolean;
  // Multi-tenant organization state & switching (real backend session re-issuance)
  organizations: UserOrganizationMembership[];
  activeOrganization: UserOrganizationMembership | null;
  refreshOrganizations: (overrideToken?: string) => Promise<void>;
  switchOrganization: (tenantId: string) => Promise<{ ok: boolean; error?: string }>;
  // Authoritative legal-entity selection (live API when authenticated; preview entities only in restricted_preview)
  entities: LegalEntity[];
  selectedEntity: LegalEntity | null;
  entitiesLoading: boolean;
  entitiesError: string | null;
  selectEntity: (entityOrId: LegalEntity | string) => void;
  refreshEntities: (overrideToken?: string, overrideTenantId?: string) => Promise<void>;
  // Dynamic RBAC effective access (authoritatively resolved by backend)
  effectiveAccess: EffectiveAccessPayload | null;
  effectiveAccessLoading: boolean;
  refreshEffectiveAccess: (overrideToken?: string, overrideCountry?: string) => Promise<void>;
  canAccessModule: (moduleId: string) => boolean;
  canAccessRoute: (route: string) => boolean;
  canPerform: (permissionCode: string) => boolean;
}

export interface EffectiveAccessPayload {
  userId: string;
  tenantId: string;
  countryCode: string;
  isPlatformSuperAdmin: boolean;
  isFirmAdminCountries: string[];
  hasClientDataOverride: boolean;
  roles: Array<{
    assignmentId: string;
    countryCode: string;
    roleId: string;
    roleCode: string;
    roleNameEn: string;
    roleNameAr: string;
    roleType: 'PLATFORM' | 'COUNTRY';
    roleCategory: 'PLATFORM' | 'FIRM' | 'CLIENT';
    scopeType: string;
    source: string;
  }>;
  permissions: string[];
  enabledModules: string[];
  authorizedRoutes: string[];
  clientScope: {
    mode: 'ALL_COUNTRY' | 'ASSIGNED' | 'NONE';
    clientIds: string[];
    engagementIds: string[];
  };
}

const authService = AuthorizationService.getInstance();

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

function getCurrencyMap(lang: 'en' | 'ar'): Record<string, WorkspaceCurrencyInfo> {
  return {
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
}

function buildAuthorizedJurisdictions(lang: 'en' | 'ar', role: AppRole) {
  const curMap = getCurrencyMap(lang);
  return [
    { jurisdictionId: 'jur-all', jurisdictionCode: 'ALL', jurisdictionName: lang === 'ar' ? 'جميع دول الخليج' : 'All GCC', countryName: 'GCC Consolidated', role, currency: curMap.ALL },
    { jurisdictionId: 'jur-uae', jurisdictionCode: 'AE', jurisdictionName: 'United Arab Emirates', countryName: 'United Arab Emirates', role, currency: curMap.AE },
    { jurisdictionId: 'jur-sau', jurisdictionCode: 'SA', jurisdictionName: 'Saudi Arabia', countryName: 'Kingdom of Saudi Arabia', role, currency: curMap.SA },
    { jurisdictionId: 'jur-qat', jurisdictionCode: 'QA', jurisdictionName: 'Qatar', countryName: 'State of Qatar', role, currency: curMap.QA },
    { jurisdictionId: 'jur-bhr', jurisdictionCode: 'BH', jurisdictionName: 'Bahrain', countryName: 'Kingdom of Bahrain', role, currency: curMap.BH },
    { jurisdictionId: 'jur-omn', jurisdictionCode: 'OM', jurisdictionName: 'Oman', countryName: 'Sultanate of Oman', role, currency: curMap.OM },
    { jurisdictionId: 'jur-kwt', jurisdictionCode: 'KW', jurisdictionName: 'Kuwait', countryName: 'State of Kuwait', role, currency: curMap.KW },
  ];
}

function buildSignedOutWorkspace(lang: 'en' | 'ar'): IWorkspaceContext {
  const curMap = getCurrencyMap(lang);
  return {
    tenantId: '',
    jurisdictionId: 'jur-all',
    jurisdictionCode: 'ALL',
    jurisdictionName: lang === 'ar' ? 'جميع دول الخليج' : 'All GCC',
    isConsolidatedAllGCC: true,
    role: 'AUDITOR',
    isSuperAdmin: false,
    permissions: [],
    accessibleEntityIds: [],
    defaultCurrency: curMap.ALL,
    reportingCurrency: curMap.ALL,
    allAuthorizedJurisdictions: buildAuthorizedJurisdictions(lang, 'AUDITOR'),
  };
}

function buildSafePreviewWorkspace(lang: 'en' | 'ar', jurCode = 'ALL'): IWorkspaceContext {
  const isAll = jurCode === 'ALL' || jurCode === 'ALL_GCC';
  const curMap = getCurrencyMap(lang);
  const activeCurrency = curMap[jurCode] || curMap.ALL;
  const normalizedCode = isAll ? 'ALL' : jurCode;

  return {
    tenantId: DEMO_TENANT.id,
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
    allAuthorizedJurisdictions: buildAuthorizedJurisdictions(lang, 'AUDITOR'),
  };
}

function buildAuthenticatedWorkspace(
  lang: 'en' | 'ar',
  tenantId: string,
  role: AppRole,
  permissions: PermissionCode[],
  jurCode = 'ALL',
  accessibleEntityIds: string[] = []
): IWorkspaceContext {
  const isAll = jurCode === 'ALL' || jurCode === 'ALL_GCC';
  const curMap = getCurrencyMap(lang);
  const activeCurrency = curMap[jurCode] || curMap.ALL;
  const normalizedCode = isAll ? 'ALL' : jurCode;

  return {
    tenantId,
    jurisdictionId: `jur-${normalizedCode.toLowerCase()}`,
    jurisdictionCode: normalizedCode,
    jurisdictionName: isAll ? (lang === 'ar' ? 'جميع دول الخليج' : 'All GCC') : normalizedCode,
    isConsolidatedAllGCC: isAll,
    role,
    isSuperAdmin: role === 'SUPER_ADMIN',
    permissions,
    accessibleEntityIds,
    defaultCurrency: activeCurrency,
    reportingCurrency: activeCurrency,
    allAuthorizedJurisdictions: buildAuthorizedJurisdictions(lang, role),
  };
}

function mapE2EEntityToLegalEntity(row: RawE2ELegalEntity): LegalEntity {
  const country = String(row.country_code || 'AE').toUpperCase() as LegalEntity['countryCode'];
  const currency = String(row.base_currency || 'AED').toUpperCase() as NonNullable<LegalEntity['functionalCurrency']>;
  const statusRaw = String(row.status || 'ACTIVE').toUpperCase();
  const status: LegalEntity['status'] =
    statusRaw === 'INACTIVE' || statusRaw === 'SUSPENDED' || statusRaw === 'LIQUIDATING' || statusRaw === 'DRAFT'
      ? (statusRaw as LegalEntity['status'])
      : 'ACTIVE';
  const now = new Date().toISOString();

  return {
    id: row.id,
    tenantId: row.tenant_id,
    companyId: row.company_id,
    entityCode: row.cr_number || row.id.slice(0, 8).toUpperCase(),
    legalNameEn: row.legal_name_en,
    legalNameAr: row.legal_name_ar || row.legal_name_en,
    countryCode: country,
    legalForm: (row.entity_type || 'LLC') as LegalEntity['legalForm'],
    commercialRegistrationNumber: row.cr_number || '',
    crExpiryDate: '',
    functionalCurrency: currency,
    status,
    isFreeZoneEntity: Boolean(row.is_free_zone),
    isQualifyingFreeZonePerson: Boolean(row.is_qfzp),
    taxProfile: {
      isFreeZoneEntity: Boolean(row.is_free_zone),
      isQualifyingFreeZonePerson: Boolean(row.is_qfzp),
      saudiShareholdingPercentage: 0,
      foreignShareholdingPercentage: 0,
      smallBusinessReliefEligible: false,
      isZakatPayer: false,
      transferPricingDocumentationRequired: false,
    },
    taxRegistrations: row.tax_number
      ? [
          {
            id: `reg-vat-${row.id}`,
            legalEntityId: row.id,
            taxType: 'VAT',
            registrationNumber: row.tax_number,
            status: 'ACTIVE',
          },
        ]
      : [],
    branches: [],
    createdAt: row.created_at || now,
    updatedAt: row.updated_at || row.created_at || now,
  };
}

function getEntityPreferenceKey(tenantId: string): string {
  return `gcc_tax_selected_entity:${tenantId}`;
}

function readEntityPreference(tenantId: string): string | null {
  if (!tenantId || typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(getEntityPreferenceKey(tenantId));
  } catch {
    return null;
  }
}

function writeEntityPreference(tenantId: string, entityId: string | null): void {
  if (!tenantId || typeof window === 'undefined') return;
  try {
    if (entityId) {
      localStorage.setItem(getEntityPreferenceKey(tenantId), entityId);
    } else {
      localStorage.removeItem(getEntityPreferenceKey(tenantId));
    }
  } catch {}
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

  // Authentication state (tokens strictly in JS memory — zero web storage persistence)
  const [authMode, setAuthMode] = useState<AuthMode>('signed_out');
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isDemoSession, setIsDemoSession] = useState<boolean>(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<UserOrganizationMembership[]>([]);

  // Authoritative legal-entity selection state
  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [selectedEntity, setSelectedEntity] = useState<LegalEntity | null>(null);
  const [entitiesLoading, setEntitiesLoading] = useState<boolean>(false);
  const [entitiesError, setEntitiesError] = useState<string | null>(null);

  // Authoritative backend RBAC effective access (zero hardcoded frontend role-to-module maps)
  const [effectiveAccess, setEffectiveAccess] = useState<EffectiveAccessPayload | null>(null);
  const [effectiveAccessLoading, setEffectiveAccessLoading] = useState<boolean>(false);

  // Default strictly to least-privilege preview persona (NEVER SUPER_ADMIN)
  const [currentPersona, setCurrentPersona] = useState<ConsultancyUserPersona>(PREVIEW_PERSONA);
  const [workspace, setWorkspace] = useState<IWorkspaceContext>(() =>
    buildSignedOutWorkspace(currentLang)
  );

  // Refs to prevent stale closures in apiFetch and ensure single-flight refresh rotation
  const authTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);
  const authModeRef = useRef<AuthMode>('signed_out');
  const tenantIdRef = useRef<string>('');
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);
  const currentLangRef = useRef<'en' | 'ar'>(currentLang);
  const entityRequestIdRef = useRef<number>(0);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);
  useEffect(() => {
    refreshTokenRef.current = refreshToken;
  }, [refreshToken]);
  useEffect(() => {
    authModeRef.current = authMode;
  }, [authMode]);
  useEffect(() => {
    tenantIdRef.current = workspace.tenantId;
  }, [workspace.tenantId]);
  useEffect(() => {
    currentLangRef.current = currentLang;
  }, [currentLang]);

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

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const clearAllSessionState = useCallback(
    (nextMode: AuthMode, notice?: string) => {
      entityRequestIdRef.current += 1;
      authTokenRef.current = null;
      refreshTokenRef.current = null;
      authModeRef.current = nextMode;
      tenantIdRef.current = nextMode === 'restricted_preview' ? DEMO_TENANT.id : '';
      refreshInFlightRef.current = null;

      setAuthToken(null);
      setRefreshToken(null);
      setAuthEmail(null);
      setAuthUser(null);
      setIsDemoSession(false);
      setOrganizations([]);
      setEntitiesError(null);
      setEntitiesLoading(false);
      setEffectiveAccess(null);
      setEffectiveAccessLoading(false);
      setAuthMode(nextMode);
      setCurrentPersona(PREVIEW_PERSONA);

      if (notice !== undefined) {
        setSessionNotice(notice);
      }

      if (nextMode === 'restricted_preview') {
        const previewEntities = new CompanyEntityService().listEntities(DEMO_TENANT.id);
        setEntities(previewEntities);
        setSelectedEntity(previewEntities[0] || null);
        setWorkspace(buildSafePreviewWorkspace(currentLangRef.current, 'ALL'));
      } else {
        setEntities([]);
        setSelectedEntity(null);
        setWorkspace(buildSignedOutWorkspace(currentLangRef.current));
      }
    },
    []
  );

  const attemptTokenRefresh = useCallback(async (): Promise<string | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const currentRefresh = refreshTokenRef.current;
    const promise = (async (): Promise<string | null> => {
      try {
        const res = await fetch('/api/v1/e2e/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(currentRefresh ? { refreshToken: currentRefresh } : {}),
        });
        if (!res.ok) return null;
        const body = await res.json().catch(() => null);
        const newAccess = body?.data?.accessToken as string | undefined;
        const newRefresh = body?.data?.refreshToken as string | undefined;
        if (!newAccess || !newRefresh) return null;

        authTokenRef.current = newAccess;
        refreshTokenRef.current = newRefresh;
        setAuthToken(newAccess);
        setRefreshToken(newRefresh);
        if (typeof body?.data?.isDemoSession === 'boolean') {
          setIsDemoSession(body.data.isDemoSession);
        }
        if (body?.data?.user?.tenantId) {
          const u = body.data.user;
          setAuthUser({
            id: u.id,
            email: u.email,
            fullName: u.fullName,
            tenantId: u.tenantId,
            role: u.role,
            permissions: Array.isArray(u.permissions) ? u.permissions : [],
            mfaEnabled: Boolean(u.mfaEnabled),
          });
        }
        return newAccess;
      } catch {
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = promise;
    return promise;
  }, []);

  const apiFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(init.headers || {});
      const tok = authTokenRef.current;
      if (tok && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${tok}`);
      }
      const res = await fetch(input, { ...init, credentials: init.credentials ?? 'include', headers });

      if (res.status !== 401 || authModeRef.current !== 'authenticated') {
        return res;
      }

      // Skip refresh recursion on auth endpoints themselves
      if (input.includes('/auth/login') || input.includes('/auth/refresh') || input.includes('/auth/logout')) {
        return res;
      }

      const rotatedToken = await attemptTokenRefresh();
      if (!rotatedToken) {
        const msg =
          currentLangRef.current === 'ar'
            ? 'انتهت صلاحية الجلسة أو تم إلغاؤها. يرجى تسجيل الدخول مرة أخرى.'
            : 'Your session expired or was revoked. Please sign in again.';
        clearAllSessionState('signed_out', msg);
        return res;
      }

      const retryHeaders = new Headers(init.headers || {});
      retryHeaders.set('Authorization', `Bearer ${rotatedToken}`);
      const retryRes = await fetch(input, { ...init, credentials: init.credentials ?? 'include', headers: retryHeaders });
      if (retryRes.status === 401) {
        const msg =
          currentLangRef.current === 'ar'
            ? 'تعذر التحقق من الجلسة. يرجى تسجيل الدخول مرة أخرى.'
            : 'Your session could not be verified. Please sign in again.';
        clearAllSessionState('signed_out', msg);
      }
      return retryRes;
    },
    [attemptTokenRefresh, clearAllSessionState]
  );

  const isAuthenticated = authMode === 'authenticated' && Boolean(authToken) && Boolean(workspace.tenantId);
  const isRestrictedPreview = authMode === 'restricted_preview';
  const canSwitchPersonas = isAuthenticated && workspace.isSuperAdmin;

  const refreshOrganizations = useCallback(
    async (overrideToken?: string) => {
      const tok = overrideToken || authTokenRef.current;
      if (!tok) {
        setOrganizations([]);
        return;
      }
      try {
        const headers: HeadersInit = overrideToken
          ? { Authorization: `Bearer ${overrideToken}` }
          : {};
        const res = overrideToken
          ? await fetch('/api/v1/e2e/organizations/mine', { headers })
          : await apiFetch('/api/v1/e2e/organizations/mine');
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        const orgs = (body?.data?.organizations || []) as UserOrganizationMembership[];
        setOrganizations(orgs);
      } catch {
        // Leave existing list intact on transient failure
      }
    },
    [apiFetch]
  );

  const refreshEntities = useCallback(
    async (overrideToken?: string, overrideTenantId?: string) => {
      if (authModeRef.current === 'restricted_preview' && !overrideToken) {
        const previewEntities = new CompanyEntityService().listEntities(DEMO_TENANT.id);
        setEntities(previewEntities);
        setSelectedEntity((prev) =>
          prev && previewEntities.some((e) => e.id === prev.id)
            ? prev
            : previewEntities[0] || null
        );
        setEntitiesError(null);
        setEntitiesLoading(false);
        return;
      }

      const tok = overrideToken || authTokenRef.current;
      const expectedTenantId = overrideTenantId || tenantIdRef.current;
      if (!tok || !expectedTenantId) {
        setEntities([]);
        setSelectedEntity(null);
        setEntitiesError(null);
        setEntitiesLoading(false);
        return;
      }

      const reqId = ++entityRequestIdRef.current;
      setEntitiesLoading(true);
      setEntitiesError(null);

      try {
        const res = overrideToken
          ? await fetch('/api/v1/e2e/entities', {
              headers: { Authorization: `Bearer ${overrideToken}` },
            })
          : await apiFetch('/api/v1/e2e/entities');

        if (reqId !== entityRequestIdRef.current) return;

        if (res.status === 403) {
          setEntities([]);
          setSelectedEntity(null);
          setEntitiesError(
            currentLangRef.current === 'ar'
              ? 'لا تملك صلاحية عرض الكيانات القانونية.'
              : 'Your role does not have permission to view legal entities.'
          );
          return;
        }
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          setEntitiesError(
            errBody?.error?.message ||
              (currentLangRef.current === 'ar'
                ? 'تعذر تحميل الكيانات القانونية.'
                : 'Unable to load legal entities.')
          );
          return;
        }

        const body = await res.json().catch(() => null);
        const rows = Array.isArray(body?.data) ? (body.data as RawE2ELegalEntity[]) : [];
        // Enforce client-side sanity check against active tenantId (backend remains authoritative)
        const tenantRows = rows.filter((r) => !r.tenant_id || r.tenant_id === expectedTenantId);
        const mapped = tenantRows.map(mapE2EEntityToLegalEntity);
        setEntities(mapped);

        // Revalidate persisted UI preference against freshly authorized entities
        const savedEntityId = readEntityPreference(expectedTenantId);
        setSelectedEntity((prev) => {
          if (savedEntityId) {
            const matchedSaved = mapped.find((e) => e.id === savedEntityId);
            if (matchedSaved) return matchedSaved;
          }
          if (prev && prev.tenantId === expectedTenantId) {
            const matchedPrev = mapped.find((e) => e.id === prev.id);
            if (matchedPrev) return matchedPrev;
          }
          const next = mapped[0] || null;
          writeEntityPreference(expectedTenantId, next ? next.id : null);
          return next;
        });

        setWorkspace((prev) =>
          prev.tenantId === expectedTenantId
            ? { ...prev, accessibleEntityIds: mapped.map((e) => e.id) }
            : prev
        );
      } catch {
        if (reqId !== entityRequestIdRef.current) return;
        setEntitiesError(
          currentLangRef.current === 'ar'
            ? 'تعذر الاتصال بخادم الكيانات القانونية.'
            : 'Network error while loading legal entities.'
        );
      } finally {
        if (reqId === entityRequestIdRef.current) {
          setEntitiesLoading(false);
        }
      }
    },
    [apiFetch]
  );

  const selectEntity = useCallback((entityOrId: LegalEntity | string) => {
    const id = typeof entityOrId === 'string' ? entityOrId : entityOrId.id;
    setEntities((currentList) => {
      const match = currentList.find((e) => e.id === id);
      if (match) {
        setSelectedEntity(match);
        if (authModeRef.current === 'authenticated' && tenantIdRef.current) {
          writeEntityPreference(tenantIdRef.current, match.id);
        }
      }
      return currentList;
    });
  }, []);

  const refreshEffectiveAccess = useCallback(
    async (overrideToken?: string, overrideCountry?: string) => {
      if (authModeRef.current === 'restricted_preview' && !overrideToken) {
        setEffectiveAccess(null);
        setEffectiveAccessLoading(false);
        return;
      }
      const tok = overrideToken || authTokenRef.current;
      if (!tok) {
        setEffectiveAccess(null);
        setEffectiveAccessLoading(false);
        return;
      }
      setEffectiveAccessLoading(true);
      try {
        const cc = overrideCountry || workspace.jurisdictionCode || 'ALL';
        const qs = `?countryCode=${encodeURIComponent(cc)}`;
        const res = overrideToken
          ? await fetch(`/api/v1/e2e/rbac/effective-access${qs}`, {
              headers: { Authorization: `Bearer ${overrideToken}` },
            })
          : await apiFetch(`/api/v1/e2e/rbac/effective-access${qs}`);
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        if (body?.success && body?.data) {
          setEffectiveAccess(body.data as EffectiveAccessPayload);
        }
      } catch {
        // Keep previous effective access state intact on transient network error
      } finally {
        setEffectiveAccessLoading(false);
      }
    },
    [apiFetch, workspace.jurisdictionCode]
  );

  const canAccessModule = useCallback(
    (moduleId: string): boolean => {
      if (authMode === 'signed_out') return false;
      if (isRestrictedPreview) return true;
      if (!effectiveAccess) return false;
      return effectiveAccess.enabledModules.includes(moduleId);
    },
    [authMode, isRestrictedPreview, effectiveAccess]
  );

  const canAccessRoute = useCallback(
    (route: string): boolean => {
      if (authMode === 'signed_out') return false;
      if (isRestrictedPreview) return route !== 'settings';
      if (route === 'dashboard' || route === 'design-system') return true;
      if (!effectiveAccess) return false;
      if (route === 'settings') {
        return (
          effectiveAccess.isPlatformSuperAdmin ||
          effectiveAccess.isFirmAdminCountries.length > 0 ||
          effectiveAccess.permissions.includes('roles.read') ||
          effectiveAccess.permissions.includes('users.read') ||
          effectiveAccess.authorizedRoutes.includes('settings')
        );
      }
      return effectiveAccess.authorizedRoutes.includes(route);
    },
    [authMode, isRestrictedPreview, effectiveAccess]
  );

  const canPerform = useCallback(
    (permissionCode: string): boolean => {
      if (authMode === 'signed_out') return false;
      if (isRestrictedPreview) return permissionCode.endsWith('.read');
      if (!effectiveAccess) return false;
      return effectiveAccess.permissions.includes(permissionCode);
    },
    [authMode, isRestrictedPreview, effectiveAccess]
  );

  const completeSignIn = useCallback(
    (session: AuthSessionPayload) => {
      // Reject missing token or missing/invalid tenant context strictly (no demo fallback in live mode)
      const token = String(session?.accessToken || '').trim();
      const serverTenantId = String(session?.user?.tenantId || '').trim();
      if (!token || !serverTenantId) {
        const msg =
          currentLangRef.current === 'ar'
            ? 'استجابة الجلسة تفتقر إلى معرّف المؤسسة أو الرمز.'
            : 'Session rejected: missing authoritative tenant context or access token.';
        clearAllSessionState('signed_out', msg);
        return;
      }

      const serverRole = session.user.role as AppRole;
      const serverPermissions = Array.isArray(session.user.permissions)
        ? (session.user.permissions as PermissionCode[])
        : [];
      const isServerSuperAdmin = serverRole === 'SUPER_ADMIN';
      const demoFlag = Boolean(session.isDemoSession);

      // Clear any stale state from prior account/preview BEFORE populating new tenant session
      entityRequestIdRef.current += 1;
      setOrganizations([]);
      setEntities([]);
      setSelectedEntity(null);
      setEntitiesError(null);
      setSessionNotice(null);

      authTokenRef.current = token;
      refreshTokenRef.current = session.refreshToken || null;
      authModeRef.current = 'authenticated';
      tenantIdRef.current = serverTenantId;

      setAuthToken(token);
      setRefreshToken(session.refreshToken || null);
      setAuthEmail(session.user.email);
      setIsDemoSession(demoFlag);
      setAuthUser({
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.fullName,
        tenantId: serverTenantId,
        role: serverRole,
        permissions: serverPermissions,
      });
      setAuthMode('authenticated');

      const matchedPersona: ConsultancyUserPersona =
        CONSULTANCY_PERSONAS.find((p) => p.role === serverRole)
          ? {
              ...CONSULTANCY_PERSONAS.find((p) => p.role === serverRole)!,
              id: session.user.id,
              nameEn: session.user.fullName,
              nameAr: session.user.fullName,
              email: session.user.email,
              initials:
                session.user.fullName
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('') || 'U',
              assignedClientIds: [],
              permissions: serverPermissions,
            }
          : {
              ...PREVIEW_PERSONA,
              id: session.user.id,
              nameEn: session.user.fullName,
              nameAr: session.user.fullName,
              email: session.user.email,
              initials:
                session.user.fullName
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('') || 'U',
              role: serverRole as ConsultancyUserPersona['role'],
              roleLabelEn: serverRole.replace(/_/g, ' '),
              roleLabelAr: serverRole.replace(/_/g, ' '),
              assignedCountry: 'ALL',
              canSelectCountry: true,
              hasFullCountryClientAccess: isServerSuperAdmin,
              permissions: serverPermissions,
            };

      const initialCountry = session.demoCountryCode || 'ALL';
      setCurrentPersona(matchedPersona);
      setWorkspace(
        buildAuthenticatedWorkspace(
          currentLangRef.current,
          serverTenantId,
          serverRole,
          serverPermissions,
          initialCountry,
          []
        )
      );

      void refreshOrganizations(token);
      void refreshEntities(token, serverTenantId);
      void refreshEffectiveAccess(token, initialCountry);
    },
    [clearAllSessionState, refreshOrganizations, refreshEntities, refreshEffectiveAccess]
  );

  const switchOrganization = useCallback(
    async (tenantId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!authTokenRef.current) {
        return { ok: false, error: 'Sign in required to switch organizations.' };
      }
      try {
        const res = await apiFetch('/api/v1/e2e/organizations/switch', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ tenantId }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.data?.accessToken || !body?.data?.user?.tenantId) {
          return {
            ok: false,
            error: body?.error?.message || 'Unable to switch organization.',
          };
        }
        completeSignIn({
          accessToken: body.data.accessToken,
          refreshToken: body.data.refreshToken,
          isDemoSession: Boolean(body.data.isDemoSession ?? isDemoSession),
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
    [apiFetch, completeSignIn, isDemoSession, setWorkspaceMode]
  );

  const enterRestrictedPreview = useCallback(() => {
    clearAllSessionState('restricted_preview', undefined);
    setSessionNotice(null);
  }, [clearAllSessionState]);

  const signOut = useCallback(
    async (notice?: string) => {
      const tok = authTokenRef.current;
      const rft = refreshTokenRef.current;
      if (tok) {
        await fetch('/api/v1/e2e/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${tok}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(rft ? { refreshToken: rft } : {}),
        }).catch(() => {});
      }
      clearAllSessionState('signed_out', notice ?? undefined);
    },
    [clearAllSessionState]
  );

  // Prevent privilege escalation in demo/preview or non-admin sessions
  const switchPersona = useCallback(
    (persona: ConsultancyUserPersona): boolean => {
      if (!isAuthenticated || !workspace.tenantId) {
        return false;
      }
      if (!workspace.isSuperAdmin && PRIVILEGED_ROLES.has(persona.role)) {
        return false;
      }
      setCurrentPersona(persona);
      try {
        const requestedJur = persona.role === 'SUPER_ADMIN' ? 'ALL' : persona.assignedCountry;
        const newWorkspace = authService.resolveWorkspaceContext(
          persona.id,
          workspace.tenantId,
          requestedJur
        );
        setWorkspace({
          ...newWorkspace,
          tenantId: workspace.tenantId,
        });
      } catch {
        setWorkspace((prev) =>
          buildAuthenticatedWorkspace(
            currentLangRef.current,
            prev.tenantId,
            prev.role,
            prev.permissions,
            persona.assignedCountry,
            prev.accessibleEntityIds
          )
        );
      }
      return true;
    },
    [isAuthenticated, workspace.isSuperAdmin, workspace.tenantId]
  );

  const switchJurisdiction = useCallback(
    async (targetCode: string): Promise<boolean> => {
      if (isRestrictedPreview) {
        setWorkspace(buildSafePreviewWorkspace(currentLangRef.current, targetCode));
        return true;
      }
      if (!isAuthenticated || !workspace.tenantId) {
        return false;
      }
      const allowedCodes = new Set(['ALL', 'ALL_GCC', 'AE', 'UAE', 'SA', 'SAU', 'QA', 'QAT', 'BH', 'BHR', 'OM', 'OMN', 'KW', 'KWT']);
      if (!allowedCodes.has(targetCode.toUpperCase())) {
        return false;
      }
      const normalized =
        targetCode === 'UAE'
          ? 'AE'
          : targetCode === 'SAU'
            ? 'SA'
            : targetCode === 'QAT'
              ? 'QA'
              : targetCode === 'BHR'
                ? 'BH'
                : targetCode === 'OMN'
                  ? 'OM'
                  : targetCode === 'KWT'
                    ? 'KW'
                    : targetCode === 'ALL_GCC'
                      ? 'ALL'
                      : targetCode;

      setWorkspace((prev) =>
        buildAuthenticatedWorkspace(
          currentLangRef.current,
          prev.tenantId,
          prev.role,
          prev.permissions,
          normalized,
          prev.accessibleEntityIds
        )
      );
      void refreshEffectiveAccess(undefined, normalized);
      return true;
    },
    [isAuthenticated, isRestrictedPreview, workspace.tenantId, refreshEffectiveAccess]
  );

  const can = useCallback(
    (permission: PermissionCode): boolean => {
      if (authMode === 'signed_out') {
        return false;
      }
      if (isRestrictedPreview) {
        return permission.endsWith('.read');
      }
      if (!isAuthenticated) {
        return false;
      }
      if (workspace.isSuperAdmin) return true;
      return workspace.permissions.includes(permission);
    },
    [authMode, isRestrictedPreview, isAuthenticated, workspace.isSuperAdmin, workspace.permissions]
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

  // Restore authenticated session strictly once on initial mount via HttpOnly refresh cookie
  const completeSignInRef = useRef(completeSignIn);
  completeSignInRef.current = completeSignIn;
  const hasRestoredRef = useRef(false);

  useEffect(() => {
    if (hasRestoredRef.current) return;
    hasRestoredRef.current = true;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/v1/e2e/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (!active || !res.ok) return;
        const body = await res.json().catch(() => null);
        const token = body?.data?.accessToken as string | undefined;
        const refresh = body?.data?.refreshToken as string | undefined;
        const user = body?.data?.user;
        if (token && user?.tenantId) {
          completeSignInRef.current({
            accessToken: token,
            refreshToken: refresh,
            isDemoSession: Boolean(body?.data?.isDemoSession),
            user,
          });
        }
      } catch {
        // No active cookie session; remain signed_out
      } finally {
        if (active) {
          setIsRestoringSession(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const activeOrganization = useMemo(() => {
    if (!workspace.tenantId) return null;
    return (
      organizations.find((o) => o.id === workspace.tenantId) ||
      organizations.find((o) => o.isCurrent && o.id === workspace.tenantId) ||
      null
    );
  }, [organizations, workspace.tenantId]);

  const subscriptionEntitlement = useMemo<SubscriptionEntitlement | null>(() => {
    if (!isAuthenticated || !workspace.tenantId) return null;
    const opModel = activeOrganization?.operatingModel || 'SELF_SERVICE_CORPORATE';
    return {
      planTier: activeOrganization?.subscriptionTier || 'STARTER',
      operatingModel: opModel,
      commercialRelationship: opModel === 'CONSULTANCY' ? 'CONSULTANCY' : 'SAAS_SUBSCRIPTION',
      status: activeOrganization?.status || 'ACTIVE',
      enabledModules: effectiveAccess?.enabledModules || [],
      authorizedCountries: workspace.allAuthorizedJurisdictions.map((j) => j.jurisdictionCode),
    };
  }, [isAuthenticated, workspace.tenantId, workspace.allAuthorizedJurisdictions, activeOrganization, effectiveAccess]);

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
      isRestoringSession,
      isAuthenticated,
      isRestrictedPreview,
      isDemoSession,
      authToken,
      authEmail,
      authUser,
      subscriptionEntitlement,
      sessionNotice,
      clearSessionNotice,
      apiFetch,
      completeSignIn,
      enterRestrictedPreview,
      signOut,
      canSwitchPersonas,
      organizations,
      activeOrganization,
      refreshOrganizations,
      switchOrganization,
      entities,
      selectedEntity,
      entitiesLoading,
      entitiesError,
      selectEntity,
      refreshEntities,
      effectiveAccess,
      effectiveAccessLoading,
      refreshEffectiveAccess,
      canAccessModule,
      canAccessRoute,
      canPerform,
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
    isRestoringSession,
    isAuthenticated,
    isRestrictedPreview,
    isDemoSession,
    authToken,
    authEmail,
    authUser,
    subscriptionEntitlement,
    sessionNotice,
    clearSessionNotice,
    apiFetch,
    completeSignIn,
    enterRestrictedPreview,
    signOut,
    canSwitchPersonas,
    organizations,
    activeOrganization,
    refreshOrganizations,
    switchOrganization,
    entities,
    selectedEntity,
    entitiesLoading,
    entitiesError,
    selectEntity,
    refreshEntities,
    effectiveAccess,
    effectiveAccessLoading,
    refreshEffectiveAccess,
    canAccessModule,
    canAccessRoute,
    canPerform,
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
