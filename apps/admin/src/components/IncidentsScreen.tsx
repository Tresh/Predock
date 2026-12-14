import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';
import type { IncidentRecord, IncidentState, SafeCallPayload } from '../server/types';
import { SafeCallBox } from './SafeCallBox';

interface IncidentsResponse {
  paused: boolean | null;
  pauseCall: SafeCallPayload;
  unpauseCall: SafeCallPayload;
  safeUrl: string | null;
  rows: IncidentRecord[];
  total: number;
  page: number;
  pageSize: number;
  refundCheck: {
    gracePeriodSec: number;
    unrefundedRounds: Array<{
      id: number;
      assetId: number;
      endTime: number;
      totalPoolUsdc: string;
    }>;
  };
}

export function IncidentsScreen({
  canWrite,
}: {
  canWrite: boolean;
}) {
  const [data, setData] = useState<IncidentsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);

  const [title, setTitle] = useState('');
  const [state, setState] = useState<IncidentState>('investigating');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [initialStep, setInitialStep] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [stepNoteByIncident, setStepNoteByIncident] = useState<Record<number, string>>({});
  const [stepStateByIncident, setStepStateByIncident] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
      const res = await apiRequest<IncidentsResponse>(`/api/incidents?${qs.toString()}`);
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: 'Unable to load incidents', requestId: 'unknown' });
      }
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !canWrite) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/incidents', {
        method: 'POST',
        body: {
          title: title.trim(),
          state,
          severity,
          initialStep: initialStep.trim() || undefined,
        },
      });
      setTitle('');
      setInitialStep('');
      setPage(1);
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddStep = async (incidentId: number) => {
    const note = (stepNoteByIncident[incidentId] ?? '').trim();
    if (!note || !canWrite) return;
    const nextState = stepStateByIncident[incidentId] || undefined;
    try {
      await apiRequest(`/api/incidents/${incidentId}/steps`, {
        method: 'POST',
        body: { stepNote: note, nextState },
      });
      setStepNoteByIncident((prev) => ({ ...prev, [incidentId]: '' }));
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading incidents...</span>
      </div>
    );
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / (data.pageSize || 15))) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Incidents
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
          Emergency pause runbook, Safe pause/unpause calldata, incident log, and refund check.
        </p>
      </div>

      {error && (
        <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data && (
        <>
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Emergency Pause Steps (Execute via Safe 2 of 3)
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">Contract state:</span>
                <strong
                  className={
                    data.paused === null
                      ? 'text-slate-900 dark:text-white'
                      : data.paused
                        ? 'text-[#DC2626] dark:text-[#EF4444]'
                        : 'text-[#16A34A] dark:text-[#22C55E]'
                  }
                >
                  {data.paused === null ? 'Unknown (check RPC)' : data.paused ? 'Paused' : 'Active'}
                </strong>
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-slate-700 dark:text-slate-300">
                <li>Copy the Safe pause or unpause calldata below.</li>
                <li>Open Safe (2 of 3 multisig) and propose the transaction to PredictionMarket.</li>
                <li>Notify a second Safe signer to confirm and execute on Base mainnet.</li>
                <li>Record the action and affected round IDs in the incident log below.</li>
              </ol>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <SafeCallBox call={data.pauseCall} />
              <SafeCallBox call={data.unpauseCall} />
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Refund Check (Rounds past {data.refundCheck.gracePeriodSec}s grace window, unsettled)
            </h2>
            {data.refundCheck.unrefundedRounds.length === 0 ? (
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs text-slate-600 dark:text-slate-400">
                No rounds past refund window waiting for settlement or refund.
              </div>
            ) : (
              <div className="border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 rounded-xl p-4 text-xs space-y-1.5">
                {data.refundCheck.unrefundedRounds.map((r) => (
                  <div key={r.id} className="font-mono text-amber-950 dark:text-amber-200 tabular-nums">
                    Round #{r.id} (asset #{r.assetId}) · Pool ${r.totalPoolUsdc} · End{' '}
                    {new Date(r.endTime * 1000).toISOString()}
                  </div>
                ))}
              </div>
            )}
          </section>

          {canWrite && (
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="font-semibold text-slate-900 dark:text-white">Open Incident Entry</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Incident title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 sm:col-span-1"
                  required
                />
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value as IncidentState)}
                  className="min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5"
                >
                  <option value="investigating">Investigating</option>
                  <option value="paused">Paused</option>
                  <option value="normal">Normal</option>
                  <option value="resolved">Resolved</option>
                </select>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')}
                  className="min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5"
                >
                  <option value="low">Severity: Low</option>
                  <option value="medium">Severity: Medium</option>
                  <option value="high">Severity: High</option>
                  <option value="critical">Severity: Critical</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Initial step note (optional)"
                value={initialStep}
                onChange={(e) => setInitialStep(e.target.value)}
                className="w-full min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5"
              />
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[36px] px-4 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-xl font-medium hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap transition-colors cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Open incident'}
              </button>
            </form>
          )}

          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Incident Log ({data.total})
            </h2>
            {data.rows.length === 0 ? (
              <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs text-slate-500 dark:text-slate-400">
                No incidents logged.
              </div>
            ) : (
              data.rows.map((inc) => (
                <div
                  key={inc.id}
                  className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      #{inc.id} · {inc.title}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="capitalize">{inc.state}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{inc.severity} severity</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Opened by {inc.openedBy} · {new Date(inc.openedAt).toLocaleString()}
                  </div>

                  {(inc.steps ?? []).length > 0 && (
                    <div className="border-t border-slate-200/70 dark:border-white/[0.06] pt-2.5 space-y-1.5">
                      {(inc.steps ?? []).map((st) => (
                        <div key={st.id} className="text-slate-700 dark:text-slate-300">
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            [{new Date(st.createdAt).toLocaleTimeString()}] {st.author.slice(0, 8)}:
                          </span>{' '}
                          {st.stepNote}
                        </div>
                      ))}
                    </div>
                  )}

                  {canWrite && (
                    <div className="pt-2 flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder="Add incident step..."
                        value={stepNoteByIncident[inc.id] ?? ''}
                        onChange={(e) =>
                          setStepNoteByIncident((prev) => ({ ...prev, [inc.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[200px] min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1"
                      />
                      <select
                        value={stepStateByIncident[inc.id] ?? ''}
                        onChange={(e) =>
                          setStepStateByIncident((prev) => ({ ...prev, [inc.id]: e.target.value }))
                        }
                        className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
                      >
                        <option value="">Keep state</option>
                        <option value="investigating">Investigating</option>
                        <option value="paused">Paused</option>
                        <option value="normal">Normal</option>
                        <option value="resolved">Resolved</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleAddStep(inc.id)}
                        className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer"
                      >
                        Add step
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}

            {data.total > (data.pageSize || 15) && (
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  Page {data.page} of {totalPages}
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
          </section>
        </>
      )}
    </div>
  );
}
