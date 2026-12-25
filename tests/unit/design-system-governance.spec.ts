import fs from 'node:fs';
import path from 'node:path';
import {
  COLOR_TOKENS,
  DEPRECATED_TOKEN_ALIASES,
} from '../../packages/design-system/src/tokens/colors';
import { RADII_TOKENS } from '../../packages/design-system/src/tokens/spacing';

export interface GovernanceTestResult {
  name: string;
  status: 'PASSED' | 'FAILED';
  details?: string;
}

export interface LiteralColorException {
  /** Repo-relative path using forward slashes */
  file: string;
  /** Reason this file/pattern is an approved exception (must match DESIGN_SYSTEM.md) */
  reason: string;
  /** Optional matcher for specific allowed hex/color values; if omitted, all in file are allowed */
  allowedValues?: string[];
}

/**
 * Explicitly documented literal color exceptions (see DESIGN_SYSTEM.md Section 9).
 * Coordinate any additions with @token-architect and @verifier.
 */
export const APPROVED_LITERAL_COLOR_EXCEPTIONS: LiteralColorException[] = [];

interface CssBlockParseResult {
  vars: Map<string, string>;
  duplicates: Array<{ name: string; values: string[] }>;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractBlockBody(css: string, selectorRegex: RegExp): string {
  const match = selectorRegex.exec(css);
  if (!match || match.index === undefined) return '';
  const openBraceIdx = css.indexOf('{', match.index);
  if (openBraceIdx === -1) return '';

  let depth = 1;
  let i = openBraceIdx + 1;
  while (i < css.length && depth > 0) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
    i++;
  }
  return css.slice(openBraceIdx + 1, i - 1);
}

function parseCssCustomProperties(blockBody: string): CssBlockParseResult {
  const vars = new Map<string, string>();
  const seen = new Map<string, string[]>();

  // Only inspect top-level declarations inside the block (ignore nested braces if any)
  let depth = 0;
  let current = '';
  for (let i = 0; i < blockBody.length; i++) {
    const ch = blockBody[i];
    if (ch === '{') {
      depth++;
      continue;
    }
    if (ch === '}') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) {
      current += ch;
    }
  }

  const declRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = declRegex.exec(current)) !== null) {
    const name = m[1].trim();
    const val = m[2].trim();
    const list = seen.get(name) ?? [];
    list.push(val);
    seen.set(name, list);
    vars.set(name, val);
  }

  const duplicates: Array<{ name: string; values: string[] }> = [];
  for (const [name, values] of seen.entries()) {
    if (values.length > 1) {
      duplicates.push({ name, values });
    }
  }
  return { vars, duplicates };
}

function normalizeColorValue(val: string): string {
  const trimmed = val.trim().replace(/\s+/g, ' ');
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return trimmed.toLowerCase();
}

