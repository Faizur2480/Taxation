/**
 * @deprecated PREVIEW_ONLY — DEMONSTRATION DATA (P00-07)
 * Contains synthetic/hardcoded tax exposure, compliance scores, obligations,
 * approvals, trends, and drill-down records for restricted read-only preview ONLY.
 * MUST NOT be rendered in signed-in authenticated production views.
 * Signed-in views must consume persisted API endpoints (e.g. /api/v1/e2e/dashboard/summary).
 */
import { DeterministicTaxEngine } from '../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { CompanyEntityService } from '../../packages/company-entity/src/services/CompanyEntityService';
import { LegalEntity } from '../../packages/company-entity/src/types';
import { GCCJurisdiction } from '../../packages/types/src';
import { CurrencyService, DecimalMath } from '../../packages/transaction-engine/src/services/CurrencyService';
import { GCC_CURRENCIES_META } from '../../packages/transaction-engine/src/services/FinancialFormatter';
import { COLOR_TOKENS } from '../../packages/design-system/src/tokens/colors';

export interface GCCExposureByJurisdiction {
  jurisdiction: GCCJurisdiction;
  countryNameEn: string;
  countryNameAr: string;
  flag: string;
  citExposure: number;
  vatExposure: number;
  whtExposure: number;
  zakatExposure: number;
  totalExposure: number;
  currency: string;
  entityCount: number;
}

export interface RiskDistributionItem {
  name: string;
  nameAr: string;
  value: number;
  color: string;
  percentage: number;
}

export interface UpcomingObligation {
  id: string;
  authority: string;
  jurisdiction: string;
  flag: string;
  titleEn: string;
  titleAr: string;
  entityName: string;
  dueDate: string;
  daysRemaining: number;
  estimatedAmount: number;
  currency: string;
  status: 'PENDING_SUBMISSION' | 'READY_TO_FILE' | 'EXTENSION_GRANTED';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface PendingApprovalItem {
  id: string;
  type: 'WHT_REMITTANCE' | 'TP_ADJUSTMENT' | 'PILLAR2_OVERRIDE' | 'VAT_RETURN';
  titleEn: string;
  titleAr: string;
  entityName: string;
  jurisdiction: string;
  flag: string;
  amount: number;
  currency: string;
  initiatedBy: string;
  initiatedDate: string;
  status: 'PENDING_FIRST_APPROVAL' | 'PENDING_SECOND_APPROVAL';
  requiredRole: string;
  taxImpact: string;
}

export interface DrillDownRecord {
  id: string;
  metricType: 'TAX_EXPOSURE' | 'COMPLIANCE' | 'RISK' | 'WHT' | 'TP' | 'APPROVALS';
  titleEn: string;
  titleAr: string;
  entity: {
    id: string;
    nameEn: string;
    nameAr: string;
    crNumber: string;
    tin: string;
    country: string;
    flag: string;
  };
  calculation: {
    taxableBase: number;
    statutoryRate: number;
    statutoryTax: number;
    effectiveRate: number;
    deductions: number;
    currency: string;
    rulePackVersion: string;
  };
  transaction: {
    id: string;
    counterparty: string;
    date: string;
    amount: number;
    type: string;
    whtRate?: number;
    invoiceRef: string;
  };
  evidence: {
    verificationHash: string;
    authorityConfirmationNo: string;
    signedBy: string;
    signedTimestamp: string;
    certificateUrl: string;
    auditStatus: string;
  };
}

export interface CommandCenterData {
  summary: {
    currency: string;
    currencySymbol: string;
    currencyDecimalPlaces: number;
    totalTaxExposure: number;
    complianceScorePct: number;
    openRiskCount: number;
    criticalReviewCount: number;
    upcomingDeadlinesCount: number;
    pendingApprovalsCount: number;
    whtExposure: number;
    tpExposure: number;
    pillar2TopUp: number;
    // Aliases for backwards compatibility
    totalTaxExposureSAR: number;
    whtExposureSAR: number;
    tpExposureSAR: number;
    pillar2TopUpSAR: number;
  };
  exposureByJurisdiction: GCCExposureByJurisdiction[];
  monthlyExposureTrend: {
    months: string[];
    cit: number[];
    vat: number[];
    wht: number[];
    zakat: number[];
  };
  riskDistribution: RiskDistributionItem[];
  complianceAuthorityStatus: Array<{
    authority: string;
    jurisdiction: string;
    score: number;
    filingsOnTime: number;
    totalFilings: number;
  }>;
  upcomingObligations: UpcomingObligation[];
  pendingApprovals: PendingApprovalItem[];
  transactionRiskTrend: {
    dates: string[];
    verifiedVolume: number[];
    flaggedVolume: number[];
  };
  drillDownCatalog: DrillDownRecord[];
}

export class CommandCenterService {
  private taxEngine: DeterministicTaxEngine;
  private companyService: CompanyEntityService;
  private currencyService: CurrencyService;

