import { IDocumentOCRProvider, ExtractedTaxData } from '../types';

export class AzureDocumentIntelligenceAdapter implements IDocumentOCRProvider {
  readonly providerName = 'AZURE_DOC_INTEL' as const;

  async processDocument(fileContent: ArrayBuffer | string, fileName: string): Promise<{
    rawText: string;
    extractedData: ExtractedTaxData;
    confidence: number;
  }> {
    return parseMockOrDeterministicText(fileName, 'Azure Layout & Invoice Model v4.0');
  }
}

export class AWSTextractAdapter implements IDocumentOCRProvider {
  readonly providerName = 'AWS_TEXTRACT' as const;

  async processDocument(fileContent: ArrayBuffer | string, fileName: string): Promise<{
    rawText: string;
    extractedData: ExtractedTaxData;
    confidence: number;
  }> {
    return parseMockOrDeterministicText(fileName, 'AWS Textract Expense & Analysis Engine');
  }
}

export class NativeEnterpriseOCRProvider implements IDocumentOCRProvider {
  readonly providerName = 'NATIVE_ENTERPRISE_OCR' as const;

  async processDocument(fileContent: ArrayBuffer | string, fileName: string): Promise<{
    rawText: string;
    extractedData: ExtractedTaxData;
    confidence: number;
  }> {
    return parseMockOrDeterministicText(fileName, 'GCC Tax Ingestion Parser v2026.1');
  }
}

function parseMockOrDeterministicText(fileName: string, engineNote: string): {
  rawText: string;
  extractedData: ExtractedTaxData;
  confidence: number;
} {
  const isQatar = fileName.toLowerCase().includes('qa') || fileName.toLowerCase().includes('qatar');
  const isSaudi = fileName.toLowerCase().includes('sa') || fileName.toLowerCase().includes('zatca') || fileName.toLowerCase().includes('saudi');
  const isInvoice = fileName.toLowerCase().includes('inv') || fileName.toLowerCase().includes('invoice');

  const currency = isSaudi ? 'SAR' : isQatar ? 'QAR' : 'AED';
  const country = isSaudi ? 'SA' : isQatar ? 'QA' : 'AE';

  const extractedData: ExtractedTaxData = {
    invoiceNumber: isInvoice ? `INV-2026-${Math.floor(1000 + Math.random() * 9000)}` : undefined,
    contractReference: !isInvoice ? `CTR-GCC-${Math.floor(100 + Math.random() * 900)}` : undefined,
    supplierName: 'Gulf Engineering & Offshore Services W.L.L.',
    supplierTrn: isSaudi ? '300192837400003' : '100293847500003',
    supplierCountry: country,
    customerName: 'GCC Demogroup Operations Holding',
    customerTrn: isSaudi ? '300998877600003' : '100998877600003',
    customerCountry: country,
    issueDate: new Date().toISOString().substring(0, 10),
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10),
    grossAmount: 150000,
    taxAmount: isSaudi ? 22500 : 7500,
    netAmount: isSaudi ? 172500 : 157500,
    currency,
    paymentTerms: 'Net 30 Days from invoice receipt',
    taxClausesExtracted: [
      'Clause 14.1: Customer shall deduct statutory withholding taxes in accordance with applicable tax law.',
      'Clause 14.2: Supplier confirms standard VAT is charged in compliance with local tax authority guidelines.',
    ],
    lineItems: [
      {
        lineNumber: 1,
        description: 'Engineering technical consulting & inspection services',
        quantity: 1,
        unitPrice: 150000,
        totalAmount: 150000,
        category: 'TECHNICAL_SERVICES',
      },
    ],
    confidenceScore: 0.98,
  };

  const rawText = `=== OCR PARSED DOCUMENT: ${fileName} ===\nEngine: ${engineNote}\nSupplier: ${extractedData.supplierName} (TRN: ${extractedData.supplierTrn})\nTotal Gross: ${extractedData.grossAmount} ${currency}\nTax Amount: ${extractedData.taxAmount} ${currency}\nLine: ${extractedData.lineItems[0].description}`;

  return {
    rawText,
    extractedData,
    confidence: 0.98,
  };
}
