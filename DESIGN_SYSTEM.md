# GCC Finance OS — Enterprise Design System Specification

> **Canonical Architecture:** Tailwind CSS v4 (`@import "tailwindcss";` + `@theme` in `src/index.css`) paired with TypeScript token exports in `packages/design-system/src/tokens/colors.ts` (re-exported from `packages/design-system/src/tokens/index.ts`). There is **no** Tailwind v3 `tailwind.config.js`. Automated governance runs in `npm test` (`scripts/run-all-tests.ts`) and via `npx tsx scripts/verify-design-tokens.ts` / `scripts/verify-design-system.ts`.

---

## 1. Canonical Token Source & CSS/TS Synchronization
- **TypeScript Canonical Source:** `packages/design-system/src/tokens/colors.ts` (`COLOR_TOKENS`, `DEPRECATED_TOKEN_ALIASES`, `getChartPalette`)
- **CSS Canonical Source:** `src/index.css` (`@theme`, `:root` light mode, `.dark` dark mode)
- **Synchronization Rule:** Every hex/rgba value in `COLOR_TOKENS` must match its corresponding CSS custom property in `src/index.css` (`@theme`, `:root`, `.dark`). Automated governance checks verify CSS/TS parity and reject unauthorized literal presentation colors.

### Authoritative Brand & Semantic Tokens (Light Mode)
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
- Dark mode: `--on-success: #10251B`, `--on-warning: #26364B`, `--on-critical: #FFFFFF`, `--on-info: #102338`
- Also exposed as `COLOR_TOKENS.palette.{light|dark}.onSuccess/onWarning/onCritical/onInfo`.

### Canvas & Chart Helper
Canvas-based chart libraries (e.g., ECharts) cannot resolve CSS `var(...)` strings directly. Import `getChartPalette(isDark)` from `packages/design-system/src/tokens/colors.ts` (re-exported via `packages/design-system/src/tokens/index.ts`) to keep all charts synchronized with Light/Dark mode tokens.

---

## 2. Authoritative Light-Theme Brand Palette
| Token | CSS Variable (`:root` / `@theme`) | TS Path (`COLOR_TOKENS.*`) | Exact Hex | Role |
| --- | --- | --- | --- | --- |
| Primary Navy | `--primary` / `--brand-primary` / `--color-gcc-navy` | `brand.primary` / `palette.light.primaryAccent` | `#122338` | Primary brand anchor, sidebar rail, structural headers, primary CTA |
| Navy Dark | `--brand-primary-dark` / `--primary-active` / `--color-gcc-navy-dark` | `brand.primaryDark` / `palette.light.primaryActive` | `#0A182C` | Active/pressed dark navy state |
| Bronze Gold | `--accent` / `--brand-gold` / `--color-gcc-gold` | `brand.gold` / `palette.light.secondaryAccent` | `#8E6B23` | Active navigation highlight, primary gold actions, focus border |
| Gold Light | `--brand-gold-light` / `--color-gcc-gold-light` | `brand.goldLight` | `#B68D3E` | Subtle highlight accent on dark/navy surfaces |
| Gold Hover | `--accent-hover` / `--brand-gold-hover` / `--color-gcc-gold-hover` | `brand.goldHover` / `palette.light.secondaryHover` | `#785A1C` | Gold button hover state |
| Accessible Gold Text | `--brand-gold-text` / `--status-warning-fg` / `--color-gcc-gold-text` | `brand.goldText` / `palette.light.secondaryTextAccessible` | `#6E5118` | WCAG AA accessible bronze-gold text on light surfaces |
| Gold Soft | `--accent-soft` / `--brand-gold-soft` / `--color-gcc-gold-soft` | `brand.goldSoft` / `palette.light.softAccent` | `#F7F1E3` | Warm highlight container background |
| Warm Canvas | `--color-background` / `--background` / `--color-gcc-canvas` | `palette.light.background` | `#FAF8F3` | Primary application workspace background |
| White Surface | `--color-surface` / `--surface` / `--color-gcc-surface` | `palette.light.surface` | `#FFFFFF` | Cards, tables, inputs, and modals |
| Primary Ink | `--color-text-primary` / `--text-primary` / `--color-gcc-ink` | `palette.light.primaryText` | `#26364B` | Primary headings and financial figures |
| Secondary Text | `--color-text-secondary` / `--text-secondary` / `--color-gcc-text-secondary` | `palette.light.secondaryText` | `#505F76` | Body text and table cell labels |
| Muted Text | `--color-text-muted` / `--text-muted` / `--color-gcc-muted` | `palette.light.mutedText` | `#64748B` | Captions and secondary metadata on `#FFFFFF` |
| Border | `--color-border` / `--border` / `--color-gcc-border` | `palette.light.border` | `#E5E2DA` | 1px card borders and table dividers |
| Strong Border | `--color-border-strong` / `--border-strong` / `--color-gcc-border-strong` | `palette.light.borderStrong` | `#C9C5B9` | Focused/hover dividers and input outlines |

