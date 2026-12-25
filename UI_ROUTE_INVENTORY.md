# GCC Finance OS — UI Route Inventory

All existing routes are preserved; new workspace-aligned routes are layered on top of the single shared navigation architecture.

## Practice Workspace Routes
| Route ID | Label (EN) | Label (AR) | Backing Component | Data Source |
| --- | --- | --- | --- | --- |
| `dashboard` (practice mode) | Practice Command Center | مركز قيادة الممارسة | `DashboardView` | `CommandCenterService`, `AccountingEngine`, `CONSULTANCY_CLIENTS` |
| `clients` | Client Portfolio | محفظة العملاء | `ClientsCompaniesView` | `CONSULTANCY_CLIENTS` + local onboard |
| `engagements` | Engagements | التعاقدات والمشاريع | `PracticeOperationsView` | Derived from `CONSULTANCY_CLIENTS` + engagement tracker |
| `tasks-timesheets` | Tasks & Timesheets | المهام وساعات العمل | `PracticeOperationsView` | `ComplianceCalendarService` + session time log |
| `billing` | Billing | الفوترة والتحصيل | `PracticeOperationsView` | Practice retainer ledger (derived, non-fabricated) |
| `documents` | Documents | المستندات وخزينة الأدلة | `DocumentIntelligenceView` | `DocumentIngestionPipeline` |
| `compliance` | Compliance | الامتثال النظامي | `ComplianceCalendarView` | `ComplianceCalendarService` |
| `ai-employees` | AI Employees | الموظفون الرقميون | `AiEmployeesView` | Live assistant queue + links to `ai-copilot` & `live-workflow` |
| `practice-analytics` | Practice Analytics | تحليلات الممارسة | `PracticeOperationsView` | ECharts over live client, entity, compliance & ledger counts |

## Business Workspace Routes
| Route ID | Label (EN) | Label (AR) | Backing Component | Data Source |
| --- | --- | --- | --- | --- |
| `dashboard` (business mode) | Business Command Center | مركز قيادة الأعمال | `DashboardView` | `CommandCenterService`, `AccountingEngine` |
| `companies` / `entities` | Company Workspace | مساحة الشركة والكيانات | `ClientsCompaniesView` | `CompanyEntityService` |
| `accounting` | General Ledger | دفتر الأستاذ العام | `AccountingView` | `AccountingEngine` |
| `journals` | Journals | قيود اليومية | `AccountingView` (journals tab) | `AccountingEngine` |
| `accounts-payable` | Accounts Payable | الذمم الدائنة | `BusinessFinanceView` | `AccountingEngine` ledger accounts & transactions |
| `accounts-receivable` | Accounts Receivable | الذمم المدينة | `BusinessFinanceView` | `AccountingEngine` ledger accounts & transactions |
| `banking` | Banking | البنوك والتسويات | `BusinessFinanceView` | `AccountingEngine` cash/bank ledger |
| `reports` | Financial Reports | التقارير المالية | `ExecutiveReportsView` | `AccountingEngine` + safe CSV/JSON export |
| `tax-workspace` | Tax Workspace | مساحة الضرائب | `TaxWorkspaceHubView` | Hub linking CIT, VAT, WHT, TP, PE, Treaties, Pre-Check |
| `compliance` | Compliance Calendar | تقويم الامتثال | `ComplianceCalendarView` | `ComplianceCalendarService` |
| `documents` | Documents | المستندات | `DocumentIntelligenceView` | `DocumentIngestionPipeline` |
| `ai-copilot` | AI Finance Copilot | المساعد المالي الذكي | `AiTaxCopilotView` | Deterministic + Gemini rationale |

## Preserved Platform & Statutory Routes
- `live-workflow` — Live Persisted E2E Workflow (`/api/v1/e2e/*` SQLite + Gemini + RS256)
- `tax-precheck` — 12-Stage Deterministic Tax Pre-Check Engine
- `transactions` — Cross-Border Ledger Transactions
- `workflows` — Workflow & Approvals Queue (SoD)
- `tax-cit`, `tax-vat`, `tax-wht`, `tax-tp`, `tax-pe`, `tax-treaties` — Statutory Tax Modules
- `risk-center` — Risk & Control Register
- `contracts`, `invoices`, `integrations` — Specialized Domain Modules (`GenericModuleView`)
- `scenarios` — Tax Scenario Modeler (Digital Tax Twin)
- `regulatory` — Regulatory Change Engine
- `notifications-center` — Notification Queue
- `mobile-app` — Mobile App Simulator
- `settings` — RBAC, Access Matrix & Security (`admin:all`)
- `design-system` — Design Tokens & UI Component Showcase
