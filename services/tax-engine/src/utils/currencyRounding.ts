const THREE_DECIMAL_CURRENCIES = new Set(['KWD', 'BHD', 'OMR']);

export function getTaxCurrencyDecimals(currency: string): number {
  return THREE_DECIMAL_CURRENCIES.has((currency || '').toUpperCase().trim()) ? 3 : 2;
}

export function roundTaxAmount(amount: number, currency: string): number {
  if (!Number.isFinite(amount)) {
    throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `Invalid tax calculation amount: ${amount}` };
  }
  const decimals = getTaxCurrencyDecimals(currency);
  const factor = Math.pow(10, decimals);
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

export function assertValidTaxInput(totalGrossAmount: number, lineAmounts: number[]): void {
  if (!Number.isFinite(totalGrossAmount) || totalGrossAmount < 0) {
    throw {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: `totalGrossAmount must be a finite non-negative number (received ${totalGrossAmount})`,
    };
  }
  for (let i = 0; i < lineAmounts.length; i++) {
    const val = lineAmounts[i];
    if (!Number.isFinite(val) || val < 0) {
      throw {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: `Line item ${i + 1} grossAmount must be a finite non-negative number (received ${val})`,
      };
    }
  }
}