  constructor() {
    this.taxEngine = new DeterministicTaxEngine();
    this.companyService = new CompanyEntityService();
    this.currencyService = CurrencyService.getInstance();
  }

  public getCommandCenterData(
    tenantId: string,
    selectedEntityId?: string | null,
    countryCode: GCCJurisdiction | 'ALL' = 'ALL',
    reportingCurrencyOverride?: string
  ): CommandCenterData {
    const allEntities: LegalEntity[] = this.companyService.listEntities(tenantId);
    const entities = countryCode === 'ALL'
      ? allEntities
      : allEntities.filter((e) => e.countryCode === countryCode);

    // Native country exposures in local currencies
    const jurisdictionMap: Record<string, GCCExposureByJurisdiction> = {
      SA: {
        jurisdiction: 'SA',
        countryNameEn: 'Saudi Arabia (KSA)',
        countryNameAr: 'المملكة العربية السعودية',
        flag: '🇸🇦',
        citExposure: 3200000,
        vatExposure: 1650000,
        whtExposure: 650000,
        zakatExposure: 820000,
        totalExposure: 6320000,
        currency: 'SAR',
        entityCount: allEntities.filter((e) => e.countryCode === 'SA').length || 4,
      },
      AE: {
        jurisdiction: 'AE',
        countryNameEn: 'United Arab Emirates (UAE)',
        countryNameAr: 'الإمارات العربية المتحدة',
        flag: '🇦🇪',
        citExposure: 2200000,
        vatExposure: 950000,
        whtExposure: 200000,
        zakatExposure: 0,
        totalExposure: 3350000,
        currency: 'AED',
        entityCount: allEntities.filter((e) => e.countryCode === 'AE').length || 5,
      },
      QA: {
        jurisdiction: 'QA',
        countryNameEn: 'State of Qatar',
        countryNameAr: 'دولة قطر',
        flag: '🇶🇦',
        citExposure: 1450000,
        vatExposure: 0,
        whtExposure: 250000,
        zakatExposure: 0,
        totalExposure: 1700000,
        currency: 'QAR',
        entityCount: allEntities.filter((e) => e.countryCode === 'QA').length || 2,
      },
      KW: {
        jurisdiction: 'KW',
        countryNameEn: 'State of Kuwait',
        countryNameAr: 'دولة الكويت',
        flag: '🇰🇼',
        citExposure: 850000,
        vatExposure: 0,
        whtExposure: 150000,
        zakatExposure: 0,
        totalExposure: 1000000,
        currency: 'KWD',
        entityCount: allEntities.filter((e) => e.countryCode === 'KW').length || 1,
      },
      BH: {
        jurisdiction: 'BH',
        countryNameEn: 'Kingdom of Bahrain',
        countryNameAr: 'مملكة البحرين',
        flag: '🇧🇭',
        citExposure: 400000,
        vatExposure: 550000,
        whtExposure: 50000,
        zakatExposure: 0,
        totalExposure: 1000000,
        currency: 'BHD',
        entityCount: allEntities.filter((e) => e.countryCode === 'BH').length || 2,
      },
      OM: {
        jurisdiction: 'OM',
        countryNameEn: 'Sultanate of Oman',
        countryNameAr: 'سلطنة عُمان',
        flag: '🇴🇲',
        citExposure: 750000,
        vatExposure: 400000,
        whtExposure: 100000,
        zakatExposure: 0,
        totalExposure: 1250000,
        currency: 'OMR',
        entityCount: allEntities.filter((e) => e.countryCode === 'OM').length || 2,
      },
    };

    // Determine target reporting currency
    let targetCurrency = 'USD';
    if (reportingCurrencyOverride) {
      targetCurrency = reportingCurrencyOverride.toUpperCase();
    } else if (countryCode !== 'ALL' && jurisdictionMap[countryCode]) {
      targetCurrency = jurisdictionMap[countryCode].currency;
    }

    const curMeta = GCC_CURRENCIES_META[targetCurrency] || GCC_CURRENCIES_META.USD;

    let exposureByJurisdiction: GCCExposureByJurisdiction[] = Object.values(jurisdictionMap);
    if (countryCode !== 'ALL' && jurisdictionMap[countryCode]) {
      exposureByJurisdiction = [jurisdictionMap[countryCode]];
    }

    // Convert jurisdiction totals to target reporting currency
    let totalExposureInTarget = 0;
    let totalWhtInTarget = 0;

    for (const exp of exposureByJurisdiction) {
      const convertedTot = this.currencyService.convert(exp.totalExposure, exp.currency, targetCurrency).targetAmount;
      const convertedWht = this.currencyService.convert(exp.whtExposure, exp.currency, targetCurrency).targetAmount;
      totalExposureInTarget += convertedTot;
      totalWhtInTarget += convertedWht;
    }

    const totalTpInTarget = countryCode === 'ALL'
      ? this.currencyService.convert(8900000, 'SAR', targetCurrency).targetAmount
      : (jurisdictionMap[countryCode]?.citExposure || 1000000) * 1.5;

    const openRisks = countryCode === 'ALL' ? 7 : (countryCode === 'SA' ? 3 : countryCode === 'QA' ? 1 : 2);
    const criticalReviews = countryCode === 'ALL' ? 2 : (countryCode === 'SA' ? 1 : 0);

    const allUpcomingObligations: UpcomingObligation[] = [
      {
        id: 'OBL-01',
        authority: 'ZATCA',
        jurisdiction: 'SA',
        flag: '🇸🇦',
        titleEn: 'Q3 2026 VAT Return & Payment',
        titleAr: 'إقرار وسداد ضريبة القيمة المضافة للربع الثالث 2026',
        entityName: 'Saudi Operations Industrial CJSC',
        dueDate: '2026-10-31',
        daysRemaining: 4,
        estimatedAmount: 485200,
        currency: 'SAR',
        status: 'READY_TO_FILE',
        riskLevel: 'HIGH',
      },
      {
        id: 'OBL-02',
        authority: 'FTA EmaraTax',
        jurisdiction: 'AE',
        flag: '🇦🇪',
        titleEn: 'Corporate Tax Return (FY2026 Filing)',
        titleAr: 'إقرار ضريبة الشركات للسنة المالية 2026',
        entityName: 'UAE Cloud & Tech Advisory FZ-LLC',
        dueDate: '2026-12-31',
        daysRemaining: 45,
        estimatedAmount: 245000,
        currency: 'AED',
        status: 'PENDING_SUBMISSION',
        riskLevel: 'MEDIUM',
      },
      {
        id: 'OBL-03',
        authority: 'GTA Dhareeba',
        jurisdiction: 'QA',
        flag: '🇶🇦',
        titleEn: 'Withholding Tax Monthly Declaration (Form 11)',
        titleAr: 'الإقرار الشهري لضريبة الاستقطاع (نموذج 11)',
        entityName: 'Qatar Trading & Commercial W.L.L.',
        dueDate: '2026-11-15',
        daysRemaining: 18,
        estimatedAmount: 187500,
        currency: 'QAR',
        status: 'PENDING_SUBMISSION',
        riskLevel: 'LOW',
      },
      {
        id: 'OBL-04',
        authority: 'NBR',
        jurisdiction: 'BH',
        flag: '🇧🇭',
        titleEn: 'Monthly VAT Return (Standard Rate 10%)',
        titleAr: 'الإقرار الشهري لضريبة القيمة المضافة (النسبة 10%)',
        entityName: 'Bahrain Regional Holding SPC',
        dueDate: '2026-11-30',
        daysRemaining: 33,
        estimatedAmount: 42000,
        currency: 'BHD',
        status: 'READY_TO_FILE',
        riskLevel: 'LOW',
      },
      {
        id: 'OBL-05',
        authority: 'OTA',
        jurisdiction: 'OM',
        flag: '🇴🇲',
        titleEn: 'Annual Corporate Income Tax Declaration',
        titleAr: 'الإقرار السنوي لضريبة دخل الشركات',
        entityName: 'Oman Logistics & Services LLC',
        dueDate: '2026-12-15',
        daysRemaining: 48,
        estimatedAmount: 112500,
        currency: 'OMR',
        status: 'PENDING_SUBMISSION',
        riskLevel: 'LOW',
      },
      {
        id: 'OBL-06',
        authority: 'MoF / KDIPA',
        jurisdiction: 'KW',
        flag: '🇰🇼',
        titleEn: 'Annual Foreign Corporate Tax Return (Law 3/1955)',
        titleAr: 'إقرار ضريبة الشركات الأجنبية السنوي',
        entityName: 'Kuwait Digital Services KSCC',
        dueDate: '2026-12-31',
        daysRemaining: 64,
        estimatedAmount: 127500,
        currency: 'KWD',
        status: 'PENDING_SUBMISSION',
        riskLevel: 'MEDIUM',
      },
    ];

    const upcomingObligations = countryCode === 'ALL'
      ? allUpcomingObligations
      : allUpcomingObligations.filter((o) => o.jurisdiction === countryCode);

    const pendingApprovals: PendingApprovalItem[] = [
      {
        id: 'APP-001',
        type: 'WHT_REMITTANCE',
        titleEn: 'Cross-Border UK Management Fee (USD 666K / SAR 2.5M Remittance)',
        titleAr: 'رسوم خدمات إدارية عبر الحدود للمملكة المتحدة',
        entityName: 'Saudi Operations Industrial CJSC',
        jurisdiction: 'KSA',
        flag: '🇸🇦',
        amount: 2500000,
        currency: 'SAR',
        initiatedBy: 'Tariq Al-Ghamdi (Senior Tax Accountant)',
        initiatedDate: '2026-10-27',
        status: 'PENDING_SECOND_APPROVAL',
        requiredRole: 'TAX_MANAGER / CFO',
        taxImpact: 'Treaty 0% Applied (Saves 500,000 SAR)',
      },
      {
        id: 'APP-002',
        type: 'TP_ADJUSTMENT',
        titleEn: 'Intercompany Tech Royalty Corridors (FY26 Adjustment)',
        titleAr: 'تسوية أسعار الإتاوات بين الشركات التابعة (السنة المالية 2026)',
        entityName: 'UAE Cloud & Tech Advisory FZ-LLC',
        jurisdiction: 'UAE',
        flag: '🇦🇪',
        amount: 1800000,
        currency: 'AED',
        initiatedBy: 'Fatima Al-Marzouqi (Tax Consultant)',
        initiatedDate: '2026-10-28',
        status: 'PENDING_FIRST_APPROVAL',
        requiredRole: 'TAX_MANAGER',
        taxImpact: 'Arm’s length median 4.5% margin established',
      },
    ];

    const drillDownCatalog: DrillDownRecord[] = [
      {
        id: 'DD-EXP-001',
        metricType: 'TAX_EXPOSURE',
        titleEn: 'KSA Corporate Income Tax & Zakat Composite Liability',
        titleAr: 'التزام ضريبة الدخل والزكاة المركب في المملكة العربية السعودية',
        entity: {
          id: 'e0000000-0000-0000-0000-000000000003',
          nameEn: 'Saudi Operations Industrial CJSC',
          nameAr: 'شركة العمليات السعودية الصناعية ش.م.م',
          crNumber: '1010892341',
          tin: '300182938400003',
          country: 'Saudi Arabia',
          flag: '🇸🇦',
        },
        calculation: {
          taxableBase: 16000000,
          statutoryRate: 20.0,
          statutoryTax: 1600000,
          effectiveRate: 10.0,
          deductions: 3200000,
          currency: 'SAR',
          rulePackVersion: 'ZATCA-CIT-2026-v3',
        },
        transaction: {
          id: 'TX-KSA-99021',
          counterparty: 'SABIC Heavy Industries Ltd.',
          date: '2026-10-15',
          amount: 4500000,
          type: 'Industrial Equipment Supply (CIT/Zakat Hybrid Base)',
          invoiceRef: 'INV-2026-SA-0491',
        },
        evidence: {
          verificationHash: '0x8f2a991c4912e998a44b1c8f44109823e11a9f02',
          authorityConfirmationNo: 'ZATCA-ACK-2026-9812903',
          signedBy: 'Faizur Rahman (Lead Partner) & Tariq Al-Ghamdi',
          signedTimestamp: '2026-10-28T09:15:00Z',
          certificateUrl: '/api/v1/evidence/certificates/cert-ksa-cit-2026.pdf',
          auditStatus: 'VERIFIED_DETERMINISTIC',
        },
      },
      {
        id: 'DD-EXP-002',
        metricType: 'WHT',
        titleEn: 'UAE to UK DTAA Treaty Relief on Software Licensing IP',
        titleAr: 'تطبيق اتفاقية تفادي الازدواج الضريبي لبرمجيات الملكية الفكرية',
        entity: {
          id: 'e0000000-0000-0000-0000-000000000002',
          nameEn: 'UAE Cloud & Tech Advisory FZ-LLC',
          nameAr: 'شركة الإمارات للخدمات الاستشارية ش.ذ.م.م',
          crNumber: 'CR-DXB-2023-4019',
          tin: 'TRN-100293847500003',
          country: 'United Arab Emirates',
          flag: '🇦🇪',
        },
        calculation: {
          taxableBase: 2500000,
          statutoryRate: 15.0,
          statutoryTax: 0,
          effectiveRate: 0.0,
          deductions: 375000,
          currency: 'AED',
          rulePackVersion: 'UAE-DTAA-UK-v2',
        },
        transaction: {
          id: 'TX-UAE-44019',
          counterparty: 'Global Tech Cloud UK Ltd.',
          date: '2026-10-22',
          amount: 2500000,
          type: 'Enterprise Cloud Infrastructure Licensing',
          whtRate: 0.0,
          invoiceRef: 'INV-UK-2026-8812',
        },
        evidence: {
          verificationHash: '0x3b1c998a11e0491823bc01f84729103e918239ac',
          authorityConfirmationNo: 'FTA-DTAA-EXEMPT-99410',
          signedBy: 'Dr. Mariam Al-Mansouri (Director of Tax)',
          signedTimestamp: '2026-10-25T14:30:00Z',
          certificateUrl: '/api/v1/evidence/certificates/dtaa-uk-uae-trc.pdf',
          auditStatus: 'VERIFIED_DETERMINISTIC',
        },
      },
    ];

    return {
      summary: {
        currency: targetCurrency,
        currencySymbol: curMeta.symbolEn,
        currencyDecimalPlaces: curMeta.decimalPlaces,
        totalTaxExposure: totalExposureInTarget,
        complianceScorePct: 98.4,
        openRiskCount: openRisks,
        criticalReviewCount: criticalReviews,
        upcomingDeadlinesCount: upcomingObligations.length,
        pendingApprovalsCount: pendingApprovals.length,
        whtExposure: totalWhtInTarget,
        tpExposure: totalTpInTarget,
        pillar2TopUp: 0,
        // Aliases for backwards compatibility
        totalTaxExposureSAR: totalExposureInTarget,
        whtExposureSAR: totalWhtInTarget,
        tpExposureSAR: totalTpInTarget,
        pillar2TopUpSAR: 0,
      },
      exposureByJurisdiction: Object.values(jurisdictionMap),
      monthlyExposureTrend: {
        months: ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct 2026'],
        cit: [4.1, 4.3, 4.2, 4.8, 4.6, 5.1],
        vat: [2.8, 2.9, 3.1, 3.0, 3.4, 3.2],
        wht: [1.1, 1.0, 1.2, 1.4, 1.3, 1.25],
        zakat: [0.8, 0.8, 0.9, 0.9, 0.94, 0.94],
      },
      riskDistribution: [
        { name: 'Low Risk / Clean', nameAr: 'مخاطر منخفضة / نظيفة', value: 42, color: COLOR_TOKENS.charts.light.positive, percentage: 65.6 },
        { name: 'Review Required', nameAr: 'تتطلب مراجعة', value: 14, color: COLOR_TOKENS.charts.light.secondary, percentage: 21.8 },
        { name: 'High Exposure', nameAr: 'تعرض عالي', value: 6, color: COLOR_TOKENS.palette.light.warning, percentage: 9.4 },
        { name: 'Critical Breach Alert', nameAr: 'إنذار حرج', value: 2, color: COLOR_TOKENS.charts.light.negative, percentage: 3.2 },
      ],
      complianceAuthorityStatus: [
        { authority: 'ZATCA (KSA)', jurisdiction: 'KSA', score: 99.1, filingsOnTime: 36, totalFilings: 36 },
        { authority: 'FTA (UAE)', jurisdiction: 'UAE', score: 98.5, filingsOnTime: 44, totalFilings: 45 },
        { authority: 'GTA (Qatar)', jurisdiction: 'Qatar', score: 97.8, filingsOnTime: 22, totalFilings: 23 },
        { authority: 'NBR (Bahrain)', jurisdiction: 'Bahrain', score: 100.0, filingsOnTime: 18, totalFilings: 18 },
        { authority: 'OTA (Oman)', jurisdiction: 'Oman', score: 98.0, filingsOnTime: 12, totalFilings: 12 },
        { authority: 'MoF (Kuwait)', jurisdiction: 'Kuwait', score: 96.5, filingsOnTime: 10, totalFilings: 11 },
      ],
      upcomingObligations,
      pendingApprovals,
      transactionRiskTrend: {
        dates: ['Oct 1', 'Oct 6', 'Oct 12', 'Oct 18', 'Oct 24', 'Oct 29'],
        verifiedVolume: [240, 310, 280, 420, 390, 510],
        flaggedVolume: [4, 6, 3, 8, 2, 3],
      },
      drillDownCatalog,
    };
  }
}
