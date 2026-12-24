import fs from 'node:fs';
import path from 'node:path';
import { COLOR_TOKENS } from '../packages/design-system/src/tokens/colors';

const ROOT = process.cwd();
const INDEX_CSS = path.join(ROOT, 'src/index.css');

function parseCssBlock(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\s*\\}`));
  if (!match) return {};
  const vars: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/i);
    if (m) vars[m[1]] = m[2].trim();
  }
  return vars;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

const css = fs.readFileSync(INDEX_CSS, 'utf8');
const themeVars = parseCssBlock(css, '@theme');
const rootVars = parseCssBlock(css, ':root');
const darkVars = parseCssBlock(css, '.dark');

const checks: Array<{ name: string; pass: boolean; detail: string }> = [];
const assertEq = (name: string, actual: string | undefined, expected: string) => {
  const ok = (actual || '').toLowerCase() === expected.toLowerCase();
  checks.push({ name, pass: ok, detail: ok ? expected : `expected ${expected}, got ${actual ?? '<missing>'}` });
};

console.log('=== 1. AUTHORITATIVE 20-TOKEN LIGHT SPECIFICATION CHECK ===');
const specPairs: Array<[string, string | undefined, string]> = [
  ['@theme --color-gcc-navy', themeVars['--color-gcc-navy'], '#122338'],
  ['@theme --color-gcc-navy-dark', themeVars['--color-gcc-navy-dark'], '#0A182C'],
  ['@theme --color-gcc-gold', themeVars['--color-gcc-gold'], '#8E6B23'],
  ['@theme --color-gcc-gold-light', themeVars['--color-gcc-gold-light'], '#B68D3E'],
  ['@theme --color-gcc-gold-hover', themeVars['--color-gcc-gold-hover'], '#785A1C'],
  ['@theme --color-gcc-gold-text', themeVars['--color-gcc-gold-text'], '#6E5118'],
  ['@theme --color-gcc-gold-soft', themeVars['--color-gcc-gold-soft'], '#F7F1E3'],
  ['@theme --color-gcc-canvas', themeVars['--color-gcc-canvas'], '#FAF8F3'],
  ['@theme --color-gcc-surface', themeVars['--color-gcc-surface'], '#FFFFFF'],
  ['@theme --color-gcc-ink', themeVars['--color-gcc-ink'], '#26364B'],
  ['@theme --color-gcc-text-secondary', themeVars['--color-gcc-text-secondary'], '#505F76'],
  ['@theme --color-gcc-muted', themeVars['--color-gcc-muted'], '#64748B'],
  ['@theme --color-gcc-border', themeVars['--color-gcc-border'], '#E5E2DA'],
  ['@theme --color-gcc-border-strong', themeVars['--color-gcc-border-strong'], '#C9C5B9'],
  ['@theme --color-gcc-success', themeVars['--color-gcc-success'], '#226845'],
  ['@theme --color-gcc-warning', themeVars['--color-gcc-warning'], '#D99A2B'],
  ['@theme --color-gcc-critical', themeVars['--color-gcc-critical'], '#C94B50'],
  ['@theme --color-gcc-chart-green', themeVars['--color-gcc-chart-green'], '#226845'],
  ['@theme --color-gcc-chart-purple', themeVars['--color-gcc-chart-purple'], '#7C4DFF'],
  ['@theme --color-gcc-chart-blue', themeVars['--color-gcc-chart-blue'], '#3B82F6'],
];
for (const [name, actual, expected] of specPairs) assertEq(name, actual, expected);

console.log('=== 2. CSS (:root / .dark) <-> COLOR_TOKENS SYNC CHECK ===');
const syncPairs: Array<[string, string | undefined, string]> = [
  [':root --brand-primary == brand.primary', rootVars['--brand-primary'], COLOR_TOKENS.brand.primary],
  [':root --brand-primary-dark == brand.primaryDark', rootVars['--brand-primary-dark'], COLOR_TOKENS.brand.primaryDark],
  [':root --brand-gold == brand.gold', rootVars['--brand-gold'], COLOR_TOKENS.brand.gold],
  [':root --brand-gold-light == brand.goldLight', rootVars['--brand-gold-light'], COLOR_TOKENS.brand.goldLight],
  [':root --brand-gold-hover == brand.goldHover', rootVars['--brand-gold-hover'], COLOR_TOKENS.brand.goldHover],
  [':root --brand-gold-dark == brand.goldDark', rootVars['--brand-gold-dark'], COLOR_TOKENS.brand.goldDark],
  [':root --brand-gold-tint == brand.goldTint', rootVars['--brand-gold-tint'], COLOR_TOKENS.brand.goldTint],
  [':root --color-background == palette.light.background', rootVars['--color-background'], COLOR_TOKENS.palette.light.background],
  [':root --color-surface == palette.light.surface', rootVars['--color-surface'], COLOR_TOKENS.palette.light.surface],
  [':root --color-text-primary == palette.light.primaryText', rootVars['--color-text-primary'], COLOR_TOKENS.palette.light.primaryText],
  [':root --color-text-secondary == palette.light.secondaryText', rootVars['--color-text-secondary'], COLOR_TOKENS.palette.light.secondaryText],
  [':root --color-text-muted == palette.light.mutedText', rootVars['--color-text-muted'], COLOR_TOKENS.palette.light.mutedText],
  [':root --color-border == palette.light.border', rootVars['--color-border'], COLOR_TOKENS.palette.light.border],
  [':root --color-border-strong == palette.light.borderStrong', rootVars['--color-border-strong'], COLOR_TOKENS.palette.light.borderStrong],
  [':root --color-success == palette.light.success', rootVars['--color-success'], COLOR_TOKENS.palette.light.success],
  [':root --color-warning == palette.light.warning', rootVars['--color-warning'], COLOR_TOKENS.palette.light.warning],
  [':root --color-error == palette.light.error', rootVars['--color-error'], COLOR_TOKENS.palette.light.error],
  [':root --color-info == palette.light.info', rootVars['--color-info'], COLOR_TOKENS.palette.light.info],
  [':root --on-success == palette.light.onSuccess', rootVars['--on-success'], COLOR_TOKENS.palette.light.onSuccess],
  [':root --on-warning == palette.light.onWarning', rootVars['--on-warning'], COLOR_TOKENS.palette.light.onWarning],
  [':root --on-critical == palette.light.onCritical', rootVars['--on-critical'], COLOR_TOKENS.palette.light.onCritical],
  [':root --on-info == palette.light.onInfo', rootVars['--on-info'], COLOR_TOKENS.palette.light.onInfo],
  [':root --sidebar-bg == sidebar.light.bg', rootVars['--sidebar-bg'], COLOR_TOKENS.sidebar.light.bg],
  [':root --sidebar-surface == sidebar.light.surface', rootVars['--sidebar-surface'], COLOR_TOKENS.sidebar.light.surface],
  [':root --sidebar-border == sidebar.light.border', rootVars['--sidebar-border'], COLOR_TOKENS.sidebar.light.border],
  [':root --sidebar-text == sidebar.light.text', rootVars['--sidebar-text'], COLOR_TOKENS.sidebar.light.text],
  [':root --sidebar-text-muted == sidebar.light.textMuted', rootVars['--sidebar-text-muted'], COLOR_TOKENS.sidebar.light.textMuted],
  [':root --sidebar-active-bg == sidebar.light.activeBg', rootVars['--sidebar-active-bg'], COLOR_TOKENS.sidebar.light.activeBg],
  [':root --sidebar-accent == sidebar.light.accent', rootVars['--sidebar-accent'], COLOR_TOKENS.sidebar.light.accent],
  [':root --status-success-fg == status.success.light.text', rootVars['--status-success-fg'], COLOR_TOKENS.status.success.light.text],
  [':root --status-warning-fg == status.warning.light.text', rootVars['--status-warning-fg'], COLOR_TOKENS.status.warning.light.text],
  [':root --status-critical-fg == status.critical.light.text', rootVars['--status-critical-fg'], COLOR_TOKENS.status.critical.light.text],
  [':root --status-info-fg == status.info.light.text', rootVars['--status-info-fg'], COLOR_TOKENS.status.info.light.text],
  [':root --chart-primary == charts.light.primary', rootVars['--chart-primary'], COLOR_TOKENS.charts.light.primary],
  [':root --chart-secondary == charts.light.secondary', rootVars['--chart-secondary'], COLOR_TOKENS.charts.light.secondary],
  [':root --chart-green == charts.light.green', rootVars['--chart-green'], COLOR_TOKENS.charts.light.green],
  [':root --chart-purple == charts.light.purple', rootVars['--chart-purple'], COLOR_TOKENS.charts.light.purple],
  [':root --chart-blue == charts.light.blue', rootVars['--chart-blue'], COLOR_TOKENS.charts.light.blue],
  [':root --chart-tooltip-bg == charts.light.tooltipBg', rootVars['--chart-tooltip-bg'], COLOR_TOKENS.charts.light.tooltipBg],
  [':root --chart-tooltip-border == charts.light.tooltipBorder', rootVars['--chart-tooltip-border'], COLOR_TOKENS.charts.light.tooltipBorder],
  ['.dark --color-background == palette.dark.background', darkVars['--color-background'], COLOR_TOKENS.palette.dark.background],
  ['.dark --color-surface == palette.dark.surface', darkVars['--color-surface'], COLOR_TOKENS.palette.dark.surface],
  ['.dark --color-text-primary == palette.dark.primaryText', darkVars['--color-text-primary'], COLOR_TOKENS.palette.dark.primaryText],
  ['.dark --color-accent-primary == palette.dark.primaryAccent', darkVars['--color-accent-primary'], COLOR_TOKENS.palette.dark.primaryAccent],
  ['.dark --on-success == palette.dark.onSuccess', darkVars['--on-success'], COLOR_TOKENS.palette.dark.onSuccess],
  ['.dark --on-warning == palette.dark.onWarning', darkVars['--on-warning'], COLOR_TOKENS.palette.dark.onWarning],
  ['.dark --on-critical == palette.dark.onCritical', darkVars['--on-critical'], COLOR_TOKENS.palette.dark.onCritical],
  ['.dark --on-info == palette.dark.onInfo', darkVars['--on-info'], COLOR_TOKENS.palette.dark.onInfo],
  ['.dark --sidebar-bg == sidebar.dark.bg', darkVars['--sidebar-bg'], COLOR_TOKENS.sidebar.dark.bg],
  ['.dark --sidebar-surface == sidebar.dark.surface', darkVars['--sidebar-surface'], COLOR_TOKENS.sidebar.dark.surface],
  ['.dark --chart-primary == charts.dark.primary', darkVars['--chart-primary'], COLOR_TOKENS.charts.dark.primary],
  ['.dark --chart-secondary == charts.dark.secondary', darkVars['--chart-secondary'], COLOR_TOKENS.charts.dark.secondary],
  ['.dark --chart-quaternary == charts.dark.quaternary', darkVars['--chart-quaternary'], COLOR_TOKENS.charts.dark.quaternary],
  ['.dark --chart-tooltip-bg == charts.dark.tooltipBg', darkVars['--chart-tooltip-bg'], COLOR_TOKENS.charts.dark.tooltipBg],
];
for (const [name, actual, expected] of syncPairs) assertEq(name, actual, expected);

console.log('=== 3. DEPRECATED BRAND HEX SCAN (#10233F / #B8862B / #C5963A) ===');
const codeFiles = [
  ...walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx', '.css']),
  ...walkFiles(path.join(ROOT, 'packages/design-system'), ['.ts', '.tsx', '.css']),
];
const deprecatedRe = /#(10233F|B8862B|C5963A)\b/gi;
const deprecatedHits: string[] = [];
for (const file of codeFiles) {
  const rel = path.relative(ROOT, file);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (deprecatedRe.test(line)) {
      deprecatedHits.push(`${rel}:${i + 1}: ${line.trim()}`);
    }
    deprecatedRe.lastIndex = 0;
  });
}
checks.push({
  name: 'Zero deprecated brand hexes (#10233F / #B8862B / #C5963A) in src/ and packages/design-system/',
  pass: deprecatedHits.length === 0,
  detail: deprecatedHits.length === 0 ? '0 hits' : `${deprecatedHits.length} hits:\n${deprecatedHits.join('\n')}`,
});

console.log('=== 4. WCAG 2.1 AA CONTRAST MATRIX (REPORTED EXACTLY) ===');
const contrastPairs: Array<{ label: string; fg: string; bg: string; min: number; advisoryOnly?: boolean }> = [
  { label: 'Light: Primary Ink on White Surface', fg: COLOR_TOKENS.palette.light.primaryText, bg: COLOR_TOKENS.palette.light.surface, min: 4.5 },
  { label: 'Light: Primary Ink on Warm Canvas', fg: COLOR_TOKENS.palette.light.primaryText, bg: COLOR_TOKENS.palette.light.background, min: 4.5 },
  { label: 'Light: Secondary Text on White Surface', fg: COLOR_TOKENS.palette.light.secondaryText, bg: COLOR_TOKENS.palette.light.surface, min: 4.5 },
  { label: 'Light: Secondary Text on Warm Canvas', fg: COLOR_TOKENS.palette.light.secondaryText, bg: COLOR_TOKENS.palette.light.background, min: 4.5 },
  { label: 'Light: Muted Text on White Surface', fg: COLOR_TOKENS.palette.light.mutedText, bg: COLOR_TOKENS.palette.light.surface, min: 4.5 },
  { label: 'Light: Muted Text on Warm Canvas (advisory)', fg: COLOR_TOKENS.palette.light.mutedText, bg: COLOR_TOKENS.palette.light.background, min: 4.5, advisoryOnly: true },
  { label: 'Light: White on Primary Navy (#122338)', fg: '#FFFFFF', bg: COLOR_TOKENS.brand.primary, min: 4.5 },
  { label: 'Light: Sidebar Text on Sidebar Navy', fg: COLOR_TOKENS.sidebar.light.text, bg: COLOR_TOKENS.sidebar.light.bg, min: 4.5 },
  { label: 'Light: Sidebar Muted on Sidebar Navy', fg: COLOR_TOKENS.sidebar.light.textMuted, bg: COLOR_TOKENS.sidebar.light.bg, min: 4.5 },
  { label: 'Light: Accessible Gold Text (#6E5118) on White', fg: COLOR_TOKENS.brand.goldDark, bg: '#FFFFFF', min: 4.5 },
  { label: 'Light: Accessible Gold Text (#6E5118) on Gold Soft', fg: COLOR_TOKENS.brand.goldDark, bg: COLOR_TOKENS.brand.goldTint, min: 4.5 },
  { label: 'Light: Bronze Gold (#8E6B23) on White', fg: COLOR_TOKENS.brand.gold, bg: '#FFFFFF', min: 4.5 },
  { label: 'Light: White on Bronze Gold (#8E6B23)', fg: '#FFFFFF', bg: COLOR_TOKENS.brand.gold, min: 4.5 },
  { label: 'Light: White on Gold Hover (#785A1C)', fg: '#FFFFFF', bg: COLOR_TOKENS.brand.goldHover, min: 4.5 },
  { label: 'Light: White on Success (#226845)', fg: COLOR_TOKENS.palette.light.onSuccess, bg: COLOR_TOKENS.palette.light.success, min: 4.5 },
  { label: 'Light: Success FG on Success Soft', fg: COLOR_TOKENS.status.success.light.text, bg: COLOR_TOKENS.status.success.light.bg, min: 4.5 },
  { label: 'Light: Primary Ink on Warning (#D99A2B)', fg: COLOR_TOKENS.palette.light.onWarning, bg: COLOR_TOKENS.palette.light.warning, min: 4.5 },
  { label: 'Light: Warning FG on Warning Soft', fg: COLOR_TOKENS.status.warning.light.text, bg: COLOR_TOKENS.status.warning.light.bg, min: 4.5 },
  { label: 'Light: Critical FG (#9C2F35) on Critical Soft', fg: COLOR_TOKENS.status.critical.light.text, bg: COLOR_TOKENS.status.critical.light.bg, min: 4.5 },
  { label: 'Light: White on Critical (#C94B50) (advisory)', fg: COLOR_TOKENS.palette.light.onCritical, bg: COLOR_TOKENS.palette.light.error, min: 4.5, advisoryOnly: true },
  { label: 'Light: Info FG (#122338) on Info Soft', fg: COLOR_TOKENS.status.info.light.text, bg: COLOR_TOKENS.status.info.light.bg, min: 4.5 },
  { label: 'Light: Strong Border (#C9C5B9) vs White (UI)', fg: COLOR_TOKENS.palette.light.borderStrong, bg: '#FFFFFF', min: 1.5, advisoryOnly: true },
  { label: 'Dark: Primary Text on Dark Surface', fg: COLOR_TOKENS.palette.dark.primaryText, bg: COLOR_TOKENS.palette.dark.surface, min: 4.5 },
  { label: 'Dark: Secondary Text on Dark Surface', fg: COLOR_TOKENS.palette.dark.secondaryText, bg: COLOR_TOKENS.palette.dark.surface, min: 4.5 },
  { label: 'Dark: Muted Text on Dark Surface', fg: COLOR_TOKENS.palette.dark.mutedText, bg: COLOR_TOKENS.palette.dark.surface, min: 4.5 },
  { label: 'Dark: On-Success (#0B1626) on Teal (#2BC4B5)', fg: COLOR_TOKENS.palette.dark.onSuccess, bg: COLOR_TOKENS.palette.dark.success, min: 4.5 },
  { label: 'Dark: On-Warning (#0B1626) on Amber (#E4AE4B)', fg: COLOR_TOKENS.palette.dark.onWarning, bg: COLOR_TOKENS.palette.dark.warning, min: 4.5 },
  { label: 'Dark: On-Critical (#FFFFFF) on Error (#F0787C) (advisory — spec-mandated pairing, token unused in UI)', fg: COLOR_TOKENS.palette.dark.onCritical, bg: COLOR_TOKENS.palette.dark.error, min: 4.5, advisoryOnly: true },
  { label: 'Dark: On-Info (#0B1626) on Blue (#6FA3D4)', fg: COLOR_TOKENS.palette.dark.onInfo, bg: COLOR_TOKENS.palette.dark.info, min: 4.5 },
];

const advisoryWarnings: string[] = [];
for (const pair of contrastPairs) {
  const ratio = contrastRatio(pair.fg, pair.bg);
  const pass = ratio >= pair.min;
  const tag = pass ? 'PASS' : pair.advisoryOnly ? 'WARN (advisory)' : 'FAIL';
  console.log(`  [${tag}] ${ratio.toFixed(2)}:1 (min ${pair.min}:1) — ${pair.label} (${pair.fg} on ${pair.bg})`);
  if (!pass && pair.advisoryOnly) {
    advisoryWarnings.push(`${pair.label}: ${ratio.toFixed(2)}:1 (${pair.fg} on ${pair.bg})`);
  } else if (!pass) {
    checks.push({ name: `WCAG AA: ${pair.label}`, pass: false, detail: `${ratio.toFixed(2)}:1 < ${pair.min}:1` });
  } else {
    checks.push({ name: `WCAG AA: ${pair.label}`, pass: true, detail: `${ratio.toFixed(2)}:1` });
  }
}

console.log('\n=== 5. REMAINING LITERAL HEX INVENTORY (EXCLUDING src/index.css & colors.ts) ===');
const hexRe = /#[0-9a-fA-F]{3,8}\b/g;
const inventory = new Map<string, number>();
for (const file of codeFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  if (rel === 'src/index.css' || rel === 'packages/design-system/src/tokens/colors.ts') continue;
  const content = fs.readFileSync(file, 'utf8');
  const matches = content.match(hexRe);
  if (matches && matches.length > 0) inventory.set(rel, matches.length);
}
const sorted = Array.from(inventory.entries()).sort((a, b) => b[1] - a[1]);
for (const [file, count] of sorted) console.log(`  ${String(count).padStart(3)}  ${file}`);

const passed = checks.filter((c) => c.pass).length;
const failed = checks.filter((c) => !c.pass);
console.log(`\n=== SUMMARY: ${passed}/${checks.length} checks passed, ${failed.length} failed, ${advisoryWarnings.length} advisory contrast warnings ===`);
if (failed.length > 0) {
  console.log('\nFAILURES:');
  for (const f of failed) console.log(`  [FAIL] ${f.name} — ${f.detail}`);
  process.exit(1);
}
if (advisoryWarnings.length > 0) {
  console.log('\nADVISORY CONTRAST WARNINGS (authoritative spec tokens preserved as requested):');
  for (const w of advisoryWarnings) console.log(`  [WARN] ${w}`);
}
