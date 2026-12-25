import React, { useState } from 'react';

export type GCCCurrency = 'SAR' | 'AED' | 'BHD' | 'OMR' | 'QAR' | 'KWD' | 'USD' | 'EUR';

export interface AmountInputProps {
  value: number;
  currency: GCCCurrency;
  onChange: (value: number, currency: GCCCurrency) => void;
  currencies?: GCCCurrency[];
  label?: string;
  error?: string;
  disabled?: boolean;
  helpText?: string;
}

const DEFAULT_CURRENCIES: GCCCurrency[] = ['SAR', 'AED', 'BHD', 'OMR', 'QAR', 'KWD', 'USD', 'EUR'];

export const AmountInput: React.FC<AmountInputProps> = ({
  value,
  currency,
  onChange,
  currencies = DEFAULT_CURRENCIES,
  label = 'Amount',
  error,
  disabled = false,
  helpText,
}) => {
  const [internalVal, setInternalVal] = useState(value ? value.toString() : '');

  const handleValChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
      setInternalVal(raw);
      const parsed = parseFloat(raw);
      onChange(isNaN(parsed) ? 0 : parsed, currency);
    }
  };

  const handleCurrencyChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCurr = e.target.value as GCCCurrency;
    const parsed = parseFloat(internalVal);
    onChange(isNaN(parsed) ? 0 : parsed, newCurr);
  };

  return (
    <div className="space-y-1.5 w-full text-start">
      {label && (
        <label className="block text-xs font-medium text-[var(--color-text-secondary)] select-none">
          {label}
        </label>
      )}

      <div className="relative flex rounded-lg shadow-2xs">
        <select
          value={currency}
          onChange={handleCurrencyChange}
          disabled={disabled}
          aria-label="Currency selection"
          className="inline-flex items-center px-3 rounded-s-lg border border-e-0 border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-semibold focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:outline-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          {currencies.map((curr) => (
            <option key={curr} value={curr} className="bg-[var(--color-surface)] text-[var(--color-text-primary)]">
              {curr}
            </option>
          ))}
        </select>

        <input
          type="text"
          inputMode="decimal"
          value={internalVal}
          onChange={handleValChange}
          disabled={disabled}
          placeholder="0.00"
          className={`
            block w-full rounded-e-lg border text-sm font-mono transition-colors
            bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)]
            focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:border-transparent
            disabled:cursor-not-allowed disabled:opacity-60
            ${error ? 'border-[var(--color-error)]' : 'border-[var(--color-border)]'}
            py-2 px-3 text-start
          `}
        />
      </div>

      {error ? (
        <p className="text-xs text-[var(--color-error)]">{error}</p>
      ) : helpText ? (
        <p className="text-[11px] text-[var(--color-text-muted)]">{helpText}</p>
      ) : null}
    </div>
  );
};
