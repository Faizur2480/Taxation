import type { Request, Response } from 'express';

export const REFRESH_COOKIE_NAME = 'gcc_refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/e2e/auth';

function isSecureRequest(req: Request): boolean {
  if (process.env.NODE_ENV === 'production') {
    return true;
  }
  const forwardedProto = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
    : '';
  return Boolean(req.secure || forwardedProto === 'https');
}

export function setRefreshTokenCookie(
  req: Request,
  res: Response,
  refreshToken: string,
  maxAgeMs = 7 * 24 * 3600 * 1000
): void {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: REFRESH_COOKIE_PATH,
    maxAge: maxAgeMs,
  });
}

export function clearRefreshTokenCookie(req: Request, res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: REFRESH_COOKIE_PATH,
  });
}

export function readRefreshTokenCookie(req: Request): string {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return '';
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    if (key === REFRESH_COOKIE_NAME) {
      const rawVal = pair.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return '';
}
