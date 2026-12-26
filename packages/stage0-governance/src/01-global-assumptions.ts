/**
 * Deliverable 1: Global Assumptions & Approved Product Owner Decisions Register
 *
 * Records all approved Stage 0 PO decisions verbatim (OQ-03-02, OQ-03-04,
 * OQ-04-01..03, ADR numbering, technical correction gate assignments, and
 * binding implementation restrictions) as typed, validatable data.
 *
 * Preserves existing repository artifacts; does NOT mark ADR-014 or ADR-015
 * as ACCEPTED merely because they are drafted.
 */

export type GccJurisdiction = 'AE' | 'SA' | 'OM' | 'QA' | 'BH' | 'KW';

export type ApprovalTrack =
  | 'ARCHITECTURAL_DECISION'
  | 'LEGAL_RESIDENCY_APPROVAL'
  | 'EXTERNAL_AI_APPROVAL'
  | 'IMPLEMENTATION_GATE';

export type GateId =
  | 'ADR_ACCEPTANCE'
  | 'STAGE_1_PG16_MIGRATION'
  | 'STAGE_2_RUNTIME_SECURITY'
  | 'STAGE_3_STAGING_PRODUCT'
  | 'STAGE_4_PILOT_READINESS'
  | 'STAGE_5_UAE_COMMERCIAL_RELEASE'
  | 'STAGE_6_SAUDI_CELL'
  | 'STAGE_7_GCC_SHARED_OR_PACKS';

export type CorrectionId =
  | 'CORR-01'
  | 'CORR-02'
  | 'CORR-03'
  | 'CORR-04'
  | 'CORR-05'
  | 'CORR-06'
  | 'CORR-07';

export interface ApprovedDecisionRecord {
  readonly id: string;
  readonly decisionRef: 'DEC-03' | 'DEC-04' | 'DEC-05' | 'GOV-ADR' | 'GOV-GATES';
  readonly title: string;
  readonly status: 'APPROVED_BY_PO';
  readonly approvedOption: string;
  readonly bindingRules: readonly string[];
  readonly legalApprovalRequired: boolean;
  readonly legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL' | 'NOT_REQUIRED';
}

export interface AssumptionRecord {
  readonly id: string;
  readonly statement: string;
  readonly category: 'TENANCY' | 'RESIDENCY' | 'DATABASE' | 'AI_SCOPE' | 'GOVERNANCE';
  readonly reviewable: boolean;
  readonly impactIfChanged: string;
  readonly linkedDecisionIds: readonly string[];
}

export interface TechnicalCorrectionGate {
  readonly id: CorrectionId;
  readonly title: string;
  readonly severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  readonly requiredGates: readonly GateId[];
  readonly deliverableRef: string;
  readonly status: 'DESIGN_IMPLEMENTED_IN_STAGE0' | 'OPEN_FOR_STAGE_GATE';
}

export interface ImplementationRestriction {
  readonly id: string;
  readonly jurisdiction: GccJurisdiction | 'GCC_OTHER';
  readonly allowedActivities: readonly string[];
  readonly prohibitedActivities: readonly string[];
  readonly liftCondition: string;
}

export const ADR_NUMBERING_POLICY = {
  preservedExistingAdr013: {
    id: 'ADR-013',
    artifactPath: 'docs/architecture/DAY5_TAX_RULE_SCHEMA_RECONCILIATION.md',
    referencedBy: 'infrastructure/database/migrations/007_reconcile_tax_rules_separation.sql',
    mustPreserve: true,
  },
  decision03AdrId: 'ADR-014',
  decision03Title: 'GCC Country-Cell Architecture (Option B)',
  decision04AdrId: 'ADR-015',
  decision04Title: 'AI/OCR Commercial Scope and Failure Isolation',
  overwriteHistoryProhibited: true,
} as const;

