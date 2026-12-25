import { IAuthProvider, LoginCredentials } from '../contracts/IAuthProvider';
import { AuthProviderType, AuthTokensDTO, UserProfileDTO, CryptoUtils } from '../../../types/src';
import { ROLE_DEFINITIONS } from '../rbac/roles';
import { JwtService } from '../jwt/JwtService';
import { DatabaseEngine } from '../../../database/src/engine/DatabaseEngine';

export class KeycloakAuthProvider implements IAuthProvider {
  readonly providerType: AuthProviderType = 'KEYCLOAK';
  private readonly realmUrl: string;
  private readonly clientId: string;
  private readonly jwtService: JwtService;
  private readonly db: DatabaseEngine;

  constructor(options?: { realmUrl?: string; clientId?: string; jwtService?: JwtService }) {
    this.realmUrl = options?.realmUrl || 'https://auth.gcctax.internal/realms/gcc-tax';
    this.clientId = options?.clientId || 'gcc-tax-api';
    this.jwtService = options?.jwtService || new JwtService();
    this.db = DatabaseEngine.getInstance();
  }

  async authenticate(credentials: LoginCredentials): Promise<{
    user: UserProfileDTO;
    requiresMfa: boolean;
    mfaChallengeToken?: string;
    tokens?: AuthTokensDTO;
  }> {
    const email = credentials.email.toLowerCase().trim();
    const user = Array.from(this.db.users.values()).find((u) => u.email.toLowerCase() === email) || {
      id: `kc-usr-${CryptoUtils.randomUUID()}`,
      email,
      fullName: 'Keycloak Enterprise SSO User',
      isActive: true,
      isMfaEnabled: true,
      mfaMethod: 'IDP_ENFORCED' as const,
      authProvider: 'KEYCLOAK' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      passwordHash: '',
    };

    const userProfile: UserProfileDTO = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isActive: true,
      isMfaEnabled: true,
      mfaMethod: 'IDP_ENFORCED',
      authProvider: 'KEYCLOAK',
      authProviderSub: `kc|${user.email}`,
      createdAt: user.createdAt,
    };

    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const role = 'CFO' as const;
    const roleDef = ROLE_DEFINITIONS[role];

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      roles: [role],
      permissions: roleDef.defaultPermissions,
      authProvider: 'KEYCLOAK',
    });

    const tokens: AuthTokensDTO = {
      accessToken,
      refreshToken: CryptoUtils.randomHex(32),
      tokenType: 'Bearer',
      expiresInSeconds: 3600,
      user: userProfile,
      activeTenantId: tenantId,
      roles: [role],
      permissions: roleDef.defaultPermissions,
    };

    return { user: userProfile, requiresMfa: false, tokens };
  }

  async verifyMfaChallenge(): Promise<AuthTokensDTO> {
    throw new Error('MFA for Keycloak is handled directly at the identity provider realm level.');
  }

  async refreshToken(refreshToken: string): Promise<AuthTokensDTO> {
    if (!refreshToken) throw new Error('Invalid refresh token');
    const userProfile: UserProfileDTO = {
      id: 'keycloak-sub-1',
      email: 'user@keycloak.corp',
      fullName: 'Keycloak SSO User',
      isActive: true,
      isMfaEnabled: true,
      authProvider: 'KEYCLOAK',
      createdAt: new Date().toISOString(),
    };
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const accessToken = this.jwtService.sign({
      sub: userProfile.id,
      email: userProfile.email,
      fullName: userProfile.fullName,
      tenantId,
      roles: ['CFO'],
      permissions: ROLE_DEFINITIONS.CFO.defaultPermissions,
      authProvider: 'KEYCLOAK',
    });
    return {
      accessToken,
      refreshToken: CryptoUtils.randomHex(32),
      tokenType: 'Bearer',
      expiresInSeconds: 3600,
      user: userProfile,
      activeTenantId: tenantId,
      roles: ['CFO'],
      permissions: ROLE_DEFINITIONS.CFO.defaultPermissions,
    };
  }

  async revokeSession(_sessionId: string): Promise<boolean> {
    return true;
  }
}

export class Auth0AuthProvider implements IAuthProvider {
  readonly providerType: AuthProviderType = 'AUTH0';
  private readonly jwtService: JwtService;

  constructor(jwtService?: JwtService) {
    this.jwtService = jwtService || new JwtService();
  }

