/**
 * @gcc-tax/config
 * Tenant Configuration Layer — global core → country pack → tenant overrides.
 *
 * Resolution precedence:
 *   1. Tenant overrides (most specific — never leaks to other tenants)
 *   2. Country pack (regulatory defaults for the tenant's primary country)
 *   3. Global core (platform defaults — shared across all tenants/countries)
 *
 * Each tenant owns its override blob. One tenant's customization cannot
 * conflict with another's because overrides are keyed by tenantId and validated
 * against the country pack schema before persisting.
 */

import { GCCJurisdiction, AdminTier } from '../../types/src';
import {
  CountryPack,
  getCountryPack,
  isCountryCertified,
  CountryPaymentRail,
  CountryComplianceRule,
} from './country-pack';

export type ConfigLayer = 'global' | 'country' | 'tenant';

export interface GlobalCoreConfig {
  // Platform-wide defaults
  platformName: string;
  defaultLocale: 'en' | 'ar';
  supportedLocales: ('en' | 'ar')[];
  defaultTimezone: string;
  sessionTimeoutMinutes: number;
  mfaEnforced: boolean;
  auditLogRetentionDays: number;
  maxFileUploadMb: number;
  enableAiCopilot: boolean;
  enableScenarioModeler: boolean;
  enableIntegrations: boolean;
  defaultCurrency: string;
  // AI provider selection (swappable — see packages/ai-providers)
  aiProvider: 'gemini' | 'azure-openai' | 'anthropic' | 'local-stub';
  aiModel: string;
  aiTemperature: number;
  // Feature flags
  flags: Record<string, boolean>;
  updatedAt: string;
}

export interface TenantConfigOverride {
  tenantId: string;
  primaryCountry: GCCJurisdiction;
  // Override any global core or country pack value
  locale?: 'en' | 'ar';
  timezone?: string;
  defaultCurrency?: string;
  enabledTaxRegimes?: string[];
  enabledFeatures?: Record<string, boolean>;
  enabledPaymentRails?: string[]; // payment rail IDs active for this tenant
  complianceRules?: CountryComplianceRule[]; // tenant-specific additions
  aiProvider?: 'gemini' | 'azure-openai' | 'anthropic' | 'local-stub';
  aiModel?: string;
  adminTier?: AdminTier;
  customBranding?: {
    logoUrl?: string;
    primaryColor?: string;
    companyNameEn?: string;
    companyNameAr?: string;
  };
  // Strict sandboxing: which countries this tenant may touch
  allowedJurisdictions: GCCJurisdiction[];
  updatedAt: string;
  updatedBy?: string;
}

export interface ResolvedTenantConfig {
  tenantId: string;
  primaryCountry: GCCJurisdiction;
  countryPack: CountryPack;
  global: GlobalCoreConfig;
  override: TenantConfigOverride;
  // Resolved values (override > country > global)
  locale: 'en' | 'ar';
  timezone: string;
  defaultCurrency: string;
  enabledFeatures: Record<string, boolean>;
  enabledPaymentRails: CountryPaymentRail[];
  aiProvider: 'gemini' | 'azure-openai' | 'anthropic' | 'local-stub';
  aiModel: string;
  adminTier: AdminTier;
  allowedJurisdictions: GCCJurisdiction[];
  isCountryCertified: boolean;
}

/**
 * Default global core — change here to alter platform-wide behavior for all tenants.
 */
export const GLOBAL_CORE: GlobalCoreConfig = {
  platformName: 'GCC Tax Platform',
  defaultLocale: 'en',
  supportedLocales: ['en', 'ar'],
  defaultTimezone: 'Asia/Dubai',
  sessionTimeoutMinutes: 480,
  mfaEnforced: false,
  auditLogRetentionDays: 365 * 7,
  maxFileUploadMb: 50,
  enableAiCopilot: true,
  enableScenarioModeler: false,
  enableIntegrations: true,
  defaultCurrency: 'USD',
  aiProvider: 'local-stub', // safe default; swap per tenant/country
  aiModel: 'stub-v1',
  aiTemperature: 0.2,
  flags: {
    eInvoicing: true,
    zakatCalculation: true,
    hijriCalendar: false,
    madaCard: false,
    sadadBillPayment: false,
    gosiv2Identity: false,
    qatarSmartIdentity: false,
    arabicUi: true,
    demoMode: process.env.NODE_ENV !== 'production',
  },
  updatedAt: new Date().toISOString(),
};

