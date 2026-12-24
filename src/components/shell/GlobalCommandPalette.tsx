import React, { useEffect, useMemo, useState } from 'react';
import {
  CommandPalette,
  CommandItem,
} from '../../../packages/design-system/src/components/CommandPalette';
import {
  LayoutDashboard,
  Building2,
  TableProperties,
  Scale,
  ShieldCheck,
  Zap,
  Calculator,
  Calendar,
  FileText,
  CheckCircle2,
  BarChart3,
  Users,
  Network,
  Cpu,
  Bell,
  Lock,
  Globe,
  Sun,
  Moon,
  LayoutGrid,
} from 'lucide-react';
import { LegalEntity } from '../../../packages/company-entity/src/types';
import { Language } from '../../i18n/translations';
import { AppRoute } from '../../types/navigation';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';

interface GlobalCommandPaletteProps {
  onNavigate: (view: string) => void;
  isOpen?: boolean;
  onClose?: () => void;
  entities?: LegalEntity[];
  onSelectEntity?: (entity: LegalEntity) => void;
  currentLang?: Language;
  onToggleLang?: () => void;
  canAccessRoute?: (route: AppRoute) => boolean;
}

interface RouteCommandDef {
  route: AppRoute;
  titleEn: string;
  titleAr: string;
  categoryEn: string;
  categoryAr: string;
  shortcut?: string;
  icon: React.ReactNode;
}

