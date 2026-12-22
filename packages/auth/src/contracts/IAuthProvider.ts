import { AuthProviderType, AuthTokensDTO, UserProfileDTO } from '../../../types/src';

export interface LoginCredentials {
  email: string;
  password?: string;
  otpCode?: string;
  magicToken?: string;
  ssoCode?: string;
  ssoRedirectUri?: string;
  mfaChallengeToken?: string;
  mfaCode?: string;
  tenantCode?: string;
}

export interface IAuthProvider {
  readonly providerType: AuthProviderType;

  /**
   * Authenticate user credentials and return profile & initial tokens.
   */
  authenticate(credentials: LoginCredentials): Promise<{
    user: UserProfileDTO;
    requiresMfa: boolean;
    mfaChallengeToken?: string;
    tokens?: AuthTokensDTO;
  }>;

  /**
   * Verify an MFA code for an ongoing step-up or login challenge.
   */
  verifyMfaChallenge(challengeToken: string, mfaCode: string): Promise<AuthTokensDTO>;

  /**
   * Refresh an existing access token using a valid refresh token.
   */
  refreshToken(refreshToken: string): Promise<AuthTokensDTO>;

  /**
   * Revoke a user session or token across the IdP.
   */
  revokeSession(sessionId: string): Promise<boolean>;
}
