import 'dotenv/config';
import { PostgresPlatformAdapter } from './apps/api/src/persistence/PostgresPlatformAdapter';

// Uses DATABASE_URL from the environment only — no hardcoded credentials.
if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
  console.error('DATABASE_URL is not set. Configure it to probe a PostgreSQL instance.');
  process.exit(1);
}

const adapter = PostgresPlatformAdapter.getInstance();
console.log('Adapter created, isConfigured:', adapter.isConfigured());
const result = await adapter.probe();
console.log('Probe result:', JSON.stringify(result, null, 2));
await adapter.close();
