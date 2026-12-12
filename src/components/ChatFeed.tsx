import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  Loader2,
  Users,
} from 'lucide-react';
import {
  BASESCAN_TX_BASE_URL,
  Side,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  buildLiveFeedAccordionSummary,
  getCurrentSessionActivityRows,
} from '../lib/liveFeedSummary';
import type { ChartEntryMarker } from '../lib/poolChart';
import {
  computePoolSplit,
  formatRelativeShortTime,
  formatUsdc,
  shortenAddress,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';

interface ChatFeedProps {
  assetTicker?: string;
  rows: ActivityRow[];
  activeRound: RoundData | null;
  activePosition: PositionData | undefined;
  entryMarker: ChartEntryMarker | null;
  userAddress?: string;
  loading: boolean;
  error: string | null;
  mode?: 'auto' | 'inline' | 'sidebar';
  showMobileAccordion?: boolean;
}

export function ChatFeed({
  assetTicker,
  rows,
  activeRound,
  activePosition,
  entryMarker,
  userAddress,
  loading,
  error,
  mode = 'auto',
  showMobileAccordion = true,
}: ChatFeedProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [inlineExpanded, setInlineExpanded] = useState(true);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const sessionRows = useMemo(
    () => getCurrentSessionActivityRows(rows, activeRound),
    [rows, activeRound],
  );

  const summary = useMemo(
    () =>
      buildLiveFeedAccordionSummary({
        rows,
        activeRound,
        activePosition,
        entryMarker,
      }),
    [rows, activeRound, activePosition, entryMarker],
  );

  // Merge the current user's local/on-chain pick for this round only if not already in sessionRows
  const displayRows = useMemo(() => {
    if (!activeRound) return [];
    const normalizedUser = userAddress?.toLowerCase();
    const userAlreadyListed = Boolean(
      normalizedUser &&
        sessionRows.some((r) => r.wallet.toLowerCase() === normalizedUser),
    );

    if (userAlreadyListed) return sessionRows;

    const localSide = entryMarker
      ? entryMarker.side
      : activePosition && activePosition.amount > 0n
        ? activePosition.side
        : Side.None;
    const localAmount = entryMarker
      ? entryMarker.stakeUsdc
      : activePosition && activePosition.amount > 0n
        ? Number(formatUsdc(activePosition.amount))
        : 0;

    if (
      (localSide === Side.Up || localSide === Side.Down) &&
      localAmount > 0
    ) {
      const syntheticRow: ActivityRow = {
        id: `local-${activeRound.id.toString()}`,
        wallet: userAddress ?? 'You',
        round_id: Number(activeRound.id),
        side: localSide === Side.Up ? 'UP' : 'DOWN',
        amount: localAmount,
        tx_hash: '',
        created_at: entryMarker
          ? new Date(entryMarker.entryTimestampSec * 1000).toISOString()
          : new Date().toISOString(),
      };
      return [syntheticRow, ...sessionRows];
    }

    return sessionRows;
  }, [activeRound, sessionRows, userAddress, entryMarker, activePosition]);

  const toggleInline = () => {
    playTapSound();
    setInlineExpanded((prev) => !prev);
  };

  const renderFeedRows = () => {
    if (loading && displayRows.length === 0) {
      return (
        <div className="py-8 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
          <span>Loading live bets...</span>
        </div>
      );
    }

    if (error && displayRows.length === 0) {
      return (
        <div className="py-6 text-center text-xs text-rose-600 dark:text-rose-400 px-4">
          {error}
        </div>
      );
    }

    if (displayRows.length > 0) {
      return displayRows.map((row) => {
        const isUp = row.side === 'UP';
        const isSyntheticMe = row.id.startsWith('local-');
        const isMe =
          isSyntheticMe ||
          Boolean(
            userAddress && row.wallet.toLowerCase() === userAddress.toLowerCase(),
          );
        const walletLabel =
          row.wallet === 'You' ? 'You' : shortenAddress(row.wallet);
        const relTime = formatRelativeShortTime(row.created_at, nowMs);

        return (
          <div
            key={row.id || row.tx_hash}
            data-testid="live-bet-row"
            className={`animate-chat-in flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
              isMe
                ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-700/70'
                : 'bg-slate-50/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              {isMe && (
                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-mono font-extrabold text-[9px] shrink-0">
                  YOU
                </span>
              )}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                {walletLabel}
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                ${row.amount}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-display font-extrabold text-[10px] tracking-wide shrink-0 ${
                  isUp
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                {isUp ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {row.side}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {relTime && (
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                  {relTime}
                </span>
              )}
              {row.tx_hash && (
                <a
                  href={`${BASESCAN_TX_BASE_URL}${row.tx_hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View transaction ${row.tx_hash.slice(0, 8)}`}
                  className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors p-0.5"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        );
      });
    }

    if (activeRound && (activeRound.upPool > 0n || activeRound.downPool > 0n)) {
      const split = computePoolSplit(activeRound.upPool, activeRound.downPool);
      return (
        <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5 flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              ▲ ${formatUsdc(activeRound.upPool)} UP
            </span>
            <span className="font-mono text-[11px] font-bold text-rose-700 dark:text-rose-400 tabular-nums">
              ▼ ${formatUsdc(activeRound.downPool)} DOWN
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-rose-500/80 overflow-hidden flex">
            <div
              style={{ width: `${split.upPct}%` }}
              className="h-full bg-emerald-500"
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            On-chain pool for this round
          </p>
        </div>
      );
    }

    return (
      <div
        data-testid="live-bets-empty"
        className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2"
      >
        <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 flex items-center justify-center">
          <Users className="w-4 h-4" />
        </span>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {activeRound
            ? 'No picks in this round yet. Be the first to join!'
            : 'Waiting for the next round to start.'}
        </p>
      </div>
    );
  };

  const showSidebar = mode === 'auto' || mode === 'sidebar';
  const showInline = (mode === 'auto' || mode === 'inline') && showMobileAccordion;

  return (
    <>
      {/* Desktop / Laptop Right Column: Full-height Current Session Live Bets */}
      {showSidebar && (
        <aside
          aria-label="Live bets feed"
          data-tour="feed"
          data-testid="live-bets-feed"
          className="hidden md:flex md:flex-col h-full min-h-0 w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111822] overflow-hidden"
        >
          <div className="shrink-0 px-3 lg:px-4 py-2.5 lg:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display font-extrabold text-sm tracking-tight text-slate-900 dark:text-white leading-none">
                  Live Bets
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {displayRows.length > 0
                    ? `${displayRows.length} ${displayRows.length === 1 ? 'pick' : 'picks'} in this ${assetTicker ? `${assetTicker} ` : ''}round`
                    : activeRound
                      ? `Everyone in this ${assetTicker ? `${assetTicker} ` : ''}round`
                      : 'Waiting for next round'}
                </p>
              </div>
            </div>

            <span className="font-mono font-extrabold text-xs text-slate-900 dark:text-white tabular-nums shrink-0">
              ${summary.potFormatted} Pot
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain chat-scroll p-3 flex flex-col gap-2">
            {renderFeedRows()}
          </div>
        </aside>
      )}

      {/* Mobile / Smaller Screens: Non-fixed inline Live Bets section under the page content */}
      {showInline && (
        <section
          aria-label="Live bets feed"
          data-tour="feed"
          data-testid="live-bets-inline"
          className="md:hidden shrink-0 w-full bg-white dark:bg-[#111822] border-b border-slate-200 dark:border-slate-800"
        >
          <button
            type="button"
            data-testid="live-bets-accordion-toggle"
            aria-expanded={inlineExpanded}
            aria-controls="mobile-live-bets-list"
            onClick={toggleInline}
            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5" />
              </span>

              <div className="flex flex-col items-start min-w-0 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-extrabold text-xs tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                    Live Bets
                  </span>
                  {summary.liveCount > 0 && (
                    <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      · {summary.liveCount} live
                    </span>
                  )}
                </div>
                <span
                  data-testid="live-bets-teaser"
                  className={`font-mono text-[11px] truncate max-w-[190px] sm:max-w-[280px] ${
                    summary.latestSide === 'UP'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : summary.latestSide === 'DOWN'
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {summary.teaserText}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono font-extrabold text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                ${summary.potFormatted} Pot
              </span>

              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 flex items-center justify-center"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    inlineExpanded ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </span>
            </div>
          </button>

          {inlineExpanded && (
            <div
              id="mobile-live-bets-list"
              data-testid="chat-feed-scroll"
              className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-1.5"
            >
              {renderFeedRows()}
            </div>
          )}
        </section>
      )}
    </>
  );
}
