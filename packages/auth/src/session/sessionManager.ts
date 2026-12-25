import { UserSessionDTO, CryptoUtils } from '../../../types/src';
import { JwtService } from '../jwt/JwtService';
import { DatabaseEngine } from '../../../database/src/engine/DatabaseEngine';

export class SessionManager {
  private readonly jwtService: JwtService;
  private readonly db: DatabaseEngine;

  constructor(jwtService?: JwtService) {
    this.jwtService = jwtService || new JwtService();
    this.db = DatabaseEngine.getInstance();
  }

  createSession(params: {
    userId: string;
    tenantId: string;
    ipAddress: string;
    userAgent: string;
    location?: string;
  }): UserSessionDTO {
    const sessionId = `sess-${CryptoUtils.randomUUID()}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours

    const deviceType = params.userAgent.toLowerCase().includes('mobile')
      ? 'MOBILE'
      : params.userAgent.toLowerCase().includes('tablet')
      ? 'TABLET'
      : 'DESKTOP';

    const user = this.db.users.get(params.userId);
    const membership = Array.from(this.db.memberships.values()).find(
      (m) => m.userId === params.userId && m.tenantId === params.tenantId
    );

    const roles = membership ? [membership.role] : ['EMPLOYEE' as any];

    const accessToken = this.jwtService.sign(
      {
        sub: params.userId,
        email: user?.email || '',
        fullName: user?.fullName || '',
        tenantId: params.tenantId,
        roles,
        permissions: [],
        authProvider: user?.authProvider || 'LOCAL',
      },
      { expiresInSeconds: 3600 }
    );

    const refreshToken = CryptoUtils.randomHex(32);

    const session: UserSessionDTO = {
      sessionId,
      userId: params.userId,
      tenantId: params.tenantId,
      deviceInfo: {
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        deviceType,
        location: params.location || 'Doha, Qatar (GCC Central)',
      },
      accessToken,
      refreshToken,
      issuedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      isRevoked: false,
      lastActiveAt: now.toISOString(),
    };

    this.db.sessions.set(sessionId, {
      sessionId,
      tenantId: params.tenantId,
      userId: params.userId,
      accessTokenHash: CryptoUtils.sha256(accessToken),
      refreshTokenHash: CryptoUtils.sha256(refreshToken),
      expiresAt: expiresAt.toISOString(),
      issuedAt: now.toISOString(),
      isRevoked: false,
      lastActiveAt: now.toISOString(),
    });

    return session;
  }

  getSession(sessionId: string): UserSessionDTO | undefined {
    const dbSession = this.db.sessions.get(sessionId);
    if (!dbSession || dbSession.isRevoked || new Date() > new Date(dbSession.expiresAt)) {
      return undefined;
    }
    return {
      sessionId: dbSession.sessionId,
      userId: dbSession.userId,
      tenantId: dbSession.tenantId,
      deviceInfo: {
        ipAddress: '127.0.0.1',
        userAgent: 'Enterprise Client',
        deviceType: 'DESKTOP',
        location: 'GCC Cloud',
      },
      accessToken: '',
      refreshToken: '',
      issuedAt: dbSession.issuedAt,
      expiresAt: dbSession.expiresAt,
      isRevoked: dbSession.isRevoked,
      lastActiveAt: dbSession.lastActiveAt,
    };
  }

  listSessionsForUser(userId: string): UserSessionDTO[] {
    return Array.from(this.db.sessions.values())
      .filter((s) => s.userId === userId && !s.isRevoked)
      .map((dbSession) => ({
        sessionId: dbSession.sessionId,
        userId: dbSession.userId,
        tenantId: dbSession.tenantId,
        deviceInfo: {
          ipAddress: '127.0.0.1',
          userAgent: 'Enterprise Client',
          deviceType: 'DESKTOP',
          location: 'GCC Cloud',
        },
        accessToken: '',
        refreshToken: '',
        issuedAt: dbSession.issuedAt,
        expiresAt: dbSession.expiresAt,
        isRevoked: dbSession.isRevoked,
        lastActiveAt: dbSession.lastActiveAt,
      }));
  }

  revokeSession(sessionId: string): boolean {
    const session = this.db.sessions.get(sessionId);
    if (session) {
      session.isRevoked = true;
      return true;
    }
    return false;
  }

  revokeAllSessionsForUser(userId: string): number {
    let count = 0;
    for (const session of this.db.sessions.values()) {
      if (session.userId === userId && !session.isRevoked) {
        session.isRevoked = true;
        count++;
      }
    }
    return count;
  }
}
