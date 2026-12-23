import React from 'react';
import { Globe } from 'lucide-react';
import { CanonicalCountryCode, getCountryMeta, normalizeCountryCode } from './countryRegistry';

export type CountryFlagSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface CountryFlagIconProps {
  code?: string | null;
  size?: CountryFlagSize;
  className?: string;
  /** Set true when rendered purely beside visible country text; false adds accessible label */
  decorative?: boolean;
  /** Override accessible label text */
  label?: string;
  /** Use rounded rectangular frame (default true) */
  rounded?: boolean;
}

const SIZE_CLASSES: Record<CountryFlagSize, string> = {
  xs: 'w-4 h-[11px]',
  sm: 'w-5 h-[14px]',
  md: 'w-6 h-4',
  lg: 'w-8 h-[22px]',
  xl: 'w-10 h-[27px]',
};

/**
 * Official-proportion rectangular SVG flag artwork (self-contained, zero emoji, zero CDN).
 * Coordinates use a consistent 36x24 (3:2) frame for clean tabular alignment across browsers.
 */
function renderFlagSvg(code: CanonicalCountryCode): React.ReactNode {
  switch (code) {
    case 'AE':
      // United Arab Emirates: red vertical hoist (1/4), green/white/black horizontal stripes
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
          <rect x="9" y="0" width="27" height="8" fill="#00732F" />
          <rect x="9" y="8" width="27" height="8" fill="#FFFFFF" />
          <rect x="9" y="16" width="27" height="8" fill="#000000" />
          <rect x="0" y="0" width="9" height="24" fill="#FF0000" />
        </svg>
      );

    case 'QA':
      // Qatar (ISO QA / alias QR): white hoist, maroon #8A1538 field with 9-point serrated divider
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="0" width="36" height="24" fill="#8A1538" />
          <path
            fill="#FFFFFF"
            d="
              M0,0 H10
              L13.5,1.33 L10,2.67
              L13.5,4.00 L10,5.33
              L13.5,6.67 L10,8.00
              L13.5,9.33 L10,10.67
              L13.5,12.00 L10,13.33
              L13.5,14.67 L10,16.00
              L13.5,17.33 L10,18.67
              L13.5,20.00 L10,21.33
              L13.5,22.67 L10,24
              H0 Z
            "
          />
        </svg>
      );

    case 'SA':
      // Saudi Arabia: official green #006C35 with crisp stylized white emblem band & saber
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="0" width="36" height="24" fill="#006C35" />
          {/* Stylized calligraphic inscription lines (clean vector geometry for crisp small sizes) */}
          <g fill="none" stroke="#FFFFFF" strokeWidth="1.25" strokeLinecap="round">
            <path d="M8.5 8.5 H12.5 M14.5 7.2 V10.5 M16.8 8.2 H21.2 M23.2 7.2 V10.5 M25.2 8.5 H27.5" />
            <path d="M10.5 10.6 H18.5 M20.5 10.6 H26.2" strokeWidth="1" opacity="0.92" />
            <circle cx="13" cy="6.4" r="0.6" fill="#FFFFFF" stroke="none" />
            <circle cx="22.1" cy="6.4" r="0.6" fill="#FFFFFF" stroke="none" />
            <circle cx="18.8" cy="6.4" r="0.6" fill="#FFFFFF" stroke="none" />
          </g>
          {/* Horizontal white sword pointing left, hilt on right */}
          <path
            fill="#FFFFFF"
            d="M8.2 16.0 L24.5 16.0 L24.5 14.9 L25.6 14.9 L25.6 16.0 L27.6 16.0 L27.6 17.0 L25.6 17.0 L25.6 18.1 L24.5 18.1 L24.5 17.0 L9.4 17.0 Z"
          />
        </svg>
      );

    case 'BH':
      // Bahrain: white hoist, red #CE1126 field with 5-point serrated divider
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="0" width="36" height="24" fill="#CE1126" />
          <path
            fill="#FFFFFF"
            d="
              M0,0 H9.5
              L14.5,2.4 L9.5,4.8
              L14.5,7.2 L9.5,9.6
              L14.5,12.0 L9.5,14.4
              L14.5,16.8 L9.5,19.2
              L14.5,21.6 L9.5,24
              H0 Z
            "
          />
        </svg>
      );

    case 'OM':
      // Oman: red hoist & middle band, white top, green bottom, minimalist emblem mark
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="0" width="36" height="8" fill="#FFFFFF" />
          <rect x="0" y="8" width="36" height="8" fill="#DB161B" />
          <rect x="0" y="16" width="36" height="8" fill="#008000" />
          <rect x="0" y="0" width="11" height="24" fill="#DB161B" />
          {/* Minimal white khanjar crest mark */}
          <g fill="none" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round">
            <path d="M5.5 2.5 L5.5 6.4" />
            <path d="M3.2 3.2 L7.8 6.0" />
            <path d="M7.8 3.2 L3.2 6.0" />
          </g>
        </svg>
      );

    case 'KW':
      // Kuwait: green/white/red horizontal stripes, black trapezoid hoist
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="0" width="36" height="8" fill="#007A3D" />
          <rect x="0" y="8" width="36" height="8" fill="#FFFFFF" />
          <rect x="0" y="16" width="36" height="8" fill="#CE1126" />
          <polygon points="0,0 10,8 10,16 0,24" fill="#000000" />
        </svg>
      );

    case 'ALL':
      // Consolidated GCC regional emblem
      return (
        <svg viewBox="0 0 36 24" className="w-full h-full block">
          <rect x="0" y="0" width="36" height="24" fill="#10233F" />
          <circle cx="18" cy="12" r="7.5" fill="none" stroke="#B68D3E" strokeWidth="1.4" />
          <ellipse cx="18" cy="12" rx="3.4" ry="7.5" fill="none" stroke="#B68D3E" strokeWidth="1.1" />
          <line x1="10.5" y1="12" x2="25.5" y2="12" stroke="#B68D3E" strokeWidth="1.1" />
        </svg>
      );
  }
}

export const CountryFlagIcon: React.FC<CountryFlagIconProps> = ({
  code,
  size = 'sm',
  className = '',
  decorative = false,
  label,
  rounded = true,
}) => {
  const normalized = normalizeCountryCode(code);
  const meta = getCountryMeta(code);
  const sizeClass = SIZE_CLASSES[size];
  const radiusClass = rounded ? 'rounded-[3px]' : '';
  const ariaLabel = label || (meta ? `${meta.nameEn} flag` : code ? `${code} flag` : 'Country flag');

  if (!normalized) {
    return (
      <span
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : ariaLabel}
        aria-hidden={decorative ? true : undefined}
        className={`inline-flex items-center justify-center shrink-0 overflow-hidden bg-[var(--surface-muted)] text-[var(--color-text-muted)] ring-1 ring-inset ring-[var(--color-border-strong)] ${sizeClass} ${radiusClass} ${className}`}
      >
        <Globe className="w-[70%] h-[70%]" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : ariaLabel}
      aria-hidden={decorative ? true : undefined}
      title={decorative ? undefined : meta?.nameEn}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ring-1 ring-inset ring-black/10 dark:ring-white/15 bg-white ${sizeClass} ${radiusClass} ${className}`}
    >
      {renderFlagSvg(normalized)}
    </span>
  );
};
