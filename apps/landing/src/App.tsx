import { useEffect, useMemo, useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { getLandingAssets } from './lib/config';

export type LandingThemePreference = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'predock_theme';

function readInitialThemePreference(): LandingThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function App() {
  const assets = useMemo(() => getLandingAssets(), []);
  const [preference, setPreference] = useState<LandingThemePreference>(() =>
    readInitialThemePreference(),
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemDark(),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const isDark =
    preference === 'dark' || (preference === 'system' && systemPrefersDark);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDark);
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, preference);
      } catch {
        // Ignore storage errors
      }
    }
  }, [isDark, preference]);

  const handleToggleTheme = () => {
    setPreference(isDark ? 'light' : 'dark');
  };

  return (
    <LandingPage
      assets={assets}
      isDark={isDark}
      onToggleTheme={handleToggleTheme}
    />
  );
}
