# Authentication, RBAC & Multi-Level Authorization Architecture
## GCC Business Tax & Compliance Intelligence Platform (Segment 04)

---

### 1. 5-Layer Authorization Enforcement Model

Authorization is enforced at five distinct architectural boundaries. UI permissions are for user experience only; server-side guards independently enforce permissions and tenant isolation.

```
+---------------------------------------------------------------------------------------------------------+
| LAYER 1: UI PRESENTATION LAYER                                                                          |
| • Evaluates `AuthorizationGuard.can(context, 'tax.calculate')` for component rendering & action buttons |
+----------------------------------------------------+----------------------------------------------------+
                                                     | HTTP Request (Bearer JWT + Tenant Header)
+----------------------------------------------------v----------------------------------------------------+
| LAYER 2: API GATEWAY & NESTJS CONTROLLER GUARDS                                                         |
| • `@UseGuards(JwtAuthGuard, PermissionsGuard)`                                                          |
| • Validates JWT signature, token expiration, and permission claims on routes (e.g. `/api/v1/tax/calc`)  |
+----------------------------------------------------+----------------------------------------------------+
                                                     |
+----------------------------------------------------v----------------------------------------------------+
| LAYER 3: APPLICATION SERVICE LAYER                                                                      |
| • `AuthorizationGuard.assertPermission(context, 'tax.calculate')`                                      |
| • Enforces Auditor Read-Only Invariant: Rejects any mutating operations for `AUDITOR` persona           |
+----------------------------------------------------+----------------------------------------------------+
                                                     |
+----------------------------------------------------v----------------------------------------------------+
| LAYER 4: DOMAIN BOUNDARY & CONSULTANT ETHICAL WALL                                                      |
| • `ConsultantAccessManager.validateConsultantAccess(userId, tenantId, legalEntityId)`                   |
| • Verifies explicit active assignment for external tax advisors (PwC, KPMG, Deloitte, etc.)            |
+----------------------------------------------------+----------------------------------------------------+
                                                     |
+----------------------------------------------------v----------------------------------------------------+
| LAYER 5: DATABASE ROW-LEVEL SECURITY (RLS)                                                              |
| • PostgreSQL evaluates `WHERE tenant_id = current_tenant_id()` on all SELECT, INSERT, UPDATE, DELETE    |
+---------------------------------------------------------------------------------------------------------+
```

---

### 2. 9 Enterprise Roles & Granular Permission Matrix

| Role | Personas & Typical Title | Nature | Auditor Read-Only | Key Granted Permissions |
|---|---|---|---|---|
| **SUPER_ADMIN** | Platform Super Administrator | Internal | No | `*` (All permissions across all tenants) |
| **COMPANY_ADMIN** | Tenant / Group Administrator | Internal | No | `company.*`, `entity.*`, `admin.users.manage`, `admin.consultant.assign` |
| **CFO** | Chief Financial Officer | Internal | No | `transaction.approve`, `tax.review`, `tax.file`, `approval.approve`, `report.*` |
| **TAX_MANAGER** | Group Tax Specialist | Internal | No | `tax.*`, `risk.*`, `compliance.*`, `document.*`, `approval.*`, `report.*` |
| **FINANCE_MANAGER** | Accounting Manager | Internal | No | `transaction.*`, `tax.calculate`, `document.*`, `approval.create/approve` |
| **ACCOUNTANT** | Staff Accountant / Preparer | Internal | No | `transaction.create/update`, `tax.calculate`, `document.upload`, `approval.create` |
| **TAX_CONSULTANT** | External Tax Advisory Partner | External | No (Bounded) | `tax.calculate/review/override`, `risk.resolve`, `approval.approve` *(Assigned Entities Only)* |
| **AUDITOR** | Statutory Financial Auditor | External | **YES (Strict)** | `*.read`, `report.generate`, `report.export`, `audit.read`, `audit.export` *(No Mutations)* |
| **EMPLOYEE** | General Corporate Staff | Internal | No | `transaction.read`, `document.upload`, `approval.create` |

---

### 3. Consultant Ethical Wall Architecture

External tax consulting firms often manage competing multinational corporate clients. To prevent any data leakage or conflicts of interest:
1. Consultants **MUST NOT** possess global tenant access.
2. A consultant profile is associated with one or more `ConsultantAssignmentDTO` records:
   - `assignedTenantId`: Client corporate group.
   - `assignedLegalEntityIds`: Specific country subsidiaries (e.g. only Qatar Trading Entity & UAE Services Entity).
   - `effectiveFrom` & `effectiveTo`: Time-bounded authorization window.
3. Access attempts to unassigned entities result in `403 FORBIDDEN_ETHICAL_WALL_BREACH` and are logged in the security audit ledger.

---

### 4. Auditor Read-Only Invariant

Auditors are granted broad read permissions across ledgers, calculations, risk items, and immutable audit logs, but are strictly prohibited from performing any mutating actions:
- `transaction.create` / `transaction.update` / `transaction.delete` ➔ **BLOCKED**
- `tax.override` / `tax.file` ➔ **BLOCKED**
- `approval.approve` / `approval.reject` ➔ **BLOCKED**
- `admin.*` ➔ **BLOCKED**

---

### 5. Authentication Provider Abstraction Layer

The platform core implements `IAuthProvider`, completely decoupling business logic from the specific Identity Provider (IdP):
- **Local / Passwordless:** Email + Password, One-Time Password (SMS/Email OTP), Magic Link.
- **Enterprise Keycloak:** OIDC Realm integration for on-premise private cloud deployments.
- **Auth0 Enterprise:** Multi-tenant connection routing with Universal Login.
- **Microsoft Entra ID (Azure AD):** SAML 2.0 / OIDC enterprise single sign-on with Azure Conditional Access.

---

### 6. Session Security & Remote Revocation

- **Short-lived Access Tokens (JWT):** 1 hour lifetime with RS256 asymmetric cryptographic signing.
- **Refresh Token Rotation:** Single-use refresh tokens; issuing a new access token invalidates the prior refresh token.
- **Device & Geolocation Fingerprinting:** Tracks IP address, User-Agent, Device Type (`DESKTOP`, `MOBILE`, `TABLET`), and Geolocation.
- **Remote Kill Capability:** Security administrators and users can view all active sessions across devices and trigger instant remote session revocation.
