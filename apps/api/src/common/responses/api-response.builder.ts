import { ApiLocale, resolveLocalizedErrorMessage } from '../localization/api-i18n';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    correlationId: string;
    pagination?: PaginationMeta;
    locale?: ApiLocale;
  };
}

export interface ApiErrorResponseEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any[];
  };
  meta: {
    requestId: string;
    correlationId: string;
    statusCode: number;
    timestamp: string;
    locale?: ApiLocale;
  };
}

export class ApiResponseBuilder {
  static success<T>(
    data: T,
    requestId: string = `req-${Date.now()}`,
    correlationId: string = `corr-${Date.now()}`,
    locale: ApiLocale = 'en'
  ): ApiSuccessResponse<T> {
    return {
      success: true,
      data,
      meta: {
        requestId: requestId || `req-${Date.now()}`,
        correlationId: correlationId || `corr-${Date.now()}`,
        locale: locale || 'en',
      },
    };
  }

  static paginated<T>(
    items: T[],
    page: number,
    limit: number,
    total: number,
    requestId: string = `req-${Date.now()}`,
    correlationId: string = `corr-${Date.now()}`,
    locale: ApiLocale = 'en'
  ): ApiSuccessResponse<T[]> {
    const totalPages = Math.ceil(total / Math.max(limit, 1));
    return {
      success: true,
      data: items,
      meta: {
        requestId: requestId || `req-${Date.now()}`,
        correlationId: correlationId || `corr-${Date.now()}`,
        locale: locale || 'en',
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      },
    };
  }

  static error(
    code: string,
    requestId: string = `req-${Date.now()}`,
    correlationId: string = `corr-${Date.now()}`,
    statusCode: number = 400,
    customMessage?: string,
    details: any[] = [],
    locale: ApiLocale = 'en'
  ): ApiErrorResponseEnvelope {
    const message = customMessage || resolveLocalizedErrorMessage(code, locale);
    return {
      success: false,
      error: {
        code,
        message,
        details,
      },
      meta: {
        requestId: requestId || `req-${Date.now()}`,
        correlationId: correlationId || `corr-${Date.now()}`,
        statusCode,
        timestamp: new Date().toISOString(),
        locale: locale || 'en',
      },
    };
  }
}
