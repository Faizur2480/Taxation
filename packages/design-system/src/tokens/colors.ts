/**
 * GCC Finance OS Design System — Core Colour Palette Tokens
 * Navy: #142C49 | Teal: #0E9F91 | Canvas: #F5F7FA | Surface: #FFFFFF
 * Text: #26364B | Muted: #64748B | Warning: #D99A2B | Critical: #C94B50
 */

export const COLOR_TOKENS = {
  brand: {
    primary: '#142C49',
    primaryDark: '#0D1F35',
    primaryTint: '#E8EEF5',
    primarySoft: '#F0F4F8',
    gold: '#D99A2B',
    goldDark: '#8A5E0D',
    goldTint: '#FDF6E7',
    sage: '#0E9F91',
    sageDark: '#0A7A6F',
    sageTint: '#E6F6F4',
    sageSoft: '#F0FAF9',
    ink: '#26364B',
    slate: '#475569',
    line: '#DCE3EC',
    white: '#FFFFFF',
    surfaceAlt: '#F5F7FA',
    pearl: '#F0F4F8',
    pearlShadow: '#DCE3EC',
  },

  palette: {
    light: {
      background: '#F5F7FA',
      surface: '#FFFFFF',
      surfaceElevated: '#F0F4F8',
      primaryText: '#26364B',
      secondaryText: '#475569',
      mutedText: '#64748B',
      primaryAccent: '#142C49',
      secondaryAccent: '#0E9F91',
      tertiaryAccent: '#0E9F91',
      softAccent: '#E8EEF5',
      border: '#DCE3EC',
      borderStrong: '#C2CDD9',
      success: '#0E9F91',
      warning: '#D99A2B',
      error: '#C94B50',
      info: '#142C49',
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
        text: '#0A746A',
        bg: '#E6F6F4',
        border: '#B3E2DD',
      },
      dark: {
        text: '#5BD6CA',
        bg: 'rgba(14, 159, 145, 0.18)',
        border: 'rgba(43, 196, 181, 0.36)',
      },
    },
    warning: {
      light: {
        text: '#8A5E0D',
        bg: '#FDF6E7',
        border: '#F2D8A3',
      },
      dark: {
        text: '#F0C26C',
        bg: 'rgba(217, 154, 43, 0.16)',
        border: 'rgba(228, 174, 75, 0.36)',
      },
    },
    critical: {
      light: {
        text: '#9C3035',
        bg: '#FCEEEE',
        border: '#EDC2C4',
      },
      dark: {
        text: '#ED8F93',
        bg: 'rgba(201, 75, 80, 0.18)',
        border: 'rgba(223, 107, 112, 0.38)',
      },
    },
    info: {
      light: {
        text: '#142C49',
        bg: '#E8EEF5',
        border: '#C2D0E0',
      },
      dark: {
        text: '#99C0E6',
        bg: 'rgba(111, 163, 212, 0.18)',
        border: 'rgba(111, 163, 212, 0.34)',
      },
    },
    neutral: {
      light: {
        text: '#475569',
        bg: '#F0F4F8',
        border: '#DCE3EC',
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
      primary: '#142C49',
      secondary: '#0E9F91',
      tertiary: '#D99A2B',
      quaternary: '#64748B',
      positive: '#0E9F91',
      negative: '#C94B50',
      neutral: '#64748B',
      grid: 'rgba(220, 227, 236, 0.95)',
      axis: '#64748B',
      axisLine: '#C2CDD9',
      tooltipBg: '#142C49',
      tooltipBorder: '#0E9F91',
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
