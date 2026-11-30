import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ExternalLink, Loader2 } from 'lucide-react';
import { BASESCAN_TX_BASE_URL, type ActivityRow } from '../lib/constants';
import { formatRelativeShortTime, shortenAddress } from '../lib/predictionMath';

interface ChatFeedProps {
  rows: ActivityRow[];
  loading: boolean;
  error: string | null;
}

export function ChatFeed({ rows, loading, error }: ChatFeedProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [rows.length]);

  return (
    <section
      aria-label="Live bets feed"
      data-tour="feed"
      className="flex-1 min-h-0 w-full max-w-2xl mx-auto flex flex-col md:border-x md:border-slate-200 dark:md:border-slate-800 bg-[#F4F6F8] dark:bg-[#0B1117]"
    >
      <div
        ref={scrollRef}
        data-testid="chat-feed-scroll"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain chat-scroll px-3 py-2.5 flex flex-col gap-1.5"
      >
        {loading && rows.length === 0 ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Loading live feed...</span>
          </div>
        ) : error && rows.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-center text-xs text-rose-600 dark:text-rose-400 px-4">
            {error}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-center px-4">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              No bets in the current round yet. Be the first.
            </p>
          </div>
        ) : (
          <div className="mt-auto flex flex-col gap-1.5">
            {rows.map((row) => {
              const isUp = row.side === 'UP';
              const shortWallet = shortenAddress(row.wallet);
              const relTime = formatRelativeShortTime(row.created_at, nowMs);
              const amountText = String(row.amount);

              return (
                <div
                  key={row.id || row.tx_hash}
                  className="animate-chat-in flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111822] border border-slate-200/90 dark:border-slate-800 text-xs shadow-2xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                      {shortWallet}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">bet</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {amountText} USDC
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">on</span>
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-display font-extrabold text-[11px] tracking-wide shrink-0 ${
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
                    {Number(row.round_id) > 0 && (
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                        · #{row.round_id}
                      </span>
                    )}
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
                        aria-label={`View transaction ${row.tx_hash.slice(0, 8)} on Basescan`}
                        className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors p-0.5"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
