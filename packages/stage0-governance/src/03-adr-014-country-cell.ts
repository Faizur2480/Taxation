/**
 * Deliverable 3: ADR-014 (DRAFT) — GCC Country-Cell Architecture (Option B)
 *
 * Implements the normative rules of Decision 03 as executable, checkable
 * policy validators. Preserves existing ADR-013 (tax-rule reconciliation).
 *
 * Status is intentionally DRAFT — drafting design modules does NOT constitute
 * ADR acceptance or legal residency approval.
 */

import {
  ADR_NUMBERING_POLICY,
  type GccJurisdiction,
} from './01-global-assumptions.ts';
import type { LegalResidencyApprovalRecord } from './02-data-classification-matrix.ts';

export type AdrStatus = 'DRAFT' | 'ACCEPTED' | 'SUPERSEDED';

export interface CellDeploymentSpec {
  readonly cellId: string;
  readonly tier: 'DEDICATED' | 'SHARED';
  readonly jurisdictions: readonly GccJurisdiction[];
  readonly isolatedPostgresDb: boolean;
  readonly countryKmsKeys: boolean;
  readonly isolatedObjectStorage: boolean;
  readonly isolatedBackups: boolean;
  readonly isolatedAuditVault: boolean;
  readonly forceRlsEnabled: boolean;
  readonly commonCodebaseOnly: boolean;
  readonly stageGateUnlocked: boolean;
}

/**
 * Correction #4: Shared-to-dedicated migration safety invariants.
 */
export interface SharedToDedicatedMigrationPlan {
  readonly migrationId: string;
  readonly tenantId: string;
  readonly legalEntityId: string;
  readonly jurisdiction: GccJurisdiction;
  readonly sourceCellId: string;
  readonly targetCellId: string;
  readonly snapshotWatermark: string;
  readonly sourceRowCount: number;
  readonly targetRowCount: number;
  readonly sourceAuditChainHash: string;
  readonly targetAuditChainHash: string;
  readonly rollbackWindowHours: number;
  readonly stagingRehearsalPassed: boolean;
  readonly sourceRetentionUntilCutoverVerified: boolean;
  readonly cryptoShreddingPlanRecorded: boolean;
}

export const ADR_014_SPEC = {
  id: 'ADR-014' as const,
  title: ADR_NUMBERING_POLICY.decision03Title,
  decisionRef: 'DEC-03' as const,
  status: 'DRAFT' as AdrStatus,
  option: 'OPTION_B' as const,
  preservesAdrs: ['ADR-013'] as const,
  isLegalApproval: false as const,
  dedicatedRequiredJurisdictions: ['AE', 'SA'] as readonly GccJurisdiction[],
  conditionalSharedJurisdictions: ['OM', 'QA', 'BH', 'KW'] as readonly GccJurisdiction[],
  mandatoryDesignCorrections: ['CORR-01', 'CORR-02', 'CORR-03', 'CORR-04'] as const,
  outstandingLegalApprovals: [
    'AE hosting/backup/DR region legal sign-off',
    'SA hosting/backup/DR region legal sign-off (pre-Stage 6)',
    'OM/QA/BH/KW shared-cell eligibility legal memos (pre-Stage 7)',
    'Cross-border consolidated summary DTO legal approval (OQ-03-02)',
    'Operational telemetry & billing-counter DPA disclosure review (OQ-03-04)',
  ] as const,
} as const;

/**
 * Validate whether a proposed cell topology complies with ADR-014 Option B
 * and the binding Stage 0-5 implementation restrictions.
 */
