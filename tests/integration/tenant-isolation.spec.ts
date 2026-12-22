import { DatabaseEngine } from '../../packages/database/src/engine/DatabaseEngine';

export function runIntegrationTenantIsolationTests() {
  const db = DatabaseEngine.getInstance();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];

  const tenant1 = 'a0000000-0000-0000-0000-000000000001';
  const tenant2 = 'a0000000-0000-0000-0000-000000000002';

  // 1. Verify Tenant 1 query returns only Tenant 1 records
  const allTransactions = Array.from(db.transactions.values());
  const tenant1Transactions = db.rlsGuard(allTransactions, tenant1);
  const hasOnlyTenant1 = tenant1Transactions.every((t) => t.tenantId === tenant1);

  if (hasOnlyTenant1 && tenant1Transactions.length > 0) {
    results.push({ name: 'Integration: Tenant 1 transaction query strictly isolated to Tenant 1', status: 'PASSED' });
  } else {
    results.push({ name: 'Integration: Tenant 1 isolation', status: 'FAILED' });
  }

  // 2. Cross-tenant leakage verification
  const hasTenant2Leak = tenant1Transactions.some((t) => t.tenantId === tenant2);
  if (!hasTenant2Leak) {
    results.push({ name: 'Integration: Cross-tenant data isolation verified with 0 record leakage', status: 'PASSED' });
  } else {
    results.push({ name: 'Integration: Cross-tenant leakage check', status: 'FAILED' });
  }

  // 3. Negative test: Empty tenant ID is blocked
  let rlsBlocked = false;
  try {
    db.rlsGuard(allTransactions, '');
  } catch (_e) {
    rlsBlocked = true;
  }

  if (rlsBlocked) {
    results.push({ name: 'Integration: Unauthenticated or missing tenant context strictly rejected with RLS violation', status: 'PASSED' });
  } else {
    results.push({ name: 'Integration: Missing tenant context check', status: 'FAILED' });
  }

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
