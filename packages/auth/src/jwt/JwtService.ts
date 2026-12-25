import { AppRole, PermissionCode, CryptoUtils } from '../../../types/src';

export interface JwtPayload {
  sub: string; // User ID
  email: string;
  fullName: string;
  tenantId: string;
  roles: AppRole[];
  permissions: PermissionCode[];
  authProvider: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string; // Token ID / Nonce
}

export interface JwtSignOptions {
  expiresInSeconds?: number;
  issuer?: string;
  audience?: string;
}

let cachedDefaultJwtSecret: string | null = null;

function isStrictJwtMode(): boolean {
  return (
    typeof process !== 'undefined' &&
    Boolean(process.env) &&
    (process.env.NODE_ENV === 'production' || process.env.REQUIRE_PERSISTENT_JWT_KEYS === 'true')
  );
}

function resolveDefaultJwtSecret(): string {
  const envSecret =
    typeof process !== 'undefined' && process.env && typeof process.env.JWT_SECRET === 'string'
      ? process.env.JWT_SECRET.trim()
      : '';
  const strict = isStrictJwtMode();
  const minLength = strict ? 32 : 16;

  if (envSecret.length > 0) {
    if (envSecret.length < minLength) {
      throw new Error(`JWT_SECRET_TOO_SHORT: JWT_SECRET must be at least ${minLength} characters.`);
    }
    return envSecret;
  }

  if (strict) {
    throw new Error('JWT_SECRET_MISSING: Persistent JWT_SECRET is required in production/strict mode.');
  }

  if (!cachedDefaultJwtSecret) {
    // Ephemeral CSPRNG key scoped to non-production local dev/tests only
    cachedDefaultJwtSecret = CryptoUtils.randomHex(32);
  }
  return cachedDefaultJwtSecret;
}

export class JwtService {
  private readonly secretKey: string;
  private readonly defaultIssuer: string;
  private readonly defaultAudience: string;

  constructor(secretKey?: string, defaultIssuer = 'https://auth.gcctax.internal', defaultAudience = 'gcc-tax-api') {
    this.secretKey = secretKey && secretKey.length > 0 ? secretKey : resolveDefaultJwtSecret();
    this.defaultIssuer = defaultIssuer;
    this.defaultAudience = defaultAudience;
  }

  private base64UrlEncode(str: string): string {
    if (typeof btoa === 'function') {
      const binary = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
        String.fromCharCode(parseInt(p1, 16))
      );
      return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    }
    return Buffer.from(str)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  }

  private base64UrlDecode(str: string): string {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) {
      str += '=';
    }
    if (typeof atob === 'function') {
      const binary = atob(str);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(str, 'base64').toString('utf8');
  }

  public sign(payload: Omit<JwtPayload, 'iat' | 'exp' | 'iss' | 'aud' | 'jti'>, options?: JwtSignOptions): string {
    const now = Math.floor(Date.now() / 1000);
    const expiresIn = options?.expiresInSeconds || 3600;

    const fullPayload: JwtPayload = {
      ...payload,
      iss: options?.issuer || this.defaultIssuer,
      aud: options?.audience || this.defaultAudience,
      iat: now,
      exp: now + expiresIn,
      jti: CryptoUtils.randomHex(16),
    };

    const header = {
      alg: 'HS256',
      typ: 'JWT',
    };

    const encodedHeader = this.base64UrlEncode(JSON.stringify(header));
    const encodedPayload = this.base64UrlEncode(JSON.stringify(fullPayload));
    const signature = CryptoUtils.hmacSha256Base64Url(this.secretKey, `${encodedHeader}.${encodedPayload}`);

    return `${encodedHeader}.${encodedPayload}.${signature}`;
  }

  public verify(token: string, options?: { expectedIssuer?: string; expectedAudience?: string }): {
    valid: boolean;
    payload?: JwtPayload;
    error?: string;
  } {
    if (!token || typeof token !== 'string') {
      return { valid: false, error: 'Token is missing or not a string' };
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
      return { valid: false, error: 'Malformed JWT structure' };
    }

    const [encodedHeader, encodedPayload, signature] = parts;

    let header: { alg?: string; typ?: string };
    try {
      header = JSON.parse(this.base64UrlDecode(encodedHeader));
    } catch {
      return { valid: false, error: 'Invalid JWT header JSON' };
    }
    if (header.alg !== 'HS256') {
      return { valid: false, error: `Unsupported JWT algorithm: ${String(header.alg)}` };
    }

    // Verify signature
    const expectedSignature = CryptoUtils.hmacSha256Base64Url(this.secretKey, `${encodedHeader}.${encodedPayload}`);

    if (!CryptoUtils.timingSafeEqual(signature, expectedSignature)) {
      return { valid: false, error: 'Invalid JWT signature' };
    }

    let payload: JwtPayload;
    try {
      payload = JSON.parse(this.base64UrlDecode(encodedPayload));
    } catch {
      return { valid: false, error: 'Invalid JWT payload JSON' };
    }

    const now = Math.floor(Date.now() / 1000);

    // Validate mandatory Expiry
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return { valid: false, error: 'Token is missing required exp claim', payload };
    }
    if (payload.exp < now) {
      return { valid: false, error: 'Token has expired', payload };
    }

    // Validate mandatory Issuer
    const expectedIssuer = options?.expectedIssuer || this.defaultIssuer;
    if (!payload.iss || payload.iss !== expectedIssuer) {
      return { valid: false, error: `Invalid issuer: expected ${expectedIssuer}, got ${payload.iss}`, payload };
    }

    // Validate mandatory Audience
    const expectedAudience = options?.expectedAudience || this.defaultAudience;
    if (!payload.aud || payload.aud !== expectedAudience) {
      return { valid: false, error: `Invalid audience: expected ${expectedAudience}, got ${payload.aud}`, payload };
    }

    return {
      valid: true,
      payload,
    };
  }
}
