/**
 * Deliverable 7: Stage 0 Risk Register (Structured Data + Validator)
 *
 * Tracks key architectural, legal, security, migration (D5-01), and AI risks
 * with explicit links to ADR-014 / ADR-015 / CORR-01..07 and gate blockers.
 * Explicitly separates Legal Approval status from Architectural Acceptance.
 */

import {
  TECHNICAL_CORRECTION_GATES,
  type ApprovalTrack,
  type CorrectionId,
  type GateId,
} from './01-global-assumptions.ts';

export type RiskSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type RiskStatus = 'OPEN' | 'MITIGATED_BY_DESIGN' | 'BLOCKED_EXTERNAL_APPROVAL' | 'CLOSED';

export interface RiskEntry {
  readonly id: string;
  readonly title: string;
  readonly severity: RiskSeverity;
  readonly status: RiskStatus;
  readonly track: ApprovalTrack;
  readonly blockingGate: GateId;
  readonly ownerRole: string;
  readonly linkedAdrIds: readonly ('ADR-013' | 'ADR-014' | 'ADR-015')[];
  readonly linkedCorrectionIds: readonly CorrectionId[];
  readonly mitigation: string;
}

export const STAGE0_RISK_REGISTER: readonly RiskEntry[] = [
  {
    id: 'RISK-S0-01',
    title: 'Migration defect D5-01: PG16 001->007 schema mismatch & invalid UUID literals in 003_seed_data.sql',
    severity: 'CRITICAL',
    status: 'OPEN',
    track: 'IMPLEMENTATION_GATE',
    blockingGate: 'STAGE_1_PG16_MIGRATION',
    ownerRole: 'DBA / Platform Lead',
    linkedAdrIds: ['ADR-013', 'ADR-014'],
    linkedCorrectionIds: ['CORR-07'],
    mitigation: 'Verify clean 001->007 chain on managed PG16 staging before Stage 1 acceptance; preserve legacy tax_rules separation per ADR-013.',
  },
  {
    id: 'RISK-S0-02',
    title: 'Cross-border consolidated financial aggregation (OQ-03-02 Option B) lacking legal approval',
    severity: 'CRITICAL',
    status: 'BLOCKED_EXTERNAL_APPROVAL',
    track: 'LEGAL_RESIDENCY_APPROVAL',
    blockingGate: 'STAGE_6_SAUDI_CELL',
    ownerRole: 'Legal / Privacy Counsel',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: ['CORR-02'],
    mitigation: 'Enforce pull-time ephemeral summary DTOs only; keep cross-border consolidated reporting hard-disabled until documented legal approval per jurisdiction.',
  },
  {
    id: 'RISK-S0-03',
    title: 'Client-supplied cell_id spoofing or stale JWT routing bypass',
    severity: 'CRITICAL',
    status: 'MITIGATED_BY_DESIGN',
    track: 'ARCHITECTURAL_DECISION',
    blockingGate: 'ADR_ACCEPTANCE',
    ownerRole: 'Security Architect',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: ['CORR-02', 'CORR-03'],
    mitigation: 'verifyRequestAtCell() rejects client override headers, validates trusted kid & cell_id === CELL_ID, and enforces routing_version.',
  },
  {
    id: 'RISK-S0-04',
    title: 'Control-plane metadata exposure if tenant_slug, cell_base_url, auth_metadata, or rule_pack_pins are treated as harmless',
    severity: 'HIGH',
    status: 'MITIGATED_BY_DESIGN',
    track: 'ARCHITECTURAL_DECISION',
    blockingGate: 'ADR_ACCEPTANCE',
    ownerRole: 'Security Architect',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: ['CORR-01'],
    mitigation: 'Field-level sensitivity classification in 02-data-classification-matrix.ts; forbid all non-scrubbed metadata in global telemetry.',
  },
  {
    id: 'RISK-S0-05',
    title: 'Operational telemetry/APM leaking business payloads, SQL params, PII, or tax amounts',
    severity: 'HIGH',
    status: 'BLOCKED_EXTERNAL_APPROVAL',
    track: 'LEGAL_RESIDENCY_APPROVAL',
    blockingGate: 'STAGE_2_RUNTIME_SECURITY',
    ownerRole: 'SRE / Privacy Lead',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: ['CORR-01'],
    mitigation: 'Enforce validateOpsTelemetryPayload() and validateBillingCounterPayload() allowlists; require privacy review and DPA disclosure for billing counters.',
  },
  {
    id: 'RISK-S0-06',
    title: 'Static shared AI_SERVICE_INTERNAL_TOKEN lacks cell binding',
    severity: 'HIGH',
    status: 'MITIGATED_BY_DESIGN',
    track: 'ARCHITECTURAL_DECISION',
    blockingGate: 'STAGE_2_RUNTIME_SECURITY',
    ownerRole: 'Security / AI Platform Lead',
    linkedAdrIds: ['ADR-015'],
    linkedCorrectionIds: ['CORR-05'],
    mitigation: 'verifyCellBoundAiServiceAuth() explicitly rejects LEGACY_STATIC_TOKEN and mandates short-lived cell-bound JWT or mTLS SVID.',
  },
  {
    id: 'RISK-S0-07',
    title: 'Core UAE tax workflows accidentally depending on apps/ai-service at runtime',
    severity: 'HIGH',
    status: 'OPEN',
    track: 'IMPLEMENTATION_GATE',
    blockingGate: 'STAGE_3_STAGING_PRODUCT',
    ownerRole: 'QA / Release Lead',
    linkedAdrIds: ['ADR-015'],
    linkedCorrectionIds: ['CORR-06'],
    mitigation: 'Mandatory Stage 3 and Stage 4 CI/staging E2E test execution with apps/ai-service stopped and ENABLE_AI_* flags false.',
  },
  {
    id: 'RISK-S0-08',
    title: 'Shared-to-dedicated cell migration causing data loss or audit-chain divergence',
    severity: 'HIGH',
    status: 'MITIGATED_BY_DESIGN',
    track: 'ARCHITECTURAL_DECISION',
    blockingGate: 'STAGE_7_GCC_SHARED_OR_PACKS',
    ownerRole: 'Platform / SRE Lead',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: ['CORR-04'],
    mitigation: 'validateMigrationReadiness() requires snapshot watermark, row-count parity, SHA-256 chain parity, >=24h rollback window, and passing staging rehearsal.',
  },
  {
    id: 'RISK-S0-09',
    title: 'Unapproved external AI provider processing unredacted C1-C3 tenant data',
    severity: 'CRITICAL',
    status: 'BLOCKED_EXTERNAL_APPROVAL',
    track: 'EXTERNAL_AI_APPROVAL',
    blockingGate: 'STAGE_5_UAE_COMMERCIAL_RELEASE',
    ownerRole: 'Security / Legal Counsel',
    linkedAdrIds: ['ADR-015'],
    linkedCorrectionIds: ['CORR-05'],
    mitigation: 'AI/OCR hidden and disabled at UAE launch (OQ-04-01); zero external providers approved by default (OQ-04-02); evaluateExternalAiEgress() fails closed.',
  },
  {
    id: 'RISK-S0-10',
    title: 'AE / SA / GCC hosting & shared-cell eligibility lacking documented legal approval',
    severity: 'HIGH',
    status: 'BLOCKED_EXTERNAL_APPROVAL',
    track: 'LEGAL_RESIDENCY_APPROVAL',
    blockingGate: 'STAGE_1_PG16_MIGRATION',
    ownerRole: 'Legal / Privacy Counsel',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: [],
    mitigation: 'Track legal residency sign-off separately from ADR acceptance; block Stage 1 region lock (AE), Stage 6 (SA), and Stage 7 (shared cell) until signed.',
  },
  {
    id: 'RISK-S0-11',
    title: 'Decision 05 gap: UAE VAT/CIT Tax SME not yet appointed (owner & target date pending PO input)',
    severity: 'HIGH',
    status: 'OPEN',
    track: 'IMPLEMENTATION_GATE',
    blockingGate: 'STAGE_3_STAGING_PRODUCT',
    ownerRole: 'Product Owner',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: [],
    mitigation: 'Engage qualified UAE VAT/CIT SME during Stages 0-1; do not treat seeded CERTIFIED_LAUNCH labels as statutory certification.',
  },
  {
    id: 'RISK-S0-12',
    title: 'Decision 05 gap: UAE pilot cohort (1-3 customers), signed pilot agreements, DPAs, and disclaimers pending',
    severity: 'HIGH',
    status: 'BLOCKED_EXTERNAL_APPROVAL',
    track: 'LEGAL_RESIDENCY_APPROVAL',
    blockingGate: 'STAGE_4_PILOT_READINESS',
    ownerRole: 'Product Owner / Legal',
    linkedAdrIds: ['ADR-014', 'ADR-015'],
    linkedCorrectionIds: [],
    mitigation: 'Start recruitment before Stage 3 completion; block Stage 4 shadow reconciliation until Stage 3 ACCEPTED and agreements signed.',
  },
  {
    id: 'RISK-S0-13',
    title: 'Decision 05 gap: KSA ZATCA/VAT/CIT/WHT SME discovery appointment & budget/timeline not yet provided',
    severity: 'MEDIUM',
    status: 'OPEN',
    track: 'IMPLEMENTATION_GATE',
    blockingGate: 'STAGE_6_SAUDI_CELL',
    ownerRole: 'Product Owner',
    linkedAdrIds: ['ADR-014'],
    linkedCorrectionIds: [],
    mitigation: 'Appoint for discovery only during UAE Stages 4-5; keep all SA infrastructure, rules, APIs, DBs, migrations, and production work prohibited until UAE Stage 5 ACCEPTED.',
  },
  {
    id: 'RISK-S0-14',
    title: 'Seeded AE/SA CERTIFIED_LAUNCH label in TAX_RULE_GOVERNANCE.md lacks independent SME verification dossier',
    severity: 'CRITICAL',
    status: 'BLOCKED_EXTERNAL_APPROVAL',
    track: 'LEGAL_RESIDENCY_APPROVAL',
    blockingGate: 'STAGE_3_STAGING_PRODUCT',
    ownerRole: 'Product Owner / UAE Tax SME',
    linkedAdrIds: ['ADR-013', 'ADR-014'],
    linkedCorrectionIds: [],
    mitigation: 'Enforce isRuleStatutorilyCertified() which rejects seeded CERTIFIED_LAUNCH labels lacking FTA citations, effective dates, golden vectors, and independent SME sign-off.',
  },
];

