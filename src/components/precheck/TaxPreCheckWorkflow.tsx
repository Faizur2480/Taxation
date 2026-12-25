import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
  ShieldCheck,
  ShieldAlert,
  Scale,
  Sparkles,
  Download,
  Check,
  Upload,
  Info,
  DollarSign,
  Lock,
  Search,
  BookOpen,
  FileCheck,
  Cpu,
} from 'lucide-react';
import {
  PrecheckTransactionInput,
  FullPrecheckResult,
  PrecheckResultState,
  PrecheckStageId,
} from '../../types/precheck';
import { deterministicPrecheckPipeline } from '../../services/deterministicPrecheckEngine';
import { Language } from '../../i18n/translations';
import { Button } from '../../../packages/design-system/src/components/Button';

interface TaxPreCheckWorkflowProps {
  currentLang: Language;
  onNavigate?: (route: string) => void;
}

// =========================================================================
// REAL-WORLD GCC ENTERPRISE PRESET SCENARIOS
// =========================================================================
const PRESET_SCENARIOS: Array<{
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  input: PrecheckTransactionInput;
}> = [
  {
    id: 'SCENARIO_QA_US_MGMT',
    nameEn: 'Qatar Holding ➔ US Affiliate (Management & IT Services)',
    nameAr: 'الشركة القابضة في قطر ➔ شركة تابعة أمريكية (خدمات إدارة وتكنولوجيا)',
    descriptionEn: 'Cross-border technical management fees subject to 5% Qatar WHT, DTT evaluation, and TP Local File requirements.',
    input: {
      transactionId: 'TX-QA-2026-8801',
      transactionNumber: 'INV-2026-8801',
      sourceJurisdiction: 'QA',
      sourceEntityId: 'ent-qa-01',
      sourceEntityName: 'Doha Global Investments Q.P.S.C.',
      sourceEntityIsFreeZone: false,
      sourceEntityTIN: 'QA-TIN-00984421',
      counterpartyName: 'Apex Advisory Global LLC (Delaware)',
      counterpartyJurisdiction: 'US',
      counterpartyIsRelatedParty: true,
      counterpartyHasLocalPE: false,
      counterpartyTIN: 'US-EIN-98-341982',
      transactionType: 'MANAGEMENT_FEES',
      grossAmount: 450000,
      currency: 'USD',
      date: '2026-09-29',
      contractReference: 'MSA-GL-2026-QA01',
      invoiceReference: 'INV-APEX-9921',
      inCountryDurationDays: 45,
      hasTRCOnFile: false,
      hasTPBenchmarkOnFile: false,
      hasZatcaEInvoiceOnFile: false,
      hasSignedContractOnFile: true,
    },
  },
  {
    id: 'SCENARIO_SA_UK_CLOUD',
    nameEn: 'KSA Mainland ➔ UK Vendor (Enterprise Cloud & Reverse Charge)',
    nameAr: 'السعودية (المقر الرئيسي) ➔ مورد بريطاني (خدمات سحابية وضريبة استقطاع)',
    descriptionEn: 'Imported digital services triggering 15% VAT Reverse Charge Mechanism and 5% KSA WHT via ERAD portal.',
    input: {
      transactionId: 'TX-SA-2026-5502',
      transactionNumber: 'INV-2026-5502',
      sourceJurisdiction: 'SA',
      sourceEntityId: 'ent-sa-01',
      sourceEntityName: 'Riyadh Energy & Infra Tech LLC',
      sourceEntityIsFreeZone: false,
      sourceEntityTIN: 'SA-TRN-31008892100003',
      counterpartyName: 'CloudStream Systems UK Ltd',
      counterpartyJurisdiction: 'GB',
      counterpartyIsRelatedParty: false,
      counterpartyHasLocalPE: false,
      counterpartyTIN: 'GB-VAT-9928174',
      transactionType: 'SERVICES',
      grossAmount: 800000,
      currency: 'SAR',
      date: '2026-09-29',
      contractReference: 'CTR-SA-UK-2026-09',
      invoiceReference: 'INV-CSS-2026-441',
      inCountryDurationDays: 0,
      hasTRCOnFile: true,
      hasTPBenchmarkOnFile: true,
      hasZatcaEInvoiceOnFile: false,
      hasSignedContractOnFile: true,
    },
  },
  {
    id: 'SCENARIO_AE_QFZP_TRADE',
    nameEn: 'UAE Free Zone QFZP ➔ Singapore Logistics Parent',
    nameAr: 'منطقة حرة إماراتية (شخص مؤهل) ➔ الشركة الأم في سنغافورة',
    descriptionEn: '0% Qualifying Income evaluation under UAE CIT Article 18 with Economic Substance & Transfer Pricing rules.',
    input: {
      transactionId: 'TX-AE-2026-3304',
      transactionNumber: 'INV-2026-3304',
      sourceJurisdiction: 'AE',
      sourceEntityId: 'ent-ae-01',
      sourceEntityName: 'Emirates Trade Logistics FZCO (DIFC)',
      sourceEntityIsFreeZone: true,
      sourceEntityTIN: 'AE-TRN-100293847500003',
      counterpartyName: 'SingaLogistics APAC Pte Ltd',
      counterpartyJurisdiction: 'SG',
      counterpartyIsRelatedParty: true,
      counterpartyHasLocalPE: false,
      counterpartyTIN: 'SG-UEN-201829381M',
      transactionType: 'COMMERCIAL_GOODS',
      grossAmount: 1250000,
      currency: 'AED',
      date: '2026-09-29',
      contractReference: 'AGR-DIFC-SG-2026',
      invoiceReference: 'INV-SG-8841',
      inCountryDurationDays: 12,
      hasTRCOnFile: true,
      hasTPBenchmarkOnFile: true,
      hasZatcaEInvoiceOnFile: true,
      hasSignedContractOnFile: true,
    },
  },
  {
    id: 'SCENARIO_PE_CRITICAL',
    nameEn: 'Critical Service PE Alert: Foreign Contractor in KSA (>183 Days)',
    nameAr: 'تنبيه منشأة دائمة حرج: مقاول أجنبي في المملكة (>183 يوم)',
    descriptionEn: 'High-risk Permanent Establishment duration threshold breached requiring formal external tax counsel opinion.',
    input: {
      transactionId: 'TX-SA-2026-9909',
      transactionNumber: 'INV-2026-9909',
      sourceJurisdiction: 'SA',
      sourceEntityId: 'ent-sa-02',
      sourceEntityName: 'Al-Khobar Petrochemical Consortium',
      sourceEntityIsFreeZone: false,
      sourceEntityTIN: 'SA-TRN-31009999900003',
      counterpartyName: 'Nordic Deep Drilling Engineering AS',
      counterpartyJurisdiction: 'OTHER',
      counterpartyIsRelatedParty: false,
      counterpartyHasLocalPE: false,
      counterpartyTIN: 'NO-ORG-992817411',
      transactionType: 'SERVICES',
      grossAmount: 2400000,
      currency: 'SAR',
      date: '2026-09-29',
      contractReference: 'OFFSHORE-SRV-2026',
      invoiceReference: 'INV-NDD-991',
      inCountryDurationDays: 215,
      hasTRCOnFile: false,
      hasTPBenchmarkOnFile: false,
      hasZatcaEInvoiceOnFile: false,
      hasSignedContractOnFile: true,
    },
  },
  {
    id: 'SCENARIO_DOMESTIC_CLEAR',
    nameEn: 'Domestic Fully Compliant Supply (Riyadh ➔ Jeddah)',
    nameAr: 'توريد محلي متوافق بالكامل (الرياض ➔ جدة)',
    descriptionEn: 'Standard domestic commercial transaction with all ZATCA Phase 2 E-invoices verified. Produces CLEAR result state.',
    input: {
      transactionId: 'TX-SA-2026-1101',
      transactionNumber: 'INV-2026-1101',
      sourceJurisdiction: 'SA',
      sourceEntityId: 'ent-sa-01',
      sourceEntityName: 'Riyadh Energy & Infra Tech LLC',
      sourceEntityIsFreeZone: false,
      sourceEntityTIN: 'SA-TRN-31008892100003',
      counterpartyName: 'Red Sea Industrial Equipment Est',
      counterpartyJurisdiction: 'SA',
      counterpartyIsRelatedParty: false,
      counterpartyHasLocalPE: true,
      counterpartyTIN: 'SA-TRN-310022441100003',
      transactionType: 'COMMERCIAL_GOODS',
      grossAmount: 180000,
      currency: 'SAR',
      date: '2026-09-29',
      contractReference: 'PO-REDSEA-2026-11',
      invoiceReference: 'INV-RSE-2026-11',
      inCountryDurationDays: 0,
      hasTRCOnFile: true,
      hasTPBenchmarkOnFile: true,
      hasZatcaEInvoiceOnFile: true,
      hasSignedContractOnFile: true,
    },
  },
];

