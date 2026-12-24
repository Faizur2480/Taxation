import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  LayoutGrid,
  CreditCard,
  Calculator,
  Calendar,
  FileText,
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
  Users,
  Clock,
  Receipt,
  BookOpen,
  ArrowUpRight,
  ArrowDownLeft,
  Landmark,
  FileSpreadsheet,
  FolderTree,
  PieChart,
} from 'lucide-react';
import { AppRoute } from '../../types/navigation';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CountryFlagIcon } from '../country';

interface SidebarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  currentLang: Language;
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
      { id: 'scenarios', labelEn: 'Scenario Modeler', labelAr: 'محاكي السيناريوهات', icon: <Layers className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'notifications-center', labelEn: 'Notifications Queue', labelAr: 'مركز الإشعارات', icon: <Bell className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
  {
    id: 'integrations_system',
    labelEn: 'Integrations & System',
    labelAr: 'التكاملات والنظام',
    modules: [
      { id: 'live-workflow', labelEn: 'Live E2E Workflow', labelAr: 'التدفق المباشر', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'integrations', labelEn: 'ERP Integrations', labelAr: 'ربط الأنظمة', icon: <Network className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'mobile-app', labelEn: 'Mobile Companion', labelAr: 'تطبيق الهاتف', icon: <Smartphone className="w-3.5 h-3.5 shrink-0" /> },
      { id: 'design-system', labelEn: 'Design System', labelAr: 'نظام التصميم', icon: <Palette className="w-3.5 h-3.5 shrink-0" /> },
    ],
  },
];

