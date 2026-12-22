import { ApiErrorResponse } from '../../../../../packages/types/src';

export class GlobalExceptionFilter {
  static handle(error: any, req: any, res: any) {
    const correlationId = req.headers['x-correlation-id'] || 'unknown';
    const statusCode = error.statusCode || error.status || 500;
    const errorCode = error.code || 'INTERNAL_SERVER_ERROR';
    const message = error.message || 'An unexpected error occurred during request processing.';

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: errorCode,
        message,
        details: error.details || [],
        statusCode,
        correlationId,
        timestamp: new Date().toISOString(),
      },
    };

    // Structured JSON log output for OpenTelemetry / Sentry
    console.error(JSON.stringify({
      level: 'error',
      correlationId,
      statusCode,
      errorCode,
      message,
      path: req.url,
      method: req.method,
      stack: error.stack,
      timestamp: new Date().toISOString(),
    }));

    res.status(statusCode).json(payload);
  }
}
