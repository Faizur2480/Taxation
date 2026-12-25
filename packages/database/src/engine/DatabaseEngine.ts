import {
  AppRole,
  PermissionCode,
  GCCJurisdiction,
  GCCJurisdictionCode3,
  ApprovalStatus,
  RiskLevel,
  TaxType,
  AuditLogEntry,
  ScopeType,
  CryptoUtils,
} from '../../../types/src';

// ==============================================================================
// SCHEMA INTERFACES
// ==============================================================================

export interface DbJurisdiction {
  id: string;
  code: string; // 'UAE', 'QAT', 'SAU', 'BHR', 'OMN', 'KWT'
  code2: GCCJurisdiction; // 'AE', 'QA', 'SA', 'BH', 'OM', 'KW'
  code3: GCCJurisdictionCode3; // 'UAE', 'QAT', 'SAU', 'BHR', 'OMN', 'KWT'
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

export interface DbCurrency {
  id: string;
  isoCode: string;
  name: string;
  symbol: string;
  decimalPlaces: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DbUserRoleAssignment {
  id: string;
  tenantId: string;
  userId: string;
  roleId: string;
  role: AppRole;
  jurisdictionId: string; // 'UAE', 'QAT', 'SAU', 'BHR', 'OMN', 'KWT', or 'ALL'
  jurisdictionCode: string;
  scopeType: ScopeType; // 'ALL_TENANT' | 'ALL_JURISDICTION' | 'COMPANY' | 'LEGAL_ENTITY' | 'BRANCH'
  scopeId?: string;
  startsAt: string;
  expiresAt?: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  createdAt: string;
  updatedAt: string;
}

export interface DbPermission {
  id: string;
  code: PermissionCode;
  name: string;
  resource: string;
  action: string;
  description: string;
  createdAt: string;
}

export interface DbRolePermission {
  roleId: AppRole;
  permissionCode: PermissionCode;
}

export interface DbExchangeRate {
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

export interface DbTenant {
  id: string;
  tenantCode: string;
  tenantName: string;
  tenantType: 'ENTERPRISE_CLIENT' | 'ADVISORY_FIRM' | 'DEMO';
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  primaryContactEmail: string;
  dataResidencyRegion: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbUser {
  id: string;
  email: string;
  passwordHash?: string;
  fullName: string;
  phoneNumber?: string;
  isActive: boolean;
  isMfaEnabled: boolean;
  mfaSecret?: string;
  mfaMethod?: 'TOTP' | 'SMS_OTP' | 'IDP_ENFORCED';
  authProvider: 'LOCAL' | 'KEYCLOAK' | 'AUTH0' | 'ENTRA_ID';
  authProviderSub?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbMembership {
  id: string;
  tenantId: string;
  userId: string;
  role: AppRole;
  isActive: boolean;
  isPrimaryTenant: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DbCompany {
  id: string;
  tenantId: string;
  companyCode: string;
  nameEn: string;
  nameAr?: string;
  parentCompanyId?: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  fiscalYearEndMonth: number;
  baseCurrency: string;
  functionalCurrency: string;
  reportingCurrency: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbLegalEntity {
  id: string;
  tenantId: string;
  companyId: string;
  countryCode: GCCJurisdiction;
  entityCode: string;
  legalNameEn: string;
  legalNameAr?: string;
  legalForm: string;
  commercialRegistrationNumber: string;
  crExpiryDate?: string;
  isFreeZoneEntity: boolean;
  freeZoneName?: string;
  isQualifyingFreeZonePerson: boolean;
  functionalCurrency: string;
  saudiShareholdingPct: number;
  foreignShareholdingPct: number;
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
}

export interface DbBranch {
  id: string;
  tenantId: string;
  legalEntityId: string;
  branchCode: string;
  nameEn: string;
  nameAr?: string;
  city: string;
  addressEn: string;
  isMainBranch: boolean;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
}

export interface DbTaxRegistration {
  id: string;
  tenantId: string;
  legalEntityId: string;
  taxType: TaxType;
  registrationNumber: string; // TIN, TRN, VAT ID
  effectiveFrom: string;
  effectiveTo?: string;
  status: 'ACTIVE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'DEREGISTERED';
  filingFrequency: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  createdAt: string;
  updatedAt: string;
}

export interface DbTransactionLine {
  id: string;
  transactionId: string;
  lineNumber: number;
  itemCode: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineAmount: number;
  currency: string;
  isicCode?: string;
  vatCategory: 'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'OUT_OF_SCOPE' | 'REVERSE_CHARGE';
  vatRate: number;
  vatAmount: number;
  whtApplicable: boolean;
  whtRate: number;
  whtAmount: number;
  isIntercompanyLine: boolean;
}

export interface DbTransaction {
  id: string;
  tenantId: string;
  companyId: string;
  legalEntityId: string;
  reference: string;
  transactionType: string;
  date: string;
  description: string;
  vendor?: string;
  customer?: string;
  country: GCCJurisdiction;
  isRelatedParty: boolean;
  relationType: string;
  contractReference?: string;
  invoiceReference?: string;
  // Transaction currency (original, never overwritten)
  transactionCurrency: string;
  transactionAmount: number;
  // Functional currency (entity local currency)
  functionalCurrency: string;
  functionalAmount: number;
  // Reporting currency (USD or tenant consolidated)
  baseCurrency: string;
  baseAmount: number;
  exchangeRate: number;
  exchangeRateSource: string;
  rateTimestamp: string;
  totalVatAmount: number;
  totalWhtAmount: number;
  riskLevel: RiskLevel;
  riskScore: number;
  riskFlags: string[];
  status: ApprovalStatus;
  evidenceHash: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbApprovalRequest {
  id: string;
  tenantId: string;
  targetType: 'TRANSACTION' | 'TAX_POSITION' | 'ENTITY_REGISTRATION';
  targetId: string;
  status: ApprovalStatus;
  workflowStage: string;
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

export interface DbApprovalStep {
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

export interface DbSession {
  sessionId: string;
  tenantId: string;
  userId: string;
  accessTokenHash: string;
  refreshTokenHash: string;
  expiresAt: string;
  issuedAt: string;
  isRevoked: boolean;
  lastActiveAt: string;
}

export interface DbConsultantAssignment {
  id: string;
  consultantUserId: string;
  consultantEmail: string;
  consultantFirmName: string;
  assignedTenantId: string;
  assignedLegalEntityIds: string[];
  assignedByUserId: string;
  effectiveFrom: string;
  effectiveTo: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  createdAt: string;
}

export interface DbAuditLog {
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

/**
 * Enterprise Multi-Tenant Relational Database Engine with RLS & Jurisdiction Scopes
 */
export class DatabaseEngine {
  private static instance: DatabaseEngine;

  public readonly jurisdictions = new Map<string, DbJurisdiction>();
  public readonly currencies = new Map<string, DbCurrency>();
  public readonly userRoleAssignments = new Map<string, DbUserRoleAssignment>();
  public readonly permissions = new Map<string, DbPermission>();
  public readonly rolePermissions = new Map<AppRole, PermissionCode[]>();
  public readonly exchangeRates = new Map<string, DbExchangeRate>();

  public readonly tenants = new Map<string, DbTenant>();
  public readonly users = new Map<string, DbUser>();
  public readonly memberships = new Map<string, DbMembership>();
  public readonly companies = new Map<string, DbCompany>();
  public readonly legalEntities = new Map<string, DbLegalEntity>();
  public readonly branches = new Map<string, DbBranch>();
  public readonly taxRegistrations = new Map<string, DbTaxRegistration>();
  public readonly transactions = new Map<string, DbTransaction>();
  public readonly transactionLines = new Map<string, DbTransactionLine[]>();
  public readonly approvalRequests = new Map<string, DbApprovalRequest>();
  public readonly approvalSteps = new Map<string, DbApprovalStep[]>();
  public readonly sessions = new Map<string, DbSession>();
  public readonly consultantAssignments = new Map<string, DbConsultantAssignment>();
  public readonly auditLogs: DbAuditLog[] = [];

  constructor() {
    this.seedMasterData();
    this.seedBaseline();
  }

  public static getInstance(): DatabaseEngine {
    if (!DatabaseEngine.instance) {
      DatabaseEngine.instance = new DatabaseEngine();
    }
    return DatabaseEngine.instance;
  }

  /**
   * RLS Query Guard: Filters collections by trusted server-side tenant ID context.
   */
  public rlsGuard<T extends { tenantId: string }>(items: T[], trustedTenantId: string): T[] {
    if (!trustedTenantId) {
      throw new Error('RLS Security Violation: No trusted tenant context set on query');
    }
    return items.filter((item) => item.tenantId === trustedTenantId);
  }

  /**
   * Records an immutable audit log entry.
   */
  public logAudit(entry: Omit<DbAuditLog, 'id' | 'createdAt'>): DbAuditLog {
    const audit: DbAuditLog = {
      ...entry,
      id: `aud-${CryptoUtils.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs.push(audit);
    return audit;
  }

  /**
   * Seeds Currency & GCC Jurisdiction Master Data
   */
  private seedMasterData(): void {
    const now = '2026-01-01T00:00:00Z';

    // 1. Currencies
    const currenciesList: DbCurrency[] = [
      { id: 'cur-aed', isoCode: 'AED', name: 'UAE Dirham', symbol: 'د.إ', decimalPlaces: 2, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-qar', isoCode: 'QAR', name: 'Qatari Riyal', symbol: 'ر.ق', decimalPlaces: 2, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-sar', isoCode: 'SAR', name: 'Saudi Riyal', symbol: 'ر.س', decimalPlaces: 2, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-bhd', isoCode: 'BHD', name: 'Bahraini Dinar', symbol: 'د.ب', decimalPlaces: 3, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-omr', isoCode: 'OMR', name: 'Omani Rial', symbol: 'ر.ع', decimalPlaces: 3, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-kwd', isoCode: 'KWD', name: 'Kuwaiti Dinar', symbol: 'د.ك', decimalPlaces: 3, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-usd', isoCode: 'USD', name: 'US Dollar', symbol: '$', decimalPlaces: 2, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-eur', isoCode: 'EUR', name: 'Euro', symbol: '€', decimalPlaces: 2, active: true, createdAt: now, updatedAt: now },
      { id: 'cur-gbp', isoCode: 'GBP', name: 'British Pound', symbol: '£', decimalPlaces: 2, active: true, createdAt: now, updatedAt: now },
    ];
    for (const c of currenciesList) {
      this.currencies.set(c.isoCode, c);
      this.currencies.set(c.id, c);
    }

    // 2. Jurisdictions
    const jurisdictionsList: DbJurisdiction[] = [
      {
        id: 'jur-uae',
        code: 'UAE',
        code2: 'AE',
        code3: 'UAE',
        name: 'United Arab Emirates',
        countryName: 'United Arab Emirates',
        defaultCurrencyId: 'cur-aed',
        defaultCurrencyCode: 'AED',
        timezone: 'Asia/Dubai',
        taxAuthorityName: 'Federal Tax Authority (FTA)',
        taxAuthorityCode: 'FTA',
        active: true,
        standardVatRate: 5,
        primaryCitRate: '9% (above AED 375k) / 0% QFZP',
        whtRate: 0,
        eInvoicingStandard: 'UAE Federal E-Billing',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'jur-qat',
        code: 'QAT',
        code2: 'QA',
        code3: 'QAT',
        name: 'State of Qatar',
        countryName: 'Qatar',
        defaultCurrencyId: 'cur-qar',
        defaultCurrencyCode: 'QAR',
        timezone: 'Asia/Qatar',
        taxAuthorityName: 'General Tax Authority (GTA)',
        taxAuthorityCode: 'GTA',
        active: true,
        standardVatRate: 0,
        primaryCitRate: '10% General / 35% Petrochemical',
        whtRate: 5,
        eInvoicingStandard: 'GTA Dhareeba XML',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'jur-sau',
        code: 'SAU',
        code2: 'SA',
        code3: 'SAU',
        name: 'Kingdom of Saudi Arabia',
        countryName: 'Saudi Arabia',
        defaultCurrencyId: 'cur-sar',
        defaultCurrencyCode: 'SAR',
        timezone: 'Asia/Riyadh',
        taxAuthorityName: 'Zakat, Tax and Customs Authority (ZATCA)',
        taxAuthorityCode: 'ZATCA',
        active: true,
        standardVatRate: 15,
        primaryCitRate: '20% Non-Saudi / 2.5% Zakat Base',
        whtRate: 5,
        eInvoicingStandard: 'ZATCA FATOORA Phase 2 UBL 2.1',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'jur-bhr',
        code: 'BHR',
        code2: 'BH',
        code3: 'BHR',
        name: 'Kingdom of Bahrain',
        countryName: 'Bahrain',
        defaultCurrencyId: 'cur-bhd',
        defaultCurrencyCode: 'BHD',
        timezone: 'Asia/Bahrain',
        taxAuthorityName: 'National Bureau for Revenue (NBR)',
        taxAuthorityCode: 'NBR',
        active: true,
        standardVatRate: 10,
        primaryCitRate: '0% General / 15% Pillar 2 DMTT',
        whtRate: 0,
        eInvoicingStandard: 'NBR Digital Audit Standard',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'jur-omn',
        code: 'OMN',
        code2: 'OM',
        code3: 'OMN',
        name: 'Sultanate of Oman',
        countryName: 'Oman',
        defaultCurrencyId: 'cur-omr',
        defaultCurrencyCode: 'OMR',
        timezone: 'Asia/Muscat',
        taxAuthorityName: 'Oman Tax Authority (OTA)',
        taxAuthorityCode: 'OTA',
        active: true,
        standardVatRate: 5,
        primaryCitRate: '15% Flat CIT',
        whtRate: 10,
        eInvoicingStandard: 'OTA Electronic Filing Gateway',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'jur-kwt',
        code: 'KWT',
        code2: 'KW',
        code3: 'KWT',
        name: 'State of Kuwait',
        countryName: 'Kuwait',
        defaultCurrencyId: 'cur-kwd',
        defaultCurrencyCode: 'KWD',
        timezone: 'Asia/Kuwait',
        taxAuthorityName: 'Ministry of Finance (MoF)',
        taxAuthorityCode: 'MoF',
        active: true,
        standardVatRate: 0,
        primaryCitRate: '15% Foreign Share / 5% Retention',
        whtRate: 5,
        eInvoicingStandard: 'MoF Tax Department Standard',
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const j of jurisdictionsList) {
      this.jurisdictions.set(j.code, j);
      this.jurisdictions.set(j.code2, j);
      this.jurisdictions.set(j.code3, j);
      this.jurisdictions.set(j.id, j);
    }

    // 3. Permissions Master
    const defaultRolePerms: Record<AppRole, PermissionCode[]> = {
      SUPER_ADMIN: [
        'company.read', 'company.create', 'company.update', 'company.delete',
        'entity.read', 'entity.create', 'entity.update',
        'transaction.read', 'transaction.create', 'transaction.update', 'transaction.delete', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override', 'tax.file', 'admin.tax_rules.manage',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
        'document.read', 'document.upload', 'document.delete', 'document.approve', 'invoice.read', 'invoice.create',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
        'user.read', 'user.manage', 'admin.users.manage', 'admin.roles.manage', 'admin.tenant.manage', 'admin.consultant.assign',
        'jurisdiction.read', 'jurisdiction.switch',
      ],
      COMPANY_ADMIN: [
        'company.read', 'company.update',
        'entity.read', 'entity.create', 'entity.update',
        'transaction.read', 'transaction.create', 'transaction.update', 'transaction.delete', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.file',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
        'document.read', 'document.upload', 'document.delete', 'document.approve', 'invoice.read', 'invoice.create',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
        'user.read', 'user.manage', 'admin.users.manage', 'admin.roles.manage', 'admin.consultant.assign',
        'jurisdiction.read', 'jurisdiction.switch',
      ],
      CFO: [
        'company.read', 'entity.read',
        'transaction.read', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override', 'tax.file',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read',
        'document.read', 'document.approve', 'invoice.read',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
        'user.read', 'jurisdiction.read', 'jurisdiction.switch',
      ],
      TAX_DIRECTOR: [
        'company.read', 'company.update',
        'entity.read', 'entity.update',
        'transaction.read', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override', 'tax.file',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
        'document.read', 'document.upload', 'document.approve', 'invoice.read', 'invoice.create',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
        'admin.tax_rules.manage', 'user.read', 'jurisdiction.read', 'jurisdiction.switch',
      ],
      TAX_MANAGER: [
        'company.read', 'entity.read', 'entity.update',
        'transaction.read', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override', 'tax.file',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
        'document.read', 'document.upload', 'document.approve', 'invoice.read', 'invoice.create',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
        'user.read', 'jurisdiction.read', 'jurisdiction.switch',
      ],
      FINANCE_MANAGER: [
        'company.read', 'entity.read',
        'transaction.read', 'transaction.create', 'transaction.update', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review',
        'risk.read', 'compliance.read',
        'document.read', 'document.upload', 'invoice.read', 'invoice.create',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read',
        'user.read', 'jurisdiction.read', 'jurisdiction.switch',
      ],
      ACCOUNTANT: [
        'company.read', 'entity.read',
        'transaction.read', 'transaction.create', 'transaction.update',
        'tax.read', 'tax.calculate', 'tax.precheck',
        'risk.read', 'compliance.read',
        'document.read', 'document.upload', 'invoice.read', 'invoice.create',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
        'report.read', 'report.generate',
        'jurisdiction.read',
      ],
      TAX_CONSULTANT: [
        'company.read', 'entity.read',
        'transaction.read',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override',
        'risk.read', 'risk.resolve', 'compliance.read',
        'document.read', 'document.upload', 'invoice.read',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read',
        'jurisdiction.read', 'jurisdiction.switch',
      ],
      AUDITOR: [
        'company.read', 'entity.read',
        'transaction.read',
        'tax.read', 'tax.precheck',
        'risk.read', 'compliance.read',
        'document.read', 'invoice.read',
        'workflow.read',
        'report.read', 'report.generate', 'report.export',
        'audit.read', 'audit.export',
        'jurisdiction.read', 'jurisdiction.switch',
      ],
      EMPLOYEE: [
        'transaction.read',
        'document.read', 'document.upload',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
        'jurisdiction.read',
      ],
      PRACTICE_MANAGER: [
        'company.read', 'company.create', 'company.update',
        'entity.read', 'entity.create', 'entity.update',
        'transaction.read', 'transaction.approve',
        'tax.read', 'tax.calculate', 'tax.review',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
        'document.read', 'document.upload', 'document.approve', 'invoice.read', 'invoice.create',
        'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read',
        'user.read', 'admin.consultant.assign', 'jurisdiction.read',
      ],
      SENIOR_TAX_CONSULTANT: [
        'company.read', 'entity.read', 'transaction.read',
        'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override',
        'risk.read', 'risk.resolve', 'compliance.read',
        'document.read', 'document.upload', 'invoice.read',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
        'report.read', 'report.generate', 'report.export', 'audit.read',
        'jurisdiction.read',
      ],
      COMPLIANCE_OFFICER: [
        'company.read', 'entity.read', 'transaction.read',
        'tax.read', 'tax.precheck',
        'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
        'document.read', 'document.upload', 'invoice.read',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
        'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
        'jurisdiction.read',
      ],
      CLIENT_RELATIONSHIP_MANAGER: [
        'company.read', 'company.create', 'company.update', 'entity.read',
        'compliance.read', 'document.read', 'document.upload', 'invoice.read',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
        'report.read', 'jurisdiction.read',
      ],
      OPERATIONS_EXECUTIVE: [
        'company.read', 'entity.read', 'compliance.read',
        'document.read', 'document.upload', 'invoice.read', 'invoice.create',
        'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
        'jurisdiction.read',
      ],
      CLIENT_USER: [
        'company.read', 'entity.read', 'tax.read', 'compliance.read',
        'document.read', 'invoice.read', 'report.read', 'workflow.read',
        'jurisdiction.read',
      ],
    };

    for (const [role, perms] of Object.entries(defaultRolePerms)) {
      this.rolePermissions.set(role as AppRole, perms);
    }
  }

  /**
   * Seeds production baseline entities across GCC jurisdictions and User Role Assignments
   */
  public seedBaseline(): void {
    const tenantId1 = 'a0000000-0000-0000-0000-000000000001';
    const tenantId2 = 'a0000000-0000-0000-0000-000000000002';

    // 1. Tenants
    this.tenants.set(tenantId1, {
      id: tenantId1,
      tenantCode: 'TNT-GCC-HOLDINGS',
      tenantName: 'GCC Holdings & Industrial Conglomerate',
      tenantType: 'ENTERPRISE_CLIENT',
      status: 'ACTIVE',
      primaryContactEmail: 'tax.director@gccdemoholdings.com',
      dataResidencyRegion: 'me-central-1',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.tenants.set(tenantId2, {
      id: tenantId2,
      tenantCode: 'TNT-COMPETITOR-CORP',
      tenantName: 'Competitor Advisory & Trading Group',
      tenantType: 'ENTERPRISE_CLIENT',
      status: 'ACTIVE',
      primaryContactEmail: 'cfo@competitorcorp.com',
      dataResidencyRegion: 'me-south-1',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    // 2. Users (Test Users & Consultancy Personas)
    const userSuperAdminId = 'usr-00000000-0000-0000-0000-000000000000';
    const userDirectorId = 'usr-00000000-0000-0000-0000-000000000001';
    const userCfoId = 'usr-00000000-0000-0000-0000-000000000002';
    const userAccountantId = 'usr-00000000-0000-0000-0000-000000000003';
    const userAuditorId = 'usr-00000000-0000-0000-0000-000000000004';
    const userConsultantId = 'usr-00000000-0000-0000-0000-000000000005';
    const userSaraQatarId = 'usr-00000000-0000-0000-0000-000000000006';
    const userJohnSaudiId = 'usr-00000000-0000-0000-0000-000000000007';
    const userExpiredId = 'usr-00000000-0000-0000-0000-000000000008';
    const userTenant2Id = 'usr-00000000-0000-0000-0000-000000000009';

    // Seeded in-memory accounts intentionally carry NO hardcoded password or TOTP secret.
    // Provision per-user salted scrypt hashes and MFA secrets only in isolated test harnesses.
    const baseUsers: DbUser[] = [
      { id: userSuperAdminId, email: 'superadmin@example.com', fullName: 'Platform Administrator (Super Admin)', isActive: true, isMfaEnabled: true, mfaMethod: 'TOTP', authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userDirectorId, email: 'tariq.mansoor@gccdemoholdings.com', fullName: 'Tariq Al-Mansoor', isActive: true, isMfaEnabled: true, mfaMethod: 'TOTP', authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userCfoId, email: 'cfo.uae@example.com', fullName: 'Ahmed (UAE CFO / QA Tax Mgr)', isActive: true, isMfaEnabled: true, mfaMethod: 'TOTP', authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userAccountantId, email: 'fatima.zahra@gccdemoholdings.com', fullName: 'Fatima Al-Zahra', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userAuditorId, email: 'elena.rostova@gccdemoholdings.com', fullName: 'Elena Rostova', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userConsultantId, email: 'sarah.jenkins@pwc.com', fullName: 'Sarah Jenkins', isActive: true, isMfaEnabled: true, authProvider: 'KEYCLOAK', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userSaraQatarId, email: 'tax.qatar@example.com', fullName: 'Sara (Qatar Tax Manager)', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userJohnSaudiId, email: 'accountant.saudi@example.com', fullName: 'John (Saudi Accountant)', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userExpiredId, email: 'user.expired@example.com', fullName: 'Expired Assignment User', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: userTenant2Id, email: 'cfo@competitorcorp.com', fullName: 'Rashid Al-Kuwari', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },

      // Consultancy Personas (synthetic demo identities only)
      { id: 'usr-global-01', email: 'global.admin@gccdemoholdings.com', fullName: 'Global Tax Administrator', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-sa-pm-01', email: 'tariq.harbi@gulftaxadvisory.com', fullName: 'Tariq Al-Harbi', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-qa-mgr-01', email: 'fatima.kuwari@gulftaxadvisory.com', fullName: 'Fatima Al-Kuwari', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-sa-sr-01', email: 'omar.otaibi@gulftaxadvisory.com', fullName: 'Omar Al-Otaibi', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-sa-cons-01', email: 'ahmed.ghamdi@gulftaxadvisory.com', fullName: 'Ahmed Al-Ghamdi', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-ae-fin-01', email: 'khalid.mansoor@gulftaxadvisory.com', fullName: 'Khalid Mansoor', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-ae-acc-01', email: 'layla.hashimi@gulftaxadvisory.com', fullName: 'Layla Al-Hashimi', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-qa-comp-01', email: 'sarah.thani@gulftaxadvisory.com', fullName: 'Sarah Al-Thani', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-sa-crm-01', email: 'zaid.shammari@gulftaxadvisory.com', fullName: 'Zaid Al-Shammari', isActive: true, isMfaEnabled: true, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-ae-ops-01', email: 'hassan.nuaimi@gulftaxadvisory.com', fullName: 'Hassan Al-Nuaimi', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-sa-client-01', email: 'majed.falasi@redsealogistics.sa', fullName: 'Majed Al-Falasi', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'usr-ext-client-01', email: 'client.portal@redsealogistics.sa', fullName: 'Client Portal Representative', isActive: true, isMfaEnabled: false, authProvider: 'LOCAL', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    ];

    for (const u of baseUsers) {
      this.users.set(u.id, u);
    }

    // 3. Memberships
    const membershipsList: DbMembership[] = [
      { id: 'mem-0', tenantId: tenantId1, userId: userSuperAdminId, role: 'SUPER_ADMIN', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-1', tenantId: tenantId1, userId: userDirectorId, role: 'TAX_DIRECTOR', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-2', tenantId: tenantId1, userId: userCfoId, role: 'CFO', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-3', tenantId: tenantId1, userId: userAccountantId, role: 'ACCOUNTANT', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-4', tenantId: tenantId1, userId: userAuditorId, role: 'AUDITOR', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-5', tenantId: tenantId1, userId: userConsultantId, role: 'TAX_CONSULTANT', isActive: true, isPrimaryTenant: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-6', tenantId: tenantId1, userId: userSaraQatarId, role: 'TAX_MANAGER', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-7', tenantId: tenantId1, userId: userJohnSaudiId, role: 'ACCOUNTANT', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-8', tenantId: tenantId1, userId: userExpiredId, role: 'ACCOUNTANT', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-9', tenantId: tenantId2, userId: userTenant2Id, role: 'CFO', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      
      // Consultancy Persona Memberships
      { id: 'mem-p1', tenantId: tenantId1, userId: 'usr-global-01', role: 'SUPER_ADMIN', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p2', tenantId: tenantId1, userId: 'usr-sa-pm-01', role: 'TAX_DIRECTOR', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p3', tenantId: tenantId1, userId: 'usr-qa-mgr-01', role: 'TAX_MANAGER', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p4', tenantId: tenantId1, userId: 'usr-sa-sr-01', role: 'TAX_CONSULTANT', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p5', tenantId: tenantId1, userId: 'usr-sa-cons-01', role: 'TAX_CONSULTANT', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p6', tenantId: tenantId1, userId: 'usr-ae-fin-01', role: 'FINANCE_MANAGER', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p7', tenantId: tenantId1, userId: 'usr-ae-acc-01', role: 'ACCOUNTANT', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p8', tenantId: tenantId1, userId: 'usr-qa-comp-01', role: 'AUDITOR', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p9', tenantId: tenantId1, userId: 'usr-sa-crm-01', role: 'EMPLOYEE', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p10', tenantId: tenantId1, userId: 'usr-ae-ops-01', role: 'EMPLOYEE', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p11', tenantId: tenantId1, userId: 'usr-sa-client-01', role: 'EMPLOYEE', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'mem-p12', tenantId: tenantId1, userId: 'usr-ext-client-01', role: 'EMPLOYEE', isActive: true, isPrimaryTenant: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    ];
    for (const m of membershipsList) {
      this.memberships.set(m.id, m);
    }

    // 4. Companies
    const company1Id = 'c0000000-0000-0000-0000-000000000001';
    const company2Id = 'c0000000-0000-0000-0000-000000000002'; // Tenant 2

    this.companies.set(company1Id, {
      id: company1Id,
      tenantId: tenantId1,
      companyCode: 'CMP-GCC-PARENT',
      nameEn: 'GCC Holdings Parent Group',
      nameAr: 'مجموعة القابضة الخليجية الأم',
      status: 'ACTIVE',
      fiscalYearEndMonth: 12,
      baseCurrency: 'USD',
      functionalCurrency: 'AED',
      reportingCurrency: 'USD',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.companies.set(company2Id, {
      id: company2Id,
      tenantId: tenantId2,
      companyCode: 'CMP-COMPETITOR',
      nameEn: 'Competitor Global Trading',
      nameAr: 'شركة المنافس العالمية للتجارة',
      status: 'ACTIVE',
      fiscalYearEndMonth: 12,
      baseCurrency: 'USD',
      functionalCurrency: 'SAR',
      reportingCurrency: 'USD',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    // 5. Legal Entities (Covering GCC jurisdictions)
    const entityQaId = 'e0000000-0000-0000-0000-000000000001';
    const entityAeId = 'e0000000-0000-0000-0000-000000000002';
    const entitySaId = 'e0000000-0000-0000-0000-000000000003';
    const entityBhId = 'e0000000-0000-0000-0000-000000000004';
    const entityOmId = 'e0000000-0000-0000-0000-000000000005';
    const entityKwId = 'e0000000-0000-0000-0000-000000000006';

    this.legalEntities.set(entityQaId, {
      id: entityQaId,
      tenantId: tenantId1,
      companyId: company1Id,
      countryCode: 'QA',
      entityCode: 'ENT-QA-TRADING',
      legalNameEn: 'GCC Trading & Services W.L.L.',
      legalNameAr: 'شركة الخليج للتجارة والخدمات ذ.م.م',
      legalForm: 'WLL',
      commercialRegistrationNumber: 'CR-QA-109284',
      crExpiryDate: '2027-12-31',
      isFreeZoneEntity: false,
      isQualifyingFreeZonePerson: false,
      functionalCurrency: 'QAR',
      saudiShareholdingPct: 0,
      foreignShareholdingPct: 49,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.legalEntities.set(entityAeId, {
      id: entityAeId,
      tenantId: tenantId1,
      companyId: company1Id,
      countryCode: 'AE',
      entityCode: 'ENT-AE-FREEZONE',
      legalNameEn: 'GCC Tech Solutions FZ-LLC (DIFC / ADGM)',
      legalNameAr: 'شركة الخليج للحلول التقنية ش.ذ.م.م-منطقة حرة',
      legalForm: 'FZ_LLC',
      commercialRegistrationNumber: 'CR-AE-481920',
      crExpiryDate: '2028-06-30',
      isFreeZoneEntity: true,
      freeZoneName: 'Dubai International Financial Centre (DIFC)',
      isQualifyingFreeZonePerson: true,
      functionalCurrency: 'AED',
      saudiShareholdingPct: 0,
      foreignShareholdingPct: 100,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.legalEntities.set(entitySaId, {
      id: entitySaId,
      tenantId: tenantId1,
      companyId: company1Id,
      countryCode: 'SA',
      entityCode: 'ENT-SA-OPERATIONS',
      legalNameEn: 'GCC Operations Saudi Closed Joint Stock Co.',
      legalNameAr: 'شركة الخليج للعمليات السعودية مساهمة مقفلة',
      legalForm: 'CJSC',
      commercialRegistrationNumber: '1010992817',
      crExpiryDate: '2027-10-15',
      isFreeZoneEntity: false,
      isQualifyingFreeZonePerson: false,
      functionalCurrency: 'SAR',
      saudiShareholdingPct: 60,
      foreignShareholdingPct: 40,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.legalEntities.set(entityBhId, {
      id: entityBhId,
      tenantId: tenantId1,
      companyId: company1Id,
      countryCode: 'BH',
      entityCode: 'ENT-BH-LOGISTICS',
      legalNameEn: 'GCC Logistics Bahrain B.S.C.',
      legalNameAr: 'شركة الخليج للخدمات اللوجستية ش.م.ب',
      legalForm: 'BSC',
      commercialRegistrationNumber: 'CR-BH-884910',
      crExpiryDate: '2027-08-20',
      isFreeZoneEntity: false,
      isQualifyingFreeZonePerson: false,
      functionalCurrency: 'BHD',
      saudiShareholdingPct: 0,
      foreignShareholdingPct: 100,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.legalEntities.set(entityOmId, {
      id: entityOmId,
      tenantId: tenantId1,
      companyId: company1Id,
      countryCode: 'OM',
      entityCode: 'ENT-OM-INDUSTRIAL',
      legalNameEn: 'GCC Industrial Oman S.A.O.C.',
      legalNameAr: 'شركة الخليج الصناعية عمان ش.م.ع.م',
      legalForm: 'SAOC',
      commercialRegistrationNumber: 'CR-OM-149204',
      crExpiryDate: '2028-02-14',
      isFreeZoneEntity: false,
      isQualifyingFreeZonePerson: false,
      functionalCurrency: 'OMR',
      saudiShareholdingPct: 0,
      foreignShareholdingPct: 70,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.legalEntities.set(entityKwId, {
      id: entityKwId,
      tenantId: tenantId1,
      companyId: company1Id,
      countryCode: 'KW',
      entityCode: 'ENT-KW-TRADING',
      legalNameEn: 'GCC General Trading Kuwait K.S.C.C.',
      legalNameAr: 'شركة الخليج للتجارة العامة الكويتية ش.م.ك.م',
      legalForm: 'KSCC',
      commercialRegistrationNumber: 'CR-KW-391820',
      crExpiryDate: '2027-11-30',
      isFreeZoneEntity: false,
      isQualifyingFreeZonePerson: false,
      functionalCurrency: 'KWD',
      saudiShareholdingPct: 0,
      foreignShareholdingPct: 49,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    // 6. User Role Assignments (Section 6 & Section 10)
    // Ahmed: UAE -> CFO, Qatar -> TAX_MANAGER, Saudi -> AUDITOR
    // Sara: Qatar -> TAX_MANAGER
    // John: Saudi -> ACCOUNTANT (Scope: COMPANY)
    // SuperAdmin: ALL GCC -> SUPER_ADMIN
    // Tariq: QA & AE -> TAX_DIRECTOR
    // Expired: expired role assignment
    const assignmentsList: DbUserRoleAssignment[] = [
      // Super Admin: Global access
      {
        id: 'ura-superadmin',
        tenantId: tenantId1,
        userId: userSuperAdminId,
        roleId: 'SUPER_ADMIN',
        role: 'SUPER_ADMIN',
        jurisdictionId: 'ALL',
        jurisdictionCode: 'ALL',
        scopeType: 'ALL_TENANT',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Ahmed (CFO in UAE, TAX_MANAGER in QA, AUDITOR in SA)
      {
        id: 'ura-ahmed-uae',
        tenantId: tenantId1,
        userId: userCfoId,
        roleId: 'CFO',
        role: 'CFO',
        jurisdictionId: 'UAE',
        jurisdictionCode: 'UAE',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-ahmed-qat',
        tenantId: tenantId1,
        userId: userCfoId,
        roleId: 'TAX_MANAGER',
        role: 'TAX_MANAGER',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-ahmed-sau',
        tenantId: tenantId1,
        userId: userCfoId,
        roleId: 'AUDITOR',
        role: 'AUDITOR',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Sara: Qatar TAX_MANAGER
      {
        id: 'ura-sara-qat',
        tenantId: tenantId1,
        userId: userSaraQatarId,
        roleId: 'TAX_MANAGER',
        role: 'TAX_MANAGER',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // John: Saudi ACCOUNTANT with COMPANY scope
      {
        id: 'ura-john-sau',
        tenantId: tenantId1,
        userId: userJohnSaudiId,
        roleId: 'ACCOUNTANT',
        role: 'ACCOUNTANT',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'COMPANY',
        scopeId: company1Id,
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Tariq Al-Mansoor: QA & UAE TAX_DIRECTOR
      {
        id: 'ura-tariq-qa',
        tenantId: tenantId1,
        userId: userDirectorId,
        roleId: 'TAX_DIRECTOR',
        role: 'TAX_DIRECTOR',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-tariq-ae',
        tenantId: tenantId1,
        userId: userDirectorId,
        roleId: 'TAX_DIRECTOR',
        role: 'TAX_DIRECTOR',
        jurisdictionId: 'UAE',
        jurisdictionCode: 'UAE',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Fatima: QA Accountant
      {
        id: 'ura-fatima-qa',
        tenantId: tenantId1,
        userId: userAccountantId,
        roleId: 'ACCOUNTANT',
        role: 'ACCOUNTANT',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Elena: SA Auditor
      {
        id: 'ura-elena-sa',
        tenantId: tenantId1,
        userId: userAuditorId,
        roleId: 'AUDITOR',
        role: 'AUDITOR',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Sarah Jenkins: Consultant in QA and AE
      {
        id: 'ura-sarah-qa',
        tenantId: tenantId1,
        userId: userConsultantId,
        roleId: 'TAX_CONSULTANT',
        role: 'TAX_CONSULTANT',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'LEGAL_ENTITY',
        scopeId: entityQaId,
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-sarah-ae',
        tenantId: tenantId1,
        userId: userConsultantId,
        roleId: 'TAX_CONSULTANT',
        role: 'TAX_CONSULTANT',
        jurisdictionId: 'UAE',
        jurisdictionCode: 'UAE',
        scopeType: 'LEGAL_ENTITY',
        scopeId: entityAeId,
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Expired user assignment
      {
        id: 'ura-expired-qa',
        tenantId: tenantId1,
        userId: userExpiredId,
        roleId: 'ACCOUNTANT',
        role: 'ACCOUNTANT',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2024-01-01T00:00:00Z',
        expiresAt: '2025-01-01T00:00:00Z',
        status: 'EXPIRED',
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      },
      // Tenant 2 CFO
      {
        id: 'ura-tenant2-cfo',
        tenantId: tenantId2,
        userId: userTenant2Id,
        roleId: 'CFO',
        role: 'CFO',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_TENANT',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      // Consultancy Persona Role Assignments
      {
        id: 'ura-p-global-01',
        tenantId: tenantId1,
        userId: 'usr-global-01',
        roleId: 'SUPER_ADMIN',
        role: 'SUPER_ADMIN',
        jurisdictionId: 'ALL',
        jurisdictionCode: 'ALL',
        scopeType: 'ALL_TENANT',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-sa-pm-01',
        tenantId: tenantId1,
        userId: 'usr-sa-pm-01',
        roleId: 'TAX_DIRECTOR',
        role: 'TAX_DIRECTOR',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-qa-mgr-01',
        tenantId: tenantId1,
        userId: 'usr-qa-mgr-01',
        roleId: 'TAX_MANAGER',
        role: 'TAX_MANAGER',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-sa-sr-01',
        tenantId: tenantId1,
        userId: 'usr-sa-sr-01',
        roleId: 'TAX_CONSULTANT',
        role: 'TAX_CONSULTANT',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-sa-cons-01',
        tenantId: tenantId1,
        userId: 'usr-sa-cons-01',
        roleId: 'TAX_CONSULTANT',
        role: 'TAX_CONSULTANT',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-ae-fin-01',
        tenantId: tenantId1,
        userId: 'usr-ae-fin-01',
        roleId: 'FINANCE_MANAGER',
        role: 'FINANCE_MANAGER',
        jurisdictionId: 'UAE',
        jurisdictionCode: 'UAE',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-ae-acc-01',
        tenantId: tenantId1,
        userId: 'usr-ae-acc-01',
        roleId: 'ACCOUNTANT',
        role: 'ACCOUNTANT',
        jurisdictionId: 'UAE',
        jurisdictionCode: 'UAE',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-qa-comp-01',
        tenantId: tenantId1,
        userId: 'usr-qa-comp-01',
        roleId: 'AUDITOR',
        role: 'AUDITOR',
        jurisdictionId: 'QAT',
        jurisdictionCode: 'QAT',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-sa-crm-01',
        tenantId: tenantId1,
        userId: 'usr-sa-crm-01',
        roleId: 'EMPLOYEE',
        role: 'EMPLOYEE',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-ae-ops-01',
        tenantId: tenantId1,
        userId: 'usr-ae-ops-01',
        roleId: 'EMPLOYEE',
        role: 'EMPLOYEE',
        jurisdictionId: 'UAE',
        jurisdictionCode: 'UAE',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'ura-p-sa-client-01',
        tenantId: tenantId1,
        userId: 'usr-sa-client-01',
        roleId: 'EMPLOYEE',
        role: 'EMPLOYEE',
        jurisdictionId: 'SAU',
        jurisdictionCode: 'SAU',
        scopeType: 'ALL_JURISDICTION',
        startsAt: '2026-01-01T00:00:00Z',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    for (const a of assignmentsList) {
      this.userRoleAssignments.set(a.id, a);
    }

    // 7. Tax Registrations
    this.taxRegistrations.set('tax-reg-1', {
      id: 'tax-reg-1',
      tenantId: tenantId1,
      legalEntityId: entityQaId,
      taxType: 'WHT',
      registrationNumber: 'TIN-QA-00018294',
      effectiveFrom: '2026-01-01',
      status: 'ACTIVE',
      filingFrequency: 'MONTHLY',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.taxRegistrations.set('tax-reg-2', {
      id: 'tax-reg-2',
      tenantId: tenantId1,
      legalEntityId: entityAeId,
      taxType: 'VAT',
      registrationNumber: '100294819200003',
      effectiveFrom: '2026-01-01',
      status: 'ACTIVE',
      filingFrequency: 'QUARTERLY',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    this.taxRegistrations.set('tax-reg-3', {
      id: 'tax-reg-3',
      tenantId: tenantId1,
      legalEntityId: entitySaId,
      taxType: 'VAT',
      registrationNumber: '300992817200003',
      effectiveFrom: '2026-01-01',
      status: 'ACTIVE',
      filingFrequency: 'MONTHLY',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    // 8. Multi-Currency Transactions
    const tx1Id = 'tx-00000000-0000-0000-0000-000000000001';
    const tx2Id = 'tx-00000000-0000-0000-0000-000000000002';
    const tx3Id = 'tx-00000000-0000-0000-0000-000000000003';
    const tx4Id = 'tx-00000000-0000-0000-0000-000000000004';
    const tx5Id = 'tx-00000000-0000-0000-0000-000000000005';
    const tx6Id = 'tx-00000000-0000-0000-0000-000000000006';

    // TX1: Qatar QAR transaction
    this.transactions.set(tx1Id, {
      id: tx1Id,
      tenantId: tenantId1,
      companyId: company1Id,
      legalEntityId: entityQaId,
      reference: 'TX-QA-2026-9042',
      transactionType: 'management_fees',
      date: '2026-09-28',
      description: 'Technical Advisory & Architecture Consulting',
      vendor: 'PwC Tax Advisory UK LLP',
      customer: 'GCC Trading & Services W.L.L.',
      country: 'QA',
      isRelatedParty: true,
      relationType: 'HOLDING',
      contractReference: 'CTR-QA-2026-PWC-01',
      invoiceReference: 'INV-UK-2026-9042',
      transactionCurrency: 'QAR',
      transactionAmount: 500000,
      functionalCurrency: 'QAR',
      functionalAmount: 500000,
      baseCurrency: 'USD',
      exchangeRate: 0.274725,
      baseAmount: 137362.5,
      exchangeRateSource: 'Qatar Central Bank (QCB Official Peg 3.6400)',
      rateTimestamp: '2026-09-28T08:00:00Z',
      totalVatAmount: 0,
      totalWhtAmount: 25000, // 5% Qatar WHT
      riskLevel: 'MEDIUM',
      riskScore: 35,
      riskFlags: ['Related-Party Cross-Border Management Fee', 'Qatar GTA 5% WHT Remittance Due'],
      status: 'PENDING_REVIEW',
      evidenceHash: CryptoUtils.sha256(`tx1-${tenantId1}`),
      createdBy: 'fatima.zahra@gccdemoholdings.com',
      createdAt: '2026-09-28T08:00:00Z',
      updatedAt: '2026-09-28T08:00:00Z',
    });

    this.transactionLines.set(tx1Id, [
      {
        id: `${tx1Id}-line-1`,
        transactionId: tx1Id,
        lineNumber: 1,
        itemCode: 'SRV-CONSULTING-01',
        description: 'Technical Advisory & Architecture Consulting',
        quantity: 1,
        unitPrice: 500000,
        lineAmount: 500000,
        currency: 'QAR',
        isicCode: '6201',
        vatCategory: 'ZERO_RATED',
        vatRate: 0,
        vatAmount: 0,
        whtApplicable: true,
        whtRate: 5,
        whtAmount: 25000,
        isIntercompanyLine: true,
      },
    ]);

    // TX2: UAE USD transaction -> functional currency AED
    this.transactions.set(tx2Id, {
      id: tx2Id,
      tenantId: tenantId1,
      companyId: company1Id,
      legalEntityId: entityAeId,
      reference: 'TX-AE-2026-4019',
      transactionType: 'services',
      date: '2026-09-27',
      description: 'Cloud Infrastructure & Enterprise Database Licensing (USD Invoiced)',
      vendor: 'Amazon Web Services EMEA SARL',
      customer: 'GCC Tech Solutions FZ-LLC',
      country: 'AE',
      isRelatedParty: false,
      relationType: 'THIRD_PARTY',
      contractReference: 'CTR-AE-2026-AWS-88',
      invoiceReference: 'INV-AWS-2026-4019',
      transactionCurrency: 'USD',
      transactionAmount: 10000, // USD 10,000
      functionalCurrency: 'AED',
      functionalAmount: 36725, // AED equivalent
      baseCurrency: 'USD',
      exchangeRate: 1.0,
      baseAmount: 10000,
      exchangeRateSource: 'CBUAE Fixed Peg (3.6725)',
      rateTimestamp: '2026-09-27T10:30:00Z',
      totalVatAmount: 1836.25, // 5% UAE VAT on AED functional amount
      totalWhtAmount: 0,
      riskLevel: 'LOW',
      riskScore: 10,
      riskFlags: [],
      status: 'APPROVED',
      evidenceHash: CryptoUtils.sha256(`tx2-${tenantId1}`),
      createdBy: 'tariq.mansoor@gccdemoholdings.com',
      createdAt: '2026-09-27T10:30:00Z',
      updatedAt: '2026-09-27T10:30:00Z',
    });

    this.transactionLines.set(tx2Id, [
      {
        id: `${tx2Id}-line-1`,
        transactionId: tx2Id,
        lineNumber: 1,
        itemCode: 'SRV-CLOUD-01',
        description: 'Cloud Infrastructure & Enterprise Database Licensing',
        quantity: 1,
        unitPrice: 10000,
        lineAmount: 10000,
        currency: 'USD',
        isicCode: '6311',
        vatCategory: 'STANDARD',
        vatRate: 5,
        vatAmount: 1836.25,
        whtApplicable: false,
        whtRate: 0,
        whtAmount: 0,
        isIntercompanyLine: false,
      },
    ]);

    // TX3: Saudi SAR transaction
    this.transactions.set(tx3Id, {
      id: tx3Id,
      tenantId: tenantId1,
      companyId: company1Id,
      legalEntityId: entitySaId,
      reference: 'TX-SA-2026-1082',
      transactionType: 'management_fees',
      date: '2026-09-26',
      description: 'Headquarters Management Services (ZATCA Cross-Border)',
      vendor: 'Global Management Ltd UK',
      customer: 'GCC Operations Saudi Closed Joint Stock Co.',
      country: 'SA',
      isRelatedParty: true,
      relationType: 'HOLDING',
      contractReference: 'CTR-SA-2026-001',
      invoiceReference: 'INV-SA-2026-1082',
      transactionCurrency: 'SAR',
      transactionAmount: 500000,
      functionalCurrency: 'SAR',
      functionalAmount: 500000,
      baseCurrency: 'USD',
      exchangeRate: 0.266667,
      baseAmount: 133333.5,
      exchangeRateSource: 'Saudi Central Bank (SAMA Official Peg 3.7500)',
      rateTimestamp: '2026-09-26T09:00:00Z',
      totalVatAmount: 75000, // 15% ZATCA VAT
      totalWhtAmount: 100000, // 20% ZATCA WHT on Management Fees
      riskLevel: 'HIGH',
      riskScore: 70,
      riskFlags: ['Related Party Cross-Border Management Fee', 'ZATCA 20% WHT Remittance Due'],
      status: 'APPROVED',
      evidenceHash: CryptoUtils.sha256(`tx3-${tenantId1}`),
      createdBy: 'accountant.saudi@example.com',
      createdAt: '2026-09-26T09:00:00Z',
      updatedAt: '2026-09-26T09:00:00Z',
    });

    // TX4: Bahrain BHD transaction
    this.transactions.set(tx4Id, {
      id: tx4Id,
      tenantId: tenantId1,
      companyId: company1Id,
      legalEntityId: entityBhId,
      reference: 'TX-BH-2026-3021',
      transactionType: 'services',
      date: '2026-09-25',
      description: 'Logistics Depot Rental & Warehouse Handling',
      vendor: 'Bahrain Logistics Hub W.L.L.',
      customer: 'GCC Logistics Bahrain B.S.C.',
      country: 'BH',
      isRelatedParty: false,
      relationType: 'THIRD_PARTY',
      transactionCurrency: 'BHD',
      transactionAmount: 25000,
      functionalCurrency: 'BHD',
      functionalAmount: 25000,
      baseCurrency: 'USD',
      exchangeRate: 2.659574,
      baseAmount: 66489.35,
      exchangeRateSource: 'Central Bank of Bahrain (CBB Fixed Peg 0.3760)',
      rateTimestamp: '2026-09-25T11:00:00Z',
      totalVatAmount: 2500, // 10% Bahrain VAT
      totalWhtAmount: 0,
      riskLevel: 'LOW',
      riskScore: 10,
      riskFlags: [],
      status: 'APPROVED',
      evidenceHash: CryptoUtils.sha256(`tx4-${tenantId1}`),
      createdBy: 'tariq.mansoor@gccdemoholdings.com',
      createdAt: '2026-09-25T11:00:00Z',
      updatedAt: '2026-09-25T11:00:00Z',
    });

    // TX5: Oman OMR transaction
    this.transactions.set(tx5Id, {
      id: tx5Id,
      tenantId: tenantId1,
      companyId: company1Id,
      legalEntityId: entityOmId,
      reference: 'TX-OM-2026-7712',
      transactionType: 'commercial_goods',
      date: '2026-09-24',
      description: 'Industrial Steel Piping & Fabrication Supplies',
      vendor: 'Sohar Steel Manufacturing LLC',
      customer: 'GCC Industrial Oman S.A.O.C.',
      country: 'OM',
      isRelatedParty: false,
      relationType: 'THIRD_PARTY',
      transactionCurrency: 'OMR',
      transactionAmount: 40000,
      functionalCurrency: 'OMR',
      functionalAmount: 40000,
      baseCurrency: 'USD',
      exchangeRate: 2.60078,
      baseAmount: 104031.2,
      exchangeRateSource: 'Central Bank of Oman (CBO Fixed Peg 0.3845)',
      rateTimestamp: '2026-09-24T14:00:00Z',
      totalVatAmount: 2000, // 5% Oman VAT
      totalWhtAmount: 0,
      riskLevel: 'LOW',
      riskScore: 10,
      riskFlags: [],
      status: 'APPROVED',
      evidenceHash: CryptoUtils.sha256(`tx5-${tenantId1}`),
      createdBy: 'tariq.mansoor@gccdemoholdings.com',
      createdAt: '2026-09-24T14:00:00Z',
      updatedAt: '2026-09-24T14:00:00Z',
    });

    // TX6: Kuwait KWD transaction
    this.transactions.set(tx6Id, {
      id: tx6Id,
      tenantId: tenantId1,
      companyId: company1Id,
      legalEntityId: entityKwId,
      reference: 'TX-KW-2026-5590',
      transactionType: 'commercial_goods',
      date: '2026-09-23',
      description: 'Heavy Commercial Machinery Import & Maintenance',
      vendor: 'Siemens Energy AG',
      customer: 'GCC General Trading Kuwait K.S.C.C.',
      country: 'KW',
      isRelatedParty: false,
      relationType: 'THIRD_PARTY',
      transactionCurrency: 'KWD',
      transactionAmount: 60000,
      functionalCurrency: 'KWD',
      functionalAmount: 60000,
      baseCurrency: 'USD',
      exchangeRate: 3.267974,
      baseAmount: 196078.44,
      exchangeRateSource: 'Central Bank of Kuwait (CBK Basket 0.3060)',
      rateTimestamp: '2026-09-23T16:00:00Z',
      totalVatAmount: 0,
      totalWhtAmount: 3000, // 5% Kuwait Contract Retention
      riskLevel: 'LOW',
      riskScore: 15,
      riskFlags: ['Kuwait MoF Mandatory 5% Contract Retention Applied'],
      status: 'APPROVED',
      evidenceHash: CryptoUtils.sha256(`tx6-${tenantId1}`),
      createdBy: 'tariq.mansoor@gccdemoholdings.com',
      createdAt: '2026-09-23T16:00:00Z',
      updatedAt: '2026-09-23T16:00:00Z',
    });

    // 9. Seed Approval Requests
    const appr1Id = 'appr-00000000-0000-0000-0000-000000000001';
    this.approvalRequests.set(appr1Id, {
      id: appr1Id,
      tenantId: tenantId1,
      targetType: 'TRANSACTION',
      targetId: tx1Id,
      status: 'PENDING_REVIEW',
      workflowStage: 'TAX_DIRECTOR_REVIEW',
      submitterId: userAccountantId,
      submitterRole: 'ACCOUNTANT',
      currentStepOrder: 1,
      totalSteps: 2,
      thresholdAmount: 100000,
      currency: 'USD',
      notes: 'Cross-border advisory transaction exceeds $100k threshold; requires Tax Director and CFO approval.',
      createdAt: '2026-09-28T08:15:00Z',
      updatedAt: '2026-09-28T08:15:00Z',
    });

    this.approvalSteps.set(appr1Id, [
      {
        id: `${appr1Id}-step-1`,
        approvalRequestId: appr1Id,
        stepOrder: 1,
        requiredRole: 'TAX_DIRECTOR',
        assignedUserId: userDirectorId,
        status: 'PENDING',
      },
      {
        id: `${appr1Id}-step-2`,
        approvalRequestId: appr1Id,
        stepOrder: 2,
        requiredRole: 'CFO',
        assignedUserId: userCfoId,
        status: 'PENDING',
      },
    ]);

    // 10. Consultant Ethical Wall Assignment
    this.consultantAssignments.set('asg-001', {
      id: 'asg-001',
      consultantUserId: userConsultantId,
      consultantEmail: 'sarah.jenkins@pwc.com',
      consultantFirmName: 'PwC Tax Advisory',
      assignedTenantId: tenantId1,
      assignedLegalEntityIds: [entityQaId, entityAeId],
      assignedByUserId: userCfoId,
      effectiveFrom: '2026-01-01T00:00:00Z',
      effectiveTo: '2026-12-31T23:59:59Z',
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
    });
  }
}
