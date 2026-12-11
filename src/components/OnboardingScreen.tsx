import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Info,
  Mail,
  Moon,
  Sun,
  Wallet,
} from 'lucide-react';
import type { MarketAsset } from '../lib/assets';
import { playTapSound } from '../lib/soundEffects';
import type { ThemeMode } from '../lib/theme';
import { BetaBar } from './BetaBar';
import { PredockLogo } from './Logo';

interface OnboardingScreenProps {
  primaryAsset?: MarketAsset | null;
  authenticated: boolean;
  isPrivyConfigured: boolean;
  privyError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onContinueSignedIn: () => void;
  onCompleteOnboarding?: () => void;
  onBrowseMarket?: () => void;
  onConnectEmail: () => void;
  onConnectExternalWallet: () => void;
}

const TOTAL_STEPS = 3;

export function OnboardingScreen({
  primaryAsset = null,
  authenticated,
  isPrivyConfigured,
  privyError,
  theme,
  onToggleTheme,
  onContinueSignedIn,
  onCompleteOnboarding,
  onBrowseMarket,
  onConnectEmail,
  onConnectExternalWallet,
}: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const tickerLabel = primaryAsset?.ticker ?? 'Stock';

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#F4F6F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 flex flex-col select-none">
      <BetaBar />
      <div className="flex-1 min-h-0 flex flex-col justify-between md:items-center md:justify-center px-4 py-3 sm:py-5 md:p-6 overflow-hidden">
        <div
          data-testid="onboarding-card"
          className="max-w-md w-full mx-auto flex-1 min-h-0 flex flex-col justify-between gap-3 md:flex-none md:w-[min(456px,calc(100dvh-4.5rem))] md:max-w-none md:aspect-square md:rounded-3xl md:bg-white md:dark:bg-[#111822] md:border md:border-slate-200 md:dark:border-slate-800 md:shadow-xl md:p-6"
        >
        {/* Top bar: Logo + Step bars + Theme & Skip */}
        <header className="shrink-0 flex items-center justify-between gap-2">
          <PredockLogo size={28} />

          <div
            className="flex items-center gap-1.5"
            aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}
          >
            {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === step
                    ? 'w-6 bg-slate-900 dark:bg-white'
                    : idx < step
                      ? 'w-3 bg-emerald-600 dark:bg-emerald-400'
                      : 'w-3 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-700" />
              )}
            </button>

            {step < TOTAL_STEPS - 1 && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onCompleteOnboarding?.();
                  setStep(TOTAL_STEPS - 1);
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-2 py-1 rounded-lg cursor-pointer"
              >
                Skip
              </button>
            )}
          </div>
        </header>

        {/* Center Slide Stage */}
        <main className="flex-1 min-h-0 flex flex-col justify-center gap-3.5 md:gap-3 overflow-y-auto chat-scroll">
          {step === 0 && (
            <>
              <div
                aria-hidden="true"
                className="rounded-2xl bg-white md:bg-slate-50/90 dark:bg-[#111822] md:dark:bg-[#0B1117] border border-slate-200 dark:border-slate-800 p-3.5 md:p-3 shadow-2xs flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {tickerLabel} · 60s round
                  </span>
                  <span className="font-display font-black text-lg text-slate-900 dark:text-white tabular-nums">
                    00:24
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="h-20 md:h-[68px] rounded-xl bg-emerald-600 text-white flex flex-col items-center justify-center">
                    <div className="flex items-center gap-1">
                      <ArrowUp className="w-5 h-5 stroke-[3]" />
                      <span className="font-display font-black text-xl">UP</span>
                    </div>
                    <span className="font-mono text-[11px] opacity-90">
                      Pool builds live
                    </span>
                  </div>
                  <div className="h-20 md:h-[68px] rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex flex-col items-center justify-center">
                    <div className="flex items-center gap-1">
                      <ArrowDown className="w-5 h-5 stroke-[3]" />
                      <span className="font-display font-black text-xl">DOWN</span>
                    </div>
                    <span className="font-mono text-[11px] opacity-80">
                      One side per round
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Step 1 of 3 · Pick direction
                </p>
                <h1
                  className="font-display font-black text-2xl sm:text-[26px] tracking-tight text-slate-900 dark:text-white leading-[1.12]"
                  style={{ textWrap: 'balance' }}
                >
                  Predict {tickerLabel} UP or DOWN in 60 seconds.
                </h1>
                <p className="text-sm md:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Tokenized stocks trade on Base mainnet. Pick a 60s round, enter a capped USDC stake, and lock your call before the timer ends.
                </p>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div
                aria-hidden="true"
                className="rounded-2xl bg-white md:bg-slate-50/90 dark:bg-[#111822] md:dark:bg-[#0B1117] border border-slate-200 dark:border-slate-800 p-3.5 md:p-3 shadow-2xs flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Aerodrome {primaryAsset ? `${primaryAsset.ticker}/USDC` : 'Market'} pool
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    Settled
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 md:bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Open → Close
                    </div>
                    <div className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5">
                      Price compared on-chain
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-display font-black text-xs">
                    WINNERS CLAIM
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono">
                  <span>Fee: 3%</span>
                  <span>Tie / 1-sided: Full refund</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Step 2 of 3 · Payout rules
                </p>
                <h1
                  className="font-display font-black text-2xl sm:text-[26px] tracking-tight text-slate-900 dark:text-white leading-[1.12]"
                  style={{ textWrap: 'balance' }}
                >
                  Winners share the pot.
                </h1>
                <p className="text-sm md:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  When the round ends, signed time-weighted prices from the Base pool decide the winning side. Claim payouts straight to your wallet.
                </p>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-3 py-2 flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200">
                <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Mainnet Beta:</strong> Real USDC on Base. Stakes are capped and you can lose what you put in.
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Step 3 of 3 · Sign up to enter
                </p>
                <h1
                  className="font-display font-black text-2xl sm:text-[26px] tracking-tight text-slate-900 dark:text-white leading-[1.12]"
                  style={{ textWrap: 'balance' }}
                >
                  {authenticated ? 'You are signed in.' : 'Choose how to sign in.'}
                </h1>
                <p className="text-sm md:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {authenticated
                    ? 'Your Base wallet is ready. Jump into the live table.'
                    : 'Sign up with email via Privy for an instant Base wallet, or connect your existing wallet.'}
                </p>
              </div>

              {(!isPrivyConfigured || privyError) && !authenticated && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                  {privyError
                    ? `Wallet login error: ${privyError}`
                    : 'Set VITE_PRIVY_APP_ID to enable Privy email and wallet login.'}
                </div>
              )}
            </>
          )}
        </main>

        {/* Bottom Controls */}
        <footer className="shrink-0 flex flex-col gap-2">
          {step < TOTAL_STEPS - 1 ? (
            <div key="step-nav" className="flex items-center gap-2">
              {step > 0 && (
                <button
                  key="step-back"
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  aria-label="Previous step"
                  className="min-h-[48px] px-4 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              )}

              <button
                key="step-next"
                type="button"
                onClick={() => {
                  playTapSound();
                  const nextStep = Math.min(TOTAL_STEPS - 1, step + 1);
                  if (nextStep === TOTAL_STEPS - 1) {
                    onCompleteOnboarding?.();
                  }
                  setStep(nextStep);
                }}
                className="flex-1 min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.99] text-white dark:text-slate-950 font-display font-black text-base flex items-center justify-center gap-2 transition-transform cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : authenticated ? (
            <button
              key="enter-signed-in"
              type="button"
              onClick={() => {
                playTapSound();
                onCompleteOnboarding?.();
                onContinueSignedIn();
              }}
              className="w-full min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-display font-black text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Enter PREDOCK</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div key="step-auth" className="flex flex-col gap-2">
              <button
                key="auth-privy-email"
                type="button"
                onClick={() => {
                  playTapSound();
                  onCompleteOnboarding?.();
                  onConnectEmail();
                }}
                className="w-full min-h-[46px] md:min-h-[44px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.99] text-white dark:text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-transform cursor-pointer"
              >
                <Mail className="w-4 h-4 text-emerald-400 dark:text-slate-950" />
                <span>Continue with Privy (Email)</span>
              </button>

              <button
                key="auth-connect-wallet"
                type="button"
                onClick={() => {
                  playTapSound();
                  onCompleteOnboarding?.();
                  onConnectExternalWallet();
                }}
                className="w-full min-h-[44px] md:min-h-[42px] px-4 rounded-2xl bg-white hover:bg-slate-50 dark:bg-[#111822] md:dark:bg-[#0B1117] dark:hover:bg-slate-800 active:scale-[0.99] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-transform cursor-pointer"
              >
                <Wallet className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                <span>Connect Wallet</span>
              </button>

              <div className="flex items-center justify-center gap-4 pt-1">
                <button
                  key="auth-back"
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setStep(1);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white py-1 cursor-pointer"
                >
                  ← Back
                </button>
                {onBrowseMarket && (
                  <button
                    key="auth-browse"
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onBrowseMarket();
                    }}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 py-1 cursor-pointer"
                  >
                    View live market →
                  </button>
                )}
              </div>
            </div>
          )}
        </footer>
        </div>
      </div>
    </div>
  );
}
