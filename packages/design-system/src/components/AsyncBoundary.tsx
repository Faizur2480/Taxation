import React from 'react';
import { Skeleton } from './Skeleton';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';

export interface AsyncBoundaryProps {
  isLoading: boolean;
  error?: string | null;
  errorCode?: string;
  errorTitle?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  loadingLabel?: string;
  skeletonRows?: number;
  loadingFallback?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Standardizes explicit loading, error, empty, and ready states across views.
 * Reuses Skeleton, ErrorState, and EmptyState from the single design system.
 */
export const AsyncBoundary: React.FC<AsyncBoundaryProps> = ({
  isLoading,
  error,
  errorCode,
  errorTitle,
  onRetry,
  isEmpty = false,
  emptyTitle = 'No records available',
  emptyDescription = 'There is no data to display for the current selection.',
  emptyActionLabel,
  onEmptyAction,
  loadingLabel = 'Loading content...',
  skeletonRows = 3,
  loadingFallback,
  className = '',
  children,
}) => {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={loadingLabel}
        data-state="loading"
        className={`space-y-3 ${className}`.trim()}
      >
        <span className="sr-only">{loadingLabel}</span>
        {loadingFallback || (
          <div className="space-y-2.5 p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            {Array.from({ length: Math.max(1, skeletonRows) }).map((_, idx) => (
              <Skeleton
                key={idx}
                variant="text"
                height={idx === 0 ? 20 : 14}
                className={idx === skeletonRows - 1 ? 'w-2/3' : 'w-full'}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (error && error.trim().length > 0) {
    return (
      <div role="alert" data-state="error" className={className}>
        <ErrorState
          title={errorTitle}
          message={error}
          errorCode={errorCode}
          onRetry={onRetry}
        />
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div data-state="empty" className={className}>
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      </div>
    );
  }

  return (
    <div data-state="ready" className={className}>
      {children}
    </div>
  );
};

AsyncBoundary.displayName = 'AsyncBoundary';
