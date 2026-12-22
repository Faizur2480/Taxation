import React, { useState, useRef, useEffect } from 'react';
import { Landmark, ChevronDown, Check } from 'lucide-react';
import { OrganizationTenant, DEMO_ORGANIZATIONS } from '../../types/navigation';
import { Language } from '../../i18n/translations';

interface OrgSelectorProps {
  currentOrg: OrganizationTenant;
  onSelectOrg: (org: OrganizationTenant) => void;
  currentLang?: Language;
}

export const OrgSelector: React.FC<OrgSelectorProps> = ({
  currentOrg,
  onSelectOrg,
  currentLang = 'en',
}) => {
  const isArabic = currentLang === 'ar';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] transition-colors text-start focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)] cursor-pointer"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <Landmark className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0" />
        <div className="flex flex-col text-start min-w-0">
          <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate max-w-[130px] sm:max-w-[160px]">
            {isArabic && currentOrg?.nameAr ? currentOrg.nameAr : currentOrg?.nameEn || 'Holding Group'}
          </span>
          <span className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[130px] sm:max-w-[160px]">
            Holding Group
          </span>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute start-0 mt-1.5 w-64 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg py-1 z-50 animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-2 border-b border-[var(--color-border)]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Enterprise Groups
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto py-1 divide-y divide-[var(--color-border)]/40">
            {DEMO_ORGANIZATIONS.map((org) => {
              const isSelected = currentOrg?.id === org.id;
              return (
                <button
                  key={org.id}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectOrg(org);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-start transition-colors cursor-pointer ${
                    isSelected ? 'bg-[var(--color-surface-elevated)]' : 'hover:bg-[var(--color-surface-elevated)]/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-medium text-[var(--color-text-primary)] block truncate">
                      {isArabic && org.nameAr ? org.nameAr : org.nameEn}
                    </span>
                    <span className="text-[10px] text-[var(--color-text-muted)] block mt-0.5">
                      Jurisdiction: GCC Multi-Country
                    </span>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[var(--color-accent-primary)] shrink-0 ms-2" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
