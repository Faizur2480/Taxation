import {
  SearchFilterContext,
  SearchIndexItem,
  NaturalLanguageQueryResult,
  SearchableEntityType,
} from '../types';

export class GlobalSearchService {
  private static instance: GlobalSearchService;
  private searchIndex: Map<string, SearchIndexItem> = new Map();

  constructor() {
    this.seedCanonicalIndex();
  }

  public static getInstance(): GlobalSearchService {
    if (!GlobalSearchService.instance) {
      GlobalSearchService.instance = new GlobalSearchService();
    }
    return GlobalSearchService.instance;
  }

  private seedCanonicalIndex(): void {
    const defaultTenant = 'tnt-gcc-holding-01';

    const items: SearchIndexItem[] = [
      {
        id: 'tx-qa-501',
        type: 'TRANSACTION',
        tenantId: defaultTenant,
        entityId: 'ent-qa-01',
        jurisdiction: 'QA',
        title: 'Zurich Offshore Engineering Cross-Border Remittance',
        titleAr: 'حوالة هندسية دولية لشركة زيورخ',
        snippet: 'Foreign payment of QAR 750,000 for technical advisory subject to Qatar GTA 5% WHT.',
        amount: 750000,
        currency: 'QAR',
        tags: ['FOREIGN_PAYMENT', 'WHT_DUE', 'TECHNICAL_SERVICES', 'HIGH_VALUE'],
        metadata: { isRelatedParty: false, requiresTaxReview: true, status: 'FLAGGED' },
        createdAt: '2026-03-01T10:00:00Z',
      },
      {
        id: 'tx-sa-801',
        type: 'TRANSACTION',
        tenantId: defaultTenant,
        entityId: 'ent-sa-01',
        jurisdiction: 'SA',
        title: 'Intercompany Management Services Payment',
        titleAr: 'سداد رسوم خدمات إدارية بين الشركات الشقيقة',
        snippet: 'SAR 1,200,000 related-party transfer pricing fee from Saudi CJSC to UAE HQ.',
        amount: 1200000,
        currency: 'SAR',
        tags: ['RELATED_PARTY', 'TRANSFER_PRICING', 'ZATCA_REVIEW'],
        metadata: { isRelatedParty: true, requiresTaxReview: true, status: 'PENDING_APPROVAL' },
        createdAt: '2026-03-02T11:30:00Z',
      },
      {
        id: 'cnt-ae-301',
        type: 'CONTRACT',
        tenantId: defaultTenant,
        entityId: 'ent-ae-01',
        jurisdiction: 'AE',
        title: 'Master Cloud Infrastructure Agreement (Dublin Ireland)',
        titleAr: 'عقد البنية التحتية السحابية الرئيسية',
        snippet: 'Expiring in 45 days. Gross-up clause present. Subject to UAE FTA Reverse Charge Mechanism.',
        amount: 300000,
        currency: 'AED',
        tags: ['CONTRACT', 'EXPIRING_SOON', 'REVERSE_CHARGE', 'GROSS_UP'],
        metadata: { daysToExpire: 45, requiresTaxReview: false },
        createdAt: '2026-01-15T09:00:00Z',
      },
      {
        id: 'rsk-bh-901',
        type: 'RISK',
        tenantId: defaultTenant,
        entityId: 'ent-bh-01',
        jurisdiction: 'BH',
        title: 'Bahrain NBR 10% VAT Reverse Charge Exposure on IT Procurement',
        titleAr: 'تعرض لضريبة القيمة المضافة 10% في البحرين',
        snippet: 'Input tax apportionment risk detected under Decree-Law No. 40 of 2018.',
        amount: 15000,
        currency: 'BHD',
        tags: ['RISK', 'VAT_EXPOSURE', 'NBR'],
        metadata: { severity: 'HIGH', requiresTaxReview: true },
        createdAt: '2026-02-20T14:00:00Z',
      },
      {
        id: 'rule-qa-wht-01',
        type: 'TAX_RULE',
        tenantId: defaultTenant,
        jurisdiction: 'QA',
        title: 'Qatar Law No. 24 of 2018 (Article 11 - 5% WHT on Services)',
        titleAr: 'قانون الضريبة على الدخل رقم 24 لسنة 2018 (استقطاع 5%)',
        snippet: 'Statutory 5% withholding tax on technical and management services provided by non-residents without PE.',
        tags: ['STATUTORY_RULE', 'WHT', 'GTA'],
        metadata: { version: '1.0.0', isPublished: true },
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    for (const item of items) {
      this.searchIndex.set(item.id, item);
    }
  }

  /**
   * Natural language query parser and search execution with multi-tenant & RBAC scoping.
   */
  public searchNaturalLanguage(query: string, context: SearchFilterContext): NaturalLanguageQueryResult {
    const startTime = Date.now();
    const q = query.toLowerCase().trim();

    let parsedIntent: NaturalLanguageQueryResult['parsedIntent'] = 'GENERAL';
    const extractedFilters: NaturalLanguageQueryResult['extractedFilters'] = {};

    // 1. Natural Language Intent & Filter Extraction
    if (q.includes('foreign payment') || q.includes('above') || q.includes('qar') || q.includes('sar') || q.includes('aed')) {
      parsedIntent = 'FILTER_PAYMENTS';
      const numMatch = q.match(/(\d+[\d,]*)/);
      if (numMatch) {
        extractedFilters.minAmount = parseInt(numMatch[1].replace(/,/g, ''), 10);
      }
      if (q.includes('qar')) extractedFilters.currency = 'QAR';
      if (q.includes('sar')) extractedFilters.currency = 'SAR';
      if (q.includes('aed')) extractedFilters.currency = 'AED';
    } else if (q.includes('related-party') || q.includes('related party') || q.includes('intercompany')) {
      parsedIntent = 'FILTER_RELATED_PARTY';
      extractedFilters.isRelatedParty = true;
    } else if (q.includes('expiring') || q.includes('contracts')) {
      parsedIntent = 'EXPIRING_CONTRACTS';
      const daysMatch = q.match(/(\d+)\s*days/);
      if (daysMatch) {
        extractedFilters.daysToExpire = parseInt(daysMatch[1], 10);
      }
    } else if (q.includes('tax review') || q.includes('flagged') || q.includes('review')) {
      parsedIntent = 'PENDING_TAX_REVIEWS';
      extractedFilters.status = 'FLAGGED';
    }

    // 2. Multi-tenant & Security Filter
    let candidates = Array.from(this.searchIndex.values()).filter((item) => {
      // Must match tenant
      if (item.tenantId !== context.tenantId) return false;

      // Jurisdiction isolation if scoped
      if (context.effectiveJurisdiction !== 'ALL' && item.jurisdiction !== context.effectiveJurisdiction) {
        return false;
      }

      // Entity restriction if specified
      if (context.assignedEntityIds && item.entityId && !context.assignedEntityIds.includes(item.entityId)) {
        return false;
      }

      return true;
    });

    // 3. Apply Extracted Intent Filters
    if (extractedFilters.minAmount) {
      candidates = candidates.filter((item) => (item.amount || 0) >= extractedFilters.minAmount!);
    }
    if (extractedFilters.currency) {
      candidates = candidates.filter((item) => item.currency === extractedFilters.currency);
    }
    if (extractedFilters.isRelatedParty !== undefined) {
      candidates = candidates.filter((item) => item.metadata?.isRelatedParty === true);
    }
    if (extractedFilters.daysToExpire !== undefined) {
      candidates = candidates.filter((item) => (item.metadata?.daysToExpire || 999) <= extractedFilters.daysToExpire!);
    }
    if (extractedFilters.status) {
      candidates = candidates.filter((item) => item.metadata?.requiresTaxReview === true || item.metadata?.status === 'FLAGGED');
    }

    // 4. Keyword Fallback Scoring if General Query
    if (parsedIntent === 'GENERAL' && q.length > 0) {
      const terms = q.split(' ');
      candidates = candidates.filter((item) =>
        terms.some(
          (t) =>
            item.title.toLowerCase().includes(t) ||
            item.snippet.toLowerCase().includes(t) ||
            item.tags.some((tag) => tag.toLowerCase().includes(t))
        )
      );
    }

    return {
      parsedIntent,
      extractedFilters,
      totalHits: candidates.length,
      items: candidates,
      executionTimeMs: Date.now() - startTime,
    };
  }

  public indexItem(item: SearchIndexItem): void {
    this.searchIndex.set(item.id, item);
  }
}
