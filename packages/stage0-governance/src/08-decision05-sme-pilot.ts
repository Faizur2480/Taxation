/**
 * Decision 05 — UAE/KSA Tax SME Appointments & Pilot Timing
 *
 * Implements Deliverables 1–5 as typed, validatable governance modules:
 * 1. UAE Tax SME Engagement Plan
 * 2. UAE Statutory Rule Validation & Sign-off Plan
 * 3. UAE Pilot Customer Recruitment & Readiness Plan
 * 4. KSA Tax SME Discovery Scope & Deliverables (DISCOVERY ONLY — no implementation)
 * 5. Stage 3–5 SME & Pilot Dependency Register
 *
 * Constraints:
 * - Zero invented SME names, appointments, customer commitments, signed
 *   agreements, or legal approvals. Every such item is marked PENDING with
 *   blank owner/targetDate fields for the Product Owner to complete.
 * - Seeded `CERTIFIED_LAUNCH` labels never count as statutory certification.
 * - KSA implementation remains strictly blocked until UAE Stage 5 ACCEPTED.
 */

import type { GateId } from './01-global-assumptions.ts';

export type PendingStatus = 'PENDING';

export interface PendingAssignment {
  readonly status: PendingStatus;
  readonly assigneeName: null;
  readonly owner: string | null;
  readonly targetDate: string | null;
}

export interface SignedAgreementPlaceholder {
  readonly agreementType: 'PILOT_AGREEMENT' | 'DPA' | 'NON_AUTONOMOUS_FILING_DISCLAIMER' | 'SME_SOW';
  readonly status: PendingStatus;
  readonly signedRefId: null;
  readonly owner: string | null;
  readonly targetDate: string | null;
}

// ============================================================================
// 1. UAE Tax SME Engagement Plan
// ============================================================================

export const UAE_TAX_SME_ENGAGEMENT_PLAN = {
  planId: 'D05-DELIV-01',
  jurisdiction: 'AE' as const,
  engagementWindow: 'Stages 0-1',
  requiredExpertise: [
    'UAE VAT (Federal Decree-Law No. 8 of 2017 & Executive Regulations)',
    'UAE Corporate Tax (Federal Decree-Law No. 47 of 2022 & Cabinet/Ministerial Decisions)',
    'FTA filing & audit evidence requirements',
  ] as const,
  appointment: {
    status: 'PENDING' as PendingStatus,
    assigneeName: null,
    owner: null,
    targetDate: null,
  } satisfies PendingAssignment,
  sowAgreement: {
    agreementType: 'SME_SOW' as const,
    status: 'PENDING' as PendingStatus,
    signedRefId: null,
    owner: null,
    targetDate: null,
  } satisfies SignedAgreementPlaceholder,
  requiredDeliverables: [
    'Signed UAE Statutory Rule Dossier',
    'Official FTA/legal source reference index with effective dates',
    'Verified tax calculation rules (VAT & CIT)',
    'Signed golden test vectors (including exemptions, zero-rating, RCM, QFZP edge cases)',
    'Documented exceptions, assumptions, and open statutory ambiguities',
  ] as const,
  conflictOfInterestCheck: {
    status: 'PENDING' as PendingStatus,
    assigneeName: null,
    owner: null,
    targetDate: null,
  } satisfies PendingAssignment,
} as const;

// ============================================================================
// 2. UAE Statutory Rule Validation & Sign-off Plan
// ============================================================================

export interface StatutoryRuleDossier {
  readonly rulePackId: string;
  readonly jurisdiction: 'AE';
  readonly seededStatusLabel: 'CERTIFIED_LAUNCH' | 'PENDING_LEGAL_SME_REVIEW';
  readonly officialFtaSources: readonly string[];
  readonly legislationEffectiveDates: readonly string[];
  readonly calculationRulesVerified: boolean;
  readonly goldenTestVectorsVerified: boolean;
  readonly exceptionsAndAssumptionsDocumented: boolean;
  readonly independentSmeSigned: boolean;
  readonly smeSignatureRef: string | null;
  readonly authorId: string;
  readonly approverId: string | null;
}

export const UAE_STATUTORY_RULE_VALIDATION_PLAN = {
  planId: 'D05-DELIV-02',
  jurisdiction: 'AE' as const,
  seededCertifiedLaunchCountsAsVerification: false as const,
  mandatoryDossierSections: [
    'official_fta_legal_source_references',
    'applicable_legislation_with_effective_dates',
    'tax_calculation_rules',
    'golden_test_vectors',
    'documented_exceptions_and_assumptions',
  ] as const,
  segregationOfDutiesRequired: true as const,
  smeReviewSignOff: {
    status: 'PENDING' as PendingStatus,
    assigneeName: null,
    owner: null,
    targetDate: null,
  } satisfies PendingAssignment,
} as const;

