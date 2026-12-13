import { PredockLogo } from '@predock/brand';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  Clock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { getAppUrl, type LandingMarketAsset } from '../lib/config';
import { LegalPage, type LegalPageType } from './LegalPage';

interface LandingPageProps {
  assets: LandingMarketAsset[];
}

const FAQ_ITEMS = [
  {
    question: 'How does a 60-second round work?',
    answer:
      'Each round opens for 30 seconds while players pick UP or DOWN with USDC. At 30 seconds the pool locks, and at 60 seconds the round settles automatically against on-chain price data on Base.',
  },
  {
    question: 'What happens if price ends flat or only one side has bets?',
    answer:
      'If the open and close prices are equal or only one side received stakes, the round settles as a refund and 100% of your USDC stake is returned.',
  },
  {
    question: 'Do I need an existing crypto wallet to start?',
    answer:
      'No. You can sign in with your email for an instant Base wallet, or connect MetaMask, Coinbase Wallet, Rainbow, or any WalletConnect wallet.',
  },
] as const;

function HeroProductPreview({ assets }: { assets: LandingMarketAsset[] }) {
  const previewTicker = assets[0]?.ticker ?? 'NVDAC';

  return (
    <div
      aria-label="PREDOCK app live round preview"
      className="relative w-full max-w-4xl mx-auto rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#111822] overflow-hidden shadow-lg shadow-slate-900/5 dark:shadow-black/40 text-left"
    >
      {/* Window bar */}
      <div className="h-10 px-4 border-b border-slate-200/80 dark:border-white/[0.06] bg-slate-50/80 dark:bg-[#0E151D] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
        </div>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          app.predock.xyz
        </span>
        <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
          Base
        </span>
      </div>

      {/* App workspace mockup */}
      <div className="p-4 sm:p-5 bg-[#F4F6F8] dark:bg-[#0B1117] grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Left: Chart + Round Panel */}
        <div className="md:col-span-8 flex flex-col gap-3">
          {/* Asset bar */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#111822] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {previewTicker}
              </span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Live
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-sm tabular-nums">
              <span className="font-bold text-slate-900 dark:text-white">$151.46</span>
              <span className="text-xs text-emerald-600 dark:text-emerald-400">
                +$0.42 (+0.28%)
              </span>
            </div>
          </div>

          {/* Crisp SVG chart */}
          <div className="rounded-xl bg-white dark:bg-[#111822] p-3.5">
            <svg
              viewBox="0 0 520 130"
              className="w-full h-28 sm:h-32 overflow-visible"
              role="img"
              aria-label="Sample 60-second price movement chart"
            >
              <defs>
                <linearGradient id="landingPreviewArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                </linearGradient>
              </defs>
              <line
                x1="0"
                y1="78"
                x2="520"
                y2="78"
                stroke="currentColor"
                className="text-slate-300 dark:text-white/15"
                strokeDasharray="4 4"
              />
              <path
                d="M0 95 L55 88 L110 92 L165 78 L220 82 L275 64 L330 68 L385 45 L440 48 L500 28 L500 125 L0 125 Z"
                fill="url(#landingPreviewArea)"
              />
              <path
                d="M0 95 L55 88 L110 92 L165 78 L220 82 L275 64 L330 68 L385 45 L440 48 L500 28"
                fill="none"
                stroke="#10B981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="165" cy="78" r="4.5" fill="#10B981" />
              <circle cx="500" cy="28" r="4.5" fill="#10B981" />
            </svg>
          </div>

          {/* Round panel */}
          <div className="rounded-xl bg-white dark:bg-[#111822] p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500 dark:text-slate-400">
                60s · Betting open
              </span>
              <span className="font-display font-black text-xl text-slate-900 dark:text-white tabular-nums">
                00:26
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-emerald-500/60 bg-emerald-500/10 px-3 py-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-display font-black text-sm text-emerald-700 dark:text-emerald-400">
                  <ArrowUp className="w-4 h-4" />
                  UP
                </span>
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  1.94x
                </span>
              </div>
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.04] px-3 py-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-display font-black text-sm text-rose-700 dark:text-rose-400">
                  <ArrowDown className="w-4 h-4" />
                  DOWN
                </span>
                <span className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                  1.94x
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Bets */}
        <div className="md:col-span-4 rounded-xl bg-white dark:bg-[#111822] p-3.5 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-xs text-slate-900 dark:text-white">
                Live Bets
              </span>
              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                $12.00
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              {[
                { who: 'You', side: 'UP', amt: '$1.00', up: true },
                { who: '0x71...8E21', side: 'DOWN', amt: '$5.00', up: false },
                { who: '0x3A...4C90', side: 'UP', amt: '$4.00', up: true },
                { who: '0x9F...12B4', side: 'DOWN', amt: '$2.00', up: false },
              ].map((row, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {row.who}
                    </span>
                    <span
                      className={`font-display font-bold text-[10px] ${
                        row.up
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {row.side}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {row.amt}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-emerald-600 text-white font-display font-bold text-xs py-2.5 text-center">
            Pick UP · $1.00
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage({ assets }: LandingPageProps) {
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const appHref = getAppUrl();

  if (legalPage) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] dark:bg-[#0B1117] flex flex-col">
        <LegalPage
          page={legalPage}
          assets={assets}
          onBack={() => setLegalPage(null)}
          onSwitchPage={(next) => setLegalPage(next)}
        />
      </div>
    );
  }

  return (
    <div
      data-testid="landing-page"
      className="min-h-screen w-full bg-[#F4F6F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100"
    >
      {/* Top Bar: strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-[#F4F6F8]/90 dark:bg-[#0B1117]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a href="/" className="inline-flex items-center whitespace-nowrap shrink-0">
            <PredockLogo size={26} showBeta={false} />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#markets"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Markets
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <a
            href={appHref}
            data-testid="landing-nav-launch"
            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Start Playing</span>
            <ArrowUpRight className="w-4 h-4 shrink-0" />
          </a>
        </div>
      </header>

      <main>
        {/* Centered Hero with subtle background texture, app preview, and scroll cue */}
        <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-white/[0.06]">
          {/* Subtle architectural grid & ambient radial backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.04)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_20%,#000_60%,transparent_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[360px] rounded-full bg-emerald-500/10 dark:bg-emerald-500/[0.09] blur-3xl"
          />

          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-10 sm:pt-16 sm:pb-12 flex flex-col items-center text-center">
            <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>Tokenized Stocks &amp; Markets</span>
              <span aria-hidden="true">·</span>
              <span>60s USDC Rounds</span>
              <span aria-hidden="true">·</span>
              <span>Base</span>
            </div>

            <h1
              className="mt-4 font-display font-black tracking-tight text-slate-900 dark:text-white leading-[1.04] max-w-3xl"
              style={{
                fontSize: 'clamp(2.25rem, 5vw, 4rem)',
                textWrap: 'balance',
              }}
            >
              Call the next 60 seconds. Win the pot.
            </h1>

            <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Pick UP or DOWN on live markets using USDC. No leverage, no charts to manage, and no liquidations—winners split the pot every minute on Base.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href={appHref}
                data-testid="landing-hero-launch"
                className="min-h-[48px] px-7 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Start Playing</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </a>

              <a
                href="#how-it-works"
                className="min-h-[48px] px-6 rounded-xl bg-white hover:bg-slate-50 dark:bg-[#111822] dark:hover:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0"
              >
                See how it works
              </a>
            </div>

            {/* App screenshot preview inside hero */}
            <div className="mt-10 sm:mt-12 w-full">
              <HeroProductPreview assets={assets} />
            </div>

            {/* Scroll-down indicator */}
            <a
              href="#how-it-works"
              aria-label="Scroll down to learn how PREDOCK works"
              className="mt-7 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors min-h-[44px] px-3"
            >
              <span>Scroll to explore</span>
              <ArrowDown className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                How a 60-second round works
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                Three quick steps from your prediction to a USDC payout.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-2">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  01. Pick UP or DOWN
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Back your call with USDC during the 30-second entry window. Your stake is always your maximum risk.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-2">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  02. Pool locks at 00:30
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Entries close halfway through so live odds reflect the real USDC on each side for the final 30 seconds.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-2">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  03. Split the pot at 01:00
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Correct callers claim their share of the pot in USDC. Ties and one-sided rounds refund 100%.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Markets & Core Benefits */}
        <section
          id="markets"
          className="border-t border-slate-200/80 dark:border-white/[0.06] py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                  Built for fast conviction, not complex terminals
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  Skip margin calls, funding rates, and order books. Make one clear call and settle transparently on Base.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Start with email in seconds
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      Sign in with your email for an instant self-custodial Base wallet, or connect your own wallet.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Zero liquidation risk
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      No leverage, no stop-outs, and new 60-second rounds rolling back to back.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Direct on-chain payouts
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      Stakes stay inside the smart contract until settlement, then winners claim USDC straight to their wallet.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Markets running now
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {assets.length > 0 ? `${assets.length} active` : '60s USDC'}
                </span>
              </div>

              {assets.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-xl bg-slate-50 dark:bg-white/[0.03] px-3 py-2.5"
                    >
                      <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        {asset.ticker}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {asset.name}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Trade live 60-second UP or DOWN rounds across supported tokenized equity and crypto pools directly inside the app.
                </p>
              )}

              <div className="pt-2">
                <a
                  href={appHref}
                  data-testid="landing-markets-launch"
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Trade live rounds</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-slate-200/80 dark:border-white/[0.06] py-16 sm:py-20"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="text-center space-y-2">
              <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                Common questions
              </h2>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div
                    key={item.question}
                    className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#111822] overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Final CTA */}
            <div className="pt-6 text-center space-y-3">
              <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                Make your call on the next round.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Fast 60-second rounds in USDC, settled on Base.
              </p>
              <div className="pt-2">
                <a
                  href={appHref}
                  data-testid="landing-footer-launch"
                  className="min-h-[48px] px-7 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Start Playing</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 dark:border-white/[0.06] py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <PredockLogo size={22} showBeta={false} />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Base mainnet beta. 18+ only. Stakes carry risk of loss.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
            <a
              href={appHref}
              className="hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer min-h-[44px]"
            >
              <span>Open App</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </a>
            <button
              type="button"
              onClick={() => setLegalPage('contracts')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer min-h-[44px]"
            >
              Contracts
            </button>
            <button
              type="button"
              onClick={() => setLegalPage('terms')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer min-h-[44px]"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setLegalPage('risk')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer min-h-[44px]"
            >
              Risk
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
