import React, { useState, useEffect, useCallback } from 'react';
import {
  Network,
  Play,
  Settings,
  Power,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Lock,
  X,
  Activity,
  Search,
  KeyRound,
  Copy,
  Eye,
  Check,
  Webhook,
} from 'lucide-react';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

interface ConfigField {
  key: string;
  labelEn: string;
  labelAr: string;
  type: 'url' | 'text' | 'select' | 'secret';
  required: boolean;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
}

interface PluginItem {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  vendor: string;
  version: string;
  category:
    | 'ERP'
    | 'E_INVOICING'
    | 'TAX_AUTHORITY'
    | 'BANKING'
    | 'PAYMENTS'
    | 'IDENTITY'
    | 'OCR'
    | 'COMMUNICATIONS'
    | 'STORAGE'
    | 'WEBHOOK';
  descriptionEn: string;
  descriptionAr: string;
  supportedJurisdictions: string[];
  countryCertification?: Record<string, string>;
  minimumPlanTier?: 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';
  entitled?: boolean;
  tenantPlanTier?: string;
  requiresApproval?: boolean;
  meterUnit?: string;
  compatibilityNote?: string;
  capabilities: string[];
  readinessTier: 'SANDBOX_SIMULATION' | 'WEBHOOK_FRAMEWORK_READY' | 'LIVE_CERTIFIED';
  readinessNoteEn: string;
  readinessNoteAr: string;
  configSchema: ConfigField[];
  webhookEndpointPath: string | null;
  installation: {
    status: 'NOT_INSTALLED' | 'CONFIGURED' | 'ACTIVE' | 'SUSPENDED';
    pluginVersion: string | null;
    upgradeAvailable: boolean;
    config: Record<string, string>;
    hasWebhookSecret: boolean;
    webhookSecretFingerprint: string | null;
    lastSyncAt: string | null;
    lastHealthCheckAt: string | null;
    lastHealthStatus: 'UNKNOWN' | 'HEALTHY' | 'DEGRADED' | 'UNREACHABLE';
    lastErrorMessage: string | null;
  };
}

interface SyncSummaryItem {
  canonicalId?: string;
  sourceReference: string;
  vendorName: string;
  vendorCountry?: string;
  grossAmount: number;
  currency: string;
  transactionType: string;
  preCheckStatus: string;
  preCheckError?: string | null;
}

interface ValidationErrorItem {
  index: number;
  sourceTransactionId?: string;
  reason: string;
}

interface SyncLogItem {
  id: string;
  pluginId: string;
  jurisdiction: string;
  systemType: string;
  mode: string;
  status: string;
  recordsReceived: number;
  recordsValidated: number;
  recordsRejected: number;
  validationErrors: ValidationErrorItem[];
  taxPreChecksCompleted: number;
  taxPreChecksFailed: number;
  auditTrailHash: string;
  executionDurationMs: number;
  correlationId: string | null;
  idempotencyKey: string | null;
  errorMessage: string | null;
  summary: SyncSummaryItem[];
  createdAt: string;
}

interface CatalogueSummary {
  totalCatalogue: number;
  installed: number;
  active: number;
  suspended: number;
  healthy: number;
  totalSyncRuns: number;
}

interface PluginManagerViewProps {
  currentLang: Language;
}

