import React, { useState, useMemo, useEffect } from 'react';
import {
  TableProperties,
  Search,
  Plus,
  Download,
  Clock,
  DollarSign,
  Scale,
  Layers,
  X,
  Copy,
  Check,
  Building2,
  Coins,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { StatusBadge } from '../../../packages/design-system/src/components/StatusBadge';
import { Button } from '../../../packages/design-system/src/components/Button';
import { TransactionService } from '../../../packages/transaction-engine/src/services/TransactionService';
import {
  Transaction,
  TransactionType,
  RiskLevel,
  ApprovalStatus,
} from '../../../packages/transaction-engine/src/types';
import { OrganizationTenant, AppRoute } from '../../types/navigation';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';
import { GCCCountry } from '../../types/architecture';
import { CountryFlagIcon } from '../country';

interface TransactionsViewProps {
  currentOrg: OrganizationTenant;
  entities: LegalEntity[];
  selectedEntity: LegalEntity | null;
  selectedCountry?: GCCCountry | 'ALL';
  currentLang: Language;
  onNavigate: (route: AppRoute) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  currentOrg,
  entities,
  selectedEntity,
  currentLang,
  onNavigate,
}) => {
  const isArabic = currentLang === 'ar';
  const { workspace, formatMoney, can, isAuthenticated, authUser, apiFetch } = useWorkspace();
  const txService = useMemo(() => new TransactionService(), []);
  const isReadOnlyRole = authUser?.role === 'AUDITOR' || authUser?.role === 'CLIENT_USER';

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<TransactionType | 'ALL'>('ALL');
  const [selectedCountryFilter, setSelectedCountryFilter] = useState<string>(
    workspace.jurisdictionCode === 'ALL' ? 'ALL' : workspace.jurisdictionCode
  );
  const [txFeedback, setTxFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [liveTransactions, setLiveTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    setSelectedCountryFilter(workspace.jurisdictionCode === 'ALL' ? 'ALL' : workspace.jurisdictionCode);
  }, [workspace.jurisdictionCode]);

  const [selectedRisk, setSelectedRisk] = useState<RiskLevel | 'ALL'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<ApprovalStatus | 'ALL'>('ALL');
  const [relatedPartyOnly, setRelatedPartyOnly] = useState<boolean>(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Fetch live persisted SQLite transactions when authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setLiveTransactions([]);
      return;
    }
    let active = true;
    apiFetch('/api/v1/e2e/transactions')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active || !Array.isArray(body?.data)) return;
        const mapped: Transaction[] = body.data.map((r: any) => {
          const cur = r.currency || 'AED';
          const dec = cur === 'BHD' || cur === 'KWD' || cur === 'OMR' ? 3 : 2;
          const div = Math.pow(10, dec);
          const net = Number(r.net_minor || 0) / div;
          const taxAmt = Number(r.vat_minor || 0) / div;
          const whtAmt = Number(r.wht_minor || 0) / div;
          return {
            id: r.id,
            tenantId: r.tenant_id,
            companyId: r.company_id || '',
            legalEntityId: r.legal_entity_id,
            transactionType: (String(r.category || 'services').toLowerCase().includes('royalt')
              ? 'royalties'
              : String(r.category || 'services').toLowerCase().includes('manage')
                ? 'management_fees'
                : 'services') as TransactionType,
            date: r.transaction_date || String(r.created_at || '').slice(0, 10),
            description: r.description || r.reference || 'Persisted transaction',
            transactionCurrency: cur,
            transactionAmount: net,
            functionalCurrency: cur,
            functionalAmount: net,
            baseCurrency: cur,
            baseAmount: net,
            exchangeRateUsed: Number(r.fx_rate || 1),
            vendor: r.direction === 'INBOUND' ? r.counterparty_name : undefined,
            customer: r.direction === 'OUTBOUND' ? r.counterparty_name : undefined,
            country: r.counterparty_country || 'AE',
            isRelatedParty: Boolean(r.is_related_party),
            relationType: r.is_related_party ? 'SISTER' : 'NONE',
            contractReference: r.reference || '',
            invoiceReference: r.invoice_id || r.reference || '',
            approvalStatus: (r.status === 'POSTED'
              ? 'APPROVED'
              : r.status === 'PENDING_APPROVAL'
                ? 'PENDING_REVIEW'
                : 'DRAFT') as ApprovalStatus,
            currencyInfo: {
              isoCode: cur,
              symbol: cur,
              decimals: dec,
            } as any,
            lines: [],
            vatStatus: {
              applicable: taxAmt > 0,
              vatAmount: taxAmt,
              rate: net > 0 ? Math.round((taxAmt / net) * 10000) / 100 : 0,
              treatment: r.tax_treatment || 'STANDARD',
            } as any,
            taxStatus: {
              calculated: taxAmt > 0,
              vatAmount: taxAmt,
              effectiveVatRate: net > 0 ? Math.round((taxAmt / net) * 10000) / 100 : 0,
            } as any,
            whtStatus: {
              applicable: whtAmt > 0,
              withheldAmount: whtAmt,
              rate: net > 0 ? Math.round((whtAmt / net) * 10000) / 100 : 0,
            } as any,
            riskStatus: {
              level: (r.risk_level || 'LOW') as RiskLevel,
              score: r.risk_level === 'CRITICAL' ? 95 : r.risk_level === 'HIGH' ? 75 : r.risk_level === 'MEDIUM' ? 45 : 15,
              flags: [],
            } as any,
            auditTrail: [],
            auditHash: r.integrity_hash || '',
          } as unknown as Transaction;
        });
        setLiveTransactions(mapped);
      })
      .catch(() => {
        if (active) setLiveTransactions([]);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, apiFetch, refreshKey]);

  // Selected Transaction for Inspection & Audit
  const [inspectedTx, setInspectedTx] = useState<Transaction | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  // New Transaction Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTxEntityId, setNewTxEntityId] = useState(selectedEntity?.id || entities[0]?.id || 'e0000000-0000-0000-0000-000000000001');
  const [newTxType, setNewTxType] = useState<TransactionType>('services');
  const [newTxDescription, setNewTxDescription] = useState('Enterprise Cloud Infrastructure & Architecture Consulting');
  const [newTxCurrency, setNewTxCurrency] = useState<string>('USD');
  const [newTxAmount, setNewTxAmount] = useState(100000);
  const [newTxVendor, setNewTxVendor] = useState('AWS EMEA SARL');
  const [newTxCustomer, setNewTxCustomer] = useState('');
  const [newTxCountry, setNewTxCountry] = useState(
    workspace.jurisdictionCode === 'ALL' ? 'AE' : workspace.jurisdictionCode
  );
  const [newTxIsRelatedParty, setNewTxIsRelatedParty] = useState(false);
  const [newTxRelationType, setNewTxRelationType] = useState<'PARENT' | 'SUBSIDIARY' | 'SISTER' | 'ASSOCIATE' | 'NONE'>('NONE');
  const [newTxContractRef, setNewTxContractRef] = useState('CTR-2026-CLOUD-01');
  const [newTxInvoiceRef, setNewTxInvoiceRef] = useState('INV-2026-AWS-9041');

  // Query transactions with authoritative scope
  const transactionsList = useMemo(() => {
    if (isAuthenticated) {
      const q = searchQuery.trim().toLowerCase();
      const filtered = liveTransactions.filter((tx) => {
        if (selectedEntity?.id && tx.legalEntityId !== selectedEntity.id) return false;
        if (selectedType !== 'ALL' && tx.transactionType !== selectedType) return false;
        if (selectedCountryFilter !== 'ALL' && tx.country !== selectedCountryFilter) return false;
        if (relatedPartyOnly && !tx.isRelatedParty) return false;
        if (selectedRisk !== 'ALL' && tx.riskStatus.level !== selectedRisk) return false;
        if (selectedStatus !== 'ALL' && tx.approvalStatus !== selectedStatus) return false;
        if (q) {
          return (
            tx.id.toLowerCase().includes(q) ||
            (tx.description || '').toLowerCase().includes(q) ||
            (tx.vendor || '').toLowerCase().includes(q) ||
            (tx.customer || '').toLowerCase().includes(q)
          );
        }
        return true;
      });
      return { data: filtered, total: filtered.length };
    }
    return txService.listTransactions({
      tenantId: workspace.tenantId,
      legalEntityId: selectedEntity?.id,
      transactionType: selectedType,
      country: selectedCountryFilter !== 'ALL' ? selectedCountryFilter : undefined,
      isRelatedParty: relatedPartyOnly ? true : undefined,
      riskLevel: selectedRisk,
      approvalStatus: selectedStatus,
      search: searchQuery,
      limit: 50,
    });
  }, [
    isAuthenticated,
    liveTransactions,
    txService,
    workspace.tenantId,
    selectedEntity?.id,
    selectedType,
    selectedCountryFilter,
    relatedPartyOnly,
    selectedRisk,
    selectedStatus,
    searchQuery,
    refreshKey,
  ]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      txService.createTransaction({
        tenantId: workspace.tenantId,
        companyId: 'c0000000-0000-0000-0000-000000000001',
        legalEntityId: newTxEntityId,
        transactionType: newTxType,
        date: new Date().toISOString().split('T')[0],
        description: newTxDescription,
        transactionCurrency: newTxCurrency,
        transactionAmount: newTxAmount,
        baseCurrency: workspace.reportingCurrency.isoCode,
        vendor: newTxVendor || undefined,
        customer: newTxCustomer || undefined,
        country: newTxCountry,
        isRelatedParty: newTxIsRelatedParty,
        relationType: newTxRelationType,
        contractReference: newTxContractRef,
        invoiceReference: newTxInvoiceRef,
      });

      setShowCreateModal(false);
      setRefreshKey((prev) => prev + 1);
      setTxFeedback({ type: 'ok', text: isArabic ? 'تم إنشاء المعاملة بنجاح' : 'Transaction recorded.' });
    } catch (err: any) {
      setTxFeedback({ type: 'err', text: err?.message || 'Failed to create transaction' });
    }
  };

  const handleApprove = (txId: string) => {
    if (isAuthenticated) {
      setTxFeedback({ type: 'err', text: isArabic ? 'استخدم مسار الاعتمادات المباشر (/workflows) لاعتماد المعاملات المحفوظة.' : 'Use the Live Approvals queue (/workflows) to approve persisted transactions under server-side SoD.' });
      return;
    }
    try {
      txService.approveTransaction(txId, 'usr-00000000-0000-0000-0000-000000000001', workspace.role);
      setRefreshKey((prev) => prev + 1);
      if (inspectedTx && inspectedTx.id === txId) {
        setInspectedTx(txService.getTransaction(workspace.tenantId, txId) || null);
      }
    } catch (err: any) {
      setTxFeedback({ type: 'err', text: err?.message || 'Approval failed' });
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  // Calculate aggregated volume metrics in active reporting currency
  const totalVolumeInReporting = useMemo(() => {
    return transactionsList.data.reduce((sum, tx) => sum + tx.baseAmount, 0);
  }, [transactionsList.data]);

  const totalWhtInReporting = useMemo(() => {
    return transactionsList.data.reduce((sum, tx) => sum + (tx.whtStatus.withheldAmount || 0), 0);
  }, [transactionsList.data]);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--color-text-primary)]">
              {isArabic ? 'سجل المعاملات والقيود الضريبية المتعددة العملات' : 'Multi-Currency Transaction Ledger & Tax Audit Trail'}
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
              {workspace.defaultCurrency.isoCode}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1 font-sans">
            {isArabic
              ? 'تتبع العمليات المالية، أسعار الصرف المركزية، وفحص الضرائب الحتمي'
              : 'Multi-currency ledger with central bank exchange pegs and deterministic rule engine validation'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="compact"
            onClick={() => onNavigate?.('tax-precheck')}
            leftIcon={<Scale className="w-3.5 h-3.5" />}
          >
            {isArabic ? 'الفحص المسبق (12 مرحلة)' : 'Run 12-Stage Pre-Check'}
          </Button>

          {can('transaction.create') && !isAuthenticated && !isReadOnlyRole && (
            <Button
              variant="primary"
              size="compact"
              onClick={() => setShowCreateModal(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              {isArabic ? 'إدخال معاملة جديدة' : 'New Transaction'}
            </Button>
          )}
        </div>
      </div>

      {txFeedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2 rounded-lg border text-xs ${
            txFeedback.type === 'ok'
              ? 'border-[var(--color-success)]/40 text-[var(--color-success)] bg-[var(--color-surface)]'
              : 'border-[var(--color-error)]/40 text-[var(--color-error)] bg-[var(--color-surface)]'
          }`}
        >
          <span>{txFeedback.text}</span>
          <button type="button" onClick={() => setTxFeedback(null)} className="underline cursor-pointer">
            {isArabic ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* KPI Stats Row (Section 26 & 27 No Hardcoded SAR) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {isArabic ? 'إجمالي المعاملات المسجلة' : 'Recorded Ledger Entries'}
            </span>
            <TableProperties className="w-4 h-4 text-[var(--color-accent-primary)]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[var(--color-text-primary)] mt-2">
            {transactionsList.total}
          </div>
          <div className="text-[10px] text-[var(--color-text-muted)] mt-1">
            {isArabic ? 'الولاية الحالية: ' : 'Active Jurisdiction: '}
            <span className="font-semibold text-[var(--color-text-primary)]">{workspace.jurisdictionName}</span>
          </div>
        </div>

        <div className="p-4.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {isArabic ? 'إجمالي حجم المعاملات' : 'Consolidated Ledger Volume'}
            </span>
            <Layers className="w-4 h-4 text-[var(--color-accent-secondary)]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[var(--color-text-primary)] mt-2">
            {formatMoney(totalVolumeInReporting, workspace.reportingCurrency.isoCode)}
          </div>
          <div className="text-[10px] text-[var(--color-success)] font-medium mt-1">
            {isArabic ? 'معادل العملة الرسمية المعتمدة' : 'Normalized reporting equivalent'}
          </div>
        </div>

        <div className="p-4.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {isArabic ? 'الاستقطاع الضريبي الواجب سداده' : 'WHT Withholding Remittances'}
            </span>
            <DollarSign className="w-4 h-4 text-[var(--color-success)]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[var(--color-text-primary)] mt-2">
            {formatMoney(totalWhtInReporting, workspace.defaultCurrency.isoCode)}
          </div>
          <div className="text-[10px] text-[var(--color-text-muted)] mt-1">
            {isArabic ? 'مشمول باتفاقيات الازدواج الضريبي DTAA' : 'DTAA relief applied deterministically'}
          </div>
        </div>

        <div className="p-4.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {isArabic ? 'المعاملات المعلقة للموافقة الثنائية' : 'Pending Dual-Authorizations'}
            </span>
            <Clock className="w-4 h-4 text-[var(--color-accent-secondary)]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[var(--color-accent-secondary)] mt-2">
            {transactionsList.data.filter((t) => t.approvalStatus === 'PENDING_REVIEW' || t.approvalStatus === 'UNDER_REVIEW').length}
          </div>
          <div className="text-[10px] text-[var(--color-accent-secondary)] font-medium mt-1">
            {isArabic ? `الصلاحية الحالية: ${workspace.role}` : `Role: ${workspace.role}`}
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* Search */}
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={isArabic ? 'بحث بالمرجع، الطرف، الوصف...' : 'Search ref, vendor, description...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full ps-8 pe-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] font-sans"
            />
          </div>

          {/* Transaction Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] cursor-pointer"
          >
            <option value="ALL">{isArabic ? 'جميع أنواع المعاملات' : 'All Transaction Types'}</option>
            <option value="services">Services</option>
            <option value="royalties">Royalties & IP</option>
            <option value="management_fees">Management Fees</option>
            <option value="commercial_goods">Commercial Goods</option>
            <option value="imports">Cross-Border Imports</option>
            <option value="intercompany">Intercompany (TP)</option>
          </select>

          {/* Risk Level Filter */}
          <select
            value={selectedRisk}
            onChange={(e) => setSelectedRisk(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] cursor-pointer"
          >
            <option value="ALL">{isArabic ? 'جميع مستويات المخاطر' : 'All Risk Tiers'}</option>
            <option value="LOW">Low Risk</option>
            <option value="MEDIUM">Medium Risk</option>
            <option value="HIGH">High Exposure</option>
            <option value="CRITICAL">Critical Flag</option>
          </select>
        </div>

        {/* Checkbox for Related Party */}
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={relatedPartyOnly}
            onChange={(e) => setRelatedPartyOnly(e.target.checked)}
            className="rounded border-[var(--color-border)] text-[var(--color-accent-primary)] focus:ring-[var(--color-accent-primary)]"
          />
          <span>{isArabic ? 'أطراف مرتبطة فقط (TP)' : 'Related Party Only (TP)'}</span>
        </label>
      </div>

      {/* Main Transactions Table */}
      <Card
        title={isArabic ? 'سجل العمليات والقيود' : 'Transactions'}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs border-collapse">
            <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
              <tr>
                <th className="py-2.5 px-3 font-semibold text-start text-[11px] uppercase tracking-wider">{isArabic ? 'معرف المعاملة' : 'Transaction ID'}</th>
                <th className="py-2.5 px-3 font-semibold text-start text-[11px] uppercase tracking-wider">{isArabic ? 'التاريخ والدولة' : 'Date & State'}</th>
                <th className="py-2.5 px-3 font-semibold text-start text-[11px] uppercase tracking-wider">{isArabic ? 'النوع والطرف' : 'Type & Nature'}</th>
                <th className="py-2.5 px-3 font-semibold text-start text-[11px] uppercase tracking-wider">{isArabic ? 'الطرف المقابل' : 'Counterparty'}</th>
                <th className="py-2.5 px-3 font-semibold text-end text-[11px] uppercase tracking-wider">{isArabic ? 'العملة الأصلية' : 'Original Currency'}</th>
                <th className="py-2.5 px-3 font-semibold text-end text-[11px] uppercase tracking-wider">{isArabic ? 'المعادل الوظيفي' : 'Functional Currency'}</th>
                <th className="py-2.5 px-3 font-semibold text-center text-[11px] uppercase tracking-wider">{isArabic ? 'المخاطر' : 'Risk'}</th>
                <th className="py-2.5 px-3 font-semibold text-center text-[11px] uppercase tracking-wider">{isArabic ? 'الحالة والاعتماد' : 'Status'}</th>
                <th className="py-2.5 px-3 font-semibold text-end text-[11px] uppercase tracking-wider">{isArabic ? 'الإجراء' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/50 text-[var(--color-text-primary)]">
              {transactionsList.data.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                    {isArabic ? 'لم يتم العثور على معاملات مطابقة لمعايير البحث' : 'No transactions match the selected filter criteria'}
                  </td>
                </tr>
              ) : (
                transactionsList.data.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[var(--color-surface-elevated)]/50 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-[var(--color-text-primary)]">
                      <button
                        onClick={() => setInspectedTx(tx)}
                        className="text-[var(--color-accent-primary)] hover:underline font-mono cursor-pointer"
                      >
                        {tx.id}
                      </button>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 font-medium">
                        <CountryFlagIcon code={tx.country} size="xs" />
                        <span className="font-mono text-[var(--color-text-secondary)]">{tx.date}</span>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="capitalize font-semibold text-[var(--color-text-primary)]">
                          {tx.transactionType.replace('_', ' ')}
                        </span>
                        {tx.isRelatedParty && (
                          <span className="px-1.5 py-0.2 rounded-md text-[9px] font-mono font-bold bg-[var(--color-accent-secondary)]/15 text-[var(--color-accent-secondary)] border border-[var(--color-accent-secondary)]/30">
                            TP
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[170px] mt-0.5">
                        {tx.description}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-medium text-[var(--color-text-primary)] truncate max-w-[150px]">
                        {tx.vendor || tx.customer || 'Internal Branch'}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--color-text-muted)]">
                        {tx.invoiceReference}
                      </div>
                    </td>

                    {/* Section 20 & 21: Original Transaction Amount (Never Overwritten!) */}
                    <td className="py-3 px-3 text-end font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                      <span className="text-[10px] text-[var(--color-text-muted)] me-1">{tx.transactionCurrency}</span>
                      {tx.transactionAmount.toLocaleString()}
                    </td>

                    {/* Section 22: Functional Entity Currency */}
                    <td className="py-3 px-3 text-end font-mono font-bold text-[var(--color-accent-primary)] tabular-nums">
                      <span className="text-[10px] text-[var(--color-text-muted)] me-1">{tx.functionalCurrency}</span>
                      {tx.functionalAmount.toLocaleString()}
                      <div className="text-[9px] font-mono text-[var(--color-text-muted)]">
                        Base: {tx.baseCurrency} {tx.baseAmount.toLocaleString()}
                      </div>
                    </td>

                    {/* Risk Badge */}
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-md font-mono ${
                          tx.riskStatus.level === 'LOW'
                            ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]'
                            : tx.riskStatus.level === 'MEDIUM'
                            ? 'bg-[var(--color-accent-secondary)]/10 text-[var(--color-accent-secondary)]'
                            : 'bg-[var(--color-error)]/10 text-[var(--color-error)]'
                        }`}
                      >
                        {tx.riskStatus.level}
                      </span>
                    </td>

                    {/* Approval Status */}
                    <td className="py-3 px-3 text-center">
                      {tx.approvalStatus === 'APPROVED' ? (
                        <StatusBadge status="approved" size="sm" />
                      ) : (
                        <StatusBadge status="pending" label="REVIEW" size="sm" />
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-3 px-3 text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        {tx.approvalStatus === 'PENDING_REVIEW' && can('transaction.approve') && (
                          <button
                            type="button"
                            onClick={() => handleApprove(tx.id)}
                            className="px-2 py-1 bg-[var(--color-success)] text-white rounded-md text-[10px] font-bold hover:opacity-90 shadow-2xs cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate?.('tax-precheck')}
                          title="Run 12-Stage Tax Pre-Check"
                          className="px-2 py-1 rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] hover:bg-[var(--color-accent-primary)]/20 text-[10px] font-semibold border border-[var(--color-accent-primary)]/20 flex items-center gap-1 cursor-pointer"
                        >
                          <Scale className="w-3 h-3" /> Pre-Check
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectedTx(tx)}
                          className="px-2 py-1 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] text-[10px] cursor-pointer"
                        >
                          Audit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Transaction Inspection & Cryptographic Audit Modal */}
      {inspectedTx && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-lg max-w-2xl w-full p-5 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-2">
                <CountryFlagIcon code={inspectedTx.country} size="md" />
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-primary)] font-mono">
                    {inspectedTx.id}
                  </h3>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {inspectedTx.description}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectedTx(null)}
                className="p-1 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-[var(--color-surface-elevated)] rounded-xl">
                <div>
                  <span className="text-[10px] text-[var(--color-text-muted)] uppercase block">Transaction Currency</span>
                  <span className="font-mono font-bold text-sm text-[var(--color-text-primary)]">
                    {inspectedTx.transactionCurrency} {inspectedTx.transactionAmount.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--color-text-muted)] uppercase block">Functional Currency</span>
                  <span className="font-mono font-bold text-sm text-[var(--color-accent-primary)]">
                    {inspectedTx.functionalCurrency} {inspectedTx.functionalAmount.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--color-text-muted)] uppercase block">Reporting Currency</span>
                  <span className="font-mono font-bold text-sm text-[var(--color-text-primary)]">
                    {inspectedTx.baseCurrency} {inspectedTx.baseAmount.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-[var(--color-surface-elevated)] rounded-xl">
                <span className="text-[10px] text-[var(--color-text-muted)] uppercase block mb-1">Cryptographic Evidence Lineage (SHA-256)</span>
                <div className="flex items-center justify-between gap-2 p-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg font-mono text-[11px]">
                  <span className="truncate">{inspectedTx.auditTrail.verifiedHash}</span>
                  <button
                    onClick={() => copyToClipboard(inspectedTx.auditTrail.verifiedHash)}
                    className="p-1 hover:text-[var(--color-accent-primary)] shrink-0"
                  >
                    {copiedHash ? <Check className="w-3.5 h-3.5 text-[var(--status-success-fg)]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <Button variant="secondary" size="compact" onClick={() => setInspectedTx(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* New Transaction Creation Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-lg max-w-xl w-full p-5 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                {isArabic ? 'إدخال معاملة مالية جديدة' : 'Create New Multi-Currency Transaction'}
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 text-[var(--color-text-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 py-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <input
                  type="text"
                  required
                  value={newTxDescription}
                  onChange={(e) => setNewTxDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Transaction Currency</label>
                  <select
                    value={newTxCurrency}
                    onChange={(e) => setNewTxCurrency(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] font-mono font-bold"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="AED">AED (د.إ)</option>
                    <option value="QAR">QAR (ر.ق)</option>
                    <option value="SAR">SAR (ر.س)</option>
                    <option value="BHD">BHD (د.ب)</option>
                    <option value="OMR">OMR (ر.ع)</option>
                    <option value="KWD">KWD (د.ك)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Transaction Amount</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newTxAmount}
                    onChange={(e) => setNewTxAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Jurisdiction / Country</label>
                  <select
                    value={newTxCountry}
                    onChange={(e) => setNewTxCountry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)]"
                  >
                    <option value="AE">UAE (United Arab Emirates)</option>
                    <option value="QA">QA (Qatar)</option>
                    <option value="SA">SA (Saudi Arabia)</option>
                    <option value="BH">BH (Bahrain)</option>
                    <option value="OM">OM (Oman)</option>
                    <option value="KW">KW (Kuwait)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Transaction Type</label>
                  <select
                    value={newTxType}
                    onChange={(e) => setNewTxType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)]"
                  >
                    <option value="services">Services</option>
                    <option value="royalties">Royalties & IP</option>
                    <option value="management_fees">Management Fees</option>
                    <option value="commercial_goods">Commercial Goods</option>
                    <option value="imports">Imports</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <Button variant="secondary" size="compact" type="button" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="compact" type="submit">
                  Create & Run Pre-Check
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
