import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { apiRequest, formatUiError, getAuthToken, type UiError } from '../lib/api';
import type { AuditEntry } from '../server/types';
import { ErrorNotice } from './ErrorNotice';

interface AuditListResponse {
  rows: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
}

interface AuditVerifyResponse {
  status?: 'intact' | number;
  intact: boolean;
  checkedCount: number;
  mismatchId: number | null;
  reason: string | null;
}

export function AuditScreen() {
  const [data, setData] = useState<AuditListResponse | null>(null);
  const [chain, setChain] = useState<AuditVerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<UiError | null>(null);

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
      setError(formatUiError(err, 'Unable to load audit log'));
    } finally {
      setLoading(false);
    }
  }, [page, who, action, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams();
      if (who.trim()) qs.set('who', who.trim());
      if (action.trim()) qs.set('action', action.trim());
      if (fromDate) qs.set('fromDate', `${fromDate}T00:00:00.000Z`);
      if (toDate) qs.set('toDate', `${toDate}T23:59:59.999Z`);
      const token = getAuthToken();
      const res = await fetch(`/api/audit/export.csv?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const reqId = res.headers.get('X-Request-Id')?.trim();
        setError({
          message: `CSV export failed (${res.status}).`,
          requestId: reqId && reqId.toLowerCase() !== 'unknown' ? reqId : undefined,
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'predock-audit-log.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(formatUiError(err, 'Unable to export audit CSV'));
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Audit Log
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Append-only hash-chained log of every admin and authentication event.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="min-h-[34px] px-3 py-1.5 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] hover:bg-slate-50 dark:hover:bg-white/[0.05] rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {chain && (
        <div
          className={`border rounded-xl p-3 text-xs font-medium ${
            chain.intact
              ? 'border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-950 dark:text-emerald-200'
              : 'border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200'
          }`}
        >
          {chain.intact
            ? `Hash chain intact (${chain.checkedCount} entries verified)`
            : `Hash chain verification failed: ${chain.reason}`}
        </div>
      )}

      <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-3.5 flex flex-wrap gap-3 items-end text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Admin address</span>
          <input
            type="text"
            placeholder="0x..."
            value={who}
            onChange={(e) => {
              setWho(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 font-mono"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Action</span>
          <input
            type="text"
            placeholder="e.g. risk_setting.confirm"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 font-mono"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">From</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-600 dark:text-slate-400 font-medium">To</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1"
          />
        </label>
      </div>

      <ErrorNotice error={error} />

      <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-3.5 py-2.5 font-semibold">ID</th>
              <th className="px-3.5 py-2.5 font-semibold">Time</th>
              <th className="px-3.5 py-2.5 font-semibold">Who (Role)</th>
              <th className="px-3.5 py-2.5 font-semibold">Action</th>
              <th className="px-3.5 py-2.5 font-semibold">Target</th>
              <th className="px-3.5 py-2.5 font-semibold">Old -&gt; New</th>
              <th className="px-3.5 py-2.5 font-semibold">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {loading && !data ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  Loading audit log...
                </td>
              </tr>
            ) : !data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                  No audit entries match these filters.
                </td>
              </tr>
            ) : (
              data.rows.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className="px-3.5 py-2.5 font-mono tabular-nums">#{e.id}</td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums">
                    {new Date(e.createdAt).toLocaleString()}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px]">
                    {e.who} ({e.role})
                  </td>
                  <td className="px-3.5 py-2.5 font-mono">{e.action}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px]">{e.target}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] max-w-xs truncate">
                    {e.oldValue !== null ? JSON.stringify(e.oldValue) : '--'} -&gt;{' '}
                    {e.newValue !== null ? JSON.stringify(e.newValue) : '--'}
                  </td>
                  <td className="px-3.5 py-2.5">{e.result}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span className="tabular-nums">
            Page {data.page} of {totalPages} ({data.total} entries)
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
