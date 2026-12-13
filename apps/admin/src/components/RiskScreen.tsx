import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminApiError, apiRequest } from '../lib/api';
import type { RiskPolicyVersion, RiskSettingRow, SafeCallPayload } from '../server/types';
import { MarkdownPreview } from './MarkdownPreview';
import { SafeCallBox } from './SafeCallBox';

interface RiskSettingsResponse {
  settings: RiskSettingRow[];
  contractOwnedSettings: Array<{
    key: string;
    label: string;
    value: string;
    note: string;
    safeCall: SafeCallPayload | null;
  }>;
  safeUrl: string | null;
}

interface PolicyResponse {
  rows: RiskPolicyVersion[];
  total: number;
  diff: {
    fromVersion: number;
    toVersion: number;
    lines: Array<{ type: 'context' | 'added' | 'removed'; text: string }>;
  } | null;
}

export function RiskScreen({
  currentAddress,
  role,
  readOnlyPhone,
  resignFresh,
  onRequestResign,
}: {
  currentAddress: string;
  role: 'viewer' | 'editor' | 'admin';
  readOnlyPhone: boolean;
  resignFresh: boolean;
  onRequestResign: () => Promise<boolean>;
}) {
  const canEdit = !readOnlyPhone && (role === 'editor' || role === 'admin');
  const canConfirm = !readOnlyPhone && role === 'admin';

  const [tab, setTab] = useState<'settings' | 'policy'>('settings');
  const [settingsData, setSettingsData] = useState<RiskSettingsResponse | null>(null);
  const [policyData, setPolicyData] = useState<PolicyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [markdown, setMarkdown] = useState(
    '# PREDOCK Off-Chain Risk Policy\n\n## Pool Liquidity\n- Minimum pool depth verified before round creation.\n\n## Price Checks\n- Spot deviation and round price move bounds enforced by worker.',
  );
  const [policySummary, setPolicySummary] = useState('');
  const [diffA, setDiffA] = useState('');
  const [diffB, setDiffB] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (diffA && diffB) {
        qs.set('diffA', diffA);
        qs.set('diffB', diffB);
      }
      const [sRes, pRes] = await Promise.all([
        apiRequest<RiskSettingsResponse>('/api/risk/settings'),
        apiRequest<PolicyResponse>(`/api/risk/policy?${qs.toString()}`),
      ]);
      setSettingsData(sRes);
      setPolicyData(pRes);
      setDraftInputs((prev) => {
        const next = { ...prev };
        for (const item of sRes.settings) {
          if (!(item.key in next)) {
            next[item.key] =
              typeof item.currentValue === 'string' || typeof item.currentValue === 'number'
                ? String(item.currentValue)
                : JSON.stringify(item.currentValue);
          }
        }
        return next;
      });
      setError(null);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    } finally {
      setLoading(false);
    }
  }, [diffA, diffB]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleProposeSetting = async (key: string) => {
    const raw = (draftInputs[key] ?? '').trim();
    let parsedValue: unknown = raw;
    if (/^\d+(\.\d+)?$/.test(raw)) {
      parsedValue = Number(raw);
    } else if (raw.startsWith('[') || raw.startsWith('{')) {
      try {
        parsedValue = JSON.parse(raw);
      } catch {
        setError({ message: 'Invalid JSON syntax', requestId: 'local' });
        return;
      }
    }
    try {
      await apiRequest(`/api/risk/settings/${key}/propose`, {
        method: 'POST',
        body: { value: parsedValue },
      });
      setNotice(`Proposed update for ${key}. Awaiting second admin confirmation.`);
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    }
  };

  const handleConfirmSetting = async (key: string) => {
    if (!resignFresh) {
      const ok = await onRequestResign();
      if (!ok) return;
    }
    try {
      await apiRequest(`/api/risk/settings/${key}/confirm`, {
        method: 'POST',
        body: {},
      });
      setNotice(`Confirmed risk setting ${key}.`);
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    }
  };

  const handleSavePolicyDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/risk/policy', {
        method: 'POST',
        body: { markdown, summary: policySummary.trim() },
      });
      setPolicySummary('');
      setNotice('Saved new risk policy version.');
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    }
  };

  const handlePublishPolicy = async (id: number) => {
    try {
      await apiRequest(`/api/risk/policy/${id}/publish`, {
        method: 'POST',
        body: {},
      });
      setNotice('Published risk policy version.');
      await load();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError({ message: err.message, requestId: err.requestId });
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Risk</h1>
          <p className="text-xs text-slate-600">
            Off-chain worker settings and versioned risk policy. Proposals require a second admin to confirm.
          </p>
        </div>

        <div className="inline-flex border border-slate-300 bg-white rounded overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`px-3 py-1.5 font-medium cursor-pointer ${
              tab === 'settings' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Risk Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('policy')}
            className={`px-3 py-1.5 font-medium cursor-pointer border-l border-slate-300 ${
              tab === 'policy' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Risk Policy (Markdown)
          </button>
        </div>
      </div>

      {notice && (
        <div className="border border-emerald-300 bg-emerald-50 text-emerald-900 rounded p-3 text-xs">
          {notice}
        </div>
      )}

      {error && (
        <div className="border border-rose-300 bg-rose-50 text-rose-900 rounded p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {loading && !settingsData ? (
        <div className="flex items-center gap-2 text-xs text-slate-600 py-8">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading risk configuration...</span>
        </div>
      ) : tab === 'settings' && settingsData ? (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Off-Chain Worker Risk Thresholds (Two-Admin Approval)
            </h2>
            <div className="border border-slate-200 bg-white rounded divide-y divide-slate-200 text-xs">
              {settingsData.settings.map((item) => {
                const hasProposal = item.proposedValue !== null && item.proposedBy !== null;
                const sameAuthor =
                  item.proposedBy?.toLowerCase() === currentAddress.toLowerCase();

                return (
                  <div key={item.key} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {item.label} <span className="font-mono text-slate-500">({item.unit})</span>
                        </div>
                        <div className="font-mono text-slate-700 mt-0.5">
                          Current: {JSON.stringify(item.currentValue)}
                        </div>
                        {hasProposal && (
                          <div className="font-mono text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1">
                            Proposed: {JSON.stringify(item.proposedValue)} by {item.proposedBy}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {canEdit && (
                          <>
                            <input
                              type="text"
                              value={draftInputs[item.key] ?? ''}
                              onChange={(e) =>
                                setDraftInputs((prev) => ({ ...prev, [item.key]: e.target.value }))
                              }
                              className="border border-slate-300 rounded px-2 py-1 font-mono text-xs w-48"
                            />
                            <button
                              type="button"
                              onClick={() => void handleProposeSetting(item.key)}
                              className="px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 rounded font-medium cursor-pointer"
                            >
                              Propose
                            </button>
                          </>
                        )}

                        {canConfirm && hasProposal && (
                          <button
                            type="button"
                            disabled={sameAuthor}
                            title={
                              sameAuthor
                                ? 'A second admin must confirm this proposal'
                                : 'Re-sign and confirm'
                            }
                            onClick={() => void handleConfirmSetting(item.key)}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                          >
                            {sameAuthor ? 'Needs 2nd admin' : 'Re-sign & Confirm'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Contract-Owned Settings (Change on the Safe)
            </h2>
            <div className="space-y-3">
              {settingsData.contractOwnedSettings.map((c) => (
                <div key={c.key} className="border border-slate-200 bg-white rounded p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900">{c.label}</span>
                      <span className="ml-2 font-mono text-slate-700">{c.value}</span>
                    </div>
                    <span className="px-2 py-0.5 border border-slate-300 rounded bg-slate-50 text-slate-700 font-medium">
                      {c.note}
                    </span>
                  </div>
                  {c.safeCall && <SafeCallBox call={c.safeCall} />}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : policyData ? (
        <div className="space-y-6">
          {canEdit && (
            <form onSubmit={(e) => void handleSavePolicyDraft(e)} className="border border-slate-200 bg-white rounded p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">New Policy Version</div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-slate-600 font-medium">Markdown editor</div>
                  <textarea
                    rows={12}
                    value={markdown}
                    onChange={(e) => setMarkdown(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2.5 font-mono text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-slate-600 font-medium">Preview</div>
                  <div className="border border-slate-200 bg-slate-50 rounded p-3 h-[252px] overflow-y-auto">
                    <MarkdownPreview markdown={markdown} />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  placeholder="Summary of changes"
                  value={policySummary}
                  onChange={(e) => setPolicySummary(e.target.value)}
                  className="flex-1 min-w-[220px] border border-slate-300 rounded px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Save version
                </button>
              </div>
            </form>
          )}

          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Version History ({policyData.total})
            </h2>
            <div className="border border-slate-200 bg-white rounded divide-y divide-slate-200 text-xs">
              {policyData.rows.length === 0 ? (
                <div className="p-4 text-slate-500">No policy versions saved yet.</div>
              ) : (
                policyData.rows.map((v) => {
                  const sameAuthor = v.createdBy.toLowerCase() === currentAddress.toLowerCase();
                  return (
                    <div key={v.id} className="p-3 flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="font-semibold text-slate-900">
                          Version v{v.versionNum}{' '}
                          {v.isPublished && (
                            <span className="ml-2 px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px]">
                              Published
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600 mt-0.5">{v.summary || 'No summary'}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          Author: {v.createdBy} | {new Date(v.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMarkdown(v.markdown)}
                          className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded cursor-pointer"
                        >
                          Load into editor
                        </button>
                        {canConfirm && !v.isPublished && (
                          <button
                            type="button"
                            disabled={sameAuthor}
                            onClick={() => void handlePublishPolicy(v.id)}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded disabled:opacity-40 cursor-pointer"
                          >
                            {sameAuthor ? 'Needs 2nd admin' : 'Publish'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="space-y-2 border border-slate-200 bg-white rounded p-3 text-xs">
            <div className="font-semibold text-slate-900">Compare Versions</div>
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={diffA}
                onChange={(e) => setDiffA(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 bg-white"
              >
                <option value="">Select older version</option>
                {policyData.rows.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    v{v.versionNum}
                  </option>
                ))}
              </select>
              <span>vs</span>
              <select
                value={diffB}
                onChange={(e) => setDiffB(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 bg-white"
              >
                <option value="">Select newer version</option>
                {policyData.rows.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    v{v.versionNum}
                  </option>
                ))}
              </select>
            </div>
            {policyData.diff && (
              <div className="border border-slate-200 rounded bg-slate-50 p-2 font-mono text-[11px] overflow-x-auto space-y-0.5">
                {policyData.diff.lines.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.type === 'added'
                        ? 'bg-emerald-50 text-emerald-900 px-1'
                        : line.type === 'removed'
                          ? 'bg-rose-50 text-rose-900 px-1'
                          : 'text-slate-700 px-1'
                    }
                  >
                    {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                    {line.text}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
