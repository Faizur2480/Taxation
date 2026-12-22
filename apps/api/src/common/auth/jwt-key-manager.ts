import crypto from 'crypto';
import fs from 'fs';

export interface Rs256KeyMaterial {
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  source: 'ENV_PEM' | 'FILE_PATH' | 'EPHEMERAL_DEV';
  keyId: string;
}

export class JwtKeyConfigurationError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'JwtKeyConfigurationError';
    this.code = code;
  }
}

let cachedKeys: Rs256KeyMaterial | null = null;
let ephemeralWarningLogged = false;

function normalizePem(raw: string): string {
  return raw.replace(/\\n/g, '\n').trim();
}

function deriveKeyId(publicKey: crypto.KeyObject): string {
  const der = publicKey.export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(der).digest('hex').slice(0, 16);
}

function assertValidRsaKeyPair(
  privatePem: string,
  publicPem: string,
  source: 'ENV_PEM' | 'FILE_PATH'
): Rs256KeyMaterial {
  let privateKey: crypto.KeyObject;
  let publicKey: crypto.KeyObject;

  try {
    privateKey = crypto.createPrivateKey({ key: privatePem, format: 'pem' });
  } catch {
    throw new JwtKeyConfigurationError('JWT_PRIVATE_KEY_INVALID', 'Configured JWT private key is not a valid PEM private key.');
  }

  try {
    publicKey = crypto.createPublicKey({ key: publicPem, format: 'pem' });
  } catch {
    throw new JwtKeyConfigurationError('JWT_PUBLIC_KEY_INVALID', 'Configured JWT public key is not a valid PEM public key.');
  }

  if (privateKey.asymmetricKeyType !== 'rsa' || publicKey.asymmetricKeyType !== 'rsa') {
    throw new JwtKeyConfigurationError('JWT_KEY_TYPE_INVALID', 'Configured JWT signing keys must be RSA keys for RS256.');
  }

  const privBits = privateKey.asymmetricKeyDetails?.modulusLength ?? 0;
  const pubBits = publicKey.asymmetricKeyDetails?.modulusLength ?? 0;
  if (privBits < 2048 || pubBits < 2048) {
    throw new JwtKeyConfigurationError('JWT_KEY_SIZE_WEAK', 'Configured RSA JWT signing keys must be at least 2048 bits.');
  }

  // Verify private and public key mathematically correspond (without logging any key material)
  const challenge = crypto.randomBytes(32);
  let matches = false;
  try {
    const signature = crypto.sign('RSA-SHA256', challenge, privateKey);
    matches = crypto.verify('RSA-SHA256', challenge, publicKey, signature);
  } catch {
    matches = false;
  }
  if (!matches) {
    throw new JwtKeyConfigurationError(
      'JWT_KEY_PAIR_MISMATCH',
      'Configured JWT private key and public key do not form a matching key pair.'
    );
  }

  return {
    privateKey,
    publicKey,
    source,
    keyId: deriveKeyId(publicKey),
  };
}

function readKeyFileIfSet(filePath: string | undefined, label: string): string | null {
  if (!filePath || !filePath.trim()) return null;
  const trimmed = filePath.trim();
  if (!fs.existsSync(trimmed)) {
    throw new JwtKeyConfigurationError('JWT_KEY_FILE_NOT_FOUND', `Configured ${label} file path does not exist.`);
  }
  try {
    return fs.readFileSync(trimmed, 'utf8').trim();
  } catch {
    throw new JwtKeyConfigurationError('JWT_KEY_FILE_UNREADABLE', `Configured ${label} file could not be read.`);
  }
}

export function isPersistentJwtKeysRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' || env.REQUIRE_PERSISTENT_JWT_KEYS === 'true';
}

/**
 * Loads and validates RS256 signing keys from process.env (PEM strings or file paths).
 * Fails closed whenever keys are partially configured, malformed, weak, mismatched,
 * or missing in production / strict mode.
 */
export function resolveRs256SigningKeys(env: NodeJS.ProcessEnv = process.env): Rs256KeyMaterial {
  const envPrivRaw = env.JWT_PRIVATE_KEY_PEM?.trim();
  const envPubRaw = env.JWT_PUBLIC_KEY_PEM?.trim();
  const hasEnvPriv = Boolean(envPrivRaw);
  const hasEnvPub = Boolean(envPubRaw);

  if (hasEnvPriv || hasEnvPub) {
    if (!hasEnvPriv || !hasEnvPub) {
      throw new JwtKeyConfigurationError(
        'JWT_KEYS_INCOMPLETE',
        'Both JWT_PRIVATE_KEY_PEM and JWT_PUBLIC_KEY_PEM must be configured together.'
      );
    }
    return assertValidRsaKeyPair(normalizePem(envPrivRaw!), normalizePem(envPubRaw!), 'ENV_PEM');
  }

  const filePrivPath = env.JWT_PRIVATE_KEY_PATH?.trim();
  const filePubPath = env.JWT_PUBLIC_KEY_PATH?.trim();
  if (filePrivPath || filePubPath) {
    if (!filePrivPath || !filePubPath) {
      throw new JwtKeyConfigurationError(
        'JWT_KEYS_INCOMPLETE',
        'Both JWT_PRIVATE_KEY_PATH and JWT_PUBLIC_KEY_PATH must be configured together.'
      );
    }
    const privPem = readKeyFileIfSet(filePrivPath, 'JWT_PRIVATE_KEY_PATH')!;
    const pubPem = readKeyFileIfSet(filePubPath, 'JWT_PUBLIC_KEY_PATH')!;
    return assertValidRsaKeyPair(privPem, pubPem, 'FILE_PATH');
  }

  if (isPersistentJwtKeysRequired(env)) {
    throw new JwtKeyConfigurationError(
      'JWT_KEYS_MISSING',
      'Persistent RS256 JWT signing keys (JWT_PRIVATE_KEY_PEM & JWT_PUBLIC_KEY_PEM, or key paths) are required in production/strict mode.'
    );
  }

  // Non-production local development / isolated test fallback only
  if (!ephemeralWarningLogged) {
    ephemeralWarningLogged = true;
    console.warn(
      JSON.stringify({
        level: 'warn',
        event: 'JWT_EPHEMERAL_DEV_KEYS',
        message: 'Using in-memory ephemeral RS256 dev keys because persistent keys are not configured (non-production mode only).',
        ts: new Date().toISOString(),
      })
    );
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    privateKey,
    publicKey,
    source: 'EPHEMERAL_DEV',
    keyId: deriveKeyId(publicKey),
  };
}

export function getCachedRs256SigningKeys(): Rs256KeyMaterial {
  if (!cachedKeys) {
    cachedKeys = resolveRs256SigningKeys(process.env);
  }
  return cachedKeys;
}

export function validateJwtStartupConfiguration(env: NodeJS.ProcessEnv = process.env): {
  rs256Source: Rs256KeyMaterial['source'];
  rs256KeyId: string;
} {
  const keys = resolveRs256SigningKeys(env);
  if (env === process.env) {
    cachedKeys = keys;
  }
  return { rs256Source: keys.source, rs256KeyId: keys.keyId };
}

export function resetCachedRs256Keys(): void {
  cachedKeys = null;
}
