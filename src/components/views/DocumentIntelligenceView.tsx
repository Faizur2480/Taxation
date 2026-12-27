import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Upload,
  Camera,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  ExternalLink,
  Layers,
  Sparkles,
  Cpu,
  FileCheck,
  FileBadge,
  FileCode,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { DocumentIngestionPipeline } from '../../../packages/document-intelligence/src/index';
import { DocumentProcessingResult, DocumentType, IngestionSource } from '../../../packages/document-intelligence/src/types';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CertificateManagerPanel } from '../certificates/CertificateManagerPanel';

interface DocumentIntelligenceViewProps {
  selectedCountry?: GCCCountry | 'ALL';
  currentLang: Language;
}

export const DocumentIntelligenceView: React.FC<DocumentIntelligenceViewProps> = ({
  selectedCountry = 'ALL',
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { isAuthenticated, apiFetch, selectedEntity } = useWorkspace();
  const docPipeline = DocumentIngestionPipeline.getInstance();

  const [ocrProvider, setOcrProvider] = useState<'AZURE_DOC_INTEL' | 'AWS_TEXTRACT'>('AZURE_DOC_INTEL');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [selectedFileName, setSelectedFileName] = useState<string>('Qatar_Consulting_Invoice_2026.pdf');
  const [documentResults, setDocumentResults] = useState<DocumentProcessingResult[]>([]);
  const [persistedDocs, setPersistedDocs] = useState<any[]>([]);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'PIPELINE' | 'DOCUMENTS' | 'OCR_CONFIG' | 'CERTIFICATES'>('PIPELINE');

  const fetchPersistedDocs = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const qs = selectedEntity?.id ? `?legalEntityId=${encodeURIComponent(selectedEntity.id)}` : '';
      const res = await apiFetch(`/api/v1/e2e/documents${qs}`);
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setPersistedDocs(Array.isArray(body.data) ? body.data : []);
      } else {
        setPersistedDocs([]);
        setUploadError(body?.error?.message || (isArabic ? 'تعذر تحميل المستندات المحفوظة.' : 'Failed to load vaulted documents.'));
      }
    } catch {
      setPersistedDocs([]);
      setUploadError(isArabic ? 'خطأ في الاتصال أثناء تحميل المستندات.' : 'Network error loading vaulted documents.');
    }
  }, [isAuthenticated, apiFetch, selectedEntity?.id, isArabic]);

  useEffect(() => {
    void fetchPersistedDocs();
  }, [fetchPersistedDocs]);

  const handleRealFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isAuthenticated) return;
    if (!selectedEntity?.id) {
      setUploadError(isArabic ? 'يرجى اختيار كيان قانوني أولاً.' : 'Select a legal entity before uploading.');
      return;
    }
    setIsProcessing(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const contentBase64 = btoa(binary);
      const res = await apiFetch('/api/v1/e2e/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          legalEntityId: selectedEntity.id,
          documentType: 'INVOICE',
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          contentBase64,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setUploadError(body?.error?.message || 'Document upload failed.');
        return;
      }
      setUploadNotice(`Uploaded & encrypted "${file.name}" (v${body.data.version || 1}).`);
      await fetchPersistedDocs();
    } catch {
      setUploadError('Error uploading document.');
    } finally {
      setIsProcessing(false);
      e.target.value = '';
    }
  };

  // Trigger Sample Pipeline Ingestion (restricted preview only)
  const handleIngestSample = async (sampleName: string, source: IngestionSource) => {
    if (isAuthenticated && selectedEntity?.id) {
      setIsProcessing(true);
      setUploadError(null);
      try {
        const sampleContent = `SAMPLE_DOCUMENT:${sampleName}:${new Date().toISOString()}`;
        const res = await apiFetch('/api/v1/e2e/documents/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            legalEntityId: selectedEntity.id,
            documentType: 'INVOICE',
            fileName: sampleName.replace(/\.pdf$/i, '.txt'),
            mimeType: 'text/plain',
            contentBase64: btoa(sampleContent),
          }),
        });
        const body = await res.json().catch(() => null);
        if (res.ok && body?.success) {
          setUploadNotice(`Persisted "${body.data.fileName}" to encrypted vault.`);
          await fetchPersistedDocs();
        } else {
          setUploadError(body?.error?.message || 'Failed to persist document.');
        }
      } catch {
        setUploadError(isArabic ? 'خطأ في الشبكة أثناء حفظ المستند.' : 'Network error while persisting document.');
      } finally {
        setIsProcessing(false);
      }
      return;
    }
    setIsProcessing(true);
    try {
      const result = await docPipeline.ingestDocument({
        tenantId: 'tnt-gcc-holding-01',
        entityId: 'ent-qa-01',
        fileName: sampleName,
        fileContent: 'SAMPLE_BINARY_FILE_BUFFER',
        source,
      });

      setDocumentResults((prev) => [result, ...prev]);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
            {activeTab === 'CERTIFICATES' ? (
              <FileBadge className="w-4 h-4 text-[var(--brand-gold)]" />
            ) : (
              <FileText className="w-4 h-4 text-[var(--color-accent-primary)]" />
            )}
            <span>
              {activeTab === 'CERTIFICATES'
                ? isArabic
                  ? 'إدارة الشهادات الرسمية والتصديق'
                  : 'Official Certificate Manager & Attestation'
                : isArabic
                ? 'معالجة المستندات واستخراج البيانات'
                : 'Document Processing & OCR Verification'}
            </span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {activeTab === 'CERTIFICATES'
              ? isArabic
                ? 'إنشاء وتنزيل الشهادات الرسمية باللغتين العربية والإنجليزية مع ختم الشركة والتوقيع المعتمد'
                : 'Select English or Arabic templates, upload company seal & signature, and generate official certificates'
              : isArabic
              ? 'فحص الفواتير والعقود والشهادات الضريبية واستخراج الحقول المنظمة'
              : 'Upload validation, classification, structured field extraction, and evidence linking'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <div
            role="tablist"
            aria-label={isArabic ? 'أقسام المستندات والشهادات' : 'Documents and Certificates Tabs'}
            className="flex items-center gap-1 p-1 bg-[var(--color-surface-elevated)] rounded-md border border-[var(--color-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab !== 'CERTIFICATES'}
              data-testid="tab-documents-pipeline"
              onClick={() => setActiveTab('PIPELINE')}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab !== 'CERTIFICATES'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isArabic ? 'المستندات و OCR' : 'Documents & OCR'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'CERTIFICATES'}
              data-testid="tab-official-certificates"
              onClick={() => setActiveTab('CERTIFICATES')}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'CERTIFICATES'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <FileBadge className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isArabic ? 'الشهادات الرسمية' : 'Certificates'}</span>
            </button>
          </div>

          {activeTab !== 'CERTIFICATES' && (
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-1.5 p-1 bg-[var(--color-surface-elevated)] rounded-md border border-[var(--color-border)] opacity-75">
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] font-medium ps-1.5">OCR</span>
                <button
                  type="button"
                  onClick={() => setOcrProvider('AZURE_DOC_INTEL')}
                  title="External Azure OCR adapter is not wired to the backend in this build"
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    ocrProvider === 'AZURE_DOC_INTEL'
                      ? 'bg-[var(--color-accent-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  Azure Doc Intel
                </button>
                <button
                  type="button"
                  onClick={() => setOcrProvider('AWS_TEXTRACT')}
                  title="External AWS Textract adapter is not wired to the backend in this build"
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    ocrProvider === 'AWS_TEXTRACT'
                      ? 'bg-[var(--color-accent-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  AWS Textract
                </button>
              </div>
              <span className="text-[10px] text-[var(--color-text-muted)]">
                {isArabic
                  ? 'خيار عرض فقط — المحول الخارجي غير متصل حالياً'
                  : 'Display selector only — external OCR switching unavailable'}
              </span>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'CERTIFICATES' ? (
        <CertificateManagerPanel
          selectedCountry={selectedCountry}
          currentLang={currentLang}
        />
      ) : (
        <>

      {/* 9-Stage Ingestion Flow Diagram Card */}
      <Card title={isArabic ? 'مراحل خط معالجة المستندات (Ingestion Pipeline)' : 'Canonical 9-Stage Document Processing Pipeline'}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 text-center text-xs pt-1">
          {[
            { step: '01', title: 'Upload', desc: 'PDF / DOCX / Img', color: 'text-[var(--color-accent-primary)]' },
            { step: '02', title: 'Malware Scan', desc: 'SHA-256 heuristic scan', color: 'text-[var(--status-success-fg)]' },
            { step: '03', title: 'Obj Storage', desc: 'Encrypted S3/GCS', color: 'text-[var(--color-text-primary)]' },
            { step: '04', title: 'Classification', desc: 'Invoice / Contract', color: 'text-[var(--color-accent-primary)]' },
            { step: '05', title: 'OCR Engine', desc: `${ocrProvider}`, color: 'text-[var(--status-warning-fg)]' },
            { step: '06', title: 'Extraction', desc: 'Parties / Amounts', color: 'text-[var(--status-success-fg)]' },
            { step: '07', title: 'Validation', desc: 'Tax Math & TIN', color: 'text-[var(--color-accent-primary)]' },
            { step: '08', title: 'Tax Analysis', desc: 'WHT & VAT Rules', color: 'text-[var(--status-warning-fg)]' },
            { step: '09', title: 'Evidence Graph', desc: 'Merkle Linked', color: 'text-[var(--color-accent-primary)]' },
          ].map((item, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-[var(--radius-standard)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-col justify-between"
            >
              <div className="text-[10px] font-mono text-[var(--color-text-muted)] font-semibold">{item.step}</div>
              <div className={`text-xs font-semibold mt-1 ${item.color}`}>{item.title}</div>
              <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">{item.desc}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Ingestion Trigger / Dropzone Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 space-y-4">
          <Card title={isArabic ? 'منصة رفع المستندات والفحص' : 'Interactive Document Ingestion Sandbox'}>
            <div className="space-y-4 text-xs pt-1">
              <div className="p-6 border-2 border-dashed border-[var(--color-border-strong)] rounded-[var(--radius-large)] bg-[var(--color-surface-elevated)]/50 text-center space-y-3">
                <div className="w-11 h-11 rounded-[var(--radius-large)] bg-[var(--color-accent-soft)] text-[var(--color-accent-primary)] flex items-center justify-center mx-auto border border-[var(--color-accent-primary)]/20">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-[var(--color-text-primary)]">Drag & Drop Documents or Choose Sample</div>
                  <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                    Supports PDF, DOCX, PNG, JPG, TIFF, Scanned Images & Camera Capture
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isProcessing}
                    onClick={() => handleIngestSample('Qatar_Technical_Services_INV8801.pdf', 'WEB_UPLOAD')}
                    leftIcon={<FileCheck className="w-3.5 h-3.5" />}
                  >
                    Ingest Qatar Commercial Invoice
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isProcessing}
                    onClick={() => handleIngestSample('Saudi_Management_Agreement_KSA2026.docx', 'EMAIL_INGESTION')}
                    leftIcon={<FileCode className="w-3.5 h-3.5" />}
                  >
                    Ingest Saudi Contract
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isProcessing}
                    onClick={() => handleIngestSample('UAE_Tax_Residency_Certificate_TRC.pdf', 'MOBILE_CAMERA')}
                    leftIcon={<Camera className="w-3.5 h-3.5" />}
                  >
                    Ingest Mobile Camera TRC
                  </Button>
                </div>
                {isAuthenticated && (
                  <div className="pt-2 border-t border-[var(--color-border)] space-y-1.5">
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs font-medium cursor-pointer hover:border-[var(--color-accent-primary)]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'رفع ملف فعلي إلى الخزينة المشفرة' : 'Upload File to Encrypted Vault'}</span>
                      <input type="file" className="hidden" onChange={(e) => void handleRealFileUpload(e)} />
                    </label>
                    {uploadNotice && <div className="text-[11px] text-[var(--status-success-fg)]">{uploadNotice}</div>}
                    {uploadError && <div className="text-[11px] text-[var(--status-critical-fg)]">{uploadError}</div>}
                  </div>
                )}
              </div>

              {isProcessing && (
                <div className="p-3.5 rounded-[var(--radius-standard)] bg-[var(--color-surface-elevated)] border border-[var(--color-accent-primary)]/30 flex items-center gap-3">
                  <RefreshCw className="w-4 h-4 text-[var(--color-accent-primary)] animate-spin" />
                  <span className="font-mono text-xs text-[var(--color-accent-primary)]">
                    Computing SHA-256 hash and running configured sandbox field extraction...
                  </span>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Ingestion Results & Evidence Linking (Col 7-12) */}
        <div className="lg:col-span-6 space-y-4">
          <Card title={isArabic ? 'نتائج الاستخراج والربط بالأدلة' : isAuthenticated ? `Persisted Vault Documents (${persistedDocs.length})` : 'Extracted Metadata & Evidence Graph Registry'}>
            <div className="space-y-3 text-xs max-h-[460px] overflow-y-auto pe-1">
              {isAuthenticated ? (
                persistedDocs.length === 0 ? (
                  <div className="p-8 text-center text-[var(--color-text-muted)]">
                    No persisted documents in the encrypted vault for this entity yet.
                  </div>
                ) : (
                  persistedDocs.map((d) => (
                    <div key={d.id} className="p-3 rounded-[var(--radius-large)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--color-text-primary)] truncate">{d.file_name}</div>
                        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                          v{d.version || 1} · {d.mime_type} · {d.malware_status}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)]">
                        {d.document_type}
                      </span>
                    </div>
                  ))
                )
              ) : documentResults.length === 0 ? (
                <div className="p-8 text-center text-[var(--color-text-muted)]">
                  Click one of the ingestion buttons to process a document through the OCR pipeline.
                </div>
              ) : (
                documentResults.map((doc, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-[var(--radius-large)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-semibold text-[var(--color-text-primary)]">{doc.fileName}</div>
                        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                          Source: {doc.source} · OCR: {doc.ocrProvider}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)]">
                        {doc.classification}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-mono">
                      <div>
                        <span className="text-[var(--color-text-muted)]">Gross Amount:</span>
                        <div className="font-bold text-[var(--color-text-primary)]">
                          {(doc.extractedData.grossAmount ?? 0).toLocaleString()} {doc.extractedData.currency || 'USD'}
                        </div>
                      </div>
                      <div>
                        <span className="text-[var(--color-text-muted)]">Invoice No:</span>
                        <div className="font-bold text-[var(--color-text-primary)]">{doc.extractedData.invoiceNumber || 'N/A'}</div>
                      </div>
                      <div>
                        <span className="text-[var(--color-text-muted)]">Vendor:</span>
                        <div className="text-[var(--color-text-primary)] truncate">{doc.extractedData.supplierName || 'Counterparty'}</div>
                      </div>
                      <div>
                        <span className="text-[var(--color-text-muted)]">Customer:</span>
                        <div className="text-[var(--color-text-primary)] truncate">{doc.extractedData.customerName || 'GCC Client'}</div>
                      </div>
                    </div>

                    <div className="text-[10px] font-mono text-[var(--color-accent-primary)] flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Linked into Evidence Graph: {doc.evidenceId}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
