import {
  ArrowDownRight,
  ArrowUpRight,
  Compass,
  History,
  Lock,
  User,
  Wallet,
  Zap,
} from 'lucide-react';
import type { MarketAsset } from '../lib/assets';
import { RoundPhase, type RoundData } from '../lib/constants';
import {
  computeLiveMarketCapUsd,
  formatCompactUsd,
  formatUsdChange,
  formatUsdPrice,
  type PoolMarketStats,
  type PoolPriceSummary,
} from '../lib/poolChart';
import { formatDollarUsdc } from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';
import type { AppTab } from './BottomNav';

interface DesktopSidebarProps {
  selectedAsset: MarketAsset | null;
  activeTab: AppTab;
  authenticated: boolean;
  claimableCount: number;
  usdcBalance: bigint;
  activeRound: RoundData | null;
  livePrice: number | null;
  marketStats?: PoolMarketStats | null;
  priceSummary: PoolPriceSummary | null;
  onTabChange: (tab: AppTab) => void;
  onConnectClick: () => void;
  onStartTour: () => void;
}

export function DesktopSidebar({
  selectedAsset,
  activeTab,
  authenticated,
  claimableCount,
  usdcBalance,
  activeRound,
  livePrice,
  marketStats = null,
  priceSummary,
  onTabChange,
  onConnectClick,
  onStartTour,
}: DesktopSidebarProps) {
  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: typeof Zap;
    badge?: number;
    requiresAuth?: boolean;
  }> = [
    { id: 'play', label: 'Play Arena', icon: Zap },
    { id: 'history', label: 'History', icon: History, requiresAuth: true },
    { id: 'wallet', label: 'Wallet', icon: Wallet, badge: claimableCount, requiresAuth: true },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const spotPrice = livePrice ?? priceSummary?.latestPrice ?? null;
  const isMarketLive = Boolean(
    activeRound &&
      (activeRound.phase === RoundPhase.Betting || activeRound.phase === RoundPhase.Locked),
  );
  const currentPot = activeRound ? activeRound.upPool + activeRound.downPool : 0n;
  const isUp = priceSummary?.direction === 'up';
  const isDown = priceSummary?.direction === 'down';
  const hasPriceMoved = Boolean(
    priceSummary &&
      (Math.abs(priceSummary.changeUsd) >= 0.005 || Math.abs(priceSummary.changePct) >= 0.005),
  );

  return (
    <aside
      aria-label="Desktop navigation and market info"
      data-testid="desktop-sidebar"
      className="hidden md:flex md:flex-col h-full min-h-0 gap-3 overflow-y-auto chat-scroll"
    >
      {/* Navigation Card */}
      <nav
        aria-label="Primary sidebar navigation"
        data-tour="nav"
        className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2 flex flex-col gap-1 shrink-0"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const locked = Boolean(item.requiresAuth && !authenticated);
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                if (activeTab !== item.id) {
                  playTapSound();
                }
                onTabChange(item.id);
              }}
              className={`w-full min-h-[38px] lg:min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs lg:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-green-500/15 text-green-700 dark:text-green-400 font-bold'
                  : locked
                    ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-500 dark:hover:bg-white/[0.05] dark:hover:text-slate-200 font-medium'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white font-semibold'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>

              {locked ? (
                <Lock className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
              ) : item.badge && item.badge > 0 ? (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#22C55E] text-[#04150B] font-mono text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Market Snapshot */}
      <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-3 lg:p-4 flex flex-col gap-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Market
            </div>
            <div className="font-display font-bold text-base text-slate-900 dark:text-white tracking-tight">
              {selectedAsset ? `${selectedAsset.ticker} · 60s` : 'No market'}
            </div>
          </div>

          <span
            className={`text-xs font-semibold ${
              isMarketLive
                ? 'text-green-600 dark:text-green-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isMarketLive ? 'Live' : 'Next batch'}
          </span>
        </div>

        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Spot price</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right">
              {spotPrice ? formatUsdPrice(spotPrice) : '--'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Market cap</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right">
              {formatCompactUsd(computeLiveMarketCapUsd(spotPrice, marketStats))}
            </span>
          </div>

          {priceSummary && hasPriceMoved && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">60s change</span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums text-right ${
                  isUp
                    ? 'text-green-600 dark:text-green-400'
                    : isDown
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isUp ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : isDown ? (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                ) : null}
                <span>{formatUsdChange(priceSummary.changeUsd, priceSummary.changePct)}</span>
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Round pot</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right">
              {formatDollarUsdc(currentPot)}
            </span>
          </div>

          {authenticated && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Play balance</span>
              <span className="font-mono font-semibold text-green-600 dark:text-green-400 tabular-nums text-right">
                {formatDollarUsdc(usdcBalance)}
              </span>
            </div>
          )}
        </div>

        {!authenticated ? (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onConnectClick();
            }}
            className="w-full min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.08] text-slate-900 dark:text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-[#22C55E]" />
            <span>Sign in to play</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onStartTour();
            }}
            className="w-full min-h-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.09] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#22C55E]" />
            <span>Quick Tour</span>
          </button>
        )}
      </div>
    </aside>
  );
}
