# Architecture Dependency Diagram & Boundaries
## GCC Business Tax & Compliance Intelligence Platform

### Layered Architecture & Boundary Enforcement

```
+-----------------------------------------------------------------------------+
|                               WEB APPLICATION (apps/web)                    |
| Next.js App Router • React 19 • Tailwind CSS • Design System • Apache ECharts |
+-----------------------------------------------------------------------------+
                                       │
                                       │ HTTP / REST (OpenAPI 3.1)
                                       │ Strict JSON Envelopes
                                       ▼
+-----------------------------------------------------------------------------+
|                          API FOUNDATION (apps/api)                          |
|  Express / NestJS • JWT Bearer Auth • Tenant Context Middleware             |
|  Security Headers (Helmet) • Correlation ID • Rate Limiting • Error Filter   |
+-----------------------------------------------------------------------------+
                                       │
                                       │ In-process Application Services
                                       ▼
+-----------------------------------------------------------------------------+
|                             APPLICATION SERVICES                            |
|  CompanyEntityService • TransactionService • WorkflowService • AuthService   |
|  MfaService • AuditService • DashboardService                                |
+-----------------------------------------------------------------------------+
                 │                                             │
                 │ Pure Input/Output                           │ SQL / RLS
                 ▼                                             ▼
+----------------------------------+          +-------------------------------+
|    DETERMINISTIC TAX ENGINE      |          |     PERSISTENT DATA LAYER     |
|   (services/tax-engine)          |          |     (packages/database)       |
|                                  |          |                               |
| • SaudiRulePack (ZATCA)          |          | • PostgreSQL + Row Level Sec  |
| • UAERulePack (FTA EmaraTax)     |          | • Tenants, Companies, Entities|
| • QatarRulePack (GTA Dhareeba)   |          | • Transactions, Ledgers, Lines|
| • BahrainRulePack (NBR)          |          | • Approvals, Steps, History   |
| • OmanRulePack (OTA)             |          | • Audit Log (Append-Only)     |
| • KuwaitRulePack (MoF)           |          | • S3 Storage / Redis Session  |
+----------------------------------+          +-------------------------------+
```

### Dependency Rules (Strict Boundaries):

1. **`apps/web` (Client UI)**:
   - DEPENDS ON: `packages/api-client`, `packages/types`, `packages/design-system`
   - FORBIDDEN TO IMPORT: `apps/api`, `packages/database`, `packages/auth/src/providers/*`, `services/tax-engine/*` internals.

2. **`apps/api` (Backend API)**:
   - DEPENDS ON: `packages/auth`, `packages/company-entity`, `packages/transaction-engine`, `packages/database`, `services/tax-engine`, `packages/types`
   - FORBIDDEN TO IMPORT: `apps/web` or browser-only libraries.

3. **`services/tax-engine` (Deterministic Tax Engine)**:
   - DEPENDS ON: `packages/domain-contracts`, `packages/types`
   - INDEPENDENT of: HTTP, Database, React, Web, Express. Pure deterministic TypeScript calculation.

4. **`packages/database` (Data Persistence & RLS)**:
   - DEPENDS ON: `packages/types`
   - Contains PostgreSQL migration scripts, schemas, connection pooling, and Row Level Security enforcement (`SET LOCAL app.current_tenant_id = $tenant_id`).

5. **`packages/auth` (Authentication & RBAC)**:
   - Implements `IAuthProvider` abstraction (Auth0, Keycloak, Entra ID, Local/Dev) with cryptographic JWT verification, RFC 6238 TOTP MFA, single-use hashed recovery codes, and RBAC permission guards.
