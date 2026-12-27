import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { runRbacMigration } from '../modules/e2e/rbac.migration';

export type E2ERole =
  | 'SUPER_ADMIN'
  | 'COMPANY_ADMIN'
  | 'CFO'
  | 'TAX_DIRECTOR'
  | 'PRACTICE_MANAGER'
  | 'TAX_MANAGER'
  | 'SENIOR_TAX_CONSULTANT'
  | 'TAX_CONSULTANT'
  | 'FINANCE_MANAGER'
  | 'ACCOUNTANT'
  | 'COMPLIANCE_OFFICER'
  | 'AUDITOR'
  | 'CLIENT_RELATIONSHIP_MANAGER'
  | 'OPERATIONS_EXECUTIVE'
  | 'EMPLOYEE'
  | 'CLIENT_USER';

export const ROLE_PERMISSIONS_MAP: Record<E2ERole, string[]> = {
  SUPER_ADMIN: [
    'company.read', 'company.create', 'company.update', 'company.delete',
    'entity.read', 'entity.create', 'entity.update', 'entity.delete',
    'transaction.read', 'transaction.create', 'transaction.update', 'transaction.approve',
    'accounting.je.draft', 'accounting.je.post',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override', 'admin.tax_rules.manage',
    'risk.read', 'risk.evaluate', 'risk.assign', 'risk.resolve',
    'document.read', 'document.upload', 'certificates.read', 'certificates.create', 'certificates.update', 'certificates.approve', 'certificates.export', 'invoice.read', 'invoice.create',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read', 'integration.manage',
    'user.read', 'admin.users.manage', 'admin.roles.manage', 'admin.tenant.manage',
  ],
  COMPANY_ADMIN: [
    'company.read', 'company.create', 'company.update',
    'entity.read', 'entity.create', 'entity.update',
    'transaction.read', 'transaction.create', 'transaction.update', 'transaction.approve',
    'accounting.je.draft', 'accounting.je.post',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review',
    'risk.read', 'risk.evaluate', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read', 'integration.manage',
    'user.read', 'admin.users.manage', 'admin.roles.manage',
  ],
  CFO: [
    'company.read', 'entity.read', 'transaction.read', 'transaction.approve',
    'accounting.je.post',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override',
    'risk.read', 'risk.evaluate', 'risk.resolve',
    'document.read', 'invoice.read',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read',
  ],
  TAX_DIRECTOR: [
    'company.read', 'entity.read', 'entity.update', 'transaction.read', 'transaction.approve',
    'accounting.je.post',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override', 'admin.tax_rules.manage',
    'risk.read', 'risk.evaluate', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read', 'integration.manage',
  ],
  PRACTICE_MANAGER: [
    'company.read', 'company.create', 'company.update',
    'entity.read', 'entity.create', 'entity.update',
    'transaction.read', 'transaction.approve',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review',
    'risk.read', 'risk.evaluate', 'risk.assign', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read',
    'integration.read',
    'user.read',
  ],
  TAX_MANAGER: [
    'company.read', 'entity.read', 'entity.update', 'transaction.read', 'transaction.approve',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override',
    'risk.read', 'risk.evaluate', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read',
  ],
  SENIOR_TAX_CONSULTANT: [
    'company.read', 'entity.read', 'transaction.read',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override',
    'risk.read', 'risk.evaluate', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read',
    'integration.read',
  ],
  FINANCE_MANAGER: [
    'company.read', 'entity.read', 'transaction.read', 'transaction.create', 'transaction.update', 'transaction.approve',
    'accounting.je.draft', 'accounting.je.post',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review',
    'risk.read', 'risk.evaluate',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'workflow.approve', 'task.write', 'timesheet.write', 'approval.create', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read',
    'integration.read',
  ],
  ACCOUNTANT: [
    'company.read', 'entity.read',
    'transaction.read', 'transaction.create', 'transaction.update',
    'accounting.je.draft',
    'tax.read', 'tax.calculate', 'tax.precheck',
    'risk.read', 'risk.evaluate',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
    'report.read', 'report.generate',
    'integration.read',
  ],
  TAX_CONSULTANT: [
    'company.read', 'entity.read', 'transaction.read',
    'accounting.je.post',
    'tax.read', 'tax.calculate', 'tax.precheck', 'tax.review', 'tax.override',
    'risk.read', 'risk.evaluate', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.approve', 'approval.reject',
    'report.read', 'report.generate', 'report.export', 'audit.read',
    'integration.read',
  ],
  COMPLIANCE_OFFICER: [
    'company.read', 'entity.read', 'transaction.read',
    'tax.read', 'tax.precheck',
    'risk.read', 'risk.evaluate', 'risk.assign', 'risk.resolve',
    'document.read', 'document.upload', 'invoice.read',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read',
  ],
  AUDITOR: [
    'company.read', 'entity.read', 'transaction.read',
    'tax.read', 'risk.read', 'document.read', 'invoice.read', 'workflow.read',
    'report.read', 'report.generate', 'report.export', 'audit.read', 'audit.export',
    'integration.read',
  ],
  CLIENT_RELATIONSHIP_MANAGER: [
    'company.read', 'company.create', 'company.update', 'entity.read',
    'document.read', 'document.upload', 'invoice.read',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
    'report.read',
  ],
  OPERATIONS_EXECUTIVE: [
    'company.read', 'entity.read',
    'document.read', 'document.upload', 'invoice.read', 'invoice.create',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
  ],
  EMPLOYEE: [
    'transaction.read', 'document.read', 'document.upload',
    'workflow.read', 'task.write', 'timesheet.write', 'approval.create',
  ],
  CLIENT_USER: [
    'company.read', 'entity.read', 'tax.read',
    'document.read', 'invoice.read', 'report.read', 'workflow.read',
  ],
};

export const CURRENCY_DECIMALS: Record<string, number> = {
  AED: 2,
  SAR: 2,
  QAR: 2,
  USD: 2,
  BHD: 3,
  OMR: 3,
  KWD: 3,
};

export function currencyDecimals(currency: string): number {
  return CURRENCY_DECIMALS[currency.toUpperCase()] ?? 2;
}

/** Exact decimal-string to integer minor units — zero binary float multiplication drift. */
export function decimalToMinor(value: number | string, currency: string): number {
  const dp = currencyDecimals(currency);
  const raw = typeof value === 'string' ? value.trim() : String(value);
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw { statusCode: 400, code: 'VALIDATION_ERROR', message: `Invalid decimal amount: ${raw}` };
  }
  const neg = raw.startsWith('-');
  const unsigned = neg ? raw.slice(1) : raw;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const roundedFrac = fracPart.length <= dp
    ? fracPart.padEnd(dp, '0')
    : (() => {
        const keep = fracPart.slice(0, dp);
        const nextDigit = parseInt(fracPart[dp] || '0', 10);
        const base = BigInt((intPart + keep) || '0');
        const adj = nextDigit >= 5 ? base + 1n : base;
        const s = adj.toString().padStart(dp + 1, '0');
        return s.slice(s.length - dp);
      })();
  const combined = fracPart.length > dp
    ? (() => {
        const keep = fracPart.slice(0, dp);
        const nextDigit = parseInt(fracPart[dp] || '0', 10);
        const base = BigInt((intPart + keep) || '0');
        return Number(nextDigit >= 5 ? base + 1n : base);
      })()
    : Number(BigInt(intPart + roundedFrac));
  return neg ? -combined : combined;
}

export function minorToDecimalString(minor: number, currency: string): string {
  const dp = currencyDecimals(currency);
  const neg = minor < 0;
  const abs = Math.abs(Math.trunc(minor)).toString().padStart(dp + 1, '0');
  const intPart = abs.slice(0, abs.length - dp);
  const fracPart = abs.slice(abs.length - dp);
  return `${neg ? '-' : ''}${intPart}.${fracPart}`;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/** Strict enterprise password policy validator (NIST SP 800-63B / ISO 27001 aligned). */
export function validatePasswordPolicy(password: string): { valid: boolean; errors: string[] } {
  const pw = String(password || '');
  const errors: string[] = [];
  if (pw.length < 12) errors.push('Password must be at least 12 characters long.');
  if (pw.length > 128) errors.push('Password must not exceed 128 characters.');
  if (!/[a-z]/.test(pw)) errors.push('Password must contain at least one lowercase letter.');
  if (!/[A-Z]/.test(pw)) errors.push('Password must contain at least one uppercase letter.');
  if (!/\d/.test(pw)) errors.push('Password must contain at least one digit.');
  if (!/[^A-Za-z0-9]/.test(pw)) errors.push('Password must contain at least one special character.');
  return { valid: errors.length === 0, errors };
}

export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function computeMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return sha256Hex('EMPTY_MERKLE_SET');
  let level = hashes.map((h) => h.toLowerCase());
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

// Base32 RFC 4648 TOTP helper (real RFC 6238 HMAC-SHA1)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const buf = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function base32Decode(str: string): Buffer {
  const clean = str.toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(base32Secret: string, timeStepSec = 30, offsetSteps = 0): string {
  const key = base32Decode(base32Secret);
  const counter = Math.floor(Date.now() / 1000 / timeStepSec) + offsetSteps;
  const buf = Buffer.alloc(8);
  buf.writeBigInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(base32Secret: string, code: string): boolean {
  const clean = String(code || '').trim();
  if (!/^\d{6}$/.test(clean)) return false;
  for (const offset of [-1, 0, 1]) {
    const candidate = generateTotpCode(base32Secret, 30, offset);
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(clean))) {
      return true;
    }
  }
  return false;
}

const DEFAULT_COA_TEMPLATES: Array<{ code: string; nameEn: string; nameAr: string; type: string; normalBalance: string }> = [
  { code: '1000', nameEn: 'Cash & Bank Operating', nameAr: 'النقدية والبنوك', type: 'ASSET', normalBalance: 'DEBIT' },
  { code: '1100', nameEn: 'Accounts Receivable', nameAr: 'الذمم المدينة', type: 'ASSET', normalBalance: 'DEBIT' },
  { code: '1200', nameEn: 'Input VAT Recoverable', nameAr: 'ضريبة القيمة المضافة للمدخلات', type: 'ASSET', normalBalance: 'DEBIT' },
  { code: '2000', nameEn: 'Accounts Payable', nameAr: 'الذمم الدائنة', type: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '2100', nameEn: 'Output VAT Payable', nameAr: 'ضريبة القيمة المضافة للمخرجات', type: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '2150', nameEn: 'Withholding Tax Payable', nameAr: 'ضريبة الاستقطاع المستحقة', type: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '3000', nameEn: 'Share Capital', nameAr: 'رأس المال', type: 'EQUITY', normalBalance: 'CREDIT' },
  { code: '3100', nameEn: 'Retained Earnings', nameAr: 'الأرباح المبقاة', type: 'EQUITY', normalBalance: 'CREDIT' },
  { code: '4000', nameEn: 'Operating Revenue', nameAr: 'الإيرادات التشغيلية', type: 'REVENUE', normalBalance: 'CREDIT' },
  { code: '5000', nameEn: 'Cost of Services', nameAr: 'تكلفة الخدمات', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '6100', nameEn: 'Professional & Consulting Fees', nameAr: 'الأتعاب المهنية والاستشارية', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '6200', nameEn: 'Cloud & IT Infrastructure', nameAr: 'البنية التحتية السحابية', type: 'EXPENSE', normalBalance: 'DEBIT' },
];

export const SEEDED_TENANT_A = 'a0000000-0000-0000-0000-000000000001';
export const SEEDED_TENANT_B = 'a0000000-0000-0000-0000-000000000002';
export const SEEDED_ENTITY_AE = 'ent-ae-gcc-001';
export const SEEDED_ENTITY_SA = 'ent-sa-gcc-001';
export const SEEDED_ENTITY_B = 'ent-ae-comp-001';

export class SqlitePlatformStore {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;
  public readonly vaultBaseDir: string;
  private static instance: SqlitePlatformStore | null = null;

