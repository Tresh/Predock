import type { MarketStatusLabel } from '../lib/predictionMath';

interface MarketBannerProps {
  marketStatus: MarketStatusLabel;
}

export function MarketBanner({ marketStatus }: MarketBannerProps) {
  const statusColor =
    marketStatus === 'Live'
      ? 'text-emerald-700 dark:text-emerald-400'
      : marketStatus === 'Settling'
        ? 'text-blue-700 dark:text-blue-400'
        : 'text-amber-700 dark:text-amber-400';

  const segment = (
    <span className="inline-flex items-center gap-2 pr-8 text-[11px] whitespace-nowrap">
      <span className="text-slate-600 dark:text-slate-300 font-medium">
        Testnet. Test USDC only. Tokenized stock prices from the NVDAc pool on Base, signed by the platform worker.
      </span>
      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
        ·
      </span>
      <span
        data-testid="market-status-label"
        className={`font-semibold ${statusColor}`}
      >
        {marketStatus}
      </span>
    </span>
  );

  return (
    <div className="shrink-0 w-full h-7 bg-slate-100 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 overflow-hidden flex items-center">
      <div className="animate-marquee items-center">
        {segment}
        <span aria-hidden="true">{segment}</span>
      </div>
    </div>
  );
}
