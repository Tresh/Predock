import { useCallback, useEffect, useState } from 'react';
import { PredockLogo } from '@predock/brand';
import { Moon, Sun } from 'lucide-react';
import {
  AdminApiError,
  apiRequest,
  connectInjectedWallet,
  setAuthToken,
  signMessageWithWallet,
} from './lib/api';
import {
  applyTheme,
  getInitialTheme,
  resolveEffectiveTheme,
  subscribeSystemThemeChange,
  type ThemePreference,
} from './lib/theme';
import { AdminsScreen } from './components/AdminsScreen';
import { AnalyticsScreen } from './components/AnalyticsScreen';
import { AuditScreen } from './components/AuditScreen';
import { IncidentsScreen } from './components/IncidentsScreen';
import { MarketsScreen } from './components/MarketsScreen';
import { OverviewScreen } from './components/OverviewScreen';
import { RiskScreen } from './components/RiskScreen';
import { RoundsScreen } from './components/RoundsScreen';
import { UsersScreen } from './components/UsersScreen';
import type { AdminAccount, AdminRole } from './server/types';

type AdminScreenKey =
  | 'overview'
  | 'markets'
  | 'rounds'
  | 'risk'
  | 'incidents'
  | 'users'
  | 'admins'
  | 'audit'
  | 'analytics';

const NAV_ITEMS: Array<{ id: AdminScreenKey; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'markets', label: 'Markets' },
  { id: 'rounds', label: 'Rounds' },
  { id: 'risk', label: 'Risk' },
  { id: 'incidents', label: 'Incidents' },
  { id: 'users', label: 'Users' },
  { id: 'admins', label: 'Admins' },
  { id: 'audit', label: 'Audit log' },
  { id: 'analytics', label: 'Analytics' },
];

interface SessionState {
  account: AdminAccount;
  expiresAt: string;
  lastResignedAt: string;
  resignFresh: boolean;
}

