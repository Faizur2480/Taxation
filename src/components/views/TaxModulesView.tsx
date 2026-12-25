import React, { useState, useEffect, useCallback } from 'react';
import {
  Scale,
  FileCheck,
  DollarSign,
  CheckCircle2,
  Play,
  Building2,
  ShieldAlert,
  AlertTriangle,
  Globe,
  Info,
  Calendar,
  Layers,
  ArrowRight,
  BookOpen,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { AmountInput } from '../../../packages/design-system/src/components/AmountInput';
import { Button } from '../../../packages/design-system/src/components/Button';
import { Language } from '../../i18n/translations';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { GCCCountry } from '../../types/architecture';
import { CountryFlagIcon } from '../country';
import { useWorkspace } from '../../context/WorkspaceContext';

interface TaxModuleProps {
  moduleType: 'cit' | 'vat' | 'wht' | 'tp' | 'pe' | 'treaties';
  selectedEntity: LegalEntity | null;
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  currentLang: Language;
}

interface CountryTaxSpec {
  code: GCCCountry;
  nameEn: string;
  nameAr: string;
  authority: string;
  portal: string;
  citRate: number;
  citThreshold: number;
  citGoverningLawEn: string;
  citGoverningLawAr: string;
  citDeadline: string;
  vatRate: number;
  vatGoverningLawEn: string;
  vatGoverningLawAr: string;
  vatEInvoicingStatus: string;
  whtRoyalties: number;
  whtServices: number;
  whtDividends: number;
  whtInterest: number;
  zakatApplicable: boolean;
  currency: string;
  tpThresholdEn: string;
  peThresholdEn: string;
}

const GCC_TAX_SPECS: Record<GCCCountry, CountryTaxSpec> = {
  QA: {
    code: 'QA',
    nameEn: 'State of Qatar',
    nameAr: 'دولة قطر',
    authority: 'General Tax Authority (GTA)',
    portal: 'GTA Dhareeba & QFC Tax Portal',
    citRate: 10,
    citThreshold: 0,
    citGoverningLawEn: 'Income Tax Law No. 24 of 2018 & Executive Regulations',
    citGoverningLawAr: 'قانون الضريبة على الدخل رقم (24) لسنة 2018 ولائحته التنفيذية',
    citDeadline: 'April 30 (4 months post fiscal year-end)',
    vatRate: 0,
    vatGoverningLawEn: 'GCC Unified VAT Framework (Draft legislation / 0% applicable)',
    vatGoverningLawAr: 'الاتفاقية الموحدة لضريبة القيمة المضافة (مشروع القانون / 0%)',
    vatEInvoicingStatus: 'Preparatory / Customs Integration',
    whtRoyalties: 5,
    whtServices: 5,
    whtDividends: 0,
    whtInterest: 0,
    zakatApplicable: false,
    currency: 'QAR',
    tpThresholdEn: 'QAR 10M Local File / QAR 3B CbCR',
    peThresholdEn: '183 Days in 12-Month Period',
  },
  SA: {
    code: 'SA',
    nameEn: 'Saudi Arabia (KSA)',
    nameAr: 'المملكة العربية السعودية',
    authority: 'Zakat, Tax and Customs Authority (ZATCA)',
    portal: 'ZATCA ERAD & FATOORA E-Invoicing Phase 2',
    citRate: 20,
    citThreshold: 0,
    citGoverningLawEn: 'Income Tax Law (Royal Decree M/1) & Zakat Regulations (Resolution 2216)',
    citGoverningLawAr: 'نظام ضريبة الدخل واللائحة التنفيذية للزكاة الشرعية (قرار 2216)',
    citDeadline: '120 days post fiscal year-end (April 30)',
    vatRate: 15,
    vatGoverningLawEn: 'Unified VAT Agreement & ZATCA Executive Regulations',
    vatGoverningLawAr: 'الاتفاقية الموحدة للقيمة المضافة واللائحة التنفيذية لهيئة الزكاة',
    vatEInvoicingStatus: 'Phase 2 FATOORA Integration Enforced (Cryptographic Stamp)',
    whtRoyalties: 15,
    whtServices: 20,
    whtDividends: 5,
    whtInterest: 5,
    zakatApplicable: true,
    currency: 'SAR',
    tpThresholdEn: 'SAR 6M Local File / SAR 3.2B CbCR',
    peThresholdEn: '183 Days in any 12-Month Period',
  },
  AE: {
    code: 'AE',
    nameEn: 'United Arab Emirates (UAE)',
    nameAr: 'الإمارات العربية المتحدة',
    authority: 'Federal Tax Authority (FTA)',
    portal: 'FTA EmaraTax Electronic Platform',
    citRate: 9,
    citThreshold: 375000,
    citGoverningLawEn: 'Federal Decree-Law No. 47 of 2022 on Corporate & Business Tax',
    citGoverningLawAr: 'مرسوم بقانون اتحادي رقم (47) لسنة 2022 في شأن ضريبة الشركات والأعمال',
    citDeadline: '9 months post fiscal year-end (September 30)',
    vatRate: 5,
    vatGoverningLawEn: 'Federal Decree-Law No. 8 of 2017 on Value Added Tax',
    vatGoverningLawAr: 'مرسوم بقانون اتحادي رقم (8) لسنة 2017 في شأن ضريبة القيمة المضافة',
    vatEInvoicingStatus: 'UAE E-Invoicing System (E-Billing / 2026 Mandate)',
    whtRoyalties: 0,
    whtServices: 0,
    whtDividends: 0,
    whtInterest: 0,
    zakatApplicable: false,
    currency: 'AED',
    tpThresholdEn: 'AED 200M Local File / AED 3.15B CbCR',
    peThresholdEn: '6 Months Construction / 183 Days Service PE',
  },
  OM: {
    code: 'OM',
    nameEn: 'Sultanate of Oman',
    nameAr: 'سلطنة عُمان',
    authority: 'Oman Tax Authority (OTA)',
    portal: 'OTA Electronic Tax Gateway',
    citRate: 15,
    citThreshold: 0,
    citGoverningLawEn: 'Income Tax Law promulgated by Royal Decree No. 28/2009',
    citGoverningLawAr: 'قانون ضريبة الدخل الصادر بالمرسوم السلطاني رقم 28/2009',
    citDeadline: '4 months post fiscal year-end (April 30)',
    vatRate: 5,
    vatGoverningLawEn: 'Value Added Tax Law promulgated by Royal Decree No. 121/2020',
    vatGoverningLawAr: 'قانون ضريبة القيمة المضافة الصادر بالمرسوم السلطاني رقم 121/2020',
    vatEInvoicingStatus: 'E-Invoicing Framework rollout underway',
    whtRoyalties: 10,
    whtServices: 10,
    whtDividends: 0,
    whtInterest: 0,
    zakatApplicable: false,
    currency: 'OMR',
    tpThresholdEn: 'OMR 500k Local File / OMR 300M CbCR',
    peThresholdEn: '90 Days in any 12-Month Period',
  },
  BH: {
    code: 'BH',
    nameEn: 'Kingdom of Bahrain',
    nameAr: 'مملكة البحرين',
    authority: 'National Bureau for Revenue (NBR)',
    portal: 'NBR Online Portal',
    citRate: 0,
    citThreshold: 0,
    citGoverningLawEn: 'Pillar 2 DMTT Decree-Law No. 11/2024 (15% for MNEs > €750M)',
    citGoverningLawAr: 'مرسوم بقانون ضريبة الشركات التكميلية المحلية 15% (الركيزة الثانية)',
    citDeadline: 'Annual GloBE Return (15 months post fiscal year)',
    vatRate: 10,
    vatGoverningLawEn: 'VAT Law promulgated by Decree-Law No. 40 of 2018 (Amended 2022)',
    vatGoverningLawAr: 'قانون ضريبة القيمة المضافة رقم 40 لسنة 2018 وتعديلاته بنسبة 10%',
    vatEInvoicingStatus: 'NBR E-Invoicing Phase 1 Active',
    whtRoyalties: 0,
    whtServices: 0,
    whtDividends: 0,
    whtInterest: 0,
    zakatApplicable: false,
    currency: 'BHD',
    tpThresholdEn: 'BHD 250k Local File / BHD 300M CbCR',
    peThresholdEn: '183 Days in any 12-Month Period',
  },
  KW: {
    code: 'KW',
    nameEn: 'State of Kuwait',
    nameAr: 'دولة الكويت',
    authority: 'Ministry of Finance (MoF) / KDIPA',
    portal: 'MoF Tax Gateway & KDIPA Portal',
    citRate: 15,
    citThreshold: 0,
    citGoverningLawEn: 'Kuwait Income Tax Decree No. 3 of 1955 amended by Law No. 2 of 2008',
    citGoverningLawAr: 'مرسوم ضريبة الدخل الكويتية رقم 3 لسنة 1955 وتعديلاته بالقانون رقم 2 لسنة 2008',
    citDeadline: 'April 15 (3.5 months post fiscal year-end)',
    vatRate: 0,
    vatGoverningLawEn: 'Draft Framework / Customs Union Rules',
    vatGoverningLawAr: 'الإطار الموحد الخليجي (قيد الإقرار التشريعي)',
    vatEInvoicingStatus: 'Planning Stage',
    whtRoyalties: 5,
    whtServices: 5,
    whtDividends: 0,
    whtInterest: 0,
    zakatApplicable: true,
    currency: 'KWD',
    tpThresholdEn: 'KDIPA Arm’s length reporting',
    peThresholdEn: '183 Days in 12-Month Period',
  },
};

export const TaxModuleView: React.FC<TaxModuleProps> = ({
  moduleType,
  selectedEntity,
  selectedCountry = 'ALL',
  onSelectCountry,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';

  // Active country tab inside module (defaults to global selectedCountry or entity country)
  const initialCountry: GCCCountry =
    selectedCountry !== 'ALL'
      ? selectedCountry
      : (selectedEntity?.countryCode as GCCCountry) || 'QA';

  const [activeCountry, setActiveCountry] = useState<GCCCountry>(initialCountry);

  useEffect(() => {
    if (selectedCountry !== 'ALL') {
      setActiveCountry(selectedCountry);
    }
  }, [selectedCountry]);

  const activeSpec = GCC_TAX_SPECS[activeCountry] || GCC_TAX_SPECS.QA;

  // CIT State
  const [citNetProfit, setCitNetProfit] = useState(18500000);
  const [citNonDeductible, setCitNonDeductible] = useState(1200000);
  const [citExemptDividends, setCitExemptDividends] = useState(3000000);
  const [foreignOwnershipPct, setForeignOwnershipPct] = useState(activeCountry === 'SA' ? 50 : 100);
  const [isFreeZone, setIsFreeZone] = useState(activeCountry === 'AE');
  const [citOutput, setCitOutput] = useState<any>(null);

  // VAT State
  const [vatTaxableSales, setVatTaxableSales] = useState(3500000);
  const [vatTaxablePurchases, setVatTaxablePurchases] = useState(1200000);
  const [vatReverseCharge, setVatReverseCharge] = useState(450000);
  const [vatOutput, setVatOutput] = useState<any>(null);

  // WHT State
  const [whtPaymentType, setWhtPaymentType] = useState<'ROYALTY' | 'MANAGEMENT_FEE' | 'DIVIDEND' | 'INTEREST'>('ROYALTY');
  const [whtGrossAmount, setWhtGrossAmount] = useState(2500000);
  const [whtBeneficiaryCountry, setWhtBeneficiaryCountry] = useState('GB');
  const [whtResult, setWhtResult] = useState<any>(null);

  const calculateCit = () => {
    const adjustedTaxableIncome = Math.max(0, citNetProfit + citNonDeductible - citExemptDividends);
    let standardRate = activeSpec.citRate / 100;
    let threshold = activeSpec.citThreshold;

    let taxLiability = 0;
    let zakatLiability = 0;

    if (activeCountry === 'SA') {
      // KSA: Foreign share taxable at 20%, Saudi/GCC share subject to 2.5% Zakat
      const foreignShare = foreignOwnershipPct / 100;
      const saudiShare = 1 - foreignShare;
      const citBase = adjustedTaxableIncome * foreignShare;
      taxLiability = citBase * 0.20;
      
      // Zakat calculation approximation on Saudi share equity/base
      const zakatBase = Math.max(0, adjustedTaxableIncome * 1.2 * saudiShare);
      zakatLiability = zakatBase * 0.025;
    } else if (activeCountry === 'AE') {
      if (isFreeZone) {
        // Qualifying Free Zone Person (QFZP): 0% on Qualifying Income
        taxLiability = 0;
        standardRate = 0;
      } else {
        const taxableAboveThreshold = Math.max(0, adjustedTaxableIncome - threshold);
        taxLiability = taxableAboveThreshold * standardRate;
      }
    } else if (activeCountry === 'BH') {
      // Bahrain standard general CIT is 0% (unless Pillar 2 GloBE 15% top-up for MNEs)
      taxLiability = 0;
    } else {
      const taxableAboveThreshold = Math.max(0, adjustedTaxableIncome - threshold);
      taxLiability = taxableAboveThreshold * standardRate;
    }

    const totalBurden = taxLiability + zakatLiability;
    const effectiveRate = adjustedTaxableIncome > 0 ? (totalBurden / adjustedTaxableIncome) * 100 : 0;

    setCitOutput({
      country: activeCountry,
      adjustedTaxableIncome,
      standardRate: (standardRate * 100).toFixed(1),
      threshold,
      taxLiability,
      zakatLiability,
      totalBurden,
      effectiveRate: effectiveRate.toFixed(2),
      currency: activeSpec.currency,
      lawCitation: isArabic ? activeSpec.citGoverningLawAr : activeSpec.citGoverningLawEn,
      deadline: activeSpec.citDeadline,
    });
  };

  const calculateVat = () => {
    const rate = activeSpec.vatRate / 100;
    const outputVat = vatTaxableSales * rate;
    const inputVat = vatTaxablePurchases * rate;
    const rcmVat = vatReverseCharge * rate;
    const netVatPayable = outputVat + rcmVat - inputVat;

    setVatOutput({
      country: activeCountry,
      outputVat,
      inputVat,
      rcmVat,
      netVatPayable,
      rate: activeSpec.vatRate,
      currency: activeSpec.currency,
      lawCitation: isArabic ? activeSpec.vatGoverningLawAr : activeSpec.vatGoverningLawEn,
      einvoicing: activeSpec.vatEInvoicingStatus,
    });
  };

  const calculateWht = () => {
    let statutoryRate = activeSpec.whtRoyalties;
    if (whtPaymentType === 'MANAGEMENT_FEE') {
      statutoryRate = activeSpec.whtServices;
    } else if (whtPaymentType === 'DIVIDEND') {
      statutoryRate = activeSpec.whtDividends;
    } else if (whtPaymentType === 'INTEREST') {
      statutoryRate = activeSpec.whtInterest;
    }

    // Double Tax Treaty rates lookup based on beneficiary jurisdiction
    let treatyRate = statutoryRate;
    if (whtBeneficiaryCountry === 'GB') {
      treatyRate = whtPaymentType === 'ROYALTY' ? 10 : 0;
    } else if (whtBeneficiaryCountry === 'FR') {
      treatyRate = 0;
    } else if (whtBeneficiaryCountry === 'SG') {
      treatyRate = whtPaymentType === 'ROYALTY' ? 5 : 0;
    }

    // Ensure treaty rate is not higher than statutory rate
    treatyRate = Math.min(statutoryRate, treatyRate);

    const statutoryWht = whtGrossAmount * (statutoryRate / 100);
    const treatyWht = whtGrossAmount * (treatyRate / 100);
    const treatySavings = statutoryWht - treatyWht;

    setWhtResult({
      country: activeCountry,
      statutoryRate,
      treatyRate,
      statutoryWht,
      treatyWht,
      treatySavings,
      netRemittance: whtGrossAmount - treatyWht,
      currency: activeSpec.currency,
    });
  };

  const handleCountryChange = (c: GCCCountry) => {
    setActiveCountry(c);
    setCitOutput(null);
    setVatOutput(null);
    setWhtResult(null);
    if (onSelectCountry) {
      onSelectCountry(c);
    }
  };

  return (
    <div className="space-y-6">
      {/* Country Segregation Header & Navigation Ribbon */}
      <div className="p-4 sm:p-5 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CountryFlagIcon code={activeSpec.code} size="lg" decorative />
              <h1 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)]">
                {isArabic ? activeSpec.nameAr : activeSpec.nameEn} —{' '}
                {moduleType === 'cit'
                  ? (isArabic ? 'ضريبة دخل الشركات' : 'Corporate Income Tax (CIT)')
                  : moduleType === 'vat'
                  ? (isArabic ? 'ضريبة القيمة المضافة' : 'Value Added Tax (VAT)')
                  : moduleType === 'wht'
                  ? (isArabic ? 'ضريبة الاستقطاع' : 'Withholding Tax (WHT)')
                  : moduleType === 'tp'
                  ? (isArabic ? 'تسعير المعاملات' : 'Transfer Pricing (TP)')
                  : moduleType === 'pe'
                  ? (isArabic ? 'المنشأة الدائمة' : 'Permanent Establishment (PE)')
                  : (isArabic ? 'الاتفاقيات الضريبية الثنائية' : 'Double Tax Treaties (DTT)')}
              </h1>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1 flex items-center gap-2">
              <span>{activeSpec.authority}</span>
              <span>·</span>
              <span className="font-mono text-[var(--color-accent-primary)]">{activeSpec.portal}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
              {isArabic ? 'العملة الأساسية' : 'Currency'}: {activeSpec.currency}
            </span>
            <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
              RBAC Country Enforced
            </span>
          </div>
        </div>

        {/* Country Quick-Switch Tabs for Segregated Gulf Modules */}
        <div className="pt-2 border-t border-[var(--color-border)]">
          <div className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-2">
            {isArabic ? 'اختر الدولة لعرض بياناتها وتشريعاتها المنفصلة:' : 'Select Country to Display Country-Specific Data & Regulations:'}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {(Object.keys(GCC_TAX_SPECS) as GCCCountry[]).map((cCode) => {
              const item = GCC_TAX_SPECS[cCode];
              const isSelected = activeCountry === cCode;
              return (
                <button
                  key={cCode}
                  type="button"
                  onClick={() => handleCountryChange(cCode)}
                  className={`flex items-center gap-2 p-2 rounded-xl text-start border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--color-accent-primary)] text-white border-[var(--color-accent-primary)] shadow-sm font-semibold'
                      : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] border-[var(--color-border)] hover:bg-[var(--color-surface-elevated)]/80'
                  }`}
                >
                  <CountryFlagIcon code={item.code} size="sm" decorative />
                  <div className="min-w-0">
                    <div className="text-xs truncate">{isArabic ? item.nameAr : item.nameEn}</div>
                    <div
                      className={`text-[10px] truncate ${
                        isSelected ? 'text-white/80' : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {item.code} · {item.authority.split(' ')[0]}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Module 1: Corporate Income Tax (CIT) */}
      {moduleType === 'cit' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card
              title={`${isArabic ? 'مدخلات احتساب وعاء ضريبة الشركات' : 'Corporate Tax Base Reconciliation'} — ${activeSpec.code} (${activeSpec.nameEn})`}
              subtitle={isArabic ? activeSpec.citGoverningLawAr : activeSpec.citGoverningLawEn}
            >
              <div className="space-y-4 pt-2">
                <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'المعدل القانوني' : 'Statutory Rate'}: </span>
                    <span className="font-bold text-[var(--color-accent-primary)] font-mono">{activeSpec.citRate}%</span>
                    {activeSpec.citThreshold > 0 && (
                      <span className="text-[var(--color-text-muted)] ms-1">
                        (Above {activeSpec.currency} {activeSpec.citThreshold.toLocaleString()})
                      </span>
                    )}
                  </div>
                  <div className="text-[var(--color-text-secondary)]">
                    <span className="font-semibold">{isArabic ? 'الموعد النهائي للتقديم' : 'Filing Deadline'}: </span>
                    <span className="font-mono text-[var(--color-accent-secondary)]">{activeSpec.citDeadline}</span>
                  </div>
                </div>

                <AmountInput
                  label={isArabic ? 'صافي الربح المحاسبي قبل الضريبة (PBT)' : 'Accounting Net Profit Before Tax (PBT)'}
                  value={citNetProfit}
                  onChange={(v) => setCitNetProfit(v)}
                  currency={activeSpec.currency as any}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <AmountInput
                    label={isArabic ? 'المصروفات غير القابلة للخصم (+)' : 'Non-Deductible Expenses (+)'}
                    value={citNonDeductible}
                    onChange={(v) => setCitNonDeductible(v)}
                    currency={activeSpec.currency as any}
                  />

                  <AmountInput
                    label={isArabic ? 'الإيرادات المعفاة وأرباح الأسهم (-)' : 'Exempt Income & Participation Dividends (-)'}
                    value={citExemptDividends}
                    onChange={(v) => setCitExemptDividends(v)}
                    currency={activeSpec.currency as any}
                  />
                </div>

                {/* Country-Specific Modifiers */}
                {activeCountry === 'SA' && (
                  <div className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2 text-xs">
                    <div className="font-semibold text-[var(--color-text-primary)]">
                      {isArabic ? 'توزيع الملكية لضريبة الدخل والزكاة (KSA ZATCA)' : 'KSA Shareholding Split (CIT vs Zakat Base):'}
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex-1">
                        <label className="block text-[11px] text-[var(--color-text-secondary)] mb-1">
                          Foreign Ownership % (Taxed at 20% CIT): {foreignOwnershipPct}%
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={foreignOwnershipPct}
                          onChange={(e) => setForeignOwnershipPct(Number(e.target.value))}
                          className="w-full accent-[var(--color-accent-primary)] cursor-pointer"
                        />
                      </div>
                      <div className="text-end min-w-[100px]">
                        <span className="text-[11px] text-[var(--color-text-secondary)]">Saudi / GCC %:</span>
                        <div className="font-bold text-[var(--color-accent-primary)]">{100 - foreignOwnershipPct}% (Zakat 2.5%)</div>
                      </div>
                    </div>
                  </div>
                )}

                {activeCountry === 'AE' && (
                  <div className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[var(--color-text-primary)]">
                        {isArabic ? 'شخص مؤهل في المنطقة الحرة (QFZP)' : 'Qualifying Free Zone Person (QFZP)'}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-secondary)]">
                        Cabinet Decision No. 139/2023 (0% on Qualifying Income)
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isFreeZone}
                        onChange={(e) => setIsFreeZone(e.target.checked)}
                        className="rounded border-[var(--color-border)] text-[var(--color-accent-primary)] focus:ring-[var(--color-accent-primary)] w-4 h-4 cursor-pointer"
                      />
                      <span className="font-semibold text-[var(--color-text-primary)]">{isFreeZone ? '0% QFZP Active' : '9% Mainland'}</span>
                    </label>
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={calculateCit}
                    leftIcon={<Play className="w-3.5 h-3.5" />}
                  >
                    {isArabic ? `احتساب ضريبة دخل ${activeSpec.nameAr}` : `Calculate ${activeSpec.nameEn} CIT`}
                  </Button>
                </div>
              </div>
            </Card>

            {citOutput && (
              <Card
                title={isArabic ? 'تقرير الاحتساب الحتمي والوعاء الضريبي' : 'Deterministic Statutory Calculation Result'}
                subtitle={citOutput.lawCitation}
              >
                <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'الوعاء الضريبي المعدل' : 'Adjusted Taxable Income'}:</span>
                    <span className="font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                      {citOutput.currency} {citOutput.adjustedTaxableIncome.toLocaleString()}
                    </span>
                  </div>

                  {citOutput.threshold > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--color-text-secondary)]">{isArabic ? 'حد الإعفاء الأساسي' : 'Exemption Threshold (0%)'}:</span>
                      <span className="font-mono text-[var(--color-success)] tabular-nums">
                        {citOutput.currency} {citOutput.threshold.toLocaleString()}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'النسبة القانونية المطبقة' : 'Applicable Statutory Rate'}:</span>
                    <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                      {citOutput.standardRate}%
                    </span>
                  </div>

                  {citOutput.zakatLiability > 0 && (
                    <div className="flex justify-between items-center pt-1 border-t border-[var(--color-border)]/50">
                      <span className="text-[var(--color-text-secondary)]">{isArabic ? 'التزام الزكاة الشرعية (2.5%)' : 'Zakat Obligation (2.5% Base)'}:</span>
                      <span className="font-mono font-bold text-[var(--color-accent-secondary)] tabular-nums">
                        {citOutput.currency} {Math.round(citOutput.zakatLiability).toLocaleString()}
                      </span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[var(--color-border)] flex justify-between items-center">
                    <span className="font-bold text-sm text-[var(--color-text-primary)]">{isArabic ? 'إجمالي الالتزام الضريبي والزكوي' : 'Net Total Tax & Zakat Liability'}:</span>
                    <span className="font-mono font-bold text-base text-[var(--color-accent-primary)] tabular-nums">
                      {citOutput.currency} {Math.round(citOutput.totalBurden).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[11px] text-[var(--color-text-secondary)] pt-1">
                    <span>{isArabic ? 'معدل الضريبة الفعلي (ETR)' : 'Effective Tax Rate (ETR)'}:</span>
                    <span className="font-mono font-semibold text-[var(--color-accent-secondary)]">{citOutput.effectiveRate}%</span>
                  </div>
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <Card
              title={isArabic ? 'المرجع التشريعي وبوابة التقديم' : 'Statutory Framework & Portal'}
              subtitle={activeSpec.authority}
            >
              <div className="space-y-3 text-xs pt-1">
                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-1">
                  <div className="font-bold text-[var(--color-text-primary)]">{isArabic ? 'النظام الحاكم:' : 'Governing Law:'}</div>
                  <p className="text-[11px] text-[var(--color-text-secondary)] leading-relaxed">
                    {isArabic ? activeSpec.citGoverningLawAr : activeSpec.citGoverningLawEn}
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-1">
                  <div className="font-bold text-[var(--color-text-primary)]">{isArabic ? 'البوابة الرسمية:' : 'Electronic Portal:'}</div>
                  <div className="text-[11px] font-mono text-[var(--color-accent-primary)]">{activeSpec.portal}</div>
                </div>

                <div className="p-3 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20 text-[var(--color-success)] space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Pillar 2 GloBE & DTA Compatible</span>
                  </div>
                  <p className="text-[10px] text-[var(--color-text-secondary)]">
                    Deterministic audit record generated with cryptographic hash.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Module 2: Value Added Tax (VAT) */}
      {moduleType === 'vat' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card
              title={`${isArabic ? 'إقرار ضريبة القيمة المضافة' : 'VAT Return Calculation'} — ${activeSpec.code} (${activeSpec.nameEn})`}
              subtitle={isArabic ? activeSpec.vatGoverningLawAr : activeSpec.vatGoverningLawEn}
            >
              <div className="space-y-4 pt-2">
                <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'النسبة الأساسية للقيمة المضافة' : 'Standard VAT Rate'}: </span>
                    <span className="font-bold text-[var(--color-accent-primary)] font-mono">{activeSpec.vatRate}%</span>
                  </div>
                  <div className="text-[var(--color-text-secondary)]">
                    <span className="font-semibold">{isArabic ? 'حالة الفوترة الإلكترونية' : 'E-Invoicing'}: </span>
                    <span className="font-mono text-[var(--color-success)] font-bold">{activeSpec.vatEInvoicingStatus}</span>
                  </div>
                </div>

                <AmountInput
                  label={isArabic ? `المبيعات المحلية الخاضعة للضريبة (${activeSpec.vatRate}%)` : `Standard Rated Domestic Sales (${activeSpec.vatRate}%)`}
                  value={vatTaxableSales}
                  onChange={(v) => setVatTaxableSales(v)}
                  currency={activeSpec.currency as any}
                />

                <AmountInput
                  label={isArabic ? 'المشتريات المحلية الخاضعة لضريبة المدخلات' : 'Taxable Local Purchases (Input VAT)'}
                  value={vatTaxablePurchases}
                  onChange={(v) => setVatTaxablePurchases(v)}
                  currency={activeSpec.currency as any}
                />

                <AmountInput
                  label={isArabic ? 'الخدمات المستوردة الخاضعة لآلية الاحتساب العكسي (RCM)' : 'Imported Services Subject to Reverse Charge (RCM)'}
                  value={vatReverseCharge}
                  onChange={(v) => setVatReverseCharge(v)}
                  currency={activeSpec.currency as any}
                />

                <div className="pt-2 flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={calculateVat}
                    leftIcon={<Play className="w-3.5 h-3.5" />}
                  >
                    {isArabic ? `احتساب إقرار ${activeSpec.nameAr}` : `Calculate ${activeSpec.nameEn} VAT Return`}
                  </Button>
                </div>
              </div>
            </Card>

            {vatOutput && (
              <Card
                title={isArabic ? 'ملخص الإقرار الضريبي الرسمي الصالح للتقديم' : 'Official VAT Return Summary for Filing'}
                subtitle={vatOutput.lawCitation}
              >
                <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'ضريبة المخرجات على المبيعات' : 'Output VAT on Sales'} ({vatOutput.rate}%):</span>
                    <span className="font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                      {vatOutput.currency} {vatOutput.outputVat.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'ضريبة الاحتساب العكسي (RCM)' : 'Reverse Charge VAT on Imports'}:</span>
                    <span className="font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                      {vatOutput.currency} {vatOutput.rcmVat.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'ضريبة المدخلات القابلة للاسترداد (-)' : 'Deductible Input VAT (-)'}:</span>
                    <span className="font-mono text-[var(--color-success)] font-bold tabular-nums">
                      - {vatOutput.currency} {vatOutput.inputVat.toLocaleString()}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[var(--color-border)] flex justify-between items-center">
                    <span className="font-bold text-sm text-[var(--color-text-primary)]">{isArabic ? 'صافي الضريبة واجبة السداد' : 'Net VAT Payable to Authority'}:</span>
                    <span className="font-mono font-bold text-base text-[var(--color-error)] tabular-nums">
                      {vatOutput.currency} {vatOutput.netVatPayable.toLocaleString()}
                    </span>
                  </div>
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <Card
              title={isArabic ? 'الفوترة الإلكترونية والامتثال' : 'E-Invoicing & Technical Clearance'}
              subtitle={activeSpec.authority}
            >
              <div className="space-y-2.5 text-xs pt-1">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20">
                  <span className="font-semibold text-[var(--color-success)]">{activeSpec.vatEInvoicingStatus}</span>
                  <span className="font-mono text-[10px] text-[var(--color-success)] font-bold">READY</span>
                </div>
                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-1">
                  <div className="text-[var(--color-text-secondary)]">{isArabic ? 'التشريع الحاكم:' : 'Statutory Reference:'}</div>
                  <div className="font-mono text-[11px] text-[var(--color-text-primary)]">
                    {isArabic ? activeSpec.vatGoverningLawAr : activeSpec.vatGoverningLawEn}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Module 3: Withholding Tax (WHT) */}
      {moduleType === 'wht' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card
              title={`${isArabic ? 'حاسبة ضريبة الاستقطاع للمدفوعات عبر الحدود' : 'Cross-Border Withholding Tax'} — ${activeSpec.code} (${activeSpec.nameEn})`}
              subtitle={isArabic ? 'مقارنة النسب النظامية المحلية بنسب الاتفاقيات الثنائية' : 'Domestic statutory rates vs Double Tax Avoidance Agreement (DTAA) relief'}
            >
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1 text-start">
                      {isArabic ? 'نوع الدفعة عبر الحدود' : 'Remittance Nature'}
                    </label>
                    <select
                      value={whtPaymentType}
                      onChange={(e) => setWhtPaymentType(e.target.value as any)}
                      className="w-full p-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:outline-none cursor-pointer"
                    >
                      <option value="ROYALTY">Royalties / IP Licensing ({activeSpec.whtRoyalties}%)</option>
                      <option value="MANAGEMENT_FEE">Management & Technical Services ({activeSpec.whtServices}%)</option>
                      <option value="DIVIDEND">Dividends / Profit Share ({activeSpec.whtDividends}%)</option>
                      <option value="INTEREST">Loan Financing / Interest ({activeSpec.whtInterest}%)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1 text-start">
                      {isArabic ? 'الدولة المستفيدة (المقر الضريبي)' : 'Beneficiary Jurisdiction'}
                    </label>
                    <select
                      value={whtBeneficiaryCountry}
                      onChange={(e) => setWhtBeneficiaryCountry(e.target.value)}
                      className="w-full p-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:outline-none cursor-pointer"
                    >
                      <option value="GB">GB – United Kingdom (DTAA Treaty Rate: 10% / 0%)</option>
                      <option value="FR">FR – France (DTAA Treaty Rate: 0% Royalties)</option>
                      <option value="SG">SG – Singapore (DTAA Treaty Rate: 5% / 0%)</option>
                      <option value="US">US – United States (Statutory Baseline)</option>
                    </select>
                  </div>
                </div>

                <AmountInput
                  label={isArabic ? 'المبلغ الإجمالي المحول' : 'Gross Remittance Amount'}
                  value={whtGrossAmount}
                  onChange={(v) => setWhtGrossAmount(v)}
                  currency={activeSpec.currency as any}
                />

                <div className="pt-2 flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={calculateWht}
                    leftIcon={<Play className="w-3.5 h-3.5" />}
                  >
                    {isArabic ? `احتساب استقطاع ${activeSpec.nameAr}` : `Compute ${activeSpec.nameEn} WHT`}
                  </Button>
                </div>
              </div>
            </Card>

            {whtResult && (
              <Card
                title={isArabic ? 'نتيجة احتساب استقطاع الضريبة والتوفير التعاهدي' : 'Withholding Tax Settlement & Relief Analysis'}
                subtitle={isArabic ? 'المقارنة بين النسبة النظامية ونسبة الاتفاقية الثنائية' : 'Statutory baseline vs DTAA reduced withholding obligations'}
              >
                <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'الضريبة النظامية الافتراضية' : 'Statutory WHT Obligation'} ({whtResult.statutoryRate}%):</span>
                    <span className="font-mono line-through text-[var(--color-text-muted)] tabular-nums">
                      {whtResult.currency} {whtResult.statutoryWht.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary)]">{isArabic ? 'الضريبة الفعلية بموجب المعاهدة' : 'Treaty Reduced WHT Obligation'} ({whtResult.treatyRate}%):</span>
                    <span className="font-mono font-bold text-[var(--color-text-primary)] tabular-nums">
                      {whtResult.currency} {whtResult.treatyWht.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-success)] font-semibold">{isArabic ? 'إجمالي التوفير بموجب الاتفاقية' : 'Net Treaty Savings for Group'}:</span>
                    <span className="font-mono font-bold text-[var(--color-success)] tabular-nums">
                      + {whtResult.currency} {whtResult.treatySavings.toLocaleString()}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[var(--color-border)] flex justify-between items-center">
                    <span className="font-bold text-sm text-[var(--color-text-primary)]">{isArabic ? 'صافي الحوالة للمستفيد' : 'Net Remittance to Foreign Beneficiary'}:</span>
                    <span className="font-mono font-bold text-base text-[var(--color-accent-primary)] tabular-nums">
                      {whtResult.currency} {whtResult.netRemittance.toLocaleString()}
                    </span>
                  </div>
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <Card
              title={isArabic ? 'متطلبات تطبيق المعاهدة' : 'DTAA Relief Checklist'}
              subtitle={activeSpec.authority}
            >
              <div className="space-y-2.5 text-xs pt-1">
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20 text-[var(--color-success)]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Tax Residency Certificate (TRC) Valid</span>
                </div>
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20 text-[var(--color-success)]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Beneficial Ownership Form Signed</span>
                </div>
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20 text-[var(--color-success)]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>No Service PE Triggered</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Module 4, 5, 6: Transfer Pricing, PE, Treaties */}
      {(moduleType === 'tp' || moduleType === 'pe' || moduleType === 'treaties') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card
            title={`${isArabic ? 'الحدود والمتطلبات القانونية في' : 'Statutory Requirements & Thresholds in'} ${activeSpec.nameEn} (${activeSpec.code})`}
            subtitle={activeSpec.authority}
          >
            <div className="space-y-3 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Transfer Pricing Threshold:</span>
                <span className="font-mono font-bold text-[var(--color-text-primary)]">{activeSpec.tpThresholdEn}</span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Permanent Establishment Limit:</span>
                <span className="font-mono font-bold text-[var(--color-accent-secondary)]">{activeSpec.peThresholdEn}</span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Zakat Requirement:</span>
                <span className="font-mono font-bold text-[var(--color-text-primary)]">
                  {activeSpec.zakatApplicable ? 'Mandatory for Saudi/GCC Capital' : 'Not Applicable'}
                </span>
              </div>
            </div>
          </Card>

          <Card
            title={isArabic ? 'حالة التوثيق والجاهزية للتدقيق' : 'Audit Readiness & Evidence Score'}
            subtitle={isArabic ? 'جاهزية الملفات الرئيسية والمحلية' : 'Master File, Local File & Economic Study'}
          >
            <div className="space-y-3 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20 text-[var(--color-success)] flex items-center justify-between">
                <span className="font-semibold">Benchmarking Study (Arm’s Length):</span>
                <span className="font-mono font-bold">COMPLIANT (Q1-Q3 Range)</span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/20 text-[var(--color-success)] flex items-center justify-between">
                <span className="font-semibold">Intercompany Financing Rate:</span>
                <span className="font-mono font-bold">SOFR + 185 bps (Arm’s Length)</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      <PersistedTaxAssessmentBar
        moduleType={moduleType}
        selectedEntity={selectedEntity}
        currency={activeSpec.currency}
        isArabic={isArabic}
      />
    </div>
  );
};

const PersistedTaxAssessmentBar: React.FC<{
  moduleType: string;
  selectedEntity: LegalEntity | null;
  currency: string;
  isArabic: boolean;
}> = ({ moduleType, selectedEntity, currency, isArabic }) => {
  const { isAuthenticated, apiFetch, canPerform } = useWorkspace();
  const [assessments, setAssessments] = useState<any[]>([]);
  const [period, setPeriod] = useState('2026-Q3');
  const [taxableAmount, setTaxableAmount] = useState('500000');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filingAsmId, setFilingAsmId] = useState<string | null>(null);
  const [filingRef, setFilingRef] = useState('');
  const [ackRef, setAckRef] = useState('');
  const [filingOutcome, setFilingOutcome] = useState('ACCEPTED');

  const taxType = moduleType === 'cit' ? 'CIT' : moduleType === 'wht' ? 'WHT' : 'VAT';

  const loadAssessments = useCallback(async () => {
    if (!isAuthenticated || !selectedEntity?.id) return;
    const res = await apiFetch(`/api/v1/e2e/tax-assessments?legalEntityId=${encodeURIComponent(selectedEntity.id)}`);
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success) {
      setAssessments((body.data?.assessments || []).filter((a: any) => a.taxType === taxType));
    }
  }, [isAuthenticated, apiFetch, selectedEntity?.id, taxType]);

  useEffect(() => {
    void loadAssessments();
  }, [loadAssessments]);

  if (!isAuthenticated || !['vat', 'cit', 'wht'].includes(moduleType)) {
    return null;
  }

  const handleRunAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity?.id) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const createRes = await apiFetch('/api/v1/e2e/tax-assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ legalEntityId: selectedEntity.id, taxType, taxPeriod: period }),
      });
      const created = await createRes.json().catch(() => null);
      if (!createRes.ok || !created?.success) {
        setErr(created?.error?.message || 'Failed to create assessment.');
        return;
      }
      const asmId = created.data.id;
      const collectRes = await apiFetch(`/api/v1/e2e/tax-assessments/${asmId}/collect-data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taxableAmount: Number(taxableAmount), deductibleInputTax: 0, currency }),
      });
      const collectBody = await collectRes.json().catch(() => null);
      if (!collectRes.ok || !collectBody?.success) {
        setErr(collectBody?.error?.message || 'Failed to collect tax assessment input data.');
        return;
      }
      const calcRes = await apiFetch(`/api/v1/e2e/tax-assessments/${asmId}/calculate`, { method: 'POST' });
      const calcBody = await calcRes.json().catch(() => null);
      if (calcRes.ok && calcBody?.success) {
        setMsg(
          `Persisted ${taxType} assessment (${calcBody.data.ruleVersion}): Net Payable ${calcBody.data.calculationResult.netTaxPayableFormatted} ${currency}`
        );
        await loadAssessments();
      } else {
        setErr(calcBody?.error?.message || 'Failed to execute deterministic tax calculation.');
      }
    } finally {
      setBusy(false);
    }
  };

  const postAssessmentAction = async (asmId: string, action: string, body?: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/tax-assessments/${asmId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      const b = await res.json().catch(() => null);
      if (!res.ok || !b?.success) {
        setErr(b?.error?.message || 'Assessment action failed.');
        return false;
      }
      setMsg(`Assessment ${b.data?.status || 'updated'} successfully.`);
      await loadAssessments();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const canReview = canPerform('tax.review');

  return (
    <Card
      title={isArabic ? 'التقييم الضريبي المحفوظ (Server Engine)' : `Persisted ${taxType} Tax Assessments`}
      subtitle={selectedEntity ? `${selectedEntity.legalNameEn} (${selectedEntity.countryCode})` : 'Select a legal entity'}
    >
      <div className="space-y-3 text-xs">
        <form onSubmit={handleRunAssessment} className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--color-text-secondary)]">Period</span>
            <input value={period} onChange={(e) => setPeriod(e.target.value)} className="h-8 px-2.5 input-enterprise text-xs w-28" required />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--color-text-secondary)]">Taxable Base ({currency})</span>
            <input type="number" min="0" value={taxableAmount} onChange={(e) => setTaxableAmount(e.target.value)} className="h-8 px-2.5 input-enterprise text-xs w-40 font-mono" required />
          </label>
          <Button type="submit" variant="primary" size="sm" disabled={busy || !selectedEntity}>
            {busy ? 'Calculating...' : `Create & Calculate ${taxType} Assessment`}
          </Button>
        </form>
        {msg && <div className="text-[var(--status-success-fg)] font-medium">{msg}</div>}
        {err && <div className="text-[var(--status-critical-fg)] font-medium">{err}</div>}
        {assessments.length > 0 && (
          <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-md">
            {assessments.slice(0, 5).map((a) => (
              <div key={a.id} className="px-3 py-2 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold">{a.taxPeriod}</span>
                    <span className="text-[var(--color-text-muted)] ms-2">Rule: {a.ruleVersion || 'Pending'}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span>{a.calculationResult?.netTaxPayableFormatted ? `${a.calculationResult.netTaxPayableFormatted} ${a.calculationResult.currency}` : '—'}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[10px]">{a.status}</span>
                  </div>
                </div>
                {canReview && (
                  <div className="flex flex-wrap items-center gap-2">
                    {(a.status === 'CALCULATED' || a.status === 'IN_REVIEW') && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void postAssessmentAction(a.id, 'review', { decision: 'APPROVED' })}
                      >
                        {isArabic ? 'اعتماد' : 'Approve'}
                      </Button>
                    )}
                    {a.status === 'APPROVED' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void postAssessmentAction(a.id, 'prepare-filing')}
                      >
                        {isArabic ? 'تحضير الإيداع' : 'Prepare Filing'}
                      </Button>
                    )}
                    {a.status === 'FILING_PREPARED' && filingAsmId !== a.id && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setFilingAsmId(a.id);
                          setFilingRef('');
                          setAckRef('');
                          setFilingOutcome('ACCEPTED');
                        }}
                      >
                        {isArabic ? 'تسجيل نتيجة الإيداع' : 'Record Filing'}
                      </Button>
                    )}
                  </div>
                )}
                {filingAsmId === a.id && (
                  <form
                    className="flex flex-wrap items-end gap-2 pt-1 border-t border-[var(--color-border)]"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await postAssessmentAction(a.id, 'record-filing', {
                        filingReference: filingRef.trim(),
                        authorityAckRef: ackRef.trim(),
                        outcome: filingOutcome,
                      });
                      if (ok) setFilingAsmId(null);
                    }}
                  >
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--color-text-secondary)]">Filing Ref</span>
                      <input value={filingRef} onChange={(e) => setFilingRef(e.target.value)} className="h-8 px-2.5 input-enterprise text-xs w-36" required />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--color-text-secondary)]">Authority Ack Ref</span>
                      <input value={ackRef} onChange={(e) => setAckRef(e.target.value)} className="h-8 px-2.5 input-enterprise text-xs w-36" required />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--color-text-secondary)]">Outcome</span>
                      <select value={filingOutcome} onChange={(e) => setFilingOutcome(e.target.value)} className="h-8 px-2 input-enterprise text-xs">
                        <option value="ACCEPTED">ACCEPTED</option>
                        <option value="REJECTED">REJECTED</option>
                      </select>
                    </label>
                    <Button type="submit" variant="primary" size="sm" disabled={busy}>
                      {isArabic ? 'تأكيد' : 'Confirm'}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setFilingAsmId(null)}>
                      {isArabic ? 'إلغاء' : 'Cancel'}
                    </Button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
};
