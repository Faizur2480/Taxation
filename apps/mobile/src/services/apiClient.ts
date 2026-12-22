/**
 * Mobile REST API Client (Segment 15 & 16)
 * Shares the exact same backend API endpoints and schema contracts with web.
 */

import { MobileSecureStorage } from './secureStorage';

export interface MobileApiConfig {
  baseUrl: string;
  timeoutMs?: number;
}

export class MobileApiClient {
  private static instance: MobileApiClient;
  private baseUrl: string = '/api/v1';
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

  public setBaseUrl(url: string): void {
    this.baseUrl = url;
  }

  private async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await this.storage.getItem('auth_token');
    const tenantId = (await this.storage.getItem('tenant_id')) || 'a0000000-0000-0000-0000-000000000001';
    const jurisdiction = (await this.storage.getItem('jurisdiction')) || 'SA';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Tenant-Id': tenantId,
      'X-Jurisdiction': jurisdiction,
      'X-Client-Platform': 'MOBILE_EXPO_REACT_NATIVE',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  public async get<T>(endpoint: string): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(err.message || `HTTP ${response.status}`);
    }

    const data = await response.json();
    return data.data || data;
  }

  public async post<T>(endpoint: string, body: any): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(err.message || `HTTP ${response.status}`);
    }

    const data = await response.json();
    return data.data || data;
  }
}
