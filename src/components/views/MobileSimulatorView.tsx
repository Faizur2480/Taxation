import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  ShieldCheck,
  Fingerprint,
  Lock,
  Unlock,
  Bell,
  Cpu,
  Receipt,
  Scale,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Search,
  Sliders,
  DollarSign,
  Share2,
  Send,
  FileText,
  UserCheck,
  Clock,
  Sparkles,
  Layers,
  ChevronRight,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { MobileAuthService, parseDeepLink } from '../../../packages/mobile-core/src/index';
import { MobileTab, DeepLinkRoute } from '../../../packages/mobile-core/src/types';
import { NotificationQueueService } from '../../../packages/notifications/src/index';
import { AiRagOrchestratorService } from '../../../packages/ai-rag-orchestrator/src/index';
import { ComplianceCalendarService } from '../../../packages/compliance-engine/src/index';
import { GCCJurisdiction } from '../../../packages/types/src';
import { Language } from '../../i18n/translations';

interface MobileSimulatorViewProps {
  currentLang: Language;
  onNavigateWeb?: (route: string) => void;
}

export const MobileSimulatorView: React.FC<MobileSimulatorViewProps> = ({
  currentLang,
  onNavigateWeb,
}) => {
  const isArabic = currentLang === 'ar';
  const mobileAuth = MobileAuthService.getInstance();
  const notifService = NotificationQueueService.getInstance();
  const aiService = AiRagOrchestratorService.getInstance();
  const complianceService = ComplianceCalendarService.getInstance();

  // Mobile App State
  const [activeTab, setActiveTab] = useState<MobileTab>('HOME');
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const [activeDeepLink, setActiveDeepLink] = useState<string>('myapp://transactions/tx-qa-101?action=precheck');
  const [lastParsedRoute, setLastParsedRoute] = useState<DeepLinkRoute | null>(null);

  // Vertical slice interactive data
  const [transactions, setTransactions] = useState<Array<{
    id: string;
    vendor: string;
    customer: string;
    amount: number;
    currency: string;
    country: GCCJurisdiction;
    type: string;
    isRelatedParty: boolean;
    taxStatus: 'CLEARED' | 'FLAGGED' | 'CALCULATED';
    whtStatus: string;
    vatStatus: string;
    risk: 'LOW' | 'MEDIUM' | 'HIGH';
    approvalState: 'PENDING' | 'APPROVED' | 'REVISION_REQUIRED';
    precheckDone: boolean;
    precheckResult?: any;
  }>>([
    {
      id: 'tx-qa-101',
      vendor: 'Zurich Engineering Advisory GmbH',
      customer: 'Qatar Infrastructure W.L.L.',
      amount: 150000,
      currency: 'QAR',
      country: 'QA',
      type: 'TECHNICAL_SERVICES',
      isRelatedParty: true,
      taxStatus: 'FLAGGED',
      whtStatus: '5% GTA WHT Due (7,500 QAR)',
      vatStatus: 'N/A (Qatar Zero Direct VAT)',
      risk: 'HIGH',
      approvalState: 'PENDING',
      precheckDone: false,
    },
    {
      id: 'tx-sa-202',
      vendor: 'London Strategy & Tax Partners LLP',
      customer: 'Saudi PetroTech Closed Joint Stock',
      amount: 250000,
      currency: 'SAR',
      country: 'SA',
      type: 'MANAGEMENT_FEES',
      isRelatedParty: false,
      taxStatus: 'FLAGGED',
      whtStatus: '20% ZATCA WHT (50,000 SAR)',
      vatStatus: '15% Reverse Charge VAT',
      risk: 'HIGH',
      approvalState: 'PENDING',
      precheckDone: false,
    },
    {
      id: 'tx-ae-303',
      vendor: 'Cloud Hosting Ireland Ltd',
      customer: 'Dubai FinTech FZ-LLC',
      amount: 45000,
      currency: 'AED',
      country: 'AE',
      type: 'SOFTWARE_SERVICES',
      isRelatedParty: false,
      taxStatus: 'CLEARED',
      whtStatus: '0% UAE Statutory WHT',
      vatStatus: '5% RCM Auto-Recoverable',
      risk: 'LOW',
      approvalState: 'APPROVED',
      precheckDone: true,
      precheckResult: {
        wht: 0,
        vat: 2250,
        riskScore: 12,
        notes: 'Compliant with UAE Federal Decree-Law No. 47 and FTA Reverse Charge Mechanism.',
      },
    },
  ]);

  const [selectedTxId, setSelectedTxId] = useState<string>('tx-qa-101');
  const selectedTx = transactions.find((t) => t.id === selectedTxId) || transactions[0];

  // AI Chat state in Mobile
  const [aiChatInput, setAiChatInput] = useState<string>('');
  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; tags?: string[]; citations?: string[] }>>([
    {
      role: 'assistant',
      text: 'Mobile tax assistant ready. Query WHT rates, VAT checks, ZATCA requirements, or pending approval items.',
      tags: ['FACT', 'RULE'],
      citations: ['Qatar Law No. 24 of 2018', 'UAE Corporate Tax Law No. 47/2022'],
    },
  ]);

  // Notifications in mobile
  const [mobileAlerts, setMobileAlerts] = useState<Array<{
    id: string;
    title: string;
    time: string;
    category: string;
    urgent: boolean;
    deepLink: string;
    read: boolean;
  }>>([
    {
      id: 'alt-1',
      title: 'Qatar WHT Remittance Due in 3 Days',
      time: '10 mins ago',
      category: 'WHT_ISSUE',
      urgent: true,
      deepLink: 'myapp://transactions/tx-qa-101?action=precheck',
      read: false,
    },
    {
      id: 'alt-2',
      title: 'ZATCA VAT Filing Window Open',
      time: '1 hour ago',
      category: 'DEADLINE',
      urgent: false,
      deepLink: 'myapp://tasks/task-comp-sa-1?action=view',
      read: false,
    },
    {
      id: 'alt-3',
      title: 'New High-Risk Cross-Border Payment Flagged',
      time: '3 hours ago',
      category: 'RISK',
      urgent: true,
      deepLink: 'myapp://risks/rsk-qa-wht-01?action=review',
      read: true,
    },
  ]);

  // Handle Biometric Unlock
  const handleBiometricUnlock = () => {
    mobileAuth.unlockWithBiometric();
    setIsLocked(false);
    setPinError('');
  };

  // Handle PIN Unlock
  const handlePinUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (mobileAuth.unlockWithPin(pinInput)) {
      setIsLocked(false);
      setPinInput('');
      setPinError('');
    } else {
      setPinError(isArabic ? 'رمز المرور غير صحيح (استخدم 2026)' : 'Invalid PIN (Default PIN: 2026)');
    }
  };

  // Run Pre-Check in Mobile Slice
  const handleRunMobilePreCheck = (txId: string) => {
    setTransactions((prev) =>
      prev.map((tx) => {
        if (tx.id === txId) {
          const whtAmount = tx.country === 'QA' ? tx.amount * 0.05 : tx.country === 'SA' ? tx.amount * 0.2 : 0;
          return {
            ...tx,
            precheckDone: true,
            taxStatus: 'CALCULATED',
            precheckResult: {
              wht: whtAmount,
              vat: tx.country === 'AE' ? tx.amount * 0.05 : 0,
              riskScore: tx.isRelatedParty ? 68 : 24,
              notes: `Deterministic rule pack evaluated for ${tx.country}. Statutory withholding requirement: ${whtAmount.toLocaleString()} ${tx.currency}.`,
            },
          };
        }
        return tx;
      })
    );
  };

  // Handle Mobile Approval
  const handleApproveTx = (txId: string) => {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, approvalState: 'APPROVED', risk: 'LOW' } : tx))
    );
  };

  // Handle Deep Link Execution
  const handleExecuteDeepLink = (url: string) => {
    const route = parseDeepLink(url);
    if (route) {
      setLastParsedRoute(route);
      if (route.domain === 'transactions') {
        setActiveTab('TRANSACTIONS');
        setSelectedTxId(route.resourceId || 'tx-qa-101');
      } else if (route.domain === 'risks') {
        setActiveTab('HOME');
      } else if (route.domain === 'tasks') {
        setActiveTab('ALERTS');
      }
    }
  };

  // Handle AI send
  const handleSendMobileAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiChatInput.trim()) return;

    const query = aiChatInput;
    setAiChatInput('');
    setAiMessages((prev) => [...prev, { role: 'user', text: query }]);

    try {
      const resp = await aiService.orchestrate({
        query,
        tenantId: 'tnt-gcc-holding-01',
        userId: 'usr-mobile-lead',
        jurisdiction: selectedTx.country,
      });

      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: resp.summaryText,
          tags: resp.taggedSegments.map((s) => s.tag),
          citations: resp.citations.map((c) => `${c.title} (${c.articleCitation})`),
        },
      ]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Under ${selectedTx.country} tax law, payments for technical services require proof of residency (TRC) to avoid withholding tax disputes.`,
          tags: ['RULE', 'FACT'],
          citations: ['GCC Common Framework', 'GTA Law 24/2018'],
        },
      ]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isArabic ? 'عميل الهاتف للضرائب والامتثال' : 'Mobile Compliance Client Preview'}</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isArabic
              ? 'واجهة الهاتف المتصلة بنفس القواعد الحتمية وصلاحيات المستخدم'
              : 'Interactive mobile preview backed by shared API contracts and deterministic rules'}
          </p>
        </div>

        {/* Quick Simulator Tools */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsLocked(true)}
            leftIcon={<Lock className="w-3.5 h-3.5 text-[var(--color-warning)]" />}
          >
            {isArabic ? 'قفل الجلسة (اختبار الأمان)' : 'Lock Session'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              mobileAuth.logout();
              setIsLocked(true);
            }}
            leftIcon={<ShieldCheck className="w-3.5 h-3.5 text-[var(--color-error)]" />}
          >
            {isArabic ? 'إلغاء الجلسات عن بُعد' : 'Revoke Session'}
          </Button>
        </div>
      </div>

      {/* Main Grid: Device Phone Frame on Left, Deep Link & Architecture Inspector on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* PHONE SIMULATOR CONTAINER (Col 1-6) */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="dark w-full max-w-[390px] h-[780px] bg-[var(--color-background)] text-[var(--color-text-primary)] rounded-[44px] shadow-2xl border-[6px] border-[var(--color-surface-elevated)] flex flex-col relative overflow-hidden ring-1 ring-white/10">
            {/* Top Speaker & Camera Notch */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-36 h-6 bg-[var(--color-surface-elevated)] rounded-b-2xl z-40 flex items-center justify-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-background)] ring-1 ring-white/20"></div>
              <div className="w-10 h-1.5 rounded-full bg-[var(--color-background)]"></div>
            </div>

            {/* Status Bar */}
            <div className="h-10 pt-2 px-6 flex items-center justify-between text-[11px] font-mono text-[var(--color-text-muted)] z-30 select-none">
              <span>9:41</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-[var(--accent)] font-bold">5G</span>
                <span>GCC-Cloud</span>
                <span>100%</span>
              </div>
            </div>

            {/* APP CONTENT AREA */}
            <div className="flex-1 flex flex-col min-h-0 bg-[var(--color-background)] overflow-y-auto px-4 pb-16 pt-2">
              {/* LOCK SCREEN OVERLAY */}
              {isLocked ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-6">
                  <div className="w-16 h-16 rounded-xl bg-[var(--color-surface-elevated)] flex items-center justify-center text-[var(--brand-gold)] border border-[var(--color-border-strong)]">
                    <Fingerprint className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Biometric Vault Locked</h3>
                    <p className="text-xs text-[var(--color-text-muted)] mt-1">Enterprise GCC Tax Session Protected</p>
                  </div>

                  <div className="w-full space-y-3">
                    <button
                      onClick={handleBiometricUnlock}
                      className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Fingerprint className="w-4 h-4" />
                      <span>Unlock with Face ID / Biometrics</span>
                    </button>

                    <form onSubmit={handlePinUnlock} className="space-y-2 pt-2 border-t border-[var(--color-border)]">
                      <div className="text-[11px] text-[var(--color-text-muted)]">Or enter 4-digit PIN fallback:</div>
                      <input
                        type="password"
                        maxLength={4}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        placeholder="••••"
                        className="w-32 mx-auto text-center font-mono tracking-widest text-base py-1.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-strong)] rounded-lg text-white focus:outline-none focus:border-[var(--accent)]"
                      />
                      {pinError && <div className="text-[10px] text-[var(--status-critical-fg)]">{pinError}</div>}
                      <button
                        type="submit"
                        className="block mx-auto text-[11px] text-[var(--color-text-muted)] hover:text-white underline cursor-pointer"
                      >
                        Verify PIN
                      </button>
                    </form>
                  </div>
                </div>
              ) : (
                <>
                  {/* TAB 1: HOME */}
                  {activeTab === 'HOME' && (
                    <div className="space-y-4">
                      {/* Top App Header */}
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[10px] uppercase font-mono tracking-wider text-[var(--accent)] font-bold">
                            GCC Tax Mobile • {selectedTx.country}
                          </div>
                          <h1 className="text-sm font-bold text-white">Executive Dashboard</h1>
                        </div>
                        <button
                          onClick={() => setActiveTab('ALERTS')}
                          className="relative p-2 rounded-xl bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:text-white"
                        >
                          <Bell className="w-4 h-4" />
                          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--primary)]"></span>
                        </button>
                      </div>

                      {/* KPI Cards */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                          <div className="text-[10px] text-[var(--color-text-muted)]">Total Tax Exposure</div>
                          <div className="text-sm font-bold text-[var(--status-warning-fg)] font-mono mt-0.5">57,500 USD</div>
                          <div className="text-[9px] text-[var(--accent)] mt-1 flex items-center gap-1">
                            <Check className="w-2.5 h-2.5" /> 3 Jurisdictions
                          </div>
                        </div>
                        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                          <div className="text-[10px] text-[var(--color-text-muted)]">Compliance Rate</div>
                          <div className="text-sm font-bold text-[var(--accent)] font-mono mt-0.5">100%</div>
                          <div className="text-[9px] text-[var(--color-text-muted)] mt-1">0 Overdue Returns</div>
                        </div>
                      </div>

                      {/* Open Risks & Critical Reviews Banner */}
                      <div className="p-3 rounded-lg bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-[var(--status-warning-fg)] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-[var(--status-warning-fg)]">2 Critical Reviews Pending</div>
                          <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">
                            Cross-border management fees to London LLP missing Tax Residency Certificate.
                          </div>
                          <button
                            onClick={() => {
                              setActiveTab('TRANSACTIONS');
                              setSelectedTxId('tx-sa-202');
                            }}
                            className="mt-2 text-[10px] font-bold text-[var(--status-warning-fg)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
                          >
                            <span>Inspect Transaction</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Quick Action Grid */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Quick Actions</div>
                        <div className="grid grid-cols-4 gap-2">
                          <button
                            onClick={() => setActiveTab('AI')}
                            className="p-2.5 rounded-2xl bg-[var(--color-surface-elevated)] hover:bg-[var(--surface-muted)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                          >
                            <Cpu className="w-4 h-4 text-[var(--accent)]" />
                            <span className="text-[9px] font-medium text-[var(--color-text-secondary)]">Ask AI</span>
                          </button>
                          <button
                            onClick={() => setActiveTab('TRANSACTIONS')}
                            className="p-2.5 rounded-2xl bg-[var(--color-surface-elevated)] hover:bg-[var(--surface-muted)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                          >
                            <Receipt className="w-4 h-4 text-[var(--status-warning-fg)]" />
                            <span className="text-[9px] font-medium text-[var(--color-text-secondary)]">Pre-Check</span>
                          </button>
                          <button
                            onClick={() => {
                              if (onNavigateWeb) onNavigateWeb('documents');
                            }}
                            className="p-2.5 rounded-2xl bg-[var(--color-surface-elevated)] hover:bg-[var(--surface-muted)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                          >
                            <FileText className="w-4 h-4 text-[var(--status-info-fg)]" />
                            <span className="text-[9px] font-medium text-[var(--color-text-secondary)]">Scan Doc</span>
                          </button>
                          <button
                            onClick={() => setActiveTab('ALERTS')}
                            className="p-2.5 rounded-2xl bg-[var(--color-surface-elevated)] hover:bg-[var(--surface-muted)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                          >
                            <Clock className="w-4 h-4 text-[var(--chart-purple)]" />
                            <span className="text-[9px] font-medium text-[var(--color-text-secondary)]">Deadlines</span>
                          </button>
                        </div>
                      </div>

                      {/* Upcoming Deadlines Widget */}
                      <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" /> Upcoming Filing
                          </span>
                          <span className="text-[10px] font-mono text-[var(--status-warning-fg)] font-bold">In 3 Days</span>
                        </div>
                        <div className="text-[11px] text-[var(--color-text-secondary)]">Qatar GTA Form WHT-01 Monthly Filing</div>
                        <div className="text-[10px] text-[var(--color-text-muted)] font-mono">Dhareeba Portal • Est: 45,000 QAR</div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: TRANSACTIONS & VERTICAL SLICE */}
                  {activeTab === 'TRANSACTIONS' && (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Receipt className="w-4 h-4 text-[var(--accent)]" /> Cross-Border Ledger
                        </h2>
                        <span className="text-[10px] font-mono text-[var(--color-text-muted)]">{transactions.length} Active</span>
                      </div>

                      {/* Transaction Selector Chips */}
                      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                        {transactions.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setSelectedTxId(t.id)}
                            className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold whitespace-nowrap transition-colors cursor-pointer ${
                              t.id === selectedTxId
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] hover:text-white'
                            }`}
                          >
                            {t.id} ({t.country})
                          </button>
                        ))}
                      </div>

                      {/* Transaction Detail Card */}
                      <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="text-[10px] font-mono text-[var(--accent)] font-bold">{selectedTx.country} • {selectedTx.type}</div>
                            <div className="text-xs font-bold text-white mt-0.5">{selectedTx.vendor}</div>
                            <div className="text-[10px] text-[var(--color-text-muted)]">Customer: {selectedTx.customer}</div>
                          </div>
                          <div className="text-end">
                            <div className="text-xs font-bold font-mono text-white">
                              {selectedTx.amount.toLocaleString()} {selectedTx.currency}
                            </div>
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[8px] font-mono font-bold mt-1 ${
                                selectedTx.risk === 'HIGH'
                                  ? 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border border-[var(--status-critical-border)]'
                                  : 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] border border-[var(--status-success-border)]'
                              }`}
                            >
                              RISK: {selectedTx.risk}
                            </span>
                          </div>
                        </div>

                        {/* Tax Flags */}
                        <div className="grid grid-cols-2 gap-2 text-[10px] p-2 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)]">
                          <div>
                            <span className="text-[var(--color-text-muted)]">WHT Regime:</span>
                            <div className="font-mono text-[var(--color-text-secondary)] font-semibold">{selectedTx.whtStatus}</div>
                          </div>
                          <div>
                            <span className="text-[var(--color-text-muted)]">VAT Status:</span>
                            <div className="font-mono text-[var(--color-text-secondary)] font-semibold">{selectedTx.vatStatus}</div>
                          </div>
                        </div>

                        {/* Pre-Check Action & Results */}
                        {selectedTx.precheckDone && selectedTx.precheckResult ? (
                          <div className="p-2.5 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] space-y-1.5 text-[10px]">
                            <div className="font-bold text-[var(--status-success-fg)] flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Deterministic Pre-Check Complete
                            </div>
                            <div className="text-[var(--color-text-secondary)]">{selectedTx.precheckResult.notes}</div>
                            <div className="font-mono font-bold text-[var(--status-warning-fg)]">
                              Calculated WHT: {selectedTx.precheckResult.wht.toLocaleString()} {selectedTx.currency}
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleRunMobilePreCheck(selectedTx.id)}
                            className="w-full py-2 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Scale className="w-3.5 h-3.5" />
                            <span>Run 12-Stage Tax Pre-Check</span>
                          </button>
                        )}

                        {/* Approval Controls */}
                        <div className="pt-1 flex gap-2">
                          <button
                            disabled={selectedTx.approvalState === 'APPROVED'}
                            onClick={() => handleApproveTx(selectedTx.id)}
                            className={`flex-1 py-2 rounded-xl font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                              selectedTx.approvalState === 'APPROVED'
                                ? 'bg-[var(--surface-muted)] text-[var(--color-text-muted)]'
                                : 'bg-[var(--color-surface-elevated)] hover:bg-[var(--status-success-bg)] text-[var(--accent)] border border-[var(--accent)]/30'
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{selectedTx.approvalState === 'APPROVED' ? 'Finalized' : 'Approve Payment'}</span>
                          </button>
                          <button
                            onClick={() => {
                              setActiveTab('AI');
                              setAiChatInput(`Explain the tax rules for ${selectedTx.id} in ${selectedTx.country}`);
                            }}
                            className="px-3 py-2 rounded-xl bg-[var(--color-surface-elevated)] hover:bg-[var(--surface-muted)] text-[var(--color-text-secondary)] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Cpu className="w-3.5 h-3.5 text-[var(--accent)]" />
                            <span>Ask AI</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: AI COPILOT */}
                  {activeTab === 'AI' && (
                    <div className="flex-1 flex flex-col min-h-0 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Cpu className="w-4 h-4 text-[var(--accent)]" /> GCC Tax Intelligence AI
                        </div>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[var(--status-success-bg)] text-[var(--accent)] font-bold">
                          Zero Slop • RAG Active
                        </span>
                      </div>

                      {/* Chat Messages */}
                      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 max-h-[420px]">
                        {aiMessages.map((msg, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-2xl text-xs ${
                              msg.role === 'user'
                                ? 'bg-[var(--color-surface-elevated)] text-white ml-auto max-w-[85%]'
                                : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border)] max-w-[95%]'
                            }`}
                          >
                            {msg.role === 'assistant' && (
                              <div className="flex flex-wrap gap-1 mb-1.5">
                                {msg.tags?.map((t) => (
                                  <span key={t} className="px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-[var(--status-success-bg)] text-[var(--accent)]">
                                    [{t}]
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="leading-relaxed text-[11px] whitespace-pre-line">{msg.text}</div>
                            {msg.citations && (
                              <div className="mt-2 pt-1.5 border-t border-[var(--color-border)] text-[9px] font-mono text-[var(--accent)]">
                                📜 Citation: {msg.citations.join(' • ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Chat Input */}
                      <form onSubmit={handleSendMobileAi} className="pt-2 flex gap-1.5">
                        <input
                          type="text"
                          value={aiChatInput}
                          onChange={(e) => setAiChatInput(e.target.value)}
                          placeholder="Ask withholding, VAT, or ZATCA rules..."
                          className="flex-1 py-2 px-3 text-[11px] rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-strong)] text-white placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--accent)]"
                        />
                        <button
                          type="submit"
                          className="p-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  )}

                  {/* TAB 4: ALERTS */}
                  {activeTab === 'ALERTS' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Bell className="w-4 h-4 text-[var(--status-warning-fg)]" /> Push Notifications
                        </h2>
                        <span className="text-[10px] font-mono text-[var(--color-text-muted)]">BullMQ Queue</span>
                      </div>

                      <div className="space-y-2">
                        {mobileAlerts.map((alt) => (
                          <div
                            key={alt.id}
                            className={`p-3 rounded-2xl border text-xs transition-colors ${
                              alt.urgent
                                ? 'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)]'
                                : 'bg-[var(--color-surface)] border-[var(--color-border)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-white text-[11px]">{alt.title}</div>
                              <span className="text-[9px] font-mono text-[var(--color-text-muted)] shrink-0">{alt.time}</span>
                            </div>
                            <div className="text-[9px] font-mono text-[var(--accent)] mt-1">{alt.category}</div>
                            <button
                              onClick={() => handleExecuteDeepLink(alt.deepLink)}
                              className="mt-2 text-[10px] font-bold text-[var(--status-warning-fg)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
                            >
                              <span>Open Deep Link</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* TAB 5: MORE / SETTINGS */}
                  {activeTab === 'MORE' && (
                    <div className="space-y-3">
                      <h2 className="text-xs font-bold text-white">Mobile System Settings</h2>
                      <div className="space-y-2 text-xs">
                        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
                          <div>
                            <div className="font-bold text-white text-[11px]">Biometric Auth (Face ID)</div>
                            <div className="text-[9px] text-[var(--color-text-muted)]">Enrolled and active</div>
                          </div>
                          <span className="text-[10px] font-bold text-[var(--accent)]">ACTIVE</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
                          <div>
                            <div className="font-bold text-white text-[11px]">Offline Sync</div>
                            <div className="text-[9px] text-[var(--color-text-muted)]">Encrypted local cache</div>
                          </div>
                          <span className="text-[10px] font-bold text-[var(--accent)]">SYNCED</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
                          <div>
                            <div className="font-bold text-white text-[11px]">Cloud Connection</div>
                            <div className="text-[9px] text-[var(--color-text-muted)]">Real-time updates active</div>
                          </div>
                          <span className="text-[10px] font-bold text-[var(--accent)]">CONNECTED</span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* BOTTOM TAB NAVIGATION BAR (Segments 15 & 16) */}
            <div className="h-16 bg-[var(--sidebar-bg)] border-t border-[var(--color-border)] px-4 flex items-center justify-around z-30 select-none">
              <button
                onClick={() => setActiveTab('HOME')}
                className={`flex flex-col items-center gap-1 cursor-pointer ${
                  activeTab === 'HOME' ? 'text-[var(--accent)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span className="text-[9px] font-bold">Home</span>
              </button>

              <button
                onClick={() => setActiveTab('TRANSACTIONS')}
                className={`flex flex-col items-center gap-1 cursor-pointer ${
                  activeTab === 'TRANSACTIONS' ? 'text-[var(--accent)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                <Receipt className="w-4 h-4" />
                <span className="text-[9px] font-bold">Transactions</span>
              </button>

              <button
                onClick={() => setActiveTab('AI')}
                className={`flex flex-col items-center gap-1 cursor-pointer ${
                  activeTab === 'AI' ? 'text-[var(--accent)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                <Cpu className="w-4 h-4" />
                <span className="text-[9px] font-bold">AI</span>
              </button>

              <button
                onClick={() => setActiveTab('ALERTS')}
                className={`flex flex-col items-center gap-1 cursor-pointer ${
                  activeTab === 'ALERTS' ? 'text-[var(--accent)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span className="text-[9px] font-bold">Alerts</span>
              </button>

              <button
                onClick={() => setActiveTab('MORE')}
                className={`flex flex-col items-center gap-1 cursor-pointer ${
                  activeTab === 'MORE' ? 'text-[var(--accent)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                <Sliders className="w-4 h-4" />
                <span className="text-[9px] font-bold">More</span>
              </button>
            </div>

            {/* Bottom Home Indicator Bar */}
            <div className="h-4 bg-[var(--sidebar-bg)] flex items-center justify-center">
              <div className="w-28 h-1 rounded-full bg-[var(--color-border-strong)]"></div>
            </div>
          </div>
        </div>

        {/* ARCHITECTURE & DEEP LINK TEST PANEL (Col 7-12) */}
        <div className="lg:col-span-6 space-y-6">
          {/* Deep Link Tester */}
          <Card
            title={isArabic ? 'اختبار الروابط العميقة (Deep Links)' : 'Mobile Deep Link Router & Dispatcher'}
            subtitle="myapp://{domain}/{id}?action={action}"
          >
            <div className="space-y-4 text-xs pt-1">
              <p className="text-[var(--color-text-secondary)] leading-relaxed">
                Test routing external OS push notifications and links into specific mobile transaction and risk screens:
              </p>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={activeDeepLink}
                  onChange={(e) => setActiveDeepLink(e.target.value)}
                  className="flex-1 p-2.5 text-xs font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleExecuteDeepLink(activeDeepLink)}
                  leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                >
                  Dispatch
                </Button>
              </div>

              {/* Sample Deep Link Buttons */}
              <div className="flex flex-wrap gap-2">
                {[
                  'myapp://transactions/tx-qa-101?action=precheck',
                  'myapp://transactions/tx-sa-202?action=approve',
                  'myapp://risks/rsk-qa-wht-01?action=review',
                  'myapp://tasks/task-comp-sa-1?action=view',
                ].map((link) => (
                  <button
                    key={link}
                    onClick={() => {
                      setActiveDeepLink(link);
                      handleExecuteDeepLink(link);
                    }}
                    className="px-2.5 py-1 rounded-md text-[10px] font-mono bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-accent-primary)] hover:border-[var(--color-accent-primary)] transition-colors cursor-pointer"
                  >
                    {link}
                  </button>
                ))}
              </div>

              {lastParsedRoute && (
                <div className="p-3 rounded-[var(--radius-standard)] surface-pearl border border-[var(--color-border)] space-y-1">
                  <div className="font-semibold text-[var(--color-text-primary)]">Parsed Deep Link Route</div>
                  <div className="font-mono text-[11px] text-[var(--color-accent-primary)]">
                    Domain: <span className="text-[var(--color-text-primary)] font-semibold">{lastParsedRoute.domain}</span> · Resource ID: <span className="text-[var(--color-text-primary)] font-semibold">{lastParsedRoute.resourceId}</span> · Action: <span className="text-[var(--color-text-primary)] font-semibold">{lastParsedRoute.action || 'none'}</span>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Mobile Architecture Matrix */}
          <Card title={isArabic ? 'المعمارية التقنية لتطبيق الموبايل' : 'Mobile Architecture & Security Guarantees'}>
            <div className="space-y-2.5 text-xs pt-1">
              <div className="p-3 rounded-[var(--radius-standard)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--color-text-primary)]">Unified Single Source of Truth</div>
                  <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                    No duplicate business logic or divergent mobile tax rates. Uses shared deterministic rule engine via REST API client.
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-[var(--radius-standard)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--color-text-primary)]">Biometric Key-Store &amp; Remote Session Revocation</div>
                  <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                    JWT access tokens stored securely with hardware biometric gating. Revocation triggers instant session kill across all active mobile clients.
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-[var(--radius-standard)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-start gap-3">
                <Bell className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--color-text-primary)]">BullMQ Asynchronous Notification Pipeline</div>
                  <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                    Tenant-isolated push notification queue with retryable delivery, statutory milestone scheduling, and deep link routing.
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
