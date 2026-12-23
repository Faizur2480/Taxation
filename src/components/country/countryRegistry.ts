export type CanonicalCountryCode = 'AE' | 'QA' | 'SA' | 'BH' | 'OM' | 'KW' | 'ALL';

export interface CountryMetadata {
  code: CanonicalCountryCode;
  /** Optional alternate code (e.g., QR for Qatar alongside ISO QA) */
  displayCode?: string;
  alpha3: string;
  aliases: string[];
  nameEn: string;
  nameAr: string;
  shortNameEn: string;
  shortNameAr: string;
  callingCode: string;
  currency: string;
  authorityShort: string;
  enabled: boolean;
}

export const COUNTRY_REGISTRY: Record<CanonicalCountryCode, CountryMetadata> = {
  AE: {
    code: 'AE',
    alpha3: 'ARE',
    aliases: ['AE', 'ARE', 'UAE'],
    nameEn: 'United Arab Emirates',
    nameAr: 'الإمارات العربية المتحدة',
    shortNameEn: 'UAE',
    shortNameAr: 'الإمارات',
    callingCode: '+971',
    currency: 'AED',
    authorityShort: 'FTA',
    enabled: true,
  },
  QA: {
    code: 'QA',
    alpha3: 'QAT',
    aliases: ['QA', 'QAT', 'QR', 'QATAR'],
    nameEn: 'Qatar',
    nameAr: 'دولة قطر',
    shortNameEn: 'Qatar',
    shortNameAr: 'قطر',
    callingCode: '+974',
    currency: 'QAR',
    authorityShort: 'GTA',
    enabled: true,
  },
  SA: {
    code: 'SA',
    alpha3: 'SAU',
    aliases: ['SA', 'SAU', 'KSA'],
    nameEn: 'Saudi Arabia',
    nameAr: 'المملكة العربية السعودية',
    shortNameEn: 'KSA',
    shortNameAr: 'السعودية',
    callingCode: '+966',
    currency: 'SAR',
    authorityShort: 'ZATCA',
    enabled: true,
  },
  BH: {
    code: 'BH',
    alpha3: 'BHR',
    aliases: ['BH', 'BHR', 'BAHRAIN'],
    nameEn: 'Bahrain',
    nameAr: 'مملكة البحرين',
    shortNameEn: 'Bahrain',
    shortNameAr: 'البحرين',
    callingCode: '+973',
    currency: 'BHD',
    authorityShort: 'NBR',
    enabled: true,
  },
  OM: {
    code: 'OM',
    alpha3: 'OMN',
    aliases: ['OM', 'OMN', 'OMAN'],
    nameEn: 'Oman',
    nameAr: 'سلطنة عُمان',
    shortNameEn: 'Oman',
    shortNameAr: 'عُمان',
    callingCode: '+968',
    currency: 'OMR',
    authorityShort: 'OTA',
    enabled: true,
  },
  KW: {
    code: 'KW',
    alpha3: 'KWT',
    aliases: ['KW', 'KWT', 'KUWAIT'],
    nameEn: 'Kuwait',
    nameAr: 'دولة الكويت',
    shortNameEn: 'Kuwait',
    shortNameAr: 'الكويت',
    callingCode: '+965',
    currency: 'KWD',
    authorityShort: 'MoF',
    enabled: true,
  },
  ALL: {
    code: 'ALL',
    alpha3: 'GCC',
    aliases: ['ALL', 'GCC', 'ALL_GCC'],
    nameEn: 'All GCC',
    nameAr: 'جميع دول الخليج',
    shortNameEn: 'All GCC',
    shortNameAr: 'كل الخليج',
    callingCode: '',
    currency: 'AED',
    authorityShort: 'GCC',
    enabled: true,
  },
};

export const GCC_ACTIVE_COUNTRIES: CountryMetadata[] = [
  COUNTRY_REGISTRY.AE,
  COUNTRY_REGISTRY.QA,
  COUNTRY_REGISTRY.SA,
  COUNTRY_REGISTRY.BH,
  COUNTRY_REGISTRY.OM,
  COUNTRY_REGISTRY.KW,
];

/**
 * Normalizes any ISO-2, ISO-3, regional, or shorthand code (including `QR` -> `QA`,
 * `UAE` -> `AE`, `KSA` -> `SA`) to the canonical registry code.
 * Returns `null` when unsupported so UI renders the neutral fallback icon.
 */
export function normalizeCountryCode(raw?: string | null): CanonicalCountryCode | null {
  if (!raw) return null;
  const cleaned = String(raw).trim().toUpperCase();
  if (!cleaned) return null;

  for (const meta of Object.values(COUNTRY_REGISTRY)) {
    if (meta.code === cleaned || meta.alpha3 === cleaned || meta.aliases.includes(cleaned)) {
      return meta.code;
    }
  }
  return null;
}

/**
 * Normalizes a country code for flag rendering:
 * - Maps GCC aliases and alpha-3 codes (e.g., `QR` -> `QA`, `UAE` -> `AE`, `KSA` -> `SA`, `ALL_GCC` -> `ALL`).
 * - Accepts any well-formed two-letter ISO 3166-1 alpha-2 code (uppercase) for broader country coverage.
 * - Returns `null` for empty, numeric, or malformed inputs.
 */
export function normalizeIsoAlpha2(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = String(raw).trim().toUpperCase();
  if (!cleaned) return null;

  const gccMatch = normalizeCountryCode(cleaned);
  if (gccMatch) return gccMatch;

  if (/^[A-Z]{2}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function getCountryMeta(raw?: string | null): CountryMetadata | null {
  const code = normalizeCountryCode(raw);
  return code ? COUNTRY_REGISTRY[code] : null;
}
