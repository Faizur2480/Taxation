import React from 'react';
import {
  Menu,
  Search,
  Calendar,
  Building2,
  ChevronDown,
  Lock,
  FlaskConical,
} from 'lucide-react';
import { CountrySelect } from '../country';
import { NotificationCenter } from './NotificationCenter';
import { UserMenu } from './UserMenu';
import { EntitySelector } from './EntitySelector';
import {
  OrganizationTenant,
  DEMO_ORGANIZATIONS,
  AppRoute,
  FINANCIAL_PERIODS,
} from '../../types/navigation';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { GCCCountry } from '../../types/architecture';
import { ConsultancyUserPersona } from '../../types/rbac';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

interface TopNavProps {
  currentOrg: OrganizationTenant | null;
  onSelectOrg: (org: OrganizationTenant) => void;
  entities: LegalEntity[];
  selectedEntity: LegalEntity | null;
  onSelectEntity: (entity: LegalEntity) => void;
  selectedCountry: GCCCountry | 'ALL';
  onSelectCountry: (country: GCCCountry | 'ALL') => void;
  currentPersona: ConsultancyUserPersona;
  onOpenPersonaModal: () => void;
  allowedJurisdictions?: (GCCCountry | 'ALL')[];
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  currentLang: Language;
  onToggleLang: () => void;
  isMobileSidebarOpen?: boolean;
  onOpenMobileSidebar: () => void;
  onOpenCommandPalette: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  currentOrg,
  onSelectOrg,
  entities,
  selectedEntity,
  onSelectEntity,
  selectedCountry,
  onSelectCountry,
  currentPersona,
  onOpenPersonaModal,
  onNavigate,
  currentLang,
  onToggleLang,
  isMobileSidebarOpen = false,
  onOpenMobileSidebar,
  onOpenCommandPalette,
}) => {
  const isArabic = currentLang === 'ar';
  const {
    financialPeriod,
    setFinancialPeriod,
    isRestrictedPreview,
    isDemoSession,
    isAuthenticated,
    organizations,
    activeOrganization,
    switchOrganization,
    entitiesLoading,
    entitiesError,
  } = useWorkspace();

  const hasLiveOrgs = isAuthenticated && organizations.length > 0;
  const showPreviewOrgs = isRestrictedPreview && !isAuthenticated;

  return (
    <header className="h-[68px] px-4 sm:px-6 bg-[var(--surface)] border-b border-[var(--border)] sticky top-0 z-20 flex items-center justify-between gap-3 no-print">
      {/* Start: Mobile menu + Organization / Entity / Jurisdiction / FY Selectors */}
      <div className="flex items-center gap-2 min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          id="mobile-sidebar-toggle"
          type="button"
          onClick={onOpenMobileSidebar}
          aria-expanded={isMobileSidebarOpen}
          aria-controls="mobile-sidebar-drawer"
          aria-label={isArabic ? 'فتح القائمة الرئيسية' : 'Open navigation menu'}
          className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Organization Selector — never substitutes demo organizations in authenticated mode */}
        <div className="relative flex items-center h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors">
          <Building2 className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 me-2" aria-hidden="true" />
          <select
            aria-label={isArabic ? 'اختر المؤسسة' : 'Select organization'}
            disabled={isAuthenticated && !hasLiveOrgs}
            value={
              hasLiveOrgs
                ? activeOrganization?.id || organizations[0].id
                : showPreviewOrgs
                  ? currentOrg?.id || DEMO_ORGANIZATIONS[0].id
                  : ''
            }
            onChange={(e) => {
              const targetId = e.target.value;
              if (hasLiveOrgs) {
                void switchOrganization(targetId).then((res) => {
                  if (res.ok) {
                    const org = organizations.find((o) => o.id === targetId);
                    if (org) {
                      onSelectOrg({
                        id: org.id,
                        nameEn: org.tenantName,
                        nameAr: org.tenantName,
                        country: org.primaryCountry,
                        flag: org.primaryCountry,
                        entityCount: org.activeEntityCount,
                        currency: org.defaultCurrency,
                        tier: org.operatingModel === 'CONSULTANCY' ? 'Enterprise' : 'Holding Group',
                        status: org.status === 'ACTIVE' ? 'ACTIVE' : 'AUDIT_PENDING',
                      });
                    }
                  }
                });
              } else if (showPreviewOrgs) {
                const found = DEMO_ORGANIZATIONS.find((o) => o.id === targetId);
                if (found) onSelectOrg(found);
              }
            }}
            className="appearance-none bg-transparent text-[13px] font-medium text-[var(--text-primary)] pe-5 focus:outline-none cursor-pointer max-w-[130px] sm:max-w-[180px] truncate disabled:opacity-60 disabled:cursor-default"
          >
            {hasLiveOrgs ? (
              organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.tenantName} ({org.roleCode})
                </option>
              ))
            ) : showPreviewOrgs ? (
              DEMO_ORGANIZATIONS.map((org) => (
                <option key={org.id} value={org.id}>
                  {isArabic ? org.nameAr : org.nameEn}
                </option>
              ))
            ) : (
              <option value="">
                {isArabic ? 'المؤسسة الحالية' : 'Active Organization'}
              </option>
            )}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute end-2.5"
            aria-hidden="true"
          />
        </div>

        {/* Authoritative Legal Entity Selector */}
        <div className="hidden md:block">
          <EntitySelector
            entities={entities}
            selectedEntity={selectedEntity}
            onSelectEntity={onSelectEntity}
            currentLang={currentLang}
            loading={entitiesLoading}
            error={entitiesError}
          />
        </div>

        {/* GCC Jurisdiction Filter (custom dropdown with SVG flags on every option) */}
        <div className="hidden sm:block">
          <CountrySelect
            value={selectedCountry}
            onChange={(code) => onSelectCountry(code as GCCCountry | 'ALL')}
            includeAll
            allLabelEn="All GCC"
            allLabelAr="جميع دول الخليج"
            labelFormat="short"
            currentLang={currentLang}
            compact
            ariaLabel={isArabic ? 'اختر الدولة الخليجية' : 'Select GCC jurisdiction'}
            buttonClassName="min-w-[116px] border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
          />
        </div>

        {/* Financial Year Selector */}
        <div className="relative hidden xl:flex items-center h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors">
          <Calendar className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 me-1.5" aria-hidden="true" />
          <select
            aria-label={isArabic ? 'اختر السنة المالية' : 'Select financial year'}
            value={financialPeriod}
            onChange={(e) => setFinancialPeriod(e.target.value)}
            className="appearance-none bg-transparent text-[12.5px] font-medium text-[var(--text-primary)] pe-4 tabular-nums focus:outline-none cursor-pointer"
          >
            {FINANCIAL_PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {isArabic ? p.labelAr : p.labelEn}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute end-2"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* End: Environment Badge, Global Search, Lang Toggle, Notifications, User Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {isDemoSession && isAuthenticated && (
          <span
            data-testid="demo-session-badge"
            title={isArabic ? 'جلسة تجريبية ببيانات افتراضية' : 'Authenticated synthetic demo session'}
            className="hidden lg:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[11px] font-medium text-[var(--status-warning-fg)] whitespace-nowrap"
          >
            <FlaskConical className="w-3 h-3" aria-hidden="true" />
            <span>{isArabic ? 'جلسة تجريبية' : 'Demo Session'}</span>
          </span>
        )}

        {isRestrictedPreview && (
          <span
            title={isArabic ? 'وضع القراءة فقط — الصلاحيات الإدارية معطلة' : 'Read-only non-privileged preview'}
            className="hidden lg:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[11px] font-medium text-[var(--status-warning-fg)] whitespace-nowrap"
          >
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>{isArabic ? 'معاينة قراءة فقط' : 'Read-Only Preview'}</span>
          </span>
        )}

        {/* Global Search */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={isArabic ? 'البحث في المعاملات والمستندات' : 'Search transactions, documents'}
          className="hidden lg:flex items-center gap-2 h-9 w-[190px] xl:w-[230px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] text-[12.5px] text-[var(--text-muted)] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
          <span className="truncate flex-1 text-start">
            {isArabic ? 'ابحث في المعاملات...' : 'Search...'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={isArabic ? 'بحث' : 'Search'}
          className="lg:hidden min-h-[44px] min-w-[44px] h-9 w-9 flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] cursor-pointer"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Compact Language Switcher */}
        <button
          type="button"
          onClick={onToggleLang}
          aria-label={isArabic ? 'Switch to English' : 'التحويل إلى العربية'}
          className="hidden sm:inline-flex items-center h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[12px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
        >
          {isArabic ? 'EN' : 'العربية'}
        </button>

        <NotificationCenter
          currentLang={currentLang}
          onNavigateRoute={(r) => onNavigate(r as AppRoute)}
        />

        <UserMenu
          currentPersona={currentPersona}
          onOpenPersonaModal={onOpenPersonaModal}
          onNavigateToRbac={() => onNavigate('settings')}
          currentLang={currentLang}
          onToggleLang={onToggleLang}
        />
      </div>
    </header>
  );
};
