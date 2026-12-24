/**
 * @gcc-tax/types
 * Core domain data models, DTOs, and API contracts for the GCC Tax & Compliance Platform.
 */

export type GCCJurisdiction = 'QA' | 'AE' | 'SA' | 'BH' | 'OM' | 'KW';
export type GCCJurisdictionCode3 = 'QAT' | 'UAE' | 'SAU' | 'BHR' | 'OMN' | 'KWT';
export type SupportedJurisdictionCode = GCCJurisdiction | GCCJurisdictionCode3 | 'ALL' | 'ALL_GCC';

export type TaxType = 'CIT' | 'WHT' | 'VAT' | 'ZAKAT' | 'QFZP' | 'EXCISE' | 'CUSTOMS' | 'ESR';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type VerificationStatus = 'UNVERIFIED' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';

// ==========================================
// 1. Roles & Permissions
// ==========================================
export type AppRole =
  | 'SUPER_ADMIN'
  | 'COMPANY_ADMIN'
  | 'CFO'
  | 'TAX_DIRECTOR'
  | 'PRACTICE_MANAGER'
  | 'TAX_MANAGER'
  | 'SENIOR_TAX_CONSULTANT'
  | 'TAX_CONSULTANT'
  | 'FINANCE_MANAGER'
  | 'ACCOUNTANT'
  | 'COMPLIANCE_OFFICER'
  | 'AUDITOR'
  | 'CLIENT_RELATIONSHIP_MANAGER'
  | 'OPERATIONS_EXECUTIVE'
  | 'EMPLOYEE'
  | 'CLIENT_USER';

export type PermissionCode = 
  // Company & Entities
  | 'company.read'
  | 'company.create'
  | 'company.update'
  | 'company.delete'
  | 'entity.read'
  | 'entity.create'
  | 'entity.update'
  // Transactions
  | 'transaction.read'
  | 'transaction.create'
  | 'transaction.update'
  | 'transaction.delete'
  | 'transaction.approve'
  // Tax Calculations & Rules
  | 'tax.read'
  | 'tax.calculate'
  | 'tax.precheck'
  | 'tax.review'
  | 'tax.override'
  | 'tax.file'
  | 'admin.tax_rules.manage'
  // Risk & Compliance
  | 'risk.read'
  | 'risk.assign'
  | 'risk.resolve'
  | 'compliance.read'
  | 'compliance.manage'
  // Documents & Invoices
  | 'document.read'
  | 'document.upload'
  | 'document.delete'
  | 'document.approve'
  | 'invoice.read'
  | 'invoice.create'
  // Workflows & Approvals
  | 'workflow.read'
  | 'workflow.approve'
  | 'task.write'
  | 'timesheet.write'
  | 'approval.create'
  | 'approval.approve'
  | 'approval.reject'
  // Reports & Audits
  | 'report.read'
  | 'report.generate'
  | 'report.export'
  | 'audit.read'
  | 'audit.export'
  // Administration & IAM
  | 'user.read'
  | 'user.manage'
  | 'admin.users.manage'
  | 'admin.roles.manage'
  | 'admin.tenant.manage'
  | 'admin.consultant.assign'
  // Jurisdiction & Context
  | 'jurisdiction.read'
  | 'jurisdiction.switch';

// Authoritative 9-state transaction & workflow machine
export type ApprovalStatus =
  | 'DRAFT'
  | 'PRECHECKED'
  | 'PENDING_REVIEW'
  | 'UNDER_REVIEW'
  | 'REVISION_REQUIRED'
  | 'REJECTED'
  | 'APPROVED'
  | 'FINALIZED'
  | 'CANCELLED';

// ==========================================
// 2. Jurisdiction Master & Scope
// ==========================================
export type ScopeType = 'ALL_TENANT' | 'ALL_JURISDICTION' | 'COMPANY' | 'LEGAL_ENTITY' | 'BRANCH';

