import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  PenTool,
  Upload,
  Undo2,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import { Language } from '../../i18n/translations';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const INK_COLORS = [
  { id: 'black', value: 'var(--color-text-primary)', labelEn: 'Black Ink', labelAr: 'حبر أسود' },
  { id: 'navy', value: 'var(--color-accent-primary)', labelEn: 'Navy Ink', labelAr: 'حبر كحلي' },
  { id: 'royal', value: 'var(--color-accent-secondary)', labelEn: 'Blue Ink', labelAr: 'حبر أزرق' },
] as const;

const STROKE_WIDTHS = [
  { id: 'thin', value: 2, labelEn: 'Thin', labelAr: 'رفيع' },
  { id: 'medium', value: 3, labelEn: 'Medium', labelAr: 'متوسط' },
  { id: 'thick', value: 4.5, labelEn: 'Bold', labelAr: 'عريض' },
] as const;

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
}

export interface SavedSignaturePayload {
  fileName: string;
  mimeType: string;
  contentBase64: string;
}

interface SignatureModalProps {
  currentLang: Language;
  existingSignatureUrl?: string | null;
  isSaving?: boolean;
  onSave: (payload: SavedSignaturePayload) => Promise<boolean | void>;
  onClose: () => void;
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function drawStrokeOnContext(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.points.length === 1) {
    const p = stroke.points[0];
    ctx.beginPath();
    ctx.arc(p.x, p.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let i = 1; i < stroke.points.length - 1; i++) {
    const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
    const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
    ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
  }
  const last = stroke.points[stroke.points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

/**
 * Exports strokes to a tightly cropped transparent PNG base64 string
 * so drawn signatures render cleanly and proportionally on certificates.
 */
function exportTrimmedSignaturePng(strokes: Stroke[]): SavedSignaturePayload | null {
  if (strokes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of strokes) {
    const pad = s.width + 2;
    for (const p of s.points) {
      if (p.x - pad < minX) minX = p.x - pad;
      if (p.y - pad < minY) minY = p.y - pad;
      if (p.x + pad > maxX) maxX = p.x + pad;
      if (p.y + pad > maxY) maxY = p.y + pad;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const padding = 16;
  const contentWidth = Math.max(40, maxX - minX);
  const contentHeight = Math.max(24, maxY - minY);
  const scale = 2; // crisp 2x resolution for print/PDF

  const offscreen = document.createElement('canvas');
  offscreen.width = Math.ceil((contentWidth + padding * 2) * scale);
  offscreen.height = Math.ceil((contentHeight + padding * 2) * scale);

  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.translate(-minX + padding, -minY + padding);

  for (const s of strokes) {
    drawStrokeOnContext(ctx, s);
  }

  const dataUrl = offscreen.toDataURL('image/png');
  const contentBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

  return {
    fileName: `authorized-signature-${Date.now()}.png`,
    mimeType: 'image/png',
    contentBase64,
  };
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  currentLang,
  existingSignatureUrl,
  isSaving = false,
  onSave,
  onClose,
}) => {
  const isArabic = currentLang === 'ar';
  const [activeTab, setActiveTab] = useState<'draw' | 'upload'>('draw');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].value);
  const [strokeWidth, setStrokeWidth] = useState<number>(STROKE_WIDTHS[1].value);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose, isSaving]);

