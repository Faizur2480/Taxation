/**
 * @gcc-tax/mobile-core
 * Segment 15: Mobile Foundation & Secure Architecture
 */

import { AppRole, GCCJurisdiction } from '../../../types/src';

export type MobileTab = 'HOME' | 'TRANSACTIONS' | 'AI' | 'ALERTS' | 'MORE';

export interface MobileBiometricConfig {
  isAvailable: boolean;
  biometricType: 'FACE_ID' | 'TOUCH_ID' | 'IRIS' | 'NONE';
  isEnrolled: boolean;
  fallbackPinHash?: string;
  maxFailedAttempts: number;
}

export interface MobileSessionState {
  sessionId: string;
  userId: string;
  tenantId: string;
  userRole: AppRole;
  effectiveJurisdiction: GCCJurisdiction | 'ALL';
  authToken: string;
  refreshToken: string;
  biometricUnlocked: boolean;
  pinLocked: boolean;
  lastActiveTimestamp: number;
  sessionTimeoutMs: number; // e.g. 15 minutes = 900000ms
  isRemoteRevoked: boolean;
  deviceId: string;
  deviceModel: string;
  osVersion: string;
}

export interface DeepLinkRoute {
  scheme: 'myapp';
  domain: 'transactions' | 'risks' | 'tasks' | 'documents' | 'approvals';
  resourceId: string;
  action?: 'view' | 'precheck' | 'approve' | 'review';
  queryParams?: Record<string, string>;
  rawUrl: string;
}

export interface MobileNotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'DEADLINE' | 'WHT' | 'VAT' | 'RISK' | 'DOCUMENT' | 'CONTRACT' | 'APPROVAL' | 'REGULATORY' | 'AI';
  deepLink?: string;
  isRead: boolean;
  createdAt: string;
}

/**
 * Parses deep links e.g. "myapp://transactions/tx-1234" or "myapp://risks/rsk-qa-01?action=review"
 */
export function parseDeepLink(url: string): DeepLinkRoute | null {
  if (!url || !url.startsWith('myapp://')) return null;

  try {
    const clean = url.replace('myapp://', '');
    const [pathPart, queryPart] = clean.split('?');
    const [domain, resourceId] = pathPart.split('/');

    const queryParams: Record<string, string> = {};
    if (queryPart) {
      const searchParams = new URLSearchParams(queryPart);
      searchParams.forEach((val, key) => {
        queryParams[key] = val;
      });
    }

    if (!['transactions', 'risks', 'tasks', 'documents', 'approvals'].includes(domain)) {
      return null;
    }

    return {
      scheme: 'myapp',
      domain: domain as any,
      resourceId: resourceId || '',
      action: queryParams.action as any,
      queryParams,
      rawUrl: url,
    };
  } catch {
    return null;
  }
}
