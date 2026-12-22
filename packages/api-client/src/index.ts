/**
 * @gcc-tax/api-client
 * Type-safe SDK client for Web, Mobile, and CLI consuming the /api/v1 backend.
 */

import {
  TransactionPayloadDTO,
  TaxPrecheckResponseDTO,
  ApiResponse,
  ServiceHealthDTO,
  GCCJurisdiction,
  DashboardMetricsDTO,
  AppRole,
  ApprovalStatus,
  UserProfileDTO,
  AuthTokensDTO,
} from '../../types/src';

export class GccTaxApiClient {
  private readonly baseUrl: string;
  private token?: string;
  private tenantId?: string;

  constructor(options?: { baseUrl?: string; token?: string; tenantId?: string }) {
    this.baseUrl = (options?.baseUrl || '').replace(/\/$/, '');
    this.token = options?.token;
    this.tenantId = options?.tenantId;
  }

  setToken(token: string) {
    this.token = token;
  }

  setTenantId(tenantId: string) {
    this.tenantId = tenantId;
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-correlation-id': `client-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    return headers;
  }

  private async request<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...(options?.headers || {}),
      },
    });

    if (!res.ok) {
      let errBody: any;
      try {
        errBody = await res.json();
      } catch {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      throw new Error(errBody?.error?.message || `API Error (${res.status})`);
    }

    return res.json();
  }

  // Health
  async getHealth(): Promise<ServiceHealthDTO> {
    const res = await fetch(`${this.baseUrl}/health`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(`Health check failed: HTTP ${res.status}`);
    return res.json();
  }

  // Auth
  async login(credentials: { email: string; password?: string; mfaCode?: string }): Promise<ApiResponse<any>> {
    return this.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  async getMe(): Promise<ApiResponse<any>> {
    return this.request('/api/v1/auth/me');
  }

  // Companies
  async listCompanies(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/companies');
  }

  async getCompany(id: string): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/companies/${id}`);
  }

  async createCompany(data: any): Promise<ApiResponse<any>> {
    return this.request('/api/v1/companies', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Entities
  async listEntities(params?: { companyId?: string; countryCode?: string }): Promise<ApiResponse<any[]>> {
    const qs = new URLSearchParams(params as any).toString();
    return this.request(`/api/v1/entities${qs ? `?${qs}` : ''}`);
  }

  async getEntity(id: string): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/entities/${id}`);
  }

  async createEntity(data: any): Promise<ApiResponse<any>> {
    return this.request('/api/v1/entities', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Transactions
  async listTransactions(query?: Record<string, any>): Promise<ApiResponse<any[]>> {
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    return this.request(`/api/v1/transactions${qs}`);
  }

  async getTransaction(id: string): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/transactions/${id}`);
  }

  async createTransaction(payload: any): Promise<ApiResponse<any>> {
    return this.request('/api/v1/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateTransaction(id: string, payload: any): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async approveTransaction(id: string): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/transactions/${id}/approve`, {
      method: 'POST',
    });
  }

  // Tax Engine
  async listRulePacks(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/tax/rule-packs');
  }

  async runTaxPrecheck(payload: TransactionPayloadDTO): Promise<ApiResponse<TaxPrecheckResponseDTO>> {
    return this.request('/api/v1/tax/precheck', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Approvals
  async listApprovals(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/approvals');
  }

  async getApprovalDetails(id: string): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/approvals/${id}`);
  }

  async createApproval(data: any): Promise<ApiResponse<any>> {
    return this.request('/api/v1/approvals', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async processApprovalAction(id: string, action: 'APPROVE' | 'REJECT' | 'REQUEST_REVISION', comment?: string): Promise<ApiResponse<any>> {
    return this.request(`/api/v1/approvals/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, comment }),
    });
  }

  // Dashboard Metrics
  async getDashboardMetrics(): Promise<ApiResponse<DashboardMetricsDTO>> {
    return this.request('/api/v1/dashboard/metrics');
  }

  async getDashboardJurisdictions(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/dashboard/jurisdictions');
  }

  // Risks, Compliance, Documents, Audit Logs, Notifications
  async listRisks(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/risks');
  }

  async listComplianceTasks(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/compliance');
  }

  async listDocuments(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/documents');
  }

  async listAuditLogs(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/audit-logs');
  }

  async listNotifications(): Promise<ApiResponse<any[]>> {
    return this.request('/api/v1/notifications');
  }
}
