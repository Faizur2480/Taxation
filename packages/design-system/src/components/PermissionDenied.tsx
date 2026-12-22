import React from 'react';
import { ShieldX, ArrowLeft } from 'lucide-react';
import { Button } from './Button';

export interface PermissionDeniedProps {
  requiredPermission?: string;
  requiredRole?: string;
  resourceName?: string;
  onBack?: () => void;
  onRequestAccess?: () => void;
}

export const PermissionDenied: React.FC<PermissionDeniedProps> = ({
  requiredPermission,
  requiredRole,
  resourceName = 'this tax module or compliance workspace',
  onBack,
  onRequestAccess,
}) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="w-14 h-14 rounded-2xl bg-[var(--color-error)]/10 text-[var(--color-error)] flex items-center justify-center mb-4 border border-[var(--color-error)]/20">
        <ShieldX className="w-7 h-7" />
      </div>

      <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-2">
        Access Restricted by GCC Compliance RBAC
      </h2>

      <p className="text-xs text-[var(--color-text-secondary)] max-w-md mb-6 leading-relaxed">
        Your current session profile does not meet the authorization policy required to access{' '}
        <span className="font-semibold text-[var(--color-text-primary)]">{resourceName}</span>.
        {requiredRole && (
          <span className="block mt-2 font-mono text-[11px] text-[var(--color-accent-primary)] bg-[var(--color-surface-elevated)] py-1 px-2.5 rounded-md border border-[var(--color-border)] inline-block">
            Required Role: {requiredRole}
          </span>
        )}
        {requiredPermission && (
          <span className="block mt-1 font-mono text-[11px] text-[var(--color-text-muted)]">
            Required Scope: {requiredPermission}
          </span>
        )}
      </p>

      <div className="flex items-center gap-3">
        {onBack && (
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />}
          >
            Return to Dashboard
          </Button>
        )}
        {onRequestAccess && (
          <Button variant="primary" size="sm" onClick={onRequestAccess}>
            Request Role Elevation
          </Button>
        )}
      </div>
    </div>
  );
};
