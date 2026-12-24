import React from 'react';
import { Card } from '../components/Card';
import { COLOR_TOKENS } from '../tokens/colors';
import { SPACING_TOKENS } from '../tokens/spacing';

export const TokenShowcaseView: React.FC = () => {
  return (
    <div className="space-y-8 text-start">
      <div>
        <h2 className="text-xl font-bold text-[var(--color-text-primary)]">Enterprise GCC Design Tokens</h2>
        <p className="text-xs text-[var(--color-text-secondary)] mt-1">
          Authoritative semantic design tokens powering the platform across Light and Dark themes.
        </p>
      </div>

      <Card title="Authoritative Color Tokens — Light Mode (#122338 / #FAF8F3 Core)" subtitle="Synchronized with src/index.css and COLOR_TOKENS">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Object.entries(COLOR_TOKENS.palette.light).map(([key, value]) => (
            <div key={key} className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2">
              <div
                className="w-full h-12 rounded-md border border-black/10 shadow-2xs"
                style={{ backgroundColor: String(value) }}
              />
              <div>
                <div className="text-xs font-semibold text-[var(--color-text-primary)] capitalize">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </div>
                <div className="text-[11px] font-mono text-[var(--color-text-muted)]">{String(value)}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Authoritative Color Tokens — Dark Mode (#0B1626 / #2BC4B5 Core)" subtitle="High-contrast dark theme tokens">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Object.entries(COLOR_TOKENS.palette.dark).map(([key, value]) => (
            <div key={key} className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2">
              <div
                className="w-full h-12 rounded-md border border-white/10 shadow-2xs"
                style={{ backgroundColor: String(value) }}
              />
              <div>
                <div className="text-xs font-semibold text-[var(--color-text-primary)] capitalize">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </div>
                <div className="text-[11px] font-mono text-[var(--color-text-muted)]">{String(value)}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Spacing & Typography Scale" subtitle="Normalized 4px spacing rhythm & fluid typography">
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(SPACING_TOKENS.scale).map(([key, val]) => (
              <div key={key} className="p-3 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">Step {key}</span>
                <span className="text-xs font-mono text-[var(--color-text-muted)] ms-2">({val})</span>
                <div className="mt-2 bg-[var(--color-accent-primary)] h-2 rounded" style={{ width: String(val) }} />
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
};
