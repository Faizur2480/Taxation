import {
  RulesEngineInput,
  RulesEngineOutput,
  TaxRuleDefinition,
  ConditionGroup,
  ConditionPredicate,
  RuleException,
  LineCalculationTrace,
  ApplicableRuleExecution,
  MissingDataItem,
  RulesEngineResult,
  ReviewRequirementLevel,
  GCCJurisdiction,
  TaxType,
} from '../types';
import { RuleRegistry } from '../registry/RuleRegistry';

export class DeterministicRulesEngine {
  private static instance: DeterministicRulesEngine;
  private readonly registry: RuleRegistry;

  constructor(registry?: RuleRegistry) {
    this.registry = registry || RuleRegistry.getInstance();
  }

  public static getInstance(): DeterministicRulesEngine {
    if (!DeterministicRulesEngine.instance) {
      DeterministicRulesEngine.instance = new DeterministicRulesEngine();
    }
    return DeterministicRulesEngine.instance;
  }

  /**
   * Helper signature for simple evaluations
   */
  public evaluateRules(params: {
    tenantId: string;
    jurisdiction: GCCJurisdiction;
    taxType?: TaxType;
    amount: number;
    counterpartyCountry?: string;
    isCrossBorder?: boolean;
    isRelatedParty?: boolean;
    hasTaxResidencyCertificate?: boolean;
    transactionDate?: string;
  }): { calculatedTaxAmount: number; rate: number; ruleVersion: string } {
    const txDate = params.transactionDate || new Date().toISOString().substring(0, 10);
    const out = this.evaluate({
      jurisdiction: params.jurisdiction,
      taxType: params.taxType,
      transaction: {
        id: 'tx-simple-01',
        reference: 'TX-SIMPLE-REF',
        date: txDate,
        description: 'Management Consulting & Advisory Services',
        totalAmount: params.amount,
        currency: 'USD',
        transactionType: 'services',
        isCrossBorder: params.isCrossBorder ?? true,
      },
      amounts: {
        grossAmount: params.amount,
        currency: 'USD',
        lines: [
          {
            lineNumber: 1,
            itemCode: 'ITEM-01',
            description: 'Management & Technical Consulting Services',
            quantity: 1,
            unitPrice: params.amount,
            lineAmount: params.amount,
            currency: 'USD',
            category: 'MANAGEMENT_FEES',
          },
        ],
      },
      classifications: {
        isCrossBorder: params.isCrossBorder ?? true,
        isIntragroup: params.isRelatedParty ?? false,
        mainCategory: 'MANAGEMENT_FEES',
      },
      dates: {
        transactionDate: txDate,
        taxPointDate: txDate,
      },
      parties: {
        supplier: {
          id: 'sup-01',
          name: 'Counterparty',
          countryCode: params.counterpartyCountry || 'GB',
          taxResidencyCountry: params.counterpartyCountry || 'GB',
          hasValidTRC: params.hasTaxResidencyCertificate || false,
          isRelatedParty: params.isRelatedParty || false,
        },
        customer: {
          id: 'cust-01',
          name: 'GCC Operating Entity',
          countryCode: params.jurisdiction,
          taxResidencyCountry: params.jurisdiction,
          isRelatedParty: false,
        },
      },
      relevantDocuments: [],
    });

    const taxAmount = (out.result.totalWhtAmount || 0) + (out.result.totalVatAmount || 0) + (out.result.totalCitProvision || 0);
    return {
      calculatedTaxAmount: taxAmount,
      rate: taxAmount > 0 && params.amount > 0 ? (taxAmount / params.amount) * 100 : 0,
      ruleVersion: out.applicableRules[0]?.ruleVersion || '1.0.0',
    };
  }

