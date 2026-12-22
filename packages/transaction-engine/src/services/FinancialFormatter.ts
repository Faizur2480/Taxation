/**
 * Canonical Financial and Monetary Formatter
 * Centralized formatting supporting GCC locales, currencies, RTL bidi isolation, and currency decimal rules.
 */

export interface FormatMoneyOptions {
  amount: number | string;
  currency?: string;
  locale?: 'en' | 'ar' | string;
  showSymbol?: boolean;
  showIsoCode?: boolean;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export interface CurrencyMetadata {
  isoCode: string;
  nameEn: string;
  nameAr: string;
  symbolEn: string;
  symbolAr: string;
  decimalPlaces: number;
}

export const GCC_CURRENCIES_META: Record<string, CurrencyMetadata> = {
  AED: {
    isoCode: 'AED',
    nameEn: 'UAE Dirham',
    nameAr: 'درهم إماراتي',
    symbolEn: 'AED',
    symbolAr: 'د.إ',
    decimalPlaces: 2,
  },
  QAR: {
    isoCode: 'QAR',
    nameEn: 'Qatari Riyal',
    nameAr: 'ريال قطري',
    symbolEn: 'QAR',
    symbolAr: 'ر.ق',
    decimalPlaces: 2,
  },
  SAR: {
    isoCode: 'SAR',
    nameEn: 'Saudi Riyal',
    nameAr: 'ريال سعودي',
    symbolEn: 'SAR',
    symbolAr: 'ر.س',
    decimalPlaces: 2,
  },
  BHD: {
    isoCode: 'BHD',
    nameEn: 'Bahraini Dinar',
    nameAr: 'دينار بحريني',
    symbolEn: 'BHD',
    symbolAr: 'د.ب',
    decimalPlaces: 3,
  },
  OMR: {
    isoCode: 'OMR',
    nameEn: 'Omani Rial',
    nameAr: 'ريال عماني',
    symbolEn: 'OMR',
    symbolAr: 'ر.ع',
    decimalPlaces: 3,
  },
  KWD: {
    isoCode: 'KWD',
    nameEn: 'Kuwaiti Dinar',
    nameAr: 'دينار كويتي',
    symbolEn: 'KWD',
    symbolAr: 'د.ك',
    decimalPlaces: 3,
  },
  USD: {
    isoCode: 'USD',
    nameEn: 'US Dollar',
    nameAr: 'دولار أمريكي',
    symbolEn: '$',
    symbolAr: '$',
    decimalPlaces: 2,
  },
  EUR: {
    isoCode: 'EUR',
    nameEn: 'Euro',
    nameAr: 'يورو',
    symbolEn: '€',
    symbolAr: '€',
    decimalPlaces: 2,
  },
  GBP: {
    isoCode: 'GBP',
    nameEn: 'British Pound',
    nameAr: 'جنيه إسترليني',
    symbolEn: '£',
    symbolAr: '£',
    decimalPlaces: 2,
  },
};

/**
 * Formats monetary amounts respecting currency decimals, locale, and RTL bidi rules.
 * Never hardcodes SAR or static decimal precision.
 */
export function formatMoney(options: FormatMoneyOptions | number | string, fallbackCurrency?: string): string {
  let amount: number;
  let currency = fallbackCurrency || 'USD';
  let locale = 'en';
  let showSymbol = false;
  let showIsoCode = true;
  let customDecimals: number | undefined = undefined;

  if (typeof options === 'number' || typeof options === 'string') {
    amount = typeof options === 'string' ? parseFloat(options) || 0 : options;
  } else {
    amount = typeof options.amount === 'string' ? parseFloat(options.amount) || 0 : options.amount || 0;
    currency = options.currency || fallbackCurrency || 'USD';
    locale = options.locale || 'en';
    showSymbol = options.showSymbol ?? false;
    showIsoCode = options.showIsoCode ?? true;
    customDecimals = options.minimumFractionDigits;
  }

  const normalizedCurrency = (currency || 'USD').toUpperCase().trim();
  const meta = GCC_CURRENCIES_META[normalizedCurrency] || {
    isoCode: normalizedCurrency,
    nameEn: normalizedCurrency,
    nameAr: normalizedCurrency,
    symbolEn: normalizedCurrency,
    symbolAr: normalizedCurrency,
    decimalPlaces: 2,
  };

  const decimals = customDecimals !== undefined ? customDecimals : meta.decimalPlaces;
  const isArabic = locale === 'ar' || locale.startsWith('ar');

  // Format the numerical value using standard formatting with the exact number of decimal places
  const fixedNumberString = Math.abs(amount).toLocaleString(isArabic ? 'ar-SA' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const sign = amount < 0 ? '-' : '';

  if (showSymbol) {
    const symbol = isArabic ? meta.symbolAr : meta.symbolEn;
    return isArabic ? `${sign}${fixedNumberString} ${symbol}` : `${sign}${symbol} ${fixedNumberString}`;
  }

  const label = isArabic ? meta.symbolAr : meta.isoCode;
  return isArabic ? `${sign}${fixedNumberString} ${label}` : `${sign}${label} ${fixedNumberString}`;
}

/**
 * Compact financial number formatter (e.g. AED 12.5M, SAR 450K, QAR 1.2B)
 */
export function formatMoneyCompact(
  amount: number,
  currency: string = 'USD',
  locale: 'en' | 'ar' = 'en'
): string {
  const isArabic = locale === 'ar';
  const meta = GCC_CURRENCIES_META[currency.toUpperCase()] || {
    isoCode: currency,
    symbolAr: currency,
    decimalPlaces: 2,
  };
  const label = isArabic ? meta.symbolAr : meta.isoCode;
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(2);
    return isArabic ? `${sign}${val} مليار ${label}` : `${sign}${label} ${val}B`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(2);
    return isArabic ? `${sign}${val} مليون ${label}` : `${sign}${label} ${val}M`;
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toFixed(1);
    return isArabic ? `${sign}${val} ألف ${label}` : `${sign}${label} ${val}K`;
  }

  return formatMoney({ amount, currency, locale });
}
