# GCC Finance OS — UI Blockers & Backend Gaps

| ID | Area | Classification | Description | Impact / Recovery |
| --- | --- | --- | --- | --- |
| BLK-01 | Practice Billing / Timesheets / Engagements API | BACKEND_GAP | No dedicated `/api/v1/practice/*` persistence endpoints exist yet in `apps/api/src/`. | UI derives live client/compliance context from existing services and persists interactive drafts strictly in client session state with clear status labeling. |
| BLK-02 | AP / AR / Banking Dedicated Sub-Ledgers | BACKEND_GAP | `AccountingEngine` provides Chart of Accounts, Journals, Trial Balance, and Audit Events, but no separate bank-feed reconciliation API. | AP, AR, and Banking views derive real balances directly from `AccountingEngine` accounts/journals (`1110`, `1120`, `2100`, etc.) and route postings through the existing ledger. |
| BLK-03 | Automated Headless Screenshot Runner | ENVIRONMENT | Visual E2E browser screenshot binaries are not installed in this container. | Verified via TypeScript strict check, existing automated test suite, Vite production build, and static color/token/handler audit. |
