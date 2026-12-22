import type { Request, Response } from 'express';
import fs from 'fs';
import { ServiceHealthDTO } from '../../../../../packages/types/src';
import { SqlitePlatformStore } from '../../persistence/SqlitePlatformStore';
import { PostgresPlatformAdapter } from '../../persistence/PostgresPlatformAdapter';
import { OidcSsoAdapter } from '../../common/auth/OidcSsoAdapter';

export class HealthController {
  private static optionalStatus(envValue: string | undefined): 'CONFIGURED_UNVERIFIED' | 'NOT_CONFIGURED' {
    return envValue && envValue.trim().length > 0 ? 'CONFIGURED_UNVERIFIED' : 'NOT_CONFIGURED';
  }

  static getHealth(): ServiceHealthDTO {
    let sqliteOk = false;
    try {
      const row = SqlitePlatformStore.getInstance().db.prepare('SELECT 1 AS ok').get() as { ok: number };
      sqliteOk = row?.ok === 1;
    } catch {
      sqliteOk = false;
    }

    return {
      status: sqliteOk ? 'HEALTHY' : 'UNHEALTHY',
      uptimeSeconds: typeof process !== 'undefined' && typeof process.uptime === 'function' ? Math.floor(process.uptime()) : 0,
      timestamp: new Date().toISOString(),
      version: '1.1.0-rc1',
      services: {
        // Reflects actual SQLite liveness probe only; external services are never marked UP without probing.
        database: sqliteOk ? 'UP' : 'DOWN',
        externalDatabase: HealthController.optionalStatus(process.env.DATABASE_URL),
        redis: HealthController.optionalStatus(process.env.REDIS_URL),
        opensearch: HealthController.optionalStatus(process.env.OPENSEARCH_URL),
        s3Storage: HealthController.optionalStatus(process.env.OBJECT_STORAGE_ENDPOINT),
        rulesEngine: 'UP',
        aiService: HealthController.optionalStatus(process.env.AI_SERVICE_URL || process.env.GEMINI_API_KEY),
      },
    };
  }

  static getLiveness(): { status: string; timestamp: string } {
    return { status: 'OK', timestamp: new Date().toISOString() };
  }

  static async getReadiness(): Promise<{ status: string; checks: Record<string, string | number | boolean>; timestamp: string }> {
    let sqliteCheck = 'ERROR';
    let ruleCount = 0;
    let ragSourceCount = 0;
    let vaultWritable = false;
    let vaultKeyStatus: 'ENABLED' | 'UNCONFIGURED' | 'INVALID' = 'UNCONFIGURED';

    try {
      const store = SqlitePlatformStore.getInstance();
      vaultKeyStatus = store.getVaultKeyStatus();
      const row = store.db.prepare('SELECT 1 AS ok').get() as { ok: number };
      sqliteCheck = row?.ok === 1 ? 'OK (SQLITE_WAL)' : 'ERROR';
      ruleCount = (store.db.prepare('SELECT COUNT(*) AS cnt FROM e2e_tax_rules').get() as { cnt: number }).cnt;
      ragSourceCount = (store.db.prepare('SELECT COUNT(*) AS cnt FROM e2e_rag_sources').get() as { cnt: number }).cnt;
      fs.accessSync(store.vaultBaseDir, fs.constants.W_OK);
      vaultWritable = true;
    } catch {
      sqliteCheck = 'ERROR';
      vaultWritable = false;
    }

    const postgresExternal =
      process.env.ENABLE_PG_READINESS_PROBE === 'true'
        ? (await PostgresPlatformAdapter.getInstance().probe()).mode
        : HealthController.optionalStatus(process.env.DATABASE_URL);
    const oidc = OidcSsoAdapter.getStatus();
    const requireVaultEncryption = process.env.NODE_ENV === 'production' || process.env.REQUIRE_VAULT_ENCRYPTION === 'true';
    const encryptionReady =
      vaultKeyStatus === 'ENABLED' || (!requireVaultEncryption && vaultKeyStatus === 'UNCONFIGURED');

    return {
      status: sqliteCheck.startsWith('OK') && vaultWritable && encryptionReady ? 'READY' : 'NOT_READY',
      checks: {
        sqlitePersistence: sqliteCheck,
        vaultWritable,
        vaultEncryptionAtRest:
          vaultKeyStatus === 'ENABLED'
            ? 'AES_256_GCM_ENABLED'
            : vaultKeyStatus === 'INVALID'
              ? 'INVALID_VAULT_ENCRYPTION_KEY'
              : requireVaultEncryption
                ? 'REQUIRED_BUT_UNCONFIGURED'
                : 'UNCONFIGURED_SET_VAULT_ENCRYPTION_KEY',
        postgresExternal,
        oidcSso: oidc.mode,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        redisCluster: HealthController.optionalStatus(process.env.REDIS_URL),
        rulePacksLoaded: `${ruleCount} versioned rules across 6 GCC jurisdictions`,
        ragSourcesIndexed: ragSourceCount,
      },
      timestamp: new Date().toISOString(),
    };
  }

  static handleLiveness(_req: Request, res: Response) {
    res.status(200).json(HealthController.getLiveness());
  }

  static handleHealth(_req: Request, res: Response) {
    const h = HealthController.getHealth();
    res.status(h.status === 'HEALTHY' ? 200 : 503).json(h);
  }

  static async handleReadiness(_req: Request, res: Response) {
    const r = await HealthController.getReadiness();
    res.status(r.status === 'READY' ? 200 : 503).json(r);
  }
}
