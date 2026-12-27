import React, { useCallback, useEffect, useState } from 'react';
import {
  FileBadge2,
  Download,
  Upload,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Stamp,
  PenTool,
  Lock,
  Save,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CountryFlagIcon } from '../country';
import { CertificateLanguageModal } from './CertificateLanguageModal';
import { SignatureModal, SavedSignaturePayload } from './SignatureModal';
import {
  CertificateBrandingMeta,
  CertificateGenerationPayload,
  CertificateLanguage,
  CertificateRecord,
} from './types';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

interface CertificateManagerPanelProps {
  selectedCountry?: GCCCountry | 'ALL';
  currentLang: Language;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const CertificateManagerPanel: React.FC<CertificateManagerPanelProps> = ({
  selectedCountry = 'ALL',
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isAuthenticated, apiFetch } = useWorkspace();

  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [branding, setBranding] = useState<CertificateBrandingMeta | null>(null);
  const [sealPreviewUrl, setSealPreviewUrl] = useState<string | null>(null);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = useState<string | null>(null);

  const [signatoryForm, setSignatoryForm] = useState({
    nameEn: '',
    nameAr: '',
    titleEn: '',
    titleAr: '',
  });

  const [loading, setLoading] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<'seal' | 'signature' | null>(null);
  const [savingSignatory, setSavingSignatory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeCertForModal, setActiveCertForModal] = useState<CertificateRecord | null>(null);
  const [showSignatureModal, setShowSignatureModal] = useState(false);

  const loadAssetPreview = useCallback(
    async (asset: 'seal' | 'signature', exists: boolean) => {
      if (!exists) {
        if (asset === 'seal') setSealPreviewUrl(null);
        else setSignaturePreviewUrl(null);
        return;
      }
      try {
        const res = await apiFetch(`/api/v1/e2e/certificates/branding/${asset}?format=dataurl`);
        const body = await res.json().catch(() => null);
        if (res.ok && body?.success && body?.data?.dataUrl) {
          if (asset === 'seal') setSealPreviewUrl(body.data.dataUrl);
          else setSignaturePreviewUrl(body.data.dataUrl);
        }
      } catch {
        // Keep null if preview cannot be fetched
      }
    },
    [apiFetch]
  );

  const fetchAll = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const [certRes, brandRes] = await Promise.all([
        apiFetch('/api/v1/e2e/certificates'),
        apiFetch('/api/v1/e2e/certificates/branding'),
      ]);
      const certBody = await certRes.json().catch(() => null);
      const brandBody = await brandRes.json().catch(() => null);

      if (certRes.ok && certBody?.success) {
        setCertificates(Array.isArray(certBody.data) ? certBody.data : []);
      } else {
        setError(certBody?.error?.message || (isArabic ? 'تعذر تحميل الشهادات.' : 'Failed to load certificates.'));
      }

      if (brandRes.ok && brandBody?.success && brandBody?.data) {
        const meta = brandBody.data as CertificateBrandingMeta;
        setBranding(meta);
        setSignatoryForm({
          nameEn: meta.signatory?.nameEn || '',
          nameAr: meta.signatory?.nameAr || '',
          titleEn: meta.signatory?.titleEn || '',
          titleAr: meta.signatory?.titleAr || '',
        });
        await Promise.all([
          loadAssetPreview('seal', Boolean(meta.seal)),
          loadAssetPreview('signature', Boolean(meta.signature)),
        ]);
      }
    } catch {
      setError(isArabic ? 'خطأ في الاتصال بالخادم.' : 'Network error loading certificate manager.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, apiFetch, isArabic, loadAssetPreview]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleUploadAsset = async (asset: 'seal' | 'signature', file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setError(
        isArabic
          ? 'صيغة الصورة غير مدعومة. الصيغ المقبولة: PNG أو JPEG أو WebP فقط.'
          : 'Unsupported image format. Please upload a PNG, JPEG, or WebP image.'
      );
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError(
        isArabic
          ? 'حجم الصورة يتجاوز الحد الأقصى المسموح به (2 ميجابايت).'
          : 'Image exceeds the maximum allowed size of 2 MB.'
      );
      return;
    }

