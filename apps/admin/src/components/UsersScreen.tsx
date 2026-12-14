import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';
import type {
  ActivitySummaryRow,
  UserBlock,
  UserClaimsSummary,
  UserFlag,
  UserNote,
} from '../server/types';

interface UsersListResponse {
  rows: ActivitySummaryRow[];
  total: number;
  page: number;
  pageSize: number;
}

interface UserDetailResponse {
  wallet: string;
  summary: ActivitySummaryRow | null;
  claims: UserClaimsSummary | null;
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

  const totalPages = listData ? Math.max(1, Math.ceil(listData.total / (listData.pageSize || 20))) : 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Users
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          Search by wallet address to inspect bets, claims, flags, and notes. Blocking is a database flag and never touches funds.
        </p>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex gap-2 text-xs">
        <input
          type="text"
          placeholder="Search wallet address (0x...)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 max-w-md min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] rounded-xl px-3 py-1.5 bg-white dark:bg-[#141517] text-slate-900 dark:text-slate-100 font-mono"
        />
        <button
          type="submit"
          className="min-h-[36px] px-4 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-xl font-medium hover:bg-slate-800 dark:hover:bg-slate-100 whitespace-nowrap transition-colors cursor-pointer"
        >
          Search
        </button>
      </form>

      {error && (
        <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-3">
          <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Wallet</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Bets</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Total Staked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {loading && !listData ? (
                  <tr>
                    <td colSpan={3} className="px-3.5 py-6 text-center text-slate-500 dark:text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                      Loading wallets...
                    </td>
                  </tr>
                ) : !listData || listData.rows.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3.5 py-6 text-center text-slate-500 dark:text-slate-400">
                      No matching wallet activity found. Enter full 0x address to inspect notes, flags, and claims.
                    </td>
                  </tr>
                ) : (
                  listData.rows.map((r) => (
                    <tr
                      key={r.wallet}
                      onClick={() => setSelectedWallet(r.wallet)}
                      className={`cursor-pointer transition-colors ${
                        selectedWallet === r.wallet
                          ? 'bg-slate-100 dark:bg-white/[0.08]'
                          : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono text-[11px]">{r.wallet}</td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">{r.betCount}</td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">
                        ${Number(r.totalStakedUsdc).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {listData && listData.total > 0 && (
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="tabular-nums">
                Page {listData.page} of {totalPages} ({listData.total} wallets)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[32px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[32px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs space-y-4">
          {!detail ? (
            <div className="text-slate-500 dark:text-slate-400 py-8 text-center">
              Select a wallet row or paste a full 0x wallet address to inspect bets, claims, notes, flags, and block status.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 flex-wrap border-b border-slate-200/70 dark:border-white/[0.06] pb-3">
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                    {detail.wallet}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span>Bets: {detail.summary?.betCount ?? 0}</span>
                    <span aria-hidden="true">·</span>
                    <span>Total staked: ${Number(detail.summary?.totalStakedUsdc ?? 0).toFixed(2)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Claims:{' '}
                      {detail.claims?.rpcConfigured
                        ? `${detail.claims.claimedCount} claimed / ${detail.claims.claimableCount} claimable (last ${detail.claims.scannedRounds} rounds)`
                        : '--'}
                    </span>
                  </div>
                </div>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    detail.block?.blocked
                      ? 'text-[#DC2626] dark:text-[#EF4444]'
                      : 'text-[#16A34A] dark:text-[#22C55E]'
                  }`}
                >
                  {detail.block?.blocked ? 'Blocked (DB)' : 'Active'}
                </span>
              </div>

              {canWrite && (
                <div className="space-y-2.5 border-b border-slate-200/70 dark:border-white/[0.06] pb-3.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add internal note..."
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      className="flex-1 min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddNote()}
                      className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] rounded-lg font-medium whitespace-nowrap cursor-pointer"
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
                      className="flex-1 min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddFlag()}
                      className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] rounded-lg font-medium whitespace-nowrap cursor-pointer"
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
                      className="flex-1 min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleToggleBlock(!(detail.block?.blocked ?? false))}
                      className="min-h-[34px] px-3 py-1 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-lg font-medium whitespace-nowrap cursor-pointer"
                    >
                      {detail.block?.blocked ? 'Unblock wallet' : 'Block wallet'}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Flags ({detail.flags.length})
                </div>
                {detail.flags.length === 0 ? (
                  <div className="text-slate-500 dark:text-slate-400">No flags.</div>
                ) : (
                  <div className="space-y-1">
                    {detail.flags.map((f) => (
                      <div key={f.id} className="text-amber-700 dark:text-amber-300 font-mono text-[11px]">
                        {f.flag} · {f.author.slice(0, 8)} · {new Date(f.createdAt).toLocaleDateString()}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Notes ({detail.notes.length})
                </div>
                {detail.notes.length === 0 ? (
                  <div className="text-slate-500 dark:text-slate-400">No notes.</div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                    {detail.notes.map((n) => (
                      <div key={n.id} className="py-2 first:pt-0 last:pb-0">
                        <div className="text-slate-800 dark:text-slate-200">{n.note}</div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {n.author} · {new Date(n.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
