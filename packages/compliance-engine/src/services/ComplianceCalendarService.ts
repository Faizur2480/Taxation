import {
  ComplianceObligationItem,
  ComplianceCalendarSummary,
  ComplianceTaskStatus,
} from '../types';
import { GCCJurisdiction } from '../../../types/src';

export class ComplianceCalendarService {
  private static instance: ComplianceCalendarService;
  private obligationsStore: Map<string, ComplianceObligationItem> = new Map();

  constructor() {
    this.seedCanonicalObligations();
  }

  public static getInstance(): ComplianceCalendarService {
    if (!ComplianceCalendarService.instance) {
      ComplianceCalendarService.instance = new ComplianceCalendarService();
    }
    return ComplianceCalendarService.instance;
  }

  private seedCanonicalObligations(): void {
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const now = new Date();
    const currentYear = now.getFullYear();

    const canonicalTemplates: Array<{
      jurisdiction: GCCJurisdiction;
      entityId: string;
      entityName: string;
      taxType: any;
      frequency: any;
      titleEn: string;
      titleAr: string;
      descriptionEn: string;
      daysOffset: number;
      estimatedLiability: number;
      currency: string;
      authority: string;
      portalUrl: string;
      requiredDocs: string[];
    }> = [
      // Qatar: WHT remittance (e.g. in 3 days - this week)
      {
        jurisdiction: 'QA',
        entityId: 'e0000000-0000-0000-0000-000000000001',
        entityName: 'GCC Trading & Services W.L.L. (Qatar)',
        taxType: 'WHT_REMITTANCE',
        frequency: 'MONTHLY',
        titleEn: 'Qatar GTA Monthly Form WHT-01 Remittance',
        titleAr: 'إقرار وتوريد استقطاع الضريبة الشهري - قطر',
        descriptionEn: 'Mandatory 5% Withholding Tax remittance for foreign technical and royalty service payments via Dhareeba.',
        daysOffset: 3,
        estimatedLiability: 45000,
        currency: 'QAR',
        authority: 'General Tax Authority (GTA)',
        portalUrl: 'https://dhareeba.gov.qa',
        requiredDocs: ['WHT Form 01 Schedule', 'Bank Payment Voucher', 'Foreign Vendor Invoices'],
      },
      // UAE: VAT quarterly return (in 18 days - this month)
      {
        jurisdiction: 'AE',
        entityId: 'e0000000-0000-0000-0000-000000000002',
        entityName: 'GCC Tech Solutions FZ-LLC (DIFC / ADGM)',
        taxType: 'VAT_RETURN',
        frequency: 'QUARTERLY',
        titleEn: 'UAE FTA VAT Form 201 Quarterly Filing',
        titleAr: 'إقرار ضريبة القيمة المضافة الربع سنوي - الإمارات',
        descriptionEn: 'Electronic submission of standard 5% VAT return including Box 3 Reverse Charge on EmaraTax.',
        daysOffset: 18,
        estimatedLiability: 125000,
        currency: 'AED',
        authority: 'Federal Tax Authority (FTA)',
        portalUrl: 'https://tax.gov.ae',
        requiredDocs: ['Sales Ledger & Tax Invoices', 'Purchase Daybook with Customs Bayan', 'Reverse Charge Reconciliation'],
      },
      // Saudi Arabia: ZATCA VAT monthly (in 28 days - this month)
      {
        jurisdiction: 'SA',
        entityId: 'e0000000-0000-0000-0000-000000000003',
        entityName: 'GCC Operations Saudi Closed Joint Stock Co.',
        taxType: 'VAT_RETURN',
        frequency: 'MONTHLY',
        titleEn: 'Saudi ZATCA Monthly 15% VAT Return',
        titleAr: 'إقرار ضريبة القيمة المضافة الشهري 15% - السعودية',
        descriptionEn: 'Monthly VAT return filing with ZATCA ERAD portal for revenue > SAR 40M.',
        daysOffset: 28,
        estimatedLiability: 280000,
        currency: 'SAR',
        authority: 'Zakat, Tax and Customs Authority (ZATCA)',
        portalUrl: 'https://zatca.gov.sa',
        requiredDocs: ['ZATCA Cryptographic E-Invoice XML Archive', 'Customs SADAD Receipts'],
      },
      // Saudi Arabia: Annual Zakat & CIT Return (in 65 days - upcoming)
      {
        jurisdiction: 'SA',
        entityId: 'e0000000-0000-0000-0000-000000000003',
        entityName: 'GCC Operations Saudi Closed Joint Stock Co.',
        taxType: 'ZAKAT_DECLARATION',
        frequency: 'ANNUAL',
        titleEn: 'Saudi ZATCA Annual Zakat & Corporate Income Tax Declaration',
        titleAr: 'الإقرار السنوي للزكاة وضريبة الدخل - هيئة الزكاة والضريبة والجمارك',
        descriptionEn: 'Annual Zakat and CIT filing with audited financial statements under Ministerial Resolution No. 2216.',
        daysOffset: 65,
        estimatedLiability: 450000,
        currency: 'SAR',
        authority: 'ZATCA Direct Tax Department',
        portalUrl: 'https://zatca.gov.sa',
        requiredDocs: ['Audited Financial Statements (SOCPA Certified)', 'Zakat Base Working Papers', 'Transfer Pricing Disclosure Form'],
      },
      // Kuwait: Annual MoF Tax Retention Clearance (in 95 days - upcoming)
      {
        jurisdiction: 'KW',
        entityId: 'e0000000-0000-0000-0000-000000000006',
        entityName: 'GCC Logistics Kuwait K.S.C.',
        taxType: 'TAX_CARD_RENEWAL',
        frequency: 'ANNUAL',
        titleEn: 'Kuwait MoF Form 110 Tax Clearance Certificate Application',
        titleAr: 'طلب شهادة براءة الذمة الضريبية - وزارة المالية الكويتية',
        descriptionEn: 'Annual filing to release 5% contract retention funds under Law No. 2 of 2008.',
        daysOffset: 95,
        estimatedLiability: 15000,
        currency: 'KWD',
        authority: 'Kuwait Ministry of Finance (MoF)',
        portalUrl: 'https://mof.gov.kw',
        requiredDocs: ['Subcontractor Settlement Ledger', 'Withholding Retention Summary'],
      },
    ];

    for (let i = 0; i < canonicalTemplates.length; i++) {
      const t = canonicalTemplates[i];
      const targetDate = new Date(now.getTime() + t.daysOffset * 24 * 60 * 60 * 1000);
      const daysRemaining = t.daysOffset;

      let status: ComplianceTaskStatus = 'UPCOMING';
      if (daysRemaining < 0) status = 'OVERDUE';
      else if (daysRemaining <= 7) status = 'DUE_SOON';
      else if (daysRemaining <= 14) status = 'ACTION_REQUIRED';

      const taskId = `task-comp-${t.jurisdiction.toLowerCase()}-${i + 1}`;
      this.obligationsStore.set(taskId, {
        taskId,
        tenantId,
        entityId: t.entityId,
        entityName: t.entityName,
        jurisdiction: t.jurisdiction,
        taxType: t.taxType,
        frequency: t.frequency,
        titleEn: t.titleEn,
        titleAr: t.titleAr,
        descriptionEn: t.descriptionEn,
        statutoryDeadline: targetDate.toISOString().substring(0, 10),
        daysRemaining,
        status,
        estimatedLiabilityAmount: t.estimatedLiability,
        currency: t.currency,
        ownerName: 'Practice Tax Senior',
        ownerRole: 'TAX_MANAGER',
        requiredDocumentTypes: t.requiredDocs,
        reminderMilestonesDays: [90, 60, 30, 14, 7, 1],
        statutoryAuthority: t.authority,
        authorityPortalUrl: t.portalUrl,
      });
    }
  }

