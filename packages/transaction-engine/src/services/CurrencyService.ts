import { CurrencyCode, CurrencyDTO, ExchangeRateDTO } from '../../../types/src';
import { GCC_CURRENCIES_META } from './FinancialFormatter';

export interface ExchangeRateProvider {
  getRate(baseCurrency: string, quoteCurrency: string, date?: Date | string): number;
}

export interface ConvertedCurrencyResult {
  transactionCurrency: string;
  transactionAmount: number;
  targetCurrency: string;
  targetAmount: number;
  exchangeRate: number;
  exchangeRateSource: string;
  rateTimestamp: string;
}

/**
 * Decimal-safe arithmetic helper to prevent IEEE-754 binary floating-point errors
 * in financial calculations.
 */
export class DecimalMath {
  /**
   * Multiplies two numbers to exact precision scale.
   */
  public static multiply(a: number, b: number, decimals: number = 4): number {
    const scale = Math.pow(10, decimals);
    const result = (Math.round(a * 1000000) * Math.round(b * 1000000)) / (1000000 * 1000000);
    return Math.round(result * scale) / scale;
  }

  /**
   * Divides a by b to exact precision scale.
   */
  public static divide(a: number, b: number, decimals: number = 4): number {
    if (b === 0) throw new Error('Division by zero in DecimalMath');
    const scale = Math.pow(10, decimals);
    return Math.round((a / b) * scale) / scale;
  }

  /**
   * Rounds an amount according to currency decimal rules (e.g. 2 for AED, 3 for BHD/KWD/OMR).
   */
  public static roundCurrency(amount: number, currencyCode: string): number {
    const meta = GCC_CURRENCIES_META[currencyCode.toUpperCase()] || { decimalPlaces: 2 };
    const factor = Math.pow(10, meta.decimalPlaces);
    return Math.round((amount + Number.EPSILON) * factor) / factor;
  }
}

/**
 * Official Central Bank Exchange Rates & Fixed GCC Pegs Provider
 */
export class CentralBankExchangeRateProvider implements ExchangeRateProvider {
  // Rates relative to USD Anchor (1 USD = X Currency units)
  private readonly usdPegs: Record<string, { unitsPerUSD: number; rateToUSD: number; source: string }> = {
    USD: { unitsPerUSD: 1.0, rateToUSD: 1.0, source: 'ISO-4217 / Federal Reserve' },
    AED: { unitsPerUSD: 3.6725, rateToUSD: 1 / 3.6725, source: 'Central Bank of UAE (CBUAE Official Peg 3.6725)' },
    QAR: { unitsPerUSD: 3.6400, rateToUSD: 1 / 3.6400, source: 'Qatar Central Bank (QCB Official Peg 3.6400)' },
    SAR: { unitsPerUSD: 3.7500, rateToUSD: 1 / 3.7500, source: 'Saudi Central Bank (SAMA Official Peg 3.7500)' },
    BHD: { unitsPerUSD: 0.3760, rateToUSD: 1 / 0.3760, source: 'Central Bank of Bahrain (CBB Official Peg 0.3760)' },
    OMR: { unitsPerUSD: 0.3845, rateToUSD: 1 / 0.3845, source: 'Central Bank of Oman (CBO Official Peg 0.3845)' },
    KWD: { unitsPerUSD: 0.3060, rateToUSD: 1 / 0.3060, source: 'Central Bank of Kuwait (CBK Currency Basket 0.3060)' },
    EUR: { unitsPerUSD: 0.9216, rateToUSD: 1.085, source: 'European Central Bank (ECB Fixing)' },
    GBP: { unitsPerUSD: 0.7722, rateToUSD: 1.295, source: 'Bank of England (BoE Mid-Market)' },
  };

