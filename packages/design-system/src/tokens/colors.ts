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
      background: '#0B1626',
      surface: '#102136',
      surfaceElevated: '#172B44',
      surfaceMuted: '#162E47',
      surfaceNested: '#0E1C2E',
      primaryText: '#F2F5F9',
      secondaryText: '#B4C2D1',
      mutedText: '#8A9BB0',
      primaryAccent: '#2BC4B5',
      primaryHover: '#4CD4C6',
      primaryActive: '#0E9F91',
      secondaryAccent: '#0E9F91',
      secondaryHover: '#2BC4B5',
      secondaryTextAccessible: '#E4AE4B',
      tertiaryAccent: '#2BC4B5',
      softAccent: 'rgba(14, 159, 145, 0.20)',
      border: '#213854',
      borderStrong: '#314E70',
      success: '#2BC4B5',
      warning: '#E4AE4B',
      error: '#DF6B70',
      info: '#6FA3D4',
      onSuccess: '#0B1626',
      onWarning: '#0B1626',
      onCritical: '#0B1626',
      onInfo: '#0B1626',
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
      primaryDefault: '#0E9F91',
      primaryHover: '#2BC4B5',
      primaryActive: '#0A7A6F',
      primaryPressed: '#0A7A6F',
      primaryForeground: '#0B1626',
      accentDefault: '#2BC4B5',
      accentHover: '#4CD4C6',
      accentActive: '#0E9F91',
      accentPressed: '#0E9F91',
      accentForeground: '#0B1626',
      disabledBg: '#162E47',
      disabledText: '#8A9BB0',
      disabledBorder: '#213854',
      focusRing: 'rgba(43, 196, 181, 0.42)',
      focusOutline: '#2BC4B5',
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
      bg: '#08121E',
      surface: '#142C49',
      border: '#1C3554',
      text: '#DDE6F0',
      textMuted: '#8499B2',
      activeBg: '#1B395C',
      activeText: '#FFFFFF',
      accent: '#2BC4B5',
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
        text: '#5BD6CA',
        bg: 'rgba(14, 159, 145, 0.18)',
        border: 'rgba(43, 196, 181, 0.36)',
      },
    },
    warning: {
      light: {
        text: '#6E5118',
        bg: '#FFEEDB',
        border: '#F2D2A9',
      },
      dark: {
        text: '#F0C26C',
        bg: 'rgba(217, 154, 43, 0.16)',
        border: 'rgba(228, 174, 75, 0.36)',
      },
    },
    critical: {
      light: {
        text: '#9C2F35',
        bg: '#FFEDEB',
        border: '#F0C2BF',
      },
      dark: {
        text: '#ED8F93',
        bg: 'rgba(201, 75, 80, 0.18)',
        border: 'rgba(223, 107, 112, 0.38)',
      },
    },
    info: {
      light: {
        text: '#011C38',
        bg: '#EBF1FF',
        border: '#C3D4F5',
      },
      dark: {
        text: '#99C0E6',
        bg: 'rgba(111, 163, 212, 0.18)',
        border: 'rgba(111, 163, 212, 0.34)',
      },
    },
    neutral: {
      light: {
        text: '#505F76',
        bg: '#F3F1EC',
        border: '#E5E2DA',
      },
      dark: {
        text: '#B4C2D1',
        bg: 'rgba(180, 194, 209, 0.10)',
        border: '#213854',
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
      primary: '#6FA3D4',
      secondary: '#2BC4B5',
      tertiary: '#E4AE4B',
      quaternary: '#A78BFA',
      quinary: '#60A5FA',
      green: '#2BC4B5',
      purple: '#A78BFA',
      blue: '#60A5FA',
      warning: '#E4AE4B',
      positive: '#2BC4B5',
      negative: '#DF6B70',
      neutral: '#8A9BB0',
      categorical: ['#6FA3D4', '#E4AE4B', '#2BC4B5', '#A78BFA', '#60A5FA', '#8A9BB0'] as const,
      grid: 'rgba(33, 56, 84, 0.90)',
      axis: '#B4C2D1',
      axisLine: '#314E70',
      tooltipBg: '#0B1626',
      tooltipBorder: '#2BC4B5',
      tooltipText: '#F2F5F9',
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
