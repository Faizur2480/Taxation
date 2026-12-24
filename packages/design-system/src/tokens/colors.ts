/**
 * GCC Finance OS Design System — Canonical Colour & Interactive Token Source
 * Single Source of Truth synchronized with `src/index.css` (@theme, :root, .dark).
 *
 * Authoritative Light Theme:
 * - Primary Navy: #122338 | Navy Dark: #0A182C
 * - Bronze Gold: #8E6B23 | Gold Light: #B68D3E | Gold Hover: #785A1C
 * - Accessible Gold Text (AA): #6E5118 | Gold Soft: #F7F1E3
 * - Warm Canvas: #FAF8F3 | White Surface: #FFFFFF
 * - Primary Ink: #26364B | Secondary Text: #505F76 | Muted Text: #64748B
 * - Border: #E5E2DA | Strong Border: #C9C5B9
 * - Semantic Status: Success #226845 | Warning #D99A2B | Critical #C94B50
 * - Chart Series: Green #226845 | Purple #7C4DFF | Blue #3B82F6
 */

export const COLOR_TOKENS = {
  brand: {
    primary: '#122338',
    primaryDark: '#0A182C',
    primaryHover: '#193357',
    primaryTint: '#EBF1FF',
    primarySoft: '#F3F6FA',
    gold: '#8E6B23',
    goldLight: '#B68D3E',
    goldHover: '#785A1C',
    goldText: '#6E5118',
    /** @deprecated Use `COLOR_TOKENS.brand.goldText` */
    goldDark: '#6E5118',
    goldSoft: '#F7F1E3',
    /** @deprecated Use `COLOR_TOKENS.brand.goldSoft` */
    goldTint: '#F7F1E3',
    sage: '#226845',
    sageDark: '#194E33',
    sageTint: '#EBF7EE',
    sageSoft: '#F3FAF5',
    ink: '#26364B',
    slate: '#505F76',
    muted: '#64748B',
    line: '#E5E2DA',
    lineStrong: '#C9C5B9',
    white: '#FFFFFF',
    surfaceAlt: '#FAF8F3',
    pearl: '#F5F2EB',
    pearlShadow: '#E5E2DA',
  },

  palette: {
    light: {
      background: '#FAF8F3',
      surface: '#FFFFFF',
      surfaceElevated: '#FAF8F3',
      surfaceMuted: '#F2EFE8',
      surfaceNested: '#FAF8F3',
      primaryText: '#26364B',
      secondaryText: '#505F76',
      mutedText: '#64748B',
      primaryAccent: '#122338',
      primaryHover: '#193357',
      primaryActive: '#0A182C',
      secondaryAccent: '#8E6B23',
      secondaryHover: '#785A1C',
      secondaryTextAccessible: '#6E5118',
      tertiaryAccent: '#226845',
      softAccent: '#F7F1E3',
      border: '#E5E2DA',
      borderStrong: '#C9C5B9',
      success: '#226845',
      warning: '#D99A2B',
      error: '#C94B50',
      info: '#3B82F6',
      onSuccess: '#FFFFFF',
      onWarning: '#26364B',
      onCritical: '#FFFFFF',
      onInfo: '#FFFFFF',
    },
    dark: {
      background: '#111C2B',
      surface: '#192638',
      surfaceElevated: '#202D3E',
      surfaceMuted: '#243246',
      surfaceNested: '#162335',
      primaryText: '#F5F1E8',
      secondaryText: '#C2CAD5',
      mutedText: '#94A3B8',
      primaryAccent: '#D5B56F',
      primaryHover: '#E3C783',
      primaryActive: '#B9954D',
      secondaryAccent: '#C5A45D',
      secondaryHover: '#D7B976',
      secondaryTextAccessible: '#E0C27E',
      tertiaryAccent: '#55A77C',
      softAccent: '#302D27',
      border: '#344255',
      borderStrong: '#4B5B70',
      success: '#4CAF7A',
      warning: '#E5AD49',
      error: '#F0787C',
      info: '#69A8F5',
      onSuccess: '#10251B',
      onWarning: '#26364B',
      onCritical: '#FFFFFF',
      onInfo: '#102338',
    },
  },

  interactive: {
    light: {
      primaryDefault: '#122338',
      primaryHover: '#193357',
      primaryActive: '#0A182C',
      primaryPressed: '#0A182C',
      primaryForeground: '#FFFFFF',
      accentDefault: '#8E6B23',
      accentHover: '#785A1C',
      accentActive: '#6E5118',
      accentPressed: '#6E5118',
      accentForeground: '#FFFFFF',
      disabledBg: '#F2EFE8',
      disabledText: '#64748B',
      disabledBorder: '#E5E2DA',
      focusRing: 'rgba(142, 107, 35, 0.28)',
      focusOutline: '#8E6B23',
    },
    dark: {
      primaryDefault: '#D5B56F',
      primaryHover: '#E3C783',
      primaryActive: '#B9954D',
      primaryPressed: '#B9954D',
      primaryForeground: '#111C2B',
      accentDefault: '#C5A45D',
      accentHover: '#D7B976',
      accentActive: '#A8874B',
      accentPressed: '#A8874B',
      accentForeground: '#111C2B',
      disabledBg: '#243246',
      disabledText: '#94A3B8',
      disabledBorder: '#344255',
      focusRing: 'rgba(213, 181, 111, 0.42)',
      focusOutline: '#D5B56F',
    },
  },

  sidebar: {
    light: {
      bg: '#122338',
      surface: '#19304D',
      border: '#1E385D',
      text: '#D7E0EC',
      textMuted: '#8FA3BD',
      activeBg: '#8E6B23',
      activeText: '#FFFFFF',
      accent: '#B68D3E',
    },
    dark: {
      bg: '#0D1725',
      surface: '#162335',
      border: '#243246',
      text: '#E9E5D9',
      textMuted: '#94A3B8',
      activeBg: '#D5B56F',
      activeText: '#111C2B',
      accent: '#D5B56F',
    },
  },

  status: {
    success: {
      light: {
        text: '#226845',
        bg: '#EBF7EE',
        border: '#BDE0C9',
      },
      dark: {
        text: '#6FBE94',
        bg: 'rgba(76, 175, 122, 0.16)',
        border: 'rgba(76, 175, 122, 0.38)',
      },
    },
    warning: {
      light: {
        text: '#6E5118',
        bg: '#FFEEDB',
        border: '#F2D2A9',
      },
      dark: {
        text: '#E5AD49',
        bg: 'rgba(229, 173, 73, 0.16)',
        border: 'rgba(229, 173, 73, 0.38)',
      },
    },
    critical: {
      light: {
        text: '#9C2F35',
        bg: '#FFEDEB',
        border: '#F0C2BF',
      },
      dark: {
        text: '#F0787C',
        bg: 'rgba(240, 120, 124, 0.18)',
        border: 'rgba(240, 120, 124, 0.40)',
      },
    },
    info: {
      light: {
        text: '#011C38',
        bg: '#EBF1FF',
        border: '#C3D4F5',
      },
      dark: {
        text: '#69A8F5',
        bg: 'rgba(105, 168, 245, 0.18)',
        border: 'rgba(105, 168, 245, 0.36)',
      },
    },
    neutral: {
      light: {
        text: '#505F76',
        bg: '#F3F1EC',
        border: '#E5E2DA',
      },
      dark: {
        text: '#C2CAD5',
        bg: 'rgba(194, 202, 213, 0.10)',
        border: '#344255',
      },
    },
  },

  charts: {
    light: {
      primary: '#122338',
      secondary: '#8E6B23',
      tertiary: '#226845',
      quaternary: '#7C4DFF',
      quinary: '#3B82F6',
      green: '#226845',
      purple: '#7C4DFF',
      blue: '#3B82F6',
      warning: '#D99A2B',
      positive: '#226845',
      negative: '#C94B50',
      neutral: '#64748B',
      categorical: ['#122338', '#8E6B23', '#226845', '#7C4DFF', '#3B82F6', '#64748B'] as const,
      grid: 'rgba(229, 226, 218, 0.90)',
      axis: '#505F76',
      axisLine: '#E5E2DA',
      tooltipBg: '#122338',
      tooltipBorder: '#8E6B23',
      tooltipText: '#FFFFFF',
    },
    dark: {
      primary: '#D5B56F',
      secondary: '#55A77C',
      tertiary: '#69A8F5',
      quaternary: '#A78BFA',
      quinary: '#94A3B8',
      green: '#4CAF7A',
      purple: '#A78BFA',
      blue: '#69A8F5',
      warning: '#E5AD49',
      positive: '#4CAF7A',
      negative: '#F0787C',
      neutral: '#94A3B8',
      categorical: ['#D5B56F', '#55A77C', '#69A8F5', '#A78BFA', '#C5A45D', '#94A3B8'] as const,
      grid: 'rgba(52, 66, 85, 0.90)',
      axis: '#C2CAD5',
      axisLine: '#344255',
      tooltipBg: '#162335',
      tooltipBorder: '#D5B56F',
      tooltipText: '#F5F1E8',
    },
  },
} as const;