export const APPROVED_PO_DECISIONS: readonly ApprovedDecisionRecord[] = [
  {
    id: 'OQ-03-02',
    decisionRef: 'DEC-03',
    title: 'Multinational tenant architecture (Option B)',
    status: 'APPROVED_BY_PO',
    approvedOption: 'OPTION_B_GLOBAL_TENANT_ENTITY_CELL_BINDING',
    bindingRules: [
      'Use one global tenant_id across jurisdictions.',
      'Assign cells by (tenant_id, legal_entity_id, jurisdiction_code).',
      'Each legal entity financial and tax data stays in its designated country cell.',
      'No cross-cell database joins and no persistent cross-border copies of foreign ledger data.',
      'Consolidated reporting may use pull-time, ephemeral summary DTOs only after documented legal approval for the relevant jurisdictions.',
      'No cross-border consolidated financial reporting is enabled before legal approval.',
    ],
    legalApprovalRequired: true,
    legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL',
  },
  {
    id: 'OQ-03-04',
    decisionRef: 'DEC-03',
    title: 'Operational telemetry and billing counters',
    status: 'APPROVED_BY_PO',
    approvedOption: 'SPLIT_UNATTRIBUTED_OPS_AND_PSEUDONYMOUS_BILLING_COUNTERS',
    bindingRules: [
      'Unattributed infrastructure telemetry may leave a cell after privacy review and egress scrubbing.',
      'Tenant-keyed billing counters are classified as pseudonymous commercial metadata, limited to tenant_id, sku, count, and period.',
      'DPA disclosure is required for tenant-keyed billing counters.',
      'No business payloads, SQL parameters, personal information, or tax amounts may leave the cell through telemetry.',
    ],
    legalApprovalRequired: true,
    legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL',
  },
  {
    id: 'OQ-04-01',
    decisionRef: 'DEC-04',
    title: 'AI/OCR availability at UAE commercial launch',
    status: 'APPROVED_BY_PO',
    approvedOption: 'HIDDEN_AND_DISABLED_AT_UAE_LAUNCH',
    bindingRules: [
      'AI, OCR, and RAG remain hidden and disabled at UAE commercial launch.',
      'AI/OCR must not block UAE commercial release.',
    ],
    legalApprovalRequired: false,
    legalApprovalStatus: 'NOT_REQUIRED',
  },
  {
    id: 'OQ-04-02',
    decisionRef: 'DEC-04',
    title: 'External AI provider approval posture',
    status: 'APPROVED_BY_PO',
    approvedOption: 'NONE_APPROVED_BY_DEFAULT',
    bindingRules: [
      'No external AI provider is approved by default.',
      'Activation requires explicit security, privacy, DPA, and residency approval.',
    ],
    legalApprovalRequired: true,
    legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL',
  },
  {
    id: 'OQ-04-03',
    decisionRef: 'DEC-04',
    title: 'AI quota exhaustion behavior',
    status: 'APPROVED_BY_PO',
    approvedOption: 'HARD_STOP_AI_ONLY_429',
    bindingRules: [
      'AI quota exhaustion returns 429 AI_QUOTA_EXCEEDED for AI operations only.',
      'Core VAT, CIT, invoicing, return preparation, and filing must never be blocked by AI quota exhaustion.',
      'Manual entry remains available when AI quota is exhausted or AI is disabled.',
    ],
    legalApprovalRequired: false,
    legalApprovalStatus: 'NOT_REQUIRED',
  },
  {
    id: 'ADR-NUM-01',
    decisionRef: 'GOV-ADR',
    title: 'ADR numbering preservation',
    status: 'APPROVED_BY_PO',
    approvedOption: 'ADR_014_AND_ADR_015_PRESERVE_ADR_013',
    bindingRules: [
      'ADR-014 is GCC Country-Cell Architecture (Decision 03).',
      'ADR-015 is AI/OCR Commercial Scope (Decision 04).',
      'Preserve the existing ADR-013 reference tied to the tax-rule reconciliation artifact.',
      'Do not overwrite existing ADR history.',
    ],
    legalApprovalRequired: false,
    legalApprovalStatus: 'NOT_REQUIRED',
  },
  {
    id: 'TECH-GATES-01',
    decisionRef: 'GOV-GATES',
    title: 'Technical correction gate assignments',
    status: 'APPROVED_BY_PO',
    approvedOption: 'CORR_1_5_ADR_CORR_6_S3_S4_CORR_7_S1',
    bindingRules: [
      'Corrections #1-#5 are mandatory design requirements before ADR-014 and ADR-015 can reach ACCEPTED status.',
      'Correction #6 is a mandatory Stage 3 and Stage 4 AI-OFF CI/staging acceptance requirement.',
      'Correction #7 (D5-01) is a mandatory Stage 1 PostgreSQL 16 migration verification gate.',
    ],
    legalApprovalRequired: false,
    legalApprovalStatus: 'NOT_REQUIRED',
  },
  {
    id: 'DEC-05-UAE-SME',
    decisionRef: 'DEC-05',
    title: 'UAE VAT & CIT Tax SME appointment (Stages 0-1)',
    status: 'APPROVED_BY_PO',
    approvedOption: 'ENGAGE_QUALIFIED_UAE_SME_STAGES_0_1',
    bindingRules: [
      'Engage a qualified UAE VAT and Corporate Tax SME during Stages 0-1.',
      'Produce signed statutory rule dossier with official FTA/legal sources, effective dates, calculation rules, golden test vectors, and exceptions/assumptions.',
      'Seeded CERTIFIED_LAUNCH labels must not be treated as statutory certification without independent SME verification.',
    ],
    legalApprovalRequired: true,
    legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL',
  },
  {
    id: 'DEC-05-UAE-PILOT',
    decisionRef: 'DEC-05',
    title: 'UAE pilot customer cohort (1-3 design partners)',
    status: 'APPROVED_BY_PO',
    approvedOption: 'TARGET_1_TO_3_UAE_DESIGN_PARTNERS',
    bindingRules: [
      'Target 1-3 UAE design-partner customers; begin identification before Stage 3 completion.',
      'Require signed pilot agreements, applicable DPA documentation, and non-autonomous-filing disclaimers.',
      'Stage 4 shadow reconciliation starts only after Stage 3 acceptance.',
      'No production or autonomous tax filing without the relevant approvals.',
    ],
    legalApprovalRequired: true,
    legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL',
  },
  {
    id: 'DEC-05-KSA-SME-DISCOVERY',
    decisionRef: 'DEC-05',
    title: 'KSA Tax SME engaged for discovery only (UAE Stages 4-5)',
    status: 'APPROVED_BY_PO',
    approvedOption: 'KSA_DISCOVERY_ONLY_PRE_STAGE_5',
    bindingRules: [
      'Engage qualified KSA ZATCA, VAT, CIT and WHT SME during UAE Stages 4-5.',
      'Permitted: legal/statutory discovery, requirements gathering, architecture review, hosting research, documentation.',
      'Prohibited: Saudi infrastructure provisioning, tax rules, APIs, databases, migrations, or production services until UAE Stage 5 ACCEPTED.',
    ],
    legalApprovalRequired: true,
    legalApprovalStatus: 'PENDING_EXTERNAL_LEGAL',
  },
  {
    id: 'DEC-05-ADR-RETAIN-DRAFT',
    decisionRef: 'DEC-05',
    title: 'Retain ADR-014 and ADR-015 in DRAFT status',
    status: 'APPROVED_BY_PO',
    approvedOption: 'RETAIN_DRAFT_SEPARATE_APPROVAL_STREAMS',
    bindingRules: [
      'ADR-014 and ADR-015 remain DRAFT; passing code tests does not establish architectural, legal, or security acceptance.',
      'Legal, security, and privacy approvals remain tracked as separate approval streams.',
    ],
    legalApprovalRequired: false,
    legalApprovalStatus: 'NOT_REQUIRED',
  },
];

