import React, { useId } from 'react';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string | null;
  helperText?: string;
  requiredLabel?: string;
  className?: string;
  children:
    | React.ReactNode
    | ((fieldProps: {
        id: string;
        'aria-invalid'?: true;
        'aria-describedby'?: string;
        'aria-required'?: true;
      }) => React.ReactNode);
}

/**
 * Accessible form field wrapper bound to the single GCC design system.
 * Links label, helper text, and validation errors via htmlFor / aria-describedby
 * and uses logical RTL-safe alignment (`text-start`).
 */
export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required = false,
  error,
  helperText,
  requiredLabel = 'required',
  className = '',
  children,
}) => {
  const generatedId = useId();
  const fieldId = htmlFor || `field-${generatedId}`;
  const errorId = `${fieldId}-error`;
  const helperId = `${fieldId}-helper`;

  const hasError = Boolean(error && error.trim().length > 0);
  const describedBy = hasError ? errorId : helperText ? helperId : undefined;

  const renderedControl =
    typeof children === 'function'
      ? children({
          id: fieldId,
          ...(hasError ? { 'aria-invalid': true as const } : {}),
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
          ...(required ? { 'aria-required': true as const } : {}),
        })
      : React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
            id: (children.props as Record<string, unknown>).id || fieldId,
            ...(hasError ? { 'aria-invalid': true } : {}),
            ...(describedBy ? { 'aria-describedby': describedBy } : {}),
            ...(required ? { 'aria-required': true } : {}),
          })
        : children;

  return (
    <div className={`w-full space-y-1.5 text-start ${className}`.trim()}>
      <label
        htmlFor={fieldId}
        className="block text-xs font-medium text-[var(--color-text-secondary)] select-none text-start"
      >
        <span>{label}</span>
        {required && (
          <span
            className="ms-1 text-[var(--status-critical-fg)]"
            aria-label={requiredLabel}
          >
            *
          </span>
        )}
      </label>

      {renderedControl}

      {hasError ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-[var(--status-critical-fg)] text-start"
        >
          {error}
        </p>
      ) : helperText ? (
        <p
          id={helperId}
          className="text-xs text-[var(--color-text-muted)] text-start"
        >
          {helperText}
        </p>
      ) : null}
    </div>
  );
};

FormField.displayName = 'FormField';