/**
 * Deprecated CSS custom property aliases mapped to their canonical replacements.
 * Maintained in `src/index.css` during migration; new code must use canonical tokens.
 */
export const DEPRECATED_TOKEN_ALIASES = {
  '--color-slate-brand': '--primary',
  '--color-slate-brand-hover': '--primary-active',
  '--color-champagne': '--accent',
  '--color-champagne-hover': '--accent-hover',
  '--color-sage': '--color-success',
  '--color-sage-hover': '--brand-sage-dark',
  '--color-pearl': '--surface-pearl',
  '--color-body-slate': '--color-text-secondary',
  '--color-muted-slate': '--color-text-muted',
  '--color-navy': '--primary',
  '--color-navy-hover': '--primary-active',
  '--color-teal': '--color-success',
  '--color-teal-hover': '--brand-teal-dark',
  '--color-gold': '--accent',
  '--color-gold-hover': '--accent-hover',
  '--color-forest': '--color-success',
  '--color-forest-hover': '--brand-sage-dark',
  '--color-sand': '--accent',
  '--color-sand-hover': '--accent-hover',
  '--color-ivory': '--color-background',
  '--color-charcoal': '--color-text-primary',
  '--color-muted-grey': '--color-text-muted',
} as const;

export type ThemeMode = 'light' | 'dark';
export type DensityMode = 'compact' | 'comfortable' | 'spacious';
export type StatusSeverity = 'success' | 'warning' | 'critical' | 'info' | 'neutral';

/**
 * Returns resolved hex/rgba chart tokens for canvas-based renderers (e.g. ECharts)
 * that cannot resolve CSS custom properties directly.
 */
export function getChartPalette(isDark: boolean) {
  return isDark ? COLOR_TOKENS.charts.dark : COLOR_TOKENS.charts.light;
}
