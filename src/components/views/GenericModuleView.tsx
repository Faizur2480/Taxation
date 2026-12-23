import React, { useState, useMemo } from 'react';
import {
  FolderTree,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Send,
  Building2,
  ShieldCheck,
  Shield,
  FileText,
  Calendar,
  Lock,
  Globe,
  Sliders,
  Check,
  X,
  ExternalLink,
  Download,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { AIMessage } from '../../../packages/design-system/src/components/AIMessage';
import { AppRoute, OrganizationTenant } from '../../types/navigation';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { GCCCountry } from '../../types/architecture';
import { CountryFlagIcon } from '../country';
import { ConsultancyUserPersona, ConsultancyClient } from '../../types/rbac';
import {
  CONSULTANCY_CLIENTS,
  GCC_COUNTRY_CONFIGS,
  CONSULTANCY_PERSONAS,
} from '../../data/consultancyData';
import { ConsultancyRbacView } from './ConsultancyRbacView';

interface GenericModuleViewProps {
  route: AppRoute;
  currentOrg: OrganizationTenant;
  entities: LegalEntity[];
  selectedEntity: LegalEntity | null;
  selectedCountry?: GCCCountry | 'ALL';
  onSelectCountry?: (country: GCCCountry | 'ALL') => void;
  currentPersona?: ConsultancyUserPersona;
  onSelectPersona?: (persona: ConsultancyUserPersona) => void;
  visibleClients?: ConsultancyClient[];
  currentLang: Language;
  onNavigate: (route: AppRoute) => void;
}

export const GenericModuleView: React.FC<GenericModuleViewProps> = ({
  route,
  currentOrg,
  entities,
  selectedEntity,
  selectedCountry = 'ALL',
  onSelectCountry,
  currentPersona = CONSULTANCY_PERSONAS.find((p) => p.role === 'CLIENT_USER') || CONSULTANCY_PERSONAS[CONSULTANCY_PERSONAS.length - 1],
  onSelectPersona = () => {},
  visibleClients = [],
  currentLang,
  onNavigate,
}) => {
  const isArabic = currentLang === 'ar';

  // If settings / security route, render the full interactive RBAC & country architecture view!
  if (route === 'settings') {
    return (
      <ConsultancyRbacView
        currentPersona={currentPersona}
        onSelectPersona={onSelectPersona}
        currentLang={currentLang}
      />
    );
  }

  // Filter clients by country and persona assignment
  const displayedClients = useMemo(() => {
    if (selectedCountry === 'ALL') return visibleClients;
    return visibleClients.filter((c) => c.country === selectedCountry);
  }, [visibleClients, selectedCountry]);

  // AI Copilot state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string; citation?: string }>>([
    {
      role: 'assistant',
      content:
        'Enter a transaction or tax question for statutory reference (UAE, KSA, Qatar, Oman, Bahrain, Kuwait).',
      citation: 'UAE Federal Decree-Law No. 47/2022 · KSA ZATCA',
    },
  ]);

  const handleSendAi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    const userText = aiPrompt;
    const countryContext = selectedCountry === 'ALL' ? 'GCC Regional' : selectedCountry;
    setAiMessages((prev) => [
      ...prev,
      { role: 'user', content: userText },
      {
        role: 'assistant',
        content: `Statutory Evaluation for [${displayedClients[0]?.nameEn || currentOrg.nameEn}] under [${countryContext}] Jurisdiction:\n\n1. Deterministic Rule Check: Compliant with standard statutory thresholds.\n2. Cross-Border Treaty Relief: Applicable under double tax avoidance agreements.\n3. Recommendation: File electronic return on official portal prior to statutory due date with signed beneficial ownership declarations.`,
        citation: selectedCountry === 'QA'
          ? 'Qatar Income Tax Law No. 24 of 2018 (Article 11)'
          : selectedCountry === 'SA'
          ? 'KSA ZATCA Income Tax Bylaws & Resolution 3470'
          : selectedCountry === 'AE'
          ? 'UAE Federal Decree-Law No. 47 of 2022 (Article 18)'
          : 'GCC Unified Tax & Customs Secretariat Standard',
      },
    ]);
    setAiPrompt('');
  };

  // AI Copilot Route
  if (route === 'ai-copilot') {
    return (
      <div className="space-y-6">
        <div className="p-5 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <Cpu className="w-5 h-5 text-[var(--color-accent-primary)]" />
              <span>{isArabic ? 'المساعد الضريبي الذكي لدول الخليج' : 'GCC Tax Intelligence Copilot'}</span>
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              {isArabic
                ? 'استفسارات تشريعية حتمية مدعومة بالأسانيد القانونية وقرارات وزارات المالية الخليجية'
                : 'Deterministic statutory intelligence grounded in gazetted Gulf tax laws with statutory references'}
            </p>
          </div>
          <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20 self-start sm:self-auto">
            {selectedCountry === 'ALL' ? 'All GCC Laws Active' : `${selectedCountry} Law Scoped`}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card title={isArabic ? 'جلسة الاستشارة والبحث التشريعي' : 'Active Regulatory Consultation Session'}>
              <div className="space-y-4 max-h-[500px] overflow-y-auto p-2">
                {aiMessages.map((msg, idx) =>
                  msg.role === 'assistant' ? (
                    <AIMessage
                      key={idx}
                      content={msg.content}
                      deterministicCitation={msg.citation}
                    />
                  ) : (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs border border-[var(--color-border)] ms-auto max-w-[80%]"
                    >
                      {msg.content}
                    </div>
                  )
                )}
              </div>

              <form onSubmit={handleSendAi} className="mt-4 pt-3 border-t border-[var(--color-border)] flex gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={
                    isArabic
                      ? 'اطرح سؤالاً حول قوانين الضرائب القطرية، زاتكا السعودية، أو ضريبة الشركات الإماراتية...'
                      : 'Ask a query on Qatar GTA, KSA ZATCA, UAE Corporate Tax, or OECD GloBE...'
                  }
                  className="flex-1 p-2.5 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:ring-2 focus:ring-[var(--color-accent-primary)] focus:outline-none text-start"
                />
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  leftIcon={<Send className="w-3.5 h-3.5 rtl:rotate-180" />}
                >
                  {isArabic ? 'إرسال' : 'Query'}
                </Button>
              </form>
            </Card>
          </div>

          <div className="space-y-4">
            <Card title={isArabic ? 'المراجع التشريعية المفعلة' : 'Indexed Statutory Law Packs'}>
              <div className="space-y-2 text-xs pt-1">
                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                  <div className="font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                    <CountryFlagIcon code="QA" size="xs" decorative />
                    <span>Qatar Law No. 24 of 2018 (CIT)</span>
                  </div>
                  <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">GTA Dhareeba & QFC Concessionary Tax Guidelines</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                  <div className="font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                    <CountryFlagIcon code="SA" size="xs" decorative />
                    <span>KSA ZATCA Tax & Zakat Bylaws</span>
                  </div>
                  <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">Ministerial Resolution No. 3470 (Transfer Pricing) & FATOORA Phase 2</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                  <div className="font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                    <CountryFlagIcon code="AE" size="xs" decorative />
                    <span>UAE Federal Decree-Law No. 47 (CIT)</span>
                  </div>
                  <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">Cabinet Decision No. 139/2023 on Qualifying Free Zone Income</div>
                </div>
                <div className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                  <div className="font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                    <CountryFlagIcon code="ALL" size="xs" decorative />
                    <span>OECD Pillar 2 GloBE Model Rules</span>
                  </div>
                  <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">Transitional CbCR Safe Harbour Guidance (2024–2026)</div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // Legal Entities & Consultancy Clients Route (Country & Client-Segregated)
  if (route === 'entities' || route === 'companies') {
    return (
      <div className="space-y-6">
        <div className="p-5 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <FolderTree className="w-5 h-5 text-[var(--color-accent-primary)]" />
              <span>
                {route === 'companies'
                  ? (isArabic ? 'عملاء ومجموعات الاستشارات الضريبية' : 'Tax Consultancy Corporate Clients')
                  : (isArabic ? 'دليل العملاء والكيانات المسندة حسب الدور' : 'Client Assignment Directory & Operating Entities')}
              </span>
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              {isArabic
                ? `العملاء المعروضون مقيدون بدقة وفق تعيينك (${currentPersona.role}) ونطاق: ${selectedCountry === 'ALL' ? 'جميع دول الخليج' : selectedCountry}`
                : `Clients bounded by role assignment (${currentPersona.role}) and jurisdiction scope: ${selectedCountry === 'ALL' ? 'All GCC Jurisdictions' : selectedCountry}`}
            </p>
          </div>
          <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20 self-start sm:self-auto">
            {displayedClients.length} {displayedClients.length === 1 ? 'Client' : 'Clients'} Visible
          </span>
        </div>

        <Card
          title={
            selectedCountry === 'ALL'
              ? (isArabic ? 'قائمة العملاء المتاحين لك عبر دول الخليج' : 'Assigned GCC Consultancy Clients')
              : (isArabic ? `عملاء ${selectedCountry} المسندون لك` : `${selectedCountry} Assigned Consultancy Clients`)
          }
          subtitle={isArabic ? 'العملاء المسندون ضمن نطاقك' : 'Assigned clients within scope'}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
                <tr>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">Country</th>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">Client Organization Name</th>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">CR Number</th>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">TIN / TRN</th>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">Tax Authority</th>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">Currency</th>
                  <th className="py-2.5 px-3 text-start text-[11px] uppercase tracking-wider">Tax Regimes</th>
                  <th className="py-2.5 px-3 text-center text-[11px] uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]/50 text-[var(--color-text-primary)]">
                {displayedClients.map((client) => {
                  const cfg = GCC_COUNTRY_CONFIGS[client.country];

                  return (
                    <tr key={client.id} className="hover:bg-[var(--color-surface-elevated)]/40 transition-colors">
                      <td className="py-3 px-3 font-medium whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <CountryFlagIcon code={cfg?.countryCode || client.country} size="xs" decorative />
                          <span className="font-mono font-bold">{client.country}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[var(--color-text-primary)]">
                          {isArabic ? client.nameAr : client.nameEn}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted)]">{client.industry}</div>
                      </td>
                      <td className="py-3 px-3 font-mono">{client.commercialRegNumber}</td>
                      <td className="py-3 px-3 font-mono text-[var(--color-accent-primary)] font-semibold">
                        {client.tinOrTrn}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-[var(--color-text-secondary)]">{client.taxAuthority}</td>
                      <td className="py-3 px-3 font-mono text-[11px] font-bold text-[var(--color-accent-primary)]">
                        {client.primaryCurrency}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {client.taxTypes.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-secondary)]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                          {client.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  // Compliance & Statutory Deadlines (Country-Segregated)
  if (route === 'compliance') {
    const allDeadlines = [
      {
        country: 'SA',
        authority: 'ZATCA ERAD & FATOORA',
        titleEn: 'Q3 2026 VAT Return & Electronic Payment',
        date: '2026-10-31',
        status: 'CRITICAL_DUE',
        clientName: 'Saudi Operations Industrial CJSC',
      },
      {
        country: 'QA',
        authority: 'GTA Dhareeba',
        titleEn: 'Monthly Withholding Tax Declaration (Form 11)',
        date: '2026-11-15',
        status: 'DUE_SOON',
        clientName: 'Doha Petrochemical Logistics W.L.L.',
      },
      {
        country: 'AE',
        authority: 'FTA EmaraTax',
        titleEn: 'Corporate Tax Return Filing (FY2026)',
        date: '2026-12-31',
        status: 'ON_SCHEDULE',
        clientName: 'UAE Cloud & Tech Advisory FZ-LLC',
      },
      {
        country: 'BH',
        authority: 'NBR',
        titleEn: 'Monthly VAT Return (10% Standard Rate)',
        date: '2026-11-30',
        status: 'ON_SCHEDULE',
        clientName: 'Bahrain Regional Holding SPC',
      },
      {
        country: 'OM',
        authority: 'OTA',
        titleEn: 'Annual Corporate Income Tax Declaration',
        date: '2026-12-15',
        status: 'ON_SCHEDULE',
        clientName: 'Oman Logistics & Services LLC',
      },
    ];

    const filteredDeadlines = allDeadlines.filter(
      (d) => selectedCountry === 'ALL' || d.country === selectedCountry
    );

    return (
      <div className="space-y-6">
        <div className="p-5 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[var(--color-accent-primary)]" />
              <span>{isArabic ? 'التقويم الضريبي ومواعيد الإقرارات النظامية' : 'Statutory Compliance Calendar & Deadlines'}</span>
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              {isArabic
                ? `مواعيد الهيئات الضريبية المعتمدة لـ: ${selectedCountry === 'ALL' ? 'جميع دول الخليج' : selectedCountry}`
                : `Official authority filing windows for: ${selectedCountry === 'ALL' ? 'All GCC Jurisdictions' : selectedCountry}`}
            </p>
          </div>
          <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20 self-start sm:self-auto">
            100% On-Time Record
          </span>
        </div>

        <Card title={isArabic ? 'جدول الإقرارات والالتزامات النظامية' : 'Statutory Filing Obligations & Authority Gateways'}>
          <div className="space-y-3">
            {filteredDeadlines.map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-3">
                  <CountryFlagIcon code={item.country} size="md" decorative />
                  <div>
                    <div className="font-bold text-[var(--color-text-primary)]">{item.titleEn}</div>
                    <div className="text-[11px] text-[var(--color-text-secondary)] font-mono">
                      {item.authority} • <span className="text-[var(--color-accent-primary)] font-semibold">{item.clientName}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-end">
                    <div className="text-[10px] text-[var(--color-text-muted)] uppercase font-semibold">Statutory Due</div>
                    <div className="font-mono font-bold text-[var(--color-accent-primary)]">{item.date}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                      item.status === 'CRITICAL_DUE'
                        ? 'bg-[var(--color-error)]/10 text-[var(--color-error)] border-[var(--color-error)]/20'
                        : 'bg-[var(--color-success)]/10 text-[var(--color-success)] border-[var(--color-success)]/20'
                    }`}
                  >
                    {item.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  // E-Invoices Route (Country-Specific Standards)
  if (route === 'invoices') {
    return (
      <div className="space-y-6">
        <div className="p-5 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--color-accent-primary)]" />
              <span>{isArabic ? 'الفواتير الإلكترونية والختم المشفر' : 'E-Invoicing & Cryptographic Stamping'}</span>
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              {isArabic
                ? `أنظمة الفوترة الإلكترونية المعتمدة لـ: ${selectedCountry === 'ALL' ? 'جميع دول الخليج' : selectedCountry}`
                : `Country-specific e-invoicing verification (ZATCA FATOORA Phase 2, UAE Federal E-Billing, GTA Dhareeba)`}
            </p>
          </div>
          <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20 self-start sm:self-auto">
            Cryptographic Engine Active
          </span>
        </div>

        <Card title={isArabic ? 'سجل الفواتير الإلكترونية المصادق عليها' : 'Cleared Electronic Invoices & Clearance Hash'}>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead className="bg-[var(--color-surface-elevated)]/60 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
                <tr>
                  <th className="py-2.5 px-3 text-start">Invoice No.</th>
                  <th className="py-2.5 px-3 text-start">Client</th>
                  <th className="py-2.5 px-3 text-start">Standard</th>
                  <th className="py-2.5 px-3 text-start">Amount</th>
                  <th className="py-2.5 px-3 text-start">Cryptographic Hash / QR</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]/50 text-[var(--color-text-primary)]">
                {[
                  {
                    no: 'INV-2026-8910',
                    client: 'Saudi Operations Industrial CJSC',
                    std: 'ZATCA Phase 2 (UBL 2.1)',
                    amt: 'SAR 1,250,000',
                    hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
                    status: 'CLEARED_BY_ZATCA',
                  },
                  {
                    no: 'INV-2026-8911',
                    client: 'UAE Cloud & Tech Advisory FZ-LLC',
                    std: 'UAE MoF E-Billing',
                    amt: 'AED 450,000',
                    hash: 'a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e',
                    status: 'STAMPED_VERIFIED',
                  },
                  {
                    no: 'INV-2026-8912',
                    client: 'Doha Petrochemical Logistics W.L.L.',
                    std: 'GTA Dhareeba XML',
                    amt: 'QAR 380,000',
                    hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
                    status: 'PORTAL_SYNCHRONIZED',
                  },
                ].map((inv, idx) => (
                  <tr key={idx} className="hover:bg-[var(--color-surface-elevated)]/40 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-[var(--color-text-primary)]">{inv.no}</td>
                    <td className="py-3 px-3 font-semibold">{inv.client}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[var(--color-accent-primary)]">{inv.std}</td>
                    <td className="py-3 px-3 font-mono font-bold">{inv.amt}</td>
                    <td className="py-3 px-3 font-mono text-[10px] text-[var(--color-text-muted)] truncate max-w-[200px]">
                      {inv.hash}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                        {inv.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  // Default Fallback View for other routes
  return (
    <div className="space-y-6">
      <div className="p-5 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--color-text-primary)] capitalize">
            {route.replace('-', ' ')} — {selectedCountry === 'ALL' ? 'All GCC' : selectedCountry}
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            {isArabic
              ? `إدارة وتحليل البيانات المؤسسية والضريبية المعزولة لـ: ${selectedCountry === 'ALL' ? 'جميع دول الخليج' : selectedCountry}`
              : `Enterprise GCC Tax & Compliance management segregated for: ${selectedCountry === 'ALL' ? 'All GCC Jurisdictions' : selectedCountry}`}
          </p>
        </div>
        <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20 self-start sm:self-auto">
          Country Segregated ({currentPersona.role})
        </span>
      </div>

      <Card
        title={isArabic ? 'السجلات النظامية' : 'Operational Records'}
      >
        <div className="p-8 text-center space-y-2">
          <div className="w-10 h-10 mx-auto rounded-lg bg-[var(--color-success)]/10 flex items-center justify-center text-[var(--color-success)]">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-[var(--color-text-primary)]">
            {isArabic ? 'السجلات محدثة' : 'Records Up to Date'}
          </div>
          <p className="text-xs text-[var(--color-text-muted)] max-w-sm mx-auto">
            {isArabic
              ? `النطاق: ${selectedCountry === 'ALL' ? 'دول مجلس التعاون' : selectedCountry}`
              : `Displayed data and statutory calculations strictly scoped to ${selectedCountry === 'ALL' ? 'All GCC Jurisdictions' : selectedCountry} under active ${currentPersona.role} policies.`}
          </p>
        </div>
      </Card>
    </div>
  );
};
