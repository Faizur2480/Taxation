import crypto from 'node:crypto';
import {
  ExternalErpPayload,
  CanonicalTransactionRecord,
  IntegrationSyncResult,
  IntegrationValidationError,
} from '../types';
import { GCCJurisdiction } from '../../../types/src';
import { CryptoUtils } from '../../../types/src/crypto-polyfill';
import { DeterministicRulesEngine } from '../../../rules-engine/src/index';

export class IntegrationOrchestratorService {
  private static instance: IntegrationOrchestratorService;
  private readonly rulesEngine: DeterministicRulesEngine;
  private syncLogs: IntegrationSyncResult[] = [];

  constructor(rulesEngine?: DeterministicRulesEngine) {
    this.rulesEngine = rulesEngine || DeterministicRulesEngine.getInstance();
  }

  public static getInstance(): IntegrationOrchestratorService {
    if (!IntegrationOrchestratorService.instance) {
      IntegrationOrchestratorService.instance = new IntegrationOrchestratorService();
    }
    return IntegrationOrchestratorService.instance;
  }

  /**
   * Translates external ERP proprietary payload into canonical business transaction.
   */
  public mapToCanonical(
    payload: ExternalErpPayload,
    tenantId: string,
    jurisdiction: GCCJurisdiction,
    entityId?: string
  ): CanonicalTransactionRecord {
    let transactionType: CanonicalTransactionRecord['transactionType'] = 'TECHNICAL_SERVICES';
    const desc = payload.lineItemDescription.toLowerCase();
    if (desc.includes('management') || desc.includes('advisory')) {
      transactionType = 'MANAGEMENT_FEES';
    } else if (desc.includes('royalty') || desc.includes('license') || desc.includes('software')) {
      transactionType = 'ROYALTIES';
    } else if (desc.includes('goods') || desc.includes('equipment') || desc.includes('procurement')) {
      transactionType = 'PROCUREMENT';
    }

    return {
      canonicalId: `tx-canon-${crypto.randomUUID()}`,
      tenantId,
      entityId: entityId || `ent-${jurisdiction.toLowerCase()}-01`,
      jurisdiction,
      vendorName: payload.vendorName,
      vendorCountry: payload.vendorCountryCode,
      customerName: `GCC Entity (${jurisdiction})`,
      grossAmount: payload.grossAmount,
      currency: payload.documentCurrency,
      transactionType,
      isRelatedParty: payload.isIntercompanyPosting,
      glAccount: payload.glAccountCode,
      sourceSystem: payload.externalSystem,
      sourceReference: payload.sourceTransactionId,
      importedAt: new Date().toISOString(),
      syncStatus: 'SYNCED',
    };
  }

  /**
   * End-to-end integration flow:
   * Import ERP batch -> Validate (reporting rejections) -> Map to Canonical -> Execute Deterministic Tax Pre-Check -> Real SHA-256 Digest.
   */
  public ingestErpBatch(
    payloads: ExternalErpPayload[],
    tenantId: string,
    jurisdiction: GCCJurisdiction,
    options?: { entityId?: string }
  ): IntegrationSyncResult {
    const startTime = Date.now();
    const transactionsCreated: CanonicalTransactionRecord[] = [];
    const validationErrors: IntegrationValidationError[] = [];
    let prechecksCount = 0;
    let prechecksFailed = 0;

    for (let i = 0; i < payloads.length; i++) {
      const raw = payloads[i];
      // 1. Validation Gate with explicit error reporting
      const reasons: string[] = [];
      if (!raw || typeof raw !== 'object') {
        validationErrors.push({ index: i, reason: 'Payload item must be a non-null object.' });
        continue;
      }
      if (!raw.sourceTransactionId || String(raw.sourceTransactionId).trim().length === 0) {
        reasons.push('sourceTransactionId is required');
      }
      if (typeof raw.grossAmount !== 'number' || !Number.isFinite(raw.grossAmount) || raw.grossAmount <= 0) {
        reasons.push('grossAmount must be a positive finite number');
      }
      if (!raw.documentCurrency || !/^[A-Z]{3}$/i.test(String(raw.documentCurrency).trim())) {
        reasons.push('documentCurrency must be a 3-letter ISO currency code');
      }
      if (!raw.vendorCountryCode || !/^[A-Z]{2}$/i.test(String(raw.vendorCountryCode).trim())) {
        reasons.push('vendorCountryCode must be a 2-letter ISO country code');
      }
      if (!raw.lineItemDescription || String(raw.lineItemDescription).trim().length === 0) {
        reasons.push('lineItemDescription is required');
      }
      if (reasons.length > 0) {
        validationErrors.push({
          index: i,
          sourceTransactionId: raw.sourceTransactionId ? String(raw.sourceTransactionId) : undefined,
          reason: reasons.join('; '),
        });
        continue;
      }

      // 2. Canonical Data Mapping
      const canonical = this.mapToCanonical(
        {
          ...raw,
          documentCurrency: String(raw.documentCurrency).trim().toUpperCase(),
          vendorCountryCode: String(raw.vendorCountryCode).trim().toUpperCase(),
        },
        tenantId,
        jurisdiction,
        options?.entityId
      );

      // 3. Automated Deterministic Tax Pre-Check (errors explicitly captured, never silently swallowed)
      try {
        this.rulesEngine.evaluateRules({
          tenantId,
          jurisdiction,
          taxType: 'WHT',
          amount: canonical.grossAmount,
          counterpartyCountry: canonical.vendorCountry,
          isCrossBorder: canonical.vendorCountry !== jurisdiction,
          isRelatedParty: canonical.isRelatedParty,
          hasTaxResidencyCertificate: false,
          transactionDate: canonical.importedAt.substring(0, 10),
        });

        canonical.preCheckExecutionId = `prechk-auto-${crypto.randomUUID()}`;
        canonical.preCheckStatus = 'COMPLETED';
        prechecksCount++;
      } catch (err: any) {
        prechecksFailed++;
        canonical.preCheckStatus = 'ERROR';
        canonical.preCheckError = err instanceof Error ? err.message : String(err?.message || 'Tax pre-check evaluation failed');
      }

      transactionsCreated.push(canonical);
    }

    const digestInput = JSON.stringify({
      tenantId,
      jurisdiction,
      system: payloads[0]?.externalSystem || 'SAP_S4HANA',
      recordsReceived: payloads.length,
      recordsValidated: transactionsCreated.length,
      recordsRejected: validationErrors.length,
      prechecksCount,
      prechecksFailed,
      sourceRefs: transactionsCreated.map((t) => ({
        src: t.sourceReference,
        amount: t.grossAmount,
        currency: t.currency,
        status: t.preCheckStatus,
      })),
    });
    const auditTrailHash = CryptoUtils.sha256(digestInput);

    const syncResult: IntegrationSyncResult = {
      syncId: `sync-${jurisdiction.toLowerCase()}-${crypto.randomUUID()}`,
      system: payloads[0]?.externalSystem || 'SAP_S4HANA',
      recordsReceived: payloads.length,
      recordsValidated: transactionsCreated.length,
      recordsRejected: validationErrors.length,
      validationErrors,
      transactionsCreated,
      taxPreChecksTriggered: prechecksCount,
      taxPreChecksFailed: prechecksFailed,
      auditTrailHash,
      executionDurationMs: Date.now() - startTime,
    };

    this.syncLogs.unshift(syncResult);
    if (this.syncLogs.length > 200) this.syncLogs.pop();
    return syncResult;
  }

  public getSyncHistory(): IntegrationSyncResult[] {
    return this.syncLogs;
  }
}
