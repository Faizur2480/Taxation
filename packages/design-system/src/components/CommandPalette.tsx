import React, { useState, useEffect, useRef, useId } from 'react';
import { Search, Command } from 'lucide-react';

export interface CommandItem {
  id: string;
  title: string;
  category?: string;
  shortcut?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
  placeholder?: string;
  dialogLabel?: string;
  emptyMessage?: string;
  escLabel?: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  items,
  placeholder = 'Search commands, entities, or rules...',
  dialogLabel = 'Global command palette',
  emptyMessage = 'No matching commands or entities found.',
  escLabel = 'ESC',
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const listboxId = useId();

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Reset query and manage focus when opening/closing
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen]);

  const trimmedQuery = query.trim().toLowerCase();
  const filteredItems = items.filter(
    (item) =>
      !trimmedQuery ||
      item.title.toLowerCase().includes(trimmedQuery) ||
      (item.category && item.category.toLowerCase().includes(trimmedQuery))
  );

  // Keep active item visible during keyboard navigation
  useEffect(() => {
    if (isOpen && itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filteredItems.length === 0) return;
        setSelectedIndex((prev) => (prev < filteredItems.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filteredItems.length === 0) return;
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredItems.length - 1));
      } else if (e.key === 'Enter' && filteredItems[selectedIndex]) {
        if (document.activeElement === inputRef.current) {
          e.preventDefault();
          filteredItems[selectedIndex].onSelect();
          onClose();
        }
      } else if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, onClose]);

  if (!isOpen) return null;

  const activeItem = filteredItems[selectedIndex];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-16 sm:pt-20 px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={dialogLabel}
        className="w-full max-w-xl bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-lg shadow-lg overflow-hidden"
      >
        <div className="flex items-center px-4 py-3.5 border-b border-[var(--color-border)]">
          <Search className="w-4 h-4 text-[var(--color-text-muted)] me-3 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeItem ? `${listboxId}-opt-${selectedIndex}` : undefined}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={escLabel}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-medium text-[var(--color-text-muted)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            <Command className="w-3 h-3" aria-hidden="true" /> {escLabel}
          </button>
        </div>

        <div
          id={listboxId}
          role="listbox"
          aria-label={dialogLabel}
          className="max-h-80 overflow-y-auto p-2 space-y-0.5"
        >
          {filteredItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--color-text-muted)]">
              {emptyMessage}
            </div>
          ) : (
            filteredItems.map((item, index) => (
              <button
                key={item.id}
                id={`${listboxId}-opt-${index}`}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="option"
                aria-selected={index === selectedIndex}
                onMouseEnter={() => setSelectedIndex(index)}
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                className={`
                  w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs text-start cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]
                  ${
                    index === selectedIndex
                      ? 'bg-[var(--color-surface-elevated)] text-[var(--color-accent-primary)] font-medium'
                      : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]'
                  }
                `}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.icon && (
                    <span className="text-[var(--color-text-muted)] shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.title}</div>
                    {item.category && (
                      <div className="text-[10px] text-[var(--color-text-muted)] uppercase tracking-wider truncate">
                        {item.category}
                      </div>
                    )}
                  </div>
                </div>
                {item.shortcut && (
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] bg-[var(--color-surface)] px-1.5 py-0.5 rounded border border-[var(--color-border)] shrink-0 ms-2">
                    {item.shortcut}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
