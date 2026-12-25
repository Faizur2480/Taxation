/**
 * @gcc-tax/notifications
 * Segment 17: Notification Infrastructure & Queue Types
 */

export type NotificationCategory =
  | 'TAX_DEADLINE'
  | 'WHT_ISSUE'
  | 'VAT_ISSUE'
  | 'HIGH_RISK_TRANSACTION'
  | 'MISSING_DOCUMENT'
  | 'CONTRACT_REVIEW'
  | 'APPROVAL_REQUEST'
  | 'REGULATORY_CHANGE'
  | 'AI_COMPLETION';

export type NotificationUrgency = 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';
export type NotificationChannel = 'PUSH' | 'IN_APP' | 'EMAIL' | 'WEBHOOK';

export interface UserNotificationPreferences {
  userId: string;
  tenantId: string;
  channelsEnabled: Record<NotificationChannel, boolean>;
  minUrgencyLevel: NotificationUrgency;
  quietHours: {
    enabled: boolean;
    startHourUTC: number; // e.g. 20 (8 PM)
    endHourUTC: number; // e.g. 5 (5 AM)
    allowCriticalBypass: boolean;
  };
  categorySubscriptions: Record<NotificationCategory, boolean>;
}

export interface NotificationPayload {
  notificationId: string;
  tenantId: string;
  recipientUserId: string;
  recipientEmail?: string;
  category: NotificationCategory;
  urgency: NotificationUrgency;
  titleEn: string;
  titleAr: string;
  messageEn: string;
  messageAr: string;
  deepLink: string; // e.g. "myapp://transactions/tx-1234"
  metadata?: Record<string, any>;
  channels: NotificationChannel[];
  scheduledAt?: string;
}

export interface QueuedJobItem {
  jobId: string;
  payload: NotificationPayload;
  status: 'QUEUED' | 'PROCESSING' | 'DELIVERED' | 'FAILED' | 'RETRYING';
  attempts: number;
  maxRetries: number;
  lastError?: string;
  createdAt: string;
  deliveredAt?: string;
}
