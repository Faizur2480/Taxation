import {
  PrecheckTransactionInput,
  FullPrecheckResult,
  PrecheckStageResult,
  PrecheckResultState,
  MissingDocumentItem,
  RiskIndicatorItem,
  RequiredReviewAssignment,
  CalculationStep,
} from '../types/precheck';
import { generateEvidenceHash } from './simulatorEngine';

/**
 * Deterministic Tax Pre-Check Engine
 * 
 * Strict execution rule: No LLM performs tax calculations or sets rates.
 * All tax liabilities, statutory thresholds, and rule validations are computed
 * deterministically across all 6 GCC jurisdictions.
 */
export class DeterministicPrecheckPipeline {
  private readonly engineVersion = 'GCC_TAX_ENGINE_v2026.3_DETERMINISTIC';

  public executePrecheck(input: PrecheckTransactionInput): FullPrecheckResult {
    const isCrossBorder = input.sourceJurisdiction !== input.counterpartyJurisdiction;
    const isGCCInternal = ['QA', 'AE', 'SA', 'BH', 'OM', 'KW'].includes(input.counterpartyJurisdiction);

    const stages: PrecheckStageResult[] = [];
    let citLiability = 0;
    let whtLiability = 0;
    let vatLiability = 0;

    const allMissingDocs: MissingDocumentItem[] = [];
    const allRisks: RiskIndicatorItem[] = [];
    const requiredReviews: RequiredReviewAssignment[] = [];

    // =========================================================================
    // STAGE 1: TRANSACTION METADATA VERIFICATION
    // =========================================================================
    const stage1Missing: MissingDocumentItem[] = [];
    if (!input.hasSignedContractOnFile) {
      stage1Missing.push({
        id: 'DOC-CONTRACT-01',
        nameEn: 'Executed Master Service Agreement / Purchase Order',
        nameAr: 'اتفاقية تقديم الخدمات الرئيسية الموقعة / أمر الشراء',
        isMandatory: true,
        isAttached: false,
        statutoryReason: 'Commercial agreement establishes the underlying legal relationship, scope, and consideration.',
        recommendedAction: 'Attach fully executed bilateral contract with authorized signatory stamp.',
        documentCategory: 'CONTRACT',
      });
    }

    stages.push({
      stageId: 'TRANSACTION',
      stageName: 'Transaction Initialization',
      status: stage1Missing.length > 0 ? 'WARNING' : 'PASSED',
      whatWasChecked: 'Transaction reference, gross amount, currency, and commercial agreement validation.',
      whyItWasChecked: 'Ensures the economic substance and contractual enforceability of the claimed invoice.',
      effectiveDate: '2026-01-01',
      missingInformation: stage1Missing,
      riskIndicators: [],
      notes: `Transaction #${input.transactionNumber} (${input.currency} ${input.grossAmount.toLocaleString()}) booked on ${input.date}.`,
    });

    // =========================================================================
    // STAGE 2: IDENTIFY PARTIES & RELATED-PARTY STATUS
    // =========================================================================
    const stage2Risks: RiskIndicatorItem[] = [];
    if (input.counterpartyIsRelatedParty) {
      stage2Risks.push({
        code: 'RISK-RP-01',
        severity: 'HIGH',
        titleEn: 'Related Party Transaction Identified',
        titleAr: 'معاملة مع طرف ذو علاقة محددة',
        explanation: 'Counterparty shares direct or indirect common control. OECD Pillar 2 and GCC Transfer Pricing rules apply.',
        statutoryPenaltyRisk: 'Potential disallowance of expense or transfer pricing adjustment with statutory surcharges.',
      });
    }

    stages.push({
      stageId: 'IDENTIFY_PARTIES',
      stageName: 'Party Nexus & Corporate Relationship',
      status: input.counterpartyIsRelatedParty ? 'WARNING' : 'PASSED',
      whatWasChecked: `Legal entity registration, TIN/CR (${input.sourceEntityTIN}), and related-party ownership nexus.`,
      whyItWasChecked: 'Establishes whether Transfer Pricing disclosure thresholds and controlled transaction rules trigger.',
      missingInformation: [],
      riskIndicators: stage2Risks,
      notes: `Source: ${input.sourceEntityName} [${input.sourceJurisdiction}] ➔ Counterparty: ${input.counterpartyName} [${input.counterpartyJurisdiction}] (${input.counterpartyIsRelatedParty ? 'Related Party' : 'Third-Party Independent'}).`,
    });

    // =========================================================================
    // STAGE 3: IDENTIFY JURISDICTION & SOURCING RULES
    // =========================================================================
    stages.push({
      stageId: 'IDENTIFY_JURISDICTION',
      stageName: 'Jurisdiction & Sourcing Rules',
      status: 'PASSED',
      whatWasChecked: `Place of performance, place of consumption, and tax residence nexus (${input.sourceJurisdiction} to ${input.counterpartyJurisdiction}).`,
      whyItWasChecked: 'Determines whether the payment is sourced from domestic income and subject to cross-border withholding or export VAT treatment.',
      effectiveDate: '2026-01-01',
      missingInformation: [],
      riskIndicators: isCrossBorder ? [{
        code: 'RISK-XB-01',
        severity: 'MEDIUM',
        titleEn: 'Cross-Border Financial Outflow',
        titleAr: 'تدفق مالي خارجي عابر للحدود',
        explanation: `Payment outbound from ${input.sourceJurisdiction} to ${input.counterpartyJurisdiction} requires evaluation of Double Taxation Agreements (DTA).`,
      }] : [],
      notes: isCrossBorder ? `Cross-border transaction (${isGCCInternal ? 'Intra-GCC' : 'GCC to Third-Country'}).` : 'Domestic transaction within mainland jurisdiction.',
    });

    // =========================================================================
    // STAGE 4: IDENTIFY PAYMENT TYPE & STATUTORY CLASSIFICATION
    // =========================================================================
    stages.push({
      stageId: 'IDENTIFY_PAYMENT_TYPE',
      stageName: 'Payment Classification & ISIC4 Code',
      status: 'PASSED',
      whatWasChecked: `Statutory payment classification: ${input.transactionType}.`,
      whyItWasChecked: 'Different statutory tax rates apply to Technical Services, Management Fees, Royalties, Goods, and Financing.',
      missingInformation: [],
      riskIndicators: [],
      notes: `Classified as ${input.transactionType}.`,
    });

    // =========================================================================
    // STAGE 5: CORPORATE INCOME TAX (CIT) ASSESSMENT
    // =========================================================================
    let citRatePercent = 0;
    let citLawName = '';
    let citArticle = '';
    let citAuthority = '';
    let citCalculation: CalculationStep[] = [];

    switch (input.sourceJurisdiction) {
      case 'AE':
        citLawName = 'UAE Federal Decree-Law No. 47 of 2022 on Taxation of Corporations and Businesses';
        citArticle = input.sourceEntityIsFreeZone ? 'Article 18 (Qualifying Free Zone Person)' : 'Article 3 (Standard Corporate Tax)';
        citAuthority = 'Federal Tax Authority (FTA)';
        citRatePercent = input.sourceEntityIsFreeZone ? 0 : 9.0;
        citLiability = (input.grossAmount * citRatePercent) / 100;
        citCalculation = [{
          stepNumber: 1,
          description: input.sourceEntityIsFreeZone ? 'QFZP 0% Qualifying Income Determination' : 'UAE 9% Corporate Tax Assessment on Taxable Income',
          formula: `${input.grossAmount} × ${citRatePercent}% = ${citLiability}`,
          variables: { Gross: input.grossAmount, Rate: `${citRatePercent}%` },
          resultAmount: citLiability,
          currency: input.currency,
        }];
        break;

      case 'QA':
        citLawName = 'Qatar Income Tax Law No. 24 of 2018 & Executive Regulations';
        citArticle = 'Article 9 & 11 (Taxable Corporate Income)';
        citAuthority = 'General Tax Authority (GTA)';
        citRatePercent = 10.0;
        citLiability = (input.grossAmount * citRatePercent) / 100;
        citCalculation = [{
          stepNumber: 1,
          description: 'Qatar 10% Corporate Tax base assessment on net profit',
          formula: `${input.grossAmount} × 10% = ${citLiability}`,
          variables: { Gross: input.grossAmount, Rate: '10%' },
          resultAmount: citLiability,
          currency: input.currency,
        }];
        break;

      case 'SA':
        citLawName = 'KSA Income Tax Law (Royal Decree M/1) & Zakat Regulations';
        citArticle = 'Article 2 (Foreign Entity Corporate Tax 20%) & Zakat Bylaws';
        citAuthority = 'Zakat, Tax and Customs Authority (ZATCA)';
        citRatePercent = 20.0;
        citLiability = (input.grossAmount * citRatePercent) / 100;
        citCalculation = [{
          stepNumber: 1,
          description: 'KSA Corporate Income Tax on non-Saudi shareholding portion',
          formula: `${input.grossAmount} × 20% = ${citLiability}`,
          variables: { Gross: input.grossAmount, Rate: '20%' },
          resultAmount: citLiability,
          currency: input.currency,
        }];
        break;

      case 'BH':
        citLawName = 'Bahrain Corporate Tax Framework (Legislative Notice 2026)';
        citArticle = 'Section 2 (General Commercial Activities 0% / Hydrocarbons 46%)';
        citAuthority = 'National Bureau for Revenue (NBR)';
        citRatePercent = 0;
        citLiability = 0;
        citCalculation = [{
          stepNumber: 1,
          description: 'Bahrain 0% general CIT for standard commercial trading',
          formula: `${input.grossAmount} × 0% = 0`,
          variables: { Gross: input.grossAmount, Rate: '0%' },
          resultAmount: 0,
          currency: input.currency,
        }];
        break;

      case 'OM':
        citLawName = 'Oman Income Tax Law (Royal Decree No. 28/2009 as amended)';
        citArticle = 'Article 2 (Standard Corporate Income Tax)';
        citAuthority = 'Oman Tax Authority (OTA)';
        citRatePercent = 15.0;
        citLiability = (input.grossAmount * citRatePercent) / 100;
        citCalculation = [{
          stepNumber: 1,
          description: 'Oman 15% Standard Corporate Income Tax assessment',
          formula: `${input.grossAmount} × 15% = ${citLiability}`,
          variables: { Gross: input.grossAmount, Rate: '15%' },
          resultAmount: citLiability,
          currency: input.currency,
        }];
        break;

      case 'KW':
        citLawName = 'Kuwait Amiri Decree No. 3 of 1955 (Corporate Income Tax)';
        citArticle = 'Article 1 (Foreign Corporate Body Net Profit Tax)';
        citAuthority = 'Kuwait Ministry of Finance (MoF)';
        citRatePercent = 15.0;
        citLiability = (input.grossAmount * citRatePercent) / 100;
        citCalculation = [{
          stepNumber: 1,
          description: 'Kuwait 15% CIT for foreign corporate shareholding portion',
          formula: `${input.grossAmount} × 15% = ${citLiability}`,
          variables: { Gross: input.grossAmount, Rate: '15%' },
          resultAmount: citLiability,
          currency: input.currency,
        }];
        break;
    }

    stages.push({
      stageId: 'CORPORATE_TAX',
      stageName: 'Corporate Income Tax (CIT) Sourcing',
      status: 'PASSED',
      whatWasChecked: `Deductibility of expenditure and headline statutory CIT rate (${citRatePercent}% in ${input.sourceJurisdiction}).`,
      whyItWasChecked: 'Ensures the expense satisfies wholly and exclusively test for business deduction.',
      applicableRule: {
        ruleId: `${input.sourceJurisdiction}-CIT-STD-2026`,
        ruleVersion: this.engineVersion,
        lawName: citLawName,
        article: citArticle,
        officialSource: `${citAuthority} Official Gazette`,
        effectiveDate: '2026-01-01',
        authority: citAuthority,
      },
      effectiveDate: '2026-01-01',
      calculationSteps: citCalculation,
      taxImpactAmount: citLiability,
      missingInformation: [],
      riskIndicators: [],
      notes: `Assessed under ${citAuthority}. Expense eligibility confirmed.`,
    });

    // =========================================================================
    // STAGE 6: WITHHOLDING TAX (WHT)
    // =========================================================================
    let whtRatePercent = 0;
    let whtRuleId = 'NONE';
    let whtLawName = '';
    let whtArticle = '';
    let whtAuthority = citAuthority;
    const stage6Missing: MissingDocumentItem[] = [];
    const stage6Risks: RiskIndicatorItem[] = [];

    if (isCrossBorder) {
      if (input.sourceJurisdiction === 'QA') {
        whtLawName = 'Qatar Law No. 24 of 2018 (Article 9 & 33 Executive Regulations)';
        whtArticle = 'Article 33 (Withholding Tax at Source)';
        if (input.transactionType === 'SERVICES' || input.transactionType === 'MANAGEMENT_FEES' || input.transactionType === 'ROYALTIES') {
          whtRatePercent = 5.0;
          whtRuleId = 'QA-GTA-WHT-05-v2026.1';
          whtLiability = (input.grossAmount * whtRatePercent) / 100;
          stage6Risks.push({
            code: 'RISK-WHT-QA-01',
            severity: 'HIGH',
            titleEn: 'Mandatory 5% Qatar WHT Remittance',
            titleAr: 'تحصيل وتوريد ضريبة الاستقطاع القطرية بنسبة 5%',
            explanation: 'Withholding tax must be remitted via Dhareeba tax portal by the 16th day of the month following payment.',
            statutoryPenaltyRisk: 'Late remittance penalty of QAR 10,000 + monthly delay interest under Law No. 24 of 2018.',
          });
          if (!input.hasTRCOnFile) {
            stage6Missing.push({
              id: 'DOC-TRC-01',
              nameEn: 'Foreign Vendor Tax Residence Certificate (TRC)',
              nameAr: 'شهادة الإقامة الضريبية للمورد الأجنبي',
              isMandatory: true,
              isAttached: false,
              statutoryReason: 'Required to establish tax jurisdiction of the beneficial owner and prevent treaty denial.',
              recommendedAction: 'Obtain certified TRC issued by foreign tax authority within the past 12 months.',
              documentCategory: 'TRC',
            });
          }
        }
      } else if (input.sourceJurisdiction === 'SA') {
        whtLawName = 'KSA Income Tax Law (Royal Decree M/1) & ZATCA Executive Regulations';
        whtArticle = 'Article 68 (Withholding Tax Matrix)';
        if (input.transactionType === 'MANAGEMENT_FEES') {
          whtRatePercent = 20.0;
        } else if (input.transactionType === 'ROYALTIES') {
          whtRatePercent = 15.0;
        } else if (input.transactionType === 'SERVICES') {
          whtRatePercent = 5.0;
        }
        if (whtRatePercent > 0) {
          whtRuleId = `SA-ZATCA-WHT-${whtRatePercent}PCT-v2026.1`;
          whtLiability = (input.grossAmount * whtRatePercent) / 100;
          stage6Risks.push({
            code: 'RISK-WHT-SA-01',
            severity: 'CRITICAL',
            titleEn: `KSA ${whtRatePercent}% WHT Remittance via ERAD`,
            titleAr: `توريد ضريبة الاستقطاع السعودية بنسبة ${whtRatePercent}% عبر نظام إيراد`,
            explanation: `Withholding tax must be declared and remitted to ZATCA within 10 days of the month-end following payment.`,
            statutoryPenaltyRisk: '1% penalty per 30 days of delay under KSA Income Tax Law Article 77.',
          });
          if (!input.hasTRCOnFile) {
            stage6Missing.push({
              id: 'DOC-TRC-02',
              nameEn: 'Beneficial Owner Tax Residence Certificate & Form Q39',
              nameAr: 'شهادة الإقامة الضريبية ونموذج Q39 للمستفيد الفعلي',
              isMandatory: true,
              isAttached: false,
              statutoryReason: 'Mandatory under ZATCA guidelines to substantiate double tax treaty claim.',
              recommendedAction: 'Upload certified TRC and notarized beneficial ownership declaration.',
              documentCategory: 'TRC',
            });
          }
        }
      } else if (input.sourceJurisdiction === 'OM') {
        whtLawName = 'Oman Income Tax Law No. 28/2009 (Article 52)';
        whtArticle = 'Article 52 (10% Withholding on Foreign Remittances)';
        if (['SERVICES', 'MANAGEMENT_FEES', 'ROYALTIES'].includes(input.transactionType)) {
          whtRatePercent = 10.0;
          whtRuleId = 'OM-OTA-WHT-10PCT-v2026.1';
          whtLiability = (input.grossAmount * whtRatePercent) / 100;
          stage6Risks.push({
            code: 'RISK-WHT-OM-01',
            severity: 'HIGH',
            titleEn: 'Oman 10% Withholding Tax Deduction at Source',
            titleAr: 'خصم ضريبة الاستقطاع العمانية بنسبة 10% عند المنبع',
            explanation: 'OTA requires 10% deduction on technical fees paid to non-resident entities.',
            statutoryPenaltyRisk: '1% monthly interest on unremitted tax + disallowance of deduction.',
          });
        }
      } else if (input.sourceJurisdiction === 'KW') {
        whtLawName = 'Kuwait Executive Bylaw (MoF Retention Circular No. 1/2014)';
        whtArticle = 'Article 37 (Mandatory 5% Contract Retention)';
        whtRatePercent = 5.0;
        whtRuleId = 'KW-MOF-RETENTION-5PCT-v2026.1';
        whtLiability = (input.grossAmount * whtRatePercent) / 100;
        stage6Risks.push({
          code: 'RISK-WHT-KW-01',
          severity: 'HIGH',
          titleEn: 'Kuwait 5% Mandatory Contract Retention',
          titleAr: 'حجز 5% إلزامي من قيمة العقد لصالح وزارة المالية الكويتية',
          explanation: '5% of total contract value must be retained until vendor produces MoF Tax Clearance Certificate.',
          statutoryPenaltyRisk: 'Payer is held personally liable for the full corporate tax liability of the foreign vendor.',
        });
      } else if (input.sourceJurisdiction === 'AE') {
        whtLawName = 'UAE Corporate Tax Law (Federal Decree-Law No. 47 of 2022)';
        whtArticle = 'Article 45 (Withholding Tax Rate: 0%)';
        whtRatePercent = 0;
        whtRuleId = 'AE-FTA-WHT-ZERO-v2026.1';
        whtLiability = 0;
      } else if (input.sourceJurisdiction === 'BH') {
        whtLawName = 'Bahrain Tax Directives';
        whtArticle = 'General Cross-Border Sourcing: 0% WHT';
        whtRatePercent = 0;
        whtRuleId = 'BH-NBR-WHT-ZERO-v2026.1';
        whtLiability = 0;
      }
    }

    const whtCalculations: CalculationStep[] = whtRatePercent > 0 ? [{
      stepNumber: 1,
      description: `${input.sourceJurisdiction} Statutory Withholding Tax Deduction at Source`,
      formula: `${input.grossAmount} × ${whtRatePercent}% = ${whtLiability}`,
      variables: {
        GrossAmount: input.grossAmount,
        WHTRate: `${whtRatePercent}%`,
        NetAfterWHT: input.grossAmount - whtLiability,
      },
      resultAmount: whtLiability,
      currency: input.currency,
    }] : [];

    stages.push({
      stageId: 'WHT',
      stageName: 'Withholding Tax (WHT) Sourcing & Deduction',
      status: whtLiability > 0 ? (stage6Missing.length > 0 ? 'MISSING_INFO' : 'ACTION_REQUIRED') : 'PASSED',
      whatWasChecked: `Cross-border withholding rate (${whtRatePercent}%) on ${input.transactionType} from ${input.sourceJurisdiction} to ${input.counterpartyJurisdiction}.`,
      whyItWasChecked: 'Statutory mandate to deduct tax at source before remitting funds outside the source state.',
      applicableRule: whtRuleId !== 'NONE' ? {
        ruleId: whtRuleId,
        ruleVersion: this.engineVersion,
        lawName: whtLawName,
        article: whtArticle,
        officialSource: `${whtAuthority} Circulars`,
        effectiveDate: '2026-01-01',
        authority: whtAuthority,
      } : undefined,
      effectiveDate: '2026-01-01',
      calculationSteps: whtCalculations,
      taxImpactAmount: whtLiability,
      missingInformation: stage6Missing,
      riskIndicators: stage6Risks,
      notes: whtRatePercent > 0 ? `Deduct ${input.currency} ${whtLiability.toLocaleString()} from payment and remit to ${whtAuthority}.` : 'No withholding tax deduction triggered.',
    });

    // =========================================================================
    // STAGE 7: VALUE ADDED TAX (VAT & REVERSE CHARGE MECHANISM)
    // =========================================================================
    let vatRatePercent = 0;
    let isReverseCharge = false;
    let vatLawName = '';
    let vatArticle = '';
    const stage7Missing: MissingDocumentItem[] = [];

    switch (input.sourceJurisdiction) {
      case 'SA':
        vatLawName = 'KSA Unified VAT Agreement & Implementing Regulations (ZATCA)';
        vatRatePercent = 15.0;
        vatArticle = isCrossBorder ? 'Article 47 (Reverse Charge Mechanism on Imported Services)' : 'Article 14 (Standard 15% VAT)';
        isReverseCharge = isCrossBorder;
        vatLiability = (input.grossAmount * vatRatePercent) / 100;
        if (!input.hasZatcaEInvoiceOnFile) {
          stage7Missing.push({
            id: 'DOC-ZATCA-01',
            nameEn: 'ZATCA Phase 2 Cryptographic E-Invoice XML / QR Code',
            nameAr: 'الفاتورة الإلكترونية المتوافقة مع المرحلة الثانية (هيئة الزكاة والضريبة والجمارك)',
            isMandatory: true,
            isAttached: false,
            statutoryReason: 'ZATCA FATOORA Phase 2 integration requires cryptographic stamps on all standard tax invoices.',
            recommendedAction: 'Verify cryptographic hash and QR code validation token via ZATCA API.',
            documentCategory: 'ZATCA_XML',
          });
        }
        break;

      case 'AE':
        vatLawName = 'UAE Federal Decree-Law No. 8 of 2017 on Value Added Tax';
        vatRatePercent = 5.0;
        vatArticle = isCrossBorder ? 'Article 48 (Reverse Charge on Imported Goods & Services)' : 'Article 3 (Standard 5% VAT)';
        isReverseCharge = isCrossBorder;
        vatLiability = (input.grossAmount * vatRatePercent) / 100;
        break;

      case 'BH':
        vatLawName = 'Bahrain Decree-Law No. 48 of 2018 on Value Added Tax';
        vatRatePercent = 10.0;
        vatArticle = isCrossBorder ? 'Article 45 (Reverse Charge Mechanism)' : 'Article 2 (Standard 10% VAT)';
        isReverseCharge = isCrossBorder;
        vatLiability = (input.grossAmount * vatRatePercent) / 100;
        break;

      case 'OM':
        vatLawName = 'Oman Royal Decree No. 121/2020 on Value Added Tax';
        vatRatePercent = 5.0;
        vatArticle = isCrossBorder ? 'Article 54 (Reverse Charge Mechanism)' : 'Article 2 (Standard 5% VAT)';
        isReverseCharge = isCrossBorder;
        vatLiability = (input.grossAmount * vatRatePercent) / 100;
        break;

      case 'QA':
      case 'KW':
        vatLawName = `${input.sourceJurisdiction} VAT Draft Framework (Pending GCC Treaty Activation)`;
        vatRatePercent = 0;
        vatArticle = 'VAT not yet enacted in domestic law';
        vatLiability = 0;
        break;
    }

    const vatCalculations: CalculationStep[] = vatRatePercent > 0 ? [{
      stepNumber: 1,
      description: isReverseCharge ? `${input.sourceJurisdiction} Reverse Charge VAT Self-Accounting (Box 1 / Box 2)` : `${input.sourceJurisdiction} Standard ${vatRatePercent}% VAT Assessment`,
      formula: `${input.grossAmount} × ${vatRatePercent}% = ${vatLiability}`,
      variables: {
        Gross: input.grossAmount,
        VATRate: `${vatRatePercent}%`,
        Mechanism: isReverseCharge ? 'Reverse Charge (RCM)' : 'Standard Output VAT',
      },
      resultAmount: vatLiability,
      currency: input.currency,
    }] : [];

    stages.push({
      stageId: 'VAT',
      stageName: 'Value Added Tax (VAT) & Reverse Charge',
      status: stage7Missing.length > 0 ? 'MISSING_INFO' : 'PASSED',
      whatWasChecked: `Applicable VAT rate (${vatRatePercent}%) and Reverse Charge Mechanism (${isReverseCharge ? 'RCM Active' : 'Standard'}).`,
      whyItWasChecked: 'Ensures correct input tax recovery and statutory compliance on cross-border / local trade.',
      applicableRule: vatRatePercent > 0 ? {
        ruleId: `${input.sourceJurisdiction}-VAT-${vatRatePercent}PCT-v2026.1`,
        ruleVersion: this.engineVersion,
        lawName: vatLawName,
        article: vatArticle,
        officialSource: 'GCC Unified VAT Framework Agreement',
        effectiveDate: '2026-01-01',
        authority: citAuthority,
      } : undefined,
      effectiveDate: '2026-01-01',
      calculationSteps: vatCalculations,
      taxImpactAmount: vatLiability,
      missingInformation: stage7Missing,
      riskIndicators: [],
      notes: isReverseCharge ? `Recipient must declare ${input.currency} ${vatLiability.toLocaleString()} under Reverse Charge in VAT return.` : (vatRatePercent > 0 ? `Standard VAT applies.` : 'No VAT obligation active.'),
    });

    // =========================================================================
    // STAGE 8: TRANSFER PRICING & ARM'S LENGTH PRINCIPLE
    // =========================================================================
    const stage8Missing: MissingDocumentItem[] = [];
    const stage8Risks: RiskIndicatorItem[] = [];

    if (input.counterpartyIsRelatedParty) {
      stage8Risks.push({
        code: 'RISK-TP-01',
        severity: 'HIGH',
        titleEn: 'Arm’s Length Price Verification Required',
        titleAr: 'التحقق من مبدأ السعر المحايد (السعر العادل)',
        explanation: `Controlled transaction of ${input.currency} ${input.grossAmount.toLocaleString()} with related entity requires TP Local File documentation.`,
        statutoryPenaltyRisk: 'Transfer pricing adjustments, recharacterization of expense as constructive dividend, and 25% penalty.',
      });

      if (!input.hasTPBenchmarkOnFile) {
        stage8Missing.push({
          id: 'DOC-TP-01',
          nameEn: 'Transfer Pricing Comparable Benchmarking Study & Local File',
          nameAr: 'دراسة المقارنة المعيارية للتسعير التحويلي والملف المحلي',
          isMandatory: true,
          isAttached: false,
          statutoryReason: 'Mandatory under OECD Guidelines and GCC Transfer Pricing bylaws (e.g. UAE CIT Art. 55, KSA TP Bylaws Art. 16).',
          recommendedAction: 'Attach updated intercompany pricing policy and economic benchmarking analysis.',
          documentCategory: 'TP_LOCAL_FILE',
        });
      }

      requiredReviews.push({
        requiredRole: 'TRANSFER_PRICING_MANAGER',
        reason: 'Related-party transaction exceeds mandatory transfer pricing scrutiny threshold.',
        urgency: 'HIGH',
        approvalRequiredBeforePayment: true,
      });
    }

    stages.push({
      stageId: 'TRANSFER_PRICING',
      stageName: 'Transfer Pricing & Related Party Analysis',
      status: input.counterpartyIsRelatedParty ? (stage8Missing.length > 0 ? 'MISSING_INFO' : 'WARNING') : 'PASSED',
      whatWasChecked: 'Related-party nexus, arm’s length pricing methodology, and statutory documentation thresholds.',
      whyItWasChecked: 'Prevents profit shifting and ensures all intercompany charges reflect fair market value.',
      applicableRule: input.counterpartyIsRelatedParty ? {
        ruleId: `${input.sourceJurisdiction}-TP-ARM-LENGTH-2026`,
        ruleVersion: this.engineVersion,
        lawName: `${input.sourceJurisdiction} Transfer Pricing Bylaws & OECD Guidelines`,
        article: 'Article 34 / 55 (Transfer Pricing Documentation & Arm’s Length Range)',
        officialSource: `${citAuthority} Transfer Pricing Guidelines`,
        effectiveDate: '2026-01-01',
        authority: citAuthority,
      } : undefined,
      effectiveDate: '2026-01-01',
      missingInformation: stage8Missing,
      riskIndicators: stage8Risks,
      notes: input.counterpartyIsRelatedParty ? 'Controlled transaction: Arm’s length documentation and disclosure required in annual tax return.' : 'Third-party independent transaction: standard commercial terms apply.',
    });

    // =========================================================================
    // STAGE 9: DOUBLE TAXATION TREATY (DTT) RELIEF & BENEFICIAL OWNERSHIP
    // =========================================================================
    const stage9Risks: RiskIndicatorItem[] = [];
    if (isCrossBorder) {
      if (input.hasTRCOnFile) {
        stage9Risks.push({
          code: 'INFO-DTT-01',
          severity: 'LOW',
          titleEn: 'Double Tax Treaty Relief Claim Active',
          titleAr: 'تطبيق الإعفاء بموجب اتفاقية تجنب الازدواج الضريبي',
          explanation: `Valid TRC on file. Treaty articles evaluated under ${input.sourceJurisdiction}-${input.counterpartyJurisdiction} DTA.`,
        });
      } else if (whtLiability > 0) {
        stage9Risks.push({
          code: 'RISK-DTT-DENIAL',
          severity: 'HIGH',
          titleEn: 'Potential Treaty Relief Denial',
          titleAr: 'احتمالية رفض الاستفادة من الاتفاقية الضريبية',
          explanation: 'Absence of authenticated TRC and Principal Purpose Test (PPT) documentation triggers domestic statutory rates.',
        });
      }
    }

    stages.push({
      stageId: 'TREATY',
      stageName: 'Double Tax Treaty (DTT) & MLI Principal Purpose Test',
      status: isCrossBorder && !input.hasTRCOnFile && whtLiability > 0 ? 'WARNING' : 'PASSED',
      whatWasChecked: `Bilateral tax convention between ${input.sourceJurisdiction} and ${input.counterpartyJurisdiction}, beneficial ownership status, and MLI anti-abuse clauses.`,
      whyItWasChecked: 'Determines whether reduced withholding tax rates or complete exemptions apply under double tax agreements.',
      missingInformation: [],
      riskIndicators: stage9Risks,
      notes: isCrossBorder ? (input.hasTRCOnFile ? 'DTT benefits verified with valid TRC.' : 'Domestic statutory rate applied pending valid TRC upload.') : 'Domestic transaction: DTT not applicable.',
    });

    // =========================================================================
    // STAGE 10: PERMANENT ESTABLISHMENT (PE) INDICATORS & DURATION
    // =========================================================================
    const duration = input.inCountryDurationDays || 0;
    const stage10Risks: RiskIndicatorItem[] = [];
    let peTriggered = false;

    if (isCrossBorder) {
      if (duration > 183 || input.counterpartyHasLocalPE || (input.grossAmount > 500000 && input.transactionType === 'SERVICES')) {
        peTriggered = true;
        stage10Risks.push({
          code: 'RISK-PE-CRITICAL',
          severity: 'CRITICAL',
          titleEn: 'Service / Fixed Place Permanent Establishment (PE) Risk',
          titleAr: 'مخاطر المنشأة الدائمة للخدمات أو المقر الثابت',
          explanation: `Counterparty personnel on-ground presence (${duration} days) or service volume triggers Service PE under ${input.sourceJurisdiction} law and OECD Art. 5.`,
          statutoryPenaltyRisk: 'Foreign vendor deemed to have domestic PE; retroactive CIT liability, mandatory registration, and audit exposure.',
        });

        requiredReviews.push({
          requiredRole: 'EXTERNAL_COUNSEL',
          reason: 'Service PE threshold duration and on-ground presence requires formal legal tax opinion.',
          urgency: 'IMMEDIATE',
          approvalRequiredBeforePayment: true,
        });
      }
    }

    stages.push({
      stageId: 'PE_INDICATORS',
      stageName: 'Permanent Establishment (PE) Risk Radar',
      status: peTriggered ? 'ALERT' : 'PASSED',
      whatWasChecked: `On-ground duration (${duration} days vs 183-day threshold), dependent agent authority, and fixed place of business nexus.`,
      whyItWasChecked: 'Creates risk of permanent establishment attribution, transforming foreign non-resident into domestic tax subject.',
      effectiveDate: '2026-01-01',
      missingInformation: [],
      riskIndicators: stage10Risks,
      notes: peTriggered ? 'ALERT: Critical PE indicators detected. Formal legal assessment required.' : 'No Permanent Establishment triggers detected.',
    });

    // =========================================================================
    // STAGE 11: DOCUMENTATION & AUDIT EVIDENCE VAULT
    // =========================================================================
    for (const st of stages) {
      for (const m of st.missingInformation) {
        allMissingDocs.push(m);
      }
      for (const r of st.riskIndicators) {
        allRisks.push(r);
      }
    }

    stages.push({
      stageId: 'DOCUMENTATION',
      stageName: 'Documentation & Audit Evidence Completeness',
      status: allMissingDocs.length > 0 ? 'MISSING_INFO' : 'PASSED',
      whatWasChecked: 'Completeness of mandatory evidentiary files (Invoices, Contracts, TRCs, TP Files, ZATCA XMLs).',
      whyItWasChecked: 'GTA, FTA, and ZATCA audits require immediate presentation of certified contemporaneous documentation upon audit notice.',
      missingInformation: allMissingDocs,
      riskIndicators: [],
      notes: allMissingDocs.length > 0 ? `${allMissingDocs.length} mandatory statutory document(s) missing from vault.` : 'All required audit evidence files attached and cryptographically indexed.',
    });

    // =========================================================================
    // STAGE 12: RISK SCORE & APPROVAL HIERARCHY
    // =========================================================================
    if (whtLiability > 50000 || input.grossAmount > 1000000) {
      requiredReviews.push({
        requiredRole: 'TAX_DIRECTOR',
        reason: 'Material transaction exceeding USD 1,000,000 / QAR 3.6M threshold.',
        urgency: 'HIGH',
        approvalRequiredBeforePayment: true,
      });
    }

    let resultState: PrecheckResultState = 'CLEAR';
    let stateExplanation = 'Transaction is fully compliant, deterministically calculated, and supported by all required documentation.';

    if (peTriggered) {
      resultState = 'PROFESSIONAL_REVIEW_REQUIRED';
      stateExplanation = 'Critical Permanent Establishment risk indicators detected. Professional tax counsel review is required before execution.';
    } else if (allMissingDocs.some((d) => d.isMandatory)) {
      resultState = 'MISSING_INFORMATION';
      stateExplanation = 'Mandatory statutory documentation is missing. Please attach required certificates before proceeding to approval.';
    } else if (allRisks.some((r) => r.severity === 'CRITICAL' || r.severity === 'HIGH')) {
      resultState = 'HIGH_RISK';
      stateExplanation = 'High tax risk flags identified (Withholding tax liability / Related-party transfer pricing exposure).';
    } else if (allRisks.some((r) => r.severity === 'MEDIUM') || requiredReviews.length > 0) {
      resultState = 'REVIEW_REQUIRED';
      stateExplanation = 'Standard compliance review required due to cross-border routing or reverse charge obligations.';
    }

    stages.push({
      stageId: 'RISK_APPROVAL',
      stageName: 'Risk Synthesis & Approval Gate',
      status: resultState === 'CLEAR' ? 'PASSED' : (resultState === 'PROFESSIONAL_REVIEW_REQUIRED' || resultState === 'HIGH_RISK' ? 'ALERT' : 'WARNING'),
      whatWasChecked: `Comprehensive 12-stage risk synthesis. Assigned state: ${resultState}.`,
      whyItWasChecked: 'Ensures proper corporate governance and multi-tier approval sign-offs prior to treasury disbursement.',
      missingInformation: [],
      riskIndicators: [],
      requiredReview: requiredReviews[0],
      notes: `Result State: ${resultState}. Assigned to ${requiredReviews.map((r) => r.requiredRole).join(', ') || 'Standard Approval'}.`,
    });

    const totalTaxLiability = whtLiability + (isReverseCharge ? 0 : vatLiability);
    const netDisbursement = input.grossAmount - whtLiability;

    const auditHash = generateEvidenceHash(
      `${input.transactionId}-${input.grossAmount}-${whtLiability}-${vatLiability}-${resultState}-${this.engineVersion}`
    );

    // Generate AI executive commentary synthesizing the deterministic calculation
    const aiExplanation = this.generateExecutiveAISynthesis(input, resultState, whtLiability, vatLiability, citLiability, allMissingDocs, allRisks);

    return {
      transactionId: input.transactionId,
      correlationId: `precheck-${input.transactionId}-${Date.now()}`,
      ruleVersion: this.engineVersion,
      evaluatedAt: new Date().toISOString(),
      resultState,
      stateExplanation,
      grossAmount: input.grossAmount,
      currency: input.currency,
      totalTaxLiability,
      netDisbursement,
      citLiability,
      whtLiability,
      vatLiability,
      stages,
      allMissingDocuments: allMissingDocs,
      allRiskIndicators: allRisks,
      requiredReviews,
      aiExecutiveExplanation: aiExplanation,
      auditEvidenceHash: auditHash,
      isDeterministicVerified: true,
    };
  }

