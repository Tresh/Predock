import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, RefreshCw } from 'lucide-react';
import { findAssetById, type MarketAsset } from '../lib/assets';
import {
  RoundOutcome,
  RoundStatus,
  Side,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  calculateHistorySummary,
  filterMyBetRounds,
  formatDollarUsdc,
  formatRoundPriceCell,
  formatUsdcFixed,
  getUserRoundResultLabel,
  isPositionClaimable,
  sideLabel,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';
import { buildBasescanTxUrl, computePositionPayoutUsdc } from '../lib/walletHistory';

const HISTORY_PAGE_SIZE = 20;

interface HistoryPageProps {
  assets: ReadonlyArray<MarketAsset>;
  address?: `0x${string}`;
  rounds: RoundData[];
  positions: Record<string, PositionData>;
  activityRows: ActivityRow[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

function formatNetDollar(amount: bigint): string {
  const abs = amount < 0n ? -amount : amount;
  const prefix = amount > 0n ? '+' : amount < 0n ? '-' : '';
  return `${prefix}$${formatUsdcFixed(abs, 2)}`;
}

export function HistoryPage({
  assets,
  address,
  rounds,
  positions,
  activityRows,
  loading,
  onRefresh,
  onClaim,
}: HistoryPageProps) {
  const [filter, setFilter] = useState<'all' | 30 | 60>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE);
  const [expandedRoundId, setExpandedRoundId] = useState<string | null>(null);

  const myBetRounds = filterMyBetRounds(rounds, positions);
  const filteredRounds = myBetRounds.filter((r) => {
    if (filter !== 'all' && r.duration !== filter) return false;
    return true;
  });
  const summary = calculateHistorySummary(filteredRounds, positions);
  const visibleRounds = filteredRounds.slice(0, visibleCount);
  const hasMore = visibleCount < filteredRounds.length;

  const findTxUrlForRound = (roundId: bigint): string | null => {
    if (!address) return null;
    const normalizedWallet = address.toLowerCase();
    const roundIdNum = Number(roundId);
    for (let i = activityRows.length - 1; i >= 0; i -= 1) {
      const row = activityRows[i];
      if (row.wallet.toLowerCase() === normalizedWallet && Number(row.round_id) === roundIdNum) {
        const url = buildBasescanTxUrl(row.tx_hash);
        if (url) return url;
      }
    }
    return null;
  };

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
    <main className="flex-1 min-h-0 h-full w-full overflow-y-auto overflow-x-hidden overscroll-contain chat-scroll md:rounded-2xl bg-[#F4F6F8] dark:bg-[#08090A] px-3 sm:px-4 py-4 md:p-6 flex flex-col gap-5">
      <div className="w-full max-w-3xl mx-auto flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl tracking-tight text-slate-900 dark:text-white">
            History
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Your bets
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          aria-label="Refresh bet history"
          className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/75 dark:border-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Three Summary Numbers: Bets, Wins, Net */}
      {!loading && (
        <section
          aria-label="Filtered bet summary"
          data-testid="history-summary"
          className="grid grid-cols-3 gap-2 sm:gap-2.5"
        >
          <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2.5 sm:p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Bets
            </div>
            <div
              data-testid="summary-bets"
              className="font-display font-bold text-base min-[390px]:text-lg sm:text-xl tabular-nums text-right mt-1 text-slate-900 dark:text-white whitespace-nowrap"
            >
              {filteredRounds.length}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2.5 sm:p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Wins
            </div>
            <div
              data-testid="summary-wins"
              className={`font-display font-bold text-base min-[390px]:text-lg sm:text-xl tabular-nums text-right mt-1 whitespace-nowrap ${
                summary.wins > 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {summary.wins}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-2.5 sm:p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Net
            </div>
            <div
              data-testid="summary-pnl"
              className={`font-display font-bold text-sm min-[390px]:text-base sm:text-xl tabular-nums text-right mt-1 whitespace-nowrap ${
                summary.netPnl > 0n
                  ? 'text-green-600 dark:text-green-400'
                  : summary.netPnl < 0n
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatNetDollar(summary.netPnl)}
            </div>
          </div>
        </section>
      )}

      {/* Small Segmented Filter */}
      <div className="flex items-center">
        <div
          role="group"
          aria-label="Round duration filter"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#141517] border border-slate-200/60 dark:border-white/[0.06] w-fit"
        >
          {(['all', 30, 60] as const).map((item) => {
            const active = filter === item;
            return (
              <button
                key={String(item)}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  playTapSound();
                  setFilter(item);
                  setVisibleCount(HISTORY_PAGE_SIZE);
                  setExpandedRoundId(null);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 dark:bg-white/10 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {item === 'all' ? 'All' : `${item}s`}
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div
          data-testid="history-loading"
          aria-label="Loading bet history"
          className="flex flex-col gap-2.5"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-4 flex items-center justify-between gap-3 animate-pulse"
            >
              <div className="flex items-center gap-2.5">
                <div className="h-6 w-14 rounded-md bg-slate-200 dark:bg-white/[0.06]" />
                <div className="h-4 w-12 rounded bg-slate-200 dark:bg-white/[0.06]" />
                <div className="h-3.5 w-10 rounded bg-slate-200 dark:bg-white/[0.06]" />
              </div>
              <div className="flex items-center gap-3">
                <div className="h-4 w-14 rounded bg-slate-200 dark:bg-white/[0.06]" />
                <div className="h-5 w-12 rounded bg-slate-200 dark:bg-white/[0.06]" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredRounds.length === 0 ? (
        <div
          data-testid="history-empty"
          className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-8 text-center"
        >
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {myBetRounds.length === 0
              ? 'No bets yet. Place your first bet on Play.'
              : 'No bets for this round length.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 pb-2">
          {visibleRounds.map((round) => {
            const pos = positions[round.id.toString()];
            if (!pos || pos.amount <= 0n) return null;

            const roundKey = round.id.toString();
            const isExpanded = expandedRoundId === roundKey;
            const isUp = pos.side === Side.Up;
            const resultLabel = getUserRoundResultLabel(round, pos);
            const statusLabel = resultLabel ?? 'Open';
            const claimable = isPositionClaimable(round.status, round.outcome, pos);
            const payout = computePositionPayoutUsdc(round, pos);
            const txUrl = findTxUrlForRound(round.id);

            const rowAsset = findAssetById(assets, round.assetId);
            const rowTicker = rowAsset?.ticker ?? `#${round.assetId}`;

            return (
              <div
                key={roundKey}
                data-testid="history-row"
                className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => {
                    playTapSound();
                    setExpandedRoundId((prev) => (prev === roundKey ? null : roundKey));
                  }}
                  className="w-full min-h-[56px] px-3 sm:px-3.5 py-3 flex items-center justify-between gap-1.5 sm:gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-0.5 rounded-md font-display font-bold text-[10px] sm:text-[11px] shrink-0 whitespace-nowrap ${
                        isUp
                          ? 'bg-green-500/15 text-green-700 dark:text-green-400'
                          : 'bg-red-500/15 text-red-700 dark:text-red-400'
                      }`}
                    >
                      {isUp ? (
                        <ArrowUp className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <ArrowDown className="w-3 h-3" aria-hidden="true" />
                      )}
                      {sideLabel(pos.side)}
                    </span>

                    <span
                      data-testid="history-row-ticker"
                      className="font-display font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap truncate"
                    >
                      {rowTicker}
                    </span>

                    <span className="font-mono text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      #{roundKey}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                    <span className="font-mono font-semibold text-xs text-slate-900 dark:text-white tabular-nums text-right whitespace-nowrap">
                      {formatDollarUsdc(pos.amount)}
                    </span>

                    <span
                      className={`min-w-[40px] sm:min-w-[60px] text-right text-xs font-semibold whitespace-nowrap ${
                        statusLabel === 'Won'
                          ? 'text-green-600 dark:text-green-400'
                          : statusLabel === 'Lost'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {statusLabel}
                    </span>

                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3 sm:px-3.5 pb-3.5 pt-1 flex flex-col gap-2.5 bg-slate-50/70 dark:bg-white/[0.02]">
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
                      <div className="rounded-xl bg-white dark:bg-[#0D0E10] px-2 sm:px-2.5 py-2 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Entry
                        </div>
                        <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right mt-0.5 whitespace-nowrap">
                          {formatRoundPriceCell(round.openPrice, round)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#0D0E10] px-2.5 py-2">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Settled
                        </div>
                        <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right mt-0.5 whitespace-nowrap">
                          {formatRoundPriceCell(round.closePrice, round)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#0D0E10] px-2.5 py-2">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Payout
                        </div>
                        <div
                          className={`font-mono font-semibold tabular-nums text-right mt-0.5 whitespace-nowrap ${
                            round.status === RoundStatus.Settled &&
                            round.outcome === pos.side
                              ? 'text-green-600 dark:text-green-400'
                              : round.status === RoundStatus.Settled &&
                                  round.outcome !== RoundOutcome.Refund
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {payout !== null ? formatDollarUsdc(payout) : 'Pending'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      {txUrl ? (
                        <a
                          href={txUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white underline whitespace-nowrap"
                        >
                          <span>View transaction</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Round #{roundKey} · {round.duration}s
                        </span>
                      )}

                      {claimable ? (
                        <button
                          type="button"
                          onClick={() => void onClaim(round.id)}
                          className="min-h-[44px] px-4 rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-xs whitespace-nowrap cursor-pointer shrink-0"
                        >
                          Claim
                        </button>
                      ) : pos.claimed ? (
                        <span className="text-xs font-semibold text-green-600 dark:text-green-400 whitespace-nowrap">
                          Claimed
                        </span>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-2 flex justify-center">
            {hasMore ? (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setVisibleCount((prev) => prev + HISTORY_PAGE_SIZE);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/75 dark:border-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                See more
              </button>
            ) : (
              <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                No more bets
              </p>
            )}
          </div>
        </div>
      )}
      </div>
    </main>
  );
}
