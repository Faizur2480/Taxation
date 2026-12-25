/**
 * @gcc-tax/document-intelligence
 * Segment 18: Document Ingestion, OCR Provider Abstraction & Intelligence Types
 */

export type DocumentType =
  | 'COMMERCIAL_INVOICE'
  | 'CONTRACT'
  | 'RECEIPT'
  | 'TAX_RESIDENCE_CERTIFICATE'
  | 'COMMERCIAL_REGISTRATION'
  | 'TAX_CLEARANCE_CERTIFICATE'
  | 'CUSTOMS_DECLARATION'
  | 'TP_LOCAL_FILE';

export type IngestionSource = 'WEB_UPLOAD' | 'MOBILE_CAMERA' | 'EMAIL_INGESTION' | 'ERP_API';

export interface ExtractedTaxData {
  invoiceNumber?: string;
  contractReference?: string;
  supplierName?: string;
  supplierTrn?: string;
  supplierCountry?: string;
  customerName?: string;
  customerTrn?: string;
  customerCountry?: string;
  issueDate?: string;
  dueDate?: string;
  grossAmount?: number;
  taxAmount?: number;
  netAmount?: number;
  currency?: string;
  paymentTerms?: string;
  isicCategory?: string;
  taxClausesExtracted?: string[];
  lineItems: Array<{
    lineNumber: number;
    description: string;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    category: string;
  }>;
  confidenceScore: number; // 0.0 - 1.0
}

export interface DocumentProcessingResult {
  documentId: string;
  tenantId: string;
  entityId: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  source: IngestionSource;
  sha256Hash: string;
  malwareScanPassed: boolean;
  classification: DocumentType;
  ocrProvider: 'AZURE_DOC_INTEL' | 'AWS_TEXTRACT' | 'NATIVE_ENTERPRISE_OCR';
  rawText: string;
  extractedData: ExtractedTaxData;
  linkedTransactionId?: string;
  evidenceId?: string;
  processingTimeMs: number;
  status: 'COMPLETED' | 'VALIDATION_FAILED' | 'REJECTED_MALWARE';
  createdAt: string;
}

export interface IDocumentOCRProvider {
  providerName: 'AZURE_DOC_INTEL' | 'AWS_TEXTRACT' | 'NATIVE_ENTERPRISE_OCR';
  processDocument(fileBuffer: ArrayBuffer | string, fileName: string): Promise<{
    rawText: string;
    extractedData: ExtractedTaxData;
    confidence: number;
  }>;
}
