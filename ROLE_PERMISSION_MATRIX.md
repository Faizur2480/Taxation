# Role-to-Module-to-Action Permission Matrix

Derived directly from `SqlitePlatformStore.ts` (`ROLE_PERMISSIONS_MAP`), `packages/auth/src/rbac/roles.ts` (`ROLE_DEFINITIONS`), `packages/database/src/engine/DatabaseEngine.ts` (`defaultRolePerms`), and route guards in `apps/api/src/modules/e2e/`.

## Key Security Controls
- **No `.read` gates on mutating operations:** `POST /tasks`, `PATCH /tasks/:id`, `POST /timesheets`, and `POST /timesheets/:id/submit` enforce `requirePerm('task.write')` / `requirePerm('timesheet.write')`.
- **Read-Only Hard Guard:** `AUDITOR` and `CLIENT_USER` are blocked by `requirePerm()` with HTTP `403 READ_ONLY_ROLE` on mutating HTTP verbs (`POST`/`PUT`/`PATCH`/`DELETE`), except `/rag/search` and `/reports/generate`.
- **Separation of Duties (SoD):** Server rejects self-approval of journals, workflows, and timesheets. The client-side `actorMode` reviewer dropdown in `AccountingView.tsx` has been removed so actions always execute as the authenticated session identity.
- **Tenant & Entity Isolation:** Every business query filters by `req.e2eUser.tenantId` and checks `store.assertEntityAccess(tenantId, userId, legalEntityId)`.

## Capability Matrix by Canonical Role

| Role | Companies / Entities | Transactions & GL | Tax & Compliance | Risk | Documents & Invoices | Tasks & Timesheets | Workflows & Approvals | Reports & Audit | Admin |
|---|---|---|---|---|---|---|---|---|---|
| `SUPER_ADMIN` | R/C/U/D | R/C/U/D/Approve | R/Calc/Rev/Ovr/File | R/Assign/Resolve | R/Up/Del/Inv | `task.write`, `timesheet.write` | R/Create/Approve/Reject | Gen/Export/Audit | Full |
| `COMPANY_ADMIN` | R/U (own tenant), Entities C/U | R/C/U/D/Approve | R/Calc/Rev/File | R/Assign/Resolve | R/Up/Del/Inv | `task.write`, `timesheet.write` | R/Create/Approve/Reject | Gen/Export/Audit | Users/Roles/Assign |
| `CFO` | R | R/Approve | R/Calc/Rev/Ovr/File | R/Assign/Resolve | R/Inv R | `task.write`, `timesheet.write` | Approve/Reject | Gen/Export/Audit | — |
| `TAX_DIRECTOR` | R/U | R/Approve | R/Calc/Rev/Ovr/File | R/Assign/Resolve | R/Up/Inv C | `task.write`, `timesheet.write` | Create/Approve/Reject | Gen/Export/Audit | Tax Rules |
| `PRACTICE_MANAGER` | R/C/U | R/Approve | R/Calc/Rev | R/Assign/Resolve | R/Up/Approve/Inv C | `task.write`, `timesheet.write` | R/Create/Approve/Reject | R/Gen/Export/Audit | Consultant Assign |
| `TAX_MANAGER` | R (Entity U) | R/Approve | R/Calc/Rev/Ovr/File | R/Assign/Resolve | R/Up/Inv C | `task.write`, `timesheet.write` | Create/Approve/Reject | Gen/Export/Audit | — |
| `SENIOR_TAX_CONSULTANT` | R | R | R/Calc/Pre/Rev/Ovr | R/Resolve | R/Up/Inv R | `task.write`, `timesheet.write` | R/Create/Approve/Reject | R/Gen/Export/Audit | — |
| `TAX_CONSULTANT` | R | R | R/Calc/Rev/Ovr | R/Resolve | R/Up/Inv R | `task.write`, `timesheet.write` | Approve/Reject | Gen/Export/Audit | — |
| `FINANCE_MANAGER` | R | R/C/U/Approve | R/Calc/Rev | R | R/Up/Inv C | `task.write`, `timesheet.write` | Create/Approve/Reject | Gen/Export/Audit R | — |
| `ACCOUNTANT` | R | R/C/U | R/Calc | R | R/Up/Inv C | `task.write`, `timesheet.write` | Create | Gen | — |
| `COMPLIANCE_OFFICER` | R | R | R/Precheck, Compliance Manage | R/Assign/Resolve | R/Up/Inv R | `task.write`, `timesheet.write` | R/Create | R/Gen/Export/Audit | — |
| `AUDITOR` *(Read-Only)* | R | R | R | R | R/Inv R | **Denied (403)** | Read-Only | Gen/Export/Audit | — |
| `CLIENT_RELATIONSHIP_MANAGER` | R/C/U (Companies) | — | Compliance R | — | R/Up/Inv R | `task.write`, `timesheet.write` | R/Create | R | — |
| `OPERATIONS_EXECUTIVE` | R | — | Compliance R | — | R/Up/Inv C | `task.write`, `timesheet.write` | R/Create | — | — |
| `EMPLOYEE` | — | R | — | — | R/Up | `task.write`, `timesheet.write` | R/Create | — | — |
| `CLIENT_USER` *(Read-Only)* | R (Scoped) | — | R (Scoped) | — | R/Inv R (Scoped) | **Denied (403)** | R (Scoped) | R (Scoped) | — |

Legend: `R` = read, `C` = create, `U` = update, `D` = delete, `Up` = upload, `Calc` = calculate, `Rev` = review, `Ovr` = override, `Pre` = precheck, `Inv` = invoice, `Gen` = generate.

*Note on Dual RBAC Engines:* Business routers (`/api/v1/e2e/*`) enforce `ROLE_PERMISSIONS_MAP` via `requirePerm()` plus strict read-only HTTP verb guards. Country-level module toggles and dynamic RBAC assignments are served by `RbacPermissionEngine` via `/api/v1/e2e/rbac/*` and enforced on the frontend via `canAccessRoute()` (which fails closed).
