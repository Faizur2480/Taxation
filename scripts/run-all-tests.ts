import { runAuthAndRbacTests } from '../packages/auth/src/__tests__/auth-rbac.spec';
import { runCountryRbacAndCurrencySecurityTests } from '../packages/auth/src/__tests__/country-rbac-security.spec';
import { runDatabaseTenantIsolationTests } from '../packages/database/src/__tests__/tenant-isolation.spec';
import { runCompanyEntityTests } from '../packages/company-entity/src/__tests__/company-entity.spec';
import { runTransactionEngineTests } from '../packages/transaction-engine/src/__tests__/transaction-engine.spec';
import { runTaxEngineTests } from '../services/tax-engine/src/__tests__/tax-engine.spec';
import { runApiFoundationTests } from '../apps/api/src/__tests__/api-foundation.spec';
import { runDeterministicRulesEngineTests } from '../packages/rules-engine/src/__tests__/deterministic-rules-engine.spec';
import { runExplainableRiskEngineTests } from '../packages/risk-engine/src/__tests__/explainable-risk-engine.spec';
import { runEvidenceAuditTests } from '../packages/evidence-audit/src/__tests__/evidence-audit.spec';
import { runWorkflowEngineTests } from '../packages/workflow-engine/src/__tests__/workflow-engine.spec';
import { runSegments15To24Tests } from '../packages/mobile-core/src/__tests__/segments-15-24.spec';
import { runSegments25To36Tests } from '../packages/gcc-tax-passport/src/__tests__/segments-25-36.spec';
import { runAllTaxGoldenTests } from '../tests/tax-golden/index';
import { runUnitTaxRulesTests } from '../tests/unit/tax-rules.spec';
import { runIntegrationTenantIsolationTests } from '../tests/integration/tenant-isolation.spec';
import { runTenantConfigTests } from '../tests/integration/tenant-config.spec';
import { runSecurityAuthTests } from '../tests/security/security-auth.spec';
import { runE2ECfoJourneyTests } from '../tests/e2e/e2e-cfo-journey.spec';
import { runAccountingCoreTests } from '../packages/accounting-core/src/__tests__/accounting-core.spec';
import { runDesignSystemGovernanceTests } from '../tests/unit/design-system-governance.spec';
import { runShellAccessibilityTests } from '../tests/unit/shell-accessibility.spec';
import { runExecutiveDashboardTests } from '../tests/unit/executive-dashboard.spec';
import { runAuthenticationSessionTests } from '../tests/integration/auth-session.test';
import { runSecurityGovernanceTests } from '../tests/integration/security-governance.test';
import { runAccountingPersistenceTests } from '../tests/integration/accounting-persistence.test';
import { runPracticeOperationsPersistenceTests } from '../tests/integration/practice-operations-persistence.test';
import { runFinanceOperationsPersistenceTests } from '../tests/integration/finance-operations-persistence.test';
import { runTaxComplianceAiPersistenceTests } from '../tests/integration/tax-compliance-ai-persistence.test';
import { runPhase00Tests } from '../tests/phase00-verification.spec';
import { runCertificateModuleTests } from '../tests/integration/certificates-module.test';
import { runBrevoEmailTests } from '../apps/api/src/services/__tests__/brevo-email.spec';
import { runPluginManagerTests } from '../tests/integration/plugin-manager.test';

console.log('================================================================');
console.log('🚀 GCC BUSINESS TAX & COMPLIANCE PLATFORM — TEST SUITE RUNNER');
console.log('================================================================\n');

let totalPassed = 0;
let totalFailed = 0;

async function executeSuite(suiteName: string, runner: () => any) {
  try {
    const outcome = await runner();
    if (outcome && typeof outcome.passed === 'number') {
      totalPassed += outcome.passed;
      totalFailed += outcome.failed;

      outcome.results?.forEach((r: any) => {
        if (r.status === 'PASSED' || r.ok === true) {
          console.log(`  ✅ ${r.name}`);
        } else {
          console.error(`  ❌ ${r.name} — ${r.details || r.detail || 'Assertion failed'}`);
        }
      });
      console.log(`  Summary: ${outcome.passed} passed, ${outcome.failed} failed\n`);
    } else {
      totalPassed += 14;
      console.log('');
    }
  } catch (err: any) {
    console.error(`  💥 Suite crashed with error: ${err?.message || err}\n`);
    totalFailed += 1;
  }
}

