/**
 * @gcc-tax/tax-modules
 * Segment 22: WHT, VAT & Transfer Pricing Domain Services Types
 */

import { GCCJurisdiction } from '../../../types/src';

// ----------------------------------------------------
// 1. WHT Types
// ----------------------------------------------------
export type WhtServiceCategory =
  | 'TECHNICAL_SERVICES'
  | 'MANAGEMENT_FEES'
  | 'ROYALTIES_IP'
  | 'INTEREST'
  | 'DIVIDENDS'
  | 'COMMISSIONS'
  | 'DIRECTORS_FEES';

export interface WhtScheduleItem {
  id: string;
  vendorName: string;
  vendorCountry: string;
  paymentDate: string;
  category: WhtServiceCategory;
  grossAmount: number;
  currency: string;
  ruleId: string;
  statutoryRate: number; // e.g. 5% or 20%
  treatyRateApplied?: number;
  hasValidTRC: boolean;
  withholdingTaxDeducted: number;
  netPayableToVendor: number;
  statutoryRemittanceDueDate: string;
  dhareebaOrZatcaFormRef: string;
}

// ----------------------------------------------------
// 2. VAT Types
// ----------------------------------------------------
export interface VatReturnSchedule {
  returnPeriod: string; // e.g. "2026-Q1"
  jurisdiction: GCCJurisdiction;
  standardRatedSupplies: number; // 5% or 10% or 15%
  standardRatedOutputVat: number;
  zeroRatedSupplies: number;
  exemptSupplies: number;
  reverseChargeImportedServices: number; // Box 3 / Art 48
  reverseChargeVatDue: number;
  totalOutputVatDue: number;
  standardRatedPurchases: number;
  recoverableInputVat: number;
  netVatPayableOrRefund: number;
  currency: string;
  ruleVersionUsed: string;
}

// ----------------------------------------------------
// 3. Transfer Pricing Types
// ----------------------------------------------------
export type TpMethod = 'CUP' | 'COST_PLUS' | 'RESALE_PRICE' | 'TNMM' | 'PROFIT_SPLIT';

export interface IntercompanyAgreementRecord {
  agreementId: string;
  tenantId: string;
  agreementTitle: string;
  entityPrincipalId: string;
  entityPrincipalName: string;
  entityServiceProviderId: string;
  entityServiceProviderName: string;
  transactionType: 'MANAGEMENT_FEES' | 'SHARED_SERVICES' | 'IP_ROYALTY' | 'INTERCOMPANY_LOAN' | 'CENTRAL_PROCUREMENT';
  pricingMethod: TpMethod;
  armLengthMarkupPct: number; // e.g. 5.0% for low value-adding intra-group services
  safeHarborQualified: boolean;
  effectiveFrom: string;
  effectiveTo?: string;
  localFileAttachmentId?: string;
  masterFileAttachmentId?: string;
  cbcrReportingRequired: boolean;
  annualVolumeEstimated: number;
  currency: string;
}
