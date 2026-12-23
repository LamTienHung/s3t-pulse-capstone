// Pure theme helpers (no React): easy to unit-test and safe to call before the first render.
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 's3t-pulse-theme';

// An explicit choice wins; otherwise follow the operating system setting
export function resolveInitialTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return prefersDark ? 'dark' : 'light';
}

// Browser storage can be missing or throw (private mode, blocked cookies): never let that break the app
export function readStoredTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore: the theme still applies for this visit
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export function initialTheme(): Theme {
  return resolveInitialTheme(readStoredTheme(), window.matchMedia('(prefers-color-scheme: dark)').matches);
}