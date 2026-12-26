/**
 * Deliverable 2: Country Data Classification & Residency Matrix
 *
 * Implements:
 * - C1..C6 data classes across all 7 required surfaces (DB, object storage,
 *   backups, logs, telemetry, AI processing, DR location).
 * - Correction #1: Field-level sensitivity classification for control-plane
 *   metadata (never treating all metadata as harmless).
 * - OQ-03-04: Enforceable telemetry egress & billing-counter validators.
 * - OQ-03-02: Explicit classification of cross-border consolidated summary DTOs
 *   as restricted C1 financial data requiring documented legal approval.
 */

import type { GccJurisdiction } from './01-global-assumptions.ts';

export type DataClassId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6';

export type MetadataSensitivity =
  | 'PUBLIC'
  | 'INTERNAL_TOPOLOGY'
  | 'INTERNAL_PSEUDONYMOUS'
  | 'INTERNAL_COMPLIANCE_SENSITIVE'
  | 'CONFIDENTIAL_SECURITY_SENSITIVE';

export type StorageSurface =
  | 'PRIMARY_DB'
  | 'OBJECT_STORAGE'
  | 'BACKUPS'
  | 'LOGS'
  | 'TELEMETRY'
  | 'AI_PROCESSING'
  | 'DR_LOCATION';

export type SurfacePolicy =
  | 'IN_CELL_ONLY'
  | 'IN_CELL_OR_LEGAL_APPROVED_EPHEMERAL'
  | 'IN_CELL_REGION_ONLY'
  | 'PROHIBITED'
  | 'REDACTED_IDS_HASHES_ONLY'
  | 'UNATTRIBUTED_COUNTS_LATENCY_ONLY'
  | 'IN_CELL_OR_REDACTED_WITH_APPROVAL'
  | 'CONTROL_PLANE_ALLOWED'
  | 'GLOBAL_ALLOWED_SCRUBBED'
  | 'MULTI_REGION_ALLOWED'
  | 'PUBLIC_CORPUS_ONLY';

export interface DataClassPolicy {
  readonly id: DataClassId;
  readonly label: string;
  readonly examples: readonly string[];
  readonly crossBorderRequiresLegalApproval: boolean;
  readonly surfaces: Readonly<Record<StorageSurface, SurfacePolicy>>;
}

export interface ControlPlaneFieldClassification {
  readonly fieldName: string;
  readonly sensitivity: MetadataSensitivity;
  readonly allowedInControlPlane: boolean;
  readonly allowedInGlobalTelemetry: boolean;
  readonly handlingRule: string;
}

export interface BillingCounterPayload {
  readonly tenant_id: string;
  readonly sku: string;
  readonly count: number;
  readonly period: string; // YYYY-MM
}

export interface LegalResidencyApprovalRecord {
  readonly jurisdiction: GccJurisdiction;
  readonly purpose: 'SHARED_CELL' | 'CONSOLIDATED_AGGREGATION' | 'CROSS_BORDER_DR' | 'EXTERNAL_AI';
  readonly approved: boolean;
  readonly legalRefId?: string;
}

