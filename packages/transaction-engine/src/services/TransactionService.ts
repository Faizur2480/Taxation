import {
  Transaction,
  CreateTransactionDTO,
  UpdateTransactionDTO,
  ListTransactionsQuery,
  TransactionLine,
  ExchangeRateInfo,
  RiskLevel,
  ApprovalStatus,
  VatCategory,
} from '../types';
import { GCCJurisdiction, CryptoUtils } from '../../../types/src';
import { DatabaseEngine, DbTransaction, DbTransactionLine } from '../../../database/src/engine/DatabaseEngine';
import { DeterministicTaxEngine } from '../../../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { CurrencyService, DecimalMath } from './CurrencyService';

export class TransactionService {
  private readonly db: DatabaseEngine;
  private readonly taxEngine: DeterministicTaxEngine;
  private readonly currencyService: CurrencyService;

  constructor(db?: DatabaseEngine, taxEngine?: DeterministicTaxEngine, currencyService?: CurrencyService) {
    this.db = db || DatabaseEngine.getInstance();
    this.taxEngine = taxEngine || new DeterministicTaxEngine();
    this.currencyService = currencyService || CurrencyService.getInstance();
  }

  /**
   * Currency Exchange Rate Converter with ISO-4217 validation and exact decimal rounding.
   */
  public convertCurrency(
    fromCurrency: string,
    toCurrency: string,
    amount: number,
    customRate?: number,
    customSource?: string
  ): ExchangeRateInfo {
    const conversion = this.currencyService.convert(amount, fromCurrency, toCurrency, customRate, customSource);

    return {
      transactionCurrency: conversion.transactionCurrency,
      transactionAmount: conversion.transactionAmount,
      functionalCurrency: conversion.targetCurrency,
      functionalAmount: conversion.targetAmount,
      baseCurrency: toCurrency,
      exchangeRate: conversion.exchangeRate,
      baseAmount: conversion.targetAmount,
      exchangeRateSource: conversion.exchangeRateSource,
      rateTimestamp: conversion.rateTimestamp,
    };
  }

  /**
   * Computes SHA-256 cryptographic evidence hash.
   */
  public computeEvidenceHash(data: string): string {
    return CryptoUtils.sha256(data);
  }

