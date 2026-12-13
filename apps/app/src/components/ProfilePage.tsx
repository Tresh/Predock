import {
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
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
import { findAssetById, type MarketAsset } from '../lib/assets';
import type { ChartDisplayMetric } from '../lib/chartPreferences';
import {
  RoundOutcome,
  RoundStatus,
  Side,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  describeOutcome,
  formatDollarUsdc,
  formatRoundPriceCell,
  getSettlementDetailNote,
  isPositionClaimable,
  shortenAddress,
  sideLabel,
} from '../lib/predictionMath';
import { playClaimSound, playTapSound } from '../lib/soundEffects';
import type { ThemePreference } from '../lib/theme';
import type { LegalPageType } from './LegalPage';

interface ProfilePageProps {
  assets: ReadonlyArray<MarketAsset>;
  authenticated: boolean;
  address?: `0x${string}`;
  userEmail?: string;
  isAdmin: boolean;
  rounds: RoundData[];
  positions: Record<string, PositionData>;
  soundEnabled: boolean;
  winCelebrationEnabled: boolean;
  theme: ThemePreference;
  chartMetric: ChartDisplayMetric;
  onToggleSound: () => void;
  onToggleWinCelebration: () => void;
  onChangeTheme: (next: ThemePreference) => void;
  onChangeChartMetric: (next: ChartDisplayMetric) => void;
  onConnect: () => void;
  onClaim: (roundId: bigint) => Promise<void>;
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
  soundEnabled,
  winCelebrationEnabled,
  theme,
  chartMetric,
  onToggleSound,
  onToggleWinCelebration,
  onChangeTheme,
  onChangeChartMetric,
  onConnect,
  onClaim,
  onOpenAdmin,
  onShowOnboarding,
  onStartTour,
  onOpenLegal,
}: ProfilePageProps) {
  const playedEntries = rounds
    .map((round) => ({
      round,
      position: positions[round.id.toString()],
    }))
    .filter((entry) => entry.position && entry.position.amount > 0n);

  let totalWagered = 0n;
  let winsCount = 0;
  let refundsCount = 0;

  for (const { round, position } of playedEntries) {
    if (!position) continue;
    totalWagered += position.amount;
    if (round.status === RoundStatus.Settled) {
      if (round.outcome === RoundOutcome.Refund) {
        refundsCount += 1;
      } else if (round.outcome === position.side) {
        winsCount += 1;
      }
    }
  }

  return (
    <main className="flex-1 min-h-0 h-full w-full overflow-y-auto overscroll-contain chat-scroll md:rounded-2xl bg-[#F4F6F8] dark:bg-[#0B1117] p-3.5 md:p-5 flex flex-col gap-3">
      {/* Player Header Card */}
      <div className="rounded-2xl bg-white dark:bg-[#111822] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-lg text-slate-900 dark:text-white truncate">
              {authenticated && address
                ? userEmail || shortenAddress(address)
                : 'Player Profile'}
            </h1>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {authenticated && address
                ? shortenAddress(address)
                : 'Not connected'}
            </p>
          </div>
        </div>

        {!authenticated && (
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onConnect();
            }}
            className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-500" />
            <span>Connect</span>
          </button>
        )}
      </div>

      {/* Real On-Chain Stats */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-white dark:bg-[#111822] p-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Rounds</div>
          <div className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums text-right mt-0.5">
            {playedEntries.length}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111822] p-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Wins / Ref</div>
          <div className="font-display font-bold text-xl text-emerald-600 dark:text-emerald-400 tabular-nums text-right mt-0.5">
            {winsCount}
            <span className="text-slate-400 dark:text-slate-500 text-sm">
              {' '}
              / {refundsCount}
            </span>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111822] p-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Wagered</div>
          <div className="font-display font-bold text-lg text-slate-900 dark:text-white tabular-nums text-right mt-0.5 whitespace-nowrap">
            {formatDollarUsdc(totalWagered)}
          </div>
        </div>
      </div>

      {/* Recent Positions */}
      <div className="rounded-2xl bg-white dark:bg-[#111822] p-4 flex flex-col gap-2.5">
        <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Your Recent Rounds
        </h2>

        {!authenticated ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Connect your wallet to see your positions across the last 200 rounds.
          </p>
        ) : playedEntries.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No positions found in the last 200 rounds.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {playedEntries.map(({ round, position }) => {
              if (!position) return null;
              const claimable = isPositionClaimable(
                round.status,
                round.outcome,
                position,
              );
              const isUp = position.side === Side.Up;
              return (
                <div
                  key={round.id.toString()}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/[0.06] font-display font-bold text-[10px] text-slate-800 dark:text-slate-200">
                        {findAssetById(assets, round.assetId)?.ticker ?? `#${round.assetId}`}
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        #{round.id.toString()}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-display font-bold text-[10px] ${
                          isUp
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {sideLabel(position.side)}
                      </span>
                      <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatDollarUsdc(position.amount)}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {round.status === RoundStatus.Settled
                        ? round.openPrice > 0n || round.closePrice > 0n
                          ? `Start ${formatRoundPriceCell(round.openPrice, round)} → End ${formatRoundPriceCell(round.closePrice, round)} · ${describeOutcome(round.outcome)}`
                          : getSettlementDetailNote(round)
                        : 'Price pending until settlement'}
                    </div>
                  </div>

                  {claimable ? (
                    <button
                      type="button"
                      onClick={() => void onClaim(round.id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs shrink-0 cursor-pointer"
                    >
                      Claim
                    </button>
                  ) : position.claimed ? (
                    <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      Claimed
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {describeOutcome(round.outcome)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Settings */}
      <div className="rounded-2xl bg-white dark:bg-[#111822] p-4 flex flex-col gap-3">
        <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Settings
        </h2>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            {theme === 'system' ? (
              <Monitor className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : theme === 'dark' ? (
              <Moon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Sun className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            )}
            <span>Theme</span>
          </div>

          <div
            role="group"
            aria-label="Theme preference"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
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
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 dark:bg-slate-950 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Chart metric</span>
          </div>

          <div
            role="group"
            aria-label="Chart metric preference"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            {(
              [
                { id: 'both', label: 'Both' },
                { id: 'price', label: 'Price' },
                { id: 'mcap', label: 'MCap' },
              ] as const
            ).map((opt) => {
              const active = chartMetric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`chart-metric-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    playTapSound();
                    onChangeChartMetric(opt.id);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 dark:bg-slate-950 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            )}
            <span>Sound effects</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300'
                  : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              {soundEnabled ? 'On' : 'Off'}
            </button>
            {soundEnabled && (
              <button
                type="button"
                onClick={() => playClaimSound()}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Test
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 font-medium">
            {winCelebrationEnabled ? (
              <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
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
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              winCelebrationEnabled
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300'
                : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            {winCelebrationEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onShowOnboarding();
            }}
            className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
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
            className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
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
            className="w-full min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400 dark:text-slate-950" />
            <span>Open Admin Overview</span>
          </button>
        )}
      </div>

      {/* Beta & Market Info (kept here instead of cluttering the Play screen) */}
      <div className="rounded-2xl bg-white dark:bg-[#111822] p-4 flex flex-col gap-2">
        <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Beta &amp; Market Info
        </h2>
        <ul className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5 leading-relaxed">
          <li>· Network: Base mainnet using real USDC (beta stakes are capped).</li>
          <li>
            · Markets:{' '}
            {assets.length > 0
              ? assets.map((a) => `${a.ticker} (${a.name})`).join(', ')
              : 'Configured via VITE_ASSETS'}
            , 60s rounds.
          </li>
          <li>· Chart vs Settlement: The chart shows pool price for display only; round settlement uses the signed worker TWAP from each market pool on Base.</li>
          <li>· Stakes &amp; Payouts: Stakes are capped by the contract, one side per round. 3% fee on total pool; ties or one-sided rounds refund in full.</li>
        </ul>

        <div className="flex items-center gap-3 pt-1 text-xs">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenLegal('terms');
            }}
            className="font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline cursor-pointer"
          >
            Terms
          </button>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenLegal('risk');
            }}
            className="font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline cursor-pointer"
          >
            Risk
          </button>
        </div>
      </div>
    </main>
  );
}
