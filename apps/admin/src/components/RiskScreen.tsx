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
  page: number;
  pageSize: number;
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
  const [policyPage, setPolicyPage] = useState(1);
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
      const qs = new URLSearchParams({
        page: String(policyPage),
        pageSize: '15',
      });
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
  }, [diffA, diffB, policyPage]);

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

  const policyTotalPages = policyData
    ? Math.max(1, Math.ceil(policyData.total / (policyData.pageSize || 15)))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Risk
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Off-chain worker thresholds and versioned risk policy. Proposals require a second admin to confirm.
          </p>
        </div>

        <div className="inline-flex p-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl text-xs gap-1">
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`min-h-[32px] px-3 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'settings'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Risk Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('policy')}
            className={`min-h-[32px] px-3 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'policy'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Risk Policy (Markdown)
          </button>
        </div>
      </div>

      {notice && (
        <div className="border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 rounded-xl p-3 text-xs">
          {notice}
        </div>
      )}

      {error && (
        <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs">
          {error.message} (Request ID: <span className="font-mono">{error.requestId}</span>)
        </div>
      )}

      {loading && !settingsData ? (
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 py-8">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading risk configuration...</span>
        </div>
      ) : tab === 'settings' && settingsData ? (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Off-Chain Worker Risk Thresholds (Two-Admin Approval)
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl divide-y divide-slate-200/70 dark:divide-white/[0.06] text-xs">
              {settingsData.settings.map((item) => {
                const hasProposal = item.proposedValue !== null && item.proposedBy !== null;
                const sameAuthor =
                  item.proposedBy?.toLowerCase() === currentAddress.toLowerCase();

                return (
                  <div key={item.key} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.label}{' '}
                          <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                            ({item.unit})
                          </span>
                        </div>
                        <div className="font-mono text-slate-700 dark:text-slate-300 mt-1 tabular-nums">
                          Current: {JSON.stringify(item.currentValue)}
                        </div>
                        {hasProposal && (
                          <div className="font-mono text-amber-800 dark:text-amber-300 mt-1 text-[11px]">
                            Proposed: {JSON.stringify(item.proposedValue)} · by {item.proposedBy}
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
                              className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 font-mono text-xs w-52"
                            />
                            <button
                              type="button"
                              onClick={() => void handleProposeSetting(item.key)}
                              className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer"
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
                            className="min-h-[34px] px-3 py-1 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-lg font-medium hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap transition-colors cursor-pointer"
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

          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Contract-Owned Settings (Change on the Safe)
            </h2>
            <div className="space-y-3">
              {settingsData.contractOwnedSettings.map((c) => (
                <div
                  key={c.key}
                  className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{c.label}</span>
                      <span className="ml-2 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {c.value}
                      </span>
                    </div>
                    <span className="text-slate-500 dark:text-slate-400 font-medium">{c.note}</span>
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
            <form
              onSubmit={(e) => void handleSavePolicyDraft(e)}
              className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="font-semibold text-slate-900 dark:text-white">New Policy Version</div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-slate-600 dark:text-slate-400 font-medium">Markdown editor</div>
                  <textarea
                    rows={12}
                    value={markdown}
                    onChange={(e) => setMarkdown(e.target.value)}
                    className="w-full border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-xl p-3 font-mono text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-slate-600 dark:text-slate-400 font-medium">Preview</div>
                  <div className="border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] rounded-xl p-3.5 h-[260px] overflow-y-auto">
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
                  className="flex-1 min-w-[220px] min-h-[36px] border border-slate-200/80 dark:border-white/[0.1] bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-4 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-xl font-medium hover:bg-slate-800 dark:hover:bg-slate-100 whitespace-nowrap transition-colors cursor-pointer"
                >
                  Save version
                </button>
              </div>
            </form>
          )}

          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Version History ({policyData.total})
            </h2>
            <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl divide-y divide-slate-200/70 dark:divide-white/[0.06] text-xs">
              {policyData.rows.length === 0 ? (
                <div className="p-4 text-slate-500 dark:text-slate-400">No policy versions saved yet.</div>
              ) : (
                policyData.rows.map((v) => {
                  const sameAuthor = v.createdBy.toLowerCase() === currentAddress.toLowerCase();
                  return (
                    <div key={v.id} className="p-3.5 flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>Version v{v.versionNum}</span>
                          {v.isPublished && (
                            <span className="text-[#16A34A] dark:text-[#22C55E] font-medium">
                              · Published
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {v.summary || 'No summary'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          Author: {v.createdBy} · {new Date(v.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMarkdown(v.markdown)}
                          className="min-h-[34px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] hover:bg-slate-50 dark:hover:bg-white/[0.05] rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          Load into editor
                        </button>
                        {canConfirm && !v.isPublished && (
                          <button
                            type="button"
                            disabled={sameAuthor}
                            onClick={() => void handlePublishPolicy(v.id)}
                            className="min-h-[34px] px-3 py-1 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-lg font-medium disabled:opacity-40 whitespace-nowrap cursor-pointer"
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

            {policyData.total > (policyData.pageSize || 15) && (
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
                <span className="tabular-nums">
                  Page {policyPage} of {policyTotalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={policyPage <= 1}
                    onClick={() => setPolicyPage((p) => Math.max(1, p - 1))}
                    className="min-h-[32px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={policyPage >= policyTotalPages}
                    onClick={() => setPolicyPage((p) => p + 1)}
                    className="min-h-[32px] px-3 py-1 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-4 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white">Compare Versions</div>
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={diffA}
                onChange={(e) => setDiffA(e.target.value)}
                className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
              >
                <option value="">Select older version</option>
                {policyData.rows.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    v{v.versionNum}
                  </option>
                ))}
              </select>
              <span className="text-slate-500 dark:text-slate-400">vs</span>
              <select
                value={diffB}
                onChange={(e) => setDiffB(e.target.value)}
                className="min-h-[34px] border border-slate-200/80 dark:border-white/[0.1] rounded-lg px-2.5 py-1 bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100"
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
              <div className="border border-slate-200/80 dark:border-white/[0.08] rounded-xl bg-[#F4F6F8] dark:bg-[#08090A] p-2.5 font-mono text-[11px] overflow-x-auto space-y-0.5">
                {policyData.diff.lines.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.type === 'added'
                        ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 px-1.5 py-0.5 rounded'
                        : line.type === 'removed'
                          ? 'bg-red-500/15 text-red-900 dark:text-red-200 px-1.5 py-0.5 rounded'
                          : 'text-slate-700 dark:text-slate-400 px-1.5 py-0.5'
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
