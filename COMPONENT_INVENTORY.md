# GCC Finance OS — Shared Component Inventory

## Design System Package (`packages/design-system/src/components/`)
- `Card.tsx` (`Card`, `KPICard`) — Flat enterprise card container & compact KPI tile (single elevation, tabular numerals)
- `Button.tsx` — Primary (`#004e54`), secondary, outline, ghost, danger, success actions
- `StatusBadge.tsx` (`StatusBadge`, `RiskBadge`) — Semantic status indicators with explicit text labels (no hue-only signaling)
- `Table.tsx` — High-density sortable-ready data table with loading skeleton and empty state
- `Input.tsx`, `AmountInput.tsx` — Accessible labelled inputs with focus ring and error state
- `Modal.tsx`, `CommandPalette.tsx` — Accessible dialog & global search patterns
- `AIMessage.tsx`, `ApprovalPanel.tsx`, `RiskCard.tsx`, `TaxCalculationStepper.tsx` — Domain-specific AI, SoD approval, and tax tracing primitives
- `Skeleton.tsx`, `EmptyState.tsx`, `ErrorState.tsx`, `PermissionDenied.tsx`, `DataDensityToggle.tsx`, `Tabs.tsx`, `FinancialChart.tsx`

## Shared Application UI Primitives (`src/components/ui/`)
- `PageHeader.tsx` — Unified page title, scope context, breadcrumbs/back link, and contextual primary/secondary actions
- `FilterBar.tsx` — Segmented status tabs, search field, and dropdown filter strip
- `MetricStrip.tsx` — Horizontal hairline-divided KPI summary strip (no nested box clutter)
- `CurrencyAmount.tsx` — Locale-aware tabular numeric display with LTR bidi isolation in Arabic RTL
- `DrawerPanel.tsx` — Slide-over detail panel (Client Profile, evidence inspection, audit details)
- `EvidencePanel.tsx` — Shared SHA-256 / Merkle / rule version evidence display block
- `AuditTrailPanel.tsx` — Chronological hash-chained audit timeline table
- `AiExecutionCard.tsx` — Standard AI interaction trace (request, interpretation, proposed action, evidence, confidence, approval gate, status)

## Shared Shell Components (`src/components/shell/`)
- `Sidebar.tsx` — Dual-workspace rail (`#003539` / `#004e54` dark rail with `#c89211` active indicator), workspace switcher, collapsible platform modules, mobile drawer
- `TopNav.tsx` — Breadcrumbs, company/client selector, jurisdiction selector, financial period selector, global search (`⌘K`), notifications, theme, EN/AR toggle, user menu
- `JurisdictionSwitcher.tsx`, `CountrySelector.tsx`, `EntitySelector.tsx`, `OrgSelector.tsx`
- `GlobalCommandPalette.tsx`, `NotificationCenter.tsx`, `UserMenu.tsx`, `PersonaSwitcherModal.tsx`, `ConsultancyBanner.tsx`, `AccessDenied.tsx`
