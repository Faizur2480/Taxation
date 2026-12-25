/**
 * Mobile Offline Storage & Queue Sync Abstraction (Segment 15)
 * Enables resilient transactions, local drafts and offline tax rule lookups.
 */

export interface OfflineAction {
  id: string;
  actionType: 'APPROVE_TRANSACTION' | 'SUBMIT_PRECHECK' | 'ATTACH_EVIDENCE';
  payload: Record<string, any>;
  timestamp: string;
  synced: boolean;
}

export class OfflineStorageService {
  private static instance: OfflineStorageService;
  private queue: OfflineAction[] = [];

  public static getInstance(): OfflineStorageService {
    if (!OfflineStorageService.instance) {
      OfflineStorageService.instance = new OfflineStorageService();
    }
    return OfflineStorageService.instance;
  }

  private static readonly MAX_QUEUE_SIZE = 200;
  private seq = 0;

  public enqueueAction(action: Omit<OfflineAction, 'id' | 'timestamp' | 'synced'>): OfflineAction {
    if (this.queue.filter((a) => !a.synced).length >= OfflineStorageService.MAX_QUEUE_SIZE) {
      throw new Error('Offline action queue limit reached. Sync pending actions before adding more.');
    }
    this.seq += 1;
    const uniquePart =
      typeof globalThis !== 'undefined' &&
      typeof (globalThis as any).crypto?.randomUUID === 'function'
        ? (globalThis as any).crypto.randomUUID().slice(0, 8)
        : String(this.seq).padStart(4, '0');
    const item: OfflineAction = {
      ...action,
      id: `off-act-${Date.now()}-${uniquePart}`,
      timestamp: new Date().toISOString(),
      synced: false,
    };
    this.queue.push(item);
    return item;
  }

  public getPendingQueue(): OfflineAction[] {
    return this.queue.filter((a) => !a.synced);
  }

  public markSynced(id: string): void {
    const target = this.queue.find((a) => a.id === id);
    if (target) {
      target.synced = true;
    }
  }

  public clearSynced(): void {
    this.queue = this.queue.filter((a) => !a.synced);
  }
}
