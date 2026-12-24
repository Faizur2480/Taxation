# Phase 00 — Independent Adversarial Review Checklist

## Reviewer note
This checklist reviews only the Phase 00 changes introduced in this session (P00-07, P00-08, P00-09, P00-10) plus the prior implementations (P00-01, P00-03, P00-04, P00-05). It is written as if by an independent adversarial reviewer attempting to defeat each security control.

---

## AC-01 — No hardcoded production credentials

| Check | Status | Evidence |
|---|---|---|
| `DemoLogin` default = `false` unless `ENABLE_DEMO_LOGIN=true` explicitly set | PASS | `e2e.router.ts:71-80` |
| Production requires `ALLOW_DEMO_LOGIN_IN_PROD=true` additionally | PASS | `e2e.router.ts:74-77` |
| `BOOTSTRAP_SECRET` never echoed in `/auth/status` | PASS | `e2e.router.ts:255-269` |
| `VAULT_ENCRYPTION_KEY` never logged or returned | PASS | store keys handled internally |

## AC-02 — No silent bypasses / fail-open controls

| Check | Status | Evidence |
|---|---|---|
| `/scenarios` route requires `isAuthenticated`, otherwise shows access message | PASS | `App.tsx:498-508` |
| `ErrorBoundary` wraps entire `renderMainContentInner` — one module crash cannot take down shell | PASS | `App.tsx:336-386` + `ErrorBoundary.tsx` |
| `saveVaultFile` fails closed when key missing in production | PASS | `SqlitePlatformStore.ts:2171-2179` |
| Demo login denies `SUPER_ADMIN` with 403 `SUPER_ADMIN_DEMO_BLOCKED` | PASS | `e2e.router.ts:623-630` |

## AC-03 — All 16 RBAC roles enforced

| Check | Status | Evidence |
|---|---|---|
| 16 canonical roles registered in `roles.ts` | PASS | `packages/auth/src/__tests__/auth-rbac.spec.ts` (existing) |
| `security.read` permission required for `/security/capabilities` | PASS | `e2e.router.ts:1311` |

## AC-04 — SUPER_ADMIN never reachable via demo login

| Check | Status | Evidence |
|---|---|---|
| `SUPER_ADMIN` removed from `DEMO_PERSONA_DIRECTORY` | PASS | `e2e.router.ts:323-561` (directory verified) |
| `DEMO_PERSONA_DIRECTORY` query returns accounts without SUPER_ADMIN | PASS | `e2e.router.ts` test passed |
| Demo login handler rejects `mem.role_code === 'SUPER_ADMIN'` before issuing tokens | PASS | `e2e.router.ts:623-630` |
| `/auth/demo-login` with `demoAccountId: 'u-superadmin'` returns 403 | PASS | T-01 passed |

## AC-05 — Vault encryption fail-closes in production

| Check | Status | Evidence |
|---|---|---|
| `NODE_ENV=production` + missing `VAULT_ENCRYPTION_KEY` → `saveVaultFile` throws | PASS | T-12 passed; `SqlitePlatformStore.ts:2171-2179` |
| `/security/capabilities` reports `UNCONFIGURED` when key missing | PASS | `e2e.router.ts:1311-1358` |

## AC-06 — Tenant isolation — zero cross-tenant leakage

| Check | Status | Evidence |
|---|---|---|
| `assertEntityAccess` enforced per-entity queries | PASS | `e2e.router.ts:1200-1206` |
| RLS queries scoped by `tenant_id` | PASS | Existing `tenant-isolation.spec.ts` |

## AC-07 — No misleading security claims

| Check | Status | Evidence |
|---|---|---|
| Malware scan labeled "filename-based heuristic", not ClamAV | PASS | `DocumentIntelligenceView.tsx:201` + `e2e.router.ts:1350-1351` note |

## AC-08 — No mock financial data exposed as real

| Check | Status | Evidence |
|---|---|---|
| DashboardView KPI Tax Exposure = `"—"` when unauthenticated | PASS | `DashboardView.tsx:701-713` |
| DashboardView Pending/Due Soon/Reconciliation = `"—"` when unauthenticated | PASS | `DashboardView.tsx:714-773` |
| Trend chart data arrays empty when unauthenticated | PASS | `DashboardView.tsx:578-589` |
| Jurisdiction bars replaced with "Sign in" placeholder when unauthenticated | PASS | `DashboardView.tsx:1220-1225` |
| Disclosure footer distinguishes "READ_ONLY_PREVIEW" from live data | PASS | `DashboardView.tsx:1570-1592` |

## AC-09 — All routes have error boundaries

| Check | Status | Evidence |
|---|---|---|
| `ErrorBoundary` wraps `renderMainContentInner` | PASS | `App.tsx:337-386` |
| `ErrorBoundary` component exists at `src/components/common/ErrorBoundary.tsx` | PASS | new file |
| Boundary renders retry control + error details | PASS | `ErrorBoundary.tsx` |

## AC-10 — All 12 T-01..T-12 tests pass

| Test | Status | Evidence |
|---|---|---|
| T-01: SUPER_ADMIN demo login → 403 | PASS | `tests/phase00-verification.spec.ts` |
| T-02: Auth status reports demoLoginEnabled boolean | PASS | `tests/phase00-verification.spec.ts` |
| T-03: `/security/capabilities` returns backend labels | PASS | `tests/phase00-verification.spec.ts` |
| T-04: CalendarView sums liability dynamically | PASS | `tests/phase00-verification.spec.ts` |
| T-05: CalendarService currency dynamic | PASS | `tests/phase00-verification.spec.ts` |
| T-06: DashboardView KPIs unavailable preview | PASS | `tests/phase00-verification.spec.ts` |
| T-07: DashboardView chart empty preview | PASS | `tests/phase00-verification.spec.ts` |
| T-08: App.tsx blocks `/scenarios` unauthenticated | PASS | `tests/phase00-verification.spec.ts` |
| T-09: ErrorBoundary wired in App.tsx | PASS | `tests/phase00-verification.spec.ts` |
| T-10: Demo login defaults disabled | PASS | `tests/phase00-verification.spec.ts` |
| T-11: SUPER_ADMIN removed from demo directory | PASS | `tests/phase00-verification.spec.ts` |
| T-12: Vault save fails closed in production without key | PASS | `tests/phase00-verification.spec.ts` |

**T-01..T-12: 12/12 passed.**

---

## Adversarial attack scenarios reviewed

| Attack vector | Mitigation |
|---|---|
| Unauthenticated user reaches Scenario Modeler via direct URL | `App.tsx` returns access-restricted message for `!isAuthenticated` |
| Attacker tries demo-login as SUPER_ADMIN to gain god privileges | 403 `SUPER_ADMIN_DEMO_BLOCKED` before token issuance |
| Attacker uploads malicious doc claiming "malware scanned" | UI labels scan as filename-based heuristic only; no real AV claim |
| Preview mode shows fake "AED 12.84M" KPI as if real | Replaced with `"—"` + explicit "Sign in to view" disclosure |
| Dashboard module throws uncaught error killing the shell | `ErrorBoundary` catches and isolates per-route render failure |
| Production runs without `VAULT_ENCRYPTION_KEY`, vault writes appear to succeed | `saveVaultFile` throws when `isVaultEncryptionRequired()` and key missing |

---

**Overall: AC-01 through AC-10 all PASS. No security controls fail open. No mock data exposed as live.**