  public getCalendarSummary(filters?: {
    tenantId?: string;
    jurisdiction?: GCCJurisdiction | 'ALL';
    month?: string; // YYYY-MM
    referenceDateUtc?: string; // Optional YYYY-MM-DD for deterministic overdue evaluation
  }): ComplianceCalendarSummary {
    let items = Array.from(this.obligationsStore.values());

    if (filters?.tenantId) {
      items = items.filter((o) => o.tenantId === filters.tenantId);
    }
    if (filters?.jurisdiction && filters.jurisdiction !== 'ALL') {
      items = items.filter((o) => o.jurisdiction === filters.jurisdiction);
    }
    if (filters?.month) {
      items = items.filter((o) => o.statutoryDeadline.startsWith(filters.month!));
    }

    const refParsed = filters?.referenceDateUtc
      ? Date.parse(`${filters.referenceDateUtc}T00:00:00Z`)
      : Number.NaN;
    const todayUtcMs = Number.isNaN(refParsed)
      ? Date.UTC(
          new Date().getUTCFullYear(),
          new Date().getUTCMonth(),
          new Date().getUTCDate()
        )
      : refParsed;
    const enriched = items.map((o) => {
      const parsed = Date.parse(`${o.statutoryDeadline}T00:00:00Z`);
      const daysRemaining = Number.isNaN(parsed)
        ? o.daysRemaining
        : Math.round((parsed - todayUtcMs) / 86_400_000);
      const status: ComplianceTaskStatus =
        o.status === 'FILED'
          ? 'FILED'
          : daysRemaining < 0
            ? 'OVERDUE'
            : daysRemaining <= 7
              ? 'DUE_SOON'
              : daysRemaining <= 14
                ? 'ACTION_REQUIRED'
                : 'UPCOMING';
      return { ...o, daysRemaining, status };
    });

    const overdueCount = enriched.filter((o) => o.status === 'OVERDUE').length;
    const dueWithin7DaysCount = enriched.filter((o) => o.status !== 'FILED' && o.daysRemaining >= 0 && o.daysRemaining <= 7).length;

    const totalsByCurrency: Record<string, number> = {};
    for (const curr of enriched) {
      if (curr.estimatedLiabilityAmount === null || curr.estimatedLiabilityAmount === undefined) continue;
      if (!Number.isFinite(curr.estimatedLiabilityAmount)) continue;
      const code = (curr.currency || '').trim().toUpperCase();
      if (!code) continue;
      totalsByCurrency[code] = (totalsByCurrency[code] || 0) + curr.estimatedLiabilityAmount;
    }
    const currencies = Object.keys(totalsByCurrency);
    const currency: string | null = currencies.length === 1 ? currencies[0] : null;
    const totalEstimatedLiability: number | null = currency ? totalsByCurrency[currency] : null;

    return {
      tenantId: filters?.tenantId || 'a0000000-0000-0000-0000-000000000001',
      jurisdiction: filters?.jurisdiction || 'ALL',
      currentMonth: filters?.month || new Date().toISOString().substring(0, 7),
      totalObligations: enriched.length,
      overdueCount,
      dueWithin7DaysCount,
      totalEstimatedLiability,
      totalsByCurrency,
      currency,
      obligations: enriched.sort((a, b) => a.statutoryDeadline.localeCompare(b.statutoryDeadline)),
    };
  }

