import React from 'react';
import { AlignJustify, ListFilter } from 'lucide-react';

export type DataDensity = 'compact' | 'normal' | 'relaxed';

export interface DataDensityToggleProps {
  density: DataDensity;
  onChange: (density: DataDensity) => void;
  className?: string;
}

export const DataDensityToggle: React.FC<DataDensityToggleProps> = ({
  density,
  onChange,
  className = '',
}) => {
  const options: { value: DataDensity; label: string }[] = [
    { value: 'compact', label: 'Compact' },
    { value: 'normal', label: 'Normal' },
    { value: 'relaxed', label: 'Relaxed' },
  ];

  return (
    <div
      className={`inline-flex items-center p-0.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-lg ${className}`}
      role="group"
      aria-label="Table Density Control"
    >
      {options.map((opt) => {
        const isActive = density === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`
              px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer select-none
              ${
                isActive
                  ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-2xs font-semibold'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }
            `}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
