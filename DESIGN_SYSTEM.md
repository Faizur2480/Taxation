# GCC Finance OS — Enterprise Design System Specification

> Reconciled under **Option A** (Tailwind v4 `@theme` + CSS custom properties in `src/index.css` and shared tokens in `packages/design-system/src/tokens/`). This repository uses **Tailwind v4** (`@import "tailwindcss";`) — there is no `tailwind.config.js` and no standalone `components/*.html` sticker-sheet directory.

## 1. Brand Color Tokens (Light Mode — Option A)
| Token | CSS Variable | Hex | Role |
| --- | --- | --- | --- |
| Navy Anchor | `--brand-primary` / `--sidebar-bg` | `#10233F` | Persistent sidebar rail, structural headers, skyline `mix-blend-lighten` backdrop (preserved so golden skyline PNGs blend seamlessly) |
| Navy Dark | `--brand-primary-dark` | `#0A182C` | Hover/pressed dark navy state |
| Navy Tint | `--brand-primary-tint` | `#EBF1FF` | Info container background |
| Bronze Gold | `--brand-gold` / `--accent` | `#8E6B23` | Active navigation highlight, primary gold actions, secondary chart accent |
| Bronze Gold Hover | `--accent-hover` | `#785A1C` | Gold button hover state |
| Bronze Gold Light | `--brand-gold-light` | `#B68D3E` | Subtle highlight accent |
| Bronze Gold Text (AA) | `--brand-gold-dark` / `--status-warning-fg` | `#6E5118` | WCAG AA accessible bronze-gold text on light surfaces |
| Bronze Gold Soft | `--brand-gold-tint` / `--accent-soft` | `#F7F1E3` | Warm highlight background |
| Warm Ivory Canvas | `--color-background` | `#FAF8F3` | Primary application workspace background |
| Surface | `--color-surface` | `#FFFFFF` | Cards, tables, inputs, and modals |
| Ink | `--color-text-primary` | `#26364B` | Primary headings and financial figures |
| Secondary Ink | `--color-text-secondary` | `#505F76` | Body text and table cell labels |
| Muted | `--color-text-muted` | `#64748B` | Captions and secondary metadata |
| Hairline Border | `--color-border` | `#E5E2DA` | 1px card borders and table dividers |
| Strong Border | `--color-border-strong` | `#C9C5B9` | Focused/hover dividers and input outlines |
| Success | `--color-success` | `#226845` | Verified controls and positive states (`#EBF7EE` soft) |
| Warning | `--color-warning` | `#D99A2B` | Statutory deadline alerts and warnings (`#FFEEDB` soft) |
| Critical | `--color-error` | `#C94B50` | Overdue obligations and high-risk flags (`#FFEDEB` soft) |
| Chart Purple | `--color-gcc-purple` | `#7C4DFF` | Quaternary chart series |
| Chart Blue | `--color-info` | `#3B82F6` | Info/supplemental chart accent |

*Note:* Dark mode tokens under `.dark` in `src/index.css` remain intact (`#0B1626` canvas, `#102136` surface, `#2BC4B5` luminous teal accent).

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
- **Elevation**: Hairline `1px solid var(--color-border)` surface separation with restrained ambient shadows (`0 1px 2px rgba(20,44,73,0.04)` / `0 1px 3px rgba(20,44,73,0.06)` / `0 8px 24px rgba(20,44,73,0.10)` for overlays).

## 4. Accessibility & Print
- WCAG 2.1 AA skip link (`.skip-link`) and visible `:focus-visible` outlines.
- `prefers-reduced-motion: reduce` support.
- Dedicated `@media print` rules stripping navigation chrome and printing tables cleanly on white paper.
- Arabic/English directional mirroring via `[dir="rtl"]` with isolated LTR numeric cells.
