import React, { useState, useRef, useEffect } from 'react';
import { Bell, CheckCheck, ShieldAlert, AlertTriangle, Info } from 'lucide-react';
import { Language } from '../../i18n/translations';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'alert' | 'warning' | 'info';
  read: boolean;
}

interface NotificationCenterProps {
  currentLang?: Language;
  onNavigateRoute?: (route: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  currentLang = 'en',
  onNavigateRoute,
}) => {
  const isArabic = currentLang === 'ar';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: '1',
      title: 'ZATCA Phase 2 Rule Update',
      message: 'New validation checks enforced for B2B e-invoices with foreign exchange lines.',
      time: '12m ago',
      type: 'warning',
      read: false,
    },
    {
      id: '2',
      title: 'Transfer Pricing File Due',
      message: 'Local file submission deadline for UAE Corporate Tax is approaching in 14 days.',
      time: '2h ago',
      type: 'alert',
      read: false,
    },
    {
      id: '3',
      title: 'System Re-indexing Complete',
      message: 'Statutory tax rule cache refreshed successfully across all 6 GCC jurisdictions.',
      time: '1d ago',
      type: 'info',
      read: true,
    },
  ]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const getTypeIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'alert':
        return <ShieldAlert className="w-4 h-4 text-[var(--color-error)] shrink-0" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-[var(--color-accent-secondary)] shrink-0" />;
      case 'info':
      default:
        return <Info className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notification center"
        aria-expanded={isOpen}
        aria-controls="notification-center-panel"
        className="relative min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center p-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-[var(--color-accent-primary)]" />
        )}
      </button>

      {isOpen && (
        <div
          id="notification-center-panel"
          className="absolute end-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/50">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {isArabic ? 'إشعارات الامتثال' : 'Compliance Notifications'}
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-bold rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)]">
                  {unreadCount} {isArabic ? 'جديد' : 'New'}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-medium text-[var(--color-accent-primary)] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" /> {isArabic ? 'تحديد الكل كمقروء' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--color-border)]/40">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => onNavigateRoute && onNavigateRoute('tax-precheck')}
                className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                  n.read ? 'bg-[var(--color-surface)]' : 'bg-[var(--color-surface-elevated)]/50 hover:bg-[var(--color-surface-elevated)]'
                }`}
              >
                <div className="mt-0.5">{getTypeIcon(n.type)}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <h5 className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                      {n.title}
                    </h5>
                    <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">
                      {n.time}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                    {n.message}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
