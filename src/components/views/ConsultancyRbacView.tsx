import React, { useState } from 'react';
import {
  Shield,
  Lock,
  Globe,
  Users,
  Building2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Sliders,
  ChevronRight,
  Search,
  Scale,
  DollarSign,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import {
  CONSULTANCY_PERSONAS,
  CONSULTANCY_CLIENTS,
  GCC_COUNTRY_CONFIGS,
} from '../../data/consultancyData';
import { ConsultancyUserPersona, ConsultancyRole } from '../../types/rbac';
import { GCCCountry } from '../../types/architecture';
import { CountryFlagIcon } from '../country';
import { Language } from '../../i18n/translations';

interface ConsultancyRbacViewProps {
  currentPersona: ConsultancyUserPersona;
  onSelectPersona: (persona: ConsultancyUserPersona) => void;
  currentLang: Language;
}

export const ConsultancyRbacView: React.FC<ConsultancyRbacViewProps> = ({
  currentPersona,
  onSelectPersona,
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const [selectedRoleTab, setSelectedRoleTab] = useState<ConsultancyRole>('TAX_CONSULTANT');
  const [selectedComparisonCountry, setSelectedComparisonCountry] = useState<GCCCountry>('SA');

  const activePersonaDetail =
    CONSULTANCY_PERSONAS.find((p) => p.role === selectedRoleTab) || CONSULTANCY_PERSONAS[0];

  const countryConfig = GCC_COUNTRY_CONFIGS[selectedComparisonCountry];
  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="space-y-6">
      {/* Hero / Architecture Introduction */}
      <div className="p-5 sm:p-6 bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <Shield className="w-5 h-5 text-[var(--color-accent-primary)]" />
              <span>{isArabic ? 'التحكم بالوصول والصلاحيات' : 'Access Control & Permissions'}</span>
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              {isArabic
                ? 'المستخدم ← الدور ← الدولة ← العميل ← الوحدة'
                : 'User → Role → Jurisdiction → Client → Module'}
            </p>
          </div>

          {/* Access Model Flow diagram */}
          <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-[var(--color-text-primary)]">User</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--color-accent-primary)] rtl:rotate-180" />
            <span className="text-[var(--color-text-primary)]">Role</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--color-accent-primary)] rtl:rotate-180" />
            <span className="text-[var(--color-accent-primary)] font-bold">Country</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--color-accent-primary)] rtl:rotate-180" />
            <span className="text-[var(--color-text-primary)]">Client</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--color-accent-primary)] rtl:rotate-180" />
            <span className="text-[var(--color-text-primary)]">Module</span>
          </div>
        </div>
      </div>

      {/* 11 Roles Breakdown Interactive Matrix */}
      <Card
        title={isArabic ? 'الأدوار والصلاحيات' : 'Roles & Access Scope'}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Role List (11 Roles) */}
          <div className="lg:col-span-4 space-y-1.5">
            {CONSULTANCY_PERSONAS.map((persona, idx) => {
              const isSelected = selectedRoleTab === persona.role;
              const isCurrentActiveInApp = currentPersona.id === persona.id;

              return (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() => setSelectedRoleTab(persona.role)}
                  className={`w-full text-start p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                    isSelected
                      ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)]/10 shadow-2xs'
                      : 'border-[var(--color-border)]/60 bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-[var(--color-navy)] text-white border border-[var(--color-gold)]/40 flex items-center justify-center font-semibold text-[10px] shrink-0 select-none">
                      {getInitials(persona.nameEn)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[var(--color-text-primary)] truncate flex items-center gap-1.5">
                        <span>{idx + 1}. {isArabic ? persona.roleLabelAr : persona.roleLabelEn}</span>
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)] truncate font-mono">
                        {persona.nameEn} • {persona.assignedCountry === 'ALL' ? 'All GCC' : persona.assignedCountry}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 ms-2">
                    {persona.canSelectCountry ? (
                      <span className="text-[10px] font-medium text-[var(--color-success)]">
                        Global
                      </span>
                    ) : (
                      <Lock className="w-3 h-3 text-[var(--color-text-muted)]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Role Detail Card */}
          <div className="lg:col-span-8 p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]/30 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-[var(--color-navy)] text-white border-2 border-[var(--color-gold)]/60 flex items-center justify-center font-semibold text-sm shrink-0 select-none">
                  {getInitials(activePersonaDetail.nameEn)}
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--color-text-primary)]">
                    {isArabic ? activePersonaDetail.roleLabelAr : activePersonaDetail.roleLabelEn}
                  </div>
                  <div className="text-xs text-[var(--color-accent-primary)] font-medium">
                    {activePersonaDetail.nameEn} · {activePersonaDetail.email}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectPersona(activePersonaDetail)}
                className="px-3 py-1.5 rounded-lg bg-[var(--color-accent-primary)] text-white font-semibold text-xs hover:opacity-90 transition-opacity self-start sm:self-auto shadow-2xs cursor-pointer flex items-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{isArabic ? 'تفعيل هذا الدور الآن' : 'Switch App to this Persona'}</span>
              </button>
            </div>

            {/* Scope Summary Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="text-[10px] text-[var(--color-text-muted)] uppercase font-bold">Country Selection</div>
                <div className="font-bold text-[var(--color-text-primary)] mt-0.5 flex items-center gap-1">
                  {activePersonaDetail.canSelectCountry ? (
                    <span className="text-[var(--color-success)] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Allowed (All 6 Gulf Countries)
                    </span>
                  ) : (
                    <span className="text-[var(--color-text-secondary)] flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-[var(--color-accent-primary)]" /> Automatically Assigned & Locked
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="text-[10px] text-[var(--color-text-muted)] uppercase font-bold">Client Access Level</div>
                <div className="font-bold text-[var(--color-text-primary)] mt-0.5">
                  {activePersonaDetail.role === 'CLIENT_USER'
                    ? 'Own Entity Only'
                    : activePersonaDetail.hasFullCountryClientAccess
                    ? 'All Country Clients'
                    : `Assigned Clients (${activePersonaDetail.assignedClientIds.length})`}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="text-[10px] text-[var(--color-text-muted)] uppercase font-bold">Assigned Country</div>
                <div className="font-bold text-[var(--color-accent-primary)] mt-0.5">
                  {activePersonaDetail.assignedCountry === 'ALL'
                    ? 'All GCC'
                    : `${GCC_COUNTRY_CONFIGS[activePersonaDetail.assignedCountry]?.countryNameEn}`}
                </div>
              </div>
            </div>

            {/* Responsibilities */}
            <div>
              <div className="text-xs font-bold text-[var(--color-text-primary)] mb-2 uppercase tracking-wider">
                {isArabic ? 'المسؤوليات والصلاحيات التنفيذية' : 'Core Statutory Responsibilities & Permissions'}
              </div>
              <ul className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
                {(isArabic ? activePersonaDetail.responsibilitiesAr : activePersonaDetail.responsibilitiesEn).map(
                  (resp, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0 mt-0.5" />
                      <span>{resp}</span>
                    </li>
                  )
                )}
              </ul>
            </div>

            {/* Granular Permission Codes */}
            <div>
              <div className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1.5">
                Granted Granular Permission Codes
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activePersonaDetail.permissions.map((perm) => (
                  <span
                    key={perm}
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent-primary)] font-semibold"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Client Segregation Matrix */}
      <Card
        title={isArabic ? 'مصفوفة عزل العملاء' : 'Entity Segregation Matrix'}
      >

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs border-collapse">
            <thead className="bg-[var(--color-surface-elevated)]/80 border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
              <tr>
                <th className="py-2.5 px-3 text-start">KSA Client Name</th>
                <th className="py-2.5 px-3 text-start">Commercial Reg & TIN</th>
                <th className="py-2.5 px-3 text-center">Ahmed (Tax Consultant)</th>
                <th className="py-2.5 px-3 text-center">Omar (Senior Consultant)</th>
                <th className="py-2.5 px-3 text-center">Tariq (Practice Manager)</th>
                <th className="py-2.5 px-3 text-center">Faizur (Super Admin)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/50 text-[var(--color-text-primary)]">
              {CONSULTANCY_CLIENTS.filter((c) => c.country === 'SA').map((client) => {
                const ahmedHasAccess = client.id !== 'cli-sa-04';
                const omarHasAccess = client.id !== 'cli-sa-02';

                return (
                  <tr key={client.id} className="hover:bg-[var(--color-surface-elevated)]/30 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-bold text-[var(--color-text-primary)]">{client.nameEn}</div>
                      <div className="text-[10px] text-[var(--color-text-muted)]">{client.code} • {client.industry}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[var(--color-text-secondary)]">
                      CR: {client.commercialRegNumber}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {ahmedHasAccess ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                          <CheckCircle2 className="w-3 h-3" /> Granted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-error)]/10 text-[var(--color-error)] border border-[var(--color-error)]/20">
                          <XCircle className="w-3 h-3" /> Blocked (Ethical Wall)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {omarHasAccess ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                          <CheckCircle2 className="w-3 h-3" /> Granted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-error)]/10 text-[var(--color-error)] border border-[var(--color-error)]/20">
                          <XCircle className="w-3 h-3" /> Blocked
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20">
                        <CheckCircle2 className="w-3 h-3" /> All KSA (Manager)
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-success)]/10 text-[var(--color-success)] border border-[var(--color-success)]/20">
                        <CheckCircle2 className="w-3 h-3" /> Full GCC
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Country-Specific Tax & Financial Configuration */}
      <Card
        title={isArabic ? 'إعدادات الدول الضريبية' : 'Jurisdiction Settings'}
      >
        <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-2 overflow-x-auto text-xs font-semibold mb-4">
          {(['QA', 'SA', 'AE', 'BH', 'KW', 'OM'] as GCCCountry[]).map((code) => {
            const cfg = GCC_COUNTRY_CONFIGS[code];
            const isSelected = selectedComparisonCountry === code;

            return (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedComparisonCountry(code)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-[var(--color-accent-primary)] text-white shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                <CountryFlagIcon code={code} size="sm" decorative />
                <span>{cfg.countryNameEn}</span>
                <span className="font-mono text-[10px] opacity-80">({cfg.currency})</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-1">
            <div className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase">Tax Authority & Portal</div>
            <div className="text-sm font-bold text-[var(--color-text-primary)]">{countryConfig.taxAuthorityName}</div>
            <div className="text-[11px] text-[var(--color-accent-primary)] font-mono">{countryConfig.electronicPortal}</div>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-1">
            <div className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase">Sovereign Currency</div>
            <div className="text-sm font-bold text-[var(--color-accent-primary)]">
              {countryConfig.currency} — {countryConfig.currencySymbol}
            </div>
            <div className="text-[11px] text-[var(--color-text-secondary)]">All ledgers, invoices & calculations localized</div>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-1">
            <div className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase">Corporate Tax Rate</div>
            <div className="text-sm font-bold text-[var(--color-text-primary)]">{countryConfig.standardCitRate}</div>
            <div className="text-[11px] text-[var(--color-text-muted)] font-mono">{countryConfig.governingLaw}</div>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-1">
            <div className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase">Standard VAT Rate</div>
            <div className="text-sm font-bold text-[var(--color-text-primary)]">
              {countryConfig.standardVatRate > 0 ? `${countryConfig.standardVatRate}%` : 'Draft / Not yet enforced'}
            </div>
            <div className="text-[11px] text-[var(--color-text-secondary)]">Apportionment & Reverse Charge active</div>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-1">
            <div className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase">Withholding Tax (WHT)</div>
            <div className="text-sm font-bold text-[var(--color-text-primary)]">
              Royalties: {countryConfig.whtRoyaltiesRate}% | Services: {countryConfig.whtServicesRate}%
            </div>
            <div className="text-[11px] text-[var(--color-text-secondary)]">Treaty relief & DTA verification integrated</div>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-1">
            <div className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase">E-Invoicing & Compliance Standard</div>
            <div className="text-sm font-bold text-[var(--color-text-primary)]">{countryConfig.eInvoicingStandard}</div>
            <div className="text-[11px] text-[var(--color-text-muted)]">{countryConfig.statutoryAuditThreshold}</div>
          </div>
        </div>
      </Card>
    </div>
  );
};
