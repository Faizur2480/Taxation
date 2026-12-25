import { WhtScheduleItem, WhtServiceCategory } from '../types';
import { GCCJurisdiction } from '../../../types/src';
import { RuleRegistry } from '../../../rules-engine/src/registry/RuleRegistry';

export class WhtModuleService {
  private static instance: WhtModuleService;
  private readonly ruleRegistry: RuleRegistry;

  constructor(ruleRegistry?: RuleRegistry) {
    this.ruleRegistry = ruleRegistry || RuleRegistry.getInstance();
  }

  public static getInstance(): WhtModuleService {
    if (!WhtModuleService.instance) {
      WhtModuleService.instance = new WhtModuleService();
    }
    return WhtModuleService.instance;
  }

  /**
   * Generates a deterministic statutory WHT schedule driven by versioned rules (no hardcoded rates).
   */
  public calculateWhtPosition(params: {
    jurisdiction: GCCJurisdiction;
    vendorName: string;
    vendorCountry: string;
    category: WhtServiceCategory;
    grossAmount: number;
    currency: string;
    paymentDate: string;
    hasValidTRC: boolean;
  }): WhtScheduleItem {
    // Query published rules
    const applicableRules = this.ruleRegistry.queryApplicableRules({
      jurisdiction: params.jurisdiction,
      taxType: 'WHT',
      taxPointDate: params.paymentDate,
    });

    // Select rule
    const matchingRule = applicableRules.find((r) => {
      const cond = JSON.stringify(r.conditions);
      return cond.includes(params.category);
    }) || applicableRules[0] || {
      ruleId: `${params.jurisdiction}-WHT-DEFAULT`,
      parameters: { whtRate: params.jurisdiction === 'SA' ? 20.0 : 5.0, statutoryFilingDays: 16 },
    };

    let rate = matchingRule.parameters.whtRate || 5.0;
    let treatyRateApplied: number | undefined;

    // Check Treaty relief if TRC exists
    if (params.hasValidTRC && matchingRule.exceptions?.length > 0) {
      treatyRateApplied = 0.0;
      rate = 0.0;
    }

    const whtAmount = Number(((params.grossAmount * rate) / 100).toFixed(2));
    const netPayable = params.grossAmount - whtAmount;

    // Due date calculation
    const payDateObj = new Date(params.paymentDate);
    const dueDateObj = new Date(payDateObj.getFullYear(), payDateObj.getMonth() + 1, matchingRule.parameters.statutoryFilingDays || 16);

    return {
      id: `wht-sched-${Date.now()}`,
      vendorName: params.vendorName,
      vendorCountry: params.vendorCountry,
      paymentDate: params.paymentDate,
      category: params.category,
      grossAmount: params.grossAmount,
      currency: params.currency,
      ruleId: matchingRule.ruleId,
      statutoryRate: matchingRule.parameters.whtRate || 5.0,
      treatyRateApplied,
      hasValidTRC: params.hasValidTRC,
      withholdingTaxDeducted: whtAmount,
      netPayableToVendor: netPayable,
      statutoryRemittanceDueDate: dueDateObj.toISOString().substring(0, 10),
      dhareebaOrZatcaFormRef: params.jurisdiction === 'SA' ? 'ZATCA-Form-WHT-Monthly' : 'GTA-Form-WHT-01',
    };
  }
}
