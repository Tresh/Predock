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
      <div className="flex items-center gap-2 text-xs text-slate-600 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading admins & Safe status...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Admins & Safe</h1>
        <p className="text-xs text-slate-600">
          Admin accounts require a second admin to confirm additions or removals. Safe owners & threshold are read from Base.
        </p>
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
              Safe Multisig (Read from Chain)
            </h2>
            {data.safe.warning && (
              <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs font-medium">
                Warning: {data.safe.warning}
              </div>
            )}
            <div className="border border-slate-200 bg-white rounded p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-slate-600">Safe address: </span>
                  <span className="font-mono text-slate-900">{data.safe.address ?? 'Not configured'}</span>
                </div>
                {data.safe.safeUrl && (
                  <a
                    href={data.safe.safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-50 inline-flex items-center gap-1 font-medium"
                  >
                    <span>Open Safe</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <div className="font-mono text-slate-700">
                Threshold: {data.safe.threshold !== null ? `${data.safe.threshold} of ${data.safe.owners.length}` : '--'} | Nonce: {data.safe.nonce ?? '--'}
              </div>
              {data.safe.owners.length > 0 && (
                <div className="space-y-1 pt-1">
                  <div className="text-slate-600">Owners:</div>
                  {data.safe.owners.map((o) => (
                    <div key={o} className="font-mono text-[11px] text-slate-800">
                      {o}
                    </div>
                  ))}
                </div>
              )}
              {data.safe.readError && <div className="text-amber-800">{data.safe.readError}</div>}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Admin Accounts ({data.accounts.length})
            </h2>
            <div className="border border-slate-200 bg-white rounded overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Address</th>
                    <th className="px-3 py-2 font-semibold">Label</th>
                    <th className="px-3 py-2 font-semibold">Role</th>
                    <th className="px-3 py-2 font-semibold">Last Sign-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.accounts.map((acc) => (
                    <tr key={acc.id}>
                      <td className="px-3 py-2 font-mono text-[11px]">{acc.address}</td>
                      <td className="px-3 py-2">{acc.label || '--'}</td>
                      <td className="px-3 py-2 uppercase font-mono">{acc.role}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {acc.lastSignInAt ? new Date(acc.lastSignInAt).toLocaleString() : 'Never'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {canManage && (
            <form onSubmit={(e) => void handlePropose(e)} className="border border-slate-200 bg-white rounded p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">Propose Admin Account Change</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value as 'add' | 'remove' | 'role')}
                  className="border border-slate-300 rounded px-2 py-1.5 bg-white"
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
                  className="border border-slate-300 rounded px-2 py-1.5 font-mono sm:col-span-2"
                  required
                />
                {action !== 'remove' ? (
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value as AdminRole)}
                    className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                  >
                    <option value="viewer">viewer</option>
                    <option value="editor">editor</option>
                    <option value="admin">admin</option>
                  </select>
                ) : (
                  <div className="text-slate-500 self-center">Deactivate access</div>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Label (optional, e.g. Ops Lead)"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  className="flex-1 border border-slate-300 rounded px-2 py-1.5"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Propose change
                </button>
              </div>
            </form>
          )}

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Pending & Recent Admin Proposals
            </h2>
            <div className="border border-slate-200 bg-white rounded divide-y divide-slate-200 text-xs">
              {data.proposals.length === 0 ? (
                <div className="p-4 text-slate-500">No proposals yet.</div>
              ) : (
                data.proposals.map((p) => {
                  const sameAuthor = p.proposedBy.toLowerCase() === currentAddress.toLowerCase();
                  return (
                    <div key={p.id} className="p-3 flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <div className="font-semibold text-slate-900 uppercase">
                          {p.action}: <span className="font-mono lowercase">{p.targetAddress}</span>{' '}
                          {p.targetRole ? `(${p.targetRole})` : ''}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          Proposed by {p.proposedBy} | Status: {p.status}
                        </div>
                      </div>
                      {canManage && p.status === 'pending' && (
                        <button
                          type="button"
                          disabled={sameAuthor}
                          onClick={() => void handleConfirm(p.id)}
                          className="px-3 py-1 bg-slate-900 text-white rounded font-medium disabled:opacity-40 cursor-pointer"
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
