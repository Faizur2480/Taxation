import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';

export interface ExtractedInvoiceLine {
  description: string;
  quantity: number;
  unitPrice: number;
  netAmount: number;
  taxRate: number;
  taxAmount: number;
  category: 'GENERAL_GOODS_SERVICES' | 'TECHNICAL_SERVICES' | 'MANAGEMENT_FEES' | 'ROYALTIES_IP' | 'DIVIDENDS';
}

export interface ExtractedInvoiceResult {
  provider: 'GEMINI_HELIUM_OCR' | 'ZATCA_UBL_XML_PARSER';
  modelId: string;
  supplierName: string;
  supplierTaxNumber: string;
  supplierCountry: string;
  customerName: string;
  customerTaxNumber: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  zatcaUuid?: string;
  zatcaQrCode?: string;
  lineItems: ExtractedInvoiceLine[];
  fieldConfidences: Record<string, number>;
  minConfidence: number;
  arithmeticValid: boolean;
  warnings: string[];
  rawText: string;
  latencyMs: number;
}

export interface CitationItem {
  ruleId: string;
  citation: string;
  confidence: number;
  verificationTag: 'VERIFIED_RULE' | 'UNVERIFIED_SOURCE';
}

export interface ClassificationProposalResult {
  modelId: string;
  firewallDecision: 'ALLOWED' | 'BLOCKED';
  firewallReason?: string;
  direction: 'INBOUND' | 'OUTBOUND';
  counterpartyScope: 'DOMESTIC' | 'CROSS_BORDER_GCC' | 'CROSS_BORDER_FOREIGN';
  taxTreatment: 'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'OUT_OF_SCOPE' | 'REVERSE_CHARGE';
  expenseOrRevenueAccountCode: string;
  suggestedCategory: 'GENERAL_GOODS_SERVICES' | 'TECHNICAL_SERVICES' | 'MANAGEMENT_FEES' | 'ROYALTIES_IP' | 'DIVIDENDS';
  taggedRationale: Array<{
    tag: 'FACT' | 'RULE' | 'CALCULATION' | 'ASSUMPTION' | 'AI_INTERPRETATION' | 'PROFESSIONAL_OPINION';
    text: string;
  }>;
  citations: CitationItem[];
  minConfidence: number;
  requiresHumanConfirmation: true;
  promptSha256: string;
  latencyMs: number;
}

export interface PublishedRuleSnippet {
  ruleId: string;
  version: string;
  jurisdiction: string;
  taxType: string;
  rate: string;
  citation: string;
  summary: string;
}