function resolveCssVar(
  primaryMap: Map<string, string>,
  fallbackMap: Map<string, string> | null,
  varName: string,
  depth = 0
): string | undefined {
  if (depth > 10) return undefined;
  const raw = primaryMap.get(varName) ?? fallbackMap?.get(varName);
  if (!raw) return undefined;
  const varMatch = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(raw.trim());
  if (varMatch) {
    return resolveCssVar(primaryMap, fallbackMap, varMatch[1], depth + 1);
  }
  return normalizeColorValue(raw);
}

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      collectSourceFiles(full, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

interface ColorViolation {
  file: string;
  line: number;
  kind: 'literal-hex' | 'literal-func' | 'deprecated-hex' | 'deprecated-var' | 'tailwind-palette';
  value: string;
}

const DEPRECATED_BRAND_HEXES = new Set([
  '#10233F',
  '#0F2744',
  '#B8862B',
  '#F4EDE1',
  '#0C0C0C',
]);

const COLOR_PROP_NAMES = new Set([
  'color',
  'background',
  'backgroundColor',
  'borderColor',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'outlineColor',
  'fill',
  'stroke',
  'stopColor',
  'floodColor',
  'lightingColor',
  'textDecorationColor',
  'caretColor',
  'accentColor',
  'boxShadow',
  'textShadow',
]);

interface ExtractedStringToken {
  text: string;
  line: number;
  inColorContext: boolean;
  isAlphaMask: boolean;
}

/**
 * Structural TS/TSX lexer that extracts string and template-literal tokens
 * along with their line number and JSX/object-property color context, while
 * skipping line comments, block comments, and JSX comments.
 */
function extractStringTokensFromTsx(content: string): ExtractedStringToken[] {
  const tokens: ExtractedStringToken[] = [];
  const len = content.length;
  let i = 0;
  let line = 1;
  let recentIdentifiers: string[] = [];

  const pushIdent = (ident: string) => {
    recentIdentifiers.push(ident);
    if (recentIdentifiers.length > 4) recentIdentifiers.shift();
  };

  const hasColorContext = (): boolean =>
    recentIdentifiers.some(
      (id) => id === 'className' || id === 'class' || id === 'style' || COLOR_PROP_NAMES.has(id)
    );

  const isAlphaMaskContext = (): boolean => {
    const last = recentIdentifiers[recentIdentifiers.length - 1];
    return last === 'WebkitMaskImage' || last === 'maskImage';
  };

  const readQuoted = (quote: string): { text: string; startLine: number } => {
    const startLine = line;
    i++; // skip opening quote
    let text = '';
    while (i < len) {
      const ch = content[i];
      if (ch === '\\') {
        text += ch + (content[i + 1] ?? '');
        if (content[i + 1] === '\n') line++;
        i += 2;
        continue;
      }
      if (ch === quote) {
        i++;
        break;
      }
      if (ch === '\n') line++;
      text += ch;
      i++;
    }
    return { text, startLine };
  };

  const readTemplateLiteral = () => {
    let startLine = line;
    const inCtx = hasColorContext();
    const alphaMask = isAlphaMaskContext();
    i++; // skip opening `
    let text = '';
    while (i < len) {
      const ch = content[i];
      if (ch === '\\') {
        text += ch + (content[i + 1] ?? '');
        if (content[i + 1] === '\n') line++;
        i += 2;
        continue;
      }
      if (ch === '`') {
        if (text.length > 0) tokens.push({ text, line: startLine, inColorContext: inCtx, isAlphaMask: alphaMask });
        i++;
        break;
      }
      if (ch === '$' && content[i + 1] === '{') {
        if (text.length > 0) tokens.push({ text, line: startLine, inColorContext: inCtx, isAlphaMask: alphaMask });
        text = '';
        i += 2;
        // Scan balanced expression inside ${ ... }
        let braceDepth = 1;
        while (i < len && braceDepth > 0) {
          const c = content[i];
          if (c === '\n') {
            line++;
            i++;
          } else if (c === '/' && content[i + 1] === '/') {
            while (i < len && content[i] !== '\n') i++;
          } else if (c === '/' && content[i + 1] === '*') {
            i += 2;
            while (i < len && !(content[i] === '*' && content[i + 1] === '/')) {
              if (content[i] === '\n') line++;
              i++;
            }
            i += 2;
          } else if (c === "'" || c === '"') {
            const q = readQuoted(c);
            tokens.push({ text: q.text, line: q.startLine, inColorContext: inCtx || hasColorContext(), isAlphaMask: alphaMask });
          } else if (c === '`') {
            readTemplateLiteral();
          } else if (c === '{') {
            braceDepth++;
            i++;
          } else if (c === '}') {
            braceDepth--;
            i++;
          } else {
            i++;
          }
        }
        startLine = line;
        continue;
      }
      if (ch === '\n') line++;
      text += ch;
      i++;
    }
  };

  while (i < len) {
    const ch = content[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    // Line comment
    if (ch === '/' && content[i + 1] === '/') {
      while (i < len && content[i] !== '\n') i++;
      continue;
    }
    // Block comment (also covers {/* ... */} inside JSX)
    if (ch === '/' && content[i + 1] === '*') {
      i += 2;
      while (i < len && !(content[i] === '*' && content[i + 1] === '/')) {
        if (content[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    // Quoted strings
    if (ch === "'" || ch === '"') {
      const inCtx = hasColorContext();
      const alphaMask = isAlphaMaskContext();
      const q = readQuoted(ch);
      tokens.push({ text: q.text, line: q.startLine, inColorContext: inCtx, isAlphaMask: alphaMask });
      continue;
    }
    // Template literal
    if (ch === '`') {
      readTemplateLiteral();
      continue;
    }
    // Identifier
    if (/[a-zA-Z_$]/.test(ch)) {
      let ident = '';
      while (i < len && /[a-zA-Z0-9_$]/.test(content[i])) {
        ident += content[i];
        i++;
      }
      pushIdent(ident);
      continue;
    }
    i++;
  }

  return tokens;
}

function inspectFileWithAst(
  absPath: string,
  relPath: string,
  deprecatedVarNames: Set<string>
): ColorViolation[] {
  const content = fs.readFileSync(absPath, 'utf8');
  const stringTokens = extractStringTokensFromTsx(content);

  const exception = APPROVED_LITERAL_COLOR_EXCEPTIONS.find((e) => e.file === relPath);
  const violations: ColorViolation[] = [];

  const isAllowedByException = (val: string): boolean => {
    if (!exception) return false;
    if (!exception.allowedValues) return true;
    const norm = normalizeColorValue(val);
    return exception.allowedValues.some((a) => normalizeColorValue(a) === norm);
  };

  for (const { text, line, inColorContext: inColorCtx, isAlphaMask } of stringTokens) {
    if (isAlphaMask) continue;
    // 1. Deprecated CSS custom properties
    const varRegex = /var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g;
    let vm: RegExpExecArray | null;
    while ((vm = varRegex.exec(text)) !== null) {
      if (deprecatedVarNames.has(vm[1])) {
        violations.push({
          file: relPath,
          line,
          kind: 'deprecated-var',
          value: vm[1],
        });
      }
    }

    // 2. Tailwind arbitrary color classes e.g. bg-[#123456], text-[#fff], shadow-[0_0_0_1px_#...]
    const twArbRegex =
      /(?:^|\s|['"`])(?:[a-z-]+:)*(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow)-\[[^\]]*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\))[^\]]*\]/g;
    let twm: RegExpExecArray | null;
    while ((twm = twArbRegex.exec(text)) !== null) {
      const colorToken = twm[1];
      if (!isAllowedByException(colorToken)) {
        violations.push({
          file: relPath,
          line,
          kind: 'literal-hex',
          value: twm[0].trim(),
        });
      }
    }

    // 3. Standalone 6/8-digit hex literals (or 3/4-digit hex in explicit color contexts)
    const hexRegex = /#[0-9a-fA-F]{3,8}\b/g;
    let hm: RegExpExecArray | null;
    while ((hm = hexRegex.exec(text)) !== null) {
      const hex = hm[0];
      const upper = hex.toUpperCase();
      if (DEPRECATED_BRAND_HEXES.has(upper)) {
        if (!isAllowedByException(hex)) {
          violations.push({
            file: relPath,
            line,
            kind: 'deprecated-hex',
            value: hex,
          });
        }
        continue;
      }

      const len = hex.length - 1;
      const isFullHex = len === 6 || len === 8;
      const isShortColorHex = (len === 3 || len === 4) && inColorCtx;
      if ((isFullHex || isShortColorHex) && !isAllowedByException(hex)) {
        const alreadyTw = violations.some(
          (v) => v.file === relPath && v.line === line && v.value.includes(hex)
        );
        if (!alreadyTw) {
          violations.push({
            file: relPath,
            line,
            kind: 'literal-hex',
            value: hex,
          });
        }
      }
    }

    // 4. rgb()/rgba()/hsl()/hsla()/oklch() literals
    const funcRegex = /\b(?:rgba?|hsla?|oklch)\(\s*[^)]+\)/gi;
    let fm: RegExpExecArray | null;
    while ((fm = funcRegex.exec(text)) !== null) {
      if (!isAllowedByException(fm[0])) {
        const alreadyTw = violations.some(
          (v) => v.file === relPath && v.line === line && v.value.includes(fm![0])
        );
        if (!alreadyTw) {
          violations.push({
            file: relPath,
            line,
            kind: 'literal-func',
            value: fm[0],
          });
        }
      }
    }

    // 5. Un-tokenized Tailwind default palette color utilities (e.g. bg-slate-900, text-emerald-600, hover:bg-amber-50/50)
    const twPaletteRegex =
      /(?:^|\s)(?:[a-z0-9-]+:)*(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}(?:\/[0-9]{1,3})?(?=\s|$)/g;
    let tpm: RegExpExecArray | null;
    while ((tpm = twPaletteRegex.exec(text)) !== null) {
      const cls = tpm[0].trim();
      if (!isAllowedByException(cls)) {
        violations.push({
          file: relPath,
          line,
          kind: 'tailwind-palette',
          value: cls,
        });
      }
    }
  }

  return violations;
}

export function runDesignSystemGovernanceTests(): {
  passed: number;
  failed: number;
  results: GovernanceTestResult[];
} {
  const results: GovernanceTestResult[] = [];
  const rootDir = path.resolve(process.cwd());
  const indexCssPath = path.join(rootDir, 'src', 'index.css');
  const rawCss = stripCssComments(fs.readFileSync(indexCssPath, 'utf8'));

  const themeParsed = parseCssCustomProperties(extractBlockBody(rawCss, /@theme\s*\{/));
  const rootParsed = parseCssCustomProperties(extractBlockBody(rawCss, /:root\s*\{/));
  const darkParsed = parseCssCustomProperties(extractBlockBody(rawCss, /\.dark\s*\{/));

  // -------------------------------------------------------------------------
  // 1. Authoritative token names & exact hex values
  // -------------------------------------------------------------------------
  const authoritativeChecks: Array<[string, string, string]> = [
    ['brand.primary', COLOR_TOKENS.brand.primary, '#122338'],
    ['brand.primaryDark', COLOR_TOKENS.brand.primaryDark, '#0A182C'],
    ['brand.gold', COLOR_TOKENS.brand.gold, '#8E6B23'],
    ['brand.goldLight', COLOR_TOKENS.brand.goldLight, '#B68D3E'],
    ['brand.goldHover', COLOR_TOKENS.brand.goldHover, '#785A1C'],
    ['brand.goldText', COLOR_TOKENS.brand.goldText, '#6E5118'],
    ['brand.goldSoft', COLOR_TOKENS.brand.goldSoft, '#F7F1E3'],
    ['palette.light.background', COLOR_TOKENS.palette.light.background, '#FAF8F3'],
    ['palette.light.surface', COLOR_TOKENS.palette.light.surface, '#FFFFFF'],
    ['palette.light.primaryText', COLOR_TOKENS.palette.light.primaryText, '#26364B'],
    ['palette.light.secondaryText', COLOR_TOKENS.palette.light.secondaryText, '#505F76'],
    ['palette.light.mutedText', COLOR_TOKENS.palette.light.mutedText, '#64748B'],
    ['palette.light.border', COLOR_TOKENS.palette.light.border, '#E5E2DA'],
    ['palette.light.borderStrong', COLOR_TOKENS.palette.light.borderStrong, '#C9C5B9'],
    ['palette.light.success', COLOR_TOKENS.palette.light.success, '#226845'],
    ['palette.light.warning', COLOR_TOKENS.palette.light.warning, '#D99A2B'],
    ['palette.light.error', COLOR_TOKENS.palette.light.error, '#C94B50'],
    ['charts.light.green', COLOR_TOKENS.charts.light.green, '#226845'],
    ['charts.light.purple', COLOR_TOKENS.charts.light.purple, '#7C4DFF'],
    ['charts.light.blue', COLOR_TOKENS.charts.light.blue, '#3B82F6'],
  ];

  const authMismatches = authoritativeChecks
    .filter(([, actual, expected]) => normalizeColorValue(actual) !== normalizeColorValue(expected))
    .map(([name, actual, expected]) => `${name}: got ${actual}, expected ${expected}`);

  results.push(
    authMismatches.length === 0
      ? {
          name: 'Design System: Authoritative light-theme token names and exact hex values',
          status: 'PASSED',
        }
      : {
          name: 'Design System: Authoritative light-theme token names and exact hex values',
          status: 'FAILED',
          details: authMismatches.join('; '),
        }
  );

  // -------------------------------------------------------------------------
  // 2. Canonical TS <-> CSS Synchronization (src/index.css <-> colors.ts)
  // -------------------------------------------------------------------------
  const themeMappings: Array<[string, string]> = [
    ['--color-gcc-navy', COLOR_TOKENS.brand.primary],
    ['--color-gcc-navy-dark', COLOR_TOKENS.brand.primaryDark],
    ['--color-gcc-gold', COLOR_TOKENS.brand.gold],
    ['--color-gcc-gold-light', COLOR_TOKENS.brand.goldLight],
    ['--color-gcc-gold-hover', COLOR_TOKENS.brand.goldHover],
    ['--color-gcc-gold-text', COLOR_TOKENS.brand.goldText],
    ['--color-gcc-gold-soft', COLOR_TOKENS.brand.goldSoft],
    ['--color-gcc-canvas', COLOR_TOKENS.palette.light.background],
    ['--color-gcc-surface', COLOR_TOKENS.palette.light.surface],
    ['--color-gcc-ink', COLOR_TOKENS.palette.light.primaryText],
    ['--color-gcc-secondary', COLOR_TOKENS.palette.light.secondaryText],
    ['--color-gcc-muted', COLOR_TOKENS.palette.light.mutedText],
    ['--color-gcc-border', COLOR_TOKENS.palette.light.border],
    ['--color-gcc-border-strong', COLOR_TOKENS.palette.light.borderStrong],
    ['--color-gcc-success', COLOR_TOKENS.palette.light.success],
    ['--color-gcc-warning', COLOR_TOKENS.palette.light.warning],
    ['--color-gcc-critical', COLOR_TOKENS.palette.light.error],
    ['--color-gcc-purple', COLOR_TOKENS.charts.light.purple],
    ['--color-gcc-blue', COLOR_TOKENS.charts.light.blue],
  ];

  const syncPairs: Array<[string, 'theme' | 'light' | 'dark', string]> = [
    ...themeMappings.map(([cssVar, tsVal]): [string, 'theme', string] => [cssVar, 'theme', tsVal]),
    // Palette light & dark
    ['--color-background', 'light', COLOR_TOKENS.palette.light.background],
    ['--color-surface', 'light', COLOR_TOKENS.palette.light.surface],
    ['--color-surface-elevated', 'light', COLOR_TOKENS.palette.light.surfaceElevated],
    ['--surface-muted', 'light', COLOR_TOKENS.palette.light.surfaceMuted],
    ['--surface-nested', 'light', COLOR_TOKENS.palette.light.surfaceNested],
    ['--color-text-primary', 'light', COLOR_TOKENS.palette.light.primaryText],
    ['--color-text-secondary', 'light', COLOR_TOKENS.palette.light.secondaryText],
    ['--color-text-muted', 'light', COLOR_TOKENS.palette.light.mutedText],
    ['--color-border', 'light', COLOR_TOKENS.palette.light.border],
    ['--color-border-strong', 'light', COLOR_TOKENS.palette.light.borderStrong],
    ['--color-success', 'light', COLOR_TOKENS.palette.light.success],
    ['--color-warning', 'light', COLOR_TOKENS.palette.light.warning],
    ['--color-error', 'light', COLOR_TOKENS.palette.light.error],
    ['--color-info', 'light', COLOR_TOKENS.palette.light.info],

    ['--color-background', 'dark', COLOR_TOKENS.palette.dark.background],
    ['--color-surface', 'dark', COLOR_TOKENS.palette.dark.surface],
    ['--color-surface-elevated', 'dark', COLOR_TOKENS.palette.dark.surfaceElevated],
    ['--surface-muted', 'dark', COLOR_TOKENS.palette.dark.surfaceMuted],
    ['--surface-nested', 'dark', COLOR_TOKENS.palette.dark.surfaceNested],
    ['--color-text-primary', 'dark', COLOR_TOKENS.palette.dark.primaryText],
    ['--color-text-secondary', 'dark', COLOR_TOKENS.palette.dark.secondaryText],
    ['--color-text-muted', 'dark', COLOR_TOKENS.palette.dark.mutedText],
    ['--color-border', 'dark', COLOR_TOKENS.palette.dark.border],
    ['--color-border-strong', 'dark', COLOR_TOKENS.palette.dark.borderStrong],
    ['--color-success', 'dark', COLOR_TOKENS.palette.dark.success],
    ['--color-warning', 'dark', COLOR_TOKENS.palette.dark.warning],
    ['--color-error', 'dark', COLOR_TOKENS.palette.dark.error],
    ['--color-info', 'dark', COLOR_TOKENS.palette.dark.info],

    // Interactive light & dark
    ['--primary', 'light', COLOR_TOKENS.interactive.light.primaryDefault],
    ['--primary-hover', 'light', COLOR_TOKENS.interactive.light.primaryHover],
    ['--primary-active', 'light', COLOR_TOKENS.interactive.light.primaryActive],
    ['--primary-pressed', 'light', COLOR_TOKENS.interactive.light.primaryPressed],
    ['--primary-foreground', 'light', COLOR_TOKENS.interactive.light.primaryForeground],
    ['--accent', 'light', COLOR_TOKENS.interactive.light.accentDefault],
    ['--accent-hover', 'light', COLOR_TOKENS.interactive.light.accentHover],
    ['--accent-active', 'light', COLOR_TOKENS.interactive.light.accentActive],
    ['--accent-pressed', 'light', COLOR_TOKENS.interactive.light.accentPressed],
    ['--accent-foreground', 'light', COLOR_TOKENS.interactive.light.accentForeground],
    ['--disabled-bg', 'light', COLOR_TOKENS.interactive.light.disabledBg],
    ['--disabled-text', 'light', COLOR_TOKENS.interactive.light.disabledText],
    ['--disabled-border', 'light', COLOR_TOKENS.interactive.light.disabledBorder],
    ['--focus-ring', 'light', COLOR_TOKENS.interactive.light.focusRing],
    ['--focus-outline', 'light', COLOR_TOKENS.interactive.light.focusOutline],

    ['--primary', 'dark', COLOR_TOKENS.interactive.dark.primaryDefault],
    ['--primary-hover', 'dark', COLOR_TOKENS.interactive.dark.primaryHover],
    ['--primary-active', 'dark', COLOR_TOKENS.interactive.dark.primaryActive],
    ['--primary-pressed', 'dark', COLOR_TOKENS.interactive.dark.primaryPressed],
    ['--primary-foreground', 'dark', COLOR_TOKENS.interactive.dark.primaryForeground],
    ['--accent', 'dark', COLOR_TOKENS.interactive.dark.accentDefault],
    ['--accent-hover', 'dark', COLOR_TOKENS.interactive.dark.accentHover],
    ['--accent-active', 'dark', COLOR_TOKENS.interactive.dark.accentActive],
    ['--accent-pressed', 'dark', COLOR_TOKENS.interactive.dark.accentPressed],
    ['--accent-foreground', 'dark', COLOR_TOKENS.interactive.dark.accentForeground],
    ['--disabled-bg', 'dark', COLOR_TOKENS.interactive.dark.disabledBg],
    ['--disabled-text', 'dark', COLOR_TOKENS.interactive.dark.disabledText],
    ['--disabled-border', 'dark', COLOR_TOKENS.interactive.dark.disabledBorder],
    ['--focus-ring', 'dark', COLOR_TOKENS.interactive.dark.focusRing],
    ['--focus-outline', 'dark', COLOR_TOKENS.interactive.dark.focusOutline],

    // Sidebar light & dark
    ['--sidebar-bg', 'light', COLOR_TOKENS.sidebar.light.bg],
    ['--sidebar-surface', 'light', COLOR_TOKENS.sidebar.light.surface],
    ['--sidebar-border', 'light', COLOR_TOKENS.sidebar.light.border],
    ['--sidebar-text', 'light', COLOR_TOKENS.sidebar.light.text],
    ['--sidebar-text-muted', 'light', COLOR_TOKENS.sidebar.light.textMuted],
    ['--sidebar-active-bg', 'light', COLOR_TOKENS.sidebar.light.activeBg],
    ['--sidebar-active-text', 'light', COLOR_TOKENS.sidebar.light.activeText],
    ['--sidebar-accent', 'light', COLOR_TOKENS.sidebar.light.accent],

    ['--sidebar-bg', 'dark', COLOR_TOKENS.sidebar.dark.bg],
    ['--sidebar-surface', 'dark', COLOR_TOKENS.sidebar.dark.surface],
    ['--sidebar-border', 'dark', COLOR_TOKENS.sidebar.dark.border],
    ['--sidebar-text', 'dark', COLOR_TOKENS.sidebar.dark.text],
    ['--sidebar-text-muted', 'dark', COLOR_TOKENS.sidebar.dark.textMuted],
    ['--sidebar-active-bg', 'dark', COLOR_TOKENS.sidebar.dark.activeBg],
    ['--sidebar-active-text', 'dark', COLOR_TOKENS.sidebar.dark.activeText],
    ['--sidebar-accent', 'dark', COLOR_TOKENS.sidebar.dark.accent],

    // Status light & dark
    ['--status-success-fg', 'light', COLOR_TOKENS.status.success.light.text],
    ['--status-success-bg', 'light', COLOR_TOKENS.status.success.light.bg],
    ['--status-success-border', 'light', COLOR_TOKENS.status.success.light.border],
    ['--status-warning-fg', 'light', COLOR_TOKENS.status.warning.light.text],
    ['--status-warning-bg', 'light', COLOR_TOKENS.status.warning.light.bg],
    ['--status-warning-border', 'light', COLOR_TOKENS.status.warning.light.border],
    ['--status-critical-fg', 'light', COLOR_TOKENS.status.critical.light.text],
    ['--status-critical-bg', 'light', COLOR_TOKENS.status.critical.light.bg],
    ['--status-critical-border', 'light', COLOR_TOKENS.status.critical.light.border],
    ['--status-info-fg', 'light', COLOR_TOKENS.status.info.light.text],
    ['--status-info-bg', 'light', COLOR_TOKENS.status.info.light.bg],
    ['--status-info-border', 'light', COLOR_TOKENS.status.info.light.border],
    ['--status-neutral-fg', 'light', COLOR_TOKENS.status.neutral.light.text],
    ['--status-neutral-bg', 'light', COLOR_TOKENS.status.neutral.light.bg],
    ['--status-neutral-border', 'light', COLOR_TOKENS.status.neutral.light.border],

    ['--status-success-fg', 'dark', COLOR_TOKENS.status.success.dark.text],
    ['--status-success-bg', 'dark', COLOR_TOKENS.status.success.dark.bg],
    ['--status-success-border', 'dark', COLOR_TOKENS.status.success.dark.border],
    ['--status-warning-fg', 'dark', COLOR_TOKENS.status.warning.dark.text],
    ['--status-warning-bg', 'dark', COLOR_TOKENS.status.warning.dark.bg],
    ['--status-warning-border', 'dark', COLOR_TOKENS.status.warning.dark.border],
    ['--status-critical-fg', 'dark', COLOR_TOKENS.status.critical.dark.text],
    ['--status-critical-bg', 'dark', COLOR_TOKENS.status.critical.dark.bg],
    ['--status-critical-border', 'dark', COLOR_TOKENS.status.critical.dark.border],
    ['--status-info-fg', 'dark', COLOR_TOKENS.status.info.dark.text],
    ['--status-info-bg', 'dark', COLOR_TOKENS.status.info.dark.bg],
    ['--status-info-border', 'dark', COLOR_TOKENS.status.info.dark.border],
    ['--status-neutral-fg', 'dark', COLOR_TOKENS.status.neutral.dark.text],
    ['--status-neutral-bg', 'dark', COLOR_TOKENS.status.neutral.dark.bg],
    ['--status-neutral-border', 'dark', COLOR_TOKENS.status.neutral.dark.border],

    // Charts light & dark
    ['--chart-primary', 'light', COLOR_TOKENS.charts.light.primary],
    ['--chart-secondary', 'light', COLOR_TOKENS.charts.light.secondary],
    ['--chart-tertiary', 'light', COLOR_TOKENS.charts.light.tertiary],
    ['--chart-quaternary', 'light', COLOR_TOKENS.charts.light.quaternary],
    ['--chart-quinary', 'light', COLOR_TOKENS.charts.light.quinary],
    ['--chart-green', 'light', COLOR_TOKENS.charts.light.green],
    ['--chart-purple', 'light', COLOR_TOKENS.charts.light.purple],
    ['--chart-blue', 'light', COLOR_TOKENS.charts.light.blue],
    ['--chart-positive', 'light', COLOR_TOKENS.charts.light.positive],
    ['--chart-negative', 'light', COLOR_TOKENS.charts.light.negative],
    ['--chart-neutral', 'light', COLOR_TOKENS.charts.light.neutral],
    ['--chart-grid', 'light', COLOR_TOKENS.charts.light.grid],
    ['--chart-axis', 'light', COLOR_TOKENS.charts.light.axis],
    ['--chart-axis-line', 'light', COLOR_TOKENS.charts.light.axisLine],
    ['--chart-tooltip-bg', 'light', COLOR_TOKENS.charts.light.tooltipBg],
    ['--chart-tooltip-border', 'light', COLOR_TOKENS.charts.light.tooltipBorder],
    ['--chart-tooltip-text', 'light', COLOR_TOKENS.charts.light.tooltipText],

    ['--chart-primary', 'dark', COLOR_TOKENS.charts.dark.primary],
    ['--chart-secondary', 'dark', COLOR_TOKENS.charts.dark.secondary],
    ['--chart-tertiary', 'dark', COLOR_TOKENS.charts.dark.tertiary],
    ['--chart-quaternary', 'dark', COLOR_TOKENS.charts.dark.quaternary],
    ['--chart-quinary', 'dark', COLOR_TOKENS.charts.dark.quinary],
    ['--chart-green', 'dark', COLOR_TOKENS.charts.dark.green],
    ['--chart-purple', 'dark', COLOR_TOKENS.charts.dark.purple],
    ['--chart-blue', 'dark', COLOR_TOKENS.charts.dark.blue],
    ['--chart-positive', 'dark', COLOR_TOKENS.charts.dark.positive],
    ['--chart-negative', 'dark', COLOR_TOKENS.charts.dark.negative],
    ['--chart-neutral', 'dark', COLOR_TOKENS.charts.dark.neutral],
    ['--chart-grid', 'dark', COLOR_TOKENS.charts.dark.grid],
    ['--chart-axis', 'dark', COLOR_TOKENS.charts.dark.axis],
    ['--chart-axis-line', 'dark', COLOR_TOKENS.charts.dark.axisLine],
    ['--chart-tooltip-bg', 'dark', COLOR_TOKENS.charts.dark.tooltipBg],
    ['--chart-tooltip-border', 'dark', COLOR_TOKENS.charts.dark.tooltipBorder],
    ['--chart-tooltip-text', 'dark', COLOR_TOKENS.charts.dark.tooltipText],

    // Radii parity
    ['--radius-modal', 'light', RADII_TOKENS.modal],
  ];

  const syncDrifts: string[] = [];
  for (const [cssVar, scope, expectedRaw] of syncPairs) {
    const actual =
      scope === 'theme'
        ? resolveCssVar(themeParsed.vars, null, cssVar)
        : scope === 'light'
          ? resolveCssVar(rootParsed.vars, null, cssVar)
          : resolveCssVar(darkParsed.vars, rootParsed.vars, cssVar);
    const expected = normalizeColorValue(expectedRaw);
    if (actual !== expected) {
      syncDrifts.push(`[${scope}] ${cssVar}: CSS="${actual ?? 'MISSING'}" vs TS="${expected}"`);
    }
  }

  results.push(
    syncDrifts.length === 0
      ? {
          name: 'Design System: Canonical TypeScript tokens and CSS custom properties are synchronized',
          status: 'PASSED',
        }
      : {
          name: 'Design System: Canonical TypeScript tokens and CSS custom properties are synchronized',
          status: 'FAILED',
          details: syncDrifts.slice(0, 10).join('; '),
        }
  );

  // -------------------------------------------------------------------------
  // 3. Duplicate CSS declarations & missing light/dark semantic mappings
  // -------------------------------------------------------------------------
  const dupIssues: string[] = [];
  for (const d of themeParsed.duplicates) dupIssues.push(`@theme duplicate ${d.name}`);
  for (const d of rootParsed.duplicates) dupIssues.push(`:root duplicate ${d.name}`);
  for (const d of darkParsed.duplicates) dupIssues.push(`.dark duplicate ${d.name}`);

  const mappingGaps: string[] = [];
  const compareKeySets = (label: string, a: Record<string, unknown>, b: Record<string, unknown>) => {
    const aKeys = Object.keys(a).sort();
    const bKeys = Object.keys(b).sort();
    for (const k of aKeys) {
      if (!bKeys.includes(k)) mappingGaps.push(`${label}.dark missing "${k}"`);
    }
    for (const k of bKeys) {
      if (!aKeys.includes(k)) mappingGaps.push(`${label}.light missing "${k}"`);
    }
  };
  compareKeySets('COLOR_TOKENS.palette', COLOR_TOKENS.palette.light, COLOR_TOKENS.palette.dark);
  compareKeySets('COLOR_TOKENS.interactive', COLOR_TOKENS.interactive.light, COLOR_TOKENS.interactive.dark);
  compareKeySets('COLOR_TOKENS.sidebar', COLOR_TOKENS.sidebar.light, COLOR_TOKENS.sidebar.dark);
  compareKeySets('COLOR_TOKENS.charts', COLOR_TOKENS.charts.light, COLOR_TOKENS.charts.dark);
  for (const sev of Object.keys(COLOR_TOKENS.status) as Array<keyof typeof COLOR_TOKENS.status>) {
    compareKeySets(`COLOR_TOKENS.status.${sev}`, COLOR_TOKENS.status[sev].light, COLOR_TOKENS.status[sev].dark);
  }

  // Check theme-dependent CSS variables in :root also exist in .dark
  const staticVarPrefixes = ['--font-', '--radius-'];
  const deprecatedAliasKeys = new Set(Object.keys(DEPRECATED_TOKEN_ALIASES));
  for (const cssVar of rootParsed.vars.keys()) {
    if (staticVarPrefixes.some((p) => cssVar.startsWith(p))) continue;
    if (deprecatedAliasKeys.has(cssVar)) continue;
    if (!darkParsed.vars.has(cssVar)) {
      mappingGaps.push(`.dark missing CSS variable "${cssVar}"`);
    }
  }

  const dupAndGapIssues = [...dupIssues, ...mappingGaps];
  results.push(
    dupAndGapIssues.length === 0
      ? {
          name: 'Design System: Zero duplicate CSS custom properties and complete light/dark semantic mappings',
          status: 'PASSED',
        }
      : {
          name: 'Design System: Zero duplicate CSS custom properties and complete light/dark semantic mappings',
          status: 'FAILED',
          details: dupAndGapIssues.slice(0, 10).join('; '),
        }
  );

  // -------------------------------------------------------------------------
  // 4. AST-aware unauthorized literal color & deprecated brand alias audit
  // -------------------------------------------------------------------------
  const scanRoots = [
    path.join(rootDir, 'src'),
    path.join(rootDir, 'packages', 'design-system', 'src'),
  ];
  const allFiles = scanRoots.flatMap((d) => collectSourceFiles(d));
  const violations: ColorViolation[] = [];

  for (const absPath of allFiles) {
    const relPath = path.relative(rootDir, absPath).split(path.sep).join('/');
    // Skip canonical token definitions themselves
    if (relPath.startsWith('packages/design-system/src/tokens/')) continue;
    violations.push(...inspectFileWithAst(absPath, relPath, deprecatedAliasKeys));
  }

  results.push(
    violations.length === 0
      ? {
          name: 'Design System: AST-aware audit finds zero unauthorized literal colors or deprecated brand aliases',
          status: 'PASSED',
        }
      : {
          name: 'Design System: AST-aware audit finds zero unauthorized literal colors or deprecated brand aliases',
          status: 'FAILED',
          details: `${violations.length} violation(s): ${violations
            .slice(0, 8)
            .map((v) => `${v.file}:${v.line} [${v.kind}] ${v.value}`)
            .join(' | ')}`,
        }
  );

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
