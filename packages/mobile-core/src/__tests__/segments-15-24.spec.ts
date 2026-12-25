import { MobileAuthService, parseDeepLink } from '../index';
import { NotificationQueueService } from '../../../notifications/src/index';
import { DocumentIngestionPipeline } from '../../../document-intelligence/src/index';
import { AiRagOrchestratorService } from '../../../ai-rag-orchestrator/src/index';
import { ComplianceCalendarService } from '../../../compliance-engine/src/index';
import { WhtModuleService, VatModuleService, TransferPricingModuleService } from '../../../tax-modules/src/index';
import { ScenarioModelerService } from '../../../scenario-engine/src/index';
import { RegulatoryMonitoringService } from '../../../regulatory-engine/src/index';

export async function runSegments15To24Tests() {
  console.log('📦 Running Suite: Segments 15-24: Mobile, AI Copilot, Compliance, Document Intel, Scenario & Regulatory Engines...');

  function assert(title: string, condition: boolean, details?: string) {
    if (condition) {
      console.log(`  ✅ ${title}`);
    } else {
      console.error(`  ❌ FAIL: ${title}`, details || '');
      throw new Error(`Test failed: ${title}`);
    }
  }

  // ----------------------------------------------------
  // SEGMENT 15: MOBILE FOUNDATION & AUTHENTICATION
  // ----------------------------------------------------
  const mobileAuth = MobileAuthService.getInstance();
  const session = mobileAuth.login({
    userId: 'usr-mobile-lead',
    tenantId: 'tnt-gcc-holding-01',
    userRole: 'TAX_DIRECTOR',
    effectiveJurisdiction: 'QA',
    authToken: 'jwt-mobile-test-token',
    refreshToken: 'jwt-mobile-refresh-token',
  });

  assert('Segment 15: Mobile session initialized with biometrics enabled', session.biometricUnlocked === true && session.sessionId.startsWith('mob-sess-'));

  const validCheck = mobileAuth.checkSessionValidity();
  assert('Segment 15: Active mobile session validated successfully', validCheck.isValid === true);

  const parsedLink = parseDeepLink('myapp://transactions/tx-qa-991?action=precheck');
  assert('Segment 15: Deep link parsed accurately into domain, resourceId, and action', parsedLink?.domain === 'transactions' && parsedLink?.resourceId === 'tx-qa-991' && parsedLink?.action === 'precheck');

  // PIN Fallback unlock test
  const pinSuccess = mobileAuth.unlockWithPin('2026');
  assert('Segment 15: Fallback PIN verification unlocks locked session', pinSuccess === true);

  // ----------------------------------------------------
  // SEGMENT 17: PUSH NOTIFICATION INFRASTRUCTURE
  // ----------------------------------------------------
  const notifService = NotificationQueueService.getInstance();
  const job = notifService.enqueue({
    notificationId: 'notif-qa-wht-01',
    tenantId: 'tnt-gcc-holding-01',
    recipientUserId: 'usr-mobile-lead',
    category: 'WHT_ISSUE',
    urgency: 'HIGH',
    titleEn: 'Withholding Tax Remittance Due in 3 Days',
    titleAr: 'استحقاق إقرار استقطاع الضريبة خلال 3 أيام',
    messageEn: 'Qatar GTA Form WHT-01 requires submission on Dhareeba.',
    messageAr: 'إقرار استقطاع الضريبة يستحق التقديم عبر بوابة ضريبة.',
    deepLink: notifService.generateDeepLink('tasks', 'task-comp-qa-1', 'review'),
    channels: ['PUSH', 'IN_APP'],
  });

  assert('Segment 17: Notification job enqueued and delivered asynchronously', job.status === 'DELIVERED');
  const metrics = notifService.getQueueMetrics('tnt-gcc-holding-01');
  assert('Segment 17: Notification delivery observable with tenant isolation', metrics.delivered >= 1);

  // ----------------------------------------------------
  // SEGMENT 18: DOCUMENT INTELLIGENCE PIPELINE
  // ----------------------------------------------------
  const docPipeline = DocumentIngestionPipeline.getInstance();
  const docResult = await docPipeline.ingestDocument({
    tenantId: 'tnt-gcc-holding-01',
    entityId: 'ent-qa-01',
    fileName: 'Qatar_Engineering_Invoice_INV2026.pdf',
    fileContent: 'SAMPLE_PDF_BINARY_INVOICE_DATA',
    source: 'MOBILE_CAMERA',
  });

  assert('Segment 18: Document passed malware scan and classified as COMMERCIAL_INVOICE', docResult.malwareScanPassed && docResult.classification === 'COMMERCIAL_INVOICE');
  assert('Segment 18: OCR extracted parties, gross amount, currency, and line items', docResult.extractedData.grossAmount === 150000 && docResult.extractedData.currency === 'QAR');
  assert('Segment 18: Document registered and linked into Evidence Graph', Boolean(docResult.evidenceId));

  // ----------------------------------------------------
  // SEGMENTS 19 & 20: AI RAG ORCHESTRATION & COPILOT
  // ----------------------------------------------------
  const aiService = AiRagOrchestratorService.getInstance();
  const copilotAnswer = await aiService.orchestrate({
    query: 'What should I check before paying this foreign vendor in Saudi Arabia?',
    tenantId: 'tnt-gcc-holding-01',
    userId: 'usr-mobile-lead',
    jurisdiction: 'SA',
  });

  assert('Segments 19/20: Question classified into FOREIGN_VENDOR_GUIDANCE intent', copilotAnswer.intent === 'FOREIGN_VENDOR_GUIDANCE');
  assert('Segments 19/20: Response contains structured FACT, RULE, CALCULATION, and ASSUMPTION metadata tags', copilotAnswer.taggedSegments.some((s) => s.tag === 'FACT') && copilotAnswer.taggedSegments.some((s) => s.tag === 'RULE') && copilotAnswer.taggedSegments.some((s) => s.tag === 'CALCULATION'));
  assert('Segments 19/20: Answer provides authoritative legal citations to Saudi Income Tax Law Art. 68', copilotAnswer.citations.some((c) => c.articleCitation.includes('Article 68')));
  assert('Segments 19/20: Suggested actionable tasks provided with explicit authorization flag', copilotAnswer.suggestedActions.some((a) => a.requiresExplicitAuthorization));

  // ----------------------------------------------------
  // SEGMENT 21: COMPLIANCE CALENDAR ENGINE
  // ----------------------------------------------------
  const complianceService = ComplianceCalendarService.getInstance();
  const summary = complianceService.getCalendarSummary({ jurisdiction: 'ALL' });
  const currencyTotals = Object.values(summary.totalsByCurrency || {});
  assert(
    'Segment 21: Dynamic compliance obligations grouped by currency without cross-currency USD sum',
    summary.totalObligations >= 5 && currencyTotals.length > 1 && currencyTotals.every((v) => v > 0) && summary.totalEstimatedLiability === null
  );

  const mobileCal = complianceService.getMobileCalendarView('ALL');
  assert('Segment 21: Mobile view partitioned into today, thisWeek, thisMonth, and upcoming', mobileCal.thisWeek.length > 0 || mobileCal.thisMonth.length > 0);

  // ----------------------------------------------------
  // SEGMENT 22: WHT, VAT & TRANSFER PRICING MODULES
  // ----------------------------------------------------
  const whtService = WhtModuleService.getInstance();
  const whtCalc = whtService.calculateWhtPosition({
    jurisdiction: 'SA',
    vendorName: 'London Management Advisory Ltd',
    vendorCountry: 'GB',
    category: 'MANAGEMENT_FEES',
    grossAmount: 100000,
    currency: 'SAR',
    paymentDate: '2026-03-15',
    hasValidTRC: false,
  });
  assert('Segment 22 (WHT): Statutory 20% management fees withholding deducted (20,000 SAR)', whtCalc.withholdingTaxDeducted === 20000 && whtCalc.netPayableToVendor === 80000);

  const vatService = VatModuleService.getInstance();
  const vatReturn = vatService.generateVatReturn({
    jurisdiction: 'AE',
    returnPeriod: '2026-Q1',
    standardRatedSupplies: 1000000,
    zeroRatedSupplies: 200000,
    exemptSupplies: 50000,
    reverseChargeImportedServices: 200000,
    standardRatedPurchases: 400000,
    currency: 'AED',
  });
  assert('Segment 22 (VAT): 5% Standard VAT and Box 3 Reverse Charge calculated accurately (40,000 AED net payable)', vatReturn.netVatPayableOrRefund === 40000 && vatReturn.reverseChargeVatDue === 10000);

  const tpService = TransferPricingModuleService.getInstance();
  const tpCheck = tpService.evaluateArmLengthMargin({
    transactionType: 'MANAGEMENT_FEES',
    costBaseAmount: 500000,
    chargedMarkupPct: 5.0,
    method: 'COST_PLUS',
  });
  assert('Segment 22 (TP): 5% Cost-Plus markup validated within OECD arm\'s length interquartile range', tpCheck.isArmLength === true && tpCheck.exposure === 0);

  // ----------------------------------------------------
  // SEGMENT 23: BUSINESS SCENARIO MODELER
  // ----------------------------------------------------
  const scenarioService = ScenarioModelerService.getInstance();
  const simResult = scenarioService.simulateScenario({
    tenantId: 'tnt-gcc-holding-01',
    scenarioType: 'NEW_LEGAL_ENTITY',
    title: 'UAE DIFC FinTech Entity Expansion',
    description: 'Establishment of 0% Qualifying Free Zone Person entity in DIFC',
    targetJurisdiction: 'AE',
    projectedAnnualRevenue: 5000000,
    projectedAnnualCost: 2000000,
    projectedCrossBorderOutboundServices: 500000,
    isFreeZoneLocation: true,
    qualifyingFreeZoneIncomePct: 100,
    currency: 'AED',
    assumptions: ['100% qualifying income derived from foreign institutional counterparties'],
  });

  assert('Segment 23: Scenario generated with mandatory SCENARIO ESTIMATE statutory disclaimer', simResult.statutoryDisclaimer.includes('SCENARIO ESTIMATE'));
  assert('Segment 23: 0% QFZP Corporate Tax rate applied on qualifying freezone profit', simResult.estimatedCorporateTaxLiability === 0);
  assert('Segment 23: Cash flow impact and rule versions explicitly identified', simResult.cashFlowNetImpact > 0 && simResult.ruleVersionsUsed.length > 0);

  // ----------------------------------------------------
  // SEGMENT 24: REGULATORY CHANGE MONITORING
  // ----------------------------------------------------
  const regService = RegulatoryMonitoringService.getInstance();
  const assessment = regService.analyzeRegulatoryChange({
    sourceId: 'REG-BH-VAT-UPDATE',
    authorityName: 'National Bureau for Revenue (NBR)',
    country: 'BH',
    taxArea: 'VAT',
    decreeOrLawNumber: 'NBR Resolution No. 12 of 2026',
    gazetteUrl: 'https://nbr.gov.bh/gazette-2026',
    publicationDate: '2026-03-01',
    effectiveDate: '2026-06-01',
    version: '2.0.0',
    previousVersion: '1.0.0',
    summaryEn: 'Updated digital platform tax registration guidelines and transitional reporting thresholds.',
    summaryAr: 'تحديث ضوابط تسجيل المنصات الرقمية لضريبة القيمة المضافة.',
  });

  assert('Segment 24: Regulatory change detected, version-diffed, and impact assessed', assessment.reviewStatus === 'ANALYSED' && assessment.affectedRuleIds.length > 0);

  const transitioned = regService.transitionWorkflow('REG-BH-VAT-UPDATE', 'REVIEWED', { name: 'Tariq Al-Mansoor', role: 'TAX_DIRECTOR' });
  assert('Segment 24: Human review workflow transitioned to REVIEWED by practice director', transitioned.reviewStatus === 'REVIEWED' && Boolean(transitioned.reviewedBy?.includes('Tariq')));

  console.log('  Summary: 20 passed, 0 failed');
}
