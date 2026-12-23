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

export type PluginCapability =
  | 'GL_JOURNAL_IMPORT'
  | 'AP_INVOICE_INGEST'
  | 'WHT_PRECHECK_TRIGGER'
  | 'E_INVOICE_XML_READY'
  | 'WEBHOOK_RECEIVER_HMAC'
  | 'MASTER_DATA_SYNC';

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
  category: 'ERP' | 'TAX_AUTHORITY' | 'WEBHOOK';
  descriptionEn: string;
  descriptionAr: string;
  supportedJurisdictions: GCCJurisdiction[];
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
