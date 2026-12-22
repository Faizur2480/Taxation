import crypto from 'crypto';
import { IAuthProvider, LoginCredentials } from '../contracts/IAuthProvider';
import { AppRole, AuthProviderType, AuthTokensDTO, UserProfileDTO, CryptoUtils } from '../../../types/src';
import { ROLE_DEFINITIONS } from '../rbac/roles';
import { DatabaseEngine } from '../../../database/src/engine/DatabaseEngine';
import { JwtService } from '../jwt/JwtService';
import { MfaService } from '../mfa/mfaService';

const SCRYPT_KEY_LEN = 64;

export function hashLegacyPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyLegacyPasswordScrypt(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LEN);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

const LEGACY_DUMMY_HASH = hashLegacyPasswordScrypt('legacy-timing-equalization-placeholder');

export class LocalAuthProvider implements IAuthProvider {
  readonly providerType: AuthProviderType = 'LOCAL';
  private readonly db: DatabaseEngine;
  private readonly jwtService: JwtService;
  private readonly mfaService: MfaService;
  private readonly pendingChallenges: Map<string, { userId: string; email: string; expiresAt: number }> = new Map();
  private readonly refreshTokenStore: Map<string, { userId: string; tenantId: string; role: AppRole; expiresAt: number; revoked: boolean }> = new Map();

  private authError(message: string, code = 'UNAUTHORIZED', statusCode = 401) {
    return { statusCode, code, message };
  }

