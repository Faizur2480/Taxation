import React, { createContext, useContext, useState, useEffect } from 'react';
import { ThemeMode, DensityMode } from '../tokens/colors';

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  density: DensityMode;
  setDensity: (mode: DensityMode) => void;
  cycleDensity: () => void;
  isDark: boolean;
  isCompact: boolean;
  isSpacious: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{
  children: React.ReactNode;
  initialTheme?: ThemeMode;
  initialDensity?: DensityMode;
}> = ({
  children,
  initialTheme = 'light',
  initialDensity = 'comfortable',
}) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gcc_tax_theme') as ThemeMode;
        if (saved === 'light' || saved === 'dark') return saved;
      } catch (e) {}
    }
    return initialTheme;
  });

  const [density, setDensityState] = useState<DensityMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('gcc_tax_density') as DensityMode;
        if (saved === 'compact' || saved === 'comfortable' || saved === 'spacious') return saved;
      } catch (e) {}
    }
    return initialDensity;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('gcc_tax_theme', theme);
      } catch (e) {}

      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
        document.documentElement.style.colorScheme = 'light';
      }
    }
  }, [theme]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('gcc_tax_density', density);
      } catch (e) {}
      document.documentElement.setAttribute('data-density', density);
    }
  }, [density]);

  const setTheme = (mode: ThemeMode) => setThemeState(mode);
  const toggleTheme = () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const setDensity = (mode: DensityMode) => setDensityState(mode);
  const cycleDensity = () => {
    setDensityState((prev) => {
      if (prev === 'compact') return 'comfortable';
      if (prev === 'comfortable') return 'spacious';
      return 'compact';
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        density,
        setDensity,
        cycleDensity,
        isDark: theme === 'dark',
        isCompact: density === 'compact',
        isSpacious: density === 'spacious',
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      theme: 'light' as ThemeMode,
      setTheme: () => {},
      toggleTheme: () => {},
      density: 'comfortable' as DensityMode,
      setDensity: () => {},
      cycleDensity: () => {},
      isDark: false,
      isCompact: false,
      isSpacious: false,
    };
  }
  return context;
}
