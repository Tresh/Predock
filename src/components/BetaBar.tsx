import { AlertTriangle } from 'lucide-react';

export function BetaBar() {
  return (
    <div
      role="note"
      aria-label="Beta risk notice"
      data-testid="beta-bar"
      className="shrink-0 w-full bg-amber-100 dark:bg-amber-950/90 border-b border-amber-300 dark:border-amber-700/70 px-3 py-1 text-amber-950 dark:text-amber-100"
    >
      <div className="max-w-[1440px] mx-auto flex items-center justify-center gap-1.5 text-center text-[11px] font-semibold leading-snug">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden="true" />
        <span>BETA. Real money. Stakes are capped. You can lose what you put in.</span>
      </div>
    </div>
  );
}