  // Clean up object URL for uploaded preview
  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
    };
  }, [uploadedPreviewUrl]);

  const redrawCanvas = useCallback(
    (strokeList: Stroke[], activeStroke?: Stroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr);

      for (const s of strokeList) {
        drawStrokeOnContext(ctx, s);
      }
      if (activeStroke) {
        drawStrokeOnContext(ctx, activeStroke);
      }
      ctx.restore();
    },
    []
  );

  // Size canvas accurately to container with DPR scaling when Draw tab is active
  useEffect(() => {
    if (activeTab !== 'draw') return;
    const canvas = canvasRef.current;
    const container = canvasContainerRef.current;
    if (!canvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      redrawCanvas(strokes, currentStrokeRef.current);
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [activeTab, redrawCanvas, strokes]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const point = getCanvasPoint(e);
    if (!point) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setError(null);
    setIsDrawing(true);

    const newStroke: Stroke = {
      points: [point],
      color: inkColor,
      width: strokeWidth,
    };
    currentStrokeRef.current = newStroke;
    redrawCanvas(strokes, newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentStrokeRef.current) return;
    e.preventDefault();
    const point = getCanvasPoint(e);
    if (!point) return;

    currentStrokeRef.current.points.push(point);
    redrawCanvas(strokes, currentStrokeRef.current);
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    if (e && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDrawing(false);
    const finished = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleUndo = () => {
    setError(null);
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClearDraw = () => {
    setError(null);
    currentStrokeRef.current = null;
    setStrokes([]);
  };

  const handleSelectFile = (file: File | undefined | null) => {
    if (!file) return;
    setError(null);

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

    if (uploadedPreviewUrl) {
      URL.revokeObjectURL(uploadedPreviewUrl);
    }
    setUploadedFile(file);
    setUploadedPreviewUrl(URL.createObjectURL(file));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    handleSelectFile(file);
  };

  const handleClearUpload = () => {
    setError(null);
    if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
    setUploadedFile(null);
    setUploadedPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async () => {
    setError(null);

    if (activeTab === 'draw') {
      if (strokes.length === 0) {
        setError(
          isArabic
            ? 'يرجى رسم التوقيع أولاً قبل الحفظ.'
            : 'Please draw your signature before saving.'
        );
        return;
      }
      const payload = exportTrimmedSignaturePng(strokes);
      if (!payload) {
        setError(isArabic ? 'تعذر تصدير التوقيع المرسوم.' : 'Could not export drawn signature.');
        return;
      }
      const ok = await onSave(payload);
      if (ok !== false) onClose();
      return;
    }

    // Upload tab
    if (!uploadedFile) {
      setError(
        isArabic
          ? 'يرجى اختيار صورة التوقيع أولاً قبل الحفظ.'
          : 'Please select a signature image before saving.'
      );
      return;
    }
    try {
      const contentBase64 = await fileToBase64(uploadedFile);
      const ok = await onSave({
        fileName: uploadedFile.name,
        mimeType: uploadedFile.type.toLowerCase(),
        contentBase64,
      });
      if (ok !== false) onClose();
    } catch {
      setError(isArabic ? 'تعذر قراءة ملف الصورة.' : 'Failed to read selected image file.');
    }
  };

  const canSave = activeTab === 'draw' ? strokes.length > 0 : Boolean(uploadedFile);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-modal-title"
      data-testid="signature-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--brand-gold-soft)] border border-[var(--brand-gold)]/30 flex items-center justify-center shrink-0">
              <PenTool className="w-4.5 h-4.5 text-[var(--brand-gold)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3
                id="signature-modal-title"
                className="text-sm sm:text-base font-bold text-[var(--color-text-primary)]"
              >
                {existingSignatureUrl
                  ? isArabic
                    ? 'تحديث التوقيع المعتمد'
                    : 'Update Authorized Signature'
                  : isArabic
                  ? 'إضافة التوقيع المعتمد'
                  : 'Add Authorized Signature'}
              </h3>
              <p className="text-[11.5px] text-[var(--color-text-secondary)]">
                {isArabic
                  ? 'ارسم توقيعك مباشرة أو ارفع صورة توقيع لحفظه وإدراجه تلقائياً في الشهادات.'
                  : 'Draw your signature directly or upload an image to save and stamp on certificates.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label={isArabic ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] disabled:opacity-45 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Adobe-style Mode Tabs */}
        <div
          role="tablist"
          aria-label={isArabic ? 'طريقة إضافة التوقيع' : 'Signature input method'}
          className="px-5 pt-3 flex items-center gap-1 border-b border-[var(--color-border)] bg-[var(--color-surface)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'draw'}
            data-testid="signature-tab-draw"
            onClick={() => {
              setActiveTab('draw');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'draw'
                ? 'border-[var(--brand-primary)] text-[var(--brand-primary)]'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isArabic ? 'رسم التوقيع' : 'Draw'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'upload'}
            data-testid="signature-tab-upload"
            onClick={() => {
              setActiveTab('upload');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'upload'
                ? 'border-[var(--brand-primary)] text-[var(--brand-primary)]'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isArabic ? 'رفع صورة' : 'Image'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-xl bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-xs text-[var(--status-critical-fg)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'draw' ? (
            <div className="space-y-3">
              {/* Drawing Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  {/* Ink Colors */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {isArabic ? 'اللون:' : 'Ink:'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setInkColor(c.value)}
                          title={isArabic ? c.labelAr : c.labelEn}
                          aria-label={isArabic ? c.labelAr : c.labelEn}
                          aria-pressed={inkColor === c.value}
                          className={`w-6 h-6 rounded-full transition-transform cursor-pointer border-2 ${
                            inkColor === c.value
                              ? 'scale-110 border-[var(--brand-gold)] ring-2 ring-[var(--brand-gold)]/25'
                              : 'border-white shadow-sm hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.value }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Stroke Width */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {isArabic ? 'السُمك:' : 'Weight:'}
                    </span>
                    <div className="inline-flex rounded-lg border border-[var(--color-border-strong)] p-0.5 bg-[var(--color-surface-elevated)]">
                      {STROKE_WIDTHS.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setStrokeWidth(w.value)}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors ${
                            strokeWidth === w.value
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                          }`}
                        >
                          {isArabic ? w.labelAr : w.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Undo & Clear */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={strokes.length === 0 || isSaving}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--color-border-strong)] text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isArabic ? 'تراجع' : 'Undo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearDraw}
                    disabled={strokes.length === 0 || isSaving}
                    data-testid="signature-clear-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--color-border-strong)] text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--status-critical-fg)] hover:border-[var(--status-critical-border)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isArabic ? 'مسح' : 'Clear'}</span>
                  </button>
                </div>
              </div>

              {/* Signature Canvas Pad */}
              <div
                ref={canvasContainerRef}
                className="relative h-56 w-full rounded-xl border-2 border-dashed border-[var(--color-border-strong)] bg-white overflow-hidden select-none touch-none"
              >
                {/* Signature guide baseline */}
                <div className="pointer-events-none absolute inset-x-8 bottom-11 border-b border-[var(--color-border-strong)]" />
                <div className="pointer-events-none absolute start-8 bottom-12 text-lg font-light text-[var(--color-text-muted)] select-none">
                  ✕
                </div>
                {strokes.length === 0 && !isDrawing && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="text-xs font-medium text-[var(--color-text-muted)]">
                      {isArabic ? 'وقّع هنا باستخدام الماوس أو اللمس' : 'Draw your signature here'}
                    </span>
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  data-testid="signature-canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishStroke}
                  onPointerCancel={finishStroke}
                  onPointerLeave={finishStroke}
                  className="relative z-10 w-full h-full cursor-crosshair block"
                />
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {isArabic
                  ? 'سيتم قص المساحات الفارغة تلقائياً وحفظ التوقيع بخلفية شفافة بدقة عالية (PNG).'
                  : 'Extra whitespace is trimmed automatically and saved as a crisp transparent PNG.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`relative rounded-xl border-2 border-dashed p-6 transition-colors ${
                  isDragOver
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                    : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]'
                }`}
              >
                {uploadedPreviewUrl && uploadedFile ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-full h-36 rounded-lg bg-white border border-[var(--color-border)] flex items-center justify-center p-3">
                      <img
                        src={uploadedPreviewUrl}
                        alt={isArabic ? 'معاينة التوقيع المختار' : 'Selected signature preview'}
                        className="max-h-28 max-w-full object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between w-full gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--color-text-primary)] truncate max-w-[260px]">
                          {uploadedFile.name}
                        </div>
                        <div className="text-[10.5px] text-[var(--color-text-muted)]">
                          {formatBytes(uploadedFile.size)} · {uploadedFile.type}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] text-[11px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isArabic ? 'تغيير' : 'Change'}</span>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            data-testid="upload-signature-input"
                            onChange={(e) => {
                              handleSelectFile(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleClearUpload}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] hover:bg-[var(--status-critical-bg)] text-[11px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isArabic ? 'إزالة' : 'Remove'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2.5 py-8 text-center cursor-pointer">
                    <div className="w-11 h-11 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                      <Upload className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {isArabic
                          ? 'اسحب وأفلت صورة التوقيع هنا، أو انقر للاختيار'
                          : 'Drag & drop a signature image here, or click to browse'}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {isArabic
                          ? 'الصيغ المدعومة: PNG (يفضّل بخلفية شفافة) أو JPEG أو WebP · بحد أقصى 2 ميجابايت'
                          : 'Accepted: PNG (transparent recommended), JPEG, or WebP · Max 2 MB'}
                      </div>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      data-testid="upload-signature-input"
                      onChange={(e) => {
                        handleSelectFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-3.5 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] disabled:opacity-45 cursor-pointer"
          >
            {isArabic ? 'إلغاء' : 'Cancel'}
          </button>

          <button
            type="button"
            data-testid="signature-save-btn"
            disabled={!canSave || isSaving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>{isArabic ? 'جارٍ الحفظ...' : 'Saving...'}</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isArabic ? 'حفظ التوقيع' : 'Save Signature'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
