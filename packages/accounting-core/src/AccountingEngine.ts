import { CryptoUtils, GCCJurisdiction } from '../../types/src';
import {
  Account,
  AccountType,
  AccountingAuditEvent,
  AccountingPeriod,
  CreateJournalInput,
  InvoiceDraftInput,
  JournalEntry,
  JournalLine,
  TrialBalanceReport,
  TrialBalanceRow,
} from './types';

export const THREE_DECIMAL_CURRENCIES = new Set(['KWD', 'BHD', 'OMR']);

export function getCurrencyDecimals(currency: string): number {
  return THREE_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 3 : 2;
}

export function toMinorUnits(amount: number, decimals: number): number {
  if (!Number.isFinite(amount)) {
    throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `Invalid numeric amount: ${amount}` };
  }
  const fixed = amount.toFixed(decimals);
  const negative = fixed.startsWith('-');
  const unsigned = negative ? fixed.slice(1) : fixed;
  const [wholePart, fracPart = ''] = unsigned.split('.');
  const paddedFrac = fracPart.padEnd(decimals, '0').slice(0, decimals);
  const minor = parseInt(wholePart + paddedFrac, 10);
  return negative ? -minor : minor;
}

export function fromMinorUnits(minor: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Number((minor / factor).toFixed(decimals));
}

const DEFAULT_GCC_COA: Array<Omit<Account, 'id' | 'tenantId' | 'createdAt' | 'isActive'>> = [
  { code: '1000', nameEn: 'Cash & Bank Operating', nameAr: 'النقدية والبنوك', type: 'ASSET', normalBalance: 'DEBIT', isSystemAccount: true },
  { code: '1100', nameEn: 'Accounts Receivable', nameAr: 'الذمم المدينة', type: 'ASSET', normalBalance: 'DEBIT', isSystemAccount: true },
  { code: '1200', nameEn: 'Input VAT Recoverable', nameAr: 'ضريبة القيمة المضافة للمدخلات القابلة للاسترداد', type: 'ASSET', normalBalance: 'DEBIT', isSystemAccount: true },
  { code: '1500', nameEn: 'Property, Plant & Equipment', nameAr: 'الممتلكات والآلات والمعدات', type: 'ASSET', normalBalance: 'DEBIT', isSystemAccount: false },
  { code: '2000', nameEn: 'Accounts Payable', nameAr: 'الذمم الدائنة', type: 'LIABILITY', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '2100', nameEn: 'Output VAT Payable', nameAr: 'ضريبة القيمة المضافة للمخرجات المستحقة', type: 'LIABILITY', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '2150', nameEn: 'Withholding Tax Payable', nameAr: 'ضريبة الاستقطاع المستحقة', type: 'LIABILITY', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '2200', nameEn: 'Corporate Income Tax Payable', nameAr: 'ضريبة دخل الشركات المستحقة', type: 'LIABILITY', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '2300', nameEn: 'Accrued Expenses', nameAr: 'المصروفات المستحقة', type: 'LIABILITY', normalBalance: 'CREDIT', isSystemAccount: false },
  { code: '3000', nameEn: 'Share Capital', nameAr: 'رأس المال', type: 'EQUITY', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '3100', nameEn: 'Retained Earnings', nameAr: 'الأرباح المبقاة', type: 'EQUITY', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '4000', nameEn: 'Operating Revenue', nameAr: 'الإيرادات التشغيلية', type: 'REVENUE', normalBalance: 'CREDIT', isSystemAccount: true },
  { code: '5000', nameEn: 'Cost of Services', nameAr: 'تكلفة الخدمات', type: 'EXPENSE', normalBalance: 'DEBIT', isSystemAccount: false },
  { code: '6100', nameEn: 'Professional & Consulting Fees', nameAr: 'الأتعاب المهنية والاستشارية', type: 'EXPENSE', normalBalance: 'DEBIT', isSystemAccount: false },
  { code: '6200', nameEn: 'Cloud & IT Infrastructure', nameAr: 'البنية التحتية السحابية وتقنية المعلومات', type: 'EXPENSE', normalBalance: 'DEBIT', isSystemAccount: false },
  { code: '6300', nameEn: 'Statutory Tax Expense', nameAr: 'مصروف الضريبة النظامي', type: 'EXPENSE', normalBalance: 'DEBIT', isSystemAccount: true },
];

