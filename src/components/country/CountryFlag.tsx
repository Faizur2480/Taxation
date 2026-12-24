import React from 'react';
import { Globe } from 'lucide-react';
import { hasFlag } from 'country-flag-icons';
import * as FlagIcons3x2 from 'country-flag-icons/react/3x2';
import { getCountryMeta, normalizeIsoAlpha2 } from './countryRegistry';

export type CountryFlagSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export type CountryFlagProps = {
  countryCode: string;
  countryName?: string;
  size?: CountryFlagSize;
  width?: number;
  className?: string;
  title?: string;
  decorative?: boolean;
  rounded?: boolean;
};

/**
 * Exact 3:2 aspect-ratio frame dimensions matching country-flag-icons/react/3x2 (viewBox="0 0 513 342").
 * Zero cropping, zero stretching, zero layout shift.
 */
const SIZE_CLASSES: Record<CountryFlagSize, string> = {
  xs: 'w-[18px] h-[12px]',
  sm: 'w-[21px] h-[14px]',
  md: 'w-6 h-4',
  lg: 'w-[33px] h-[22px]',
  xl: 'w-[42px] h-[28px]',
};

type FlagSvgComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

const FLAG_COMPONENTS = FlagIcons3x2 as unknown as Record<string, FlagSvgComponent>;

function resolveFlagComponent(isoCode: string): FlagSvgComponent | null {
  if (!hasFlag(isoCode)) return null;
  if (!Object.prototype.hasOwnProperty.call(FLAG_COMPONENTS, isoCode)) return null;
  const comp = FLAG_COMPONENTS[isoCode];
  return typeof comp === 'function' ? comp : null;
}

/**
 * Centralized, standards-compliant SVG country flag component backed by `country-flag-icons` (MIT).
 * - Self-contained inline vector SVGs (zero emoji font variance, zero external CDN requests).
 * - Broad ISO 3166-1 alpha-2 coverage plus GCC regional aliases (UAE->AE, KSA->SA, QR->QA, ALL/GCC).
 * - Exact 3:2 proportions with zero duplicate DOM IDs.
 * - Deliberate neutral fallback for invalid or unsupported country codes.
 */
export const CountryFlag: React.FC<CountryFlagProps> = ({
  countryCode,
  countryName,
  size = 'sm',
  width,
  className = '',
  title,
  decorative = false,
  rounded = true,
}) => {
  const normalized = normalizeIsoAlpha2(countryCode);
  const meta = normalized ? getCountryMeta(normalized) : null;
  const radiusClass = rounded ? 'rounded-[3px]' : '';

  const hasCustomWidth = typeof width === 'number' && Number.isFinite(width) && width > 0;
  const computedWidth = hasCustomWidth ? Math.max(8, Math.round(width)) : undefined;
  const computedHeight = computedWidth ? Math.max(5, Math.round((computedWidth * 2) / 3)) : undefined;
  const dimensionClass = hasCustomWidth ? '' : SIZE_CLASSES[size];
  const dimensionStyle: React.CSSProperties | undefined = hasCustomWidth
    ? { width: computedWidth, height: computedHeight }
    : undefined;

  const resolvedName = countryName || meta?.nameEn || undefined;
  const trimmedRaw = typeof countryCode === 'string' ? countryCode.trim() : '';
  const accessibleLabel =
    title ||
    (resolvedName
      ? `${resolvedName} flag`
      : normalized && normalized !== 'ALL'
      ? `${normalized} flag`
      : trimmedRaw
      ? `Unsupported country code: ${trimmedRaw}`
      : 'Country flag unavailable');

  const tooltip = decorative ? undefined : title || resolvedName || (normalized && normalized !== 'ALL' ? normalized : undefined);

  const baseFrameClass =
    `inline-flex items-center justify-center shrink-0 align-middle overflow-hidden select-none leading-none ${dimensionClass} ${radiusClass} ${className}`.trim();

  // Consolidated GCC regional scope emblem (non-sovereign regional filter)
  if (normalized === 'ALL') {
    return (
      <span
        data-country-code="ALL"
        data-flag-source="regional-emblem"
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : title || 'All GCC jurisdictions'}
        aria-hidden={decorative ? true : undefined}
        title={decorative ? undefined : title || 'All GCC'}
        style={dimensionStyle}
        className={`${baseFrameClass} ring-1 ring-inset ring-black/15 dark:ring-white/20 bg-[var(--color-gcc-navy)]`}
      >
        <svg
          viewBox="0 0 513 342"
          className="w-full h-full block"
          aria-hidden="true"
          focusable="false"
        >
          <rect x="0" y="0" width="513" height="342" fill="var(--color-gcc-navy)" />
          <circle cx="256.5" cy="171" r="106" fill="none" stroke="var(--color-gcc-gold-light)" strokeWidth="18" />
          <ellipse cx="256.5" cy="171" rx="48" ry="106" fill="none" stroke="var(--color-gcc-gold-light)" strokeWidth="14" />
          <line x1="150.5" y1="171" x2="362.5" y2="171" stroke="var(--color-gcc-gold-light)" strokeWidth="14" />
        </svg>
      </span>
    );
  }

  const FlagComponent = normalized ? resolveFlagComponent(normalized) : null;

  if (!normalized || !FlagComponent) {
    return (
      <span
        data-country-code={normalized || trimmedRaw || 'UNKNOWN'}
        data-flag-fallback="true"
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : accessibleLabel}
        aria-hidden={decorative ? true : undefined}
        title={decorative ? undefined : title || resolvedName || 'Flag unavailable'}
        style={dimensionStyle}
        className={`${baseFrameClass} bg-[var(--surface-muted)] text-[var(--color-text-muted)] ring-1 ring-inset ring-[var(--color-border-strong)]`}
      >
        <Globe className="w-[68%] h-[68%]" aria-hidden="true" focusable="false" />
      </span>
    );
  }

  return (
    <span
      data-country-code={normalized}
      data-flag-source="country-flag-icons"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : accessibleLabel}
      aria-hidden={decorative ? true : undefined}
      title={tooltip}
      style={dimensionStyle}
      className={`${baseFrameClass} ring-1 ring-inset ring-black/15 dark:ring-white/20 bg-transparent`}
    >
      <FlagComponent
        className="w-full h-full block"
        aria-hidden="true"
        focusable="false"
      />
    </span>
  );
};
