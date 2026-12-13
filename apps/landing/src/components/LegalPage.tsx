import { ArrowLeft, ExternalLink, FileText, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  BASESCAN_ADDRESS_BASE_URL,
  getLandingContractInfo,
  type LandingMarketAsset,
} from '../lib/config';

export type LegalPageType = 'terms' | 'risk' | 'contracts';

interface LegalPageProps {
  page: LegalPageType;
  assets?: LandingMarketAsset[];
  onBack: () => void;
  onSwitchPage: (page: LegalPageType) => void;
}

export function LegalPage({ page, assets = [], onBack, onSwitchPage }: LegalPageProps) {
  const isTerms = page === 'terms';
  const isContracts = page === 'contracts';
  const { marketAddress, isMarketConfigured, usdcAddress } = getLandingContractInfo();

  return (
    <main
      data-testid={`legal-page-${page}`}
      className="flex-1 min-h-0 h-full w-full overflow-y-auto overscroll-contain chat-scroll bg-[#F4F6F8] dark:bg-[#08090A] p-4 md:p-8"
    >
      <div className="max-w-2xl mx-auto flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="legal-back-button"
            onClick={onBack}
            className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] text-slate-900 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-[#141517] border border-slate-200 dark:border-white/[0.06]">
            {(
              [
                { id: 'contracts', label: 'Contracts' },
                { id: 'terms', label: 'Terms' },
                { id: 'risk', label: 'Risk' },
              ] as const
            ).map((tab) => {
              const active = page === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSwitchPage(tab.id)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#22C55E] text-[#04150B]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <article className="rounded-3xl bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.07] p-5 md:p-6 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center shrink-0">
              {isContracts ? (
                <ShieldCheck className="w-5 h-5 text-green-600 dark:text-[#22C55E]" />
              ) : isTerms ? (
                <FileText className="w-5 h-5 text-slate-700 dark:text-slate-200" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-slate-700 dark:text-slate-200" />
              )}
            </div>
            <div>
              <h1 className="font-display font-black text-lg md:text-xl text-slate-900 dark:text-white tracking-tight">
                {isContracts
                  ? 'Base Mainnet Contracts & Rules'
                  : isTerms
                    ? 'PREDOCK Beta Terms of Use'
                    : 'PREDOCK Beta Risk Disclosure'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isContracts
                  ? 'On-chain network parameters and verified Base mainnet addresses.'
                  : 'Summary for Base mainnet beta testing.'}
              </p>
            </div>
          </div>

          {isContracts ? (
            <div className="space-y-4 text-xs md:text-sm">
              <dl className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Network</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                    Base Mainnet (8453)
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Round timing</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                    120s cycle (60s open / 60s locked)
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Protocol fee</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                    3.00% on two-sided pools
                  </dd>
                </div>
                <div className="py-3 flex flex-col gap-1">
                  <dt className="text-slate-500 dark:text-slate-400">PredictionMarket contract</dt>
                  <dd className="font-mono text-xs text-slate-900 dark:text-white break-all flex items-center justify-between gap-2">
                    <span>
                      {isMarketConfigured ? marketAddress : 'Configured in app environment'}
                    </span>
                    {isMarketConfigured && (
                      <a
                        href={`${BASESCAN_ADDRESS_BASE_URL}${marketAddress}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 hover:underline shrink-0"
                      >
                        <span>BaseScan</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </dd>
                </div>
                <div className="py-3 flex flex-col gap-1">
                  <dt className="text-slate-500 dark:text-slate-400">USDC token (6 decimals)</dt>
                  <dd className="font-mono text-xs text-slate-900 dark:text-white break-all flex items-center justify-between gap-2">
                    <span>{usdcAddress}</span>
                    <a
                      href={`${BASESCAN_ADDRESS_BASE_URL}${usdcAddress}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 hover:underline shrink-0"
                    >
                      <span>BaseScan</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </dd>
                </div>
              </dl>

              {assets.length > 0 && (
                <div className="space-y-2 pt-1">
                  <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                    Configured Markets ({assets.length})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="rounded-xl bg-slate-50 dark:bg-[#0D0E10] border border-slate-200/70 dark:border-white/[0.05] px-3 py-2"
                      >
                        <div className="font-display font-bold text-xs text-slate-900 dark:text-white">
                          {asset.ticker}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {asset.name}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : isTerms ? (
            <div className="space-y-3 text-xs md:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <section className="space-y-1">
                <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                  1. Eligibility
                </h2>
                <p>
                  You must be at least 18 years old and legally permitted in your jurisdiction to use PREDOCK. Access is blocked in restricted jurisdictions.
                </p>
              </section>

              <section className="space-y-1">
                <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                  2. Beta Software &amp; Caps
                </h2>
                <p>
                  PREDOCK is in mainnet beta on Base using real USDC. Bet sizes and round totals are strictly capped by the smart contract and may be adjusted or paused without notice.
                </p>
              </section>

              <section className="space-y-1">
                <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                  3. Self-Custody &amp; Finality
                </h2>
                <p>
                  You sign transactions directly from your own wallet. Submitted transactions on Base are final and cannot be reversed by PREDOCK. A 3% protocol fee applies to settled two-sided pools; ties and one-sided rounds refund in full.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-3 text-xs md:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <section className="space-y-1">
                <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                  1. Risk of Total Loss
                </h2>
                <p>
                  Short 60-second market predictions carry high financial risk. If the settlement price does not move in your chosen direction, you can lose 100% of the USDC you stake.
                </p>
              </section>

              <section className="space-y-1">
                <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                  2. Smart Contract &amp; Network Risk
                </h2>
                <p>
                  This beta interacts with live smart contracts and on-chain price pools on Base. Bugs, congestion, oracle delays, or pool volatility may delay settlement or cause unexpected outcomes.
                </p>
              </section>

              <section className="space-y-1">
                <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm">
                  3. No Advice
                </h2>
                <p>
                  Nothing on PREDOCK is financial, investment, or tax advice. Never stake USDC that you cannot afford to lose.
                </p>
              </section>
            </div>
          )}
        </article>
      </div>
    </main>
  );
}
