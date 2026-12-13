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
      const res = await apiRequest<IncidentsResponse>('/api/incidents');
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
  }, []);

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
      <div className="flex items-center gap-2 text-xs text-slate-600 py-8">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading incidents...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Incidents</h1>
        <p className="text-xs text-slate-600">
          Emergency pause runbook, Safe pause/unpause calldata, incident log, and refund check.
        </p>
      </div>

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {data && (
        <>
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Emergency Pause Steps (Executed via Safe 2 of 3)
            </h2>
            <div className="border border-slate-200 bg-white rounded p-3 text-xs space-y-2">
              <div>
                Contract state:{' '}
                <strong className="text-slate-900">
                  {data.paused === null ? 'Unknown (check RPC)' : data.paused ? 'PAUSED' : 'ACTIVE'}
                </strong>
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-slate-700">
                <li>Copy the Safe pause or unpause calldata below.</li>
                <li>Open Safe (2 of 3 multisig) and propose the transaction to PredictionMarket.</li>
                <li>Notify a second Safe signer to confirm and execute on Base mainnet.</li>
                <li>Record the action and round IDs in the incident log below.</li>
              </ol>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <SafeCallBox call={data.pauseCall} />
              <SafeCallBox call={data.unpauseCall} />
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Refund Check (Rounds past {data.refundCheck.gracePeriodSec}s grace window, unsettled)
            </h2>
            {data.refundCheck.unrefundedRounds.length === 0 ? (
              <div className="border border-slate-200 bg-white rounded p-3 text-xs text-slate-600">
                No rounds past refund window waiting for settlement or refund.
              </div>
            ) : (
              <div className="border border-amber-300 bg-amber-50 rounded p-3 text-xs space-y-1">
                {data.refundCheck.unrefundedRounds.map((r) => (
                  <div key={r.id} className="font-mono text-amber-900">
                    Round #{r.id} (asset #{r.assetId}) | Pool: ${r.totalPoolUsdc} | End: {new Date(r.endTime * 1000).toISOString()}
                  </div>
                ))}
              </div>
            )}
          </section>

          {canWrite && (
            <form onSubmit={(e) => void handleCreate(e)} className="border border-slate-200 bg-white rounded p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">Open Incident Entry</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Incident title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="border border-slate-300 rounded px-2.5 py-1.5 sm:col-span-1"
                  required
                />
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value as IncidentState)}
                  className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                >
                  <option value="investigating">Investigating</option>
                  <option value="paused">Paused</option>
                  <option value="normal">Normal</option>
                  <option value="resolved">Resolved</option>
                </select>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')}
                  className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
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
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Open incident'}
              </button>
            </form>
          )}

          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Incident Log</h2>
            {data.rows.length === 0 ? (
              <div className="border border-slate-200 bg-white rounded p-4 text-xs text-slate-500">
                No incidents logged.
              </div>
            ) : (
              data.rows.map((inc) => (
                <div key={inc.id} className="border border-slate-200 bg-white rounded p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-slate-900">
                      #{inc.id}: {inc.title}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="px-2 py-0.5 border border-slate-300 rounded uppercase">{inc.state}</span>
                      <span className="px-2 py-0.5 border border-slate-300 rounded uppercase">{inc.severity}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Opened by {inc.openedBy} at {new Date(inc.openedAt).toLocaleString()}
                  </div>

                  {(inc.steps ?? []).length > 0 && (
                    <div className="border-t border-slate-100 pt-2 space-y-1">
                      {(inc.steps ?? []).map((st) => (
                        <div key={st.id} className="text-slate-700">
                          <span className="font-mono text-[11px] text-slate-500">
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
                        className="flex-1 min-w-[200px] border border-slate-300 rounded px-2.5 py-1"
                      />
                      <select
                        value={stepStateByIncident[inc.id] ?? ''}
                        onChange={(e) =>
                          setStepStateByIncident((prev) => ({ ...prev, [inc.id]: e.target.value }))
                        }
                        className="border border-slate-300 rounded px-2 py-1 bg-white"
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
                        className="px-3 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 rounded font-medium cursor-pointer"
                      >
                        Add step
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