const ROUTE_COMMANDS: RouteCommandDef[] = [
  {
    route: 'dashboard',
    titleEn: 'Executive Statutory Dashboard',
    titleAr: 'لوحة القيادة التنفيذية',
    categoryEn: 'Navigation',
    categoryAr: 'التنقل',
    shortcut: 'G D',
    icon: <LayoutDashboard className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'tax-workspace',
    titleEn: 'Tax Workspace Hub',
    titleAr: 'مساحة الضرائب',
    categoryEn: 'Tax Regimes',
    categoryAr: 'الأنظمة الضريبية',
    icon: <LayoutGrid className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'transactions',
    titleEn: 'GCC Transaction Hub & Ingest',
    titleAr: 'مركز المعاملات والاستيراد',
    categoryEn: 'Navigation',
    categoryAr: 'التنقل',
    shortcut: 'G T',
    icon: <TableProperties className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'accounting',
    titleEn: 'Accounting & General Ledger',
    titleAr: 'المحاسبة والأستاذ العام',
    categoryEn: 'Finance',
    categoryAr: 'المالية',
    icon: <Calculator className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'tax-precheck',
    titleEn: '12-Stage Tax Pre-Check Engine',
    titleAr: 'محرك الفحص الضريبي المسبق',
    categoryEn: 'Compliance',
    categoryAr: 'الامتثال',
    shortcut: 'G P',
    icon: <Scale className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'tax-cit',
    titleEn: 'Corporate Income Tax (CIT)',
    titleAr: 'ضريبة دخل الشركات',
    categoryEn: 'Tax Regimes',
    categoryAr: 'الأنظمة الضريبية',
    icon: <Building2 className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'tax-vat',
    titleEn: 'GCC Standard VAT (5% / 15%)',
    titleAr: 'ضريبة القيمة المضافة الخليجية',
    categoryEn: 'Tax Regimes',
    categoryAr: 'الأنظمة الضريبية',
    icon: <Scale className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'tax-wht',
    titleEn: 'Withholding Tax & Treaty Relief',
    titleAr: 'ضريبة الاستقطاع والاتفاقيات',
    categoryEn: 'Tax Regimes',
    categoryAr: 'الأنظمة الضريبية',
    icon: <Zap className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'compliance',
    titleEn: 'Compliance Calendar',
    titleAr: 'تقويم الامتثال',
    categoryEn: 'Compliance',
    categoryAr: 'الامتثال',
    icon: <Calendar className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'documents',
    titleEn: 'Documents & Evidence Vault',
    titleAr: 'المستندات والأدلة',
    categoryEn: 'Compliance',
    categoryAr: 'الامتثال',
    icon: <FileText className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'workflows',
    titleEn: 'Approvals & Workflows',
    titleAr: 'الموافقات وسير العمل',
    categoryEn: 'Operations',
    categoryAr: 'العمليات',
    icon: <CheckCircle2 className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'risk-center',
    titleEn: 'Risk & Controls Center',
    titleAr: 'مركز المخاطر والرقابة',
    categoryEn: 'Governance',
    categoryAr: 'الحوكمة',
    icon: <ShieldCheck className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'reports',
    titleEn: 'Executive Reports',
    titleAr: 'التقارير التنفيذية',
    categoryEn: 'Finance',
    categoryAr: 'المالية',
    icon: <BarChart3 className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'clients',
    titleEn: 'Client Portfolio',
    titleAr: 'محفظة العملاء',
    categoryEn: 'Operations',
    categoryAr: 'العمليات',
    icon: <Users className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'companies',
    titleEn: 'Companies & Organizations',
    titleAr: 'الشركات والمؤسسات',
    categoryEn: 'Finance',
    categoryAr: 'المالية',
    icon: <Building2 className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'integrations',
    titleEn: 'ERP Integrations',
    titleAr: 'ربط الأنظمة (ERP)',
    categoryEn: 'System',
    categoryAr: 'النظام',
    icon: <Network className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'ai-copilot',
    titleEn: 'AI Finance Copilot',
    titleAr: 'المساعد المالي الذكي',
    categoryEn: 'Advisory',
    categoryAr: 'الاستشارات',
    icon: <Cpu className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'notifications-center',
    titleEn: 'Notifications Queue',
    titleAr: 'مركز الإشعارات',
    categoryEn: 'System',
    categoryAr: 'النظام',
    icon: <Bell className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'settings',
    titleEn: 'Access & Security (RBAC)',
    titleAr: 'الوصول والأمان والصلاحيات',
    categoryEn: 'Governance',
    categoryAr: 'الحوكمة',
    icon: <Lock className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
  {
    route: 'design-system',
    titleEn: 'Design System & Token Showcase',
    titleAr: 'نظام التصميم ومعرض الرموز',
    categoryEn: 'Governance',
    categoryAr: 'الحوكمة',
    icon: <ShieldCheck className="w-4 h-4 text-[var(--color-accent-primary)]" />,
  },
];

export const GlobalCommandPalette: React.FC<GlobalCommandPaletteProps> = ({
  onNavigate,
  isOpen: controlledIsOpen,
  onClose: controlledOnClose,
  entities = [],
  onSelectEntity,
  currentLang = 'en',
  onToggleLang,
  canAccessRoute,
}) => {
  const isArabic = currentLang === 'ar';
  const { isDark, toggleTheme } = useTheme();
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

  // Only register global shortcut when uncontrolled to avoid duplicate listeners with App.tsx
  useEffect(() => {
    if (isControlled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setInternalIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isControlled]);

  const items = useMemo<CommandItem[]>(() => {
    const visibleRoutes = ROUTE_COMMANDS.filter((cmd) =>
      canAccessRoute ? canAccessRoute(cmd.route) : true
    ).map<CommandItem>((cmd) => ({
      id: `nav-${cmd.route}`,
      title: isArabic ? cmd.titleAr : cmd.titleEn,
      category: isArabic ? cmd.categoryAr : cmd.categoryEn,
      shortcut: cmd.shortcut,
      icon: cmd.icon,
      onSelect: () => onNavigate(cmd.route),
    }));

    const entityItems: CommandItem[] = entities.map((e) => ({
      id: `entity-${e.id}`,
      title: isArabic
        ? `تبديل الكيان: ${e.legalNameAr || e.legalNameEn || 'كيان قانوني'}`
        : `Switch Entity: ${e.legalNameEn || 'Entity'}`,
      category: isArabic ? 'نطاق الكيان' : 'Entity Scope',
      icon: <Building2 className="w-4 h-4 text-[var(--color-accent-secondary)]" />,
      onSelect: () => {
        if (onSelectEntity) {
          onSelectEntity(e);
        }
        onNavigate('dashboard');
      },
    }));

    const preferenceItems: CommandItem[] = [
      ...(onToggleLang
        ? [
            {
              id: 'pref-toggle-lang',
              title: isArabic ? 'Switch interface to English' : 'التحويل إلى الواجهة العربية',
              category: isArabic ? 'التفضيلات' : 'Preferences',
              icon: <Globe className="w-4 h-4 text-[var(--color-accent-secondary)]" />,
              onSelect: () => onToggleLang(),
            },
          ]
        : []),
      {
        id: 'pref-toggle-theme',
        title: isDark
          ? isArabic
            ? 'التحويل إلى الوضع الفاتح'
            : 'Switch to Light Mode'
          : isArabic
          ? 'التحويل إلى الوضع الداكن'
          : 'Switch to Dark Mode',
        category: isArabic ? 'التفضيلات' : 'Preferences',
        icon: isDark ? (
          <Sun className="w-4 h-4 text-[var(--brand-gold)]" />
        ) : (
          <Moon className="w-4 h-4 text-[var(--color-accent-secondary)]" />
        ),
        onSelect: () => toggleTheme(),
      },
    ];

    return [...visibleRoutes, ...entityItems, ...preferenceItems];
  }, [canAccessRoute, entities, isArabic, isDark, onNavigate, onSelectEntity, onToggleLang, toggleTheme]);

  return (
    <CommandPalette
      isOpen={isOpen}
      onClose={handleClose}
      items={items}
      placeholder={
        isArabic
          ? 'ابحث عن أمر أو وحدة أو كيان قانوني...'
          : 'Type a command, regime, or entity name...'
      }
      dialogLabel={isArabic ? 'لوحة الأوامر السريعة' : 'Global command palette'}
      emptyMessage={
        isArabic
          ? 'لا توجد أوامر أو كيانات مطابقة.'
          : 'No matching commands or entities found.'
      }
      escLabel={isArabic ? 'إغلاق' : 'ESC'}
    />
  );
};
