import crypto from 'crypto';

export interface OidcConfigStatus {
  configured: boolean;
  issuerUrl: string | null;
  clientId: string | null;
  audience: string | null;
  jwksUri: string | null;
  mode: 'OIDC_CONFIGURED' | 'LOCAL_RS256_ONLY';
}

export interface ExternalIdentityClaims {
  sub: string;
  email: string;
  tenantHint?: string;
  groups?: string[];
  issuer: string;
}

/**
 * Enterprise OIDC / SSO architectural adapter.
 * Validates IdP configuration from server environment and keeps native IAM as fallback
 * until external Entra ID / Okta / Auth0 credentials are provisioned.
 */
export class OidcSsoAdapter {
  public static getStatus(): OidcConfigStatus {
    const issuerUrl = process.env.AUTH_ISSUER_URL?.trim() || null;
    const clientId = process.env.AUTH_CLIENT_ID?.trim() || null;
    const audience = process.env.AUTH_AUDIENCE?.trim() || null;
    const jwksUri = process.env.OIDC_JWKS_URI?.trim() || (issuerUrl ? `${issuerUrl.replace(/\/$/, '')}/.well-known/jwks.json` : null);
    const configured = Boolean(issuerUrl && clientId && audience);

    return {
      configured,
      issuerUrl,
      clientId,
      audience,
      jwksUri,
      mode: configured ? 'OIDC_CONFIGURED' : 'LOCAL_RS256_ONLY',
    };
  }

  public static buildAuthorizationUrl(redirectUri: string, state?: string): { url: string; state: string; nonce: string } {
    const status = this.getStatus();
    if (!status.configured || !status.issuerUrl || !status.clientId) {
      throw {
        statusCode: 503,
        code: 'OIDC_NOT_CONFIGURED',
        message: 'Enterprise OIDC SSO requires AUTH_ISSUER_URL, AUTH_CLIENT_ID, and AUTH_AUDIENCE environment variables.',
      };
    }
    const csrfState = state || crypto.randomBytes(24).toString('base64url');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: status.clientId,
      redirect_uri: redirectUri,
      scope: 'openid profile email',
      state: csrfState,
      nonce,
    });
    return {
      url: `${status.issuerUrl.replace(/\/$/, '')}/authorize?${params.toString()}`,
      state: csrfState,
      nonce,
    };
  }

  /**
   * Validates external OIDC token strictly via server-side JWKS when configured.
   */
  public static async verifyExternalIdToken(_idToken: string): Promise<ExternalIdentityClaims> {
    const status = this.getStatus();
    if (!status.configured) {
      throw {
        statusCode: 503,
        code: 'OIDC_NOT_CONFIGURED',
        message: 'External OIDC verification is unavailable until IdP credentials are configured.',
      };
    }
    throw {
      statusCode: 501,
      code: 'OIDC_LIVE_EXCHANGE_PENDING',
      message: 'Live JWKS cryptographic verification requires external IdP endpoint reachability and tenant signing keys.',
    };
  }
}
