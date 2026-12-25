import {
  TaxRuleDefinition,
  RuleLifecycleStatus,
  GCCJurisdiction,
  TaxType,
} from '../types';
import { GCC_STATUTORY_RULES_CATALOG } from '../rules/gcc-rules.catalog';

export interface RuleQueryFilter {
  jurisdiction?: GCCJurisdiction;
  taxType?: TaxType | 'ALL';
  taxPointDate?: string; // ISO date YYYY-MM-DD
  includeNonPublished?: boolean; // Defaults to false in production
  version?: string;
}

export class RuleRegistry {
  private static instance: RuleRegistry;
  private rules: Map<string, TaxRuleDefinition> = new Map();

  constructor() {
    this.seedStatutoryCatalog();
  }

  public static getInstance(): RuleRegistry {
    if (!RuleRegistry.instance) {
      RuleRegistry.instance = new RuleRegistry();
    }
    return RuleRegistry.instance;
  }

  private seedStatutoryCatalog(): void {
    for (const rule of GCC_STATUTORY_RULES_CATALOG) {
      const key = this.getRuleKey(rule.ruleId, rule.version);
      this.rules.set(key, { ...rule });
    }
  }

  public getRuleKey(ruleId: string, version: string): string {
    return `${ruleId}::${version}`;
  }

  /**
   * Registers a new rule draft.
   */
  public registerDraftRule(rule: Omit<TaxRuleDefinition, 'lifecycleStatus' | 'verificationStatus' | 'reviewStatus' | 'createdAt' | 'updatedAt'>): TaxRuleDefinition {
    const key = this.getRuleKey(rule.ruleId, rule.version);
    if (this.rules.has(key)) {
      throw new Error(`Rule with ID '${rule.ruleId}' and version '${rule.version}' already exists in registry.`);
    }

    const now = new Date().toISOString();
    const draftRule: TaxRuleDefinition = {
      ...rule,
      lifecycleStatus: 'DRAFT',
      verificationStatus: 'UNVERIFIED',
      reviewStatus: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };

    this.rules.set(key, draftRule);
    return draftRule;
  }

  /**
   * Transitions a rule through the lifecycle: DRAFT -> REVIEW -> APPROVED -> PUBLISHED
   */
  public submitForReview(ruleId: string, version: string, reviewerComments?: string): TaxRuleDefinition {
    const rule = this.getRule(ruleId, version);
    if (rule.lifecycleStatus !== 'DRAFT') {
      throw new Error(`Cannot submit rule '${ruleId}' for review from state '${rule.lifecycleStatus}'. Must be in 'DRAFT'.`);
    }

    rule.lifecycleStatus = 'REVIEW';
    rule.reviewStatus = 'IN_REVIEW';
    rule.updatedAt = new Date().toISOString();
    return rule;
  }

  public approveRule(ruleId: string, version: string, approverId: string): TaxRuleDefinition {
    const rule = this.getRule(ruleId, version);
    if (rule.lifecycleStatus !== 'REVIEW') {
      throw new Error(`Cannot approve rule '${ruleId}' from state '${rule.lifecycleStatus}'. Must be in 'REVIEW'.`);
    }
    if ((rule as any).createdBy && (rule as any).createdBy === approverId) {
      throw new Error(`SOD_VIOLATION: Rule author '${approverId}' cannot approve their own rule '${ruleId}'.`);
    }

    rule.lifecycleStatus = 'APPROVED';
    rule.reviewStatus = 'APPROVED';
    rule.verificationStatus = 'VERIFIED';
    rule.approvedBy = approverId;
    rule.approvedAt = new Date().toISOString();
    rule.updatedAt = new Date().toISOString();
    return rule;
  }

  public publishRule(ruleId: string, version: string, publisherId: string): TaxRuleDefinition {
    const rule = this.getRule(ruleId, version);
    if (rule.lifecycleStatus !== 'APPROVED') {
      throw new Error(`Cannot publish rule '${ruleId}' from state '${rule.lifecycleStatus}'. Must be in 'APPROVED' before publishing.`);
    }

    rule.lifecycleStatus = 'PUBLISHED';
    rule.publishedBy = publisherId;
    rule.publishedAt = new Date().toISOString();
    rule.updatedAt = new Date().toISOString();
    return rule;
  }

  public deprecateRule(ruleId: string, version: string, effectiveToDate: string): TaxRuleDefinition {
    const rule = this.getRule(ruleId, version);
    rule.lifecycleStatus = 'DEPRECATED';
    rule.effectiveTo = effectiveToDate;
    rule.updatedAt = new Date().toISOString();
    return rule;
  }

  public getRule(ruleId: string, version?: string): TaxRuleDefinition {
    if (version) {
      const key = this.getRuleKey(ruleId, version);
      const rule = this.rules.get(key);
      if (!rule) {
        throw new Error(`Rule '${ruleId}' version '${version}' not found.`);
      }
      return rule;
    }

    // Find latest published version (never return DRAFT/DEPRECATED by default when version omitted)
    const published = Array.from(this.rules.values()).filter(
      (r) => r.ruleId === ruleId && r.lifecycleStatus === 'PUBLISHED'
    );
    const pool = published.length > 0
      ? published
      : Array.from(this.rules.values()).filter((r) => r.ruleId === ruleId);
    if (pool.length === 0) {
      throw new Error(`Rule '${ruleId}' not found in registry.`);
    }
    if (published.length === 0) {
      throw new Error(`No PUBLISHED version available for rule '${ruleId}'.`);
    }

    pool.sort((a, b) => (b.version > a.version ? 1 : -1));
    return pool[0];
  }

  /**
   * Queries applicable rules for a jurisdiction, tax type, and tax point date.
   * STRICT ENFORCEMENT: Only PUBLISHED rules execute in production.
   * Historical dates query the exact rule version effective on that date.
   */
  public queryApplicableRules(filter: RuleQueryFilter): TaxRuleDefinition[] {
    const targetDate = filter.taxPointDate ? filter.taxPointDate.substring(0, 10) : new Date().toISOString().substring(0, 10);
    const results: TaxRuleDefinition[] = [];

    for (const rule of this.rules.values()) {
      // 1. Production Lifecycle Constraint: ONLY PUBLISHED RULES EXECUTE
      if (!filter.includeNonPublished && rule.lifecycleStatus !== 'PUBLISHED') {
        continue;
      }

      // 2. Jurisdiction Filter
      if (filter.jurisdiction && rule.jurisdiction !== filter.jurisdiction) {
        continue;
      }

      // 3. Tax Type Filter
      if (filter.taxType && filter.taxType !== 'ALL' && rule.taxType !== filter.taxType) {
        continue;
      }

      // 4. Specific Version Filter
      if (filter.version && rule.version !== filter.version) {
        continue;
      }

      // 5. Effective Date Range Check (Reproducibility)
      if (rule.effectiveFrom && targetDate < rule.effectiveFrom) {
        continue; // Transaction occurred before rule was effective
      }
      if (rule.effectiveTo && targetDate > rule.effectiveTo) {
        continue; // Rule has expired prior to transaction
      }

      results.push(rule);
    }

    return results;
  }

  public getAllRules(): TaxRuleDefinition[] {
    return Array.from(this.rules.values());
  }
}
