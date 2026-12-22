import { IntercompanyAgreementRecord, TpMethod } from '../types';

export class TransferPricingModuleService {
  private static instance: TransferPricingModuleService;
  private agreementsStore: Map<string, IntercompanyAgreementRecord> = new Map();

  constructor() {
    this.seedCanonicalAgreements();
  }

  public static getInstance(): TransferPricingModuleService {
    if (!TransferPricingModuleService.instance) {
      TransferPricingModuleService.instance = new TransferPricingModuleService();
    }
    return TransferPricingModuleService.instance;
  }

  private seedCanonicalAgreements(): void {
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const agreement1: IntercompanyAgreementRecord = {
      agreementId: 'ICSA-2026-HQ-MGMT-01',
      tenantId,
      agreementTitle: 'Master Shared Corporate Services & Management Support Agreement',
      entityPrincipalId: 'e0000000-0000-0000-0000-000000000002', // UAE FZ-LLC
      entityPrincipalName: 'GCC Tech Solutions FZ-LLC (DIFC / ADGM)',
      entityServiceProviderId: 'e0000000-0000-0000-0000-000000000003', // Saudi CJSC
      entityServiceProviderName: 'GCC Operations Saudi Closed Joint Stock Co.',
      transactionType: 'MANAGEMENT_FEES',
      pricingMethod: 'COST_PLUS',
      armLengthMarkupPct: 5.0, // OECD low value-adding intra-group services safe harbor
      safeHarborQualified: true,
      effectiveFrom: '2026-01-01',
      localFileAttachmentId: 'DOC-TP-LOCAL-FILE-2026-SA',
      cbcrReportingRequired: false,
      annualVolumeEstimated: 1200000,
      currency: 'USD',
    };

    this.agreementsStore.set(agreement1.agreementId, agreement1);
  }

  public registerAgreement(agreement: IntercompanyAgreementRecord): IntercompanyAgreementRecord {
    this.agreementsStore.set(agreement.agreementId, { ...agreement });
    return agreement;
  }

  public evaluateArmLengthMargin(params: {
    transactionType: 'MANAGEMENT_FEES' | 'SHARED_SERVICES' | 'IP_ROYALTY' | 'INTERCOMPANY_LOAN' | 'CENTRAL_PROCUREMENT';
    costBaseAmount: number;
    chargedMarkupPct: number;
    method: TpMethod;
  }): { isArmLength: boolean; benchmarkRange: { min: number; median: number; max: number }; exposure: number; recommendation: string } {
    // OECD benchmark parameters
    const benchmarkRange = params.transactionType === 'MANAGEMENT_FEES' || params.transactionType === 'SHARED_SERVICES'
      ? { min: 3.5, median: 5.0, max: 7.5 }
      : { min: 4.0, median: 8.0, max: 12.0 };

    const isArmLength = params.chargedMarkupPct >= benchmarkRange.min && params.chargedMarkupPct <= benchmarkRange.max;
    let exposure = 0;

    if (!isArmLength && params.chargedMarkupPct > benchmarkRange.max) {
      const excessMarkup = params.chargedMarkupPct - benchmarkRange.median;
      exposure = Number(((params.costBaseAmount * excessMarkup) / 100).toFixed(2));
    }

    return {
      isArmLength,
      benchmarkRange,
      exposure,
      recommendation: isArmLength
        ? 'Markup falls squarely within OECD/ZATCA interquartile arm\'s length range.'
        : `Markup of ${params.chargedMarkupPct}% exceeds upper quartile (${benchmarkRange.max}%). Adjust to median (${benchmarkRange.median}%) to prevent transfer pricing audit adjustments.`,
    };
  }

  public listAgreements(tenantId?: string): IntercompanyAgreementRecord[] {
    let agreements = Array.from(this.agreementsStore.values());
    if (tenantId) agreements = agreements.filter((a) => a.tenantId === tenantId);
    return agreements;
  }
}