  public getMobileCalendarView(
    jurisdiction?: GCCJurisdiction | 'ALL',
    referenceDateUtc?: string
  ): {
    overdue: ComplianceObligationItem[];
    today: ComplianceObligationItem[];
    thisWeek: ComplianceObligationItem[];
    thisMonth: ComplianceObligationItem[];
    upcoming: ComplianceObligationItem[];
  } {
    const all = this.getCalendarSummary({ jurisdiction, referenceDateUtc }).obligations;

    return {
      overdue: all.filter((o) => o.status === 'OVERDUE'),
      today: all.filter((o) => o.status !== 'FILED' && o.daysRemaining === 0),
      thisWeek: all.filter((o) => o.daysRemaining > 0 && o.daysRemaining <= 7),
      thisMonth: all.filter((o) => o.daysRemaining > 7 && o.daysRemaining <= 30),
      upcoming: all.filter((o) => o.daysRemaining > 30),
    };
  }

  public completeObligation(taskId: string, filingRef: string): ComplianceObligationItem {
    const task = this.obligationsStore.get(taskId);
    if (!task) {
      throw new Error(`Compliance task '${taskId}' not found.`);
    }

    task.status = 'FILED';
    task.completedAt = new Date().toISOString();
    task.filingConfirmationRef = filingRef;
    this.obligationsStore.set(taskId, task);
    return task;
  }
}