const DEMO_TENANT_ID = 'a0000000-0000-0000-0000-000000000001';

export class AccountingEngine {
  private static instance: AccountingEngine;

  private accounts: Map<string, Account> = new Map();
  private periods: Map<string, AccountingPeriod> = new Map();
  private journals: Map<string, JournalEntry> = new Map();
  private auditEvents: AccountingAuditEvent[] = [];
  private sequenceByTenant: Map<string, number> = new Map();
  private seededTenants: Set<string> = new Set();

  constructor(seedDemo = false) {
    if (seedDemo) {
      this.seedDemoWorkspace(DEMO_TENANT_ID);
    }
  }

  public static getInstance(): AccountingEngine {
    if (!AccountingEngine.instance) {
      AccountingEngine.instance = new AccountingEngine(true);
    }
    return AccountingEngine.instance;
  }

  private accountKey(tenantId: string, code: string): string {
    return `${tenantId}::${code}`;
  }

  private appendAudit(
    tenantId: string,
    action: AccountingAuditEvent['action'],
    actor: { id: string; name?: string },
    details: string,
    journalId?: string
  ): AccountingAuditEvent {
    const tenantEvents = this.auditEvents.filter((e) => e.tenantId === tenantId);
    const previousHash = tenantEvents.length > 0 ? tenantEvents[tenantEvents.length - 1]!.entryHash : 'GENESIS';
    const timestamp = new Date().toISOString();
    const entryHash = CryptoUtils.sha256(`${tenantId}|${action}|${journalId || ''}|${actor.id}|${details}|${timestamp}|${previousHash}`);
    const event: AccountingAuditEvent = {
      id: `act-${CryptoUtils.randomUUID()}`,
      tenantId,
      journalId,
      action,
      actorId: actor.id,
      actorName: actor.name,
      details,
      timestamp,
      previousHash,
      entryHash,
    };
    this.auditEvents.push(event);
    return event;
  }

