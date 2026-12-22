import React, { useState, useRef, useEffect } from 'react';
import { Shield, LogOut, Check, ChevronDown, Lock, Globe, Sliders } from 'lucide-react';
import { ConsultancyUserPersona } from '../../types/rbac';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { Language } from '../../i18n/translations';

interface UserMenuProps {
  currentPersona: ConsultancyUserPersona;
  onOpenPersonaModal: () => void;
  onNavigateToRbac?: () => void;
  currentLang?: Language;
  onToggleLang?: () => void;
}

export const UserMenu: React.FC<UserMenuProps> = ({
  currentPersona,
  onOpenPersonaModal,
  onNavigateToRbac,
  currentLang = 'en',
}) => {
  const isArabic = currentLang === 'ar';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const countryConfig =
    currentPersona.assignedCountry !== 'ALL'
      ? GCC_COUNTRY_CONFIGS[currentPersona.assignedCountry]
      : null;

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label="User profile and role menu"
        aria-expanded={isOpen}
        className="flex items-center gap-2 p-1.5 sm:ps-2 sm:pe-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] cursor-pointer"
      >
        <div className="w-6 h-6 rounded-full bg-[var(--color-accent-primary)] text-white border border-[var(--color-accent-secondary)]/50 flex items-center justify-center font-semibold text-[10px] shrink-0 select-none">
          {getInitials(currentPersona.nameEn)}
        </div>
        <div className="hidden sm:flex flex-col text-start leading-tight min-w-0">
          <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate max-w-[110px]">
            {isArabic ? currentPersona.nameAr : currentPersona.nameEn}
          </span>
          <span className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[110px] font-mono">
            {currentPersona.role}
          </span>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute end-0 mt-1.5 w-76 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-lg z-50 overflow-hidden">
          <div className="p-3.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[var(--color-accent-primary)] text-white border border-[var(--color-accent-secondary)]/60 flex items-center justify-center font-semibold text-xs shrink-0 select-none">
                {getInitials(currentPersona.nameEn)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                  {isArabic ? currentPersona.nameAr : currentPersona.nameEn}
                </div>
                <div className="text-[11px] text-[var(--color-text-secondary)] truncate">
                  {isArabic ? currentPersona.roleLabelAr : currentPersona.roleLabelEn}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)] font-mono truncate">
                  {currentPersona.email}
                </div>
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-[var(--color-border)] flex items-center justify-between text-[10px] font-mono">
              <span className="flex items-center gap-1 text-[var(--color-text-secondary)]">
                {currentPersona.canSelectCountry ? (
                  <Globe className="w-3 h-3 text-[var(--color-success)]" />
                ) : (
                  <Lock className="w-3 h-3 text-[var(--color-text-muted)]" />
                )}
                <span>
                  {currentPersona.assignedCountry === 'ALL'
                    ? 'All GCC'
                    : `${countryConfig?.countryCode} · ${countryConfig?.countryNameEn}`}
                </span>
              </span>

              <span className="font-medium text-[var(--color-text-primary)]">
                {currentPersona.role === 'CLIENT_USER'
                  ? 'Own Org Only'
                  : currentPersona.hasFullCountryClientAccess
                  ? 'All Clients'
                  : `${currentPersona.assignedClientIds.length} Assigned`}
              </span>
            </div>
          </div>

          <div className="p-1.5 border-b border-[var(--color-border)] space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenPersonaModal();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-md bg-[var(--color-accent-soft)] text-[var(--color-accent-primary)] font-medium text-xs hover:opacity-90 transition-opacity cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Shield className="w-3.5 h-3.5" />
                <span>{isArabic ? 'تبديل الدور' : 'Switch Role'}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 -rotate-90 rtl:rotate-90" />
            </button>

            {onNavigateToRbac && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onNavigateToRbac();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors text-xs cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                <span>{isArabic ? 'مصفوفة الصلاحيات' : 'Access Matrix'}</span>
              </button>
            )}
          </div>

          <div className="p-1.5">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>{isArabic ? 'إغلاق' : 'Close'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
