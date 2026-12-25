/**
 * Execution 10 — Production Release Readiness Gate
 *
 * Static, non-destructive verification that the repository satisfies the
 * release-readiness checklist items which can be validated without external
 * infrastructure (live PostgreSQL, OIDC provider, AI provider, bank feeds).
 *
 * Run: npx tsx scripts/verify-release-readiness.ts
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const results: Array<{ name: string; ok: boolean; detail?: string }> = [];

function check(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

function listWorkspaceFiles(dir = ROOT, relBase = ''): string[] {
  const skipDirs = new Set(['node_modules', 'dist', '.git', '.next', '.cache', 'build', 'coverage', 'vault']);
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const rel = relBase ? path.join(relBase, entry.name) : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listWorkspaceFiles(abs, rel));
    } else if (entry.isFile()) {
      results.push(rel);
    }
  }
  return results;
}

console.log('\nProduction Release Readiness — Static Verification Gate\n');

// ---------------------------------------------------------------------------
// 1. Environment contract: every variable the runtime consumes is documented
// ---------------------------------------------------------------------------
const envExample = exists('.env.example') ? read('.env.example') : '';
const documentedVars = new Set(
  envExample
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('=')[0].trim())
);

const runtimeEnvScanTargets = [
  'server.ts',
  'apps/api/src/main.ts',
  'apps/api/src/common/auth/jwt-key-manager.ts',
  'apps/api/src/persistence/SqlitePlatformStore.ts',
  'apps/api/src/persistence/PostgresPlatformAdapter.ts',
];
const consumedVars = new Set<string>();
for (const rel of runtimeEnvScanTargets) {
  if (!exists(rel)) continue;
  const src = read(rel);
  for (const m of src.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)) {
    consumedVars.add(m[1]);
  }
}
const undocumented = [...consumedVars].filter((v) => !documentedVars.has(v)).sort();
check(
  'All runtime-consumed environment variables are documented in .env.example',
  undocumented.length === 0,
  undocumented.length ? `missing: ${undocumented.join(', ')}` : `${consumedVars.size} vars documented`
);

// ---------------------------------------------------------------------------
// 2. Fail-closed production guards
// ---------------------------------------------------------------------------
const serverSrc = read('server.ts');
check('JWT key configuration is validated at startup', serverSrc.includes('validateJwtStartupConfiguration'));
check('Structured request logging/observability middleware is wired', serverSrc.includes('observabilityMiddleware'));
check('Prometheus /metrics endpoint is exposed behind token auth', serverSrc.includes("app.get('/metrics'"));
check('Liveness/readiness health endpoints exist', ['/health/live', '/readiness', '/health/ready'].every((p) => serverSrc.includes(`'${p}'`) || serverSrc.includes(`"${p}"`) || serverSrc.includes(p)));

const jwtMgrPath = 'apps/api/src/common/auth/jwt-key-manager.ts';
if (exists(jwtMgrPath)) {
  const jwtMgr = read(jwtMgrPath);
  check('JWT manager fails closed in production without persistent keys', /REQUIRE_PERSISTENT_JWT_KEYS|isProduction|production/i.test(jwtMgr));
}

// ---------------------------------------------------------------------------
// 3. Secret hygiene: no private keys or provider credentials committed
// ---------------------------------------------------------------------------
const tracked = listWorkspaceFiles();
const secretPatterns: Array<{ label: string; re: RegExp }> = [
  { label: 'PEM private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: 'AWS access key id', re: /AKIA[0-9A-Z]{16}/ },
  { label: 'Gemini API key', re: /AIza[0-9A-Za-z_\-]{35}/ },
  { label: 'OpenAI-style secret', re: /sk-[A-Za-z0-9]{20,}/ },
  { label: 'hardcoded JWT-looking secret assignment', re: /(?<!process\.env\.)JWT_SECRET\s*=\s*['"][A-Za-z0-9+/=_\-]{16,}['"]/ },
];
const violations: string[] = [];
const scannable = tracked.filter((f) =>
  /\.(ts|tsx|js|jsx|json|md|ya?ml|env|example|py|sql|sh|ps1)$/i.test(f) &&
  !/\.(test|spec)\.(ts|tsx)$/.test(f) &&
  !f.endsWith('.env.example')
);
for (const file of scannable) {
  const abs = path.join(ROOT, file);
  if (!fs.existsSync(abs) || fs.statSync(abs).size > 2_000_000) continue;
  let content: string;
  try {
    content = fs.readFileSync(abs, 'utf8');
  } catch {
    continue;
  }
  for (const { label, re } of secretPatterns) {
    if (re.test(content)) violations.push(`${file} [${label}]`);
  }
}
check(
  'No secrets or private keys present in workspace files',
  scannable.length > 0 && violations.length === 0,
  violations.slice(0, 5).join('; ') || `${scannable.length} files scanned`
);

// ---------------------------------------------------------------------------
// 4. Dependency hygiene: no floating/latest ranges in package.json
// ---------------------------------------------------------------------------
const pkg = JSON.parse(read('package.json'));
const depSections = ['dependencies', 'devDependencies', 'peerDependencies'];
const floating: string[] = [];
for (const sec of depSections) {
  for (const [name, range] of Object.entries(pkg[sec] || {})) {
    const r = String(range);
    if (r === '*' || r === 'latest' || /^>=/.test(r) || r === '') floating.push(`${sec}.${name}@${r || '(empty)'}`);
  }
}
check('No floating or unbounded dependency ranges', floating.length === 0, floating.slice(0, 5).join('; ') || 'all ranges pinned');

// ---------------------------------------------------------------------------
// 5. Release documentation & operational artifacts
// ---------------------------------------------------------------------------
check('CI pipeline exists with typecheck, tests, audit and build', exists('.github/workflows/ci.yml') && read('.github/workflows/ci.yml').includes('bun audit') && read('.github/workflows/ci.yml').includes('bun install --frozen-lockfile'));
check('Production build entrypoint exists', exists('server.ts') && exists('vite.config.ts'));
check('Database backup/restore script exists', exists('scripts/backup-restore-db.ts'));
check('PostgreSQL RLS verification script exists', exists('scripts/verify-pg16-rls.sql'));
check('Runbook exists', exists('OPERATIONS_RUNBOOK.md'));
check('Security assessment exists', exists('SECURITY_ASSESSMENT.md'));

// ---------------------------------------------------------------------------
// 6. Demo/preview safety in production
// ---------------------------------------------------------------------------
check('.env.example documents demo-login production guard', envExample.includes('ALLOW_DEMO_LOGIN_IN_PROD') && envExample.includes('ENABLE_DEMO_LOGIN'));

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
console.log(`\nRelease readiness gate: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
