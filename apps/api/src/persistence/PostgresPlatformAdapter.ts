import fs from 'fs';
import path from 'path';
import { Pool, PoolClient } from 'pg';

export interface PostgresProbeResult {
  configured: boolean;
  connected: boolean;
  mode: 'POSTGRES_LIVE' | 'NOT_CONFIGURED' | 'CONNECTION_ERROR';
  version?: string;
  pgvectorEnabled?: boolean;
  error?: string;
}

/**
 * Real PostgreSQL 16 + pgvector adapter with strict transaction-local tenant context
 * (`SET LOCAL app.current_tenant_id = $1`) and connection-pool cleanup.
 * Never fabricates connectivity when DATABASE_URL is absent.
 */
export class PostgresPlatformAdapter {
  private pool: Pool | null = null;
  private static instance: PostgresPlatformAdapter | null = null;

  public static getInstance(): PostgresPlatformAdapter {
    if (!PostgresPlatformAdapter.instance) {
      PostgresPlatformAdapter.instance = new PostgresPlatformAdapter();
    }
    return PostgresPlatformAdapter.instance;
  }

  public isConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
  }

  private getPool(): Pool {
    if (!this.isConfigured()) {
      throw {
        statusCode: 503,
        code: 'POSTGRES_NOT_CONFIGURED',
        message: 'DATABASE_URL is not configured. Running on local SQLite WAL persistence.',
      };
    }
    if (!this.pool) {
      this.pool = new Pool({
        connectionString: process.env.DATABASE_URL!.trim(),
        max: Math.max(2, Number(process.env.DATABASE_POOL_MAX || 15)),
        min: Math.max(0, Number(process.env.DATABASE_POOL_MIN || 1)),
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
      });
    }
    return this.pool;
  }

  public async probe(): Promise<PostgresProbeResult> {
    if (!this.isConfigured()) {
      return { configured: false, connected: false, mode: 'NOT_CONFIGURED' };
    }
    try {
      const pool = this.getPool();
      const verRes = await pool.query('SELECT version() AS ver');
      const vecRes = await pool.query("SELECT 1 FROM pg_extension WHERE extname = 'vector'");
      return {
        configured: true,
        connected: true,
        mode: 'POSTGRES_LIVE',
        version: verRes.rows[0]?.ver,
        pgvectorEnabled: vecRes.rowCount ? vecRes.rowCount > 0 : false,
      };
    } catch (err: any) {
      return {
        configured: true,
        connected: false,
        mode: 'CONNECTION_ERROR',
        error: err?.message || 'Unable to connect to PostgreSQL',
      };
    }
  }

  /**
   * Executes a callback inside a PostgreSQL transaction with strictly validated
   * transaction-local tenant context (RLS enforced; resets automatically on COMMIT/ROLLBACK).
   */
  public async withTenantTransaction<T>(
    tenantId: string,
    fn: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    if (!tenantId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
      throw {
        statusCode: 400,
        code: 'INVALID_TENANT_CONTEXT',
        message: 'A valid UUID tenantId is required for PostgreSQL RLS execution.',
      };
    }

    const client = await this.getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenantId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      // Defensive reset before returning connection to pool
      await client.query("SELECT set_config('app.current_tenant_id', '', false)").catch(() => {});
      client.release();
    }
  }

  /**
   * Applies versioned SQL migrations from infrastructure/database/migrations in order.
   */
  public async runMigrations(migrationsDir?: string): Promise<{ applied: string[]; skipped: string[] }> {
    const dir = migrationsDir || path.resolve(process.cwd(), 'infrastructure/database/migrations');
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const pool = this.getPool();
    const client = await pool.connect();
    const applied: string[] = [];
    const skipped: string[] = [];

    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS _schema_migrations (
          filename TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      const existingRes = await client.query('SELECT filename FROM _schema_migrations');
      const existing = new Set(existingRes.rows.map((r: any) => r.filename));

      for (const file of files) {
        if (existing.has(file)) {
          skipped.push(file);
          continue;
        }
        const sql = fs.readFileSync(path.join(dir, file), 'utf8');
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO _schema_migrations (filename) VALUES ($1)', [file]);
          await client.query('COMMIT');
          applied.push(file);
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      }
      return { applied, skipped };
    } finally {
      client.release();
    }
  }

  public async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}
