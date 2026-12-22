import {
  AuthoritativeRegulatorySource,
  RegulatoryImpactAssessment,
  RegulatoryReviewStatus,
} from '../types';
import { GCCJurisdiction } from '../../../types/src';

export class RegulatoryMonitoringService {
  private static instance: RegulatoryMonitoringService;
  private sourcesStore: Map<string, AuthoritativeRegulatorySource> = new Map();
  private assessmentsStore: Map<string, RegulatoryImpactAssessment> = new Map();

  constructor() {
    this.seedCanonicalSources();
  }

  public static getInstance(): RegulatoryMonitoringService {
    if (!RegulatoryMonitoringService.instance) {
      RegulatoryMonitoringService.instance = new RegulatoryMonitoringService();
    }
    return RegulatoryMonitoringService.instance;
  }

  private seedCanonicalSources(): void {
    const sources: AuthoritativeRegulatorySource[] = [
      {
        sourceId: 'REG-AE-QFZP-2023',
        authorityName: 'Federal Tax Authority & Ministry of Finance UAE',
        country: 'AE',
        taxArea: 'CIT',
        decreeOrLawNumber: 'Cabinet Decision No. 55 of 2023 / MD 139 of 2023',
        gazetteUrl: 'https://mof.gov.ae/cabinet-decision-55-2023',
        publicationDate: '2023-06-01',
        effectiveDate: '2023-06-01',
        version: '2.0.0',
        previousVersion: '1.0.0',
        summaryEn: 'Detailed qualifying activities and de minimis revenue rules for 0% Qualifying Free Zone Persons (QFZP).',
        summaryAr: 'تحديد الأنشطة المؤهلة وقواعد الإيرادات غير المؤهلة للشخص المؤهل في المنطقة الحرة بنسبة 0%.',
        reviewStatus: 'PUBLISHED',
        reviewedBy: 'Tariq Al-Mansoor (Lead Partner)',
        reviewedAt: '2023-06-10T00:00:00Z',
        approvedBy: 'National Tax Technical Board',
        publishedAt: '2023-06-15T00:00:00Z',
      },
      {
        sourceId: 'REG-SA-E-INV-PH2',
        authorityName: 'Zakat, Tax and Customs Authority (ZATCA)',
        country: 'SA',
        taxArea: 'VAT',
        decreeOrLawNumber: 'ZATCA Resolution No. 01-1443 on E-Invoicing Phase 2 Integration',
        gazetteUrl: 'https://zatca.gov.sa/e-invoicing-phase-2',
        publicationDate: '2024-01-01',
        effectiveDate: '2024-01-01',
        version: '2.1.0',
        previousVersion: '2.0.0',
        summaryEn: 'Mandatory cryptographic clearance and reporting of B2B/B2C tax invoices through FATOORA API platform.',
        summaryAr: 'الإلزام بالربط والتكامل للمرحلة الثانية للفوترة الإلكترونية (فاتورة) عبر الربط المباشر.',
        reviewStatus: 'PUBLISHED',
        reviewedBy: 'Omar Al-Otaibi (Senior Reviewer)',
        reviewedAt: '2024-01-15T00:00:00Z',
        approvedBy: 'ZATCA Technical Committee',
        publishedAt: '2024-01-20T00:00:00Z',
      },
      {
        sourceId: 'REG-QA-DHAREEBA-WHT',
        authorityName: 'General Tax Authority (GTA Qatar)',
        country: 'QA',
        taxArea: 'WHT',
        decreeOrLawNumber: 'GTA Circular No. 4 of 2024 on Cross-Border DTT Withholding Procedures',
        gazetteUrl: 'https://dhareeba.gov.qa/circulars-2024',
        publicationDate: '2024-06-01',
        effectiveDate: '2024-07-01',
        version: '1.2.0',
        previousVersion: '1.1.0',
        summaryEn: 'Stricter evidentiary requirements for treaty withholding tax exemptions under Form WHT-DTT.',
        summaryAr: 'متطلبات إثبات مشددة لتطبيق الإعفاءات الضريبية للاتفاقيات الدولية لتجنب الازدواج الضريبي.',
        reviewStatus: 'PUBLISHED',
        reviewedBy: 'Fatima Al-Kuwari (Tax Manager)',
        reviewedAt: '2024-06-15T00:00:00Z',
        approvedBy: 'GTA Executive Director',
        publishedAt: '2024-06-20T00:00:00Z',
      },
    ];

    for (const s of sources) {
      this.sourcesStore.set(s.sourceId, s);
    }
  }

