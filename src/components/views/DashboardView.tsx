import React, { useState, useMemo, useEffect, useCallback, useRef, useId } from 'react';
import {
  Scale,
  CheckCircle2,
  Calendar,
  TrendingUp,
  MapPin,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Lock,
  Plus,
  ArrowRight,
  ArrowUp,
  BarChart3,
  ArrowUpDown,
  X,
  ExternalLink,
  Search,
  RefreshCw,
  FlaskConical,
  Building2,
} from 'lucide-react';
import { EChartsWrapper } from '../charts/EChartsWrapper';
import { MetricDrillDownModal } from '../drilldown/MetricDrillDownModal';
import { Sparkline } from '../dashboard/Sparkline';
import { CreateTaxTaskModal, NewTaxTaskInput } from '../dashboard/CreateTaxTaskModal';
import { CountryFlagIcon, CountryDisplay } from '../country';
import { LiveAnalyticsBand, LiveRangeFilter } from '../dashboard/LiveAnalyticsBand';
import {
  CommandCenterService,
  DrillDownRecord,
} from '../../services/commandCenterService';
import { AccountingEngine } from '../../../packages/accounting-core/src';
import { DEMO_TENANT } from '../../../packages/database/src/seed/demoData';
import { OrganizationTenant, AppRoute } from '../../types/navigation';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { COLOR_TOKENS, getChartPalette } from '../../../packages/design-system/src/tokens/colors';
import { useWorkspace } from '../../context/WorkspaceContext';
import { GCCCountry } from '../../types/architecture';
import * as echarts from 'echarts';

interface DashboardViewProps {
  currentOrg: OrganizationTenant | null;
  selectedEntity: LegalEntity | null;
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  onNavigate: (route: AppRoute) => void;
  currentLang: Language;
}

type TrendRange = '6M' | '12M' | 'YTD' | 'FY';
type ActionFilter = 'ALL' | 'PENDING' | 'HIGH_PRIORITY';
type ActionSortKey = 'dueDate' | 'entity' | 'status';

interface PriorityActionRecord {
  id: string;
  actionEn: string;
  actionAr: string;
  entityEn: string;
  entityAr: string;
  jurisdiction: GCCCountry | 'ALL';
  dueDate: string;
  dueDateDisplayEn: string;
  dueDateDisplayAr: string;
  ownerName: string;
  ownerInitials: string;
  avatarBg: string;
  accentColor: string;
  status: 'PENDING' | 'HIGH_PRIORITY';
  targetRoute: AppRoute;
  summaryEn: string;
  summaryAr: string;
}

interface ControlCheckState {
  id: string;
  labelEn: string;
  labelAr: string;
  status: 'healthy' | 'warning' | 'unverified';
  badgeEn: string;
  badgeAr: string;
  detailEn: string;
  detailAr: string;
}

interface LiveDashboardSummary {
  generatedAt: string;
  source: string;
  tenantId: string;
  jurisdictionFilter: string;
  entityCount: number;
  scopedEntityCount: number;
  selectedEntity: {
    id: string;
    legalNameEn: string;
    countryCode: string;
    baseCurrency: string;
    certificationStatus: string;
  } | null;
  transactionsCount: number | null;
  postedTransactionsCount: number | null;
  documentsCount: number | null;
  pendingApprovalsCount: number | null;
  dueIn7DaysCount: number | null;
  openObligationsCount: number | null;
  overdueObligationsCount: number | null;
  openRisksCount: number | null;
  taxExposureByCurrency: Array<{
    currency: string;
    vat: string;
    wht: string;
    total: string;
    calculationCount: number;
    postedCalculationCount: number;
  }>;
  jurisdictionBreakdown: Array<{
    countryCode: string;
    currency: string;
    entityCount: number;
    transactionCount: number;
    openObligations: number;
    taxExposure: string;
  }>;
  reconciliation: {
    legalEntityId: string;
    currency: string;
    status: 'RECONCILED' | 'VARIANCE_DETECTED';
    glNetVat: string;
    taxEngineNetVat: string;
    vatVariance: string;
    whtVariance: string;
    balanced: boolean;
  } | null;
  priorityActions: Array<{
    id: string;
    kind: 'APPROVAL' | 'OBLIGATION';
    jurisdiction: string;
    entityId: string;
    entityName: string;
    title: string;
    status: string;
    dueDate: string | null;
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
    routeTarget: string;
  }>;
  auditIntegrity: {
    valid: boolean;
    checkedEvents: number;
    brokenAtId: string | null;
  } | null;
  unavailableMetrics: string[];
}

const JURISDICTION_COLOR_INDEX: Record<string, number> = {
  AE: 0,
  SA: 1,
  QA: 2,
  BH: 3,
  OM: 4,
  KW: 5,
};

const JURISDICTION_NAME: Record<string, { en: string; ar: string }> = {
  AE: { en: 'UAE', ar: 'الإمارات' },
  SA: { en: 'KSA', ar: 'السعودية' },
  QA: { en: 'Qatar', ar: 'قطر' },
  BH: { en: 'Bahrain', ar: 'البحرين' },
  OM: { en: 'Oman', ar: 'عُمان' },
  KW: { en: 'Kuwait', ar: 'الكويت' },
};

// Preview-only reference series (NEVER used when isAuthenticated === true)
const REFERENCE_MONTHS = [
  'Jan\n2026', 'Feb\n2026', 'Mar\n2026', 'Apr\n2026', 'May\n2026', 'Jun\n2026',
  'Jul\n2026', 'Aug\n2026', 'Sep\n2026', 'Oct\n2026', 'Nov\n2026', 'Dec\n2026',
];

const REFERENCE_TREND_AED_M = {
  cit: [10.1, 11.2, 12.3, 11.8, 13.5, 13.1, 12.9, 14.8, 13.6, 13.9, 14.3, 14.5],
  vat: [6.5, 7.4, 8.0, 7.6, 8.4, 8.5, 8.2, 9.0, 8.6, 9.1, 9.4, 9.8],
  wht: [3.6, 4.0, 4.4, 4.1, 4.5, 4.6, 4.7, 5.0, 4.8, 5.2, 5.4, 5.6],
  zakat: [1.3, 1.4, 1.5, 1.4, 1.6, 1.6, 1.7, 1.8, 1.9, 2.0, 2.1, 2.2],
};

const REFERENCE_JURISDICTIONS: Array<{
  code: GCCCountry;
  labelEn: string;
  labelAr: string;
  valueM: number;
  colorIndex: number;
}> = [
  { code: 'AE', labelEn: 'UAE', labelAr: 'الإمارات', valueM: 5.12, colorIndex: 0 },
  { code: 'SA', labelEn: 'KSA', labelAr: 'السعودية', valueM: 3.47, colorIndex: 1 },
  { code: 'QA', labelEn: 'Qatar', labelAr: 'قطر', valueM: 1.68, colorIndex: 2 },
  { code: 'BH', labelEn: 'Bahrain', labelAr: 'البحرين', valueM: 0.92, colorIndex: 3 },
  { code: 'OM', labelEn: 'Oman', labelAr: 'عُمان', valueM: 0.71, colorIndex: 4 },
  { code: 'KW', labelEn: 'Kuwait', labelAr: 'الكويت', valueM: 0.54, colorIndex: 5 },
];