/**
 * Enforce Decision 05 rule: seeded `CERTIFIED_LAUNCH` labels MUST NOT be
 * treated as statutory certification without independent SME verification
 * and segregation of duties.
 */
export function isRuleStatutorilyCertified(dossier: StatutoryRuleDossier): {
  readonly certified: boolean;
  readonly reasons: readonly string[];
} {
  const reasons: string[] = [];

  if (dossier.officialFtaSources.length === 0) {
    reasons.push('Missing official FTA/legal source references.');
  }
  if (dossier.legislationEffectiveDates.length === 0) {
    reasons.push('Missing applicable legislation effective dates.');
  }
  if (!dossier.calculationRulesVerified) {
    reasons.push('Tax calculation rules not verified by independent SME.');
  }
  if (!dossier.goldenTestVectorsVerified) {
    reasons.push('Golden test vectors not verified by independent SME.');
  }
  if (!dossier.exceptionsAndAssumptionsDocumented) {
    reasons.push('Exceptions and assumptions not documented.');
  }
  if (!dossier.independentSmeSigned || !dossier.smeSignatureRef) {
    reasons.push(
      `Seeded label '${dossier.seededStatusLabel}' is NOT statutory certification without independent SME signature.`,
    );
  }
  if (!dossier.approverId || dossier.approverId === dossier.authorId) {
    reasons.push('Segregation of duties violation: independent approver distinct from rule author is required.');
  }

  return { certified: reasons.length === 0, reasons };
}

// ============================================================================
// 3. UAE Pilot Customer Recruitment & Readiness Plan
// ============================================================================

export interface PilotCustomerSlot {
  readonly slotId: string;
  readonly customerName: null;
  readonly commitmentStatus: PendingStatus;
  readonly owner: string | null;
  readonly targetDate: string | null;
  readonly agreements: readonly SignedAgreementPlaceholder[];
}

function makePendingPilotSlot(slotId: string): PilotCustomerSlot {
  return {
    slotId,
    customerName: null,
    commitmentStatus: 'PENDING',
    owner: null,
    targetDate: null,
    agreements: [
      { agreementType: 'PILOT_AGREEMENT', status: 'PENDING', signedRefId: null, owner: null, targetDate: null },
      { agreementType: 'DPA', status: 'PENDING', signedRefId: null, owner: null, targetDate: null },
      {
        agreementType: 'NON_AUTONOMOUS_FILING_DISCLAIMER',
        status: 'PENDING',
        signedRefId: null,
        owner: null,
        targetDate: null,
      },
    ],
  };
}

export const UAE_PILOT_RECRUITMENT_READINESS_PLAN = {
  planId: 'D05-DELIV-03',
  jurisdiction: 'AE' as const,
  targetCohortSizeMin: 1,
  targetCohortSizeMax: 3,
  identificationStartWindow: 'Before Stage 3 completion',
  stage4ShadowReconciliationStartsOnlyAfter: 'STAGE_3_STAGING_PRODUCT' as GateId,
  productionFilingAllowedWithoutApprovals: false as const,
  autonomousFilingAllowed: false as const,
  pilotSlots: [
    makePendingPilotSlot('AE-PILOT-01'),
    makePendingPilotSlot('AE-PILOT-02'),
    makePendingPilotSlot('AE-PILOT-03'),
  ] as readonly PilotCustomerSlot[],
} as const;

export function canStartStage4ShadowReconciliation(params: {
  readonly stage3Accepted: boolean;
  readonly pilotAgreementSigned: boolean;
  readonly dpaSigned: boolean;
  readonly nonAutonomousDisclaimerSigned: boolean;
  readonly requestedAutonomousFiling: boolean;
}): { readonly allowed: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];

  if (!params.stage3Accepted) {
    reasons.push('Stage 4 shadow reconciliation cannot start until Stage 3 is formally ACCEPTED.');
  }
  if (!params.pilotAgreementSigned) {
    reasons.push('Signed pilot agreement is pending.');
  }
  if (!params.dpaSigned) {
    reasons.push('Applicable DPA documentation is pending.');
  }
  if (!params.nonAutonomousDisclaimerSigned) {
    reasons.push('Signed non-autonomous-filing disclaimer is pending.');
  }
  if (params.requestedAutonomousFiling) {
    reasons.push('Autonomous tax filing is prohibited.');
  }

  return { allowed: reasons.length === 0, reasons };
}