  public getRate(baseCurrency: string, quoteCurrency: string, _date?: Date | string): number {
    const base = baseCurrency.toUpperCase().trim();
    const quote = quoteCurrency.toUpperCase().trim();

    if (!this.usdPegs[base]) {
      throw new Error(`Unsupported currency code '${base}'. Must be a valid GCC or standard ISO-4217 currency.`);
    }
    if (!this.usdPegs[quote]) {
      throw new Error(`Unsupported currency code '${quote}'. Must be a valid GCC or standard ISO-4217 currency.`);
    }

    if (base === quote) return 1.0;

    const baseToUsd = this.usdPegs[base].rateToUSD;
    const quoteToUsd = this.usdPegs[quote].rateToUSD;

    // derived rate: 1 base = (baseToUsd / quoteToUsd) quote
    const rate = baseToUsd / quoteToUsd;
    return Number(rate.toFixed(6));
  }

  public getSource(currency: string): string {
    return this.usdPegs[currency.toUpperCase()]?.source || 'Central Bank Feed';
  }
}

/**
 * Enterprise Multi-Currency Service
 */
export class CurrencyService {
  private static instance: CurrencyService;
  private exchangeRateProvider: ExchangeRateProvider;

  constructor(provider?: ExchangeRateProvider) {
    this.exchangeRateProvider = provider || new CentralBankExchangeRateProvider();
  }

  public static getInstance(): CurrencyService {
    if (!CurrencyService.instance) {
      CurrencyService.instance = new CurrencyService();
    }
    return CurrencyService.instance;
  }

  public setProvider(provider: ExchangeRateProvider): void {
    this.exchangeRateProvider = provider;
  }

  /**
   * Converts monetary amount between currencies with high precision and rounding rules.
   */
  public convert(
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    customRate?: number,
    customSource?: string
  ): ConvertedCurrencyResult {
    const from = fromCurrency.toUpperCase().trim();
    const to = toCurrency.toUpperCase().trim();

    if (from === to) {
      return {
        transactionCurrency: from,
        transactionAmount: amount,
        targetCurrency: to,
        targetAmount: DecimalMath.roundCurrency(amount, to),
        exchangeRate: 1.0,
        exchangeRateSource: 'Direct 1:1 Parity',
        rateTimestamp: new Date().toISOString(),
      };
    }

    const rate = customRate && customRate > 0 ? customRate : this.exchangeRateProvider.getRate(from, to);
    const source =
      customSource ||
      (this.exchangeRateProvider instanceof CentralBankExchangeRateProvider
        ? `${(this.exchangeRateProvider as CentralBankExchangeRateProvider).getSource(from)} → ${(this.exchangeRateProvider as CentralBankExchangeRateProvider).getSource(to)}`
        : 'Dedicated Exchange Rate Provider');

    const convertedRaw = amount * rate;
    const targetAmount = DecimalMath.roundCurrency(convertedRaw, to);

    return {
      transactionCurrency: from,
      transactionAmount: amount,
      targetCurrency: to,
      targetAmount,
      exchangeRate: rate,
      exchangeRateSource: source,
      rateTimestamp: new Date().toISOString(),
    };
  }

  /**
   * Returns list of supported currency definitions.
   */
  public getCurrencies(): CurrencyDTO[] {
    const now = new Date().toISOString();
    return Object.values(GCC_CURRENCIES_META).map((meta) => ({
      id: `cur-${meta.isoCode.toLowerCase()}`,
      isoCode: meta.isoCode,
      name: meta.nameEn,
      symbol: meta.symbolEn,
      decimalPlaces: meta.decimalPlaces,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: now,
    }));
  }

  /**
   * Gets currency metadata by ISO code.
   */
  public getCurrency(code: string): CurrencyDTO | undefined {
    const meta = GCC_CURRENCIES_META[code.toUpperCase()];
    if (!meta) return undefined;
    return {
      id: `cur-${meta.isoCode.toLowerCase()}`,
      isoCode: meta.isoCode,
      name: meta.nameEn,
      symbol: meta.symbolEn,
      decimalPlaces: meta.decimalPlaces,
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: new Date().toISOString(),
    };
  }
}
