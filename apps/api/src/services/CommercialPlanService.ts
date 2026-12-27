export type CommercialPlanTier = 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';

export const PLAN_TIER_RANK: Record<CommercialPlanTier, number> = {
  STARTER: 1,
  PROFESSIONAL: 2,
  BUSINESS: 3,
  ENTERPRISE: 4,
};

export interface CommercialPlanDefinition {
  tier: CommercialPlanTier;
  nameEn: string;
  nameAr: string;
  targetCustomer: string;
  maxJurisdictions: number;
  maxLegalEntities: number;
  maxUsers: number;
  monthlySyncQuota: number;
  monthlyOcrPagesQuota: number;
  includedConnectorTiers: CommercialPlanTier[];
  features: string[];
  subjectToCertification: boolean;
}

export const COMMERCIAL_PLAN_CATALOG: Record<CommercialPlanTier, CommercialPlanDefinition> = {
  STARTER: {
    tier: 'STARTER',
    nameEn: 'Starter',
    nameAr: 'الأساسية',
    targetCustomer: 'Small consultancy',
    maxJurisdictions: 1,
    maxLegalEntities: 3,
    maxUsers: 5,
    monthlySyncQuota: 250,
    monthlyOcrPagesQuota: 200,
    includedConnectorTiers: ['STARTER'],
    features: ['Single selected GCC jurisdiction', 'Core tax & compliance workspace', 'Standard communications & storage'],
    subjectToCertification: true,
  },
  PROFESSIONAL: {
    tier: 'PROFESSIONAL',
    nameEn: 'Professional',
    nameAr: 'الاحترافية',
    targetCustomer: 'Growing tax practice',
    maxJurisdictions: 2,
    maxLegalEntities: 10,
    maxUsers: 20,
    monthlySyncQuota: 2_000,
    monthlyOcrPagesQuota: 1_500,
    includedConnectorTiers: ['STARTER', 'PROFESSIONAL'],
    features: ['Up to 2 GCC jurisdictions', 'OCR & bank statement imports', 'Webhook & payment connectors', 'Multi-entity practice workflows'],
    subjectToCertification: true,
  },
  BUSINESS: {
    tier: 'BUSINESS',
    nameEn: 'Business',
    nameAr: 'الأعمال',
    targetCustomer: 'Regional consultancy',
    maxJurisdictions: 6,
    maxLegalEntities: 50,
    maxUsers: 100,
    monthlySyncQuota: 25_000,
    monthlyOcrPagesQuota: 10_000,
    includedConnectorTiers: ['STARTER', 'PROFESSIONAL', 'BUSINESS'],
    features: ['Up to 6 GCC jurisdictions (subject to certification)', 'e-Invoicing readiness packs', 'Advanced consolidated reporting', 'ERP sandbox & webhook pipelines'],
    subjectToCertification: true,
  },
  ENTERPRISE: {
    tier: 'ENTERPRISE',
    nameEn: 'Enterprise',
    nameAr: 'المؤسسات',
    targetCustomer: 'Corporate groups and large firms',
    maxJurisdictions: 6,
    maxLegalEntities: 500,
    maxUsers: 1_000,
    monthlySyncQuota: 500_000,
    monthlyOcrPagesQuota: 100_000,
    includedConnectorTiers: ['STARTER', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE'],
    features: ['All 6 GCC jurisdictions multi-entity (subject to certification)', 'Premium ERP connectors (SAP / Oracle / D365)', 'Enterprise SSO (Entra ID / Okta)', 'Dedicated onboarding & SLA options'],
    subjectToCertification: true,
  },
};

export const COMMERCIAL_REVENUE_STREAMS = [
  'Base subscription',
  'Additional legal entity packs',
  'Additional jurisdiction packs',
  'Premium ERP connectors',
  'E-invoicing integrations',
  'OCR and AI usage',
  'Advanced reporting',
  'Enterprise SSO and deployment options',
  'Professional services and onboarding',
];

export class CommercialPlanService {
  public static listPlans(): CommercialPlanDefinition[] {
    return (['STARTER', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE'] as CommercialPlanTier[]).map(
      (tier) => ({ ...COMMERCIAL_PLAN_CATALOG[tier] })
    );
  }

  public static resolveTier(raw?: string | null): CommercialPlanTier {
    const upper = String(raw || 'ENTERPRISE').trim().toUpperCase();
    if (upper in COMMERCIAL_PLAN_CATALOG) return upper as CommercialPlanTier;
    return 'ENTERPRISE';
  }

  public static getPlan(raw?: string | null): CommercialPlanDefinition {
    return { ...COMMERCIAL_PLAN_CATALOG[this.resolveTier(raw)] };
  }

  public static isPlanEligible(tenantTierRaw: string | null | undefined, requiredTier: CommercialPlanTier): boolean {
    const tenantTier = this.resolveTier(tenantTierRaw);
    return PLAN_TIER_RANK[tenantTier] >= PLAN_TIER_RANK[requiredTier];
  }
}
