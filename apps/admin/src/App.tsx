import { useCallback, useEffect, useState } from 'react';
import {
  AdminApiError,
  apiRequest,
  connectInjectedWallet,
  setAuthToken,
  signMessageWithWallet,
} from './lib/api';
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

export default function App() {
  const [screen, setScreen] = useState<AdminScreenKey>('overview');
  const [session, setSession] = useState<SessionState | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<{ message: string; requestId?: string } | null>(null);
  const [isPhoneViewport, setIsPhoneViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md border border-slate-200 bg-white rounded p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">PREDOCK Admin</h1>
            <p className="text-xs text-slate-600 mt-1">
              Internal operations console (Base chain ID 8453). Sign in with an authorized admin wallet.
            </p>
          </div>

          {authError && (
            <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
              {authError.message}
              {authError.requestId && (
                <span className="block font-mono mt-1">Request ID: {authError.requestId}</span>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleSignIn()}
            className="w-full px-4 py-2 bg-slate-900 text-white rounded text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {signingIn ? 'Waiting for wallet signature...' : 'Sign in with Wallet'}
          </button>

          <p className="text-[11px] text-slate-500">
            Sessions expire after 30 minutes idle or 8 hours total. 5 failed attempts lock sign-in for 15 minutes.
          </p>
        </div>
      </div>
    );
  }

  const role: AdminRole = session.account.role;
  const canWrite = !isPhoneViewport && (role === 'editor' || role === 'admin');
  const isAdmin = role === 'admin';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm text-slate-900">PREDOCK Admin</span>
          <span className="text-[11px] font-mono px-2 py-0.5 border border-slate-300 rounded bg-slate-50 text-slate-700">
            Base (8453)
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="font-mono text-slate-700">{session.account.address}</span>
          <span className="px-2 py-0.5 border border-slate-300 rounded bg-slate-100 font-mono uppercase text-[11px]">
            {role}
          </span>
          {!isPhoneViewport && (
            <button
              type="button"
              onClick={() => {
                void handleResign().then(() => refreshSession());
              }}
              className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded cursor-pointer"
            >
              Re-sign
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      {isPhoneViewport && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 py-2 text-xs text-amber-900 font-medium">
          Read-only on phones. Use desktop or tablet to propose or confirm changes.
        </div>
      )}

      <div className="flex-1 flex flex-col md:flex-row">
        <nav className="md:w-48 bg-white border-b md:border-b-0 md:border-r border-slate-200 p-2 flex md:flex-col gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScreen(item.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium text-left whitespace-nowrap cursor-pointer ${
                screen === item.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <main className="flex-1 p-4 md:p-6 max-w-6xl w-full">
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
