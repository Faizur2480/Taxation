import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Cpu,
  Building2,
  FolderTree,
  TableProperties,
  Scale,
  FileCheck,
  DollarSign,
  GitBranch,
  MapPin,
  Globe,
  Calendar,
  ShieldAlert,
  ShieldCheck,
  FileText,
  CheckSquare,
  Archive,
  Layers,
  PieChart,
  Network,
  Lock,
  Palette,
  Users,
  Bell,
  Smartphone,
  Briefcase,
  Clock,
  Receipt,
  FileSpreadsheet,
  ArrowUpRight,
  ArrowDownLeft,
  Landmark,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  AppRoute,
  PRACTICE_NAV_ENTRIES,
  BUSINESS_NAV_ENTRIES,
  PLATFORM_NAV_ENTRIES,
  WorkspaceMode,
  WorkspaceNavEntry,
} from '../../types/navigation';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

interface SidebarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  currentLang: Language;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  Activity: <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />,
  BookOpen: <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Cpu: <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Users: <Users className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Building2: <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
  FolderTree: <FolderTree className="w-4 h-4 shrink-0" aria-hidden="true" />,
  TableProperties: <TableProperties className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Scale: <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />,
  FileCheck: <FileCheck className="w-4 h-4 shrink-0" aria-hidden="true" />,
  DollarSign: <DollarSign className="w-4 h-4 shrink-0" aria-hidden="true" />,
  GitBranch: <GitBranch className="w-4 h-4 shrink-0" aria-hidden="true" />,
  MapPin: <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Globe: <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Calendar: <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />,
  ShieldAlert: <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />,
  ShieldCheck: <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />,
  FileText: <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />,
  CheckSquare: <CheckSquare className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Archive: <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Layers: <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />,
  PieChart: <PieChart className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Network: <Network className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Lock: <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Palette: <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Bell: <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Smartphone: <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Briefcase: <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Clock: <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Receipt: <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />,
  FileSpreadsheet: <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />,
  ArrowUpRight: <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />,
  ArrowDownLeft: <ArrowDownLeft className="w-4 h-4 shrink-0" aria-hidden="true" />,
  Landmark: <Landmark className="w-4 h-4 shrink-0" aria-hidden="true" />,
};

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
  const { workspaceMode, setWorkspaceMode, workspace } = useWorkspace();
  const [platformExpanded, setPlatformExpanded] = useState<boolean>(true);
  const mobileRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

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
        if (e.key === 'Tab' && mobileRef.current) {
          const items = mobileRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (items.length > 0) {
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
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        previousActiveElement.current?.focus();
      };
    }
  }, [isMobileOpen, onCloseMobile]);

  const primaryEntries: WorkspaceNavEntry[] =
    workspaceMode === 'practice' ? PRACTICE_NAV_ENTRIES : BUSINESS_NAV_ENTRIES;

  const handleWorkspaceSwitch = (mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
    if (currentRoute !== 'dashboard') {
      const targetList = mode === 'practice' ? PRACTICE_NAV_ENTRIES : BUSINESS_NAV_ENTRIES;
      const stillValid = targetList.some((e) => e.id === currentRoute) ||
        PLATFORM_NAV_ENTRIES.some((e) => e.id === currentRoute);
      if (!stillValid) onNavigate('dashboard');
    }
  };

  const renderNavItem = (item: WorkspaceNavEntry) => {
    const isActive = currentRoute === item.id;
    const isRestricted =
      item.requiredPermission === 'admin:all' &&
      workspace.role !== 'SUPER_ADMIN' &&
      !workspace.isSuperAdmin;

    const icon = ICON_MAP[item.iconName] || <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />;

    return (
      <button
        key={item.id}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => {
          onNavigate(item.id);
          onCloseMobile();
        }}
        title={isCollapsed ? (isArabic ? item.labelAr : item.labelEn) : undefined}
        className={`
          relative w-full flex items-center gap-2.5 px-3 py-1.5 rounded-[var(--radius-standard)] text-[13px] transition-colors duration-150 group text-start cursor-pointer whitespace-nowrap
          ${
            isActive
              ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium'
              : 'text-[var(--sidebar-text)] hover:text-white hover:bg-[var(--sidebar-surface)]/80 font-normal'
          }
          ${isCollapsed ? 'justify-center px-2 py-2' : ''}
        `}
      >
        {isActive && !isCollapsed && (
          <span
            aria-hidden="true"
            className="absolute start-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--sidebar-accent)]"
          />
        )}
        <span
          className={`shrink-0 transition-colors ${
            isActive ? 'text-[var(--sidebar-accent)]' : 'text-[var(--sidebar-text-muted)] group-hover:text-white'
          }`}
        >
          {icon}
        </span>

        {!isCollapsed && (
          <span className="truncate flex-1">{isArabic ? item.labelAr : item.labelEn}</span>
        )}
        {!isCollapsed && isRestricted && (
          <Lock className="w-3 h-3 text-[var(--sidebar-text-muted)] shrink-0" aria-hidden="true" />
        )}
      </button>
    );
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] border-e border-[var(--sidebar-border)] no-print">
      {/* Brand Header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-[var(--sidebar-border)] shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-7 h-7 rounded-[var(--radius-small)] bg-[var(--sidebar-surface)] border border-[var(--sidebar-accent)]/50 flex items-center justify-center text-[var(--sidebar-accent)] shrink-0">
            <Scale className="w-4 h-4" aria-hidden="true" />
          </div>
          {!isCollapsed && (
            <span className="font-display text-[14px] font-bold tracking-tight text-white truncate whitespace-nowrap">
              {isArabic ? 'النظام المالي الخليجي' : 'GCC Finance OS'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden md:flex p-1.5 rounded-[var(--radius-small)] text-[var(--sidebar-text-muted)] hover:text-white hover:bg-[var(--sidebar-surface)] transition-colors cursor-pointer"
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          ) : (
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="md:hidden p-1.5 rounded-[var(--radius-small)] text-[var(--sidebar-text-muted)] hover:text-white hover:bg-[var(--sidebar-surface)] cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Dual Workspace Switcher */}
      <div className="px-2.5 pt-3 pb-2 shrink-0">
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => handleWorkspaceSwitch(workspaceMode === 'practice' ? 'business' : 'practice')}
            title={
              workspaceMode === 'practice'
                ? 'Switch to Business Workspace'
                : 'Switch to Practice Workspace'
            }
            className="w-full py-2 rounded-[var(--radius-standard)] bg-[var(--sidebar-surface)] text-[var(--sidebar-accent)] flex items-center justify-center cursor-pointer hover:bg-[var(--sidebar-active-bg)] transition-colors"
          >
            {workspaceMode === 'practice' ? (
              <Briefcase className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Building2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        ) : (
          <div
            role="tablist"
            aria-label={isArabic ? 'التبديل بين مساحة الممارسة والأعمال' : 'Workspace mode switcher'}
            className="grid grid-cols-2 gap-1 p-0.5 rounded-[var(--radius-standard)] bg-black/20 border border-[var(--sidebar-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'practice'}
              onClick={() => handleWorkspaceSwitch('practice')}
              className={`py-1.5 px-2 rounded-[var(--radius-small)] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                workspaceMode === 'practice'
                  ? 'bg-[var(--sidebar-active-bg)] text-white border border-[var(--sidebar-accent)]/40'
                  : 'text-[var(--sidebar-text-muted)] hover:text-white'
              }`}
            >
              {isArabic ? 'الممارسة' : 'Practice'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'business'}
              onClick={() => handleWorkspaceSwitch('business')}
              className={`py-1.5 px-2 rounded-[var(--radius-small)] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                workspaceMode === 'business'
                  ? 'bg-[var(--sidebar-active-bg)] text-white border border-[var(--sidebar-accent)]/40'
                  : 'text-[var(--sidebar-text-muted)] hover:text-white'
              }`}
            >
              {isArabic ? 'الأعمال' : 'Business'}
            </button>
          </div>
        )}
      </div>

      {/* Navigation Sections */}
      <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
        {/* Primary Context-Sensitive Workspace Links */}
        <div className="space-y-0.5">
          {!isCollapsed && (
            <div className="px-3 pb-1 text-[11px] font-medium text-[var(--sidebar-text-muted)]">
              {workspaceMode === 'practice'
                ? isArabic
                  ? 'مساحة الممارسة الاستشارية'
                  : 'Practice Workspace'
                : isArabic
                ? 'مساحة العمليات المالية'
                : 'Business Workspace'}
            </div>
          )}
          {primaryEntries.map(renderNavItem)}
        </div>

        {/* Platform & Statutory Tools */}
        <div className="space-y-0.5 pt-2 border-t border-[var(--sidebar-border)]">
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => setPlatformExpanded((prev) => !prev)}
              className="w-full px-3 pb-1 flex items-center justify-between text-[11px] font-medium text-[var(--sidebar-text-muted)] hover:text-white cursor-pointer"
            >
              <span>{isArabic ? 'الوحدات النظامية والمنصة' : 'Statutory & Platform'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${platformExpanded ? '' : '-rotate-90 rtl:rotate-90'}`}
                aria-hidden="true"
              />
            </button>
          )}
          {(isCollapsed || platformExpanded) && PLATFORM_NAV_ENTRIES.map(renderNavItem)}
        </div>
      </nav>

      {/* Quiet Jurisdiction Scope Footer */}
      {!isCollapsed && (
        <div className="px-4 py-2.5 border-t border-[var(--sidebar-border)] text-[11px] text-[var(--sidebar-text-muted)] flex items-center justify-between">
          <span>{isArabic ? '٦ ولايات خليجية' : '6 GCC Jurisdictions'}</span>
          <span className="font-mono text-[10px] text-[var(--sidebar-accent)]">
            {workspace.defaultCurrency.isoCode}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-200 z-30 no-print ${
          isCollapsed ? 'w-[68px]' : 'w-60'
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
            className="relative flex-1 flex flex-col max-w-xs w-full bg-[var(--sidebar-bg)] border-e border-[var(--sidebar-border)] shadow-[var(--shadow-elevated)] z-10"
          >
            {navContent}
          </div>
        </div>
      )}
    </>
  );
};