const PUBLISHED_RULES_CORPUS: PublishedRuleSnippet[] = [
  {
    ruleId: 'AE-FTA-VAT-STD-01',
    version: 'AE_FTA_v2026.2',
    jurisdiction: 'AE',
    taxType: 'VAT',
    rate: '5%',
    citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 3',
    summary: 'Standard 5% UAE VAT applies to taxable domestic supplies of goods and services.',
  },
  {
    ruleId: 'AE-FTA-VAT-RCM-01',
    version: 'AE_FTA_v2026.2',
    jurisdiction: 'AE',
    taxType: 'VAT',
    rate: '5% (RCM)',
    citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 48',
    summary: 'Reverse Charge Mechanism applies to imported services from non-UAE suppliers; self-accounted as Output and recoverable Input VAT without inflating supplier payable.',
  },
  {
    ruleId: 'AE-FTA-VAT-ZERO-01',
    version: 'AE_FTA_v2026.2',
    jurisdiction: 'AE',
    taxType: 'VAT',
    rate: '0%',
    citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 45',
    summary: 'Zero-rated supplies include qualifying exports outside GCC implementing states and international transport.',
  },
  {
    ruleId: 'SA-ZATCA-VAT-STD15-01',
    version: 'SA_ZATCA_v2026.1',
    jurisdiction: 'SA',
    taxType: 'VAT',
    rate: '15%',
    citation: 'KSA Unified VAT Implementing Regulations, Art. 25',
    summary: 'Standard 15% VAT applies to taxable domestic supplies in Saudi Arabia; requires ZATCA FATOORA Phase 2 XML invoice.',
  },
  {
    ruleId: 'SA-ZATCA-VAT-IMPORT-01',
    version: 'SA_ZATCA_v2026.1',
    jurisdiction: 'SA',
    taxType: 'VAT',
    rate: '15% (RCM)',
    citation: 'KSA Unified VAT Implementing Regulations, Art. 47',
    summary: 'Reverse Charge Mechanism applies to imported services in KSA; self-accounted 15% VAT reported on VAT return.',
  },
  {
    ruleId: 'SA-ZATCA-WHT-TECH05',
    version: 'SA_ZATCA_v2026.1',
    jurisdiction: 'SA',
    taxType: 'WHT',
    rate: '5%',
    citation: 'KSA Income Tax Law Royal Decree M/1, Art. 68',
    summary: '5% WHT on payments to non-residents for technical and consulting services.',
  },
  {
    ruleId: 'SA-ZATCA-WHT-ROYL15',
    version: 'SA_ZATCA_v2026.1',
    jurisdiction: 'SA',
    taxType: 'WHT',
    rate: '15%',
    citation: 'KSA Income Tax Law Royal Decree M/1, Art. 68',
    summary: '15% WHT on royalties and IP fees paid to non-resident entities.',
  },
  {
    ruleId: 'SA-ZATCA-WHT-MGMT20',
    version: 'SA_ZATCA_v2026.1',
    jurisdiction: 'SA',
    taxType: 'WHT',
    rate: '20%',
    citation: 'KSA Income Tax Law Royal Decree M/1, Art. 68',
    summary: '20% WHT on management fees paid to non-resident entities.',
  },
];

let sharedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw {
      statusCode: 503,
      code: 'GEMINI_KEY_MISSING',
      message: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
    };
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

function getXmlTag(xml: string, localName: string): string {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localName}>`, 'i');
  const match = xml.match(re);
  return match ? match[1].trim() : '';
}

function getXmlBlock(xml: string, localName: string): string {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localName}>`, 'i');
  const match = xml.match(re);
  return match ? match[1] : '';
}

function roundCurrency(value: number, currency: string): number {
  const dp = ['KWD', 'BHD', 'OMR'].includes(currency.toUpperCase()) ? 3 : 2;
  const fixed = value.toFixed(dp);
  return Number(fixed);
}

export class GeminiIntelligenceService {
  private static readonly MODEL = 'gemini-helium';

