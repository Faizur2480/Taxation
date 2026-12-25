import { PermissionCode } from '../../../types/src';

export interface PermissionDefinition {
  code: PermissionCode;
  domain: 'Company' | 'Transaction' | 'Tax' | 'Risk' | 'Document' | 'Approval' | 'Report' | 'Admin' | 'Workflow';
  name: string;
  description: string;
  isMutatingAction: boolean;
}

export const PERMISSION_CATALOG: Record<PermissionCode, PermissionDefinition> = {
  // Company & Entities
  'company.read': { code: 'company.read', domain: 'Company', name: 'View Company Details', description: 'View company profiles, entities, and branches', isMutatingAction: false },
  'company.create': { code: 'company.create', domain: 'Company', name: 'Create Companies', description: 'Provision new corporate holding structures', isMutatingAction: true },
  'company.update': { code: 'company.update', domain: 'Company', name: 'Update Companies', description: 'Edit company configuration and fiscal years', isMutatingAction: true },
  'company.delete': { code: 'company.delete', domain: 'Company', name: 'Archive Companies', description: 'Deactivate companies (soft delete)', isMutatingAction: true },
  'entity.read': { code: 'entity.read', domain: 'Company', name: 'View Legal Entities', description: 'Inspect GCC country entities and CR registrations', isMutatingAction: false },
  'entity.create': { code: 'entity.create', domain: 'Company', name: 'Create Legal Entities', description: 'Register new legal entities in GCC states', isMutatingAction: true },
  'entity.update': { code: 'entity.update', domain: 'Company', name: 'Update Legal Entities', description: 'Update TIN, TRN, and shareholding percentages', isMutatingAction: true },

  // Transactions
  'transaction.read': { code: 'transaction.read', domain: 'Transaction', name: 'View Transactions', description: 'Browse and inspect ledger transactions', isMutatingAction: false },
  'transaction.create': { code: 'transaction.create', domain: 'Transaction', name: 'Create Transaction', description: 'Enter financial transactions for tax screening', isMutatingAction: true },
  'transaction.update': { code: 'transaction.update', domain: 'Transaction', name: 'Update Transaction', description: 'Edit draft transaction line items', isMutatingAction: true },
  'transaction.delete': { code: 'transaction.delete', domain: 'Transaction', name: 'Delete Transaction', description: 'Void or remove unposted transactions', isMutatingAction: true },
  'transaction.approve': { code: 'transaction.approve', domain: 'Transaction', name: 'Approve Transaction', description: 'Final sign-off on transaction tax positions', isMutatingAction: true },

  // Tax Calculations & Rules
  'tax.read': { code: 'tax.read', domain: 'Tax', name: 'View Tax Liabilities', description: 'View computed VAT, WHT, CIT, and Zakat liabilities', isMutatingAction: false },
  'tax.calculate': { code: 'tax.calculate', domain: 'Tax', name: 'Run Tax Pre-Check', description: 'Trigger deterministic rule pack evaluation', isMutatingAction: false },
  'tax.precheck': { code: 'tax.precheck', domain: 'Tax', name: 'Perform Tax Pre-Check', description: 'Simulate transactional tax and withholding impact', isMutatingAction: false },
  'tax.review': { code: 'tax.review', domain: 'Tax', name: 'Review Tax Positions', description: 'Perform technical review on tax calculations', isMutatingAction: false },
  'tax.override': { code: 'tax.override', domain: 'Tax', name: 'Override Tax Rate', description: 'Apply treaty relief or manual tax rate adjustments', isMutatingAction: true },
  'tax.file': { code: 'tax.file', domain: 'Tax', name: 'File Tax Returns', description: 'Generate and submit statutory filings (Dhareeba, EmaraTax, ZATCA)', isMutatingAction: true },
  'admin.tax_rules.manage': { code: 'admin.tax_rules.manage', domain: 'Admin', name: 'Manage Tax Rule Packs', description: 'Create and deploy versioned jurisdiction rule packs', isMutatingAction: true },

  // Risk & Compliance
  'risk.read': { code: 'risk.read', domain: 'Risk', name: 'View Risk Alerts', description: 'View Permanent Establishment and penalty exposures', isMutatingAction: false },
  'risk.assign': { code: 'risk.assign', domain: 'Risk', name: 'Assign Risk Remediation', description: 'Assign compliance tasks to team members', isMutatingAction: true },
  'risk.resolve': { code: 'risk.resolve', domain: 'Risk', name: 'Resolve Risk Exposure', description: 'Mark risk flags as mitigated with attached evidence', isMutatingAction: true },
  'compliance.read': { code: 'compliance.read', domain: 'Risk', name: 'View Compliance Calendar', description: 'Inspect upcoming tax filing deadlines', isMutatingAction: false },
  'compliance.manage': { code: 'compliance.manage', domain: 'Risk', name: 'Manage Compliance Deadlines', description: 'Create and update statutory deadlines', isMutatingAction: true },

  // Documents & Invoices
  'document.read': { code: 'document.read', domain: 'Document', name: 'View Documents', description: 'Download and view invoices, contracts, and TRC slips', isMutatingAction: false },
  'document.upload': { code: 'document.upload', domain: 'Document', name: 'Upload Evidence Document', description: 'Upload and cryptographically hash evidence files', isMutatingAction: true },
  'document.delete': { code: 'document.delete', domain: 'Document', name: 'Delete Document', description: 'Remove unattached document drafts', isMutatingAction: true },
  'document.approve': { code: 'document.approve', domain: 'Document', name: 'Approve Document Evidence', description: 'Verify and approve compliance documentation', isMutatingAction: true },
  'invoice.read': { code: 'invoice.read', domain: 'Document', name: 'View Invoices', description: 'Inspect ZATCA XML and commercial invoices', isMutatingAction: false },
  'invoice.create': { code: 'invoice.create', domain: 'Document', name: 'Create Tax Invoice', description: 'Generate compliant tax invoices', isMutatingAction: true },

  // Workflows & Approvals
  'workflow.read': { code: 'workflow.read', domain: 'Workflow', name: 'View Workflows', description: 'Browse and inspect workflow queues and steps', isMutatingAction: false },
  'workflow.approve': { code: 'workflow.approve', domain: 'Workflow', name: 'Execute Workflow Step', description: 'Authorize workflow state transition', isMutatingAction: true },
  'task.write': { code: 'task.write', domain: 'Workflow', name: 'Create & Update Tasks', description: 'Create, assign, and update operational workflow tasks', isMutatingAction: true },
  'timesheet.write': { code: 'timesheet.write', domain: 'Workflow', name: 'Log & Submit Timesheets', description: 'Record billable time entries and submit for approval', isMutatingAction: true },
  'approval.create': { code: 'approval.create', domain: 'Approval', name: 'Initiate Approval Chain', description: 'Submit transaction or filing for multi-level approval', isMutatingAction: true },
  'approval.approve': { code: 'approval.approve', domain: 'Approval', name: 'Approve Submission', description: 'Sign off on step in approval workflow', isMutatingAction: true },
  'approval.reject': { code: 'approval.reject', domain: 'Approval', name: 'Reject Submission', description: 'Reject submission and request revisions', isMutatingAction: true },

  // Reports & Audits
  'report.read': { code: 'report.read', domain: 'Report', name: 'View Tax Reports', description: 'Inspect tax summaries and analytics', isMutatingAction: false },
  'report.generate': { code: 'report.generate', domain: 'Report', name: 'Generate Tax Reports', description: 'Compile VAT summaries, WHT returns, and CIT packs', isMutatingAction: false },
  'report.export': { code: 'report.export', domain: 'Report', name: 'Export Audit Dossier', description: 'Export complete cryptographic defense dossiers', isMutatingAction: false },
  'audit.read': { code: 'audit.read', domain: 'Report', name: 'View Immutable Audit Log', description: 'Inspect time-travel state diffs and provenance', isMutatingAction: false },
  'audit.export': { code: 'audit.export', domain: 'Report', name: 'Export Audit Logs', description: 'Export signed audit trail for external auditors', isMutatingAction: false },

  // Administration & IAM
  'user.read': { code: 'user.read', domain: 'Admin', name: 'View Users', description: 'View tenant user list and assignments', isMutatingAction: false },
  'user.manage': { code: 'user.manage', domain: 'Admin', name: 'Manage Users', description: 'Create and modify tenant user profiles', isMutatingAction: true },
  'admin.users.manage': { code: 'admin.users.manage', domain: 'Admin', name: 'Manage IAM Users', description: 'Invite, activate, and deactivate tenant users', isMutatingAction: true },
  'admin.roles.manage': { code: 'admin.roles.manage', domain: 'Admin', name: 'Manage Roles & Permissions', description: 'Configure custom RBAC mappings and assignments', isMutatingAction: true },
  'admin.tenant.manage': { code: 'admin.tenant.manage', domain: 'Admin', name: 'Tenant Administration', description: 'Configure tenant settings, SSO, and data retention', isMutatingAction: true },
  'admin.consultant.assign': { code: 'admin.consultant.assign', domain: 'Admin', name: 'Assign External Consultants', description: 'Grant ethical-wall bounded access to advisory firms', isMutatingAction: true },

  // Jurisdiction & Context
  'jurisdiction.read': { code: 'jurisdiction.read', domain: 'Admin', name: 'View Jurisdictions', description: 'Inspect configured GCC tax jurisdictions', isMutatingAction: false },
  'jurisdiction.switch': { code: 'jurisdiction.switch', domain: 'Admin', name: 'Switch Jurisdiction Context', description: 'Switch active tax jurisdiction workspace', isMutatingAction: false },
};
