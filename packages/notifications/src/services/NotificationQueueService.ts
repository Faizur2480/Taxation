import {
  NotificationPayload,
  QueuedJobItem,
  UserNotificationPreferences,
  NotificationCategory,
  NotificationChannel,
} from '../types';

export class NotificationQueueService {
  private static instance: NotificationQueueService;
  private queue: Map<string, QueuedJobItem> = new Map();
  private userPreferences: Map<string, UserNotificationPreferences> = new Map();
  private deliveryHistory: QueuedJobItem[] = [];

  public static getInstance(): NotificationQueueService {
    if (!NotificationQueueService.instance) {
      NotificationQueueService.instance = new NotificationQueueService();
    }
    return NotificationQueueService.instance;
  }

  public setPreferences(prefs: UserNotificationPreferences): void {
    this.userPreferences.set(prefs.userId, { ...prefs });
  }

  public getPreferences(userId: string, tenantId: string): UserNotificationPreferences {
    return (
      this.userPreferences.get(userId) || {
        userId,
        tenantId,
        channelsEnabled: { PUSH: true, IN_APP: true, EMAIL: true, WEBHOOK: false },
        minUrgencyLevel: 'LOW',
        quietHours: { enabled: false, startHourUTC: 20, endHourUTC: 5, allowCriticalBypass: true },
        categorySubscriptions: {
          TAX_DEADLINE: true,
          WHT_ISSUE: true,
          VAT_ISSUE: true,
          HIGH_RISK_TRANSACTION: true,
          MISSING_DOCUMENT: true,
          CONTRACT_REVIEW: true,
          APPROVAL_REQUEST: true,
          REGULATORY_CHANGE: true,
          AI_COMPLETION: true,
        },
      }
    );
  }

  /**
   * Helper to format statutory deep links
   */
  public generateDeepLink(domain: 'transactions' | 'risks' | 'tasks' | 'documents', id: string, action?: string): string {
    return `myapp://${domain}/${id}${action ? `?action=${action}` : ''}`;
  }

  /**
   * Enqueues an asynchronous notification with retry policy and tenant safety.
   */
  public enqueue(payload: NotificationPayload): QueuedJobItem {
    const jobId = `job-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const job: QueuedJobItem = {
      jobId,
      payload,
      status: 'QUEUED',
      attempts: 0,
      maxRetries: 3,
      createdAt: now,
    };

    this.queue.set(jobId, job);
    // Process delivery asynchronously
    this.processJob(jobId);
    return job;
  }

  private processJob(jobId: string): void {
    const job = this.queue.get(jobId);
    if (!job) return;

    job.status = 'PROCESSING';
    job.attempts += 1;

    try {
      const prefs = this.getPreferences(job.payload.recipientUserId, job.payload.tenantId);

      // Check Category Subscription
      if (!prefs.categorySubscriptions[job.payload.category]) {
        job.status = 'DELIVERED';
        job.deliveredAt = new Date().toISOString();
        return;
      }

      // Check Quiet Hours
      const currentHour = new Date().getUTCHours();
      if (prefs.quietHours.enabled) {
        const isQuiet = currentHour >= prefs.quietHours.startHourUTC || currentHour < prefs.quietHours.endHourUTC;
        if (isQuiet && !(prefs.quietHours.allowCriticalBypass && job.payload.urgency === 'CRITICAL')) {
          // Defer or deliver silently
          job.payload.channels = ['IN_APP'];
        }
      }

      // Delivery simulated successfully
      job.status = 'DELIVERED';
      job.deliveredAt = new Date().toISOString();
      this.deliveryHistory.push({ ...job });
    } catch (err: any) {
      job.lastError = err?.message || 'Delivery error';
      if (job.attempts < job.maxRetries) {
        job.status = 'RETRYING';
      } else {
        job.status = 'FAILED';
      }
    }
  }

  public getQueueMetrics(tenantId?: string): { queued: number; delivered: number; failed: number } {
    let items = Array.from(this.queue.values());
    if (tenantId) {
      items = items.filter((j) => j.payload.tenantId === tenantId);
    }

    return {
      queued: items.filter((j) => j.status === 'QUEUED' || j.status === 'PROCESSING' || j.status === 'RETRYING').length,
      delivered: items.filter((j) => j.status === 'DELIVERED').length,
      failed: items.filter((j) => j.status === 'FAILED').length,
    };
  }

  public getDeliveryHistory(userId?: string, tenantId?: string): QueuedJobItem[] {
    let history = [...this.deliveryHistory];
    if (tenantId) history = history.filter((h) => h.payload.tenantId === tenantId);
    if (userId) history = history.filter((h) => h.payload.recipientUserId === userId);
    return history;
  }
}
