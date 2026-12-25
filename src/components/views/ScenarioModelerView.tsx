import React, { useState } from 'react';
import {
  Layers,
  Sparkles,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileText,
  Sliders,
  Calculator,
  ShieldAlert,
  ArrowRight,
  Info,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { ScenarioModelerService } from '../../../packages/scenario-engine/src/index';
import { ScenarioImpactResult, ScenarioType } from '../../../packages/scenario-engine/src/types';
import { GCCCountry } from '../../types/architecture';
import { CountryFlagIcon } from '../country';
import { GCCJurisdiction } from '../../../packages/types/src';
import { Language } from '../../i18n/translations';

interface ScenarioModelerViewProps {
  selectedCountry?: GCCCountry | 'ALL';
  currentLang: Language;
}

export const ScenarioModelerView: React.FC<ScenarioModelerViewProps> = ({
  selectedCountry = 'ALL',
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const scenarioService = ScenarioModelerService.getInstance();

  const [scenarioType, setScenarioType] = useState<ScenarioType>('NEW_LEGAL_ENTITY');
  const [targetJurisdiction, setTargetJurisdiction] = useState<GCCJurisdiction>('AE');
  const [revenueInput, setRevenueInput] = useState<number>(5000000);
  const [costInput, setCostInput] = useState<number>(2000000);
  const [isFreeZone, setIsFreeZone] = useState<boolean>(true);
  const [qfzpPct, setQfzpPct] = useState<number>(100);

  const [activeSimulation, setActiveSimulation] = useState<ScenarioImpactResult | null>(() => {
    return scenarioService.simulateScenario({
      tenantId: 'tnt-gcc-holding-01',
      scenarioType: 'NEW_LEGAL_ENTITY',
      title: 'UAE Free Zone FinTech Expansion',
      description: 'Establishment of 0% Qualifying Free Zone Person entity in DIFC',
      targetJurisdiction: 'AE',
      projectedAnnualRevenue: 5000000,
      projectedAnnualCost: 2000000,
      projectedCrossBorderOutboundServices: 500000,
      isFreeZoneLocation: true,
      qualifyingFreeZoneIncomePct: 100,
      currency: 'AED',
      assumptions: ['100% qualifying income derived from foreign institutional counterparties'],
    });
  });

  const handleRunSimulation = () => {
    const result = scenarioService.simulateScenario({
      tenantId: 'tnt-gcc-holding-01',
      scenarioType,
      title: `${targetJurisdiction} Business Structure Modeling`,
      description: `Projected simulation for ${scenarioType} under ${targetJurisdiction} tax law`,
      targetJurisdiction,
      projectedAnnualRevenue: revenueInput,
      projectedAnnualCost: costInput,
      projectedCrossBorderOutboundServices: 500000,
      isFreeZoneLocation: isFreeZone,
      qualifyingFreeZoneIncomePct: qfzpPct,
      currency: targetJurisdiction === 'SA' ? 'SAR' : targetJurisdiction === 'QA' ? 'QAR' : targetJurisdiction === 'KW' ? 'KWD' : targetJurisdiction === 'BH' ? 'BHD' : targetJurisdiction === 'OM' ? 'OMR' : 'AED',
      assumptions: [
        'Revenue is recognized under IFRS accounting standards',
        'Economic substance tests satisfied in target jurisdiction',
      ],
    });
    setActiveSimulation(result);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isArabic ? 'محاكي السيناريوهات الضريبية' : 'Tax Scenario Modeler'}</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isArabic
              ? 'نمذجة الكيانات القانونية والمدفوعات عبر الحدود والأثر الضريبي المتوقع'
              : 'Model entity structures, cross-border remittances, and projected cash-flow impact'}
          </p>
        </div>

        <div className="px-2.5 py-1 rounded bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning-fg)] text-[11px] font-mono font-semibold flex items-center gap-1.5 self-start md:self-auto">
          <Info className="w-3.5 h-3.5" />
          <span>SCENARIO ESTIMATE — NON-BINDING</span>
        </div>
      </div>

      {/* Simulator Inputs & Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls (Col 1-5) */}
        <div className="lg:col-span-5 space-y-4">
          <Card title={isArabic ? 'معايير وافتراضات السيناريو' : 'Scenario Modeling Parameters'}>
            <div className="space-y-3 text-xs pt-1">
              <div>
                <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                  Scenario Type:
                </label>
                <select
                  value={scenarioType}
                  onChange={(e) => setScenarioType(e.target.value as any)}
                  className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs focus:ring-2 focus:ring-[var(--focus-ring)]"
                >
                  <option value="NEW_LEGAL_ENTITY">New Legal Entity (e.g. Free Zone / Mainland)</option>
                  <option value="NEW_BRANCH">New Foreign Branch (PE Risk Evaluation)</option>
                  <option value="ACQUISITION_RESTRUCTURING">M&A Restructuring & Asset Transfer</option>
                  <option value="FOREIGN_PAYMENT">High-Value Foreign Payment & WHT Model</option>
                  <option value="RELATED_PARTY_TP">Transfer Pricing & Management Fees</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                    Target Jurisdiction:
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute start-2.5 pointer-events-none flex items-center">
                      <CountryFlagIcon code={targetJurisdiction} size="xs" decorative />
                    </span>
                    <select
                      value={targetJurisdiction}
                      onChange={(e) => setTargetJurisdiction(e.target.value as any)}
                      className="w-full ps-8 pe-2.5 py-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-mono font-bold"
                    >
                      <option value="AE">AE – United Arab Emirates</option>
                      <option value="SA">SA – Saudi Arabia</option>
                      <option value="QA">QA – Qatar</option>
                      <option value="BH">BH – Bahrain</option>
                      <option value="OM">OM – Oman</option>
                      <option value="KW">KW – Kuwait</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                    Location Zone:
                  </label>
                  <select
                    value={isFreeZone ? 'FREEZONE' : 'MAINLAND'}
                    onChange={(e) => setIsFreeZone(e.target.value === 'FREEZONE')}
                    className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-semibold"
                  >
                    <option value="FREEZONE">Qualifying Free Zone (0%)</option>
                    <option value="MAINLAND">Standard Mainland</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                    Projected Revenue:
                  </label>
                  <input
                    type="number"
                    value={revenueInput}
                    onChange={(e) => setRevenueInput(Number(e.target.value))}
                    className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--color-text-primary)] block mb-1">
                    Projected Cost Base:
                  </label>
                  <input
                    type="number"
                    value={costInput}
                    onChange={(e) => setCostInput(Number(e.target.value))}
                    className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {isFreeZone && (
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-semibold text-[var(--color-text-primary)]">Qualifying Free Zone Income %:</span>
                    <span className="font-mono font-bold text-[var(--color-accent-primary)]">{qfzpPct}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={qfzpPct}
                    onChange={(e) => setQfzpPct(Number(e.target.value))}
                    className="w-full accent-[var(--color-accent-primary)]"
                  />
                </div>
              )}

              <Button
                variant="primary"
                size="md"
                className="w-full mt-2"
                onClick={handleRunSimulation}
                leftIcon={<Calculator className="w-4 h-4" />}
              >
                Execute Digital Twin Simulation
              </Button>
            </div>
          </Card>
        </div>

        {/* Results & Projections (Col 6-12) */}
        <div className="lg:col-span-7 space-y-4">
          {activeSimulation && (
            <Card
              title={activeSimulation.title}
              subtitle={`Simulated under ${activeSimulation.jurisdiction} Tax Regime • Version ${activeSimulation.ruleVersionsUsed.join(', ')}`}
            >
              <div className="space-y-4 text-xs pt-1">
                {/* Statutory Disclaimer Box */}
                <div className="p-3 rounded-[var(--radius-standard)] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning-fg)] text-[11px] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>{activeSimulation.statutoryDisclaimer}</div>
                </div>

                {/* Key Financial Impact Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--color-border)] rounded-[var(--radius-large)] bg-[var(--color-surface)] divide-y sm:divide-y-0 sm:divide-x rtl:divide-x-reverse divide-[var(--color-border)]">
                  <div className="px-3.5 py-3">
                    <div className="text-[11px] text-[var(--color-text-muted)]">Estimated CIT liability</div>
                    <div className="font-display text-base font-semibold font-mono tabular-nums financial-isolate text-[var(--color-accent-primary)] mt-0.5">
                      {activeSimulation.estimatedCorporateTaxLiability.toLocaleString()} {targetJurisdiction === 'SA' ? 'SAR' : targetJurisdiction === 'QA' ? 'QAR' : 'AED'}
                    </div>
                  </div>

                  <div className="px-3.5 py-3">
                    <div className="text-[11px] text-[var(--color-text-muted)]">Estimated WHT exposure</div>
                    <div className="font-display text-base font-semibold font-mono tabular-nums financial-isolate text-[var(--status-warning-fg)] mt-0.5">
                      {activeSimulation.estimatedWhtLeakage.toLocaleString()} {targetJurisdiction === 'SA' ? 'SAR' : targetJurisdiction === 'QA' ? 'QAR' : 'AED'}
                    </div>
                  </div>

                  <div className="px-3.5 py-3">
                    <div className="text-[11px] text-[var(--color-text-muted)]">Net cash flow impact</div>
                    <div className="font-display text-base font-semibold font-mono tabular-nums financial-isolate text-[var(--status-success-fg)] mt-0.5">
                      {activeSimulation.cashFlowNetImpact.toLocaleString()} {targetJurisdiction === 'SA' ? 'SAR' : targetJurisdiction === 'QA' ? 'QAR' : 'AED'}
                    </div>
                  </div>
                </div>

                {/* Compliance & Documentation Requirements */}
                <div className="p-3.5 rounded-[var(--radius-large)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2">
                  <div className="font-semibold text-[var(--color-text-primary)] flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[var(--color-accent-primary)]" />
                    <span>Statutory Documentation Requirements</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {activeSimulation.documentationRequirements.map((doc, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-[11px] text-[var(--color-text-secondary)]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-accent-primary)] shrink-0" />
                        <span>{doc}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Identified Risks */}
                {activeSimulation.identifiedRisks.length > 0 && (
                  <div className="p-3.5 rounded-[var(--radius-large)] bg-[var(--status-warning-bg)]/60 border border-[var(--status-warning-border)] space-y-1.5">
                    <div className="font-semibold text-[var(--status-warning-fg)] flex items-center gap-1.5 text-xs">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>Identified Tax &amp; Substance Risks</span>
                    </div>
                    {activeSimulation.identifiedRisks.map((risk, idx) => (
                      <div key={idx} className="text-[11px] text-[var(--color-text-secondary)] flex items-start gap-2">
                        <span className="text-[var(--status-warning-fg)] font-bold">·</span>
                        <span>{risk}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
