/**
 * @gcc-tax/stage0-governance
 * Exports all 7 Stage 0 working deliverable modules in dependency order
 * plus cross-reference and ADR-numbering validation.
 */

export {
  ADR_NUMBERING_POLICY,
  APPROVED_PO_DECISIONS,
  GLOBAL_ASSUMPTIONS,
  IMPLEMENTATION_RESTRICTIONS,
  TECHNICAL_CORRECTION_GATES,
  validateGlobalAssumptions,
} from './01-global-assumptions.ts';
export {
  CONTROL_PLANE_FIELD_CLASSIFICATIONS,
  DATA_CLASSIFICATION_MATRIX,
  canTransferCrossBorder,
  validateBillingCounterPayload,
  validateOpsTelemetryPayload,
} from './02-data-classification-matrix.ts';
export {
  ADR_014_SPEC,
  validateCellDeploymentSpec,
  validateConsolidatedReportingRequest,
  validateMigrationReadiness,
} from './03-adr-014-country-cell.ts';
export {
  ADR_015_SPEC,
  DisabledAiProvider,
  validateAdr015Config,
} from './04-adr-015-ai-ocr-scope.ts';
export { ControlPlaneRoutingRegistry } from './05-control-plane-routing.ts';
export {
  evaluateAiOperationGate,
  evaluateExternalAiEgress,
  executeCoreTaxWorkflowWithAiIsolated,
  verifyCellBoundAiServiceAuth,
} from './06-ai-security-isolation.ts';
export {
  STAGE0_RISK_REGISTER,
  summarizeApprovalTracks,
  validateRiskRegister,
} from './07-stage0-risk-register.ts';
export {
  KSA_TAX_SME_DISCOVERY_SCOPE,
  STAGE_3_TO_5_SME_PILOT_DEPENDENCIES,
  UAE_PILOT_RECRUITMENT_READINESS_PLAN,
  UAE_STATUTORY_RULE_VALIDATION_PLAN,
  UAE_TAX_SME_ENGAGEMENT_PLAN,
  canStartStage4ShadowReconciliation,
  isRuleStatutorilyCertified,
  validateDecision05Deliverables,
  validateKsaActivity,
} from './08-decision05-sme-pilot.ts';

import {
  ADR_NUMBERING_POLICY,
  validateGlobalAssumptions,
} from './01-global-assumptions.ts';
import { ADR_014_SPEC } from './03-adr-014-country-cell.ts';
import { ADR_015_SPEC } from './04-adr-015-ai-ocr-scope.ts';
import { summarizeApprovalTracks, validateRiskRegister } from './07-stage0-risk-register.ts';
import { validateDecision05Deliverables } from './08-decision05-sme-pilot.ts';

export interface Stage0SuiteValidationReport {
  readonly ok: boolean;
  readonly adrStatuses: {
    readonly adr013: 'PRESERVED_EXTERNAL_ARTIFACT';
    readonly adr014: string;
    readonly adr015: string;
  };
  readonly approvalTrackSummary: ReturnType<typeof summarizeApprovalTracks>;
  readonly errors: readonly string[];
}

export function validateStage0Suite(): Stage0SuiteValidationReport {
  const errors: string[] = [];

  const assumptions = validateGlobalAssumptions();
  if (!assumptions.ok) errors.push(...assumptions.errors);

  const risks = validateRiskRegister();
  if (!risks.ok) errors.push(...risks.errors);

  const d05 = validateDecision05Deliverables();
  if (!d05.ok) errors.push(...d05.errors);

  // Enforce governance rule: drafting modules does NOT mark ADRs ACCEPTED.
  if (ADR_014_SPEC.status !== 'DRAFT') {
    errors.push(`ADR-014 must remain DRAFT until formal acceptance (found ${ADR_014_SPEC.status}).`);
  }
  if (ADR_015_SPEC.status !== 'DRAFT') {
    errors.push(`ADR-015 must remain DRAFT until formal acceptance (found ${ADR_015_SPEC.status}).`);
  }
  if (ADR_014_SPEC.isLegalApproval !== false) {
    errors.push('ADR-014 must explicitly declare isLegalApproval = false.');
  }
  if (ADR_015_SPEC.isExternalProviderApproval !== false) {
    errors.push('ADR-015 must explicitly declare isExternalProviderApproval = false.');
  }
  if (!ADR_014_SPEC.preservesAdrs.includes(ADR_NUMBERING_POLICY.preservedExistingAdr013.id)) {
    errors.push('ADR-014 must record preservation of ADR-013.');
  }
  if (!ADR_015_SPEC.preservesAdrs.includes(ADR_NUMBERING_POLICY.preservedExistingAdr013.id)) {
    errors.push('ADR-015 must record preservation of ADR-013.');
  }

  return {
    ok: errors.length === 0,
    adrStatuses: {
      adr013: 'PRESERVED_EXTERNAL_ARTIFACT',
      adr014: ADR_014_SPEC.status,
      adr015: ADR_015_SPEC.status,
    },
    approvalTrackSummary: summarizeApprovalTracks(),
    errors,
  };
}
