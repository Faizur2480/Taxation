import { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

export interface AuthRateLimitOptions {
  /** Stable identifier for the limiter instance (e.g. 'e2e-login'). */
  scope: string;
  /** Maximum attempts allowed per client IP within windowMs. */
  maxPerIp: number;
  /** Maximum attempts allowed per (client IP, account identifier) within windowMs. */
  maxPerIpAndAccount?: number;
  /** Maximum attempts allowed per account identifier across all IPs within windowMs. */
  maxPerAccount?: number;
  /** Sliding/fixed reset window in milliseconds. */
  windowMs: number;
  /** Maximum number of keys retained in memory across all buckets. */
  maxEntries?: number;
}

/**
 * Bounded in-memory authentication rate limiter for single-instance deployments.
 *
 * Operational Limitation:
 * Buckets live in local process memory and reset on restart. For multi-replica
 * production deployments, back this interface with Redis (or an edge WAF limiter).
 *
 * Proxy Safety:
 * Uses Express `req.ip`, which ignores spoofed `X-Forwarded-For` headers unless
 * `app.set('trust proxy', ...)` is explicitly configured on the server.
 */
export function createAuthRateLimiter(options: AuthRateLimitOptions) {
  const {
    scope,
    maxPerIp,
    maxPerIpAndAccount,
    maxPerAccount,
    windowMs,
    maxEntries = 10_000,
  } = options;

  const buckets = new Map<string, Bucket>();

  function pruneIfNeeded(now: number): void {
    if (buckets.size < maxEntries) return;
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) {
        buckets.delete(k);
      }
    }
    // FIFO eviction if still at capacity under high-cardinality IP spray
    while (buckets.size >= maxEntries) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  }

  function checkAndIncrement(key: string, limit: number, now: number): { allowed: boolean; retryAfterSec: number } {
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      pruneIfNeeded(now);
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    existing.count += 1;
    // Refresh insertion order for approximate LRU eviction
    buckets.delete(key);
    buckets.set(key, existing);
    if (existing.count > limit) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  function getClientIp(req: Request): string {
    const ip = typeof req.ip === 'string' && req.ip.trim() ? req.ip.trim() : req.socket?.remoteAddress || 'unknown';
    return ip.slice(0, 64);
  }

  function getAccountKey(req: Request): string | null {
    const rawEmail = req.body && typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!rawEmail) return null;
    return rawEmail.slice(0, 160);
  }

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = getClientIp(req);
    const account = getAccountKey(req);

    // 1. Coarse per-IP ceiling (blocks high-volume multi-account spray)
    const ipResult = checkAndIncrement(`${scope}:ip:${ip}`, maxPerIp, now);
    if (!ipResult.allowed) {
      res.setHeader('Retry-After', String(ipResult.retryAfterSec));
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication attempts. Please try again later.',
          retryAfterSeconds: ipResult.retryAfterSec,
        },
      });
    }

    // 2. Targeted per-(IP, account) limit (protects shared office NAT IPs from locking out other users)
    if (account && typeof maxPerIpAndAccount === 'number') {
      const pairResult = checkAndIncrement(`${scope}:pair:${ip}:${account}`, maxPerIpAndAccount, now);
      if (!pairResult.allowed) {
        res.setHeader('Retry-After', String(pairResult.retryAfterSec));
        return res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many authentication attempts. Please try again later.',
            retryAfterSeconds: pairResult.retryAfterSec,
          },
        });
      }
    }

    // 3. Per-account distributed cap across IPs
    if (account && typeof maxPerAccount === 'number') {
      const accResult = checkAndIncrement(`${scope}:acc:${account}`, maxPerAccount, now);
      if (!accResult.allowed) {
        res.setHeader('Retry-After', String(accResult.retryAfterSec));
        return res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many authentication attempts. Please try again later.',
            retryAfterSeconds: accResult.retryAfterSec,
          },
        });
      }
    }

    return next();
  };

  return Object.assign(middleware, {
    /** Exposed for automated tests and memory-bound assertions only. */
    _size: () => buckets.size,
    _reset: () => buckets.clear(),
  });
}
