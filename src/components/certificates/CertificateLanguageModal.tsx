import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Printer,
  FileBadge2,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Globe,
  RotateCcw,
} from 'lucide-react';
import { Language } from '../../i18n/translations';
import {
  CertificateGenerationPayload,
  CertificateLanguage,
  CertificateRecord,
} from './types';
import {
  buildOfficialCertificateHtml,
  printCertificateAsPdf,
} from './certificateTemplate';

interface CertificateLanguageModalProps {
  certificate: CertificateRecord;
  currentLang: Language;
  onGenerate: (certificateId: string, language: CertificateLanguage) => Promise<CertificateGenerationPayload>;
  onClose: () => void;
}

export const CertificateLanguageModal: React.FC<CertificateLanguageModalProps> = ({
  certificate,
  currentLang,
  onGenerate,
  onClose,
}) => {
  const isArUi = currentLang === 'ar';
  const [selectedLang, setSelectedLang] = useState<CertificateLanguage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generated, setGenerated] = useState<CertificateGenerationPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleGenerate = async () => {
    if (!selectedLang) {
      setError(
        isArUi
          ? 'يرجى اختيار لغة الشهادة (الإنجليزية أو العربية) قبل الإنشاء.'
          : 'Please select a certificate language (English or Arabic) before generating.'
      );
      return;
    }
    setError(null);
    setNotice(null);
    setIsGenerating(true);
    try {
      const payload = await onGenerate(certificate.id, selectedLang);
      setGenerated(payload);
    } catch (err: any) {
      setError(err?.message || (isArUi ? 'تعذر إنشاء الشهادة.' : 'Failed to generate certificate.'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!generated) return;
    const pdfDataUrl = (generated as any).pdfDataUrl;
    if (!pdfDataUrl) return;
    const link = document.createElement('a');
    link.href = pdfDataUrl;
    const safeNum = generated.certificate.certificateNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    link.download = `Certificate_${safeNum}_${generated.language.toUpperCase()}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setNotice(
      isArUi
        ? `تم تنزيل الشهادة (${generated.language === 'ar' ? 'العربية' : 'الإنجليزية'}) بنجاح.`
        : `Certificate (${generated.language === 'ar' ? 'Arabic' : 'English'}) downloaded successfully.`
    );
  };

  const handlePrintPdf = () => {
    if (!generated) return;
    const opened = printCertificateAsPdf(generated);
    if (!opened) {
      setError(
        isArUi
          ? 'يرجى السماح بالنوافذ المنبثقة لفتح معاينة الطباعة / PDF.'
          : 'Please allow pop-ups in your browser to open the Print / Save as PDF view.'
      );
    }
  };

  const previewHtml = generated ? buildOfficialCertificateHtml(generated) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-modal-title"
      data-testid="certificate-language-modal"
    >
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--brand-gold-soft)] border border-[var(--brand-gold)]/30 flex items-center justify-center shrink-0">
              <FileBadge2 className="w-5 h-5 text-[var(--brand-gold)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 id="cert-modal-title" className="text-sm sm:text-base font-bold text-[var(--color-text-primary)] truncate">
                {isArUi ? certificate.titleAr : certificate.titleEn}
              </h3>
              <p className="text-[11.5px] text-[var(--color-text-secondary)] font-mono mt-0.5">
                {certificate.certificateNumber} · {isArUi ? certificate.entityNameAr : certificate.entityNameEn}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isArUi ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-5 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          <span className={`inline-flex items-center gap-1.5 ${!generated ? 'text-[var(--brand-primary)]' : 'text-[var(--status-success-fg)]'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-muted)] text-[10px]">
              {generated ? '✓' : '1'}
            </span>
            {isArUi ? 'اختيار اللغة' : 'Select Language'}
          </span>
          <span className="text-[var(--color-text-muted)]">→</span>
          <span className={`inline-flex items-center gap-1.5 ${generated ? 'text-[var(--status-success-fg)]' : 'text-[var(--color-text-muted)]'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-muted)] text-[10px]">
              {generated ? '✓' : '2'}
            </span>
            {isArUi ? 'إنشاء الشهادة ومعاينتها' : 'Generate & Preview'}
          </span>
          <span className="text-[var(--color-text-muted)]">→</span>
          <span className={`inline-flex items-center gap-1.5 ${generated ? 'text-[var(--brand-primary)]' : 'text-[var(--color-text-muted)]'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-muted)] text-[10px]">3</span>
            {isArUi ? 'التنزيل / PDF' : 'Download / PDF'}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-xs text-[var(--status-critical-fg)]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div role="status" className="flex items-start gap-2 p-3 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-xs text-[var(--status-success-fg)]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {!generated ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
                  <Globe className="w-4 h-4 text-[var(--brand-gold)]" aria-hidden="true" />
                  <span>
                    {isArUi
                      ? 'اختر لغة الشهادة قبل الإنشاء والتنزيل'
                      : 'Choose the certificate language before generating and downloading'}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {isArUi
                    ? 'لن يتم إنشاء أو تنزيل الشهادة حتى يتم تحديد إحدى اللغتين أدناه.'
                    : 'No certificate is generated or downloaded until you explicitly choose English or Arabic below.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label={isArUi ? 'لغة الشهادة' : 'Certificate language'}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedLang === 'en'}
                  data-testid="cert-lang-en"
                  onClick={() => {
                    setSelectedLang('en');
                    setError(null);
                  }}
                  className={`p-4 rounded-xl border text-start transition-all cursor-pointer flex items-start gap-3 ${
                    selectedLang === 'en'
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] ring-2 ring-[var(--brand-primary)]/25'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                    selectedLang === 'en' ? 'bg-[var(--brand-primary)] text-white' : 'bg-[var(--surface-muted)] text-[var(--color-text-primary)]'
                  }`}>
                    EN
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-[var(--color-text-primary)]">English Certificate</div>
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      Official LTR template in executive English typography with company seal &amp; signature.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedLang === 'ar'}
                  data-testid="cert-lang-ar"
                  onClick={() => {
                    setSelectedLang('ar');
                    setError(null);
                  }}
                  className={`p-4 rounded-xl border text-start transition-all cursor-pointer flex items-start gap-3 ${
                    selectedLang === 'ar'
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] ring-2 ring-[var(--brand-primary)]/25'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 font-arabic ${
                    selectedLang === 'ar' ? 'bg-[var(--brand-primary)] text-white' : 'bg-[var(--surface-muted)] text-[var(--color-text-primary)]'
                  }`}>
                    ع
                  </div>
                  <div className="space-y-0.5 font-arabic" dir="rtl">
                    <div className="text-base font-bold text-[var(--color-text-primary)]">الشهادة باللغة العربية</div>
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      قالب رسمي من اليمين إلى اليسار بخط Noto Naskh Arabic مع ختم الشركة والتوقيع المعتمد.
                    </div>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[var(--color-text-secondary)]">
                  <CheckCircle2 className="w-4 h-4 text-[var(--status-success-fg)]" aria-hidden="true" />
                  <span>
                    {isArUi
                      ? `تم إنشاء الشهادة باللغة ${generated.language === 'ar' ? 'العربية (Noto Naskh Arabic · RTL)' : 'الإنجليزية (LTR)'}`
                      : `Generated from the ${generated.language === 'ar' ? 'Arabic (Noto Naskh Arabic · RTL)' : 'English (LTR)'} official template`}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${
                    generated.branding.sealDataUrl
                      ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                      : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                  }`}>
                    {generated.branding.sealDataUrl
                      ? isArUi ? 'الختم مرفق' : 'Seal attached'
                      : isArUi ? 'الختم غير مرفوع' : 'No seal uploaded'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${
                    generated.branding.signatureDataUrl
                      ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                      : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                  }`}>
                    {generated.branding.signatureDataUrl
                      ? isArUi ? 'التوقيع مرفق' : 'Signature attached'
                      : isArUi ? 'التوقيع غير مرفوع' : 'No signature uploaded'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--color-border-strong)] overflow-hidden bg-[var(--color-canvas)] h-[460px]">
                <iframe
                  title={isArUi ? 'معاينة الشهادة الرسمية' : 'Official Certificate Preview'}
                  data-testid="certificate-preview-iframe"
                  srcDoc={previewHtml || ''}
                  sandbox="allow-same-origin"
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex flex-wrap items-center justify-between gap-2">
          {generated ? (
            <button
              type="button"
              onClick={() => {
                setGenerated(null);
                setNotice(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isArUi ? 'تغيير اللغة' : 'Change Language'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              {isArUi ? 'إلغاء' : 'Cancel'}
            </button>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!generated ? (
              <button
                type="button"
                data-testid="cert-generate-btn"
                disabled={!selectedLang || isGenerating}
                onClick={() => void handleGenerate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>{isArUi ? 'جارٍ الإنشاء...' : 'Generating...'}</span>
                  </>
                ) : (
                  <>
                    <FileBadge2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isArUi ? 'إنشاء الشهادة' : 'Generate Certificate'}</span>
                  </>
                )}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="cert-print-pdf-btn"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--brand-primary)] text-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isArUi ? 'طباعة / حفظ كـ PDF' : 'Print / Save as PDF'}</span>
                </button>
                <button
                  type="button"
                  data-testid="cert-download-btn"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isArUi ? 'تنزيل الشهادة' : 'Download Certificate'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
