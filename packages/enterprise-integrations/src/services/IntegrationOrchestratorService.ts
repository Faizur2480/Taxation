import {
  ExternalErpPayload,
  CanonicalTransactionRecord,
  IntegrationSyncResult,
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
      canonicalId: `tx-canon-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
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
   * Import ERP batch -> Validate -> Map to Canonical -> Execute Deterministic Tax Pre-Check -> Real SHA-256 Digest.
   */
  public ingestErpBatch(
    payloads: ExternalErpPayload[],
    tenantId: string,
    jurisdiction: GCCJurisdiction,
    options?: { entityId?: string }
  ): IntegrationSyncResult {
    const startTime = Date.now();
    const transactionsCreated: CanonicalTransactionRecord[] = [];
    let prechecksCount = 0;
    let prechecksFailed = 0;

    for (const raw of payloads) {
      // 1. Validation Gate
      if (!raw.sourceTransactionId || raw.grossAmount <= 0 || !raw.documentCurrency) {
        continue;
      }

      // 2. Canonical Data Mapping
      const canonical = this.mapToCanonical(raw, tenantId, jurisdiction, options?.entityId);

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

        canonical.preCheckExecutionId = `prechk-auto-${Date.now()}-${prechecksCount + 1}`;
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
      syncId: `sync-${jurisdiction.toLowerCase()}-${Date.now()}`,
      system: payloads[0]?.externalSystem || 'SAP_S4HANA',
      recordsReceived: payloads.length,
      recordsValidated: transactionsCreated.length,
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
