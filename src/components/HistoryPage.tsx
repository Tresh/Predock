import { useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, RefreshCw } from 'lucide-react';
import { findAssetById, type MarketAsset } from '../lib/assets';
import {
  RoundPhase,
  RoundStatus,
  Side,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  calculateHistorySummary,
  filterMyBetRounds,
  formatContractPrice,
  formatSignedUsdc,
  formatUsdc,
  getUserRoundResultLabel,
  isPositionClaimable,
  sideLabel,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';

interface HistoryPageProps {
  assets: ReadonlyArray<MarketAsset>;
  rounds: RoundData[];
  positions: Record<string, PositionData>;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

export function HistoryPage({
  assets,
  rounds,
  positions,
  loading,
  onRefresh,
  onClaim,
}: HistoryPageProps) {
  const [filter, setFilter] = useState<'all' | 30 | 60>('all');
  const [refreshing, setRefreshing] = useState(false);

  const myBetRounds = filterMyBetRounds(rounds, positions);
  const filteredRounds = myBetRounds.filter((r) => {
    if (filter !== 'all' && r.duration !== filter) return false;
    return true;
  });
  const summary = calculateHistorySummary(filteredRounds, positions);

  const handleRefresh = async () => {
    playTapSound();
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <main className="flex-1 min-h-0 h-full w-full overflow-y-auto overscroll-contain chat-scroll lg:rounded-2xl lg:border lg:border-slate-200 dark:lg:border-slate-800 bg-[#F4F6F8] dark:bg-[#0B1117] p-3.5 lg:p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-black text-xl tracking-tight text-slate-900 dark:text-white">
            My Bet History
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your positions across all markets in the most recent 50 rounds
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          aria-label="Refresh game history"
          className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-slate-50 dark:bg-[#111822] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary header calculated from filtered history */}
      {!loading && (
        <section
          aria-label="Filtered bet summary"
          data-testid="history-summary"
          className="grid grid-cols-3 gap-2"
        >
          <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-3 shadow-2xs">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Wins
            </div>
            <div
              data-testid="summary-wins"
              className={`font-display font-black text-xl tabular-nums mt-0.5 ${
                summary.wins > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {summary.wins}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-3 shadow-2xs">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Losses
            </div>
            <div
              data-testid="summary-losses"
              className={`font-display font-black text-xl tabular-nums mt-0.5 ${
                summary.losses > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {summary.losses}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-3 shadow-2xs">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Cumulative P&amp;L
            </div>
            <div
              data-testid="summary-pnl"
              className={`font-display font-black text-lg sm:text-xl tabular-nums mt-0.5 truncate ${
                summary.netPnl > 0n
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : summary.netPnl < 0n
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatSignedUsdc(summary.netPnl)}
            </div>
          </div>
        </section>
      )}

      {/* Filter tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          {(['all', 30, 60] as const).map((item) => {
            const active = filter === item;
            return (
              <button
                key={String(item)}
                type="button"
                onClick={() => {
                  playTapSound();
                  setFilter(item);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 dark:bg-[#111822] dark:text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {item === 'all' ? 'All rounds' : `${item}s`}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div
          data-testid="history-loading"
          className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-8 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400"
        >
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
          <span>Loading your bet positions from Base Sepolia...</span>
        </div>
      ) : filteredRounds.length === 0 ? (
        <div
          data-testid="history-empty"
          className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-8 text-center"
        >
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {myBetRounds.length === 0
              ? 'No bets yet. Place your first bet on the Markets screen.'
              : 'No bets for this round length in the last 50 rounds.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredRounds.map((round) => {
            const pos = positions[round.id.toString()];
            if (!pos || pos.amount <= 0n) return null;

            const isUp = pos.side === Side.Up;
            const isSettled = round.status === RoundStatus.Settled;
            const resultLabel = getUserRoundResultLabel(round, pos);
            const claimable = isPositionClaimable(round.status, round.outcome, pos);

            const statusLabel =
              resultLabel ??
              (round.phase === RoundPhase.Betting
                ? 'Live'
                : round.phase === RoundPhase.AwaitingSettlement
                  ? 'Settling'
                  : 'Locked');

            const rowAsset = findAssetById(assets, round.assetId);
            const rowTicker = rowAsset?.ticker ?? `#${round.assetId}`;

            return (
              <div
                key={round.id.toString()}
                data-testid="history-row"
                className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col gap-2.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs flex-wrap">
                    <span
                      data-testid="history-row-ticker"
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-display font-extrabold text-[11px] text-slate-900 dark:text-white"
                    >
                      {rowTicker}
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      Round #{round.id.toString()}
                    </span>
                    <span className="text-slate-400 dark:text-slate-600">·</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {round.duration}s
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-display font-extrabold text-[11px] ${
                        isUp
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                      }`}
                    >
                      {isUp ? (
                        <ArrowUp className="w-3 h-3" />
                      ) : (
                        <ArrowDown className="w-3 h-3" />
                      )}
                      {sideLabel(pos.side)}
                    </span>
                  </div>

                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                      resultLabel === 'Won'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : resultLabel === 'Lost'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                          : resultLabel === 'Refunded'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Amount
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                      {formatUsdc(pos.amount)} USDC
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Open price
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                      {isSettled ? formatContractPrice(round.openPrice) : 'Pending'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Close price
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                      {isSettled ? formatContractPrice(round.closePrice) : 'Pending'}
                    </div>
                  </div>
                </div>

                {(claimable || pos.claimed || !isSettled) && (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span>
                      {isSettled
                        ? 'Settled on-chain'
                        : 'Price pending until settlement'}
                    </span>

                    {claimable ? (
                      <button
                        type="button"
                        onClick={() => void onClaim(round.id)}
                        className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-[11px] cursor-pointer shrink-0"
                      >
                        Claim
                      </button>
                    ) : pos.claimed ? (
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        Claimed
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
