/**
 * Stage 04 — Implementation & Delivery (Default Scope Option 2 — Track B Non-Dependent Spec).
 *
 * Pure planning/gate contract: imports ZERO domain-contract interfaces (CON-001..CON-006)
 * and dispatches ZERO dependent implementation work while Track A PO approval is pending.
 */

export type Stage04Track = 'TRACK_A_DEPENDENT_LOCKED' | 'TRACK_B_NON_DEPENDENT_PERMITTED';

export interface Stage04WorkPackage {
  packageId: string;
  title: string;
  track: Stage04Track;
  leadAgent: string;
  supportAgents: string[];
  reviewerAgent: string;
  requiresPoSignoffFirst: boolean;
  acceptanceCriterion: string;
}

export const STAGE04_DELIVERY_CHARTER = {
  stage: 'Stage 04 — Implementation & Delivery (Option 2 Default Scope)',
  leadAgents: ['A5', 'A6'],
  supportAgents: ['A3', 'A9', 'A10', 'A12'],
  reviewerAgent: 'A1',
  approver: 'Product Owner',
  dependentWorkPolicy: 'BLOCKED until Track A (B15, B1, B6, B8, B11, B12) is APPROVED',
  nonDependentWorkPolicy: 'PERMITTED under Track B (CI, test infra, gate automation, env prep)',
};

export const STAGE04_WORK_PACKAGES: Stage04WorkPackage[] = [
  {
    packageId: 'S4-TB-01',
    title: 'CI Gate Wiring (Stage 02 Traceability, Stage 03 AR-1..AR-7, 16-Role RBAC)',
    track: 'TRACK_B_NON_DEPENDENT_PERMITTED',
    leadAgent: 'A3',
    supportAgents: ['A5', 'A9'],
    reviewerAgent: 'A1',
    requiresPoSignoffFirst: false,
    acceptanceCriterion: 'CI pipeline and package.json scripts execute verify-stage02-traceability, verify-stage03-architecture, and verify-16-roles-rbac with exit 0.',
  },
  {
    packageId: 'S4-TB-02',
    title: 'Product Owner Approval CLI & Audit Recording (record-po-approval.ts)',
    track: 'TRACK_B_NON_DEPENDENT_PERMITTED',
    leadAgent: 'A3',
    supportAgents: ['A12'],
    reviewerAgent: 'A1',
    requiresPoSignoffFirst: false,
    acceptanceCriterion: 'CLI refuses execution without explicit --po-name, --authority, --decision, --evidence-ref, and --confirm.',
  },
  {
    packageId: 'S4-TA-01',
    title: 'PostgreSQL 16 Staging Provisioning & Migration 001–007 Reconciliation',
    track: 'TRACK_A_DEPENDENT_LOCKED',
    leadAgent: 'A5',
    supportAgents: ['A3', 'A9'],
    reviewerAgent: 'A1',
    requiresPoSignoffFirst: true,
    acceptanceCriterion: 'verify-pg16-rls.sql Checks 0..11 pass on live PG16 instance after PO Stage 03 approval.',
  },
  {
    packageId: 'S4-TA-02',
    title: 'Commercial Billing Webhooks, Metering & Dunning Automation',
    track: 'TRACK_A_DEPENDENT_LOCKED',
    leadAgent: 'A12',
    supportAgents: ['A6'],
    reviewerAgent: 'A1',
    requiresPoSignoffFirst: true,
    acceptanceCriterion: 'Automated dunning/proration webhooks pass integration tests against PO-approved B6 pricing policy.',
  },
  {
    packageId: 'S4-TA-03',
    title: 'External Integrations (OIDC IdP, Gemini API, Bank Feeds, Gov Sandboxes)',
    track: 'TRACK_A_DEPENDENT_LOCKED',
    leadAgent: 'A10',
    supportAgents: ['A5', 'A8'],
    reviewerAgent: 'A1',
    requiresPoSignoffFirst: true,
    acceptanceCriterion: 'Live connectivity evidence captured for each external integration without mock substitutes.',
  },
];