export function validateRiskRegister(): { readonly ok: boolean; readonly errors: readonly string[] } {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const validCorrections = new Set(TECHNICAL_CORRECTION_GATES.map((c) => c.id));
  const coveredCorrections = new Set<CorrectionId>();

  for (const risk of STAGE0_RISK_REGISTER) {
    if (seenIds.has(risk.id)) errors.push(`Duplicate risk ID: ${risk.id}`);
    seenIds.add(risk.id);
    if (!risk.ownerRole.trim()) errors.push(`Risk ${risk.id} missing ownerRole.`);
    if (!risk.mitigation.trim()) errors.push(`Risk ${risk.id} missing mitigation.`);
    for (const c of risk.linkedCorrectionIds) {
      if (!validCorrections.has(c)) {
        errors.push(`Risk ${risk.id} references unknown correction ${c}.`);
      }
      coveredCorrections.add(c);
    }
  }

  for (const corrId of validCorrections) {
    if (!coveredCorrections.has(corrId)) {
      errors.push(`Technical correction ${corrId} is not tracked in STAGE0_RISK_REGISTER.`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export function summarizeApprovalTracks(): {
  readonly architecturalDraftRisksMitigated: number;
  readonly openImplementationRisks: number;
  readonly blockedExternalLegalApprovals: number;
  readonly blockedExternalAiApprovals: number;
} {
  return {
    architecturalDraftRisksMitigated: STAGE0_RISK_REGISTER.filter(
      (r) => r.track === 'ARCHITECTURAL_DECISION' && r.status === 'MITIGATED_BY_DESIGN',
    ).length,
    openImplementationRisks: STAGE0_RISK_REGISTER.filter(
      (r) => r.track === 'IMPLEMENTATION_GATE' && r.status === 'OPEN',
    ).length,
    blockedExternalLegalApprovals: STAGE0_RISK_REGISTER.filter(
      (r) => r.track === 'LEGAL_RESIDENCY_APPROVAL' && r.status === 'BLOCKED_EXTERNAL_APPROVAL',
    ).length,
    blockedExternalAiApprovals: STAGE0_RISK_REGISTER.filter(
      (r) => r.track === 'EXTERNAL_AI_APPROVAL' && r.status === 'BLOCKED_EXTERNAL_APPROVAL',
    ).length,
  };
}
