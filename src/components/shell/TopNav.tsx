import React from 'react';
import {
  Menu,
  Search,
  ChevronRight,
  Sun,
  Moon,
  Globe,
  Shield,
  Calendar,
  Building2,
} from 'lucide-react';
import { JurisdictionSwitcher } from './JurisdictionSwitcher';
import { NotificationCenter } from './NotificationCenter';
import { UserMenu } from './UserMenu';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { OrganizationTenant, AppRoute, NAV_ITEMS, FINANCIAL_PERIODS } from '../../types/navigation';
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

export const TopNav: React.FC<TopNavProps> = ({
  entities,
  selectedEntity,
  onSelectEntity,
  currentPersona,
  onOpenPersonaModal,
  currentRoute,
  onNavigate,
  currentLang,
  onToggleLang,
  onOpenMobileSidebar,
  onOpenCommandPalette,
}) => {
  const isArabic = currentLang === 'ar';
  const { isDark, toggleTheme } = useTheme();
  const { workspaceMode, financialPeriod, setFinancialPeriod } = useWorkspace();
  const activeNavItem = NAV_ITEMS.find((item) => item.id === currentRoute);

  return (
    <header className="h-14 px-3 sm:px-5 bg-[var(--surface)] border-b border-[var(--border)] sticky top-0 z-20 flex items-center justify-between gap-3 no-print">
      {/* Start: Mobile trigger & Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label={isArabic ? 'فتح القائمة الرئيسية' : 'Open navigation menu'}
          className="md:hidden p-2 rounded-[var(--radius-standard)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <nav
          aria-label={isArabic ? 'مسار التنقل' : 'Breadcrumb'}
          className="flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] min-w-0 whitespace-nowrap"
        >
          <span className="hidden lg:inline text-[var(--text-muted)]">
            {workspaceMode === 'practice'
              ? isArabic
                ? 'الممارسة'
                : 'Practice'
              : isArabic
              ? 'الأعمال'
              : 'Business'}
          </span>
          <ChevronRight
            className="hidden lg:inline w-3.5 h-3.5 shrink-0 opacity-50 rtl:rotate-180"
            aria-hidden="true"
          />
          <span className="font-display font-bold text-[var(--text-primary)] truncate">
            {activeNavItem ? (isArabic ? activeNavItem.labelAr : activeNavItem.labelEn) : currentRoute}
          </span>
        </nav>
      </div>

      {/* End: Enterprise context selectors & utility actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Company / Entity Selector */}
        {entities.length > 0 && (
          <div className="hidden xl:flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--border)] bg-[var(--surface-elevated)] text-xs">
            <Building2 className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0" aria-hidden="true" />
            <select
              aria-label={isArabic ? 'اختر الشركة أو الكيان' : 'Select company or legal entity'}
              value={selectedEntity?.id || ''}
              onChange={(e) => {
                const match = entities.find((ent) => ent.id === e.target.value);
                if (match) onSelectEntity(match);
              }}
              className="bg-transparent text-[var(--text-primary)] font-medium max-w-[165px] truncate focus:outline-none cursor-pointer"
            >
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {isArabic ? ent.legalNameAr : ent.legalNameEn} ({ent.countryCode})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Financial Period Selector */}
        <div className="hidden lg:flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--border)] bg-[var(--surface-elevated)] text-xs">
          <Calendar className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0" aria-hidden="true" />
          <select
            aria-label={isArabic ? 'اختر الفترة المالية' : 'Select financial period'}
            value={financialPeriod}
            onChange={(e) => setFinancialPeriod(e.target.value)}
            className="bg-transparent text-[var(--text-primary)] font-medium tabular-nums focus:outline-none cursor-pointer"
          >
            {FINANCIAL_PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {isArabic ? p.labelAr : p.labelEn}
              </option>
            ))}
          </select>
        </div>

        <JurisdictionSwitcher />

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={isArabic ? 'بحث (⌘K)' : 'Search (⌘K)'}
          className="hidden sm:flex items-center gap-2 h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
          <span className="hidden xl:inline">{isArabic ? 'بحث' : 'Search'}</span>
          <kbd className="text-[10px] font-mono text-[var(--text-muted)]">⌘K</kbd>
        </button>

        <button
          type="button"
          onClick={onOpenPersonaModal}
          className="hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={isArabic ? 'تبديل الدور ومحاكي الصلاحيات' : 'Switch Role'}
        >
          <Shield className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" aria-hidden="true" />
          <span>{isArabic ? 'الأدوار' : 'Roles'}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          title={isDark ? 'Light Theme' : 'Dark Theme'}
          className="h-8 w-8 flex items-center justify-center rounded-[var(--radius-standard)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer shrink-0"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-[var(--color-accent-secondary)]" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          aria-label={isArabic ? 'Switch to English' : 'التحويل إلى العربية'}
          className="flex items-center gap-1 h-8 px-2.5 rounded-[var(--radius-standard)] border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Globe className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" aria-hidden="true" />
          <span>{isArabic ? 'EN' : 'العربية'}</span>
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
