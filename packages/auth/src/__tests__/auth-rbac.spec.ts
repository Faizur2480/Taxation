import { ROLE_DEFINITIONS } from '../rbac/roles';
import { AuthorizationGuard } from '../rbac/guard';
import { ConsultantAccessManager } from '../rbac/consultantAccess';
import { LocalAuthProvider } from '../providers/LocalAuthProvider';
import { MfaService } from '../mfa/mfaService';
import { JwtService } from '../jwt/JwtService';
import { TenantContext } from '../../../types/src';

export function runAuthAndRbacTests(): {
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

  // 1. Role Profiles Coverage (16 Canonical Roles)
  const roleKeys = Object.keys(ROLE_DEFINITIONS);
  assert(
    'RBAC: All 16 canonical enterprise roles are registered with permission profiles',
    roleKeys.length === 16 &&
      ROLE_DEFINITIONS.AUDITOR.isReadOnlyEnforced === true &&
      ROLE_DEFINITIONS.CLIENT_USER.isReadOnlyEnforced === true
  );

  // 2. Cryptographic JWT Service Verification
  const jwt = new JwtService('test-secret-key-32-bytes-long-123456');
  const token = jwt.sign(
    {
      sub: 'usr-123',
      email: 'tariq@test.com',
      fullName: 'Tariq Al-Mansoor',
      tenantId: 'tenant-1',
      roles: ['TAX_MANAGER'],
      permissions: ['tax.calculate', 'tax.review'],
      authProvider: 'LOCAL',
    },
    { expiresInSeconds: 60 }
  );

  const verification = jwt.verify(token);
  assert('JWT: Token signed and verified successfully with cryptographic HMAC-SHA256 signature', verification.valid && verification.payload?.sub === 'usr-123');

  // 3. Negative JWT Test: Tampered Signature
  const tamperedToken = token.slice(0, -4) + 'abcd';
  const tamperedResult = jwt.verify(tamperedToken);
  assert('JWT Security: Tampered signature rejected', !tamperedResult.valid && tamperedResult.error === 'Invalid JWT signature');

  // 4. Negative JWT Test: Expired Token
  const expiredToken = jwt.sign(
    {
      sub: 'usr-123',
      email: 'tariq@test.com',
      fullName: 'Tariq Al-Mansoor',
      tenantId: 'tenant-1',
      roles: ['TAX_MANAGER'],
      permissions: [],
      authProvider: 'LOCAL',
    },
    { expiresInSeconds: -10 }
  );
  const expiredResult = jwt.verify(expiredToken);
  assert('JWT Security: Expired token rejected', !expiredResult.valid && expiredResult.error === 'Token has expired');

  // 5. Real RFC 6238 TOTP MFA Engine
  const mfa = new MfaService();
  const enrollment = mfa.generateEnrollment('usr-test-01', 'user@gcccorp.com');
  assert('MFA: Enrollment generated Base32 secret and 5 single-use backup codes', !!enrollment.secretKey && enrollment.backupCodes.length === 5);

  const validTotp = mfa.computeTotpCode(enrollment.secretKey, 0);
  const isTotpValid = mfa.verifyTotpForUser('usr-test-01', validTotp);
  assert('MFA: Real RFC 6238 HMAC-SHA1 TOTP code verified successfully', isTotpValid);

  // 6. Single-Use Backup Code & Reuse Prevention Test
  const backupCode = enrollment.backupCodes[0];
  const firstUse = mfa.verifyTotpForUser('usr-test-01', backupCode);
  const secondUse = mfa.verifyTotpForUser('usr-test-01', backupCode);
  assert('MFA Security: Backup recovery code valid on first use', firstUse);
  assert('MFA Security: Reused backup recovery code immediately rejected (single-use enforced)', !secondUse);

  // 7. Negative MFA Test: Invalid OTP Code
  const invalidMfa = mfa.verifyTotpForUser('usr-test-01', '999999');
  assert('MFA Security: Invalid OTP code rejected', !invalidMfa);

  // 8. Auditor Read-Only Invariant Test
  const auditorContext: TenantContext = {
    tenantId: 'tenant-demo',
    organizationId: 'org-1',
    legalEntityId: 'entity-qa',
    userId: 'user-auditor',
    userRole: 'AUDITOR',
    userPermissions: ROLE_DEFINITIONS.AUDITOR.defaultPermissions,
    correlationId: 'test-trace-auditor',
    isAuditorReadOnly: true,
  };

  const auditorCanReadTax = AuthorizationGuard.evaluatePermission(auditorContext, 'tax.read');
  const auditorCanReadAudit = AuthorizationGuard.evaluatePermission(auditorContext, 'audit.read');
  const auditorCanMutateTx = AuthorizationGuard.evaluatePermission(auditorContext, 'transaction.create');
  const auditorCanFileTax = AuthorizationGuard.evaluatePermission(auditorContext, 'tax.file');
  const auditorCanApprove = AuthorizationGuard.evaluatePermission(auditorContext, 'approval.approve');

  assert('Auditor: Allowed read access to tax calculations and audit logs', auditorCanReadTax.isAuthorized && auditorCanReadAudit.isAuthorized);
  assert('Auditor: Blocked from mutating actions (transaction.create, tax.file, approval.approve)', 
    !auditorCanMutateTx.isAuthorized && !auditorCanFileTax.isAuthorized && !auditorCanApprove.isAuthorized);

  // 9. Consultant Ethical Wall Assignment Test
  const consultantManager = new ConsultantAccessManager();
  consultantManager.registerAssignment({
    assignmentId: 'asg-001',
    consultantUserId: 'consultant-sarah',
    consultantEmail: 'sarah.jenkins@pwc.com',
    consultantFirmName: 'PwC Tax Advisory',
    assignedTenantId: 'tenant-gcc-holdings',
    assignedLegalEntityIds: ['entity-qa-trading', 'entity-ae-services'],
    assignedByUserId: 'cfo-user',
    effectiveFrom: '2026-01-01T00:00:00Z',
    effectiveTo: '2026-12-31T23:59:59Z',
    status: 'ACTIVE',
  });

  const consultantAllowedAccess = consultantManager.validateConsultantAccess('consultant-sarah', 'tenant-gcc-holdings', 'entity-qa-trading');
  const consultantBlockedEntity = consultantManager.validateConsultantAccess('consultant-sarah', 'tenant-gcc-holdings', 'entity-sa-operations');
  const consultantBlockedTenant = consultantManager.validateConsultantAccess('consultant-sarah', 'tenant-competitor-corp');

  assert('Consultant: Authorized for explicitly assigned client entity (Qatar Trading)', consultantAllowedAccess.isAllowed);
  assert('Consultant Ethical Wall: Blocked from unassigned entity (Saudi Operations)', !consultantBlockedEntity.isAllowed);
  assert('Consultant Ethical Wall: Blocked from unassigned competitor tenant', !consultantBlockedTenant.isAllowed);

  // 10. Separation of Duties: Accountant cannot approve transactions
  const accountantContext: TenantContext = {
    tenantId: 'tenant-gcc-holdings',
    organizationId: 'org-1',
    legalEntityId: 'entity-qa',
    userId: 'user-fatima',
    userRole: 'ACCOUNTANT',
    userPermissions: ROLE_DEFINITIONS.ACCOUNTANT.defaultPermissions,
    correlationId: 'test-trace-accountant',
  };

  const accountantCanApprove = AuthorizationGuard.can(accountantContext, 'transaction.approve');
  assert('Separation of Duties: Accountant is strictly forbidden from approving transactions', !accountantCanApprove);

  return { passed, failed, results };
}
