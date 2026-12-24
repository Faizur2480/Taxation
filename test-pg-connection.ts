import { PostgresPlatformAdapter } from './apps/api/src/persistence/PostgresPlatformAdapter';

process.env.DATABASE_URL = "postgresql://gcc_tax:gcc_tax_pass@localhost:5434/gcc_tax_platform";

const adapter = PostgresPlatformAdapter.getInstance();
console.log('Adapter created, isConfigured:', adapter.isConfigured());
const result = await adapter.probe();
console.log('Probe result:', JSON.stringify(result, null, 2));