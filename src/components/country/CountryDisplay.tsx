import React from 'react';
import { CountryFlagIcon, CountryFlagSize } from './CountryFlagIcon';
import { getCountryMeta } from './countryRegistry';
import { Language } from '../../i18n/translations';

export type CountryDisplayVariant =
  | 'icon'
  | 'code'
  | 'name'
  | 'short-name'
  | 'code-name'
  | 'calling-code'
  | 'badge';

interface CountryDisplayProps {
  code?: string | null;
  variant?: CountryDisplayVariant;
  size?: CountryFlagSize;
  currentLang?: Language;
  showStatus?: boolean;
  /** Optional custom code label (e.g., pass "QR" if a view specifically displays QR) */
  displayCode?: string;
  className?: string;
}

/**
 * Reusable Country Display Component used across selectors, dashboard panels,
 * data tables, reports, profile menus, login regions, and mobile screens.
 */
export const CountryDisplay: React.FC<CountryDisplayProps> = ({
  code,
  variant = 'name',
  size = 'sm',
  currentLang = 'en',
  showStatus = false,
  displayCode,
  className = '',
}) => {
  const isArabic = currentLang === 'ar';
  const meta = getCountryMeta(code);

  if (variant === 'icon') {
    return <CountryFlagIcon code={code} size={size} className={className} />;
  }

  const labelCode = displayCode || meta?.code || (code ? String(code).toUpperCase() : '—');
  const fullName = meta ? (isArabic ? meta.nameAr : meta.nameEn) : labelCode;
  const shortName = meta ? (isArabic ? meta.shortNameAr : meta.shortNameEn) : labelCode;
  const callingCode = meta?.callingCode || '';

  if (variant === 'badge') {
    return (
      <span
        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-medium text-[var(--color-text-primary)] ${className}`}
      >
        <CountryFlagIcon code={code} size={size} decorative />
        <span className="truncate">
          <span className="font-mono font-semibold">{labelCode}</span>
          {meta && <span className="text-[var(--color-text-secondary)]"> – {fullName}</span>}
        </span>
        {showStatus && meta?.enabled && (
          <span className="ms-1 text-[10px] font-semibold text-[var(--status-success-fg)] bg-[var(--status-success-bg)] px-1.5 py-0.5 rounded-[4px] whitespace-nowrap">
            {isArabic ? 'مفعّل' : 'Enabled'}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      <CountryFlagIcon code={code} size={size} decorative />
      {variant === 'code' && (
        <span className="font-mono font-semibold text-[var(--color-text-primary)]">{labelCode}</span>
      )}
      {variant === 'name' && <span className="truncate">{fullName}</span>}
      {variant === 'short-name' && <span className="truncate">{shortName}</span>}
      {variant === 'code-name' && (
        <span className="truncate">
          <span className="font-mono font-semibold">{labelCode}</span>
          {meta && <span> – {fullName}</span>}
        </span>
      )}
      {variant === 'calling-code' && (
        <span className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap">
          <span className="font-mono font-semibold text-[var(--color-text-primary)]">{labelCode}</span>
          {callingCode && <span className="font-mono text-[var(--color-text-secondary)]">{callingCode}</span>}
        </span>
      )}
      {showStatus && meta?.enabled && (
        <span className="text-[10px] font-semibold text-[var(--status-success-fg)] bg-[var(--status-success-bg)] px-1.5 py-0.5 rounded-[4px] whitespace-nowrap shrink-0">
          {isArabic ? 'مفعّل' : 'Enabled'}
        </span>
      )}
    </span>
  );
};
