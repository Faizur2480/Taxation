/**
 * Enterprise GCC Design System — Typography Tokens & Scale Definitions
 * Display & Body: Inter | Arabic: IBM Plex Sans Arabic | Monospace: JetBrains Mono
 */

export const TYPOGRAPHY_TOKENS = {
  fontFamilies: {
    display: "'Inter', 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    primary: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    arabic: "'IBM Plex Sans Arabic', 'Inter', sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  },

  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },

  // Desktop Scale (1024px+)
  desktop: {
    display: {
      fontSize: '3rem', // 48px
      lineHeight: '3.5rem', // 56px
      fontWeight: 700,
      letterSpacing: '-0.025em',
    },
    pageTitle: {
      fontSize: '2rem', // 32px
      lineHeight: '2.5rem', // 40px
      fontWeight: 700,
      letterSpacing: '-0.02em',
    },
    sectionTitle: {
      fontSize: '1.5rem', // 24px
      lineHeight: '2rem', // 32px
      fontWeight: 600,
      letterSpacing: '-0.015em',
    },
    subsectionTitle: {
      fontSize: '1.25rem', // 20px
      lineHeight: '1.75rem', // 28px
      fontWeight: 600,
      letterSpacing: '-0.01em',
    },
    cardTitle: {
      fontSize: '1rem', // 16px
      lineHeight: '1.5rem', // 24px
      fontWeight: 600,
      letterSpacing: 'normal',
    },
    body: {
      fontSize: '0.875rem', // 14px
      lineHeight: '1.375rem', // 22px
      fontWeight: 400,
      letterSpacing: 'normal',
    },
    bodySmall: {
      fontSize: '0.8125rem', // 13px
      lineHeight: '1.25rem', // 20px
      fontWeight: 400,
      letterSpacing: 'normal',
    },
    caption: {
      fontSize: '0.75rem', // 12px
      lineHeight: '1.125rem', // 18px
      fontWeight: 400,
      letterSpacing: 'normal',
    },
    overline: {
      fontSize: '0.6875rem', // 11px
      lineHeight: '1rem', // 16px
      fontWeight: 600,
      letterSpacing: '0.06em',
      textTransform: 'uppercase' as const,
    },
    kpiLarge: {
      fontSize: '2rem', // 32px
      lineHeight: '2.5rem', // 40px
      fontWeight: 700,
      fontVariantNumeric: 'tabular-nums' as const,
    },
    kpiMedium: {
      fontSize: '1.5rem', // 24px
      lineHeight: '2rem', // 32px
      fontWeight: 700,
      fontVariantNumeric: 'tabular-nums' as const,
    },
    tableNumber: {
      fontSize: '0.8125rem', // 13px
      lineHeight: '1.25rem', // 20px
      fontWeight: 500,
      fontVariantNumeric: 'tabular-nums' as const,
    },
    metadata: {
      fontSize: '0.75rem', // 12px
      lineHeight: '1rem', // 16px
      fontWeight: 400,
      letterSpacing: '0.01em',
    },
  },

  // Mobile Scale (<640px)
  mobile: {
    display: {
      fontSize: '2rem',
      lineHeight: '2.5rem',
      fontWeight: 700,
      letterSpacing: '-0.02em',
    },
    pageTitle: {
      fontSize: '1.5rem',
      lineHeight: '2rem',
      fontWeight: 700,
      letterSpacing: '-0.015em',
    },
    sectionTitle: {
      fontSize: '1.25rem',
      lineHeight: '1.75rem',
      fontWeight: 600,
      letterSpacing: '-0.01em',
    },
    cardTitle: {
      fontSize: '1rem',
      lineHeight: '1.5rem',
      fontWeight: 600,
    },
    body: {
      fontSize: '0.875rem',
      lineHeight: '1.375rem',
      fontWeight: 400,
    },
    bodySmall: {
      fontSize: '0.8125rem',
      lineHeight: '1.25rem',
      fontWeight: 400,
    },
    caption: {
      fontSize: '0.75rem',
      lineHeight: '1.125rem',
      fontWeight: 400,
    },
    kpi: {
      fontSize: '1.5rem',
      lineHeight: '2rem',
      fontWeight: 700,
      fontVariantNumeric: 'tabular-nums' as const,
    },
  },
} as const;
