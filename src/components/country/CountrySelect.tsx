import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { CountryFlagIcon } from './CountryFlagIcon';
import { COUNTRY_REGISTRY, GCC_ACTIVE_COUNTRIES, normalizeCountryCode } from './countryRegistry';

export interface CountrySelectOption {
  code: string;
  labelEn: string;
  labelAr: string;
  sublabel?: string;
}

interface CountrySelectProps {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  includeAll?: boolean;
  allLabelEn?: string;
  allLabelAr?: string;
  options?: CountrySelectOption[];
  currentLang?: 'en' | 'ar';
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  labelFormat?: 'short' | 'code-name' | 'code-name-currency' | 'code';
  align?: 'start' | 'end';
  compact?: boolean;
}

function buildDefaultOptions(
  includeAll: boolean,
  allLabelEn: string,
  allLabelAr: string,
  labelFormat: NonNullable<CountrySelectProps['labelFormat']>
): CountrySelectOption[] {
  const list: CountrySelectOption[] = [];
  if (includeAll) {
    list.push({
      code: 'ALL',
      labelEn: allLabelEn,
      labelAr: allLabelAr,
    });
  }
  for (const meta of GCC_ACTIVE_COUNTRIES) {
    let labelEn = meta.shortNameEn;
    let labelAr = meta.shortNameAr;
    let sublabel: string | undefined;
    if (labelFormat === 'code') {
      labelEn = '';
      labelAr = '';
    } else if (labelFormat === 'code-name') {
      labelEn = meta.nameEn;
      labelAr = meta.nameAr;
    } else if (labelFormat === 'code-name-currency') {
      labelEn = meta.nameEn;
      labelAr = meta.nameAr;
      sublabel = meta.currency;
    }
    list.push({
      code: meta.code,
      labelEn,
      labelAr,
      sublabel,
    });
  }
  return list;
}

/**
 * Reusable accessible custom dropdown that renders crisp inline SVG country flags
 * (`CountryFlagIcon`) inside BOTH the trigger button and every option in the menu.
 * Replaces native `<select>` elements where browsers cannot render SVG flags.
 */
export const CountrySelect: React.FC<CountrySelectProps> = ({
  id,
  value,
  onChange,
  includeAll = false,
  allLabelEn = 'All GCC',
  allLabelAr = 'جميع دول الخليج',
  options,
  currentLang = 'en',
  disabled = false,
  ariaLabel,
  placeholder = 'Select country',
  className = '',
  buttonClassName = '',
  menuClassName = '',
  labelFormat = 'code-name-currency',
  align = 'start',
  compact = false,
}) => {
  const isArabic = currentLang === 'ar';
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  const resolvedOptions = useMemo(() => {
    if (options && options.length > 0) return options;
    return buildDefaultOptions(includeAll, allLabelEn, allLabelAr, labelFormat);
  }, [options, includeAll, allLabelEn, allLabelAr, labelFormat]);

  const normalizedValue = (normalizeCountryCode(value) || value || '').toUpperCase();
  const selectedOption = resolvedOptions.find(
    (opt) => opt.code.toUpperCase() === normalizedValue || opt.code === value
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    const next = !open;
    setOpen(next);
    if (next) {
      const idx = resolvedOptions.findIndex(
        (opt) => opt.code.toUpperCase() === normalizedValue || opt.code === value
      );
      setActiveIndex(idx >= 0 ? idx : 0);
    }
  };

  const handleSelect = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
      } else {
        setActiveIndex((prev) => (prev + 1) % resolvedOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(resolvedOptions.length - 1);
      } else {
        setActiveIndex((prev) => (prev - 1 + resolvedOptions.length) % resolvedOptions.length);
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      const target = resolvedOptions[activeIndex];
      if (target) handleSelect(target.code);
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  const displayLabel = selectedOption
    ? isArabic
      ? selectedOption.labelAr
      : selectedOption.labelEn
    : COUNTRY_REGISTRY[normalizedValue as keyof typeof COUNTRY_REGISTRY]
    ? isArabic
      ? COUNTRY_REGISTRY[normalizedValue as keyof typeof COUNTRY_REGISTRY].shortNameAr
      : COUNTRY_REGISTRY[normalizedValue as keyof typeof COUNTRY_REGISTRY].shortNameEn
    : placeholder;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--brand-gold)] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
          compact ? 'h-9 px-2.5 text-[12.5px]' : 'h-10 px-3 text-sm'
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1 text-start">
          <CountryFlagIcon
            code={selectedOption?.code || normalizedValue || 'ALL'}
            size="xs"
            decorative={Boolean(displayLabel)}
          />
          {displayLabel && <span className="truncate font-medium">{displayLabel}</span>}
          {selectedOption?.sublabel && (
            <span className="text-[11px] font-mono text-[var(--color-text-muted)] shrink-0">
              ({selectedOption.sublabel})
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${
            align === 'end' ? 'end-0' : 'start-0'
          } mt-1 min-w-full w-max max-w-[300px] max-h-72 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl py-1 z-[70] ${menuClassName}`}
        >
          {resolvedOptions.map((opt, idx) => {
            const isSelected =
              opt.code.toUpperCase() === normalizedValue || opt.code === value;
            const isActive = idx === activeIndex;
            return (
              <li
                key={opt.code}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => {
                  // Use mousedown so selection fires cleanly before blur/outside handlers
                  e.preventDefault();
                  handleSelect(opt.code);
                }}
                className={`flex items-center justify-between gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[var(--brand-gold-soft)] text-[var(--color-navy)] dark:text-white font-semibold'
                    : isActive
                    ? 'bg-[var(--surface-muted)] text-[var(--color-text-primary)]'
                    : 'text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 flex-1">
                  <CountryFlagIcon
                    code={opt.code}
                    size="sm"
                    decorative={Boolean(isArabic ? opt.labelAr : opt.labelEn)}
                  />
                  {(isArabic ? opt.labelAr : opt.labelEn) && (
                    <span className="truncate">{isArabic ? opt.labelAr : opt.labelEn}</span>
                  )}
                  {opt.sublabel && (
                    <span className="text-[10.5px] font-mono text-[var(--color-text-muted)] shrink-0">
                      {opt.sublabel}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[var(--brand-gold)] shrink-0" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
