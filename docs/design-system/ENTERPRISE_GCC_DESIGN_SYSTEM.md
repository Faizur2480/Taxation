# Enterprise GCC Design System Documentation
## GCC Business Tax & Compliance Intelligence Platform

---

### 1. Executive Summary & Design Principles

The Enterprise GCC Design System provides a standardized, shared visual and interaction language for all platform tiers:
- **Shared across:** Web, Mobile, Dashboard, Admin, Consultant Portal, Client Portal, AI Copilot, Charts, Forms, Tables, Notifications, and Reports.
- **Product Tonality:** Premium, Enterprise, Financial, Trustworthy, Modern, GCC-Oriented, Calm, Precise, and Data-Centric.
- **Anti-Patterns Banned:** Prohibits generic SaaS templates, consumer banking clichés, bloated gradients, candy pill badges on metadata, decorative animations, and code-comment headers.

```
+--------------------------------------------------------------------------------------------------------+
|                                    ENTERPRISE GCC SURFACE HIERARCHY                                    |
|                                                                                                        |
|   LIGHT THEME:  [ Warm Cloud #F6F3ED ]  -->  [ White Card #FFFFFF ]  -->  [ Elevated #FFFFFF (4px/12px) ]|
|   DARK THEME:   [ Deep Slate #0E1714 ]  -->  [ Obsidian #17201C ]    -->  [ Elevated #1E2B25 (12px/32px)]|
|                                                                                                        |
|   PRIMARY COLOR BUDGET: 60% Neutral Canvas | 30% Structural Surfaces | 10% High-Intent Emerald/Gold    |
+--------------------------------------------------------------------------------------------------------+
```

---

### 2. Color Tokens Matrix

| Token Name | Light Theme Value | Dark Theme Value | Usage Rules |
| :--- | :--- | :--- | :--- |
| `--color-obsidian` | `#17201C` | `#17201C` | Primary brand structure & headers |
| `--color-emerald` | `#176B52` | `#238563` | Primary interactive buttons, active indicators, verified statuses |
| `--color-gold` | `#B99655` | `#C8A965` | Restrained high-value accent, currency badges, key citations |
| `--color-sand` | `#D8C5A5` | `#D8C5A5` | Secondary text highlights, borders, and warm neutrals |
| `--color-cloud` | `#F6F3ED` | `#0E1714` (Background) | Canvas background in light mode |
| `--color-success` | `#16805E` | `#16805E` | Approved transactions, compliant state, 0% tax exceptions |
| `--color-warning` | `#D49A2A` | `#E0AA38` | Pending review, approaching deadlines, medium risk |
| `--color-critical` | `#B83A45` | `#C84B58` | Statutory penalties, PE exposure, critical tax risk |
| `--color-info` | `#287C78` | `#287C78` | Documentation links, explanatory metadata |

---

### 3. Typography Math & 4px Grid Spacing

- **English Stack:** Inter, Plus Jakarta Sans, system-ui, -apple-system, sans-serif
- **Arabic Stack:** Noto Sans Arabic, Noto Naskh Arabic
- **Data & Telemetry Stack:** `JetBrains Mono`, `font-mono tabular-nums`
- **Base Grid:** Strict 4px scale ($4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96\text{px}$).
- **Restrained Radii:** Small $6\text{px}$, Standard $8\text{px}$, Large $12\text{px}$, Modal $16\text{px}$, Pill $9999\text{px}$ (strictly tags/filters).
- **Tabular Numerals:** Mandatory `tabular-nums` for all financial tables, currencies, and timestamps.

---

### 4. Component Standards & Explainability Gate

Every critical tax state and status badge combines **Color + Icon + Label + Status + Explanation**. No state is communicated through color alone.

1. **Button System:** Primary (Emerald), Secondary (Subtle border), Tertiary (Transparent), Destructive (Crimson), Gold (High-value context).
2. **DataTable System:** $44\text{px}$–$48\text{px}$ row height, right-aligned financial numerals, sortable headers, search/filter bars, row actions, and density switcher.
3. **AI Copilot Message Contract:** Structured Answer $\rightarrow$ Legal Reasoning Summary $\rightarrow$ Verified Sources $\rightarrow$ Rule Citations $\rightarrow$ Direct Action Triggers.
4. **Command Palette (`Cmd+K`):** Fast keyboard-driven fuzzy search across tax actions, statutory deadlines, entity navigation, and approvals with RBAC enforcement.
5. **Tax Pre-Check Stepper:** Restrained 6-stage linear pipeline (Transaction $\rightarrow$ Parties $\rightarrow$ Jurisdiction $\rightarrow$ Rules $\rightarrow$ Calculation $\rightarrow$ Risk $\rightarrow$ Evidence).
