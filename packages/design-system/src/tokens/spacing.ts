/**
 * Enterprise GCC Design System — Spacing, Radii, Shadows, Motion & Layout Tokens
 */

export const SPACING_TOKENS = {
  base: 4,
  scale: {
    1: '4px',
    2: '8px',
    3: '12px',
    4: '16px',
    5: '20px',
    6: '24px',
    8: '32px',
    10: '40px',
    12: '48px',
    16: '64px',
    20: '80px',
    24: '96px',
  },
  layout: {
    sidebarExpandedWidth: '248px',
    sidebarCollapsedWidth: '72px',
    desktopHeaderHeight: '68px',
    mobileHeaderHeight: '56px',
    maxContentWidth: '1440px',
    maxDashboardWidth: '1600px',
  },
  density: {
    compact: {
      tableRowHeight: '40px',
      tableCellPadding: '8px 12px',
      cardPadding: '16px',
      inputHeight: '36px',
      buttonHeight: '32px',
      lineHeight: '18px',
    },
    comfortable: {
      tableRowHeight: '48px',
      tableCellPadding: '12px 16px',
      cardPadding: '20px',
      inputHeight: '40px',
      buttonHeight: '40px',
      lineHeight: '22px',
    },
    spacious: {
      tableRowHeight: '56px',
      tableCellPadding: '16px 20px',
      cardPadding: '24px',
      inputHeight: '44px',
      buttonHeight: '48px',
      lineHeight: '24px',
    },
  },
} as const;

export const RADII_TOKENS = {
  small: '6px',
  standard: '8px',
  large: '12px', // Canonical Card Radius
  modal: '14px',
  pill: '9999px',
} as const;

export const SHADOW_TOKENS = {
  small: 'var(--shadow-small)',
  standard: 'var(--shadow-standard)',
  elevated: 'var(--shadow-elevated)',
} as const;

export const MOTION_TOKENS = {
  durations: {
    fast: '120ms',
    normal: '180ms',
    slow: '240ms',
  },
  easings: {
    enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
    standard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    exit: 'cubic-bezier(0.7, 0, 0.84, 0)',
  },
} as const;

export const BREAKPOINT_TOKENS = {
  mobile: 640,
  tablet: 1024,
  desktop: 1440,
  largeDesktop: 1600,
} as const;
