/**
 * Automated test coverage for M7 — Baseline API security headers.
 * Verifies live HTTP responses from createApiApp() carry:
 *   - X-Content-Type-Options: nosniff
 *   - Referrer-Policy: strict-origin-when-cross-origin
 *   - Permissions-Policy: camera=(), microphone=(), geolocation=()
 *   - No X-Powered-By header
 *
 * NOTE: Technical test pass does NOT constitute security approval or pentest sign-off.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../apps/api/src/main';

function requestPath(baseUrl: string, pathname: string): Promise<{ status: number; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = http.get(`${baseUrl}${pathname}`, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
    });
    req.on('error', reject);
  });
}

export async function runSecurityHeaderTests() {
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }> = [];
  const check = (name: string, ok: boolean, details?: string) => {
    results.push({ name, status: ok ? 'PASSED' : 'FAILED', details });
  };

  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const targets = ['/health/live', '/api/v1/e2e/auth/status', '/__nonexistent_route__'];
    for (const target of targets) {
      const res = await requestPath(baseUrl, target);
      check(
        `[${target}] X-Content-Type-Options is nosniff`,
        res.headers['x-content-type-options'] === 'nosniff',
        `got=${res.headers['x-content-type-options']}`,
      );
      check(
        `[${target}] Referrer-Policy is strict-origin-when-cross-origin`,
        res.headers['referrer-policy'] === 'strict-origin-when-cross-origin',
        `got=${res.headers['referrer-policy']}`,
      );
      check(
        `[${target}] Permissions-Policy disables camera/microphone/geolocation`,
        res.headers['permissions-policy'] === 'camera=(), microphone=(), geolocation=()',
        `got=${res.headers['permissions-policy']}`,
      );
      check(
        `[${target}] X-Powered-By header is suppressed`,
        res.headers['x-powered-by'] === undefined,
        `got=${res.headers['x-powered-by']}`,
      );
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }

  const passed = results.filter((r) => r.status === 'PASSED').length;
  const failed = results.filter((r) => r.status === 'FAILED').length;
  return { passed, failed, results };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  runSecurityHeaderTests().then((res) => {
    for (const r of res.results) {
      console.log(`  ${r.status === 'PASSED' ? 'PASS' : 'FAIL'}  ${r.name}${r.details ? ` — ${r.details}` : ''}`);
    }
    console.log(`\nSecurity Headers Summary: ${res.passed} PASSED, ${res.failed} FAILED`);
    if (res.failed > 0) process.exit(1);
  });
}
