import React from 'react';
import {
  Menu,
  Search,
  Calendar,
  Building2,
  ChevronDown,
  Lock,
} from 'lucide-react';
import { CountryFlagIcon } from '../country';
import { NotificationCenter } from './NotificationCenter';
import { UserMenu } from './UserMenu';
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
  currentOrg: OrganizationTenant;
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
  onOpenMobileSidebar: () => void;
  onOpenCommandPalette: () => void;
}

const JURISDICTION_LABELS: Array<{ code: GCCCountry | 'ALL'; en: string; ar: string }> = [
  { code: 'ALL', en: 'All GCC', ar: 'جميع دول الخليج' },
  { code: 'AE', en: 'UAE', ar: 'الإمارات' },
  { code: 'SA', en: 'KSA', ar: 'السعودية' },
  { code: 'QA', en: 'Qatar', ar: 'قطر' },
  { code: 'BH', en: 'Bahrain', ar: 'البحرين' },
  { code: 'OM', en: 'Oman', ar: 'عُمان' },
  { code: 'KW', en: 'Kuwait', ar: 'الكويت' },
];

export const TopNav: React.FC<TopNavProps> = ({
  currentOrg,
  onSelectOrg,
  selectedCountry,
  onSelectCountry,
  currentPersona,
  onOpenPersonaModal,
  onNavigate,
  currentLang,
  onToggleLang,
  onOpenMobileSidebar,
  onOpenCommandPalette,
}) => {
  const isArabic = currentLang === 'ar';
  const {
    financialPeriod,
    setFinancialPeriod,
    isRestrictedPreview,
    isAuthenticated,
    organizations,
    activeOrganization,
    switchOrganization,
  } = useWorkspace();

  const hasLiveOrgs = isAuthenticated && organizations.length > 0;

  return (
    <header className="h-[68px] px-4 sm:px-6 bg-[var(--surface)] border-b border-[var(--border)] sticky top-0 z-20 flex items-center justify-between gap-3 no-print">
      {/* Start: Mobile menu + Organization / Entity / FY Selectors matching screenshot */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={isArabic ? 'فتح القائمة الرئيسية' : 'Open navigation menu'}
          className="md:hidden p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Organization Selector (live multi-tenant switcher when authenticated) */}
        <div className="relative flex items-center h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors">
          <Building2 className="w-3.5 h-3.5 text-[#4A5A70] shrink-0 me-2" aria-hidden="true" />
          <select
            aria-label={isArabic ? 'اختر المؤسسة' : 'Select organization'}
            value={hasLiveOrgs ? (activeOrganization?.id || organizations[0].id) : currentOrg.id}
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
              } else {
                const found = DEMO_ORGANIZATIONS.find((o) => o.id === targetId);
                if (found) onSelectOrg(found);
              }
            }}
            className="appearance-none bg-transparent text-[13px] font-medium text-[var(--text-primary)] pe-5 focus:outline-none cursor-pointer max-w-[140px] sm:max-w-[195px] truncate"
          >
            {hasLiveOrgs
              ? organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.tenantName} ({org.roleCode})
                  </option>
                ))
              : DEMO_ORGANIZATIONS.map((org) => (
                  <option key={org.id} value={org.id}>
                    {isArabic ? org.nameAr : org.nameEn}
                  </option>
                ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute end-2.5"
            aria-hidden="true"
          />
        </div>

        {/* Entity / Jurisdiction Selector (All GCC) */}
        <div className="relative hidden sm:flex items-center h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors">
          <CountryFlagIcon code={selectedCountry} size="xs" decorative className="me-2" />
          <select
            aria-label={isArabic ? 'اختر الدولة الخليجية' : 'Select GCC jurisdiction'}
            value={selectedCountry}
            onChange={(e) => onSelectCountry(e.target.value as GCCCountry | 'ALL')}
            className="appearance-none bg-transparent text-[13px] font-medium text-[var(--text-primary)] pe-5 focus:outline-none cursor-pointer"
          >
            {JURISDICTION_LABELS.map((j) => (
              <option key={j.code} value={j.code}>
                {isArabic ? j.ar : j.en}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute end-2.5"
            aria-hidden="true"
          />
        </div>

        {/* Financial Year Selector (FY 2026) */}
        <div className="relative hidden lg:flex items-center h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors">
          <Calendar className="w-3.5 h-3.5 text-[#4A5A70] shrink-0 me-2" aria-hidden="true" />
          <select
            aria-label={isArabic ? 'اختر السنة المالية' : 'Select financial year'}
            value={financialPeriod}
            onChange={(e) => setFinancialPeriod(e.target.value)}
            className="appearance-none bg-transparent text-[13px] font-medium text-[var(--text-primary)] pe-5 tabular-nums focus:outline-none cursor-pointer"
          >
            {FINANCIAL_PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {isArabic ? p.labelAr : p.labelEn}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute end-2.5"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* End: Global Search, Preview Notice, Lang Toggle, Notifications, User Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {isRestrictedPreview && (
          <span
            title={isArabic ? 'وضع القراءة فقط — الصلاحيات الإدارية معطلة' : 'Read-only non-privileged preview'}
            className="hidden xl:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#FBF2DD] border border-[#EED49B] text-[11px] font-medium text-[#8C6111] whitespace-nowrap"
          >
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>{isArabic ? 'معاينة قراءة فقط' : 'Read-Only Preview'}</span>
          </span>
        )}

        {/* Global Search pill matching screenshot */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={isArabic ? 'البحث في المعاملات والمستندات' : 'Search transactions, documents'}
          className="hidden md:flex items-center gap-2.5 h-9 w-[210px] lg:w-[270px] px-3.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] text-[12.5px] text-[var(--text-muted)] transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4 text-[#5B6B82] shrink-0" aria-hidden="true" />
          <span className="truncate flex-1 text-start">
            {isArabic ? 'ابحث في المعاملات والمستندات...' : 'Search transactions, documents...'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={isArabic ? 'بحث' : 'Search'}
          className="md:hidden h-9 w-9 flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] cursor-pointer"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Compact Language Switcher for effortless EN/AR RTL testing */}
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
