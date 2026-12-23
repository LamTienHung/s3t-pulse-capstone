import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { applyTheme, initialTheme, storeTheme, type Theme } from './theme';

// Split context: components that only switch the theme never re-render when it changes
const ThemeStateContext = createContext<Theme | null>(null);
const ThemeActionsContext = createContext<{ toggleTheme: () => void } | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initialTheme);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      storeTheme(next);
      return next;
    });
  }, []);

  const actions = useMemo(() => ({ toggleTheme }), [toggleTheme]);

  return (
    <ThemeActionsContext value={actions}>
      <ThemeStateContext value={theme}>{children}</ThemeStateContext>
    </ThemeActionsContext>
  );
}

export function useTheme(): Theme {
  const theme = useContext(ThemeStateContext);
  if (theme === null) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}

export function useThemeActions() {
  const actions = useContext(ThemeActionsContext);
  if (!actions) throw new Error('useThemeActions must be used inside <ThemeProvider>');
  return actions;
}