---

## 3. Dark Theme Semantic Mappings (`.dark`)
Dark mode uses the **Warm Midnight** palette — deep midnight navy surfaces, warm ivory text, and muted heritage gold accents rather than copying light hexes:
- **Canvas & Surfaces:** `--color-background: #111C2B`, `--color-surface: #192638`, `--color-surface-elevated: #202D3E`, `--surface-muted: #243246`, `--surface-nested: #162335`, `--surface-hover: #243246`
- **Text Hierarchy:** `--color-text-primary: #F5F1E8`, `--color-text-secondary: #C2CAD5`, `--color-text-muted: #94A3B8`
- **Borders:** `--color-border: #344255`, `--color-border-strong: #4B5B70`
- **Primary / Accent:** `--primary: #D5B56F`, `--primary-hover: #E3C783`, `--primary-active: #B9954D`, `--primary-foreground: #111C2B`, `--color-accent-primary: #D5B56F`, `--color-accent-hover: #E3C783`, `--accent: #C5A45D`, `--accent-hover: #D7B976`, `--accent-foreground: #111C2B`
- **Sidebar:** `--sidebar-bg: #0D1725`, `--sidebar-surface: #162335`, `--sidebar-border: #243246`, `--sidebar-text: #E9E5D9`, `--sidebar-text-muted: #94A3B8`, `--sidebar-active-bg: #D5B56F`, `--sidebar-active-text: #111C2B`, `--sidebar-accent: #D5B56F`

---

## 4. Interactive State Tokens
All interactive controls must use semantic state tokens (`COLOR_TOKENS.interactive.{light|dark}` and CSS custom properties):
| State | Light Mode | Dark Mode |
| --- | --- | --- |
| Primary Default | `--primary: #122338` (`#FFFFFF` fg) | `--primary: #D5B56F` (`#111C2B` fg) |
| Primary Hover | `--primary-hover: #193357` | `--primary-hover: #E3C783` |
| Primary Active / Pressed | `--primary-active` / `--primary-pressed: #0A182C` | `--primary-active` / `--primary-pressed: #B9954D` |
| Accent Default | `--accent: #8E6B23` (`#FFFFFF` fg) | `--accent: #C5A45D` (`#111C2B` fg) |
| Accent Hover | `--accent-hover: #785A1C` | `--accent-hover: #D7B976` |
| Accent Active / Pressed | `--accent-active` / `--accent-pressed: #6E5118` | `--accent-active` / `--accent-pressed: #A8874B` |
| Disabled | `--disabled-bg: #F2EFE8`, `--disabled-text: #64748B`, `--disabled-border: #E5E2DA` | `--disabled-bg: #243246`, `--disabled-text: #94A3B8`, `--disabled-border: #344255` |
| Focus Visible | `--focus-outline: #8E6B23`, `--focus-ring: rgba(142, 107, 35, 0.28)` | `--focus-outline: #D5B56F`, `--focus-ring: rgba(213, 181, 111, 0.42)` |

---

