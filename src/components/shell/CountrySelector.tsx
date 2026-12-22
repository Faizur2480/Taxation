import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Lock, Shield, Globe } from 'lucide-react';
import { GCCCountry } from '../../types/architecture';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { Language } from '../../i18n/translations';

export interface CountryOption {
  code: GCCCountry | 'ALL';
  nameEn: string;
  nameAr: string;
  flag: string;
  authorityShort: string;
  portal: string;
}

export const GCC_COUNTRY_OPTIONS: CountryOption[] = [
  {
    code: 'ALL',
    nameEn: 'All GCC (Consolidated)',
    nameAr: 'جميع دول الخليج (شامل)',
    flag: '🌐',
    authorityShort: 'GCC-Wide',
    portal: 'Unified Secretariat',
  },
  {
    code: 'QA',
    nameEn: 'State of Qatar',
    nameAr: 'دولة قطر',
    flag: '🇶🇦',
    authorityShort: 'GTA',
    portal: 'Dhareeba Tax Portal',
  },
  {
    code: 'SA',
    nameEn: 'Saudi Arabia (KSA)',
    nameAr: 'المملكة العربية السعودية',
    flag: '🇸🇦',
    authorityShort: 'ZATCA',
    portal: 'ZATCA FATOORA & ERAD',
  },
  {
    code: 'AE',
    nameEn: 'United Arab Emirates (UAE)',
    nameAr: 'الإمارات العربية المتحدة',
    flag: '🇦🇪',
    authorityShort: 'FTA',
    portal: 'EmaraTax Platform',
  },
  {
    code: 'BH',
    nameEn: 'Kingdom of Bahrain',
    nameAr: 'مملكة البحرين',
    flag: '🇧🇭',
    authorityShort: 'NBR',
    portal: 'NBR Tax Portal',
  },
  {
    code: 'KW',
    nameEn: 'State of Kuwait',
    nameAr: 'دولة الكويت',
    flag: '🇰🇼',
    authorityShort: 'MoF',
    portal: 'KRA / MoF Gateway',
  },
  {
    code: 'OM',
    nameEn: 'Sultanate of Oman',
    nameAr: 'سلطنة عُمان',
    flag: '🇴🇲',
    authorityShort: 'OTA',
    portal: 'OTA Tax Gateway',
  },
];

interface CountrySelectorProps {
  selectedCountry: GCCCountry | 'ALL';
  onSelectCountry: (country: GCCCountry | 'ALL') => void;
  canSelectCountry?: boolean;
  currentRoleLabel?: string;
  allowedJurisdictions?: (GCCCountry | 'ALL')[];
  currentLang?: Language;
}

export const CountrySelector: React.FC<CountrySelectorProps> = ({
  selectedCountry,
  onSelectCountry,
  canSelectCountry = true,
  currentRoleLabel,
  allowedJurisdictions = ['ALL', 'QA', 'SA', 'AE', 'BH', 'KW', 'OM'],
  currentLang = 'en',
}) => {
  const isArabic = currentLang === 'ar';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeOption =
    GCC_COUNTRY_OPTIONS.find((c) => c.code === selectedCountry) || GCC_COUNTRY_OPTIONS[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // If user cannot select country (non-Super Admin), display a locked, authoritative badge
  if (!canSelectCountry) {
    return (
      <div
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/60 text-start cursor-default shadow-2xs"
        title={
          isArabic
            ? `نطاق الدولة محدد تلقائياً حسب دورك (${currentRoleLabel || 'RBAC'}). تبديل الدولة متاح للمشرف العام فقط.`
            : `Country locked to assigned jurisdiction (${currentRoleLabel || 'RBAC'}). Country selector is restricted to Super Admin.`
        }
      >
        <span className="text-base leading-none shrink-0" aria-hidden="true">
          {activeOption.flag}
        </span>
        <div className="flex flex-col text-start min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[var(--color-text-primary)] truncate max-w-[120px] sm:max-w-[150px]">
              {isArabic ? activeOption.nameAr : activeOption.nameEn}
            </span>
            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[var(--color-surface)] text-[var(--color-accent-primary)] border border-[var(--color-border)]">
              {activeOption.authorityShort}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-text-muted)]">
            <Lock className="w-2.5 h-2.5 text-[var(--color-text-muted)]" />
            <span>{isArabic ? 'نطاق مخصص تلقائياً' : 'Assigned Jurisdiction'}</span>
          </div>
        </div>
      </div>
    );
  }

  // Super Admin: Interactive Country Selector
  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] transition-colors text-start focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] cursor-pointer shadow-2xs"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={
          isArabic
            ? 'المشرف العام: تبديل سياق الدولة والولاية الضريبية'
            : 'Super Admin: Switch Gulf Country Scope & Tax Jurisdiction'
        }
      >
        <span className="text-base leading-none shrink-0" aria-hidden="true">
          {activeOption.flag}
        </span>
        <div className="flex flex-col text-start min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[var(--color-text-primary)] truncate max-w-[120px] sm:max-w-[150px]">
              {isArabic ? activeOption.nameAr : activeOption.nameEn}
            </span>
            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
              {activeOption.authorityShort}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-accent-primary)] font-medium">
            <Globe className="w-2.5 h-2.5" />
            <span>{isArabic ? 'سياق الدولة (مشرف عام)' : 'Country Context (Super Admin)'}</span>
          </div>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute start-0 mt-1.5 w-76 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/50 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                {isArabic ? 'المشرف العام: اختيار الدولة' : 'Super Admin: Select Country'}
              </span>
            </div>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
              Full GCC Access
            </span>
          </div>

          <div className="max-h-84 overflow-y-auto py-1 divide-y divide-[var(--color-border)]/40">
            {GCC_COUNTRY_OPTIONS.map((country) => {
              const isSelected = selectedCountry === country.code;
              const isPermitted =
                allowedJurisdictions.includes('ALL') || allowedJurisdictions.includes(country.code);

              return (
                <button
                  key={country.code}
                  role="option"
                  aria-selected={isSelected}
                  disabled={!isPermitted}
                  onClick={() => {
                    if (isPermitted) {
                      onSelectCountry(country.code);
                      setIsOpen(false);
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                    !isPermitted
                      ? 'opacity-40 cursor-not-allowed bg-[var(--color-surface-elevated)]/20'
                      : isSelected
                      ? 'bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] font-semibold'
                      : 'hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="text-xl shrink-0">{country.flag}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">
                          {isArabic ? country.nameAr : country.nameEn}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                          {country.authorityShort}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)] truncate mt-0.5 font-mono">
                        {country.portal}
                      </div>
                    </div>
                  </div>

                  {isSelected && (
                    <Check className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 ms-2" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="p-2 bg-[var(--color-surface-elevated)]/30 border-t border-[var(--color-border)] text-[10px] text-[var(--color-text-muted)]">
            {isArabic
              ? 'تبديل الدولة يحمّل فوراً: العملاء، القواعد الضريبية، العملة، والتقارير الخاصة بالدولة.'
              : 'Switching country loads: Users + Clients + Tax Rules + Local Currency + Reports.'}
          </div>
        </div>
      )}
    </div>
  );
};
