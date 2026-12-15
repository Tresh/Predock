import type { UiError } from '../lib/api';

export function ErrorNotice({ error }: { error: UiError | null }) {
  if (!error) return null;
  return (
    <div className="border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-900 dark:text-red-200 rounded-xl p-3 text-xs space-y-1">
      <div>{error.message}</div>
      {error.requestId && (
        <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
          Request ID: {error.requestId}
        </div>
      )}
    </div>
  );
}