    setUploadingAsset(asset);
    try {
      const contentBase64 = await fileToBase64(file);
      const res = await apiFetch(`/api/v1/e2e/certificates/branding/${asset}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type.toLowerCase(),
          contentBase64,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.error?.message || (isArabic ? 'فشل رفع الصورة.' : 'Failed to upload image.'));
        return;
      }
      const meta = body.data as CertificateBrandingMeta;
      setBranding(meta);
      await loadAssetPreview(asset, true);
      setNotice(
        isArabic
          ? asset === 'seal'
            ? 'تم رفع ختم الشركة وتشفيره بنجاح.'
            : 'تم رفع التوقيع المعتمد وتشفيره بنجاح.'
          : asset === 'seal'
          ? 'Company seal uploaded and encrypted successfully.'
          : 'Authorized signature uploaded and encrypted successfully.'
      );
    } catch {
      setError(isArabic ? 'حدث خطأ أثناء رفع الصورة.' : 'Error uploading image.');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleSaveSignaturePayload = async (payload: SavedSignaturePayload): Promise<boolean> => {
    setError(null);
    setNotice(null);
    setUploadingAsset('signature');
    try {
      const res = await apiFetch('/api/v1/e2e/certificates/branding/signature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.error?.message || (isArabic ? 'فشل حفظ التوقيع.' : 'Failed to save signature.'));
        return false;
      }
      const meta = body.data as CertificateBrandingMeta;
      setBranding(meta);
      await loadAssetPreview('signature', true);
      setNotice(
        isArabic
          ? 'تم حفظ التوقيع المعتمد وتشفيره بنجاح.'
          : 'Authorized signature saved and encrypted successfully.'
      );
      return true;
    } catch {
      setError(isArabic ? 'حدث خطأ أثناء حفظ التوقيع.' : 'Error saving signature.');
      return false;
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleDeleteAsset = async (asset: 'seal' | 'signature') => {
    setError(null);
    setNotice(null);
    setUploadingAsset(asset);
    try {
      const res = await apiFetch(`/api/v1/e2e/certificates/branding/${asset}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.error?.message || (isArabic ? 'تعذر حذف الصورة.' : 'Failed to remove asset.'));
        return;
      }
      setBranding(body.data as CertificateBrandingMeta);
      if (asset === 'seal') setSealPreviewUrl(null);
      else setSignaturePreviewUrl(null);
      setNotice(
        isArabic
          ? asset === 'seal'
            ? 'تم حذف ختم الشركة.'
            : 'تم حذف التوقيع المعتمد.'
          : asset === 'seal'
          ? 'Company seal removed.'
          : 'Authorized signature removed.'
      );
    } catch {
      setError(isArabic ? 'خطأ في الاتصال بالخادم.' : 'Network error removing asset.');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleSaveSignatory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingSignatory(true);
    try {
      const res = await apiFetch('/api/v1/e2e/certificates/branding/signatory', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signatoryForm),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(body?.error?.message || (isArabic ? 'تعذر حفظ بيانات المفوض بالتوقيع.' : 'Failed to save signatory details.'));
        return;
      }
      setBranding(body.data as CertificateBrandingMeta);
      setNotice(isArabic ? 'تم حفظ بيانات المفوض بالتوقيع بنجاح.' : 'Signatory details saved successfully.');
    } catch {
      setError(isArabic ? 'خطأ في الاتصال بالخادم.' : 'Network error saving signatory details.');
    } finally {
      setSavingSignatory(false);
    }
  };

  const handleGenerateCertificate = async (
    certificateId: string,
    language: CertificateLanguage
  ): Promise<CertificateGenerationPayload> => {
    const res = await apiFetch(`/api/v1/e2e/certificates/${encodeURIComponent(certificateId)}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success || !body?.data) {
      throw new Error(body?.error?.message || (isArabic ? 'تعذر إنشاء الشهادة.' : 'Failed to generate certificate.'));
    }
    const payload = body.data as CertificateGenerationPayload;
    setCertificates((prev) =>
      prev.map((c) => (c.id === payload.certificate.id ? payload.certificate : c))
    );
    return payload;
  };

  const visibleCertificates = certificates.filter((c) =>
    selectedCountry === 'ALL' ? true : c.countryCode === selectedCountry
  );

  if (!isAuthenticated) {
    return (
      <Card title={isArabic ? 'إدارة الشهادات الرسمية' : 'Official Certificate Manager'}>
        <div className="p-6 text-center space-y-2 text-xs text-[var(--color-text-secondary)]">
          <Lock className="w-6 h-6 mx-auto text-[var(--brand-gold)]" aria-hidden="true" />
          <div className="font-semibold text-[var(--color-text-primary)]">
            {isArabic ? 'يتطلب تسجيل الدخول للوصول إلى إدارة الشهادات' : 'Sign in required to manage and generate official certificates'}
          </div>
          <p>
            {isArabic
              ? 'قم بتسجيل الدخول لاختيار لغة الشهادة (الإنجليزية أو العربية) وإدارة الختم والتوقيع المعتمد.'
              : 'Sign in with an authenticated workspace account to upload the company seal and signature and generate attested English or Arabic certificates.'}
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4" data-testid="certificate-manager-panel">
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

      {/* Admin Seal & Signature Attestation Settings */}
      <Card
        title={isArabic ? 'ختم الشركة والتوقيع المعتمد (للشهادات الرسمية)' : 'Company Seal & Authorized Signature (Attestation Branding)'}
      >
        <div className="space-y-4 text-xs pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[var(--color-text-secondary)]">
              {isArabic
                ? 'يتم حفظ الختم والتوقيع مشفرين وإدراجهما تلقائياً في المواضع المخصصة على كل شهادة يتم إنشاؤها. الصيغ المقبولة: PNG / JPEG / WebP (بحد أقصى 2 ميجابايت).'
                : 'Uploaded seal and signature images are stored encrypted and automatically stamped onto their designated positions on every generated certificate. Accepted: PNG, JPEG, WebP (max 2 MB).'}
            </p>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
              branding?.canManageBranding
                ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)]'
                : 'bg-[var(--surface-muted)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
            }`}>
              {branding?.canManageBranding ? (
                <>
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  {isArabic ? 'صلاحية مسؤول مفعلة' : 'Admin upload enabled'}
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  {isArabic ? 'عرض فقط — يتطلب صلاحية مسؤول' : 'Read-only · Admin required to edit'}
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Seal Card */}
            <div className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)]">
                  <Stamp className="w-4 h-4 text-[var(--brand-gold)]" aria-hidden="true" />
                  <span>{isArabic ? 'الختم الرسمي للشركة' : 'Official Company Seal'}</span>
                </div>
                {branding?.seal && (
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] truncate max-w-[140px]">
                    {branding.seal.fileName}
                  </span>
                )}
              </div>

              <div className="h-28 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] flex items-center justify-center p-2">
                {sealPreviewUrl ? (
                  <img
                    src={sealPreviewUrl}
                    alt={isArabic ? 'معاينة ختم الشركة' : 'Company seal preview'}
                    className="max-h-24 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {isArabic ? 'لم يتم رفع ختم الشركة بعد' : 'No company seal uploaded yet'}
                  </span>
                )}
              </div>

              {branding?.canManageBranding && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[11px] font-semibold cursor-pointer transition-colors">
                    {uploadingAsset === 'seal' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{branding.seal ? (isArabic ? 'استبدال الختم' : 'Replace Seal') : (isArabic ? 'رفع الختم' : 'Upload Seal')}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      data-testid="upload-seal-input"
                      disabled={uploadingAsset !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        void handleUploadAsset('seal', f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {branding.seal && (
                    <button
                      type="button"
                      disabled={uploadingAsset !== null}
                      onClick={() => void handleDeleteAsset('seal')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] hover:bg-[var(--status-critical-bg)] text-[11px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isArabic ? 'حذف' : 'Remove'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Signature Card */}
            <div className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)]">
                  <PenTool className="w-4 h-4 text-[var(--brand-gold)]" aria-hidden="true" />
                  <span>{isArabic ? 'التوقيع المعتمد' : 'Authorized Signature'}</span>
                </div>
                {branding?.signature && (
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] truncate max-w-[140px]">
                    {branding.signature.fileName}
                  </span>
                )}
              </div>

              <div className="h-28 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] flex items-center justify-center p-2">
                {signaturePreviewUrl ? (
                  <img
                    src={signaturePreviewUrl}
                    alt={isArabic ? 'معاينة التوقيع المعتمد' : 'Authorized signature preview'}
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {isArabic ? 'لم يتم رفع التوقيع المعتمد بعد' : 'No authorized signature uploaded yet'}
                  </span>
                )}
              </div>

              {branding?.canManageBranding && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="open-signature-modal-btn"
                    disabled={uploadingAsset !== null}
                    onClick={() => setShowSignatureModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-45 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    {uploadingAsset === 'signature' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {branding.signature
                        ? isArabic
                          ? 'تعديل / استبدال التوقيع'
                          : 'Update Signature'
                        : isArabic
                        ? 'رسم أو رفع التوقيع'
                        : 'Add Signature'}
                    </span>
                  </button>
                  {branding.signature && (
                    <button
                      type="button"
                      disabled={uploadingAsset !== null}
                      onClick={() => void handleDeleteAsset('signature')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] hover:bg-[var(--status-critical-bg)] text-[11px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isArabic ? 'حذف' : 'Remove'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Admin Signatory Details Form */}
          {branding?.canManageBranding && (
            <form onSubmit={handleSaveSignatory} className="pt-3 border-t border-[var(--color-border)] space-y-2.5">
              <div className="font-semibold text-[var(--color-text-primary)]">
                {isArabic ? 'بيانات المفوض بالتوقيع (تظهر أسفل التوقيع)' : 'Authorized Signatory Details (printed beneath signature)'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  value={signatoryForm.nameEn}
                  onChange={(e) => setSignatoryForm((prev) => ({ ...prev, nameEn: e.target.value }))}
                  placeholder="Signatory Name (EN)"
                  className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)]"
                />
                <input
                  type="text"
                  dir="rtl"
                  value={signatoryForm.nameAr}
                  onChange={(e) => setSignatoryForm((prev) => ({ ...prev, nameAr: e.target.value }))}
                  placeholder="اسم المفوض (عربي)"
                  className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs font-arabic text-[var(--color-text-primary)]"
                />
                <input
                  type="text"
                  value={signatoryForm.titleEn}
                  onChange={(e) => setSignatoryForm((prev) => ({ ...prev, titleEn: e.target.value }))}
                  placeholder="Title (EN) e.g. Tax Director"
                  className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)]"
                />
                <input
                  type="text"
                  dir="rtl"
                  value={signatoryForm.titleAr}
                  onChange={(e) => setSignatoryForm((prev) => ({ ...prev, titleAr: e.target.value }))}
                  placeholder="المسمى الوظيفي (عربي)"
                  className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs font-arabic text-[var(--color-text-primary)]"
                />
              </div>
              <button
                type="submit"
                disabled={savingSignatory}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[var(--brand-primary)] text-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] text-[11.5px] font-semibold cursor-pointer"
              >
                {savingSignatory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isArabic ? 'حفظ بيانات المفوض' : 'Save Signatory Details'}</span>
              </button>
            </form>
          )}
        </div>
      </Card>

      {/* Certificates Registry */}
      <Card
        title={
          isArabic
            ? `الشهادات الرسمية الصادرة (${visibleCertificates.length})`
            : `Issued Official Certificates (${visibleCertificates.length})`
        }
      >
        {loading ? (
          <div className="p-6 flex items-center justify-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>{isArabic ? 'جارٍ تحميل الشهادات...' : 'Loading certificates...'}</span>
          </div>
        ) : visibleCertificates.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--color-text-muted)]">
            {isArabic ? 'لا توجد شهادات مطابقة للفلتر المحدد.' : 'No certificates found for the selected jurisdiction.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {visibleCertificates.map((cert) => (
              <div
                key={cert.id}
                data-testid={`certificate-card-${cert.certificateNumber}`}
                className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CountryFlagIcon code={cert.countryCode} size="sm" countryName={cert.countryCode} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                          {isArabic ? cert.titleAr : cert.titleEn}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--brand-gold-text)]">
                          {cert.certificateNumber}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)] shrink-0">
                      {cert.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                    <div>
                      <span className="text-[var(--color-text-muted)] block">{isArabic ? 'الكيان' : 'Entity'}</span>
                      <span className="font-semibold text-[var(--color-text-primary)] truncate block">
                        {isArabic ? cert.entityNameAr : cert.entityNameEn}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--color-text-muted)] block">{isArabic ? 'الجهة' : 'Authority'}</span>
                      <span className="font-semibold text-[var(--color-text-primary)] truncate block">
                        {isArabic ? cert.authorityNameAr : cert.authorityNameEn}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--color-text-muted)] block">{isArabic ? 'تاريخ الإصدار' : 'Issued'}</span>
                      <span className="font-mono text-[var(--color-text-primary)]">{cert.issueDate}</span>
                    </div>
                    <div>
                      <span className="text-[var(--color-text-muted)] block">{isArabic ? 'تاريخ الانتهاء' : 'Expires'}</span>
                      <span className="font-mono text-[var(--color-text-primary)]">{cert.expiryDate}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
                  <div className="text-[10.5px] text-[var(--color-text-muted)]">
                    {cert.lastDownloadedLang ? (
                      <span>
                        {isArabic ? 'آخر تنزيل:' : 'Last generated:'}{' '}
                        <strong className="text-[var(--color-text-primary)]">
                          {cert.lastDownloadedLang === 'ar' ? (isArabic ? 'العربية' : 'Arabic') : (isArabic ? 'الإنجليزية' : 'English')}
                        </strong>
                      </span>
                    ) : (
                      <span>{isArabic ? 'اختر اللغة عند التنزيل' : 'Language prompted on download'}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid={`open-cert-download-${cert.certificateNumber}`}
                    onClick={() => setActiveCertForModal(cert)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isArabic ? 'تنزيل الشهادة' : 'Download'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {activeCertForModal && (
        <CertificateLanguageModal
          certificate={activeCertForModal}
          currentLang={currentLang}
          onGenerate={handleGenerateCertificate}
          onClose={() => setActiveCertForModal(null)}
        />
      )}

      {showSignatureModal && (
        <SignatureModal
          currentLang={currentLang}
          existingSignatureUrl={signaturePreviewUrl}
          isSaving={uploadingAsset === 'signature'}
          onSave={handleSaveSignaturePayload}
          onClose={() => setShowSignatureModal(false)}
        />
      )}
    </div>
  );
};
