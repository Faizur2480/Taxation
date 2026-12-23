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
  const [taxExpanded, setTaxExpanded] = useState<boolean>(
    ['tax-workspace', 'tax-cit', 'tax-vat', 'tax-wht', 'tax-tp', 'tax-pe', 'tax-treaties', 'tax-precheck'].includes(currentRoute)
  );
  const [moreExpanded, setMoreExpanded] = useState<boolean>(
    SECONDARY_MODULES.some((m) => m.id === currentRoute) || Boolean(effectiveAccess?.isPlatformSuperAdmin)
  );

  // Derive active RBAC role scope badge cleanly from authoritative backend effectiveAccess
  const scopeMeta = (() => {
    if (!isAuthenticated || !effectiveAccess) return null;
    if (effectiveAccess.isPlatformSuperAdmin) {
      return {
        labelEn: 'Global Platform Admin',
        labelAr: 'مشرف المنصة العالمي',
        countryCode: 'ALL',
        accentClass: 'text-[#F2CF88] bg-[#B8862B]/15 border-[#B8862B]/35',
      };
    }
    if (effectiveAccess.isFirmAdminCountries.length > 0) {
      const cc = effectiveAccess.isFirmAdminCountries[0];
      return {
        labelEn: `Firm Admin · ${effectiveAccess.isFirmAdminCountries.join('/')}`,
        labelAr: `مدير مكتب · ${effectiveAccess.isFirmAdminCountries.join('/')}`,
        countryCode: cc,
        accentClass: 'text-[#93C5FD] bg-[#1E3A5F] border-[#2C5282]',
      };
    }
    const primaryRole = effectiveAccess.roles[0];
    if (primaryRole?.roleCategory === 'CLIENT') {
      return {
        labelEn: `Client Portal · ${primaryRole.countryCode}`,
        labelAr: `بوابة العميل · ${primaryRole.countryCode}`,
        countryCode: primaryRole.countryCode,
        accentClass: 'text-[#6EE7B7] bg-[#143D32] border-[#1F6B54]',
      };
    }
    if (primaryRole) {
      return {
        labelEn: isArabic ? primaryRole.roleNameAr : `${primaryRole.roleNameEn}`,
        labelAr: primaryRole.roleNameAr,
        countryCode: effectiveAccess.countryCode !== 'ALL' ? effectiveAccess.countryCode : primaryRole.countryCode,
        accentClass: 'text-[#CBD5E1] bg-white/8 border-white/15',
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
    return () => {
      active = false;
    };
  }, [isArabic]);

  useEffect(() => {
    if (isMobileOpen) {
      previousActiveElement.current = document.activeElement as HTMLElement;
      const focusable = mobileRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable && focusable.length > 0) focusable[0].focus();

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onCloseMobile();
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        previousActiveElement.current?.focus();
      };
    }
  }, [isMobileOpen, onCloseMobile]);

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const navContent = (
    <div className="relative flex flex-col h-full bg-[#10233F] text-[#DCE5F0] border-e border-[#1C3558] overflow-hidden no-print">
      {/* Brand Header matching reference screenshot */}
      <div className={`px-4 pt-5 pb-4 flex items-start justify-between gap-2 shrink-0 ${isCollapsed ? 'px-2.5 justify-center' : ''}`}>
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
            <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="#C5963A" strokeWidth="1.8" />
            <polygon points="20,8 32,20 20,32 8,20" fill="none" stroke="#C5963A" strokeWidth="1.3" opacity="0.85" />
            <line x1="20" y1="2" x2="20" y2="38" stroke="#C5963A" strokeWidth="1" opacity="0.65" />
            <line x1="2" y1="20" x2="38" y2="20" stroke="#C5963A" strokeWidth="1" opacity="0.65" />
            <polygon points="20,14 26,20 20,26 14,20" fill="#B8862B" />
          </svg>
          {!isCollapsed && (
            <div className="leading-[1.22] min-w-0">
              <div className="font-display text-[13px] font-bold tracking-tight text-white truncate">
                {isArabic ? 'منصة ذكاء الأعمال' : 'GCC Business'}
              </div>
              <div className="font-display text-[11.5px] font-medium text-[#E3EAF2] truncate">
                {isArabic ? 'والضرائب والامتثال' : 'Tax & Compliance'}
              </div>
              <div className="font-display text-[10.5px] text-[#9EB2CA] truncate">
                {isArabic ? 'المؤسسية الخليجية' : 'Intelligence Platform'}
              </div>
            </div>
          )}
        </button>

        {!isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="hidden md:flex p-1 mt-1 rounded-md text-[#8FA3BD] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="md:hidden p-1.5 rounded-md text-[#8FA3BD] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {isCollapsed && (
        <div className="hidden md:flex justify-center pb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="p-1.5 rounded-md text-[#8FA3BD] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Compact RBAC Scope Indicator */}
      {!isCollapsed && scopeMeta && (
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
                  onClick={() => {
                    if (hasChildren && !isCollapsed) {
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
                  title={isCollapsed ? (isArabic ? item.labelAr : item.labelEn) : undefined}
                  className={`
                    w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-all duration-150 cursor-pointer whitespace-nowrap
                    ${isCollapsed ? 'justify-center px-2' : ''}
                    ${
                      isActive
                        ? 'bg-gradient-to-r from-[#B8862B] to-[#C89B45] text-white font-semibold shadow-sm'
                        : isChildActive
                        ? 'bg-[#173052] text-white font-medium'
                        : 'text-[#DCE5F0] hover:bg-[#172F52] hover:text-white font-normal'
                    }
                  `}
                >
                  <span className={isActive ? 'text-white' : 'text-[#9DB1CB]'}>{item.icon}</span>
                  {!isCollapsed && (
                    <span className="truncate flex-1 text-start">
                      {isArabic ? item.labelAr : item.labelEn}
                    </span>
                  )}
                  {!isCollapsed && hasChildren && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        taxExpanded ? 'rotate-180' : ''
                      } ${isActive ? 'text-white' : 'text-[#8FA3BD]'}`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>

              {/* Tax Workspace expandable sub-items */}
              {hasChildren && !isCollapsed && taxExpanded && (
                <div className="mt-1 ms-4 ps-3 border-s border-white/15 space-y-0.5">
                  {visibleChildren!.map((child) => {
                    const activeSub = currentRoute === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        aria-current={activeSub ? 'page' : undefined}
                        onClick={() => handleSelectRoute(child.id)}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                          activeSub
                            ? 'bg-[#B8862B]/25 text-[#F2CF88] font-medium'
                            : 'text-[#B2C3D8] hover:text-white hover:bg-white/5'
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
        {!isCollapsed && (
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
            <button
              type="button"
              onClick={() => setMoreExpanded((prev) => !prev)}
              className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] font-medium text-[#8FA3BD] hover:text-white transition-colors cursor-pointer"
            >
              <span>{isArabic ? 'وحدات المنصة والوصول' : 'Modules by Domain'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${moreExpanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {moreExpanded && (
              <div className="mt-1 space-y-2.5">
                {SECONDARY_GROUPS.map((group) => {
                  const visibleMods = group.modules.filter((mod) => {
                    if (!isAuthenticated || !effectiveAccess) return true;
                    return canAccessRoute(mod.id);
                  });
                  if (visibleMods.length === 0) return null;
                  return (
                    <div key={group.id} className="space-y-0.5">
                      <div className="px-3 pt-1 pb-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#7A91AD]">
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
                            className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'bg-[#B8862B] text-white font-medium'
                                : 'text-[#B2C3D8] hover:text-white hover:bg-white/5'
                            }`}
                          >
                            <span className="opacity-80">{mod.icon}</span>
                            <span className="truncate flex-1 text-start">
                              {isArabic ? mod.labelAr : mod.labelEn}
                            </span>
                            {isRestricted && (
                              <Lock className="w-3 h-3 text-[#8FA3BD] shrink-0" aria-hidden="true" />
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
      </nav>

      {/* Bottom System Status (live /health probe) & Gulf Skyline Silhouette */}
      <div className="relative shrink-0 pt-3">
        {!isCollapsed && (
          <div className="relative z-10 px-4 pb-3 space-y-1 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  healthState.status === 'healthy'
                    ? 'bg-[#4ADE80]'
                    : healthState.status === 'checking'
                    ? 'bg-[#FBBF24]'
                    : 'bg-[#F87171]'
                }`}
                aria-hidden="true"
              />
              <span className="text-[#E3EAF2] font-medium">
                {isArabic ? 'حالة النظام' : 'System Status'}
              </span>
            </div>
            <div
              className={`ps-4 text-[10.5px] font-medium ${
                healthState.status === 'healthy'
                  ? 'text-[#6EE7B7]'
                  : healthState.status === 'checking'
                  ? 'text-[#FDE68A]'
                  : 'text-[#FCA5A5]'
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
              <div className="pt-1.5 text-[10px] text-[#8FA3BD] leading-tight">
                <div>{isArabic ? 'آخر تحديث:' : 'Last updated:'}</div>
                <div className="text-[#B8C7D9] tabular-nums">{healthState.updatedAt}</div>
              </div>
            )}
          </div>
        )}

        {/* Golden GCC Skyline artwork blended into navy rail */}
        <div
          className={`w-full pointer-events-none select-none ${
            isCollapsed ? 'h-14 overflow-hidden' : 'mt-1'
          }`}
          aria-hidden="true"
        >
          <img
            src="/assets/gcc-skyline-gold.png"
            alt=""
            className={`w-full block mix-blend-lighten ${
              isCollapsed ? 'h-full object-cover object-center' : 'h-auto object-cover object-bottom'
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
        className={`hidden md:block shrink-0 transition-[width] duration-200 z-30 no-print ${
          isCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen overflow-hidden">{navContent}</div>
      </aside>

      {isMobileOpen && (
        <div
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
            className="relative flex-1 flex flex-col max-w-[260px] w-full bg-[#10233F] shadow-2xl z-10"
          >
            {navContent}
          </div>
        </div>
      )}
    </>
  );
};
