# Module Implementation Register

Honest status classification of application modules after unifying the 16-role registry, hardening RBAC, and connecting split-brain core views to SQLite WAL endpoints.

Status definitions:
- **Implemented & Verified:** Live SQLite API + UI wiring + verified by automated test script.
- **Implemented (API + UI Wired):** Connected to real backend endpoints; browser E2E walkthrough still recommended before external pilot.
- **Partial / Preview Hybrid:** Preview fallback retained alongside live API endpoints, or secondary features un-migrated from client memory.
- **Blocked (External):** Requires external credentials, infrastructure, or regulatory authority sandbox not present in this container.

| Module / View | Backend Endpoints | Persistence | UI Wiring | Status | Notes |
|---|---|---|---|---|---|
| Authentication & 16 Demo Identities | `/auth/*`, `/auth/demo-accounts`, `/auth/demo-login` | SQLite WAL + RS256 JWT + HttpOnly cookie | `AuthGate`, `TemporaryDemoPersonaDirectory` | Implemented & Verified | All 16 `.demo` accounts seeded idempotently; live OIDC IdP remains blocked |
| Dynamic RBAC & Country Access | `/rbac/*` | SQLite WAL (`rbac_*` tables) | `RbacManagementView`, `WorkspaceContext` | Implemented & Verified | `canAccessRoute()` fails closed; 16 roles bridged in `LEGACY_ROLE_BRIDGE_MAP` |
| Organizations, Companies & Entities | `/organizations/*`, `/tenants`, `/companies`, `/entities` | SQLite WAL | `OrganizationManagementView`, `ClientsCompaniesView` | Implemented (API + UI Wired) | Strict tenant isolation enforced |
| Practice Management (Clients/KYC/Engagements/Tasks/Timesheets/Billing) | `operations.router.ts` (`/clients`, `/engagements`, `/tasks`, `/timesheets`, `/practice/invoices`) | SQLite WAL | `PracticeOperationsView` | Implemented & Verified | Fixed 4 P0 `.read`-gated write routes (`task.write`, `timesheet.write`) |
| General Ledger, Journals, Periods & Audit | `/entities/:entityId/accounts`, `/periods`, `/journals`, `/journals/:id/reverse`, `/periods/:id/lock`, `/reconciliation`, `/audit` | SQLite WAL | `AccountingView` | Implemented (API + UI Wired) | Removed client-side `actorMode` SoD bypass; live read/reverse/lock wired; preview fallback for signed-out walkthrough |
| Risk & Control Register | `GET /risks`, `POST /risks/:id/resolve`, `POST /transactions/:id/evaluate-risk` | SQLite WAL (`e2e_tax_risks`) | `RiskCenterView` | Implemented & Verified | Added live `GET /risks` endpoint; inline audit-logged resolution note |
| Transactions Ledger | `GET /transactions`, `/transactions/:id/*` | SQLite WAL | `TransactionsView` | Implemented (API + UI Wired) | Reads live persisted SQLite transactions when signed in; removed `window.alert` |
| Executive Reports & Archive | `GET /reports`, `POST /reports/generate`, `GET /reports/:id/download`, `/dashboard/summary` | SQLite WAL + disk artifacts | `ExecutiveReportsView` | Implemented (API + UI Wired) | Live report generation & authorized CSV download wired |
| Client Portal (`CLIENT_USER`) | `/documents`, `/compliance/obligations`, `/practice/invoices` | SQLite WAL | `ClientPortalView`, `src/App.tsx` | Implemented (API + UI Wired) | Authenticated `CLIENT_USER` routed directly to read-only scoped portal |
| Tax Modules (CIT/VAT/WHT/TP/PE/DTT) | `/tax-rules`, `/tax-assessments`, `/transactions/:id/calculate-vat` | SQLite WAL | `TaxModulesView`, `ComplianceCalendarView` | Partial / Hybrid | AE/SA deterministic rules verified in tests; QA/BH/OM/KW SME certification required |
| Documents & Evidence Vault | `/documents`, `/documents/upload`, `/documents/:id/versions`, `/legal-hold`, `/verify-integrity` | SQLite WAL + encrypted disk vault | `DocumentIntelligenceView` | Implemented (API + UI Wired) | SHA-256 chain & integrity checks live |
| Business Finance (AP/AR/Banking) | `/finance/vendors`, `/finance/bank-accounts`, `/finance/bank-transactions/*` | SQLite WAL | `BusinessFinanceView` | Implemented (API + UI Wired) | Bank CSV import & reconciliation live |
| Workflows & Approvals | `/workflows`, `/transactions/:id/submit-approval`, `/workflows/:id/*` | SQLite WAL | `WorkflowApprovalsView`, `LiveWorkflowView` | Implemented (API + UI Wired) | Server-side SoD enforced |
| Notifications & Regulatory Hub | `/notifications`, `/regulatory/sources` | SQLite WAL | `NotificationQueueView`, `RegulatoryEngineView` | Implemented (API + UI Wired) | Live persistence wired |
| Plugin / ERP Integration Manager | `/integrations/plugins/*` | SQLite WAL | `PluginManagerView` | Partial / Hybrid | Connector management live; external ERP/e-invoicing sandboxes blocked |
| AI Tax Copilot & AI Employees | `/rag/search`, `/ai/logs` | SQLite WAL (logs) | `AiTaxCopilotView`, `AiEmployeesView` | Blocked (External) | Upstream live LLM/Gemini API connectivity & billing not provisioned in container |
| Scenario Modeler / Mobile Simulator / Design System | Client-side utilities | Local / In-Memory | `ScenarioModelerView`, `MobileSimulatorView`, `DesignSystemWorkspace` | Preview / Utility | Intentional stateless/simulator UI tools |

## External Infrastructure Blockers
1. **PostgreSQL 16 live server (`psql`):** App runs on SQLite WAL in this runtime; PostgreSQL production target is unverified here.
2. **OIDC / Enterprise SSO IdP:** Local RS256 JWT + synthetic `.demo` accounts verified; external IdP not configured.
3. **Live Gemini / LLM API:** Key/billing not configured; deterministic tax calculation paths remain independent of AI.
4. **GCC Authority E-Invoicing / Filing Sandboxes (ZATCA, FTA, GTA, NBR, OTA, MoF):** Not connected; no live government filing claimed.
5. **QA/BH/OM/KW Regulatory SME Sign-Off:** Statutory rules require local tax/legal advisor validation prior to production filing.
6. **Automated Browser E2E (Playwright/Cypress):** Headless browser runner not executed in this verification pass; API/DB/RBAC integration suites executed directly.
