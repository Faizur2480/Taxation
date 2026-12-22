import { AppRole, PermissionCode } from '../../../types/src';

export interface RoleDefinition {
  role: AppRole;
  title: string;
  description: string;
  isExternal: boolean;
  isReadOnlyEnforced: boolean;
  defaultPermissions: PermissionCode[];
}

export const ROLE_DEFINITIONS: Record<AppRole, RoleDefinition> = {
  SUPER_ADMIN: {
    role: 'SUPER_ADMIN',
    title: 'Platform Super Administrator',
    description: 'Full global system administration, rule pack management, and tenant governance.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'company.create', 'company.update', 'company.delete',
      'entity.read', 'entity.create', 'entity.update',
      'transaction.read', 'transaction.create', 'transaction.update', 'transaction.delete', 'transaction.approve',
      'tax.read', 'tax.calculate', 'tax.review', 'tax.override', 'tax.file', 'admin.tax_rules.manage',
      'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
      'document.read', 'document.upload', 'document.delete', 'invoice.read', 'invoice.create',
      'approval.create', 'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read', 'audit.export',
      'admin.users.manage', 'admin.roles.manage', 'admin.tenant.manage', 'admin.consultant.assign',
    ],
  },

  COMPANY_ADMIN: {
    role: 'COMPANY_ADMIN',
    title: 'Company Administrator',
    description: 'Tenant administrator managing corporate entities, user provisioning, and settings.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'company.update',
      'entity.read', 'entity.create', 'entity.update',
      'transaction.read', 'transaction.create', 'transaction.update', 'transaction.delete', 'transaction.approve',
      'tax.read', 'tax.calculate', 'tax.review', 'tax.file',
      'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
      'document.read', 'document.upload', 'document.delete', 'invoice.read', 'invoice.create',
      'approval.create', 'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read', 'audit.export',
      'admin.users.manage', 'admin.roles.manage', 'admin.consultant.assign',
    ],
  },

  CFO: {
    role: 'CFO',
    title: 'Chief Financial Officer',
    description: 'Executive financial authority. Final sign-off on high-value transactions and statutory tax returns.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'entity.read',
      'transaction.read', 'transaction.approve',
      'tax.read', 'tax.calculate', 'tax.review', 'tax.override', 'tax.file',
      'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read',
      'document.read', 'invoice.read',
      'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read', 'audit.export',
    ],
  },

  TAX_DIRECTOR: {
    role: 'TAX_DIRECTOR',
    title: 'Group Tax Director',
    description: 'Executive tax leadership with complete tax position review, sign-off and approval authority.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'company.update',
      'entity.read', 'entity.update',
      'transaction.read', 'transaction.approve',
      'tax.read', 'tax.calculate', 'tax.review', 'tax.override', 'tax.file',
      'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
      'document.read', 'document.upload', 'invoice.read', 'invoice.create',
      'approval.create', 'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read', 'audit.export',
      'admin.tax_rules.manage',
    ],
  },

  TAX_MANAGER: {
    role: 'TAX_MANAGER',
    title: 'Group Tax Manager',
    description: 'Technical tax specialist overseeing VAT/WHT/CIT compliance, treaty relief, and filing submissions.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'entity.read', 'entity.update',
      'transaction.read', 'transaction.approve',
      'tax.read', 'tax.calculate', 'tax.review', 'tax.override', 'tax.file',
      'risk.read', 'risk.assign', 'risk.resolve', 'compliance.read', 'compliance.manage',
      'document.read', 'document.upload', 'invoice.read', 'invoice.create',
      'approval.create', 'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read', 'audit.export',
    ],
  },

  FINANCE_MANAGER: {
    role: 'FINANCE_MANAGER',
    title: 'Finance & Accounting Manager',
    description: 'Manages ledger operations, payment approvals, and monthly accounting closes.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'entity.read',
      'transaction.read', 'transaction.create', 'transaction.update', 'transaction.approve',
      'tax.read', 'tax.calculate', 'tax.review',
      'risk.read', 'compliance.read',
      'document.read', 'document.upload', 'invoice.read', 'invoice.create',
      'approval.create', 'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read',
    ],
  },

  ACCOUNTANT: {
    role: 'ACCOUNTANT',
    title: 'Staff Accountant / Preparer',
    description: 'Entry-level preparer entering financial transactions and uploading invoice/contract evidence.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'entity.read',
      'transaction.read', 'transaction.create', 'transaction.update',
      'tax.read', 'tax.calculate',
      'risk.read', 'compliance.read',
      'document.read', 'document.upload', 'invoice.read', 'invoice.create',
      'approval.create',
      'report.generate',
    ],
  },

  TAX_CONSULTANT: {
    role: 'TAX_CONSULTANT',
    title: 'External Tax Advisory Consultant',
    description: 'External advisory firm specialist. Strict ethical wall scope restricted to assigned client entities.',
    isExternal: true,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'company.read', 'entity.read',
      'transaction.read',
      'tax.read', 'tax.calculate', 'tax.review', 'tax.override',
      'risk.read', 'risk.resolve', 'compliance.read',
      'document.read', 'document.upload', 'invoice.read',
      'approval.approve', 'approval.reject',
      'report.generate', 'report.export', 'audit.read',
    ],
  },

  AUDITOR: {
    role: 'AUDITOR',
    title: 'Internal / External Statutory Auditor',
    description: 'Independent auditor. Strict read-only enforcement across all tax, transaction, and evidence data.',
    isExternal: true,
    isReadOnlyEnforced: true, // Invariant: All mutating permissions stripped
    defaultPermissions: [
      'company.read', 'entity.read',
      'transaction.read',
      'tax.read',
      'risk.read', 'compliance.read',
      'document.read', 'invoice.read',
      'report.generate', 'report.export',
      'audit.read', 'audit.export',
    ],
  },

  EMPLOYEE: {
    role: 'EMPLOYEE',
    title: 'Corporate Employee / Submitter',
    description: 'General employee submitting business expense requests and basic documents.',
    isExternal: false,
    isReadOnlyEnforced: false,
    defaultPermissions: [
      'transaction.read',
      'document.read', 'document.upload',
      'approval.create',
    ],
  },
};
