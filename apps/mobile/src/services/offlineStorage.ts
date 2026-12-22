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

  public enqueueAction(action: Omit<OfflineAction, 'id' | 'timestamp' | 'synced'>): OfflineAction {
    const item: OfflineAction = {
      ...action,
      id: `off-act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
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
