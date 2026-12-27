export interface BrevoEmailMessage {
  to: { email: string; name?: string }[];
  subject: string;
  htmlContent?: string;
  textContent?: string;
  sender?: { email: string; name?: string };
  replyTo?: { email: string; name?: string };
  tags?: string[];
  idempotencyKey?: string;
}

export type BrevoDeliveryStatus = 'DELIVERED' | 'FAILED' | 'RETRYING';

export interface BrevoDeliveryResult {
  status: BrevoDeliveryStatus;
  messageId?: string;
  providerResponse?: unknown;
  error?: string;
  retryable: boolean;
  attempts: number;
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RETRIES = 3;
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function validateMessage(message: BrevoEmailMessage): { ok: true; msg: BrevoEmailMessage } | { ok: false; error: string } {
  if (!message || !Array.isArray(message.to) || message.to.length === 0) return { ok: false, error: 'Validation error: "to" must be a non-empty array' };
  for (const r of message.to) {
    if (!r || typeof r.email !== 'string' || !isValidEmail(r.email)) return { ok: false, error: 'Validation error: invalid recipient email' };
  }
  if (typeof message.subject !== 'string' || message.subject.trim().length === 0) return { ok: false, error: 'Validation error: "subject" is required' };
  if (message.sender && (typeof message.sender.email !== 'string' || !isValidEmail(message.sender.email))) return { ok: false, error: 'Validation error: invalid sender email' };
  if (message.replyTo && (typeof message.replyTo.email !== 'string' || !isValidEmail(message.replyTo.email))) return { ok: false, error: 'Validation error: invalid replyTo email' };
  return { ok: true, msg: message };
}

export class BrevoEmailService {
  private readonly config: BrevoConfig;
  private readonly dispatched = new Set<string>();

  constructor(config: BrevoConfig) {
    if (!config.apiKey) throw new Error('BREVO_API_KEY is required');
    if (!config.senderEmail) throw new Error('BREVO_SENDER_EMAIL is required');
    this.config = {
      baseUrl: BREVO_ENDPOINT,
      timeoutMs: DEFAULT_TIMEOUT_MS,
      maxRetries: DEFAULT_MAX_RETRIES,
      ...config,
    };
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): BrevoEmailService {
    const apiKey = env.BREVO_API_KEY || '';
    const senderEmail = env.BREVO_SENDER_EMAIL || '';
    const senderName = env.BREVO_SENDER_NAME || 'GCC Tax Platform';
    if (!apiKey) throw new Error('BREVO_API_KEY is not configured');
    if (!senderEmail) throw new Error('BREVO_SENDER_EMAIL is not configured');
    return new BrevoEmailService({ apiKey, senderEmail, senderName });
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.senderEmail);
  }

  async send(message: BrevoEmailMessage): Promise<BrevoDeliveryResult> {
    const v = validateMessage(message);
    if (!v.ok) {
      return { status: 'FAILED', error: v.error, retryable: false, attempts: 0 };
    }
    const msg = v.msg;

    if (msg.idempotencyKey && this.dispatched.has(msg.idempotencyKey)) {
      return { status: 'DELIVERED', error: 'Duplicate dispatch suppressed (idempotent)', retryable: false, attempts: 0 };
    }

    const body = {
      sender: msg.sender || { email: this.config.senderEmail, name: this.config.senderName },
      to: msg.to,
      subject: msg.subject,
      htmlContent: msg.htmlContent,
      textContent: msg.textContent,
      replyTo: msg.replyTo,
      tags: msg.tags,
    };

    const maxAttempts = (this.config.maxRetries ?? DEFAULT_MAX_RETRIES) + 1;
    let attempts = 0;
    let lastError = '';
    let retryable = false;

    for (let i = 0; i < maxAttempts; i++) {
      attempts = i + 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      try {
        const res = await fetch(this.config.baseUrl ?? BREVO_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-key': this.config.apiKey,
            Accept: 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        clearTimeout(timer);

        let providerResponse: unknown = null;
        try { providerResponse = await res.json(); } catch { providerResponse = null; }

        if (res.ok) {
          const messageId = (providerResponse as any)?.messageId || (providerResponse as any)?.messageIds?.[0];
          if (msg.idempotencyKey) this.dispatched.add(msg.idempotencyKey);
          return { status: 'DELIVERED', messageId, providerResponse, retryable: false, attempts };
        }

        const status = res.status;
        lastError = `Brevo HTTP ${status}: ${JSON.stringify(providerResponse)}`;
        if (status === 401 || status === 403) {
          return { status: 'FAILED', error: `Authentication failure: ${lastError}`, providerResponse, retryable: false, attempts };
        }
        if (status === 400 || status === 422) {
          return { status: 'FAILED', error: `Permanent failure: ${lastError}`, providerResponse, retryable: false, attempts };
        }
        if (status === 429) {
          retryable = true;
          if (i < maxAttempts - 1) { await sleep(backoff(i)); continue; }
          return { status: 'FAILED', error: `Rate limited (exhausted): ${lastError}`, providerResponse, retryable: true, attempts };
        }
        if (status >= 500) {
          retryable = true;
          if (i < maxAttempts - 1) { await sleep(backoff(i)); continue; }
          return { status: 'FAILED', error: `Transient failure (exhausted): ${lastError}`, providerResponse, retryable: true, attempts };
        }
        // unknown status -> treat as permanent
        return { status: 'FAILED', error: `Permanent failure: ${lastError}`, providerResponse, retryable: false, attempts };
      } catch (err: any) {
        clearTimeout(timer);
        lastError = err?.name === 'AbortError' ? 'Network timeout' : (err?.message || 'Network error');
        retryable = true;
        if (i < maxAttempts - 1) { await sleep(backoff(i)); continue; }
        return { status: 'FAILED', error: `Transient failure (exhausted): ${lastError}`, retryable: true, attempts };
      }
    }

    return { status: 'FAILED', error: lastError || 'Unknown failure', retryable, attempts };
  }
}

function backoff(attempt: number): number {
  return Math.min(1000 * Math.pow(2, attempt), 8000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
