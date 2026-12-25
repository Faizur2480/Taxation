import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { GCCCountry } from '../../types/architecture';
import { AppRoute } from '../../types/navigation';
import { Language } from '../../i18n/translations';

export interface NewTaxTaskInput {
  title: string;
  entity: string;
  jurisdiction: GCCCountry | 'ALL';
  dueDate: string;
  priority: 'PENDING' | 'HIGH_PRIORITY';
  description: string;
}

interface CreateTaxTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (task: NewTaxTaskInput) => void;
  onNavigate?: (route: AppRoute) => void;
  currentLang: Language;
  defaultJurisdiction?: GCCCountry | 'ALL';
}

const ENTITY_OPTIONS = [
  { en: 'Gulf Holdings UAE', ar: 'مجموعة الخليج الإمارات', jur: 'AE' as const },
  { en: 'Gulf Holdings KSA', ar: 'مجموعة الخليج السعودية', jur: 'SA' as const },
  { en: 'Gulf Holdings Qatar', ar: 'مجموعة الخليج قطر', jur: 'QA' as const },
  { en: 'Gulf Holdings Bahrain', ar: 'مجموعة الخليج البحرين', jur: 'BH' as const },
  { en: 'Gulf Holdings Oman', ar: 'مجموعة الخليج عُمان', jur: 'OM' as const },
  { en: 'Gulf Holdings Kuwait', ar: 'مجموعة الخليج الكويت', jur: 'KW' as const },
  { en: 'Gulf Holdings Group', ar: 'مجموعة الخليج القابضة', jur: 'ALL' as const },
];

