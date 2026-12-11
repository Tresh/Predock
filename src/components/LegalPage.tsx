import { ArrowLeft, FileText, ShieldAlert } from 'lucide-react';
import { playTapSound } from '../lib/soundEffects';

export type LegalPageType = 'terms' | 'risk';

interface LegalPageProps {
  page: LegalPageType;
  onBack: () => void;
  onSwitchPage: (page: LegalPageType) => void;
}

export function LegalPage({ page, onBack, onSwitchPage }: LegalPageProps) {
  const isTerms = page === 'terms';

  return (
    <main
      data-testid={`legal-page-${page}`}
      className="flex-1 min-h-0 h-full w-full overflow-y-auto overscroll-contain chat-scroll bg-[#F4F6F8] dark:bg-[#0B1117] p-3.5 md:p-6"
    >
      <div className="max-w-2xl mx-auto flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="legal-back-button"
            onClick={() => {
              playTapSound();
              onBack();
            }}
            className="min-h-[38px] px-3 rounded-xl bg-white hover:bg-slate-50 dark:bg-[#111822] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onSwitchPage('terms');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                isTerms
                  ? 'bg-white text-slate-900 dark:bg-[#111822] dark:text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onSwitchPage('risk');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                !isTerms
                  ? 'bg-white text-slate-900 dark:bg-[#111822] dark:text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Risk
            </button>
          </div>
        </div>

        <article className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-4 md:p-6 flex flex-col gap-4 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center shrink-0">
              {isTerms ? (
                <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-300" />
              )}
            </div>
            <div>
              <h1 className="font-display font-black text-lg md:text-xl text-slate-900 dark:text-white tracking-tight">
                {isTerms ? 'PREDOCK Beta Terms of Use' : 'PREDOCK Beta Risk Disclosure'}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Placeholder summary for Base mainnet beta testing.
              </p>
            </div>
          </div>

          {isTerms ? (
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