export const DATA_CLASSIFICATION_MATRIX: Readonly<Record<DataClassId, DataClassPolicy>> = {
  C1: {
    id: 'C1',
    label: 'Restricted Tax & Financial Data (incl. Consolidated Summary DTOs)',
    examples: [
      'invoices',
      'ledger transactions',
      'tax calculations',
      'tax returns',
      'filing payloads',
      'cross-border consolidated financial summary DTOs',
    ],
    crossBorderRequiresLegalApproval: true,
    surfaces: {
      PRIMARY_DB: 'IN_CELL_ONLY',
      OBJECT_STORAGE: 'IN_CELL_ONLY',
      BACKUPS: 'IN_CELL_REGION_ONLY',
      LOGS: 'REDACTED_IDS_HASHES_ONLY',
      TELEMETRY: 'PROHIBITED',
      AI_PROCESSING: 'IN_CELL_OR_REDACTED_WITH_APPROVAL',
      DR_LOCATION: 'IN_CELL_REGION_ONLY',
    },
  },
  C2: {
    id: 'C2',
    label: 'Restricted Personal Information & Identity Data',
    examples: ['names', 'emails', 'phone numbers', 'MFA seeds', 'identity documents'],
    crossBorderRequiresLegalApproval: true,
    surfaces: {
      PRIMARY_DB: 'IN_CELL_ONLY',
      OBJECT_STORAGE: 'IN_CELL_ONLY',
      BACKUPS: 'IN_CELL_REGION_ONLY',
      LOGS: 'REDACTED_IDS_HASHES_ONLY',
      TELEMETRY: 'PROHIBITED',
      AI_PROCESSING: 'PROHIBITED',
      DR_LOCATION: 'IN_CELL_REGION_ONLY',
    },
  },
  C3: {
    id: 'C3',
    label: 'Regulated Evidence & Contracts',
    examples: ['signed contracts', 'bank statements', 'VAT/CIT certificates', 'OCR source PDFs'],
    crossBorderRequiresLegalApproval: true,
    surfaces: {
      PRIMARY_DB: 'IN_CELL_ONLY',
      OBJECT_STORAGE: 'IN_CELL_ONLY',
      BACKUPS: 'IN_CELL_REGION_ONLY',
      LOGS: 'REDACTED_IDS_HASHES_ONLY',
      TELEMETRY: 'PROHIBITED',
      AI_PROCESSING: 'IN_CELL_OR_REDACTED_WITH_APPROVAL',
      DR_LOCATION: 'IN_CELL_REGION_ONLY',
    },
  },
  C4: {
    id: 'C4',
    label: 'Audit & AI Recommendation Records',
    examples: ['append-only audit_logs diffs', 'SHA-256 hash chains', 'AI prompts/outputs/citations', 'human review decisions'],
    crossBorderRequiresLegalApproval: true,
    surfaces: {
      PRIMARY_DB: 'IN_CELL_ONLY',
      OBJECT_STORAGE: 'IN_CELL_ONLY',
      BACKUPS: 'IN_CELL_REGION_ONLY',
      LOGS: 'REDACTED_IDS_HASHES_ONLY',
      TELEMETRY: 'UNATTRIBUTED_COUNTS_LATENCY_ONLY',
      AI_PROCESSING: 'IN_CELL_OR_REDACTED_WITH_APPROVAL',
      DR_LOCATION: 'IN_CELL_REGION_ONLY',
    },
  },
  C5: {
    id: 'C5',
    label: 'Control-Plane & Pseudonymous Commercial Metadata',
    examples: ['opaque tenant_id', 'cell_id', 'routing_status', 'entitlement flags', 'billing counter (tenant_id, sku, count, period)'],
    crossBorderRequiresLegalApproval: false,
    surfaces: {
      PRIMARY_DB: 'CONTROL_PLANE_ALLOWED',
      OBJECT_STORAGE: 'PROHIBITED',
      BACKUPS: 'MULTI_REGION_ALLOWED',
      LOGS: 'REDACTED_IDS_HASHES_ONLY',
      TELEMETRY: 'GLOBAL_ALLOWED_SCRUBBED',
      AI_PROCESSING: 'PROHIBITED',
      DR_LOCATION: 'MULTI_REGION_ALLOWED',
    },
  },
  C6: {
    id: 'C6',
    label: 'Public Statutory Reference Data',
    examples: ['gazetted tax laws', 'rate tables', 'versioned JurisdictionRulePack artifacts'],
    crossBorderRequiresLegalApproval: false,
    surfaces: {
      PRIMARY_DB: 'MULTI_REGION_ALLOWED',
      OBJECT_STORAGE: 'MULTI_REGION_ALLOWED',
      BACKUPS: 'MULTI_REGION_ALLOWED',
      LOGS: 'MULTI_REGION_ALLOWED',
      TELEMETRY: 'MULTI_REGION_ALLOWED',
      AI_PROCESSING: 'PUBLIC_CORPUS_ONLY',
      DR_LOCATION: 'MULTI_REGION_ALLOWED',
    },
  },
};

/**
 * Correction #1: Explicit field-level classification for every control-plane
 * metadata field (never treating all metadata as harmless).
 */
export const CONTROL_PLANE_FIELD_CLASSIFICATIONS: readonly ControlPlaneFieldClassification[] = [
  {
    fieldName: 'tenant_id',
    sensitivity: 'INTERNAL_PSEUDONYMOUS',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false, // Allowed only in DPA-disclosed billing counter stream, never unattributed ops telemetry
    handlingRule: 'Opaque UUID only; must not encode company legal name or TRN.',
  },
  {
    fieldName: 'tenant_slug',
    sensitivity: 'INTERNAL_PSEUDONYMOUS',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false,
    handlingRule: 'May identify customer organization; never export to global telemetry, URL logs, or external APM.',
  },
  {
    fieldName: 'cell_base_url',
    sensitivity: 'INTERNAL_TOPOLOGY',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false,
    handlingRule: 'Discloses infrastructure topology; never log in public diagnostics or unauthenticated errors.',
  },
  {
    fieldName: 'auth_metadata',
    sensitivity: 'CONFIDENTIAL_SECURITY_SENSITIVE',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false,
    handlingRule: 'Discovery metadata only (issuer alias, public JWKS URI, kid). Private keys, client secrets, and tokens strictly prohibited.',
  },
  {
    fieldName: 'rule_pack_pins',
    sensitivity: 'INTERNAL_COMPLIANCE_SENSITIVE',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false,
    handlingRule: 'Reveals active filing jurisdictions and compliance posture; restrict to authorized control-plane roles.',
  },
  {
    fieldName: 'routing_status',
    sensitivity: 'INTERNAL_TOPOLOGY',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false,
    handlingRule: 'State values only (ACTIVE, MIGRATING, SUSPENDED); no tenant business reason strings.',
  },
  {
    fieldName: 'entitlement_flags',
    sensitivity: 'INTERNAL_COMPLIANCE_SENSITIVE',
    allowedInControlPlane: true,
    allowedInGlobalTelemetry: false,
    handlingRule: 'Boolean SKU gates (e.g., ai.ocr=false); never embed pricing or contract terms.',
  },
];

