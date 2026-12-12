import { Moon, Shield, Sun, Wallet } from 'lucide-react';
import { formatCompactWalletLabel } from '../lib/predictionMath';
import type { ThemeMode } from '../lib/theme';
import { PredockLogo } from './Logo';

interface TopBarProps {
  address?: `0x${string}`;
  authenticated: boolean;
  isWrongNetwork: boolean;
  isAdmin: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onConnectClick: () => void;
  onWalletClick: () => void;
  onAdminClick: () => void;
}

export function TopBar({
  address,
  authenticated,
  isWrongNetwork,
  isAdmin,
  theme,
  onToggleTheme,
  onConnectClick,
  onWalletClick,
  onAdminClick,
}: TopBarProps) {
  return (
    <header className="shrink-0 w-full bg-white dark:bg-[#111822] border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-3 md:px-5 py-1.5 sm:py-2">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 min-w-0">
        <PredockLogo size={28} />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onAdminClick}
              aria-label="Admin overview"
              className="min-h-[34px] min-w-[34px] sm:min-h-[36px] px-2 sm:px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}

          {authenticated && address ? (
            <button
              type="button"
              data-testid="topbar-wallet-button"
              onClick={onWalletClick}
              aria-label={`Wallet ${address}`}
              className={`min-h-[34px] sm:min-h-[36px] px-2 sm:px-2.5 rounded-xl border text-xs font-mono font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                isWrongNetwork
                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 dark:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-200'
                  : 'bg-slate-100 border-slate-200 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{formatCompactWalletLabel(address)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectClick}
              className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] text-white dark:text-slate-950 text-xs font-bold tracking-tight flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 shrink-0 text-emerald-400 dark:text-slate-950" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
