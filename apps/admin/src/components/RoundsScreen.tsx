import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';

interface RoundRow {
  id: number;
  assetId: number;
  duration: number;
  lockTime: number;
  endTime: number;
  feeBps: number;
  status: number;
  outcome: number;
  phase: number;
  upPoolUsdc: string;
  downPoolUsdc: string;
  totalPoolUsdc: string;
  feeUsdc: string;
  openPrice: string;
  closePrice: string;
  basescanMarketUrl: string;
}

interface RoundsResponse {
  rows: RoundRow[];
  total: number;
  page: number;
  pageSize: number;
  assets: Array<{ id: number; ticker: string }>;
  readError: string | null;
}

function outcomeLabel(status: number, outcome: number): string {
  if (status !== 2) return 'Pending';
  if (outcome === 1) return 'UP won';
  if (outcome === 2) return 'DOWN won';
  if (outcome === 3) return 'Refund';
  return 'Unknown';
}

function statusText(status: number, phase: number): string {
  if (status === 2) return 'Settled';
  if (phase === 0) return 'Open';
  if (phase === 1) return 'Locked';
  if (phase === 2) return 'Settling';
  return 'Open';
}

export function RoundsScreen() {
  const [data, setData] = useState<RoundsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const [assetId, setAssetId] = useState('');
  const [duration, setDuration] = useState('');
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('pageSize', '20');
      if (assetId) qs.set('assetId', assetId);
      if (duration) qs.set('duration', duration);
      if (status) qs.set('status', status);
      if (date) qs.set('date', date);
      const res = await apiRequest<RoundsResponse>(`/api/rounds?${qs.toString()}`);
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: 'Unable to load rounds', requestId: 'unknown' });
      }
    } finally {
      setLoading(false);
    }
  }, [page, assetId, duration, status, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const tickerFor = (id: number) =>
    data?.assets.find((a) => a.id === id)?.ticker ?? `#${id}`;

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Rounds
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          Paginated contract round history with open/close prices, outcomes, and protocol fees.
        </p>
      </div>

      <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-3.5 flex flex-wrap gap-3 items-end text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Asset</span>
          <select
            value={assetId}
            onChange={(e) => {
              setAssetId(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
          >
            <option value="">All assets</option>
            {(data?.assets ?? []).map((a) => (
              <option key={a.id} value={String(a.id)}>
                {a.ticker} (#{a.id})
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Duration</span>
          <select
            value={duration}
            onChange={(e) => {
              setDuration(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
          >
            <option value="">All</option>
            <option value="60">60s</option>
            <option value="30">30s</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Status</span>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
          >
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="locked">Locked</option>
            <option value="settling">Settling</option>
            <option value="settled">Settled</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Date (UTC)</span>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
          />
        </label>
      </div>

      {error && (
        <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data?.readError && (
        <div className="border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-950 dark:text-amber-200 rounded-xl p-3 text-xs">
          {data.readError}
        </div>
      )}

      <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-3.5 py-2.5 font-semibold">Round</th>
              <th className="px-3.5 py-2.5 font-semibold">Asset</th>
              <th className="px-3.5 py-2.5 font-semibold">Length</th>
              <th className="px-3.5 py-2.5 font-semibold">Status</th>
              <th className="px-3.5 py-2.5 font-semibold text-right">Open Price</th>
              <th className="px-3.5 py-2.5 font-semibold text-right">Close Price</th>
              <th className="px-3.5 py-2.5 font-semibold">Outcome</th>
              <th className="px-3.5 py-2.5 font-semibold text-right">Pool Total</th>
              <th className="px-3.5 py-2.5 font-semibold text-right">Fee</th>
              <th className="px-3.5 py-2.5 font-semibold">Contract</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {loading && !data ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  Loading rounds...
                </td>
              </tr>
            ) : !data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                  No rounds match these filters.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className="px-3.5 py-2.5 font-mono font-semibold tabular-nums">#{r.id}</td>
                  <td className="px-3.5 py-2.5 font-medium">{tickerFor(r.assetId)}</td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums">{r.duration}s</td>
                  <td className="px-3.5 py-2.5">{statusText(r.status, r.phase)}</td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">
                    {r.openPrice === '--' ? '--' : `$${r.openPrice}`}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">
                    {r.closePrice === '--' ? '--' : `$${r.closePrice}`}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={
                        r.outcome === 1
                          ? 'text-[#16A34A] dark:text-[#22C55E] font-medium'
                          : r.outcome === 2
                            ? 'text-[#DC2626] dark:text-[#EF4444] font-medium'
                            : 'text-slate-600 dark:text-slate-400'
                      }
                    >
                      {outcomeLabel(r.status, r.outcome)}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">
                    ${r.totalPoolUsdc}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">
                    ${r.feeUsdc}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <a
                      href={r.basescanMarketUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 underline"
                    >
                      <span>Basescan</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span className="tabular-nums">
            Showing page {data.page} of {totalPages} ({data.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
