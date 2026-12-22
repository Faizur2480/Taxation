import { GCCJurisdiction } from '../../types/src';

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export type PeriodStatus = 'OPEN' | 'CLOSED';

export type JournalStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'POSTED' | 'REJECTED';

export interface Account {
  id: string;
  tenantId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  type: AccountType;
  normalBalance: 'DEBIT' | 'CREDIT';
  isSystemAccount: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface AccountingPeriod {
  id: string;
  tenantId: string;
  code: string; // e.g. '2026-Q4' or '2026-10'
  name: string;
  startDate: string; // ISO date YYYY-MM-DD
  endDate: string;
  status: PeriodStatus;
  closedAt?: string;
  closedBy?: string;
}

export interface JournalLine {
  id: string;
  accountCode: string;
  accountName?: string;
  description: string;
  debit: number;
  credit: number;
  entityId?: string;
  costCenter?: string;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  tenantId: string;
  entityId: string;
  jurisdiction: GCCJurisdiction;
  periodId: string;
  entryDate: string;
  currency: string;
  currencyDecimals: number;
  reference: string;
  description: string;
  sourceType: 'MANUAL' | 'INVOICE_OCR' | 'TAX_ACCRUAL' | 'REVERSAL';
  sourceDocumentId?: string;
  status: JournalStatus;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  postedBy?: string;
  postedAt?: string;
  auditHash: string;
}

export interface CreateJournalInput {
  tenantId: string;
  entityId: string;
  jurisdiction: GCCJurisdiction;
  periodId: string;
  entryDate: string;
  currency: string;
  reference: string;
  description: string;
  sourceType?: JournalEntry['sourceType'];
  sourceDocumentId?: string;
  lines: Array<{
    accountCode: string;
    description: string;
    debit: number;
    credit: number;
    entityId?: string;
    costCenter?: string;
  }>;
  actor: { id: string; name?: string };
}

export interface InvoiceDraftInput {
  tenantId: string;
  entityId: string;
  jurisdiction: GCCJurisdiction;
  periodId: string;
  invoiceDate: string;
  invoiceNumber: string;
  supplierName: string;
  currency: string;
  netAmount: number;
  vatAmount?: number;
  whtAmount?: number;
  expenseAccountCode?: string;
  sourceDocumentId?: string;
  actor: { id: string; name?: string };
}

export interface TrialBalanceRow {
  accountCode: string;
  accountNameEn: string;
  accountNameAr: string;
  accountType: AccountType;
  normalBalance: 'DEBIT' | 'CREDIT';
  totalDebits: number;
  totalCredits: number;
  closingDebit: number;
  closingCredit: number;
}

export interface TrialBalanceReport {
  tenantId: string;
  entityId?: string;
  periodId?: string;
  currency: string;
  currencyDecimals: number;
  generatedAt: string;
  postedJournalCount: number;
  rows: TrialBalanceRow[];
  totalDebits: number;
  totalCredits: number;
  totalClosingDebits: number;
  totalClosingCredits: number;
  isBalanced: boolean;
}

export interface AccountingAuditEvent {
  id: string;
  tenantId: string;
  journalId?: string;
  action:
    | 'ACCOUNT_CREATED'
    | 'PERIOD_CREATED'
    | 'PERIOD_CLOSED'
    | 'JOURNAL_CREATED'
    | 'JOURNAL_SUBMITTED'
    | 'JOURNAL_APPROVED'
    | 'JOURNAL_REJECTED'
    | 'JOURNAL_POSTED';
  actorId: string;
  actorName?: string;
  details: string;
  timestamp: string;
  previousHash: string;
  entryHash: string;
}
