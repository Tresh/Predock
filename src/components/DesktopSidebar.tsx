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
import type { RoundData } from '../lib/constants';
import { formatUsdChange, formatUsdPrice, type PoolPriceSummary } from '../lib/poolChart';
import { formatUsdc, getTopBarStatus } from '../lib/predictionMath';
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
    { id: 'profile', label: 'Profile', icon: User, requiresAuth: true },
  ];

  const spotPrice = livePrice ?? priceSummary?.latestPrice ?? null;
  const roundStatus = getTopBarStatus(activeRound ? activeRound.phase : null, Boolean(activeRound));
  const currentPot = activeRound ? activeRound.upPool + activeRound.downPool : 0n;
  const isUp = priceSummary?.direction === 'up';
  const isDown = priceSummary?.direction === 'down';

  return (
    <aside
      aria-label="Desktop navigation and market info"
      data-testid="desktop-sidebar"
      className="hidden md:flex md:flex-col h-full min-h-0 gap-2 lg:gap-3 overflow-y-auto chat-scroll"
    >
      {/* Navigation Card */}
      <nav
        aria-label="Primary sidebar navigation"
        data-tour="nav"
        className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-1.5 lg:p-2 flex flex-col gap-0.5 lg:gap-1 shrink-0"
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
              className={`w-full min-h-[36px] lg:min-h-[42px] px-2.5 lg:px-3 rounded-xl flex items-center justify-between gap-2 text-xs lg:text-sm transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950 font-bold'
                  : locked
                    ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-200 font-medium'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white font-semibold'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>

              {locked ? (
                <Lock className="w-3.5 h-3.5 opacity-65 shrink-0" aria-hidden="true" />
              ) : item.badge && item.badge > 0 ? (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Market Snapshot & Rules */}
      <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-2.5 lg:p-4 flex flex-col gap-2 lg:gap-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Live Market
            </div>
            <div className="font-display font-black text-base text-slate-900 dark:text-white tracking-tight">
              {selectedAsset ? `${selectedAsset.ticker} · 60s` : 'No market'}
            </div>
          </div>

          <span
            className={`text-xs font-bold tabular-nums ${
              roundStatus === 'Live'
                ? 'text-emerald-700 dark:text-emerald-400'
                : roundStatus === 'Settling'
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {roundStatus === 'Live' ? 'Pick now' : roundStatus}
          </span>
        </div>

        <div className="h-px bg-slate-100 dark:bg-slate-800" />

        <div className="flex flex-col gap-1.5 lg:gap-2 text-[11px] lg:text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Spot price</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {spotPrice ? formatUsdPrice(spotPrice) : '--'}
            </span>
          </div>

          {priceSummary && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">60s change</span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums ${
                  isUp
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isDown
                      ? 'text-rose-600 dark:text-rose-400'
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
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              ${formatUsdc(currentPot)}
            </span>
          </div>

          {authenticated && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Play balance</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                ${formatUsdc(usdcBalance)}
              </span>
            </div>
          )}
        </div>

        <div className="h-px bg-slate-100 dark:bg-slate-800" />

        <div className="flex flex-col gap-1 lg:gap-1.5">
          <div className="text-[11px] lg:text-xs font-bold text-slate-900 dark:text-white">
            How rounds work
          </div>
          <ol className="text-[11px] lg:text-xs text-slate-600 dark:text-slate-400 space-y-0.5 lg:space-y-1 leading-snug">
            <li>1. Pick UP or DOWN before the lock timer hits 00:00.</li>
            <li>2. Watch the 1s line chart against your horizontal entry mark.</li>
            <li>3. Winners split the round pot automatically.</li>
          </ol>
        </div>

        {!authenticated ? (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onConnectClick();
            }}
            className="w-full min-h-[36px] lg:min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-display font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Sign in to play</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onStartTour();
            }}
            className="w-full min-h-[34px] lg:min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Quick Tour</span>
          </button>
        )}
      </div>
    </aside>
  );
}
