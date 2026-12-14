import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';

interface OverviewResponse {
  assetStatuses: Array<{
    assetId: number;
    ticker: string;
    status: 'open' | 'locked' | 'settling' | 'paused';
    latestRoundId: number | null;
  }>;
  today: {
    roundsCount: number;
    betsCount: number;
    usdcStaked: string;
    feesAccruedUsdc: string;
  };
  worker: {
    lastTickAt: string | null;
    keeperAddress: string | null;
    keeperBalanceWei: string | null;
    notes: string | null;
  };
  keeperEthBalance: string | null;
  keeperAddress: string | null;
  problems: string[];
}

const STATUS_META: Record<
  'open' | 'locked' | 'settling' | 'paused',
  { label: string; textClass: string; dotClass: string }
> = {
  open: {
    label: 'Open',
    textClass: 'text-[#16A34A] dark:text-[#22C55E]',
    dotClass: 'bg-[#22C55E]',
  },
  locked: {
    label: 'Locked',
    textClass: 'text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-500',
  },
  settling: {
    label: 'Settling',
    textClass: 'text-sky-600 dark:text-sky-400',
    dotClass: 'bg-sky-500',
  },
  paused: {
    label: 'Paused',
    textClass: 'text-[#DC2626] dark:text-[#EF4444]',
    dotClass: 'bg-[#EF4444]',
  },
};

export function OverviewScreen() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<OverviewResponse>('/api/overview');
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: 'Unable to load overview', requestId: 'unknown' });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading overview...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Overview
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Live market status, UTC daily totals, worker heartbeat, and operational alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[34px] px-3 py-1.5 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] hover:bg-slate-50 dark:hover:bg-white/[0.05] rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data && (
        <>
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Problems & Alerts
            </h2>
            {data.problems.length === 0 ? (
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                Nominal · No active problems detected.
              </div>
            ) : (
              <div className="border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 rounded-xl divide-y divide-amber-200 dark:divide-amber-500/20">
                {data.problems.map((p, idx) => (
                  <div
                    key={idx}
                    className="px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200 font-medium"
                  >
                    Alert: {p}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Market Status
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {data.assetStatuses.map((asset) => {
                const st = STATUS_META[asset.status];
                return (
                  <div
                    key={asset.assetId}
                    className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {asset.ticker}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${st.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} aria-hidden="true" />
                        <span>{st.label}</span>
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Asset #{asset.assetId} · Round {asset.latestRoundId ?? '--'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Today (UTC)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Rounds</div>
                <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.today.roundsCount}
                </div>
              </div>
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Bets</div>
                <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.today.betsCount}
                </div>
              </div>
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">USDC staked</div>
                <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  ${Number(data.today.usdcStaked).toFixed(2)}
                </div>
              </div>
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Fees accrued</div>
                <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  ${Number(data.today.feesAccruedUsdc).toFixed(2)}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Worker & Keeper
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Worker last tick</div>
                <div className="font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {data.worker.lastTickAt ? new Date(data.worker.lastTickAt).toLocaleString() : 'Not reported'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Keeper address</div>
                <div className="font-mono text-slate-900 dark:text-slate-100 mt-1 break-all">
                  {data.keeperAddress ?? data.worker.keeperAddress ?? 'Not configured'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Keeper ETH balance</div>
                <div className="font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {data.keeperEthBalance !== null ? `${data.keeperEthBalance} ETH` : '--'}
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
