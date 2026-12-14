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
    <div className="border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] rounded-xl p-3.5 text-xs flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="font-semibold text-slate-900 dark:text-white">{call.title}</div>
          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
            {call.summary}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[34px] px-3 py-1.5 border border-slate-200/80 dark:border-white/[0.08] bg-[#F4F6F8] dark:bg-[#08090A] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] rounded-lg text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#22C55E]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy call'}</span>
          </button>
          {call.safeUrl && (
            <a
              href={call.safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] px-3 py-1.5 border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141517] hover:bg-slate-50 dark:hover:bg-white/[0.05] rounded-lg text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <span>Open Safe</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all border-t border-slate-200/70 dark:border-white/[0.06] pt-2">
        to: {call.to} · data: {call.data}
      </div>
    </div>
  );
}
