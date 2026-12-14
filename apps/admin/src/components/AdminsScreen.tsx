import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';
import type { AdminAccount, AdminProposal, AdminRole } from '../server/types';

interface AdminsResponse {
  accounts: AdminAccount[];
  proposals: AdminProposal[];
  safe: {
    configured: boolean;
    address: string | null;
    safeUrl: string | null;
    owners: string[];
    threshold: number | null;
    nonce: number | null;
    warning: string | null;
    readError: string | null;
  };
}

export function AdminsScreen({
  currentAddress,
  isAdmin,
  readOnlyPhone,
}: {
  currentAddress: string;
  isAdmin: boolean;
  readOnlyPhone: boolean;
}) {
  const canManage = isAdmin && !readOnlyPhone;
  const [data, setData] = useState<AdminsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const [action, setAction] = useState<'add' | 'remove' | 'role'>('add');
  const [targetAddress, setTargetAddress] = useState('');
  const [targetRole, setTargetRole] = useState<AdminRole>('editor');
  const [targetLabel, setTargetLabel] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminsResponse>('/api/admins');
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    try {
      await apiRequest('/api/admins/proposals', {
        method: 'POST',
        body: {
          action,
          targetAddress: targetAddress.trim(),
          targetRole: action === 'remove' ? null : targetRole,
          targetLabel: targetLabel.trim(),
        },
      });
      setTargetAddress('');
      setTargetLabel('');
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    }
  };

  const handleConfirm = async (id: string) => {
    if (!canManage) return;
    try {
      await apiRequest(`/api/admins/proposals/${id}/confirm`, { method: 'POST', body: {} });
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) setError({ message: err.message, requestId: err.requestId });
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading admins & Safe status...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Admins & Safe
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          Admin changes require a second admin to confirm. Safe owners and threshold are read directly from Base.
        </p>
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
              Safe Multisig (Read from Chain)
            </h2>
            {data.safe.warning && (
              <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs font-medium">
                Warning: {data.safe.warning}
              </div>
            )}
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Safe address: </span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {data.safe.address ?? 'Not configured'}
                  </span>
                </div>
                {data.safe.safeUrl && (
                  <a
                    href={data.safe.safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 font-medium whitespace-nowrap"
                  >
                    <span>Open Safe</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <div className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                Threshold:{' '}
                {data.safe.threshold !== null
                  ? `${data.safe.threshold} of ${data.safe.owners.length}`
                  : '--'}{' '}
                · Nonce: {data.safe.nonce ?? '--'}
              </div>
              {data.safe.owners.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                  <div className="text-slate-500 dark:text-slate-400">Owners</div>
                  {data.safe.owners.map((o) => (
                    <div key={o} className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      {o}
                    </div>
                  ))}
                </div>
              )}
              {data.safe.readError && (
                <div className="text-amber-700 dark:text-amber-300">{data.safe.readError}</div>
              )}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Admin Accounts ({data.accounts.length})
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Address</th>
                    <th className="px-4 py-2.5 font-semibold">Label</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Last Sign-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {data.accounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-mono text-[11px]">{acc.address}</td>
                      <td className="px-4 py-2.5">{acc.label || '--'}</td>
                      <td className="px-4 py-2.5 font-medium capitalize">{acc.role}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400 tabular-nums">
                        {acc.lastSignInAt ? new Date(acc.lastSignInAt).toLocaleString() : 'Never'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {canManage && (
            <form
              onSubmit={(e) => void handlePropose(e)}
              className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="font-semibold text-slate-900 dark:text-white">
                Propose Admin Account Change
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value as 'add' | 'remove' | 'role')}
                  className="min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1.5 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
                >
                  <option value="add">Add admin</option>
                  <option value="role">Change role</option>
                  <option value="remove">Remove admin</option>
                </select>
                <input
                  type="text"
                  placeholder="0x address"
                  value={targetAddress}
                  onChange={(e) => setTargetAddress(e.target.value)}
                  className="min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1.5 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 font-mono sm:col-span-2"
                  required
                />
                {action !== 'remove' ? (
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value as AdminRole)}
                    className="min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1.5 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                    <option value="admin">Admin</option>
                  </select>
                ) : (
                  <div className="text-slate-500 dark:text-slate-400 self-center px-1">
                    Deactivate access
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Label (optional, e.g. Ops Lead)"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  className="flex-1 min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1.5 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-4 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-xl font-medium hover:bg-slate-800 dark:hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  Propose change
                </button>
              </div>
            </form>
          )}

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Pending & Recent Admin Proposals
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl divide-y divide-slate-200/70 dark:divide-white/[0.06] text-xs">
              {data.proposals.length === 0 ? (
                <div className="p-4 text-slate-500 dark:text-slate-400">No proposals yet.</div>
              ) : (
                data.proposals.map((p) => {
                  const sameAuthor = p.proposedBy.toLowerCase() === currentAddress.toLowerCase();
                  return (
                    <div key={p.id} className="p-3.5 flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white capitalize">
                          {p.action}: <span className="font-mono lowercase">{p.targetAddress}</span>{' '}
                          {p.targetRole ? `(${p.targetRole})` : ''}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Proposed by {p.proposedBy} · Status: {p.status}
                        </div>
                      </div>
                      {canManage && p.status === 'pending' && (
                        <button
                          type="button"
                          disabled={sameAuthor}
                          onClick={() => void handleConfirm(p.id)}
                          className="min-h-[34px] px-3 py-1 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-lg font-medium disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          {sameAuthor ? 'Needs 2nd admin' : 'Confirm'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
