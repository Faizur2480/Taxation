import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  id: string;
  label: string;
  description?: string;
  status: 'completed' | 'current' | 'upcoming' | 'error';
}

export interface TaxCalculationStepperProps {
  steps: StepItem[];
  onStepClick?: (stepId: string) => void;
  className?: string;
}

export const TaxCalculationStepper: React.FC<TaxCalculationStepperProps> = ({
  steps,
  onStepClick,
  className = '',
}) => {
  return (
    <div className={`w-full py-2 ${className}`}>
      <ol className="flex items-center w-full">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;

          return (
            <li
              key={step.id}
              className={`flex items-center ${isLast ? 'w-auto' : 'w-full'}`}
              onClick={() => onStepClick && onStepClick(step.id)}
            >
              <div className="flex flex-col items-center">
                <div
                  className={`
                    w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold select-none transition-colors
                    ${
                      step.status === 'completed'
                        ? 'bg-[var(--color-success)] text-white'
                        : step.status === 'current'
                        ? 'bg-[var(--color-accent-primary)] text-white ring-4 ring-[var(--color-accent-primary)]/20'
                        : step.status === 'error'
                        ? 'bg-[var(--color-error)] text-white'
                        : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                    }
                  `}
                >
                  {step.status === 'completed' ? (
                    <Check className="w-4 h-4" />
                  ) : step.status === 'current' ? (
                    <span className="w-2 h-2 rounded-full bg-white" />
                  ) : (
                    <span>{index + 1}</span>
                  )}
                </div>
                <div className="mt-1.5 text-center">
                  <p
                    className={`text-xs font-medium ${
                      step.status === 'current'
                        ? 'text-[var(--color-accent-primary)] font-semibold'
                        : step.status === 'completed'
                        ? 'text-[var(--color-text-primary)]'
                        : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {step.label}
                  </p>
                  {step.description && (
                    <p className="text-[10px] text-[var(--color-text-muted)] hidden sm:block">
                      {step.description}
                    </p>
                  )}
                </div>
              </div>

              {!isLast && (
                <div
                  className={`flex-1 h-0.5 mx-2 sm:mx-4 ${
                    step.status === 'completed'
                      ? 'bg-[var(--color-success)]'
                      : 'bg-[var(--color-border)]'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
