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

const STATUS_BADGE: Record<'open' | 'locked' | 'settling' | 'paused', string> = {
  open: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  locked: 'border-amber-300 bg-amber-50 text-amber-800',
  settling: 'border-sky-300 bg-sky-50 text-sky-800',
  paused: 'border-rose-300 bg-rose-50 text-rose-800',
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
      <div className="flex items-center gap-2 text-xs text-slate-600 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading overview...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Overview</h1>
          <p className="text-xs text-slate-600">Current market status, today totals, worker tick, and alerts.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data && (
        <>
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Problems</h2>
            {data.problems.length === 0 ? (
              <div className="border border-slate-200 bg-white rounded p-3 text-xs text-slate-600">
                No active problems detected.
              </div>
            ) : (
              <div className="border border-amber-300 bg-amber-50 rounded divide-y divide-amber-200">
                {data.problems.map((p, idx) => (
                  <div key={idx} className="px-3 py-2 text-xs text-amber-900 font-medium">
                    Alert: {p}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Market Status</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {data.assetStatuses.map((asset) => (
                <div key={asset.assetId} className="border border-slate-200 bg-white rounded p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{asset.ticker}</span>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-medium uppercase ${STATUS_BADGE[asset.status]}`}>
                      {asset.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Asset #{asset.assetId} | Latest round: {asset.latestRoundId ?? '--'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Today (UTC)</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-xs text-slate-500">Rounds</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  {data.today.roundsCount}
                </div>
              </div>
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-xs text-slate-500">Bets</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  {data.today.betsCount}
                </div>
              </div>
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-xs text-slate-500">USDC staked</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  ${Number(data.today.usdcStaked).toFixed(2)}
                </div>
              </div>
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-xs text-slate-500">Fees accrued</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-1">
                  ${Number(data.today.feesAccruedUsdc).toFixed(2)}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Worker & Keeper</h2>
            <div className="border border-slate-200 bg-white rounded p-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Worker last tick</div>
                <div className="font-mono text-slate-900 mt-1">
                  {data.worker.lastTickAt ? new Date(data.worker.lastTickAt).toLocaleString() : 'Not reported'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Keeper address</div>
                <div className="font-mono text-slate-900 mt-1 break-all">
                  {data.keeperAddress ?? data.worker.keeperAddress ?? 'Not configured'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Keeper ETH balance</div>
                <div className="font-mono text-slate-900 mt-1">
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
