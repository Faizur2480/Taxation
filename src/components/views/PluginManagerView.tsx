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
  category: 'ERP' | 'TAX_AUTHORITY' | 'WEBHOOK';
  descriptionEn: string;
  descriptionAr: string;
  supportedJurisdictions: string[];
  capabilities: string[];
  readinessTier: 'SANDBOX_SIMULATION' | 'WEBHOOK_FRAMEWORK_READY' | 'LIVE_CERTIFIED';
  readinessNoteEn: string;
  readinessNoteAr: string;
  configSchema: ConfigField[];
  installation: {
    status: 'NOT_INSTALLED' | 'CONFIGURED' | 'ACTIVE' | 'SUSPENDED';
    config: Record<string, string>;
    hasWebhookSecret: boolean;
    lastSyncAt: string | null;
  };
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
  taxPreChecksCompleted: number;
  taxPreChecksFailed: number;
  auditTrailHash: string;
  executionDurationMs: number;
  createdAt: string;
}

interface PluginManagerViewProps {
  currentLang: Language;
}

export const PluginManagerView: React.FC<PluginManagerViewProps> = ({ currentLang }) => {
  const isArabic = currentLang === 'ar';
  const { authToken, isAuthenticated, workspace } = useWorkspace();
  const canManage = isAuthenticated && (workspace.permissions.includes('integration.manage' as any) || workspace.role === 'SUPER_ADMIN' || workspace.role === 'TAX_DIRECTOR' || workspace.role === 'COMPANY_ADMIN');

  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'ERP' | 'TAX_AUTHORITY' | 'WEBHOOK'>('ALL');
  const [editingPlugin, setEditingPlugin] = useState<PluginItem | null>(null);
  const [configDraft, setConfigDraft] = useState<Record<string, string>>({});

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadData = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const [plugRes, logRes] = await Promise.all([
        fetch('/api/v1/e2e/integrations/plugins', { headers: authHeaders() }),
        fetch('/api/v1/e2e/integrations/sync-logs?limit=20', { headers: authHeaders() }),
      ]);
      const plugBody = await plugRes.json().catch(() => null);
      const logBody = await logRes.json().catch(() => null);
      if (!plugRes.ok) {
        throw new Error(plugBody?.error?.message || 'Unable to load plugin catalogue.');
      }
      setPlugins(plugBody?.data?.plugins || []);
      if (logRes.ok) {
        setSyncLogs(logBody?.data?.logs || []);
      }
    } catch (err: any) {
      setError(err?.message || (isArabic ? 'تعذر تحميل مدير الموصلات.' : 'Failed to load Plugin Manager.'));
    } finally {
      setLoading(false);
    }
  }, [authToken, authHeaders, isArabic]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleInstall = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/install`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ config: {} }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Install failed.');
      setNotice(isArabic ? `تم تثبيت ${plugin.nameAr} بنجاح.` : `Installed ${plugin.nameEn}.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Install failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleStatusChange = async (plugin: PluginItem, target: 'ACTIVE' | 'SUSPENDED') => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/status`, {
        method: 'POST',
        headers: authHeaders(),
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

  const handleRunSync = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const jurisdiction = plugin.supportedJurisdictions[0] || 'AE';
      const res = await fetch(`/api/v1/e2e/integrations/plugins/${plugin.id}/sync`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ jurisdiction }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Sandbox sync failed.');
      setNotice(
        isArabic
          ? `اكتملت مزامنة الاختبار (${body?.data?.recordsValidated} سجلات · SHA-256 موثق).`
          : `Sandbox sync complete: ${body?.data?.recordsValidated} records mapped, ${body?.data?.taxPreChecksTriggered} pre-checks executed (SHA-256 verified).`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Sandbox sync failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleUninstall = async (plugin: PluginItem) => {
    setBusyPluginId(plugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/e2e/integrations/plugins/${plugin.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || 'Uninstall failed.');
      setNotice(isArabic ? `تم إلغاء تثبيت ${plugin.nameAr}.` : `Uninstalled ${plugin.nameEn}.`);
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
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlugin) return;
    setBusyPluginId(editingPlugin.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/e2e/integrations/plugins/${editingPlugin.id}/config`, {
        method: 'PATCH',
        headers: authHeaders(),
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
      setError(err?.message || 'Configuration update failed.');
    } finally {
      setBusyPluginId(null);
    }
  };

  const filteredPlugins =
    categoryFilter === 'ALL'
      ? plugins
      : plugins.filter((p) => p.category === categoryFilter);

  const installedCount = plugins.filter((p) => p.installation.status !== 'NOT_INSTALLED').length;
  const activeCount = plugins.filter((p) => p.installation.status === 'ACTIVE').length;

  return (
    <div dir={isArabic ? 'rtl' : 'ltr'} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[var(--sidebar-bg)] text-white rounded-2xl p-6 border border-[var(--sidebar-border)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--sidebar-accent)] text-xs font-semibold uppercase tracking-wider">
            <Network className="w-4 h-4" />
            <span>{isArabic ? 'إدارة الموصلات والتكاملات' : 'Enterprise Integration & Plugin Manager'}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {isArabic ? 'مركز موصلات أنظمة ERP والهيئات الضريبية' : 'ERP & Tax Authority Connector Hub'}
          </h1>
          <p className="text-sm text-[var(--sidebar-text)] max-w-2xl">
            {isArabic
              ? 'إدارة دورة حياة الموصلات لكل مستأجر مع تحقق آمن من الروابط وبصمات تدقيق SHA-256. جميع الموصلات حالياً في وضع المحاكاة أو جاهزية Webhook.'
              : 'Tenant-isolated connector lifecycle with URL safety validation, canonical tax pre-checks, and SHA-256 audit digests. Live customer ERP and ZATCA/FTA credentials are not connected.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={!isAuthenticated || loading}
          className="h-10 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-foreground)] text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer transition-colors"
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
              : 'Sign in with an authenticated session (or use the Demo Login Card) to install connectors, edit configuration, and execute sandbox sync runs.'}
          </span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-sm text-[var(--status-critical-fg)]">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-sm text-[var(--status-success-fg)]">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'الموصلات المعتمدة' : 'Approved Catalogue'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--color-text-primary)] mt-1">{plugins.length}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'مثبتة للمستأجر' : 'Installed for Tenant'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--color-text-primary)] mt-1">{installedCount}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'نشطة (جاهزة للاختبار)' : 'Active Connectors'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--status-success-fg)] mt-1">{activeCount}</div>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="text-xs text-[var(--color-text-muted)] font-medium">{isArabic ? 'عمليات المزامنة المسجلة' : 'Persisted Sync Runs'}</div>
          <div className="font-mono text-2xl font-bold text-[var(--brand-gold-text)] mt-1">{syncLogs.length}</div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'ERP', 'TAX_AUTHORITY', 'WEBHOOK'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              categoryFilter === cat
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--accent)]'
            }`}
          >
            {cat === 'ALL'
              ? isArabic ? 'الكل' : 'All Connectors'
              : cat === 'ERP'
              ? 'ERP'
              : cat === 'TAX_AUTHORITY'
              ? isArabic ? 'الهيئات الضريبية' : 'Tax Authorities'
              : 'Webhooks'}
          </button>
        ))}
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
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--brand-gold-text)] font-semibold">
                        v{plugin.version}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{plugin.vendor} · {plugin.supportedJurisdictions.join(', ')}</p>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                      status === 'ACTIVE'
                        ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border-[var(--status-success-border)]'
                        : status === 'CONFIGURED'
                        ? 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)] border-[var(--status-info-border)]'
                        : status === 'SUSPENDED'
                        ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-border)]'
                        : 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)] border-[var(--status-neutral-border)]'
                    }`}
                  >
                    {status}
                  </span>
                </div>

                <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                  {isArabic ? plugin.descriptionAr : plugin.descriptionEn}
                </p>

                <div className="rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] p-2.5 text-[11px] text-[var(--color-text-secondary)] flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {plugin.readinessTier === 'WEBHOOK_FRAMEWORK_READY'
                        ? isArabic ? 'جاهزية إطار Webhook: ' : 'Framework Ready: '
                        : isArabic ? 'وضع المحاكاة فقط: ' : 'Sandbox Simulation Only: '}
                    </span>
                    {isArabic ? plugin.readinessNoteAr : plugin.readinessNoteEn}
                  </div>
                </div>

                {plugin.installation.lastSyncAt && (
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)] font-mono">
                    <Clock className="w-3 h-3" />
                    <span>Last sync: {plugin.installation.lastSyncAt}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--color-border)]">
                {status === 'NOT_INSTALLED' ? (
                  <button
                    type="button"
                    disabled={!canManage || busy}
                    onClick={() => void handleInstall(plugin)}
                    className="h-9 px-3.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-[var(--primary-foreground)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isArabic ? 'تثبيت' : 'Install'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => openConfigModal(plugin)}
                      className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] disabled:opacity-50 text-[var(--color-text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'إعداد' : 'Configure'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => void handleStatusChange(plugin, status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')}
                      className="h-9 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] disabled:opacity-50 text-[var(--color-text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>
                        {status === 'ACTIVE'
                          ? isArabic ? 'إيقاف مؤقت' : 'Suspend'
                          : isArabic ? 'تفعيل' : 'Activate'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy || status !== 'ACTIVE'}
                      onClick={() => void handleRunSync(plugin)}
                      className="h-9 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[var(--accent-foreground)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isArabic ? 'تشغيل مزامنة اختبار' : 'Run Sandbox Sync'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => void handleUninstall(plugin)}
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
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[var(--color-text-primary)]">
            {isArabic ? 'سجل المزامنة وبصمات التدقيق (SHA-256)' : 'Persisted Sync History & SHA-256 Audit Digests'}
          </h2>
          <span className="text-xs text-[var(--color-text-muted)] font-mono">{syncLogs.length} runs</span>
        </div>
        {syncLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--color-text-muted)]">
            {isArabic
              ? 'لا توجد عمليات مزامنة مسجلة بعد. ثبّت موصلاً وفعّله ثم شغّل مزامنة اختبار.'
              : 'No persisted sync runs yet. Install and activate a connector, then click Run Sandbox Sync.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] font-semibold border-b border-[var(--color-border)]">
                <tr>
                  <th className="px-4 py-3 text-start">{isArabic ? 'الموصل' : 'Connector'}</th>
                  <th className="px-4 py-3 text-start">{isArabic ? 'الدولة' : 'Jurisdiction'}</th>
                  <th className="px-4 py-3 text-start">{isArabic ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 text-end">{isArabic ? 'السجلات' : 'Records'}</th>
                  <th className="px-4 py-3 text-end">{isArabic ? 'فحوصات ضريبية' : 'Pre-Checks'}</th>
                  <th className="px-4 py-3 text-start">SHA-256 Digest</th>
                  <th className="px-4 py-3 text-start">{isArabic ? 'الوقت' : 'Executed At'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {syncLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                    <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">{log.systemType}</td>
                    <td className="px-4 py-3 font-mono">{log.jurisdiction}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                          log.status === 'COMPLETED'
                            ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                            : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end font-mono">{log.recordsValidated}/{log.recordsReceived}</td>
                    <td className="px-4 py-3 text-end font-mono">
                      {log.taxPreChecksCompleted}
                      {log.taxPreChecksFailed > 0 && <span className="text-[var(--status-critical-fg)]"> ({log.taxPreChecksFailed} err)</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-secondary)]" title={log.auditTrailHash}>
                      {log.auditTrailHash.slice(0, 16)}…
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-muted)]">{log.createdAt.slice(0, 19).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Config Modal */}
      {editingPlugin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--color-text-primary)]">
                  {isArabic ? `إعداد ${editingPlugin.nameAr}` : `Configure ${editingPlugin.nameEn}`}
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {isArabic
                    ? 'يتم التحقق من الروابط لمنع الشبكات الداخلية، ولا يتم إرجاع الأسرار مطلقاً.'
                    : 'External URLs are validated against private/loopback ranges. Secrets are hashed and never echoed back.'}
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
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-sm text-[var(--color-text-primary)]"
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
                          ? '•••••••• (configured — leave blank to keep)'
                          : field.placeholder
                      }
                      value={configDraft[field.key] || ''}
                      onChange={(e) => setConfigDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-sm text-[var(--color-text-primary)]"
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
    </div>
  );
};