export const PluginManagerView: React.FC<PluginManagerViewProps> = ({ currentLang }) => {
  const isArabic = currentLang === 'ar';
  const { apiFetch, isAuthenticated, workspace } = useWorkspace();
  const canManage =
    isAuthenticated &&
    (workspace.permissions.includes('integration.manage' as any) ||
      workspace.role === 'SUPER_ADMIN' ||
      workspace.role === 'TAX_DIRECTOR' ||
      workspace.role === 'COMPANY_ADMIN');

  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [summary, setSummary] = useState<CatalogueSummary>({
    totalCatalogue: 0,
    installed: 0,
    active: 0,
    suspended: 0,
    healthy: 0,
    totalSyncRuns: 0,
  });
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [syncTotal, setSyncTotal] = useState(0);
  const [syncLimit, setSyncLimit] = useState(20);
  const [syncStatusFilter, setSyncStatusFilter] = useState<string>('ALL');

  const [loading, setLoading] = useState(false);
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [jurisdictionFilter, setJurisdictionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NOT_INSTALLED' | 'CONFIGURED' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [editingPlugin, setEditingPlugin] = useState<PluginItem | null>(null);
  const [configDraft, setConfigDraft] = useState<Record<string, string>>({});
  const [configError, setConfigError] = useState<string | null>(null);
  const [rotatedSecret, setRotatedSecret] = useState<string | null>(null);

  const [syncPlugin, setSyncPlugin] = useState<PluginItem | null>(null);
  const [syncJurisdiction, setSyncJurisdiction] = useState<string>('AE');
  const [syncIdempotencyKey, setSyncIdempotencyKey] = useState<string>('');
  const [syncCustomJson, setSyncCustomJson] = useState<string>('');
  const [syncModalError, setSyncModalError] = useState<string | null>(null);

  const [uninstallTarget, setUninstallTarget] = useState<PluginItem | null>(null);
  const [inspectLog, setInspectLog] = useState<SyncLogItem | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const logParams = new URLSearchParams({ limit: String(syncLimit), offset: '0' });
      if (syncStatusFilter !== 'ALL') logParams.set('status', syncStatusFilter);

      const [plugRes, logRes] = await Promise.all([
        apiFetch('/api/v1/e2e/integrations/plugins'),
        apiFetch(`/api/v1/e2e/integrations/sync-logs?${logParams.toString()}`),
      ]);
      const plugBody = await plugRes.json().catch(() => null);
      const logBody = await logRes.json().catch(() => null);
      if (!plugRes.ok) {
        throw new Error(plugBody?.error?.message || 'Unable to load plugin catalogue.');
      }
      setPlugins(plugBody?.data?.plugins || []);
      if (plugBody?.data?.summary) {
        setSummary(plugBody.data.summary);
      }
      if (logRes.ok) {
        setSyncLogs(logBody?.data?.logs || []);
        setSyncTotal(logBody?.data?.pagination?.total ?? (logBody?.data?.logs?.length || 0));
      }
    } catch (err: any) {
      setError(err?.message || (isArabic ? 'تعذر تحميل مدير الموصلات.' : 'Failed to load Plugin Manager.'));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, apiFetch, isArabic, syncLimit, syncStatusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleInstall = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: {} }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Install failed.');
      setNotice(
        isArabic
          ? `تم تثبيت ${plugin.nameAr}. يرجى إكمال الإعداد قبل التفعيل.`
          : `Installed ${plugin.nameEn}. Complete configuration before activating.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Install failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleTestConnection = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/test-connection`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Connectivity check failed.');
      setNotice(
        isArabic
          ? `فحص الاتصال ناجح لـ ${plugin.nameAr} (${body?.data?.verificationMode}).`
          : `Health check passed for ${plugin.nameEn} (${body?.data?.verificationMode}).`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Connectivity check failed.');
      await loadData();
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleStatusChange = async (plugin: PluginItem, target: 'ACTIVE' | 'SUSPENDED') => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: target }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Status update failed.');
      setNotice(
        isArabic
          ? `تم تحديث حالة ${plugin.nameAr} إلى ${target}.`
          : `${plugin.nameEn} status updated to ${target}.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Status update failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const openSyncModal = (plugin: PluginItem) => {
    setSyncPlugin(plugin);
    setSyncJurisdiction(plugin.supportedJurisdictions[0] || 'AE');
    setSyncIdempotencyKey('');
    setSyncCustomJson('');
    setSyncModalError(null);
  };

  const handleExecuteSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!syncPlugin) return;
    setSyncModalError(null);
    let parsedPayloads: unknown[] | undefined;
    if (syncCustomJson.trim()) {
      try {
        const parsed = JSON.parse(syncCustomJson.trim());
        parsedPayloads = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        setSyncModalError(isArabic ? 'تنسيق JSON غير صالح.' : 'Invalid JSON payload format.');
        return;
      }
    }

    setBusyPluginId(syncPlugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${syncPlugin.id}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jurisdiction: syncJurisdiction,
          ...(syncIdempotencyKey.trim() ? { idempotencyKey: syncIdempotencyKey.trim() } : {}),
          ...(parsedPayloads ? { payloads: parsedPayloads } : {}),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Sandbox sync failed.');
      const d = body?.data;
      setNotice(
        d?.deduplicated
          ? isArabic
            ? `تم اكتشاف مفتاح تكرار: تم إرجاع سجل المزامنة السابق (${d.syncId}).`
            : `Duplicate idempotency key detected — returned existing sync run ${d.syncId}.`
          : isArabic
          ? `اكتملت المزامنة (${d?.recordsValidated} مقبول / ${d?.recordsRejected || 0} مرفوض · SHA-256 موثق).`
          : `Sync ${d?.status}: ${d?.recordsValidated} validated, ${d?.recordsRejected || 0} rejected, ${d?.taxPreChecksTriggered} pre-checks executed.`
      );
      setSyncPlugin(null);
      await loadData();
    } catch (err: any) {
      setSyncModalError(err?.message || 'Sync execution failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const confirmUninstall = async () => {
    if (!uninstallTarget) return;
    setBusyPluginId(uninstallTarget.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${uninstallTarget.id}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Uninstall failed.');
      setNotice(
        isArabic
          ? `تم إلغاء تثبيت ${uninstallTarget.nameAr} مع الاحتفاظ بسجلات التدقيق التاريخية.`
          : `Uninstalled ${uninstallTarget.nameEn}. Historical sync audit logs remain preserved.`
      );
      setUninstallTarget(null);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Uninstall failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const openConfigModal = (plugin: PluginItem) => {
    setEditingPlugin(plugin);
    setConfigDraft({ ...plugin.installation.config });
    setConfigError(null);
    setRotatedSecret(null);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlugin) return;
    setBusyPluginId(editingPlugin.id);
    setConfigError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${editingPlugin.id}/config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: configDraft }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Configuration update failed.');
      setNotice(
        isArabic
          ? `تم حفظ إعدادات ${editingPlugin.nameAr}.`
          : `Saved configuration for ${editingPlugin.nameEn}.`
      );
      setEditingPlugin(null);
      await loadData();
    } catch (err: any) {
      setConfigError(err?.message || 'Configuration update failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleRotateSecret = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setConfigError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/rotate-secret`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Secret rotation failed.');
      setRotatedSecret(body?.data?.signingSecret || null);
      setNotice(
        isArabic
          ? 'تم تدوير مفتاح توقيع Webhook. انسخه الآن؛ لن يتم عرضه مجدداً.'
          : 'Webhook signing secret rotated. Copy it now — it will not be shown again.'
      );
      await loadData();
    } catch (err: any) {
      setConfigError(err?.message || 'Secret rotation failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleRevokeCredentials = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setConfigError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/revoke-credentials`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Credential revocation failed.');
      setRotatedSecret(null);
      setNotice(
        isArabic
          ? `تم إلغاء بيانات اعتماد ${plugin.nameAr} وتعليق الموصل.`
          : `Revoked credentials and suspended ${plugin.nameEn}.`
      );
      setEditingPlugin(null);
      await loadData();
    } catch (err: any) {
      setConfigError(err?.message || 'Credential revocation failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const filteredPlugins = plugins.filter((p) => {
    if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
    if (jurisdictionFilter !== 'ALL' && !p.supportedJurisdictions.includes(jurisdictionFilter)) return false;
    if (statusFilter !== 'ALL' && p.installation.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const hay = `${p.nameEn} ${p.nameAr} ${p.vendor} ${p.code} ${p.descriptionEn}`.toLowerCase();
      if (!hay.includes(searchQuery.trim().toLowerCase())) return false;
    }
    return true;
  });

  const renderHealthBadge = (status: PluginItem['installation']['lastHealthStatus']) => {
    if (status === 'HEALTHY') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)]">
          <Activity className="w-3 h-3" /> HEALTHY
        </span>
      );
    }
    if (status === 'DEGRADED' || status === 'UNREACHABLE') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border border-[var(--status-critical-border)]">
          <AlertTriangle className="w-3 h-3" /> {status}
        </span>
      );
    }
    return null;
  };

  return (
    <div dir={isArabic ? 'rtl' : 'ltr'} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[var(--sidebar-bg)] text-white rounded-2xl p-6 border border-[var(--sidebar-border)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--brand-gold-light)] text-xs font-semibold uppercase tracking-wider">
            <Network className="w-4 h-4" />
            <span>{isArabic ? 'إدارة الموصلات والتكاملات' : 'Enterprise Integration & Plugin Manager'}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {isArabic ? 'مركز موصلات أنظمة ERP والهيئات الضريبية' : 'ERP & Tax Authority Connector Hub'}
          </h1>
          <p className="text-sm text-[var(--sidebar-text-muted)] max-w-2xl">
            {isArabic
              ? 'إدارة دورة حياة الموصلات لكل مستأجر مع تشفير أسرار Webhook (AES-256-GCM)، التحقق بتوقيع HMAC-SHA256، تنفيذ معزول (Sandbox)، وبصمات تدقيق SHA-256.'
              : 'Tenant-isolated connector lifecycle with AES-256-GCM encrypted webhook secrets, HMAC-SHA256 verification, AR-3 sandboxed execution, idempotency protection, and immutable SHA-256 audit digests.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={!isAuthenticated || loading}
          className="h-10 px-4 rounded-lg bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isArabic ? 'تحديث الحالة' : 'Refresh'}</span>
        </button>
      </div>

      {!isAuthenticated && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning-fg)] text-sm">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            {isArabic
              ? 'سجّل الدخول بحساب معتمد أو عبر الدخول التجريبي لإدارة الموصلات وتشغيل مزامنة الاختبار.'
              : 'Sign in with an authenticated session (or use the Demo Login Card) to install connectors, edit configuration, rotate secrets, and execute sync runs.'}
          </span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start justify-between gap-2.5 p-3.5 rounded-xl bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-sm text-[var(--status-critical-fg)]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="opacity-70 hover:opacity-100 cursor-pointer" aria-label="Dismiss error">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start justify-between gap-2.5 p-3.5 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-sm text-[var(--status-success-fg)]">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100 cursor-pointer" aria-label="Dismiss notice">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'الموصلات المعتمدة' : 'Approved Catalogue'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--color-text-primary)] mt-1">{summary.totalCatalogue}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'مثبتة للمستأجر' : 'Installed'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--color-text-primary)] mt-1">{summary.installed}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'نشطة' : 'Active'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--status-success-fg)] mt-1">{summary.active}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'سليمة (Health OK)' : 'Healthy Checks'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--status-info-fg)] mt-1">{summary.healthy}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'إجمالي المزامنات' : 'Total Sync Runs'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--brand-gold-dark)] mt-1">{summary.totalSyncRuns}</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            ['ALL', isArabic ? 'الكل' : 'All'],
            ['ERP', 'ERP'],
            ['E_INVOICING', isArabic ? 'الفوترة الإلكترونية' : 'e-Invoicing'],
            ['BANKING', isArabic ? 'البنوك' : 'Banking'],
            ['PAYMENTS', isArabic ? 'المدفوعات' : 'Payments'],
            ['IDENTITY', isArabic ? 'الهوية (SSO)' : 'Identity'],
            ['OCR', 'OCR'],
            ['COMMUNICATIONS', isArabic ? 'الاتصالات' : 'Comms'],
            ['STORAGE', isArabic ? 'التخزين' : 'Storage'],
            ['WEBHOOK', 'Webhooks'],
          ] as const).map(([cat, label]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--brand-gold)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isArabic ? 'بحث في الموصلات...' : 'Search connectors...'}
              className="h-9 ps-8 pe-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)] w-48"
            />
          </div>
          <select
            value={jurisdictionFilter}
            onChange={(e) => setJurisdictionFilter(e.target.value)}
            aria-label={isArabic ? 'تصفية حسب الدولة' : 'Filter by GCC jurisdiction'}
            className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)]"
          >
            <option value="ALL">{isArabic ? 'جميع دول الخليج (6)' : 'All GCC (6)'}</option>
            <option value="AE">UAE (AE)</option>
            <option value="SA">Saudi Arabia (SA)</option>
            <option value="QA">Qatar (QA)</option>
            <option value="KW">Kuwait (KW)</option>
            <option value="BH">Bahrain (BH)</option>
            <option value="OM">Oman (OM)</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label={isArabic ? 'تصفية حسب الحالة' : 'Filter by status'}
            className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-primary)]"
          >
            <option value="ALL">{isArabic ? 'جميع الحالات' : 'All Statuses'}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="CONFIGURED">CONFIGURED</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="NOT_INSTALLED">NOT_INSTALLED</option>
          </select>
        </div>
      </div>

      {/* Catalogue Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredPlugins.map((plugin) => {
          const status = plugin.installation.status;
          const busy = busyPluginId === plugin.id;
          return (
            <div
              key={plugin.id}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-base font-bold text-[var(--color-text-primary)]">
                        {isArabic ? plugin.nameAr : plugin.nameEn}
                      </h3>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--brand-gold-soft)] text-[var(--brand-gold-dark)] font-semibold">
                        v{plugin.version}
                      </span>
                      {plugin.minimumPlanTier && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-semibold">
                          {plugin.minimumPlanTier}
                        </span>
                      )}
                      {plugin.entitled === false && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border border-[var(--status-warning-border)] font-semibold">
                          <Lock className="w-2.5 h-2.5" /> Upgrade Required
                        </span>
                      )}
                      {plugin.installation.upgradeAvailable && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--status-info-bg)] text-[var(--status-info-fg)] font-semibold">
                          Update from v{plugin.installation.pluginVersion}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                      {plugin.vendor} · {plugin.category.replace('_', ' ')}
                    </p>
                    {plugin.countryCertification && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {plugin.supportedJurisdictions.map((jur) => {
                          const c = plugin.countryCertification?.[jur] || 'REVIEW_PENDING';
                          const cls =
                            c === 'LIVE_CERTIFIED' || c === 'SME_APPROVED'
                              ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border-[var(--status-success-border)]'
                              : c === 'INTERNAL_VALIDATED'
                              ? 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border-[var(--status-info-border)]'
                              : 'bg-[var(--surface-muted)] text-[var(--color-text-muted)] border-[var(--color-border)]';
                          return (
                            <span
                              key={jur}
                              title={`${jur}: ${c}`}
                              className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${cls}`}
                            >
                              {jur}: {c === 'INTERNAL_VALIDATED' ? 'INT' : c === 'REVIEW_PENDING' ? 'PEND' : c === 'SME_APPROVED' ? 'SME' : c}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                        status === 'ACTIVE'
                          ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border-[var(--status-success-border)]'
                          : status === 'CONFIGURED'
                          ? 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border-[var(--status-info-border)]'
                          : status === 'SUSPENDED'
                          ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-border)]'
                          : 'bg-[var(--surface-muted)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                      }`}
                    >
                      {status}
                    </span>
                    {status !== 'NOT_INSTALLED' && renderHealthBadge(plugin.installation.lastHealthStatus)}
                  </div>
                </div>

                <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                  {isArabic ? plugin.descriptionAr : plugin.descriptionEn}
                </p>

                <div className="rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] p-2.5 text-[11px] text-[var(--color-text-secondary)] flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--brand-gold)] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {plugin.readinessTier === 'LIVE_CERTIFIED'
                        ? isArabic ? 'معتمد للإنتاج: ' : 'Live Certified: '
                        : plugin.readinessTier === 'WEBHOOK_FRAMEWORK_READY'
                        ? isArabic ? 'جاهزية إطار Webhook: ' : 'Framework Ready: '
                        : isArabic ? 'وضع المحاكاة فقط: ' : 'Sandbox Simulation Only: '}
                    </span>
                    {isArabic ? plugin.readinessNoteAr : plugin.readinessNoteEn}
                  </div>
                </div>

                {plugin.installation.lastErrorMessage && (
                  <div className="rounded-lg bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] px-3 py-2 text-[11px] text-[var(--status-critical-fg)]">
                    {plugin.installation.lastErrorMessage}
                  </div>
                )}

                {plugin.installation.lastSyncAt && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)] font-mono">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Last sync: {plugin.installation.lastSyncAt.slice(0, 19).replace('T', ' ')}
                    </span>
                    {plugin.installation.hasWebhookSecret && (
                      <span className="inline-flex items-center gap-1">
                        <KeyRound className="w-3 h-3" />
                        Secret: {plugin.installation.webhookSecretFingerprint || 'configured'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--color-border)]">
                {status === 'NOT_INSTALLED' ? (
                  <button
                    type="button"
                    disabled={!canManage || busy || plugin.entitled === false}
                    onClick={() => void handleInstall(plugin)}
                    className="h-9 px-3.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-[var(--primary-foreground)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{plugin.entitled === false ? (isArabic ? 'ترقية الخطة مطلوبة' : 'Plan Upgrade Required') : (isArabic ? 'تثبيت' : 'Install')}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => openConfigModal(plugin)}
                      className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] hover:bg-[var(--surface-muted)] disabled:opacity-50 text-[var(--color-text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'إعداد' : 'Configure'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => void handleTestConnection(plugin)}
                      className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] hover:bg-[var(--surface-muted)] disabled:opacity-50 text-[var(--color-text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'فحص' : 'Test'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => void handleStatusChange(plugin, status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')}
                      className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] hover:bg-[var(--surface-muted)] disabled:opacity-50 text-[var(--color-text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>
                        {status === 'ACTIVE'
                          ? isArabic ? 'إيقاف' : 'Suspend'
                          : isArabic ? 'تفعيل' : 'Activate'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy || status !== 'ACTIVE'}
                      onClick={() => openSyncModal(plugin)}
                      className="h-9 px-3.5 rounded-lg bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'تشغيل مزامنة' : 'Run Sync'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => setUninstallTarget(plugin)}
                      className="h-9 px-2.5 rounded-lg border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] hover:bg-[var(--status-critical-bg)] disabled:opacity-50 text-xs font-semibold ms-auto flex items-center gap-1 cursor-pointer"
                      aria-label={`Uninstall ${plugin.nameEn}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Persisted Sync Audit History */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--color-text-primary)]">
              {isArabic ? 'سجل المزامنة وبصمات التدقيق (SHA-256)' : 'Persisted Sync History & SHA-256 Audit Digests'}
            </h2>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              {isArabic ? 'سجل تدقيق غير قابل للتغيير محفوظ حتى بعد إلغاء تثبيت الموصل.' : 'Immutable audit log preserved even after connector uninstallation.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={syncStatusFilter}
              onChange={(e) => setSyncStatusFilter(e.target.value)}
              aria-label="Filter sync logs by status"
              className="h-8 px-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-xs text-[var(--color-text-primary)]"
            >
              <option value="ALL">{isArabic ? 'الكل' : 'All Statuses'}</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="COMPLETED_WITH_ERRORS">COMPLETED_WITH_ERRORS</option>
              <option value="FAILED">FAILED</option>
            </select>
            <span className="text-xs text-[var(--color-text-muted)] font-mono">
              {syncLogs.length}/{syncTotal}
            </span>
          </div>
        </div>
        {syncLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
            {isArabic
              ? 'لا توجد عمليات مزامنة مسجلة بعد. ثبّت موصلاً وفعّله ثم شغّل مزامنة.'
              : 'No persisted sync runs yet. Install, configure, and activate a connector, then click Run Sync.'}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-[var(--color-background)] text-[var(--color-text-secondary)] font-semibold border-b border-[var(--color-border)]">
                  <tr>
                    <th className="px-4 py-3 text-start">{isArabic ? 'الموصل' : 'Connector'}</th>
                    <th className="px-4 py-3 text-start">{isArabic ? 'النمط' : 'Mode'}</th>
                    <th className="px-4 py-3 text-start">{isArabic ? 'الدولة' : 'Jur.'}</th>
                    <th className="px-4 py-3 text-start">{isArabic ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-3 text-end">{isArabic ? 'السجلات' : 'Records'}</th>
                    <th className="px-4 py-3 text-end">{isArabic ? 'فحوصات' : 'Pre-Checks'}</th>
                    <th className="px-4 py-3 text-start">SHA-256</th>
                    <th className="px-4 py-3 text-start">{isArabic ? 'الوقت' : 'Executed At'}</th>
                    <th className="px-4 py-3 text-end">{isArabic ? 'تفاصيل' : 'Detail'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {syncLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">{log.systemType}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">{log.mode}</td>
                      <td className="px-4 py-3 font-mono">{log.jurisdiction}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                            log.status === 'COMPLETED'
                              ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                              : log.status === 'FAILED'
                              ? 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)]'
                              : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end font-mono">
                        {log.recordsValidated}/{log.recordsReceived}
                        {log.recordsRejected > 0 && (
                          <span className="text-[var(--status-critical-fg)]"> ({log.recordsRejected} rej)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end font-mono">
                        {log.taxPreChecksCompleted}
                        {log.taxPreChecksFailed > 0 && (
                          <span className="text-[var(--status-critical-fg)]"> ({log.taxPreChecksFailed} err)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-secondary)]" title={log.auditTrailHash}>
                        {log.auditTrailHash.slice(0, 14)}…
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-muted)]">
                        {log.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          type="button"
                          onClick={() => setInspectLog(log)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-gold-dark)] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isArabic ? 'عرض' : 'Inspect'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {syncLogs.length < syncTotal && (
              <div className="p-3 border-t border-[var(--color-border)] text-center">
                <button
                  type="button"
                  onClick={() => setSyncLimit((prev) => prev + 25)}
                  className="h-8 px-4 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  {isArabic ? 'تحميل المزيد' : 'Load More'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Config Modal */}
      {editingPlugin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                  {isArabic ? `إعداد ${editingPlugin.nameAr}` : `Configure ${editingPlugin.nameEn}`}
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {isArabic
                    ? 'يتم التحقق من الروابط لمنع الشبكات الداخلية وتشفير الأسرار بـ AES-256-GCM.'
                    : 'External URLs are SSRF-validated. Secrets are AES-256-GCM encrypted at rest and never echoed back.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlugin(null)}
                className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {configError && (
              <div role="alert" className="p-3 rounded-lg bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-xs text-[var(--status-critical-fg)]">
                {configError}
              </div>
            )}

            {editingPlugin.webhookEndpointPath && (
              <div className="p-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
                  <Webhook className="w-3.5 h-3.5 text-[var(--brand-gold)]" />
                  <span>{isArabic ? 'رابط استقبال Webhook الموقع (HMAC-SHA256)' : 'Inbound Signed Webhook Endpoint'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="text-[11px] font-mono bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 flex-1 truncate">
                    POST {editingPlugin.webhookEndpointPath}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText('wh-url', `${window.location.origin}${editingPlugin.webhookEndpointPath}`)}
                    className="h-8 px-2.5 rounded border border-[var(--color-border-strong)] text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedKey === 'wh-url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[10px] text-[var(--color-text-muted)]">
                  Headers: <code>x-webhook-timestamp</code>, <code>x-webhook-signature</code> (sha256=HMAC(ts.body)), optional <code>x-webhook-delivery-id</code>.
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-[var(--color-text-secondary)]">
                    Current secret: {editingPlugin.installation.hasWebhookSecret ? editingPlugin.installation.webhookSecretFingerprint || 'Configured' : 'Not set'}
                  </span>
                  <button
                    type="button"
                    disabled={busyPluginId === editingPlugin.id}
                    onClick={() => void handleRotateSecret(editingPlugin)}
                    className="h-7 px-2.5 rounded-lg border border-[var(--brand-gold)] text-[var(--brand-gold-dark)] hover:bg-[var(--brand-gold-soft)] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{isArabic ? 'توليد / تدوير مفتاح' : 'Rotate Secret'}</span>
                  </button>
                </div>
                {editingPlugin.installation.hasWebhookSecret && (
                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={busyPluginId === editingPlugin.id}
                      onClick={() => void handleRevokeCredentials(editingPlugin)}
                      className="text-[11px] font-semibold text-[var(--status-critical-fg)] hover:underline cursor-pointer"
                    >
                      {isArabic ? 'إلغاء بيانات الاعتماد وتعليق الموصل فوراً' : 'Revoke credentials & suspend immediately'}
                    </button>
                  </div>
                )}
                {rotatedSecret && (
                  <div className="p-2.5 rounded-lg bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] space-y-1">
                    <div className="text-[10px] font-semibold text-[var(--status-warning-fg)]">
                      {isArabic ? 'انسخ المفتاح الآن (يظهر مرة واحدة فقط):' : 'Copy this signing secret now (shown once):'}
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="text-[11px] font-mono break-all flex-1 text-[var(--color-text-primary)]">{rotatedSecret}</code>
                      <button
                        type="button"
                        onClick={() => void copyText('wh-sec', rotatedSecret)}
                        className="h-7 px-2 rounded border border-[var(--status-warning-border)] text-xs cursor-pointer shrink-0"
                      >
                        {copiedKey === 'wh-sec' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSaveConfig} className="space-y-3">
              {editingPlugin.configSchema.map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    {isArabic ? field.labelAr : field.labelEn}
                    {field.required && <span className="text-[var(--status-critical-fg)]"> *</span>}
                  </label>
                  {field.type === 'select' && field.options ? (
                    <select
                      value={configDraft[field.key] || field.options[0]?.value || ''}
                      onChange={(e) => setConfigDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)]"
                    >
                      {field.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type === 'secret' ? 'password' : field.type === 'url' ? 'url' : 'text'}
                      required={field.required && !(field.type === 'secret' && editingPlugin.installation.hasWebhookSecret)}
                      placeholder={
                        field.type === 'secret' && editingPlugin.installation.hasWebhookSecret
                          ? `${editingPlugin.installation.webhookSecretFingerprint || '••••••••'} (leave blank to keep)`
                          : field.placeholder
                      }
                      value={configDraft[field.key] || ''}
                      onChange={(e) => setConfigDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)]"
                    />
                  )}
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setEditingPlugin(null)}
                  className="h-9 px-4 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold text-[var(--color-text-secondary)] cursor-pointer"
                >
                  {isArabic ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busyPluginId === editingPlugin.id}
                  className="h-9 px-4 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-[var(--primary-foreground)] text-xs font-semibold cursor-pointer"
                >
                  {isArabic ? 'حفظ الإعدادات' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sync Run Modal */}
      {syncPlugin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                  {isArabic ? `تشغيل مزامنة: ${syncPlugin.nameAr}` : `Run Sync: ${syncPlugin.nameEn}`}
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {isArabic
                    ? 'يتم التنفيذ داخل بيئة معزولة (AR-3 Sandbox) مع فحص ضريبي حتمي وبصمة SHA-256.'
                    : 'Executes inside the AR-3 sandbox with deterministic WHT pre-checks and SHA-256 audit hashing.'}
                </p>
              </div>
              <button type="button" onClick={() => setSyncPlugin(null)} className="p-1 text-[var(--color-text-muted)] cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {syncModalError && (
              <div role="alert" className="p-3 rounded-lg bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-xs text-[var(--status-critical-fg)]">
                {syncModalError}
              </div>
            )}

            <form onSubmit={handleExecuteSync} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'الدولة المستهدفة' : 'Target Jurisdiction'}
                </label>
                <select
                  value={syncJurisdiction}
                  onChange={(e) => setSyncJurisdiction(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)]"
                >
                  {syncPlugin.supportedJurisdictions.map((jur) => (
                    <option key={jur} value={jur}>{jur}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'مفتاح منع التكرار (اختياري)' : 'Idempotency Key (optional)'}
                </label>
                <input
                  type="text"
                  value={syncIdempotencyKey}
                  onChange={(e) => setSyncIdempotencyKey(e.target.value)}
                  placeholder="e.g. erp-batch-2026-12-27-01"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-sm text-[var(--color-text-primary)] font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  {isArabic ? 'بيانات JSON مخصصة (اتركه فارغاً لبيانات المحاكاة)' : 'Custom ERP Payload JSON (leave blank for sandbox batch)'}
                </label>
                <textarea
                  rows={4}
                  value={syncCustomJson}
                  onChange={(e) => setSyncCustomJson(e.target.value)}
                  placeholder='[{"sourceTransactionId":"INV-001","vendorName":"Acme","vendorCountryCode":"GB","grossAmount":10000,"documentCurrency":"AED","lineItemDescription":"Technical consulting","isIntercompanyPosting":false}]'
                  className="w-full p-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-xs font-mono text-[var(--color-text-primary)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button type="button" onClick={() => setSyncPlugin(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold cursor-pointer">
                  {isArabic ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busyPluginId === syncPlugin.id}
                  className="h-9 px-4 rounded-lg bg-[var(--brand-gold)] hover:bg-[var(--brand-gold-hover)] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {isArabic ? 'تشغيل الآن' : 'Execute Sync'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Uninstall Confirmation Modal */}
      {uninstallTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
              {isArabic ? 'تأكيد إلغاء التثبيت' : 'Confirm Uninstall'}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {isArabic
                ? `هل أنت متأكد من إلغاء تثبيت ${uninstallTarget.nameAr}؟ سيتم حذف الإعدادات والأسرار المشفرة، مع الاحتفاظ بسجلات المزامنة التاريخية للتدقيق.`
                : `Uninstall ${uninstallTarget.nameEn}? Configuration and encrypted secrets will be removed. Historical sync logs remain immutable for audit compliance.`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setUninstallTarget(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border-strong)] text-xs font-semibold cursor-pointer">
                {isArabic ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyPluginId === uninstallTarget.id}
                onClick={() => void confirmUninstall()}
                className="h-9 px-4 rounded-lg bg-[var(--status-critical-fg)] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {isArabic ? 'إلغاء التثبيت' : 'Uninstall'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sync Log Detail Modal */}
      {inspectLog && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-xl w-full max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                  {isArabic ? 'تفاصيل سجل المزامنة' : 'Sync Run Audit Detail'}
                </h3>
                <p className="text-xs font-mono text-[var(--color-text-muted)] mt-0.5">{inspectLog.id}</p>
              </div>
              <button type="button" onClick={() => setInspectLog(null)} className="p-1 text-[var(--color-text-muted)] cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                <div className="text-[var(--color-text-muted)]">Mode</div>
                <div className="font-mono font-semibold mt-0.5">{inspectLog.mode}</div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                <div className="text-[var(--color-text-muted)]">Records</div>
                <div className="font-mono font-semibold mt-0.5">
                  {inspectLog.recordsValidated}/{inspectLog.recordsReceived} ({inspectLog.recordsRejected} rej)
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                <div className="text-[var(--color-text-muted)]">Duration</div>
                <div className="font-mono font-semibold mt-0.5">{inspectLog.executionDurationMs}ms</div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                <div className="text-[var(--color-text-muted)]">Jurisdiction</div>
                <div className="font-mono font-semibold mt-0.5">{inspectLog.jurisdiction}</div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--color-text-primary)]">SHA-256 Audit Digest</div>
              <div className="flex items-center gap-2">
                <code className="text-[11px] font-mono bg-[var(--color-background)] border border-[var(--color-border)] rounded px-2.5 py-2 flex-1 break-all">
                  {inspectLog.auditTrailHash}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('audit-hash', inspectLog.auditTrailHash)}
                  className="h-9 px-3 rounded border border-[var(--color-border-strong)] text-xs cursor-pointer shrink-0"
                >
                  {copiedKey === 'audit-hash' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {inspectLog.correlationId && (
              <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
                Correlation ID: {inspectLog.correlationId}
                {inspectLog.idempotencyKey ? ` · Idempotency Key: ${inspectLog.idempotencyKey}` : ''}
              </div>
            )}

            {inspectLog.validationErrors && inspectLog.validationErrors.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--status-critical-fg)]">Validation Errors</div>
                <div className="space-y-1">
                  {inspectLog.validationErrors.map((ve, idx) => (
                    <div key={idx} className="text-xs p-2 rounded bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] font-mono">
                      [{ve.index}] {ve.sourceTransactionId || 'N/A'}: {ve.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inspectLog.summary && inspectLog.summary.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">Mapped Records ({inspectLog.summary.length})</div>
                <div className="overflow-x-auto border border-[var(--color-border)] rounded-lg">
                  <table className="w-full text-[11px]">
                    <thead className="bg-[var(--color-background)] border-b border-[var(--color-border)]">
                      <tr>
                        <th className="px-3 py-2 text-start">Source Ref</th>
                        <th className="px-3 py-2 text-start">Vendor</th>
                        <th className="px-3 py-2 text-end">Amount</th>
                        <th className="px-3 py-2 text-start">Type</th>
                        <th className="px-3 py-2 text-start">Pre-Check</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {inspectLog.summary.map((s, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-mono">{s.sourceReference}</td>
                          <td className="px-3 py-2">{s.vendorName}</td>
                          <td className="px-3 py-2 text-end font-mono">{s.grossAmount.toLocaleString()} {s.currency}</td>
                          <td className="px-3 py-2 font-mono">{s.transactionType}</td>
                          <td className="px-3 py-2 font-semibold">{s.preCheckStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
