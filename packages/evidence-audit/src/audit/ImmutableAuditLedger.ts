import {
  ImmutableAuditEntry,
  AuditActionType,
  AuditUserActor,
  AuditRecordTarget,
} from '../types';
import { CryptoUtils } from '../../../types/src';

export class ImmutableAuditLedger {
  private static instance: ImmutableAuditLedger;
  private ledger: ImmutableAuditEntry[] = [];
  private lastEntryHash: string = 'GENESIS_GCC_TAX_LEDGER_00000000000000000000000000000000';

  public static getInstance(): ImmutableAuditLedger {
    if (!ImmutableAuditLedger.instance) {
      ImmutableAuditLedger.instance = new ImmutableAuditLedger();
    }
    return ImmutableAuditLedger.instance;
  }

  /**
   * Appends an immutable audit entry into the cryptographically chained ledger.
   */
  public record(params: {
    tenantId: string;
    user: AuditUserActor;
    action: AuditActionType;
    record: AuditRecordTarget;
    previousValue?: Record<string, any> | null;
    newValue?: Record<string, any> | null;
    reason: string;
    approvalInstanceId?: string;
    workflowStepId?: string;
    ipAddress?: string;
    userAgent?: string;
  }): ImmutableAuditEntry {
    if (!params.reason || params.reason.trim().length === 0) {
      throw new Error('Audit record requires a mandatory justification reason.');
    }

    const now = new Date().toISOString();
    const entryIndex = this.ledger.length + 1;
    const auditId = `aud-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const previousEntryHash = this.lastEntryHash;

    const previousVal = params.previousValue || null;
    const newVal = params.newValue || null;

    // Calculate delta differences
    const deltaDiff: Record<string, { before: any; after: any }> = {};
    if (previousVal && newVal) {
      const allKeys = new Set([...Object.keys(previousVal), ...Object.keys(newVal)]);
      allKeys.forEach((k) => {
        if (JSON.stringify(previousVal[k]) !== JSON.stringify(newVal[k])) {
          deltaDiff[k] = { before: previousVal[k], after: newVal[k] };
        }
      });
    }

    // Compute tamper-evident entry SHA-256 hash
    const payloadToHash = JSON.stringify({
      auditId,
      entryIndex,
      tenantId: params.tenantId,
      user: params.user,
      timestamp: now,
      action: params.action,
      record: params.record,
      previousValue: previousVal,
      newValue: newVal,
      reason: params.reason,
      previousEntryHash,
    });

    const entryHash = CryptoUtils.sha256(payloadToHash);

    const entry: ImmutableAuditEntry = {
      auditId,
      entryIndex,
      tenantId: params.tenantId,
      user: params.user,
      timestamp: now,
      action: params.action,
      record: params.record,
      previousValue: previousVal,
      newValue: newVal,
      deltaDiff: Object.keys(deltaDiff).length > 0 ? deltaDiff : undefined,
      reason: params.reason,
      approvalInstanceId: params.approvalInstanceId,
      workflowStepId: params.workflowStepId,
      ipAddress: params.ipAddress || '127.0.0.1',
      userAgent: params.userAgent || 'GCC-Tax-Web-Client',
      previousEntryHash,
      entryHash,
    };

    // Immutable freeze
    Object.freeze(entry);
    this.ledger.push(entry);
    this.lastEntryHash = entryHash;

    return entry;
  }

  /**
   * Immutability Enforcement: Prevents updating or deleting existing audit logs.
   */
  public updateAuditEntry(): never {
    throw new Error('IMMUTABLE_AUDIT_VIOLATION: Audit ledger is strictly append-only. Modification of audit logs is forbidden by statutory compliance.');
  }

  public deleteAuditEntry(): never {
    throw new Error('IMMUTABLE_AUDIT_VIOLATION: Audit ledger is strictly append-only. Deletion of audit logs is forbidden by statutory compliance.');
  }

  /**
   * Cryptographic Chain Verification:
   * Recomputes every single entry hash and previousEntryHash link to detect any tampering or unauthorized record injection.
   */
  public verifyLedgerIntegrity(): { isValid: boolean; totalEntriesVerified: number; errorDetails?: string } {
    let expectedPreviousHash = 'GENESIS_GCC_TAX_LEDGER_00000000000000000000000000000000';

    for (let i = 0; i < this.ledger.length; i++) {
      const entry = this.ledger[i];

      // Check chaining
      if (entry.previousEntryHash !== expectedPreviousHash) {
        return {
          isValid: false,
          totalEntriesVerified: i,
          errorDetails: `Chain broken at entry index ${entry.entryIndex}. Previous hash mismatch.`,
        };
      }

      // Recompute entry hash
      const payloadToHash = JSON.stringify({
        auditId: entry.auditId,
        entryIndex: entry.entryIndex,
        tenantId: entry.tenantId,
        user: entry.user,
        timestamp: entry.timestamp,
        action: entry.action,
        record: entry.record,
        previousValue: entry.previousValue,
        newValue: entry.newValue,
        reason: entry.reason,
        previousEntryHash: entry.previousEntryHash,
      });

      const recalculatedHash = CryptoUtils.sha256(payloadToHash);
      if (recalculatedHash !== entry.entryHash) {
        return {
          isValid: false,
          totalEntriesVerified: i,
          errorDetails: `Tampering detected at entry index ${entry.entryIndex}. Entry hash mismatch.`,
        };
      }

      expectedPreviousHash = entry.entryHash;
    }

    return {
      isValid: true,
      totalEntriesVerified: this.ledger.length,
    };
  }

  /**
   * Tenant-scoped ledger verification: verifies hash integrity for entries belonging strictly to tenantId.
   */
  public verifyTenantIntegrity(tenantId: string): { isValid: boolean; totalEntriesVerified: number; tenantId: string; errorDetails?: string } {
    const tenantEntries = this.ledger.filter((e) => e.tenantId === tenantId);
    for (let i = 0; i < tenantEntries.length; i++) {
      const entry = tenantEntries[i];
      const payloadToHash = JSON.stringify({
        auditId: entry.auditId,
        entryIndex: entry.entryIndex,
        tenantId: entry.tenantId,
        user: entry.user,
        timestamp: entry.timestamp,
        action: entry.action,
        record: entry.record,
        previousValue: entry.previousValue,
        newValue: entry.newValue,
        reason: entry.reason,
        previousEntryHash: entry.previousEntryHash,
      });
      const recalculatedHash = CryptoUtils.sha256(payloadToHash);
      if (recalculatedHash !== entry.entryHash) {
        return {
          isValid: false,
          totalEntriesVerified: i,
          tenantId,
          errorDetails: `Tampering detected at entry index ${entry.entryIndex}. Entry hash mismatch.`,
        };
      }
    }
    return {
      isValid: true,
      totalEntriesVerified: tenantEntries.length,
      tenantId,
    };
  }

  public query(filters?: {
    tenantId?: string;
    recordId?: string;
    recordType?: string;
    userId?: string;
    action?: AuditActionType;
    startDate?: string;
    endDate?: string;
  }): ImmutableAuditEntry[] {
    let result = [...this.ledger];

    if (filters?.tenantId) {
      result = result.filter((e) => e.tenantId === filters.tenantId);
    }
    if (filters?.recordId) {
      result = result.filter((e) => e.record.recordId === filters.recordId);
    }
    if (filters?.recordType) {
      result = result.filter((e) => e.record.recordType === filters.recordType);
    }
    if (filters?.userId) {
      result = result.filter((e) => e.user.id === filters.userId);
    }
    if (filters?.action) {
      result = result.filter((e) => e.action === filters.action);
    }
    if (filters?.startDate) {
      result = result.filter((e) => e.timestamp >= filters.startDate!);
    }
    if (filters?.endDate) {
      result = result.filter((e) => e.timestamp <= filters.endDate!);
    }

    return result;
  }

  public count(): number {
    return this.ledger.length;
  }
}
