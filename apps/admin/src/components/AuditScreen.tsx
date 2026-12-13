import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest, getAuthToken } from '../lib/api';
import type { AuditEntry } from '../server/types';

interface AuditListResponse {
  rows: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
}

interface AuditVerifyResponse {
  intact: boolean;
  checkedCount: number;
  mismatchId: number | null;
  reason: string | null;
}

export function AuditScreen() {
  const [data, setData] = useState<AuditListResponse | null>(null);
  const [chain, setChain] = useState<AuditVerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const [who, setWho] = useState('');
  const [action, setAction] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (who.trim()) qs.set('who', who.trim());
      if (action.trim()) qs.set('action', action.trim());
      if (fromDate) qs.set('fromDate', `${fromDate}T00:00:00.000Z`);
      if (toDate) qs.set('toDate', `${toDate}T23:59:59.999Z`);

      const [listRes, verifyRes] = await Promise.all([
        apiRequest<AuditListResponse>(`/api/audit?${qs.toString()}`),
        apiRequest<AuditVerifyResponse>('/api/audit/verify'),
      ]);
      setData(listRes);
      setChain(verifyRes);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    } finally {
      setLoading(false);
    }
  }, [page, who, action, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportCsv = async () => {
    const qs = new URLSearchParams();
    if (who.trim()) qs.set('who', who.trim());
    if (action.trim()) qs.set('action', action.trim());
    const token = getAuthToken();
    const res = await fetch(`/api/audit/export.csv?${qs.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'predock-audit-log.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Audit Log</h1>
          <p className="text-xs text-slate-600">Append-only hash-chained log of every admin and auth action.</p>
        </div>
        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {chain && (
        <div
          className={`border rounded p-3 text-xs font-medium ${
            chain.intact
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          {chain.intact
            ? `Hash chain intact (${chain.checkedCount} entries verified)`
            : `Hash chain verification failed: ${chain.reason}`}
        </div>
      )}

      <div className="border border-slate-200 bg-white rounded p-3 flex flex-wrap gap-3 items-end text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">Admin address</span>
          <input
            type="text"
            placeholder="0x..."
            value={who}
            onChange={(e) => {
              setWho(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1 font-mono"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">Action</span>
          <input
            type="text"
            placeholder="e.g. risk_setting.confirm"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1 font-mono"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">From</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 font-medium">To</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="border border-slate-300 rounded px-2 py-1"
          />
        </label>
      </div>

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      <div className="border border-slate-200 bg-white rounded overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-semibold">ID</th>
              <th className="px-3 py-2 font-semibold">Time</th>
              <th className="px-3 py-2 font-semibold">Who (Role)</th>
              <th className="px-3 py-2 font-semibold">Action</th>
              <th className="px-3 py-2 font-semibold">Target</th>
              <th className="px-3 py-2 font-semibold">Old -&gt; New</th>
              <th className="px-3 py-2 font-semibold">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading && !data ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  Loading audit log...
                </td>
              </tr>
            ) : !data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  No audit entries match these filters.
                </td>
              </tr>
            ) : (
              data.rows.map((e) => (
                <tr key={e.id}>
                  <td className="px-3 py-2 font-mono">#{e.id}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{new Date(e.createdAt).toLocaleString()}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {e.who} ({e.role})
                  </td>
                  <td className="px-3 py-2 font-mono">{e.action}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{e.target}</td>
                  <td className="px-3 py-2 font-mono text-[11px] max-w-xs truncate">
                    {e.oldValue !== null ? JSON.stringify(e.oldValue) : '--'} -&gt;{' '}
                    {e.newValue !== null ? JSON.stringify(e.newValue) : '--'}
                  </td>
                  <td className="px-3 py-2">{e.result}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {data.page} of {totalPages} ({data.total} entries)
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
