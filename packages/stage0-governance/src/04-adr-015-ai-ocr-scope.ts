/**
 * Deliverable 4: ADR-015 (DRAFT) — AI/OCR Commercial Scope & Decoupling
 *
 * Implements the normative rules of Decision 04 as executable interfaces,
 * a Null/DisabledProvider, and policy validators. Refines ADR-005 (removes
 * direct Gemini coupling) and ADR-010 (prohibits core-to-AI FK coupling).
 *
 * Status is intentionally DRAFT — drafting design modules does NOT constitute
 * ADR acceptance or external AI provider approval.
 */

import type { AdrStatus } from './03-adr-014-country-cell.ts';

export type AiCapability = 'ai.ocr' | 'ai.doc_intel' | 'ai.rag';

export interface AiInvocationContext {
  readonly tenantId: string;
  readonly cellId: string;
  readonly correlationId: string;
  readonly capability: AiCapability;
}

export interface DocumentOcrResult {
  readonly ok: boolean;
  readonly providerId: string;
  readonly extractedFields: Readonly<Record<string, string>>;
  readonly requiresHumanReview: true;
  readonly autonomousFilingAllowed: false;
  readonly fallbackMode?: 'MANUAL_ENTRY';
  readonly reason?: string;
}

export interface LlmAdvisoryResult {
  readonly ok: boolean;
  readonly providerId: string;
  readonly content: string;
  readonly classificationTag:
    | 'FACT'
    | 'RULE'
    | 'CALCULATION'
    | 'ASSUMPTION'
    | 'AI_INTERPRETATION'
    | 'PROFESSIONAL_OPINION';
  readonly citationIds: readonly string[];
  readonly requiresHumanReview: true;
  readonly autonomousFilingAllowed: false;
  readonly fallbackMode?: 'MANUAL_ENTRY';
  readonly reason?: string;
}

/** Provider-independent OCR port (replaces hardcoded vendor SDK coupling). */
export interface IDocumentOcrProvider {
  readonly providerId: string;
  readonly isExternal: boolean;
  extractDocument(
    ctx: AiInvocationContext,
    documentHashSha256: string,
    mimeType: string,
  ): Promise<DocumentOcrResult>;
}

/** Provider-independent LLM completion port. */
export interface ILlmCompletionProvider {
  readonly providerId: string;
  readonly isExternal: boolean;
  generateAdvisory(
    ctx: AiInvocationContext,
    redactedPrompt: string,
    citationCorpusIds: readonly string[],
  ): Promise<LlmAdvisoryResult>;
}

/** Provider-independent Embedding port. */
export interface IEmbeddingProvider {
  readonly providerId: string;
  readonly isExternal: boolean;
  embedText(ctx: AiInvocationContext, redactedText: string): Promise<readonly number[]>;
}

/**
 * Default zero-AI provider used at UAE commercial launch (OQ-04-01) and when
 * AI services are disabled or unavailable.
 */
export class DisabledAiProvider
  implements IDocumentOcrProvider, ILlmCompletionProvider, IEmbeddingProvider
{
  readonly providerId = 'disabled-null-provider';
  readonly isExternal = false;

  async extractDocument(): Promise<DocumentOcrResult> {
    return {
      ok: false,
      providerId: this.providerId,
      extractedFields: {},
      requiresHumanReview: true,
      autonomousFilingAllowed: false,
      fallbackMode: 'MANUAL_ENTRY',
      reason: 'AI_OCR_DISABLED_BY_POLICY',
    };
  }

  async generateAdvisory(): Promise<LlmAdvisoryResult> {
    return {
      ok: false,
      providerId: this.providerId,
      content: '',
      classificationTag: 'AI_INTERPRETATION',
      citationIds: [],
      requiresHumanReview: true,
      autonomousFilingAllowed: false,
      fallbackMode: 'MANUAL_ENTRY',
      reason: 'AI_ADVISORY_DISABLED_BY_POLICY',
    };
  }

  async embedText(): Promise<readonly number[]> {
    return [];
  }
}

export const ADR_015_SPEC = {
  id: 'ADR-015' as const,
  title: 'AI/OCR Commercial Scope and Failure Isolation',
  decisionRef: 'DEC-04' as const,
  status: 'DRAFT' as AdrStatus,
  refinesAdrs: ['ADR-005', 'ADR-010'] as const,
  preservesAdrs: ['ADR-013'] as const,
  isExternalProviderApproval: false as const,
  uaeLaunchAiEnabled: false as const,
  approvedExternalProvidersByDefault: [] as readonly string[],
  autonomousFilingAllowed: false as const,
  mandatoryHumanReview: true as const,
  quotaExhaustionBehavior: '429_AI_QUOTA_EXCEEDED_AI_ONLY' as const,
  mandatoryDesignCorrections: ['CORR-05'] as const,
  stage3And4GateCorrections: ['CORR-06'] as const,
  coreWorkflowsIndependentOfAi: [
    'invoicing',
    'vat_calculation',
    'cit_calculation',
    'return_preparation',
    'fta_filing',
    'e_invoicing',
  ] as const,
} as const;

export interface AiServicePolicyConfig {
  readonly uaeLaunchMode: boolean;
  readonly enableOcr: boolean;
  readonly enableDocIntel: boolean;
  readonly enableRag: boolean;
  readonly coreTaxImportsAiService: boolean;
  readonly autonomousFilingEnabled: boolean;
  readonly humanReviewRequired: boolean;
  readonly externalProvidersEnabledByDefault: readonly string[];
  readonly coreDbHasForeignKeyToAiTables: boolean;
}

/** Validate runtime or design configuration against ADR-015 invariants. */
export function validateAdr015Config(config: AiServicePolicyConfig): {
  readonly ok: boolean;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];

  if (config.uaeLaunchMode && (config.enableOcr || config.enableDocIntel || config.enableRag)) {
    errors.push('OQ-04-01 violation: AI, OCR, and RAG must remain hidden and disabled at UAE commercial launch.');
  }
  if (config.coreTaxImportsAiService) {
    errors.push('Core tax engine must have zero imports/dependencies on apps/ai-service.');
  }
  if (config.autonomousFilingEnabled) {
    errors.push('Autonomous tax filing is strictly prohibited by ADR-015.');
  }
  if (!config.humanReviewRequired) {
    errors.push('Human review is mandatory for all AI-assisted recommendations.');
  }
  if (config.externalProvidersEnabledByDefault.length > 0) {
    errors.push('OQ-04-02 violation: zero external AI providers may be enabled by default.');
  }
  if (config.coreDbHasForeignKeyToAiTables) {
    errors.push('Core tax tables must not hold foreign keys to AI/vector tables.');
  }

  return { ok: errors.length === 0, errors };
}