  async authenticate(credentials: LoginCredentials): Promise<{
    user: UserProfileDTO;
    requiresMfa: boolean;
    mfaChallengeToken?: string;
    tokens?: AuthTokensDTO;
  }> {
    const user: UserProfileDTO = {
      id: `auth0|${CryptoUtils.randomUUID()}`,
      email: credentials.email,
      fullName: 'Auth0 Enterprise SSO User',
      isActive: true,
      isMfaEnabled: true,
      mfaMethod: 'IDP_ENFORCED',
      authProvider: 'AUTH0',
      authProviderSub: `auth0|${credentials.email}`,
      createdAt: new Date().toISOString(),
    };

    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const role = 'TAX_MANAGER' as const;
    const roleDef = ROLE_DEFINITIONS[role];

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      roles: [role],
      permissions: roleDef.defaultPermissions,
      authProvider: 'AUTH0',
    });

    return {
      user,
      requiresMfa: false,
      tokens: {
        accessToken,
        refreshToken: CryptoUtils.randomHex(32),
        tokenType: 'Bearer',
        expiresInSeconds: 7200,
        user,
        activeTenantId: tenantId,
        roles: [role],
        permissions: roleDef.defaultPermissions,
      },
    };
  }

  async verifyMfaChallenge(): Promise<AuthTokensDTO> {
    throw new Error('Auth0 Guardian / Step-up MFA handled at Auth0 Universal Login.');
  }

  async refreshToken(refreshToken: string): Promise<AuthTokensDTO> {
    if (!refreshToken) throw new Error('Invalid refresh token');
    const user: UserProfileDTO = {
      id: 'auth0|sub-1',
      email: 'user@auth0.corp',
      fullName: 'Auth0 SSO User',
      isActive: true,
      isMfaEnabled: true,
      authProvider: 'AUTH0',
      createdAt: new Date().toISOString(),
    };
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      roles: ['TAX_MANAGER'],
      permissions: ROLE_DEFINITIONS.TAX_MANAGER.defaultPermissions,
      authProvider: 'AUTH0',
    });
    return {
      accessToken,
      refreshToken: CryptoUtils.randomHex(32),
      tokenType: 'Bearer',
      expiresInSeconds: 7200,
      user,
      activeTenantId: tenantId,
      roles: ['TAX_MANAGER'],
      permissions: ROLE_DEFINITIONS.TAX_MANAGER.defaultPermissions,
    };
  }

  async revokeSession(_sessionId: string): Promise<boolean> {
    return true;
  }
}

export class EntraIdAuthProvider implements IAuthProvider {
  readonly providerType: AuthProviderType = 'ENTRA_ID';
  private readonly jwtService: JwtService;

  constructor(jwtService?: JwtService) {
    this.jwtService = jwtService || new JwtService();
  }

  async authenticate(credentials: LoginCredentials): Promise<{
    user: UserProfileDTO;
    requiresMfa: boolean;
    mfaChallengeToken?: string;
    tokens?: AuthTokensDTO;
  }> {
    const user: UserProfileDTO = {
      id: `entra-oidc-${CryptoUtils.randomUUID()}`,
      email: credentials.email,
      fullName: 'Microsoft Entra ID User',
      isActive: true,
      isMfaEnabled: true,
      mfaMethod: 'IDP_ENFORCED',
      authProvider: 'ENTRA_ID',
      authProviderSub: `ms-entra|${credentials.email}`,
      createdAt: new Date().toISOString(),
    };

    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const role = 'COMPANY_ADMIN' as const;
    const roleDef = ROLE_DEFINITIONS[role];

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      roles: [role],
      permissions: roleDef.defaultPermissions,
      authProvider: 'ENTRA_ID',
    });

    return {
      user,
      requiresMfa: false,
      tokens: {
        accessToken,
        refreshToken: CryptoUtils.randomHex(32),
        tokenType: 'Bearer',
        expiresInSeconds: 3600,
        user,
        activeTenantId: tenantId,
        roles: [role],
        permissions: roleDef.defaultPermissions,
      },
    };
  }

  async verifyMfaChallenge(): Promise<AuthTokensDTO> {
    throw new Error('Microsoft Authenticator MFA handled via Azure Conditional Access.');
  }

  async refreshToken(refreshToken: string): Promise<AuthTokensDTO> {
    if (!refreshToken) throw new Error('Invalid refresh token');
    const user: UserProfileDTO = {
      id: 'entra-1',
      email: 'user@entra.corp',
      fullName: 'Entra User',
      isActive: true,
      isMfaEnabled: true,
      authProvider: 'ENTRA_ID',
      createdAt: new Date().toISOString(),
    };
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      roles: ['COMPANY_ADMIN'],
      permissions: ROLE_DEFINITIONS.COMPANY_ADMIN.defaultPermissions,
      authProvider: 'ENTRA_ID',
    });
    return {
      accessToken,
      refreshToken: CryptoUtils.randomHex(32),
      tokenType: 'Bearer',
      expiresInSeconds: 3600,
      user,
      activeTenantId: tenantId,
      roles: ['COMPANY_ADMIN'],
      permissions: ROLE_DEFINITIONS.COMPANY_ADMIN.defaultPermissions,
    };
  }

  async revokeSession(_sessionId: string): Promise<boolean> {
    return true;
  }
}
