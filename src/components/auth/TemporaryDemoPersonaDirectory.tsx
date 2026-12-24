import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, Search, Loader2 } from 'lucide-react';
import { Language } from '../../i18n/translations';

/**
 * TEMPORARY DEMO-ONLY COMPONENT
 * Mirrors the 1-Click Demo Persona Directory card layout for product demos and reviews.
 * To restore the original login screen after the demo, remove this component import
 * and usage from AuthGate.tsx (and remove /auth/demo-accounts from e2e.router.ts).
 */

export interface DemoPersonaAccount {
  id: string;
  roleCode: string;
  handle: string;
  name: string;
  nameAr: string;
  roleLabel: string;
  roleLabelAr: string;
  category: 'PLATFORM_ADMIN' | 'EXECUTIVE_TAX' | 'PRACTICE_CLIENT' | 'FINANCE_AUDIT' | string;
  scopeLabel: string;
  scopeLabelAr: string;
  accent: 'blue' | 'slate' | 'emerald' | 'orange' | 'teal' | string;
}

interface TemporaryDemoPersonaDirectoryProps {
  currentLang: Language;
  isLoading: boolean;
  activeDemoId: string | null;
  onSelectPersona: (demoAccountId: string) => void;
}

const ACCENT_STYLES: Record<
  string,
  { border: string; title: string; role: string; action: string; hover: string }
> = {
  blue: {
    border: 'border-[var(--brand-primary)]/35',
    title: 'text-[var(--color-text-primary)]',
    role: 'text-[var(--status-info-fg)]',
    action: 'text-[var(--brand-primary)]',
    hover: 'hover:bg-[var(--brand-primary-soft)]',
  },
  slate: {
    border: 'border-[var(--color-border-strong)]',
    title: 'text-[var(--color-text-primary)]',
    role: 'text-[var(--color-text-secondary)]',
    action: 'text-[var(--color-text-primary)]',
    hover: 'hover:bg-[var(--surface-muted)]',
  },
  emerald: {
    border: 'border-[var(--color-success)]/45',
    title: 'text-[var(--status-success-fg)]',
    role: 'text-[var(--status-success-fg)]',
    action: 'text-[var(--status-success-fg)]',
    hover: 'hover:bg-[var(--status-success-bg)]/60',
  },
  orange: {
    border: 'border-[var(--brand-gold)]/50',
    title: 'text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]',
    role: 'text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]',
    action: 'text-[var(--brand-gold-dark)] dark:text-[var(--brand-gold)]',
    hover: 'hover:bg-[var(--brand-gold-tint)]/70',
  },
  teal: {
    border: 'border-[var(--status-info-border)]',
    title: 'text-[var(--color-text-primary)]',
    role: 'text-[var(--status-info-fg)]',
    action: 'text-[var(--status-info-fg)]',
    hover: 'hover:bg-[var(--status-info-bg)]/60',
  },
};

