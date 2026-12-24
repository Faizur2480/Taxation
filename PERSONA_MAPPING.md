# Persona-to-Identity Mapping

Maps every 1-click demo persona exposed by `GET /api/v1/e2e/auth/demo-accounts` and `src/components/auth/TemporaryDemoPersonaDirectory.tsx` to its backend identity, canonical security role, tenant, jurisdiction scope, and RBAC directory filter category.

| Demo ID | Email Handle | Canonical Role | Filter Category | Tenant Scope | Jurisdiction / Entity Scope | RBAC Bridge |
|---|---|---|---|---|---|---|
| `u-superadmin` | `superadmin@gccholdings.demo` | `SUPER_ADMIN` | `PLATFORM_ADMIN` | Tenant A | ALL jurisdictions & entities | `PLATFORM_SUPER_ADMIN` |
| `u-tenant-b` | `admin@competitor.demo` | `COMPANY_ADMIN` | `PLATFORM_ADMIN` | Tenant B (Isolated) | ALL Tenant B entities | `FIRM_ADMIN` |
| `u-cfo` | `cfo@gccholdings.demo` | `CFO` | `EXECUTIVE_TAX` | Tenant A | ALL Tenant A entities (AE RBAC) | `TAX_PARTNER_DIRECTOR` |
| `u-director` | `director@gccholdings.demo` | `TAX_DIRECTOR` | `EXECUTIVE_TAX` | Tenant A | ALL Tenant A entities (AE RBAC) | `TAX_PARTNER_DIRECTOR` |
| `u-tax-mgr` | `tax.manager@gccholdings.demo` | `TAX_MANAGER` | `EXECUTIVE_TAX` | Tenant A | AE jurisdiction | `TAX_MANAGER` |
| `u-sr-consultant` | `senior.consultant@advisory.demo` | `SENIOR_TAX_CONSULTANT` | `EXECUTIVE_TAX` | Tenant A | Assigned SA entity | `TAX_ADVISOR` |
| `u-consultant-ae` | `consultant.ae@advisory.demo` | `TAX_CONSULTANT` | `EXECUTIVE_TAX` | Tenant A | Assigned AE entity | `TAX_ADVISOR` |
| `u-practice-mgr` | `practice.manager@gccholdings.demo` | `PRACTICE_MANAGER` | `PRACTICE_CLIENT` | Tenant A | SA jurisdiction | `FIRM_ADMIN` |
| `u-crm` | `crm@gccholdings.demo` | `CLIENT_RELATIONSHIP_MANAGER` | `PRACTICE_CLIENT` | Tenant A | SA jurisdiction | `CLIENT_RELATIONSHIP_MANAGER` |
| `u-ops` | `ops@gccholdings.demo` | `OPERATIONS_EXECUTIVE` | `PRACTICE_CLIENT` | Tenant A | AE jurisdiction | `DOCUMENT_CONTROLLER` |
| `u-employee` | `employee@gccholdings.demo` | `EMPLOYEE` | `PRACTICE_CLIENT` | Tenant A | Assigned AE entity | `CLIENT_FINANCE_USER` |
| `u-client-user` | `client@saudioperations.demo` | `CLIENT_USER` | `PRACTICE_CLIENT` | Tenant A | Assigned SA entity (Read-Only Client Portal) | `CLIENT_VIEWER` |
| `u-finance-mgr` | `finance.manager@gccholdings.demo` | `FINANCE_MANAGER` | `FINANCE_AUDIT` | Tenant A | AE jurisdiction | `TAX_MANAGER` |
| `u-accountant` | `accountant@gccholdings.demo` | `ACCOUNTANT` | `FINANCE_AUDIT` | Tenant A | ALL Tenant A entities (AE RBAC) | `TAX_ANALYST` |
| `u-compliance` | `compliance@gccholdings.demo` | `COMPLIANCE_OFFICER` | `FINANCE_AUDIT` | Tenant A | AE jurisdiction | `TAX_FILING_COMPLIANCE_OFFICER` |
| `u-auditor` | `auditor@gccholdings.demo` | `AUDITOR` | `FINANCE_AUDIT` | Tenant A | ALL Tenant A entities (Read-Only) | `INTERNAL_REVIEWER_AUDITOR` |

## Authentication Flow
- Demo login (`POST /api/v1/e2e/auth/demo-login`) issues a real server-signed RS256 JWT access token (held strictly in JS memory, never `localStorage`) plus an HttpOnly refresh cookie.
- Authenticated `CLIENT_USER` sessions are routed directly to the strictly scoped read-only `ClientPortalView` in `src/App.tsx`.
- Authenticated `canAccessRoute()` in `src/context/WorkspaceContext.tsx` **fails closed** when `effectiveAccess` is missing (allowing only `dashboard` and `design-system`).
