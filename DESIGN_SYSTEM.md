# GCC Finance OS — Enterprise Design System Specification

> Authoritative design specification synchronized across Tailwind v4 `@theme` and CSS custom properties in `src/index.css`, shared TypeScript tokens in `packages/design-system/src/tokens/colors.ts`, and automated verification in `scripts/verify-design-tokens.ts`. This repository uses **Tailwind v4** (`@import "tailwindcss";`) — do not create a Tailwind v3 `tailwind.config.js`.

## 1. Authoritative Brand & Semantic Tokens (Light Mode)
| Token | CSS Variable | Hex | Role |
| --- | --- | --- | --- |
| Primary Navy | `--brand-primary` / `--sidebar-bg` / `--color-gcc-navy` | `#122338` | Persistent sidebar rail, structural headers, primary CTA, chart primary |
| Navy Dark | `--brand-primary-dark` / `--color-gcc-navy-dark` | `#0A182C` | Pressed/active dark navy state |
| Bronze Gold | `--brand-gold` / `--accent` / `--color-gcc-gold` | `#8E6B23` | Active navigation highlight, primary gold actions, secondary chart accent |
| Gold Light | `--brand-gold-light` / `--color-gcc-gold-light` | `#B68D3E` | Subtle highlight accent on dark navy rails |
| Gold Hover | `--brand-gold-hover` / `--accent-hover` | `#785A1C` | Gold button hover state |
| Accessible Gold Text | `--brand-gold-dark` / `--status-warning-fg` | `#6E5118` | WCAG AA accessible bronze-gold text on light surfaces |
| Gold Soft | `--brand-gold-tint` / `--accent-soft` | `#F7F1E3` | Warm highlight background |
| Warm Canvas | `--color-background` / `--color-gcc-canvas` | `#FAF8F3` | Primary application workspace background |
| White Surface | `--color-surface` / `--color-gcc-surface` | `#FFFFFF` | Cards, tables, inputs, and modals |
| Primary Ink | `--color-text-primary` / `--color-gcc-ink` | `#26364B` | Primary headings and financial figures |
| Secondary Text | `--color-text-secondary` / `--color-gcc-text-secondary` | `#505F76` | Body text and table cell labels |
| Muted Text | `--color-text-muted` / `--color-gcc-muted` | `#64748B` | Captions and secondary metadata |
| Border | `--color-border` / `--color-gcc-border` | `#E5E2DA` | 1px card borders and table dividers |
| Strong Border | `--color-border-strong` / `--color-gcc-border-strong` | `#C9C5B9` | Focused/hover dividers and input outlines |
| Success | `--color-success` / `--color-gcc-success` | `#226845` | Verified controls and positive states (`#EBF7EE` soft) |
| Warning | `--color-warning` / `--color-gcc-warning` | `#D99A2B` | Statutory deadline alerts (`#FFEEDB` soft; pair text with `#6E5118` or `--on-warning`) |
| Critical | `--color-error` / `--color-gcc-critical` | `#C94B50` | Overdue obligations and high-risk flags (`#FFEDEB` soft; text `#9C2F35`) |
| Chart Green | `--chart-green` / `--color-gcc-chart-green` | `#226845` | Positive/compliant chart series |
| Chart Purple | `--chart-purple` / `--color-gcc-chart-purple` | `#7C4DFF` | Quaternary categorical chart series |
| Chart Blue | `--chart-blue` / `--color-gcc-chart-blue` / `--color-info` | `#3B82F6` | Info/supplemental chart series |

### Accessible On-Color Pairings
- Light mode: `--on-success: #FFFFFF`, `--on-warning: #26364B`, `--on-critical: #FFFFFF`, `--on-info: #FFFFFF`
- Dark mode: `--on-success: #0B1626`, `--on-warning: #0B1626`, `--on-critical: #0B1626`, `--on-info: #0B1626`

### Canvas & Chart Helper
Canvas-based chart libraries (e.g., ECharts) cannot resolve CSS `var(...)` strings directly. Import `getChartPalette(isDark)` from `packages/design-system/src/tokens/colors.ts` (re-exported via `packages/design-system/src/tokens/index.ts`) to keep all charts synchronized with Light/Dark mode tokens.

### Dark Mode (Preserved)
Dark mode tokens under `.dark` in `src/index.css` remain intact (`#0B1626` canvas, `#102136` surface, `#2BC4B5` luminous teal accent, `#6FA3D4` primary chart blue, `#E4AE4B` amber warning, `#DF6B70` rose critical, `#9B8AFB` chart purple).

## 2. Typography
Loaded in `index.html` via Google Fonts and exposed through `--font-display`, `--font-body`, `--font-arabic`, and `--font-mono`:
- **English Display & UI**: `Inter` (400, 500, 600, 700) with `tabular-nums`
- **Arabic RTL**: `IBM Plex Sans Arabic` (400, 500, 600, 700)
- **Financial Codes / TRNs / GL IDs**: `JetBrains Mono` (400, 500, 600) with `.financial-isolate` (`direction: ltr; unicode-bidi: isolate;`)

## 3. Layout & Shell Dimensions
- **Sidebar**: `248px` expanded / `72px` collapsed (`src/components/shell/Sidebar.tsx`, `SPACING_TOKENS.layout`)
- **Topbar**: `68px` desktop height (`src/components/shell/TopNav.tsx`, `SPACING_TOKENS.layout`)
- **Max Content Width**: `1600px` dashboard / `1440px` standard
- **Radii**: `6px` small, `8px` standard/controls, `12px` cards, `14px` modals, `9999px` pills
- **Elevation**: Hairline `1px solid var(--color-border)` surface separation with restrained navy-tinted ambient shadows (`0 1px 2px rgba(18,35,56,0.04)` / `0 1px 3px rgba(18,35,56,0.06)` / `0 8px 24px rgba(18,35,56,0.10)` for overlays).

## 4. Accessibility & Print
- WCAG 2.1 AA skip link (`.skip-link`) and visible `:focus-visible` outlines.
- `prefers-reduced-motion: reduce` support.
- Dedicated `@media print` rules stripping navigation chrome and printing tables cleanly on white paper with `#E5E2DA` borders.
- Arabic/English directional mirroring via `[dir="rtl"]` with isolated LTR numeric cells.

## 5. Automated Token Verification
Run `npx tsx scripts/verify-design-tokens.ts` to verify:
1. Authoritative 20-token light palette alignment in `src/index.css` and `COLOR_TOKENS`.
2. CSS/TypeScript synchronization across Light, Dark, Sidebar, Status, and Chart tokens.
3. Elimination of the deprecated `#10233F` navy from authoritative token files and core shell/auth/dashboard modules.
4. Mathematical WCAG 2.1 AA contrast ratios for light and dark foreground/background pairings.
5. Full literal hex color inventory across `src/` and `packages/design-system/`.

