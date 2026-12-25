# Canonical Role Registry

Authoritative registry of all **16 canonical security roles** defined in `packages/types/src/index.ts` (`AppRole`), `packages/auth/src/rbac/roles.ts` (`ROLE_DEFINITIONS`), `packages/database/src/engine/DatabaseEngine.ts` (`defaultRolePerms`), `apps/api/src/persistence/SqlitePlatformStore.ts` (`ROLE_PERMISSIONS_MAP`), and `apps/api/src/modules/e2e/rbac.catalogue.ts` (`LEGACY_ROLE_BRIDGE_MAP`).

`src/types/rbac.ts` (`ConsultancyRole`) now aliases `AppRole` directly so there is one unified role type across frontend, packages, and API.

| # | Canonical Role (`AppRole`) | Category | Read-Only Enforced | Country RBAC Bridge Role | Default Tenant / Scope | Synthetic Demo Account (`.demo`) |
|---|---|---|---|---|---|---|
| 1 | `SUPER_ADMIN` | Platform | No | `PLATFORM_SUPER_ADMIN` | Tenant A (`ALL`) | `u-superadmin` / `superadmin@gccholdings.demo` |
| 2 | `COMPANY_ADMIN` | Admin | No | `FIRM_ADMIN` | Tenant B (`ALL`) | `u-tenant-b` / `admin@competitor.demo` |
| 3 | `CFO` | Executive | No | `TAX_PARTNER_DIRECTOR` | Tenant A (`ALL` / AE RBAC) | `u-cfo` / `cfo@gccholdings.demo` |
| 4 | `TAX_DIRECTOR` | Executive | No | `TAX_PARTNER_DIRECTOR` | Tenant A (`ALL` / AE RBAC) | `u-director` / `director@gccholdings.demo` |
| 5 | `PRACTICE_MANAGER` | Practice | No | `FIRM_ADMIN` | Tenant A (`SA`) | `u-practice-mgr` / `practice.manager@gccholdings.demo` |
| 6 | `TAX_MANAGER` | Tax | No | `TAX_MANAGER` | Tenant A (`AE`) | `u-tax-mgr` / `tax.manager@gccholdings.demo` |
| 7 | `SENIOR_TAX_CONSULTANT` | Tax | No | `TAX_ADVISOR` | Tenant A (`SA` entity) | `u-sr-consultant` / `senior.consultant@advisory.demo` |
| 8 | `TAX_CONSULTANT` | Tax | No | `TAX_ADVISOR` | Tenant A (`AE` entity) | `u-consultant-ae` / `consultant.ae@advisory.demo` |
| 9 | `FINANCE_MANAGER` | Finance | No | `TAX_MANAGER` | Tenant A (`AE`) | `u-finance-mgr` / `finance.manager@gccholdings.demo` |
| 10 | `ACCOUNTANT` | Finance | No | `TAX_ANALYST` | Tenant A (`ALL` / AE RBAC) | `u-accountant` / `accountant@gccholdings.demo` |
| 11 | `COMPLIANCE_OFFICER` | Governance | No | `TAX_FILING_COMPLIANCE_OFFICER` | Tenant A (`AE`) | `u-compliance` / `compliance@gccholdings.demo` |
| 12 | `AUDITOR` | Audit | **Yes** | `INTERNAL_REVIEWER_AUDITOR` | Tenant A (`ALL` / AE RBAC) | `u-auditor` / `auditor@gccholdings.demo` |
| 13 | `CLIENT_RELATIONSHIP_MANAGER` | Practice | No | `CLIENT_RELATIONSHIP_MANAGER` | Tenant A (`SA`) | `u-crm` / `crm@gccholdings.demo` |
| 14 | `OPERATIONS_EXECUTIVE` | Operations | No | `DOCUMENT_CONTROLLER` | Tenant A (`AE`) | `u-ops` / `ops@gccholdings.demo` |
| 15 | `EMPLOYEE` | Internal | No | `CLIENT_FINANCE_USER` | Tenant A (`AE` entity) | `u-employee` / `employee@gccholdings.demo` |
| 16 | `CLIENT_USER` | External | **Yes** | `CLIENT_VIEWER` | Tenant A (`SA` entity) | `u-client-user` / `client@saudioperations.demo` |

## Invariants
- **Read-Only Defense-in-Depth:** `AUDITOR` and `CLIENT_USER` have no mutating permissions in `ROLE_PERMISSIONS_MAP`, `ROLE_DEFINITIONS`, or `defaultRolePerms`. In addition, `requirePerm()` in `apps/api/src/modules/e2e/e2e.router.ts` explicitly rejects any `POST`, `PUT`, `PATCH`, or `DELETE` by `AUDITOR` or `CLIENT_USER` with HTTP `403 READ_ONLY_ROLE` (except read-only computation/search endpoints `/rag/search` and `/reports/generate`).
- **Demo Accounts Isolation:** All 16 accounts are synthetic `.demo` identities provisioned idempotently by `SqlitePlatformStore.ensureCanonicalDemoPersonasSeeded()` using `INSERT OR IGNORE`, and are only exposed when `isDemoLoginEnabled()` is active. No production credentials or passwords are stored in documentation or source code.
