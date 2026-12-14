import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  Info,
  Loader2,
} from 'lucide-react';
import {
  BASESCAN_TX_BASE_URL,
  Side,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import { getCurrentSessionActivityRows } from '../lib/liveFeedSummary';
import type { ChartEntryMarker } from '../lib/poolChart';
import {
  formatDollarNumber,
  formatDollarUsdc,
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
  onOpenInfo?: () => void;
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
  onOpenInfo,
}: ChatFeedProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [inlineExpanded, setInlineExpanded] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const sessionRows = useMemo(
    () => getCurrentSessionActivityRows(rows, activeRound),
    [rows, activeRound],
  );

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

  const totalPot = activeRound ? activeRound.upPool + activeRound.downPool : 0n;
  const inRoundLabel = `${displayRows.length} in this round`;

  const toggleInline = () => {
    playTapSound();
    setInlineExpanded((prev) => !prev);
  };

  const renderFeedRows = () => {
    if (loading && displayRows.length === 0) {
      return (
        <div className="py-6 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-[#22C55E]" />
          <span>Loading live bets...</span>
        </div>
      );
    }

    if (error && displayRows.length === 0) {
      return (
        <div className="py-4 text-center text-xs text-red-500 dark:text-red-400 px-3">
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
            className={`animate-chat-in flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs ${
              isMe
                ? 'bg-green-500/10'
                : 'bg-slate-100/70 dark:bg-[#0D0E10]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-slate-700 dark:text-slate-200 shrink-0">
                {isMe ? 'You' : walletLabel}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-display font-bold text-[11px] shrink-0 ${
                  isUp
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-red-600 dark:text-red-400'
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

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right">
                {formatDollarNumber(Number(row.amount))}
              </span>
              {relTime && (
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums text-right">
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

    if (activeRound && totalPot > 0n) {
      return (
        <div
          data-testid="live-bets-pool-summary"
          className="py-4 px-3 flex flex-col items-center gap-1 text-center"
        >
          <p className="font-mono font-semibold text-xs text-slate-800 dark:text-slate-200 tabular-nums">
            <span className="text-green-600 dark:text-green-400">
              UP {formatDollarUsdc(activeRound.upPool)}
            </span>
            <span className="text-slate-400 dark:text-slate-600 mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="text-red-600 dark:text-red-400">
              DOWN {formatDollarUsdc(activeRound.downPool)}
            </span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Total pot {formatDollarUsdc(totalPot)} in this round
          </p>
        </div>
      );
    }

    return (
      <p
        data-testid="live-bets-empty"
        className="py-5 px-3 text-center text-xs text-slate-500 dark:text-slate-400"
      >
        {activeRound
          ? 'No picks in this round yet.'
          : 'Waiting for the next round to start.'}
      </p>
    );
  };

  const showSidebar = mode === 'auto' || mode === 'sidebar';
  const showInline = (mode === 'auto' || mode === 'inline') && showMobileAccordion;

  return (
    <>
      {/* Desktop / Laptop Right Column: Live Bets */}
      {showSidebar && (
        <aside
          aria-label="Live bets feed"
          data-tour="feed"
          data-testid="live-bets-feed"
          className="hidden md:flex md:flex-col h-full min-h-0 w-full rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] overflow-hidden"
        >
          <div className="shrink-0 px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white leading-none">
                Live Bets
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {inRoundLabel}
                {assetTicker ? ` · ${assetTicker}` : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono font-semibold text-xs text-slate-900 dark:text-white tabular-nums text-right">
                {formatDollarUsdc(totalPot)}
              </span>
              {onOpenInfo && (
                <button
                  type="button"
                  data-testid="round-info-button-desktop"
                  onClick={() => {
                    playTapSound();
                    onOpenInfo();
                  }}
                  aria-label="Round details and rules"
                  className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-500 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain chat-scroll px-3 pb-3 flex flex-col gap-1.5">
            {renderFeedRows()}
          </div>
        </aside>
      )}

      {/* Mobile: Single-line trigger ("N in this round") + subtle info icon, scrollable list only when expanded */}
      {showInline && (
        <section
          aria-label="Live bets feed"
          data-tour="feed"
          data-testid="live-bets-inline"
          className="md:hidden shrink-0 w-full rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-3 py-1.5">
            <button
              type="button"
              data-testid="live-bets-accordion-toggle"
              aria-expanded={inlineExpanded}
              aria-controls="mobile-live-bets-list"
              onClick={toggleInline}
              className="flex-1 min-w-0 min-h-[36px] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span
                data-testid="live-bets-count-line"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums"
              >
                {inRoundLabel}
              </span>

              <ChevronDown
                className={`w-4 h-4 text-slate-400 dark:text-slate-500 transition-transform duration-150 shrink-0 ${
                  inlineExpanded ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>

            {onOpenInfo && (
              <button
                type="button"
                data-testid="round-info-button"
                onClick={() => {
                  playTapSound();
                  onOpenInfo();
                }}
                aria-label="Round details and rules"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.09] text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {inlineExpanded && (
            <div
              id="mobile-live-bets-list"
              data-testid="chat-feed-scroll"
              className="max-h-[21dvh] overflow-y-auto overscroll-contain chat-scroll px-3 pb-3 pt-1 flex flex-col gap-1.5"
            >
              {renderFeedRows()}
            </div>
          )}
        </section>
      )}
    </>
  );
}