export const TaxPreCheckWorkflow: React.FC<TaxPreCheckWorkflowProps> = ({
  currentLang,
  onNavigate,
}) => {
  const isRTL = currentLang === 'ar';

  // Transaction Input State
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(PRESET_SCENARIOS[0].id);
  const [txInput, setTxInput] = useState<PrecheckTransactionInput>(PRESET_SCENARIOS[0].input);
  const [selectedStageId, setSelectedStageId] = useState<PrecheckStageId | null>(null);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState<boolean>(false);
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  // Execute Deterministic Pre-Check Engine
  const precheckResult: FullPrecheckResult = useMemo(() => {
    return deterministicPrecheckPipeline.executePrecheck(txInput);
  }, [txInput]);

  // Handle Scenario Switch
  const handleSelectScenario = (scenarioId: string) => {
    const scenario = PRESET_SCENARIOS.find((s) => s.id === scenarioId);
    if (scenario) {
      setSelectedScenarioId(scenarioId);
      setTxInput(scenario.input);
      setSelectedStageId(null);
    }
  };

  // Toggle document attachment simulation
  const handleToggleDocument = (docId: string) => {
    setTxInput((prev) => {
      const updated = { ...prev };
      if (docId === 'DOC-TRC-01' || docId === 'DOC-TRC-02') {
        updated.hasTRCOnFile = !updated.hasTRCOnFile;
      } else if (docId === 'DOC-TP-01') {
        updated.hasTPBenchmarkOnFile = !updated.hasTPBenchmarkOnFile;
      } else if (docId === 'DOC-ZATCA-01') {
        updated.hasZatcaEInvoiceOnFile = !updated.hasZatcaEInvoiceOnFile;
      } else if (docId === 'DOC-CONTRACT-01') {
        updated.hasSignedContractOnFile = !updated.hasSignedContractOnFile;
      }
      return updated;
    });
  };

  const handleCopyAuditHash = () => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(precheckResult.auditEvidenceHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  // Helper for Result State styling
  const getStateBadgeConfig = (state: PrecheckResultState) => {
    switch (state) {
      case 'CLEAR':
        return {
          label: isRTL ? 'معتمد / سليم ضريبياً' : 'Clear (Approved)',
          bgColor: 'bg-[var(--color-success)]/10',
          borderColor: 'border-[var(--color-success)]/40',
          textColor: 'text-[var(--color-success)]',
          icon: ShieldCheck,
          description: isRTL
            ? 'المعاملة مستوفية لكافة المتطلبات القانونية والمستندات الثبوتية وبدون مخاطر غير محددة.'
            : 'Transaction passed all deterministic rules with complete statutory documentation.',
        };
      case 'REVIEW_REQUIRED':
        return {
          label: isRTL ? 'مطلوب مراجعة ضريبية' : 'Review Required',
          bgColor: 'bg-[var(--color-accent-secondary)]/10',
          borderColor: 'border-[var(--color-accent-secondary)]/40',
          textColor: 'text-[var(--color-accent-secondary)]',
          icon: AlertTriangle,
          description: isRTL
            ? 'تتطلب المعاملة تدقيقاً روتينياً لضريبة الاستقطاع أو آلية الاحتساب العكسي لضريبة القيمة المضافة.'
            : 'Standard compliance review required for cross-border withholding or Reverse Charge entries.',
        };
      case 'HIGH_RISK':
        return {
          label: isRTL ? 'مخاطر ضريبية عالية' : 'High Risk',
          bgColor: 'bg-[var(--color-error)]/10',
          borderColor: 'border-[var(--color-error)]/40',
          textColor: 'text-[var(--color-error)]',
          icon: AlertCircle,
          description: isRTL
            ? 'تنبيه: وجود التزام ضريبي واجب الاستقطاع الفوري أو مخاطر تسعير تحويلي تستوجب اعتماد مدير الضرائب.'
            : 'Significant tax exposure detected. Director approval required before fund remittance.',
        };
      case 'MISSING_INFORMATION':
        return {
          label: isRTL ? 'مستندات ثبوتية ناقصة' : 'Missing Information',
          bgColor: 'bg-[var(--color-accent-primary)]/10',
          borderColor: 'border-[var(--color-accent-primary)]/40',
          textColor: 'text-[var(--color-accent-primary)]',
          icon: FileText,
          description: isRTL
            ? 'المعاملة تفتقد لشهادات إقامة ضريبية (TRC) أو دراسة تسعير تحويلي أو فاتورة إلكترونية معتمدة.'
            : 'Mandatory statutory certificates missing. Attach required documentation to proceed.',
        };
      case 'PROFESSIONAL_REVIEW_REQUIRED':
        return {
          label: isRTL ? 'مطلوب رأي قانوني مهني' : 'Professional Review Required',
          bgColor: 'bg-[var(--color-error)]/15',
          borderColor: 'border-[var(--color-error)]',
          textColor: 'text-[var(--color-error)]',
          icon: Scale,
          description: isRTL
            ? 'مخاطر منشأة دائمة (PE) أو تكييف قانوني معقد. يجب استشارة مستشار ضريبي مرخص قبل التنفيذ.'
            : 'Permanent Establishment or complex structural nexus detected. Professional counsel review required.',
        };
    }
  };

  const stateConfig = getStateBadgeConfig(precheckResult.resultState);
  const StateIcon = stateConfig.icon;

  const activeStage = selectedStageId
    ? precheckResult.stages.find((s) => s.stageId === selectedStageId) || precheckResult.stages[0]
    : null;

  return (
    <div className="space-y-6 font-sans text-start">
      {/* 1. HEADER & PRESET SCENARIO SELECTOR */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)]">
                <Scale className="w-5 h-5" />
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {isRTL ? 'نظام الفحص الضريبي المسبق (Tax Pre-Check)' : 'Deterministic Tax Pre-Check Engine'}
              </h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                {precheckResult.ruleVersion}
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">
              {isRTL
                ? 'فحص ضريبي حتمي من 12 مرحلة قبل السداد.'
                : '12-stage GCC tax check prior to payment.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAiDrawerOpen(true)}
              leftIcon={<Sparkles className="w-4 h-4 text-[var(--color-accent-primary)]" />}
            >
              {isRTL ? 'التحليل التنفيذي' : 'AI Synthesis'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCopyAuditHash}
              leftIcon={<FileCheck className="w-4 h-4" />}
            >
              {copiedHash ? (isRTL ? 'تم النسخ!' : 'Hash Copied!') : (isRTL ? 'ختم التدقيق SHA-256' : 'Audit SHA-256 Stamp')}
            </Button>
          </div>
        </div>

        {/* Preset Scenarios Selector */}
        <div className="pt-4 space-y-2">
          <label className="text-xs font-semibold text-[var(--color-text-secondary)] block">
            {isRTL ? 'اختر سيناريو تدقيق واقعي للتجربة الفورية:' : 'Select Realistic Enterprise Test Scenario:'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PRESET_SCENARIOS.map((sc) => {
              const isSelected = sc.id === selectedScenarioId;
              return (
                <button
                  key={sc.id}
                  onClick={() => handleSelectScenario(sc.id)}
                  className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--color-accent-primary)]/10 border-[var(--color-accent-primary)] shadow-xs'
                      : 'bg-[var(--color-surface-elevated)] border-[var(--color-border)] hover:border-[var(--color-accent-primary)]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-xs text-[var(--color-text-primary)] leading-tight">
                      {isRTL ? sc.nameAr : sc.nameEn}
                    </span>
                    {isSelected && <Check className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 mt-0.5" />}
                  </div>
                  <p className="text-[11px] text-[var(--color-text-secondary)] line-clamp-2 mt-1 leading-relaxed">
                    {sc.descriptionEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. RESULT STATE BANNER & MANDATORY CAVEAT */}
      <div className={`p-5 rounded-2xl border ${stateConfig.borderColor} ${stateConfig.bgColor} shadow-2xs space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`p-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] ${stateConfig.textColor}`}>
              <StateIcon className="w-6 h-6" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase tracking-wider font-mono font-bold text-[var(--color-text-secondary)]">
                  {isRTL ? 'نتيجة الفحص الحتمي' : 'Deterministic Result State'}:
                </span>
                <span className={`text-base font-bold ${stateConfig.textColor}`}>
                  {stateConfig.label}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-primary)] font-medium mt-0.5">
                {precheckResult.stateExplanation}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-[var(--color-surface)] p-3 rounded-xl border border-[var(--color-border)] text-xs font-mono">
            <div>
              <span className="text-[10px] text-[var(--color-text-secondary)] block">
                {isRTL ? 'إجمالي الضريبة المستقطعة/المستحقة' : 'Total Tax Computed'}:
              </span>
              <span className="text-sm font-bold text-[var(--color-text-primary)]">
                {precheckResult.currency} {precheckResult.totalTaxLiability.toLocaleString()}
              </span>
            </div>
            <div className="border-s border-[var(--color-border)] ps-4">
              <span className="text-[10px] text-[var(--color-text-secondary)] block">
                {isRTL ? 'صافي المبلغ الواجب تحويله' : 'Net Disbursement'}:
              </span>
              <span className="text-sm font-bold text-[var(--color-success)]">
                {precheckResult.currency} {precheckResult.netDisbursement.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Required Statutory Caveat */}
        <div className="pt-2 border-t border-[var(--color-border)] flex items-center gap-2 text-[11px] text-[var(--color-text-secondary)]">
          <Info className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0" />
          <span>
            {isRTL
              ? 'تنبيه امتثال: النتائج ناتجة عن محرك القواعد الحتمي. لا تمثل النتائج استنتاجات قانونية قاطعة في الحالات التي تتطلب مراجعة مهنية متخصصة.'
              : 'Statutory Compliance Notice: Calculations are deterministic rule executions. Do not represent legal conclusions as certain where professional review is required.'}
          </span>
        </div>
      </div>

      {/* 3. 12-STAGE PIPELINE PROGRESS TRACKER */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isRTL ? 'مسار التدقيق المكون من 12 مرحلة' : '12-Stage Statutory Pre-Check Pipeline'}</span>
          </h2>
          <span className="text-xs text-[var(--color-text-muted)] font-mono">
            {isRTL ? 'انقر على أي مرحلة لعرض التفاصيل القانونية والحسابية' : 'Click any stage to inspect legal citation & math'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {precheckResult.stages.map((stage, idx) => {
            const isSelected = selectedStageId === stage.stageId;
            let badgeColor = 'border-[var(--color-success)]/40 bg-[var(--color-success)]/5 text-[var(--color-success)]';
            if (stage.status === 'ALERT') {
              badgeColor = 'border-[var(--color-error)]/40 bg-[var(--color-error)]/10 text-[var(--color-error)]';
            } else if (stage.status === 'WARNING' || stage.status === 'MISSING_INFO') {
              badgeColor = 'border-[var(--color-accent-secondary)]/40 bg-[var(--color-accent-secondary)]/10 text-[var(--color-accent-secondary)]';
            }

            return (
              <button
                key={stage.stageId}
                onClick={() => setSelectedStageId(isSelected ? null : stage.stageId)}
                className={`p-2.5 rounded-xl border text-start transition-all flex flex-col justify-between space-y-1.5 cursor-pointer ${badgeColor} ${
                  isSelected ? 'ring-2 ring-[var(--color-accent-primary)] shadow-xs' : 'hover:scale-[1.01]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold opacity-75">
                    Stage {String(idx + 1).padStart(2, '0')}
                  </span>
                  {stage.status === 'PASSED' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success)]" />
                  ) : stage.status === 'ALERT' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-[var(--color-error)]" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-accent-secondary)]" />
                  )}
                </div>
                <span className="text-xs font-bold truncate block text-[var(--color-text-primary)]">
                  {stage.stageName}
                </span>
                <span className="text-[10px] font-mono truncate opacity-80 block">
                  {stage.status}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. ACTIVE STAGE INSPECTOR CARD */}
      {activeStage && (
        <div className="bg-[var(--color-surface)] border-2 border-[var(--color-accent-primary)] rounded-2xl p-6 shadow-md space-y-5">
          <div className="flex items-start justify-between border-b border-[var(--color-border)] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[var(--color-accent-primary)] text-white text-[10px] font-mono font-bold">
                  {activeStage.stageId}
                </span>
                <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                  {activeStage.stageName}
                </h3>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {activeStage.notes}
              </p>
            </div>
            <button
              onClick={() => setSelectedStageId(null)}
              className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] font-semibold cursor-pointer"
            >
              {isRTL ? 'إغلاق المعاينة ×' : 'Close Stage Inspector ×'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2">
              <span className="font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" />
                <span>{isRTL ? 'ما تم فحصه' : 'What Was Checked'}</span>
              </span>
              <p className="text-[var(--color-text-secondary)] leading-relaxed">
                {activeStage.whatWasChecked}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2">
              <span className="font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[var(--color-accent-secondary)]" />
                <span>{isRTL ? 'سبب الفحص التشريعي' : 'Why It Was Checked'}</span>
              </span>
              <p className="text-[var(--color-text-secondary)] leading-relaxed">
                {activeStage.whyItWasChecked}
              </p>
            </div>
          </div>

          {/* Applicable Statutory Rule Citation */}
          {activeStage.applicableRule && (
            <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-accent-primary)]/40 text-xs space-y-3 font-mono">
              <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
                <span className="font-bold text-[var(--color-accent-primary)] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{isRTL ? 'السند القانوني المطبق' : 'Applicable Statutory Legal Citation'}</span>
                </span>
                <span className="text-[10px] text-[var(--color-text-muted)]">
                  Effective: {activeStage.applicableRule.effectiveDate}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] text-[var(--color-text-muted)] block">Law / Statutory Decree:</span>
                  <span className="font-semibold text-[11px] text-[var(--color-text-primary)] block">{activeStage.applicableRule.lawName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--color-text-muted)] block">Article &amp; Subsection:</span>
                  <span className="font-semibold text-[11px] text-[var(--color-accent-secondary)] block">{activeStage.applicableRule.article}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--color-text-muted)] block">Governing Authority:</span>
                  <span className="font-semibold text-[11px] text-[var(--color-success)] block">{activeStage.applicableRule.authority}</span>
                </div>
              </div>
            </div>
          )}

          {/* Step-by-Step Deterministic Calculation Breakdown */}
          {activeStage.calculationSteps && activeStage.calculationSteps.length > 0 && (
            <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-3">
              <h4 className="font-bold text-xs text-[var(--color-text-primary)] flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-[var(--color-success)]" />
                <span>{isRTL ? 'خطوات الحساب الحتمية خطوة بخطوة' : 'Step-by-Step Deterministic Calculation'}</span>
              </h4>
              <div className="space-y-2">
                {activeStage.calculationSteps.map((step) => (
                  <div key={step.stepNumber} className="p-3 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-xs">
                    <div>
                      <span className="font-bold text-[var(--color-text-primary)] block">{step.description}</span>
                      <span className="text-[var(--color-text-muted)] text-[11px]">{step.formula}</span>
                    </div>
                    <div className="text-end">
                      <span className="text-sm font-bold text-[var(--color-accent-primary)]">
                        {step.currency} {step.resultAmount.toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. ALL STAGES DETAILED MATRIX & MISSING EVIDENCE CHECKLIST */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Missing Information Checklist */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[var(--color-accent-primary)]" />
                  <span>{isRTL ? 'قائمة المستندات الثبوتية والبيانات المطلوبة' : 'Audit Evidence & Missing Documents Checklist'}</span>
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  {isRTL ? 'المستندات الإلزامية لدعم الموقف الضريبي عند الفحص الميداني' : 'Required statutory evidence to substantiate tax deductions and treaty relief.'}
                </p>
              </div>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
                {precheckResult.allMissingDocuments.length} {isRTL ? 'عناصر' : 'Items'}
              </span>
            </div>

            {precheckResult.allMissingDocuments.length === 0 ? (
              <div className="p-6 rounded-xl bg-[var(--color-success)]/10 border border-[var(--color-success)]/30 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[var(--color-success)] mx-auto" />
                <h4 className="font-bold text-xs text-[var(--color-success)]">
                  {isRTL ? 'كافة المستندات الثبوتية مكتملة وموثقة' : 'All Required Audit Evidence Attached'}
                </h4>
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  {isRTL ? 'المعاملة مدعومة بالعقد، شهادة الإقامة الضريبية، الفاتورة المعتمدة وملف التسعير التحويلي.' : 'Tax Residency Certificates, contracts, and transfer pricing local files are fully indexed.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {precheckResult.allMissingDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-error)]/10 text-[var(--color-error)] font-mono text-[10px] font-bold">
                          MANDATORY
                        </span>
                        <span className="font-bold text-[var(--color-text-primary)]">
                          {isRTL ? doc.nameAr : doc.nameEn}
                        </span>
                      </div>
                      <p className="text-[var(--color-text-secondary)] text-[11px]">
                        <strong>{isRTL ? 'السبب القانوني:' : 'Statutory Reason:'}</strong> {doc.statutoryReason}
                      </p>
                      <p className="text-[var(--color-accent-primary)] text-[11px]">
                        <strong>{isRTL ? 'الإجراء الموصى به:' : 'Action:'}</strong> {doc.recommendedAction}
                      </p>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleToggleDocument(doc.id)}
                      leftIcon={<Upload className="w-3.5 h-3.5" />}
                    >
                      {isRTL ? 'إرفاق المستند' : 'Attach & Resolve'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Required Review Assignments & Audit Lineage */}
        <div className="space-y-6">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
              <Lock className="w-4 h-4 text-[var(--color-accent-primary)]" />
              <span>{isRTL ? 'سلسلة الاعتماد والمراجعة الإلزامية' : 'Mandatory Approval Routing'}</span>
            </h3>

            {precheckResult.requiredReviews.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text-secondary)]">
                {isRTL ? 'المعاملة ضمن حدود الاعتماد المالي الروتيني للمحاسب.' : 'Standard operational accountant approval applies.'}
              </div>
            ) : (
              <div className="space-y-3">
                {precheckResult.requiredReviews.map((rev, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--color-text-primary)]">
                        {rev.requiredRole.replace(/_/g, ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] text-[10px] font-mono font-bold">
                        {rev.urgency}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {rev.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cryptographic Lineage & Audit Package */}
          <div className="bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-2xl p-5 text-xs text-[var(--color-text-primary)] space-y-4 font-mono">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <span className="font-bold text-[var(--color-accent-primary)] flex items-center gap-1.5">
                <Cpu className="w-4 h-4" />
                <span>Deterministic Verification</span>
              </span>
              <span className="text-[10px] text-[var(--color-success)] bg-[var(--color-success)]/10 px-2 py-0.5 rounded border border-[var(--color-success)]/20">
                Verified
              </span>
            </div>

            <div className="space-y-2 text-[11px]">
              <div>
                <span className="text-[var(--color-text-muted)] block">Correlation ID:</span>
                <span className="text-[var(--color-text-primary)] truncate block">{precheckResult.correlationId}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Calculated At:</span>
                <span className="text-[var(--color-text-primary)] block">{precheckResult.evaluatedAt}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">SHA-256 Audit Hash:</span>
                <span className="text-[var(--color-accent-secondary)] truncate block">{precheckResult.auditEvidenceHash}</span>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              className="w-full"
              onClick={() => {
                const blob = new Blob([JSON.stringify(precheckResult, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `tax-precheck-${precheckResult.transactionId}.json`;
                a.click();
              }}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              {isRTL ? 'تصدير حزمة التدقيق (JSON)' : 'Export Audit Pack (JSON)'}
            </Button>
          </div>
        </div>
      </div>

      {/* 6. AI EXECUTIVE SYNTHESIS DRAWER / MODAL */}
      {isAiDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-2xl bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-lg shadow-lg p-5 text-[var(--color-text-primary)] space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--color-accent-primary)]" />
                <h3 className="font-bold text-base">
                  {isRTL ? 'التحليل التنفيذي للذكاء الاصطناعي (مبني على النتائج الحتمية)' : 'AI Executive Synthesis (Deterministic Grounding)'}
                </h3>
              </div>
              <button
                onClick={() => setIsAiDrawerOpen(false)}
                className="p-1 rounded-lg hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="text-xs space-y-3 leading-relaxed">
              <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] font-mono text-[11px] text-[var(--color-text-secondary)]">
                Rule: Strict Non-LLM Calculation Enforcement. AI interprets deterministic math and outputs executive advisory commentary.
              </div>
              <div className="whitespace-pre-line text-[var(--color-text-primary)]">
                {precheckResult.aiExecutiveExplanation}
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--color-border)] flex justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsAiDrawerOpen(false)}
              >
                {isRTL ? 'إغلاق' : 'Done'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
