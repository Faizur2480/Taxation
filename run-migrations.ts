import { PostgresPlatformAdapter } from './apps/api/src/persistence/PostgresPlatformAdapter';

process.env.DATABASE_URL = "postgresql://gcc_tax:gcc_tax_pass@localhost:5434/gcc_tax_platform";

const adapter = PostgresPlatformAdapter.getInstance();
console.log('Running migrations...');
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