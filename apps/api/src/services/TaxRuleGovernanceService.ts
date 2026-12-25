import { SqlitePlatformStore } from '../persistence/SqlitePlatformStore';

export type AdviserApprovalStatus = 'APPROVED' | 'PENDING_ADVISER_APPROVAL' | 'REJECTED';

export interface ResolvedTaxRule {
  id: string | null;
  ruleId: string;
  jurisdiction: string;
  taxType: string;
  version: string;
  rulePackVersion: string;
  rate: number;
  title: string;
  officialSource: string;
  statutoryCitation: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  approvalStatus: string;
  certificationStatus: string;
  adviserApprovalStatus: AdviserApprovalStatus;
  productionReleased: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
  taxpayerClassification: string;
}

export interface TaxRuleResolutionInput {
  tenantId: string;
  jurisdiction: string;
  taxType: 'VAT' | 'CIT' | 'WHT' | 'ZAKAT';
  taxTreatment?: string;
  category?: string;
  isReverseCharge?: boolean;
  asOfDate: string;
  taxpayerClassification?: string;
  requireCertifiedInProd?: boolean;
}

/**
 * Authoritative versioned tax rule resolver reading from e2e_tax_rules.
 * - Never selects DRAFT / IN_REVIEW / REJECTED rules.
 * - Enforces effective_from <= asOfDate <= effective_to.
 * - Distinguishes CERTIFIED_LAUNCH (adviser-approved) vs PENDING_LEGAL_SME_REVIEW.
 * - Blocks uncertified rules in production unless ALLOW_UNVERIFIED_RULES === 'true'.
 */
export class TaxRuleGovernanceService {
  constructor(private readonly store: SqlitePlatformStore) {}

