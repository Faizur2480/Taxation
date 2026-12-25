import React, { useEffect, useRef, useId } from 'react';
import {
  Shield,
  Check,
  X,
  Lock,
  Globe,
  Users,
} from 'lucide-react';
import {
  CONSULTANCY_PERSONAS,
  CONSULTANCY_CLIENTS,
  GCC_COUNTRY_CONFIGS,
} from '../../data/consultancyData';
import { ConsultancyUserPersona } from '../../types/rbac';
import { Language } from '../../i18n/translations';
import { CountryFlagIcon } from '../country';

interface PersonaSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPersona: ConsultancyUserPersona;
  onSelectPersona: (persona: ConsultancyUserPersona) => boolean | void;
  currentLang: Language;
}

export const PersonaSwitcherModal: React.FC<PersonaSwitcherModalProps> = ({
  isOpen,
  onClose,
  currentPersona,
  onSelectPersona,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const container = dialogRef.current;

    const getFocusable = () =>
      container
        ? Array.from(
            container.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null)
        : [];

    const initial = getFocusable();
    if (initial.length > 0) initial[0].focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() || '')
      .join('');

  if (!isOpen) return null;

  const categories = [
    { key: 'GLOBAL_LEADERSHIP', labelEn: '1. Global & Country Leadership', labelAr: '١. القيادة الإقليمية والإدارة العامة' },
    { key: 'TAX_PRACTICE', labelEn: '2. Tax Practice & Advisory Team', labelAr: '٢. فريق الممارسة والاستشارات الضريبية' },
    { key: 'FINANCE_ACCOUNTING', labelEn: '3. Accounting & Finance Practice', labelAr: '٣. فريق المحاسبة والمالية' },
    { key: 'COMPLIANCE_OPS', labelEn: '4. Compliance, CRM & Operations', labelAr: '٤. الامتثال وعلاقات العملاء والعمليات' },
    { key: 'EXTERNAL_CLIENT', labelEn: '5. External Client Organizations', labelAr: '٥. المنظمات والعملاء الخارجيون' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50"
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-4xl bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-lg shadow-lg overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[var(--color-accent-soft)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-accent-primary)]">
              <Shield className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id={titleId} className="text-sm font-semibold text-[var(--color-text-primary)]">
                {isArabic
                  ? `تبديل الدور والصلاحيات (${CONSULTANCY_PERSONAS.length} دوراً)`
                  : `Role & Access Scope Switcher (${CONSULTANCY_PERSONAS.length} Roles)`}
              </h3>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                {isArabic
                  ? 'المستخدم · الدور · الدولة · إسناد العملاء · صلاحيات النماذج'
                  : 'Role, jurisdiction boundary, client assignment, and module permissions'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isArabic ? 'إغلاق النافذة' : 'Close dialog'}
            className="p-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Active Context Banner */}
          <div className="p-3.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[var(--color-accent-primary)] text-white border border-[var(--color-accent-secondary)]/60 flex items-center justify-center font-semibold text-xs shrink-0 select-none">
                {getInitials(currentPersona.nameEn)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-[var(--color-text-primary)]">
                    {isArabic ? currentPersona.nameAr : currentPersona.nameEn}
                  </span>
                  <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold bg-[var(--color-accent-primary)] text-white">
                    {currentPersona.role}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5 flex items-center gap-2">
                  <span>{isArabic ? currentPersona.roleLabelAr : currentPersona.roleLabelEn}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[var(--color-accent-primary)] font-medium">
                    <CountryFlagIcon code={currentPersona.assignedCountry} size="xs" decorative />
                    <span>
                      {currentPersona.assignedCountry === 'ALL'
                        ? 'All GCC'
                        : `${GCC_COUNTRY_CONFIGS[currentPersona.assignedCountry]?.countryCode} – ${GCC_COUNTRY_CONFIGS[currentPersona.assignedCountry]?.countryNameEn}`}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-end self-start sm:self-auto">
              <div className="text-[11px]">
                <div className="font-semibold text-[var(--color-text-primary)]">
                  {currentPersona.canSelectCountry ? 'Country Switching Allowed' : 'Jurisdiction Locked'}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)]">
                  {currentPersona.role === 'CLIENT_USER'
                    ? 'Single Client Bounded'
                    : currentPersona.hasFullCountryClientAccess
                    ? 'All Country Clients'
                    : `${currentPersona.assignedClientIds.length} Assigned Clients`}
                </div>
              </div>
            </div>
          </div>

          {/* Persona Grid by Category */}
          {categories.map((cat) => {
            const personas = CONSULTANCY_PERSONAS.filter(
              (p) =>
                p.roleCategory === cat.key ||
                (cat.key === 'GLOBAL_LEADERSHIP' && (p.role === 'SUPER_ADMIN' || p.role === 'PRACTICE_MANAGER'))
            );

            if (personas.length === 0) return null;

            return (
              <div key={cat.key} className="space-y-2.5">
                <h4 className="font-bold text-[11px] uppercase tracking-wider text-[var(--color-text-secondary)] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
                  <span>{isArabic ? cat.labelAr : cat.labelEn}</span>
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {personas.map((persona) => {
                    const isSelected = currentPersona.id === persona.id;
                    const countryConfig =
                      persona.assignedCountry !== 'ALL'
                        ? GCC_COUNTRY_CONFIGS[persona.assignedCountry]
                        : null;

                    return (
                      <button
                        key={persona.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          onSelectPersona(persona);
                          onClose();
                        }}
                        className={`w-full text-start p-3 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          isSelected
                            ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-soft)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-strong)]'
                        }`}
                      >
                        <div className="w-full flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-[var(--color-accent-primary)] text-white border border-[var(--color-accent-secondary)]/50 flex items-center justify-center font-semibold text-[11px] shrink-0 select-none">
                              {getInitials(persona.nameEn)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-[var(--color-text-primary)] truncate flex items-center gap-1.5">
                                <span>{isArabic ? persona.nameAr : persona.nameEn}</span>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0" aria-hidden="true" />
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--color-text-secondary)] truncate">
                                {isArabic ? persona.roleLabelAr : persona.roleLabelEn}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium shrink-0 border ${
                              persona.canSelectCountry
                                ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border-[var(--status-success-border)]'
                                : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border-[var(--color-border)]'
                            }`}
                          >
                            <CountryFlagIcon code={persona.assignedCountry} size="xs" decorative />
                            <span>
                              {persona.assignedCountry === 'ALL'
                                ? 'ALL'
                                : countryConfig?.countryCode}
                            </span>
                          </span>
                        </div>

                        <div className="w-full mt-2 pt-2 border-t border-[var(--color-border)] text-[11px] text-[var(--color-text-secondary)]">
                          <div className="line-clamp-1">
                            {isArabic ? persona.responsibilitiesAr[0] : persona.responsibilitiesEn[0]}
                          </div>
                        </div>

                        <div className="w-full mt-2 flex items-center justify-between gap-1 text-[10px] font-mono text-[var(--color-text-muted)]">
                          <span className="flex items-center gap-1">
                            {persona.canSelectCountry ? (
                              <Globe className="w-3 h-3 text-[var(--color-success)]" aria-hidden="true" />
                            ) : (
                              <Lock className="w-3 h-3 text-[var(--color-text-muted)]" aria-hidden="true" />
                            )}
                            <span>{persona.canSelectCountry ? 'Multi-Country' : 'Locked'}</span>
                          </span>

                          <span className="font-medium text-[var(--color-text-primary)]">
                            {persona.role === 'CLIENT_USER'
                              ? 'Single Client'
                              : persona.hasFullCountryClientAccess
                              ? 'All Clients'
                              : `${persona.assignedClientIds.length} Assigned`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-between text-xs">
          <div className="text-[11px] text-[var(--color-text-muted)]">
            {isArabic
              ? 'تطبيق حدود الدولة وإسناد العملاء والصلاحيات فوراً.'
              : 'Jurisdiction, client assignments, and module access update immediately.'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-[var(--color-accent-primary)] text-white font-medium text-xs hover:bg-[var(--color-accent-hover)] transition-colors cursor-pointer"
          >
            {isArabic ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