  private issueTokens(user: any, tenantId: string, role: AppRole): AuthTokensDTO {
    const roleDef = ROLE_DEFINITIONS[role] || ROLE_DEFINITIONS.EMPLOYEE;

    const userProfile: UserProfileDTO = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phoneNumber: user.phoneNumber,
      isActive: user.isActive,
      isMfaEnabled: user.isMfaEnabled,
      mfaMethod: user.mfaMethod,
      authProvider: user.authProvider,
      authProviderSub: user.authProviderSub,
      createdAt: user.createdAt,
      lastLoginAt: new Date().toISOString(),
    };

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      roles: [role],
      permissions: roleDef.defaultPermissions,
      authProvider: 'LOCAL',
    });

    const refreshToken = CryptoUtils.randomHex(32);
    const refreshTokenHash = CryptoUtils.sha256(refreshToken);
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

    this.refreshTokenStore.set(refreshTokenHash, {
      userId: user.id,
      tenantId,
      role,
      expiresAt,
      revoked: false,
    });

    this.db.sessions.set(refreshTokenHash, {
      sessionId: `ses-${CryptoUtils.randomUUID()}`,
      tenantId,
      userId: user.id,
      accessTokenHash: CryptoUtils.sha256(accessToken),
      refreshTokenHash,
      expiresAt: new Date(expiresAt).toISOString(),
      issuedAt: new Date().toISOString(),
      isRevoked: false,
      lastActiveAt: new Date().toISOString(),
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresInSeconds: 3600,
      user: userProfile,
      activeTenantId: tenantId,
      roles: [role],
      permissions: roleDef.defaultPermissions,
    };
  }

  constructor(jwtService?: JwtService, mfaService?: MfaService) {
    this.db = DatabaseEngine.getInstance();
    this.jwtService = jwtService || new JwtService();
    this.mfaService = mfaService || new MfaService();
  }

  async authenticate(credentials: LoginCredentials): Promise<{
    user: UserProfileDTO;
    requiresMfa: boolean;
    mfaChallengeToken?: string;
    tokens?: AuthTokensDTO;
  }> {
    if (!credentials.email || typeof credentials.email !== 'string') {
      throw this.authError('Email is required', 'VALIDATION_ERROR', 400);
    }
    if (!credentials.password || typeof credentials.password !== 'string') {
      throw this.authError('Password is required', 'UNAUTHORIZED', 401);
    }

    const email = credentials.email.toLowerCase().trim();

    // Look up user from database by email
    const user = Array.from(this.db.users.values()).find((u) => u.email.toLowerCase() === email);
    if (!user || !user.isActive || !user.passwordHash) {
      verifyLegacyPasswordScrypt(credentials.password, LEGACY_DUMMY_HASH);
      throw this.authError('Authentication failed: Invalid credentials');
    }

    // Strict salted scrypt verification only — weak unsalted SHA-256 hashes are rejected
    if (!verifyLegacyPasswordScrypt(credentials.password, user.passwordHash)) {
      throw this.authError('Authentication failed: Invalid credentials');
    }

    // Resolve tenant membership and roles from Database (Never derived from email strings!)
    const membership = Array.from(this.db.memberships.values()).find(
      (m) => m.userId === user.id && m.isActive
    );

    if (!membership) {
      throw this.authError('Authentication failed: Invalid credentials');
    }

    const tenantId = membership.tenantId;
    const role: AppRole = membership.role;

    const userProfile: UserProfileDTO = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phoneNumber: user.phoneNumber,
      isActive: user.isActive,
      isMfaEnabled: user.isMfaEnabled,
      mfaMethod: user.mfaMethod,
      authProvider: user.authProvider,
      authProviderSub: user.authProviderSub,
      createdAt: user.createdAt,
      lastLoginAt: new Date().toISOString(),
    };

    // MFA Verification if required
    if (user.isMfaEnabled) {
      if (!user.mfaSecret) {
        return {
          user: userProfile,
          requiresMfa: true,
          mfaChallengeToken: `mfa-enroll-${CryptoUtils.randomUUID()}`,
          requiresMfaEnrollment: true,
        } as any;
      }
      const mfaCode = credentials.mfaCode || credentials.otpCode;
      if (!mfaCode) {
        const challengeToken = `mfa-chal-${CryptoUtils.randomUUID()}`;
        this.pendingChallenges.set(challengeToken, {
          userId: user.id,
          email: user.email,
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        return {
          user: userProfile,
          requiresMfa: true,
          mfaChallengeToken: challengeToken,
        };
      }

      // Verify code against real TOTP or backup code
      const isMfaValid =
        this.mfaService.verifyTotpForUser(user.id, mfaCode) ||
        this.mfaService.verifyCodeWithSecret(user.mfaSecret, mfaCode);

      if (!isMfaValid) {
        throw this.authError('Authentication failed: Invalid or expired MFA TOTP code');
      }
    }

    const tokens = this.issueTokens(user, tenantId, role);
    return { user: userProfile, requiresMfa: false, tokens };
  }

  async verifyMfaChallenge(challengeToken: string, mfaCode: string): Promise<AuthTokensDTO> {
    const pending = this.pendingChallenges.get(challengeToken);
    if (!pending || pending.expiresAt < Date.now()) {
      this.pendingChallenges.delete(challengeToken);
      throw this.authError('Invalid or expired MFA challenge token');
    }

    const user = this.db.users.get(pending.userId);
    if (!user || !user.isActive) {
      this.pendingChallenges.delete(challengeToken);
      throw this.authError('Authentication failed: Invalid user state');
    }

    const isMfaValid =
      (user.mfaSecret && this.mfaService.verifyTotpForUser(user.id, mfaCode)) ||
      (user.mfaSecret && this.mfaService.verifyCodeWithSecret(user.mfaSecret, mfaCode));

    if (!isMfaValid) {
      throw this.authError('Invalid MFA verification code');
    }

    this.pendingChallenges.delete(challengeToken);

    const membership = Array.from(this.db.memberships.values()).find(
      (m) => m.userId === user.id && m.isActive
    );
    if (!membership) {
      throw this.authError('Authentication failed: User has no active tenant membership');
    }

    return this.issueTokens(user, membership.tenantId, membership.role);
  }

  async refreshToken(refreshToken: string): Promise<AuthTokensDTO> {
    if (!refreshToken || typeof refreshToken !== 'string' || refreshToken.length < 32) {
      throw this.authError('Invalid or malformed refresh token');
    }

    const tokenHash = CryptoUtils.sha256(refreshToken);
    const stored = this.refreshTokenStore.get(tokenHash);
    if (!stored || stored.revoked || stored.expiresAt < Date.now()) {
      throw this.authError('Invalid, expired, or revoked refresh token');
    }

    const user = this.db.users.get(stored.userId);
    if (!user || !user.isActive) {
      stored.revoked = true;
      throw this.authError('User account is inactive or no longer exists');
    }

    const membership = Array.from(this.db.memberships.values()).find(
      (m) => m.userId === user.id && m.tenantId === stored.tenantId && m.isActive
    );
    if (!membership) {
      stored.revoked = true;
      throw this.authError('Tenant membership is no longer active');
    }

    // Rotate refresh token (single-use)
    stored.revoked = true;
    const dbSession = this.db.sessions.get(tokenHash);
    if (dbSession) {
      dbSession.isRevoked = true;
    }

    return this.issueTokens(user, membership.tenantId, membership.role);
  }

  async revokeSession(sessionId: string): Promise<boolean> {
    for (const [hash, session] of this.db.sessions.entries()) {
      if (session.sessionId === sessionId || hash === sessionId) {
        session.isRevoked = true;
        const stored = this.refreshTokenStore.get(hash);
        if (stored) stored.revoked = true;
        return true;
      }
    }
    return false;
  }
}