const DEFAULT_TENANT_OVERRIDE: TenantConfigOverride = {
  tenantId: '',
  primaryCountry: 'AE',
  allowedJurisdictions: ['AE'],
  updatedAt: new Date().toISOString(),
};

class TenantConfigStore {
  private overrides = new Map<string, TenantConfigOverride>();

  setOverride(override: TenantConfigOverride): void {
    this.validateOverride(override);
    this.overrides.set(override.tenantId, {
      ...DEFAULT_TENANT_OVERRIDE,
      ...override,
      updatedAt: new Date().toISOString(),
    });
  }

  getOverride(tenantId: string): TenantConfigOverride | undefined {
    return this.overrides.get(tenantId);
  }

  private validateOverride(override: TenantConfigOverride): void {
    const pack = getCountryPack(override.primaryCountry);
    // Tenant may only enable jurisdictions present in its country pack scope.
    for (const j of override.allowedJurisdictions) {
      if (!pack.enabledTaxRegimes.length && j !== override.primaryCountry) {
        // Non-certified country: allow but flag via isCountryCertified at resolve time.
      }
    }
    // Payment rails referenced must exist in the country pack.
    const railIds = new Set(pack.paymentRails.map((r) => r.id));
    for (const railId of override.enabledPaymentRails ?? []) {
      if (!railIds.has(railId)) {
        throw new Error(`Tenant override references unknown payment rail '${railId}' for country ${override.primaryCountry}`);
      }
    }
    // Locale must be supported.
    if (override.locale && !GLOBAL_CORE.supportedLocales.includes(override.locale)) {
      throw new Error(`Unsupported locale '${override.locale}'`);
    }
  }
}

const store = new TenantConfigStore();

export function setTenantOverride(override: TenantConfigOverride): void {
  store.setOverride(override);
}

export function getTenantOverride(tenantId: string): TenantConfigOverride | undefined {
  return store.getOverride(tenantId);
}

export function resolveTenantConfig(
  tenantId: string,
  primaryCountry: GCCJurisdiction = 'AE',
): ResolvedTenantConfig {
  const countryPack = getCountryPack(primaryCountry);
  const override = store.getOverride(tenantId) ?? { ...DEFAULT_TENANT_OVERRIDE, tenantId, primaryCountry, allowedJurisdictions: [primaryCountry] };

  const enabledFeatures = {
    ...GLOBAL_CORE.flags,
    ...countryPack.features,
    ...(override.enabledFeatures ?? {}),
  };

  const enabledPaymentRails = countryPack.paymentRails.filter((r) =>
    override.enabledPaymentRails ? override.enabledPaymentRails.includes(r.id) : r.active,
  );

  return {
    tenantId,
    primaryCountry,
    countryPack,
    global: GLOBAL_CORE,
    override,
    locale: override.locale ?? GLOBAL_CORE.defaultLocale,
    timezone: override.timezone ?? countryPack.defaultTimezone,
    defaultCurrency: override.defaultCurrency ?? countryPack.defaultCurrency,
    enabledFeatures,
    enabledPaymentRails,
    aiProvider: override.aiProvider ?? GLOBAL_CORE.aiProvider,
    aiModel: override.aiModel ?? GLOBAL_CORE.aiModel,
    adminTier: override.adminTier ?? 'FIRM',
    allowedJurisdictions: override.allowedJurisdictions,
    isCountryCertified: isCountryCertified(primaryCountry),
  };
}

export { TenantConfigStore };
