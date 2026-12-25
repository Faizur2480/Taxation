/**
 * Generates docs/api/openapi.json from the actual Express route registrations.
 *
 * Sources of truth:
 *   - apps/api/src/main.ts                  -> /api/v1/* (v1Router)
 *   - apps/api/src/modules/e2e/e2e.router.ts -> /api/v1/e2e/* (durable workflow API)
 *
 * The generator extracts method, path, mount point, authentication boundary and
 * RBAC permission code per route. Request/response payloads are described with
 * the platform's standard envelopes; endpoint-specific DTO schemas are tracked
 * separately in docs/delivery/.
 *
 * Run: npx tsx scripts/generate-openapi.ts
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

interface RouteEntry {
  method: string;
  expressPath: string;
  openapiPath: string;
  permission: string | null;
  auth: 'public' | 'authenticated' | 'permission';
  surface: 'v1' | 'e2e';
  line: number;
  sourceFile: string;
}

const BODY_METHODS = new Set(['post', 'put', 'patch']);

function toOpenApiPath(p: string): string {
  return p.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

interface SubRouterSpec {
  file: string;
  /** function name whose routes are registered BEFORE requireE2EAuth (public) */
  publicFunction?: string;
  /** true when the whole file is mounted after requireE2EAuth */
  authenticatedByDefault?: boolean;
}

const E2E_SUB_ROUTERS: SubRouterSpec[] = [
  { file: 'organizations.router.ts', publicFunction: 'registerPublicOrganizationRoutes', authenticatedByDefault: true },
  { file: 'enterprise.router.ts', authenticatedByDefault: true },
  { file: 'operations.router.ts', authenticatedByDefault: true },
  { file: 'rbac.router.ts', authenticatedByDefault: true },
];

