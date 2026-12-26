import React, { useState, useMemo } from 'react';
import {
  Menu,
  Search,
  Calendar,
  Building2,
  ChevronDown,
  Lock,
  FlaskConical,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import { CountrySelect, CountrySelectOption, GCC_ACTIVE_COUNTRIES } from '../country';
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
  onOpenDemo96Modal?: () => void;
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
  onOpenDemo96Modal,
  allowedJurisdictions,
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

  const [orgSwitching, setOrgSwitching] = useState(false);
  const [orgSwitchError, setOrgSwitchError] = useState<string | null>(null);

  const hasLiveOrgs = isAuthenticated && organizations.length > 0;
  const showPreviewOrgs = isRestrictedPreview && !isAuthenticated;

  const jurisdictionOptions = useMemo<CountrySelectOption[] | undefined>(() => {
    if (!allowedJurisdictions || allowedJurisdictions.length === 0) return undefined;
    const opts: CountrySelectOption[] = [];
    if (allowedJurisdictions.includes('ALL')) {
      opts.push({ code: 'ALL', labelEn: 'All GCC', labelAr: 'جميع دول الخليج' });
    }
    for (const meta of GCC_ACTIVE_COUNTRIES) {
      if (allowedJurisdictions.includes(meta.code as GCCCountry)) {
        opts.push({
          code: meta.code,
          labelEn: meta.shortNameEn,
          labelAr: meta.shortNameAr,
        });
      }
    }
    return opts;
  }, [allowedJurisdictions]);

  const isJurisdictionLocked = Boolean(
    allowedJurisdictions && allowedJurisdictions.length > 0 && allowedJurisdictions.length <= 1
  );

  return (
    <div className="sticky top-0 z-20 no-print">
      <header className="h-[68px] px-4 sm:px-6 bg-[var(--surface)] border-b border-[var(--border)] flex items-center justify-between gap-3">
        {/* Start: Mobile menu + Organization / Entity / Jurisdiction / FY Selectors */}
        <div className="flex items-center gap-2 min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            id="mobile-sidebar-toggle"
            type="button"
            onClick={onOpenMobileSidebar}
            aria-expanded={isMobileSidebarOpen}
            aria-controls="mobile-sidebar-drawer"
            aria-label={isArabic ? 'فتح القائمة الرئيسية' : 'Open navigation menu'}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Organization Selector — never substitutes demo organizations in authenticated mode */}
          <div className="relative flex items-center h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)] transition-colors">
            {orgSwitching ? (
              <Loader2 className="w-3.5 h-3.5 text-[var(--text-secondary)] animate-spin shrink-0 me-2" aria-hidden="true" />
            ) : (
              <Building2 className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 me-2" aria-hidden="true" />
            )}
            <select
              aria-label={isArabic ? 'اختر المؤسسة' : 'Select organization'}
              disabled={(isAuthenticated && !hasLiveOrgs) || orgSwitching}
              value={
                hasLiveOrgs
                  ? activeOrganization?.id || organizations[0]?.id || ''
                  : showPreviewOrgs
                    ? currentOrg?.id || DEMO_ORGANIZATIONS[0].id
                    : ''
              }
              onChange={(e) => {
                const targetId = e.target.value;
                setOrgSwitchError(null);
                if (hasLiveOrgs) {
                  setOrgSwitching(true);
                  void switchOrganization(targetId)
                    .then((res) => {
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
                      } else {
                        setOrgSwitchError(
                          res.error ||
                            (isArabic
                              ? 'تعذر تبديل المؤسسة. يرجى المحاولة مرة أخرى.'
                              : 'Unable to switch organization. Please try again.')
                        );
                      }
                    })
                    .catch(() => {
                      setOrgSwitchError(
                        isArabic
                          ? 'حدث خطأ أثناء تبديل المؤسسة.'
                          : 'An error occurred while switching organizations.'
                      );
                    })
                    .finally(() => {
                      setOrgSwitching(false);
                    });
                } else if (showPreviewOrgs) {
                  const found = DEMO_ORGANIZATIONS.find((o) => o.id === targetId);
                  if (found) onSelectOrg(found);
                }
              }}
              className="appearance-none bg-transparent text-[13px] font-medium text-[var(--text-primary)] pe-5 focus:outline-none cursor-pointer max-w-[140px] sm:max-w-[180px] truncate disabled:opacity-60 disabled:cursor-default"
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
          <div className="hidden sm:flex items-center gap-1">
            <CountrySelect
              value={selectedCountry}
              onChange={(code) => onSelectCountry(code as GCCCountry | 'ALL')}
              includeAll={!jurisdictionOptions}
              options={jurisdictionOptions}
              disabled={isJurisdictionLocked}
              allLabelEn="All GCC"
              allLabelAr="جميع دول الخليج"
              labelFormat="short"
              currentLang={currentLang}
              compact
              ariaLabel={
                isJurisdictionLocked
                  ? isArabic
                    ? 'نطاق الدولة مقيد'
                    : 'Jurisdiction scope locked'
                  : isArabic
                  ? 'اختر الدولة الخليجية'
                  : 'Select GCC jurisdiction'
              }
              buttonClassName="min-w-[116px] border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
            />
            {isJurisdictionLocked && (
              <Lock
                className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                aria-label={isArabic ? 'نطاق الدولة مقيد' : 'Jurisdiction locked'}
              />
            )}
          </div>

          {/* Financial Year Selector */}
          <div className="relative hidden xl:flex items-center h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)] transition-colors">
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
            <button
              type="button"
              data-testid="demo-session-badge"
              onClick={onOpenDemo96Modal}
              title={isArabic ? 'فتح لوحة العرض التجريبي (96 شخصية)' : 'Open 96-Persona GCC Demo Control Panel'}
              className="hidden lg:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[11px] font-medium text-[var(--status-warning-fg)] hover:brightness-95 transition cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3 h-3" aria-hidden="true" />
              <span>{isArabic ? 'جلسة تجريبية · 96 شخصية' : 'Demo Session · 96 Personas'}</span>
            </button>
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
            className="hidden md:flex items-center gap-2 h-9 w-[190px] lg:w-[230px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] text-[12.5px] text-[var(--text-muted)] transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            <span className="truncate flex-1 text-start">
              {isArabic ? 'ابحث في المعاملات...' : 'Search...'}
            </span>
            <kbd className="hidden lg:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] shrink-0">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={isArabic ? 'بحث' : 'Search'}
            className="md:hidden h-9 w-9 flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>

          {/* Compact Language Switcher */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={isArabic ? 'Switch to English' : 'التحويل إلى العربية'}
            className="hidden sm:inline-flex items-center h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] text-[12px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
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

      {/* Surface real organization switch failures instead of silently dropping them */}
      {orgSwitchError && (
        <div
          role="alert"
          className="px-4 sm:px-6 py-2 bg-[var(--status-critical-bg)] border-b border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{orgSwitchError}</span>
          </span>
          <button
            type="button"
            onClick={() => setOrgSwitchError(null)}
            aria-label={isArabic ? 'إغلاق التنبيه' : 'Dismiss error'}
            className="p-0.5 rounded hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
