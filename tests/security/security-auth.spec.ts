import { JwtService } from '../../packages/auth/src/jwt/JwtService';
import { AuthorizationGuard } from '../../packages/auth/src/rbac/guard';
import { TenantContext } from '../../packages/types/src/index';
import { requireAuth, requirePermission } from '../../apps/api/src/common/middleware/auth-tenant.middleware';

export function runSecurityAuthTests() {
  const jwtService = new JwtService('test-secret-key-32-bytes-long-123456');
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];

  // 1. JWT verification with invalid signature
  const fakeToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJmYWtlIn0.invalid_signature';
  const verifyResult = jwtService.verify(fakeToken);

  if (!verifyResult.valid) {
    results.push({ name: 'Security: Tampered JWT signature strictly rejected', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: Tampered JWT signature', status: 'FAILED' });
  }

  // 2. Auditor Read-Only Invariant: Prohibit mutating actions for auditor
  const auditorContext: TenantContext = {
    tenantId: 'tenant-demo-001',
    organizationId: 'org-demo-001',
    legalEntityId: 'ENT-AE-001',
    userId: 'user-auditor-01',
    userRole: 'AUDITOR',
    userPermissions: ['transaction.read', 'tax.read', 'report.read'],
    correlationId: 'req-sec-001',
    isAuditorReadOnly: true,
  };

  const mutateDecision = AuthorizationGuard.evaluatePermission(
    auditorContext,
    'transaction.delete'
  );

  if (!mutateDecision.isAuthorized && mutateDecision.reason?.includes('read-only')) {
    results.push({ name: 'Security: Auditor role strictly prohibited from performing mutating actions', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: Auditor read-only guard', status: 'FAILED' });
  }

  // 3. Consultant Ethical Wall: Prohibit accessing unassigned legal entities
  const consultantContext: TenantContext = {
    tenantId: 'tenant-demo-001',
    organizationId: 'org-demo-001',
    legalEntityId: 'ENT-AE-001',
    userId: 'user-consultant-01',
    userRole: 'TAX_CONSULTANT',
    userPermissions: ['transaction.read', 'tax.review'],
    correlationId: 'req-sec-002',
    consultantAllowedEntityIds: ['ENT-AE-001'],
  };

  const ethicalWallCheck = AuthorizationGuard.evaluatePermission(
    consultantContext,
    'transaction.read',
    'ENT-SA-UNAUTHORIZED-099'
  );

  if (!ethicalWallCheck.isAuthorized && ethicalWallCheck.reason?.includes('Ethical Wall')) {
    results.push({ name: 'Security: Consultant ethical wall prevents cross-entity access', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: Consultant ethical wall', status: 'FAILED' });
  }

  // 4. Default JwtService instances share process-scoped runtime secret (no hardcoded literal)
  const jwtA = new JwtService();
  const jwtB = new JwtService();
  const signedToken = jwtA.sign({
    sub: 'usr-sec-01',
    email: 'sec@gcctax.test',
    fullName: 'Security Verifier',
    tenantId: 'tenant-sec-001',
    roles: ['ACCOUNTANT'],
    permissions: ['transaction.read'],
    authProvider: 'LOCAL',
  });
  const crossInstanceVerify = jwtB.verify(signedToken);
  if (crossInstanceVerify.valid && crossInstanceVerify.payload?.tenantId === 'tenant-sec-001') {
    results.push({ name: 'Security: Ephemeral runtime JWT secret signs and verifies consistently across instances', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: Ephemeral runtime JWT secret consistency', status: 'FAILED', details: crossInstanceVerify.error });
  }

  // 5. Default-deny requireAuth middleware blocks unauthenticated requests (401)
  const makeMockRes = () => {
    const state: { statusCode: number; body: any } = { statusCode: 200, body: null };
    return {
      state,
      status(code: number) { state.statusCode = code; return this; },
      json(payload: any) { state.body = payload; return this; },
    };
  };

  let nextCalledUnauth = false;
  const unauthRes = makeMockRes();
  requireAuth({ headers: {} } as any, unauthRes as any, () => { nextCalledUnauth = true; });
  if (!nextCalledUnauth && unauthRes.state.statusCode === 401 && unauthRes.state.body?.error?.code === 'UNAUTHORIZED') {
    results.push({ name: 'Security: requireAuth strictly denies unauthenticated requests with 401', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: requireAuth unauthenticated check', status: 'FAILED' });
  }

  // 6. requirePermission denies user lacking required permission (403)
  let nextCalledForbidden = false;
  const forbiddenRes = makeMockRes();
  requirePermission('admin.roles.manage')(
    {
      headers: {},
      user: {
        id: 'usr-acc-01',
        email: 'acc@test.local',
        fullName: 'Accountant',
        tenantId: 'tenant-1',
        roles: ['ACCOUNTANT'],
        permissions: ['transaction.read'],
        effectiveJurisdiction: 'UAE',
        isSuperAdmin: false,
      },
      workspaceContext: { jurisdictionCode: 'UAE' },
    } as any,
    forbiddenRes as any,
    () => { nextCalledForbidden = true; }
  );
  if (!nextCalledForbidden && forbiddenRes.state.statusCode === 403 && forbiddenRes.state.body?.error?.code === 'PERMISSION_DENIED') {
    results.push({ name: 'Security: requirePermission rejects unauthorized permission with 403', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: requirePermission forbidden check', status: 'FAILED' });
  }

  // 7. requirePermission allows user possessing required permission
  let nextCalledAllowed = false;
  const allowedRes = makeMockRes();
  requirePermission('company.read')(
    {
      headers: {},
      user: {
        id: 'usr-dir-01',
        email: 'dir@test.local',
        fullName: 'Tax Director',
        tenantId: 'tenant-1',
        roles: ['TAX_DIRECTOR'],
        permissions: ['company.read', 'tax.read'],
        effectiveJurisdiction: 'UAE',
        isSuperAdmin: false,
      },
      workspaceContext: { jurisdictionCode: 'UAE' },
    } as any,
    allowedRes as any,
    () => { nextCalledAllowed = true; }
  );
  if (nextCalledAllowed && allowedRes.state.statusCode === 200) {
    results.push({ name: 'Security: requirePermission grants access when role holds valid permission', status: 'PASSED' });
  } else {
    results.push({ name: 'Security: requirePermission authorized check', status: 'FAILED' });
  }

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