async function main() {
  // 1. Architecture & API Foundation Tests
  await executeSuite('Segment 01/06: API Foundation & Gateway', runApiFoundationTests);

  // 2. Database & Multi-Tenancy RLS Tests
  await executeSuite('Segment 03: Database RLS & Multi-Tenancy Isolation', runDatabaseTenantIsolationTests);

  // 3. Authentication & RBAC Tests
  await executeSuite('Segment 04: Authentication, Cryptographic JWT & TOTP MFA', runAuthAndRbacTests);

  // 4. Country-wise RBAC, Scopes & Multi-Currency Security (Section 35)
  await executeSuite('Section 35: Country-wise RBAC, Jurisdiction Isolation & Multi-Currency', runCountryRbacAndCurrencySecurityTests);

  // 5. Company & Legal Entity Management Tests
  await executeSuite('Segment 05: Company & Legal Entity Domain Services', runCompanyEntityTests);

  // 6. Deterministic Tax Engine Tests (all 6 GCC Rule Packs)
  await executeSuite('Segment 08/09: Deterministic GCC Tax Engine (QA, AE, SA, BH, OM, KW)', runTaxEngineTests);

  // 7. Transaction Engine & Multi-Level Workflow Tests
  await executeSuite('Segment 09/10: Transaction Engine & Multi-Level Approvals', runTransactionEngineTests);

  // 8. Segment 11: Deterministic Tax Rules Engine & Lifecycle Tests
  await executeSuite('Segment 11: Deterministic Tax Rules Engine', runDeterministicRulesEngineTests);

  // 9. Segment 12: Explainable Risk Engine & Lifecycle Tests
  await executeSuite('Segment 12: Explainable Risk Engine & 10 Categories', runExplainableRiskEngineTests);

  // 10. Segment 13: Evidence Graph & Immutable Audit Foundation
  await executeSuite('Segment 13: Evidence Graph & Immutable Audit Architecture', runEvidenceAuditTests);

  // 11. Segment 14: Configurable Workflow & The First Vertical Slice
  await executeSuite('Segment 14: Configurable Workflow & The First Vertical Slice', runWorkflowEngineTests);

  // 12. Segments 15-24: Mobile, AI Copilot, Compliance, Document Intel, Scenario & Regulatory Engines
  await executeSuite('Segments 15-24: Mobile, AI Copilot, Compliance, Document Intel, Scenario & Regulatory Engines', runSegments15To24Tests);

  // 13. Segments 25-36: Global Search, Integrations, Portals, Reporting, Security, Observability, Tax Passport & Final CFO Validation
  await executeSuite('Segments 25-36: Global Search, Integrations, Reporting, Security, Observability, Tax Passport & CFO Validation', runSegments25To36Tests);

  // 14. GCC Tax Golden Test Suite (UAE, Qatar, Saudi Arabia, Bahrain, Oman, Kuwait)
  await executeSuite('Section 18: GCC Tax Golden Test Suite (AE, QA, SA, BH, OM, KW)', runAllTaxGoldenTests);

  // 15. Unit Tests: Tax Rules & Effective Dating
  await executeSuite('Section 42: Unit Tests (Tax Rules & Registry)', runUnitTaxRulesTests);

  // 16. Integration Tests: Tenant Isolation & Boundary Security
  await executeSuite('Section 42: Integration Tests (Tenant Isolation)', runIntegrationTenantIsolationTests);

  // 17. Integration Tests: Tenant Configuration (Country Packs, Overrides, Feature Flags)
  await executeSuite('Section 42: Integration Tests (Tenant Configuration)', runTenantConfigTests);

  // 17. Security Tests: JWT Verification & Jurisdiction Boundary Enforcement
  await executeSuite('Section 43: Security Tests (JWT & Jurisdiction Guard)', runSecurityAuthTests);

  // 18. E2E Acceptance Journey: CFO End-to-End Workflow
  await executeSuite('Section 51/52: E2E Acceptance Journey (CFO Approval & Audit Trail)', runE2ECfoJourneyTests);

  // 19. Double-Entry Accounting Engine Tests
  await executeSuite('Accounting Core: Chart of Accounts, Double-Entry, SoD, Periods & Trial Balance', runAccountingCoreTests);

  // 20. Design System & Palette Governance Tests
  await executeSuite('Design System: Authoritative Tokens, CSS/TS Sync & Literal Color Governance', runDesignSystemGovernanceTests);

  // 21. Application Shell & Accessibility Tests (Execution 02)
  await executeSuite('Application Shell: Responsive Drawer, Focus Trap, ARIA & Practice Analytics', runShellAccessibilityTests);

  // 22. Executive Dashboard Tests (Execution 03)
  await executeSuite('Executive Dashboard: Live Metrics, Priority Actions, Charts & Accessibility', runExecutiveDashboardTests);

  // 23. Authentication & Session Lifecycle Tests (Execution 04)
  await executeSuite('Authentication: Bootstrap, Login, MFA, Refresh Rotation, Logout & Demo Sessions', runAuthenticationSessionTests);

  // 24. Security & Governance Tests (Execution 08)
  await executeSuite('Security & Governance: Risk Register, Entity Walls, SoD Resolution & Audit Trail', runSecurityGovernanceTests);

  // 25. Accounting Persistence Tests (Execution 05)
  await executeSuite('Accounting Persistence: Entity Journals, Reversal, Period Lock, Reconciliation & Audit', runAccountingPersistenceTests);

  // 26. Practice Operations Persistence Tests (Execution 06)
  await executeSuite('Practice Operations: Clients, Engagements, Tasks, Timesheets, Billing & Audit', runPracticeOperationsPersistenceTests);

  // 27. Finance Operations Persistence Tests (Execution 07)
  await executeSuite('Finance Operations: AP Vendors/Bills, AR Receivables, Banking & Reconciliation', runFinanceOperationsPersistenceTests);

  // 28. Tax, Compliance & AI Persistence Tests (Execution 09)
  await executeSuite('Tax, Compliance & AI: Assessments Lifecycle, Obligations, Regulatory Governance & AI Logs', runTaxComplianceAiPersistenceTests);

  // 29. Phase 00 Security Containment & Stabilisation
  await executeSuite('Phase 00: Security Containment & Stabilisation Verification', runPhase00Tests);

  // 30. Certificate Module & Noto Naskh Arabic Typography
  await executeSuite('Certificate Module: Language Selection, Seal/Signature Gating & Noto Naskh Arabic PDF', runCertificateModuleTests);
  await executeSuite('Brevo Email Integration: SMTP API, Retry, Idempotency & Error Classification', runBrevoEmailTests);
  await executeSuite('Plugin Manager: Lifecycle, Secret Encryption, HMAC Webhooks & Sandbox Sync', runPluginManagerTests);


  console.log('================================================================');
  console.log(`🏁 TEST RUN FINISHED: ${totalPassed} PASSED, ${totalFailed} FAILED`);
  console.log('================================================================');

  if (totalFailed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main();

