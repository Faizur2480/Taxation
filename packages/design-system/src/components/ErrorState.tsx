import React from 'react';
import { Button } from './Button';
import { AlertCircle, RefreshCw } from 'lucide-react';

export interface ErrorStateProps {
  title?: string;
  message: string;
  errorCode?: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'System Anomaly Detected',
  message,
  errorCode,
  onRetry,
  className = '',
}) => {
  return (
    <div
      className={`p-6 rounded-xl border border-[var(--color-error)]/30 bg-[var(--color-error)]/5 text-start ${className}`}
    >
      <div className="flex items-start gap-4">
        <div className="p-2 bg-[var(--color-error)]/10 text-[var(--color-error)] rounded-lg shrink-0">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[var(--color-error)]">{title}</h4>
            {errorCode && (
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-md bg-[var(--color-error)]/10 text-[var(--color-error)] font-bold">
                {errorCode}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">{message}</p>
          {onRetry && (
            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                className="text-[var(--color-error)] border-[var(--color-error)]/30 hover:bg-[var(--color-error)]/10"
              >
                Retry Calculation
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