const ALLOWED_BILLING_COUNTER_KEYS = new Set(['tenant_id', 'sku', 'count', 'period']);
const FORBIDDEN_TELEMETRY_KEY_PATTERNS = [
  /email/i,
  /name/i,
  /phone/i,
  /trn|tin|vat_no/i,
  /sql|query|param/i,
  /invoice|ledger|tax_amount|amount|balance/i,
  /prompt|response|document|pdf|payload/i,
  /token|secret|password|authorization/i,
];

/**
 * OQ-03-04: Validate that a tenant-keyed billing counter contains strictly
 * { tenant_id, sku, count, period } and no restricted payload fields.
 */
export function validateBillingCounterPayload(payload: Record<string, unknown>): {
  readonly ok: boolean;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  const keys = Object.keys(payload);

  for (const key of keys) {
    if (!ALLOWED_BILLING_COUNTER_KEYS.has(key)) {
      errors.push(`Forbidden billing counter field: '${key}'. Only tenant_id, sku, count, period are allowed.`);
    }
  }
  for (const req of ALLOWED_BILLING_COUNTER_KEYS) {
    if (!(req in payload)) {
      errors.push(`Missing required billing counter field: '${req}'.`);
    }
  }
  if (typeof payload.tenant_id !== 'string' || !/^[0-9a-f-]{8,64}$/i.test(payload.tenant_id)) {
    errors.push('tenant_id must be an opaque identifier (no email or free text).');
  }
  if (typeof payload.sku !== 'string' || !/^[a-z0-9._-]{2,64}$/i.test(payload.sku)) {
    errors.push('sku must be a normalized SKU key.');
  }
  if (typeof payload.count !== 'number' || !Number.isFinite(payload.count) || payload.count < 0) {
    errors.push('count must be a non-negative finite number.');
  }
  if (typeof payload.period !== 'string' || !/^\d{4}-\d{2}$/.test(payload.period)) {
    errors.push('period must match YYYY-MM.');
  }

  return { ok: errors.length === 0, errors };
}

/**
 * OQ-03-04: Validate that unattributed operational telemetry contains zero
 * business payloads, SQL parameters, PII, tax amounts, or tenant identifiers.
 */
export function validateOpsTelemetryPayload(payload: Record<string, unknown>): {
  readonly ok: boolean;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  for (const key of Object.keys(payload)) {
    if (key === 'tenant_id' || key === 'tenant_slug' || key === 'legal_entity_id') {
      errors.push(`Unattributed ops telemetry must not include identifier '${key}'.`);
    }
    for (const pat of FORBIDDEN_TELEMETRY_KEY_PATTERNS) {
      if (pat.test(key)) {
        errors.push(`Forbidden sensitive key '${key}' detected in operational telemetry.`);
        break;
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Evaluate whether a cross-border transfer of a data class is permitted.
 */
export function canTransferCrossBorder(
  dataClass: DataClassId,
  jurisdiction: GccJurisdiction,
  purpose: LegalResidencyApprovalRecord['purpose'],
  approvals: readonly LegalResidencyApprovalRecord[],
): { readonly allowed: boolean; readonly reason: string } {
  const policy = DATA_CLASSIFICATION_MATRIX[dataClass];
  if (!policy.crossBorderRequiresLegalApproval) {
    return { allowed: true, reason: `${dataClass} does not require cross-border legal approval.` };
  }
  const match = approvals.find(
    (a) => a.jurisdiction === jurisdiction && a.purpose === purpose && a.approved && Boolean(a.legalRefId),
  );
  if (!match) {
    return {
      allowed: false,
      reason: `BLOCKED: ${dataClass} cross-border transfer for ${jurisdiction}/${purpose} lacks documented legal approval.`,
    };
  }
  return {
    allowed: true,
    reason: `Approved under legal reference ${match.legalRefId}.`,
  };
}