## 5. Semantic Status Tokens
| Status | Light (`fg` / `bg` / `border` / base) | Dark (`fg` / `bg` / `border` / base) |
| --- | --- | --- |
| Success | `#226845` / `#EBF7EE` / `#BDE0C9` / `--color-success: #226845` | `#6FBE94` / `rgba(76,175,122,0.16)` / `rgba(76,175,122,0.38)` / `--color-success: #4CAF7A` |
| Warning | `#6E5118` / `#FFEEDB` / `#F2D2A9` / `--color-warning: #D99A2B` | `#E5AD49` / `rgba(229,173,73,0.16)` / `rgba(229,173,73,0.38)` / `--color-warning: #E5AD49` |
| Critical | `#9C2F35` / `#FFEDEB` / `#F0C2BF` / `--color-error: #C94B50` | `#F0787C` / `rgba(240,120,124,0.18)` / `rgba(240,120,124,0.40)` / `--color-error: #F0787C` |
| Info | `#011C38` / `#EBF1FF` / `#C3D4F5` / `--color-info: #3B82F6` | `#69A8F5` / `rgba(105,168,245,0.18)` / `rgba(105,168,245,0.36)` / `--color-info: #69A8F5` |
| Neutral | `#505F76` / `#F3F1EC` / `#E5E2DA` | `#C2CAD5` / `rgba(194,202,213,0.10)` / `#344255` |

---

## 6. Chart-Only Categorical & Directional Tokens
Chart visualizations use dedicated `--chart-*` CSS variables and `COLOR_TOKENS.charts.{light|dark}` (separate from semantic status tokens):
- **Light Mode:** `--chart-primary: #122338`, `--chart-secondary: #8E6B23`, `--chart-tertiary: #226845`, `--chart-quaternary: #7C4DFF` (`--chart-purple`), `--chart-quinary: #3B82F6` (`--chart-blue`), `--chart-green: #226845`, `--chart-positive: #226845`, `--chart-negative: #C94B50`, `--chart-neutral: #64748B`.
- **Dark Mode:** `--chart-primary: #D5B56F`, `--chart-secondary: #55A77C`, `--chart-tertiary: #69A8F5`, `--chart-quaternary: #A78BFA` (`--chart-purple`), `--chart-quinary: #94A3B8` (`--chart-neutral`), `--chart-green: #4CAF7A`, `--chart-positive: #4CAF7A`, `--chart-negative: #F0787C`, `--chart-neutral: #94A3B8`.

---

## 7. WCAG 2.1 AA Accessible Pairings
Verified contrast ratios (target >= 4.5:1 normal text, >= 3:1 large text & UI boundaries):
- **Light Mode:**
  - `#26364B` on `#FFFFFF` (`12.27:1`) and `#FAF8F3` (`11.56:1`)
  - `#505F76` on `#FFFFFF` (`6.48:1`) and `#FAF8F3` (`6.11:1`)
  - `#64748B` on `#FFFFFF` (`4.76:1`) — use on `#FFFFFF` surfaces for captions/metadata; use `#505F76` for body text on `#FAF8F3`
  - `#FFFFFF` on `#122338` (`15.87:1`), `#0A182C` (`17.80:1`), `#8E6B23` (`4.91:1`), `#785A1C` (`6.41:1`)
  - `#6E5118` on `#FFFFFF` (`7.36:1`), `#FAF8F3` (`6.93:1`), `#F7F1E3` (`6.54:1`), `#FFEEDB` (`6.49:1`)
  - `#226845` on `#FFFFFF` (`6.70:1`) and `#EBF7EE` (`6.09:1`)
  - `#9C2F35` on `#FFEDEB` (`6.47:1`)
  - `#D7E0EC` / `#8FA3BD` on `#122338` sidebar (`11.91:1` / `6.15:1`)
