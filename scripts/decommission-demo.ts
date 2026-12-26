import { SqlitePlatformStore } from '../apps/api/src/persistence/SqlitePlatformStore';
import { decommissionDemo96Personas } from '../apps/api/src/modules/demo-personas/demo96.seeder';

/**
 * Standalone CLI for decommissioning the temporary 96-persona demonstration layer
 * when transitioning a workspace from Commercial Demo to Controlled Pilot / Production.
 *
 * Usage: npx tsx scripts/decommission-demo.ts [--confirm]
 */
function main() {
  const confirmed = process.argv.includes('--confirm');
  const dbPath = process.env.SQLITE_DB_PATH || './data/app.sqlite';

  if (!confirmed) {
    console.log('DRY-RUN: Pass --confirm to execute live decommissioning against', dbPath);
    console.log('Actions on --confirm:');
    console.log('  1. Revoke all active demo-% sessions and refresh tokens');
    console.log('  2. Deactivate all 96 demo-% users, memberships, and role assignments');
    console.log('  3. Revoke system-demo96-seed RBAC assignments');
    console.log('  4. Preserve immutable e2e_audit_logs intact');
    console.log('  5. Ensure ENABLE_DEMO_LOGIN=false and VITE_DISABLE_DEMO_LOGIN=true in .env');
    return;
  }

  const store = new SqlitePlatformStore(dbPath);
  try {
    const result = decommissionDemo96Personas(store);
    store.appendAudit(
      'a0000000-0000-0000-0000-000000000001',
      'system-decommission-cli',
      'SUPER_ADMIN',
      'DEMO_96_DECOMMISSIONED',
      'SYSTEM',
      'demo-96-layer',
      result
    );
    console.log('Demo 96-persona layer decommissioned:', JSON.stringify(result, null, 2));
  } finally {
    store.db.close();
  }
}

main();
