import React from 'react';

export interface CurrencyAmountProps {
  amount: number;
  currency?: string;
  decimals?: number;
  signed?: boolean;
  className?: string;
}

const THREE_DECIMAL_CURRENCIES = new Set(['KWD', 'BHD', 'OMR']);

export const CurrencyAmount: React.FC<CurrencyAmountProps> = ({
  amount,
  currency = '',
  decimals,
  signed = false,
  className = '',
}) => {
  const dp = decimals ?? (THREE_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 3 : 2);
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : '';

  return (
    <span className={`financial-isolate font-mono tabular-nums whitespace-nowrap ${className}`}>
      {sign}
      {currency ? `${currency} ` : ''}
      {formatted}
    </span>
  );
};