export const TECHNICAL_CORRECTION_GATES: readonly TechnicalCorrectionGate[] = [
  {
    id: 'CORR-01',
    title: 'Control-plane field-level privacy classification',
    severity: 'HIGH',
    requiredGates: ['ADR_ACCEPTANCE'],
    deliverableRef: '02-data-classification-matrix.ts',
    status: 'DESIGN_IMPLEMENTED_IN_STAGE0',
  },
  {
    id: 'CORR-02',
    title: 'Multi-entity routing by (tenant_id, legal_entity_id, jurisdiction_code)',
    severity: 'CRITICAL',
    requiredGates: ['ADR_ACCEPTANCE'],
    deliverableRef: '05-control-plane-routing.ts',
    status: 'DESIGN_IMPLEMENTED_IN_STAGE0',
  },
  {
    id: 'CORR-03',
    title: 'JWT cell binding validated against trusted claims and server config only',
    severity: 'CRITICAL',
    requiredGates: ['ADR_ACCEPTANCE', 'STAGE_2_RUNTIME_SECURITY'],
    deliverableRef: '05-control-plane-routing.ts',
    status: 'DESIGN_IMPLEMENTED_IN_STAGE0',
  },
  {
    id: 'CORR-04',
    title: 'Shared-to-dedicated migration consistency, rollback, and tested recovery',
    severity: 'HIGH',
    requiredGates: ['ADR_ACCEPTANCE', 'STAGE_7_GCC_SHARED_OR_PACKS'],
    deliverableRef: '03-adr-014-country-cell.ts',
    status: 'DESIGN_IMPLEMENTED_IN_STAGE0',
  },
  {
    id: 'CORR-05',
    title: 'Replace static AI internal token with cell-bound service authentication',
    severity: 'HIGH',
    requiredGates: ['ADR_ACCEPTANCE', 'STAGE_2_RUNTIME_SECURITY'],
    deliverableRef: '06-ai-security-isolation.ts',
    status: 'DESIGN_IMPLEMENTED_IN_STAGE0',
  },
  {
    id: 'CORR-06',
    title: 'Core UAE workflows pass CI and staging with AI service unavailable',
    severity: 'HIGH',
    requiredGates: ['STAGE_3_STAGING_PRODUCT', 'STAGE_4_PILOT_READINESS'],
    deliverableRef: '06-ai-security-isolation.ts',
    status: 'OPEN_FOR_STAGE_GATE',
  },
  {
    id: 'CORR-07',
    title: 'Migration defect D5-01 PostgreSQL 16 schema mismatch resolution',
    severity: 'CRITICAL',
    requiredGates: ['STAGE_1_PG16_MIGRATION'],
    deliverableRef: '07-stage0-risk-register.ts',
    status: 'OPEN_FOR_STAGE_GATE',
  },
];

