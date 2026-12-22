import { CryptoUtils } from '../../../types/src';

export interface TOTPEnrollment {
  secretKey: string;
  qrCodeUri: string;
  backupCodes: string[];
}

export class MfaService {
  private usedBackupCodes: Set<string> = new Set();
  private userSecrets: Map<string, string> = new Map();
  private userHashedBackupCodes: Map<string, Set<string>> = new Map();

  /**
   * Generates a Base32 encoded 160-bit cryptographically secure secret.
   */
  public generateSecret(length = 20): string {
    const base32Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bytes = CryptoUtils.randomBytes(length);
    let result = '';
    for (let i = 0; i < bytes.length; i++) {
      result += base32Chars[bytes[i] % 32];
    }
    return result;
  }

  /**
   * Generates cryptographically secure single-use backup recovery codes.
   */
  public generateBackupCodes(count = 5): { rawCodes: string[]; hashedCodes: string[] } {
    const rawCodes: string[] = [];
    const hashedCodes: string[] = [];

    for (let i = 0; i < count; i++) {
      const part1 = CryptoUtils.randomHex(2).toUpperCase();
      const part2 = CryptoUtils.randomHex(2).toUpperCase();
      const raw = `${part1}-${part2}`;
      const hashed = CryptoUtils.sha256(raw.replace(/-/g, ''));
      rawCodes.push(raw);
      hashedCodes.push(hashed);
    }

    return { rawCodes, hashedCodes };
  }

  /**
   * Generates a TOTP enrollment secret and backup codes for a user.
   */
  public generateEnrollment(userId: string, email: string): TOTPEnrollment {
    const secretKey = this.generateSecret(20);
    const { rawCodes, hashedCodes } = this.generateBackupCodes(5);

    this.userSecrets.set(userId, secretKey);
    this.userHashedBackupCodes.set(userId, new Set(hashedCodes));

    const qrCodeUri = `otpauth://totp/GCC-Tax-Compliance:${encodeURIComponent(email)}?secret=${secretKey}&issuer=GCCTaxPlatform`;

    return { secretKey, qrCodeUri, backupCodes: rawCodes };
  }

  /**
   * Calculates TOTP code at a specific unix timestamp using RFC 6238 HMAC-SHA1.
   */
  public computeTotpCode(secretKey: string, timeStepWindowOffset = 0): string {
    const base32Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = '';
    for (const char of secretKey.toUpperCase()) {
      const val = base32Chars.indexOf(char);
      if (val === -1) continue;
      bits += val.toString(2).padStart(5, '0');
    }

    const keyBytes = new Uint8Array(Math.floor(bits.length / 8));
    for (let i = 0; i < keyBytes.length; i++) {
      keyBytes[i] = parseInt(bits.substr(i * 8, 8), 2);
    }

    const timeStep = 30; // 30-second window
    const epoch = Math.floor(Date.now() / 1000);
    const counter = Math.floor(epoch / timeStep) + timeStepWindowOffset;

    const counterBuffer = new Uint8Array(8);
    const view = new DataView(counterBuffer.buffer);
    view.setUint32(0, Math.floor(counter / 0x100000000));
    view.setUint32(4, counter & 0xffffffff);

    const hmac = CryptoUtils.hmacSha1(keyBytes, counterBuffer);
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);

    const otp = binary % 1000000;
    return otp.toString().padStart(6, '0');
  }

  /**
   * Verifies TOTP code against a specific user's secret with time window drift tolerance (-1, 0, +1).
   */
  public verifyTotpForUser(userId: string, code: string): boolean {
    const clean = code.trim().replace(/[\s-]/g, '');
    if (!clean || clean.length < 6) return false;

    // First check if it matches a single-use backup recovery code
    const hashedAttempt = CryptoUtils.sha256(clean);
    const userBackups = this.userHashedBackupCodes.get(userId);

    if (userBackups && userBackups.has(hashedAttempt)) {
      if (this.usedBackupCodes.has(hashedAttempt)) {
        return false; // Code already used!
      }
      this.usedBackupCodes.add(hashedAttempt);
      userBackups.delete(hashedAttempt);
      return true;
    }

    const secret = this.userSecrets.get(userId);
    if (!secret) return false;

    // Check current window and +/- 1 window for network latency tolerance
    for (const offset of [0, -1, 1]) {
      const computed = this.computeTotpCode(secret, offset);
      if (computed === clean) {
        return true;
      }
    }

    return false;
  }

  /**
   * General verification helper for enrollment verification
   */
  public verifyCodeWithSecret(secretKey: string, code: string): boolean {
    const clean = code.trim().replace(/[\s-]/g, '');
    if (!clean || clean.length !== 6) return false;

    for (const offset of [0, -1, 1]) {
      const computed = this.computeTotpCode(secretKey, offset);
      if (computed === clean) {
        return true;
      }
    }

    return false;
  }
}
