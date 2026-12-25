import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Uncaught error in route-level ErrorBoundary:', error, errorInfo);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div
          role="alert"
          className="p-6 m-4 rounded-xl border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] space-y-4 max-w-xl mx-auto my-8"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0 text-[var(--color-error)]" aria-hidden="true" />
            <div>
              <h3 className="font-bold text-base">View Render Error</h3>
              <p className="text-xs opacity-90 mt-0.5">
                {this.state.error?.message || 'An unexpected error occurred while rendering this module.'}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[var(--surface)] text-[var(--color-text-primary)] border border-[var(--border)] text-xs font-semibold hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Component</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
