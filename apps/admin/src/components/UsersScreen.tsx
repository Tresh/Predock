import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';
import type { ActivitySummaryRow, UserBlock, UserFlag, UserNote } from '../server/types';

interface UsersListResponse {
  rows: ActivitySummaryRow[];
  total: number;
  page: number;
  pageSize: number;
}

interface UserDetailResponse {
  wallet: string;
  summary: ActivitySummaryRow | null;
  notes: UserNote[];
  flags: UserFlag[];
  block: UserBlock | null;
}

export function UsersScreen({ canWrite }: { canWrite: boolean }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [listData, setListData] = useState<UsersListResponse | null>(null);
  const [selectedWallet, setSelectedWallet] = useState('');
  const [detail, setDetail] = useState<UserDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const [noteInput, setNoteInput] = useState('');
  const [flagInput, setFlagInput] = useState('');
  const [blockReason, setBlockReason] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ q: query.trim(), page: String(page), pageSize: '20' });
      const res = await apiRequest<UsersListResponse>(`/api/users?${qs.toString()}`);
      setListData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    } finally {
      setLoading(false);
    }
  }, [query, page]);

  const loadDetail = useCallback(async (wallet: string) => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) return;
    try {
      const res = await apiRequest<UserDetailResponse>(`/api/users/${wallet}`);
      setDetail(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedWallet) void loadDetail(selectedWallet);
  }, [selectedWallet, loadDetail]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    if (/^0x[a-fA-F0-9]{40}$/.test(query.trim())) {
      setSelectedWallet(query.trim().toLowerCase());
    }
    void loadList();
  };

  const handleAddNote = async () => {
    if (!detail || !noteInput.trim() || !canWrite) return;
    try {
      await apiRequest(`/api/users/${detail.wallet}/notes`, {
        method: 'POST',
        body: { note: noteInput.trim() },
      });
      setNoteInput('');
      await loadDetail(detail.wallet);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    }
  };

  const handleAddFlag = async () => {
    if (!detail || !flagInput.trim() || !canWrite) return;
    try {
      await apiRequest(`/api/users/${detail.wallet}/flags`, {
        method: 'POST',
        body: { flag: flagInput.trim() },
      });
      setFlagInput('');
      await loadDetail(detail.wallet);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    }
  };

  const handleToggleBlock = async (blocked: boolean) => {
    if (!detail || !canWrite) return;
    const reason = blockReason.trim() || (blocked ? 'Manual operations block' : 'Unblocked');
    try {
      await apiRequest(`/api/users/${detail.wallet}/block`, {
        method: 'POST',
        body: { blocked, reason },
      });
      setBlockReason('');
      await loadDetail(detail.wallet);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Users</h1>
        <p className="text-xs text-slate-600">
          Search by wallet address. Flags and blocks are database-only operations and never touch user funds.
        </p>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex gap-2 text-xs">
        <input
          type="text"
          placeholder="Search wallet address (0x...)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 max-w-md border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono"
        />
        <button
          type="submit"
          className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 cursor-pointer"
        >
          Search
        </button>
      </form>

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-slate-200 bg-white rounded overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-3 py-2 font-semibold">Wallet</th>
                <th className="px-3 py-2 font-semibold">Bets</th>
                <th className="px-3 py-2 font-semibold">Total Staked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading && !listData ? (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading wallets...
                  </td>
                </tr>
              ) : !listData || listData.rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center text-slate-500">
                    No matching wallet activity found. Enter full 0x address to inspect notes/flags.
                  </td>
                </tr>
              ) : (
                listData.rows.map((r) => (
                  <tr
                    key={r.wallet}
                    onClick={() => setSelectedWallet(r.wallet)}
                    className={`cursor-pointer hover:bg-slate-50 ${
                      selectedWallet === r.wallet ? 'bg-slate-100' : ''
                    }`}
                  >
                    <td className="px-3 py-2 font-mono text-[11px]">{r.wallet}</td>
                    <td className="px-3 py-2 tabular-nums">{r.betCount}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">${Number(r.totalStakedUsdc).toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border border-slate-200 bg-white rounded p-4 text-xs space-y-4">
          {!detail ? (
            <div className="text-slate-500 py-8 text-center">
              Select a wallet row or paste a full 0x wallet address to inspect notes, flags, and block status.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200 pb-2">
                <div>
                  <div className="font-mono font-semibold text-slate-900 break-all">{detail.wallet}</div>
                  <div className="text-slate-600 mt-0.5">
                    Bets: {detail.summary?.betCount ?? 0} | Total staked: $
                    {Number(detail.summary?.totalStakedUsdc ?? 0).toFixed(2)}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded border font-medium uppercase ${
                    detail.block?.blocked
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {detail.block?.blocked ? 'Blocked (DB)' : 'Active'}
                </span>
              </div>

              {canWrite && (
                <div className="space-y-3 border-b border-slate-200 pb-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add internal note..."
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      className="flex-1 border border-slate-300 rounded px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddNote()}
                      className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 rounded cursor-pointer"
                    >
                      Add note
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Flag label (e.g. review, multi-acct)"
                      value={flagInput}
                      onChange={(e) => setFlagInput(e.target.value)}
                      className="flex-1 border border-slate-300 rounded px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddFlag()}
                      className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 rounded cursor-pointer"
                    >
                      Add flag
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Reason to block/unblock..."
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      className="flex-1 border border-slate-300 rounded px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleToggleBlock(!(detail.block?.blocked ?? false))}
                      className="px-2.5 py-1 bg-slate-900 text-white rounded cursor-pointer"
                    >
                      {detail.block?.blocked ? 'Unblock wallet' : 'Block wallet'}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="font-semibold text-slate-800">Flags ({detail.flags.length})</div>
                {detail.flags.length === 0 ? (
                  <div className="text-slate-500">No flags.</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {detail.flags.map((f) => (
                      <span key={f.id} className="px-2 py-0.5 border border-amber-300 bg-amber-50 text-amber-900 rounded">
                        {f.flag} ({f.author.slice(0, 6)})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-800">Notes ({detail.notes.length})</div>
                {detail.notes.length === 0 ? (
                  <div className="text-slate-500">No notes.</div>
                ) : (
                  detail.notes.map((n) => (
                    <div key={n.id} className="border border-slate-100 bg-slate-50 rounded p-2">
                      <div>{n.note}</div>
                      <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                        {n.author} | {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
