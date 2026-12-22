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
  onNavigateHome,
  onSwitchToAdmin,
}) => {
  return (
    <div className="max-w-xl mx-auto py-12">
      <PermissionDenied
        requiredPermission={requiredPermission}
        requiredRole={currentRole}
        resourceName="the requested GCC Statutory Module"
        onBack={onNavigateHome}
        onRequestAccess={onSwitchToAdmin}
      />
    </div>
  );
};