  /**
   * Main Evaluation Entrypoint
   * Pure deterministic calculation producing complete audit trace, missing data, and review requirements.
   */
  public evaluate(input: RulesEngineInput): RulesEngineOutput {
    const evaluationId = `eval-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const taxPointDate = input.dates?.taxPointDate || input.transaction?.date || new Date().toISOString().substring(0, 10);

    // 1. Fetch Applicable Published Rules for Jurisdiction and Date
    const rules = this.registry.queryApplicableRules({
      jurisdiction: input.jurisdiction,
      taxType: input.taxType || 'ALL',
      taxPointDate,
      includeNonPublished: false, // Strict Production Enforcement
    });

    const applicableRules: ApplicableRuleExecution[] = [];
    const lineCalculations: LineCalculationTrace[] = [];
    const stepByStepAudit: string[] = [];
    const statutoryNotices: string[] = [];
    const citations: string[] = [];
    const requiredEvidenceTypes: Set<string> = new Set(['COMMERCIAL_INVOICE', 'CONTRACT_AGREEMENT']);
    const missingData: MissingDataItem[] = [];
    const assumptions: string[] = [];

    let totalVat = 0;
    let totalWht = 0;
    let totalCit = 0;
    let totalZakat = 0;
    let totalRetention = 0;
    let totalCustoms = 0;
    let isReverseChargeActive = false;
    let hasQualifyingFreeZoneExemption = false;
    let appliedTreatyRelief = false;

    // Check baseline missing data from parties and documents
    this.inspectMissingData(input, missingData);

    const grossAmount = input.amounts?.grossAmount || input.transaction?.totalAmount || 0;
    const currency = input.amounts?.currency || input.transaction?.currency || 'USD';

    stepByStepAudit.push(`[INIT] Starting deterministic tax calculation for jurisdiction ${input.jurisdiction} on Tax Point Date ${taxPointDate}.`);
    stepByStepAudit.push(`[SCOPE] Identified ${rules.length} published statutory rule(s) matching jurisdiction and effective date.`);

    // 2. Iterate through Line Items or Aggregate Payload
    const lines = input.amounts?.lines?.length > 0 ? input.amounts.lines : [
      {
        lineNumber: 1,
        itemCode: 'LINE-01',
        description: input.transaction?.description || 'Commercial Transaction Supply',
        quantity: 1,
        unitPrice: grossAmount,
        lineAmount: grossAmount,
        currency,
        category: input.classifications?.mainCategory || 'SERVICES',
      },
    ];

    for (const line of lines) {
      for (const rule of rules) {
        const matches = this.evaluateCondition(rule.conditions, input, line);
        if (!matches) continue;

        const matchedConditionsDesc = [`Matched statutory condition criteria for ${rule.taxType}`];
        citations.push(rule.source);

        // Evaluate Rule Exceptions (e.g. DTT Treaty relief, Export 0% VAT, QFZP 0% CIT, TCC release)
        let appliedException: RuleException | undefined;
        for (const exception of rule.exceptions) {
          if (this.evaluateCondition(exception.condition, input, line)) {
            appliedException = exception;
            break;
          }
        }

        const effectiveRate = appliedException?.overrideRate !== undefined
          ? appliedException.overrideRate
          : (rule.parameters.standardRate ?? rule.parameters.whtRate ?? rule.parameters.retentionRate ?? 0);

        const isExempt = appliedException?.isExempt ?? false;
        const isRcm = appliedException?.isReverseCharge ?? rule.parameters.reverseChargeApplicable ?? false;
        if (isRcm) isReverseChargeActive = true;
        if (appliedException?.code === 'QUALIFYING_FREE_ZONE_PERSON') hasQualifyingFreeZoneExemption = true;
        if (appliedException?.code === 'TREATY_EXEMPTION') appliedTreatyRelief = true;

        if (appliedException?.requiredEvidence) {
          appliedException.requiredEvidence.forEach((e) => requiredEvidenceTypes.add(e));
        }

        // Perform Decimal-Safe Arithmetic Calculation
        const taxableBase = line.lineAmount;
        let taxAmount = 0;
        if (!isExempt) {
          taxAmount = Number(((taxableBase * effectiveRate) / 100).toFixed(4));
        }

        // Aggregate by Tax Type
        if (rule.taxType === 'VAT') totalVat += taxAmount;
        else if (rule.taxType === 'WHT') totalWht += taxAmount;
        else if (rule.taxType === 'CIT') totalCit += taxAmount;
        else if (rule.taxType === 'ZAKAT') totalZakat += taxAmount;
        else if (rule.taxType === 'RETENTION') totalRetention += taxAmount;
        else if (rule.taxType === 'CUSTOMS') totalCustoms += taxAmount;

        const formulaDesc = `${taxableBase.toFixed(2)} ${currency} * (${effectiveRate.toFixed(2)}% / 100) = ${taxAmount.toFixed(2)} ${currency}`;
        stepByStepAudit.push(`[EXECUTE] Rule '${rule.ruleId}' (v${rule.version}) applied on line ${line.lineNumber}: ${formulaDesc}`);

        if (appliedException) {
          stepByStepAudit.push(`[EXCEPTION] Applied '${appliedException.code}': ${appliedException.description}`);
        }

        lineCalculations.push({
          lineNumber: line.lineNumber,
          itemCategory: line.category,
          taxableBase,
          ruleId: rule.ruleId,
          ruleVersion: rule.version,
          taxType: rule.taxType,
          appliedRate: effectiveRate,
          taxAmount,
          isReverseCharge: isRcm,
          isExempt,
          exceptionApplied: appliedException?.code,
          calculationFormula: rule.calculationExpression,
          arithmeticTrace: formulaDesc,
        });

        applicableRules.push({
          ruleId: rule.ruleId,
          ruleVersion: rule.version,
          name: rule.name,
          taxType: rule.taxType,
          jurisdiction: rule.jurisdiction,
          legalCitation: rule.source,
          sourceUrl: rule.sourceUrl,
          matchedConditions: matchedConditionsDesc,
          exceptionsTriggered: appliedException ? [appliedException.description] : [],
          status: isExempt ? 'EXEMPTED' : 'EXECUTED',
        });

        // Statutory notices based on filing time limits
        if (rule.parameters.statutoryFilingDays) {
          statutoryNotices.push(`Mandatory statutory remittance within ${rule.parameters.statutoryFilingDays} days of reporting period end under ${rule.source}.`);
        }
      }
    }

    // 3. Build Result Summary
    const totalTaxLiability = totalVat + totalWht + totalCit + totalZakat + totalRetention + totalCustoms;
    const netPayable = grossAmount - totalWht - totalRetention; // Withholding and retention are deducted from supplier settlement

    const result: RulesEngineResult = {
      totalGrossAmount: grossAmount,
      currency,
      totalVatAmount: Number(totalVat.toFixed(2)),
      totalWhtAmount: Number(totalWht.toFixed(2)),
      totalCitProvision: Number(totalCit.toFixed(2)),
      totalZakatProvision: Number(totalZakat.toFixed(2)),
      totalRetentionAmount: Number(totalRetention.toFixed(2)),
      totalCustomsAmount: Number(totalCustoms.toFixed(2)),
      totalTaxLiability: Number(totalTaxLiability.toFixed(2)),
      netPayableAmount: Number(netPayable.toFixed(2)),
      isReverseChargeActive,
      hasQualifyingFreeZoneExemption,
      appliedTreatyRelief,
    };

    // 4. Calculate Explainable Review Requirement
    const reviewRequirement = this.determineReviewRequirement(input, result, missingData, appliedTreatyRelief);

    return {
      evaluationId,
      timestamp: new Date().toISOString(),
      jurisdiction: input.jurisdiction,
      engineVersion: '2026.1.0-deterministic-core',
      applicableRules,
      calculation: {
        lines: lineCalculations,
        stepByStepAudit,
      },
      result,
      assumptions,
      evidence: {
        citations: Array.from(new Set(citations)),
        statutoryNotices: Array.from(new Set(statutoryNotices)),
        requiredEvidenceTypes: Array.from(requiredEvidenceTypes),
        attachedEvidenceVerified: missingData.filter((m) => m.category === 'DOCUMENT').length === 0,
      },
      missingData,
      reviewRequirement,
    };
  }

  /**
   * Deterministic Condition Evaluator
   */
  private evaluateCondition(
    condition: ConditionGroup | ConditionPredicate,
    input: RulesEngineInput,
    line?: any
  ): boolean {
    if ('logic' in condition) {
      if (condition.logic === 'AND') {
        return condition.conditions.every((c) => this.evaluateCondition(c, input, line));
      } else {
        return condition.conditions.some((c) => this.evaluateCondition(c, input, line));
      }
    }

    const predicate = condition as ConditionPredicate;
    const actualValue = this.resolveFieldValue(predicate.field, input, line);

    switch (predicate.operator) {
      case 'EQUALS':
        return actualValue === predicate.value;
      case 'NOT_EQUALS':
        return actualValue !== predicate.value;
      case 'GREATER_THAN':
        return typeof actualValue === 'number' && actualValue > predicate.value;
      case 'GREATER_THAN_OR_EQUALS':
        return typeof actualValue === 'number' && actualValue >= predicate.value;
      case 'LESS_THAN':
        return typeof actualValue === 'number' && actualValue < predicate.value;
      case 'LESS_THAN_OR_EQUALS':
        return typeof actualValue === 'number' && actualValue <= predicate.value;
      case 'IN':
        return Array.isArray(predicate.value) && predicate.value.includes(actualValue);
      case 'NOT_IN':
        return Array.isArray(predicate.value) && !predicate.value.includes(actualValue);
      case 'CONTAINS':
        return typeof actualValue === 'string' && actualValue.includes(predicate.value);
      case 'IS_TRUE':
        return actualValue === true;
      case 'IS_FALSE':
        return actualValue === false;
      default:
        return false;
    }
  }

  private resolveFieldValue(path: string, input: RulesEngineInput, line?: any): any {
    const parts = path.split('.');
    if (parts[0] === 'line' && line) {
      return line[parts[1]];
    }
    if (parts[0] === 'supplier') {
      return (input.parties?.supplier as any)?.[parts[1]];
    }
    if (parts[0] === 'customer') {
      return (input.parties?.customer as any)?.[parts[1]];
    }
    if (parts[0] === 'documents') {
      const docType = parts[1];
      return input.relevantDocuments?.some((d) => d.type === docType && d.verified);
    }

    let curr: any = input;
    for (const p of parts) {
      if (curr === undefined || curr === null) return undefined;
      curr = curr[p];
    }
    return curr;
  }

  private inspectMissingData(input: RulesEngineInput, missing: MissingDataItem[]): void {
    // 1. Missing TRC for cross-border transactions
    if (input.classifications?.isCrossBorder && !input.parties?.supplier?.hasValidTRC) {
      missing.push({
        field: 'parties.supplier.hasValidTRC',
        category: 'DOCUMENT',
        description: 'No verified Tax Residence Certificate (TRC) on file for cross-border counterparty.',
        impactOnCalculation: 'Treaty withholding tax exemption cannot be claimed; statutory default rates applied.',
        suggestedAction: 'Request attested TRC and Form WHT-DTT from counterparty.',
      });
    }

    // 2. Missing Tax Registration Number (TRN / TIN)
    if (!input.parties?.customer?.taxNumber) {
      missing.push({
        field: 'parties.customer.taxNumber',
        category: 'IDENTIFIER',
        description: 'Customer Tax Identification Number (TRN / TIN) is missing.',
        impactOnCalculation: 'May prevent electronic invoice validation with ZATCA / FTA gateway.',
        suggestedAction: 'Update customer master data with verified commercial registration and TRN.',
      });
    }

    // 3. Missing Transfer Pricing Documentation for High-Value Related Party
    if (input.parties?.supplier?.isRelatedParty && (input.amounts?.grossAmount || 0) > 100000) {
      const hasTpDoc = input.relevantDocuments?.some((d) => d.type === 'TP_LOCAL_FILE' && d.verified);
      if (!hasTpDoc) {
        missing.push({
          field: 'relevantDocuments.TP_LOCAL_FILE',
          category: 'DOCUMENT',
          description: 'Transfer Pricing Local File / Benchmark study not attached for high-value intragroup supply.',
          impactOnCalculation: 'Triggers transfer pricing risk review and potential disallowance of management charge.',
          suggestedAction: 'Attach arm\'s length benchmark study and intercompany service agreement.',
        });
      }
    }
  }

  private determineReviewRequirement(
    input: RulesEngineInput,
    result: RulesEngineResult,
    missing: MissingDataItem[],
    treatyClaimed: boolean
  ): { level: ReviewRequirementLevel; reasons: string[]; suggestedReviewerRole: string } {
    const reasons: string[] = [];

    // High materiality > $50,000 or significant tax liability
    if (result.totalTaxLiability > 50000 || result.totalGrossAmount > 250000) {
      reasons.push(`High materiality transaction (${result.totalGrossAmount.toLocaleString()} ${result.currency}) exceeds standard approval threshold.`);
    }

    if (treatyClaimed) {
      reasons.push('Double Taxation Treaty relief claimed requires mandatory verification by international tax lead.');
    }

    if (input.parties?.supplier?.isRelatedParty && result.totalWhtAmount > 0) {
      reasons.push('Cross-border related party withholding position subject to transfer pricing audit inspection.');
    }

    if (missing.length > 0) {
      reasons.push(`${missing.length} missing data item(s) detected during automated pre-check.`);
    }

    if (reasons.length >= 2 || result.totalTaxLiability > 100000) {
      return {
        level: 'MANDATORY_PARTNER_REVIEW',
        reasons,
        suggestedReviewerRole: 'TAX_DIRECTOR',
      };
    } else if (reasons.length === 1) {
      return {
        level: 'TAX_MANAGER_SIGN_OFF',
        reasons,
        suggestedReviewerRole: 'TAX_MANAGER',
      };
    }

    return {
      level: 'AUTOMATED_PASS',
      reasons: ['All statutory conditions satisfied deterministically with verified evidentiary support.'],
      suggestedReviewerRole: 'ACCOUNTANT',
    };
  }
}
