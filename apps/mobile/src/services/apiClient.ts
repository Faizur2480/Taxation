/**
 * Mobile REST API Client (Module 14 — Secure Session, Refresh Rotation & Idempotency)
 * Targets the durable RS256-authenticated /api/v1/e2e backend contract shared with web.
 */

import { MobileSecureStorage } from './secureStorage';

export interface MobileApiConfig {
  baseUrl: string;
  timeoutMs?: number;
}

export class MobileApiClient {
  private static instance: MobileApiClient;
  private baseUrl: string = '/api/v1/e2e';
  private timeoutMs: number = 15000;
  private refreshInFlight: Promise<boolean> | null = null;
  private storage: MobileSecureStorage;

  constructor() {
    this.storage = MobileSecureStorage.getInstance();
  }

  public static getInstance(): MobileApiClient {
    if (!MobileApiClient.instance) {
      MobileApiClient.instance = new MobileApiClient();
    }
    return MobileApiClient.instance;
  }

  public configure(config: MobileApiConfig): void {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    if (config.timeoutMs && config.timeoutMs > 0) {
      this.timeoutMs = config.timeoutMs;
    }
  }

  public setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  private async getAuthHeaders(extraHeaders?: Record<string, string>): Promise<Record<string, string>> {
    const token = await this.storage.getItem('auth_token');
    const jurisdiction = (await this.storage.getItem('jurisdiction')) || 'AE';

    // Never send a hardcoded tenant ID fallback — server derives tenant from verified RS256 session.
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Jurisdiction-Id': jurisdiction,
      'X-Client-Platform': 'MOBILE_EXPO_REACT_NATIVE',
      ...(extraHeaders || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  private async attemptTokenRefresh(): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = (async () => {
      try {
        const refreshToken = await this.storage.getItem('refresh_token');
        if (!refreshToken) return false;
        const res = await fetch(`${this.baseUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          await this.storage.removeItem('auth_token');
          await this.storage.removeItem('refresh_token');
          return false;
        }
        const json = await res.json();
        if (!json?.success || !json?.data?.accessToken) return false;
        await this.storage.setItem('auth_token', json.data.accessToken);
        if (json.data.refreshToken) {
          await this.storage.setItem('refresh_token', json.data.refreshToken);
        }
        return true;
      } catch {
        return false;
      } finally {
        this.refreshInFlight = null;
      }
    })();
    return this.refreshInFlight;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    endpoint: string,
    body?: unknown,
    options?: { idempotencyKey?: string; retryOnAuth?: boolean }
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const extraHeaders: Record<string, string> = {};
    if (options?.idempotencyKey) {
      extraHeaders['Idempotency-Key'] = options.idempotencyKey;
    }

    try {
      const headers = await this.getAuthHeaders(extraHeaders);
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (response.status === 401 && options?.retryOnAuth !== false && endpoint !== '/auth/refresh' && endpoint !== '/auth/login') {
        const refreshed = await this.attemptTokenRefresh();
        if (refreshed) {
          return this.request<T>(method, endpoint, body, { ...options, retryOnAuth: false });
        }
      }

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: { message: response.statusText } }));
        throw new Error(err?.error?.message || err?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      return (data?.data ?? data) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  public get<T>(endpoint: string): Promise<T> {
    return this.request<T>('GET', endpoint);
  }

  public post<T>(endpoint: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    return this.request<T>('POST', endpoint, body, { idempotencyKey });
  }

  public put<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>('PUT', endpoint, body);
  }

  public patch<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', endpoint, body);
  }

  public delete<T>(endpoint: string): Promise<T> {
    return this.request<T>('DELETE', endpoint);
  }
}
