import type { Request, Response } from 'express';
import { ApiResponseBuilder } from '../responses/api-response.builder';
import { ApiLocale } from '../localization/api-i18n';

export class GlobalHttpExceptionFilter {
  static handle(err: any, req: Request, res: Response) {
    const requestId = (req as any)?.requestId || `req-${Date.now()}`;
    const correlationId = (req as any)?.correlationId || `corr-${Date.now()}`;
    const locale: ApiLocale = (req as any)?.locale || 'en';

    const statusCode = err?.statusCode || err?.status || 500;
    const errorCode = err?.code || (
      statusCode === 400 ? 'VALIDATION_ERROR' :
      statusCode === 401 ? 'UNAUTHORIZED' :
      statusCode === 403 ? 'FORBIDDEN' :
      statusCode === 404 ? 'NOT_FOUND' :
      statusCode === 409 ? 'CONFLICT' :
      statusCode === 429 ? 'RATE_LIMIT_EXCEEDED' : 'INTERNAL_SERVER_ERROR'
    );

    const customMessage = err?.message && !err.message.includes('error at') ? err.message : undefined;
    const details = err?.details || (err?.errors ? [err.errors] : []);

    const errorPayload = ApiResponseBuilder.error(
      errorCode,
      requestId,
      correlationId,
      statusCode,
      customMessage,
      details,
      locale
    );

    if (res && typeof res.status === 'function') {
      res.status(statusCode).json(errorPayload);
    }
    return errorPayload;
  }
}
