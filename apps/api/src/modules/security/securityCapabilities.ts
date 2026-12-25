import crypto from 'crypto';
import type { SqlitePlatformStore } from '../../persistence/SqlitePlatformStore';
import { OidcSsoAdapter } from '../../common/auth/OidcSsoAdapter';

export type SecurityCapabilityState = 'CONFIGURED' | 'ACTIVE' | 'UNAVAILABLE' | 'UNVERIFIED';

export interface SecurityCapabilityEntry {
  id: 'sso' | 'encryption' | 'malwareScanning' | 'auditIntegrity' | 'mfa' | 'dataResidency';
  label: string;
  state: SecurityCapabilityState;
  detail: string;
  verifiedAt: string;
}

export interface SecurityCapabilitiesSnapshot {
  generatedAt: string;
  capabilities: {
    sso: SecurityCapabilityEntry;
    encryption: SecurityCapabilityEntry;
    malwareScanning: SecurityCapabilityEntry;
    auditIntegrity: SecurityCapabilityEntry;
    mfa: SecurityCapabilityEntry;
    dataResidency: SecurityCapabilityEntry;
  };
  features: {
    scenarioModelerEnabled: boolean;
  };
}

/**
 * Server-authoritative feature flag for Scenario Modeler (P00-08).
 * Default is strictly FALSE until tax-rule verification is completed and approved.
 */
export function isScenarioModelerEnabled(): boolean {
  return process.env.ENABLE_SCENARIO_MODELER?.trim().toLowerCase() === 'true';
}

function testEncryptionRoundTrip(store: SqlitePlatformStore): { ok: boolean; reason: string } {
  const keyStatus = store.getVaultKeyStatus();
  if (keyStatus === 'UNCONFIGURED') {
    return { ok: false, reason: 'VAULT_ENCRYPTION_KEY is not configured.' };
  }
  if (keyStatus === 'INVALID') {
    return { ok: false, reason: 'VAULT_ENCRYPTION_KEY failed validation (must be 64-char high-entropy hex).' };
  }
  try {
    const probe = `cap-probe-${crypto.randomBytes(8).toString('hex')}`;
    const enc = store.encryptFieldSecret(probe);
    if (!enc.startsWith('enc:v1:')) {
      return { ok: false, reason: 'Encryption operation did not produce authenticated ciphertext.' };
    }
    const dec = store.decryptFieldSecret(enc);
    if (dec !== probe) {
      return { ok: false, reason: 'AES-256-GCM round-trip verification mismatch.' };
    }
    return { ok: true, reason: 'AES-256-GCM key validated and round-trip encrypt/decrypt verified.' };
  } catch (err: any) {
    return { ok: false, reason: err?.message || 'AES-256-GCM verification threw an error.' };
  }
}