const SECONDARY_MODULES: SecondaryModuleDef[] = SECONDARY_GROUPS.flatMap((g) => g.modules);
const TAX_ROUTE_IDS: AppRoute[] = ['tax-workspace', 'tax-cit', 'tax-vat', 'tax-wht', 'tax-tp', 'tax-pe', 'tax-treaties', 'tax-precheck'];

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isAuthenticated, effectiveAccess, canAccessRoute } = useWorkspace();
  const [taxExpanded, setTaxExpanded] = useState<boolean>(TAX_ROUTE_IDS.includes(currentRoute));
  const [moreExpanded, setMoreExpanded] = useState<boolean>(
    SECONDARY_MODULES.some((m) => m.id === currentRoute) || Boolean(effectiveAccess?.isPlatformSuperAdmin)
  );

  // Route-synchronised expanded groups: auto-expand parent group when navigating into a child route
  useEffect(() => {
    if (TAX_ROUTE_IDS.includes(currentRoute)) {
      setTaxExpanded(true);
    }
    if (SECONDARY_MODULES.some((m) => m.id === currentRoute)) {
      setMoreExpanded(true);
    }
  }, [currentRoute]);

  // Derive active RBAC role scope badge cleanly from authoritative backend effectiveAccess
  const scopeMeta = (() => {
    if (!isAuthenticated || !effectiveAccess) return null;
    if (effectiveAccess.isPlatformSuperAdmin) {
      return {
        labelEn: 'Global Platform Admin',
        labelAr: 'مشرف المنصة العالمي',
        countryCode: 'ALL',
        accentClass: 'text-[var(--brand-gold-light)] bg-[var(--sidebar-surface)] border-[var(--sidebar-accent)]/40',
      };
    }
    if (effectiveAccess.isFirmAdminCountries.length > 0) {
      const cc = effectiveAccess.isFirmAdminCountries[0];
      return {
        labelEn: `Firm Admin · ${effectiveAccess.isFirmAdminCountries.join('/')}`,
        labelAr: `مدير مكتب · ${effectiveAccess.isFirmAdminCountries.join('/')}`,
        countryCode: cc,
        accentClass: 'text-[var(--sidebar-text)] bg-[var(--sidebar-surface)] border-[var(--sidebar-border)]',
      };
    }
    const primaryRole = effectiveAccess.roles[0];
    if (primaryRole?.roleCategory === 'CLIENT') {
      return {
        labelEn: `Client Portal · ${primaryRole.countryCode}`,
        labelAr: `بوابة العميل · ${primaryRole.countryCode}`,
        countryCode: primaryRole.countryCode,
        accentClass: 'text-[var(--sidebar-text)] bg-[var(--sidebar-surface)] border-[var(--brand-teal)]/40',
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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = () =>
      Array.from(
        mobileRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => el.offsetParent !== null);

    const focusable = getFocusable();
    if (focusable.length > 0) focusable[0].focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseMobile();
        return;
      }
      if (e.key === 'Tab') {
        const items = getFocusable();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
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
      {/* Brand Header matching reference screenshot */}
      <div className={`px-4 pt-5 pb-4 flex items-start justify-between gap-2 shrink-0 ${collapsed ? 'px-2.5 justify-center' : ''}`}>
        <button
          type="button"
          onClick={() => handleSelectRoute('dashboard')}
          className="flex items-center gap-3 text-start cursor-pointer min-w-0 group"
          title="GCC Business Tax & Compliance Intelligence Platform"
        >
          {/* Crisp geometric gold emblem matching screenshot */}
          <svg
            viewBox="0 0 40 40"
            className="w-9 h-9 shrink-0 transition-transform group-hover:scale-105"
            aria-hidden="true"
          >
            <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="var(--sidebar-accent)" strokeWidth="1.8" />
            <polygon points="20,8 32,20 20,32 8,20" fill="none" stroke="var(--sidebar-accent)" strokeWidth="1.3" opacity="0.85" />
            <line x1="20" y1="2" x2="20" y2="38" stroke="var(--sidebar-accent)" strokeWidth="1" opacity="0.65" />
            <line x1="2" y1="20" x2="38" y2="20" stroke="var(--sidebar-accent)" strokeWidth="1" opacity="0.65" />
            <polygon points="20,14 26,20 20,26 14,20" fill="var(--brand-gold)" />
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
            aria-expanded={!collapsed}
            className="hidden md:flex p-1 mt-1 rounded-md text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-active-text)] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={isArabic ? 'إغلاق القائمة' : 'Close navigation'}
          className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-md text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-active-text)] hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {collapsed && (
        <div className="hidden md:flex justify-center pb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isArabic ? 'توسيع الشريط الجانبي' : 'Expand sidebar'}
            aria-expanded={!collapsed}
            className="p-1.5 rounded-md text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-active-text)] hover:bg-white/10 transition-colors cursor-pointer"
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

      {/* Navigation Links */}
      <nav
        aria-label={isArabic ? 'التنقل الرئيسي' : 'Main Navigation'}
        className="relative z-10 flex-1 overflow-y-auto px-2.5 py-2 space-y-1"
      >
        {PRIMARY_NAV.filter((item) => {
          if (!isAuthenticated || !effectiveAccess) return true;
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
                    w-full min-h-[44px] md:min-h-0 flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-all duration-150 cursor-pointer whitespace-nowrap
                    ${collapsed ? 'justify-center px-2' : ''}
                    ${isActive
                      ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-semibold shadow-sm'
                      : isChildActive
                        ? 'bg-[var(--sidebar-surface)] text-[var(--sidebar-active-text)] font-medium'
                        : 'text-[var(--sidebar-text)] hover:bg-[var(--sidebar-surface)] hover:text-[var(--sidebar-active-text)] font-normal'
                    }
                  `}
                >
                  <span className={isActive ? 'text-[var(--sidebar-active-text)]' : 'text-[var(--sidebar-text-muted)]'}>{item.icon}</span>
                  {!collapsed && (
                    <span className="truncate flex-1 text-start">
                      {isArabic ? item.labelAr : item.labelEn}
                    </span>
                  )}
                  {!collapsed && hasChildren && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${taxExpanded ? 'rotate-180' : ''
                        } ${isActive ? 'text-[var(--sidebar-active-text)]' : 'text-[var(--sidebar-text-muted)]'}`}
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
                        className={`w-full min-h-[44px] md:min-h-0 flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${activeSub
                            ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium'
                            : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-active-text)] hover:bg-white/5'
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
        {!collapsed ? (
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
            <button
              type="button"
              aria-expanded={moreExpanded}
              aria-controls="sidebar-secondary-modules"
              onClick={() => setMoreExpanded((prev) => !prev)}
              className="w-full min-h-[44px] md:min-h-0 px-3 py-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-active-text)] transition-colors cursor-pointer"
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
                    if (!isAuthenticated || !effectiveAccess) return true;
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
                            className={`w-full min-h-[44px] md:min-h-0 flex items-center gap-2.5 px-3 py-1.5 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${isActive
                                ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium'
                                : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-active-text)] hover:bg-white/5'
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
        ) : (
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1" aria-label={isArabic ? 'وحدات المنصة' : 'Platform Modules'}>
            {SECONDARY_MODULES.filter((mod) => {
              if (!isAuthenticated || !effectiveAccess) return true;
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
                  className={`w-full flex items-center justify-center px-2 py-2 rounded-lg transition-colors cursor-pointer ${isActive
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


      {/* Compact Bottom System Status & GCC Skyline */}
      <div className="relative shrink-0 pt-0">

        {!collapsed && (
          <div className="relative z-10 px-3 pb-1 space-y-0.5 text-[10px]">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${healthState.status === 'healthy'
                    ? 'bg-[var(--color-success)]'
                    : healthState.status === 'checking'
                      ? 'bg-[var(--color-warning)]'
                      : 'bg-[var(--color-error)]'
                  }`}
                aria-hidden="true"
              />
              <span className="text-[var(--sidebar-text)] font-medium">
                {isArabic ? 'حالة النظام' : 'System Status'}
              </span>
            </div>

            <div
              className={`ps-3 text-[9.5px] font-medium ${healthState.status === 'healthy'
                  ? 'text-[var(--sidebar-text)]'
                  : healthState.status === 'checking'
                    ? 'text-[var(--color-warning)]'
                    : 'text-[var(--color-error)]'
                }`}
            >
              {healthState.status === 'healthy'
                ? isArabic
                  ? 'الخدمات الأساسية تعمل'
                  : 'Core API operational'
                : healthState.status === 'checking'
                  ? isArabic
                    ? 'جاري التحقق...'
                    : 'Checking /health...'
                  : healthState.status === 'degraded'
                    ? isArabic
                      ? 'تشغيل محدود'
                      : 'Degraded — check readiness'
                    : isArabic
                      ? 'تعذر التحقق'
                      : 'Unverified (probe unreachable)'}
            </div>

            {healthState.updatedAt && (
              <div className="pt-0.5 text-[9px] text-[var(--sidebar-text-muted)] leading-tight">
                <div>{isArabic ? 'آخر تحديث:' : 'Last updated:'}</div>
                <div className="text-[var(--sidebar-text)] tabular-nums">
                  {healthState.updatedAt}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Compact Golden GCC Skyline */}
        <div
          className={`w-full overflow-hidden pointer-events-none select-none ${collapsed
              ? 'h-10'
              : 'h-[65px] flex items-end justify-center'
            }`}
          aria-hidden="true"
        >
          <img
            src="/assets/gcc-skyline-gold.png"
            alt=""
            className={`block mix-blend-lighten ${collapsed
                ? 'w-full h-full object-cover object-center'
                : 'w-full h-auto max-h-[65px] object-contain object-bottom'
              }`}
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 92% 88% at 50% 56%, #000 50%, rgba(0,0,0,0.68) 72%, transparent 98%)',
              maskImage:
                'radial-gradient(ellipse 92% 88% at 50% 56%, #000 50%, rgba(0,0,0,0.68) 72%, transparent 98%)',
            }}
          />
        </div>
      </div>

    </div>
  );

  return (
    <>
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-200 z-30 no-print ${isCollapsed ? 'w-[72px]' : 'w-[248px]'
          }`}
      >
        <div className="sticky top-0 h-screen overflow-hidden">{renderNavContent(isCollapsed)}</div>
      </aside>

      {isMobileOpen && (
        <div
          id="mobile-sidebar-drawer"
          className="md:hidden fixed inset-0 z-50 flex justify-start"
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
