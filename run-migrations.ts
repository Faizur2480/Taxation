import 'dotenv/config';
import { PostgresPlatformAdapter } from './apps/api/src/persistence/PostgresPlatformAdapter';

// PostgreSQL migrations require an explicit DATABASE_URL.
// Never hardcode credentials — configure via environment or .env.
if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
  console.error(
    'MIGRATION ERROR: DATABASE_URL is not set.\n' +
      'Set DATABASE_URL to a disposable/test PostgreSQL instance before running migrations.\n' +
      'Example: DATABASE_URL=postgresql://user:pass@localhost:5432/dbname npx tsx run-migrations.ts'
  );
  process.exit(1);
}

const adapter = PostgresPlatformAdapter.getInstance();
console.log('Running migrations against configured DATABASE_URL...');
try {
  const result = await adapter.runMigrations();
  console.log('Migrations applied:', result.applied);
  console.log('Migrations skipped:', result.skipped);
  console.log('SUCCESS: All migrations completed');
} catch (err: any) {
  console.error('MIGRATION ERROR:', err.message);
  console.error(err.stack);
  process.exit(1);
} finally {
  await adapter.close();
}
