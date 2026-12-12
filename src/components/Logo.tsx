export function PredockLogo({
  size = 28,
  showBeta = true,
}: {
  size?: number;
  showBeta?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 w-6 h-6 sm:w-7 sm:h-7 rounded-[8px] sm:rounded-[9px] ring-1 ring-slate-900/10 dark:ring-white/15"
      >
        <rect width="36" height="36" rx="9" fill="#0F172A" />
        {/* Upward green chevron */}
        <path
          d="M11 16.5L18 9.5L25 16.5"
          stroke="#22C55E"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Downward red chevron */}
        <path
          d="M11 19.5L18 26.5L25 19.5"
          stroke="#EF4444"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="inline-flex items-center gap-1 sm:gap-1.5 min-w-0">
        <span className="font-display font-black text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
          PREDOCK
        </span>
        {showBeta && (
          <span
            data-testid="beta-tag"
            className="px-1 sm:px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 font-mono text-[9px] sm:text-[10px] font-extrabold tracking-wider uppercase leading-none whitespace-nowrap shrink-0"
          >
            BETA
          </span>
        )}
      </div>
    </div>
  );
}
