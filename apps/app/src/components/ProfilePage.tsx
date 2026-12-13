import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  ChevronDown,
  Compass,
  Monitor,
  Moon,
  Shield,
  Sun,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import type { MarketAsset } from '../lib/assets';
import type { ActivityRow, PositionData, RoundData } from '../lib/constants';
import { formatDollarUsdc, shortenAddress } from '../lib/predictionMath';
import { playClaimSound, playTapSound } from '../lib/soundEffects';
import type { ThemePreference } from '../lib/theme';
import { computeWalletActivityStats } from '../lib/walletHistory';
import type { LegalPageType } from './LegalPage';

interface ProfilePageProps {
  assets: ReadonlyArray<MarketAsset>;
  authenticated: boolean;
  address?: `0x${string}`;
  userEmail?: string;
  isAdmin: boolean;
  rounds: RoundData[];
  positions: Record<string, PositionData>;
  walletActivityRows: ActivityRow[];
  soundEnabled: boolean;
  winCelebrationEnabled: boolean;
  theme: ThemePreference;
  onToggleSound: () => void;
  onToggleWinCelebration: () => void;
  onChangeTheme: (next: ThemePreference) => void;
  onConnect: () => void;
  onDisconnect: () => Promise<void>;
  onNavigateHistory: () => void;
  onOpenAdmin: () => void;
  onShowOnboarding: () => void;
  onStartTour: () => void;
  onOpenLegal: (page: LegalPageType) => void;
}