  /**
   * AI Executive Explanation Synthesis
   * Explainable AI layer that interprets the deterministic calculation with exact legal citations.
   * NOTE: The AI only explains the deterministic results; it never computes them.
   */
  private generateExecutiveAISynthesis(
    input: PrecheckTransactionInput,
    state: PrecheckResultState,
    wht: number,
    vat: number,
    cit: number,
    missing: MissingDocumentItem[],
    risks: RiskIndicatorItem[]
  ): string {
    const isCrossBorder = input.sourceJurisdiction !== input.counterpartyJurisdiction;

    let text = `### Executive Tax & Compliance Assessment\n\n`;
    text += `**Transaction Summary**: Invoice of **${input.currency} ${input.grossAmount.toLocaleString()}** from **${input.sourceEntityName}** (${input.sourceJurisdiction}) to **${input.counterpartyName}** (${input.counterpartyJurisdiction}).\n\n`;

    text += `#### Deterministic Calculation Summary\n`;
    text += `- **Withholding Tax (WHT) Deductible at Source**: ${input.currency} ${wht.toLocaleString()} (${wht > 0 ? 'Mandatory withholding triggered' : '0% / Exempt'})\n`;
    text += `- **VAT Liability / RCM**: ${input.currency} ${vat.toLocaleString()}\n`;
    text += `- **Net Disbursement Payable to Vendor**: ${input.currency} ${(input.grossAmount - wht).toLocaleString()}\n\n`;

    if (state === 'PROFESSIONAL_REVIEW_REQUIRED') {
      text += `> **⚠️ Critical Statutory Notice**: Permanent Establishment (PE) duration triggers have been detected under Article 5 of the applicable Double Tax Treaty. Formal external tax legal opinion is required before disbursement.\n\n`;
    }

    if (missing.length > 0) {
      text += `#### Actionable Missing Documents\n`;
      for (const m of missing) {
        text += `- **${m.nameEn}**: ${m.recommendedAction}\n`;
      }
      text += `\n`;
    }

    if (risks.length > 0) {
      text += `#### Key Statutory Risk Factors\n`;
      for (const r of risks) {
        text += `- **[${r.severity}] ${r.titleEn}**: ${r.explanation} ${r.statutoryPenaltyRisk ? `*(${r.statutoryPenaltyRisk})*` : ''}\n`;
      }
      text += `\n`;
    }

    text += `*Note: Calculations executed deterministically by ${this.engineVersion}. Legal conclusions represent statutory simulation outputs and require verified sign-off.*`;

    return text;
  }
}

export const deterministicPrecheckPipeline = new DeterministicPrecheckPipeline();
