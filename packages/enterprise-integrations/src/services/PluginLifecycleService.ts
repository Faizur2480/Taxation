import crypto from 'node:crypto';
import { PluginConfigValidationResult, PluginInstallStatus, PluginManifest } from '../types/PluginManifest';
import { PluginRegistry } from '../registry/PluginRegistry';

const PRIVATE_OR_LOCAL_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|169\.254\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1\]?|\[?fe80:|\[?fc00:|\[?fd00:)/i;

const FIFTEEN_DIGIT_TAX_ID_RE = /^\d{15}$/;
const DEFAULT_WEBHOOK_MAX_SKEW_SECONDS = 300; // 5 minutes replay window

const VALID_STATUS_TRANSITIONS: Record<PluginInstallStatus, PluginInstallStatus[]> = {
  NOT_INSTALLED: ['CONFIGURED'],
  CONFIGURED: ['ACTIVE', 'SUSPENDED', 'CONFIGURED'],
  ACTIVE: ['SUSPENDED', 'CONFIGURED', 'ACTIVE'],
  SUSPENDED: ['ACTIVE', 'CONFIGURED', 'SUSPENDED'],
};

/**
 * Pure URL safety check blocking non-HTTP(S) schemes and loopback/private/link-local hosts.
 */
export function validateSafeExternalUrl(rawUrl: string): { ok: boolean; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: true };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// URLs are permitted.' };
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (PRIVATE_OR_LOCAL_HOST_RE.test(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { ok: false, error: 'Loopback, link-local, and private network URLs are blocked.' };
  }
  return { ok: true };
}

/**
 * Computes an HMAC-SHA256 webhook signature over `${timestamp}.${rawBody}`.
 */
export function computeWebhookSignature(rawBody: string, timestamp: string, secret: string): string {
  const payload = `${timestamp}.${rawBody}`;
  return `sha256=${crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex')}`;
}

/**
 * Verifies an inbound HMAC-SHA256 webhook signature using timing-safe comparison
 * and enforces a timestamp replay window.
 */
export function verifyWebhookSignature(params: {
  rawBody: string;
  signatureHeader?: string;
  timestampHeader?: string;
  secret: string;
  maxSkewSeconds?: number;
  nowMs?: number;
}): { ok: boolean; code?: string; error?: string } {
  const { rawBody, signatureHeader, timestampHeader, secret } = params;
  if (!secret || secret.length < 16) {
    return { ok: false, code: 'WEBHOOK_SECRET_NOT_CONFIGURED', error: 'Webhook signing secret is not configured.' };
  }
  if (!signatureHeader || !timestampHeader) {
    return { ok: false, code: 'MISSING_WEBHOOK_SIGNATURE', error: 'Headers x-webhook-signature and x-webhook-timestamp are required.' };
  }

  const tsNum = Number(timestampHeader);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { ok: false, code: 'INVALID_WEBHOOK_TIMESTAMP', error: 'Header x-webhook-timestamp must be a valid Unix epoch in seconds.' };
  }
  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const maxSkew = params.maxSkewSeconds ?? DEFAULT_WEBHOOK_MAX_SKEW_SECONDS;
  if (Math.abs(nowSeconds - tsNum) > maxSkew) {
    return { ok: false, code: 'WEBHOOK_TIMESTAMP_EXPIRED', error: `Webhook timestamp outside allowed ${maxSkew}s replay window.` };
  }

  const expected = computeWebhookSignature(rawBody, String(timestampHeader), secret);
  const provided = signatureHeader.trim();
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { ok: false, code: 'INVALID_WEBHOOK_SIGNATURE', error: 'Webhook HMAC-SHA256 signature verification failed.' };
  }

  return { ok: true };
}

export class PluginLifecycleService {
  public static getManifestOrThrow(pluginId: string): PluginManifest {
    const manifest = PluginRegistry.getById(pluginId);
    if (!manifest) {
      throw { statusCode: 404, code: 'PLUGIN_NOT_FOUND', message: `Approved plugin '${pluginId}' not found.` };
    }
    return manifest;
  }

  public static validateConfig(
    manifest: PluginManifest,
    rawConfig: Record<string, unknown>,
    options?: { allowMissingRequired?: boolean }
  ): PluginConfigValidationResult {
    const errors: string[] = [];
    const sanitizedConfig: Record<string, string> = {};

    for (const field of manifest.configSchema) {
      const value = rawConfig?.[field.key];
      const strVal = typeof value === 'string' ? value.trim() : '';

      if (field.required && !strVal && !options?.allowMissingRequired) {
        errors.push(`Field '${field.labelEn}' (${field.key}) is required.`);
        continue;
      }
      if (!strVal) continue;

      if (field.type === 'url') {
        const urlCheck = validateSafeExternalUrl(strVal);
        if (!urlCheck.ok) {
          errors.push(`Field '${field.key}': ${urlCheck.error}`);
          continue;
        }
      } else if (field.type === 'select' && field.options?.length) {
        const allowed = new Set(field.options.map((o) => o.value));
        if (!allowed.has(strVal)) {
          errors.push(`Field '${field.key}' must be one of: ${Array.from(allowed).join(', ')}.`);
          continue;
        }
      } else if (field.type === 'secret') {
        if (strVal.length < 16) {
          errors.push(`Field '${field.key}' must be at least 16 characters.`);
          continue;
        }
        // Secrets are encrypted and persisted separately by the API layer, never stored inside config_json.
        continue;
      } else if (field.key === 'trn' || field.key === 'vatRegistration') {
        if (!FIFTEEN_DIGIT_TAX_ID_RE.test(strVal)) {
          errors.push(`Field '${field.labelEn}' (${field.key}) must be exactly 15 numeric digits.`);
          continue;
        }
      }

      if (strVal.length > 500) {
        errors.push(`Field '${field.key}' exceeds maximum length (500 chars).`);
        continue;
      }

      sanitizedConfig[field.key] = strVal;
    }

    return { valid: errors.length === 0, errors, sanitizedConfig };
  }

  public static canTransitionStatus(from: PluginInstallStatus, to: PluginInstallStatus): boolean {
    const allowed = VALID_STATUS_TRANSITIONS[from] || [];
    return allowed.includes(to);
  }
}
