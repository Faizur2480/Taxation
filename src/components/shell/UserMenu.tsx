import React, { useState, useRef, useEffect, useId } from 'react';
import { Shield, LogOut, ChevronDown, Lock, Globe, Sliders, Sun, Moon } from 'lucide-react';
import { ConsultancyUserPersona } from '../../types/rbac';
import { GCC_COUNTRY_CONFIGS } from '../../data/consultancyData';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { CountryFlagIcon } from '../country';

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
  onToggleLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isAuthenticated, isRestrictedPreview, canSwitchPersonas, signOut } = useWorkspace();
  const { isDark, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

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
      .join('') || 'U';

  const displayName = isArabic ? currentPersona.nameAr : currentPersona.nameEn;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isArabic ? 'قائمة الملف الشخصي' : 'User profile menu'}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        className="flex items-center gap-2.5 min-h-[44px] md:min-h-0 h-9 ps-1.5 pe-2.5 rounded-full hover:bg-[var(--surface-muted)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
      >
        <div className="w-8 h-8 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center font-semibold text-xs shrink-0 select-none">
          {getInitials(currentPersona.nameEn)}
        </div>
        <span className="hidden sm:inline text-[13px] font-medium text-[var(--color-text-primary)] truncate max-w-[140px]">
          {displayName}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label={isArabic ? 'قائمة الملف الشخصي' : 'User profile menu'}
          className="absolute end-0 mt-2 w-72 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-elevated)] z-50 overflow-hidden"
        >
          <div className="p-3.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center font-semibold text-xs shrink-0 select-none">
                {getInitials(currentPersona.nameEn)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                  {displayName}
                </div>
                <div className="text-[11px] text-[var(--color-text-secondary)] truncate">
                  {isArabic ? currentPersona.roleLabelAr : currentPersona.roleLabelEn}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)] font-mono truncate">
                  {isRestrictedPreview
                    ? isArabic
                      ? 'معاينة قراءة فقط'
                      : 'Read-Only Preview'
                    : currentPersona.email}
                </div>
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-[var(--color-border)] flex items-center justify-between text-[10px] font-mono">
              <span className="flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                <CountryFlagIcon
                  code={currentPersona.assignedCountry}
                  size="xs"
                  decorative
                />
                <span>
                  {currentPersona.assignedCountry === 'ALL'
                    ? isArabic
                      ? 'جميع دول الخليج'
                      : 'All GCC'
                    : `${countryConfig?.countryCode} – ${countryConfig?.countryNameEn}`}
                </span>
                {!isAuthenticated && (
                  <Lock className="w-3 h-3 text-[var(--brand-gold)]" aria-hidden="true" />
                )}
              </span>

              <span className="font-semibold text-[var(--color-text-primary)]">
                {isAuthenticated ? currentPersona.role : 'PREVIEW'}
              </span>
            </div>
          </div>

          <div className="p-1.5 border-b border-[var(--color-border)] space-y-0.5">
            {canSwitchPersonas && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onOpenPersonaModal();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-[var(--color-accent-soft)] text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold-tint)] font-medium text-xs hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-opacity cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isArabic ? 'تبديل الدور' : 'Switch Role'}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 -rotate-90 rtl:rotate-90" aria-hidden="true" />
              </button>
            )}

            {onToggleLang && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onToggleLang();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors text-xs cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                  <span>{isArabic ? 'اللغة: العربية' : 'Language: English'}</span>
                </div>
                <span className="text-[10px] font-mono font-semibold text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]">
                  {isArabic ? 'EN' : 'العربية'}
                </span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleTheme();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors text-xs cursor-pointer"
            >
              <div className="flex items-center gap-2">
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 text-[var(--brand-gold)]" aria-hidden="true" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                )}
                <span>{isDark ? (isArabic ? 'الوضع الفاتح' : 'Light Mode') : isArabic ? 'الوضع الداكن' : 'Dark Mode'}</span>
              </div>
            </button>

            {onNavigateToRbac && isAuthenticated && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onNavigateToRbac();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors text-xs cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>{isArabic ? 'مصفوفة الصلاحيات' : 'Access & Security'}</span>
              </button>
            )}
          </div>

          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setIsOpen(false);
                await signOut();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-[var(--status-critical-fg)] hover:bg-[var(--status-critical-bg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isAuthenticated
                  ? isArabic
                    ? 'تسجيل الخروج'
                    : 'Sign Out'
                  : isArabic
                  ? 'العودة لتسجيل الدخول'
                  : 'Sign In to Workspace'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