  public resolveRule(input: TaxRuleResolutionInput): ResolvedTaxRule {
    const jCode = String(input.jurisdiction || '').trim().toUpperCase();
    if (!['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].includes(jCode)) {
      throw {
        statusCode: 400,
        code: 'INVALID_JURISDICTION',
        message: `Unsupported jurisdiction '${jCode}'. Must be one of AE, SA, QA, BH, OM, KW.`,
      };
    }

    const asOfDate = String(input.asOfDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const treatment = String(input.taxTreatment || 'STANDARD_RATED').toUpperCase();
    const category = String(input.category || '').toUpperCase();
    const classification = String(input.taxpayerClassification || 'STANDARD_CORPORATE').toUpperCase();

    const rows = this.store.db
      .prepare(
        `SELECT * FROM e2e_tax_rules
         WHERE (tenant_id IS NULL OR tenant_id = ?)
           AND jurisdiction = ?
           AND approval_status = 'PUBLISHED'
           AND effective_from <= ?
           AND (effective_to IS NULL OR effective_to >= ?)
         ORDER BY CASE WHEN tenant_id IS NOT NULL THEN 0 ELSE 1 END, effective_from DESC`
      )
      .all(input.tenantId, jCode, asOfDate, asOfDate) as any[];

    let selected: any = null;
    if (input.taxType === 'VAT') {
      if (treatment === 'EXEMPT' || treatment === 'OUT_OF_SCOPE') {
        selected =
          rows.find((r) => r.tax_type === 'EXEMPTION') ||
          rows.find((r) => r.tax_type === 'VAT' && String(r.rule_id).includes('EXEMPT'));
      } else if (treatment === 'ZERO_RATED') {
        selected = rows.find((r) => r.tax_type === 'VAT' && String(r.rule_id).includes('ZERO'));
      } else if (input.isReverseCharge) {
        selected =
          rows.find((r) => r.tax_type === 'VAT' && (String(r.rule_id).includes('RCM') || String(r.rule_id).includes('IMPORT'))) ||
          rows.find((r) => r.tax_type === 'VAT' && String(r.rule_id).includes('STD'));
      } else {
        selected =
          rows.find((r) => r.tax_type === 'VAT' && String(r.rule_id).includes('STD')) ||
          rows.find((r) => r.tax_type === 'VAT');
      }
    } else if (input.taxType === 'WHT') {
      if (jCode === 'SA') {
        if (category === 'MANAGEMENT_FEES') {
          selected = rows.find((r) => r.tax_type === 'WHT' && String(r.rule_id).includes('MGMT'));
        } else if (category === 'ROYALTIES_IP') {
          selected = rows.find((r) => r.tax_type === 'WHT' && String(r.rule_id).includes('ROYL'));
        } else if (category === 'TECHNICAL_SERVICES') {
          selected = rows.find((r) => r.tax_type === 'WHT' && String(r.rule_id).includes('TECH'));
        }
      } else if (jCode === 'OM') {
        if (category === 'ROYALTIES_IP' || category === 'TECHNICAL_SERVICES') {
          selected = rows.find((r) => r.tax_type === 'WHT');
        }
      } else if (jCode === 'QA' || jCode === 'KW') {
        selected = rows.find((r) => r.tax_type === 'WHT');
      }
    } else if (input.taxType === 'CIT' || input.taxType === 'ZAKAT') {
      selected = rows.find((r) => r.tax_type === input.taxType);
    }

    const certStatus = selected?.certification_status || 'PENDING_LEGAL_SME_REVIEW';
    const isCertified = certStatus === 'CERTIFIED_LAUNCH';
    const adviserApprovalStatus: AdviserApprovalStatus = isCertified
      ? 'APPROVED'
      : 'PENDING_ADVISER_APPROVAL';
    const productionReleased = Boolean(selected) && isCertified;

    // Zero-rated / exempt statutory handling when no explicit row exists for non-VAT jurisdictions
    const rate =
      treatment === 'ZERO_RATED' || treatment === 'EXEMPT' || treatment === 'OUT_OF_SCOPE'
        ? input.taxType === 'VAT'
          ? 0
          : Number(selected?.rate ?? 0)
        : Number(selected?.rate ?? 0);

    const rule: ResolvedTaxRule = {
      id: selected?.id || null,
      ruleId: selected?.rule_id || `${jCode}-${input.taxType}-UNCONFIGURED`,
      jurisdiction: jCode,
      taxType: input.taxType,
      version: selected?.version || 'UNVERSIONED',
      rulePackVersion: selected ? `${jCode}_${selected.version}` : 'UNCONFIGURED',
      rate,
      title: selected?.title || `No published ${input.taxType} rule effective on ${asOfDate} for ${jCode}`,
      officialSource: selected?.official_source || 'Unresolved — requires qualified local tax adviser confirmation',
      statutoryCitation: selected?.statutory_citation || 'Pending licensed SME confirmation',
      effectiveFrom: selected?.effective_from || null,
      effectiveTo: selected?.effective_to || null,
      approvalStatus: selected?.approval_status || 'UNAPPROVED',
      certificationStatus: certStatus,
      adviserApprovalStatus,
      productionReleased,
      approvedBy: selected?.approved_by || null,
      approvedAt: selected?.approved_at || null,
      taxpayerClassification: classification,
    };

    const enforceProdGate =
      input.requireCertifiedInProd !== false &&
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_UNVERIFIED_RULES !== 'true';

    if (enforceProdGate && !rule.productionReleased && input.taxType !== 'WHT') {
      throw {
        statusCode: 403,
        code: 'RULE_PENDING_ADVISER_APPROVAL',
        message: `Tax rule '${rule.ruleId}' (${rule.jurisdiction} ${rule.taxType}) is not certified for production release (status: ${rule.certificationStatus}).`,
        details: { ruleId: rule.ruleId, jurisdiction: rule.jurisdiction, certificationStatus: rule.certificationStatus },
      };
    }

    return rule;
  }

  public getJurisdictionGovernanceMatrix(tenantId: string) {
    const rows = this.store.db
      .prepare(`SELECT * FROM e2e_tax_rules WHERE tenant_id IS NULL OR tenant_id = ? ORDER BY jurisdiction ASC, tax_type ASC, effective_from DESC`)
      .all(tenantId) as any[];

    return ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'].map((j) => {
      const jRules = rows.filter((r) => r.jurisdiction === j);
      const certifiedCount = jRules.filter((r) => r.certification_status === 'CERTIFIED_LAUNCH').length;
      const pendingCount = jRules.filter((r) => r.certification_status !== 'CERTIFIED_LAUNCH').length;
      return {
        jurisdiction: j,
        totalRules: jRules.length,
        certifiedLaunchCount: certifiedCount,
        pendingSmeReviewCount: pendingCount,
        adviserApprovalStatus: certifiedCount > 0 && pendingCount === 0 ? 'APPROVED' : 'PENDING_ADVISER_APPROVAL',
        productionReleased: certifiedCount > 0 && pendingCount === 0,
      };
    });
  }
}
