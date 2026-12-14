import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';
import type { SafeCallPayload } from '../server/types';
import { SafeCallBox } from './SafeCallBox';

interface MarketsResponse {
  rpcConfigured: boolean;
  marketAddress: string;
  paused: boolean | null;
  roundCapUsdc: string | null;
  safe: {
    configured: boolean;
    address: string | null;
    safeUrl: string | null;
    threshold: number | null;
  };
  globalCalls: {
    pauseCall: SafeCallPayload;
    unpauseCall: SafeCallPayload;
    setRoundCapCall: SafeCallPayload | null;
    setFeeBpsCall: SafeCallPayload | null;
  };
  assets: Array<{
    id: number;
    ticker: string;
    name: string;
    pool: string;
    enabled: boolean | null;
    minStakeUsdc: string | null;
    maxStakeUsdc: string | null;
    roundCapUsdc: string | null;
    safeCalls: SafeCallPayload | null;
  }>;
  readError: string | null;
}

export function MarketsScreen() {
  const [data, setData] = useState<MarketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<MarketsResponse>('/api/markets');
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: 'Unable to load markets', requestId: 'unknown' });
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
        <span>Loading markets...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Markets
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            On-chain asset limits read from Base. Contract changes execute through the Safe multisig.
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
          {data.readError && (
            <div className="border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-950 dark:text-amber-200 rounded-xl p-3 text-xs">
              {data.readError}
            </div>
          )}

          <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Ticker</th>
                  <th className="px-4 py-2.5 font-semibold">Asset ID</th>
                  <th className="px-4 py-2.5 font-semibold">Pool Address</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Min Stake</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Max Stake</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Round Cap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {data.assets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                      No assets configured.
                    </td>
                  </tr>
                ) : (
                  data.assets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                        {asset.ticker}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {asset.id}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                        {asset.pool || '--'}
                      </td>
                      <td className="px-4 py-2.5">
                        {asset.enabled === null ? (
                          <span className="text-slate-500 dark:text-slate-400">Unknown</span>
                        ) : asset.enabled ? (
                          <span className="font-medium text-[#16A34A] dark:text-[#22C55E]">
                            Enabled
                          </span>
                        ) : (
                          <span className="font-medium text-[#DC2626] dark:text-[#EF4444]">
                            Disabled
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                        {asset.minStakeUsdc ? `$${asset.minStakeUsdc}` : '--'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                        {asset.maxStakeUsdc ? `$${asset.maxStakeUsdc}` : '--'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                        {asset.roundCapUsdc ? `$${asset.roundCapUsdc}` : '--'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Safe Calldata Builders (Execute in Safe)
            </h2>
            <div className="grid grid-cols-1 gap-3">
              {data.assets.map(
                (asset) => asset.safeCalls && <SafeCallBox key={asset.id} call={asset.safeCalls} />,
              )}
              {data.globalCalls.setRoundCapCall && <SafeCallBox call={data.globalCalls.setRoundCapCall} />}
              {data.globalCalls.setFeeBpsCall && <SafeCallBox call={data.globalCalls.setFeeBpsCall} />}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
