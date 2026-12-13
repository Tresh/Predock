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
      <div className="flex items-center gap-2 text-xs text-slate-600 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading analytics...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Analytics</h1>
          <p className="text-xs text-slate-600">
            Daily volume, unique wallets, round outcomes, and price-check rejections. Totals only (no individual wallet data).
          </p>
        </div>

        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="border border-slate-300 bg-white rounded px-2.5 py-1.5 text-xs"
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data && (
        <>
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Round Outcomes (Recent 150 Rounds)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-slate-500">UP won</div>
                <div className="text-lg font-semibold tabular-nums mt-1">{data.roundOutcomes.upWon}</div>
              </div>
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-slate-500">DOWN won</div>
                <div className="text-lg font-semibold tabular-nums mt-1">{data.roundOutcomes.downWon}</div>
              </div>
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-slate-500">Refunded</div>
                <div className="text-lg font-semibold tabular-nums mt-1">{data.roundOutcomes.refunded}</div>
              </div>
              <div className="border border-slate-200 bg-white rounded p-3">
                <div className="text-slate-500">Pending / Open</div>
                <div className="text-lg font-semibold tabular-nums mt-1">{data.roundOutcomes.pending}</div>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Daily Volume & Unique Wallets
            </h2>
            <div className="border border-slate-200 bg-white rounded overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Date (UTC)</th>
                    <th className="px-3 py-2 font-semibold">Bets</th>
                    <th className="px-3 py-2 font-semibold">Unique Wallets</th>
                    <th className="px-3 py-2 font-semibold">Volume (USDC)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.dailyVolume.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                        No activity recorded in this window.
                      </td>
                    </tr>
                  ) : (
                    data.dailyVolume.map((row) => (
                      <tr key={row.day}>
                        <td className="px-3 py-2 font-mono">{row.day}</td>
                        <td className="px-3 py-2 tabular-nums">{row.bets}</td>
                        <td className="px-3 py-2 tabular-nums">{row.uniqueWallets}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">${Number(row.volumeUsdc).toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Price-Check Rejections by Reason
            </h2>
            <div className="border border-slate-200 bg-white rounded overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Reason</th>
                    <th className="px-3 py-2 font-semibold">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.priceRejectionsByReason.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="px-3 py-4 text-center text-slate-500">
                        No price-check rejections recorded in this window.
                      </td>
                    </tr>
                  ) : (
                    data.priceRejectionsByReason.map((row) => (
                      <tr key={row.reason}>
                        <td className="px-3 py-2 font-mono">{row.reason}</td>
                        <td className="px-3 py-2 tabular-nums">{row.total}</td>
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
