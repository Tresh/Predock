export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'predock_theme';

export function resolveStoredOrPreferredTheme(
  storedValue: string | null | undefined,
  _prefersDark = true,
): ThemeMode {
  if (storedValue === 'light') {
    return 'light';
  }
  return 'dark';
}

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  return resolveStoredOrPreferredTheme(stored, true);
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }
}
