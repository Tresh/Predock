import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import type { SafeCallPayload } from '../server/types';

export function SafeCallBox({ call }: { call: SafeCallPayload }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const payload = JSON.stringify(
      {
        to: call.to,
        value: call.value,
        data: call.data,
      },
      null,
      2,
    );
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="border border-slate-200 bg-white rounded p-3 text-xs flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="font-semibold text-slate-900">{call.title}</div>
          <div className="font-mono text-[11px] text-slate-600 mt-0.5">{call.summary}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="px-2.5 py-1.5 border border-slate-300 bg-slate-50 hover:bg-slate-100 rounded text-slate-800 font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy call'}</span>
          </button>
          {call.safeUrl && (
            <a
              href={call.safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded text-slate-700 font-medium inline-flex items-center gap-1"
            >
              <span>Open Safe</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
      <div className="font-mono text-[11px] text-slate-500 break-all bg-slate-50 border border-slate-200 rounded px-2 py-1.5">
        to: {call.to} | data: {call.data}
      </div>
    </div>
  );
}