export interface JurisdictionDTO {
  id: string;
  code: GCCJurisdictionCode3 | GCCJurisdiction;
  code2: GCCJurisdiction;
  code3: GCCJurisdictionCode3;
  name: string;
  countryName: string;
  defaultCurrencyId: string;
  defaultCurrencyCode: string;
  timezone: string;
  taxAuthorityName: string;
  taxAuthorityCode: string;
  active: boolean;
  standardVatRate: number;
  primaryCitRate: string;
  whtRate: number;
  eInvoicingStandard: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 3. Currency Master & Exchange Rates
// ==========================================
export type CurrencyCode = 'AED' | 'QAR' | 'SAR' | 'BHD' | 'OMR' | 'KWD' | 'USD' | 'EUR' | 'GBP';

export interface CurrencyDTO {
  id: string;
  isoCode: CurrencyCode | string;
  name: string;
  symbol: string;
  decimalPlaces: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeRateDTO {
  id: string;
  baseCurrencyId: string;
  baseCurrencyCode: string;
  quoteCurrencyId: string;
  quoteCurrencyCode: string;
  rate: number;
  rateDate: string;
  source: string;
  sourceReference?: string;
  createdAt: string;
}

// ==========================================
// 4. Role Assignments & Authorization
// ==========================================
export interface UserRoleAssignmentDTO {
  id: string;
  tenantId: string;
  userId: string;
  roleId: string;
  role: AppRole;
  jurisdictionId: string;
  jurisdictionCode: string;
  scopeType: ScopeType;
  scopeId?: string;
  startsAt: string;
  expiresAt?: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  createdAt: string;
  updatedAt: string;
}

export interface AuthorizationContext {
  userId: string;
  tenantId: string;
  requestedJurisdictionId?: string;
  permission?: PermissionCode;
  resourceType?: 'TRANSACTION' | 'COMPANY' | 'LEGAL_ENTITY' | 'DOCUMENT' | 'REPORT' | 'WORKFLOW' | 'JURISDICTION';
  resourceId?: string;
  companyId?: string;
  legalEntityId?: string;
  branchId?: string;
}

export interface AuthorizationDecision {
  allowed: boolean;
  role?: AppRole;
  jurisdiction?: string;
  scope?: ScopeType;
  permissions?: PermissionCode[];
  accessibleEntityIds?: string[];
  reason?: string;
  assignmentId?: string;
}

// ==========================================
// 5. Canonical Workspace Context
// ==========================================
export interface WorkspaceCurrencyInfo {
  isoCode: string;
  symbol: string;
  decimalPlaces: number;
}

export interface WorkspaceContext {
  tenantId: string;
  jurisdictionId: string;
  jurisdictionCode: string; // e.g. 'UAE', 'QAT', 'SAU', 'ALL_GCC'
  jurisdictionName: string;
  role: AppRole;
  permissions: PermissionCode[];
  defaultCurrency: WorkspaceCurrencyInfo;
  reportingCurrency: WorkspaceCurrencyInfo;
  accessibleEntityIds?: string[];
  isSuperAdmin: boolean;
  isConsolidatedAllGCC: boolean;
  allAuthorizedJurisdictions: Array<{
    jurisdictionId: string;
    jurisdictionCode: string;
    jurisdictionName: string;
    countryName: string;
    role: AppRole;
    currency: WorkspaceCurrencyInfo;
  }>;
}

// ==========================================
// 6. Workflow Entities (Segment 10)
// ==========================================
export interface ApprovalRequest {
  id: string;
  tenantId: string;
  targetType: 'TRANSACTION' | 'TAX_POSITION' | 'ENTITY_REGISTRATION' | 'MANUAL_ADJUSTMENT';
  targetId: string;
  workflowStage: string;
  status: ApprovalStatus;
  submitterId: string;
  submitterRole: AppRole;
  currentStepOrder: number;
  totalSteps: number;
  thresholdAmount?: number;
  currency?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
}

export interface ApprovalStep {
  id: string;
  approvalRequestId: string;
  stepOrder: number;
  requiredRole: AppRole;
  assignedUserId?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SKIPPED';
  actionTakenBy?: string;
  actionTakenRole?: AppRole;
  comment?: string;
  actedAt?: string;
}

export interface ApprovalAction {
  id: string;
  approvalRequestId: string;
  stepId: string;
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REQUEST_REVISION' | 'DELEGATE' | 'CANCEL';
  actorId: string;
  actorRole: AppRole;
  reason?: string;
  comment?: string;
  timestamp: string;
}

export interface ApprovalDelegation {
  id: string;
  tenantId: string;
  delegatorId: string;
  delegateeId: string;
  delegatedRole: AppRole;
  effectiveFrom: string;
  effectiveTo: string;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  recordType: string;
  recordId: string;
  action: 'CREATE' | 'READ' | 'UPDATE' | 'DELETE' | 'APPROVE' | 'REJECT' | 'CALCULATE' | 'SWITCH_JURISDICTION' | 'AUTHORIZE';
  userId?: string;
  userRole?: AppRole;
  jurisdictionId?: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
  changes?: Record<string, { before: any; after: any }>;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface DashboardMetricsDTO {
  reportingCurrency: string;
  currencySymbol: string;
  currencyDecimalPlaces: number;
  totalTaxExposure: number;
  totalTaxExposureUSD: number;
  citExposure: number;
  vatExposure: number;
  whtExposure: number;
  citExposureUSD: number;
  vatExposureUSD: number;
  whtExposureUSD: number;
  activeLegalEntitiesCount: number;
  pendingFilingsCount: number;
  openRisksCount: number;
  pendingApprovalsCount: number;
  activeJurisdiction: string;
  isMultiJurisdictionView: boolean;
  jurisdictionBreakdown: Array<{
    countryCode: string;
    countryName: string;
    taxExposure: number;
    taxExposureUSD: number;
    currency: string;
    entityCount: number;
    complianceStatus: 'COMPLIANT' | 'WARNING' | 'CRITICAL';
    openRisks: number;
  }>;
  riskDistribution: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

// ==========================================
// 7. Authentication, Tokens & Sessions
// ==========================================
export type AuthProviderType = 'LOCAL' | 'KEYCLOAK' | 'AUTH0' | 'ENTRA_ID' | 'GOOGLE' | 'MICROSOFT' | 'MAGIC_LINK' | 'OTP';

export interface UserProfileDTO {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  phoneNumber?: string;
  isActive: boolean;
  isMfaEnabled: boolean;
  mfaMethod?: 'TOTP' | 'SMS_OTP' | 'BIOMETRIC' | 'IDP_ENFORCED';
  authProvider: AuthProviderType;
  authProviderSub?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface UserSessionDTO {
  sessionId: string;
  userId: string;
  tenantId: string;
  deviceInfo: {
    ipAddress: string;
    userAgent: string;
    deviceType: 'DESKTOP' | 'MOBILE' | 'TABLET' | 'API_CLIENT';
    location: string;
  };
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  issuedAt: string;
  isRevoked: boolean;
  lastActiveAt: string;
}

export interface AuthTokensDTO {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: UserProfileDTO;
  activeTenantId: string;
  roles: AppRole[];
  permissions: PermissionCode[];
  activeJurisdiction?: string;
}

export interface ConsultantAssignmentDTO {
  assignmentId: string;
  consultantUserId: string;
  consultantEmail: string;
  consultantFirmName: string;
  assignedTenantId: string;
  assignedLegalEntityIds: string[]; // Strict ethical wall restriction
  assignedByUserId: string;
  effectiveFrom: string;
  effectiveTo: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

// ==========================================
// 8. Tenancy & Organization Hierarchy
// ==========================================
export interface TenantContext {
  tenantId: string;
  organizationId: string;
  legalEntityId: string;
  branchId?: string;
  jurisdictionId?: string;
  userId: string;
  userRole: AppRole;
  userPermissions: PermissionCode[];
  correlationId: string;
  isAuditorReadOnly?: boolean;
  consultantAllowedEntityIds?: string[];
}

export interface LegalEntityDTO {
  id: string;
  tenantId: string;
  organizationId: string;
  jurisdiction: GCCJurisdiction;
  functionalCurrency: string;
  legalNameEn: string;
  legalNameAr?: string;
  commercialRegistrationNumber: string; // CR Number
  taxIdentificationNumber: string; // TIN or TRN
  isFreeZoneEntity: boolean;
  freeZoneName?: string;
  qualifyingFreeZonePersonStatus?: boolean; // UAE QFZP
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 9. Multi-Currency Transaction & Line Item DTOs
// ==========================================
export type TransactionCategory = 
  | 'TECHNICAL_SERVICES'
  | 'MANAGEMENT_FEES'
  | 'ROYALTIES_IP'
  | 'COMMERCIAL_GOODS'
  | 'DIVIDENDS'
  | 'INTEREST'
  | 'RENTAL_REAL_ESTATE'
  | 'DIGITAL_SERVICES';

export interface TransactionLineItemDTO {
  id: string;
  lineNumber: number;
  description: string;
  category: TransactionCategory;
  quantity: number;
  unitPrice: number;
  grossAmount: number;
  currency: string;
  customsCode?: string;
}

export interface TransactionPayloadDTO {
  transactionId: string;
  tenantId: string;
  legalEntityId: string;
  sourceJurisdiction: GCCJurisdiction | GCCJurisdictionCode3 | string;
  counterpartyJurisdiction: GCCJurisdiction | 'US' | 'GB' | 'DE' | 'SG' | 'OTHER';
  counterpartyName: string;
  counterpartyTaxId?: string;
  isRelatedParty: boolean;
  transactionDate: string;
  totalGrossAmount: number;
  currency: string;
  lineItems: TransactionLineItemDTO[];
}

// ==========================================
// 10. Tax Calculation & Pre-check Output
// ==========================================
export interface TaxLiabilityBreakdown {
  taxType: TaxType;
  jurisdiction: GCCJurisdiction | string;
  applicableRate: number; // percentage (e.g. 5.0, 15.0)
  taxableBaseAmount: number;
  taxAmountCalculated: number;
  ruleId: string;
  ruleVersion: string;
  legalCitation: string;
  reverseChargeMechanism: boolean;
  notes?: string;
}

export interface TaxPrecheckResponseDTO {
  transactionId: string;
  calculatedAt: string;
  currency: string;
  grossAmount: number;
  totalTaxAmount: number;
  netPayableAmount: number;
  liabilities: TaxLiabilityBreakdown[];
  riskScore: RiskLevel;
  riskFlags: string[];
  peRiskDetected: boolean;
  peRiskDetails?: string;
  requiredEvidenceTypes: string[];
  deterministicEngineVersion: string;
  correlationId: string;
}

// ==========================================
// 11. Evidence Graph & Cryptographic Lineage
// ==========================================
export type EvidenceNodeType = 
  | 'TAX_POSITION'
  | 'CALCULATION'
  | 'TRANSACTION'
  | 'INVOICE_ARTIFACT'
  | 'CONTRACT_DOCUMENT'
  | 'PAYMENT_RECEIPT'
  | 'TAX_RULE_VERSION'
  | 'OFFICIAL_GAZETTE_SOURCE';

export interface EvidenceNodeDTO {
  id: string;
  nodeType: EvidenceNodeType;
  tenantId: string;
  label: string;
  documentHash?: string; // SHA-256
  sourceUrl?: string;
  status: VerificationStatus;
  metadata: Record<string, any>;
  createdAt: string;
}

export interface EvidenceEdgeDTO {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  relationshipType: 'DERIVED_FROM' | 'SUPPORTED_BY' | 'GOVERNED_BY' | 'EVIDENCED_BY';
}

export interface EvidenceGraphDTO {
  rootPositionId: string;
  nodes: EvidenceNodeDTO[];
  edges: EvidenceEdgeDTO[];
  isFullyEvidenced: boolean;
  missingEvidenceTypes: string[];
}

// ==========================================
// 12. API Response Envelope & Error Formats
// ==========================================
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta: {
    timestamp: string;
    correlationId: string;
    version: string;
    tenantId?: string;
    requestId?: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any[];
    statusCode: number;
    correlationId: string;
    timestamp: string;
  };
}

export { CryptoUtils } from './crypto-polyfill';
export * from './crypto-polyfill';

// ==========================================
export type ServiceProbeStatus = 'UP' | 'DOWN' | 'CONFIGURED_UNVERIFIED' | 'NOT_CONFIGURED';

export interface ServiceHealthDTO {
  status: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY';
  uptimeSeconds: number;
  timestamp: string;
  version: string;
  services: {
    database: 'UP' | 'DOWN';
    externalDatabase?: ServiceProbeStatus;
    redis: ServiceProbeStatus;
    opensearch: ServiceProbeStatus;
    s3Storage: ServiceProbeStatus;
    rulesEngine: 'UP' | 'DOWN';
    aiService: ServiceProbeStatus;
  };
}