- **Dark Mode:**
  - `#F5F1E8` on `#111C2B` (`15.4:1`) and `#192638` (`13.5:1`)
  - `#C2CAD5` on `#192638` (`9.2:1`)
  - `#94A3B8` on `#192638` (`6.0:1`)
  - `#10251B` on `#4CAF7A` (`5.9:1`), `#26364B` on `#E5AD49` (`6.1:1`), `#102338` on `#69A8F5` (`6.5:1`)
  - `#111C2B` on `#D5B56F` (`8.4:1`) — primary gold actions
  - Advisory: `#FFFFFF` on `#F0787C` (`2.7:1`) — spec-mandated `--on-critical` pairing; token is defined but not currently consumed by any component. Revisit before using white text on solid error fills.

---

## 8. Deprecated Aliases & Migration
Legacy CSS variables in `src/index.css` are preserved temporarily as aliases pointing to canonical tokens (`--color-slate-brand` -> `--primary`, `--color-champagne` -> `--accent`, `--color-sage` -> `--color-success`, `--color-navy` -> `--primary`, `--color-gold` -> `--accent`, `--color-ivory` -> `--color-background`, `--color-charcoal` -> `--color-text-primary`, etc.; full map in `DEPRECATED_TOKEN_ALIASES` in `colors.ts`). New code must not reference deprecated aliases.

---

## 9. Approved Literal Color Exceptions
Literal presentation colors and un-tokenized Tailwind default palette utilities are forbidden in `src/components/**` and `packages/design-system/src/components/**` except for explicitly documented exceptions:
1. **Alpha-Channel CSS Image Masks:** `WebkitMaskImage` / `maskImage` radial gradients (`#000`, `rgba(0,0,0,...)`, `transparent`) used solely as alpha-channel masks for skyline PNGs (`src/components/shell/Sidebar.tsx`, `src/components/auth/AuthGate.tsx`).
2. **Third-Party Brand Marks:** Official external integration logos (e.g. ZATCA, FTA, NBR, MRA, ERP vendor icons) where brand guidelines mandate exact colors.
3. **ECharts / Canvas Runtime Fallbacks:** Where third-party chart libraries require resolved RGB/hex strings outside CSS custom properties, resolve via `COLOR_TOKENS.charts` or `getComputedStyle`.

---

## 10. Typography, Layout & Accessibility
- **Fonts:** `Inter` (`--font-display`, `--font-body`), `IBM Plex Sans Arabic` (`--font-arabic`), `JetBrains Mono` (`--font-mono` with `.financial-isolate`).
- **Layout Dimensions (`SPACING_TOKENS.layout`):** Sidebar `248px` expanded / `72px` collapsed, Topbar `68px` desktop, Max Content `1440px` (`1600px` dashboard).
- **Radii (`RADII_TOKENS`):** `6px` small, `8px` standard, `12px` cards, `14px` modals, `9999px` pills.
- **Elevation:** Hairline `1px solid var(--color-border)` surface separation with restrained navy-tinted ambient shadows (`0 1px 2px rgba(18,35,56,0.04)` / `0 1px 3px rgba(18,35,56,0.06)` / `0 8px 24px rgba(18,35,56,0.10)` for overlays).
- **Accessibility & Print:** `.skip-link`, `:focus-visible`, `prefers-reduced-motion: reduce`, `[dir="rtl"]`, and `@media print` white-paper table formatting.

---

## 11. Adding New Tokens & Running Governance Checks
1. Add the token to `COLOR_TOKENS` in `packages/design-system/src/tokens/colors.ts` (both `light` and `dark` if theme-dependent) and verify WCAG 2.1 AA contrast.
2. Add the matching CSS custom property to `src/index.css` (`@theme`, `:root`, `.dark`).
3. Document the token and approved usage in `DESIGN_SYSTEM.md`.
4. Run `npm test` (or `node ./node_modules/tsx/dist/cli.mjs scripts/run-all-tests.ts`), `npm run test:design-system` (`scripts/verify-design-system.ts`), `npx tsx scripts/verify-design-tokens.ts` (authoritative 20-token spec, CSS/TS sync, deprecated-hex scan, WCAG contrast matrix, literal hex inventory), `npm run typecheck`, and `npm run build` to verify token synchronization and palette governance.
