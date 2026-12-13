import { ArrowDown, ArrowUp, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import type { MarketAsset } from '../lib/assets';
import {
  BASESCAN_ADDRESS_BASE_URL,
  IS_MARKET_CONFIGURED,
  PREDICTION_MARKET_ADDRESS,
  USDC_ADDRESS,
} from '../lib/constants';
import { getAppEntryUrl } from '../lib/domainRouting';
import { LegalPage, type LegalPageType } from './LegalPage';

interface LandingPageProps {
  assets: MarketAsset[];
  onEnterLocalApp: () => void;
}

const HERO_IMAGE_SRC = '/src/assets/images/hero_predock_market_1797150870795.jpg';

export function LandingPage({ assets, onEnterLocalApp }: LandingPageProps) {
  const [heroImageError, setHeroImageError] = useState(false);
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);

  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'predock.xyz';
  const appTarget = getAppEntryUrl(hostname);
  const shortMarketAddress = IS_MARKET_CONFIGURED
    ? `${PREDICTION_MARKET_ADDRESS.slice(0, 6)}...${PREDICTION_MARKET_ADDRESS.slice(-4)}`
    : 'Configured in app';
  const shortUsdcAddress = `${USDC_ADDRESS.slice(0, 6)}...${USDC_ADDRESS.slice(-4)}`;

  if (legalPage) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] dark:bg-[#0B1117] flex flex-col">
        <LegalPage
          page={legalPage}
          onBack={() => setLegalPage(null)}
          onSwitchPage={(next) => setLegalPage(next)}
        />
      </div>
    );
  }

  const renderAppLink = (
    label: string,
    className: string,
    testId?: string,
  ) => {
    if (appTarget.external) {
      return (
        <a
          href={appTarget.href}
          data-testid={testId}
          className={className}
        >
          <span>{label}</span>
          <ArrowUpRight className="w-4 h-4 shrink-0" />
        </a>
      );
    }

    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onEnterLocalApp}
        className={className}
      >
        <span>{label}</span>
        <ArrowUpRight className="w-4 h-4 shrink-0" />
      </button>
    );
  };

  return (
    <div
      data-testid="landing-page"
      className="min-h-screen w-full bg-[#F4F6F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100"
    >
      {/* Top Bar: strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-[#F4F6F8]/90 dark:bg-[#0B1117]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect width="36" height="36" rx="9" fill="#0F172A" />
              <path d="M18 6.5L26.5 16H9.5L18 6.5Z" fill="#16A34A" />
              <path d="M18 29.5L26.5 20H9.5L18 29.5Z" fill="#E11D48" />
            </svg>
            <span className="font-display font-black tracking-tight text-lg">
              PREDOCK
            </span>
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
              href="#settlement"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Settlement
            </a>
            <a
              href="#limits"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Beta limits
            </a>
          </nav>

          {renderAppLink(
            'Launch App',
            'h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            'landing-nav-launch',
          )}
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-16 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center gap-6">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Base Mainnet Beta</span>
                <span aria-hidden="true">·</span>
                <span>60s Rounds</span>
                <span aria-hidden="true">·</span>
                <span>USDC</span>
              </div>

              <h1
                className="font-display font-black tracking-tight text-slate-900 dark:text-white leading-[1.05]"
                style={{
                  fontSize: 'clamp(2.25rem, 4.5vw, 3.75rem)',
                  textWrap: 'balance',
                }}
              >
                Predict the next 60 seconds on Base.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Pick UP or DOWN on live markets using USDC. Rounds stay open for 30 seconds, lock for 30 seconds, and settle automatically against on-chain pool prices.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                {renderAppLink(
                  'Open App',
                  'h-12 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  'landing-hero-launch',
                )}

                <a
                  href="#how-it-works"
                  className="h-12 px-4 inline-flex items-center text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Read the rules
                </a>
              </div>

              {/* Direction summary strip */}
              <div className="grid grid-cols-2 gap-3 pt-2 max-w-md">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 flex items-center gap-2.5">
                  <ArrowUp className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Pick UP
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Close &gt; Open
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3 flex items-center gap-2.5">
                  <ArrowDown className="w-4 h-4 text-rose-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Pick DOWN
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Close &lt; Open
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#0F172A] min-h-[280px] lg:min-h-[420px] flex items-end">
                {!heroImageError ? (
                  <img
                    src={HERO_IMAGE_SRC}
                    alt="PREDOCK 60-second Base prediction terminal"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageError(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#111822] to-[#0B1117]"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0B1117]/95 via-[#0B1117]/35 to-transparent"
                />

                <div className="relative z-10 w-full p-5 sm:p-6 grid grid-cols-3 gap-3 border-t border-white/10 bg-[#0B1117]/75 backdrop-blur-sm">
                  <div>
                    <div className="font-mono text-xs text-slate-400">00s - 30s</div>
                    <div className="font-display font-bold text-sm text-white mt-0.5">
                      Betting open
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs text-slate-400">30s - 60s</div>
                    <div className="font-display font-bold text-sm text-white mt-0.5">
                      Pool locked
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs text-slate-400">60s</div>
                    <div className="font-display font-bold text-sm text-emerald-400 mt-0.5">
                      TWAP settle
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works: 01, 02, 03 */}
        <section
          id="how-it-works"
          className="border-t border-slate-200/80 dark:border-white/[0.06] py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                How every 60-second round works
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                No order books or margin calls. Each round settles a single question cleanly in one minute.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-2.5">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  01. Pick a side
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Sign in with email for an instant Base wallet or connect an existing wallet. Choose UP or DOWN during the first 30 seconds.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-2.5">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  02. Pool odds update live
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  All stakes enter the round pot. Payout estimates update in real time as players take sides, with a 3% protocol fee on settled pools.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-2.5">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  03. Claim or refund
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Winners split the pot at 60 seconds. If price ends flat or only one side received stakes, 100% of your USDC refunds in full.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Markets & Beta Parameters */}
        <section
          id="markets"
          className="border-t border-slate-200/80 dark:border-white/[0.06] py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div id="settlement" className="lg:col-span-6 space-y-4">
              <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                On-chain pools &amp; TWAP settlement
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Live charts display spot activity from Base liquidity pools. Official round open and close prices are read from on-chain time-weighted average prices on Base mainnet.
              </p>

              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-5 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Configured markets</span>
                  <span className="font-mono tabular-nums">{assets.length}</span>
                </div>
                {assets.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.02] px-3 py-2.5"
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
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active markets appear directly inside app.predock.xyz as rounds open.
                  </p>
                )}
              </div>
            </div>

            <div id="limits" className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111822] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  Mainnet Beta Specifications
                </h2>

                <dl className="divide-y divide-slate-200/80 dark:divide-white/[0.06] text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Network</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                      Base Mainnet (8453)
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Currency</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right">
                      USDC ({shortUsdcAddress})
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Round cadence</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                      60s (30s open / 30s lock)
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Fee</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                      3% on two-sided pools
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Beta bet cap</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                      $1.00 USDC default
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Contract</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white text-right">
                      {IS_MARKET_CONFIGURED ? (
                        <a
                          href={`${BASESCAN_ADDRESS_BASE_URL}${PREDICTION_MARKET_ADDRESS}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          {shortMarketAddress}
                        </a>
                      ) : (
                        shortMarketAddress
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="pt-2">
                  {renderAppLink(
                    'Trade live on app.predock.xyz',
                    'w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer',
                    'landing-specs-launch',
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 dark:border-white/[0.06] py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="font-display font-black text-base text-slate-900 dark:text-white">
              PREDOCK
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mainnet beta on Base. 18+ only. Real USDC stakes are capped and carry risk of loss.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
            {renderAppLink(
              'app.predock.xyz',
              'hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer',
            )}
            <button
              type="button"
              onClick={() => setLegalPage('terms')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setLegalPage('risk')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Risk
            </button>
            {IS_MARKET_CONFIGURED && (
              <a
                href={`${BASESCAN_ADDRESS_BASE_URL}${PREDICTION_MARKET_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                BaseScan
              </a>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