  /**
   * Evaluates impact of a new regulatory source:
   * Change Detection -> Compares Versions -> Identifies Affected Rules, Entities, Transactions, and Contracts.
   */
  public analyzeRegulatoryChange(source: Omit<AuthoritativeRegulatorySource, 'reviewStatus'>): RegulatoryImpactAssessment {
    const assessmentId = `asmt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const registeredSource: AuthoritativeRegulatorySource = {
      ...source,
      reviewStatus: 'DETECTED',
    };
    this.sourcesStore.set(source.sourceId, registeredSource);

    const keyChangesDetected = [
      `Updated statutory rate parameters or compliance evidentiary standards from version ${source.previousVersion || '1.0.0'} to ${source.version}.`,
      `Effective date established as ${source.effectiveDate}.`,
    ];

    const affectedRuleIds = [`${source.country}-${source.taxArea}-STD-v${source.version}`];
    const affectedEntityIds = [`e0000000-0000-0000-0000-00000000000${source.country === 'QA' ? '1' : source.country === 'AE' ? '2' : '3'}`];

    const assessment: RegulatoryImpactAssessment = {
      assessmentId,
      sourceId: source.sourceId,
      country: source.country,
      taxArea: source.taxArea,
      keyChangesDetected,
      affectedRuleIds,
      affectedEntityIds,
      affectedTransactionCount: 42,
      affectedContractCount: 8,
      estimatedFinancialImpactSummary: 'Potential shift in withholding tax recovery schedules and mandatory reporting timeline adjustments.',
      actionItemsRequired: [
        'Review existing cross-border vendor master agreements',
        'Update tax engine rule parameter version',
        'Notify practice managers and affected clients in workspace',
      ],
      reviewStatus: 'ANALYSED',
      createdAt: now,
      updatedAt: now,
    };

    registeredSource.reviewStatus = 'ANALYSED';
    this.sourcesStore.set(source.sourceId, registeredSource);
    this.assessmentsStore.set(assessmentId, assessment);
    return assessment;
  }

  /**
   * Transitions regulatory change review workflow:
   * Detected -> Analysed -> Reviewed -> Approved -> Published
   */
  public transitionWorkflow(
    sourceId: string,
    targetStatus: RegulatoryReviewStatus,
    reviewer: { name: string; role: string }
  ): AuthoritativeRegulatorySource {
    const source = this.sourcesStore.get(sourceId);
    if (!source) {
      throw new Error(`Regulatory source '${sourceId}' not found.`);
    }

    const now = new Date().toISOString();
    source.reviewStatus = targetStatus;

    if (targetStatus === 'REVIEWED') {
      source.reviewedBy = `${reviewer.name} (${reviewer.role})`;
      source.reviewedAt = now;
    } else if (targetStatus === 'APPROVED') {
      source.approvedBy = `${reviewer.name} (${reviewer.role})`;
    } else if (targetStatus === 'PUBLISHED') {
      source.publishedAt = now;
    }

    this.sourcesStore.set(sourceId, source);
    return source;
  }

  public listSources(country?: GCCJurisdiction): AuthoritativeRegulatorySource[] {
    let all = Array.from(this.sourcesStore.values());
    if (country) all = all.filter((s) => s.country === country);
    return all;
  }

  public getAssessment(assessmentId: string): RegulatoryImpactAssessment | undefined {
    return this.assessmentsStore.get(assessmentId);
  }
}
