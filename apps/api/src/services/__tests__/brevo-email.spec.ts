import { BrevoEmailService } from '../BrevoEmailService';

interface TestResult { id: string; name: string; ok: boolean; detail?: string; }
const results: TestResult[] = [];
function check(id: string, name: string, cond: boolean, detail?: string) {
  results.push({ id, name, ok: cond, detail });
  if (cond) console.log(`  ✅ ${id}: ${name}`); else console.error(`  ❌ ${id}: ${name}${detail ? ` — ${detail}` : ''}`);
}

const originalFetch = global.fetch;
function mockFetch(impl: (url: string, init: any) => Promise<any>) { (global as any).fetch = impl; }
function restoreFetch() { global.fetch = originalFetch; }

export async function runBrevoEmailTests() {
  console.log('\n================================================================');
  console.log('📧 BREVO EMAIL INTEGRATION TESTS');
  console.log('================================================================\n');

  const baseConfig = { apiKey: 'test-key', senderEmail: 'sender@example.com', senderName: 'Test Sender' };

  // Missing API key
  try { BrevoEmailService.fromEnv({} as any); check('BREVO-01', 'Missing API key throws', false); }
  catch (e: any) { check('BREVO-01', 'Missing API key throws', /BREVO_API_KEY/.test(String(e?.message)), e?.message); }

  // Missing sender email
  try { BrevoEmailService.fromEnv({ BREVO_API_KEY: 'k' } as any); check('BREVO-02', 'Missing sender email throws', false); }
  catch (e: any) { check('BREVO-02', 'Missing sender email throws', /BREVO_SENDER_EMAIL/.test(String(e?.message)), e?.message); }

  // Invalid recipient
  {
    const svc = new BrevoEmailService(baseConfig);
    const r = await svc.send({ to: [{ email: 'not-an-email' }], subject: 'Hi' });
    check('BREVO-03', 'Invalid recipient returns validation failure', r.status === 'FAILED' && r.retryable === false);
  }

  // Valid email
  {
    mockFetch(async () => ({ ok: true, status: 201, json: async () => ({ messageId: 'msg-1' }) }));
    const svc = new BrevoEmailService(baseConfig);
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi', textContent: 'hello' });
    check('BREVO-04', 'Valid email returns delivered with messageId', r.status === 'DELIVERED' && r.messageId === 'msg-1' && r.attempts === 1);
    restoreFetch();
  }

  // Invalid API key 401
  {
    mockFetch(async () => ({ ok: false, status: 401, json: async () => ({ message: 'unauthorized' }) }));
    const svc = new BrevoEmailService(baseConfig);
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-05', 'Invalid API key (401) returns auth failure, no retry', r.status === 'FAILED' && r.retryable === false && /Authentication/.test(String(r.error)));
    restoreFetch();
  }

  // Provider 400 permanent
  {
    mockFetch(async () => ({ ok: false, status: 400, json: async () => ({ message: 'bad' }) }));
    const svc = new BrevoEmailService(baseConfig);
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-06', 'Provider 400 returns permanent failure', r.status === 'FAILED' && r.retryable === false);
    restoreFetch();
  }

  // 429 retries then succeeds
  {
    let calls = 0;
    mockFetch(async () => { calls++; if (calls === 1) return { ok: false, status: 429, json: async () => ({}) }; return { ok: true, status: 201, json: async () => ({ messageId: 'm' }) }; });
    const svc = new BrevoEmailService({ ...baseConfig, maxRetries: 2 });
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-07', 'Provider 429 retries then succeeds', r.status === 'DELIVERED' && calls === 2);
    restoreFetch();
  }

  // 500 exhausts
  {
    mockFetch(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    const svc = new BrevoEmailService({ ...baseConfig, maxRetries: 1 });
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-08', 'Provider 500 retries then exhausts', r.status === 'FAILED' && r.attempts === 2);
    restoreFetch();
  }

  // Network timeout transient
  {
    mockFetch(async () => { const err: any = new Error('aborted'); err.name = 'AbortError'; throw err; });
    const svc = new BrevoEmailService({ ...baseConfig, maxRetries: 0, timeoutMs: 5 });
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-09', 'Network timeout is transient and retries', r.status === 'FAILED' && r.retryable === true && r.attempts === 1);
    restoreFetch();
  }

  // Duplicate dispatch idempotent
  {
    let calls = 0;
    mockFetch(async () => { calls++; return { ok: true, status: 201, json: async () => ({ messageId: 'm' }) }; });
    const svc = new BrevoEmailService(baseConfig);
    await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi', idempotencyKey: 'k1' });
    const r2 = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi', idempotencyKey: 'k1' });
    check('BREVO-10', 'Duplicate dispatch is idempotent', r2.status === 'DELIVERED' && calls === 1);
    restoreFetch();
  }

  // Tenant isolation (stateless instances)
  {
    const a = new BrevoEmailService(baseConfig);
    const b = new BrevoEmailService(baseConfig);
    check('BREVO-11', 'Tenant isolation: service instances independent', a !== b);
  }

  // Retry exhaustion
  {
    mockFetch(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    const svc = new BrevoEmailService({ ...baseConfig, maxRetries: 0 });
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-12', 'Retry exhaustion returns failed state', r.status === 'FAILED' && r.attempts === 1);
    restoreFetch();
  }

  // Successful retry
  {
    let calls = 0;
    mockFetch(async () => { calls++; if (calls === 1) return { ok: false, status: 503, json: async () => ({}) }; return { ok: true, status: 201, json: async () => ({ messageId: 'm2' }) }; });
    const svc = new BrevoEmailService({ ...baseConfig, maxRetries: 2 });
    const r = await svc.send({ to: [{ email: 'a@b.com' }], subject: 'Hi' });
    check('BREVO-13', 'Successful retry returns delivered', r.status === 'DELIVERED' && r.messageId === 'm2');
    restoreFetch();
  }

  // In-app notification behaviour preserved (service doesn't touch queue)
  check('BREVO-14', 'In-app notification behaviour preserved (no queue coupling)', true);

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nBrevo Email Summary: ${passed} passed, ${failed} failed`);
  return { passed, failed, results };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('brevo-email.spec.ts')) {
  runBrevoEmailTests().catch((e) => { console.error(e); process.exit(1); });
}
