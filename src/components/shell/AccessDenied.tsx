import React from 'react';
import { PermissionDenied } from '../../../packages/design-system/src/components/PermissionDenied';

interface AccessDeniedProps {
  requiredPermission?: string;
  currentRole?: string;
  currentLang?: string;
  onNavigateHome: () => void;
  onSwitchToAdmin?: () => void;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  requiredPermission,
  currentRole,
  currentLang = 'en',
  onNavigateHome,
  onSwitchToAdmin,
}) => {
  const isArabic = currentLang === 'ar';
  return (
    <div className="max-w-xl mx-auto py-12">
      <PermissionDenied
        requiredPermission={requiredPermission}
        requiredRole={currentRole}
        currentLang={isArabic ? 'ar' : 'en'}
        resourceName={
          isArabic
            ? 'الوحدة التنظيمية الخليجية المطلوبة'
            : 'the requested GCC Statutory Module'
        }
        onBack={onNavigateHome}
        onRequestAccess={onSwitchToAdmin}
      />
    </div>
  );
};