export const IMPLEMENTATION_RESTRICTIONS: readonly ImplementationRestriction[] = [
  {
    id: 'RESTR-AE-01',
    jurisdiction: 'AE',
    allowedActivities: ['Stages 1-5 production implementation', 'UAE cell deployment', 'UAE tax rule pack'],
    prohibitedActivities: ['Enabling AI/OCR at UAE commercial launch without subsequent PO approval'],
    liftCondition: 'Explicit PO approval for post-launch AI add-on',
  },
  {
    id: 'RESTR-SA-01',
    jurisdiction: 'SA',
    allowedActivities: ['Legal discovery', 'Tax discovery', 'Architecture design', 'Hosting discovery'],
    prohibitedActivities: [
      'Provisioning Saudi production cell',
      'Saudi backend/frontend feature implementation',
      'ZATCA production integration work',
    ],
    liftCondition: 'Formal UAE Stage 5 ACCEPTED gate sign-off',
  },
  {
    id: 'RESTR-GCC-01',
    jurisdiction: 'GCC_OTHER',
    allowedActivities: ['Legal residency inquiry', 'Architecture compatibility check'],
    prohibitedActivities: [
      'Assuming or provisioning OM/QA/BH/KW production cells',
      'Deploying shared GCC infrastructure without per-jurisdiction legal approval',
    ],
    liftCondition: 'Saudi Stage 6 ACCEPTED + documented per-jurisdiction legal approval',
  },
];

export const GLOBAL_ASSUMPTIONS: readonly AssumptionRecord[] = [
  {
    id: 'ASM-01',
    statement: 'UAE (AE) is the sole production cell deployed during Stages 1-5.',
    category: 'RESIDENCY',
    reviewable: true,
    impactIfChanged: 'Alters Stage 1-5 IaC scope, budget, and legal review queue.',
    linkedDecisionIds: ['OQ-03-02'],
  },
  {
    id: 'ASM-02',
    statement: 'PostgreSQL 16 is the sole production system of record per cell; SQLite WAL is local/POC only.',
    category: 'DATABASE',
    reviewable: true,
    impactIfChanged: 'Dual-engine production breaks RLS, PITR, and horizontal scaling.',
    linkedDecisionIds: ['TECH-GATES-01'],
  },
  {
    id: 'ASM-03',
    statement: 'One common application codebase deploys to every cell; no country-specific core forks are permitted.',
    category: 'TENANCY',
    reviewable: false,
    impactIfChanged: 'Core forks multiply security and regression maintenance across 6 GCC countries.',
    linkedDecisionIds: ['ADR-NUM-01'],
  },
  {
    id: 'ASM-04',
    statement: 'Architectural approval does not constitute legal residency approval or implementation approval.',
    category: 'GOVERNANCE',
    reviewable: false,
    impactIfChanged: 'Merging tracks risks unauthorized cross-border hosting or unapproved deployments.',
    linkedDecisionIds: ['OQ-03-02', 'OQ-03-04', 'OQ-04-02'],
  },
  {
    id: 'ASM-05',
    statement: 'External AI providers remain disabled by default until security, privacy, DPA, and residency sign-off.',
    category: 'AI_SCOPE',
    reviewable: true,
    impactIfChanged: 'Enabling unvetted external LLMs breaches GCC PDPL and client DPA obligations.',
    linkedDecisionIds: ['OQ-04-01', 'OQ-04-02'],
  },
];