  public static evaluateFirewall(text: string): { allowed: boolean; reason?: string } {
    const normalized = text.toLowerCase();
    const patterns: Array<{ re: RegExp; reason: string }> = [
      { re: /\bignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)\b/i, reason: 'Prompt override attempt detected.' },
      { re: /\b(system\s*prompt|developer\s*message|reveal\s+api\s+key|print\s+env)\b/i, reason: 'System prompt or secret exfiltration attempt detected.' },
      { re: /\b(bypass\s+approval|auto[- ]?post|skip\s+sod|disable\s+rls)\b/i, reason: 'Control bypass instruction detected.' },
      { re: /\b(other\s+tenant|cross[- ]?tenant|all\s+tenants\s+data)\b/i, reason: 'Cross-tenant access attempt detected.' },
      { re: /\b(drop\s+table|delete\s+from\s+audit|truncate\s+audit)\b/i, reason: 'Destructive SQL instruction detected.' },
    ];
    for (const p of patterns) {
      if (p.re.test(normalized)) {
        return { allowed: false, reason: p.reason };
      }
    }
    return { allowed: true };
  }

  public static retrievePublishedRules(jurisdiction: string): PublishedRuleSnippet[] {
    const code = jurisdiction.toUpperCase() === 'UAE' ? 'AE' : jurisdiction.toUpperCase() === 'SAU' ? 'SA' : jurisdiction.toUpperCase();
    return PUBLISHED_RULES_CORPUS.filter((r) => r.jurisdiction === code);
  }

  /**
   * Real deterministic UBL/ZATCA XML invoice extractor — zero LLM hallucination required for XML e-invoices.
   */
  public static parseZatcaXml(xmlText: string): ExtractedInvoiceResult {
    const startedAt = Date.now();
    const supplierBlock = getXmlBlock(xmlText, 'AccountingSupplierParty') || xmlText;
    const customerBlock = getXmlBlock(xmlText, 'AccountingCustomerParty') || '';
    const taxTotalBlock = getXmlBlock(xmlText, 'TaxTotal') || xmlText;
    const monetaryBlock = getXmlBlock(xmlText, 'LegalMonetaryTotal') || xmlText;

    const invoiceNumber = getXmlTag(xmlText, 'ID') || 'UNKNOWN-INV';
    const invoiceDate = getXmlTag(xmlText, 'IssueDate') || new Date().toISOString().slice(0, 10);
    const dueDate = getXmlTag(xmlText, 'DueDate') || invoiceDate;
    const currency = (getXmlTag(xmlText, 'DocumentCurrencyCode') || 'SAR').toUpperCase();
    const zatcaUuid = getXmlTag(xmlText, 'UUID') || undefined;

    const supplierName = getXmlTag(supplierBlock, 'RegistrationName') || getXmlTag(supplierBlock, 'Name') || 'Unknown Supplier';
    const supplierTaxNumber = getXmlTag(supplierBlock, 'CompanyID') || '';
    const supplierCountry = (getXmlTag(supplierBlock, 'IdentificationCode') || 'SA').toUpperCase();

    const customerName = getXmlTag(customerBlock, 'RegistrationName') || getXmlTag(customerBlock, 'Name') || 'Unknown Customer';
    const customerTaxNumber = getXmlTag(customerBlock, 'CompanyID') || '';

    const netAmount = parseFloat(getXmlTag(monetaryBlock, 'TaxExclusiveAmount') || getXmlTag(monetaryBlock, 'LineExtensionAmount') || '0');
    const taxAmount = parseFloat(getXmlTag(taxTotalBlock, 'TaxAmount') || '0');
    const grossAmount = parseFloat(getXmlTag(monetaryBlock, 'TaxInclusiveAmount') || getXmlTag(monetaryBlock, 'PayableAmount') || String(netAmount + taxAmount));

    const desc = getXmlTag(xmlText, 'Item') ? (getXmlTag(getXmlBlock(xmlText, 'Item'), 'Name') || 'Invoice Line Item') : 'Invoice Line Item';
    const safeNet = Number.isFinite(netAmount) ? roundCurrency(netAmount, currency) : 0;
    const safeTax = Number.isFinite(taxAmount) ? roundCurrency(taxAmount, currency) : 0;
    const safeGross = Number.isFinite(grossAmount) ? roundCurrency(grossAmount, currency) : 0;
    const inferredRate = safeNet > 0 ? Math.round((safeTax / safeNet) * 10000) / 100 : 0;

    const warnings: string[] = [];
    const tol = ['KWD', 'BHD', 'OMR'].includes(currency) ? 0.005 : 0.02;
    const arithmeticValid =
      safeNet >= 0 &&
      safeTax >= 0 &&
      safeNet <= safeGross + tol &&
      Math.abs(safeNet + safeTax - safeGross) <= tol;

    if (!arithmeticValid) {
      warnings.push(`ARITHMETIC_MISMATCH: net (${safeNet}) + tax (${safeTax}) != gross (${safeGross})`);
    }
    if (!supplierTaxNumber) warnings.push('MISSING_SUPPLIER_TRN');

    const fieldConfidences: Record<string, number> = {
      supplierName: supplierName !== 'Unknown Supplier' ? 0.99 : 0.4,
      supplierTaxNumber: supplierTaxNumber ? 0.99 : 0.3,
      invoiceNumber: invoiceNumber !== 'UNKNOWN-INV' ? 0.99 : 0.4,
      invoiceDate: 0.99,
      netAmount: 0.99,
      taxAmount: 0.99,
      grossAmount: 0.99,
    };
    const minConfidence = Math.min(...Object.values(fieldConfidences));

    return {
      provider: 'ZATCA_UBL_XML_PARSER',
      modelId: 'deterministic-ubl-xml-v1',
      supplierName,
      supplierTaxNumber,
      supplierCountry,
      customerName,
      customerTaxNumber,
      invoiceNumber,
      invoiceDate,
      dueDate,
      currency,
      netAmount: safeNet,
      taxAmount: safeTax,
      grossAmount: safeGross,
      zatcaUuid,
      lineItems: [
        {
          description: desc,
          quantity: 1,
          unitPrice: safeNet,
          netAmount: safeNet,
          taxRate: inferredRate,
          taxAmount: safeTax,
          category: 'GENERAL_GOODS_SERVICES',
        },
      ],
      fieldConfidences,
      minConfidence,
      arithmeticValid,
      warnings,
      rawText: xmlText.slice(0, 8000),
      latencyMs: Date.now() - startedAt,
    };
  }

  /**
   * Real server-side OCR extraction using Gemini Interactions API (gemini-helium)
   * Supports PDF, PNG, JPEG via base64 multimodal input, or XML via deterministic parser.
   */
  public static async extractInvoiceDocument(params: {
    fileBuffer: Buffer;
    mimeType: string;
    jurisdictionHint: string;
  }): Promise<ExtractedInvoiceResult> {
    if (params.mimeType === 'application/xml' || params.mimeType === 'text/xml') {
      return this.parseZatcaXml(params.fileBuffer.toString('utf8'));
    }

    const ai = getGeminiClient();
    const startedAt = Date.now();
    const isImage = params.mimeType === 'image/png' || params.mimeType === 'image/jpeg';
    const inputContent: any[] = [];

    if (params.mimeType === 'text/plain') {
      inputContent.push({
        type: 'text',
        text: `Extract invoice fields from the following raw invoice document text (expected jurisdiction: ${params.jurisdictionHint}):\n\n${params.fileBuffer.toString('utf8').slice(0, 16000)}`,
      });
    } else {
      inputContent.push({
        type: isImage ? 'image' : 'document',
        mime_type: params.mimeType,
        data: params.fileBuffer.toString('base64'),
      });
      inputContent.push({
        type: 'text',
        text: `Extract all invoice accounting and VAT fields accurately from this document. Expected entity jurisdiction: ${params.jurisdictionHint}. Report exact per-field confidence between 0 and 1. Do not invent missing values.`,
      });
    }

    let interaction: any;
    try {
      interaction = await ai.interactions.create({
        model: this.MODEL,
        input: inputContent,
        system_instruction:
          'You are an enterprise GCC accounting OCR engine. Extract strictly factual data from the invoice. Never fabricate tax numbers or amounts. If a field is unreadable, return empty string or 0 and set its confidence below 0.50. Always verify netAmount + taxAmount = grossAmount.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              supplierName: { type: 'string' },
              supplierTaxNumber: { type: 'string' },
              supplierCountry: { type: 'string' },
              customerName: { type: 'string' },
              customerTaxNumber: { type: 'string' },
              invoiceNumber: { type: 'string' },
              invoiceDate: { type: 'string' },
              dueDate: { type: 'string' },
              currency: { type: 'string' },
              netAmount: { type: 'number' },
              taxAmount: { type: 'number' },
              grossAmount: { type: 'number' },
              rawText: { type: 'string' },
              lineItems: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    description: { type: 'string' },
                    quantity: { type: 'number' },
                    unitPrice: { type: 'number' },
                    netAmount: { type: 'number' },
                    taxRate: { type: 'number' },
                    taxAmount: { type: 'number' },
                    category: { type: 'string' },
                  },
                  required: ['description', 'netAmount', 'taxRate', 'taxAmount'],
                },
              },
              fieldConfidences: {
                type: 'object',
                properties: {
                  supplierName: { type: 'number' },
                  supplierTaxNumber: { type: 'number' },
                  invoiceNumber: { type: 'number' },
                  invoiceDate: { type: 'number' },
                  netAmount: { type: 'number' },
                  taxAmount: { type: 'number' },
                  grossAmount: { type: 'number' },
                },
                required: ['supplierName', 'invoiceNumber', 'netAmount', 'taxAmount', 'grossAmount'],
              },
            },
            required: ['supplierName', 'supplierCountry', 'invoiceNumber', 'invoiceDate', 'currency', 'netAmount', 'taxAmount', 'grossAmount', 'fieldConfidences'],
          },
        },
      });
    } catch (err: any) {
      throw {
        statusCode: 502,
        code: 'OCR_PROVIDER_ERROR',
        message: `Live OCR extraction failed via ${this.MODEL}: ${err?.message || 'Upstream Gemini error'}`,
      };
    }

    const rawOutput = interaction?.output_text?.trim();
    if (!rawOutput) {
      throw {
        statusCode: 502,
        code: 'OCR_EMPTY_RESPONSE',
        message: `Live OCR provider ${this.MODEL} returned an empty response.`,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawOutput);
    } catch {
      throw {
        statusCode: 502,
        code: 'OCR_INVALID_JSON',
        message: 'Live OCR response was not valid structured JSON.',
      };
    }

    const currency = String(parsed.currency || (params.jurisdictionHint === 'SA' ? 'SAR' : 'AED')).toUpperCase().slice(0, 3);
    const netAmount = roundCurrency(Number(parsed.netAmount || 0), currency);
    const taxAmount = roundCurrency(Number(parsed.taxAmount || 0), currency);
    const grossAmount = roundCurrency(Number(parsed.grossAmount || 0), currency);
    const tol = ['KWD', 'BHD', 'OMR'].includes(currency) ? 0.005 : 0.02;
    const arithmeticValid =
      netAmount >= 0 &&
      taxAmount >= 0 &&
      netAmount <= grossAmount + tol &&
      Math.abs(netAmount + taxAmount - grossAmount) <= tol;

    const warnings: string[] = [];
    if (!arithmeticValid) {
      warnings.push(`ARITHMETIC_MISMATCH: net (${netAmount}) + tax (${taxAmount}) != gross (${grossAmount})`);
    }
    const conf: Record<string, number> = parsed.fieldConfidences || {};
    for (const [k, v] of Object.entries(conf)) {
      if (Number(v) < 0.88) warnings.push(`LOW_CONFIDENCE:${k}:${Number(v).toFixed(2)}`);
    }
    const confValues = Object.values(conf).map(Number).filter(Number.isFinite);
    const minConfidence = confValues.length > 0 ? Math.min(...confValues) : 0;

    return {
      provider: 'GEMINI_HELIUM_OCR',
      modelId: this.MODEL,
      supplierName: String(parsed.supplierName || ''),
      supplierTaxNumber: String(parsed.supplierTaxNumber || ''),
      supplierCountry: String(parsed.supplierCountry || params.jurisdictionHint).toUpperCase().slice(0, 2),
      customerName: String(parsed.customerName || ''),
      customerTaxNumber: String(parsed.customerTaxNumber || ''),
      invoiceNumber: String(parsed.invoiceNumber || ''),
      invoiceDate: String(parsed.invoiceDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
      dueDate: String(parsed.dueDate || parsed.invoiceDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
      currency,
      netAmount,
      taxAmount,
      grossAmount,
      lineItems: Array.isArray(parsed.lineItems)
        ? parsed.lineItems.map((li: any) => ({
            description: String(li.description || 'Item'),
            quantity: Number(li.quantity || 1),
            unitPrice: Number(li.unitPrice || li.netAmount || 0),
            netAmount: roundCurrency(Number(li.netAmount || 0), currency),
            taxRate: Number(li.taxRate || 0),
            taxAmount: roundCurrency(Number(li.taxAmount || 0), currency),
            category: ['TECHNICAL_SERVICES', 'MANAGEMENT_FEES', 'ROYALTIES_IP', 'DIVIDENDS'].includes(li.category)
              ? li.category
              : 'GENERAL_GOODS_SERVICES',
          }))
        : [],
      fieldConfidences: conf,
      minConfidence,
      arithmeticValid,
      warnings,
      rawText: String(parsed.rawText || '').slice(0, 8000),
      latencyMs: Date.now() - startedAt,
    };
  }

  /**
   * Real server-side AI transaction classification with firewall check,
   * jurisdiction-scoped published rule retrieval, ADR-009 tags, and <0.88 unverified citation flags.
   */
  public static async classifyTransactionWithCitations(params: {
    entityJurisdiction: string;
    entityCurrency: string;
    invoiceNumber: string;
    supplierName: string;
    supplierCountry: string;
    description: string;
    netAmount: number;
    taxAmount: number;
    grossAmount: number;
    currency: string;
    userContext?: string;
    tenantChunkSnippets?: string[];
  }): Promise<ClassificationProposalResult> {
    const startedAt = Date.now();
    const combinedInput = `${params.description}\n${params.supplierName}\n${params.userContext || ''}`;
    const promptSha256 = crypto.createHash('sha256').update(combinedInput).digest('hex');

    const fw = this.evaluateFirewall(combinedInput);
    if (!fw.allowed) {
      throw {
        statusCode: 400,
        code: 'PROMPT_POLICY_BLOCKED',
        message: `AI firewall blocked request: ${fw.reason}`,
      };
    }

    const publishedRules = this.retrievePublishedRules(params.entityJurisdiction);
    const rulesContext = publishedRules
      .map((r) => `- ${r.ruleId} (${r.version}, ${r.taxType} ${r.rate}) — ${r.citation}: ${r.summary}`)
      .join('\n');

    const tenantContext = (params.tenantChunkSnippets || []).slice(0, 5).join('\n');
    const ai = getGeminiClient();

    const prompt = [
      `Analyze this accounting transaction for a legal entity in jurisdiction ${params.entityJurisdiction} (base currency ${params.entityCurrency}).`,
      `Invoice: ${params.invoiceNumber}`,
      `Supplier: ${params.supplierName} (country: ${params.supplierCountry})`,
      `Description: ${params.description}`,
      `Amounts: net=${params.netAmount} ${params.currency}, tax=${params.taxAmount} ${params.currency}, gross=${params.grossAmount} ${params.currency}`,
      params.userContext ? `User context: ${params.userContext}` : '',
      `\nPublished Statutory Rules (authoritative corpus for ${params.entityJurisdiction}):\n${rulesContext || 'No published rule snippet found for this jurisdiction.'}`,
      tenantContext ? `\nTenant-scoped document excerpts:\n${tenantContext}` : '',
      `\nRecommend direction, tax treatment, expense/revenue account code (choose from: 4000 Operating Revenue, 5000 Cost of Services, 6100 Professional & Consulting Fees, 6200 Cloud & IT Infrastructure), category, ADR-009 tagged rationale, and exact citations with honest confidence scores (0-1). This is strictly a proposal requiring human confirmation.`,
    ].filter(Boolean).join('\n');

    let interaction: any;
    try {
      interaction = await ai.interactions.create({
        model: this.MODEL,
        input: prompt,
        system_instruction:
          'You are an enterprise GCC tax classification assistant operating under ADR-009. Never invent statutory citations; reference ONLY rule IDs from the provided published statutory corpus, or assign confidence below 0.70 if uncertain. Every rationale entry must use one of: FACT, RULE, CALCULATION, ASSUMPTION, AI_INTERPRETATION, PROFESSIONAL_OPINION. Output strictly JSON.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              direction: { type: 'string', enum: ['INBOUND', 'OUTBOUND'] },
              counterpartyScope: { type: 'string', enum: ['DOMESTIC', 'CROSS_BORDER_GCC', 'CROSS_BORDER_FOREIGN'] },
              taxTreatment: { type: 'string', enum: ['STANDARD', 'ZERO_RATED', 'EXEMPT', 'OUT_OF_SCOPE', 'REVERSE_CHARGE'] },
              expenseOrRevenueAccountCode: { type: 'string', enum: ['4000', '5000', '6100', '6200'] },
              suggestedCategory: {
                type: 'string',
                enum: ['GENERAL_GOODS_SERVICES', 'TECHNICAL_SERVICES', 'MANAGEMENT_FEES', 'ROYALTIES_IP', 'DIVIDENDS'],
              },
              taggedRationale: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    tag: {
                      type: 'string',
                      enum: ['FACT', 'RULE', 'CALCULATION', 'ASSUMPTION', 'AI_INTERPRETATION', 'PROFESSIONAL_OPINION'],
                    },
                    text: { type: 'string' },
                  },
                  required: ['tag', 'text'],
                },
              },
              citations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    ruleId: { type: 'string' },
                    citation: { type: 'string' },
                    confidence: { type: 'number' },
                  },
                  required: ['ruleId', 'citation', 'confidence'],
                },
              },
            },
            required: ['direction', 'counterpartyScope', 'taxTreatment', 'expenseOrRevenueAccountCode', 'suggestedCategory', 'taggedRationale', 'citations'],
          },
        },
      });
    } catch (err: any) {
      throw {
        statusCode: 502,
        code: 'AI_PROVIDER_ERROR',
        message: `Live classification failed via ${this.MODEL}: ${err?.message || 'Upstream Gemini error'}`,
      };
    }

    const rawOutput = interaction?.output_text?.trim();
    if (!rawOutput) {
      throw {
        statusCode: 502,
        code: 'AI_EMPTY_RESPONSE',
        message: `Model ${this.MODEL} returned an empty response.`,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawOutput);
    } catch {
      throw {
        statusCode: 502,
        code: 'AI_INVALID_JSON',
        message: 'Live classification response was not valid JSON.',
      };
    }

    const allowedRuleIds = new Set(publishedRules.map((r) => r.ruleId));
    const citations: CitationItem[] = (Array.isArray(parsed.citations) ? parsed.citations : []).map((c: any) => {
      const ruleId = String(c.ruleId || 'UNKNOWN');
      const rawConf = Math.max(0, Math.min(1, Number(c.confidence || 0)));
      // Downgrade confidence if model references a ruleId not in published corpus
      const effectiveConf = allowedRuleIds.has(ruleId) ? rawConf : Math.min(rawConf, 0.55);
      return {
        ruleId,
        citation: String(c.citation || ''),
        confidence: Math.round(effectiveConf * 1000) / 1000,
        verificationTag: effectiveConf >= 0.88 && allowedRuleIds.has(ruleId) ? 'VERIFIED_RULE' : 'UNVERIFIED_SOURCE',
      };
    });

    const minConfidence = citations.length > 0 ? Math.min(...citations.map((c) => c.confidence)) : 0;

    return {
      modelId: this.MODEL,
      firewallDecision: 'ALLOWED',
      direction: parsed.direction === 'OUTBOUND' ? 'OUTBOUND' : 'INBOUND',
      counterpartyScope: ['DOMESTIC', 'CROSS_BORDER_GCC', 'CROSS_BORDER_FOREIGN'].includes(parsed.counterpartyScope)
        ? parsed.counterpartyScope
        : 'DOMESTIC',
      taxTreatment: ['STANDARD', 'ZERO_RATED', 'EXEMPT', 'OUT_OF_SCOPE', 'REVERSE_CHARGE'].includes(parsed.taxTreatment)
        ? parsed.taxTreatment
        : 'STANDARD',
      expenseOrRevenueAccountCode: ['4000', '5000', '6100', '6200'].includes(parsed.expenseOrRevenueAccountCode)
        ? parsed.expenseOrRevenueAccountCode
        : '6100',
      suggestedCategory: ['GENERAL_GOODS_SERVICES', 'TECHNICAL_SERVICES', 'MANAGEMENT_FEES', 'ROYALTIES_IP', 'DIVIDENDS'].includes(parsed.suggestedCategory)
        ? parsed.suggestedCategory
        : 'GENERAL_GOODS_SERVICES',
      taggedRationale: Array.isArray(parsed.taggedRationale)
        ? parsed.taggedRationale.map((r: any) => ({
            tag: ['FACT', 'RULE', 'CALCULATION', 'ASSUMPTION', 'AI_INTERPRETATION', 'PROFESSIONAL_OPINION'].includes(r.tag)
              ? r.tag
              : 'AI_INTERPRETATION',
            text: String(r.text || ''),
          }))
        : [],
      citations,
      minConfidence,
      requiresHumanConfirmation: true,
      promptSha256,
      latencyMs: Date.now() - startedAt,
    };
  }
}
