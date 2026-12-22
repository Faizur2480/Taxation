import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Lock, Shield, Globe } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

export interface JurisdictionOption {
  code: string;
  code2: string;
  nameEn: string;
  nameAr: string;
  flag: string;
  authorityShort: string;
  portal: string;
  currency: string;
}

export const GCC_JURISDICTION_OPTIONS: JurisdictionOption[] = [
  {
    code: 'ALL',
    code2: 'ALL',
    nameEn: 'All GCC (Consolidated)',
    nameAr: 'جميع دول الخليج (شامل)',
    flag: '🌐',
    authorityShort: 'GCC-Wide',
    portal: 'Unified Multi-Jurisdiction Ledger',
    currency: 'USD',
  },
  {
    code: 'UAE',
    code2: 'AE',
    nameEn: 'United Arab Emirates (UAE)',
    nameAr: 'الإمارات العربية المتحدة',
    flag: '🇦🇪',
    authorityShort: 'FTA EmaraTax',
    portal: 'EmaraTax Digital Platform',
    currency: 'AED',
  },
  {
    code: 'QAT',
    code2: 'QA',
    nameEn: 'State of Qatar',
    nameAr: 'دولة قطر',
    flag: '🇶🇦',
    authorityShort: 'GTA Dhareeba',
    portal: 'Dhareeba Tax Portal',
    currency: 'QAR',
  },
  {
    code: 'SAU',
    code2: 'SA',
    nameEn: 'Saudi Arabia (KSA)',
    nameAr: 'المملكة العربية السعودية',
    flag: '🇸🇦',
    authorityShort: 'ZATCA',
    portal: 'ZATCA FATOORA & ERAD',
    currency: 'SAR',
  },
  {
    code: 'BHR',
    code2: 'BH',
    nameEn: 'Kingdom of Bahrain',
    nameAr: 'مملكة البحرين',
    flag: '🇧🇭',
    authorityShort: 'NBR',
    portal: 'NBR Tax Portal',
    currency: 'BHD',
  },
  {
    code: 'OMN',
    code2: 'OM',
    nameEn: 'Sultanate of Oman',
    nameAr: 'سلطنة عُمان',
    flag: '🇴🇲',
    authorityShort: 'OTA',
    portal: 'OTA Tax Gateway',
    currency: 'OMR',
  },
  {
    code: 'KWT',
    code2: 'KW',
    nameEn: 'State of Kuwait',
    nameAr: 'دولة الكويت',
    flag: '🇰🇼',
    authorityShort: 'MoF',
    portal: 'Ministry of Finance Gateway',
    currency: 'KWD',
  },
];

export const JurisdictionSwitcher: React.FC = () => {
  const { workspace, jurisdictions, switchJurisdiction, isSuperAdmin, currentLang } = useWorkspace();
  const isArabic = currentLang === 'ar';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeCode = workspace.jurisdictionCode || 'UAE';
  const activeOption =
    GCC_JURISDICTION_OPTIONS.find(
      (j) =>
        j.code === activeCode ||
        j.code2 === activeCode ||
        (activeCode === 'ALL' && j.code === 'ALL')
    ) || GCC_JURISDICTION_OPTIONS[1];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 1. Single-Country User (Section 9 & Section 30) -> Read-Only Context Indicator
  if (!isSuperAdmin && jurisdictions.length <= 1) {
    return (
      <div
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/60 text-start cursor-default shadow-2xs"
        title={
          isArabic
            ? `نطاق الولاية القضائية محدد رسمياً: ${activeOption.nameAr}. الصلاحيات مقيدة بالدولة المخصصة (${workspace.role}).`
            : `Assigned Jurisdiction: ${activeOption.nameEn}. Access strictly scoped to this country (${workspace.role}).`
        }
      >
        <span className="text-base leading-none shrink-0" aria-hidden="true">
          {activeOption.flag}
        </span>
        <div className="flex flex-col text-start min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[var(--color-text-primary)] truncate max-w-[130px] sm:max-w-[160px]">
              {isArabic ? activeOption.nameAr : activeOption.nameEn}
            </span>
            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[var(--color-surface)] text-[var(--color-accent-primary)] border border-[var(--color-border)]">
              {activeOption.currency}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-text-muted)]">
            <Lock className="w-2.5 h-2.5 text-[var(--color-text-muted)] shrink-0" />
            <span className="truncate">{isArabic ? 'ولاية قضائية مقيدة' : 'Restricted Jurisdiction'}</span>
          </div>
        </div>
      </div>
    );
  }

  // 2. Super Admin or Multi-Country Authorized User -> Interactive Selector
  // Filter selectable options based on authoritative assignments
  const allowedOptions = isSuperAdmin
    ? GCC_JURISDICTION_OPTIONS
    : GCC_JURISDICTION_OPTIONS.filter((opt) =>
        jurisdictions.some(
          (j) => j.jurisdictionCode === opt.code || j.jurisdictionCode === opt.code2
        )
      );

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] transition-colors text-start focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] cursor-pointer shadow-2xs"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={
          isArabic
            ? `تبديل الولاية القضائية (${allowedOptions.length} دول مصرحة)`
            : `Switch Workspace Jurisdiction (${allowedOptions.length} authorized)`
        }
      >
        <span className="text-base leading-none shrink-0" aria-hidden="true">
          {activeOption.flag}
        </span>
        <div className="flex flex-col text-start min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[var(--color-text-primary)] truncate max-w-[130px] sm:max-w-[160px]">
              {isArabic ? activeOption.nameAr : activeOption.nameEn}
            </span>
            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
              {activeOption.currency}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-accent-primary)] font-medium">
            <Globe className="w-2.5 h-2.5 shrink-0" />
            <span className="truncate">
              {isSuperAdmin
                ? isArabic
                  ? 'مشرف عام (كامل الخليج)'
                  : 'Super Admin (All GCC)'
                : isArabic
                ? `الدور: ${workspace.role}`
                : `Role: ${workspace.role}`}
            </span>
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
          className="absolute start-0 mt-1.5 w-80 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/50 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                {isArabic ? 'الولايات القضائية المصرح بها' : 'Authorized Jurisdictions'}
              </span>
            </div>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
              {isSuperAdmin ? 'Full GCC Access' : `${allowedOptions.length} Assigned`}
            </span>
          </div>

          <div className="max-h-84 overflow-y-auto py-1 divide-y divide-[var(--color-border)]/40">
            {allowedOptions.map((country) => {
              const isSelected =
                activeCode === country.code ||
                activeCode === country.code2 ||
                (activeCode === 'ALL' && country.code === 'ALL');

              return (
                <button
                  key={country.code}
                  role="option"
                  aria-selected={isSelected}
                  onClick={async () => {
                    await switchJurisdiction(country.code);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                    isSelected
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
                          {country.currency}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)] truncate mt-0.5 font-mono">
                        {country.authorityShort} • {country.portal}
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
              ? 'يحدّث القواعد والعملة والصلاحيات.'
              : 'Updates tax rules, currency, and access.'}
          </div>
        </div>
      )}
    </div>
  );
};
