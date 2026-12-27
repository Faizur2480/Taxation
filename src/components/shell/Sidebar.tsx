import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  LayoutGrid,
  CreditCard,
  Calculator,
  Calendar,
  FileText,
  FileBadge,
  CheckCircle2,
  ShieldCheck,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  X,
  Briefcase,
  Building2,
  Layers,
  Globe,
  Cpu,
  Bell,
  Network,
  Smartphone,
  Palette,
  Scale,
  DollarSign,
  GitBranch,
  MapPin,
  FileCheck,
  PieChart,
  Users,
  Clock,
  Receipt,
  BookOpen,
  ArrowUpRight,
  ArrowDownLeft,
  Landmark,
  FileSpreadsheet,
  FolderTree,
} from 'lucide-react';
import { AppRoute, FINANCIAL_PERIODS } from '../../types/navigation';
import { GCCCountry } from '../../types/architecture';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CountryFlagIcon, CountrySelect } from '../country';
import { EntitySelector } from './EntitySelector';

interface SidebarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  currentLang: Language;
  entities?: LegalEntity[];
  selectedEntity?: LegalEntity | null;
  onSelectEntity?: (entity: LegalEntity) => void;
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  allowedJurisdictions?: (GCCCountry | 'ALL')[];
  scenarioModelerEnabled?: boolean;
}

interface PrimaryNavDef {
  id: AppRoute;
  labelEn: string;
  labelAr: string;
  icon: React.ReactNode;
  children?: Array<{
    id: AppRoute;
    labelEn: string;
    labelAr: string;
    icon: React.ReactNode;
  }>;
}