export function validateCellDeploymentSpec(
  spec: CellDeploymentSpec,
  uaeStage5Accepted: boolean,
  legalApprovals: readonly LegalResidencyApprovalRecord[],
): { readonly ok: boolean; readonly errors: readonly string[] } {
  const errors: string[] = [];

  if (spec.jurisdictions.length === 0) {
    errors.push(`Cell ${spec.cellId} must declare at least one GCC jurisdiction.`);
  }

  // Dedicated cell requirement for AE and SA
  for (const jur of spec.jurisdictions) {
    if (ADR_014_SPEC.dedicatedRequiredJurisdictions.includes(jur)) {
      if (spec.tier !== 'DEDICATED' || spec.jurisdictions.length !== 1) {
        errors.push(`Jurisdiction ${jur} requires a DEDICATED single-jurisdiction cell (Option B).`);
      }
    }
    if (jur === 'SA' && !uaeStage5Accepted) {
      errors.push('Saudi (SA) cell implementation is prohibited until UAE Stage 5 is formally ACCEPTED.');
    }
  }

  // Shared cell legal approval requirement for OM, QA, BH, KW
  if (spec.tier === 'SHARED') {
    for (const jur of spec.jurisdictions) {
      if (!ADR_014_SPEC.conditionalSharedJurisdictions.includes(jur)) {
        errors.push(`Jurisdiction ${jur} is never eligible for shared infrastructure.`);
        continue;
      }
      const approved = legalApprovals.some(
        (a) => a.jurisdiction === jur && a.purpose === 'SHARED_CELL' && a.approved && Boolean(a.legalRefId),
      );
      if (!approved) {
        errors.push(`Shared cell ${spec.cellId} lacks documented legal approval for ${jur}.`);
      }
    }
  }

  // Mandatory cell isolation properties
  if (!spec.isolatedPostgresDb) errors.push(`Cell ${spec.cellId} must have an independent PostgreSQL database.`);
  if (!spec.countryKmsKeys) errors.push(`Cell ${spec.cellId} must use country-specific KMS keys and secrets.`);
  if (!spec.isolatedObjectStorage) errors.push(`Cell ${spec.cellId} must isolate object storage.`);
  if (!spec.isolatedBackups) errors.push(`Cell ${spec.cellId} must isolate backups.`);
  if (!spec.isolatedAuditVault) errors.push(`Cell ${spec.cellId} must isolate audit evidence.`);
  if (!spec.forceRlsEnabled) errors.push(`Cell ${spec.cellId} must enforce PostgreSQL FORCE ROW LEVEL SECURITY.`);
  if (!spec.commonCodebaseOnly) errors.push(`Cell ${spec.cellId} must run the common codebase without core forks.`);

  return { ok: errors.length === 0, errors };
}

/**
 * Correction #4: Validate shared-to-dedicated migration readiness before cutover.
 */
export function validateMigrationReadiness(
  plan: SharedToDedicatedMigrationPlan,
  mode: 'DESIGN_ONLY' | 'LIVE_CUTOVER',
): { readonly ok: boolean; readonly errors: readonly string[] } {
  const errors: string[] = [];

  if (plan.sourceCellId === plan.targetCellId) {
    errors.push('Source and target cell IDs must differ.');
  }
  if (!plan.snapshotWatermark || plan.snapshotWatermark.trim().length === 0) {
    errors.push('Snapshot watermark is required for delta replay and consistency verification.');
  }
  if (plan.rollbackWindowHours < 24) {
    errors.push('Rollback window must be at least 24 hours before source deletion.');
  }
  if (!plan.sourceRetentionUntilCutoverVerified) {
    errors.push('Source-cell data must be retained until post-cutover verification completes.');
  }
  if (!plan.cryptoShreddingPlanRecorded) {
    errors.push('Documented crypto-shredding/deletion plan is required before cutover.');
  }

  if (mode === 'LIVE_CUTOVER') {
    if (plan.sourceRowCount !== plan.targetRowCount) {
      errors.push(`Row count mismatch: source=${plan.sourceRowCount}, target=${plan.targetRowCount}.`);
    }
    if (plan.sourceAuditChainHash !== plan.targetAuditChainHash) {
      errors.push('Audit SHA-256 chain hash mismatch between source and target cells.');
    }
    if (!plan.stagingRehearsalPassed) {
      errors.push('Live cutover blocked: staging recovery rehearsal has not passed.');
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * OQ-03-02: Validate cross-border consolidated summary DTO requests.
 * Pull-time ephemeral only; NO persistent cross-border copies; legal approval required.
 */
export function validateConsolidatedReportingRequest(params: {
  readonly sourceJurisdictions: readonly GccJurisdiction[];
  readonly targetJurisdiction: GccJurisdiction;
  readonly isEphemeralPullOnly: boolean;
  readonly persistsForeignLedgerCopy: boolean;
  readonly usesCrossCellDatabaseJoin: boolean;
  readonly legalApprovals: readonly LegalResidencyApprovalRecord[];
}): { readonly allowed: boolean; readonly errors: readonly string[] } {
  const errors: string[] = [];

  if (params.usesCrossCellDatabaseJoin) {
    errors.push('Cross-cell database joins are strictly prohibited by OQ-03-02.');
  }
  if (params.persistsForeignLedgerCopy) {
    errors.push('Persistent cross-border copies of foreign ledger data are strictly prohibited by OQ-03-02.');
  }
  if (!params.isEphemeralPullOnly) {
    errors.push('Consolidated reporting must be pull-time ephemeral summary DTOs only.');
  }

  for (const src of params.sourceJurisdictions) {
    if (src === params.targetJurisdiction) continue;
    const approved = params.legalApprovals.some(
      (a) =>
        a.jurisdiction === src &&
        a.purpose === 'CONSOLIDATED_AGGREGATION' &&
        a.approved &&
        Boolean(a.legalRefId),
    );
    if (!approved) {
      errors.push(
        `Cross-border consolidated reporting from ${src} to ${params.targetJurisdiction} blocked pending legal approval.`,
      );
    }
  }

  return { allowed: errors.length === 0, errors };
}
