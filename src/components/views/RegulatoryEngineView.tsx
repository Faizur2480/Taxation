import React, { useEffect, useState } from 'react';
import {
  Scale,
  ShieldCheck,
  GitBranch,
  ExternalLink,
} from 'lucide-react';
import { Card } from '../../../packages/design-system/src/components/Card';
import { Button } from '../../../packages/design-system/src/components/Button';
import { RegulatoryMonitoringService } from '../../../packages/regulatory-engine/src/index';
import { AuthoritativeRegulatorySource, RegulatoryReviewStatus } from '../../../packages/regulatory-engine/src/types';
import { GCCCountry } from '../../types/architecture';
import { Language } from '../../i18n/translations';
import { useWorkspace } from '../../context/WorkspaceContext';

interface RegulatoryEngineViewProps {
  selectedCountry?: GCCCountry | 'ALL';
  currentLang: Language;
}

export const RegulatoryEngineView: React.FC<RegulatoryEngineViewProps> = ({
  selectedCountry = 'ALL',
  currentLang,
}) => {
  const isArabic = currentLang === 'ar';
  const { apiFetch, isAuthenticated, canPerform } = useWorkspace();
  const regService = RegulatoryMonitoringService.getInstance();
  const canManageReg = !isAuthenticated || canPerform('admin.tax_rules.manage');
  const canAssessReg = isAuthenticated && canPerform('tax.review');

  const [selectedSourceId, setSelectedSourceId] = useState<string>('REG-BH-VAT-UPDATE');
  const [actionError, setActionError] = useState<string | null>(null);
  const [impact, setImpact] = useState<{ entityCount: number; ruleCount: number; summary: string } | null>(null);
  const [assessBusy, setAssessBusy] = useState(false);
  const [isLiveApi, setIsLiveApi] = useState<boolean>(false);
  const [sources, setSources] = useState<AuthoritativeRegulatorySource[]>(() => {
    return regService.listSources();
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setActionError(null);
    const qs = selectedCountry && selectedCountry !== 'ALL' ? `?country=${encodeURIComponent(selectedCountry)}` : '';
    apiFetch(`/api/v1/e2e/regulatory/sources${qs}`)
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok || !json?.success || !Array.isArray(json.data?.sources)) {
          setIsLiveApi(false);
          setSources([]);
          setActionError(json?.error?.message || (isArabic ? 'تعذر تحميل المصادر التنظيمية.' : 'Failed to load regulatory sources.'));
          return;
        }
        setIsLiveApi(true);
        const loaded = json.data.sources.map((s: any) => ({
          sourceId: s.sourceCode,
          authorityName: s.authorityName,
          country: s.country,
          taxArea: s.taxArea,
          decreeOrLawNumber: s.decreeOrLawNumber,
          gazetteUrl: s.gazetteUrl,
          publicationDate: s.publicationDate,
          effectiveDate: s.effectiveDate,
          version: s.version,
          previousVersion: s.previousVersion || '—',
          summaryEn: s.summaryEn,
          summaryAr: s.summaryAr || s.summaryEn,
          reviewStatus: s.reviewStatus as RegulatoryReviewStatus,
          reviewedBy: s.reviewedBy || undefined,
          reviewedAt: s.reviewedAt || undefined,
          approvedBy: s.approvedBy || undefined,
          publishedAt: s.publishedAt || undefined,
        }));
        setSources(loaded);
        if (loaded.length > 0) {
          setSelectedSourceId(loaded[0].sourceId);
        }
      })
      .catch(() => {
        if (!active) return;
        setIsLiveApi(false);
        setSources([]);
        setActionError(isArabic ? 'خطأ في الاتصال بالخادم.' : 'Network error loading regulatory sources.');
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, apiFetch, selectedCountry, isArabic]);

  const selectedSource = sources.find((s) => s.sourceId === selectedSourceId) || sources[0];

  useEffect(() => {
    setImpact(null);
  }, [selectedSourceId]);

  const handleAssess = async () => {
    if (!isAuthenticated || !selectedSource) return;
    setAssessBusy(true);
    setActionError(null);
    try {
      const res = await apiFetch(`/api/v1/e2e/regulatory/sources/${encodeURIComponent(selectedSource.sourceId)}/assess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setActionError(json?.error?.message || 'Impact assessment failed.');
        return;
      }
      const d = json.data || {};
      setImpact({
        entityCount: Number(d.affectedEntityCount ?? 0),
        ruleCount: Array.isArray(d.affectedRuleIds) ? d.affectedRuleIds.length : Number(d.affectedRuleCount ?? 0),
        summary: String(d.impactSummary || ''),
      });
    } catch {
      setActionError('Network error while running impact assessment.');
    } finally {
      setAssessBusy(false);
    }
  };

  const handleTransition = async (newStatus: RegulatoryReviewStatus) => {
    setActionError(null);
    if (isAuthenticated && selectedSource) {
      try {
        const res = await apiFetch(`/api/v1/e2e/regulatory/sources/${encodeURIComponent(selectedSource.sourceId)}/transition`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetStatus: newStatus }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          setActionError(json?.error?.message || 'Transition denied.');
          return;
        }
        setSources((prev) =>
          prev.map((s) =>
            s.sourceId === selectedSource.sourceId
              ? { ...s, reviewStatus: newStatus, reviewedAt: new Date().toISOString().substring(0, 10) }
              : s
          )
        );
        return;
      } catch {
        setActionError('Network error while transitioning regulatory source.');
        return;
      }
    }

    regService.transitionWorkflow(selectedSource.sourceId, newStatus, {
      name: 'Executive Tax Director',
      role: 'TAX_DIRECTOR',
    });

    setSources((prev) =>
      prev.map((s) =>
        s.sourceId === selectedSource.sourceId
          ? {
              ...s,
              reviewStatus: newStatus,
              reviewedBy: 'Executive Tax Director',
              lastReviewedAt: new Date().toISOString().substring(0, 10),
            }
          : s
      )
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)] flex items-center gap-2">
            <Scale className="w-4 h-4 text-[var(--color-accent-primary)]" />
            <span>{isArabic ? 'التغييرات التشريعية وحوكمة القواعد' : 'Regulatory Hub & Change Governance'}</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            {isArabic
              ? 'مسار المراجعة: رصد ← تحليل ← مراجعة ← اعتماد ← نشر'
              : 'Review workflow: Detected → Analysed → Reviewed → Approved → Published'}
          </p>
        </div>

        <div className="px-2.5 py-1 rounded bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)] text-[11px] font-mono font-medium flex items-center gap-1.5 self-start md:self-auto">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{isLiveApi ? 'HUMAN REVIEW ENFORCED · LIVE' : 'HUMAN REVIEW ENFORCED'}</span>
        </div>
      </div>
      {actionError && (
        <div className="p-3 rounded-lg bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)] text-xs">
          {actionError}
        </div>
      )}
      {!selectedSource ? (
        <Card title={isArabic ? 'سجل المصادر التشريعية الرسمية' : 'Official Authority Gazette Registry'}>
          <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">
            {isArabic ? 'لا توجد مصادر تنظيمية متاحة حالياً.' : 'No regulatory sources are currently available for this selection.'}
          </p>
        </Card>
      ) : (
      <>
      {/* 5-Stage Human-in-the-Loop Visual Stepper */}
      <Card title={isArabic ? 'مسار اعتماد التعديلات التشريعية' : 'Statutory Human-in-the-Loop Lifecycle Stages'}>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs pt-1">
          {[
            { stage: 'DETECTED', label: '1. Detected', desc: 'Gazette Scraped' },
            { stage: 'ANALYSED', label: '2. Analysed', desc: 'Impact Assessed' },
            { stage: 'REVIEWED', label: '3. Reviewed', desc: 'Director Verified' },
            { stage: 'APPROVED', label: '4. Approved', desc: 'Partner Signed' },
            { stage: 'PUBLISHED', label: '5. Published', desc: 'Live in Production' },
          ].map((st, idx) => {
            const isCurrent = selectedSource.reviewStatus === st.stage;
            const isPassed = ['PUBLISHED', 'APPROVED', 'REVIEWED', 'ANALYSED', 'DETECTED'].indexOf(selectedSource.reviewStatus) >= ['PUBLISHED', 'APPROVED', 'REVIEWED', 'ANALYSED', 'DETECTED'].indexOf(st.stage);

            return (
              <div
                key={idx}
                className={`p-3 rounded-[var(--radius-large)] border transition-colors ${
                  isCurrent
                    ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent-primary)]'
                    : isPassed
                    ? 'bg-[var(--color-surface-elevated)] border-[var(--status-success-border)]'
                    : 'bg-[var(--color-surface-elevated)]/40 border-[var(--color-border)] opacity-60'
                }`}
              >
                <div className="font-semibold text-xs text-[var(--color-text-primary)]">{st.label}</div>
                <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">{st.desc}</div>
                {isCurrent && (
                  <span className="inline-block mt-1.5 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-[var(--color-accent-primary)] text-white">
                    CURRENT
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Source Selector & Impact Assessment Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Source Registry List (Col 1-5) */}
        <div className="lg:col-span-5 space-y-3">
          <Card title={isArabic ? 'سجل المصادر التشريعية الرسمية' : 'Official Authority Gazette Registry'}>
            <div className="space-y-2.5 text-xs pt-1">
              {sources.map((src) => (
                <div
                  key={src.sourceId}
                  onClick={() => setSelectedSourceId(src.sourceId)}
                  className={`p-3.5 rounded-[var(--radius-large)] border transition-colors cursor-pointer ${
                    src.sourceId === selectedSource.sourceId
                      ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent-primary)]'
                      : 'bg-[var(--color-surface-elevated)] border-[var(--color-border)] hover:border-[var(--color-accent-primary)]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
                        <span className="font-mono text-[11px] text-[var(--color-text-muted)]">{src.country}</span>
                        <span>{src.decreeOrLawNumber}</span>
                      </div>
                      <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">{src.authorityName}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)] border border-[var(--status-neutral-border)]">
                      {src.reviewStatus}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--color-text-muted)] mt-2 pt-2 border-t border-[var(--color-border)]">
                    <span>Version: {src.version} (Prev: {src.previousVersion})</span>
                    <span>Effective: {src.effectiveDate}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Selected Source Impact Assessment & Governance Controls (Col 6-12) */}
        <div className="lg:col-span-7 space-y-4">
          <Card
            title={selectedSource.decreeOrLawNumber}
            subtitle={`${selectedSource.authorityName} · Published: ${selectedSource.publicationDate}`}
          >
            <div className="space-y-4 text-xs pt-1">
              {/* Version Comparison Card */}
              <div className="p-3.5 rounded-[var(--radius-large)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] space-y-2">
                <div className="font-semibold text-[var(--color-text-primary)] flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-[var(--color-accent-primary)]" />
                  <span>Version Diff &amp; Rule Tracing</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="p-2.5 rounded-[var(--radius-standard)] bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] text-[var(--status-critical-fg)]">
                    <div className="font-semibold text-[10px]">Previous Version ({selectedSource.previousVersion})</div>
                    <div className="text-[var(--color-text-secondary)] mt-0.5">Historical rule definition archived in immutable store.</div>
                  </div>
                  <div className="p-2.5 rounded-[var(--radius-standard)] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success-fg)]">
                    <div className="font-semibold text-[10px]">New Version ({selectedSource.version})</div>
                    <div className="text-[var(--color-text-secondary)] mt-0.5">Scoped with effective date {selectedSource.effectiveDate}.</div>
                  </div>
                </div>
              </div>

              {/* Impact Assessment Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--color-border)] rounded-[var(--radius-large)] bg-[var(--color-surface)] divide-y sm:divide-y-0 sm:divide-x rtl:divide-x-reverse divide-[var(--color-border)] text-center">
                <div className="p-2.5">
                  <div className="text-[11px] text-[var(--color-text-muted)]">Affected rules</div>
                  <div className="text-sm font-semibold font-mono text-[var(--color-accent-primary)] mt-0.5">{impact ? `${impact.ruleCount} Rules` : isAuthenticated ? '—' : '3 Rules'}</div>
                </div>
                <div className="p-2.5">
                  <div className="text-[11px] text-[var(--color-text-muted)]">Affected entities</div>
                  <div className="text-sm font-semibold font-mono text-[var(--status-warning-fg)] mt-0.5">{impact ? `${impact.entityCount} Entities` : isAuthenticated ? '—' : '4 Entities'}</div>
                </div>
                <div className="p-2.5">
                  <div className="text-[11px] text-[var(--color-text-muted)]">Open contracts</div>
                  <div className="text-sm font-semibold font-mono text-[var(--color-accent-primary)] mt-0.5">{isAuthenticated ? '—' : '2 Contracts'}</div>
                </div>
                <div className="p-2.5">
                  <div className="text-[11px] text-[var(--color-text-muted)]">Reviewer</div>
                  <div className="text-[11px] font-semibold text-[var(--status-success-fg)] mt-0.5 truncate">{selectedSource.reviewedBy || 'Pending'}</div>
                </div>
              </div>

              {/* Actionable Human Review Controls */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)]">
                <a
                  href={selectedSource.gazetteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Official Gazette PDF</span>
                </a>

                {impact?.summary && (
                  <div className="text-[11px] text-[var(--color-text-secondary)] italic">{impact.summary}</div>
                )}
                <div className="flex flex-wrap gap-2">
                  {canAssessReg && isLiveApi && (
                    <Button variant="outline" size="sm" onClick={() => void handleAssess()} disabled={assessBusy}>
                      {assessBusy ? 'Assessing…' : 'Run Impact Assessment'}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleTransition('REVIEWED')}
                    disabled={!canManageReg || selectedSource.reviewStatus === 'REVIEWED' || selectedSource.reviewStatus === 'APPROVED' || selectedSource.reviewStatus === 'PUBLISHED'}
                  >
                    Mark as Reviewed
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleTransition('APPROVED')}
                    disabled={!canManageReg || selectedSource.reviewStatus === 'APPROVED' || selectedSource.reviewStatus === 'PUBLISHED'}
                  >
                    Approve Rule Update
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleTransition('PUBLISHED')}
                    disabled={!canManageReg || selectedSource.reviewStatus !== 'APPROVED'}
                  >
                    Publish
                  </Button>
                </div>
                {isAuthenticated && !canManageReg && (
                  <div className="text-[10px] text-[var(--color-text-muted)]">
                    {isArabic ? 'تتطلب هذه الإجراءات صلاحية إدارة القواعد الضريبية.' : 'These actions require the tax rules management permission.'}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>
      </>
      )}
    </div>
  );
};