const REFERENCE_PRIORITY_ACTIONS: PriorityActionRecord[] = [
  {
    id: 'ACT-01',
    actionEn: 'VAT Return Review',
    actionAr: 'مراجعة إقرار ضريبة القيمة المضافة',
    entityEn: 'Gulf Holdings UAE',
    entityAr: 'مجموعة الخليج الإمارات',
    jurisdiction: 'AE',
    dueDate: '2026-12-22',
    dueDateDisplayEn: 'Dec 22, 2026',
    dueDateDisplayAr: '٢٢ ديسمبر ٢٠٢٦',
    ownerName: 'Faizur Chaudhry',
    ownerInitials: 'FC',
    avatarBg: COLOR_TOKENS.brand.primary,
    accentColor: COLOR_TOKENS.palette.light.warning,
    status: 'PENDING',
    targetRoute: 'tax-vat',
    summaryEn: 'Quarterly FTA EmaraTax VAT return reconciliation and reverse-charge input check prior to sign-off.',
    summaryAr: 'مطابقة إقرار ضريبة القيمة المضافة الربعي والتحقق من آلية الاحتساب العكسي قبل الاعتماد.',
  },
  {
    id: 'ACT-02',
    actionEn: 'Corporate Tax Provision',
    actionAr: 'مخصص ضريبة دخل الشركات',
    entityEn: 'Gulf Holdings KSA',
    entityAr: 'مجموعة الخليج السعودية',
    jurisdiction: 'SA',
    dueDate: '2026-12-24',
    dueDateDisplayEn: 'Dec 24, 2026',
    dueDateDisplayAr: '٢٤ ديسمبر ٢٠٢٦',
    ownerName: 'Amina Malik',
    ownerInitials: 'AM',
    avatarBg: COLOR_TOKENS.sidebar.light.surface,
    accentColor: COLOR_TOKENS.palette.light.error,
    status: 'HIGH_PRIORITY',
    targetRoute: 'tax-cit',
    summaryEn: 'Hybrid CIT (20%) and Zakat (2.5%) provision calculation requiring Tax Director review and journal posting.',
    summaryAr: 'احتساب المخصص المختلط لضريبة الشركات (20%) والزكاة (2.5%) بانتظار مراجعة مدير الضرائب.',
  },
  {
    id: 'ACT-03',
    actionEn: 'Intercompany WHT Validation',
    actionAr: 'التحقق من ضريبة الاستقطاع بين الشركات',
    entityEn: 'Gulf Holdings Group',
    entityAr: 'مجموعة الخليج القابضة',
    jurisdiction: 'ALL',
    dueDate: '2026-12-25',
    dueDateDisplayEn: 'Dec 25, 2026',
    dueDateDisplayAr: '٢٥ ديسمبر ٢٠٢٦',
    ownerName: 'Sara Khan',
    ownerInitials: 'SK',
    avatarBg: COLOR_TOKENS.brand.primaryHover,
    accentColor: COLOR_TOKENS.palette.light.info,
    status: 'PENDING',
    targetRoute: 'tax-wht',
    summaryEn: 'Validate cross-border management fee treaty relief certificates across UAE, KSA, and Qatar entities.',
    summaryAr: 'التحقق من شهادات الإعفاء بموجب الاتفاقيات الضريبية لرسوم الإدارة العابرة للحدود.',
  },
];

