/**
 * @gcc-tax/config
 * Centralized Environment Configuration & Validation Schema for Dev, Staging, and Production.
 */

export interface AppEnvironmentConfig {
  NODE_ENV: 'development' | 'staging' | 'production' | 'test';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  OBJECT_STORAGE: {
    endpoint: string;
    bucketName: string;
    region: string;
    useSSL: boolean;
  };
  OPENSEARCH_URL: string;
  AI_SERVICE_URL: string;
  OTEL_EXPORTER_OTLP_ENDPOINT: string;
  SENTRY_DSN?: string;
  AUTH: {
    issuerUrl: string;
    audience: string;
    jwtSecret?: string;
  };
  PUSH_NOTIFICATIONS: {
    fcmEnabled: boolean;
    apnsEnabled: boolean;
  };
}

export function validateEnvironment(env: Record<string, string | undefined>): { isValid: boolean; missingVars: string[] } {
  const required = [
    'DATABASE_URL',
    'REDIS_URL',
    'OBJECT_STORAGE_ENDPOINT',
    'OBJECT_STORAGE_BUCKET',
    'OPENSEARCH_URL',
    'AI_SERVICE_URL',
    'AUTH_ISSUER_URL',
  ];

  const missing = required.filter(v => !env[v]);
  return {
    isValid: missing.length === 0,
    missingVars: missing,
  };
}