export const TemporaryDemoPersonaDirectory: React.FC<TemporaryDemoPersonaDirectoryProps> = ({
  currentLang,
  isLoading,
  activeDemoId,
  onSelectPersona,
}) => {
  const isArabic = currentLang === 'ar';
  const [accounts, setAccounts] = useState<DemoPersonaAccount[]>([]);
  const [fetching, setFetching] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  useEffect(() => {
    let active = true;
    fetch('/api/v1/e2e/auth/demo-accounts')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active) return;
        const rows = Array.isArray(body?.data?.accounts) ? body.data.accounts : [];
        setAccounts(rows);
      })
      .catch(() => {
        if (active) setAccounts([]);
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: accounts.length };
    for (const acc of accounts) {
      counts[acc.category] = (counts[acc.category] || 0) + 1;
    }
    return counts;
  }, [accounts]);

  const filterTabs = useMemo(
    () => [
      { id: 'ALL', labelEn: `All Roles (${categoryCounts.ALL || 0})`, labelAr: `جميع الأدوار (${categoryCounts.ALL || 0})` },
      {
        id: 'PLATFORM_ADMIN',
        labelEn: `Platform & Admin (${categoryCounts.PLATFORM_ADMIN || 0})`,
        labelAr: `المنصة والإدارة (${categoryCounts.PLATFORM_ADMIN || 0})`,
      },
      {
        id: 'EXECUTIVE_TAX',
        labelEn: `Executive & Tax (${categoryCounts.EXECUTIVE_TAX || 0})`,
        labelAr: `الإدارة والضرائب (${categoryCounts.EXECUTIVE_TAX || 0})`,
      },
      {
        id: 'PRACTICE_CLIENT',
        labelEn: `Practice & Client (${categoryCounts.PRACTICE_CLIENT || 0})`,
        labelAr: `الممارسة والعملاء (${categoryCounts.PRACTICE_CLIENT || 0})`,
      },
      {
        id: 'FINANCE_AUDIT',
        labelEn: `Finance & Audit (${categoryCounts.FINANCE_AUDIT || 0})`,
        labelAr: `المالية والتدقيق (${categoryCounts.FINANCE_AUDIT || 0})`,
      },
    ],
    [categoryCounts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (selectedCategory !== 'ALL' && acc.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.nameAr.toLowerCase().includes(q) ||
        acc.handle.toLowerCase().includes(q) ||
        acc.roleLabel.toLowerCase().includes(q) ||
        acc.roleLabelAr.toLowerCase().includes(q) ||
        acc.scopeLabel.toLowerCase().includes(q)
      );
    });
  }, [accounts, search, selectedCategory]);

  if (fetching) {
    return (
      <section
        aria-busy="true"
        aria-label={isArabic ? 'جارٍ تحميل دليل شخصيات العرض التجريبي' : 'Loading demo persona directory'}
        className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-standard)] space-y-3"
      >
        <div className="h-4 w-56 rounded bg-[var(--surface-muted)] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[88px] rounded-xl border border-[var(--color-border)] bg-[var(--surface-muted)]/60 animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (accounts.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="demo-login-card"
      aria-label={isArabic ? 'دليل شخصيات العرض التجريبي' : '1-Click Demo Persona Directory'}
      className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-standard)] space-y-3"
    >
      {/* Header row + search input */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--brand-gold)] shrink-0" aria-hidden="true" />
          <h3 className="font-display text-[12px] sm:text-[13px] font-bold tracking-wide uppercase text-[var(--color-text-primary)] truncate">
            {isArabic
              ? `دخول تجريبي بنقرة واحدة (${accounts.length} ملفات أدوار)`
              : `1-Click Demo Persona Directory (${accounts.length} Role Profiles)`}
          </h3>
        </div>

        <div className="relative sm:w-56 shrink-0">
          <Search
            className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={isArabic ? 'تصفية شخصيات العرض حسب الاسم أو الدور' : 'Filter demo personas by name or role'}
            placeholder={
              isArabic ? 'تصفية حسب الاسم أو الدور...' : 'Filter personas by name or role...'
            }
            className="w-full h-8 ps-8 pe-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[11.5px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--brand-gold)] focus:ring-2 focus:ring-[var(--focus-ring)]"
          />
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isArabic ? 'تصنيف الأدوار' : 'Role categories'}>
        {filterTabs.map((tab) => {
          const active = selectedCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                active
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-muted)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border)]'
              }`}
            >
              {isArabic ? tab.labelAr : tab.labelEn}
            </button>
          );
        })}
      </div>

      {/* Scrollable persona card grid */}
      <div className="max-h-[280px] overflow-y-auto pe-1">
        {filtered.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--color-text-muted)]">
            {isArabic ? 'لا توجد شخصيات مطابقة للبحث.' : 'No personas match your filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {filtered.map((acc) => {
              const style = ACCENT_STYLES[acc.accent] || ACCENT_STYLES.blue;
              const isCardLoading = isLoading && activeDemoId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSelectPersona(acc.id)}
                  className={`group text-start rounded-xl border-[1.5px] bg-[var(--color-surface)] p-3 transition-all flex flex-col justify-between gap-2.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60 disabled:cursor-not-allowed ${style.border} ${style.hover}`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className={`font-display text-[13.5px] font-bold leading-snug ${style.title}`}>
                        {isArabic ? acc.nameAr : acc.name}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--color-text-muted)] shrink-0 pt-0.5">
                        {acc.handle}
                      </span>
                    </div>
                    <p className={`text-[11px] font-medium leading-snug ${style.role}`}>
                      {isArabic ? acc.roleLabelAr : acc.roleLabel}
                    </p>
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[var(--color-text-muted)] truncate">
                      {isArabic ? acc.scopeLabelAr : acc.scopeLabel}
                    </span>
                    <span className={`font-semibold inline-flex items-center gap-1 shrink-0 ${style.action}`}>
                      {isCardLoading ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          <span>{isArabic ? 'جاري الدخول...' : 'Signing in...'}</span>
                        </>
                      ) : (
                        <span>{isArabic ? 'دخول بنقرة ←' : '1-Click Sign In →'}</span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Clear temporary demo disclaimer */}
      <p className="text-[10.5px] text-[var(--color-text-muted)] text-center pt-0.5 border-t border-[var(--color-border)]">
        {isArabic
          ? 'ميزة مؤقتة للعرض التجريبي والمراجعة فقط — تستخدم جلسات خادم حقيقية ببيانات اصطناعية ويتم تعطيلها في الإنتاج.'
          : 'Temporary demo-only feature for review & walkthroughs — uses server-verified synthetic accounts and is disabled in production.'}
      </p>
    </section>
  );
};
