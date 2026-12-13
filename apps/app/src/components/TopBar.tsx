import { Loader2, Shield, Wallet } from 'lucide-react';
import { formatCompactWalletLabel } from '../lib/predictionMath';
import { PredockLogo } from '@predock/brand';

interface TopBarProps {
  address?: `0x${string}`;
  authenticated: boolean;
  walletCreating?: boolean;
  isWrongNetwork: boolean;
  isAdmin: boolean;
  onConnectClick: () => void;
  onWalletClick: () => void;
  onAdminClick: () => void;
}

export function TopBar({
  address,
  authenticated,
  walletCreating = false,
  isWrongNetwork,
  isAdmin,
  onConnectClick,
  onWalletClick,
  onAdminClick,
}: TopBarProps) {
  return (
    <header className="shrink-0 w-full bg-[#F4F6F8] dark:bg-[#08090A] px-3 sm:px-4 md:px-5 pt-2.5 pb-1.5">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 min-w-0">
        <PredockLogo size={26} />

        <div className="flex items-center gap-1.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={onAdminClick}
              aria-label="Admin overview"
              className="min-h-[34px] min-w-[34px] px-2 rounded-xl bg-white/90 hover:bg-white dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}

          {authenticated && address ? (
            <button
              type="button"
              data-testid="topbar-wallet-button"
              onClick={onWalletClick}
              aria-label={`Wallet ${address}`}
              className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                isWrongNetwork
                  ? 'bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300'
                  : 'bg-white/90 hover:bg-white border-slate-200/80 text-slate-900 dark:bg-[#141517] dark:hover:bg-[#1B1D20] dark:border-white/[0.08] dark:text-slate-100'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0 text-[#22C55E]" />
              <span>{formatCompactWalletLabel(address)}</span>
            </button>
          ) : authenticated ? (
            <button
              type="button"
              onClick={onConnectClick}
              className="min-h-[34px] px-3 rounded-xl bg-white/90 hover:bg-white dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/80 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {walletCreating ? (
                <Loader2 className="w-3.5 h-3.5 shrink-0 text-[#22C55E] animate-spin" />
              ) : (
                <Wallet className="w-3.5 h-3.5 shrink-0 text-[#22C55E]" />
              )}
              <span>{walletCreating ? 'Creating wallet...' : 'Finish setup'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectClick}
              className="min-h-[34px] px-3 rounded-xl bg-white/90 hover:bg-white dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/80 dark:border-white/[0.08] text-slate-900 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 shrink-0 text-[#22C55E]" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
