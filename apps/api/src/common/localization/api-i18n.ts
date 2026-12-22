export type ApiLocale = 'en' | 'ar';

export interface LocalizedErrorDefinition {
  code: string;
  statusCode: number;
  messageEn: string;
  messageAr: string;
}

export const ERROR_CATALOG: Record<string, LocalizedErrorDefinition> = {
  VALIDATION_ERROR: {
    code: 'VALIDATION_ERROR',
    statusCode: 400,
    messageEn: 'Request validation failed. One or more fields are invalid.',
    messageAr: 'فشل التحقق من صحة الطلب. يوجد حقل أو أكثر غير صالح.',
  },
  UNAUTHORIZED: {
    code: 'UNAUTHORIZED',
    statusCode: 401,
    messageEn: 'Authentication required. Please provide a valid Bearer token.',
    messageAr: 'مطلوب تسجيل الدخول. يرجى تقديم رمز مصادقة صالح.',
  },
  FORBIDDEN: {
    code: 'FORBIDDEN',
    statusCode: 403,
    messageEn: 'Access forbidden. You do not possess the required permissions.',
    messageAr: 'تم رفض الوصول. لا تملك الصلاحيات المطلوبة لتنفيذ هذا الإجراء.',
  },
  NOT_FOUND: {
    code: 'NOT_FOUND',
    statusCode: 404,
    messageEn: 'The requested resource was not found.',
    messageAr: 'المورد المطلوب غير موجود.',
  },
  CONFLICT: {
    code: 'CONFLICT',
    statusCode: 409,
    messageEn: 'Resource conflict. The record already exists or violates constraints.',
    messageAr: 'تعارض في البيانات. السجل موجود مسبقاً أو يتعارض مع القيود.',
  },
  BAD_REQUEST: {
    code: 'BAD_REQUEST',
    statusCode: 400,
    messageEn: 'Bad request. The payload contains malformed parameters.',
    messageAr: 'طلب غير صالح. تحتوي البيانات على مدخلات غير صحيحة.',
  },
  RATE_LIMIT_EXCEEDED: {
    code: 'RATE_LIMIT_EXCEEDED',
    statusCode: 429,
    messageEn: 'Rate limit exceeded. Too many requests. Please try again later.',
    messageAr: 'تم تجاوز الحد المسموح للطلبات. يرجى المحاولة لاحقاً.',
  },
  INTERNAL_SERVER_ERROR: {
    code: 'INTERNAL_SERVER_ERROR',
    statusCode: 500,
    messageEn: 'An unexpected internal error occurred. Please contact support.',
    messageAr: 'حدث خطأ داخلي غير متوقع. يرجى التواصل مع الدعم الفني.',
  },
};

export function resolveLocalizedErrorMessage(errorCode: string, locale: ApiLocale = 'en'): string {
  const item = ERROR_CATALOG[errorCode];
  if (!item) {
    return locale === 'ar' ? 'حدث خطأ أثناء معالجة الطلب.' : 'An error occurred during request processing.';
  }
  return locale === 'ar' ? item.messageAr : item.messageEn;
}

export function detectLocaleFromHeader(acceptLanguageHeader?: string): ApiLocale {
  if (!acceptLanguageHeader) return 'en';
  const header = acceptLanguageHeader.toLowerCase();
  if (header.includes('ar')) return 'ar';
  return 'en';
}
