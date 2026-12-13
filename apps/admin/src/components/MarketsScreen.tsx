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
      <div className="flex items-center gap-2 text-xs text-slate-600 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading markets...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Markets</h1>
          <p className="text-xs text-slate-600">
            Contract-read asset limits. On-chain edits execute on the Safe multisig; copy calldata below.
          </p>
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
          {data.readError && (
            <div className="border border-amber-300 bg-amber-50 text-amber-900 rounded p-3 text-xs">
              {data.readError}
            </div>
          )}

          <div className="border border-slate-200 bg-white rounded overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Ticker</th>
                  <th className="px-3 py-2 font-semibold">Asset ID</th>
                  <th className="px-3 py-2 font-semibold">Pool Address</th>
                  <th className="px-3 py-2 font-semibold">Enabled</th>
                  <th className="px-3 py-2 font-semibold">Min Stake</th>
                  <th className="px-3 py-2 font-semibold">Max Stake</th>
                  <th className="px-3 py-2 font-semibold">Round Cap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.assets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                      No assets configured.
                    </td>
                  </tr>
                ) : (
                  data.assets.map((asset) => (
                    <tr key={asset.id}>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{asset.ticker}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-700">{asset.id}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 break-all">
                        {asset.pool || '--'}
                      </td>
                      <td className="px-3 py-2.5">
                        {asset.enabled === null ? (
                          <span className="text-slate-500">Unknown</span>
                        ) : asset.enabled ? (
                          <span className="px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800">
                            Enabled
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded border border-rose-300 bg-rose-50 text-rose-800">
                            Disabled
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {asset.minStakeUsdc ? `$${asset.minStakeUsdc}` : '--'}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {asset.maxStakeUsdc ? `$${asset.maxStakeUsdc}` : '--'}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {asset.roundCapUsdc ? `$${asset.roundCapUsdc}` : '--'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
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
