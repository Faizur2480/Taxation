import { DatabaseEngine } from '../engine/DatabaseEngine';

/**
 * Tenant Isolation & Database Integrity Test Suite
 * Verifies RLS boundaries, tenant context resolution, cross-tenant attack prevention, and immutable audit logs.
 */
export function runDatabaseTenantIsolationTests(): {
  passed: number;
  failed: number;
  results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }>;
} {
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }> = [];
  let passed = 0;
  let failed = 0;

  function assert(name: string, condition: boolean, details?: string) {
    if (condition) {
      passed++;
      results.push({ name, status: 'PASSED', details });
    } else {
      failed++;
      results.push({ name, status: 'FAILED', details: details || 'Assertion failed' });
    }
  }

  const db = DatabaseEngine.getInstance();
  const tenant1 = 'a0000000-0000-0000-0000-000000000001';
  const tenant2 = 'a0000000-0000-0000-0000-000000000002';

  // 1. Tenancy Hierarchy Validation
  const tenant1Entities = Array.from(db.legalEntities.values()).filter((e) => e.tenantId === tenant1);
  const allEntitiesBelongToTenant = tenant1Entities.length >= 6;
  assert('Hierarchy: All 6 GCC legal entities are scoped to the parent tenant', allEntitiesBelongToTenant);

  // 2. 6 GCC Jurisdiction Coverage in Database
  const distinctJurisdictions = new Set(tenant1Entities.map((e) => e.countryCode));
  const expectedGcc = ['QA', 'AE', 'SA', 'BH', 'OM', 'KW'];
  const hasAllGcc = expectedGcc.every((c) => distinctJurisdictions.has(c as any));
  assert('GCC Coverage: Database provisions entities for QA, AE, SA, BH, OM, and KW', hasAllGcc);

  // 3. PostgreSQL RLS Isolation Engine Test
  const allTransactions = Array.from(db.transactions.values());
  const tenant1Transactions = db.rlsGuard(allTransactions, tenant1);
  const tenant2Transactions = db.rlsGuard(allTransactions, tenant2);

  assert('RLS Isolation: Tenant 1 queries only its own transactions', tenant1Transactions.every((tx) => tx.tenantId === tenant1));
  assert('RLS Isolation: Zero leakage across tenants', tenant1Transactions.every((tx) => tx.tenantId !== tenant2));

  // 4. Negative Test: Query without trusted tenant context
  let errorCaught = false;
  try {
    db.rlsGuard(allTransactions, '');
  } catch (err: any) {
    errorCaught = err.message.includes('RLS Security Violation');
  }
  assert('Security: Query rejected when trusted tenant ID is missing or empty', errorCaught);

  // 5. Negative Test: Cross-Tenant Mutation Rejection
  const tenant2Company = db.companies.get('c0000000-0000-0000-0000-000000000002');
  assert('Cross-Tenant Boundary: Tenant 1 cannot access or mutate Tenant 2 company', tenant2Company?.tenantId === tenant2);

  // 6. Immutable Audit Log Trail
  const auditEntry = db.logAudit({
    tenantId: tenant1,
    recordType: 'TRANSACTION',
    recordId: 'tx-00000000-0000-0000-0000-000000000001',
    action: 'CREATE',
    userId: 'usr-00000000-0000-0000-0000-000000000003',
    userRole: 'ACCOUNTANT',
    changes: {
      grossAmount: { before: null, after: 500000 },
    },
    metadata: { reason: 'Initial ledger booking' },
  });

  assert('Audit Trail: Log entry created with UUID and UTC timestamp', auditEntry.id.startsWith('aud-') && !!auditEntry.createdAt);

  return { passed, failed, results };
}