// ============================================================================
// 4. KSA Tax SME Discovery Scope & Deliverables (DISCOVERY ONLY)
// ============================================================================

export type KsaActivityType =
  | 'LEGAL_AND_STATUTORY_DISCOVERY'
  | 'REQUIREMENTS_GATHERING'
  | 'ARCHITECTURE_REVIEW'
  | 'HOSTING_RESEARCH'
  | 'DOCUMENTATION'
  | 'INFRASTRUCTURE_PROVISIONING'
  | 'TAX_RULE_IMPLEMENTATION'
  | 'API_IMPLEMENTATION'
  | 'DATABASE_OR_MIGRATION'
  | 'PRODUCTION_SERVICE_DEPLOYMENT';

export const KSA_TAX_SME_DISCOVERY_SCOPE = {
  planId: 'D05-DELIV-04',
  jurisdiction: 'SA' as const,
  mode: 'DISCOVERY_ONLY' as const,
  engagementWindow: 'UAE Stages 4-5',
  requiredExpertise: ['ZATCA (FATOORA / e-invoicing)', 'KSA VAT', 'KSA CIT', 'KSA WHT'] as const,
  appointment: {
    status: 'PENDING' as PendingStatus,
    assigneeName: null,
    owner: null,
    targetDate: null,
  } satisfies PendingAssignment,
  sowAgreement: {
    agreementType: 'SME_SOW' as const,
    status: 'PENDING' as PendingStatus,
    signedRefId: null,
    owner: null,
    targetDate: null,
  } satisfies SignedAgreementPlaceholder,
  permittedActivities: [
    'LEGAL_AND_STATUTORY_DISCOVERY',
    'REQUIREMENTS_GATHERING',
    'ARCHITECTURE_REVIEW',
    'HOSTING_RESEARCH',
    'DOCUMENTATION',
  ] as readonly KsaActivityType[],
  prohibitedActivitiesPreStage5: [
    'INFRASTRUCTURE_PROVISIONING',
    'TAX_RULE_IMPLEMENTATION',
    'API_IMPLEMENTATION',
    'DATABASE_OR_MIGRATION',
    'PRODUCTION_SERVICE_DEPLOYMENT',
  ] as readonly KsaActivityType[],
  implementationBlockedUntil: 'STAGE_5_UAE_COMMERCIAL_RELEASE' as GateId,
  discoveryDeliverables: [
    'KSA statutory obligations inventory (VAT, CIT, WHT, ZATCA e-invoicing)',
    'KSA residency, PDPL, and hosting-region research memo',
    'Requirements gap report vs common codebase rule-pack contract',
    'Architecture review notes for future Stage 6 dedicated SA cell (no code)',
  ] as const,
} as const;

export function validateKsaActivity(
  activity: KsaActivityType,
  uaeStage5Accepted: boolean,
): { readonly allowed: boolean; readonly reason: string } {
  if (KSA_TAX_SME_DISCOVERY_SCOPE.permittedActivities.includes(activity)) {
    return { allowed: true, reason: `Activity '${activity}' is permitted under KSA discovery-only scope.` };
  }
  if (!uaeStage5Accepted) {
    return {
      allowed: false,
      reason: `BLOCKED: '${activity}' is prohibited until UAE Stage 5 is formally ACCEPTED.`,
    };
  }
  return {
    allowed: true,
    reason: `Permitted only after UAE Stage 5 ACCEPTED and Stage 6 entry approval.`,
  };
}

// ============================================================================
// 5. Stage 3–5 SME & Pilot Dependency Register
// ============================================================================

export interface DependencyRegisterEntry {
  readonly id: string;
  readonly item: string;
  readonly blocksGate: GateId;
  readonly dependsOn: readonly string[];
  readonly status: PendingStatus;
  readonly owner: string | null;
  readonly targetDate: string | null;
  readonly note: string;
}

