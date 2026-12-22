import { ITaxEngineService, IJurisdictionRulePack } from '@/packages/domain-contracts/src/index';
import { GCCJurisdiction, TaxPrecheckResponseDTO, TransactionPayloadDTO } from '@/packages/types/src/index';
import { QatarRulePack } from '../rules/qa/QatarRulePack';
import { UAERulePack } from '../rules/ae/UAERulePack';
import { SaudiRulePack } from '../rules/sa/SaudiRulePack';
import { BahrainRulePack } from '../rules/bh/BahrainRulePack';
import { OmanRulePack } from '../rules/om/OmanRulePack';
import { KuwaitRulePack } from '../rules/kw/KuwaitRulePack';

export class DeterministicTaxEngine implements ITaxEngineService {
  private readonly rulePacks = new Map<string, IJurisdictionRulePack>();

  constructor() {
    // Automatically register all 6 official GCC jurisdiction rule packs
    const qa = new QatarRulePack();
    const ae = new UAERulePack();
    const sa = new SaudiRulePack();
    const bh = new BahrainRulePack();
    const om = new OmanRulePack();
    const kw = new KuwaitRulePack();

    this.registerRulePack(qa);
    this.registerRulePack(ae);
    this.registerRulePack(sa);
    this.registerRulePack(bh);
    this.registerRulePack(om);
    this.registerRulePack(kw);
  }

  public normalizeJurisdiction(code?: string): GCCJurisdiction {
    if (!code) return 'AE';
    const c = code.toUpperCase().trim();
    if (c === 'UAE' || c === 'AE') return 'AE';
    if (c === 'QAT' || c === 'QA') return 'QA';
    if (c === 'SAU' || c === 'SA') return 'SA';
    if (c === 'BHR' || c === 'BH') return 'BH';
    if (c === 'OMN' || c === 'OM') return 'OM';
    if (c === 'KWT' || c === 'KW') return 'KW';
    return c as GCCJurisdiction;
  }

  registerRulePack(rulePack: IJurisdictionRulePack): void {
    const code2 = rulePack.jurisdictionCode;
    this.rulePacks.set(code2, rulePack);

    // Map 3-letter alias
    const aliasMap: Record<string, string> = {
      AE: 'UAE',
      QA: 'QAT',
      SA: 'SAU',
      BH: 'BHR',
      OM: 'OMN',
      KW: 'KWT',
    };
    if (aliasMap[code2]) {
      this.rulePacks.set(aliasMap[code2], rulePack);
    }
  }

  getRulePack(jurisdiction: string): IJurisdictionRulePack {
    const norm = this.normalizeJurisdiction(jurisdiction);
    const pack = this.rulePacks.get(norm) || this.rulePacks.get(jurisdiction.toUpperCase());
    if (!pack) {
      throw new Error(`Jurisdiction '${jurisdiction}' does not have an active or approved rule pack registered.`);
    }
    return pack;
  }

  /**
   * Deterministic Tax Evaluation:
   * Explicitly driven by jurisdiction, line items, and transaction payload.
   * Currency is purely monetary and NEVER determines tax rules.
   */
  evaluate(payload: TransactionPayloadDTO): TaxPrecheckResponseDTO {
    const normalizedJurisdiction = this.normalizeJurisdiction(payload.sourceJurisdiction);
    const pack = this.getRulePack(normalizedJurisdiction);

    const evaluationPayload: TransactionPayloadDTO = {
      ...payload,
      sourceJurisdiction: normalizedJurisdiction,
    };

    return pack.evaluateTransaction(evaluationPayload);
  }

  listActiveRulePacks(): Array<{
    jurisdiction: GCCJurisdiction;
    version: string;
    authority: string;
    standardVAT: number;
    citRate: string;
  }> {
    const unique = new Map<GCCJurisdiction, IJurisdictionRulePack>();
    for (const p of this.rulePacks.values()) {
      unique.set(p.jurisdictionCode, p);
    }

    return Array.from(unique.values()).map((p) => ({
      jurisdiction: p.jurisdictionCode,
      version: p.rulePackVersion,
      authority: p.authorityName,
      standardVAT: p.standardVATRate,
      citRate: p.primaryCITRate,
    }));
  }
}
