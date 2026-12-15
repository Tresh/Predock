import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Mail,
  Wallet,
} from 'lucide-react';
import type { MarketAsset } from '../lib/assets';
import { playTapSound } from '../lib/soundEffects';
import { PredockLogo } from '@predock/brand';

interface OnboardingScreenProps {
  primaryAsset?: MarketAsset | null;
  authenticated: boolean;
  isPrivyConfigured: boolean;
  privyError: string | null;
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
  onContinueSignedIn,
  onCompleteOnboarding,
  onBrowseMarket,
  onConnectEmail,
  onConnectExternalWallet,
}: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const tickerLabel = primaryAsset?.ticker ?? 'Market';

  return (
    <div className="h-full w-full overflow-hidden bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 flex flex-col justify-between md:items-center md:justify-center px-4 py-4 sm:py-6 md:p-6 select-none">
      <div
        data-testid="onboarding-card"
        className="max-w-md w-full mx-auto flex-1 min-h-0 flex flex-col justify-between gap-6 md:flex-none md:rounded-2xl md:bg-white md:dark:bg-[#141517] md:border md:border-slate-200/75 md:dark:border-white/[0.06] md:p-7"
      >
        {/* Top bar: Logo + Step bars + Skip */}
        <header className="shrink-0 flex items-center justify-between gap-2">
          <PredockLogo size={24} />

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
                      ? 'w-3 bg-[#22C55E]'
                      : 'w-3 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center shrink-0 min-w-[44px] justify-end">
            {step < TOTAL_STEPS - 1 && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onCompleteOnboarding?.();
                  setStep(TOTAL_STEPS - 1);
                }}
                className="min-h-[44px] px-2.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl cursor-pointer"
              >
                Skip
              </button>
            )}
          </div>
        </header>

        {/* Center Slide Stage */}
        <main className="flex-1 min-h-0 flex flex-col justify-center gap-6 overflow-y-auto chat-scroll">
          {step === 0 && (
            <>
              <div
                aria-hidden="true"
                className="rounded-2xl bg-white md:bg-[#F4F6F8] dark:bg-[#141517] md:dark:bg-[#0D0E10] border border-slate-200/75 dark:border-white/[0.06] p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {tickerLabel} · 60s
                  </span>
                  <span className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
                    00:24
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="h-16 rounded-xl bg-[#22C55E] text-[#04150B] flex items-center justify-center gap-1.5">
                    <ArrowUp className="w-5 h-5 stroke-[2.6]" />
                    <span className="font-display font-bold text-lg">UP</span>
                  </div>
                  <div className="h-16 rounded-xl bg-red-500/15 text-red-700 dark:text-red-400 flex items-center justify-center gap-1.5">
                    <ArrowDown className="w-5 h-5 stroke-[2.6]" />
                    <span className="font-display font-bold text-lg">DOWN</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  1 of 3
                </p>
                <h1
                  className="font-display font-bold text-2xl tracking-tight text-slate-900 dark:text-white leading-[1.15]"
                  style={{ textWrap: 'balance' }}
                >
                  Pick UP or DOWN.
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Call whether {tickerLabel} finishes UP or DOWN 60 seconds after lock using USDC.
                </p>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div
                aria-hidden="true"
                className="rounded-2xl bg-white md:bg-[#F4F6F8] dark:bg-[#141517] md:dark:bg-[#0D0E10] border border-slate-200/75 dark:border-white/[0.06] p-4 flex flex-col gap-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-green-600 dark:text-green-400">
                    Win
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white text-right">
                    Split the pot
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    Miss
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white text-right">
                    Stake lost
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    One-sided or tie
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white text-right">
                    Full refund, no fee
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  2 of 3
                </p>
                <h1
                  className="font-display font-bold text-2xl tracking-tight text-slate-900 dark:text-white leading-[1.15]"
                  style={{ textWrap: 'balance' }}
                >
                  Winners share the pot.
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Correct calls split the round pot minus a 3% fee after the 60s lock settles. One-sided or tied rounds refund in full with no fee.
                </p>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  3 of 3
                </p>
                <h1
                  className="font-display font-bold text-2xl tracking-tight text-slate-900 dark:text-white leading-[1.15]"
                  style={{ textWrap: 'balance' }}
                >
                  {authenticated ? 'You are ready.' : 'Sign in to play.'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {authenticated
                    ? 'Your Base wallet is connected.'
                    : 'Use your email for an instant Base wallet, or connect your own.'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  Base mainnet · Real USDC · Capped stakes
                </p>
              </div>

              {(!isPrivyConfigured || privyError) && !authenticated && (
                <div className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {privyError
                    ? `Sign-in error: ${privyError}`
                    : 'Set VITE_PRIVY_APP_ID to enable email and wallet login.'}
                </div>
              )}
            </>
          )}
        </main>

        {/* Bottom Controls */}
        <footer className="shrink-0 flex flex-col gap-2">
          {step < TOTAL_STEPS - 1 ? (
            <div key="step-nav" className="flex items-center gap-2.5">
              {step > 0 && (
                <button
                  key="step-back"
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  aria-label="Previous step"
                  className="min-h-[48px] px-4 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] md:dark:bg-[#0D0E10] dark:hover:bg-white/[0.06] border border-slate-200/75 dark:border-white/[0.06] text-slate-800 dark:text-slate-100 font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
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
                className="flex-1 min-h-[48px] rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
              className="w-full min-h-[48px] rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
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
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                <span>Continue with Email</span>
              </button>

              <button
                key="auth-connect-wallet"
                type="button"
                onClick={() => {
                  playTapSound();
                  onCompleteOnboarding?.();
                  onConnectExternalWallet();
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] md:dark:bg-[#0D0E10] dark:hover:bg-white/[0.06] border border-slate-200/75 dark:border-white/[0.06] text-slate-900 dark:text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <span>Connect Wallet</span>
              </button>

              <div className="flex items-center justify-between gap-4 pt-1">
                <button
                  key="auth-back"
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setStep(1);
                  }}
                  className="min-h-[44px] px-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Back
                </button>
                {onBrowseMarket && (
                  <button
                    key="auth-browse"
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onBrowseMarket();
                    }}
                    className="min-h-[44px] px-2 text-xs font-semibold text-green-600 hover:text-green-700 dark:text-green-400 dark:hover:text-green-300 cursor-pointer"
                  >
                    View live market
                  </button>
                )}
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
