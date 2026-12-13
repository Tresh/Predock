import { useEffect, useMemo } from 'react';
import { LandingPage } from './components/LandingPage';
import { getLandingAssets } from './lib/config';

export default function App() {
  const assets = useMemo(() => getLandingAssets(), []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.add('dark');
  }, []);

  return <LandingPage assets={assets} />;
}
