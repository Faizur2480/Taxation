/**
 * @gcc-tax/config
 * Feature Flag Service — per-tenant / per-country gating.
 *
 * Flags resolve through the same three-layer precedence as tenant config:
 *   tenant override > country pack > global core.
 *
 * All flag reads are auditable (returns the source layer that decided the value).
 * This is the mechanism the platform admin uses to turn country-specific features
 * on/off without touching code — and the mechanism that keeps AI features behind
 * a flag so they can be disabled or swapped independently.
 */

import { GCCJurisdiction } from '../../types/src';
import { resolveTenantConfig, ResolvedTenantConfig } from './tenant-config';

export type FlagSource = 'tenant' | 'country' | 'global';

export interface FlagResolution {
  key: string;
  value: boolean;
  source: FlagSource;
}

class FlagService {
  private tenantFlags = new Map<string, Record<string, boolean>>();

  /**
   * Set an explicit tenant-level flag override.
   */
  setTenantFlag(tenantId: string, key: string, value: boolean): void {
    const current = this.tenantFlags.get(tenantId) ?? {};
    this.tenantFlags.set(tenantId, { ...current, [key]: value });
  }

  /**
   * Remove a tenant-level flag override (falls back to country/global).
   */
  removeTenantFlag(tenantId: string, key: string): void {
    const current = this.tenantFlags.get(tenantId);
    if (!current) return;
    const next = { ...current };
    delete next[key];
    if (Object.keys(next).length === 0) {
      this.tenantFlags.delete(tenantId);
    } else {
      this.tenantFlags.set(tenantId, next);
    }
  }

  /**
   * Resolve a single flag for a tenant in a country.
   */
  resolve(tenantId: string, primaryCountry: GCCJurisdiction, key: string): FlagResolution {
    const config = resolveTenantConfig(tenantId, primaryCountry);

    // 1. Tenant override wins
    const tenantFlag = this.tenantFlags.get(tenantId)?.[key];
    if (tenantFlag !== undefined) {
      return { key, value: tenantFlag, source: 'tenant' };
    }

    // 2. Country pack features
    const countryFlag = config.countryPack.features[key as keyof typeof config.countryPack.features];
    if (countryFlag !== undefined) {
      return { key, value: countryFlag, source: 'country' };
    }

    // 3. Global core flags
    const globalFlag = config.global.flags[key];
    if (globalFlag !== undefined) {
      return { key, value: globalFlag, source: 'global' };
    }

    return { key, value: false, source: 'global' };
  }

  /**
   * Resolve all known flags for a tenant, grouped by source layer.
   */
  resolveAll(tenantId: string, primaryCountry: GCCJurisdiction): FlagResolution[] {
    const keys = new Set<string>();
    const config = resolveTenantConfig(tenantId, primaryCountry);

    for (const k of Object.keys(config.global.flags)) keys.add(k);
    for (const k of Object.keys(config.countryPack.features)) keys.add(k);
    for (const k of Object.keys(this.tenantFlags.get(tenantId) ?? {})) keys.add(k);

    return Array.from(keys).map((k) => this.resolve(tenantId, primaryCountry, k));
  }

  /**
   * Convenience: is a flag enabled?
   */
  isEnabled(tenantId: string, primaryCountry: GCCJurisdiction, key: string): boolean {
    return this.resolve(tenantId, primaryCountry, key).value;
  }
}

export const flagService = new FlagService();

export function isFeatureEnabled(
  tenantId: string,
  primaryCountry: GCCJurisdiction,
  key: string,
): boolean {
  return flagService.isEnabled(tenantId, primaryCountry, key);
}

export function resolveFeature(
  tenantId: string,
  primaryCountry: GCCJurisdiction,
  key: string,
): FlagResolution {
  return flagService.resolve(tenantId, primaryCountry, key);
}

export type { ResolvedTenantConfig };
