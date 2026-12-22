import React from 'react';
import { Lock, Shield, Sliders } from 'lucide-react';
import { ConsultancyUserPersona, ConsultancyClient } from '../../types/rbac';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';

interface ConsultancyBannerProps {
  currentPersona: ConsultancyUserPersona;
  selectedCountry: GCCCountry | 'ALL';
  visibleClients: ConsultancyClient[];
  totalCountryClientsCount: number;
  onOpenPersonaModal: () => void;
  onNavigateToRbac: () => void;
  currentLang: Language;
}

export const ConsultancyBanner: React.FC<ConsultancyBannerProps> = ({
  currentPersona,
  selectedCountry,
  visibleClients,
  totalCountryClientsCount,
  onOpenPersonaModal,
  onNavigateToRbac,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const countryConfig = selectedCountry !== 'ALL' ? GCC_COUNTRY_CONFIGS[selectedCountry] : null;
  const scopeLabel =
    currentPersona.role === 'CLIENT_USER'
      ? isArabic
        ? 'شركته فقط'
        : 'Own company only'
      : currentPersona.hasFullCountryClientAccess
      ? isArabic
        ? `${visibleClients.length} عميل`
        : `${visibleClients.length} clients`
      : isArabic
      ? `${visibleClients.length} من ${totalCountryClientsCount} عملاء`
      : `${visibleClients.length} of ${totalCountryClientsCount} assigned`;

  return (
    <div className="mb-4 rounded-[var(--radius-standard)] border border-[var(--color-border)] bg-[var(--surface-pearl)] dark:bg-[var(--color-surface)] px-3.5 py-2 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs min-w-0">
          <span className="font-semibold text-[var(--color-text-primary)] truncate">
            {isArabic ? currentPersona.nameAr : currentPersona.nameEn}
          </span>
          <span className="text-[var(--color-text-muted)]" aria-hidden="true">·</span>
          <span className="text-[var(--color-text-secondary)] truncate">
            {isArabic ? currentPersona.roleLabelAr : currentPersona.roleLabelEn}
          </span>
          <span className="text-[var(--color-text-muted)] hidden md:inline" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-[var(--color-text-muted)]">
            {!currentPersona.canSelectCountry && <Lock className="w-3 h-3" aria-hidden="true" />}
            {selectedCountry === 'ALL'
              ? isArabic
                ? 'جميع دول الخليج'
                : 'All GCC'
              : isArabic
              ? countryConfig?.countryNameAr
              : countryConfig?.countryNameEn}
          </span>
          <span className="text-[var(--color-text-muted)]" aria-hidden="true">·</span>
          <span className="text-[var(--color-text-muted)] tabular-nums">{scopeLabel}</span>
          {countryConfig && (
            <>
              <span className="text-[var(--color-text-muted)] hidden lg:inline" aria-hidden="true">·</span>
              <span className="hidden lg:inline font-mono text-[11px] text-[var(--color-text-muted)]">
                {countryConfig.currency} / {countryConfig.taxAuthorityShort}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs">
          <button
            type="button"
            onClick={onOpenPersonaModal}
            className="inline-flex items-center gap-1 font-medium text-[var(--color-accent-primary)] hover:underline cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isArabic ? 'تبديل الدور' : 'Switch Role'}</span>
          </button>
          <button
            type="button"
            onClick={onNavigateToRbac}
            className="inline-flex items-center gap-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isArabic ? 'مصفوفة الصلاحيات' : 'Access Matrix'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
