import React, { useEffect, useState } from 'react';
import {
  CommandPalette,
  CommandItem,
} from '../../../packages/design-system/src/components/CommandPalette';
import {
  LayoutDashboard,
  Building2,
  TableProperties,
  Scale,
  FileCheck,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';

interface GlobalCommandPaletteProps {
  onNavigate: (view: string) => void;
  isOpen?: boolean;
  onClose?: () => void;
  entities?: LegalEntity[];
  onSelectEntity?: (entity: LegalEntity) => void;
  currentLang?: Language;
  onToggleLang?: () => void;
}

export const GlobalCommandPalette: React.FC<GlobalCommandPaletteProps> = ({
  onNavigate,
  isOpen: controlledIsOpen,
  onClose: controlledOnClose,
  entities = [],
  onSelectEntity,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);

  const isControlled = controlledIsOpen !== undefined;
  const isOpen = isControlled ? controlledIsOpen : internalIsOpen;

  const handleClose = () => {
    if (isControlled && controlledOnClose) {
      controlledOnClose();
    } else {
      setInternalIsOpen(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isControlled && controlledOnClose) {
          if (controlledIsOpen) controlledOnClose();
        } else {
          setInternalIsOpen((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isControlled, controlledIsOpen, controlledOnClose]);

  const items: CommandItem[] = [
    {
      id: 'nav-dashboard',
      title: 'Executive Statutory Dashboard',
      category: 'Navigation',
      shortcut: 'G D',
      icon: <LayoutDashboard className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('dashboard'),
    },
    {
      id: 'nav-transactions',
      title: 'GCC Transaction Hub & Ingest',
      category: 'Navigation',
      shortcut: 'G T',
      icon: <TableProperties className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('transactions'),
    },
    {
      id: 'nav-precheck',
      title: '12-Stage Tax Pre-Check Engine',
      category: 'Compliance',
      shortcut: 'G P',
      icon: <Scale className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('tax-precheck'),
    },
    {
      id: 'nav-corporate-tax',
      title: 'UAE & KSA Corporate Income Tax Module',
      category: 'Tax Regimes',
      icon: <Building2 className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('tax-cit'),
    },
    {
      id: 'nav-vat',
      title: 'GCC Standard VAT (5% / 15%) Engine',
      category: 'Tax Regimes',
      icon: <Scale className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('tax-vat'),
    },
    {
      id: 'nav-wht',
      title: 'Withholding Tax & Treaty Relief',
      category: 'Tax Regimes',
      icon: <Zap className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('tax-wht'),
    },
    {
      id: 'nav-design-system',
      title: 'Design System & Component Showcase',
      category: 'Governance',
      icon: <ShieldCheck className="w-4 h-4 text-[var(--color-accent-primary)]" />,
      onSelect: () => onNavigate('design-system'),
    },
    ...entities.map((e) => ({
      id: `entity-${e.id}`,
      title: `Switch Entity: ${e.legalNameEn || 'Entity'}`,
      category: 'Entity Scope',
      icon: <Building2 className="w-4 h-4 text-[var(--color-accent-secondary)]" />,
      onSelect: () => {
        if (onSelectEntity) {
          onSelectEntity(e);
        }
        onNavigate('dashboard');
      },
    })),
  ];

  return (
    <CommandPalette
      isOpen={isOpen}
      onClose={handleClose}
      items={items}
      placeholder="Type a command, regime, or entity name (Cmd+K)..."
    />
  );
};
