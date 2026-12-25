import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  isRTL?: boolean;
  onNavigateHome?: () => void;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorRef: string | null;
}

/**
 * Reusable route-level ErrorBoundary (P00-09).
 * Prevents a single route rendering error from blanking the application shell.
 * Never exposes stack traces or internal exception details to end users.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorRef: null,
  };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    const errorRef = `ERR-${Date.now().toString(36).toUpperCase()}`;
    return { hasError: true, errorRef };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Log technical details safely to console/sink without rendering stack traces in UI
    console.error('[RouteErrorBoundary]', {
      ref: this.state.errorRef,
      route: this.props.resetKey || 'unknown',
      message: error?.message || 'Unexpected render error',
      componentStack: info?.componentStack,
    });
  }

  public componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorRef: null });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorRef: null });
  };

  public render(): React.ReactNode {
    if (this.state.hasError) {
      const isRTL = Boolean(this.props.isRTL);
      return (
        <div
          role="alert"
          data-testid="route-error-boundary"
          className="rounded-xl border border-[var(--status-critical-border)] bg-[var(--color-surface)] p-6 sm:p-8 max-w-xl mx-auto my-8 text-center space-y-4 shadow-[var(--shadow-small)]"
        >
          <div className="w-12 h-12 rounded-full bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
              {this.props.fallbackTitle || (isRTL ? 'تعذر عرض هذه الصفحة' : 'This view encountered an unexpected error')}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {isRTL
                ? 'تم عزل الخطأ لحماية بقية المنصة. يمكنك إعادة المحاولة أو العودة إلى لوحة القيادة.'
                : 'The failure was isolated so the rest of the application remains available. You can retry or return to the dashboard.'}
            </p>
            {this.state.errorRef && (
              <p className="text-[11px] font-mono text-[var(--color-text-muted)] pt-1">
                {isRTL ? 'مرجع الدعم:' : 'Reference:'} {this.state.errorRef}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isRTL ? 'إعادة المحاولة' : 'Try Again'}</span>
            </button>
            {this.props.onNavigateHome && (
              <button
                type="button"
                onClick={() => {
                  this.handleRetry();
                  this.props.onNavigateHome?.();
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isRTL ? 'العودة إلى الرئيسية' : 'Return to Dashboard'}</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
