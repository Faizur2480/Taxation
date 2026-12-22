import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Building2,
  FileUp,
  ScanText,
  Sparkles,
  BookOpen,
  Calculator,
  AlertTriangle,
  CheckCircle2,
  FileBarChart2,
  Lock,
  LogOut,
  Download,
  RefreshCw,
  ArrowRight,
  KeyRound,
  UserCheck,
} from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { EnterpriseControlsPanel, type EnterpriseTab } from './EnterpriseControlsTabs';

interface AuthStatus {
  bootstrapClaimed: boolean;
  bootstrapEnabled: boolean;
  persistenceEngine: string;
  jwtAlgorithm: string;
  passwordHash: string;
  geminiConfigured: boolean;
}

interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: string;
  permissions: string[];
}

const SAMPLE_ZATCA_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>INV-ZATCA-2026-0412</cbc:ID>
  <cbc:UUID>8e6000cf-1a98-4174-a5e7-b5d5d99af16b</cbc:UUID>
  <cbc:IssueDate>2026-10-15</cbc:IssueDate>
  <cbc:DueDate>2026-11-15</cbc:DueDate>
  <cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>300987654300003</cbc:CompanyID>
      </cac:PartyTaxScheme>
      <cac:PostalAddress>
        <cac:Country><cbc:IdentificationCode>SA</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>Riyadh Enterprise Cloud Services LLC</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>300182938400003</cbc:CompanyID>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>Saudi Operations Industrial CJSC</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="SAR">1500.00</cbc:TaxAmount>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="SAR">10000.00</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="SAR">10000.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="SAR">11500.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="SAR">11500.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cac:Item><cbc:Name>Enterprise Cloud Infrastructure &amp; Managed Hosting</cbc:Name></cac:Item>
  </cac:InvoiceLine>
