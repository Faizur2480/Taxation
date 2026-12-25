import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      fullWidth = false,
      className = '',
      id,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className={`${fullWidth ? 'w-full' : ''} space-y-1.5`}>
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-[var(--color-text-secondary)] select-none text-start"
          >
            {label}
          </label>
        )}

        <div className="relative rounded-lg shadow-2xs">
          {leftIcon && (
            <div className="absolute inset-y-0 start-0 ps-3 flex items-center pointer-events-none text-[var(--color-text-muted)]">
              {leftIcon}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            className={`
              block w-full rounded-lg border text-sm transition-colors
              bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)]
              focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:border-transparent
              disabled:cursor-not-allowed disabled:opacity-60
              ${error ? 'border-[var(--color-error)] focus:ring-[var(--color-error)]' : 'border-[var(--color-border)]'}
              ${leftIcon ? 'ps-9' : 'ps-3'}
              ${rightIcon ? 'pe-9' : 'pe-3'}
              py-2 text-start
              ${className}
            `}
            {...props}
          />

          {rightIcon && (
            <div className="absolute inset-y-0 end-0 pe-3 flex items-center pointer-events-none text-[var(--color-text-muted)]">
              {rightIcon}
            </div>
          )}
        </div>

        {error ? (
          <p className="text-xs text-[var(--color-error)] text-start">{error}</p>
        ) : helperText ? (
          <p className="text-xs text-[var(--color-text-muted)] text-start">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
