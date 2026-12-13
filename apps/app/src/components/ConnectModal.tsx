import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Mail, QrCode, Wallet, X } from 'lucide-react';
import {
  subscribeInjectedWallets,
  type DiscoveredWalletProvider,
} from '../lib/injectedWallets';
import { playTapSound } from '../lib/soundEffects';
import { PredockLogo } from '@predock/brand';

export type AuthModalTab = 'email' | 'wallet';

interface ConnectModalProps {
  open: boolean;
  initialTab?: AuthModalTab;
  reason?: string | null;
  authenticated?: boolean;
  hasWallet?: boolean;
  walletCreating?: boolean;
  userEmail?: string;
  isPrivyConfigured: boolean;
  privyError: string | null;
  onClose: () => void;
  onSendEmailCode: (email: string) => Promise<void>;
  onVerifyEmailCode: (code: string) => Promise<void>;
  onEnsureWallet?: () => Promise<void>;
  onDisconnect?: () => Promise<void>;
  onConnectInjectedWallet: (wallet: DiscoveredWalletProvider) => Promise<void>;
  onOpenWalletConnectFallback: () => void;
}

export function ConnectModal({
  open,
  initialTab = 'email',
  reason,
  authenticated = false,
  hasWallet = false,
  walletCreating = false,
  userEmail,
  isPrivyConfigured,
  privyError,
  onClose,
  onSendEmailCode,
  onVerifyEmailCode,
  onEnsureWallet,
  onDisconnect,
  onConnectInjectedWallet,
  onOpenWalletConnectFallback,
}: ConnectModalProps) {
  const [tab, setTab] = useState<AuthModalTab>(initialTab);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [emailStep, setEmailStep] = useState<'enter_email' | 'enter_code'>('enter_email');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [injectedWallets, setInjectedWallets] = useState<DiscoveredWalletProvider[]>([]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setErrorMsg(null);
    setBusyLabel(null);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    return subscribeInjectedWallets(setInjectedWallets);
  }, [open]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  if (!open) return null;

  const isBusy = Boolean(busyLabel) || Boolean(authenticated && !hasWallet && walletCreating);
  const needsWalletFinishOnly = Boolean(authenticated && !hasWallet && onEnsureWallet);

  const handleEnsureWallet = async () => {
    if (!onEnsureWallet || isBusy) return;
    setErrorMsg(null);
    setBusyLabel('Creating Base wallet...');
    try {
      await onEnsureWallet();
      setEmailStep('enter_email');
      setCode('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create your Base wallet.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSignOutRetry = async () => {
    if (!onDisconnect || isBusy) return;
    setErrorMsg(null);
    setBusyLabel('Signing out...');
    try {
      await onDisconnect();
      setEmailStep('enter_email');
      setCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const cleaned = email.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }

    setErrorMsg(null);
    setBusyLabel('Sending login code...');
    try {
      await onSendEmailCode(cleaned);
      setEmailStep('enter_code');
      setCode('');
      setResendCooldown(30);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send login code.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const cleanedCode = code.replace(/\s+/g, '').trim();
    if (cleanedCode.length < 6) {
      setErrorMsg('Enter the 6-digit code sent to your email.');
      return;
    }

    setErrorMsg(null);
    setBusyLabel('Signing you in...');
    try {
      await onVerifyEmailCode(cleanedCode);
      setEmailStep('enter_email');
      setCode('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid code. Try again.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isBusy) return;
    setErrorMsg(null);
    setBusyLabel('Resending code...');
    try {
      await onSendEmailCode(email.trim());
      setResendCooldown(30);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not resend code.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleWalletClick = async (wallet: DiscoveredWalletProvider) => {
    if (isBusy) return;
    playTapSound();
    setErrorMsg(null);
    setBusyLabel(`Waiting for ${wallet.name}...`);
    try {
      await onConnectInjectedWallet(wallet);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Could not connect ${wallet.name}.`);
    } finally {
      setBusyLabel(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to PREDOCK"
      data-testid="custom-auth-modal"
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-sm bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] rounded-t-3xl sm:rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <PredockLogo size={24} />
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            aria-label="Close sign in dialog"
            className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <h2 className="font-display font-black text-xl text-slate-900 dark:text-white tracking-tight">
            Sign in to PREDOCK
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {reason ||
              'Sign in with email for an instant Base wallet, or connect your own wallet.'}
          </p>
        </div>

        {/* Custom segmented switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0D0E10]">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setTab('email');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'email'
                ? 'bg-white text-slate-900 dark:bg-white/10 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setTab('wallet');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'wallet'
                ? 'bg-white text-slate-900 dark:bg-white/10 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Wallet</span>
          </button>
        </div>

        {(!isPrivyConfigured || privyError) && (
          <div
            className={`rounded-xl px-3 py-2 text-xs border ${
              privyError
                ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                : 'bg-slate-100 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
            }`}
          >
            {privyError
              ? `Sign-in error: ${privyError}`
              : 'Set VITE_PRIVY_APP_ID to enable email and wallet sign-in.'}
          </div>
        )}

        {errorMsg && (
          <div
            data-testid="auth-modal-error"
            className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3 py-2 text-xs text-red-700 dark:text-red-300"
          >
            {errorMsg}
          </div>
        )}

        {tab === 'email' ? (
          needsWalletFinishOnly ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D0E10] border border-slate-200 dark:border-white/10 px-3.5 py-3 space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Signed in{userEmail ? ` as ${userEmail}` : ''}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Finish creating your embedded Base wallet to start playing.
                </p>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleEnsureWallet()}
                className="w-full h-11 rounded-xl bg-green-600 hover:bg-green-500 dark:bg-[#22C55E] dark:hover:bg-[#36D36F] disabled:opacity-60 text-white dark:text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{busyLabel || 'Creating Base wallet...'}</span>
                  </>
                ) : (
                  <span>Finish Base Wallet Setup</span>
                )}
              </button>

              {onDisconnect && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSignOutRetry()}
                  className="min-h-[44px] text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white disabled:opacity-50 py-1 cursor-pointer"
                >
                  Sign out and use another email
                </button>
              )}
            </div>
          ) : emailStep === 'enter_email' ? (
            <form onSubmit={handleSendCode} className="flex flex-col gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="predock-auth-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Email address
                </label>
                <input
                  id="predock-auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="you@domain.com"
                  disabled={isBusy}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D0E10] border border-slate-300 dark:border-white/15 focus:border-green-500 focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full h-11 rounded-xl bg-green-600 hover:bg-green-500 dark:bg-[#22C55E] dark:hover:bg-[#36D36F] disabled:opacity-60 text-white dark:text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{busyLabel}</span>
                  </>
                ) : (
                  <span>Continue with Email</span>
                )}
              </button>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Creates a self-custodial Base wallet automatically.
              </p>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmailStep('enter_email');
                    setCode('');
                    setErrorMsg(null);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change email</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                  {email.trim()}
                </span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="predock-auth-otp"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  6-digit code
                </label>
                <input
                  id="predock-auth-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/[^0-9]/g, ''));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="000000"
                  disabled={isBusy}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D0E10] border border-slate-300 dark:border-white/15 focus:border-green-500 focus:outline-none font-mono text-base tracking-[0.35em] text-center text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy || code.length < 6}
                className="w-full h-11 rounded-xl bg-green-600 hover:bg-green-500 dark:bg-[#22C55E] dark:hover:bg-[#36D36F] disabled:opacity-50 text-white dark:text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{busyLabel}</span>
                  </>
                ) : (
                  <span>Verify &amp; Sign in</span>
                )}
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || isBusy}
                onClick={() => void handleResend()}
                className="min-h-[44px] text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white disabled:opacity-50 py-1 cursor-pointer"
              >
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
              </button>
            </form>
          )
        ) : (
          <div className="flex flex-col gap-2">
            {injectedWallets.length > 0 ? (
              injectedWallets.map((wallet) => (
                <button
                  key={wallet.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleWalletClick(wallet)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {wallet.icon ? (
                      <img
                        src={wallet.icon}
                        alt={wallet.name}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-md shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-md bg-slate-200 dark:bg-white/10 flex items-center justify-center shrink-0">
                        <Wallet className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
                      </div>
                    )}
                    <span className="font-display font-bold text-sm truncate">
                      {wallet.name}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-green-600 dark:text-green-400 shrink-0">
                    {busyLabel?.includes(wallet.name) ? 'Signing...' : 'Detected'}
                  </span>
                </button>
              ))
            ) : (
              <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] px-3.5 py-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                No browser wallet extension detected on this device.
              </div>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                playTapSound();
                onClose();
                onOpenWalletConnectFallback();
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-transparent hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>WalletConnect / Mobile QR</span>
            </button>
          </div>
        )}

        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
          Base Mainnet Beta · Real USDC · Stakes are capped
        </p>
      </div>
    </div>
  );
}