  public ensureTenantChartOfAccounts(tenantId: string): Account[] {
    if (!this.seededTenants.has(tenantId)) {
      const now = new Date().toISOString();
      for (const template of DEFAULT_GCC_COA) {
        const key = this.accountKey(tenantId, template.code);
        if (!this.accounts.has(key)) {
          this.accounts.set(key, {
            ...template,
            id: `acc-${tenantId.slice(0, 8)}-${template.code}`,
            tenantId,
            isActive: true,
            createdAt: now,
          });
        }
      }
      this.seededTenants.add(tenantId);
    }
    return Array.from(this.accounts.values())
      .filter((a) => a.tenantId === tenantId)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  private seedDemoWorkspace(tenantId: string): void {
    this.ensureTenantChartOfAccounts(tenantId);

    const q3 = this.createPeriod({
      tenantId,
      code: '2026-Q3',
      name: 'Q3 2026 (Jul – Sep)',
      startDate: '2026-07-01',
      endDate: '2026-09-30',
      actor: { id: 'system-seed', name: 'System Initialization' },
    });

    const q4 = this.createPeriod({
      tenantId,
      code: '2026-Q4',
      name: 'Q4 2026 (Oct – Dec)',
      startDate: '2026-10-01',
      endDate: '2026-12-31',
      actor: { id: 'system-seed', name: 'System Initialization' },
    });

    // Seed two realistic posted journals and one pending approval
    const j1 = this.createJournalEntry({
      tenantId,
      entityId: 'ENT-AE-001',
      jurisdiction: 'AE',
      periodId: q4.id,
      entryDate: '2026-10-04',
      currency: 'AED',
      reference: 'INV-2026-AE-104',
      description: 'Enterprise advisory retainer & UAE 5% recoverable input VAT',
      sourceType: 'INVOICE_OCR',
      lines: [
        { accountCode: '6100', description: 'Advisory retainer (net)', debit: 80000, credit: 0 },
        { accountCode: '1200', description: 'UAE Input VAT (5%)', debit: 4000, credit: 0 },
        { accountCode: '2000', description: 'Accounts Payable – Gulf Advisory LLP', debit: 0, credit: 84000 },
      ],
      actor: { id: 'usr-acc-demo', name: 'Senior Accountant' },
    });
    this.submitJournal(tenantId, j1.id, { id: 'usr-acc-demo', name: 'Senior Accountant' });
    this.approveJournal(tenantId, j1.id, { id: 'usr-dir-demo', name: 'Group Tax Director' });
    this.postJournal(tenantId, j1.id, { id: 'usr-dir-demo', name: 'Group Tax Director' });

    const j2 = this.createJournalEntry({
      tenantId,
      entityId: 'ENT-AE-001',
      jurisdiction: 'AE',
      periodId: q4.id,
      entryDate: '2026-10-08',
      currency: 'AED',
      reference: 'REV-2026-AE-221',
      description: 'Client quarterly consulting billing with output VAT',
      sourceType: 'MANUAL',
      lines: [
        { accountCode: '1100', description: 'Accounts Receivable – Al Noor Holdings', debit: 262500, credit: 0 },
        { accountCode: '4000', description: 'Operating consulting revenue', debit: 0, credit: 250000 },
        { accountCode: '2100', description: 'UAE Output VAT (5%)', debit: 0, credit: 12500 },
      ],
      actor: { id: 'usr-acc-demo', name: 'Senior Accountant' },
    });
    this.submitJournal(tenantId, j2.id, { id: 'usr-acc-demo', name: 'Senior Accountant' });
    this.approveJournal(tenantId, j2.id, { id: 'usr-dir-demo', name: 'Group Tax Director' });
    this.postJournal(tenantId, j2.id, { id: 'usr-dir-demo', name: 'Group Tax Director' });

    // Cross-border QAR invoice awaiting partner approval
    const j3 = this.draftJournalFromInvoice({
      tenantId,
      entityId: 'ENT-QA-001',
      jurisdiction: 'QA',
      periodId: q4.id,
      invoiceDate: '2026-10-12',
      invoiceNumber: 'INV-2026-QA-089',
      supplierName: 'Global Cloud Services Ltd (UK)',
      currency: 'QAR',
      netAmount: 100000,
      whtAmount: 5000,
      expenseAccountCode: '6200',
      actor: { id: 'usr-acc-demo', name: 'Senior Accountant' },
    });
    this.submitJournal(tenantId, j3.id, { id: 'usr-acc-demo', name: 'Senior Accountant' });

    // Close Q3 to demonstrate period close governance
    this.closePeriod(tenantId, q3.id, { id: 'usr-cfo-demo', name: 'Chief Financial Officer' });
  }

  public listAccounts(tenantId: string): Account[] {
    this.ensureTenantChartOfAccounts(tenantId);
    return Array.from(this.accounts.values())
      .filter((a) => a.tenantId === tenantId)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  public createAccount(input: {
    tenantId: string;
    code: string;
    nameEn: string;
    nameAr?: string;
    type: AccountType;
    actor: { id: string; name?: string };
  }): Account {
    this.ensureTenantChartOfAccounts(input.tenantId);
    const trimmedCode = input.code.trim();
    if (!trimmedCode || !input.nameEn.trim()) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Account code and English name are required.' };
    }
    const key = this.accountKey(input.tenantId, trimmedCode);
    if (this.accounts.has(key)) {
      throw { statusCode: 409, code: 'CONFLICT', message: `Account code '${trimmedCode}' already exists.` };
    }
    const normalBalance: 'DEBIT' | 'CREDIT' =
      input.type === 'ASSET' || input.type === 'EXPENSE' ? 'DEBIT' : 'CREDIT';
    const account: Account = {
      id: `acc-${CryptoUtils.randomUUID()}`,
      tenantId: input.tenantId,
      code: trimmedCode,
      nameEn: input.nameEn.trim(),
      nameAr: (input.nameAr || input.nameEn).trim(),
      type: input.type,
      normalBalance,
      isSystemAccount: false,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.accounts.set(key, account);
    this.appendAudit(input.tenantId, 'ACCOUNT_CREATED', input.actor, `Created account ${account.code} (${account.nameEn})`);
    return account;
  }

  public listPeriods(tenantId: string): AccountingPeriod[] {
    return Array.from(this.periods.values())
      .filter((p) => p.tenantId === tenantId)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }

  public createPeriod(input: {
    tenantId: string;
    code: string;
    name: string;
    startDate: string;
    endDate: string;
    actor: { id: string; name?: string };
  }): AccountingPeriod {
    const existing = Array.from(this.periods.values()).find(
      (p) => p.tenantId === input.tenantId && p.code === input.code
    );
    if (existing) {
      throw { statusCode: 409, code: 'CONFLICT', message: `Accounting period '${input.code}' already exists.` };
    }
    if (input.endDate < input.startDate) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Period endDate must be on or after startDate.' };
    }
    const period: AccountingPeriod = {
      id: `prd-${CryptoUtils.randomUUID()}`,
      tenantId: input.tenantId,
      code: input.code.trim(),
      name: input.name.trim(),
      startDate: input.startDate,
      endDate: input.endDate,
      status: 'OPEN',
    };
    this.periods.set(period.id, period);
    this.appendAudit(input.tenantId, 'PERIOD_CREATED', input.actor, `Created accounting period ${period.code}`);
    return period;
  }

  public closePeriod(tenantId: string, periodId: string, actor: { id: string; name?: string }): AccountingPeriod {
    const period = this.periods.get(periodId);
    if (!period || period.tenantId !== tenantId) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: `Accounting period '${periodId}' not found.` };
    }
    if (period.status !== 'OPEN') {
      throw { statusCode: 409, code: 'CONFLICT', message: `Accounting period '${period.code}' is ${period.status.toLowerCase()}.` };
    }
    const updated: AccountingPeriod = {
      ...period,
      status: 'CLOSED',
      closedAt: new Date().toISOString(),
      closedBy: actor.id,
    };
    this.periods.set(periodId, updated);
    this.appendAudit(tenantId, 'PERIOD_CLOSED', actor, `Closed accounting period ${period.code}`);
    return updated;
  }

  public listJournals(tenantId: string, filters?: { entityId?: string; periodId?: string; status?: JournalEntry['status'] }): JournalEntry[] {
    return Array.from(this.journals.values())
      .filter((j) => {
        if (j.tenantId !== tenantId) return false;
        if (filters?.entityId && j.entityId !== filters.entityId) return false;
        if (filters?.periodId && j.periodId !== filters.periodId) return false;
        if (filters?.status && j.status !== filters.status) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getJournal(tenantId: string, journalId: string): JournalEntry | null {
    const j = this.journals.get(journalId);
    if (!j || j.tenantId !== tenantId) return null;
    return j;
  }

  public createJournalEntry(input: CreateJournalInput): JournalEntry {
    this.ensureTenantChartOfAccounts(input.tenantId);

    const period = this.periods.get(input.periodId);
    if (!period || period.tenantId !== input.tenantId) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: `Accounting period '${input.periodId}' not found.` };
    }
    if (period.status !== 'OPEN') {
      throw {
        statusCode: 400,
        code: 'PERIOD_CLOSED',
        message: `Cannot record journal entries in closed period '${period.code}'.`,
      };
    }
    if (input.entryDate < period.startDate || input.entryDate > period.endDate) {
      throw {
        statusCode: 400,
        code: 'DATE_OUT_OF_PERIOD',
        message: `Journal entryDate '${input.entryDate}' is outside period '${period.code}' (${period.startDate} to ${period.endDate}).`,
      };
    }

    if (!input.lines || input.lines.length < 2) {
      throw {
        statusCode: 400,
        code: 'DOUBLE_ENTRY_VIOLATION',
        message: 'A double-entry journal must contain at least 2 lines.',
      };
    }

    const decimals = getCurrencyDecimals(input.currency);
    let totalDebitMinor = 0;
    let totalCreditMinor = 0;

    const validatedLines: JournalLine[] = input.lines.map((line, index) => {
      const account = this.accounts.get(this.accountKey(input.tenantId, line.accountCode));
      if (!account || !account.isActive) {
        throw {
          statusCode: 400,
          code: 'INVALID_ACCOUNT',
          message: `Line ${index + 1}: Account code '${line.accountCode}' does not exist or is inactive.`,
        };
      }

      const debitMinor = toMinorUnits(Number(line.debit || 0), decimals);
      const creditMinor = toMinorUnits(Number(line.credit || 0), decimals);

      if (debitMinor < 0 || creditMinor < 0) {
        throw {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: `Line ${index + 1}: Debit and credit amounts cannot be negative.`,
        };
      }
      if (debitMinor > 0 && creditMinor > 0) {
        throw {
          statusCode: 400,
          code: 'DOUBLE_ENTRY_VIOLATION',
          message: `Line ${index + 1}: A single line cannot contain both a debit and a credit.`,
        };
      }
      if (debitMinor === 0 && creditMinor === 0) {
        throw {
          statusCode: 400,
          code: 'DOUBLE_ENTRY_VIOLATION',
          message: `Line ${index + 1}: Either debit or credit must be greater than zero.`,
        };
      }

      totalDebitMinor += debitMinor;
      totalCreditMinor += creditMinor;

      return {
        id: `jln-${CryptoUtils.randomUUID()}`,
        accountCode: account.code,
        accountName: account.nameEn,
        description: line.description || account.nameEn,
        debit: fromMinorUnits(debitMinor, decimals),
        credit: fromMinorUnits(creditMinor, decimals),
        entityId: line.entityId || input.entityId,
        costCenter: line.costCenter,
      };
    });

    if (totalDebitMinor === 0) {
      throw { statusCode: 400, code: 'DOUBLE_ENTRY_VIOLATION', message: 'Journal entry total must be greater than zero.' };
    }

    if (totalDebitMinor !== totalCreditMinor) {
      const diff = fromMinorUnits(Math.abs(totalDebitMinor - totalCreditMinor), decimals);
      throw {
        statusCode: 400,
        code: 'UNBALANCED_JOURNAL',
        message: `Journal entry is unbalanced: Debits (${fromMinorUnits(totalDebitMinor, decimals).toFixed(decimals)}) != Credits (${fromMinorUnits(totalCreditMinor, decimals).toFixed(decimals)}). Variance: ${diff.toFixed(decimals)} ${input.currency.toUpperCase()}.`,
      };
    }

    const nextSeq = (this.sequenceByTenant.get(input.tenantId) || 0) + 1;
    this.sequenceByTenant.set(input.tenantId, nextSeq);
    const entryNumber = `JE-${period.code}-${String(nextSeq).padStart(4, '0')}`;
    const createdAt = new Date().toISOString();
    const totalDebit = fromMinorUnits(totalDebitMinor, decimals);
    const totalCredit = fromMinorUnits(totalCreditMinor, decimals);
    const auditHash = CryptoUtils.sha256(
      `${input.tenantId}|${entryNumber}|${input.entityId}|${totalDebitMinor}|${totalCreditMinor}|${createdAt}`
    );

    const entry: JournalEntry = {
      id: `je-${CryptoUtils.randomUUID()}`,
      entryNumber,
      tenantId: input.tenantId,
      entityId: input.entityId,
      jurisdiction: input.jurisdiction,
      periodId: input.periodId,
      entryDate: input.entryDate,
      currency: input.currency.toUpperCase(),
      currencyDecimals: decimals,
      reference: input.reference.trim(),
      description: input.description.trim(),
      sourceType: input.sourceType || 'MANUAL',
      sourceDocumentId: input.sourceDocumentId,
      status: 'DRAFT',
      lines: validatedLines,
      totalDebit,
      totalCredit,
      isBalanced: true,
      createdBy: input.actor.id,
      createdByName: input.actor.name,
      createdAt,
      auditHash,
    };

    this.journals.set(entry.id, entry);
    this.appendAudit(
      input.tenantId,
      'JOURNAL_CREATED',
      input.actor,
      `Created balanced draft ${entry.entryNumber} (${entry.totalDebit.toFixed(decimals)} ${entry.currency})`,
      entry.id
    );
    return entry;
  }

  public draftJournalFromInvoice(input: InvoiceDraftInput): JournalEntry {
    const decimals = getCurrencyDecimals(input.currency);
    const netMinor = toMinorUnits(input.netAmount, decimals);
    const vatMinor = toMinorUnits(input.vatAmount || 0, decimals);
    const whtMinor = toMinorUnits(input.whtAmount || 0, decimals);

    if (netMinor <= 0) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invoice net amount must be positive.' };
    }
    if (vatMinor < 0 || whtMinor < 0) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invoice VAT and WHT amounts cannot be negative.' };
    }
    if (whtMinor > netMinor + vatMinor) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'WHT amount cannot exceed gross invoice amount.' };
    }

    const grossMinor = netMinor + vatMinor;
    const apMinor = grossMinor - whtMinor;
    const expenseAccountCode = input.expenseAccountCode || '6100';

    const lines: CreateJournalInput['lines'] = [
      {
        accountCode: expenseAccountCode,
        description: `${input.supplierName} — Net Expense (${input.invoiceNumber})`,
        debit: fromMinorUnits(netMinor, decimals),
        credit: 0,
      },
    ];

    if (vatMinor > 0) {
      lines.push({
        accountCode: '1200',
        description: `Input VAT Recoverable (${input.invoiceNumber})`,
        debit: fromMinorUnits(vatMinor, decimals),
        credit: 0,
      });
    }

    if (whtMinor > 0) {
      lines.push({
        accountCode: '2150',
        description: `Withholding Tax Payable (${input.jurisdiction} — ${input.invoiceNumber})`,
        debit: 0,
        credit: fromMinorUnits(whtMinor, decimals),
      });
    }

    if (apMinor > 0) {
      lines.push({
        accountCode: '2000',
        description: `Accounts Payable — ${input.supplierName}`,
        debit: 0,
        credit: fromMinorUnits(apMinor, decimals),
      });
    }

    return this.createJournalEntry({
      tenantId: input.tenantId,
      entityId: input.entityId,
      jurisdiction: input.jurisdiction,
      periodId: input.periodId,
      entryDate: input.invoiceDate,
      currency: input.currency,
      reference: input.invoiceNumber,
      description: `Auto-drafted from invoice ${input.invoiceNumber} (${input.supplierName})`,
      sourceType: 'INVOICE_OCR',
      sourceDocumentId: input.sourceDocumentId,
      lines,
      actor: input.actor,
    });
  }

  public submitJournal(tenantId: string, journalId: string, actor: { id: string; name?: string }): JournalEntry {
    const entry = this.getJournal(tenantId, journalId);
    if (!entry) throw { statusCode: 404, code: 'NOT_FOUND', message: `Journal '${journalId}' not found.` };
    if (entry.status !== 'DRAFT' && entry.status !== 'REJECTED') {
      throw { statusCode: 400, code: 'INVALID_STATE', message: `Cannot submit journal in '${entry.status}' status.` };
    }
    const updated: JournalEntry = { ...entry, status: 'PENDING_APPROVAL', submittedAt: new Date().toISOString() };
    this.journals.set(journalId, updated);
    this.appendAudit(tenantId, 'JOURNAL_SUBMITTED', actor, `Submitted ${entry.entryNumber} for approval`, journalId);
    return updated;
  }

  public approveJournal(tenantId: string, journalId: string, actor: { id: string; name?: string }): JournalEntry {
    const entry = this.getJournal(tenantId, journalId);
    if (!entry) throw { statusCode: 404, code: 'NOT_FOUND', message: `Journal '${journalId}' not found.` };
    if (entry.status !== 'PENDING_APPROVAL') {
      throw { statusCode: 400, code: 'INVALID_STATE', message: `Only PENDING_APPROVAL journals can be approved (current: ${entry.status}).` };
    }
    // Separation of Duties: creator cannot self-approve
    if (entry.createdBy === actor.id) {
      throw {
        statusCode: 403,
        code: 'SOD_VIOLATION',
        message: 'Separation of Duties violation: journal creator cannot approve their own entry.',
      };
    }
    const updated: JournalEntry = {
      ...entry,
      status: 'APPROVED',
      approvedBy: actor.id,
      approvedByName: actor.name,
      approvedAt: new Date().toISOString(),
    };
    this.journals.set(journalId, updated);
    this.appendAudit(tenantId, 'JOURNAL_APPROVED', actor, `Approved ${entry.entryNumber}`, journalId);
    return updated;
  }

  public rejectJournal(
    tenantId: string,
    journalId: string,
    actor: { id: string; name?: string },
    reason: string
  ): JournalEntry {
    const entry = this.getJournal(tenantId, journalId);
    if (!entry) throw { statusCode: 404, code: 'NOT_FOUND', message: `Journal '${journalId}' not found.` };
    if (entry.status !== 'PENDING_APPROVAL') {
      throw { statusCode: 400, code: 'INVALID_STATE', message: `Only PENDING_APPROVAL journals can be rejected.` };
    }
    const updated: JournalEntry = {
      ...entry,
      status: 'REJECTED',
      rejectedBy: actor.id,
      rejectionReason: reason || 'Returned for revision',
    };
    this.journals.set(journalId, updated);
    this.appendAudit(tenantId, 'JOURNAL_REJECTED', actor, `Rejected ${entry.entryNumber}: ${updated.rejectionReason}`, journalId);
    return updated;
  }

  public postJournal(tenantId: string, journalId: string, actor: { id: string; name?: string }): JournalEntry {
    const entry = this.getJournal(tenantId, journalId);
    if (!entry) throw { statusCode: 404, code: 'NOT_FOUND', message: `Journal '${journalId}' not found.` };
    if (entry.status !== 'APPROVED') {
      throw { statusCode: 400, code: 'INVALID_STATE', message: `Journal must be APPROVED before posting (current: ${entry.status}).` };
    }
    const period = this.periods.get(entry.periodId);
    if (!period || period.tenantId !== tenantId || period.status !== 'OPEN') {
      throw { statusCode: 400, code: 'PERIOD_CLOSED', message: `Cannot post journal to closed or missing accounting period.` };
    }
    if (entry.createdBy === actor.id) {
      throw {
        statusCode: 403,
        code: 'SOD_VIOLATION',
        message: 'Separation of Duties violation: journal creator cannot post their own entry.',
      };
    }
    const updated: JournalEntry = {
      ...entry,
      status: 'POSTED',
      postedBy: actor.id,
      postedAt: new Date().toISOString(),
    };
    this.journals.set(journalId, updated);
    this.appendAudit(tenantId, 'JOURNAL_POSTED', actor, `Posted ${entry.entryNumber} to General Ledger`, journalId);
    return updated;
  }

  public getTrialBalance(tenantId: string, options?: { entityId?: string; periodId?: string; currency?: string }): TrialBalanceReport {
    this.ensureTenantChartOfAccounts(tenantId);
    const currency = (options?.currency || 'AED').toUpperCase();
    const decimals = getCurrencyDecimals(currency);

    const postedJournals = this.listJournals(tenantId, {
      entityId: options?.entityId,
      periodId: options?.periodId,
      status: 'POSTED',
    }).filter((j) => j.currency === currency);

    const aggregates = new Map<string, { debitsMinor: number; creditsMinor: number }>();

    for (const journal of postedJournals) {
      for (const line of journal.lines) {
        const current = aggregates.get(line.accountCode) || { debitsMinor: 0, creditsMinor: 0 };
        current.debitsMinor += toMinorUnits(line.debit, decimals);
        current.creditsMinor += toMinorUnits(line.credit, decimals);
        aggregates.set(line.accountCode, current);
      }
    }

    const rows: TrialBalanceRow[] = [];
    let totalDebitsMinor = 0;
    let totalCreditsMinor = 0;
    let totalClosingDebitsMinor = 0;
    let totalClosingCreditsMinor = 0;

    for (const account of this.listAccounts(tenantId)) {
      const agg = aggregates.get(account.code);
      if (!agg || (agg.debitsMinor === 0 && agg.creditsMinor === 0)) continue;

      totalDebitsMinor += agg.debitsMinor;
      totalCreditsMinor += agg.creditsMinor;

      const net = agg.debitsMinor - agg.creditsMinor;
      const closingDebitMinor = net > 0 ? net : 0;
      const closingCreditMinor = net < 0 ? Math.abs(net) : 0;
      totalClosingDebitsMinor += closingDebitMinor;
      totalClosingCreditsMinor += closingCreditMinor;

      rows.push({
        accountCode: account.code,
        accountNameEn: account.nameEn,
        accountNameAr: account.nameAr,
        accountType: account.type,
        normalBalance: account.normalBalance,
        totalDebits: fromMinorUnits(agg.debitsMinor, decimals),
        totalCredits: fromMinorUnits(agg.creditsMinor, decimals),
        closingDebit: fromMinorUnits(closingDebitMinor, decimals),
        closingCredit: fromMinorUnits(closingCreditMinor, decimals),
      });
    }

    return {
      tenantId,
      entityId: options?.entityId,
      periodId: options?.periodId,
      currency,
      currencyDecimals: decimals,
      generatedAt: new Date().toISOString(),
      postedJournalCount: postedJournals.length,
      rows,
      totalDebits: fromMinorUnits(totalDebitsMinor, decimals),
      totalCredits: fromMinorUnits(totalCreditsMinor, decimals),
      totalClosingDebits: fromMinorUnits(totalClosingDebitsMinor, decimals),
      totalClosingCredits: fromMinorUnits(totalClosingCreditsMinor, decimals),
      isBalanced: totalDebitsMinor === totalCreditsMinor && totalClosingDebitsMinor === totalClosingCreditsMinor,
    };
  }

  public getAuditEvents(tenantId: string): AccountingAuditEvent[] {
    return this.auditEvents
      .filter((e) => e.tenantId === tenantId)
      .slice()
      .reverse();
  }
}
