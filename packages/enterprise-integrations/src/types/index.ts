/**
 * @gcc-tax/enterprise-integrations
 * Segment 26: Enterprise Integration Layer & Canonical Data Mapping
 */

import { GCCJurisdiction } from '../../../types/src';

export type IntegrationSystemType = 'SAP_S4HANA' | 'ORACLE_ERP_CLOUD' | 'DYNAMICS_365' | 'ZATCA_FATOORA' | 'CUSTOM_REST_WEBHOOK';

export interface ExternalErpPayload {
  externalSystem: IntegrationSystemType;
  sourceTransactionId: string;
  sourceSystemCompanyCode: string;
  vendorMasterId: string;
  vendorName: string;
  vendorCountryCode: string;
  customerCompanyCode: string;
  postingDate: string;
  grossAmount: number;
  documentCurrency: string;
  glAccountCode: string;
  costCenter: string;
  lineItemDescription: string;
  taxCodeHeader: string;
  isIntercompanyPosting: boolean;
  metadata?: Record<string, any>;
}

export interface CanonicalTransactionRecord {
  canonicalId: string;
  tenantId: string;
  entityId: string;
  jurisdiction: GCCJurisdiction;
  vendorName: string;
  vendorCountry: string;
  customerName: string;
  grossAmount: number;
  currency: string;
  transactionType: 'TECHNICAL_SERVICES' | 'MANAGEMENT_FEES' | 'ROYALTIES' | 'PROCUREMENT' | 'INTEREST';
  isRelatedParty: boolean;
  glAccount: string;
  sourceSystem: IntegrationSystemType;
  sourceReference: string;
  importedAt: string;
  syncStatus: 'SYNCED' | 'VALIDATION_FAILED' | 'RETRY_QUEUED';
  preCheckExecutionId?: string;
  preCheckStatus?: 'COMPLETED' | 'ERROR';
  preCheckError?: string;
}

export interface IntegrationValidationError {
  index: number;
  sourceTransactionId?: string;
  reason: string;
}

export interface IntegrationSyncResult {
  syncId: string;
  system: IntegrationSystemType;
  recordsReceived: number;
  recordsValidated: number;
  recordsRejected: number;
  validationErrors: IntegrationValidationError[];
  transactionsCreated: CanonicalTransactionRecord[];
  taxPreChecksTriggered: number;
  taxPreChecksFailed: number;
  auditTrailHash: string;
  executionDurationMs: number;
}
