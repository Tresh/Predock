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
        <h1 className="text-lg font-semibold text-slate-900">Rounds</h1>
        <p className="text-xs text-slate-600">Paginated contract round history with open/close prices, outcomes, and fees.</p>
      </div>

      <div className="border border-slate-200 bg-white rounded p-3 flex flex-wrap gap-3 items-end text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">Asset</span>
          <select
            value={assetId}
            onChange={(e) => {
              setAssetId(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1.5 bg-white"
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
          <span className="text-slate-600 font-medium">Duration</span>
          <select
            value={duration}
            onChange={(e) => {
              setDuration(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1.5 bg-white"
          >
            <option value="">All</option>
            <option value="60">60s</option>
            <option value="30">30s</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">Status</span>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1.5 bg-white"
          >
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="locked">Locked</option>
            <option value="settling">Settling</option>
            <option value="settled">Settled</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">Date (UTC)</span>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1 bg-white"
          />
        </label>
      </div>

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data?.readError && (
        <div className="border border-amber-300 bg-amber-50 text-amber-900 rounded p-3 text-xs">
          {data.readError}
        </div>
      )}

      <div className="border border-slate-200 bg-white rounded overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-semibold">Round</th>
              <th className="px-3 py-2 font-semibold">Asset</th>
              <th className="px-3 py-2 font-semibold">Length</th>
              <th className="px-3 py-2 font-semibold">Status</th>
              <th className="px-3 py-2 font-semibold">Open Price</th>
              <th className="px-3 py-2 font-semibold">Close Price</th>
              <th className="px-3 py-2 font-semibold">Outcome</th>
              <th className="px-3 py-2 font-semibold">Pool Total</th>
              <th className="px-3 py-2 font-semibold">Fee</th>
              <th className="px-3 py-2 font-semibold">Contract</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading && !data ? (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  Loading rounds...
                </td>
              </tr>
            ) : !data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center text-slate-500">
                  No rounds match these filters.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-mono font-semibold">#{r.id}</td>
                  <td className="px-3 py-2">{tickerFor(r.assetId)}</td>
                  <td className="px-3 py-2 font-mono">{r.duration}s</td>
                  <td className="px-3 py-2">{statusText(r.status, r.phase)}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">${r.openPrice}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">${r.closePrice}</td>
                  <td className="px-3 py-2">{outcomeLabel(r.status, r.outcome)}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">${r.totalPoolUsdc}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">${r.feeUsdc}</td>
                  <td className="px-3 py-2">
                    <a
                      href={r.basescanMarketUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 underline"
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
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing page {data.page} of {totalPages} ({data.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-slate-300 bg-white rounded disabled:opacity-50 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border border-slate-300 bg-white rounded disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
