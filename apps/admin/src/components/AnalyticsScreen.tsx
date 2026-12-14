import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';

interface AnalyticsResponse {
  days: number;
  dailyVolume: Array<{
    day: string;
    volumeUsdc: string;
    bets: number;
    uniqueWallets: number;
  }>;
  roundOutcomes: {
    upWon: number;
    downWon: number;
    refunded: number;
    pending: number;
  };
  priceRejectionsByReason: Array<{
    reason: string;
    total: number;
  }>;
}

export function AnalyticsScreen() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AnalyticsResponse>(`/api/analytics?days=${days}`);
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading analytics...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Analytics
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Daily volume, unique wallets, round outcomes, and price-check rejections. Totals only (no individual wallet data).
          </p>
        </div>

        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#141517] text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs"
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
        </select>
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
              Round Outcomes (Recent 150 Rounds)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-slate-500 dark:text-slate-400">UP won</div>
                <div className="font-mono text-xl font-bold text-[#16A34A] dark:text-[#22C55E] tabular-nums mt-1">
                  {data.roundOutcomes.upWon}
                </div>
              </div>
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-slate-500 dark:text-slate-400">DOWN won</div>
                <div className="font-mono text-xl font-bold text-[#DC2626] dark:text-[#EF4444] tabular-nums mt-1">
                  {data.roundOutcomes.downWon}
                </div>
              </div>
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-slate-500 dark:text-slate-400">Refunded</div>
                <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.roundOutcomes.refunded}
                </div>
              </div>
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4">
                <div className="text-slate-500 dark:text-slate-400">Pending / Open</div>
                <div className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  {data.roundOutcomes.pending}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Daily Volume & Unique Wallets
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Date (UTC)</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Bets</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Unique Wallets</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Volume (USDC)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {data.dailyVolume.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                        No activity recorded in this window.
                      </td>
                    </tr>
                  ) : (
                    data.dailyVolume.map((row) => (
                      <tr key={row.day} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 font-mono">{row.day}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">{row.bets}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">{row.uniqueWallets}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                          ${Number(row.volumeUsdc).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Price-Check Rejections by Reason
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Reason</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {data.priceRejectionsByReason.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                        No price-check rejections recorded in this window.
                      </td>
                    </tr>
                  ) : (
                    data.priceRejectionsByReason.map((row) => (
                      <tr key={row.reason} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 font-mono">{row.reason}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-right">{row.total}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