function compactAddress(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatRoleLabel(role: AdminRole): string {
  if (role === 'admin') return 'Admin';
  if (role === 'editor') return 'Editor';
  return 'Viewer';
}

export default function App() {
  const [screen, setScreen] = useState<AdminScreenKey>('overview');
  const [session, setSession] = useState<SessionState | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<{ message: string; requestId?: string } | null>(null);
  const [isPhoneViewport, setIsPhoneViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [themePref, setThemePref] = useState<ThemePreference>(() => getInitialTheme());
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(getInitialTheme()),
  );

  useEffect(() => {
    setResolvedTheme(applyTheme(themePref));
    if (themePref !== 'system') return;
    return subscribeSystemThemeChange((prefersDark) => {
      setResolvedTheme(applyTheme('system', prefersDark));
    });
  }, [themePref]);

  const toggleTheme = () => {
    setThemePref(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  useEffect(() => {
    const onResize = () => setIsPhoneViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiRequest<{
        authenticated: boolean;
        account: AdminAccount;
        session: { expiresAt: string; lastResignedAt: string; resignFresh: boolean };
      }>('/api/auth/session');
      setSession({
        account: res.account,
        expiresAt: res.session.expiresAt,
        lastResignedAt: res.session.lastResignedAt,
        resignFresh: res.session.resignFresh,
      });
    } catch {
      setAuthToken(null);
      setSession(null);
    }
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const wallet = await connectInjectedWallet();
      const nonceRes = await apiRequest<{
        nonce: string;
        issuedAt: string;
        expiresAt: string;
        message: string;
      }>('/api/auth/nonce', {
        method: 'POST',
        body: { address: wallet, purpose: 'signin' },
      });

      const signature = await signMessageWithWallet(wallet, nonceRes.message);
      const verifyRes = await apiRequest<{
        token: string;
        account: AdminAccount;
        session: { expiresAt: string; lastResignedAt: string };
      }>('/api/auth/verify', {
        method: 'POST',
        body: {
          address: wallet,
          nonce: nonceRes.nonce,
          issuedAt: nonceRes.issuedAt,
          expiresAt: nonceRes.expiresAt,
          signature,
        },
      });

      setAuthToken(verifyRes.token);
      setSession({
        account: verifyRes.account,
        expiresAt: verifyRes.session.expiresAt,
        lastResignedAt: verifyRes.session.lastResignedAt,
        resignFresh: true,
      });
    } catch (err) {
      if (err instanceof AdminApiError) {
        setAuthError({ message: err.message, requestId: err.requestId });
      } else {
        setAuthError({
          message: err instanceof Error ? err.message : 'Unable to sign in',
        });
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleResign = async (): Promise<boolean> => {
    if (!session) return false;
    try {
      const nonceRes = await apiRequest<{
        nonce: string;
        issuedAt: string;
        expiresAt: string;
        message: string;
      }>('/api/auth/nonce', {
        method: 'POST',
        body: { address: session.account.address, purpose: 'resign' },
      });
      const signature = await signMessageWithWallet(session.account.address, nonceRes.message);
      const res = await apiRequest<{ ok: boolean; lastResignedAt: string }>('/api/auth/resign', {
        method: 'POST',
        body: {
          nonce: nonceRes.nonce,
          issuedAt: nonceRes.issuedAt,
          expiresAt: nonceRes.expiresAt,
          signature,
        },
      });
      setSession((prev) =>
        prev
          ? { ...prev, lastResignedAt: res.lastResignedAt, resignFresh: true }
          : null,
      );
      return true;
    } catch (err) {
      if (err instanceof AdminApiError) {
        setAuthError({ message: err.message, requestId: err.requestId });
      }
      return false;
    }
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: {} });
    } catch {
      // Ignore logout failure
    } finally {
      setAuthToken(null);
      setSession(null);
    }
  };

  if (!session) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="px-6 py-4 flex items-center justify-between gap-4 max-w-[1440px] w-full mx-auto">
          <PredockLogo size={26} showBeta={false} />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="min-h-[36px] min-w-[36px] px-2.5 rounded-xl bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B1D20] inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-2xl p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Operations Console · Base Chain 8453
              </div>
              <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Team Sign In
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Sign a one-time verification message with an authorized team wallet to open the operations dashboard.
              </p>
            </div>

            {authError && (
              <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs space-y-1">
                <div>{authError.message}</div>
                {authError.requestId && (
                  <div className="font-mono text-[11px] opacity-80">Request ID: {authError.requestId}</div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleSignIn()}
              className="w-full min-h-[40px] px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-xl text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {signingIn ? 'Waiting for wallet signature...' : 'Sign in with Wallet'}
            </button>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Sessions expire after 30 minutes idle or 8 hours total. Five failed attempts lock sign-in for 15 minutes.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const role: AdminRole = session.account.role;
  const canWrite = !isPhoneViewport && (role === 'editor' || role === 'admin');
  const isAdmin = role === 'admin';
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === screen)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="bg-white dark:bg-[#141517] border-b border-slate-200/80 dark:border-white/[0.08] px-4 md:px-6 py-3">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <PredockLogo size={24} showBeta={false} />
            <span className="hidden sm:inline text-slate-300 dark:text-white/15">/</span>
            <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Admin · {activeNavLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
              <span>Base 8453</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-800 dark:text-slate-200" title={session.account.address}>
                {compactAddress(session.account.address)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#16A34A] dark:text-[#22C55E]">
                {formatRoleLabel(role)}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[34px] min-w-[34px] px-2 rounded-xl bg-[#F4F6F8] dark:bg-[#08090A] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {!isPhoneViewport && (
              <button
                type="button"
                onClick={() => {
                  void handleResign().then(() => refreshSession());
                }}
                className="min-h-[34px] px-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] hover:bg-slate-50 dark:hover:bg-white/[0.05] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {session.resignFresh ? 'Re-sign active' : 'Re-sign'}
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[34px] px-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] hover:bg-slate-50 dark:hover:bg-white/[0.05] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {isPhoneViewport && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/20 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 font-medium">
          Read-only on phones · {compactAddress(session.account.address)} · {formatRoleLabel(role)}. Use desktop or tablet to edit.
        </div>
      )}

      <div className="flex-1 max-w-[1440px] w-full mx-auto flex flex-col md:flex-row">
        <aside className="md:w-56 shrink-0 bg-white dark:bg-[#141517] md:bg-transparent md:dark:bg-transparent border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-white/[0.08] p-2.5 md:p-4">
          <nav className="flex md:flex-col gap-1 overflow-x-auto no-scrollbar">
            {NAV_ITEMS.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs text-left whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-slate-100 font-medium'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 p-4 md:p-6 min-w-0">
          {screen === 'overview' && <OverviewScreen />}
          {screen === 'markets' && <MarketsScreen />}
          {screen === 'rounds' && <RoundsScreen />}
          {screen === 'risk' && (
            <RiskScreen
              currentAddress={session.account.address}
              role={role}
              readOnlyPhone={isPhoneViewport}
              resignFresh={session.resignFresh}
              onRequestResign={handleResign}
            />
          )}
          {screen === 'incidents' && <IncidentsScreen canWrite={canWrite} />}
          {screen === 'users' && <UsersScreen canWrite={canWrite} />}
          {screen === 'admins' && (
            <AdminsScreen
              currentAddress={session.account.address}
              isAdmin={isAdmin}
              readOnlyPhone={isPhoneViewport}
            />
          )}
          {screen === 'audit' && <AuditScreen />}
          {screen === 'analytics' && <AnalyticsScreen />}
        </main>
      </div>
    </div>
  );
}
