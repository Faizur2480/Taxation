import { MobileSessionState, MobileBiometricConfig } from '../types';
import { AppRole, GCCJurisdiction, CryptoUtils } from '../../../types/src';

export class MobileAuthService {
  private static instance: MobileAuthService;
  private activeSession: MobileSessionState | null = null;
  private revokedSessions: Set<string> = new Set();
  private biometricConfig: MobileBiometricConfig = {
    isAvailable: true,
    biometricType: 'FACE_ID',
    isEnrolled: true,
    fallbackPinHash: CryptoUtils.sha256('2026'),
    maxFailedAttempts: 3,
  };
  private failedPinAttempts = 0;

  public static getInstance(): MobileAuthService {
    if (!MobileAuthService.instance) {
      MobileAuthService.instance = new MobileAuthService();
    }
    return MobileAuthService.instance;
  }

  public login(params: {
    userId: string;
    tenantId: string;
    userRole: AppRole;
    effectiveJurisdiction: GCCJurisdiction | 'ALL';
    authToken: string;
    refreshToken: string;
    deviceId?: string;
  }): MobileSessionState {
    const sessionId = `mob-sess-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = Date.now();

    const session: MobileSessionState = {
      sessionId,
      userId: params.userId,
      tenantId: params.tenantId,
      userRole: params.userRole,
      effectiveJurisdiction: params.effectiveJurisdiction,
      authToken: params.authToken,
      refreshToken: params.refreshToken,
      biometricUnlocked: true,
      pinLocked: false,
      lastActiveTimestamp: now,
      sessionTimeoutMs: 900000, // 15 minutes SLA
      isRemoteRevoked: false,
      deviceId: params.deviceId || 'iPhone16,2',
      deviceModel: 'Apple iPhone 16 Pro',
      osVersion: 'iOS 19.4',
    };

    this.activeSession = session;
    this.failedPinAttempts = 0;
    return session;
  }

  public checkSessionValidity(): { isValid: boolean; reason?: string } {
    if (!this.activeSession) {
      return { isValid: false, reason: 'NO_ACTIVE_SESSION' };
    }

    if (this.revokedSessions.has(this.activeSession.sessionId) || this.activeSession.isRemoteRevoked) {
      return { isValid: false, reason: 'REMOTE_SESSION_REVOKED' };
    }

    const now = Date.now();
    const elapsed = now - this.activeSession.lastActiveTimestamp;
    if (elapsed > this.activeSession.sessionTimeoutMs) {
      this.activeSession.biometricUnlocked = false;
      this.activeSession.pinLocked = true;
      return { isValid: false, reason: 'SESSION_TIMEOUT_LOCKED' };
    }

    // Refresh active time
    this.activeSession.lastActiveTimestamp = now;
    return { isValid: true };
  }

  public unlockWithBiometric(): boolean {
    if (!this.activeSession) return false;
    this.activeSession.biometricUnlocked = true;
    this.activeSession.pinLocked = false;
    this.activeSession.lastActiveTimestamp = Date.now();
    return true;
  }

  public unlockWithPin(enteredPin: string): boolean {
    if (!this.activeSession) return false;
    const pinHash = CryptoUtils.sha256(enteredPin);

    if (pinHash === this.biometricConfig.fallbackPinHash) {
      this.activeSession.pinLocked = false;
      this.activeSession.biometricUnlocked = true;
      this.activeSession.lastActiveTimestamp = Date.now();
      this.failedPinAttempts = 0;
      return true;
    }

    this.failedPinAttempts += 1;
    if (this.failedPinAttempts >= this.biometricConfig.maxFailedAttempts) {
      this.remoteRevokeSession(this.activeSession.sessionId);
      throw new Error('MAX_PIN_ATTEMPTS_EXCEEDED: Session permanently revoked for device security.');
    }

    return false;
  }

  public remoteRevokeSession(sessionId: string): void {
    this.revokedSessions.add(sessionId);
    if (this.activeSession && this.activeSession.sessionId === sessionId) {
      this.activeSession.isRemoteRevoked = true;
    }
  }

  public logout(): void {
    if (this.activeSession) {
      this.revokedSessions.add(this.activeSession.sessionId);
    }
    this.activeSession = null;
  }

  public getSession(): MobileSessionState | null {
    return this.activeSession;
  }
}
