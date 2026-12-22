# GCC Finance OS — Authoritative Design System Specification

## 1. Brand Color Tokens (Navy + Champagne + Sage)
| Token | CSS Variable | Hex | Role |
| --- | --- | --- | --- |
| Navy (Primary) | `--brand-primary` | `#16263B` | Brand navy, primary actions, active focus, info status |
| Navy Dark | `--brand-primary-dark` | `#0E1A2B` | Deep navy sidebar rail, hover/pressed state, tooltip surface |
| Navy Tint | `--brand-primary-tint` | `#EBF0F5` | Subtle active row tint, info surfaces |
| Navy Soft | `--brand-primary-soft` | `#F2F5F8` | Soft structural panels, neutral badges |
| Champagne (Secondary) | `--brand-gold` | `#C2A064` | Restrained active sidebar bar, chart secondary, statutory highlights |
| Champagne Dark | `--brand-gold-dark` | `#6E5422` | Accessible champagne/amber text on light backgrounds |
| Champagne Tint | `--brand-gold-tint` | `#F7F2E8` | Subtle pending/review/warning highlight background |
| Sage (Tertiary) | `--brand-sage` | `#5B7A69` | Balanced tertiary accent, chart series, positive indicators |
| Sage Dark | `--brand-sage-dark` | `#3D5B4B` | Accessible sage text / success icon foreground |
| Sage Tint | `--brand-sage-tint` | `#EDF2EF` | Subtle verified/success highlight background |
| Sage Soft | `--brand-sage-soft` | `#F3F6F4` | Soft muted sage surface |
| Ink | `--brand-ink` | `#141D26` | Primary headings, high-contrast numerals |
| Slate | `--brand-slate` | `#475461` | Body text, table cell values, secondary labels |
| Muted | `--color-text-muted` | `#5F6D7A` | Secondary metadata and captions |
| Line | `--brand-line` | `#DFE4E8` | Hairline 1px borders and table dividers |
| White | `--brand-white` | `#FFFFFF` | Primary card, table, and modal surfaces |
| Alternate Surface | `--brand-surface-alt` | `#F5F7F6` | App canvas and table header background |
| Pearl (Additional) | `--surface-pearl` | `#F8F7F3` | Optional warm neutral reading band (never replaces brand tokens) |
| Pearl Shadow (Additional) | `--surface-pearl-shadow` | `#EFECE4` | Subtle warm hairline/recessed band |

Semantic aliases `--color-navy` (`#16263B`), `--color-champagne`/`--color-gold` (`#C2A064`), and `--color-sage`/`--color-teal` (`#5B7A69`) ensure all existing modules resolve consistently across light and dark modes.

## 2. Typography
- **Display**: `Manrope` (600, 700), `letter-spacing: -0.02em`, `text-wrap: balance`
- **Body**: `Public Sans` (400, 500, 600)
- **Arabic RTL**: `Noto Sans Arabic` (400, 500, 600, 700)
- **Financial & Technical Data**: `JetBrains Mono` / `font-variant-numeric: tabular-nums` with `.financial-isolate` (`direction: ltr; unicode-bidi: isolate;`)

## 3. Elevation, Radii & Restraint
- Single-elevation flat surfaces (`1px solid var(--brand-line)`), zero nested bordered cards inside bordered cards.
- Radii: `4px` (small/controls), `6px` (standard/inputs/buttons), `8px` (cards/modals). No `rounded-2xl` consumer cards.
- No thick left accent stripes (`border-l-4`), no pulsing/decorative status dots on static headings, no unnecessary gradients, no emoji icons in enterprise chrome.
- Zero-pill static metadata: use unboxed text separated by `·` or `/`. Interactive segmented filters remain functional `<button>` elements.

## 4. Accessibility & Print
- Skip-to-main-content link preserved and styled with `--brand-primary`.
- Visible `focus-visible` ring (`2px solid var(--color-accent-primary)`).
- Full `prefers-reduced-motion: reduce` compliance.
- Dedicated `@media print` stylesheet stripping sidebar/topbar chrome and formatting financial tables cleanly on white paper (`#141D26` ink, `#DFE4E8` borders).
- Dual-theme dark mode via `@custom-variant dark (&:where(.dark, .dark *));` using midnight navy surfaces (`#0C141F` canvas, `#121E2D` surface, `#18273A` elevated) paired with steel-blue primary (`#7FA0C4`), warm champagne (`#D4B47A`), and soft sage (`#7DA68E`) accents.