  private getVaultKey(): Buffer | null {
    const raw = process.env.VAULT_ENCRYPTION_KEY?.trim();
    if (!raw) return null;
    // Strict 256-bit key validation: accept exact 64-character hexadecimal only (never hash weak strings).
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      const key = Buffer.from(raw, 'hex');
      // Reject trivial low-entropy placeholders (e.g. 0000... or repeated 1-4 byte patterns)
      if (new Set(key).size < 8) {
        throw {
          statusCode: 500,
          code: 'VAULT_KEY_INVALID',
          message: 'VAULT_ENCRYPTION_KEY is too weak (low entropy). Supply a cryptographically random 32-byte hex key.',
        };
      }
      return key;
    }
    throw {
      statusCode: 500,
      code: 'VAULT_KEY_INVALID',
      message: 'VAULT_ENCRYPTION_KEY must be a 64-character hexadecimal string representing 32 bytes (256 bits).',
    };
  }

  public isVaultEncryptionRequired(): boolean {
    return process.env.NODE_ENV === 'production' || process.env.REQUIRE_VAULT_ENCRYPTION === 'true';
  }

  public getVaultKeyStatus(): 'ENABLED' | 'UNCONFIGURED' | 'INVALID' {
    try {
      return this.getVaultKey() !== null ? 'ENABLED' : 'UNCONFIGURED';
    } catch {
      return 'INVALID';
    }
  }

  public isVaultEncryptionEnabled(): boolean {
    return this.getVaultKeyStatus() === 'ENABLED';
  }

  /**
   * Encrypts a short integration secret (such as an HMAC webhook signing secret) at rest
   * using AES-256-GCM keyed by VAULT_ENCRYPTION_KEY. Fails closed when the key is missing or invalid.
   */
  public encryptSecret(plaintext: string): string {
    const key = this.getVaultKey();
    if (!key) {
      throw {
        statusCode: 500,
        code: 'VAULT_KEY_REQUIRED',
        message: 'VAULT_ENCRYPTION_KEY is required to securely store integration secrets.',
      };
    }
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  /**
   * Decrypts an integration secret previously stored by encryptSecret().
   * Returns null if ciphertext is empty; throws if malformed or authentication tag fails.
   */
  public decryptSecret(ciphertext: string | null | undefined): string | null {
    if (!ciphertext) return null;
    if (!ciphertext.startsWith('enc:v1:')) {
      throw {
        statusCode: 500,
        code: 'SECRET_FORMAT_INVALID',
        message: 'Stored integration secret has an unsupported encryption format.',
      };
    }
    const key = this.getVaultKey();
    if (!key) {
      throw {
        statusCode: 500,
        code: 'VAULT_KEY_REQUIRED',
        message: 'VAULT_ENCRYPTION_KEY is required to decrypt integration secrets.',
      };
    }
    const parts = ciphertext.split(':');
    if (parts.length !== 5) {
      throw {
        statusCode: 500,
        code: 'SECRET_FORMAT_INVALID',
        message: 'Stored integration secret envelope is malformed.',
      };
    }
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const data = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  }

  constructor(customDbPath?: string, customVaultDir?: string) {
    const defaultDataDir = path.resolve(process.cwd(), 'data');
    this.dbPath = customDbPath || process.env.SQLITE_DB_PATH || path.join(defaultDataDir, 'gcc-tax-platform.db');
    this.vaultBaseDir = path.resolve(customVaultDir || path.join(path.dirname(this.dbPath), 'vault'));

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    fs.mkdirSync(this.vaultBaseDir, { recursive: true });

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.initSchema();
    this.runEnterpriseMigrations();
    this.seedIfEmpty();
    this.seedEnterpriseCatalogIfEmpty();
    this.ensureCanonicalDemoPersonasSeeded();
  }

  public static getInstance(): SqlitePlatformStore {
    if (!SqlitePlatformStore.instance) {
      SqlitePlatformStore.instance = new SqlitePlatformStore();
    }
    return SqlitePlatformStore.instance;
  }

  private hasColumn(table: string, column: string): boolean {
    const cols = this.db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
    return cols.some((c) => c.name === column);
  }

  private runEnterpriseMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        description TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_refresh_tokens (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        family_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        replaced_by_hash TEXT,
        role_code TEXT NOT NULL,
        is_revoked INTEGER NOT NULL DEFAULT 0,
        issued_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_exchange_rates (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        base_currency TEXT NOT NULL,
        quote_currency TEXT NOT NULL,
        rate TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        source TEXT NOT NULL,
        created_by TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, base_currency, quote_currency, effective_date)
      );

      CREATE TABLE IF NOT EXISTS e2e_tax_rules (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        rule_id TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        tax_type TEXT NOT NULL,
        version TEXT NOT NULL,
        rate REAL NOT NULL DEFAULT 0,
        title TEXT NOT NULL,
        official_source TEXT NOT NULL,
        statutory_citation TEXT NOT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT,
        approval_status TEXT NOT NULL DEFAULT 'DRAFT',
        certification_status TEXT NOT NULL DEFAULT 'PENDING_LEGAL_SME_REVIEW',
        review_date TEXT,
        test_vector_json TEXT NOT NULL DEFAULT '[]',
        created_by TEXT NOT NULL,
        approved_by TEXT,
        approved_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(rule_id, version)
      );

      CREATE TABLE IF NOT EXISTS e2e_compliance_obligations (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        jurisdiction TEXT NOT NULL,
        tax_type TEXT NOT NULL,
        obligation_name TEXT NOT NULL,
        period_code TEXT NOT NULL,
        due_date TEXT NOT NULL,
        payment_due_date TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING',
        assigned_to TEXT,
        filing_reference TEXT,
        evidence_document_id TEXT,
        payment_reference TEXT,
        payment_amount_minor INTEGER,
        currency TEXT,
        payment_reconciled_at TEXT,
        exception_note TEXT,
        escalated_at TEXT,
        created_by TEXT NOT NULL,
        approved_by TEXT,
        approved_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_document_versions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        document_id TEXT NOT NULL REFERENCES e2e_documents(id),
        version_number INTEGER NOT NULL,
        file_name TEXT NOT NULL,
        sha256_hash TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        encrypted INTEGER NOT NULL DEFAULT 0,
        encryption_iv TEXT,
        encryption_tag TEXT,
        uploaded_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        UNIQUE(document_id, version_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_idempotency_keys (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        scope TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        response_status INTEGER NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, scope, idempotency_key)
      );

      CREATE TABLE IF NOT EXISTS e2e_rag_sources (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        source_code TEXT NOT NULL UNIQUE,
        jurisdiction TEXT NOT NULL,
        title TEXT NOT NULL,
        official_reference TEXT NOT NULL,
        source_type TEXT NOT NULL,
        verification_status TEXT NOT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT,
        sha256_hash TEXT NOT NULL,
        created_by TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_rag_chunks (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        source_id TEXT NOT NULL REFERENCES e2e_rag_sources(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        content_text TEXT NOT NULL,
        tokens_json TEXT NOT NULL,
        token_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE(source_id, chunk_index)
      );
    `);

    const docColumns: Array<[string, string]> = [
      ['version', 'INTEGER NOT NULL DEFAULT 1'],
      ['retention_until', 'TEXT'],
      ['legal_hold', 'INTEGER NOT NULL DEFAULT 0'],
      ['legal_hold_reason', 'TEXT'],
      ['encrypted', 'INTEGER NOT NULL DEFAULT 0'],
      ['encryption_iv', 'TEXT'],
      ['encryption_tag', 'TEXT'],
      ['malware_scan_status', "TEXT NOT NULL DEFAULT 'NOT_SCANNED'"],
    ];
    for (const [col, def] of docColumns) {
      if (!this.hasColumn('e2e_documents', col)) {
        this.db.exec(`ALTER TABLE e2e_documents ADD COLUMN ${col} ${def};`);
      }
    }

    if (!this.hasColumn('e2e_accounting_periods', 'locked_by')) {
      this.db.exec(`ALTER TABLE e2e_accounting_periods ADD COLUMN locked_by TEXT;`);
    }
    if (!this.hasColumn('e2e_accounting_periods', 'locked_at')) {
      this.db.exec(`ALTER TABLE e2e_accounting_periods ADD COLUMN locked_at TEXT;`);
    }
    if (!this.hasColumn('e2e_journal_entries', 'idempotency_key')) {
      this.db.exec(`ALTER TABLE e2e_journal_entries ADD COLUMN idempotency_key TEXT;`);
    }
    if (!this.hasColumn('e2e_refresh_tokens', 'access_token_hash')) {
      this.db.exec(`ALTER TABLE e2e_refresh_tokens ADD COLUMN access_token_hash TEXT;`);
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS e2e_tenant_plugin_installations (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        plugin_id TEXT NOT NULL,
        plugin_version TEXT,
        status TEXT NOT NULL DEFAULT 'CONFIGURED',
        config_json TEXT NOT NULL DEFAULT '{}',
        webhook_secret_hash TEXT,
        webhook_secret_encrypted TEXT,
        webhook_secret_fingerprint TEXT,
        last_sync_at TEXT,
        last_health_check_at TEXT,
        last_health_status TEXT NOT NULL DEFAULT 'UNKNOWN',
        last_error_message TEXT,
        installed_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, plugin_id)
      );

      CREATE TABLE IF NOT EXISTS e2e_integration_sync_logs (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        plugin_id TEXT NOT NULL,
        legal_entity_id TEXT,
        jurisdiction TEXT NOT NULL,
        system_type TEXT NOT NULL,
        mode TEXT NOT NULL,
        status TEXT NOT NULL,
        records_received INTEGER NOT NULL DEFAULT 0,
        records_validated INTEGER NOT NULL DEFAULT 0,
        records_rejected INTEGER NOT NULL DEFAULT 0,
        validation_errors_json TEXT NOT NULL DEFAULT '[]',
        tax_prechecks_completed INTEGER NOT NULL DEFAULT 0,
        tax_prechecks_failed INTEGER NOT NULL DEFAULT 0,
        audit_hash TEXT NOT NULL,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        payload_summary_json TEXT NOT NULL DEFAULT '[]',
        idempotency_key TEXT,
        correlation_id TEXT,
        error_message TEXT,
        source_ip TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_branches (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        branch_code TEXT NOT NULL,
        name_en TEXT NOT NULL,
        name_ar TEXT,
        country_code TEXT NOT NULL,
        city TEXT,
        address TEXT,
        license_number TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL,
        updated_at TEXT,
        UNIQUE(tenant_id, branch_code)
      );

      CREATE TABLE IF NOT EXISTS e2e_departments (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT REFERENCES e2e_legal_entities(id),
        branch_id TEXT REFERENCES e2e_branches(id),
        department_code TEXT NOT NULL,
        name_en TEXT NOT NULL,
        name_ar TEXT,
        head_user_id TEXT REFERENCES e2e_users(id),
        cost_center TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL,
        updated_at TEXT,
        UNIQUE(tenant_id, department_code)
      );

      CREATE TABLE IF NOT EXISTS e2e_organization_invitations (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        email TEXT NOT NULL,
        full_name TEXT,
        role_code TEXT NOT NULL,
        jurisdiction_code TEXT NOT NULL DEFAULT 'ALL',
        scope_type TEXT NOT NULL DEFAULT 'ALL_TENANT',
        scope_id TEXT,
        token_hash TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'PENDING',
        invited_by TEXT NOT NULL REFERENCES e2e_users(id),
        expires_at TEXT NOT NULL,
        accepted_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_refresh_family ON e2e_refresh_tokens(family_id);
      CREATE INDEX IF NOT EXISTS idx_refresh_access_hash ON e2e_refresh_tokens(access_token_hash);
      CREATE INDEX IF NOT EXISTS idx_tax_rules_lookup ON e2e_tax_rules(jurisdiction, tax_type, approval_status, effective_from);
      CREATE INDEX IF NOT EXISTS idx_compliance_tenant_due ON e2e_compliance_obligations(tenant_id, due_date, status);
      CREATE INDEX IF NOT EXISTS idx_rag_sources_jur ON e2e_rag_sources(jurisdiction, effective_from);
      CREATE INDEX IF NOT EXISTS idx_e2e_tx_tenant ON e2e_transactions(tenant_id, legal_entity_id, status);
      CREATE INDEX IF NOT EXISTS idx_e2e_je_tenant ON e2e_journal_entries(tenant_id, legal_entity_id, status);
      CREATE INDEX IF NOT EXISTS idx_plugin_install_tenant ON e2e_tenant_plugin_installations(tenant_id, status);
      CREATE INDEX IF NOT EXISTS idx_integration_sync_tenant ON e2e_integration_sync_logs(tenant_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_branches_tenant_entity ON e2e_branches(tenant_id, legal_entity_id, status);
      CREATE INDEX IF NOT EXISTS idx_departments_tenant_entity ON e2e_departments(tenant_id, legal_entity_id, status);
      CREATE INDEX IF NOT EXISTS idx_org_invites_tenant_email ON e2e_organization_invitations(tenant_id, email, status);
    `);

    const pluginInstallColumns: Array<[string, string]> = [
      ['plugin_version', 'TEXT'],
      ['webhook_secret_encrypted', 'TEXT'],
      ['webhook_secret_fingerprint', 'TEXT'],
      ['last_health_check_at', 'TEXT'],
      ['last_health_status', "TEXT NOT NULL DEFAULT 'UNKNOWN'"],
      ['last_error_message', 'TEXT'],
    ];
    for (const [col, def] of pluginInstallColumns) {
      if (!this.hasColumn('e2e_tenant_plugin_installations', col)) {
        this.db.exec(`ALTER TABLE e2e_tenant_plugin_installations ADD COLUMN ${col} ${def};`);
      }
    }

    const syncLogColumns: Array<[string, string]> = [
      ['records_rejected', 'INTEGER NOT NULL DEFAULT 0'],
      ['validation_errors_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['idempotency_key', 'TEXT'],
      ['correlation_id', 'TEXT'],
      ['error_message', 'TEXT'],
      ['source_ip', 'TEXT'],
    ];
    for (const [col, def] of syncLogColumns) {
      if (!this.hasColumn('e2e_integration_sync_logs', col)) {
        this.db.exec(`ALTER TABLE e2e_integration_sync_logs ADD COLUMN ${col} ${def};`);
      }
    }
    this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_integration_sync_idempotency
      ON e2e_integration_sync_logs(tenant_id, plugin_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_integration_sync_plugin_status
      ON e2e_integration_sync_logs(tenant_id, plugin_id, status, created_at);
    `);

    const tenantColumns: Array<[string, string]> = [
      ['operating_model', "TEXT NOT NULL DEFAULT 'SELF_SERVICE_CORPORATE'"],
      ['primary_country', "TEXT NOT NULL DEFAULT 'AE'"],
      ['default_currency', "TEXT NOT NULL DEFAULT 'AED'"],
      ['timezone', "TEXT NOT NULL DEFAULT 'Asia/Dubai'"],
      ['default_locale', "TEXT NOT NULL DEFAULT 'en'"],
      ['subscription_tier', "TEXT NOT NULL DEFAULT 'ENTERPRISE'"],
      ['contact_email', 'TEXT'],
      ['website', 'TEXT'],
      ['updated_at', 'TEXT'],
      ['suspended_at', 'TEXT'],
      ['suspension_reason', 'TEXT'],
    ];
    for (const [col, def] of tenantColumns) {
      if (!this.hasColumn('e2e_tenants', col)) {
        this.db.exec(`ALTER TABLE e2e_tenants ADD COLUMN ${col} ${def};`);
      }
    }

    const companyColumns: Array<[string, string]> = [
      ['parent_company_id', 'TEXT'],
      ['status', "TEXT NOT NULL DEFAULT 'ACTIVE'"],
      ['updated_at', 'TEXT'],
    ];
    for (const [col, def] of companyColumns) {
      if (!this.hasColumn('e2e_companies', col)) {
        this.db.exec(`ALTER TABLE e2e_companies ADD COLUMN ${col} ${def};`);
      }
    }

    const entityColumns: Array<[string, string]> = [
      ['parent_entity_id', 'TEXT'],
      ['entity_type', "TEXT NOT NULL DEFAULT 'SUBSIDIARY'"],
      ['legal_name_ar', 'TEXT'],
      ['updated_at', 'TEXT'],
    ];
    for (const [col, def] of entityColumns) {
      if (!this.hasColumn('e2e_legal_entities', col)) {
        this.db.exec(`ALTER TABLE e2e_legal_entities ADD COLUMN ${col} ${def};`);
      }
    }

    const now = new Date().toISOString();
    const recordMig = this.db.prepare(`INSERT OR IGNORE INTO schema_migrations (version, description, applied_at) VALUES (?, ?, ?)`);
    recordMig.run('001_core_e2e', 'Initial durable SQLite WAL schema with immutable audit triggers', now);
    recordMig.run('002_wave_bcd_governance', 'Refresh tokens, 6-GCC rule governance, compliance obligations, document versioning/legal hold, idempotency keys, FX rates, hybrid RAG', now);
    recordMig.run('003_plugin_manager_and_session_linkage', 'Plugin Manager tenant installations, sync audit logs, and refresh-to-access session linkage', now);
    recordMig.run('004_multi_tenant_org_management', 'Organization settings, operating model, suspension, company/entity hierarchies, branches, departments, and invitations', now);

    // 005: Enterprise Operations Modules (Password Reset, Client Operations, Regulatory Intelligence, Notifications, Workflow Assignment/Escalation)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS e2e_password_reset_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_clients (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        client_code TEXT NOT NULL,
        legal_name_en TEXT NOT NULL,
        legal_name_ar TEXT,
        country_code TEXT NOT NULL,
        tax_registration_number TEXT,
        industry_sector TEXT,
        primary_contact_name TEXT,
        primary_contact_email TEXT,
        lifecycle_stage TEXT NOT NULL DEFAULT 'ONBOARDING',
        risk_tier TEXT NOT NULL DEFAULT 'LOW',
        assigned_manager_id TEXT REFERENCES e2e_users(id),
        service_scope_json TEXT NOT NULL DEFAULT '[]',
        notes TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, client_code)
      );

      CREATE TABLE IF NOT EXISTS e2e_client_cases (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        client_id TEXT NOT NULL REFERENCES e2e_clients(id),
        case_number TEXT NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'NORMAL',
        status TEXT NOT NULL DEFAULT 'OPEN',
        assigned_to_user_id TEXT REFERENCES e2e_users(id),
        due_date TEXT,
        resolution_note TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, case_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_client_kyc (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        client_id TEXT NOT NULL REFERENCES e2e_clients(id),
        country_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        risk_rating TEXT NOT NULL DEFAULT 'LOW',
        checklist_json TEXT NOT NULL DEFAULT '[]',
        ubo_info_json TEXT NOT NULL DEFAULT '[]',
        assigned_reviewer_id TEXT REFERENCES e2e_users(id),
        reviewed_by TEXT REFERENCES e2e_users(id),
        review_decision_note TEXT,
        reviewed_at TEXT,
        expires_at TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, client_id)
      );

      CREATE TABLE IF NOT EXISTS e2e_engagements (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        client_id TEXT NOT NULL REFERENCES e2e_clients(id),
        legal_entity_id TEXT REFERENCES e2e_legal_entities(id),
        engagement_number TEXT NOT NULL,
        title TEXT NOT NULL,
        engagement_type TEXT NOT NULL,
        country_code TEXT NOT NULL,
        tax_scope_json TEXT NOT NULL DEFAULT '[]',
        service_description TEXT,
        fee_structure TEXT NOT NULL DEFAULT 'FIXED',
        budget_minor INTEGER NOT NULL DEFAULT 0,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        partner_id TEXT REFERENCES e2e_users(id),
        manager_id TEXT REFERENCES e2e_users(id),
        specialist_ids_json TEXT NOT NULL DEFAULT '[]',
        start_date TEXT,
        end_date TEXT,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        deliverables_json TEXT NOT NULL DEFAULT '[]',
        milestones_json TEXT NOT NULL DEFAULT '[]',
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, engagement_number)
      );

      CREATE INDEX IF NOT EXISTS idx_e2e_client_kyc_tenant ON e2e_client_kyc(tenant_id, client_id);
      CREATE INDEX IF NOT EXISTS idx_e2e_engagements_tenant ON e2e_engagements(tenant_id, client_id, status);

      CREATE TABLE IF NOT EXISTS e2e_tasks (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        client_id TEXT REFERENCES e2e_clients(id),
        engagement_id TEXT REFERENCES e2e_engagements(id),
        legal_entity_id TEXT REFERENCES e2e_legal_entities(id),
        title TEXT NOT NULL,
        description TEXT,
        category TEXT NOT NULL DEFAULT 'TAX_COMPLIANCE',
        priority TEXT NOT NULL DEFAULT 'NORMAL',
        status TEXT NOT NULL DEFAULT 'OPEN',
        assigned_to_user_id TEXT REFERENCES e2e_users(id),
        due_date TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_timesheets (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        client_id TEXT REFERENCES e2e_clients(id),
        engagement_id TEXT REFERENCES e2e_engagements(id),
        task_id TEXT REFERENCES e2e_tasks(id),
        work_date TEXT NOT NULL,
        minutes INTEGER NOT NULL,
        billable INTEGER NOT NULL DEFAULT 1,
        category TEXT NOT NULL DEFAULT 'TAX_FILING',
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        submitted_at TEXT,
        reviewed_by TEXT REFERENCES e2e_users(id),
        review_note TEXT,
        reviewed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_e2e_tasks_tenant ON e2e_tasks(tenant_id, engagement_id, status);
      CREATE INDEX IF NOT EXISTS idx_e2e_timesheets_tenant ON e2e_timesheets(tenant_id, user_id, status);

      CREATE TABLE IF NOT EXISTS e2e_tax_assessments (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        engagement_id TEXT REFERENCES e2e_engagements(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        country_code TEXT NOT NULL,
        tax_type TEXT NOT NULL,
        tax_period TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        input_snapshot_json TEXT NOT NULL DEFAULT '{}',
        calculation_result_json TEXT NOT NULL DEFAULT '{}',
        rule_version TEXT,
        engine_version TEXT NOT NULL DEFAULT 'GCC-TAX-ENGINE-v1.0',
        evidence_document_ids_json TEXT NOT NULL DEFAULT '[]',
        compliance_obligation_id TEXT REFERENCES e2e_compliance_obligations(id),
        filing_reference TEXT,
        authority_ack_ref TEXT,
        filing_outcome TEXT,
        calculated_by TEXT REFERENCES e2e_users(id),
        calculated_at TEXT,
        reviewed_by TEXT REFERENCES e2e_users(id),
        approved_by TEXT REFERENCES e2e_users(id),
        approval_note TEXT,
        approved_at TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_e2e_tax_assessments_tenant ON e2e_tax_assessments(tenant_id, legal_entity_id, status);

      CREATE TABLE IF NOT EXISTS e2e_consultancy_invoices (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        client_id TEXT NOT NULL REFERENCES e2e_clients(id),
        engagement_id TEXT REFERENCES e2e_engagements(id),
        invoice_number TEXT NOT NULL,
        fee_structure TEXT NOT NULL DEFAULT 'FIXED',
        description TEXT NOT NULL,
        subtotal_minor INTEGER NOT NULL,
        tax_minor INTEGER NOT NULL DEFAULT 0,
        total_minor INTEGER NOT NULL,
        paid_minor INTEGER NOT NULL DEFAULT 0,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        status TEXT NOT NULL DEFAULT 'DRAFT',
        due_date TEXT,
        issued_at TEXT,
        journal_entry_id TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, invoice_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_consultancy_receipts (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        invoice_id TEXT NOT NULL REFERENCES e2e_consultancy_invoices(id),
        receipt_number TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
        payment_reference TEXT NOT NULL,
        reconciled INTEGER NOT NULL DEFAULT 0,
        reconciled_at TEXT,
        journal_entry_id TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, receipt_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_ap_vendors (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        vendor_code TEXT NOT NULL,
        vendor_name TEXT NOT NULL,
        country_code TEXT NOT NULL DEFAULT 'AE',
        tax_number TEXT,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, vendor_code)
      );

      CREATE TABLE IF NOT EXISTS e2e_ap_bills (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        vendor_id TEXT NOT NULL REFERENCES e2e_ap_vendors(id),
        bill_number TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        tax_minor INTEGER NOT NULL DEFAULT 0,
        total_minor INTEGER NOT NULL,
        paid_minor INTEGER NOT NULL DEFAULT 0,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        status TEXT NOT NULL DEFAULT 'DRAFT',
        due_date TEXT,
        approved_by TEXT REFERENCES e2e_users(id),
        approved_at TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, vendor_id, bill_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_bank_accounts (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        account_name TEXT NOT NULL,
        bank_name TEXT NOT NULL,
        iban TEXT NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        balance_minor INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_bank_transactions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        bank_account_id TEXT NOT NULL REFERENCES e2e_bank_accounts(id),
        tx_date TEXT NOT NULL,
        direction TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        reference TEXT NOT NULL,
        description TEXT,
        matched_receipt_id TEXT REFERENCES e2e_consultancy_receipts(id),
        matched_bill_id TEXT REFERENCES e2e_ap_bills(id),
        reconciled INTEGER NOT NULL DEFAULT 0,
        reconciled_by TEXT REFERENCES e2e_users(id),
        reconciled_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_e2e_consultancy_inv_tenant ON e2e_consultancy_invoices(tenant_id, client_id, status);
      CREATE INDEX IF NOT EXISTS idx_e2e_bank_tx_tenant ON e2e_bank_transactions(tenant_id, bank_account_id, reconciled);

      CREATE TABLE IF NOT EXISTS e2e_consultancy_credit_notes (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        invoice_id TEXT NOT NULL REFERENCES e2e_consultancy_invoices(id),
        credit_note_number TEXT NOT NULL UNIQUE,
        amount_minor INTEGER NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        reason TEXT NOT NULL,
        journal_entry_id TEXT,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_saas_subscriptions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL UNIQUE REFERENCES e2e_tenants(id),
        plan_code TEXT NOT NULL DEFAULT 'STARTER',
        billing_cycle TEXT NOT NULL DEFAULT 'MONTHLY',
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        seat_limit INTEGER NOT NULL DEFAULT 5,
        storage_limit_mb INTEGER NOT NULL DEFAULT 1024,
        price_minor INTEGER NOT NULL DEFAULT 0,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        current_period_start TEXT NOT NULL,
        current_period_end TEXT NOT NULL,
        cancelled_at TEXT,
        updated_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_saas_invoices (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        subscription_id TEXT NOT NULL REFERENCES e2e_saas_subscriptions(id),
        invoice_number TEXT NOT NULL UNIQUE,
        plan_code TEXT NOT NULL,
        billing_cycle TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'AED',
        status TEXT NOT NULL DEFAULT 'ISSUED',
        payment_reference TEXT,
        payment_provider TEXT,
        paid_at TEXT,
        due_date TEXT NOT NULL,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_regulatory_sources (
        id TEXT PRIMARY KEY,
        source_code TEXT NOT NULL UNIQUE,
        authority_name TEXT NOT NULL,
        country_code TEXT NOT NULL,
        tax_area TEXT NOT NULL,
        decree_number TEXT NOT NULL,
        gazette_url TEXT NOT NULL,
        publication_date TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        version TEXT NOT NULL,
        previous_version TEXT,
        summary_en TEXT NOT NULL,
        summary_ar TEXT,
        content_hash TEXT NOT NULL,
        provenance_status TEXT NOT NULL DEFAULT 'UNVERIFIED_EXTERNAL',
        review_status TEXT NOT NULL DEFAULT 'DETECTED',
        created_by TEXT,
        reviewed_by TEXT,
        reviewed_at TEXT,
        approved_by TEXT,
        approved_at TEXT,
        published_at TEXT,
        linked_rule_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_regulatory_assessments (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        source_id TEXT NOT NULL REFERENCES e2e_regulatory_sources(id),
        country_code TEXT NOT NULL,
        tax_area TEXT NOT NULL,
        affected_entity_count INTEGER NOT NULL DEFAULT 0,
        affected_rule_ids_json TEXT NOT NULL DEFAULT '[]',
        key_changes_json TEXT NOT NULL DEFAULT '[]',
        impact_summary TEXT NOT NULL,
        action_items_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'ANALYSED',
        assessed_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_notifications (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        recipient_user_id TEXT NOT NULL,
        category TEXT NOT NULL,
        urgency TEXT NOT NULL DEFAULT 'NORMAL',
        title_en TEXT NOT NULL,
        title_ar TEXT,
        message_en TEXT NOT NULL,
        message_ar TEXT,
        deep_link TEXT,
        channels_json TEXT NOT NULL DEFAULT '["IN_APP"]',
        template_code TEXT,
        idempotency_key TEXT,
        status TEXT NOT NULL DEFAULT 'QUEUED',
        delivery_attempts INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 3,
        last_error TEXT,
        is_read INTEGER NOT NULL DEFAULT 0,
        read_at TEXT,
        delivered_at TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, idempotency_key)
      );

      CREATE TABLE IF NOT EXISTS e2e_notification_preferences (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        channels_json TEXT NOT NULL,
        category_subscriptions_json TEXT NOT NULL,
        quiet_hours_json TEXT NOT NULL,
        min_urgency TEXT NOT NULL DEFAULT 'LOW',
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_pw_reset_user ON e2e_password_reset_tokens(user_id, expires_at);
      CREATE INDEX IF NOT EXISTS idx_clients_tenant_stage ON e2e_clients(tenant_id, lifecycle_stage, country_code);
      CREATE INDEX IF NOT EXISTS idx_client_cases_tenant_status ON e2e_client_cases(tenant_id, client_id, status);
      CREATE INDEX IF NOT EXISTS idx_reg_sources_country_status ON e2e_regulatory_sources(country_code, review_status);
      CREATE INDEX IF NOT EXISTS idx_reg_assess_tenant ON e2e_regulatory_assessments(tenant_id, source_id);
      CREATE INDEX IF NOT EXISTS idx_notif_tenant_user_read ON e2e_notifications(tenant_id, recipient_user_id, is_read, created_at);
    `);

    const wfColumns: Array<[string, string]> = [
      ['assigned_to_user_id', 'TEXT'],
      ['escalated_at', 'TEXT'],
      ['escalation_reason', 'TEXT'],
      ['updated_at', 'TEXT'],
    ];
    for (const [col, def] of wfColumns) {
      if (!this.hasColumn('e2e_workflows', col)) {
        this.db.exec(`ALTER TABLE e2e_workflows ADD COLUMN ${col} ${def};`);
      }
    }

    const userColumns: Array<[string, string]> = [
      ['must_change_password', 'INTEGER NOT NULL DEFAULT 0'],
      ['password_changed_at', 'TEXT'],
    ];
    for (const [col, def] of userColumns) {
      if (!this.hasColumn('e2e_users', col)) {
        this.db.exec(`ALTER TABLE e2e_users ADD COLUMN ${col} ${def};`);
      }
    }

    recordMig.run('005_enterprise_operations_modules', 'Password reset tokens, client operations, regulatory intelligence, idempotent notifications, and workflow assignment/escalation', now);

    // 006: Global Platform Super Admin + 6 GCC country role catalogues + module/subscription entitlements
    runRbacMigration(this.db);
  }

  private tokenize(text: string): string[] {
    return String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);
  }

  private computeTermFreq(tokens: string[]): Record<string, number> {
    const tf: Record<string, number> = {};
    for (const tok of tokens) {
      tf[tok] = (tf[tok] || 0) + 1;
    }
    return tf;
  }

  private seedEnterpriseCatalogIfEmpty(): void {
    const now = '2026-01-01T00:00:00.000Z';

    // 1. Seed 6-GCC Tax Rule Governance Matrix (never falsely certifies unverified jurisdictions)
    const ruleCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_tax_rules`).get() as { cnt: number }).cnt;
    if (ruleCnt === 0) {
      const insRule = this.db.prepare(
        `INSERT INTO e2e_tax_rules (
          id, tenant_id, rule_id, jurisdiction, tax_type, version, rate, title, official_source,
          statutory_citation, effective_from, effective_to, approval_status, certification_status,
          review_date, test_vector_json, created_by, approved_by, approved_at, created_at
        ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 'system-author', ?, ?, ?)`
      );
      const seedRules = [
        { id: 'rule-ae-vat-std', ruleId: 'AE-FTA-VAT-STD-01', jur: 'AE', type: 'VAT', ver: '2026.2', rate: 5, title: 'UAE Standard Domestic VAT (5%)', source: 'Federal Tax Authority (UAE)', citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 3', eff: '2018-01-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [{ input: 100000, expectedTax: 5000 }] },
        { id: 'rule-ae-vat-rcm', ruleId: 'AE-FTA-VAT-RCM-01', jur: 'AE', type: 'VAT', ver: '2026.2', rate: 5, title: 'UAE Reverse Charge Mechanism (Imported Services)', source: 'Federal Tax Authority (UAE)', citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 48', eff: '2018-01-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [{ input: 10000, expectedRcmVat: 500, expectedAp: 10000 }] },
        { id: 'rule-ae-vat-zero', ruleId: 'AE-FTA-VAT-ZERO-01', jur: 'AE', type: 'VAT', ver: '2026.2', rate: 0, title: 'UAE Zero-Rated Qualifying Exports', source: 'Federal Tax Authority (UAE)', citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 45', eff: '2018-01-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [{ input: 50000, expectedTax: 0 }] },
        { id: 'rule-ae-vat-exempt', ruleId: 'AE-FTA-VAT-EXEMPT-01', jur: 'AE', type: 'EXEMPTION', ver: '2026.2', rate: 0, title: 'UAE Exempt Supplies', source: 'Federal Tax Authority (UAE)', citation: 'UAE Federal Decree-Law No. 8 of 2017, Art. 46', eff: '2018-01-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-ae-cit-std', ruleId: 'AE-FTA-CIT-STD-01', jur: 'AE', type: 'CIT', ver: '2026.1', rate: 9, title: 'UAE Corporate Tax (9% above AED 375k threshold)', source: 'Federal Tax Authority (UAE)', citation: 'UAE Federal Decree-Law No. 47 of 2022, Art. 3', eff: '2023-06-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-sa-vat-std', ruleId: 'SA-ZATCA-VAT-STD15-01', jur: 'SA', type: 'VAT', ver: '2026.1', rate: 15, title: 'KSA Standard VAT (15%)', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Unified VAT Implementing Regulations, Art. 25', eff: '2020-07-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [{ input: 10000, expectedTax: 1500 }] },
        { id: 'rule-sa-vat-rcm', ruleId: 'SA-ZATCA-VAT-IMPORT-01', jur: 'SA', type: 'VAT', ver: '2026.1', rate: 15, title: 'KSA Reverse Charge Imported Services (15%)', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Unified VAT Implementing Regulations, Art. 47', eff: '2020-07-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-sa-vat-zero', ruleId: 'SA-ZATCA-VAT-ZERO-01', jur: 'SA', type: 'VAT', ver: '2026.1', rate: 0, title: 'KSA Zero-Rated Supplies', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Unified VAT Implementing Regulations, Art. 32', eff: '2020-07-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-sa-vat-exempt', ruleId: 'SA-ZATCA-VAT-EXEMPT-01', jur: 'SA', type: 'EXEMPTION', ver: '2026.1', rate: 0, title: 'KSA Exempt Supplies', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Unified VAT Implementing Regulations, Art. 29', eff: '2020-07-01', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-sa-wht-tech', ruleId: 'SA-ZATCA-WHT-TECH05', jur: 'SA', type: 'WHT', ver: '2026.1', rate: 5, title: 'KSA WHT Technical & Consulting Services (5%)', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Income Tax Law Royal Decree M/1, Art. 68', eff: '2004-07-30', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-sa-wht-royl', ruleId: 'SA-ZATCA-WHT-ROYL15', jur: 'SA', type: 'WHT', ver: '2026.1', rate: 15, title: 'KSA WHT Royalties & IP (15%)', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Income Tax Law Royal Decree M/1, Art. 68', eff: '2004-07-30', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-sa-wht-mgmt', ruleId: 'SA-ZATCA-WHT-MGMT20', jur: 'SA', type: 'WHT', ver: '2026.1', rate: 20, title: 'KSA WHT Management Fees (20%)', source: 'ZATCA (Saudi Arabia)', citation: 'KSA Income Tax Law Royal Decree M/1, Art. 68', eff: '2004-07-30', status: 'PUBLISHED', cert: 'CERTIFIED_LAUNCH', review: '2026-06-30', vec: [] },
        { id: 'rule-qa-wht-std', ruleId: 'QA-GTA-WHT-05', jur: 'QA', type: 'WHT', ver: '2026.1-rc', rate: 5, title: 'Qatar WHT Non-Resident Services (5% - SME Review Pending)', source: 'General Tax Authority (Qatar)', citation: 'Qatar Income Tax Law No. 24 of 2018, Exec. Regs Art. 33', eff: '2019-12-12', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
        { id: 'rule-qa-vat-none', ruleId: 'QA-GTA-VAT-00', jur: 'QA', type: 'VAT', ver: '2026.1-rc', rate: 0, title: 'Qatar VAT (Not Implemented - SME Review Pending)', source: 'General Tax Authority (Qatar)', citation: 'Pending official enactment', eff: '2018-01-01', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
        { id: 'rule-bh-vat-std', ruleId: 'BH-NBR-VAT-STD10-01', jur: 'BH', type: 'VAT', ver: '2026.1-rc', rate: 10, title: 'Bahrain Standard VAT (10% - SME Review Pending)', source: 'National Bureau for Revenue (Bahrain)', citation: 'Bahrain Decree-Law No. 48 of 2018', eff: '2022-01-01', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
        { id: 'rule-om-vat-std', ruleId: 'OM-OTA-VAT-STD05-01', jur: 'OM', type: 'VAT', ver: '2026.1-rc', rate: 5, title: 'Oman Standard VAT (5% - SME Review Pending)', source: 'Oman Tax Authority', citation: 'Oman Royal Decree No. 121/2020', eff: '2021-04-16', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
        { id: 'rule-om-wht-10', ruleId: 'OM-OTA-WHT-10', jur: 'OM', type: 'WHT', ver: '2026.1-rc', rate: 10, title: 'Oman WHT Royalties/Services (10% - SME Review Pending)', source: 'Oman Tax Authority', citation: 'Oman Income Tax Law RD 28/2009', eff: '2017-02-27', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
        { id: 'rule-kw-ret-05', ruleId: 'KW-MOF-RET-05', jur: 'KW', type: 'WHT', ver: '2026.1-rc', rate: 5, title: 'Kuwait Mandatory Contract Retention (5% - SME Review Pending)', source: 'Kuwait Ministry of Finance', citation: 'Kuwait Income Tax Decree No. 3 of 1955, Art. 37', eff: '1955-01-01', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
        { id: 'rule-kw-vat-00', ruleId: 'KW-MOF-VAT-00', jur: 'KW', type: 'VAT', ver: '2026.1-rc', rate: 0, title: 'Kuwait VAT (Not Implemented - SME Review Pending)', source: 'Kuwait Ministry of Finance', citation: 'Pending official enactment', eff: '2018-01-01', status: 'PUBLISHED', cert: 'PENDING_LEGAL_SME_REVIEW', review: null, vec: [] },
      ];
      for (const r of seedRules) {
        insRule.run(
          r.id, r.ruleId, r.jur, r.type, r.ver, r.rate, r.title, r.source, r.citation, r.eff,
          r.status, r.cert, r.review, JSON.stringify(r.vec),
          r.cert === 'CERTIFIED_LAUNCH' ? 'system-sme-approver' : null,
          r.cert === 'CERTIFIED_LAUNCH' ? now : null,
          now
        );
      }
    }

    // 2. Seed baseline GCC FX reference rates (editable per tenant)
    const fxCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_exchange_rates`).get() as { cnt: number }).cnt;
    if (fxCnt === 0) {
      const insFx = this.db.prepare(
        `INSERT OR IGNORE INTO e2e_exchange_rates (id, tenant_id, base_currency, quote_currency, rate, effective_date, source, created_by, created_at)
         VALUES (?, NULL, ?, ?, ?, '2026-01-01', 'GCC_CENTRAL_BANK_PEG_REF', 'system', ?)`
      );
      const pegs: Array<[string, string, string]> = [
        ['USD', 'AED', '3.6725'], ['AED', 'USD', '0.272294'],
        ['USD', 'SAR', '3.7500'], ['SAR', 'USD', '0.266667'],
        ['USD', 'QAR', '3.6400'], ['QAR', 'USD', '0.274725'],
        ['USD', 'BHD', '0.3760'], ['BHD', 'USD', '2.659574'],
        ['USD', 'OMR', '0.3845'], ['OMR', 'USD', '2.600780'],
        ['USD', 'KWD', '0.3075'], ['KWD', 'USD', '3.252033'],
        ['GBP', 'AED', '4.6800'], ['EUR', 'AED', '4.0100'],
        ['GBP', 'SAR', '4.7800'], ['EUR', 'SAR', '4.0900'],
      ];
      pegs.forEach(([b, q, r], i) => insFx.run(`fx-peg-${i + 1}`, b, q, r, now));
    }

    // 3. Seed Official RAG Sources & Indexed Chunks (all 6 GCC jurisdictions)
    const ragCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_rag_sources`).get() as { cnt: number }).cnt;
    if (ragCnt === 0) {
      const sources = [
        {
          code: 'SRC-AE-VAT-LAW8', jur: 'AE', title: 'UAE Federal Decree-Law No. 8 of 2017 on VAT',
          ref: 'FTA Official Legislation — Articles 3, 45, 46, 48', type: 'VERIFIED_LAW', ver: 'VERIFIED', eff: '2018-01-01',
          text: 'UAE standard VAT rate is 5 percent on taxable domestic supplies of goods and services (Art. 3). Qualifying exports outside GCC implementing states and international transport are zero-rated at 0 percent (Art. 45). Exempt supplies include certain financial services and residential real estate (Art. 46). Reverse Charge Mechanism applies to imported services from non-resident suppliers where the registered recipient self-accounts for both Output VAT and recoverable Input VAT (Art. 48). Tax invoices must carry a valid 15-digit FTA TRN.',
        },
        {
          code: 'SRC-AE-CIT-LAW47', jur: 'AE', title: 'UAE Federal Decree-Law No. 47 of 2022 on Corporate Tax',
          ref: 'FTA Corporate Tax Law — Articles 3, 18, 55', type: 'VERIFIED_LAW', ver: 'VERIFIED', eff: '2023-06-01',
          text: 'UAE Corporate Tax imposes 0 percent on taxable income up to AED 375,000 and 9 percent above AED 375,000 (Art. 3). Qualifying Free Zone Persons may benefit from 0 percent on qualifying income if substance and de minimis criteria are met (Art. 18). Transfer pricing documentation including Local File and Master File applies to related-party transactions meeting statutory thresholds (Art. 55).',
        },
        {
          code: 'SRC-SA-VAT-REGS', jur: 'SA', title: 'KSA Unified VAT Implementing Regulations (ZATCA)',
          ref: 'ZATCA Regulations — Articles 25, 29, 32, 47', type: 'VERIFIED_LAW', ver: 'VERIFIED', eff: '2020-07-01',
          text: 'Saudi Arabia standard VAT rate is 15 percent on domestic taxable supplies (Art. 25) and requires ZATCA FATOORA Phase 2 UBL XML e-invoicing with valid 15-digit VAT ID beginning and ending with 3. Zero-rated exports apply under Art. 32 and exempt supplies under Art. 29. Imported services from non-residents trigger 15 percent Reverse Charge Mechanism self-accounting (Art. 47).',
        },
        {
          code: 'SRC-SA-WHT-ART68', jur: 'SA', title: 'KSA Income Tax Law Royal Decree M/1 — Withholding Tax',
          ref: 'ZATCA Income Tax Law — Article 68', type: 'VERIFIED_LAW', ver: 'VERIFIED', eff: '2004-07-30',
          text: 'Withholding tax in Saudi Arabia applies to payments made to non-residents from a source in the Kingdom: 20 percent on management fees, 15 percent on royalties and intellectual property payments, and 5 percent on technical, consulting, and international telecom services. Net payable to supplier is reduced by the tax withheld at source.',
        },
        {
          code: 'SRC-QA-LAW24-ART33', jur: 'QA', title: 'Qatar Income Tax Law No. 24 of 2018 (Pending SME Sign-off)',
          ref: 'GTA Official Gazette No. 19/2019 — Exec. Regs Art. 33', type: 'UNVERIFIED_CONTENT', ver: 'PENDING_REVIEW', eff: '2019-12-12',
          text: 'Provisional reference pending Qatar tax SME confirmation: withholding tax of 5 percent applies to gross payments for technical, management, or consultancy services and royalties paid to non-residents without a permanent establishment in Qatar. Requires Form WHT-01 and tax residency documentation.',
        },
        {
          code: 'SRC-BH-VAT-LAW48', jur: 'BH', title: 'Bahrain Decree-Law No. 48 of 2018 on VAT (Pending SME Sign-off)',
          ref: 'NBR Bahrain Legislation', type: 'UNVERIFIED_CONTENT', ver: 'PENDING_REVIEW', eff: '2022-01-01',
          text: 'Provisional reference pending Bahrain tax SME confirmation: standard VAT rate in Bahrain is 10 percent. Cross-border imported services trigger reverse charge self-accounting. No statutory withholding tax applies on management fees.',
        },
        {
          code: 'SRC-OM-VAT-RD121', jur: 'OM', title: 'Oman VAT Royal Decree 121/2020 & Income Tax RD 28/2009 (Pending SME Sign-off)',
          ref: 'Oman Tax Authority', type: 'UNVERIFIED_CONTENT', ver: 'PENDING_REVIEW', eff: '2021-04-16',
          text: 'Provisional reference pending Oman tax SME confirmation: standard VAT rate is 5 percent. Non-resident payments for royalties and qualifying technical services may incur 10 percent withholding tax subject to double tax treaty relief.',
        },
        {
          code: 'SRC-KW-DEC3-ART37', jur: 'KW', title: 'Kuwait Income Tax Decree No. 3 of 1955 (Pending SME Sign-off)',
          ref: 'Kuwait Ministry of Finance — Article 37', type: 'UNVERIFIED_CONTENT', ver: 'PENDING_REVIEW', eff: '1955-01-01',
          text: 'Provisional reference pending Kuwait tax SME confirmation: 5 percent mandatory tax retention applies to contract payments pending Ministry of Finance Tax Clearance Certificate. Kuwait does not currently levy VAT.',
        },
      ];
      for (const s of sources) {
        this.addRagSourceInternal(null, s.code, s.jur, s.title, s.ref, s.type, s.ver, s.eff, null, s.text, 'system');
      }
    }

    // 4. Seed initial persistent compliance obligations for seeded Tenant A entities
    const compCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_compliance_obligations`).get() as { cnt: number }).cnt;
    if (compCnt === 0) {
      const insComp = this.db.prepare(
        `INSERT INTO e2e_compliance_obligations (
          id, tenant_id, legal_entity_id, jurisdiction, tax_type, obligation_name, period_code,
          due_date, payment_due_date, status, assigned_to, currency, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'u-director', ?, 'system', ?, ?)`
      );
      insComp.run('cmp-obl-ae-vat-q4', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'AE', 'VAT', 'UAE FTA VAT 201 Quarterly Return (EmaraTax)', '2026-Q4', '2027-01-28', '2027-01-28', 'AED', now, now);
      insComp.run('cmp-obl-sa-vat-m10', SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'SA', 'VAT', 'KSA ZATCA Monthly VAT Return', '2026-10', '2026-11-30', '2026-11-30', 'SAR', now, now);
      insComp.run('cmp-obl-sa-wht-m10', SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'SA', 'WHT', 'KSA ZATCA Monthly Withholding Tax Return', '2026-10', '2026-11-10', '2026-11-10', 'SAR', now, now);
      insComp.run('cmp-obl-ae-cit-fy26', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'AE', 'CIT', 'UAE Corporate Tax Annual Return FY2026', 'FY2026', '2027-09-30', '2027-09-30', 'AED', now, now);
    }

    // 5. Seed initial branches & departments for multi-tenant org management (idempotent)
    const branchCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_branches`).get() as { cnt: number }).cnt;
    if (branchCnt === 0) {
      const hasAe = this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ?`).get(SEEDED_ENTITY_AE);
      const hasSa = this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ?`).get(SEEDED_ENTITY_SA);
      const hasB = this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ?`).get(SEEDED_ENTITY_B);
      const insBranch = this.db.prepare(
        `INSERT OR IGNORE INTO e2e_branches (id, tenant_id, legal_entity_id, branch_code, name_en, name_ar, country_code, city, address, license_number, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
      );
      if (hasAe) {
        insBranch.run('br-ae-dxb-hq', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'AE-DXB-HQ', 'Dubai DIFC Headquarters', 'المقر الرئيسي - مركز دبي المالي', 'AE', 'Dubai', 'Gate Village Building 4, DIFC', 'DED-DXB-4019-HQ', now, now);
        insBranch.run('br-ae-auh-01', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'AE-AUH-01', 'Abu Dhabi ADGM Office', 'مكتب أبوظبي العالمي', 'AE', 'Abu Dhabi', 'Al Maryah Island, Tower 2', 'ADGM-2026-102', now, now);
      }
      if (hasSa) {
        insBranch.run('br-sa-ruh-hq', SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'SA-RUH-HQ', 'Riyadh KAFD Operations', 'مكتب عمليات الرياض - كافد', 'SA', 'Riyadh', 'King Abdullah Financial District, Parcel 3.04', 'MISA-RUH-8821', now, now);
      }
      if (hasB) {
        insBranch.run('br-b-dxb-01', SEEDED_TENANT_B, SEEDED_ENTITY_B, 'CMP-DXB-01', 'Competitor Dubai Branch', 'فرع المنافس - دبي', 'AE', 'Dubai', 'Business Bay, Tower A', 'DED-CMP-9999', now, now);
      }
    }

    const deptCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_departments`).get() as { cnt: number }).cnt;
    if (deptCnt === 0) {
      const hasAe = this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ?`).get(SEEDED_ENTITY_AE);
      const hasSa = this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ?`).get(SEEDED_ENTITY_SA);
      const insDept = this.db.prepare(
        `INSERT OR IGNORE INTO e2e_departments (id, tenant_id, legal_entity_id, branch_id, department_code, name_en, name_ar, head_user_id, cost_center, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
      );
      if (hasAe) {
        insDept.run('dept-ae-tax', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'br-ae-dxb-hq', 'FIN-TAX', 'Tax & Regulatory Compliance', 'الضرائب والامتثال التنظيمي', 'u-director', 'CC-TAX-01', now, now);
        insDept.run('dept-ae-gl', SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'br-ae-dxb-hq', 'FIN-GL', 'Financial Accounting & GL', 'المحاسبة المالية والأستاذ العام', 'u-accountant', 'CC-FIN-01', now, now);
      }
      if (hasSa) {
        insDept.run('dept-sa-ops', SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'br-sa-ruh-hq', 'KSA-OPS', 'Saudi Finance Operations', 'العمليات المالية - السعودية', null, 'CC-KSA-01', now, now);
      }
    }

    // 4. Seed authoritative GCC Regulatory Intelligence sources (honest provenance)
    const regCnt = (this.db.prepare(`SELECT COUNT(*) AS cnt FROM e2e_regulatory_sources`).get() as { cnt: number }).cnt;
    if (regCnt === 0) {
      const insReg = this.db.prepare(
        `INSERT OR IGNORE INTO e2e_regulatory_sources (
          id, source_code, authority_name, country_code, tax_area, decree_number, gazette_url,
          publication_date, effective_date, version, previous_version, summary_en, summary_ar,
          content_hash, provenance_status, review_status, created_by, reviewed_by, reviewed_at,
          approved_by, approved_at, published_at, linked_rule_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system-ingest', ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const regSeeds = [
        {
          id: 'reg-ae-qfzp-2023', code: 'REG-AE-QFZP-2023', auth: 'Federal Tax Authority & Ministry of Finance UAE',
          country: 'AE', area: 'CIT', decree: 'Cabinet Decision No. 55 of 2023 / MD 139 of 2023',
          url: 'https://mof.gov.ae/cabinet-decision-55-2023', pub: '2023-06-01', eff: '2023-06-01',
          ver: '2.0.0', prev: '1.0.0',
          en: 'Qualifying activities and de minimis revenue thresholds for 0% Qualifying Free Zone Persons (QFZP).',
          ar: 'تحديد الأنشطة المؤهلة وقواعد الإيرادات غير المؤهلة للشخص المؤهل في المنطقة الحرة بنسبة 0%.',
          prov: 'VERIFIED_OFFICIAL_GAZETTE', status: 'PUBLISHED',
          revBy: 'system-sme-reviewer', revAt: now, appBy: 'system-sme-approver', appAt: now, pubAt: now, ruleId: 'AE-FTA-CIT-STD-01',
        },
        {
          id: 'reg-sa-einv-ph2', code: 'REG-SA-E-INV-PH2', auth: 'Zakat, Tax and Customs Authority (ZATCA)',
          country: 'SA', area: 'VAT', decree: 'ZATCA Resolution No. 01-1443 (FATOORA Phase 2)',
          url: 'https://zatca.gov.sa/e-invoicing-phase-2', pub: '2024-01-01', eff: '2024-01-01',
          ver: '2.1.0', prev: '2.0.0',
          en: 'Mandatory cryptographic clearance and reporting of B2B/B2C tax invoices via ZATCA FATOORA API.',
          ar: 'الإلزام بالربط والتكامل للمرحلة الثانية للفوترة الإلكترونية (فاتورة).',
          prov: 'VERIFIED_OFFICIAL_GAZETTE', status: 'PUBLISHED',
          revBy: 'system-sme-reviewer', revAt: now, appBy: 'system-sme-approver', appAt: now, pubAt: now, ruleId: 'SA-ZATCA-VAT-STD15-01',
        },
        {
          id: 'reg-qa-dhareeba-wht', code: 'REG-QA-DHAREEBA-WHT', auth: 'General Tax Authority (GTA Qatar)',
          country: 'QA', area: 'WHT', decree: 'GTA Circular No. 4 of 2024 (Pending Legal SME Sign-Off)',
          url: 'https://dhareeba.gov.qa/circulars-2024', pub: '2024-06-01', eff: '2024-07-01',
          ver: '1.2.0', prev: '1.1.0',
          en: 'Evidentiary requirements for treaty withholding tax exemptions under Form WHT-DTT. Pending qualified local tax SME approval.',
          ar: 'متطلبات إثبات مشددة لتطبيق الإعفاءات الضريبية للاتفاقيات الدولية لتجنب الازدواج الضريبي (بانتظار اعتماد خبير ضريبي محلي).',
          prov: 'PENDING_SME_VERIFICATION', status: 'ANALYSED',
          revBy: null, revAt: null, appBy: null, appAt: null, pubAt: null, ruleId: 'QA-GTA-WHT-05',
        },
        {
          id: 'reg-bh-nbr-vat-update', code: 'REG-BH-VAT-UPDATE', auth: 'National Bureau for Revenue (NBR Bahrain)',
          country: 'BH', area: 'VAT', decree: 'NBR Technical Guidance Update (Pending Legal SME Sign-Off)',
          url: 'https://www.nbr.gov.bh', pub: '2025-01-15', eff: '2025-03-01',
          ver: '1.1.0', prev: '1.0.0',
          en: 'Updated VAT filing schedule documentation guidance for Bahrain taxable persons. Pending qualified local tax SME approval.',
          ar: 'تحديث إرشادات الإقرارات الضريبية في مملكة البحرين (بانتظار اعتماد خبير ضريبي محلي).',
          prov: 'PENDING_SME_VERIFICATION', status: 'DETECTED',
          revBy: null, revAt: null, appBy: null, appAt: null, pubAt: null, ruleId: null,
        },
      ];
      for (const s of regSeeds) {
        insReg.run(
          s.id, s.code, s.auth, s.country, s.area, s.decree, s.url, s.pub, s.eff, s.ver, s.prev,
          s.en, s.ar, sha256Hex(`${s.code}|${s.decree}|${s.ver}|${s.en}`),
          s.prov, s.status, s.revBy, s.revAt, s.appBy, s.appAt, s.pubAt, s.ruleId, now, now
        );
      }
    }

    // Backfill operating metadata for seeded tenants only if unset
    this.db
      .prepare(`UPDATE e2e_tenants SET operating_model = 'SELF_SERVICE_CORPORATE', primary_country = 'AE', default_currency = 'AED', timezone = 'Asia/Dubai' WHERE id = ? AND updated_at IS NULL`)
      .run(SEEDED_TENANT_A);
    this.db
      .prepare(`UPDATE e2e_tenants SET operating_model = 'SELF_SERVICE_CORPORATE', primary_country = 'AE', default_currency = 'AED', timezone = 'Asia/Dubai' WHERE id = ? AND updated_at IS NULL`)
      .run(SEEDED_TENANT_B);
  }

  public addRagSourceInternal(
    tenantId: string | null,
    sourceCode: string,
    jurisdiction: string,
    title: string,
    officialReference: string,
    sourceType: string,
    verificationStatus: string,
    effectiveFrom: string,
    effectiveTo: string | null,
    contentText: string,
    createdBy: string
  ): { sourceId: string; chunkCount: number; sha256: string } {
    const sourceId = `rgs-${crypto.randomUUID()}`;
    const sha256 = sha256Hex(contentText);
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO e2e_rag_sources (
          id, tenant_id, source_code, jurisdiction, title, official_reference, source_type,
          verification_status, effective_from, effective_to, sha256_hash, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(sourceId, tenantId, sourceCode, jurisdiction.toUpperCase(), title, officialReference, sourceType, verificationStatus, effectiveFrom, effectiveTo, sha256, createdBy, now);

    // Sentence/size-aware chunking (~450 chars with overlap)
    const sentences = contentText.split(/(?<=[.!?])\s+/).filter(Boolean);
    const chunks: string[] = [];
    let current = '';
    for (const s of sentences) {
      if ((current + ' ' + s).trim().length > 480 && current.length > 0) {
        chunks.push(current.trim());
        current = s;
      } else {
        current = (current + ' ' + s).trim();
      }
    }
    if (current.trim().length > 0) chunks.push(current.trim());

    const insChunk = this.db.prepare(
      `INSERT INTO e2e_rag_chunks (id, tenant_id, source_id, chunk_index, content_text, tokens_json, token_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    chunks.forEach((chunkText, idx) => {
      const tokens = this.tokenize(chunkText);
      const tf = this.computeTermFreq(tokens);
      insChunk.run(`rgc-${crypto.randomUUID()}`, tenantId, sourceId, idx, chunkText, JSON.stringify(tf), tokens.length, now);
    });

    return { sourceId, chunkCount: chunks.length, sha256 };
  }

  /**
   * Real hybrid BM25 + cosine term-vector retrieval strictly scoped to tenant + global sources,
   * filtered by jurisdiction and effective date. Never fabricates citations.
   */
  public searchRagChunks(params: {
    tenantId: string;
    query: string;
    jurisdiction?: string;
    effectiveDate?: string;
    topK?: number;
  }): {
    results: Array<{
      sourceId: string;
      sourceCode: string;
      jurisdiction: string;
      title: string;
      officialReference: string;
      sourceType: string;
      verificationStatus: string;
      effectiveFrom: string;
      snippet: string;
      score: number;
      bm25Score: number;
      cosineScore: number;
      requiresHumanReview: boolean;
    }>;
    requiresHumanReview: boolean;
    escalationReason?: string;
  } {
    const queryTokens = this.tokenize(params.query);
    if (queryTokens.length === 0) {
      return { results: [], requiresHumanReview: true, escalationReason: 'EMPTY_QUERY' };
    }
    const qTf = this.computeTermFreq(queryTokens);
    const qNorm = Math.sqrt(Object.values(qTf).reduce((s, v) => s + v * v, 0)) || 1;
    const effDate = params.effectiveDate || new Date().toISOString().slice(0, 10);
    const jur = params.jurisdiction ? params.jurisdiction.toUpperCase() : null;

    const rows = this.db
      .prepare(
        `SELECT c.id AS chunk_id, c.content_text, c.tokens_json, c.token_count,
                s.id AS source_id, s.source_code, s.jurisdiction, s.title, s.official_reference,
                s.source_type, s.verification_status, s.effective_from, s.effective_to
         FROM e2e_rag_chunks c
         JOIN e2e_rag_sources s ON s.id = c.source_id
         WHERE (s.tenant_id IS NULL OR s.tenant_id = ?)
           AND (? IS NULL OR s.jurisdiction = ?)
           AND s.effective_from <= ?
           AND (s.effective_to IS NULL OR s.effective_to >= ?)`
      )
      .all(params.tenantId, jur, jur, effDate, effDate) as Array<any>;

    if (rows.length === 0) {
      return {
        results: [],
        requiresHumanReview: true,
        escalationReason: 'NO_AUTHORITATIVE_SOURCE_FOUND_FOR_JURISDICTION_AND_DATE',
      };
    }

    const avgLen = rows.reduce((s, r) => s + (Number(r.token_count) || 1), 0) / rows.length;
    const docFreq: Record<string, number> = {};
    const parsedDocs = rows.map((r) => {
      const tf = JSON.parse(r.tokens_json || '{}') as Record<string, number>;
      for (const qt of Object.keys(qTf)) {
        if (tf[qt]) docFreq[qt] = (docFreq[qt] || 0) + 1;
      }
      return { row: r, tf };
    });

    const N = parsedDocs.length;
    const k1 = 1.5;
    const b = 0.75;

    const scored = parsedDocs
      .map(({ row, tf }) => {
        const dl = Number(row.token_count) || 1;
        let bm25 = 0;
        let dot = 0;
        for (const [tok, qCount] of Object.entries(qTf)) {
          const f = tf[tok] || 0;
          if (f > 0) {
            const df = docFreq[tok] || 0;
            const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
            bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (dl / avgLen))));
            dot += f * qCount;
          }
        }
        const dNorm = Math.sqrt(Object.values(tf).reduce((s, v) => s + v * v, 0)) || 1;
        const cosine = dot / (qNorm * dNorm);
        const normBm25 = bm25 / (bm25 + 2.5);
        const hybrid = Math.round((0.55 * normBm25 + 0.45 * cosine) * 10000) / 10000;
        const unverified = row.verification_status !== 'VERIFIED' || row.source_type === 'UNVERIFIED_CONTENT';
        return {
          sourceId: row.source_id,
          sourceCode: row.source_code,
          jurisdiction: row.jurisdiction,
          title: row.title,
          officialReference: row.official_reference,
          sourceType: row.source_type,
          verificationStatus: row.verification_status,
          effectiveFrom: row.effective_from,
          snippet: row.content_text,
          score: hybrid,
          bm25Score: Math.round(bm25 * 1000) / 1000,
          cosineScore: Math.round(cosine * 1000) / 1000,
          requiresHumanReview: unverified || hybrid < 0.35,
        };
      })
      .filter((item) => item.score > 0.05)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(10, Math.max(1, params.topK || 5)));

    const top = scored[0];
    const requiresHumanReview = !top || top.requiresHumanReview || top.verificationStatus !== 'VERIFIED';
    const escalationReason = !top
      ? 'LOW_CONFIDENCE_NO_MATCHING_CHUNKS'
      : top.verificationStatus !== 'VERIFIED'
      ? 'JURISDICTION_SOURCE_PENDING_LEGAL_SME_VERIFICATION'
      : top.score < 0.35
      ? 'LOW_RETRIEVAL_CONFIDENCE'
      : undefined;

    return { results: scored, requiresHumanReview, escalationReason };
  }

  /** Executes a synchronous DB operation inside an explicit ACID transaction. */
  public runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS e2e_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_tenants (
        id TEXT PRIMARY KEY,
        tenant_code TEXT NOT NULL UNIQUE,
        tenant_name TEXT NOT NULL,
        tenant_type TEXT NOT NULL,
        data_residency_region TEXT NOT NULL,
        retention_years INTEGER NOT NULL DEFAULT 10,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        password_hash TEXT,
        mfa_enabled INTEGER NOT NULL DEFAULT 0,
        mfa_secret TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_memberships (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        role_code TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS e2e_role_assignments (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        role_code TEXT NOT NULL,
        jurisdiction_code TEXT NOT NULL,
        scope_type TEXT NOT NULL,
        scope_id TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        starts_at TEXT NOT NULL,
        expires_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_sessions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        token_hash TEXT NOT NULL UNIQUE,
        role_code TEXT NOT NULL,
        is_revoked INTEGER NOT NULL DEFAULT 0,
        issued_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_companies (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        company_code TEXT NOT NULL,
        name_en TEXT NOT NULL,
        name_ar TEXT,
        base_currency TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, company_code)
      );

      CREATE TABLE IF NOT EXISTS e2e_legal_entities (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        company_id TEXT NOT NULL REFERENCES e2e_companies(id),
        country_code TEXT NOT NULL,
        legal_name_en TEXT NOT NULL,
        cr_number TEXT NOT NULL,
        tax_number TEXT,
        base_currency TEXT NOT NULL,
        is_free_zone INTEGER NOT NULL DEFAULT 0,
        is_qfzp INTEGER NOT NULL DEFAULT 0,
        certification_status TEXT NOT NULL DEFAULT 'NON_CERTIFIED',
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, cr_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_accounts (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        code TEXT NOT NULL,
        name_en TEXT NOT NULL,
        name_ar TEXT,
        account_type TEXT NOT NULL,
        normal_balance TEXT NOT NULL,
        currency TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, legal_entity_id, code)
      );

      CREATE TABLE IF NOT EXISTS e2e_accounting_periods (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        period_code TEXT NOT NULL,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'OPEN',
        closed_by TEXT,
        closed_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, legal_entity_id, period_code)
      );

      CREATE TABLE IF NOT EXISTS e2e_documents (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        document_type TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL,
        sha256_hash TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        ocr_status TEXT NOT NULL DEFAULT 'PENDING',
        malware_status TEXT NOT NULL DEFAULT 'NOT_SCANNED',
        malware_scan_status TEXT NOT NULL DEFAULT 'NOT_SCANNED',
        uploaded_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, sha256_hash)
      );

      CREATE TABLE IF NOT EXISTS e2e_invoices (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        document_id TEXT NOT NULL REFERENCES e2e_documents(id),
        provider TEXT NOT NULL,
        model_id TEXT NOT NULL,
        supplier_name TEXT NOT NULL,
        supplier_tax_number TEXT,
        supplier_country TEXT NOT NULL,
        customer_name TEXT,
        customer_tax_number TEXT,
        invoice_number TEXT NOT NULL,
        invoice_date TEXT NOT NULL,
        due_date TEXT,
        currency TEXT NOT NULL,
        net_minor INTEGER NOT NULL,
        tax_minor INTEGER NOT NULL,
        gross_minor INTEGER NOT NULL,
        zatca_uuid TEXT,
        field_confidences_json TEXT NOT NULL,
        min_confidence REAL NOT NULL,
        arithmetic_valid INTEGER NOT NULL,
        warnings_json TEXT NOT NULL,
        original_ocr_json TEXT NOT NULL,
        corrected_by TEXT,
        status TEXT NOT NULL DEFAULT 'EXTRACTED',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_transactions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        document_id TEXT REFERENCES e2e_documents(id),
        invoice_id TEXT REFERENCES e2e_invoices(id),
        reference TEXT NOT NULL,
        transaction_date TEXT NOT NULL,
        direction TEXT NOT NULL,
        counterparty_name TEXT NOT NULL,
        counterparty_country TEXT NOT NULL,
        category TEXT NOT NULL,
        tax_treatment TEXT NOT NULL,
        expense_account_code TEXT NOT NULL,
        currency TEXT NOT NULL,
        net_minor INTEGER NOT NULL,
        tax_minor INTEGER NOT NULL,
        gross_minor INTEGER NOT NULL,
        ai_proposal_json TEXT,
        classification_confirmed INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        risk_level TEXT NOT NULL DEFAULT 'LOW',
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        approved_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_tax_calculations (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        transaction_id TEXT NOT NULL REFERENCES e2e_transactions(id),
        rule_pack_version TEXT NOT NULL,
        rule_id TEXT NOT NULL,
        statutory_citation TEXT NOT NULL,
        certification_status TEXT NOT NULL,
        currency TEXT NOT NULL,
        taxable_base_minor INTEGER NOT NULL,
        vat_rate REAL NOT NULL,
        vat_minor INTEGER NOT NULL,
        is_reverse_charge INTEGER NOT NULL DEFAULT 0,
        rcm_output_minor INTEGER NOT NULL DEFAULT 0,
        rcm_input_minor INTEGER NOT NULL DEFAULT 0,
        wht_rate REAL NOT NULL DEFAULT 0,
        wht_minor INTEGER NOT NULL DEFAULT 0,
        net_payable_minor INTEGER NOT NULL,
        calculation_hash TEXT NOT NULL,
        breakdown_json TEXT NOT NULL,
        calculated_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_journal_entries (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        period_id TEXT NOT NULL REFERENCES e2e_accounting_periods(id),
        transaction_id TEXT REFERENCES e2e_transactions(id),
        entry_number TEXT NOT NULL,
        entry_date TEXT NOT NULL,
        currency TEXT NOT NULL,
        fx_rate TEXT NOT NULL DEFAULT '1.0',
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        reversal_of_id TEXT,
        total_debit_minor INTEGER NOT NULL,
        total_credit_minor INTEGER NOT NULL,
        created_by TEXT NOT NULL REFERENCES e2e_users(id),
        approved_by TEXT,
        posted_by TEXT,
        created_at TEXT NOT NULL,
        posted_at TEXT,
        CHECK(total_debit_minor > 0 AND total_debit_minor = total_credit_minor),
        UNIQUE(tenant_id, entry_number)
      );

      CREATE TABLE IF NOT EXISTS e2e_journal_lines (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        journal_entry_id TEXT NOT NULL REFERENCES e2e_journal_entries(id),
        account_id TEXT NOT NULL REFERENCES e2e_accounts(id),
        account_code TEXT NOT NULL,
        account_name TEXT NOT NULL,
        line_number INTEGER NOT NULL,
        description TEXT NOT NULL,
        debit_minor INTEGER NOT NULL DEFAULT 0,
        credit_minor INTEGER NOT NULL DEFAULT 0,
        tax_code TEXT,
        CHECK((debit_minor > 0 AND credit_minor = 0) OR (credit_minor > 0 AND debit_minor = 0))
      );

      CREATE TABLE IF NOT EXISTS e2e_tax_risks (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        transaction_id TEXT NOT NULL REFERENCES e2e_transactions(id),
        risk_category TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        penalty_exposure_minor INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'OPEN',
        resolution_note TEXT,
        resolved_by TEXT,
        resolved_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_workflows (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        transaction_id TEXT NOT NULL REFERENCES e2e_transactions(id),
        journal_entry_id TEXT REFERENCES e2e_journal_entries(id),
        submitted_by TEXT NOT NULL REFERENCES e2e_users(id),
        status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
        submitted_notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_approvals (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        workflow_id TEXT NOT NULL REFERENCES e2e_workflows(id),
        decided_by TEXT NOT NULL REFERENCES e2e_users(id),
        decider_role TEXT NOT NULL,
        decision TEXT NOT NULL,
        notes TEXT NOT NULL,
        waiver_reason TEXT,
        decided_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_evidence_links (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        transaction_id TEXT NOT NULL,
        source_type TEXT NOT NULL,
        source_id TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        node_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_reports (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        legal_entity_id TEXT NOT NULL REFERENCES e2e_legal_entities(id),
        period_id TEXT,
        report_type TEXT NOT NULL,
        format TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        sha256_hash TEXT NOT NULL,
        merkle_root TEXT NOT NULL,
        source_transaction_count INTEGER NOT NULL,
        summary_json TEXT NOT NULL,
        generated_by TEXT NOT NULL REFERENCES e2e_users(id),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_ai_logs (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES e2e_tenants(id),
        user_id TEXT NOT NULL REFERENCES e2e_users(id),
        operation_type TEXT NOT NULL,
        model_id TEXT NOT NULL,
        prompt_sha256 TEXT NOT NULL,
        firewall_decision TEXT NOT NULL,
        min_confidence REAL,
        latency_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS e2e_audit_logs (
        id TEXT PRIMARY KEY,
        seq_no INTEGER NOT NULL,
        tenant_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_role TEXT NOT NULL,
        action TEXT NOT NULL,
        record_type TEXT NOT NULL,
        record_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, seq_no)
      );

      CREATE TRIGGER IF NOT EXISTS trg_e2e_audit_no_update
      BEFORE UPDATE ON e2e_audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_VIOLATION: audit logs cannot be updated');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_e2e_audit_no_delete
      BEFORE DELETE ON e2e_audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_VIOLATION: audit logs cannot be deleted');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_e2e_posted_je_no_delete
      BEFORE DELETE ON e2e_journal_entries
      WHEN OLD.status = 'POSTED'
      BEGIN
        SELECT RAISE(ABORT, 'IMMUTABLE_LEDGER_VIOLATION: posted journal entries cannot be deleted');
      END;
    `);
  }

  private seedIfEmpty(): void {
    const existing = this.db.prepare('SELECT COUNT(*) AS cnt FROM e2e_tenants').get() as { cnt: number };
    if (existing.cnt > 0) return;

    const now = '2026-01-01T00:00:00.000Z';
    const envPassword = process.env.DEMO_USER_PASSWORD?.trim();
    const initialHash = envPassword && envPassword.length >= 12 ? hashPasswordScrypt(envPassword) : null;

    // Seed Tenants A & B
    const insTenant = this.db.prepare(
      `INSERT INTO e2e_tenants (id, tenant_code, tenant_name, tenant_type, data_residency_region, retention_years, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
    );
    insTenant.run(SEEDED_TENANT_A, 'TNT-GCC-HOLDINGS', 'GCC Holdings & Industrial Group', 'ENTERPRISE_CLIENT', 'me-central-1', 10, now);
    insTenant.run(SEEDED_TENANT_B, 'TNT-COMPETITOR-CORP', 'Competitor Trading Group', 'ENTERPRISE_CLIENT', 'me-south-1', 10, now);

    // Seed Users (no hardcoded password! Claimed on first-run bootstrap or set via DEMO_USER_PASSWORD env var)
    const insUser = this.db.prepare(
      `INSERT INTO e2e_users (id, email, full_name, password_hash, mfa_enabled, mfa_secret, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 1, ?)`
    );
    const insMember = this.db.prepare(
      `INSERT INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    );
    const insAssign = this.db.prepare(
      `INSERT INTO e2e_role_assignments (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, scope_id, status, starts_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)`
    );

    const users = [
      { id: 'u-superadmin', email: 'superadmin@gccholdings.demo', name: 'Platform Administrator (Super Admin)', tenant: SEEDED_TENANT_A, role: 'SUPER_ADMIN', jur: 'ALL', scope: 'ALL_TENANT', scopeId: null, mfa: 0 },
      { id: 'u-accountant', email: 'accountant@gccholdings.demo', name: 'Fatima Al-Zahra (Accountant)', tenant: SEEDED_TENANT_A, role: 'ACCOUNTANT', jur: 'ALL', scope: 'ALL_TENANT', scopeId: null, mfa: 0 },
      { id: 'u-consultant-ae', email: 'consultant.ae@advisory.demo', name: 'Sarah Jenkins (UAE Consultant)', tenant: SEEDED_TENANT_A, role: 'TAX_CONSULTANT', jur: 'AE', scope: 'LEGAL_ENTITY', scopeId: SEEDED_ENTITY_AE, mfa: 0 },
      { id: 'u-director', email: 'director@gccholdings.demo', name: 'Tariq Al-Mansoor (Tax Director)', tenant: SEEDED_TENANT_A, role: 'TAX_DIRECTOR', jur: 'ALL', scope: 'ALL_TENANT', scopeId: null, mfa: 0 },
      { id: 'u-auditor', email: 'auditor@gccholdings.demo', name: 'Elena Rostova (Auditor)', tenant: SEEDED_TENANT_A, role: 'AUDITOR', jur: 'ALL', scope: 'ALL_TENANT', scopeId: null, mfa: 0 },
      { id: 'u-tenant-b', email: 'admin@competitor.demo', name: 'Rashid Al-Kuwari (Tenant B Admin)', tenant: SEEDED_TENANT_B, role: 'COMPANY_ADMIN', jur: 'ALL', scope: 'ALL_TENANT', scopeId: null, mfa: 0 },
    ];

    for (const u of users) {
      insUser.run(u.id, u.email, u.name, initialHash, u.mfa, now);
      insMember.run(`mem-${u.id}`, u.tenant, u.id, u.role, now);
      insAssign.run(`asg-${u.id}`, u.tenant, u.id, u.role, u.jur, u.scope, u.scopeId, now, now);
    }

    // Seed Companies & Entities
    const insCompany = this.db.prepare(
      `INSERT INTO e2e_companies (id, tenant_id, company_code, name_en, name_ar, base_currency, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insCompany.run('cmp-gcc-001', SEEDED_TENANT_A, 'GCC-GRP', 'GCC Holdings Parent', 'مجموعة الخليج القابضة', 'AED', now);
    insCompany.run('cmp-comp-001', SEEDED_TENANT_B, 'CMP-GRP', 'Competitor Holdings', 'مجموعة المنافس القابضة', 'AED', now);

    const insEntity = this.db.prepare(
      `INSERT INTO e2e_legal_entities (id, tenant_id, company_id, country_code, legal_name_en, cr_number, tax_number, base_currency, is_free_zone, is_qfzp, certification_status, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
    );
    insEntity.run(SEEDED_ENTITY_AE, SEEDED_TENANT_A, 'cmp-gcc-001', 'AE', 'UAE Cloud & Tech Advisory LLC', 'CR-DXB-2026-4019', '100293847500003', 'AED', 0, 0, 'CERTIFIED_LAUNCH', now);
    insEntity.run(SEEDED_ENTITY_SA, SEEDED_TENANT_A, 'cmp-gcc-001', 'SA', 'Saudi Operations Industrial CJSC', '1010892341', '300182938400003', 'SAR', 0, 0, 'CERTIFIED_LAUNCH', now);
    insEntity.run(SEEDED_ENTITY_B, SEEDED_TENANT_B, 'cmp-comp-001', 'AE', 'Competitor Trading LLC', 'CR-DXB-2026-9999', '100999888700003', 'AED', 0, 0, 'CERTIFIED_LAUNCH', now);

    this.seedEntityCoaAndPeriods(SEEDED_TENANT_A, SEEDED_ENTITY_AE, 'AED');
    this.seedEntityCoaAndPeriods(SEEDED_TENANT_A, SEEDED_ENTITY_SA, 'SAR');
    this.seedEntityCoaAndPeriods(SEEDED_TENANT_B, SEEDED_ENTITY_B, 'AED');

    this.db.prepare(`INSERT OR REPLACE INTO e2e_meta (key, value, updated_at) VALUES ('bootstrap_claimed', ?, ?)`).run(
      initialHash ? 'true' : 'false',
      now
    );

    this.appendAudit(SEEDED_TENANT_A, 'system', 'SUPER_ADMIN', 'SYSTEM_INITIALIZED', 'TENANT', SEEDED_TENANT_A, { note: 'Durable SQLite schema seeded' });
    this.appendAudit(SEEDED_TENANT_B, 'system', 'COMPANY_ADMIN', 'SYSTEM_INITIALIZED', 'TENANT', SEEDED_TENANT_B, { note: 'Tenant B isolated schema seeded' });
  }

  public seedEntityCoaAndPeriods(tenantId: string, entityId: string, currency: string): void {
    const now = new Date().toISOString();
    const insAcc = this.db.prepare(
      `INSERT OR IGNORE INTO e2e_accounts (id, tenant_id, legal_entity_id, code, name_en, name_ar, account_type, normal_balance, currency, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    for (const acc of DEFAULT_COA_TEMPLATES) {
      insAcc.run(`acc-${entityId}-${acc.code}`, tenantId, entityId, acc.code, acc.nameEn, acc.nameAr, acc.type, acc.normalBalance, currency, now);
    }

    const insPeriod = this.db.prepare(
      `INSERT OR IGNORE INTO e2e_accounting_periods (id, tenant_id, legal_entity_id, period_code, name, start_date, end_date, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insPeriod.run(`per-${entityId}-2026-Q3`, tenantId, entityId, '2026-Q3', 'Q3 2026 (Jul–Sep)', '2026-07-01', '2026-09-30', 'CLOSED', now);
    insPeriod.run(`per-${entityId}-2026-Q4`, tenantId, entityId, '2026-Q4', 'Q4 2026 (Oct–Dec)', '2026-10-01', '2026-12-31', 'OPEN', now);
  }

  public isBootstrapClaimed(): boolean {
    const row = this.db.prepare(`SELECT value FROM e2e_meta WHERE key = 'bootstrap_claimed'`).get() as { value: string } | undefined;
    return row?.value === 'true';
  }

  public claimBootstrapPassword(
    password: string,
    options?: { sharedTestMode?: boolean; allowSuperAdmin?: boolean }
  ): { usersInitialized: number; scope: string } {
    if (this.isBootstrapClaimed()) {
      throw { statusCode: 409, code: 'BOOTSTRAP_ALREADY_CLAIMED', message: 'Workspace bootstrap password has already been initialized.' };
    }
    if (!password || password.length < 12) {
      throw { statusCode: 400, code: 'WEAK_PASSWORD', message: 'Password must be at least 12 characters long.' };
    }
    const isProd = process.env.NODE_ENV === 'production';
    const allowSuperAdmin = Boolean(options?.allowSuperAdmin);
    const sharedTestMode = Boolean(options?.sharedTestMode) && !isProd;
    let initializedCount = 0;
    let scope = 'NON_PRIVILEGED_ONLY';

    this.runInTransaction(() => {
      if (this.isBootstrapClaimed()) {
        throw { statusCode: 409, code: 'BOOTSTRAP_ALREADY_CLAIMED', message: 'Workspace bootstrap password has already been initialized.' };
      }
      // Never reset existing users' passwords: only rows where password_hash IS NULL.
      // Never assign/initialize u-superadmin unless allowSuperAdmin is explicitly enabled.
      let users: Array<{ id: string }>;
      if (sharedTestMode && allowSuperAdmin) {
        users = this.db.prepare(`SELECT id FROM e2e_users WHERE password_hash IS NULL`).all() as Array<{ id: string }>;
        scope = 'NON_PROD_SHARED_TEST';
      } else if (sharedTestMode) {
        users = this.db
          .prepare(`SELECT id FROM e2e_users WHERE password_hash IS NULL AND id != 'u-superadmin'`)
          .all() as Array<{ id: string }>;
        scope = 'NON_PROD_SHARED_TEST_NO_SUPER_ADMIN';
      } else if (allowSuperAdmin) {
        users = this.db
          .prepare(`SELECT id FROM e2e_users WHERE id = 'u-superadmin' AND password_hash IS NULL`)
          .all() as Array<{ id: string }>;
        scope = 'SUPER_ADMIN_ONLY';
      } else {
        throw {
          statusCode: 403,
          code: 'BOOTSTRAP_SUPER_ADMIN_PROHIBITED',
          message: 'SUPER_ADMIN bootstrap provisioning requires BOOTSTRAP_ALLOW_SUPER_ADMIN=true.',
        };
      }
      const updOne = this.db.prepare(`UPDATE e2e_users SET password_hash = ? WHERE id = ? AND password_hash IS NULL`);
      for (const u of users) {
        updOne.run(hashPasswordScrypt(password), u.id);
      }
      initializedCount = users.length;
      this.db.prepare(`INSERT OR REPLACE INTO e2e_meta (key, value, updated_at) VALUES ('bootstrap_claimed', 'true', ?)`).run(
        new Date().toISOString()
      );
      this.appendAudit(SEEDED_TENANT_A, 'system', 'SYSTEM', 'BOOTSTRAP_CLAIMED', 'WORKSPACE', SEEDED_TENANT_A, {
        usersInitialized: initializedCount,
        scope,
        allowSuperAdmin,
      });
    });

    return { usersInitialized: initializedCount, scope };
  }

  /**
   * Migration helper: re-encrypts legacy unencrypted vault documents when VAULT_ENCRYPTION_KEY is active.
   * Safe and idempotent; returns counts without exposing plaintext contents.
   */
  public migrateUnencryptedVaultDocuments(): { migrated: number; skipped: number; failed: number } {
    const key = this.getVaultKey();
    if (!key) {
      return { migrated: 0, skipped: 0, failed: 0 };
    }
    const rows = this.db
      .prepare(`SELECT id, storage_key FROM e2e_documents WHERE encrypted = 0 OR encryption_iv IS NULL OR encryption_tag IS NULL`)
      .all() as Array<{ id: string; storage_key: string }>;
    let migrated = 0;
    let skipped = 0;
    let failed = 0;
    const upd = this.db.prepare(
      `UPDATE e2e_documents SET encrypted = 1, encryption_iv = ?, encryption_tag = ? WHERE id = ?`
    );
    for (const row of rows) {
      try {
        const cleanKey = row.storage_key.replace(/^\/+/, '');
        const resolved = path.resolve(this.vaultBaseDir, cleanKey);
        if (!resolved.startsWith(this.vaultBaseDir + path.sep) || !fs.existsSync(resolved)) {
          skipped += 1;
          continue;
        }
        const plaintext = fs.readFileSync(resolved);
        const meta = this.saveVaultFile(row.storage_key, plaintext);
        if (meta.encrypted && meta.iv && meta.tag) {
          upd.run(meta.iv, meta.tag, row.id);
          migrated += 1;
        } else {
          skipped += 1;
        }
      } catch {
        failed += 1;
      }
    }
    return { migrated, skipped, failed };
  }

  /**
   * Safe disk vault write with path-traversal confinement and AES-256-GCM encryption at rest.
   * Fails closed when encryption is required (NODE_ENV=production or REQUIRE_VAULT_ENCRYPTION=true)
   * or when VAULT_ENCRYPTION_KEY is malformed/weak. Never silently falls back to plaintext when enforced.
   */
  public saveVaultFile(storageKey: string, content: Buffer): { path: string; encrypted: boolean; iv: string | null; tag: string | null } {
    const cleanKey = storageKey.replace(/^\/+/, '');
    const resolved = path.resolve(this.vaultBaseDir, cleanKey);
    if (!resolved.startsWith(this.vaultBaseDir + path.sep)) {
      throw { statusCode: 400, code: 'INVALID_STORAGE_KEY', message: 'Storage path traversal blocked.' };
    }

    const key = this.getVaultKey();
    if (!key && this.isVaultEncryptionRequired()) {
      throw {
        statusCode: 503,
        code: 'VAULT_ENCRYPTION_REQUIRED',
        message: 'Document vault encryption at rest is required but VAULT_ENCRYPTION_KEY is not configured.',
      };
    }

    fs.mkdirSync(path.dirname(resolved), { recursive: true });

    if (key) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(content), cipher.final()]);
      const tag = cipher.getAuthTag();
      fs.writeFileSync(resolved, ciphertext);
      return { path: resolved, encrypted: true, iv: iv.toString('hex'), tag: tag.toString('hex') };
    }

    // Explicit non-production local development fallback only (when encryption is not required and no key is set).
    fs.writeFileSync(resolved, content);
    return { path: resolved, encrypted: false, iv: null, tag: null };
  }

  public readVaultFile(storageKey: string, meta?: { encrypted?: boolean | number; iv?: string | null; tag?: string | null }): Buffer {
    const cleanKey = storageKey.replace(/^\/+/, '');
    const resolved = path.resolve(this.vaultBaseDir, cleanKey);
    if (!resolved.startsWith(this.vaultBaseDir + path.sep) || !fs.existsSync(resolved)) {
      throw { statusCode: 404, code: 'FILE_NOT_FOUND', message: 'Stored file artifact not found.' };
    }
    const raw = fs.readFileSync(resolved);
    if (meta?.encrypted) {
      const key = this.getVaultKey();
      if (!key || !meta.iv || !meta.tag) {
        throw { statusCode: 500, code: 'VAULT_DECRYPT_ERROR', message: 'Encryption key or GCM metadata missing for encrypted vault artifact.' };
      }
      if (!/^[0-9a-f]{24}$/i.test(meta.iv) || !/^[0-9a-f]{32}$/i.test(meta.tag)) {
        throw { statusCode: 500, code: 'VAULT_DECRYPT_ERROR', message: 'Malformed GCM IV or authentication tag metadata.' };
      }
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(meta.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(meta.tag, 'hex'));
      try {
        return Buffer.concat([decipher.update(raw), decipher.final()]);
      } catch {
        throw { statusCode: 500, code: 'VAULT_INTEGRITY_FAILED', message: 'Encrypted artifact failed AES-256-GCM authentication check.' };
      }
    }
    return raw;
  }

  /**
   * Field-level AES-256-GCM encryption for sensitive secrets stored in SQLite (e.g., TOTP MFA seeds).
   * Prefix format: enc:v1:<ivHex24>:<tagHex32>:<cipherHex>
   * Falls back to plaintext only in non-production when VAULT_ENCRYPTION_KEY is unconfigured.
   */
  public encryptFieldSecret(plaintext: string): string {
    const key = this.getVaultKey();
    if (!key) {
      if (this.isVaultEncryptionRequired()) {
        throw {
          statusCode: 503,
          code: 'VAULT_ENCRYPTION_REQUIRED',
          message: 'VAULT_ENCRYPTION_KEY is required to store encrypted MFA secrets in production.',
        };
      }
      return plaintext;
    }
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  public decryptFieldSecret(stored: string | null): string | null {
    if (!stored) return null;
    if (!stored.startsWith('enc:v1:')) return stored;
    const parts = stored.split(':');
    if (parts.length !== 5) {
      throw { statusCode: 500, code: 'SECRET_DECRYPT_ERROR', message: 'Malformed encrypted secret format.' };
    }
    const [, , ivHex, tagHex, dataHex] = parts;
    const key = this.getVaultKey();
    if (!key) {
      throw { statusCode: 500, code: 'VAULT_KEY_MISSING', message: 'VAULT_ENCRYPTION_KEY required to decrypt MFA secret.' };
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    try {
      return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
    } catch {
      throw { statusCode: 500, code: 'SECRET_INTEGRITY_FAILED', message: 'Encrypted MFA secret failed authentication check.' };
    }
  }

  /** Append tamper-evident per-tenant SHA-256 hash-chained audit record. */
  public appendAudit(
    tenantId: string,
    userId: string,
    userRole: string,
    action: string,
    recordType: string,
    recordId: string,
    payload: Record<string, any>
  ): { id: string; seqNo: number; entryHash: string } {
    const last = this.db
      .prepare(`SELECT seq_no, entry_hash FROM e2e_audit_logs WHERE tenant_id = ? ORDER BY seq_no DESC LIMIT 1`)
      .get(tenantId) as { seq_no: number; entry_hash: string } | undefined;

    const seqNo = last ? last.seq_no + 1 : 1;
    const prevHash = last ? last.entry_hash : `GENESIS:${tenantId}`;
    const id = `aud-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const payloadJson = JSON.stringify(payload);
    const entryHash = sha256Hex(JSON.stringify({ id, seqNo, tenantId, userId, userRole, action, recordType, recordId, payloadJson, prevHash, createdAt }));

    this.db
      .prepare(
        `INSERT INTO e2e_audit_logs (id, seq_no, tenant_id, user_id, user_role, action, record_type, record_id, payload_json, prev_hash, entry_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, seqNo, tenantId, userId, userRole, action, recordType, recordId, payloadJson, prevHash, entryHash, createdAt);

    return { id, seqNo, entryHash };
  }

  public verifyAuditChain(tenantId: string): { isValid: boolean; checkedCount: number; tenantId: string; brokenAtId?: string; reason?: string } {
    const rows = this.db
      .prepare(`SELECT * FROM e2e_audit_logs WHERE tenant_id = ? ORDER BY seq_no ASC`)
      .all(tenantId) as Array<any>;

    let expectedPrev = `GENESIS:${tenantId}`;
    for (const r of rows) {
      if (r.prev_hash !== expectedPrev) {
        return { isValid: false, checkedCount: r.seq_no - 1, tenantId, brokenAtId: r.id, reason: 'PREV_HASH_MISMATCH' };
      }
      const recomputed = sha256Hex(
        JSON.stringify({
          id: r.id,
          seqNo: r.seq_no,
          tenantId: r.tenant_id,
          userId: r.user_id,
          userRole: r.user_role,
          action: r.action,
          recordType: r.record_type,
          recordId: r.record_id,
          payloadJson: r.payload_json,
          prevHash: r.prev_hash,
          createdAt: r.created_at,
        })
      );
      if (recomputed !== r.entry_hash) {
        return { isValid: false, checkedCount: r.seq_no - 1, tenantId, brokenAtId: r.id, reason: 'ENTRY_HASH_TAMPERED' };
      }
      expectedPrev = r.entry_hash;
    }
    return { isValid: true, checkedCount: rows.length, tenantId };
  }

  public linkEvidence(
    tenantId: string,
    transactionId: string,
    sourceType: string,
    sourceId: string,
    targetType: string,
    targetId: string,
    digestMaterial: string
  ): string {
    const id = `evl-${crypto.randomUUID()}`;
    const nodeHash = sha256Hex(`${tenantId}|${sourceType}:${sourceId}|${targetType}:${targetId}|${digestMaterial}`);
    this.db
      .prepare(
        `INSERT INTO e2e_evidence_links (id, tenant_id, transaction_id, source_type, source_id, target_type, target_id, node_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, tenantId, transactionId, sourceType, sourceId, targetType, targetId, nodeHash, new Date().toISOString());
    return nodeHash;
  }

  /** Authoritative ethical-wall + entity-scope enforcement. */
  public assertEntityAccess(tenantId: string, userId: string, legalEntityId: string): { role: E2ERole; entity: any } {
    const entity = this.db
      .prepare(`SELECT * FROM e2e_legal_entities WHERE id = ? AND tenant_id = ?`)
      .get(legalEntityId, tenantId) as any;

    if (!entity) {
      throw { statusCode: 404, code: 'ENTITY_NOT_FOUND', message: 'Legal entity not found in active tenant.' };
    }

    const now = new Date().toISOString();
    const assignments = this.db
      .prepare(
        `SELECT * FROM e2e_role_assignments
         WHERE tenant_id = ? AND user_id = ? AND status = 'ACTIVE' AND starts_at <= ? AND (expires_at IS NULL OR expires_at >= ?)`
      )
      .all(tenantId, userId, now, now) as Array<any>;

    if (assignments.length === 0) {
      throw { statusCode: 403, code: 'FORBIDDEN_ETHICAL_WALL_BREACH', message: 'No active role assignment for this tenant.' };
    }

    for (const a of assignments) {
      if (a.scope_type === 'ALL_TENANT') return { role: a.role_code as E2ERole, entity };
      if (a.scope_type === 'ALL_JURISDICTION' && a.jurisdiction_code === entity.country_code) {
        return { role: a.role_code as E2ERole, entity };
      }
      if (a.scope_type === 'COMPANY' && a.scope_id === entity.company_id) {
        return { role: a.role_code as E2ERole, entity };
      }
      if (a.scope_type === 'LEGAL_ENTITY' && a.scope_id === entity.id) {
        return { role: a.role_code as E2ERole, entity };
      }
    }

    throw {
      statusCode: 403,
      code: 'FORBIDDEN_ETHICAL_WALL_BREACH',
      message: `Ethical wall violation: user is not authorized for legal entity '${entity.legal_name_en}' (${entity.country_code}).`,
    };
  }

  /**
   * Idempotently provisions all 16 canonical synthetic .demo identities (never overwrites passwords or existing records).
   * Ensures both fresh and pre-existing SQLite databases have a complete 16-role directory with tenant/jurisdiction/entity scopes.
   */
  public ensureCanonicalDemoPersonasSeeded(): void {
    const tenantA = this.db.prepare(`SELECT id FROM e2e_tenants WHERE id = ?`).get(SEEDED_TENANT_A) as { id: string } | undefined;
    if (!tenantA) return;

    const now = new Date().toISOString();
    const envPassword = process.env.DEMO_USER_PASSWORD?.trim();
    const initialHash = envPassword && envPassword.length >= 12 ? hashPasswordScrypt(envPassword) : null;

    const entityAeExists = Boolean(this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ? AND tenant_id = ?`).get(SEEDED_ENTITY_AE, SEEDED_TENANT_A));
    const entitySaExists = Boolean(this.db.prepare(`SELECT id FROM e2e_legal_entities WHERE id = ? AND tenant_id = ?`).get(SEEDED_ENTITY_SA, SEEDED_TENANT_A));

    const canonicalUsers: Array<{
      id: string;
      email: string;
      name: string;
      role: E2ERole;
      jur: string;
      scope: string;
      scopeId: string | null;
      rbacCountry: string;
      rbacRoleCode: string;
      rbacScope: string;
    }> = [
      { id: 'u-cfo', email: 'cfo@gccholdings.demo', name: 'Nadia Al-Qasimi (CFO)', role: 'CFO', jur: 'ALL', scope: 'ALL_TENANT', scopeId: null, rbacCountry: 'AE', rbacRoleCode: 'TAX_PARTNER_DIRECTOR', rbacScope: 'COUNTRY' },
      { id: 'u-practice-mgr', email: 'practice.manager@gccholdings.demo', name: 'Tariq Al-Harbi (Practice Manager)', role: 'PRACTICE_MANAGER', jur: 'SA', scope: 'ALL_JURISDICTION', scopeId: null, rbacCountry: 'SA', rbacRoleCode: 'FIRM_ADMIN', rbacScope: 'COUNTRY' },
      { id: 'u-tax-mgr', email: 'tax.manager@gccholdings.demo', name: 'Fatima Al-Kuwari (Tax Manager)', role: 'TAX_MANAGER', jur: 'AE', scope: 'ALL_JURISDICTION', scopeId: null, rbacCountry: 'AE', rbacRoleCode: 'TAX_MANAGER', rbacScope: 'CLIENT' },
      { id: 'u-sr-consultant', email: 'senior.consultant@advisory.demo', name: 'Omar Al-Otaibi (Senior Tax Consultant)', role: 'SENIOR_TAX_CONSULTANT', jur: 'SA', scope: entitySaExists ? 'LEGAL_ENTITY' : 'ALL_JURISDICTION', scopeId: entitySaExists ? SEEDED_ENTITY_SA : null, rbacCountry: 'SA', rbacRoleCode: 'TAX_ADVISOR', rbacScope: 'CLIENT' },
      { id: 'u-finance-mgr', email: 'finance.manager@gccholdings.demo', name: 'Khalid Mansoor (Finance Manager)', role: 'FINANCE_MANAGER', jur: 'AE', scope: 'ALL_JURISDICTION', scopeId: null, rbacCountry: 'AE', rbacRoleCode: 'TAX_MANAGER', rbacScope: 'COUNTRY' },
      { id: 'u-compliance', email: 'compliance@gccholdings.demo', name: 'Sarah Al-Thani (Compliance Officer)', role: 'COMPLIANCE_OFFICER', jur: 'AE', scope: 'ALL_JURISDICTION', scopeId: null, rbacCountry: 'AE', rbacRoleCode: 'TAX_FILING_COMPLIANCE_OFFICER', rbacScope: 'COUNTRY' },
      { id: 'u-crm', email: 'crm@gccholdings.demo', name: 'Zaid Al-Shammari (CRM Manager)', role: 'CLIENT_RELATIONSHIP_MANAGER', jur: 'SA', scope: 'ALL_JURISDICTION', scopeId: null, rbacCountry: 'SA', rbacRoleCode: 'CLIENT_RELATIONSHIP_MANAGER', rbacScope: 'CLIENT' },
      { id: 'u-ops', email: 'ops@gccholdings.demo', name: 'Hassan Al-Nuaimi (Operations Executive)', role: 'OPERATIONS_EXECUTIVE', jur: 'AE', scope: 'ALL_JURISDICTION', scopeId: null, rbacCountry: 'AE', rbacRoleCode: 'DOCUMENT_CONTROLLER', rbacScope: 'CLIENT' },
      { id: 'u-employee', email: 'employee@gccholdings.demo', name: 'Mariam Al-Mazrouei (Employee)', role: 'EMPLOYEE', jur: 'AE', scope: entityAeExists ? 'LEGAL_ENTITY' : 'ALL_JURISDICTION', scopeId: entityAeExists ? SEEDED_ENTITY_AE : null, rbacCountry: 'AE', rbacRoleCode: 'CLIENT_FINANCE_USER', rbacScope: 'CLIENT' },
      { id: 'u-client-user', email: 'client@saudioperations.demo', name: 'Dr. Nasser Al-Dosari (Client User)', role: 'CLIENT_USER', jur: 'SA', scope: entitySaExists ? 'LEGAL_ENTITY' : 'ALL_JURISDICTION', scopeId: entitySaExists ? SEEDED_ENTITY_SA : null, rbacCountry: 'SA', rbacRoleCode: 'CLIENT_VIEWER', rbacScope: 'CLIENT' },
    ];

    const insUser = this.db.prepare(
      `INSERT OR IGNORE INTO e2e_users (id, email, full_name, password_hash, mfa_enabled, mfa_secret, is_active, created_at)
       VALUES (?, ?, ?, ?, 0, NULL, 1, ?)`
    );
    const insMember = this.db.prepare(
      `INSERT OR IGNORE INTO e2e_memberships (id, tenant_id, user_id, role_code, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    );
    const insAssign = this.db.prepare(
      `INSERT OR IGNORE INTO e2e_role_assignments (id, tenant_id, user_id, role_code, jurisdiction_code, scope_type, scope_id, status, starts_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, NULL, ?)`
    );
    const findCountryRole = this.db.prepare(
      `SELECT id FROM rbac_country_roles WHERE country_code = ? AND role_code = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1`
    );
    const insRbacAssign = this.db.prepare(
      `INSERT OR IGNORE INTO rbac_user_role_assignments
        (id, user_id, tenant_id, country_code, role_id, role_type, scope_type, status, assigned_by, starts_at, expires_at, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'COUNTRY', ?, 'ACTIVE', 'system-16-role-seed', ?, NULL, NULL, ?, ?)`
    );

    for (const u of canonicalUsers) {
      insUser.run(u.id, u.email, u.name, initialHash, now);
      insMember.run(`mem-${u.id}`, SEEDED_TENANT_A, u.id, u.role, now);
      insAssign.run(`asg-${u.id}`, SEEDED_TENANT_A, u.id, u.role, u.jur, u.scope, u.scopeId, now, now);

      const cr = findCountryRole.get(u.rbacCountry, u.rbacRoleCode) as { id: string } | undefined;
      if (cr?.id) {
        insRbacAssign.run(
          `rura-${u.id}-${u.rbacCountry}`,
          u.id,
          SEEDED_TENANT_A,
          u.rbacCountry,
          cr.id,
          u.rbacScope,
          now,
          now,
          now
        );
      }
    }

    // Ensure u-accountant, u-director, u-auditor, u-consultant-ae also have explicit RBAC rows if tables exist
    const existingLinks: Array<{ id: string; country: string; roleCode: string; scope: string }> = [
      { id: 'u-director', country: 'AE', roleCode: 'TAX_PARTNER_DIRECTOR', scope: 'COUNTRY' },
      { id: 'u-accountant', country: 'AE', roleCode: 'TAX_ANALYST', scope: 'COUNTRY' },
      { id: 'u-consultant-ae', country: 'AE', roleCode: 'TAX_ADVISOR', scope: 'CLIENT' },
      { id: 'u-auditor', country: 'AE', roleCode: 'INTERNAL_REVIEWER_AUDITOR', scope: 'COUNTRY' },
    ];
    for (const l of existingLinks) {
      const existsUser = this.db.prepare(`SELECT id FROM e2e_users WHERE id = ?`).get(l.id);
      if (!existsUser) continue;
      const cr = findCountryRole.get(l.country, l.roleCode) as { id: string } | undefined;
      if (cr?.id) {
        insRbacAssign.run(`rura-${l.id}-${l.country}`, l.id, SEEDED_TENANT_A, l.country, cr.id, l.scope, now, now, now);
      }
    }
  }
}
