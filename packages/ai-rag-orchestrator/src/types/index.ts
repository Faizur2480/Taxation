/**
 * @gcc-tax/ai-rag-orchestrator
 * Segments 19 & 20: AI RAG Platform & Tax Copilot Types
 */

export type QuestionIntent =
  | 'TAX_PRECHECK_EXPLANATION'
  | 'STATUTORY_RULE_INQUIRY'
  | 'RISK_SUMMARY'
  | 'INVOICE_REVIEW'
  | 'FOREIGN_VENDOR_GUIDANCE'
  | 'DEADLINE_CHECK'
  | 'TRANSFER_PRICING_GUIDANCE'
  | 'SCENARIO_SIMULATION'
  | 'GENERAL_TAX_ASSISTANCE';

export type ResponseTagType =
  | 'FACT'
  | 'RULE'
  | 'CALCULATION'
  | 'ASSUMPTION'
  | 'AI_INTERPRETATION'
  | 'PROFESSIONAL_REVIEW';

export interface CitationItem {
  id: string;
  sourceType: 'STATUTORY_LAW' | 'EXECUTIVE_REGULATION' | 'OFFICIAL_GAZETTE' | 'TRANSACTION' | 'EVIDENCE_DOC';
  title: string;
  articleCitation: string;
  url?: string;
  confidenceScore: number;
}

export interface TaggedResponseSegment {
  tag: ResponseTagType;
  text: string;
  citationId?: string;
}

export interface SuggestedActionItem {
  actionId: string;
  title: string;
  description: string;
  requiresExplicitAuthorization: boolean;
  actionType: 'CREATE_TASK' | 'INITIATE_PRECHECK' | 'REQUEST_TRC' | 'ESCALATE_TO_MANAGER';
  payload?: Record<string, any>;
}

export interface CopilotQueryRequest {
  query: string;
  tenantId: string;
  userId: string;
  jurisdiction: string;
  conversationId?: string;
  contextTransactionId?: string;
  attachedDocumentId?: string;
}

export interface CopilotQueryResponse {
  queryId: string;
  conversationId: string;
  intent: QuestionIntent;
  jurisdiction: string;
  summaryText: string;
  taggedSegments: TaggedResponseSegment[];
  citations: CitationItem[];
  suggestedQuestions: string[];
  suggestedActions: SuggestedActionItem[];
  deterministicCalculationTrace?: string;
  guardrailsVerified: boolean;
  timestamp: string;
}
