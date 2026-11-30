import { Mail, Wallet, X } from 'lucide-react';
import { playTapSound } from '../lib/soundEffects';
import { PredockLogo } from './Logo';

interface ConnectModalProps {
  open: boolean;
  reason?: string | null;
  isPrivyConfigured: boolean;
  privyError: string | null;
  onClose: () => void;
  onConnectEmail: () => void;
  onConnectExternalWallet: () => void;
}

export function ConnectModal({
  open,
  reason,
  isPrivyConfigured,
  privyError,
  onClose,
  onConnectEmail,
  onConnectExternalWallet,
}: ConnectModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in or connect wallet"
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-sm bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <PredockLogo size={26} />
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            aria-label="Close sign in dialog"
            className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <h2 className="font-display font-black text-xl text-slate-900 dark:text-white tracking-tight">
            Sign in to PREDOCK
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {reason ||
              'Choose Privy email login for an instant Base Sepolia wallet, or connect your own external wallet.'}
          </p>
        </div>

        {(!isPrivyConfigured || privyError) && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            {privyError
              ? `Wallet login error: ${privyError}`
              : 'Set VITE_PRIVY_APP_ID to enable Privy email and wallet sign-in.'}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
              onConnectEmail();
            }}
            className="w-full min-h-[50px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.99] text-white dark:text-slate-950 flex items-center gap-3 transition-all text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 dark:bg-slate-950/15 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-emerald-400 dark:text-slate-950" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-sm leading-tight">
                Continue with Privy (Email)
              </div>
              <div className="text-[11px] text-slate-300 dark:text-slate-900 leading-tight mt-0.5">
                Instant sign up & embedded Base Sepolia wallet
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
              onConnectExternalWallet();
            }}
            className="w-full min-h-[50px] px-4 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 active:scale-[0.99] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white flex items-center gap-3 transition-all text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4 text-slate-700 dark:text-slate-200" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-sm leading-tight">
                Connect Wallet
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                MetaMask, Coinbase Wallet, Rainbow & WalletConnect
              </div>
            </div>
          </button>
        </div>

        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
          Base Sepolia Testnet · Test USDC only
        </p>
      </div>
    </div>
  );
}
