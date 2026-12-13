import { useEffect, useMemo } from 'react';
import { LandingPage } from './components/LandingPage';
import { getLandingAssets } from './lib/config';

export default function App() {
  const assets = useMemo(() => getLandingAssets(), []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = (isDark: boolean) => {
      document.documentElement.classList.toggle('dark', isDark);
    };
    sync(mq.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return <LandingPage assets={assets} />;
}
