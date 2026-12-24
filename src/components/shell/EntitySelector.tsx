import React, { useState, useRef, useEffect, useId } from 'react';
import { Building2, ChevronDown, Check, Loader2, AlertCircle } from 'lucide-react';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { CountryFlagIcon } from '../country';

interface EntitySelectorProps {
  entities: LegalEntity[];
  selectedEntity: LegalEntity | null;
  onSelectEntity: (entity: LegalEntity) => void;
  currentLang?: Language;
  loading?: boolean;
  error?: string | null;
  fullWidth?: boolean;
}

export const EntitySelector: React.FC<EntitySelectorProps> = ({
  entities,
  selectedEntity,
  onSelectEntity,
  currentLang = 'en',
  loading = false,
  error = null,
  fullWidth = false,
}) => {
  const isArabic = currentLang === 'ar';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();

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

  const handleOptionKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (entities.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      optionRefs.current[(idx + 1) % entities.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      optionRefs.current[(idx - 1 + entities.length) % entities.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      optionRefs.current[entities.length - 1]?.focus();
    }
  };

  const labelText = loading
    ? isArabic
      ? 'جارٍ التحميل...'
      : 'Loading entities...'
    : error
      ? isArabic
        ? 'خطأ في الكيانات'
        : 'Entity error'
      : selectedEntity
        ? isArabic && selectedEntity.legalNameAr
          ? selectedEntity.legalNameAr
          : selectedEntity.legalNameEn
        : entities.length === 0
          ? isArabic
            ? 'لا توجد كيانات'
            : 'No Entities'
          : isArabic
            ? 'اختر الكيان القانوني'
            : 'Select Entity';

  return (
    <div className={`relative ${fullWidth ? 'w-full' : ''}`} ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && entities.length > 0) {
            e.preventDefault();
            setIsOpen(true);
            requestAnimationFrame(() => optionRefs.current[0]?.focus());
          }
        }}
        className={`${
          fullWidth ? 'w-full justify-between' : ''
        } flex items-center gap-2 min-h-[44px] md:min-h-0 h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={
          isArabic
            ? `الكيان القانوني: ${labelText}`
            : `Legal entity: ${labelText}`
        }
        title={error || labelText}
      >
        <span className="flex items-center gap-2 min-w-0">
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 text-[var(--text-secondary)] animate-spin shrink-0" aria-hidden="true" />
          ) : error ? (
            <AlertCircle className="w-3.5 h-3.5 text-[var(--status-critical-fg)] shrink-0" aria-hidden="true" />
          ) : selectedEntity?.countryCode ? (
            <CountryFlagIcon code={selectedEntity.countryCode} size="xs" decorative />
          ) : (
            <Building2 className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
          )}
          <span className={`text-[12.5px] font-medium text-[var(--text-primary)] truncate ${fullWidth ? '' : 'max-w-[120px] sm:max-w-[155px]'}`}>
            {labelText}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={isArabic ? 'الكيانات القانونية المصرح بها' : 'Authorized Legal Entities'}
          className={`absolute start-0 mt-1.5 ${
            fullWidth ? 'w-full min-w-[220px]' : 'w-72'
          } rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg py-1 z-[70]`}
        >
          <div className="px-3 py-2 border-b border-[var(--border)]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isArabic ? 'الكيانات القانونية المصرح بها' : 'Authorized Legal Entities'}
            </span>
          </div>

          {error ? (
            <div className="px-3 py-3 text-xs text-[var(--status-critical-fg)] bg-[var(--status-critical-bg)]">
              {error}
            </div>
          ) : loading ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>{isArabic ? 'جارٍ تحميل الكيانات...' : 'Loading authorized entities...'}</span>
            </div>
          ) : entities.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)]">
              {isArabic
                ? 'لا توجد كيانات قانونية مخصصة لهذا الحساب بعد.'
                : 'No legal entities are currently provisioned or assigned to this user.'}
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto py-1 divide-y divide-[var(--border)]/40">
              {entities.map((entity, idx) => {
                const isSelected = selectedEntity?.id === entity.id;
                return (
                  <button
                    key={entity.id}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                    onClick={() => {
                      onSelectEntity(entity);
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`w-full flex items-start justify-between px-3 py-2 text-start transition-colors cursor-pointer focus:outline-none focus-visible:bg-[var(--surface-elevated)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] ${
                      isSelected ? 'bg-[var(--surface-muted)]' : 'hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span className="mt-0.5 shrink-0">
                        <CountryFlagIcon code={entity.countryCode} size="xs" decorative />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-medium text-[var(--text-primary)] block truncate">
                          {isArabic && entity.legalNameAr ? entity.legalNameAr : entity.legalNameEn}
                        </span>
                        <div className="text-[10.5px] text-[var(--text-muted)] font-mono mt-0.5">
                          {entity.countryCode} · {entity.functionalCurrency || 'AED'}
                          {entity.commercialRegistrationNumber ? ` · CR: ${entity.commercialRegistrationNumber}` : ''}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 ms-2" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
