import { PluginConfigValidationResult, PluginInstallStatus, PluginManifest } from '../types/PluginManifest';
import { PluginRegistry } from '../registry/PluginRegistry';

const PRIVATE_OR_LOCAL_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|169\.254\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1\]?|\[?fe80:|\[?fc00:|\[?fd00:)/i;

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
        // Secrets are hashed and persisted separately by the API layer, never stored inside config_json.
        continue;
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