function parseRoutes(
  file: string,
  routerVar: string,
  mount: string,
  surface: 'v1' | 'e2e',
  opts: { authLine?: number; publicFunction?: string; authenticatedByDefault?: boolean } = {}
): { routes: RouteEntry[]; authLine: number } {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split(/\r?\n/);
  const routes: RouteEntry[] = [];
  let authLine = opts.authLine ?? -1;
  let currentFunction = '';

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const fnMatch = line.match(/export function (\w+)/);
    if (fnMatch) currentFunction = fnMatch[1];
    if (authLine === -1 && opts.authLine === undefined) {
      if (surface === 'v1' && /v1Router\.use\(requireAuth\)/.test(line)) authLine = lineNo;
      if (surface === 'e2e' && /router\.use\(requireE2EAuth\)/.test(line)) authLine = lineNo;
    }
    const m = line.match(new RegExp(`${routerVar}\\.(get|post|put|patch|delete)\\(\\s*['"\`]([^'"\`]+)['"\`]`));
    if (!m) return;
    const method = m[1].toUpperCase();
    const expressPath = m[2];
    const permMatch = line.match(/require(?:Permission|Perm)\(\s*['"`]([^'"`]+)['"`]\s*\)/);
    const permission = permMatch ? permMatch[1] : null;

    let auth: RouteEntry['auth'];
    if (opts.publicFunction && currentFunction === opts.publicFunction) {
      auth = 'public';
    } else if (opts.authenticatedByDefault) {
      auth = permission ? 'permission' : 'authenticated';
    } else {
      const isPublic = authLine === -1 || lineNo < authLine;
      auth = isPublic ? 'public' : permission ? 'permission' : 'authenticated';
    }

    routes.push({
      method,
      expressPath,
      openapiPath: toOpenApiPath(expressPath),
      permission,
      auth,
      surface,
      line: lineNo,
      sourceFile: file,
    });
  });

  return { routes, authLine };
}

function tagFor(openapiPath: string): string {
  const seg = openapiPath.split('/').filter(Boolean)[0] || 'root';
  return seg;
}

function operationId(r: RouteEntry): string {
  const clean = `${r.surface}-${r.openapiPath}-${r.method.toLowerCase()}`
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean.slice(0, 80);
}

const successSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: true },
    data: {},
  },
};

const errorSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    error: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        statusCode: { type: 'integer' },
        correlationId: { type: 'string' },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  },
};

function buildOperation(r: RouteEntry, mount: string) {
  const op: any = {
    operationId: operationId(r),
    summary: `${r.method} ${mount}${r.openapiPath}`,
    tags: [tagFor(r.openapiPath)],
    'x-source-file': r.sourceFile,
    'x-source-line': r.line,
    responses: {
      '200': {
        description: 'Success',
        content: { 'application/json': { schema: successSchema } },
      },
      '400': { description: 'Validation error', content: { 'application/json': { schema: errorSchema } } },
      '401': { description: 'Authentication required', content: { 'application/json': { schema: errorSchema } } },
      '403': { description: 'Permission denied', content: { 'application/json': { schema: errorSchema } } },
      '500': { description: 'Internal server error', content: { 'application/json': { schema: errorSchema } } },
    },
  };

  if (r.auth !== 'public') {
    op.security = [{ bearerAuth: [] }];
  } else {
    op.security = [];
  }

  if (r.auth === 'permission' && r.permission) {
    op['x-required-permission'] = r.permission;
    op.description = `Requires authenticated session and RBAC permission \`${r.permission}\`.`;
  } else if (r.auth === 'authenticated') {
    op.description = 'Requires authenticated session.';
  } else if (r.surface === 'v1') {
    op.description =
      'Legacy v1 auth endpoint. Disabled with HTTP 410 unless NODE_ENV != production and ALLOW_LEGACY_V1_AUTH=true. Prefer /api/v1/e2e/auth/* endpoints.';
    op['x-legacy-disabled-by-default'] = true;
  } else {
    op.description = 'Public endpoint (no bearer token required).';
  }

  // Path parameters
  const params = Array.from(r.openapiPath.matchAll(/\{([^}]+)\}/g)).map((m) => ({
    name: m[1],
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
  if (params.length) op.parameters = params;

  if (BODY_METHODS.has(r.method.toLowerCase())) {
    op.requestBody = {
      required: false,
      content: {
        'application/json': {
          schema: { type: 'object', additionalProperties: true },
          description: 'JSON request body. Endpoint-specific DTO schemas are enforced by controllers.',
        },
      },
    };
  }
  return op;
}

function main() {
  const v1 = parseRoutes(path.join(ROOT, 'apps/api/src/main.ts'), 'v1Router', '/api/v1', 'v1');
  const e2eDir = path.join(ROOT, 'apps/api/src/modules/e2e');
  const e2e = parseRoutes(path.join(e2eDir, 'e2e.router.ts'), 'router', '/api/v1/e2e', 'e2e');
  const e2eSubRoutes: RouteEntry[] = [];
  for (const spec of E2E_SUB_ROUTERS) {
    const parsed = parseRoutes(path.join(e2eDir, spec.file), 'router', '/api/v1/e2e', 'e2e', {
      publicFunction: spec.publicFunction,
      authenticatedByDefault: spec.authenticatedByDefault,
    });
    e2eSubRoutes.push(...parsed.routes);
  }
  const allE2eRoutes = [...e2e.routes, ...e2eSubRoutes];

  const paths: Record<string, any> = {};
  const ensurePath = (p: string) => (paths[p] ||= {});

  // Operational probes (registered directly on the app in main.ts)
  for (const p of ['/health', '/health/live', '/healthz', '/health/ready', '/readiness']) {
    ensurePath(p).get = {
      operationId: `probe-${p.replace(/\//g, '_')}`,
      summary: `Operational probe ${p}`,
      tags: ['health'],
      security: [],
      responses: {
        '200': { description: 'Service health status', content: { 'application/json': { schema: { type: 'object' } } } },
      },
    };
  }

  for (const r of v1.routes) {
    const full = `/api/v1${r.openapiPath}`;
    ensurePath(full)[r.method.toLowerCase()] = buildOperation(r, '/api/v1');
  }
  for (const r of allE2eRoutes) {
    const full = `/api/v1/e2e${r.openapiPath}`;
    const existing = ensurePath(full)[r.method.toLowerCase()];
    if (!existing) {
      ensurePath(full)[r.method.toLowerCase()] = buildOperation(r, '/api/v1/e2e');
    }
  }

  const tags = Array.from(new Set(Object.values(paths).flatMap(() => [])));
  void tags;

  const allTags = Array.from(
    new Set(
      Object.values(paths).flatMap((ops: any) =>
        Object.values(ops).flatMap((op: any) => (op as any).tags || [])
      )
    )
  ).sort();

  const doc = {
    openapi: '3.1.0',
    info: {
      title: 'GCC Business Tax & Compliance Intelligence Platform API',
      description:
        'Multi-tenant REST API. Two surfaces are documented: `/api/v1/*` (core domain router, largely gated behind ALLOW_LEGACY_V1_AUTH in non-production) and `/api/v1/e2e/*` (durable RS256 session workflow API used by the web application). Authentication uses Bearer RS256 access tokens plus an HttpOnly `gcc_refresh_token` cookie for session refresh. Tenant isolation is enforced per request via `x-tenant-id` context resolved from the session. Generated from actual Express registrations by scripts/generate-openapi.ts — do not edit by hand.',
      version: '1.0.0',
    },
    servers: [
      { url: 'http://localhost:3000', description: 'Local development server' },
      { url: 'https://api.gcctax.com', description: 'Production API gateway' },
    ],
    tags: allTags.map((t) => ({ name: t })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT (RS256)',
          description: 'RS256 access token issued by /api/v1/e2e/auth/login or OIDC SSO.',
        },
        refreshCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'gcc_refresh_token',
          description: 'HttpOnly refresh token cookie used by /api/v1/e2e/auth/refresh and /auth/logout.',
        },
      },
      schemas: {
        ErrorEnvelope: errorSchema,
        SuccessEnvelope: successSchema,
      },
    },
  };

  const out = path.join(ROOT, 'docs/api/openapi.json');
  fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
  const counts = { v1: v1.routes.length, e2e: allE2eRoutes.length, totalPaths: Object.keys(paths).length };
  console.log('OpenAPI generated:', counts);
}

main();
