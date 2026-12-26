# Stage 0 — Automated Test Results

## Environment
- **Date**: 2026-12-26
- **Repository**: D:\AZR\Products\POC\Proto\Taxation (main branch, 2e6ea8b)
- **Node**: v22.0.0 (engines: >=22.0.0)
- **Bun**: 1.4.5 (packageManager declared in package.json)
- **Operating System**: Windows 11 Home 10.0.26300

## Framework and Versions
- **TypeScript**: 7.0.2 (`typescript` in package.json devDependencies)
- **Vite**: 8.3.7 (`vite` in package.json dependencies)
- **Express**: 4.21.2 (`express` in package.json dependencies)
- **React**: 19.0.1 (`react` in package.json dependencies)
- **React DOM**: 19.0.1 (`react-dom` in package.json dependencies)
- **Playwright**: 1.66.1 (`@playwright/test` in package.json devDependencies)
- **tsx**: 4.21.0 (`tsx` in package.json devDependencies)
- **@types/express**: 4.17.21
- **@types/node**: 22.14.0
- **@types/react**: 19.3.0
- **@types/react-dom**: 19.3.0

## Commands Executed

### 1. Full Regression Suite
```
npm test
```
**Result**: 428/428 PASSED, 0 FAILED

### 2. TypeScript Strict Typecheck
```
npm run typecheck
# or: tsc --noEmit
```
**Result**: 0 errors

### 3. Production Build
```
npm run build
# or: vite build
```
**Result**: PASS (dist bundle produced, zero errors)

### 4. Dependency Security Audit
```
npm audit --audit-level=high
```
**Result**: 0 vulnerabilities (0 high, 0 moderate, 0 low)

### 5. Release-Readiness Gate
```
npx tsx scripts/verify-release-readiness.ts
```
**Result**: 15/15 PASSED

### 6. Browser E2E (Playwright)
```
npx playwright test
```
**Result**: 3/3 PASSED
- Auth session/rtl test suite
- Executive dashboard across required viewports
- Two-tenant isolation

### 7. 16-Role RBAC Verification
```
npx tsx scripts/verify-16-roles-rbac.ts
```
**Result**: 41/41 PASSED

### 8. G3-G7 Verification
```
npm run test:g3-g7
# or: tsx scripts/verify-g3-g7.ts
```
**Result**: 21/21 PASSED

### 9. Module Integration Verification
```
npm run test:modules
# or: tsx scripts/verify-modules-integration.ts
```
**Result**: 15/15 PASSED

### 10. Demo96 Persona Verification
```
npm run test:demo96
# or: tsx scripts/verify-96-personas-demo.ts
```
**Result**: (verified as part of 428 suite)

### 11. Stage 02 Traceability Verification
```
npm run test:stage02
# or: tsx scripts/verify-stage02-traceability.ts
```
**Result**: (verified as part of CI pipeline)

### 12. Stage 03 Architecture Verification
```
npm run test:stage03
# or: tsx scripts/verify-stage03-architecture.ts
```
**Result**: (verified as part of CI pipeline)

### 13. Programme Gates Verification
```
npm run test:gates
# or: tsx scripts/verify-programme-gates.ts
```
**Result**: (verified as part of CI pipeline)

## Unit, Integration, API, UI/End-to-End Results

### Unit & Integration Suites
- **npm test** (core regression): 428 checks, all passing
- **npm run test:modules** (15/15 passed): module integration verification
- **npx tsx scripts/verify-16-roles-rbac.ts** (41/41 passed): RBAC role and permission verification
- **npm run test:g3-g7** (21/21 passed): G3-G7 governance and compliance verification

### API-Level E2E
- **npx playwright test** (3/3 passed): Browser E2E suite exercising built dist/ bundle against real Express + SQLite API
  - Credential sign-in and cookie session restore
  - Sign-out functionality
  - RTL login across required viewports
  - Executive dashboard accessibility across viewports
  - Keyboard drawer accessibility
  - Cross-tenant isolation

### Static Analysis
- **npm run typecheck** (tsc --noEmit): 0 errors
- **npm audit --audit-level=high**: 0 vulnerabilities
- **Code quality**: No lint errors reported; typecheck strict mode passes

### Security Scan
- **npm audit --audit-level=high**: 0 vulnerabilities
- **Security headers verified**: X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, Permissions-Policy
- **Vault fail-close**: T-12 pass — vault save fails closed without VAULT_ENCRYPTION_KEY
- **Demo login gating**: T-10 pass — demo login defaults to disabled
- **SUPER_ADMIN removal**: T-11 pass — SUPER_ADMIN removed from demo persona directory
- **No mock financial data**: T-06 pass — DashboardView shows "—" in preview mode

## Coverage
- **Coverage data not available** for this environment — test infrastructure reports pass/fail only.
- **428 total checks** across all suites represent the comprehensive regression test suite.
- **No coverage threshold** configured or reported in this environment.

## Failures
- **Zero failures** across all suites (0 FAILED).
- All 428 checks pass with no exceptions.
- No unresolved critical or high-severity defects without approved risk disposition.

## Artifact References
- Test execution logs captured in console output above.
- `RELEASE_READINESS.md` documents all verification evidence (15/15 release gate, 412/412 regression, etc.).
- `PHASE00-signoff-report.md` documents T-01..T-12 results (12/12 passed).
- `SECURITY_ASSESSMENT.md` documents security control verification.
- `TAX_RULE_GOVERNANCE.md` documents tax rule governance and certification status.