/**
 * @gcc-tax/config
 * Centralized Environment Configuration, Country Packs, Tenant Configuration,
 * Feature Flags, and Swappable AI Provider Abstraction.
 */

export * from './environment';

export {
  UAE_COUNTRY_PACK,
  SA_COUNTRY_PACK,
  QA_COUNTRY_PACK,
  BH_COUNTRY_PACK,
  OM_COUNTRY_PACK,
  KW_COUNTRY_PACK,
  UNSUPPORTED_COUNTRY_PACK,
  COUNTRY_PACKS,
  getCountryPack,
  isCountryCertified,
  jurisdictionCode3ToCode2,
  jurisdictionCode2ToCode3,
} from './country-pack';

export {
  GLOBAL_CORE,
  setTenantOverride,
  getTenantOverride,
  resolveTenantConfig,
} from './tenant-config';

export {
  flagService,
  isFeatureEnabled,
  resolveFeature,
} from './feature-flags';

export {
  aiProviderRegistry,
  getAIProviderForTenant,
  LocalStubAIProvider,
  GeminiAIProvider,
  AzureOpenAIProvider,
  AnthropicAIProvider,
  AIProviderRegistry,
} from './ai-provider';

export type {
  CountryPack,
  CountryPaymentRail,
  CountryComplianceRule,
  EInvoicingStandard,
  TaxRegime,
} from './country-pack';

export type {
  GlobalCoreConfig,
  TenantConfigOverride,
  ResolvedTenantConfig,
} from './tenant-config';

export type { FlagSource, FlagResolution } from './feature-flags';

export type {
  AIProviderName,
  AICompletionRequest,
  AICompletionResponse,
  AIStreamRequest,
  AIProvider,
  AIStreamHandler,
} from './ai-provider';
