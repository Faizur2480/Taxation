import React from 'react';
import { CountryFlag, CountryFlagSize } from './CountryFlag';

export type { CountryFlagSize };

interface CountryFlagIconProps {
  code?: string | null;
  size?: CountryFlagSize;
  width?: number;
  className?: string;
  /** Set true when rendered purely beside visible country text; false adds accessible label */
  decorative?: boolean;
  /** Override accessible label text */
  label?: string;
  /** Optional tooltip title override */
  title?: string;
  /** Optional country name override for accessible labels */
  countryName?: string;
  /** Use rounded rectangular frame (default true) */
  rounded?: boolean;
}

/**
 * Backward-compatible wrapper delegating all flag rendering to the centralized
 * `CountryFlag` component (`country-flag-icons/react/3x2`).
 * Preserves existing call sites while guaranteeing a single rendering pipeline.
 */
export const CountryFlagIcon: React.FC<CountryFlagIconProps> = ({
  code,
  size = 'sm',
  width,
  className = '',
  decorative = false,
  label,
  title,
  countryName,
  rounded = true,
}) => {
  return (
    <CountryFlag
      countryCode={code ?? ''}
      countryName={countryName}
      size={size}
      width={width}
      className={className}
      title={title ?? label}
      decorative={decorative}
      rounded={rounded}
    />
  );
};
