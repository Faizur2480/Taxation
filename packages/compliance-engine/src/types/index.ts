/**
 * @gcc-tax/compliance-engine
 * Segment 21: Dynamic Compliance Calendar & Obligation Generator Types
 */

import { GCCJurisdiction } from '../../../types/src';

export type ComplianceTaxType =
  | 'VAT_RETURN'
  | 'WHT_REMITTANCE'
  | 'CIT_RETURN'
  | 'ZAKAT_DECLARATION'
  | 'TP_LOCAL_FILE'
  | 'TP_MASTER_FILE'
  | 'CBCR_NOTIFICATION'
  | 'CR_RENEWAL'
  | 'TAX_CARD_RENEWAL';

export type Frequency = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'EVENT_BASED';

export type ComplianceTaskStatus =
  | 'UPCOMING'
  | 'DUE_SOON'
  | 'ACTION_REQUIRED'
  | 'IN_PROGRESS'
  | 'FILED'
  | 'OVERDUE';

export interface ComplianceObligationItem {
  taskId: string;
  tenantId: string;
  entityId: string;
  entityName: string;
  jurisdiction: GCCJurisdiction;
  taxType: ComplianceTaxType;
  frequency: Frequency;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  statutoryDeadline: string; // ISO Date YYYY-MM-DD
  daysRemaining: number;
  status: ComplianceTaskStatus;
  estimatedLiabilityAmount: number | null | undefined;
  currency: string | null | undefined;
  ownerId?: string;
  ownerName?: string;
  ownerRole?: string;
  requiredDocumentTypes: string[];
  reminderMilestonesDays: number[]; // [90, 60, 30, 14, 7, 1]
  statutoryAuthority: string; // e.g. "General Tax Authority (Dhareeba)"
  authorityPortalUrl: string;
  completedAt?: string;
  filingConfirmationRef?: string;
}

export interface ComplianceCalendarSummary {
  tenantId: string;
  jurisdiction: GCCJurisdiction | 'ALL';
  currentMonth: string; // YYYY-MM
  totalObligations: number;
  overdueCount: number;
  dueWithin7DaysCount: number;
  totalEstimatedLiability: number | null;
  totalsByCurrency: Record<string, number>;
  currency: string | null;
  obligations: ComplianceObligationItem[];
}
