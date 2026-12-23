/**
 * GCC Finance OS Design System — Core Colour Palette Tokens (Option A)
 * Navy Anchor: #10233F | Bronze Gold: #8E6B23 (AA text: #6E5118)
 * Warm Canvas: #FAF8F3 | Surface: #FFFFFF | Border: #E5E2DA
 * Text: #26364B | Muted: #64748B | Success: #226845 | Warning: #D99A2B | Critical: #C94B50
 */

export const COLOR_TOKENS = {
  brand: {
    primary: '#10233F',
    primaryDark: '#0A182C',
    primaryTint: '#EBF1FF',
    primarySoft: '#F3F6FA',
    gold: '#8E6B23',
    goldDark: '#6E5118',
    goldTint: '#F7F1E3',
    sage: '#226845',
    sageDark: '#194E33',
    sageTint: '#EBF7EE',
    sageSoft: '#F3FAF5',
    ink: '#26364B',
    slate: '#505F76',
    line: '#E5E2DA',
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
      primaryText: '#26364B',
      secondaryText: '#505F76',
      mutedText: '#64748B',
      primaryAccent: '#10233F',
      secondaryAccent: '#8E6B23',
      tertiaryAccent: '#226845',
      softAccent: '#F7F1E3',
      border: '#E5E2DA',
      borderStrong: '#C9C5B9',
      success: '#226845',
      warning: '#D99A2B',
      error: '#C94B50',
      info: '#3B82F6',
    },
    dark: {
      background: '#0B1626',
      surface: '#102136',
      surfaceElevated: '#172B44',
      primaryText: '#F2F5F9',
      secondaryText: '#B4C2D1',
      mutedText: '#8A9BB0',
      primaryAccent: '#2BC4B5',
      secondaryAccent: '#0E9F91',
      tertiaryAccent: '#2BC4B5',
      softAccent: 'rgba(14, 159, 145, 0.20)',
      border: '#213854',
      borderStrong: '#314E70',
      success: '#2BC4B5',
      warning: '#E4AE4B',
      error: '#DF6B70',
      info: '#6FA3D4',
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
      primary: '#10233F',
      secondary: '#8E6B23',
      tertiary: '#226845',
      quaternary: '#7C4DFF',
      positive: '#226845',
      negative: '#C94B50',
      neutral: '#64748B',
      grid: 'rgba(229, 226, 218, 0.90)',
      axis: '#505F76',
      axisLine: '#E5E2DA',
      tooltipBg: '#10233F',
      tooltipBorder: '#8E6B23',
      tooltipText: '#FFFFFF',
    },
    dark: {
      primary: '#6FA3D4',
      secondary: '#2BC4B5',
      tertiary: '#E4AE4B',
      quaternary: '#8A9BB0',
      positive: '#2BC4B5',
      negative: '#DF6B70',
      neutral: '#8A9BB0',
      grid: 'rgba(33, 56, 84, 0.90)',
      axis: '#B4C2D1',
      axisLine: '#314E70',
      tooltipBg: '#0B1626',
      tooltipBorder: '#2BC4B5',
      tooltipText: '#F2F5F9',
    },
  },
} as const;

export type ThemeMode = 'light' | 'dark';
export type DensityMode = 'compact' | 'comfortable' | 'spacious';
export type StatusSeverity = 'success' | 'warning' | 'critical' | 'info' | 'neutral';
