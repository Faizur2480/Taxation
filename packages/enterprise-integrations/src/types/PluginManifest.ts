import { GCCJurisdiction } from '../../../types/src';
import { IntegrationSystemType } from './index';

export type PluginReadinessTier =
  | 'SANDBOX_SIMULATION'
  | 'WEBHOOK_FRAMEWORK_READY'
  | 'LIVE_CERTIFIED';

export type PluginInstallStatus =
  | 'NOT_INSTALLED'
  | 'CONFIGURED'
  | 'ACTIVE'
  | 'SUSPENDED';

export type PluginHealthStatus =
  | 'UNKNOWN'
  | 'HEALTHY'
  | 'DEGRADED'
  | 'UNREACHABLE';

export type PluginCategory =
  | 'ERP'
  | 'E_INVOICING'
  | 'TAX_AUTHORITY'
  | 'BANKING'
  | 'PAYMENTS'
  | 'IDENTITY'
  | 'OCR'
  | 'COMMUNICATIONS'
  | 'STORAGE'
  | 'WEBHOOK';

export type PluginPlanTier = 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';

export type PluginCountryCertStatus =
  | 'NOT_APPLICABLE'
  | 'REVIEW_PENDING'
  | 'INTERNAL_VALIDATED'
  | 'SME_APPROVED'
  | 'LIVE_CERTIFIED';

export type PluginCapability =
  | 'GL_JOURNAL_IMPORT'
  | 'AP_INVOICE_INGEST'
  | 'WHT_PRECHECK_TRIGGER'
  | 'E_INVOICE_XML_READY'
  | 'WEBHOOK_RECEIVER_HMAC'
  | 'MASTER_DATA_SYNC'
  | 'BANK_STATEMENT_IMPORT'
  | 'PAYMENT_COLLECTION'
  | 'SSO_OIDC_SAML'
  | 'DOCUMENT_OCR_BILINGUAL'
  | 'TRANSACTIONAL_EMAIL'
  | 'CLOUD_DOCUMENT_STORAGE';

export interface PluginConfigField {
  key: string;
  labelEn: string;
  labelAr: string;
  type: 'url' | 'text' | 'select' | 'secret';
  required: boolean;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface PluginManifest {
  id: string;
  code: string;
  systemType: IntegrationSystemType;
  nameEn: string;
  nameAr: string;
  vendor: string;
  version: string;
  category: PluginCategory;
  descriptionEn: string;
  descriptionAr: string;
  supportedJurisdictions: GCCJurisdiction[];
  countryCertification: Partial<Record<GCCJurisdiction, PluginCountryCertStatus>>;
  minimumPlanTier: PluginPlanTier;
  requiresApproval: boolean;
  meterUnit?: string;
  compatibilityNote?: string;
  capabilities: PluginCapability[];
  requiredPermissions: string[];
  readinessTier: PluginReadinessTier;
  readinessNoteEn: string;
  readinessNoteAr: string;
  configSchema: PluginConfigField[];
  documentationRef: string;
}

export interface PluginConfigValidationResult {
  valid: boolean;
  errors: string[];
  sanitizedConfig: Record<string, string>;
}
