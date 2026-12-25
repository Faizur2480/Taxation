import type { Request, Response, NextFunction } from 'express';
import { detectLocaleFromHeader, ApiLocale } from '../localization/api-i18n';

export interface RequestWithTrace extends Request {
  requestId: string;
  correlationId: string;
  locale: ApiLocale;
}

export function requestTraceMiddleware(req: Request, res: Response, next: NextFunction) {
  const incomingReqId = req.headers ? (req.headers['x-request-id'] as string) : undefined;
  const incomingCorrId = req.headers ? (req.headers['x-correlation-id'] as string) : undefined;
  const acceptLang = req.headers ? (req.headers['accept-language'] as string) : undefined;

  const requestId = incomingReqId || `req-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const correlationId = incomingCorrId || `corr-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const locale = detectLocaleFromHeader(acceptLang);

  (req as any).requestId = requestId;
  (req as any).correlationId = correlationId;
  (req as any).locale = locale;

  if (res && typeof res.setHeader === 'function') {
    res.setHeader('x-request-id', requestId);
    res.setHeader('x-correlation-id', correlationId);
    res.setHeader('content-language', locale);
  }

  if (typeof next === 'function') {
    next();
  }
}