  /**
   * Creates and persists a transaction preserving transaction currency and computing functional & reporting amounts.
   */
  public createTransaction(dto: CreateTransactionDTO): Transaction {
    if (!Number.isFinite(dto.transactionAmount) || dto.transactionAmount <= 0) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'transactionAmount must be a finite positive number' };
    }

    // 1. Verify entity belongs to tenant
    const entity = this.db.legalEntities.get(dto.legalEntityId);
    if (!entity || entity.tenantId !== dto.tenantId) {
      throw new Error(`Legal entity '${dto.legalEntityId}' not found or does not belong to tenant '${dto.tenantId}'`);
    }

    const txCurrency = (dto.transactionCurrency || 'USD').toUpperCase().trim();
    const functionalCurrency = (dto.functionalCurrency || entity.functionalCurrency || 'AED').toUpperCase().trim();
    const baseReportingCurrency = (dto.baseCurrency || 'USD').toUpperCase().trim();

    // Functional currency conversion (entity local currency)
    const funcConv = this.currencyService.convert(dto.transactionAmount, txCurrency, functionalCurrency, dto.customExchangeRate, dto.exchangeRateSource);

    // Reporting currency conversion (e.g. USD)
    const reportConv = this.currencyService.convert(dto.transactionAmount, txCurrency, baseReportingCurrency);

    const txId = `tx-${CryptoUtils.randomUUID()}`;
    const now = new Date().toISOString();

    // 2. Prepare line items
    const lines: DbTransactionLine[] = (dto.lines && dto.lines.length > 0)
      ? dto.lines.map((l, idx) => {
          const lineAmt = DecimalMath.roundCurrency(l.quantity * l.unitPrice, txCurrency);
          const vRate = l.vatRate || 0;
          const wRate = l.whtRate || 0;
          return {
            id: `${txId}-line-${idx + 1}`,
            transactionId: txId,
            lineNumber: idx + 1,
            itemCode: l.itemCode || `ITEM-${idx + 1}`,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            lineAmount: lineAmt,
            currency: txCurrency,
            isicCode: l.isicCode || '6201',
            vatCategory: l.vatCategory || 'STANDARD',
            vatRate: vRate,
            vatAmount: DecimalMath.roundCurrency((lineAmt * vRate) / 100, txCurrency),
            whtApplicable: l.whtApplicable || false,
            whtRate: wRate,
            whtAmount: DecimalMath.roundCurrency((lineAmt * wRate) / 100, txCurrency),
            isIntercompanyLine: !!l.isIntercompanyLine || !!dto.isRelatedParty,
          };
        })
      : [
          {
            id: `${txId}-line-1`,
            transactionId: txId,
            lineNumber: 1,
            itemCode: 'LINE-01',
            description: dto.description,
            quantity: 1,
            unitPrice: dto.transactionAmount,
            lineAmount: dto.transactionAmount,
            currency: txCurrency,
            vatCategory: 'STANDARD',
            vatRate: 0,
            vatAmount: 0,
            whtApplicable: false,
            whtRate: 0,
            whtAmount: 0,
            isIntercompanyLine: !!dto.isRelatedParty,
          },
        ];

    // 3. Delegate Tax Evaluation to the Independent Deterministic Tax Engine
    const taxPrecheck = this.taxEngine.evaluate({
      transactionId: txId,
      tenantId: dto.tenantId,
      legalEntityId: dto.legalEntityId,
      sourceJurisdiction: dto.country as GCCJurisdiction,
      counterpartyJurisdiction: 'OTHER',
      counterpartyName: dto.vendor || dto.customer || 'Counterparty',
      isRelatedParty: !!dto.isRelatedParty,
      transactionDate: dto.date,
      totalGrossAmount: dto.transactionAmount,
      currency: txCurrency,
      lineItems: lines.map((l) => ({
        id: l.id,
        lineNumber: l.lineNumber,
        description: l.description,
        category: 'TECHNICAL_SERVICES',
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        grossAmount: l.lineAmount,
        currency: l.currency,
      })),
    });

    const totalVatAmount = DecimalMath.roundCurrency(
      taxPrecheck.liabilities
        .filter((l) => l.taxType === 'VAT')
        .reduce((sum, l) => sum + l.taxAmountCalculated, 0),
      txCurrency
    );
    const totalWhtAmount = DecimalMath.roundCurrency(
      taxPrecheck.liabilities
        .filter((l) => l.taxType === 'WHT')
        .reduce((sum, l) => sum + l.taxAmountCalculated, 0),
      txCurrency
    );
    const riskLevel: RiskLevel = taxPrecheck.riskScore;

    // 4. Compute SHA-256 evidence hash
    const hashPayload = `${txId}:${dto.tenantId}:${dto.legalEntityId}:${dto.transactionAmount}:${txCurrency}:${now}`;
    const evidenceHash = this.computeEvidenceHash(hashPayload);

    // Initial state: PRECHECKED
    const status: ApprovalStatus = 'PRECHECKED';

    const dbTx: DbTransaction = {
      id: txId,
      tenantId: dto.tenantId,
      companyId: dto.companyId,
      legalEntityId: dto.legalEntityId,
      reference: `TX-${dto.country}-${Date.now().toString().slice(-4)}`,
      transactionType: dto.transactionType,
      date: dto.date,
      description: dto.description,
      vendor: dto.vendor,
      customer: dto.customer,
      country: dto.country as GCCJurisdiction,
      isRelatedParty: !!dto.isRelatedParty,
      relationType: dto.relationType || (dto.isRelatedParty ? 'SUBSIDIARY' : 'NONE'),
      contractReference: dto.contractReference,
      invoiceReference: dto.invoiceReference,
      transactionCurrency: txCurrency,
      transactionAmount: dto.transactionAmount,
      functionalCurrency,
      functionalAmount: funcConv.targetAmount,
      baseCurrency: baseReportingCurrency,
      exchangeRate: reportConv.exchangeRate,
      baseAmount: reportConv.targetAmount,
      exchangeRateSource: reportConv.exchangeRateSource,
      rateTimestamp: reportConv.rateTimestamp,
      totalVatAmount,
      totalWhtAmount,
      riskLevel,
      riskScore: riskLevel === 'CRITICAL' ? 75 : riskLevel === 'HIGH' ? 50 : riskLevel === 'MEDIUM' ? 25 : 10,
      riskFlags: taxPrecheck.riskFlags,
      status,
      evidenceHash,
      createdBy: dto.createdBy || 'System',
      createdAt: now,
      updatedAt: now,
    };

    this.db.transactions.set(txId, dbTx);
    this.db.transactionLines.set(txId, lines);

    this.db.logAudit({
      tenantId: dto.tenantId,
      recordType: 'TRANSACTION',
      recordId: txId,
      action: 'CREATE',
      userId: dto.createdBy,
      changes: { transaction: { before: null, after: dbTx } },
    });

    return this.mapDbTxToModel(dbTx, lines);
  }

  /**
   * Retrieves transaction by ID with tenant scope validation.
   */
  public getTransaction(tenantId: string, transactionId: string): Transaction | undefined {
    const raw = this.db.transactions.get(transactionId);
    if (!raw || raw.tenantId !== tenantId) return undefined;
    const lines = this.db.transactionLines.get(transactionId) || [];
    return this.mapDbTxToModel(raw, lines);
  }

  public getTransactionById(transactionId: string): Transaction | undefined {
    const raw = this.db.transactions.get(transactionId);
    if (!raw) return undefined;
    const lines = this.db.transactionLines.get(transactionId) || [];
    return this.mapDbTxToModel(raw, lines);
  }

  /**
   * Lists transactions for a tenant with filters and pagination.
   */
  public listTransactions(query: ListTransactionsQuery): {
    data: Transaction[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  } {
    const raw = Array.from(this.db.transactions.values());
    let filtered = this.db.rlsGuard(raw, query.tenantId);

    if (query.legalEntityId) {
      filtered = filtered.filter((t) => t.legalEntityId === query.legalEntityId);
    }
    if (query.country) {
      const qCountry = query.country.toUpperCase();
      filtered = filtered.filter(
        (t) =>
          t.country.toUpperCase() === qCountry ||
          (qCountry === 'UAE' && t.country === 'AE') ||
          (qCountry === 'QAT' && t.country === 'QA') ||
          (qCountry === 'SAU' && t.country === 'SA') ||
          (qCountry === 'BHR' && t.country === 'BH') ||
          (qCountry === 'OMN' && t.country === 'OM') ||
          (qCountry === 'KWT' && t.country === 'KW')
      );
    }
    if (query.riskLevel && query.riskLevel !== 'ALL') {
      filtered = filtered.filter((t) => t.riskLevel === query.riskLevel);
    }
    if (query.approvalStatus && query.approvalStatus !== 'ALL') {
      filtered = filtered.filter((t) => t.status === query.approvalStatus);
    }
    if (query.search) {
      const s = query.search.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.description.toLowerCase().includes(s) ||
          t.reference.toLowerCase().includes(s) ||
          (t.vendor && t.vendor.toLowerCase().includes(s)) ||
          (t.customer && t.customer.toLowerCase().includes(s))
      );
    }

    const total = filtered.length;
    const page = query.page || 1;
    const limit = query.limit || 10;
    const startIndex = (page - 1) * limit;
    const paginated = filtered.slice(startIndex, startIndex + limit);

    const data = paginated.map((t) => {
      const lines = this.db.transactionLines.get(t.id) || [];
      return this.mapDbTxToModel(t, lines);
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Updates transaction and re-evaluates tax calculations and invalidates prior approvals.
   */
  public updateTransaction(
    transactionId: string,
    dto: UpdateTransactionDTO,
    actorId?: string,
    tenantId?: string
  ): Transaction | undefined {
    const existing = this.db.transactions.get(transactionId);
    if (!existing) return undefined;
    if (tenantId && existing.tenantId !== tenantId) return undefined;

    if (dto.transactionAmount !== undefined && (!Number.isFinite(dto.transactionAmount) || dto.transactionAmount <= 0)) {
      throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'transactionAmount must be a finite positive number' };
    }

    const lines = this.db.transactionLines.get(transactionId) || [];
    const now = new Date().toISOString();

    const isMaterialChange =
      (dto.transactionAmount !== undefined && dto.transactionAmount !== existing.transactionAmount) ||
      (dto.transactionCurrency !== undefined && dto.transactionCurrency !== existing.transactionCurrency);

    let newStatus = dto.approvalStatus || existing.status;
    if (isMaterialChange && (existing.status === 'APPROVED' || existing.status === 'FINALIZED')) {
      newStatus = 'REVISION_REQUIRED';
    }

    const txCurrency = (dto.transactionCurrency || existing.transactionCurrency).toUpperCase().trim();
    const txAmount = dto.transactionAmount !== undefined ? dto.transactionAmount : existing.transactionAmount;
    const txCountry = existing.country as GCCJurisdiction;
    const isRelatedParty = existing.isRelatedParty;

    // Recalculate functional and base amounts
    const funcConv = this.currencyService.convert(txAmount, txCurrency, existing.functionalCurrency || 'AED');
    const reportConv = this.currencyService.convert(txAmount, txCurrency, existing.baseCurrency || 'USD');

    // Re-evaluate tax liabilities, risk score, and evidence hash on material changes
    let totalVatAmount = existing.totalVatAmount;
    let totalWhtAmount = existing.totalWhtAmount;
    let riskLevel = existing.riskLevel;
    let riskScore = existing.riskScore;
    let riskFlags = existing.riskFlags;
    let evidenceHash = existing.evidenceHash;

    if (isMaterialChange) {
      const taxPrecheck = this.taxEngine.evaluate({
        transactionId,
        tenantId: existing.tenantId,
        legalEntityId: existing.legalEntityId,
        sourceJurisdiction: txCountry,
        counterpartyJurisdiction: 'OTHER',
        counterpartyName: dto.vendor || existing.vendor || dto.customer || existing.customer || 'Counterparty',
        isRelatedParty,
        transactionDate: existing.date,
        totalGrossAmount: txAmount,
        currency: txCurrency,
        lineItems:
          lines.length > 1
            ? lines.map((l) => ({
                id: l.id,
                lineNumber: l.lineNumber,
                description: l.description,
                category: 'TECHNICAL_SERVICES',
                quantity: l.quantity,
                unitPrice: l.unitPrice,
                grossAmount: l.lineAmount,
                currency: txCurrency,
              }))
            : [
                {
                  id: lines[0]?.id || `${transactionId}-line-1`,
                  lineNumber: 1,
                  description: dto.description || existing.description,
                  category: 'TECHNICAL_SERVICES',
                  quantity: 1,
                  unitPrice: txAmount,
                  grossAmount: txAmount,
                  currency: txCurrency,
                },
              ],
      });

      totalVatAmount = DecimalMath.roundCurrency(
        taxPrecheck.liabilities
          .filter((l) => l.taxType === 'VAT')
          .reduce((sum, l) => sum + l.taxAmountCalculated, 0),
        txCurrency
      );
      totalWhtAmount = DecimalMath.roundCurrency(
        taxPrecheck.liabilities
          .filter((l) => l.taxType === 'WHT')
          .reduce((sum, l) => sum + l.taxAmountCalculated, 0),
        txCurrency
      );
      riskLevel = taxPrecheck.riskScore;
      riskScore = riskLevel === 'CRITICAL' ? 75 : riskLevel === 'HIGH' ? 50 : riskLevel === 'MEDIUM' ? 25 : 10;
      riskFlags = taxPrecheck.riskFlags;
      evidenceHash = this.computeEvidenceHash(
        `${transactionId}:${existing.tenantId}:${existing.legalEntityId}:${txAmount}:${txCurrency}:${now}`
      );
    }

    // Explicit allowlist update (prevents overwriting id, tenantId, createdBy, evidenceHash)
    const updated: DbTransaction = {
      ...existing,
      description: dto.description !== undefined ? dto.description : existing.description,
      vendor: dto.vendor !== undefined ? dto.vendor : existing.vendor,
      customer: dto.customer !== undefined ? dto.customer : existing.customer,
      contractReference: dto.contractReference !== undefined ? dto.contractReference : existing.contractReference,
      invoiceReference: dto.invoiceReference !== undefined ? dto.invoiceReference : existing.invoiceReference,
      transactionAmount: txAmount,
      transactionCurrency: txCurrency,
      functionalAmount: funcConv.targetAmount,
      baseAmount: reportConv.targetAmount,
      exchangeRate: reportConv.exchangeRate,
      exchangeRateSource: reportConv.exchangeRateSource,
      rateTimestamp: reportConv.rateTimestamp,
      totalVatAmount,
      totalWhtAmount,
      riskLevel,
      riskScore,
      riskFlags,
      evidenceHash,
      status: newStatus,
      updatedAt: now,
    };

    this.db.transactions.set(transactionId, updated);

    this.db.logAudit({
      tenantId: existing.tenantId,
      recordType: 'TRANSACTION',
      recordId: transactionId,
      action: 'UPDATE',
      userId: actorId,
      changes: { transaction: { before: existing, after: updated } },
    });

    return this.mapDbTxToModel(updated, lines);
  }

  /**
   * Approves a transaction enforcing tenant ownership and separation of duties.
   */
  public approveTransaction(
    transactionId: string,
    actorId: string,
    actorRole: string,
    tenantId?: string,
    actorEmail?: string
  ): Transaction | undefined {
    const existing = this.db.transactions.get(transactionId);
    if (!existing) return undefined;
    if (tenantId && existing.tenantId !== tenantId) return undefined;

    // Separation of duties: Creator cannot approve their own transaction (compare by id or email)
    if (existing.createdBy === actorId || (actorEmail && existing.createdBy === actorEmail)) {
      throw {
        statusCode: 403,
        code: 'SOD_VIOLATION',
        message: 'Separation of Duties Violation: Transaction creator cannot approve their own transaction',
      };
    }

    // Role check: Only TAX_DIRECTOR, TAX_MANAGER, CFO, SUPER_ADMIN can approve
    if (!['TAX_DIRECTOR', 'TAX_MANAGER', 'CFO', 'SUPER_ADMIN'].includes(actorRole)) {
      throw {
        statusCode: 403,
        code: 'FORBIDDEN',
        message: `Unauthorized: Role '${actorRole}' is not permitted to approve transactions`,
      };
    }

    existing.status = 'APPROVED';
    existing.updatedAt = new Date().toISOString();

    this.db.logAudit({
      tenantId: existing.tenantId,
      recordType: 'TRANSACTION',
      recordId: transactionId,
      action: 'APPROVE',
      userId: actorId,
      metadata: { approverRole: actorRole },
    });

    const lines = this.db.transactionLines.get(transactionId) || [];
    return this.mapDbTxToModel(existing, lines);
  }

  private mapDbTxToModel(dbTx: DbTransaction, lines: DbTransactionLine[]): Transaction {
    const totalTax = dbTx.totalVatAmount + dbTx.totalWhtAmount;
    const functionalCurrency = dbTx.functionalCurrency || 'AED';
    const functionalAmount = dbTx.functionalAmount || dbTx.transactionAmount;

    return {
      id: dbTx.id,
      tenantId: dbTx.tenantId,
      companyId: dbTx.companyId,
      legalEntityId: dbTx.legalEntityId,
      transactionType: dbTx.transactionType as any,
      date: dbTx.date,
      description: dbTx.description,
      vendor: dbTx.vendor,
      customer: dbTx.customer,
      country: dbTx.country,
      isRelatedParty: dbTx.isRelatedParty,
      relationType: dbTx.relationType as any,
      armLengthBenchmarkStatus: dbTx.isRelatedParty ? 'COMPLIANT' : 'NOT_APPLICABLE',
      contractReference: dbTx.contractReference || '',
      invoiceReference: dbTx.invoiceReference || '',
      transactionCurrency: dbTx.transactionCurrency,
      transactionAmount: dbTx.transactionAmount,
      functionalCurrency,
      functionalAmount,
      baseCurrency: dbTx.baseCurrency,
      baseAmount: dbTx.baseAmount,
      currencyInfo: {
        transactionCurrency: dbTx.transactionCurrency,
        transactionAmount: dbTx.transactionAmount,
        functionalCurrency,
        functionalAmount,
        baseCurrency: dbTx.baseCurrency,
        exchangeRate: dbTx.exchangeRate,
        baseAmount: dbTx.baseAmount,
        exchangeRateSource: dbTx.exchangeRateSource,
        rateTimestamp: dbTx.rateTimestamp,
      },
      lines: lines.map((l) => ({
        id: l.id,
        lineNumber: l.lineNumber,
        itemCode: l.itemCode,
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineAmount: l.lineAmount,
        currency: l.currency,
        isicCode: l.isicCode || '6201',
        vatCategory: l.vatCategory as VatCategory,
        vatRate: l.vatRate,
        vatAmount: l.vatAmount,
        whtApplicable: l.whtApplicable,
        whtRate: l.whtRate,
        whtAmount: l.whtAmount,
        isIntercompanyLine: l.isIntercompanyLine,
      })),
      taxStatus: {
        isTaxable: true,
        citTreatment: 'DEDUCTIBLE',
        taxableBase: dbTx.baseAmount,
        taxImpact: totalTax,
        taxImpactFunctional: totalTax,
        taxImpactSAR: totalTax,
      },
      whtStatus: {
        isWHTApplicable: dbTx.totalWhtAmount > 0,
        statutoryRate: dbTx.totalWhtAmount > 0 ? 5 : 0,
        treatyRate: 0,
        appliedRate: dbTx.totalWhtAmount > 0 ? 5 : 0,
        withheldAmount: dbTx.totalWhtAmount,
        isRemitted: false,
      },
      vatStatus: {
        vatTreatment: 'STANDARD',
        standardVatRate: dbTx.totalVatAmount > 0 ? 5 : 0,
        totalVatAmount: dbTx.totalVatAmount,
        isInputVatDeductible: true,
      },
      riskStatus: {
        level: dbTx.riskLevel,
        score: dbTx.riskScore,
        flags: dbTx.riskFlags,
      },
      approvalStatus: dbTx.status,
      auditTrail: {
        createdAt: dbTx.createdAt,
        createdBy: dbTx.createdBy,
        verifiedHash: dbTx.evidenceHash,
      },
    };
  }
}