function formatDisplayDate(isoDate: string): { en: string; ar: string } {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return { en: isoDate, ar: isoDate };
  }
  return {
    en: parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    ar: parsed.toLocaleDateString('ar-AE', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentOrg,
  selectedEntity,
  selectedCountry = 'ALL',
  onSelectCountry,
  onNavigate,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isDark } = useTheme();
  const {
    workspace,
    currentPersona,
    authToken,
    isAuthenticated,
    isRestrictedPreview,
    isDemoSession,
    financialPeriod,
    apiFetch,
    entities,
    entitiesLoading,
    entitiesError,
    refreshEntities,
  } = useWorkspace();

  const [trendRange, setTrendRange] = useState<TrendRange>('12M');
  const [liveRange, setLiveRange] = useState<LiveRangeFilter>('ALL');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('ALL');
  const [actionSearch, setActionSearch] = useState<string>('');
  const [sortKey, setSortKey] = useState<ActionSortKey>('dueDate');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [previewActions, setPreviewActions] = useState<PriorityActionRecord[]>(REFERENCE_PRIORITY_ACTIONS);
  const [selectedAction, setSelectedAction] = useState<PriorityActionRecord | null>(null);
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const previousDrawerFocusRef = useRef<HTMLElement | null>(null);
  const drawerTitleId = useId();

  useEffect(() => {
    if (!selectedAction) return;
    previousDrawerFocusRef.current = document.activeElement as HTMLElement | null;
    const container = drawerRef.current;

    const getFocusable = () =>
      container
        ? Array.from(
            container.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null)
        : [];

    const initial = getFocusable();
    if (initial.length > 0) initial[0].focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedAction(null);
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousDrawerFocusRef.current?.focus();
    };
  }, [selectedAction]);

  // Authoritative persisted backend state (used whenever isAuthenticated === true)
  const [liveSummary, setLiveSummary] = useState<LiveDashboardSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState<number>(0);

  const loadLiveSummary = useCallback(async () => {
    if (!isAuthenticated) {
      setLiveSummary(null);
      setSummaryError(null);
      setSummaryLoading(false);
      return;
    }

    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const params = new URLSearchParams();
      if (selectedEntity?.id) {
        params.set('legalEntityId', selectedEntity.id);
      }
      if (selectedCountry && selectedCountry !== 'ALL') {
        params.set('jurisdiction', selectedCountry);
      }
      const query = params.toString();
      const res = await apiFetch(`/api/v1/e2e/dashboard/summary${query ? `?${query}` : ''}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success || !body?.data) {
        setLiveSummary(null);
        setSummaryError(
          body?.error?.message ||
            (isArabic
              ? 'تعذر تحميل مؤشرات لوحة القيادة من الخادم.'
              : 'Unable to load dashboard metrics from the server.')
        );
        return;
      }
      setLiveSummary(body.data as LiveDashboardSummary);
    } catch {
      setLiveSummary(null);
      setSummaryError(
        isArabic
          ? 'حدث خطأ في الشبكة أثناء تحميل البيانات.'
          : 'Network error while loading persisted dashboard metrics.'
      );
    } finally {
      setSummaryLoading(false);
    }
  }, [isAuthenticated, selectedEntity?.id, selectedCountry, apiFetch, isArabic]);

  useEffect(() => {
    if (!isAuthenticated) {
      setLiveSummary(null);
      setSummaryError(null);
      setSummaryLoading(false);
      return;
    }
    void loadLiveSummary();
  }, [isAuthenticated, selectedEntity?.id, selectedCountry, workspace.tenantId, reloadSeq, loadLiveSummary]);

  // Preview-only drill-down catalog
  const service = useMemo(() => new CommandCenterService(), []);
  const drillData = useMemo(() => {
    if (!isRestrictedPreview) return null;
    const orgId = currentOrg?.id || DEMO_TENANT.id;
    return service.getCommandCenterData(orgId, selectedEntity?.id, selectedCountry, 'AED');
  }, [isRestrictedPreview, service, currentOrg?.id, selectedEntity?.id, selectedCountry]);
  const [isDrillDownOpen, setIsDrillDownOpen] = useState(false);
  const [activeDrillDownRecord, setActiveDrillDownRecord] = useState<DrillDownRecord | null>(null);
  const [activeMetricLabel, setActiveMetricLabel] = useState('Tax Exposure');

  const handleCreateTask = (input: NewTaxTaskInput) => {
    const ownerName = currentPersona?.nameEn?.trim() || 'Preview User';
    const dates = formatDisplayDate(input.dueDate);
    const titleLower = input.title.toLowerCase();
    const targetRoute: AppRoute = titleLower.includes('vat')
      ? 'tax-vat'
      : titleLower.includes('cit') || titleLower.includes('corporate')
        ? 'tax-cit'
        : titleLower.includes('wht') || titleLower.includes('withholding')
          ? 'tax-wht'
          : 'compliance';

    const newRecord: PriorityActionRecord = {
      id: `ACT-${Date.now()}`,
      actionEn: input.title,
      actionAr: input.title,
      entityEn: input.entity,
      entityAr: input.entity,
      jurisdiction: input.jurisdiction,
      dueDate: input.dueDate,
      dueDateDisplayEn: dates.en,
      dueDateDisplayAr: dates.ar,
      ownerName,
      ownerInitials: getInitials(ownerName),
      avatarBg: COLOR_TOKENS.brand.primary,
      accentColor: input.priority === 'HIGH_PRIORITY' ? COLOR_TOKENS.palette.light.error : COLOR_TOKENS.palette.light.warning,
      status: input.priority,
      targetRoute,
      summaryEn: input.description || `Created in read-only preview session for ${input.entity} (${input.jurisdiction}).`,
      summaryAr: input.description || `تم الإنشاء ضمن جلسة المعاينة للكيان ${input.entity} (${input.jurisdiction}).`,
    };
    setPreviewActions((prev) => [newRecord, ...prev]);
  };

  // Convert live backend priority actions into table records
  const liveActionRecords = useMemo<PriorityActionRecord[]>(() => {
    if (!liveSummary) return [];
    return liveSummary.priorityActions.map((item) => {
      const hasDue = Boolean(item.dueDate);
      const formatted = hasDue ? formatDisplayDate(item.dueDate!) : { en: 'No due date', ar: 'بدون تاريخ استحقاق' };
      const isHigh = item.priority === 'CRITICAL' || item.priority === 'HIGH';
      const jur = (['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].includes(item.jurisdiction)
        ? item.jurisdiction
        : 'ALL') as GCCCountry | 'ALL';
      const ownerLabel =
        item.kind === 'APPROVAL'
          ? isArabic
            ? 'قائمة الموافقات'
            : 'Workflow Queue'
          : isArabic
            ? 'الامتثال'
            : 'Compliance';
      return {
        id: item.id,
        actionEn: item.title,
        actionAr: item.title,
        entityEn: item.entityName,
        entityAr: item.entityName,
        jurisdiction: jur,
        dueDate: item.dueDate || '9999-12-31',
        dueDateDisplayEn: formatted.en,
        dueDateDisplayAr: formatted.ar,
        ownerName: ownerLabel,
        ownerInitials: item.kind === 'APPROVAL' ? 'WF' : 'CM',
        avatarBg: item.kind === 'APPROVAL' ? COLOR_TOKENS.brand.primary : COLOR_TOKENS.palette.light.success,
        accentColor: isHigh ? COLOR_TOKENS.palette.light.error : COLOR_TOKENS.palette.light.warning,
        status: isHigh ? 'HIGH_PRIORITY' : 'PENDING',
        targetRoute: (item.routeTarget as AppRoute) || 'live-workflow',
        summaryEn: `Persisted ${item.kind.toLowerCase()} record (${item.status}) for ${item.entityName}.`,
        summaryAr: `سجل محفوظ في قاعدة البيانات (${item.status}) للكيان ${item.entityName}.`,
      };
    });
  }, [liveSummary, isArabic]);

  const activeActions = isAuthenticated ? liveActionRecords : previewActions;

  const addedPreviewActions = useMemo(
    () => previewActions.filter((a) => !REFERENCE_PRIORITY_ACTIONS.some((ref) => ref.id === a.id)),
    [previewActions]
  );

  // Real Control Health verification
  const [controlHealth, setControlHealth] = useState<ControlCheckState[]>([]);

  useEffect(() => {
    let active = true;
    const verifyControls = async () => {
      let vaultState: ControlCheckState = {
        id: 'vault',
        labelEn: 'Document Vault Encrypted',
        labelAr: 'خزينة المستندات مشفرة',
        status: 'unverified',
        badgeEn: 'Unverified',
        badgeAr: 'غير مؤكد',
        detailEn: 'Unable to reach /readiness probe.',
        detailAr: 'تعذر الوصول لنقطة فحص الجاهزية.',
      };

      let mfaState: ControlCheckState = {
        id: 'mfa',
        labelEn: 'Identity & Auth Posture',
        labelAr: 'إعدادات المصادقة',
        status: 'warning',
        badgeEn: 'Not Verified',
        badgeAr: 'غير مؤكد',
        detailEn: 'Requires authenticated session.',
        detailAr: 'يتطلب جلسة موثقة.',
      };

      try {
        const readyRes = await fetch('/readiness');
        const readyBody = await readyRes.json().catch(() => null);
        const encStatus = String(readyBody?.checks?.vaultEncryptionAtRest || '');
        if (encStatus === 'AES_256_GCM_ENABLED') {
          vaultState = {
            ...vaultState,
            status: 'healthy',
            badgeEn: 'Healthy',
            badgeAr: 'سليم',
            detailEn: 'AES-256-GCM encryption key verified via /readiness.',
            detailAr: 'تم التحقق من تشفير AES-256-GCM عبر الخادم.',
          };
        } else if (encStatus.includes('UNCONFIGURED')) {
          vaultState = {
            ...vaultState,
            status: 'warning',
            badgeEn: 'Key Missing',
            badgeAr: 'مفتاح غير مهيأ',
            detailEn: 'VAULT_ENCRYPTION_KEY is not configured in this environment.',
            detailAr: 'متغير VAULT_ENCRYPTION_KEY غير مهيأ في هذه البيئة.',
          };
        } else if (encStatus.includes('INVALID')) {
          vaultState = {
            ...vaultState,
            status: 'warning',
            badgeEn: 'Invalid Key',
            badgeAr: 'مفتاح غير صالح',
            detailEn: 'VAULT_ENCRYPTION_KEY failed validation check.',
            detailAr: 'فشل التحقق من صحة مفتاح تشفير الخزينة.',
          };
        }

        const oidcMode = String(readyBody?.checks?.oidcSso || '');
        if (isAuthenticated) {
          mfaState = {
            ...mfaState,
            status: oidcMode && oidcMode !== 'LOCAL_NATIVE_ONLY' ? 'healthy' : 'warning',
            badgeEn: oidcMode && oidcMode !== 'LOCAL_NATIVE_ONLY' ? 'SSO Active' : 'Local Auth',
            badgeAr: oidcMode && oidcMode !== 'LOCAL_NATIVE_ONLY' ? 'نشط' : 'محلي',
            detailEn: `Authenticated via RS256. Identity mode: ${oidcMode || 'LOCAL'}.`,
            detailAr: 'تم التحقق عبر RS256.',
          };
        }
      } catch {
        // Leave unverified
      }

      // Segregation of Duties / Ledger Reconciliation
      let sodState: ControlCheckState = {
        id: 'sod',
        labelEn: 'GL & Tax Reconciliation',
        labelAr: 'مطابقة الأستاذ العام والضرائب',
        status: 'unverified',
        badgeEn: 'Unavailable',
        badgeAr: 'غير متاح',
        detailEn: 'Select an authorized entity with report permission to verify.',
        detailAr: 'اختر كياناً مصرحاً به للتحقق من المطابقة.',
      };

      if (isAuthenticated) {
        if (liveSummary?.reconciliation) {
          const recon = liveSummary.reconciliation;
          sodState = {
            ...sodState,
            status: recon.balanced ? 'healthy' : 'warning',
            badgeEn: recon.balanced ? 'Reconciled' : 'Variance',
            badgeAr: recon.balanced ? 'متطابق' : 'فرق',
            detailEn: recon.balanced
              ? `GL matches Tax Engine (${recon.currency} 0.00 variance).`
              : `VAT variance: ${recon.currency} ${recon.vatVariance}, WHT variance: ${recon.currency} ${recon.whtVariance}.`,
            detailAr: recon.balanced
              ? 'الأستاذ العام مطابق لمحرك الضرائب.'
              : 'تم رصد فرق بين الأستاذ العام ومحرك الضرائب.',
          };
        }
      } else if (isRestrictedPreview) {
        try {
          const engine = AccountingEngine.getInstance();
          const tb = engine.getTrialBalance(DEMO_TENANT.id, { currency: 'AED' });
          sodState = {
            ...sodState,
            status: tb.isBalanced ? 'healthy' : 'warning',
            badgeEn: tb.isBalanced ? 'Preview Balanced' : 'Variance',
            badgeAr: tb.isBalanced ? 'متوازن (معاينة)' : 'فرق',
            detailEn: 'Synthetic preview trial balance check only.',
            detailAr: 'فحص ميزان المراجعة التجريبي في وضع المعاينة فقط.',
          };
        } catch {
          // keep unverified
        }
      }

      // Cryptographic Audit Chain
      let auditState: ControlCheckState = {
        id: 'audit',
        labelEn: 'Audit Chain Verified',
        labelAr: 'سلسلة التدقيق موثقة',
        status: 'unverified',
        badgeEn: isAuthenticated ? 'Unavailable' : 'Sign In Required',
        badgeAr: isAuthenticated ? 'غير متاح' : 'يتطلب الدخول',
        detailEn: isAuthenticated
          ? 'Audit verification requires audit.read permission.'
          : 'Sign in with verified credentials to verify SHA-256 audit chain.',
        detailAr: isAuthenticated
          ? 'يتطلب التحقق صلاحية قراءة التدقيق.'
          : 'سجّل الدخول لتشغيل التحقق الحي من سلسلة التدقيق.',
      };

      if (isAuthenticated && liveSummary?.auditIntegrity) {
        const ai = liveSummary.auditIntegrity;
        auditState = {
          ...auditState,
          status: ai.valid ? 'healthy' : 'warning',
          badgeEn: ai.valid ? 'Healthy' : 'Tamper Alert',
          badgeAr: ai.valid ? 'سليم' : 'تنبيه سلامة',
          detailEn: ai.valid
            ? `Hash chain intact (${ai.checkedEvents} events verified).`
            : `Hash chain mismatch detected at entry ${ai.brokenAtId ?? 'unknown'}.`,
          detailAr: ai.valid
            ? 'سلسلة التجزئة سليمة وموثقة.'
            : 'تم رصد خلل في سلسلة التدقيق.',
        };
      } else if (isAuthenticated && authToken && !liveSummary && !summaryLoading) {
        try {
          const auditRes = await apiFetch('/api/v1/e2e/audit/verify');
          const auditBody = await auditRes.json().catch(() => null);
          if (auditRes.ok && auditBody?.data?.valid === true) {
            auditState = {
              ...auditState,
              status: 'healthy',
              badgeEn: 'Healthy',
              badgeAr: 'سليم',
              detailEn: `Hash chain intact (${auditBody.data.checkedEvents ?? 0} entries checked).`,
              detailAr: 'سلسلة التجزئة سليمة وموثقة.',
            };
          } else if (auditRes.ok && auditBody?.data?.valid === false) {
            auditState = {
              ...auditState,
              status: 'warning',
              badgeEn: 'Tamper Alert',
              badgeAr: 'تنبيه سلامة',
              detailEn: 'Audit hash chain verification reported a mismatch.',
              detailAr: 'تم رصد خلل في سلسلة التدقيق.',
            };
          }
        } catch {
          // keep unavailable
        }
      }

      if (active) {
        setControlHealth([mfaState, sodState, auditState, vaultState]);
      }
    };

    void verifyControls();
    return () => {
      active = false;
    };
  }, [isAuthenticated, isRestrictedPreview, authToken, apiFetch, liveSummary, summaryLoading]);

  // Preview-only chart slice
  const chartSlice = useMemo(() => {
    const startIdx = trendRange === '6M' ? 6 : 0;
    const endIdx = trendRange === 'YTD' ? 11 : 12;
    return {
      months: REFERENCE_MONTHS.slice(startIdx, endIdx),
      cit: REFERENCE_TREND_AED_M.cit.slice(startIdx, endIdx),
      vat: REFERENCE_TREND_AED_M.vat.slice(startIdx, endIdx),
      wht: REFERENCE_TREND_AED_M.wht.slice(startIdx, endIdx),
      zakat: REFERENCE_TREND_AED_M.zakat.slice(startIdx, endIdx),
    };
  }, [trendRange]);

  const chartPalette = getChartPalette(isDark);
  const categoricalPalette = isDark
    ? COLOR_TOKENS.charts.dark.categorical
    : COLOR_TOKENS.charts.light.categorical;

  const taxExposureTrendOption: echarts.EChartsOption = useMemo(() => {
    const axisColor = chartPalette.axis;
    const gridColor = chartPalette.grid;
    const axisLineColor = chartPalette.axisLine;

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: chartPalette.tooltipBg,
        borderColor: chartPalette.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: chartPalette.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 20,
        textStyle: { color: isDark ? COLOR_TOKENS.palette.dark.secondaryText : COLOR_TOKENS.palette.light.primaryText, fontSize: 12, fontWeight: 500 },
      },
      grid: { left: 16, right: 16, top: 38, bottom: 12, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: chartSlice.months,
        axisLine: { lineStyle: { color: axisLineColor } },
        axisTick: { show: false },
        axisLabel: { color: axisColor, fontSize: 10.5, lineHeight: 14, margin: 10 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 20,
        interval: 5,
        name: isArabic ? 'درهم (مليون)' : 'AED (Millions)',
        nameLocation: 'middle',
        nameGap: 36,
        nameTextStyle: { color: axisColor, fontSize: 11, fontWeight: 500 },
        axisLabel: { color: axisColor, fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: gridColor, type: 'solid' } },
      },
      series: [
        { name: 'CIT', type: 'line', data: chartSlice.cit, smooth: true, symbol: 'circle', symbolSize: 6.5, itemStyle: { color: chartPalette.primary }, lineStyle: { width: 2.25, color: chartPalette.primary } },
        { name: 'VAT', type: 'line', data: chartSlice.vat, smooth: true, symbol: 'circle', symbolSize: 6.5, itemStyle: { color: chartPalette.secondary }, lineStyle: { width: 2.25, color: chartPalette.secondary } },
        { name: 'WHT', type: 'line', data: chartSlice.wht, smooth: true, symbol: 'circle', symbolSize: 6.5, itemStyle: { color: chartPalette.green }, lineStyle: { width: 2.25, color: chartPalette.green } },
        { name: 'Zakat', type: 'line', data: chartSlice.zakat, smooth: true, symbol: 'circle', symbolSize: 6.5, itemStyle: { color: chartPalette.purple }, lineStyle: { width: 2.25, color: chartPalette.purple } },
      ],
    };
  }, [chartSlice, isDark, isArabic, chartPalette]);

  // Filter & sort Priority Actions table
  const visibleActions = useMemo(() => {
    let list = [...activeActions];
    if (!isAuthenticated && selectedCountry && selectedCountry !== 'ALL') {
      list = list.filter((a) => a.jurisdiction === selectedCountry || a.jurisdiction === 'ALL');
    }
    if (actionFilter !== 'ALL') {
      list = list.filter((a) => a.status === actionFilter);
    }
    const query = actionSearch.trim().toLowerCase();
    if (query) {
      list = list.filter(
        (a) =>
          a.actionEn.toLowerCase().includes(query) ||
          a.actionAr.toLowerCase().includes(query) ||
          a.entityEn.toLowerCase().includes(query) ||
          a.entityAr.toLowerCase().includes(query) ||
          a.ownerName.toLowerCase().includes(query)
      );
    }
    list.sort((a, b) => {
      const dir = sortAsc ? 1 : -1;
      if (sortKey === 'dueDate') return a.dueDate.localeCompare(b.dueDate) * dir;
      if (sortKey === 'entity') return a.entityEn.localeCompare(b.entityEn) * dir;
      return a.status.localeCompare(b.status) * dir;
    });
    return list;
  }, [activeActions, isAuthenticated, selectedCountry, actionFilter, actionSearch, sortKey, sortAsc]);

  const toggleSort = (key: ActionSortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const maxPreviewJurM = Math.max(...REFERENCE_JURISDICTIONS.map((j) => j.valueM));

  const openDrillDown = (recordId: string, label: string) => {
    if (!isRestrictedPreview || !drillData) {
      onNavigate('live-workflow');
      return;
    }
    const rec = drillData.drillDownCatalog.find((r) => r.id === recordId) || drillData.drillDownCatalog[0];
    setActiveDrillDownRecord(rec);
    setActiveMetricLabel(label);
    setIsDrillDownOpen(true);
  };

  // Derive preview Tax Exposure mathematically from REFERENCE_JURISDICTIONS so KPI matches bars
  const previewScopedExposureM = useMemo(() => {
    const rows =
      selectedCountry && selectedCountry !== 'ALL'
        ? REFERENCE_JURISDICTIONS.filter((j) => j.code === selectedCountry)
        : REFERENCE_JURISDICTIONS;
    return rows.reduce((sum, j) => sum + j.valueM, 0);
  }, [selectedCountry]);

  // KPI display values (STRICTLY distinguishing Unavailable vs Zero vs Real Value)
  const primaryExposure = liveSummary?.taxExposureByCurrency?.[0] || null;
  const kpiTaxExposureValue = isAuthenticated
    ? summaryLoading
      ? '—'
      : liveSummary?.unavailableMetrics.includes('taxExposureByCurrency')
        ? isArabic
          ? 'غير متاح'
          : 'Unavailable'
        : primaryExposure
          ? `${primaryExposure.currency} ${primaryExposure.total}`
          : liveSummary
            ? `${selectedEntity?.functionalCurrency || 'AED'} 0.00`
            : '—'
    : `AED ${previewScopedExposureM.toFixed(2)}M`;

  const kpiTaxExposureSub = isAuthenticated
    ? liveSummary?.unavailableMetrics.includes('taxExposureByCurrency')
      ? isArabic
        ? 'يتطلب صلاحية القراءة'
        : 'Permission required'
      : primaryExposure
        ? `${primaryExposure.calculationCount} ${isArabic ? 'احتساب ضريبي' : 'tax calc(s)'}${
            (liveSummary?.taxExposureByCurrency.length || 0) > 1
              ? ` · +${(liveSummary!.taxExposureByCurrency.length - 1)} ${isArabic ? 'عملة' : 'currency'}`
              : ''
          }`
        : isArabic
          ? 'لا توجد احتسابات محفوظة'
          : '0 calculated exposures'
    : isArabic
      ? 'بيانات معاينة افتراضية'
      : 'Preview reference data';

  const kpiPendingValue = isAuthenticated
    ? summaryLoading
      ? '—'
      : liveSummary?.pendingApprovalsCount === null || liveSummary?.pendingApprovalsCount === undefined
        ? isArabic
          ? 'غير متاح'
          : 'Unavailable'
        : String(liveSummary.pendingApprovalsCount).padStart(2, '0')
    : String(8 + addedPreviewActions.length).padStart(2, '0');

  const kpiDueSoonValue = isAuthenticated
    ? summaryLoading
      ? '—'
      : liveSummary?.dueIn7DaysCount === null || liveSummary?.dueIn7DaysCount === undefined
        ? isArabic
          ? 'غير متاح'
          : 'Unavailable'
        : String(liveSummary.dueIn7DaysCount).padStart(2, '0')
    : String(3 + addedPreviewActions.filter((a) => {
        const refMs = new Date('2026-12-22T00:00:00Z').getTime();
        const dueMs = new Date(`${a.dueDate}T00:00:00Z`).getTime();
        if (Number.isNaN(dueMs)) return false;
        const diffDays = (dueMs - refMs) / 86400000;
        return diffDays >= 0 && diffDays <= 7;
      }).length).padStart(2, '0');

  const kpiReconValue = isAuthenticated
    ? summaryLoading
      ? '—'
      : liveSummary?.reconciliation
        ? liveSummary.reconciliation.balanced
          ? isArabic
            ? 'متطابق'
            : 'Balanced'
          : isArabic
            ? 'فرق'
            : 'Variance'
        : isArabic
          ? 'غير متاح'
          : 'Unavailable'
    : '98.6%';

  const kpiReconSub = isAuthenticated
    ? liveSummary?.reconciliation
      ? `${liveSummary.reconciliation.currency} ${liveSummary.reconciliation.vatVariance} ${isArabic ? 'فرق الضريبة' : 'VAT var'}`
      : !selectedEntity
        ? isArabic
          ? 'اختر كياناً قانونياً'
          : 'Select an entity'
        : isArabic
          ? 'يتطلب صلاحية التقارير'
          : 'Requires report access'
    : isArabic
      ? 'بيانات معاينة'
      : 'Preview metric';

  const maxLiveExposure = useMemo(() => {
    const vals = (liveSummary?.jurisdictionBreakdown || []).map((j) => Number(j.taxExposure) || 0);
    return Math.max(1, ...vals);
  }, [liveSummary]);

  return (
    <div className="space-y-5">
      {/* Explicit Demo Session / Restricted Preview Banner */}
      {isAuthenticated && isDemoSession && (
        <div
          data-testid="dashboard-demo-banner"
          className="rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--status-warning-fg)]"
        >
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isArabic
                ? 'جلسة تجريبية موثقة: البيانات المعروضة تُقرأ مباشرة من قاعدة SQLite التجريبية المعزولة.'
                : 'Authenticated Demo Session: metrics below are read from the isolated synthetic demo tenant in SQLite.'}
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase">{workspace.role}</span>
        </div>
      )}

      {isRestrictedPreview && (
        <div className="rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--status-warning-fg)]">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isArabic
                ? 'وضع المعاينة للعرض فقط: الأرقام المعروضة بيانات مرجعية افتراضية ولا تمثل حسابات حية.'
                : 'Read-Only Preview Mode: headline figures, trend chart, and jurisdiction bars use synthetic reference data.'}
            </span>
          </div>
        </div>
      )}

      {/* Polite live announcement for async dashboard updates */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {isAuthenticated && summaryLoading
          ? isArabic
            ? 'جارٍ تحديث بيانات لوحة القيادة...'
            : 'Refreshing dashboard metrics...'
          : ''}
      </div>

      {/* Error / Retry Banner for live API */}
      {isAuthenticated && summaryError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--status-critical-fg)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{summaryError}</span>
          </div>
          <button
            type="button"
            onClick={() => setReloadSeq((n) => n + 1)}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md border border-[var(--status-critical-border)] bg-[var(--surface)] text-[var(--status-critical-fg)] font-medium hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>{isArabic ? 'إعادة المحاولة' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Entity Loading / Error / Zero-Entity States in Authenticated Mode */}
      {isAuthenticated && entitiesError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--status-warning-fg)]"
        >
          <span>{entitiesError}</span>
          <button
            type="button"
            onClick={() => void refreshEntities()}
            className="inline-flex items-center gap-1 text-xs font-semibold underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
          >
            {isArabic ? 'إعادة تحميل الكيانات' : 'Reload entities'}
          </button>
        </div>
      )}

      {isAuthenticated && !entitiesLoading && !entitiesError && entities.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Building2 className="w-5 h-5 text-[var(--brand-gold)] shrink-0" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                {isArabic ? 'لا توجد كيانات قانونية مخصصة لهذا الحساب' : 'No legal entities provisioned for this account'}
              </div>
              <div className="text-xs text-[var(--color-text-secondary)]">
                {isArabic
                  ? 'أضف كياناً قانونياً من إدارة المؤسسة أو سير العمل المباشر لبدء العمليات المالية والضريبية.'
                  : 'Create or assign a legal entity in Organization Management or Live Workflow to populate entity-scoped metrics.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('companies')}
            className="h-9 px-3.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            {isArabic ? 'إدارة المؤسسة' : 'Manage Organizations'}
          </button>
        </div>
      )}

      {/* Heading Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <nav
            aria-label={isArabic ? 'مسار التنقل' : 'Breadcrumb'}
            className="flex items-center gap-1.5 text-[12px] text-[var(--color-text-muted)]"
          >
            <span>{isArabic ? 'الرئيسية' : 'Home'}</span>
            <span aria-hidden="true">&gt;</span>
            <span className="text-[var(--color-text-secondary)] font-medium">
              {isArabic ? 'نظرة عامة' : 'Overview'}
            </span>
          </nav>

          <h1 className="font-display text-[28px] sm:text-[32px] leading-tight font-bold tracking-tight text-[var(--color-text-primary)]">
            {isArabic ? 'مركز القيادة المالية والضريبية' : 'Finance & Tax Command Center'}
          </h1>

          <p className="text-[14px] text-[var(--color-text-secondary)]">
            {isAuthenticated
              ? selectedEntity
                ? `${isArabic ? 'الكيان النشط:' : 'Active entity:'} ${isArabic && selectedEntity.legalNameAr ? selectedEntity.legalNameAr : selectedEntity.legalNameEn} (${selectedEntity.countryCode} · ${selectedEntity.functionalCurrency || 'AED'})`
                : isArabic
                  ? `عرض موحد للمؤسسة (${liveSummary?.scopedEntityCount ?? entities.length} كيانات مصرح بها)`
                  : `Tenant-wide view across ${liveSummary?.scopedEntityCount ?? entities.length} authorized legal entity(ies)`
              : isArabic
                ? 'رؤى فورية. امتثال متكامل. ثقة أكبر.'
                : 'Real-time insights. Complete compliance. Greater confidence.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setReloadSeq((n) => n + 1)}
              disabled={summaryLoading}
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--color-text-secondary)] text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${summaryLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isArabic ? 'تحديث' : 'Refresh'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isAuthenticated) {
                onNavigate('live-workflow');
              } else {
                setIsCreateTaskModalOpen(true);
              }
            }}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-[8px] bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] text-white text-[13px] font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>
              {isAuthenticated
                ? isArabic
                  ? 'فتح سير العمل المباشر'
                  : 'Open live workflow'
                : isArabic
                  ? 'إنشاء مهمة ضريبية'
                  : 'Create tax task'}
            </span>
          </button>
        </div>
      </div>

      {/* Band 1: 4 Executive KPI Cards */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        aria-busy={isAuthenticated && summaryLoading ? 'true' : 'false'}
      >
        {/* KPI 1: Tax Exposure */}
        <button
          type="button"
          onClick={() => openDrillDown('DD-EXP-001', 'Consolidated Tax Exposure')}
          className="text-start bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xl px-4 py-4 shadow-[var(--shadow-small)] transition-all cursor-pointer flex items-center gap-3.5"
        >
          <div className="w-12 h-12 rounded-full bg-[var(--brand-gold-tint)] text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)] flex items-center justify-center shrink-0">
            <Scale className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-[var(--color-text-secondary)] truncate">
              {isArabic ? 'التعرض الضريبي' : 'Tax exposure'}
            </div>
            {isAuthenticated && summaryLoading ? (
              <div className="h-6 w-28 rounded bg-[var(--surface-muted)] animate-pulse my-1" aria-hidden="true" />
            ) : (
              <div className="font-display text-[20px] font-bold text-[var(--color-text-primary)] tabular-nums leading-snug tracking-tight truncate">
                {kpiTaxExposureValue}
              </div>
            )}
            <div className="text-[11.5px] mt-0.5 text-[var(--color-text-muted)] truncate">
              {kpiTaxExposureSub}
            </div>
          </div>
        </button>

        {/* KPI 2: Pending Approvals */}
        {(() => {
          const isUnavailable =
            isAuthenticated &&
            !summaryLoading &&
            (liveSummary?.pendingApprovalsCount === null || liveSummary?.pendingApprovalsCount === undefined);
          return (
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? 'live-workflow' : 'workflows')}
              className="text-start bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xl px-4 py-4 shadow-[var(--shadow-small)] transition-all cursor-pointer flex items-center gap-3"
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                  isUnavailable
                    ? 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)]'
                    : 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                }`}
              >
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-[var(--color-text-secondary)] truncate">
                  {isArabic ? 'الموافقات المعلقة' : 'Pending approvals'}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    {isAuthenticated && summaryLoading ? (
                      <div className="h-6 w-14 rounded bg-[var(--surface-muted)] animate-pulse my-1" aria-hidden="true" />
                    ) : (
                      <div className="font-display text-[22px] font-bold text-[var(--color-text-primary)] tabular-nums leading-snug truncate">
                        {kpiPendingValue}
                      </div>
                    )}
                    <div className="text-[11.5px] mt-0.5 text-[var(--color-text-muted)] truncate">
                      {isAuthenticated
                        ? liveSummary?.pendingApprovalsCount === null
                          ? isArabic
                            ? 'يتطلب صلاحية سير العمل'
                            : 'Requires workflow.read'
                          : isArabic
                            ? 'من جدول سير العمل'
                            : 'From persisted workflows'
                        : isArabic
                          ? 'بيانات معاينة'
                          : 'Preview reference'}
                    </div>
                  </div>
                  {isRestrictedPreview && <Sparkline color={chartPalette.green} variant="green" />}
                </div>
              </div>
            </button>
          );
        })()}

        {/* KPI 3: Due in 7 days */}
        {(() => {
          const isUnavailable =
            isAuthenticated &&
            !summaryLoading &&
            (liveSummary?.dueIn7DaysCount === null || liveSummary?.dueIn7DaysCount === undefined);
          return (
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? 'live-workflow' : 'compliance')}
              className="text-start bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xl px-4 py-4 shadow-[var(--shadow-small)] transition-all cursor-pointer flex items-center gap-3"
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                  isUnavailable
                    ? 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)]'
                    : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                }`}
              >
                <Calendar className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-[var(--color-text-secondary)] truncate">
                  {isArabic ? 'مستحق خلال ٧ أيام' : 'Due in 7 days'}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    {isAuthenticated && summaryLoading ? (
                      <div className="h-6 w-14 rounded bg-[var(--surface-muted)] animate-pulse my-1" aria-hidden="true" />
                    ) : (
                      <div className="font-display text-[22px] font-bold text-[var(--color-text-primary)] tabular-nums leading-snug truncate">
                        {kpiDueSoonValue}
                      </div>
                    )}
                    <div className="text-[11.5px] mt-0.5 text-[var(--color-text-muted)] truncate">
                      {isAuthenticated
                        ? liveSummary?.overdueObligationsCount !== null && liveSummary?.overdueObligationsCount !== undefined
                          ? `${liveSummary.overdueObligationsCount} ${isArabic ? 'متأخر' : 'overdue'} · ${liveSummary.openObligationsCount ?? 0} ${isArabic ? 'مفتوح' : 'open'}`
                          : isArabic
                            ? 'غير متاح لهذا الدور'
                            : 'Unavailable for role'
                        : isArabic
                          ? 'بيانات معاينة'
                          : 'Preview reference'}
                    </div>
                  </div>
                  {isRestrictedPreview && <Sparkline color={chartPalette.warning} variant="amber" />}
                </div>
              </div>
            </button>
          );
        })()}

        {/* KPI 4: Reconciliation (reflects real Variance / Balanced / Unavailable state) */}
        {(() => {
          const reconTone = isAuthenticated
            ? summaryLoading || !liveSummary?.reconciliation
              ? 'neutral'
              : liveSummary.reconciliation.balanced
                ? 'success'
                : 'critical'
            : 'success';
          const iconClasses =
            reconTone === 'critical'
              ? 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)]'
              : reconTone === 'neutral'
                ? 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)]'
                : 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]';
          return (
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? 'live-workflow' : 'accounting')}
              className="text-start bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xl px-4 py-4 shadow-[var(--shadow-small)] transition-all cursor-pointer flex items-center gap-3"
            >
              <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${iconClasses}`}>
                {reconTone === 'critical' ? (
                  <AlertTriangle className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <TrendingUp className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-[var(--color-text-secondary)] truncate">
                  {isArabic ? 'المطابقة' : 'Reconciliation'}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    {isAuthenticated && summaryLoading ? (
                      <div className="h-6 w-20 rounded bg-[var(--surface-muted)] animate-pulse my-1" aria-hidden="true" />
                    ) : (
                      <div className="font-display text-[22px] font-bold text-[var(--color-text-primary)] tabular-nums leading-snug truncate">
                        {kpiReconValue}
                      </div>
                    )}
                    <div className="flex items-center gap-1 text-[11.5px] mt-0.5 text-[var(--color-text-muted)] truncate">
                      {isRestrictedPreview && <ArrowUp className="w-3 h-3 text-[var(--color-success)]" aria-hidden="true" />}
                      <span>{kpiReconSub}</span>
                    </div>
                  </div>
                  {isRestrictedPreview && <Sparkline color={chartPalette.green} variant="teal" />}
                </div>
              </div>
            </button>
          );
        })()}
      </div>

      {/* Band 2: Tax Exposure Trend (65%) + Jurisdiction Exposure (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-4 items-stretch">
        {/* Left Card: Live Persisted Activity Summary OR Preview Historical Trend Chart */}
        <section className="min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 shadow-[var(--shadow-small)] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--color-accent-primary)]" aria-hidden="true" />
              <h2 className="font-display text-[16px] font-bold text-[var(--color-text-primary)]">
                {isAuthenticated
                  ? isArabic
                    ? 'ملخص النشاط المحاسبي والضريبي'
                    : 'Persisted Ledger & Tax Activity'
                  : isArabic
                    ? 'اتجاه التعرض الضريبي (معاينة)'
                    : 'Tax Exposure Trend (Preview)'}
              </h2>
            </div>

            {isRestrictedPreview && (
              <div className="flex items-center gap-2">
                <div
                  role="tablist"
                  aria-label={isArabic ? 'الفترة الزمنية للرسم' : 'Chart range filter'}
                  className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5"
                >
                  {(['6M', '12M', 'YTD', 'FY'] as TrendRange[]).map((rng) => {
                    const active = trendRange === rng;
                    return (
                      <button
                        key={rng}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTrendRange(rng)}
                        className={`px-3 py-1 rounded-md text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[var(--brand-gold)] text-white shadow-xs'
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {rng}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-mono text-[var(--color-text-muted)]">{financialPeriod}</span>
              </div>
            )}
          </div>

          {isAuthenticated ? (
            <LiveAnalyticsBand
              summary={liveSummary}
              loading={summaryLoading}
              isArabic={isArabic}
              rangeFilter={liveRange}
              onRangeChange={setLiveRange}
            />
          ) : (
            <div className="flex-1 min-h-[260px]">
              <EChartsWrapper
                option={taxExposureTrendOption}
                height={264}
                ariaLabel="Tax Exposure Trend preview multi-line chart"
                isRTL={isArabic}
              />
            </div>
          )}
        </section>

        {/* Right Card: Jurisdiction Exposure */}
        <section className="min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 shadow-[var(--shadow-small)] flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[var(--color-accent-primary)]" aria-hidden="true" />
              <h2 className="font-display text-[16px] font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'التعرض حسب الدولة' : 'Jurisdiction Exposure'}
              </h2>
            </div>
            {selectedCountry !== 'ALL' && onSelectCountry && (
              <button
                type="button"
                onClick={() => onSelectCountry('ALL')}
                className="text-[11px] font-medium text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)] hover:underline cursor-pointer"
              >
                {isArabic ? 'عرض الكل' : 'Show all'}
              </button>
            )}
          </div>

          {isAuthenticated ? (
            <div className="flex-1 flex flex-col justify-start gap-3 py-1">
              {summaryLoading ? (
                <div className="space-y-3 py-2" aria-busy="true">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="h-3.5 w-full rounded bg-[var(--surface-muted)] animate-pulse" />
                      <div className="h-2.5 w-full rounded bg-[var(--surface-muted)] animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : !liveSummary || liveSummary.jurisdictionBreakdown.length === 0 ? (
                <div className="text-xs text-[var(--color-text-muted)] py-8 text-center border border-dashed border-[var(--border)] rounded-lg px-4">
                  {isArabic
                    ? 'لا توجد كيانات أو بيانات ضريبية ضمن هذا النطاق.'
                    : 'No authorized entities or calculated exposures match this scope.'}
                </div>
              ) : (
                liveSummary.jurisdictionBreakdown.map((jur) => {
                  const val = Number(jur.taxExposure) || 0;
                  const pct = val > 0 ? Math.max(4, Math.min(100, Math.round((val / maxLiveExposure) * 100))) : 0;
                  const code = jur.countryCode as GCCCountry;
                  const meta = JURISDICTION_NAME[jur.countryCode] || { en: jur.countryCode, ar: jur.countryCode };
                  const colorIdx = JURISDICTION_COLOR_INDEX[jur.countryCode];
                  const color = colorIdx !== undefined ? categoricalPalette[colorIdx] : chartPalette.primary;
                  const isSelected = selectedCountry === code;

                  return (
                    <button
                      key={`${jur.countryCode}-${jur.currency}`}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectCountry?.(isSelected ? 'ALL' : code)}
                      className={`w-full flex flex-col gap-1 text-start rounded-md py-1 px-1 -mx-1 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                        isSelected ? 'bg-[var(--surface-elevated)]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="inline-flex items-center gap-2 font-medium text-[var(--color-text-primary)] truncate">
                          <CountryFlagIcon code={code} size="xs" decorative />
                          <span>{isArabic ? meta.ar : meta.en}</span>
                          <span className="text-[11px] text-[var(--color-text-muted)] font-mono">
                            ({jur.entityCount})
                          </span>
                        </span>
                        <span className="font-mono text-[12px] font-semibold text-[var(--color-text-primary)] tabular-nums shrink-0">
                          {jur.currency} {jur.taxExposure}
                        </span>
                      </div>
                      <div className="w-full h-[10px] rounded-[4px] bg-[var(--surface-muted)] dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-[4px] transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                      <div className="text-[10.5px] text-[var(--color-text-muted)] font-mono">
                        {jur.transactionCount} {isArabic ? 'معاملة' : 'tx'} · {jur.openObligations} {isArabic ? 'التزام مفتوح' : 'open obligation(s)'}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-3.5 py-1">
              {REFERENCE_JURISDICTIONS.map((jur) => {
                const pct = Math.min(100, Math.round((jur.valueM / maxPreviewJurM) * 100));
                const isSelected = selectedCountry === jur.code;
                const isDimmed = selectedCountry !== 'ALL' && !isSelected;

                return (
                  <button
                    key={jur.code}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectCountry?.(isSelected ? 'ALL' : jur.code)}
                    className={`w-full flex items-center gap-3 text-start rounded-md py-0.5 transition-opacity cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      isDimmed ? 'opacity-40 hover:opacity-80' : 'opacity-100'
                    }`}
                  >
                    <span className="w-[82px] inline-flex items-center gap-2 text-[13px] font-medium text-[var(--color-text-primary)] shrink-0 truncate group-hover:text-[var(--brand-gold-dark)] dark:group-hover:text-[var(--brand-gold)] transition-colors">
                      <CountryFlagIcon code={jur.code} size="xs" decorative />
                      <span className="truncate">{isArabic ? jur.labelAr : jur.labelEn}</span>
                    </span>
                    <div className="flex-1 h-[15px] rounded-[4px] bg-[var(--surface-muted)] dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-[4px] transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: categoricalPalette[jur.colorIndex] }}
                      />
                    </div>
                    <span className="w-[74px] text-end font-mono text-[12px] font-semibold text-[var(--color-text-primary)] tabular-nums shrink-0">
                      AED {jur.valueM.toFixed(2)}M
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Band 3: Priority Actions (65%) + Control Health (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-4 items-stretch">
        {/* Priority Actions Table */}
        <section className="min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-[var(--shadow-small)] overflow-hidden flex flex-col">
          <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--brand-gold)] fill-[var(--brand-gold)]" aria-hidden="true" />
              <h2 className="font-display text-[16px] font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'الإجراءات ذات الأولوية' : 'Priority Actions'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={actionSearch}
                  onChange={(e) => setActionSearch(e.target.value)}
                  placeholder={isArabic ? 'بحث بالإجراء أو الكيان...' : 'Search action, entity...'}
                  aria-label={isArabic ? 'بحث في الإجراءات ذات الأولوية' : 'Search priority actions'}
                  className="h-7 w-44 sm:w-48 ps-7 pe-6 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] text-[11.5px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--brand-gold)]"
                />
                {actionSearch && (
                  <button
                    type="button"
                    onClick={() => setActionSearch('')}
                    aria-label={isArabic ? 'مسح البحث' : 'Clear search'}
                    className="absolute end-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] p-0.5 text-[11px]">
                {(
                  [
                    { id: 'ALL', en: 'All', ar: 'الكل' },
                    { id: 'PENDING', en: 'Pending', ar: 'معلق' },
                    { id: 'HIGH_PRIORITY', en: 'High', ar: 'عاجل' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={actionFilter === f.id}
                    onClick={() => setActionFilter(f.id)}
                    className={`px-2 py-0.5 rounded-[4px] font-medium cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      actionFilter === f.id
                        ? 'bg-[var(--surface)] text-[var(--color-text-primary)] shadow-2xs'
                        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {isArabic ? f.ar : f.en}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? 'live-workflow' : 'workflows')}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--color-accent-primary)] hover:text-[var(--brand-gold-dark)] dark:hover:text-[var(--brand-gold)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{isArabic ? 'عرض الكل' : 'View all'}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-start border-collapse text-[13px]">
              <thead>
                <tr className="border-y border-[var(--border)] bg-[var(--surface-elevated)]/70 text-[12px] font-semibold text-[var(--color-text-secondary)]">
                  <th className="ps-5 pe-3 py-2.5 text-start font-semibold">{isArabic ? 'الإجراء' : 'Action'}</th>
                  <th
                    className="px-3 py-2.5 text-start font-semibold"
                    aria-sort={sortKey === 'entity' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('entity')}
                      className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                    >
                      <span>{isArabic ? 'الكيان' : 'Entity'}</span>
                      <ArrowUpDown className={`w-3 h-3 ${sortKey === 'entity' ? 'opacity-100 text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]' : 'opacity-50'}`} aria-hidden="true" />
                    </button>
                  </th>
                  <th
                    className="px-3 py-2.5 text-start font-semibold whitespace-nowrap"
                    aria-sort={sortKey === 'dueDate' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('dueDate')}
                      className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                    >
                      <span>{isArabic ? 'تاريخ الاستحقاق' : 'Due Date'}</span>
                      <ArrowUpDown className={`w-3 h-3 ${sortKey === 'dueDate' ? 'opacity-100 text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]' : 'opacity-50'}`} aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-start font-semibold">{isArabic ? 'المسؤول' : 'Queue'}</th>
                  <th
                    className="ps-3 pe-5 py-2.5 text-start font-semibold whitespace-nowrap"
                    aria-sort={sortKey === 'status' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                    >
                      <span>{isArabic ? 'الحالة' : 'Status'}</span>
                      <ArrowUpDown className={`w-3 h-3 ${sortKey === 'status' ? 'opacity-100 text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]' : 'opacity-50'}`} aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleActions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-xs text-[var(--color-text-muted)]">
                      {isAuthenticated && summaryLoading
                        ? isArabic
                          ? 'جارٍ تحميل الإجراءات...'
                          : 'Loading persisted approvals and compliance obligations...'
                        : isArabic
                          ? 'لا توجد إجراءات معلقة أو مطابقة للتصفية حالياً.'
                          : 'No pending approvals or open compliance obligations match the current filter.'}
                    </td>
                  </tr>
                ) : (
                  visibleActions.map((row) => (
                    <tr
                      key={row.id}
                      tabIndex={0}
                      role="button"
                      aria-label={isArabic ? `عرض تفاصيل ${row.actionAr}` : `View details for ${row.actionEn}`}
                      onClick={() => setSelectedAction(row)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedAction(row);
                        }
                      }}
                      className="hover:bg-[var(--surface-elevated)]/80 focus:outline-none focus-visible:bg-[var(--surface-elevated)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] transition-colors cursor-pointer"
                    >
                      <td className="ps-5 pe-3 py-3 font-semibold text-[var(--color-text-primary)]">
                        <div className="flex items-center gap-3">
                          <span className="w-[3px] h-7 rounded-full shrink-0" style={{ backgroundColor: row.accentColor }} aria-hidden="true" />
                          <span className="truncate max-w-[220px]">{isArabic ? row.actionAr : row.actionEn}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {isArabic ? row.entityAr : row.entityEn}
                      </td>
                      <td className="px-3 py-3 text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                        {isArabic ? row.dueDateDisplayAr : row.dueDateDisplayEn}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full text-white text-[10px] font-semibold flex items-center justify-center shrink-0" style={{ backgroundColor: row.avatarBg }}>
                            {row.ownerInitials}
                          </span>
                          <span className="text-[var(--color-text-primary)]">{row.ownerName}</span>
                        </div>
                      </td>
                      <td className="ps-3 pe-5 py-3 whitespace-nowrap">
                        {row.status === 'HIGH_PRIORITY' ? (
                          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md text-[11.5px] font-semibold bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)]">
                            {isArabic ? 'أولوية قصوى' : 'High Priority'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center px-3 py-1 rounded-md text-[11.5px] font-semibold bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]">
                            {isArabic ? 'معلق' : 'Pending'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Control Health Panel */}
        <section className="min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 shadow-[var(--shadow-small)] flex flex-col">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-4 h-4 text-[var(--color-accent-primary)]" aria-hidden="true" />
            <h2 className="font-display text-[16px] font-bold text-[var(--color-text-primary)]">
              {isArabic ? 'سلامة الضوابط والرقابة' : 'Control Health'}
            </h2>
          </div>

          <div className="flex-1 divide-y divide-[var(--border)]">
            {controlHealth.map((ctrl) => {
              const isHealthy = ctrl.status === 'healthy';
              const isWarn = ctrl.status === 'warning';
              return (
                <div
                  key={ctrl.id}
                  title={isArabic ? ctrl.detailAr : ctrl.detailEn}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isHealthy ? (
                      <span className="w-5 h-5 rounded-full bg-[var(--color-success)] text-[var(--on-success)] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    ) : isWarn ? (
                      <span className="w-5 h-5 rounded-full bg-[var(--color-warning)] text-[var(--on-warning)] flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-[var(--color-text-muted)] text-white flex items-center justify-center shrink-0">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                      </span>
                    )}
                    <span className="text-[13px] font-medium text-[var(--color-text-primary)] truncate">
                      {isArabic ? ctrl.labelAr : ctrl.labelEn}
                    </span>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                      isHealthy
                        ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                        : isWarn
                          ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                          : 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)]'
                    }`}
                  >
                    {isArabic ? ctrl.badgeAr : ctrl.badgeEn}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Honest Data Disclosure Footer */}
      <div className="text-[11px] text-[var(--color-text-muted)] flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <span>
          {isAuthenticated
            ? isDemoSession
              ? isArabic
                ? 'المصدر: قاعدة SQLite التجريبية المعزولة (بيانات افتراضية ضمن جلسة تجريبية موثقة). الاتجاه الشهري التاريخي غير متوفر بعد.'
                : 'Source: SQLite persisted synthetic demo tenant. Historical monthly trend snapshots and period deltas are unavailable.'
              : isArabic
                ? 'المصدر: بيانات SQLite المحفوظة للمؤسسة والكيان المحدد. الاتجاه الشهري التاريخي غير متوفر بعد.'
                : 'Source: Persisted SQLite API scoped to your authenticated tenant and authorized entity. Historical monthly trend snapshots are unavailable.'
            : isArabic
              ? 'وضع المعاينة: الأرقام المعروضة مرجعية افتراضية لأغراض العرض فقط.'
              : 'Preview Mode: headline KPIs, trend chart, and jurisdiction bars reflect synthetic reference data only.'}
        </span>
        <span className="font-mono">
          {isAuthenticated
            ? isDemoSession
              ? `DEMO_SESSION · ${workspace.role}`
              : `SQLITE_PERSISTED · ${workspace.role}`
            : 'READ_ONLY_PREVIEW'}
        </span>
      </div>

      {/* Priority Action Detail Drawer */}
      {selectedAction && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby={drawerTitleId}
          onClick={() => setSelectedAction(null)}
        >
          <div
            ref={drawerRef}
            className="w-full max-w-md bg-[var(--surface)] h-full shadow-2xl border-s border-[var(--border)] p-6 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-md text-[11px] font-semibold mb-2 ${
                      selectedAction.status === 'HIGH_PRIORITY'
                        ? 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)]'
                        : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                    }`}
                  >
                    {selectedAction.status === 'HIGH_PRIORITY'
                      ? isArabic ? 'أولوية قصوى' : 'High Priority'
                      : isArabic ? 'معلق' : 'Pending'}
                  </span>
                  <h3 id={drawerTitleId} className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                    {isArabic ? selectedAction.actionAr : selectedAction.actionEn}
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    {isArabic ? selectedAction.entityAr : selectedAction.entityEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAction(null)}
                  aria-label={isArabic ? 'إغلاق تفاصيل الإجراء' : 'Close action details'}
                  className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--surface-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{isArabic ? 'المصدر' : 'Queue'}</span>
                  <span className="font-semibold text-[var(--color-text-primary)]">{selectedAction.ownerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{isArabic ? 'تاريخ الاستحقاق' : 'Due Date'}</span>
                  <span className="font-mono text-[var(--color-text-primary)]">
                    {isArabic ? selectedAction.dueDateDisplayAr : selectedAction.dueDateDisplayEn}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{isArabic ? 'الولاية القضائية' : 'Jurisdiction'}</span>
                  <CountryDisplay
                    code={selectedAction.jurisdiction}
                    variant="code-name"
                    size="xs"
                    currentLang={currentLang}
                    className="text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                {isArabic ? selectedAction.summaryAr : selectedAction.summaryEn}
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-4 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  const dest = selectedAction.targetRoute;
                  setSelectedAction(null);
                  onNavigate(dest);
                }}
                className="flex-1 h-10 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isArabic ? 'فتح سير العمل' : 'Open Workflow'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedAction(null)}
                className="h-10 px-4 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                {isArabic ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview-only Create Tax Task Modal */}
      {isRestrictedPreview && (
        <CreateTaxTaskModal
          isOpen={isCreateTaskModalOpen}
          onClose={() => setIsCreateTaskModalOpen(false)}
          onCreate={handleCreateTask}
          onNavigate={onNavigate}
          currentLang={currentLang}
          defaultJurisdiction={selectedCountry === 'ALL' ? 'AE' : selectedCountry}
        />
      )}

      {/* Preview-only 4-Tier Metric Drill-Down Modal */}
      {isRestrictedPreview && (
        <MetricDrillDownModal
          isOpen={isDrillDownOpen}
          onClose={() => setIsDrillDownOpen(false)}
          record={activeDrillDownRecord}
          metricLabel={activeMetricLabel}
          onNavigate={onNavigate}
          currentLang={currentLang}
        />
      )}
    </div>
  );
};