export function ProfilePage({
  assets,
  authenticated,
  address,
  userEmail,
  isAdmin,
  rounds,
  positions,
  walletActivityRows,
  soundEnabled,
  winCelebrationEnabled,
  theme,
  onToggleSound,
  onToggleWinCelebration,
  onChangeTheme,
  onConnect,
  onDisconnect,
  onNavigateHistory,
  onOpenAdmin,
  onShowOnboarding,
  onStartTour,
  onOpenLegal,
}: ProfilePageProps) {
  const [betaOpen, setBetaOpen] = useState(false);

  const stats = computeWalletActivityStats({
    rows: walletActivityRows,
    rounds,
    positions,
  });

  return (
    <main className="flex-1 min-h-0 h-full w-full overflow-y-auto overflow-x-hidden overscroll-contain chat-scroll md:rounded-2xl bg-[#F4F6F8] dark:bg-[#08090A] px-3 sm:px-4 py-4 md:p-6 flex flex-col gap-5">
      <div className="w-full max-w-3xl mx-auto flex flex-col gap-5">
      {/* Account Block */}
      <section
        aria-label="Account"
        className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-4 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-green-500/10 flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-green-600 dark:text-green-400" />
          </div>

          <div className="min-w-0">
            {authenticated && address ? (
              userEmail ? (
                <>
                  <h1 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                    {userEmail}
                  </h1>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {shortenAddress(address)}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="font-display font-bold text-base font-mono text-slate-900 dark:text-white">
                    {shortenAddress(address)}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Base wallet
                  </p>
                </>
              )
            ) : authenticated ? (
              <>
                <h1 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                  {userEmail || 'Account'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Setting up Base wallet...
                </p>
              </>
            ) : (
              <>
                <h1 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Profile
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Not connected
                </p>
              </>
            )}
          </div>
        </div>

        {!authenticated && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onConnect();
            }}
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-900 dark:text-white font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-[#22C55E]" />
            <span>Connect</span>
          </button>
        )}
      </section>

      {/* Stats: Rounds, Wins, Wagered (matching History) */}
      <section aria-label="Account stats" className="flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2.5 sm:p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Bets
            </div>
            <div className="font-display font-bold text-base min-[390px]:text-lg sm:text-xl text-slate-900 dark:text-white tabular-nums text-right mt-1 whitespace-nowrap">
              {stats.bets}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2.5 sm:p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Wins
            </div>
            <div
              className={`font-display font-bold text-base min-[390px]:text-lg sm:text-xl tabular-nums text-right mt-1 whitespace-nowrap ${
                stats.wins > 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {stats.wins}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2.5 sm:p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Wagered
            </div>
            <div className="font-display font-bold text-sm min-[390px]:text-base sm:text-xl text-slate-900 dark:text-white tabular-nums text-right mt-1 whitespace-nowrap">
              {formatDollarUsdc(stats.totalWagered)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            onNavigateHistory();
          }}
          className="min-h-[44px] px-4 rounded-2xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/75 dark:border-white/[0.06] text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
        >
          <span>See history</span>
          <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </button>
      </section>

      {/* Settings */}
      <section
        aria-label="Settings"
        className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-4 flex flex-col gap-3.5"
      >
        <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Settings
        </h2>

        {/* Theme: System / Dark / Light toggle */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            {theme === 'system' ? (
              <Monitor className="w-4 h-4 text-green-600 dark:text-green-400" />
            ) : theme === 'dark' ? (
              <Moon className="w-4 h-4 text-green-600 dark:text-green-400" />
            ) : (
              <Sun className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            )}
            <span>Theme</span>
          </div>

          <div
            role="group"
            aria-label="Theme preference"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0D0E10]"
          >
            {(
              [
                { id: 'system', label: 'System' },
                { id: 'dark', label: 'Dark' },
                { id: 'light', label: 'Light' },
              ] as const
            ).map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`theme-option-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onChangeTheme(opt.id)}
                  className={`min-h-[36px] px-2 sm:px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 dark:bg-white/10 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sound effects */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-green-600 dark:text-green-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            )}
            <span>Sound effects</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                soundEnabled
                  ? 'bg-green-500/15 text-green-700 dark:text-green-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-[#0D0E10] dark:text-slate-400'
              }`}
            >
              {soundEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => playClaimSound()}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E10] dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Test
            </button>
          </div>
        </div>

        {/* Round result popups */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            {winCelebrationEnabled ? (
              <Bell className="w-4 h-4 text-green-600 dark:text-green-400" />
            ) : (
              <BellOff className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            )}
            <span>Round result popups</span>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onToggleWinCelebration();
            }}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              winCelebrationEnabled
                ? 'bg-green-500/15 text-green-700 dark:text-green-400'
                : 'bg-slate-100 text-slate-500 dark:bg-[#0D0E10] dark:text-slate-400'
            }`}
          >
            {winCelebrationEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* How to Play + App Tour in one row of two small buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onShowOnboarding();
            }}
            className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E10] dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>How to Play</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onStartTour();
            }}
            className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E10] dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 shrink-0 text-[#22C55E]" />
            <span>App Tour</span>
          </button>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAdmin();
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Open Admin Overview</span>
          </button>
        )}
      </section>

      {/* Expandable Beta details (closed by default) */}
      <section
        aria-label="Beta details"
        className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] overflow-hidden"
      >
        <button
          type="button"
          aria-expanded={betaOpen}
          onClick={() => {
            playTapSound();
            setBetaOpen((prev) => !prev);
          }}
          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] cursor-pointer"
        >
          <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
            Beta details
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`w-4 h-4 text-slate-400 transition-transform ${
              betaOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {betaOpen && (
          <div className="px-4 pb-4 pt-1 flex flex-col gap-3">
            <ul className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5 leading-relaxed">
              <li>Network: Base mainnet using real USDC (beta stakes are capped).</li>
              <li>
                Markets:{' '}
                {assets.length > 0
                  ? assets.map((a) => `${a.ticker} (${a.name})`).join(', ')
                  : 'Configured via VITE_ASSETS'}
                , 60s rounds.
              </li>
              <li>
                Chart vs Settlement: The chart shows pool price for display only; round settlement uses the signed worker TWAP from each market pool on Base.
              </li>
              <li>
                Stakes &amp; Payouts: Stakes are capped by the contract, one side per round. 3% fee on total pool; ties or one-sided rounds refund in full.
              </li>
            </ul>

            <div className="flex items-center gap-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenLegal('terms');
                }}
                className="min-h-[44px] font-semibold text-green-700 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 underline cursor-pointer"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenLegal('risk');
                }}
                className="min-h-[44px] font-semibold text-green-700 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 underline cursor-pointer"
              >
                Risk
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Log out at bottom */}
      {authenticated && (
        <div className="pt-1 pb-4 flex justify-center">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              void onDisconnect();
            }}
            className="min-h-[44px] px-4 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            Log out
          </button>
        </div>
      )}
      </div>
    </main>
  );
}