export function buildSecurityCapabilities(
  store: SqlitePlatformStore | null,
  context?: { tenantId?: string; userId?: string }
): SecurityCapabilitiesSnapshot {
  const now = new Date().toISOString();

  // 1. SSO (OIDC IdP)
  const oidc = OidcSsoAdapter.getStatus();
  const ssoConfigured = Boolean(oidc?.configured);
  const sso: SecurityCapabilityEntry = {
    id: 'sso',
    label: 'Enterprise SSO (OIDC)',
    state: ssoConfigured ? 'CONFIGURED' : 'UNAVAILABLE',
    detail: ssoConfigured
      ? 'OIDC issuer/client configuration present; live IdP login flow is not runtime-verified here.'
      : 'No external OIDC identity provider is configured. Local RS256 credentials remain active.',
    verifiedAt: now,
  };

  // 2. Encryption at rest (key validation + actual round-trip op)
  let encryption: SecurityCapabilityEntry;
  if (!store) {
    encryption = {
      id: 'encryption',
      label: 'Encryption at Rest (AES-256-GCM)',
      state: 'UNVERIFIED',
      detail: 'Platform store unavailable to verify encryption operation.',
      verifiedAt: now,
    };
  } else {
    const encTest = testEncryptionRoundTrip(store);
    const keyStatus = store.getVaultKeyStatus();
    encryption = {
      id: 'encryption',
      label: 'Encryption at Rest (AES-256-GCM)',
      state: encTest.ok ? 'ACTIVE' : keyStatus === 'UNCONFIGURED' ? 'UNAVAILABLE' : 'UNVERIFIED',
      detail: encTest.reason,
      verifiedAt: now,
    };
  }

  // 3. Malware scanning (honest: no real AV/ClamAV scanner integrated)
  const scannerConfigured = Boolean(process.env.MALWARE_SCANNER_ENDPOINT?.trim());
  const malwareScanning: SecurityCapabilityEntry = {
    id: 'malwareScanning',
    label: 'Malware Scanning',
    state: scannerConfigured ? 'UNVERIFIED' : 'UNAVAILABLE',
    detail: scannerConfigured
      ? 'Scanner endpoint configured but not runtime-verified; uploads remain marked NOT_SCANNED.'
      : 'No antivirus/malware scanner (e.g., ClamAV sidecar) is integrated. Upload checks verify file signatures only.',
    verifiedAt: now,
  };

  // 4. Audit integrity (actual hash-chain verification)
  let auditIntegrity: SecurityCapabilityEntry = {
    id: 'auditIntegrity',
    label: 'Audit Trail Integrity',
    state: 'UNVERIFIED',
    detail: 'Tenant context required to verify SHA-256 audit hash chain.',
    verifiedAt: now,
  };
  if (store && context?.tenantId) {
    try {
      const chain = store.verifyAuditChain(context.tenantId);
      if (!chain.isValid) {
        auditIntegrity = {
          id: 'auditIntegrity',
          label: 'Audit Trail Integrity',
          state: 'UNVERIFIED',
          detail: `Audit hash chain mismatch detected at entry ${chain.brokenAtId ?? 'unknown'}.`,
          verifiedAt: now,
        };
      } else if (chain.checkedCount > 0) {
        auditIntegrity = {
          id: 'auditIntegrity',
          label: 'Audit Trail Integrity',
          state: 'ACTIVE',
          detail: `SHA-256 hash chain verified across ${chain.checkedCount} event(s).`,
          verifiedAt: now,
        };
      } else {
        auditIntegrity = {
          id: 'auditIntegrity',
          label: 'Audit Trail Integrity',
          state: 'UNVERIFIED',
          detail: 'No audit events recorded yet for this tenant.',
          verifiedAt: now,
        };
      }
    } catch {
      auditIntegrity = {
        id: 'auditIntegrity',
        label: 'Audit Trail Integrity',
        state: 'UNAVAILABLE',
        detail: 'Unable to run audit hash-chain verification.',
        verifiedAt: now,
      };
    }
  }

  // 5. MFA (enforced policy + successful enrollment)
  let mfa: SecurityCapabilityEntry = {
    id: 'mfa',
    label: 'Multi-Factor Authentication (TOTP)',
    state: 'UNAVAILABLE',
    detail: 'User context required to inspect MFA enrollment posture.',
    verifiedAt: now,
  };
  if (store && context?.userId) {
    try {
      const user = store.db
        .prepare(`SELECT mfa_enabled, mfa_secret FROM e2e_users WHERE id = ?`)
        .get(context.userId) as { mfa_enabled?: number; mfa_secret?: string | null } | undefined;
      const enforced = process.env.MFA_ENFORCED?.trim().toLowerCase() === 'true';
      if (user?.mfa_enabled && user?.mfa_secret) {
        mfa = {
          id: 'mfa',
          label: 'Multi-Factor Authentication (TOTP)',
          state: enforced ? 'ACTIVE' : 'CONFIGURED',
          detail: enforced
            ? 'TOTP MFA is enrolled and tenant enforcement policy is enabled.'
            : 'TOTP MFA is enrolled for this account; global MFA enforcement is not enabled.',
          verifiedAt: now,
        };
      } else {
        mfa = {
          id: 'mfa',
          label: 'Multi-Factor Authentication (TOTP)',
          state: 'UNAVAILABLE',
          detail: 'TOTP MFA is not currently enrolled for this account.',
          verifiedAt: now,
        };
      }
    } catch {
      mfa = {
        id: 'mfa',
        label: 'Multi-Factor Authentication (TOTP)',
        state: 'UNVERIFIED',
        detail: 'Unable to determine MFA enrollment status.',
        verifiedAt: now,
      };
    }
  }

  // 6. Data residency (configured region vs verified infrastructure attestation)
  const verifiedRegion = process.env.VERIFIED_INFRA_RESIDENCY_REGION?.trim() || '';
  let tenantRegion = '';
  if (store && context?.tenantId) {
    try {
      const row = store.db
        .prepare(`SELECT data_residency_region FROM e2e_tenants WHERE id = ?`)
        .get(context.tenantId) as { data_residency_region?: string } | undefined;
      tenantRegion = row?.data_residency_region || '';
    } catch {
      tenantRegion = '';
    }
  }
  const dataResidency: SecurityCapabilityEntry = verifiedRegion
    ? {
        id: 'dataResidency',
        label: 'Data Residency',
        state: 'ACTIVE',
        detail: `Verified infrastructure residency region: ${verifiedRegion}.`,
        verifiedAt: now,
      }
    : tenantRegion
      ? {
          id: 'dataResidency',
          label: 'Data Residency',
          state: 'CONFIGURED',
          detail: `Tenant preference set to '${tenantRegion}', but underlying infrastructure residency is unverified.`,
          verifiedAt: now,
        }
      : {
          id: 'dataResidency',
          label: 'Data Residency',
          state: 'UNAVAILABLE',
          detail: 'No verified storage residency attestation is available.',
          verifiedAt: now,
        };

  return {
    generatedAt: now,
    capabilities: {
      sso,
      encryption,
      malwareScanning,
      auditIntegrity,
      mfa,
      dataResidency,
    },
    features: {
      scenarioModelerEnabled: isScenarioModelerEnabled(),
    },
  };
}
