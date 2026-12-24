import React, { useState, useRef, useEffect, useId } from 'react';
import { Bell, CheckCheck, ShieldAlert, AlertTriangle, Info, ArrowRight } from 'lucide-react';
import { Language } from '../../i18n/translations';

interface NotificationItem {
  id: string;
  titleEn: string;
  titleAr: string;
  messageEn: string;
  messageAr: string;
  timeEn: string;
  timeAr: string;
  type: 'alert' | 'warning' | 'info';
  targetRoute: string;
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: '1',
      titleEn: 'ZATCA Phase 2 Rule Update',
      titleAr: 'تحديث قواعد المرحلة الثانية لهيئة الزكاة',
      messageEn: 'New validation checks enforced for B2B e-invoices with foreign exchange lines.',
      messageAr: 'تطبيق ضوابط تحقق جديدة على الفواتير الإلكترونية بعملات أجنبية.',
      timeEn: '12m ago',
      timeAr: 'قبل 12 د',
      type: 'warning',
      targetRoute: 'tax-precheck',
      read: false,
    },
    {
      id: '2',
      titleEn: 'Transfer Pricing File Due',
      titleAr: 'موعد ملف التسعير التحويلي',
      messageEn: 'Local file submission deadline for UAE Corporate Tax is approaching in 14 days.',
      messageAr: 'يقترب موعد تقديم الملف المحلي لضريبة الشركات خلال 14 يوماً.',
      timeEn: '2h ago',
      timeAr: 'قبل ساعتين',
      type: 'alert',
      targetRoute: 'tax-tp',
      read: false,
    },
    {
      id: '3',
      titleEn: 'Rule Cache Synchronized',
      titleAr: 'تحديث ذاكرة القواعد النظامية',
      messageEn: 'Statutory tax rule metadata refreshed across all 6 GCC jurisdictions.',
      messageAr: 'تم تحديث بيانات القواعد الضريبية لجميع دول مجلس التعاون الست.',
      timeEn: '1d ago',
      timeAr: 'قبل يوم',
      type: 'info',
      targetRoute: 'notifications-center',
      read: true,
    },
  ]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleNotificationSelect = (item: NotificationItem) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    setIsOpen(false);
    if (onNavigateRoute) {
      onNavigateRoute(item.targetRoute);
    }
  };

  const getTypeIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'alert':
        return <ShieldAlert className="w-4 h-4 text-[var(--status-critical-fg)] shrink-0" aria-hidden="true" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-[var(--status-warning-fg)] shrink-0" aria-hidden="true" />;
      case 'info':
      default:
        return <Info className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          isArabic
            ? unreadCount > 0
              ? `مركز الإشعارات (${unreadCount} غير مقروءة)`
              : 'مركز الإشعارات'
            : unreadCount > 0
            ? `Notification center (${unreadCount} unread)`
            : 'Notification center'
        }
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        className="relative min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center p-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-[var(--brand-gold)]"
          />
        )}
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="region"
          aria-label={isArabic ? 'إشعارات الامتثال' : 'Compliance Notifications'}
          className="absolute end-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-elevated)] z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/50">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {isArabic ? 'إشعارات الامتثال' : 'Compliance Notifications'}
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-md bg-[var(--color-accent-soft)] text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold-tint)] tabular-nums">
                  {unreadCount} {isArabic ? 'جديد' : 'New'}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-medium text-[var(--color-accent-primary)] hover:underline flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" aria-hidden="true" />
                {isArabic ? 'تحديد الكل كمقروء' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--color-border)]/40">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => handleNotificationSelect(n)}
                className={`w-full text-start p-3.5 flex items-start gap-3 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] ${
                  n.read
                    ? 'bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]/60'
                    : 'bg-[var(--color-surface-elevated)]/70 hover:bg-[var(--color-surface-elevated)]'
                }`}
              >
                <div className="mt-0.5">{getTypeIcon(n.type)}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                      {isArabic ? n.titleAr : n.titleEn}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">
                      {isArabic ? n.timeAr : n.timeEn}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                    {isArabic ? n.messageAr : n.messageEn}
                  </p>
                </div>
              </button>
            ))}
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-between gap-2">
            <span className="text-[10px] text-[var(--color-text-muted)]">
              {isArabic ? 'تنبيهات تجريبية محلية' : 'Sample preview alerts'}
            </span>
            {onNavigateRoute && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onNavigateRoute('notifications-center');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-accent-primary)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
              >
                <span>{isArabic ? 'عرض مركز الإشعارات' : 'View Notification Center'}</span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