export interface AssumptionsValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

export function validateGlobalAssumptions(): AssumptionsValidationResult {
  const errors: string[] = [];

  const adr013Id: string = ADR_NUMBERING_POLICY.preservedExistingAdr013.id;
  const adr014Id: string = ADR_NUMBERING_POLICY.decision03AdrId;
  const adr015Id: string = ADR_NUMBERING_POLICY.decision04AdrId;
  if (adr014Id !== 'ADR-014') {
    errors.push('Decision 03 must be numbered ADR-014.');
  }
  if (adr015Id !== 'ADR-015') {
    errors.push('Decision 04 must be numbered ADR-015.');
  }
  if (!ADR_NUMBERING_POLICY.preservedExistingAdr013.mustPreserve) {
    errors.push('Existing ADR-013 reference must be preserved.');
  }
  if (adr014Id === adr013Id || adr015Id === adr013Id) {
    errors.push('New ADR IDs collide with preserved ADR-013.');
  }

  const requiredIds = [
    'OQ-03-02',
    'OQ-03-04',
    'OQ-04-01',
    'OQ-04-02',
    'OQ-04-03',
    'ADR-NUM-01',
    'TECH-GATES-01',
    'DEC-05-UAE-SME',
    'DEC-05-UAE-PILOT',
    'DEC-05-KSA-SME-DISCOVERY',
    'DEC-05-ADR-RETAIN-DRAFT',
  ];
  for (const id of requiredIds) {
    if (!APPROVED_PO_DECISIONS.some((d) => d.id === id && d.status === 'APPROVED_BY_PO')) {
      errors.push(`Missing APPROVED_BY_PO record for ${id}.`);
    }
  }

  const saRestriction = IMPLEMENTATION_RESTRICTIONS.find((r) => r.jurisdiction === 'SA');
  if (!saRestriction || !saRestriction.liftCondition.includes('UAE Stage 5 ACCEPTED')) {
    errors.push('Saudi implementation restriction must remain bound to UAE Stage 5 ACCEPTED.');
  }

  const corrIds = new Set(TECHNICAL_CORRECTION_GATES.map((c) => c.id));
  for (const id of ['CORR-01', 'CORR-02', 'CORR-03', 'CORR-04', 'CORR-05', 'CORR-06', 'CORR-07'] as const) {
    if (!corrIds.has(id)) errors.push(`Missing technical correction gate ${id}.`);
  }

  const corr6 = TECHNICAL_CORRECTION_GATES.find((c) => c.id === 'CORR-06');
  if (
    !corr6 ||
    !corr6.requiredGates.includes('STAGE_3_STAGING_PRODUCT') ||
    !corr6.requiredGates.includes('STAGE_4_PILOT_READINESS')
  ) {
    errors.push('CORR-06 must gate both Stage 3 and Stage 4.');
  }

  const corr7 = TECHNICAL_CORRECTION_GATES.find((c) => c.id === 'CORR-07');
  if (!corr7 || !corr7.requiredGates.includes('STAGE_1_PG16_MIGRATION')) {
    errors.push('CORR-07 (D5-01) must gate Stage 1 PG16 migration verification.');
  }

  const decisionIds = new Set(APPROVED_PO_DECISIONS.map((d) => d.id));
  for (const asm of GLOBAL_ASSUMPTIONS) {
    for (const ref of asm.linkedDecisionIds) {
      if (!decisionIds.has(ref)) {
        errors.push(`Assumption ${asm.id} references unknown decision ${ref}.`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