</Invoice>`;

export const LiveWorkflowView: React.FC<{ currentLang?: 'en' | 'ar' }> = ({ currentLang = 'en' }) => {
  // Token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);

  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [bootstrapPassword, setBootstrapPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginMfaCode, setLoginMfaCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'pipeline' | EnterpriseTab>('pipeline');

  // Domain state (100% fetched from /api/v1/e2e/*)
  const [entities, setEntities] = useState<any[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState<string>('');
  const [documents, setDocuments] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditVerify, setAuditVerify] = useState<any>(null);

  // Latest active pipeline artifacts
  const [activeDocId, setActiveDocId] = useState('');
  const [activeInvoice, setActiveInvoice] = useState<any>(null);
  const [activeTxId, setActiveTxId] = useState('');
  const [activeAiProposal, setActiveAiProposal] = useState<any>(null);
  const [activeVatCalc, setActiveVatCalc] = useState<any>(null);
  const [activeDraftJe, setActiveDraftJe] = useState<any>(null);
  const [activeRiskResult, setActiveRiskResult] = useState<any>(null);
  const [activeReport, setActiveReport] = useState<any>(null);

  // Form inputs
  const [newEntityName, setNewEntityName] = useState('');
  const [newEntityCr, setNewEntityCr] = useState('');
  const [newEntityCountry, setNewEntityCountry] = useState('AE');
  const [decisionNote, setDecisionNote] = useState('Reviewed source evidence, VAT rule, and journal balance.');
  const [reportType, setReportType] = useState<'TRIAL_BALANCE' | 'PROFIT_AND_LOSS' | 'BALANCE_SHEET' | 'VAT_RETURN_DRAFT' | 'EVIDENCE_PACK'>('VAT_RETURN_DRAFT');

  const apiCall = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...((options.headers as Record<string, string>) || {}),
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v1/e2e${path}`, { ...options, headers });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status} request failed`);
      }
      return json.data;
    },
    [token]
  );

  const loadAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/e2e/auth/status');
      const json = await res.json();
      if (json.success) setAuthStatus(json.data);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!token || !user) return;
    setErrorMsg(null);
    const safeGet = async (path: string) => {
      try {
        return await apiCall(path);
      } catch {
        return [];
      }
    };
    const [ents, docs, invs, txs, wfs, rpts] = await Promise.all([
      safeGet('/entities'),
      safeGet('/documents'),
      safeGet('/invoices'),
      safeGet('/transactions'),
      safeGet('/workflows'),
      safeGet('/reports'),
    ]);
    setEntities(ents);
    if (ents.length > 0 && !ents.some((e: any) => e.id === selectedEntityId)) {
      setSelectedEntityId(ents[0].id);
    }
    setDocuments(docs);
    if (docs.length > 0 && !activeDocId) setActiveDocId(docs[0].id);
    setInvoices(invs);
    if (invs.length > 0 && !activeInvoice) setActiveInvoice(invs[0]);
    setTransactions(txs);
    if (txs.length > 0 && !activeTxId) setActiveTxId(txs[0].id);
    setWorkflows(wfs);
    setReports(rpts);

    if (user.permissions.includes('audit.read')) {
      try {
        const [logs, verify] = await Promise.all([apiCall('/audit'), apiCall('/audit/verify')]);
        setAuditLogs(logs);
        setAuditVerify(verify);
      } catch {
        // Ignore if role lacks audit.read
      }
    }
  }, [token, user, apiCall, selectedEntityId, activeDocId, activeInvoice, activeTxId]);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (token && user) {
      refreshWorkspace();
    }
  }, [token, user]);

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await fn();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Operation failed');
    } finally {
      setBusy(null);
    }
  };

  const handleBootstrap = () =>
    runAction('bootstrap', async () => {
      await fetch('/api/v1/e2e/auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-bootstrap-secret': bootstrapSecret,
        },
        body: JSON.stringify({ password: bootstrapPassword }),
      }).then(async (r) => {
        const j = await r.json();
        if (!r.ok || !j.success) throw new Error(j?.error?.message || 'Bootstrap failed');
      });
      setLoginPassword(bootstrapPassword);
      setBootstrapPassword('');
      setBootstrapSecret('');
      await loadAuthStatus();
      setNoticeMsg('Workspace accounts initialized. Sign in to continue.');
    });

  const handleLogin = () =>
    runAction('login', async () => {
      const res = await fetch('/api/v1/e2e/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          ...(loginMfaCode.trim() ? { mfaCode: loginMfaCode.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error?.message || 'Sign-in failed');
      setToken(json.data.accessToken);
      setUser(json.data.user);
      setLoginMfaCode('');
      setNoticeMsg(`Signed in as ${json.data.user.fullName} (${json.data.user.role}).`);
    });

  const handleLogout = () =>
    runAction('logout', async () => {
      if (token) {
        await fetch('/api/v1/e2e/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
      setToken(null);
      setUser(null);
      setEntities([]);
      setDocuments([]);
      setInvoices([]);
      setTransactions([]);
      setWorkflows([]);
      setReports([]);
      setAuditLogs([]);
      setAuditVerify(null);
      setNoticeMsg('Signed out.');
    });

  const handleCreateEntity = () =>
    runAction('create-entity', async () => {
      const ent = await apiCall('/entities', {
        method: 'POST',
        body: JSON.stringify({
          countryCode: newEntityCountry,
          legalNameEn: newEntityName,
          crNumber: newEntityCr,
        }),
      });
      setNewEntityName('');
      setNewEntityCr('');
      setSelectedEntityId(ent.id);
      await refreshWorkspace();
      setNoticeMsg(`Entity created: ${ent.legalNameEn} (${ent.baseCurrency}).`);
    });

  const handleFileUpload = async (file: File) =>
    runAction('upload', async () => {
      if (!selectedEntityId) throw new Error('Select a legal entity first.');
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const contentBase64 = btoa(bin);
      const mimeType =
        file.name.toLowerCase().endsWith('.xml') ? 'application/xml' :
        file.name.toLowerCase().endsWith('.txt') ? 'text/plain' :
        file.type || 'application/pdf';

      const doc = await apiCall('/documents/upload', {
        method: 'POST',
        body: JSON.stringify({
          legalEntityId: selectedEntityId,
          documentType: mimeType === 'application/xml' ? 'ZATCA_XML' : 'INVOICE',
          fileName: file.name,
          mimeType,
          contentBase64,
        }),
      });
      setActiveDocId(doc.id);
      await refreshWorkspace();
      setNoticeMsg(`Uploaded ${doc.fileName}.`);
    });

  const handleUploadSampleZatca = () =>
    runAction('upload-sample', async () => {
      const saEntity = entities.find((e) => e.country_code === 'SA') || entities[0];
      if (!saEntity) throw new Error('No legal entity available.');
      setSelectedEntityId(saEntity.id);
      const contentBase64 = btoa(unescape(encodeURIComponent(SAMPLE_ZATCA_XML)));
      const doc = await apiCall('/documents/upload', {
        method: 'POST',
        body: JSON.stringify({
          legalEntityId: saEntity.id,
          documentType: 'ZATCA_XML',
          fileName: `zatca-sample-${Date.now().toString().slice(-4)}.xml`,
          mimeType: 'application/xml',
          contentBase64,
        }),
      });
      setActiveDocId(doc.id);
      await refreshWorkspace();
      setNoticeMsg('Sample ZATCA XML uploaded.');
    });

  const handleRunOcr = (docId: string) =>
    runAction('ocr', async () => {
      const inv = await apiCall(`/documents/${docId}/ocr`, { method: 'POST' });
      setActiveInvoice(inv);
      await refreshWorkspace();
      setNoticeMsg(`Extraction complete. Status: ${inv.status}`);
    });

  const handleClassify = (invoiceId: string) =>
    runAction('classify', async () => {
      const res = await apiCall(`/invoices/${invoiceId}/classify`, { method: 'POST', body: JSON.stringify({}) });
      setActiveTxId(res.transactionId);
      setActiveAiProposal(res.proposal);
      await refreshWorkspace();
      setNoticeMsg('AI classification ready for review.');
    });

  const handleManualClassify = (invoiceId: string) =>
    runAction('manual-classify', async () => {
      const res = await apiCall(`/invoices/${invoiceId}/create-transaction`, { method: 'POST', body: JSON.stringify({}) });
      setActiveTxId(res.transactionId);
      setActiveAiProposal(null);
      await refreshWorkspace();
      setNoticeMsg('Transaction created for manual review.');
    });

  const handleConfirmClassification = (txId: string) =>
    runAction('confirm', async () => {
      await apiCall(`/transactions/${txId}/confirm-classification`, { method: 'POST', body: JSON.stringify({}) });
      await refreshWorkspace();
      setNoticeMsg('Classification confirmed.');
    });

  const handleCalcVat = (txId: string) =>
    runAction('vat', async () => {
      const calc = await apiCall(`/transactions/${txId}/calculate-vat`, { method: 'POST' });
      setActiveVatCalc(calc);
      await refreshWorkspace();
      setNoticeMsg(`VAT calculated: ${calc.vatRate}% (${calc.ruleId}).`);
    });

  const handleDraftJe = (txId: string) =>
    runAction('je', async () => {
      const je = await apiCall(`/transactions/${txId}/draft-journal`, { method: 'POST', body: JSON.stringify({}) });
      setActiveDraftJe(je);
      await refreshWorkspace();
      setNoticeMsg(`Draft journal ${je.entryNumber} created: ${je.totalDebit} ${je.currency}.`);
    });

  const handleEvalRisk = (txId: string) =>
    runAction('risk', async () => {
      const res = await apiCall(`/transactions/${txId}/evaluate-risk`, { method: 'POST' });
      setActiveRiskResult(res);
      await refreshWorkspace();
      setNoticeMsg(`Risk level: ${res.riskLevel} (${res.risks.length} flags).`);
    });

  const handleSubmitApproval = (txId: string) =>
    runAction('submit', async () => {
      const wf = await apiCall(`/transactions/${txId}/submit-approval`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Submitted for independent review.' }),
      });
      await refreshWorkspace();
      setNoticeMsg(`Submitted for approval (${wf.id.slice(0, 8)}).`);
    });

  const handleWorkflowDecision = (wfId: string, decision: 'APPROVED' | 'REJECTED') =>
    runAction(`wf-${decision}`, async () => {
      const res = await apiCall(`/workflows/${wfId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: decisionNote }),
      });
      await refreshWorkspace();
      setNoticeMsg(`Approval ${res.decision.toLowerCase()}. Journal: ${res.journalEntryStatus}.`);
    });

  const handleGenerateReport = () =>
    runAction('report', async () => {
      if (!selectedEntityId) throw new Error('Select a legal entity.');
      const rpt = await apiCall('/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ legalEntityId: selectedEntityId, reportType, format: 'CSV' }),
      });
      setActiveReport(rpt);
      await refreshWorkspace();
      setNoticeMsg(`Generated ${rpt.reportType} (SHA-256: ${rpt.sha256Hash.slice(0, 16)}...).`);
    });

  const handleDownloadReport = async (rpt: any) => {
    const res = await fetch(`/api/v1/e2e/reports/${rpt.id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setErrorMsg(`Download failed (HTTP ${res.status})`);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rpt.report_type || rpt.reportType}-${rpt.id.slice(0, 8)}.${(rpt.format || 'csv').toLowerCase()}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isRTL = currentLang === 'ar';

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: isRTL ? 'المنصة' : 'Platform' },
          { label: isRTL ? 'سير العمل' : 'Workflow' },
        ]}
        title={isRTL ? 'سير العمل الضريبي' : 'Tax & Ledger Workflow'}
        subtitle={isRTL ? 'المستندات والقيود والضرائب والاعتمادات والتقارير' : 'Entities, invoices, tax, approvals, and reports.'}
        actions={
          user ? (
            <div className="flex items-center gap-3">
              <div className="text-end hidden sm:block">
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">{user.fullName}</div>
                <div className="text-[11px] text-[var(--color-text-muted)]">
                  {user.role} · {user.email}
                </div>
              </div>
              <Button
                variant="outline"
                size="compact"
                onClick={refreshWorkspace}
                title="Refresh"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                {isRTL ? 'تحديث' : 'Refresh'}
              </Button>
              <Button
                variant="primary"
                size="compact"
                onClick={handleLogout}
                leftIcon={<LogOut className="w-3.5 h-3.5" />}
              >
                {isRTL ? 'خروج' : 'Sign Out'}
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Banners */}
      {errorMsg && (
        <div className="bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] rounded-[var(--radius-standard)] px-4 py-2.5 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {noticeMsg && (
        <div className="bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] rounded-[var(--radius-standard)] px-4 py-2.5 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Sign In */}
      {!user && (
        <div className="max-w-lg mx-auto space-y-4 py-4">
          {authStatus && !authStatus.bootstrapClaimed && (
            <Card title="Initial Workspace Setup">
              {!authStatus.bootstrapEnabled ? (
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Bootstrap is disabled until <code>BOOTSTRAP_SECRET</code> (16+ characters) is configured on the server.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="password"
                    value={bootstrapSecret}
                    onChange={(e) => setBootstrapSecret(e.target.value)}
                    placeholder="Server bootstrap secret"
                    autoComplete="off"
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={bootstrapPassword}
                      onChange={(e) => setBootstrapPassword(e.target.value)}
                      placeholder="Set password (12+ characters)"
                      autoComplete="new-password"
                      className="flex-1 h-9 px-3 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                    <Button
                      variant="secondary"
                      size="compact"
                      onClick={handleBootstrap}
                      disabled={busy === 'bootstrap' || !bootstrapSecret || bootstrapPassword.length < 12}
                    >
                      {busy === 'bootstrap' ? 'Saving...' : 'Initialize'}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}

          <Card title="Sign In">
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="username"
                  className="w-full h-9 px-3 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full h-9 px-3 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  MFA Code (optional, if enrolled)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={loginMfaCode}
                  onChange={(e) => setLoginMfaCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  placeholder="6-digit TOTP code"
                  autoComplete="one-time-code"
                  className="w-full h-9 px-3 text-xs font-mono border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                />
              </div>
              <Button
                variant="primary"
                onClick={handleLogin}
                disabled={busy === 'login' || !authStatus?.bootstrapClaimed || !loginEmail || !loginPassword}
                className="w-full justify-center"
                leftIcon={<Lock className="w-3.5 h-3.5" />}
              >
                {busy === 'login' ? 'Signing in...' : 'Sign In'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Authenticated Enterprise Console */}
      {user && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] pb-2">
            {(
              [
                ['pipeline', isRTL ? 'سير العمل' : 'CFO Pipeline'],
                ['tax-rules', isRTL ? 'قواعد الضرائب' : 'Tax Governance'],
                ['compliance', isRTL ? 'الامتثال' : 'Compliance Calendar'],
                ['journals', isRTL ? 'القيود والمطابقة' : 'Journals & Recon'],
                ['rag', isRTL ? 'البحث النظامي' : 'Statutory RAG'],
                ['vault', isRTL ? 'خزنة المستندات' : 'Vault Controls'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-standard)] border transition-colors ${
                  activeTab === key
                    ? 'bg-[var(--color-accent-primary)] text-white border-[var(--color-accent-primary)]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab !== 'pipeline' && (
            <EnterpriseControlsPanel
              activeTab={activeTab}
              apiCall={apiCall}
              user={user}
              entities={entities}
              selectedEntityId={selectedEntityId}
              documents={documents}
              refreshWorkspace={refreshWorkspace}
              setErrorMsg={setErrorMsg}
              setNoticeMsg={setNoticeMsg}
              isRTL={isRTL}
            />
          )}

          {activeTab === 'pipeline' && (
            <>
          {/* Legal Entities */}
          <Card
            title={`Legal Entities (${entities.length})`}
            headerAction={
              <select
                value={selectedEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
              >
                {entities.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.legal_name_en} ({e.country_code} · {e.base_currency} · {e.certification_status})
                  </option>
                ))}
              </select>
            }
          >
            {user.permissions.includes('entity.create') ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <select
                  value={newEntityCountry}
                  onChange={(e) => setNewEntityCountry(e.target.value)}
                  className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
                >
                  <option value="AE">AE — UAE (Certified)</option>
                  <option value="SA">SA — Saudi Arabia (Certified)</option>
                  <option value="QA">QA — Qatar (SME Pending)</option>
                  <option value="BH">BH — Bahrain (SME Pending)</option>
                  <option value="OM">OM — Oman (SME Pending)</option>
                  <option value="KW">KW — Kuwait (SME Pending)</option>
                </select>
                <input
                  value={newEntityName}
                  onChange={(e) => setNewEntityName(e.target.value)}
                  placeholder="Legal entity name"
                  className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
                />
                <input
                  value={newEntityCr}
                  onChange={(e) => setNewEntityCr(e.target.value)}
                  placeholder="CR number"
                  className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
                />
                <Button
                  variant="primary"
                  size="compact"
                  onClick={handleCreateEntity}
                  disabled={!newEntityName || !newEntityCr || busy === 'create-entity'}
                  leftIcon={<Building2 className="w-3.5 h-3.5" />}
                >
                  + Add Entity
                </Button>
              </div>
            ) : (
              <p className="text-xs text-[var(--color-text-muted)]">
                Current role has read-only access to the authorized entities listed above.
              </p>
            )}
          </Card>

          {/* Documents & Extracted Invoices */}
          <div className="grid lg:grid-cols-2 gap-4">
            <Card title={`Documents (${documents.length})`}>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 h-8 px-3 bg-[var(--color-accent-primary)] hover:bg-[var(--color-accent-hover)] text-white text-xs font-medium rounded-[var(--radius-standard)] transition-colors">
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Upload PDF / PNG / JPEG / XML</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.xml,.txt"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <Button
                    variant="outline"
                    size="compact"
                    onClick={handleUploadSampleZatca}
                    disabled={busy === 'upload-sample'}
                  >
                    Load Sample ZATCA XML (SAR 10,000 + 15%)
                  </Button>
                </div>
                <div className="divide-y divide-[var(--color-border)] max-h-52 overflow-y-auto">
                  {documents.map((d) => (
                    <div key={d.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--color-text-primary)] truncate">{d.file_name}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)] font-mono">
                          {d.sha256_hash.slice(0, 16)}… · {d.ocr_status}
                        </div>
                      </div>
                      <Button
                        variant="secondary"
                        size="compact"
                        onClick={() => handleRunOcr(d.id)}
                        disabled={busy === 'ocr'}
                        leftIcon={<ScanText className="w-3 h-3" />}
                      >
                        Extract
                      </Button>
                    </div>
                  ))}
                  {documents.length === 0 && (
                    <div className="text-xs text-[var(--color-text-muted)] py-4">No documents uploaded yet.</div>
                  )}
                </div>
              </div>
            </Card>

            <Card title={`Extracted Invoices (${invoices.length})`}>
              <div className="divide-y divide-[var(--color-border)] max-h-60 overflow-y-auto">
                {invoices.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--color-text-primary)] truncate">
                        {inv.invoice_number} — {inv.supplier_name}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-secondary)] tabular-nums financial-isolate">
                        {inv.currency} {(inv.net_minor / 100).toFixed(2)} + {(inv.tax_minor / 100).toFixed(2)} ={' '}
                        {(inv.gross_minor / 100).toFixed(2)} · {inv.model_id} ·{' '}
                        {inv.arithmetic_valid ? 'Math OK' : 'MISMATCH'}
                      </div>
                    </div>
                    <div className="shrink-0 flex gap-1.5">
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => handleManualClassify(inv.id)}
                        disabled={busy === 'manual-classify'}
                      >
                        Manual TX
                      </Button>
                      <Button
                        variant="primary"
                        size="compact"
                        onClick={() => handleClassify(inv.id)}
                        disabled={busy === 'classify'}
                        leftIcon={<Sparkles className="w-3 h-3" />}
                      >
                        AI Classify
                      </Button>
                    </div>
                  </div>
                ))}
                {invoices.length === 0 && (
                  <div className="text-xs text-[var(--color-text-muted)] py-4">
                    Run extraction on an uploaded document.
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Active AI Proposal Card */}
          {activeAiProposal && (
            <div className="surface-pearl border border-[var(--color-accent-primary)]/30 rounded-[var(--radius-large)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-display font-semibold text-[var(--color-text-primary)] text-sm flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--color-accent-secondary)]" />
                  <span>Classification Proposal — Confirmation Required</span>
                </div>
                <span className="text-[11px] font-mono text-[var(--color-text-secondary)]">
                  minConf: {activeAiProposal.minConfidence}
                </span>
              </div>
              <div className="grid sm:grid-cols-2 md:grid-cols-4 border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] divide-y sm:divide-y-0 sm:divide-x rtl:divide-x-reverse divide-[var(--color-border)] text-xs">
                <div className="px-3 py-2">
                  <span className="text-[var(--color-text-muted)]">Direction:</span>{' '}
                  <b className="text-[var(--color-text-primary)]">{activeAiProposal.direction}</b>
                </div>
                <div className="px-3 py-2">
                  <span className="text-[var(--color-text-muted)]">Treatment:</span>{' '}
                  <b className="text-[var(--color-text-primary)]">{activeAiProposal.taxTreatment}</b>
                </div>
                <div className="px-3 py-2">
                  <span className="text-[var(--color-text-muted)]">Account:</span>{' '}
                  <b className="text-[var(--color-text-primary)]">{activeAiProposal.expenseOrRevenueAccountCode}</b>
                </div>
                <div className="px-3 py-2">
                  <span className="text-[var(--color-text-muted)]">Category:</span>{' '}
                  <b className="text-[var(--color-text-primary)]">{activeAiProposal.suggestedCategory}</b>
                </div>
              </div>
              <div className="space-y-1">
                {activeAiProposal.taggedRationale?.map((r: any, i: number) => (
                  <div key={i} className="text-xs text-[var(--color-text-secondary)]">
                    <span className="font-mono font-semibold text-[var(--color-accent-primary)] me-1.5">[{r.tag}]</span>
                    {r.text}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {activeAiProposal.citations?.map((c: any, i: number) => (
                  <StatusBadge
                    key={i}
                    size="compact"
                    status={c.verificationTag === 'VERIFIED_RULE' ? 'active' : 'pending'}
                    label={`${c.ruleId} (${c.confidence}) · ${c.verificationTag}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Transactions */}
          <Card
            title={`Transactions (${transactions.length})`}
            padding="none"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[11px] font-medium text-[var(--color-text-secondary)]">
                    <th className="py-2.5 px-4 text-start">Reference</th>
                    <th className="py-2.5 px-4 text-start">Treatment</th>
                    <th className="py-2.5 px-4 text-end">Amount</th>
                    <th className="py-2.5 px-4 text-start">Status / Risk</th>
                    <th className="py-2.5 px-4 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[var(--color-surface-elevated)]/60">
                      <td className="py-2.5 px-4 font-medium text-[var(--color-text-primary)]">
                        {t.reference}
                        <div className="text-[11px] font-normal text-[var(--color-text-muted)]">
                          {t.counterparty_name}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[var(--color-text-primary)]">
                        {t.tax_treatment}
                        <div className="text-[11px] text-[var(--color-text-muted)]">Acct {t.expense_account_code}</div>
                      </td>
                      <td className="py-2.5 px-4 text-end font-mono tabular-nums financial-isolate text-[var(--color-text-primary)]">
                        {t.currency} {(t.net_minor / 100).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[var(--color-text-primary)]">{t.status}</span>
                          <StatusBadge
                            size="compact"
                            status={
                              t.risk_level === 'CRITICAL'
                                ? 'overdue'
                                : t.risk_level === 'HIGH'
                                  ? 'pending'
                                  : 'active'
                            }
                            label={t.risk_level}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {!t.classification_confirmed && (
                            <Button variant="primary" size="compact" onClick={() => handleConfirmClassification(t.id)}>
                              Confirm AI
                            </Button>
                          )}
                          <Button variant="outline" size="compact" onClick={() => handleCalcVat(t.id)}>
                            7. VAT
                          </Button>
                          <Button variant="outline" size="compact" onClick={() => handleDraftJe(t.id)}>
                            6. Draft JE
                          </Button>
                          <Button variant="outline" size="compact" onClick={() => handleEvalRisk(t.id)}>
                            8. Risk
                          </Button>
                          {t.status !== 'POSTED' && (
                            <Button variant="secondary" size="compact" onClick={() => handleSubmitApproval(t.id)}>
                              9. Submit
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-[var(--color-text-muted)]">
                        No transactions yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {(activeVatCalc || activeDraftJe || activeRiskResult) && (
              <div className="p-4 border-t border-[var(--color-border)] space-y-2.5 bg-[var(--color-surface-elevated)]/40">
                {activeVatCalc && (
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-standard)] p-3 text-xs font-mono text-[var(--color-text-primary)]">
                    VAT Calc ({activeVatCalc.ruleId} / {activeVatCalc.rulePackVersion}): Base{' '}
                    {activeVatCalc.taxableBase} {activeVatCalc.currency} · VAT {activeVatCalc.vatRate}% ={' '}
                    {activeVatCalc.vatAmount} · RCM={String(activeVatCalc.isReverseCharge)} · Supplier Payable=
                    {activeVatCalc.netPayableToSupplier}
                  </div>
                )}

                {activeDraftJe && (
                  <div className="bg-[var(--color-accent-soft)] border border-[var(--color-accent-primary)]/25 rounded-[var(--radius-standard)] p-3 text-xs space-y-1">
                    <div className="font-semibold text-[var(--color-accent-primary)] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" /> {activeDraftJe.entryNumber} ({activeDraftJe.status}) — DR{' '}
                      {activeDraftJe.totalDebit} = CR {activeDraftJe.totalCredit} {activeDraftJe.currency}
                    </div>
                    {activeDraftJe.lines?.map((l: any) => (
                      <div key={l.lineNumber} className="font-mono text-[var(--color-text-secondary)]">
                        {l.accountCode} {l.accountName}: DR {l.debit} / CR {l.credit} ({l.taxCode})
                      </div>
                    ))}
                  </div>
                )}

                {activeRiskResult && (
                  <div className="bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] rounded-[var(--radius-standard)] p-3 text-xs space-y-1">
                    <div className="font-semibold text-[var(--status-warning-fg)]">
                      Risk Level: {activeRiskResult.riskLevel} ({activeRiskResult.risks.length} flags)
                    </div>
                    {activeRiskResult.risks.map((r: any) => (
                      <div key={r.id} className="text-[var(--color-text-secondary)]">
                        · [{r.severity}] {r.title}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Approvals */}
          <Card
            title={`Approvals (${workflows.length})`}
            headerAction={
              <input
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                className="h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)] w-64 sm:w-72"
                placeholder="Decision note"
              />
            }
          >
            <div className="divide-y divide-[var(--color-border)]">
              {workflows.map((w) => (
                <div key={w.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--color-text-primary)]">
                      {w.reference} · {w.entry_number || 'JE'}{' '}
                      <span className="financial-isolate font-mono">
                        ({w.currency} {(w.net_minor / 100).toFixed(2)})
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--color-text-secondary)]">
                      Status: <b>{w.status}</b> · JE: <b>{w.je_status}</b> · Submitted by {w.submitted_by}
                    </div>
                  </div>
                  {w.status === 'PENDING_APPROVAL' && (
                    <div className="flex gap-2">
                      <Button variant="primary" size="compact" onClick={() => handleWorkflowDecision(w.id, 'APPROVED')}>
                        Approve &amp; Post
                      </Button>
                      <Button variant="outline" size="compact" onClick={() => handleWorkflowDecision(w.id, 'REJECTED')}>
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {workflows.length === 0 && (
                <div className="text-xs text-[var(--color-text-muted)] py-3">No workflow approvals queued.</div>
              )}
            </div>
          </Card>

          {/* Reports & Audit Log */}
          <div className="grid lg:grid-cols-2 gap-4">
            <Card title="Financial & VAT Reports">
              <div className="space-y-3">
                <div className="flex gap-2">
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as any)}
                    className="flex-1 h-8 px-2.5 text-xs border border-[var(--color-border)] rounded-[var(--radius-standard)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
                  >
                    <option value="VAT_RETURN_DRAFT">VAT Return Draft</option>
                    <option value="TRIAL_BALANCE">Trial Balance</option>
                    <option value="PROFIT_AND_LOSS">Profit &amp; Loss</option>
                    <option value="BALANCE_SHEET">Balance Sheet</option>
                    <option value="EVIDENCE_PACK">Evidence Pack (Merkle)</option>
                  </select>
                  <Button
                    variant="primary"
                    size="compact"
                    onClick={handleGenerateReport}
                    disabled={busy === 'report'}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                  >
                    Generate
                  </Button>
                </div>
                {activeReport && (
                  <pre className="surface-pearl border border-[var(--color-border)] rounded-[var(--radius-standard)] p-3 text-[11px] font-mono text-[var(--color-text-primary)] overflow-x-auto max-h-48">
                    {JSON.stringify(activeReport.summary, null, 2)}
                  </pre>
                )}
                <div className="divide-y divide-[var(--color-border)] max-h-44 overflow-y-auto">
                  {reports.map((r) => (
                    <div key={r.id} className="py-2 flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--color-text-primary)]">
                          {r.report_type} ({r.format})
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] font-mono truncate">
                          SHA256: {r.sha256_hash.slice(0, 14)}… · Merkle: {r.merkle_root.slice(0, 10)}…
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => handleDownloadReport(r)}
                        leftIcon={<Download className="w-3 h-3" />}
                      >
                        CSV
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card
              title={`Immutable Audit Chain (${auditLogs.length})`}
              headerAction={
                auditVerify ? (
                  <StatusBadge
                    size="compact"
                    status={auditVerify.isValid ? 'active' : 'overdue'}
                    label={auditVerify.isValid ? `VALID (${auditVerify.checkedCount})` : 'TAMPERED'}
                  />
                ) : undefined
              }
            >
              <div className="divide-y divide-[var(--color-border)] max-h-72 overflow-y-auto">
                {auditLogs.map((a) => (
                  <div key={a.id} className="py-1.5 text-xs">
                    <div className="flex justify-between font-medium text-[var(--color-text-primary)] gap-2">
                      <span>
                        #{a.seq_no} {a.action}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--color-text-muted)]">{a.user_role}</span>
                    </div>
                    <div className="text-[11px] font-mono text-[var(--color-text-muted)] truncate">
                      hash: {a.entry_hash}
                    </div>
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <div className="text-xs text-[var(--color-text-muted)] py-4">
                    Role does not hold audit.read permission.
                  </div>
                )}
              </div>
            </Card>
          </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