const PRIMARY_NAV: PrimaryNavDef[] = [
  {
    id: 'dashboard',
    labelEn: 'Overview',
    labelAr: 'نظرة عامة',
    icon: <Home className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'tax-workspace',
    labelEn: 'Tax Workspace',
    labelAr: 'مساحة الضرائب',
    icon: <LayoutGrid className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
    children: [
      { id: 'tax-cit', labelEn: 'Corporate Tax (CIT)', labelAr: 'ضريبة الشركات', icon: <Scale className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tax-vat', labelEn: 'VAT Returns', labelAr: 'ضريبة القيمة المضافة', icon: <FileCheck className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tax-wht', labelEn: 'Withholding Tax', labelAr: 'ضريبة الاستقطاع', icon: <DollarSign className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tax-tp', labelEn: 'Transfer Pricing', labelAr: 'التسعير التحويلي', icon: <GitBranch className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tax-pe', labelEn: 'Permanent Estab.', labelAr: 'المنشأة الدائمة', icon: <MapPin className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tax-treaties', labelEn: 'Tax Treaties (DTT)', labelAr: 'الاتفاقيات الضريبية', icon: <Globe className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tax-precheck', labelEn: 'Tax Pre-Check', labelAr: 'الفحص المسبق', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
  {
    id: 'transactions',
    labelEn: 'Transactions',
    labelAr: 'المعاملات',
    icon: <CreditCard className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'accounting',
    labelEn: 'Accounting',
    labelAr: 'المحاسبة والأستاذ العام',
    icon: <Calculator className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'compliance',
    labelEn: 'Compliance Calendar',
    labelAr: 'تقويم الامتثال',
    icon: <Calendar className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'documents',
    labelEn: 'Documents',
    labelAr: 'المستندات والأدلة',
    icon: <FileText className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'certificates',
    labelEn: 'Certificates',
    labelAr: 'الشهادات الرسمية',
    icon: <FileBadge className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'workflows',
    labelEn: 'Approvals',
    labelAr: 'الموافقات',
    icon: <CheckCircle2 className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'risk-center',
    labelEn: 'Risk & Controls',
    labelAr: 'المخاطر والرقابة',
    icon: <ShieldCheck className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
  {
    id: 'reports',
    labelEn: 'Reports',
    labelAr: 'التقارير',
    icon: <BarChart3 className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />,
  },
];

interface SecondaryModuleDef {
  id: AppRoute;
  labelEn: string;
  labelAr: string;
  icon: React.ReactNode;
  requiredPermission?: string;
}

interface SecondaryGroupDef {
  id: 'platform_admin' | 'client_engagement' | 'finance_entities' | 'advisory_intelligence' | 'integrations_system';
  labelEn: string;
  labelAr: string;
  modules: SecondaryModuleDef[];
}

const SECONDARY_GROUPS: SecondaryGroupDef[] = [
  {
    id: 'platform_admin',
    labelEn: 'Platform Administration',
    labelAr: 'إدارة المنصة',
    modules: [
      { id: 'settings', labelEn: 'Access & Security', labelAr: 'الوصول والأمان', icon: <Lock className="w-3.5 h-3.5 shrink-0" />, requiredPermission: 'admin:all' },
      { id: 'regulatory', labelEn: 'Regulatory Hub', labelAr: 'التغييرات التشريعية', icon: <BookOpen className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
  {
    id: 'client_engagement',
    labelEn: 'Client & Engagement',
    labelAr: 'العملاء والتعاقدات',
    modules: [
      { id: 'clients', labelEn: 'Client Portfolio', labelAr: 'محفظة العملاء', icon: <Users className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'engagements', labelEn: 'Engagements', labelAr: 'التعاقدات', icon: <Briefcase className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'tasks-timesheets', labelEn: 'Tasks & Timesheets', labelAr: 'المهام والساعات', icon: <Clock className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'billing', labelEn: 'Billing', labelAr: 'الفوترة', icon: <Receipt className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'practice-analytics', labelEn: 'Practice Analytics', labelAr: 'تحليلات الممارسة', icon: <PieChart className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
  {
    id: 'finance_entities',
    labelEn: 'Finance & Entities',
    labelAr: 'المالية والكيانات',
    modules: [
      { id: 'companies', labelEn: 'Companies & Entities', labelAr: 'الشركات والكيانات', icon: <Building2 className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'entities', labelEn: 'Legal Entities', labelAr: 'الكيانات القانونية', icon: <FolderTree className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'journals', labelEn: 'Journals', labelAr: 'قيود اليومية', icon: <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'accounts-payable', labelEn: 'Accounts Payable', labelAr: 'الذمم الدائنة', icon: <ArrowUpRight className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'accounts-receivable', labelEn: 'Accounts Receivable', labelAr: 'الذمم المدينة', icon: <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'banking', labelEn: 'Banking', labelAr: 'البنوك والتسويات', icon: <Landmark className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
  {
    id: 'advisory_intelligence',
    labelEn: 'Advisory & Intelligence',
    labelAr: 'الاستشارات والذكاء',
    modules: [
      { id: 'ai-copilot', labelEn: 'AI Finance Copilot', labelAr: 'المساعد المالي الذكي', icon: <Cpu className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'ai-employees', labelEn: 'AI Employees', labelAr: 'الموظفون الرقميون', icon: <Cpu className="w-3.5 h-3.5 shrink-0" /> },
      /* Scenario Modeler hidden until tax-rule verification is complete (P00-08) */
      { id: 'notifications-center', labelEn: 'Notifications Queue', labelAr: 'مركز الإشعارات', icon: <Bell className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
  {
    id: 'integrations_system',
    labelEn: 'Integrations & System',
    labelAr: 'التكاملات والنظام',
    modules: [
      { id: 'live-workflow', labelEn: 'Live E2E Workflow', labelAr: 'التدفق المباشر', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'integrations', labelEn: 'Plugin Manager', labelAr: 'مدير الموصلات', icon: <Network className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'mobile-app', labelEn: 'Mobile Companion', labelAr: 'تطبيق الهاتف', icon: <Smartphone className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'design-system', labelEn: 'Design System', labelAr: 'نظام التصميم', icon: <Palette className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
];

const SECONDARY_MODULES: SecondaryModuleDef[] = SECONDARY_GROUPS.flatMap((g) => g.modules);

const TAX_ROUTE_IDS: AppRoute[] = [
  'tax-workspace',
  'tax-cit',
  'tax-vat',
  'tax-wht',
  'tax-tp',
  'tax-pe',
  'tax-treaties',
  'tax-precheck',
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  currentLang,
  entities = [],
  selectedEntity = null,
  onSelectEntity,
  selectedCountry = 'ALL',
  onSelectCountry,
  allowedJurisdictions,
  scenarioModelerEnabled = false,
}) => {
  const isArabic = currentLang === 'ar';
  const {
    isAuthenticated,
    effectiveAccess,
    canAccessRoute,
    financialPeriod,
    setFinancialPeriod,
    entitiesLoading,
    entitiesError,
  } = useWorkspace();
  const [taxExpanded, setTaxExpanded] = useState<boolean>(
    TAX_ROUTE_IDS.includes(currentRoute)
  );
  const [moreExpanded, setMoreExpanded] = useState<boolean>(
    SECONDARY_MODULES.some((m) => m.id === currentRoute) || Boolean(effectiveAccess?.isPlatformSuperAdmin)
  );

  // Auto-expand parent group when navigating via Command Palette or direct hash link,
  // and show segregated domain modules when authenticated effectiveAccess is active
  useEffect(() => {
    if (TAX_ROUTE_IDS.includes(currentRoute)) {
      setTaxExpanded(true);
    }
    if (SECONDARY_MODULES.some((m) => m.id === currentRoute) || (isAuthenticated && effectiveAccess)) {
      setMoreExpanded(true);
    }
  }, [currentRoute, isAuthenticated, effectiveAccess]);

  // Derive active RBAC role scope badge cleanly from authoritative backend effectiveAccess
  const scopeMeta = (() => {
    if (!isAuthenticated || !effectiveAccess) return null;
    if (effectiveAccess.isPlatformSuperAdmin) {
      return {
        labelEn: 'Global Platform Admin',
        labelAr: 'مشرف المنصة العالمي',
        countryCode: 'ALL',
        accentClass: 'text-[var(--brand-gold-tint)] bg-[var(--sidebar-active-bg)]/25 border-[var(--sidebar-accent)]/45',
      };
    }
    if (effectiveAccess.isFirmAdminCountries.length > 0) {
      const cc = effectiveAccess.isFirmAdminCountries[0];
      return {
        labelEn: `Firm Admin · ${effectiveAccess.isFirmAdminCountries.join('/')}`,
        labelAr: `مدير مكتب · ${effectiveAccess.isFirmAdminCountries.join('/')}`,
        countryCode: cc,
        accentClass: 'text-white bg-white/12 border-white/25',
      };
    }
    const primaryRole = effectiveAccess.roles[0];
    if (primaryRole?.roleCategory === 'CLIENT') {
      return {
        labelEn: `Client Portal · ${primaryRole.countryCode}`,
        labelAr: `بوابة العميل · ${primaryRole.countryCode}`,
        countryCode: primaryRole.countryCode,
        accentClass: 'text-[var(--brand-teal-tint)] bg-[var(--brand-teal)]/25 border-[var(--brand-teal)]/45',
      };
    }
    if (primaryRole) {
      return {
        labelEn: isArabic ? primaryRole.roleNameAr : `${primaryRole.roleNameEn}`,
        labelAr: primaryRole.roleNameAr,
        countryCode: effectiveAccess.countryCode !== 'ALL' ? effectiveAccess.countryCode : primaryRole.countryCode,
        accentClass: 'text-[var(--sidebar-text)] bg-white/8 border-white/15',
      };
    }
    return null;
  })();

  // Live backend status probe (never hardcoded)
  const [healthState, setHealthState] = useState<{
    status: 'checking' | 'healthy' | 'degraded' | 'offline';
    updatedAt: string;
  }>({ status: 'checking', updatedAt: '' });
  const [statusOpen, setStatusOpen] = useState(false);

  const mobileRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    const probe = async () => {
      try {
        const res = await fetch('/health');
        const body = await res.json().catch(() => null);
        if (!active) return;
        const ts = body?.timestamp
          ? new Date(body.timestamp).toLocaleString(isArabic ? 'ar-AE' : 'en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : new Date().toLocaleString();
        if (res.ok && body?.status === 'HEALTHY') {
          setHealthState({ status: 'healthy', updatedAt: ts });
        } else {
          setHealthState({ status: 'degraded', updatedAt: ts });
        }
      } catch {
        if (!active) return;
        setHealthState({ status: 'offline', updatedAt: '' });
      }
    };
    void probe();
    const intervalId = window.setInterval(() => {
      void probe();
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [isArabic]);

  useEffect(() => {
    if (!isMobileOpen) return;

    previousActiveElement.current = document.activeElement as HTMLElement | null;
    const container = mobileRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = () =>
      container
        ? Array.from(
            container.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null)
        : [];

    const initial = getFocusable();
    if (initial.length > 0) {
      initial[0].focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseMobile();
        return;
      }
      if (e.key === 'Tab') {
        const focusable = getFocusable();
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !container?.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !container?.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const handleResize = (e: MediaQueryListEvent) => {
      if (e.matches) onCloseMobile();
    };

    window.addEventListener('keydown', handleKeyDown);
    mediaQuery.addEventListener('change', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      mediaQuery.removeEventListener('change', handleResize);
      document.body.style.overflow = prevOverflow;
      previousActiveElement.current?.focus();
    };
  }, [isMobileOpen, onCloseMobile]);

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const renderNavContent = (collapsed: boolean) => (
    <div className="relative flex flex-col h-full bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] border-e border-[var(--sidebar-border)] overflow-hidden no-print">
      {/* Brand Header */}
      <div className={`px-4 pt-5 pb-4 flex items-start justify-between gap-2 shrink-0 ${collapsed ? 'px-2.5 justify-center' : ''}`}>
        <button
          type="button"
          onClick={() => handleSelectRoute('dashboard')}
          className="flex items-center gap-3 text-start cursor-pointer min-w-0 group"
          title={
            isArabic
              ? 'منصة ذكاء الأعمال والضرائب والامتثال الخليجية'
              : 'GCC Business Tax & Compliance Intelligence Platform'
          }
        >
          {/* Crisp geometric gold emblem */}
          <svg
            viewBox="0 0 40 40"
            className="w-9 h-9 shrink-0 transition-transform group-hover:scale-105"
            aria-hidden="true"
          >
            <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="var(--sidebar-accent)" strokeWidth="1.8" />
            <polygon points="20,8 32,20 20,32 8,20" fill="none" stroke="var(--sidebar-accent)" strokeWidth="1.3" opacity="0.85" />
            <line x1="20" y1="2" x2="20" y2="38" stroke="var(--sidebar-accent)" strokeWidth="1" opacity="0.65" />
            <line x1="2" y1="20" x2="38" y2="20" stroke="var(--sidebar-accent)" strokeWidth="1" opacity="0.65" />
            <polygon points="20,14 26,20 20,26 14,20" fill="var(--sidebar-active-bg)" />
          </svg>
          {!collapsed && (
            <div className="leading-[1.22] min-w-0">
              <div className="font-display text-[13px] font-bold tracking-tight text-white truncate">
                {isArabic ? 'منصة ذكاء الأعمال' : 'GCC Business'}
              </div>
              <div className="font-display text-[11.5px] font-medium text-[var(--sidebar-text)] truncate">
                {isArabic ? 'والضرائب والامتثال' : 'Tax & Compliance'}
              </div>
              <div className="font-display text-[10.5px] text-[var(--sidebar-text-muted)] truncate">
                {isArabic ? 'المؤسسية الخليجية' : 'Intelligence Platform'}
              </div>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isArabic ? 'طي الشريط الجانبي' : 'Collapse sidebar'}
            className="hidden lg:flex p-1 mt-1 rounded-md text-[var(--sidebar-text-muted)] hover:text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={isArabic ? 'إغلاق قائمة التنقل' : 'Close navigation'}
          className="lg:hidden p-1.5 rounded-md text-[var(--sidebar-text-muted)] hover:text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {collapsed && (
        <div className="hidden lg:flex justify-center pb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isArabic ? 'توسيع الشريط الجانبي' : 'Expand sidebar'}
            className="p-1.5 rounded-md text-[var(--sidebar-text-muted)] hover:text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Compact RBAC Scope Indicator */}
      {!collapsed && scopeMeta && (
        <div className="px-3 pb-2 shrink-0">
          <div
            data-testid="sidebar-role-scope"
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[10.5px] font-medium ${scopeMeta.accentClass}`}
          >
            <CountryFlagIcon code={scopeMeta.countryCode} size="xs" decorative />
            <span className="truncate">{isArabic ? scopeMeta.labelAr : scopeMeta.labelEn}</span>
          </div>
        </div>
      )}

      {/* Mobile-only Workspace Context Switchers (mirrors hidden TopNav controls on < md viewports) */}
      {!collapsed && isMobileOpen && (onSelectEntity || onSelectCountry) && (
        <div className="lg:hidden px-3 pb-2.5 mb-1 border-b border-white/10 space-y-2 shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sidebar-text-muted)]">
            {isArabic ? 'سياق مساحة العمل' : 'Workspace Context'}
          </div>
          {onSelectEntity && (
            <EntitySelector
              entities={entities}
              selectedEntity={selectedEntity}
              onSelectEntity={(ent) => {
                onSelectEntity(ent);
              }}
              currentLang={currentLang}
              loading={entitiesLoading}
              error={entitiesError}
              fullWidth
            />
          )}
          <div className="flex items-center gap-2">
            {onSelectCountry && (
              <div className="flex-1 min-w-0">
                <CountrySelect
                  value={selectedCountry}
                  onChange={(code) => onSelectCountry(code as GCCCountry | 'ALL')}
                  includeAll
                  allLabelEn="All GCC"
                  allLabelAr="جميع دول الخليج"
                  labelFormat="short"
                  currentLang={currentLang}
                  compact
                  disabled={Boolean(allowedJurisdictions && allowedJurisdictions.length <= 1)}
                  ariaLabel={isArabic ? 'اختر الدولة الخليجية' : 'Select GCC jurisdiction'}
                />
              </div>
            )}
            <div className="relative flex items-center h-9 px-2 rounded-lg border border-white/20 bg-white/10 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-[var(--sidebar-text-muted)] shrink-0 me-1" aria-hidden="true" />
              <select
                aria-label={isArabic ? 'اختر السنة المالية' : 'Select financial year'}
                value={financialPeriod}
                onChange={(e) => setFinancialPeriod(e.target.value)}
                className="appearance-none bg-transparent text-[11.5px] font-medium text-white pe-4 tabular-nums focus:outline-none cursor-pointer"
              >
                {FINANCIAL_PERIODS.map((p) => (
                  <option key={p.id} value={p.id} className="text-[var(--brand-primary)] bg-white">
                    {isArabic ? p.labelAr : p.labelEn}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3 h-3 text-[var(--sidebar-text-muted)] pointer-events-none absolute end-1.5"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <nav
        aria-label={isArabic ? 'التنقل الرئيسي' : 'Main Navigation'}
        className="relative z-10 flex-1 overflow-y-auto px-2.5 py-2 space-y-1"
      >
        {PRIMARY_NAV.filter((item) => {
          if (!isAuthenticated) return true;
          if (!effectiveAccess) return item.id === 'dashboard';
          if (item.children && item.children.length > 0) {
            return canAccessRoute(item.id) || item.children.some((c) => canAccessRoute(c.id));
          }
          return canAccessRoute(item.id);
        }).map((item) => {
          const visibleChildren =
            item.children && isAuthenticated && effectiveAccess
              ? item.children.filter((c) => canAccessRoute(c.id))
              : item.children;
          const isChildActive = visibleChildren?.some((c) => c.id === currentRoute) ?? false;
          const isActive = currentRoute === item.id;
          const hasChildren = Boolean(visibleChildren && visibleChildren.length > 0);

          return (
            <div key={item.id}>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  aria-expanded={hasChildren && !collapsed ? taxExpanded : undefined}
                  aria-controls={hasChildren && !collapsed ? 'sidebar-tax-children' : undefined}
                  aria-label={collapsed ? (isArabic ? item.labelAr : item.labelEn) : undefined}
                  onClick={() => {
                    if (hasChildren && !collapsed) {
                      if (currentRoute === item.id) {
                        setTaxExpanded((prev) => !prev);
                      } else {
                        setTaxExpanded(true);
                        handleSelectRoute(item.id);
                      }
                    } else {
                      handleSelectRoute(item.id);
                    }
                  }}
                  title={collapsed ? (isArabic ? item.labelAr : item.labelEn) : undefined}
                  className={`
                    w-full min-h-[44px] md:min-h-0 flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-all duration-150 cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]
                    ${collapsed ? 'justify-center px-2' : ''}
                    ${
                      isActive
                        ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-semibold shadow-sm'
                        : isChildActive
                        ? 'bg-[var(--sidebar-surface)] text-white font-medium'
                        : 'text-[var(--sidebar-text)] hover:bg-[var(--sidebar-surface)] hover:text-white font-normal'
                    }
                  `}
                >
                  <span className={isActive ? 'text-white' : 'text-[var(--sidebar-text-muted)]'}>{item.icon}</span>
                  {!collapsed && (
                    <span className="truncate flex-1 text-start">
                      {isArabic ? item.labelAr : item.labelEn}
                    </span>
                  )}
                  {!collapsed && hasChildren && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        taxExpanded ? 'rotate-180' : ''
                      } ${isActive ? 'text-white' : 'text-[var(--sidebar-text-muted)]'}`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>

              {/* Tax Workspace expandable sub-items */}
              {hasChildren && !collapsed && taxExpanded && (
                <div id="sidebar-tax-children" className="mt-1 ms-4 ps-3 border-s border-white/15 space-y-0.5">
                  {visibleChildren!.map((child) => {
                    const activeSub = currentRoute === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        aria-current={activeSub ? 'page' : undefined}
                        onClick={() => handleSelectRoute(child.id)}
                        className={`w-full min-h-[44px] md:min-h-0 flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                          activeSub
                            ? 'bg-[var(--sidebar-active-bg)]/30 text-[var(--brand-gold-tint)] font-medium'
                            : 'text-[var(--sidebar-text)]/85 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span className="opacity-80">{child.icon}</span>
                        <span className="truncate">{isArabic ? child.labelAr : child.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Segregated Role & Permission-Driven Module Groups */}
        {!collapsed && (
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
            <button
              type="button"
              aria-expanded={moreExpanded}
              aria-controls="sidebar-secondary-modules"
              onClick={() => setMoreExpanded((prev) => !prev)}
              className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--sidebar-text-muted)] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-md transition-colors cursor-pointer"
            >
              <span>{isArabic ? 'وحدات المنصة والوصول' : 'Modules by Domain'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${moreExpanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {moreExpanded && (
              <div id="sidebar-secondary-modules" className="mt-1 space-y-2.5">
                {SECONDARY_GROUPS.map((group) => {
                  const visibleMods = group.modules.filter((mod) => {
                    if (mod.id === 'scenarios' && !scenarioModelerEnabled) return false;
                    if (!isAuthenticated) return true;
                    if (!effectiveAccess) return false;
                    return canAccessRoute(mod.id);
                  });
                  if (visibleMods.length === 0) return null;
                  return (
                    <div key={group.id} className="space-y-0.5">
                      <div className="px-3 pt-1 pb-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[var(--sidebar-text-muted)]">
                        {isArabic ? group.labelAr : group.labelEn}
                      </div>
                      {visibleMods.map((mod) => {
                        const isActive = currentRoute === mod.id;
                        const isRestricted = Boolean(mod.id === 'settings' && !isAuthenticated);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            aria-current={isActive ? 'page' : undefined}
                            onClick={() => handleSelectRoute(mod.id)}
                            className={`w-full min-h-[44px] md:min-h-0 flex items-center gap-2.5 px-3 py-1.5 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium'
                                : 'text-[var(--sidebar-text)]/85 hover:text-white hover:bg-white/5'
                            }`}
                          >
                            <span className="opacity-80">{mod.icon}</span>
                            <span className="truncate flex-1 text-start">
                              {isArabic ? mod.labelAr : mod.labelEn}
                            </span>
                            {isRestricted && (
                              <Lock className="w-3 h-3 text-[var(--sidebar-text-muted)] shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {collapsed && (
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1" aria-label={isArabic ? 'وحدات المنصة' : 'Platform Modules'}>
            {SECONDARY_MODULES.filter((mod) => {
              if (mod.id === 'scenarios' && !scenarioModelerEnabled) return false;
              if (!isAuthenticated) return true;
              if (!effectiveAccess) return false;
              return canAccessRoute(mod.id);
            }).map((mod) => {
              const isActive = currentRoute === mod.id;
              const label = isArabic ? mod.labelAr : mod.labelEn;
              return (
                <button
                  key={mod.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={label}
                  title={label}
                  onClick={() => handleSelectRoute(mod.id)}
                  className={`w-full flex items-center justify-center px-2 py-2 rounded-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${isActive
                      ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium shadow-sm'
                      : 'text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-surface)] hover:text-[var(--sidebar-active-text)]'
                    }`}
                >
                  {mod.icon}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Compact Bottom System Status (live /health probe) & Subtle Skyline Accent */}
      <div className="relative shrink-0 border-t border-white/10">
        {!collapsed ? (
          <div className="relative z-10 px-3 py-1.5">
            <button
              type="button"
              onClick={() => setStatusOpen((prev) => !prev)}
              aria-expanded={statusOpen}
              className="w-full flex items-center gap-2 rounded-md px-1.5 py-1.5 text-[11px] hover:bg-white/5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  healthState.status === 'healthy'
                    ? 'bg-[var(--color-success)]'
                    : healthState.status === 'checking'
                    ? 'bg-[var(--color-gcc-warning)]'
                    : 'bg-[var(--color-error)]'
                }`}
                aria-hidden="true"
              />
              <span className="flex-1 text-start truncate font-medium text-[var(--sidebar-text)]">
                {healthState.status === 'healthy'
                  ? isArabic
                    ? 'النظام يعمل'
                    : 'Operational'
                  : healthState.status === 'checking'
                  ? isArabic
                    ? 'جاري التحقق'
                    : 'Checking'
                  : healthState.status === 'degraded'
                  ? isArabic
                    ? 'تشغيل محدود'
                    : 'Degraded'
                  : isArabic
                  ? 'غير مؤكد'
                  : 'Unverified'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[var(--sidebar-text-muted)] transition-transform ${
                  statusOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            {statusOpen && (
              <div className="mt-1 mb-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-[10.5px] space-y-1">
                <div
                  className={
                    healthState.status === 'healthy'
                      ? 'text-[var(--sidebar-text)]'
                      : healthState.status === 'checking'
                      ? 'text-[var(--color-gcc-warning)]'
                      : 'text-[var(--color-error)]'
                  }
                >
                  {healthState.status === 'healthy'
                    ? isArabic
                      ? 'الخدمات الأساسية تعمل'
                      : 'Core API operational'
                    : healthState.status === 'checking'
                    ? isArabic
                      ? 'جاري التحقق من /health...'
                      : 'Checking /health...'
                    : healthState.status === 'degraded'
                    ? isArabic
                      ? 'تشغيل محدود — تحقق من الجاهزية'
                      : 'Degraded — check readiness'
                    : isArabic
                    ? 'تعذر الوصول إلى فحص الحالة'
                    : 'Unverified (probe unreachable)'}
                </div>
                {healthState.updatedAt && (
                  <div className="text-[var(--sidebar-text-muted)] leading-tight">
                    {isArabic ? 'آخر تحديث: ' : 'Last updated: '}
                    <span className="text-[var(--sidebar-text)]/90 tabular-nums">
                      {healthState.updatedAt}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            className="flex justify-center py-2.5"
            title={`${
              healthState.status === 'healthy'
                ? isArabic
                  ? 'النظام يعمل'
                  : 'Operational'
                : healthState.status === 'checking'
                ? isArabic
                  ? 'جاري التحقق'
                  : 'Checking'
                : healthState.status === 'degraded'
                ? isArabic
                  ? 'تشغيل محدود'
                  : 'Degraded'
                : isArabic
                ? 'غير مؤكد'
                : 'Unverified'
            }${healthState.updatedAt ? ` · ${healthState.updatedAt}` : ''}`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                healthState.status === 'healthy'
                  ? 'bg-[var(--color-success)]'
                  : healthState.status === 'checking'
                  ? 'bg-[var(--color-gcc-warning)]'
                  : 'bg-[var(--color-error)]'
              }`}
              aria-hidden="true"
            />
            <span className="sr-only">
              {healthState.status === 'healthy'
                ? isArabic
                  ? 'النظام يعمل'
                  : 'Operational'
                : isArabic
                ? 'حالة النظام'
                : 'System status'}
            </span>
          </div>
        )}

        {/* Compact GCC Skyline accent (capped height, hidden on shorter viewports) */}
        {!collapsed && (
          <div
            className="relative w-full h-10 overflow-hidden pointer-events-none select-none hidden [@media(min-height:760px)]:block"
            aria-hidden="true"
          >
            <div
              className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-[var(--sidebar-bg)] to-transparent z-10"
              aria-hidden="true"
            />
            <img
              src="/assets/gcc-skyline-gold.png"
              alt=""
              className="w-full h-full block object-cover object-bottom opacity-80"
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 z-30 no-print ${
          isCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen overflow-hidden">{renderNavContent(isCollapsed)}</div>
      </aside>

      {isMobileOpen && (
        <div
          id="mobile-sidebar-drawer"
          className="lg:hidden fixed inset-0 z-50 flex justify-start"
          role="dialog"
          aria-modal="true"
          aria-label={isArabic ? 'قائمة التنقل' : 'Navigation Menu'}
        >
          <div
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            ref={mobileRef}
            className="relative flex-1 flex flex-col max-w-[260px] w-full bg-[var(--sidebar-bg)] shadow-2xl z-10"
          >
            {renderNavContent(false)}
          </div>
        </div>
      )}
    </>
  );
};
