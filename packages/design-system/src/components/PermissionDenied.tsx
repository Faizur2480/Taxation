import React from 'react';
import { ShieldX, ArrowLeft } from 'lucide-react';
import { Button } from './Button';

export interface PermissionDeniedProps {
  requiredPermission?: string;
  requiredRole?: string;
  resourceName?: string;
  currentLang?: 'en' | 'ar';
  onBack?: () => void;
  onRequestAccess?: () => void;
}

export const PermissionDenied: React.FC<PermissionDeniedProps> = ({
  requiredPermission,
  requiredRole,
  resourceName,
  currentLang = 'en',
  onBack,
  onRequestAccess,
}) => {
  const isArabic = currentLang === 'ar';
  const resolvedResource =
    resourceName ||
    (isArabic
      ? 'وحدة الضرائب أو مساحة الامتثال هذه'
      : 'this tax module or compliance workspace');

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]"
    >
      <div className="w-14 h-14 rounded-2xl bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] flex items-center justify-center mb-4 border border-[var(--status-critical-border)]">
        <ShieldX className="w-7 h-7" aria-hidden="true" />
      </div>

      <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-2">
        {isArabic
          ? 'تم تقييد الوصول بموجب سياسة الصلاحيات'
          : 'Access Restricted by GCC Compliance RBAC'}
      </h2>

      <p className="text-xs text-[var(--color-text-secondary)] max-w-md mb-6 leading-relaxed">
        {isArabic ? (
          <>
            لا يستوفي ملف الجلسة الحالي سياسة التفويض المطلوبة للوصول إلى{' '}
            <span className="font-semibold text-[var(--color-text-primary)]">{resolvedResource}</span>.
          </>
        ) : (
          <>
            Your current session profile does not meet the authorization policy required to access{' '}
            <span className="font-semibold text-[var(--color-text-primary)]">{resolvedResource}</span>.
          </>
        )}
        {requiredRole && (
          <span className="block mt-2 font-mono text-[11px] text-[var(--color-accent-primary)] bg-[var(--color-surface-elevated)] py-1 px-2.5 rounded-md border border-[var(--color-border)] inline-block">
            {isArabic ? `الدور الحالي: ${requiredRole}` : `Current Role: ${requiredRole}`}
          </span>
        )}
        {requiredPermission && (
          <span className="block mt-1 font-mono text-[11px] text-[var(--color-text-muted)]">
            {isArabic ? `النطاق المطلوب: ${requiredPermission}` : `Required Scope: ${requiredPermission}`}
          </span>
        )}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {onBack && (
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />}
          >
            {isArabic ? 'العودة إلى لوحة القيادة' : 'Return to Dashboard'}
          </Button>
        )}
        {onRequestAccess && (
          <Button variant="primary" size="sm" onClick={onRequestAccess}>
            {isArabic ? 'طلب ترقية الصلاحية' : 'Request Role Elevation'}
          </Button>
        )}
      </div>
    </div>
  );
};
