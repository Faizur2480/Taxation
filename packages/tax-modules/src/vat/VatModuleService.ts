import { VatReturnSchedule } from '../types';
import { GCCJurisdiction } from '../../../types/src';
import { RuleRegistry } from '../../../rules-engine/src/registry/RuleRegistry';

export class VatModuleService {
  private static instance: VatModuleService;
  private readonly ruleRegistry: RuleRegistry;

  constructor(ruleRegistry?: RuleRegistry) {
    this.ruleRegistry = ruleRegistry || RuleRegistry.getInstance();
  }

  public static getInstance(): VatModuleService {
    if (!VatModuleService.instance) {
      VatModuleService.instance = new VatModuleService();
    }
    return VatModuleService.instance;
  }

  /**
   * Calculates a complete statutory periodic VAT Return schedule using versioned rules.
   */
  public generateVatReturn(params: {
    jurisdiction: GCCJurisdiction;
    returnPeriod: string;
    standardRatedSupplies: number;
    zeroRatedSupplies: number;
    exemptSupplies: number;
    reverseChargeImportedServices: number;
    standardRatedPurchases: number;
    currency: string;
  }): VatReturnSchedule {
    const rules = this.ruleRegistry.queryApplicableRules({
      jurisdiction: params.jurisdiction,
      taxType: 'VAT',
    });

    const standardRule = rules.find((r) => !r.parameters.reverseChargeApplicable) || rules[0] || {
      version: '1.0.0',
      parameters: { standardRate: params.jurisdiction === 'SA' ? 15.0 : params.jurisdiction === 'BH' ? 10.0 : 5.0 },
    };

    const standardRate = standardRule.parameters.standardRate || 5.0;

    const outputVat = Number(((params.standardRatedSupplies * standardRate) / 100).toFixed(2));
    const rcmVatDue = Number(((params.reverseChargeImportedServices * standardRate) / 100).toFixed(2));
    const totalOutputVat = outputVat + rcmVatDue;

    const recoverableInputVat = Number(((params.standardRatedPurchases * standardRate) / 100).toFixed(2));
    const netVatPayable = totalOutputVat - recoverableInputVat;

    return {
      returnPeriod: params.returnPeriod,
      jurisdiction: params.jurisdiction,
      standardRatedSupplies: params.standardRatedSupplies,
      standardRatedOutputVat: outputVat,
      zeroRatedSupplies: params.zeroRatedSupplies,
      exemptSupplies: params.exemptSupplies,
      reverseChargeImportedServices: params.reverseChargeImportedServices,
      reverseChargeVatDue: rcmVatDue,
      totalOutputVatDue: totalOutputVat,
      standardRatedPurchases: params.standardRatedPurchases,
      recoverableInputVat: recoverableInputVat,
      netVatPayableOrRefund: netVatPayable,
      currency: params.currency,
      ruleVersionUsed: standardRule.version,
    };
  }
}
