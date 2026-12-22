# GCC Finance OS — Frontend Forensic Audit (Phase 1)

Status: VERIFIED (read-only repository inspection completed before any code edits)

## 1. Framework & Runtime Architecture
- **Frontend**: React 19.0.1 + Vite 8.3.0 + Tailwind CSS v4.3.3 (`@tailwindcss/vite`)
- **Backend Host**: Express 4.21.2 (`server.ts`, mounts Vite dev middleware on port 3000 with `hmr: false`)
- **Persistence / Live API**: `/api/v1/e2e/*` backed by SQLite ACID store (`apps/api/src/persistence/SqlitePlatformStore.ts`), RS256 sessions, salted scrypt password hashing, server-side Gemini integration (`GeminiIntelligenceService.ts`)
- **Charting**: ECharts 6.1.0 (`src/components/charts/EChartsWrapper.tsx`)
- **Icons**: Lucide React 0.546.0
- **Routing**: Client-side state router (`currentRoute: AppRoute`) inside `src/App.tsx` with RBAC checks via `WorkspaceContext`

## 2. Critical Brand & Token Defects Found
1. **VERIFIED — Brand Palette Drift**: `src/index.css` and `packages/design-system/src/tokens/colors.ts` currently implement an older palette (`#263746` Midnight Slate / `#C2A77D` Champagne / `#F5F3EF`) instead of the authoritative brand specification:
   - Primary `#004e54`, Primary dark `#003539`, Primary tint `#eaf2f2`, Primary soft `#f2f6f6`
   - Gold `#c89211`, Gold dark `#946809`, Gold tint `#f8f3e6`
   - Ink `#172227`, Slate `#465359`, Line `#e1e6e8`, White `#ffffff`, Alternate surface `#f6f8f7`
   - Additional neutral surfaces: Pearl `#F8F7F3`, Pearl shadow `#F1F0EA` (must not replace brand or existing surface tokens)
2. **VERIFIED — Typography Drift**: `index.html`, `src/index.css`, and `packages/design-system/src/tokens/typography.ts` currently load `Inter` instead of `Manrope` (display) and `Public Sans` (body), keeping `Noto Sans Arabic` for RTL and `JetBrains Mono` / `tabular-nums` for financial figures.
3. **VERIFIED — Hardcoded Off-Brand Tailwind Classes (163 occurrences)**:
   - `src/components/views/LiveWorkflowView.tsx` (83)
   - `src/components/views/MobileSimulatorView.tsx` (15)
   - `src/components/views/ComplianceCalendarView.tsx` (9)
   - `src/components/views/ScenarioModelerView.tsx` (7)
   - `src/components/views/DocumentIntelligenceView.tsx` (7)
   - `src/components/views/RegulatoryEngineView.tsx` (5)
   - `src/components/views/NotificationQueueView.tsx` (2)
   - Remaining views/components have minor hardcoded classes (`bg-white`, `text-amber-400`, `text-emerald-400`, `bg-zinc-800`, etc.) causing light/dark contrast defects.
4. **VERIFIED — Missing Dual-Workspace Shell**: Currently a single flat sidebar lists 29 routes across 6 categories without a context-sensitive switcher between **Practice Workspace** and **Business Workspace**, and lacks a financial period selector in the top bar.
5. **VERIFIED — Missing Dedicated Enterprise Views**:
   - Practice Workspace views needing unified dedicated screens: Engagements, Tasks & Timesheets, Practice Billing, Practice Analytics, Client Profile drawer/detail view, AI Employees console.
   - Business Workspace views needing dedicated navigation and screens: Business Command Center, Accounts Payable (AP), Accounts Receivable (AR), Banking & Reconciliation, and unified Tax Workspace.
6. **VERIFIED — Missing Skip-Link & Print Styles**: `src/index.css` has `prefers-reduced-motion` and focus styles, and `App.tsx` has a skip link, but `@media print` styles for financial statements/reports are absent.
7. **VERIFIED — Over-Rounded & Consumer-Style Card Leakage**: Several views (`ComplianceCalendarView`, `DocumentIntelligenceView`, `ScenarioModelerView`, `RegulatoryEngineView`, `NotificationQueueView`, `LiveWorkflowView`) use `rounded-2xl`, `rounded-xl`, emoji icons, and bright neon tint boxes (`bg-amber-950/20 text-amber-200`, `bg-indigo-600`, `bg-emerald-600`).

## 3. Baseline Verification
- `npm run typecheck` (`tsc --noEmit`): **PASS** (exit code 0)

## 4. Functional Preservation Matrix
| Module / Area | Classification | Notes |
| --- | --- | --- |
| `WorkspaceContext.tsx` | REFACTOR | Preserve RBAC, jurisdiction, persona, currency, RTL; add `workspaceMode` (`practice` \| `business`) and `financialPeriod` |
| `LiveWorkflowView.tsx` | REFACTOR | Preserve 100% of `/api/v1/e2e/*` calls, in-memory RS256 token handling, SoD flow; replace all raw Tailwind styling with design system tokens |
| `DashboardView.tsx` | REFACTOR | Preserve `CommandCenterService`, `AccountingEngine`, `MetricDrillDownModal`, ECharts; split into context-aware Practice & Business Command Centers |
| `AccountingView.tsx` | REFACTOR | Preserve full chart of accounts, journals, trial balance, audit events; align styling and add Business Workspace sub-tabs (GL, Journals, AP, AR, Banking) |
| `ClientsCompaniesView.tsx` | REFACTOR | Preserve client onboarding, filtering, RBAC ethical walls; add Client Profile inspection drawer and Practice Workspace views |
| `TaxModulesView.tsx` & `TaxPreCheckWorkflow.tsx` | REFACTOR | Preserve deterministic tax calculations and 12-stage pre-check trace untouched; align visual presentation with brand tokens |
| `AiTaxCopilotView.tsx` | REFACTOR | Preserve AI reasoning, citations, and model integration; add structured AI execution trace cards |
| `ComplianceCalendarView.tsx` | REFACTOR | Preserve `ComplianceCalendarService`, filing modal, mobile timeline; eliminate hardcoded `amber-500`/`emerald-500`/`rounded-2xl` |
| `DocumentIntelligenceView.tsx` | REFACTOR | Preserve `DocumentIngestionPipeline`; align with design tokens and eliminate `rounded-2xl` |
| `ScenarioModelerView.tsx` | REFACTOR | Preserve `ScenarioModelerService`; fix light-mode contrast defect on disclaimer box |
| `RegulatoryEngineView.tsx` | REFACTOR | Preserve `RegulatoryMonitoringService`; eliminate hardcoded `zinc-800`/`red-950`/`emerald-950` |
| `NotificationQueueView.tsx` | REFACTOR | Preserve `NotificationQueueService`; replace emoji icons with Lucide icons and semantic tokens |
| `WorkflowApprovalsView.tsx` | REFACTOR | Preserve `WorkflowEngineService`, explicit ack checkbox, SoD |
| `RiskCenterView.tsx` | REFACTOR | Preserve live accounting control scan and transitions |
| `ExecutiveReportsView.tsx` | REFACTOR | Preserve safe CSV/JSON exports and trial balance summary |
| `ConsultancyRbacView.tsx` & `ClientPortalView.tsx` | REFACTOR | Preserve 11 personas, ethical wall enforcement, client portal isolation |
| `MobileSimulatorView.tsx` | REFACTOR | Preserve Expo simulator interactions; align outer container to brand tokens |
