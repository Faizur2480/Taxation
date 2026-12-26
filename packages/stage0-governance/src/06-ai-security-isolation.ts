/**
 * Deliverable 6: AI Security & Failure-Isolation Specification (Enforcement Module)
 *
 * Implements:
 * - Correction #5: Cell-bound service authentication replacing the static
 *   shared AI_SERVICE_INTERNAL_TOKEN (explicitly rejects legacy static tokens).
 * - OQ-04-02: Outbound DLP/redaction gate blocking unredacted C1-C3 data to
 *   external AI providers without documented security, privacy, DPA & residency approval.
 * - OQ-04-03: Independent AI entitlement & hard-stop 429 AI_QUOTA_EXCEEDED
 *   strictly scoped to AI operations; core tax workflows remain unaffected.
 * - Correction #6: AI-OFF execution guard verifying core UAE workflows succeed
 *   with AI disabled or unreachable (manual entry fallback preserved).
 */

import type { GccJurisdiction } from './01-global-assumptions.ts';
import type { LegalResidencyApprovalRecord } from './02-data-classification-matrix.ts';
import type { AiCapability } from './04-adr-015-ai-ocr-scope.ts';

export interface CellBoundServiceAssertion {
  readonly authScheme: 'CELL_BOUND_JWT' | 'MTLS_SVID' | 'LEGACY_STATIC_TOKEN';
  readonly serviceId: string;
  readonly cellId: string;
  readonly tenantId: string;
  readonly scopes: readonly AiCapability[];
  readonly issuedAtEpoch: number;
  readonly expiresAtEpoch: number;
}

export interface ServiceAuthResult {
  readonly ok: boolean;
  readonly httpStatus: 200 | 401 | 403;
  readonly errorCode?:
    | 'LEGACY_STATIC_TOKEN_REJECTED'
    | 'ASSERTION_EXPIRED'
    | 'ASSERTION_TTL_TOO_LONG'
    | 'SERVICE_CELL_MISMATCH'
    | 'MISSING_CAPABILITY_SCOPE';
}

const MAX_SERVICE_ASSERTION_TTL_SECONDS = 300; // 5-minute short-lived assertion

/**
 * Correction #5: Verify cell-bound service authentication for apps/ai-service.
 * Explicitly rejects legacy static AI_SERVICE_INTERNAL_TOKEN auth.
 */
export function verifyCellBoundAiServiceAuth(params: {
  readonly assertion: CellBoundServiceAssertion;
  readonly expectedCellId: string;
  readonly requiredCapability: AiCapability;
  readonly nowEpoch: number;
}): ServiceAuthResult {
  const { assertion, expectedCellId, requiredCapability, nowEpoch } = params;

  if (assertion.authScheme === 'LEGACY_STATIC_TOKEN') {
    return { ok: false, httpStatus: 401, errorCode: 'LEGACY_STATIC_TOKEN_REJECTED' };
  }
  if (assertion.expiresAtEpoch <= nowEpoch) {
    return { ok: false, httpStatus: 401, errorCode: 'ASSERTION_EXPIRED' };
  }
  if (assertion.expiresAtEpoch - assertion.issuedAtEpoch > MAX_SERVICE_ASSERTION_TTL_SECONDS) {
    return { ok: false, httpStatus: 401, errorCode: 'ASSERTION_TTL_TOO_LONG' };
  }
  if (assertion.cellId !== expectedCellId) {
    return { ok: false, httpStatus: 403, errorCode: 'SERVICE_CELL_MISMATCH' };
  }
  if (!assertion.scopes.includes(requiredCapability)) {
    return { ok: false, httpStatus: 403, errorCode: 'MISSING_CAPABILITY_SCOPE' };
  }

  return { ok: true, httpStatus: 200 };
}

export interface ExternalAiEgressRequest {
  readonly providerId: string;
  readonly jurisdiction: GccJurisdiction;
  readonly containsUnredactedC1ToC3: boolean;
  readonly redactionVerified: boolean;
  readonly dpaApproved: boolean;
  readonly securityPrivacyApproved: boolean;
  readonly residencyApprovals: readonly LegalResidencyApprovalRecord[];
}

