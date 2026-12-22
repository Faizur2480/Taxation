import {
  ScenarioInputParams,
  ScenarioImpactResult,
} from '../types';
import { RuleRegistry } from '../../../rules-engine/src/registry/RuleRegistry';

export class ScenarioModelerService {
  private static instance: ScenarioModelerService;
  private readonly ruleRegistry: RuleRegistry;
  private scenarioStore: Map<string, ScenarioImpactResult> = new Map();

  constructor(ruleRegistry?: RuleRegistry) {
    this.ruleRegistry = ruleRegistry || RuleRegistry.getInstance();
  }

  public static getInstance(): ScenarioModelerService {
    if (!ScenarioModelerService.instance) {
      ScenarioModelerService.instance = new ScenarioModelerService();
    }
    return ScenarioModelerService.instance;
  }

  /**
   * Evaluates business scenario modeling:
   * Scenario -> Assumptions -> Affected Entities -> Tax Rules -> Calculations -> Compliance Impact -> Cash Flow -> Risk -> Result
   * Strictly outputs mandatory SCENARIO ESTIMATE banner and explicit rule versions.
   */
  public simulateScenario(params: ScenarioInputParams): ScenarioImpactResult {
    const scenarioId = params.scenarioId || `scen-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const rules = this.ruleRegistry.queryApplicableRules({
      jurisdiction: params.targetJurisdiction,
      taxType: 'ALL',
    });

    const ruleVersions = rules.map((r) => `${r.ruleId} (v${r.version})`);

    const projectedGrossProfit = Math.max(0, params.projectedAnnualRevenue - params.projectedAnnualCost);

    // 1. Corporate Tax Estimation
    let estimatedCit = 0;
    if (params.targetJurisdiction === 'AE') {
      // UAE 9% above AED 375k unless QFZP
      if (params.isFreeZoneLocation && (params.qualifyingFreeZoneIncomePct || 0) >= 95) {
        estimatedCit = 0; // 0% QFZP rate
      } else {
        const taxable = Math.max(0, projectedGrossProfit - 375000);
        estimatedCit = Number((taxable * 0.09).toFixed(2));
      }
    } else if (params.targetJurisdiction === 'QA') {
      estimatedCit = Number((projectedGrossProfit * 0.10).toFixed(2));
    } else if (params.targetJurisdiction === 'SA') {
      // 20% CIT on foreign share / 2.5% Zakat on Saudi share (assume 50/50 partition = 11.25% blended)
      estimatedCit = Number((projectedGrossProfit * 0.1125).toFixed(2));
    }

    // 2. WHT Outbound Leakage
    let estimatedWht = 0;
    if (params.projectedCrossBorderOutboundServices > 0) {
      const whtRate = params.targetJurisdiction === 'SA' ? 0.20 : 0.05;
      estimatedWht = Number((params.projectedCrossBorderOutboundServices * whtRate).toFixed(2));
    }

    // 3. VAT Net Working Capital Impact
    const vatRate = params.targetJurisdiction === 'SA' ? 0.15 : params.targetJurisdiction === 'BH' ? 0.10 : 0.05;
    const outputVat = Number((params.projectedAnnualRevenue * vatRate).toFixed(2));
    const inputVat = Number((params.projectedAnnualCost * vatRate).toFixed(2));
    const estimatedVatLiability = Math.max(0, outputVat - inputVat);

    const totalAnnualTaxCost = estimatedCit + estimatedWht + estimatedVatLiability;
    const effectiveTaxRatePct = projectedGrossProfit > 0
      ? Number(((estimatedCit / projectedGrossProfit) * 100).toFixed(2))
      : 0;

    const cashFlowNetImpact = projectedGrossProfit - totalAnnualTaxCost;

    const complianceImplications = [
      `Register for electronic tax portal (${params.targetJurisdiction === 'SA' ? 'ZATCA ERAD' : params.targetJurisdiction === 'QA' ? 'Dhareeba' : 'EmaraTax'}) within 30 days of commercial operation.`,
      `Establish periodic ${params.targetJurisdiction === 'SA' ? 'monthly' : 'quarterly'} VAT return filing schedule.`,
      `Mandatory annual audited financial statement submission certified by regional auditor.`,
    ];

    const documentationRequirements = [
      'Commercial Registration (CR) and Chamber of Commerce certificate',
      'Articles of Association and Shareholder Register',
      'Intercompany Master Service Agreement (ICSA) with arm\'s length benchmark study',
      'Tax Residence Certificate (TRC) applications',
    ];

    const identifiedRisks = [
      params.isFreeZoneLocation
        ? 'Risk of non-qualifying revenue leakage tainting 0% Qualifying Free Zone Person (QFZP) status.'
        : 'Standard mainland tax rates apply to entire profit pool.',
      params.projectedCrossBorderOutboundServices > 0
        ? `Statutory withholding tax on outbound payments requires upfront cash-flow allocation.`
        : 'Low cross-border exposure.',
    ];

    const result: ScenarioImpactResult = {
      scenarioId,
      title: params.title,
      scenarioType: params.scenarioType,
      jurisdiction: params.targetJurisdiction,
      statutoryDisclaimer: 'SCENARIO ESTIMATE — FOR SIMULATION AND PLANNING PURPOSES ONLY',
      projectedGrossProfit,
      estimatedCorporateTaxLiability: estimatedCit,
      estimatedVatLiability,
      estimatedWhtLeakage: estimatedWht,
      totalAnnualTaxCost,
      effectiveTaxRatePct,
      cashFlowNetImpact,
      complianceImplications,
      documentationRequirements,
      identifiedRisks,
      assumptionsApplied: params.assumptions,
      ruleVersionsUsed: ruleVersions,
      generatedAt: now,
    };

    this.scenarioStore.set(scenarioId, result);
    return result;
  }

  public getScenarioResult(scenarioId: string): ScenarioImpactResult | undefined {
    return this.scenarioStore.get(scenarioId);
  }
}