export const STAGE_3_TO_5_SME_PILOT_DEPENDENCIES: readonly DependencyRegisterEntry[] = [
  {
    id: 'DEP-D05-01',
    item: 'UAE VAT & CIT SME appointed with signed SOW and COI check',
    blocksGate: 'STAGE_3_STAGING_PRODUCT',
    dependsOn: ['D05-DELIV-01'],
    status: 'PENDING',
    owner: null,
    targetDate: null,
    note: 'Target window: Stages 0-1. Appointment not yet completed.',
  },
  {
    id: 'DEP-D05-02',
    item: 'Signed UAE Statutory Rule Dossier replacing unverified seeded CERTIFIED_LAUNCH label',
    blocksGate: 'STAGE_3_STAGING_PRODUCT',
    dependsOn: ['DEP-D05-01', 'D05-DELIV-02'],
    status: 'PENDING',
    owner: null,
    targetDate: null,
    note: 'Requires FTA citations, effective dates, rules, golden vectors, exceptions.',
  },
  {
    id: 'DEP-D05-03',
    item: '1-3 UAE design-partner pilot customers identified before Stage 3 completion',
    blocksGate: 'STAGE_4_PILOT_READINESS',
    dependsOn: ['D05-DELIV-03'],
    status: 'PENDING',
    owner: null,
    targetDate: null,
    note: 'Customer commitments pending; no names assumed.',
  },
  {
    id: 'DEP-D05-04',
    item: 'Signed pilot agreement, DPA, and non-autonomous-filing disclaimer per pilot customer',
    blocksGate: 'STAGE_4_PILOT_READINESS',
    dependsOn: ['DEP-D05-03'],
    status: 'PENDING',
    owner: null,
    targetDate: null,
    note: 'Shadow reconciliation also requires Stage 3 ACCEPTED.',
  },
  {
    id: 'DEP-D05-05',
    item: 'KSA ZATCA/VAT/CIT/WHT SME engaged for discovery only (UAE Stages 4-5)',
    blocksGate: 'STAGE_6_SAUDI_CELL',
    dependsOn: ['D05-DELIV-04'],
    status: 'PENDING',
    owner: null,
    targetDate: null,
    note: 'Zero SA infrastructure or code work allowed until UAE Stage 5 ACCEPTED.',
  },
  {
    id: 'DEP-D05-06',
    item: 'Formal UAE Stage 5 ACCEPTED sign-off before any Saudi implementation starts',
    blocksGate: 'STAGE_6_SAUDI_CELL',
    dependsOn: ['DEP-D05-02', 'DEP-D05-04', 'STAGE_5_UAE_COMMERCIAL_RELEASE'],
    status: 'PENDING',
    owner: null,
    targetDate: null,
    note: 'Hard sequencing gate.',
  },
];

export function validateDecision05Deliverables(): {
  readonly ok: boolean;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];

  if (UAE_STATUTORY_RULE_VALIDATION_PLAN.seededCertifiedLaunchCountsAsVerification !== false) {
    errors.push('Seeded CERTIFIED_LAUNCH label must never count as statutory certification.');
  }
  if (UAE_PILOT_RECRUITMENT_READINESS_PLAN.productionFilingAllowedWithoutApprovals !== false) {
    errors.push('Production filing without approvals must remain prohibited.');
  }
  if (UAE_PILOT_RECRUITMENT_READINESS_PLAN.autonomousFilingAllowed !== false) {
    errors.push('Autonomous filing must remain prohibited.');
  }
  if (UAE_PILOT_RECRUITMENT_READINESS_PLAN.pilotSlots.some((s) => s.customerName !== null)) {
    errors.push('Pilot slots must not contain invented customer names.');
  }
  if (UAE_TAX_SME_ENGAGEMENT_PLAN.appointment.assigneeName !== null) {
    errors.push('UAE SME appointment must not contain an invented name.');
  }
  if (KSA_TAX_SME_DISCOVERY_SCOPE.appointment.assigneeName !== null) {
    errors.push('KSA SME appointment must not contain an invented name.');
  }
  if (KSA_TAX_SME_DISCOVERY_SCOPE.mode !== 'DISCOVERY_ONLY') {
    errors.push('KSA SME scope must remain DISCOVERY_ONLY.');
  }
  if (KSA_TAX_SME_DISCOVERY_SCOPE.implementationBlockedUntil !== 'STAGE_5_UAE_COMMERCIAL_RELEASE') {
    errors.push('KSA implementation must remain blocked until UAE Stage 5 ACCEPTED.');
  }

  for (const dep of STAGE_3_TO_5_SME_PILOT_DEPENDENCIES) {
    if (dep.status !== 'PENDING') {
      errors.push(`Dependency ${dep.id} should remain PENDING until PO supplies signed evidence.`);
    }
  }

  return { ok: errors.length === 0, errors };
}