export const CreateTaxTaskModal: React.FC<CreateTaxTaskModalProps> = ({
  isOpen,
  onClose,
  onCreate,
  onNavigate,
  currentLang,
  defaultJurisdiction = 'AE',
}) => {
  const isArabic = currentLang === 'ar';
  const [title, setTitle] = useState('');
  const [entity, setEntity] = useState(ENTITY_OPTIONS[0].en);
  const [jurisdiction, setJurisdiction] = useState<GCCCountry | 'ALL'>(defaultJurisdiction);
  const [dueDate, setDueDate] = useState('2026-12-28');
  const [priority, setPriority] = useState<'PENDING' | 'HIGH_PRIORITY'>('PENDING');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedTitle, setSubmittedTitle] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSubmittedTitle(null);
      setTitle('');
      setDescription('');
      setPriority('PENDING');
      setDueDate('2026-12-28');
      setJurisdiction(defaultJurisdiction);
      const matched = ENTITY_OPTIONS.find((e) => e.jur === defaultJurisdiction) || ENTITY_OPTIONS[0];
      setEntity(matched.en);
    }
  }, [isOpen, defaultJurisdiction]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length < 3) {
      setError(
        isArabic
          ? 'يرجى إدخال عنوان للمهمة لا يقل عن 3 أحرف.'
          : 'Please enter a task title (at least 3 characters).'
      );
      return;
    }
    if (!dueDate) {
      setError(isArabic ? 'يرجى تحديد تاريخ الاستحقاق.' : 'Please select a due date.');
      return;
    }
    setError(null);
    onCreate({
      title: trimmed,
      entity,
      jurisdiction,
      dueDate,
      priority,
      description: description.trim(),
    });
    setSubmittedTitle(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-tax-task-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg rounded-[12px] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-elevated)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div>
            <h2
              id="create-tax-task-title"
              className="font-display text-[17px] font-bold text-[var(--color-text-primary)]"
            >
              {isArabic ? 'إنشاء مهمة ضريبية جديدة' : 'Create Tax Task'}
            </h2>
            <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">
              {isArabic
                ? 'أضف مهمة إلى قائمة الإجراءات ذات الأولوية (بيانات العرض المحلية).'
                : 'Add a task to Priority Actions (session demo state).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isArabic ? 'إغلاق النافذة' : 'Close modal'}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {submittedTitle ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[var(--status-success-bg)] text-[var(--status-success-fg)] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-[16px] font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'تم إنشاء المهمة بنجاح' : 'Tax task created'}
              </h3>
              <p className="text-[13px] text-[var(--color-text-secondary)]">
                {isArabic
                  ? `تمت إضافة "${submittedTitle}" إلى جدول الإجراءات ذات الأولوية.`
                  : `"${submittedTitle}" has been added to Priority Actions.`}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-5 rounded-[8px] bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] text-white text-[13px] font-semibold cursor-pointer"
              >
                {isArabic ? 'العودة للوحة القيادة' : 'Done'}
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('compliance');
                  }}
                  className="h-9 px-4 rounded-[8px] border border-[var(--border)] text-[12.5px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{isArabic ? 'تقويم الامتثال' : 'Open Calendar'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 p-3 rounded-[8px] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[12px] text-[var(--status-critical-fg)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="task-title" className="block text-[12px] font-semibold text-[var(--color-text-primary)]">
                {isArabic ? 'عنوان المهمة' : 'Task title'} *
              </label>
              <input
                ref={titleInputRef}
                id="task-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isArabic ? 'مثال: مراجعة إقرار ضريبة الاستقطاع Q4' : 'e.g., Q4 WHT Return Reconciliation'}
                className="w-full h-9.5 px-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[13px] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="task-entity" className="block text-[12px] font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'الكيان' : 'Entity'}
                </label>
                <select
                  id="task-entity"
                  value={entity}
                  onChange={(e) => {
                    setEntity(e.target.value);
                    const found = ENTITY_OPTIONS.find((opt) => opt.en === e.target.value);
                    if (found) setJurisdiction(found.jur);
                  }}
                  className="w-full h-9.5 px-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[13px] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)]"
                >
                  {ENTITY_OPTIONS.map((opt) => (
                    <option key={opt.en} value={opt.en}>
                      {isArabic ? opt.ar : opt.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="task-jur" className="block text-[12px] font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'الولاية القضائية' : 'Jurisdiction'}
                </label>
                <select
                  id="task-jur"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value as GCCCountry | 'ALL')}
                  className="w-full h-9.5 px-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[13px] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)]"
                >
                  <option value="AE">UAE (AE)</option>
                  <option value="SA">KSA (SA)</option>
                  <option value="QA">Qatar (QA)</option>
                  <option value="BH">Bahrain (BH)</option>
                  <option value="OM">Oman (OM)</option>
                  <option value="KW">Kuwait (KW)</option>
                  <option value="ALL">All GCC</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="task-due" className="block text-[12px] font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'تاريخ الاستحقاق' : 'Due date'} *
                </label>
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full h-9.5 px-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[13px] tabular-nums text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="task-priority" className="block text-[12px] font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'الأولوية' : 'Priority'}
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'PENDING' | 'HIGH_PRIORITY')}
                  className="w-full h-9.5 px-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[13px] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)]"
                >
                  <option value="PENDING">{isArabic ? 'معلق (عادي)' : 'Pending'}</option>
                  <option value="HIGH_PRIORITY">{isArabic ? 'أولوية قصوى' : 'High Priority'}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="task-desc" className="block text-[12px] font-semibold text-[var(--color-text-primary)]">
                {isArabic ? 'الوصف' : 'Description'}
              </label>
              <textarea
                id="task-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isArabic
                    ? 'تفاصيل إضافية حول المستندات المطلوبة أو خطوات المراجعة...'
                    : 'Optional notes on supporting evidence, filing requirements, or review steps...'
                }
                className="w-full px-3 py-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[13px] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)] resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
              {onNavigate ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('live-workflow');
                  }}
                  className="text-[12px] font-medium text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer"
                >
                  {isArabic ? 'أو بدء تدفق E2E موثق' : 'Or start E2E verified filing'}
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-[8px] border border-[var(--border)] text-[12.5px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  {isArabic ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-[8px] bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{isArabic ? 'حفظ المهمة' : 'Create Task'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
