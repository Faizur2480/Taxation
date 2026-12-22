/**
 * @gcc-tax/reporting-engine
 * Segment 30: Asynchronous Multi-Format Reporting & Statutory Packs
 */

import { GCCJurisdiction } from '../../../types/src';

export type ReportType =
  | 'CONSOLIDATED_TAX_EXPOSURE'
  | 'CORPORATE_TAX_CIT_PACK'
  | 'VAT_STATUTORY_RETURN'
  | 'WHT_RECONCILIATION_SCHEDULE'
  | 'TRANSFER_PRICING_LOCAL_FILE'
  | 'STATUTORY_COMPLIANCE_RADAR'
  | 'EXPLAINABLE_RISK_AUDIT_TRAIL';

export type ReportFormat = 'PDF' | 'EXCEL_XLSX' | 'CSV';

export interface ReportGenerationRequest {
  reportId: string;
  tenantId: string;
  requestedByUserId: string;
  reportType: ReportType;
  jurisdiction: GCCJurisdiction | 'ALL';
  format: ReportFormat;
  dateRange: {
    startDate: string;
    endDate: string;
  };
}

export interface GeneratedReportArtifact {
  reportId: string;
  tenantId: string;
  reportType: ReportType;
  jurisdiction: GCCJurisdiction | 'ALL';
  format: ReportFormat;
  status: 'COMPLETED' | 'PROCESSING' | 'FAILED';
  fileDownloadUrl: string;
  fileSizeBytes: number;
  ruleVersionsIncluded: string[];
  statutoryCitations: string[];
  cryptographicMerkleHash: string;
  generatedAt: string;
  executionTimeMs: number;
}