/**
 * OQ-04-02: Enforce strict outbound DLP/redaction & approval policy before any
 * external AI provider call can proceed.
 */
export function evaluateExternalAiEgress(req: ExternalAiEgressRequest): {
  readonly allowed: boolean;
  readonly reason: string;
} {
  if (!req.securityPrivacyApproved || !req.dpaApproved) {
    return {
      allowed: false,
      reason: `BLOCKED: External provider '${req.providerId}' lacks security/privacy and DPA approval.`,
    };
  }
  const hasResidencyApproval = req.residencyApprovals.some(
    (a) =>
      a.jurisdiction === req.jurisdiction &&
      a.purpose === 'EXTERNAL_AI' &&
      a.approved &&
      Boolean(a.legalRefId),
  );
  if (!hasResidencyApproval) {
    return {
      allowed: false,
      reason: `BLOCKED: No documented legal residency approval for external AI in ${req.jurisdiction}.`,
    };
  }
  if (req.containsUnredactedC1ToC3 || !req.redactionVerified) {
    return {
      allowed: false,
      reason: 'BLOCKED: Unredacted tenant financial, personal, or regulated evidence cannot leave the cell.',
    };
  }
  return {
    allowed: true,
    reason: 'APPROVED: Redacted payload with verified security, privacy, DPA, and residency approvals.',
  };
}

export interface AiQuotaState {
  readonly capability: AiCapability;
  readonly entitled: boolean;
  readonly usedCount: number;
  readonly limitCount: number;
  readonly aiServiceHealthy: boolean;
  readonly featureEnabled: boolean;
}

export interface AiOperationGateResponse {
  readonly allowed: boolean;
  readonly httpStatus: 200 | 403 | 429 | 503;
  readonly errorCode?: 'AI_FEATURE_DISABLED' | 'AI_NOT_ENTITLED' | 'AI_QUOTA_EXCEEDED' | 'AI_UNAVAILABLE';
  readonly fallback: 'MANUAL_ENTRY' | null;
  readonly blocksCoreWorkflows: false;
}

/**
 * OQ-04-03 + Failure Isolation: Hard stop (429 AI_QUOTA_EXCEEDED) applies ONLY
 * to AI operations. Core tax workflows are never blocked; manual entry remains available.
 */
export function evaluateAiOperationGate(state: AiQuotaState): AiOperationGateResponse {
  if (!state.featureEnabled) {
    return {
      allowed: false,
      httpStatus: 503,
      errorCode: 'AI_FEATURE_DISABLED',
      fallback: 'MANUAL_ENTRY',
      blocksCoreWorkflows: false,
    };
  }
  if (!state.entitled) {
    return {
      allowed: false,
      httpStatus: 403,
      errorCode: 'AI_NOT_ENTITLED',
      fallback: 'MANUAL_ENTRY',
      blocksCoreWorkflows: false,
    };
  }
  if (state.usedCount >= state.limitCount) {
    return {
      allowed: false,
      httpStatus: 429,
      errorCode: 'AI_QUOTA_EXCEEDED',
      fallback: 'MANUAL_ENTRY',
      blocksCoreWorkflows: false,
    };
  }
  if (!state.aiServiceHealthy) {
    return {
      allowed: false,
      httpStatus: 503,
      errorCode: 'AI_UNAVAILABLE',
      fallback: 'MANUAL_ENTRY',
      blocksCoreWorkflows: false,
    };
  }
  return {
    allowed: true,
    httpStatus: 200,
    fallback: null,
    blocksCoreWorkflows: false,
  };
}

/**
 * Execute a core tax workflow (invoicing, VAT/CIT calc, return prep, filing)
 * completely independently of AI quota or availability state (Correction #6).
 */
export function executeCoreTaxWorkflowWithAiIsolated<T>(
  _aiState: AiQuotaState,
  coreWorkflowFn: () => T,
): { readonly ok: true; readonly result: T; readonly aiUsed: false; readonly manualEntryAvailable: true } {
  const result = coreWorkflowFn();
  return {
    ok: true,
    result,
    aiUsed: false,
    manualEntryAvailable: true,
  };
}
