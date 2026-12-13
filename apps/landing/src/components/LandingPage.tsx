import { PredockLogo } from '@predock/brand';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Menu,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useMemo, useState } from 'react';
import { getAppUrl, type LandingMarketAsset } from '../lib/config';
import { LegalPage, type LegalPageType } from './LegalPage';

interface LandingPageProps {
  assets: LandingMarketAsset[];
}

const FAQ_ITEMS = [
  {
    question: 'What is PREDOCK?',
    answer:
      'PREDOCK is a fast prediction app on Base where you pick whether a tokenized stock price will finish Up or Down after 60 seconds using USDC.',
  },
  {
    question: 'Which stocks and assets can I predict?',
    answer:
      'You can trade 60-second rounds on popular tokenized stocks like Nvidia (NVDA) and Tesla (TSLA), with additional Base markets added directly in the app selector.',
  },
  {
    question: 'How fast does each round work?',
    answer:
      'Each round lasts 60 seconds. During the first 30 seconds you choose Up or Down and enter your USDC amount. For the final 30 seconds entries lock and you watch the live price until settlement at 60 seconds.',
  },
  {
    question: 'How much USDC do I need to start?',
    answer:
      'You can enter a round starting from $1 USDC. There is no leverage or borrowing, so the amount you enter is always the maximum you can lose.',
  },
  {
    question: 'What happens if the price stays flat or nobody enters the other side?',
    answer:
      'If the start and end prices are equal, or if every player picked the same direction, the round settles as a refund and 100% of your USDC stake is returned.',
  },
  {
    question: 'Do I need a crypto wallet before I start?',
    answer:
      'No. You can sign in with your email to get an instant Base wallet in seconds, or connect MetaMask, Coinbase Wallet, Rainbow, or any WalletConnect wallet.',
  },
  {
    question: 'How do payouts and withdrawals work?',
    answer:
      'Winning shares are settled on Base smart contracts right after the 60-second timer finishes. You can claim your USDC winnings straight to your wallet with one tap.',
  },
] as const;

const FEATURE_PILLS = [
  { icon: Clock, label: '60-second rounds' },
  { icon: Wallet, label: 'Start from $1 USDC' },
  { icon: Smartphone, label: 'Phone and desktop' },
  { icon: ShieldCheck, label: 'Capped stake risk' },
  { icon: CheckCircle2, label: 'Full refund on ties' },
  { icon: ArrowUpRight, label: 'Direct Base payouts' },
] as const;

const BASE_MARQUEE_ITEMS = [
  { ticker: 'BASE', name: 'Base Network', tag: 'Layer 2' },
  { ticker: 'NVDA', name: 'Nvidia Stock', tag: '60s Round' },
  { ticker: 'TSLA', name: 'Tesla Stock', tag: '60s Round' },
  { ticker: 'USDC', name: 'USD Coin', tag: 'From $1' },
  { ticker: 'ETH', name: 'Ethereum', tag: 'Base Gas' },
] as const;

function CoinOneIllustration() {
  return (
    <svg
      viewBox="0 0 240 190"
      className="w-44 sm:w-52 h-auto mx-auto drop-shadow-[0_18px_28px_rgba(0,0,0,0.6)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="coinFace" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="48%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id="coinRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      {/* Lower stacked discs */}
      <ellipse cx="120" cy="158" rx="66" ry="18" fill="#181B20" stroke="#2D333B" strokeWidth="1.5" />
      <ellipse cx="120" cy="144" rx="66" ry="18" fill="#1F242B" stroke="#363D47" strokeWidth="1.5" />
      <ellipse cx="120" cy="128" rx="66" ry="19" fill="#272D36" stroke="#475569" strokeWidth="1.5" />
      {/* Tilted top $1 coin */}
      <g transform="translate(120 78) rotate(-14)">
        <ellipse cx="0" cy="14" rx="68" ry="52" fill="url(#coinRim)" />
        <ellipse cx="0" cy="0" rx="68" ry="52" fill="url(#coinFace)" />
        <ellipse
          cx="0"
          cy="0"
          rx="57"
          ry="42"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="2"
          opacity="0.7"
        />
        <text
          x="0"
          y="15"
          textAnchor="middle"
          fill="#0B0F14"
          fontFamily="Outfit, sans-serif"
          fontWeight="900"
          fontSize="44"
          letterSpacing="-1.5"
        >
          $1
        </text>
      </g>
    </svg>
  );
}

function ClockDialIllustration() {
  return (
    <svg
      viewBox="0 0 220 190"
      className="w-40 sm:w-44 h-auto mx-auto"
      aria-hidden="true"
    >
      <g transform="translate(110 95)">
        {Array.from({ length: 48 }).map((_, idx) => {
          const angleDeg = idx * 7.5 - 90;
          const isGreen = idx >= 28 && idx <= 39;
          const isMajor = idx % 4 === 0;
          return (
            <line
              key={idx}
              x1="0"
              y1={isMajor ? -72 : -68}
              x2="0"
              y2="-58"
              transform={`rotate(${angleDeg})`}
              stroke={isGreen ? '#38F249' : '#3F444D'}
              strokeWidth={isGreen || isMajor ? '3' : '2'}
              strokeLinecap="round"
            />
          );
        })}
        <line
          x1="0"
          y1="0"
          x2="-26"
          y2="-14"
          stroke="#64748B"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <line
          x1="0"
          y1="0"
          x2="-42"
          y2="4"
          stroke="#38F249"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="0" cy="0" r="4" fill="#38F249" />
      </g>
    </svg>
  );
}

function ShieldProtectionIllustration() {
  return (
    <svg viewBox="0 0 260 170" className="w-56 sm:w-64 h-auto mx-auto" aria-hidden="true">
      <defs>
        <linearGradient id="shieldMetal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="50%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
        <linearGradient id="greenBand" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#15803D" stopOpacity="0.1" />
          <stop offset="25%" stopColor="#38F249" />
          <stop offset="75%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path
        d="M130 22 L182 40 V88 C182 122 157 146 130 156 C103 146 78 122 78 88 V40 Z"
        fill="url(#shieldMetal)"
        stroke="#94A3B8"
        strokeWidth="2"
      />
      <path
        d="M130 34 L170 48 V87 C170 115 150 135 130 143 C110 135 90 115 90 87 V48 Z"
        fill="#1E242D"
      />
      <path
        d="M18 46 Q130 108 242 46"
        fill="none"
        stroke="url(#greenBand)"
        strokeWidth="12"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LinkContractsIllustration() {
  return (
    <svg viewBox="0 0 280 150" className="w-60 sm:w-64 h-auto mx-auto" aria-hidden="true">
      <defs>
        <linearGradient id="linkMetal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="45%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
      </defs>
      <path
        d="M8 52 C42 52 54 78 82 78"
        fill="none"
        stroke="#38F249"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M198 78 C226 78 238 98 272 98"
        fill="none"
        stroke="#22C55E"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <rect
        x="74"
        y="34"
        width="132"
        height="82"
        rx="22"
        fill="none"
        stroke="url(#linkMetal)"
        strokeWidth="18"
      />
      <line x1="126" y1="36" x2="152" y2="114" stroke="url(#linkMetal)" strokeWidth="14" />
      <circle cx="90" cy="48" r="3" fill="#0F172A" />
      <circle cx="190" cy="102" r="3" fill="#0F172A" />
    </svg>
  );
}

function InteractiveRoundCard({ appHref }: { appHref: string }) {
  const [amount, setAmount] = useState<1 | 5 | 10>(1);
  const [side, setSide] = useState<'up' | 'down'>('up');
  const payout = (amount * 1.94).toFixed(2);
  const isUp = side === 'up';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.45 }}
      className="rounded-[28px] bg-[#141517] border border-white/[0.06] p-5 sm:p-8 flex flex-col items-center gap-6"
    >
      {/* Chart stage inspired by screenshot */}
      <div className="relative w-full max-w-xl rounded-2xl bg-[#0D0E10] border border-white/[0.05] p-4 sm:p-5 overflow-hidden">
        <div className="flex items-center justify-between text-xs mb-3">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-white">NVDA</span>
            <span className="text-slate-500 font-mono">60s round</span>
          </div>
          <span className="font-mono font-semibold text-white tabular-nums">
            $151.46
          </span>
        </div>

        <div className="relative h-36 sm:h-44 w-full">
          <svg
            viewBox="0 0 420 150"
            className="w-full h-full overflow-visible"
            role="img"
            aria-label="Interactive 60-second price prediction preview"
          >
            <defs>
              <linearGradient id="heroCurveFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isUp ? '#38F249' : '#FB7185'}
                  stopOpacity="0.22"
                />
                <stop
                  offset="100%"
                  stopColor={isUp ? '#38F249' : '#FB7185'}
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>

            <line
              x1="0"
              y1="82"
              x2="420"
              y2="82"
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="4 4"
            />
            <line
              x1="286"
              y1="0"
              x2="286"
              y2="150"
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="3 3"
            />

            <path
              d={
                isUp
                  ? 'M0 105 C40 90, 70 112, 110 96 C150 78, 175 94, 210 74 C240 58, 255 66, 286 42 L286 146 L0 146 Z'
                  : 'M0 58 C45 72, 75 50, 115 68 C155 86, 178 72, 212 92 C242 108, 258 98, 286 118 L286 146 L0 146 Z'
              }
              fill="url(#heroCurveFill)"
            />
            <path
              d={
                isUp
                  ? 'M0 105 C40 90, 70 112, 110 96 C150 78, 175 94, 210 74 C240 58, 255 66, 286 42'
                  : 'M0 58 C45 72, 75 50, 115 68 C155 86, 178 72, 212 92 C242 108, 258 98, 286 118'
              }
              fill="none"
              stroke={isUp ? '#38F249' : '#FB7185'}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="196" cy="82" r="4.5" fill="#FFFFFF" />
            <circle
              cx="286"
              cy={isUp ? 42 : 118}
              r="5"
              fill={isUp ? '#38F249' : '#FB7185'}
            />
          </svg>

          {/* Entry price marker pill */}
          <div
            className={`absolute left-[38%] top-[28%] -translate-x-1/2 rounded-full px-3 py-1 text-xs font-mono font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors ${
              isUp
                ? 'bg-[#38F249] text-[#051408]'
                : 'bg-rose-500 text-white'
            }`}
          >
            <span>${amount}.00</span>
            {isUp ? (
              <ArrowUp className="w-3.5 h-3.5" />
            ) : (
              <ArrowDown className="w-3.5 h-3.5" />
            )}
          </div>
        </div>

        {/* Amount + Side interactive pickers */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {([1, 5, 10] as const).map((preset) => {
            const active = amount === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className={`min-h-[38px] px-3.5 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#08090A]'
                    : 'bg-[#1D1F23] text-slate-300 hover:bg-[#272A30]'
                }`}
              >
                ${preset}.00
              </button>
            );
          })}

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1D1F23]">
            <button
              type="button"
              onClick={() => setSide('up')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                side === 'up'
                  ? 'bg-[#38F249] text-[#051408]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Up
            </button>
            <button
              type="button"
              onClick={() => setSide('down')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                side === 'down'
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Down
            </button>
          </div>
        </div>

        <div className="mt-3 text-center text-xs text-slate-400 font-mono tabular-nums">
          Example payout: ~${payout} USDC on a 60s round
        </div>
      </div>

      <div className="text-center max-w-lg space-y-2">
        <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-white">
          You choose the{' '}
          <span className="text-[#38F249]">amount and direction</span>
        </h3>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
          Start with as little as $1 in USDC on clear 60-second rounds. No complex order books or leverage to manage.
        </p>
        <div className="pt-2">
          <a
            href={appHref}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#38F249] hover:text-[#68F875] transition-colors whitespace-nowrap"
          >
            <span>Try a $1 round</span>
            <ChevronRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    </motion.div>
  );
}

export function LandingPage({ assets }: LandingPageProps) {
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const appHref = getAppUrl();

  const marqueeItems = useMemo(() => {
    const merged: Array<{ ticker: string; name: string; tag: string }> = [
      ...BASE_MARQUEE_ITEMS,
    ];
    const seen = new Set(merged.map((item) => item.ticker.toUpperCase()));
    for (const asset of assets) {
      const key = asset.ticker.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({
        ticker: asset.ticker,
        name: asset.name,
        tag: 'Live Market',
      });
    }
    return merged;
  }, [assets]);

  if (legalPage) {
    return (
      <div className="min-h-screen bg-[#08090A] flex flex-col">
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
    <MotionConfig reducedMotion="user">
      <div
        data-testid="landing-page"
        className="min-h-screen w-full bg-[#08090A] text-white overflow-x-hidden"
      >
        {/* Transparent Top Bar (strict 3-zone contract, no solid bar) */}
        <header className="relative z-40 w-full bg-transparent">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-8">
            <a href="/" className="inline-flex items-center whitespace-nowrap shrink-0">
              <PredockLogo size={26} showBeta={false} />
            </a>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
            >
              <a
                href="#features"
                className="hover:text-[#38F249] transition-colors whitespace-nowrap shrink-0"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[#38F249] transition-colors whitespace-nowrap shrink-0"
              >
                How it works
              </a>
              <a
                href="#faq"
                className="hover:text-[#38F249] transition-colors whitespace-nowrap shrink-0"
              >
                FAQ
              </a>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={appHref}
                data-testid="landing-nav-launch"
                className="min-h-[40px] px-4 sm:px-5 rounded-xl bg-[#38F249] hover:bg-[#55F664] text-[#051408] font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start playing
              </a>

              <button
                type="button"
                aria-label="Open menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="md:hidden w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden mx-4 mb-2 rounded-2xl bg-[#141517] border border-white/[0.08] p-4 flex flex-col gap-1">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-slate-200 hover:bg-white/[0.06]"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-slate-200 hover:bg-white/[0.06]"
              >
                How it works
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-slate-200 hover:bg-white/[0.06]"
              >
                FAQ
              </a>
              <div className="pt-2 mt-1 border-t border-white/[0.06] flex items-center gap-4 px-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLegalPage('contracts');
                  }}
                  className="min-h-[40px] text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
                >
                  Contracts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLegalPage('terms');
                  }}
                  className="min-h-[40px] text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
                >
                  Terms
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLegalPage('risk');
                  }}
                  className="min-h-[40px] text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
                >
                  Risk
                </button>
              </div>
            </div>
          )}
        </header>

        <main>
          {/* Centered Hero (NO top kicker, NO glow blur, REAL app screenshot) */}
          <section className="pt-6 sm:pt-12 pb-10 sm:pb-14 px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="max-w-4xl mx-auto flex flex-col items-center text-center"
            >
              <h1
                className="font-display font-extrabold tracking-tight text-white leading-[1.06] max-w-3xl"
                style={{
                  fontSize: 'clamp(2.25rem, 5vw, 3.9rem)',
                  textWrap: 'balance',
                }}
              >
                Predict{' '}
                <span className="text-[#38F249]">Tokenized Stock Position</span>{' '}
                with USDC
              </h1>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Pick Up or Down on stocks like Nvidia and Tesla over 60-second rounds. Start with $1 USDC and collect payouts straight to your Base wallet.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={appHref}
                  data-testid="landing-hero-launch"
                  className="min-h-[48px] px-7 rounded-xl bg-[#38F249] hover:bg-[#55F664] text-[#051408] font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Start for $1</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </a>

                <a
                  href="#features"
                  className="min-h-[48px] px-5 rounded-xl bg-[#141517] hover:bg-[#1E2024] border border-white/[0.08] text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Learn more</span>
                  <ChevronRight className="w-4 h-4 text-[#38F249]" />
                </a>
              </div>

              {/* Real App Screenshot Preview */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.12 }}
                className="mt-9 sm:mt-11 w-full max-w-[330px] sm:max-w-[360px] mx-auto"
              >
                <div className="rounded-[34px] border border-white/12 bg-[#141517] p-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
                  <div className="rounded-[26px] overflow-hidden bg-white">
                    {!heroImgFailed ? (
                      <img
                        src="/predock-app-screen.jpg"
                        alt="Real screenshot of the PREDOCK app showing live NVDAc price chart, 60-second countdown timer, Up and Down buttons, and USDC stake controls"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="w-full h-auto block object-cover"
                      />
                    ) : (
                      <div className="aspect-[9/16] bg-[#111317] flex flex-col items-center justify-center p-6 text-center gap-3">
                        <PredockLogo size={32} showBeta={false} />
                        <p className="text-xs text-slate-400">
                          PREDOCK 60-second USDC rounds on Base
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>

              <a
                href="#markets-marquee"
                aria-label="Scroll down to explore supported markets and features"
                className="mt-7 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#38F249] transition-colors min-h-[44px] px-3"
              >
                <span>Scroll to explore</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </a>
            </motion.div>
          </section>

          {/* Under-Hero Marquee (Base, NVDA, TSLA, USDC + live configured markets) */}
          <section
            id="markets-marquee"
            aria-label="Supported assets and network"
            className="border-y border-white/[0.06] bg-[#0D0E10] py-4 overflow-hidden"
          >
            <div className="animate-predock-marquee">
              {[0, 1].map((dup) => (
                <div
                  key={dup}
                  aria-hidden={dup === 1}
                  className="flex items-center gap-4 pr-4 shrink-0"
                >
                  {marqueeItems.map((item) => (
                    <div
                      key={`${dup}-${item.ticker}`}
                      className="rounded-xl bg-[#141517] border border-white/[0.06] px-4 py-2.5 flex items-center gap-3 shrink-0"
                    >
                      <span className="font-display font-bold text-sm text-white whitespace-nowrap">
                        {item.ticker}
                      </span>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {item.name}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#38F249] whitespace-nowrap">
                        {item.tag}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>

          {/* 2x3 Feature Chips + Centered Value Statement */}
          <section id="features" className="py-12 sm:py-16 px-4 sm:px-6">
            <div className="max-w-4xl mx-auto flex flex-col items-center gap-10">
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                {FEATURE_PILLS.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.label}
                      className="rounded-2xl bg-[#141517] border border-white/[0.06] px-5 py-4 flex items-center justify-center gap-2.5"
                    >
                      <Icon className="w-4 h-4 text-[#38F249] shrink-0" />
                      <span className="text-sm font-semibold text-white whitespace-nowrap">
                        {feat.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="text-center space-y-3 max-w-2xl">
                <h2
                  className="font-display font-extrabold tracking-tight text-white leading-[1.1]"
                  style={{ fontSize: 'clamp(1.75rem, 3.8vw, 2.75rem)', textWrap: 'balance' }}
                >
                  Simple predictions,{' '}
                  <span className="text-[#38F249]">built for speed</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-400">
                  No charts to manage, no leverage, and no confusing broker terms. Pick Up or Down in seconds.
                </p>
                <div className="pt-2">
                  <a
                    href={appHref}
                    className="min-h-[46px] px-7 rounded-xl bg-[#38F249] hover:bg-[#55F664] text-[#051408] font-display font-bold text-sm inline-flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open PREDOCK
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Choice Card + Bento Feature Cards (matching reference screenshots) */}
          <section id="how-it-works" className="pb-14 sm:pb-20 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto space-y-5">
              {/* Interactive Round Preview Card */}
              <InteractiveRoundCard appHref={appHref} />

              {/* Stacked Cards Payout Card (matching Screenshot cc4c06b8) */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45 }}
                className="rounded-[28px] bg-[#141517] border border-white/[0.06] px-5 py-9 sm:p-10 text-center flex flex-col items-center gap-7"
              >
                <div className="space-y-2 max-w-md">
                  <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-white leading-tight">
                    <span className="text-[#38F249]">Fast USDC payouts</span>
                    <br />
                    straight to your wallet
                  </h3>
                  <p className="text-sm text-slate-400">
                    When a 60-second round settles, claim your USDC directly on Base with zero delays.
                  </p>
                </div>

                {/* Stacked Dark Deck Illustration */}
                <div className="w-full max-w-[300px] sm:max-w-[340px] flex flex-col items-center -space-y-4">
                  <div className="w-[74%] rounded-2xl bg-[#1A1C20] border border-white/[0.07] py-3 px-4 flex items-center justify-center gap-2 opacity-60">
                    <span className="font-display font-bold text-xs text-slate-300">TSLA</span>
                    <span className="text-[11px] text-slate-500">Tokenized Stock</span>
                  </div>
                  <div className="w-[82%] rounded-2xl bg-[#1D2025] border border-white/[0.08] py-3.5 px-4 flex items-center justify-center gap-2 opacity-75">
                    <span className="font-display font-bold text-sm text-slate-200">NVDA</span>
                    <span className="text-xs text-slate-400">Tokenized Stock</span>
                  </div>
                  <div className="w-[90%] rounded-2xl bg-[#202329] border border-white/[0.09] py-4 px-5 flex items-center justify-center gap-2 opacity-90">
                    <span className="font-display font-bold text-sm text-white">ETH</span>
                    <span className="text-xs text-slate-400">Base Network</span>
                  </div>
                  <div className="w-full rounded-2xl bg-[#111316] border border-[#38F249]/35 py-5 px-6 flex items-center justify-center gap-3 shadow-2xl">
                    <span className="w-7 h-7 rounded-full bg-[#38F249] text-[#051408] font-display font-black text-sm flex items-center justify-center shrink-0">
                      $
                    </span>
                    <div className="text-left">
                      <div className="font-display font-extrabold text-lg text-white leading-none">
                        USDC
                      </div>
                      <div className="text-[11px] font-mono text-[#38F249] mt-0.5">
                        Base Mainnet
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* 2-Column Bento Row: Start with $1 + 60s Speed (matching Screenshot 56813dcc) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45 }}
                  className="rounded-[28px] bg-[#141517] border border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-1">
                    <h3 className="font-display font-extrabold text-2xl text-white">
                      Start with just $1
                    </h3>
                    <p className="text-sm sm:text-base text-slate-400">
                      enter your first round in seconds
                    </p>
                  </div>
                  <CoinOneIllustration />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45, delay: 0.06 }}
                  className="rounded-[28px] bg-[#141517] border border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-1">
                    <h3 className="font-display font-extrabold text-2xl text-white">
                      60-second rounds
                    </h3>
                    <p className="text-sm sm:text-base text-slate-400">
                      30s to pick a side, 30s to settle
                    </p>
                  </div>
                  <ClockDialIllustration />
                </motion.div>
              </div>

              {/* 2-Column Bento Row: Risk Protection + Verified Contracts (matching Screenshot 02e38717) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45 }}
                  className="rounded-[28px] bg-[#141517] border border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-1.5">
                    <h3 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                      Capped stake protection
                    </h3>
                    <p className="text-sm text-slate-400">
                      you only risk the amount you enter
                    </p>
                  </div>
                  <ShieldProtectionIllustration />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45, delay: 0.06 }}
                  className="rounded-[28px] bg-[#141517] border border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-2">
                    <h3 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                      Settled on Base smart contracts
                    </h3>
                    <button
                      type="button"
                      onClick={() => setLegalPage('contracts')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#38F249] hover:text-[#68F875] cursor-pointer"
                    >
                      <span>See contract details</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <LinkContractsIllustration />
                </motion.div>
              </div>

              {/* Mobile & Desktop Showcase Card (matching Screenshot b4d3dec6) */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45 }}
                className="rounded-[28px] bg-[#141517] border border-white/[0.06] p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
              >
                <div className="md:col-span-7 text-center md:text-left space-y-4">
                  <h3
                    className="font-display font-extrabold tracking-tight text-white leading-[1.08]"
                    style={{ fontSize: 'clamp(1.75rem, 3.4vw, 2.5rem)', textWrap: 'balance' }}
                  >
                    Built for <span className="text-[#38F249]">phone and desktop</span>
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg mx-auto md:mx-0">
                    Sign in with your email for an instant Base wallet, or connect MetaMask, Coinbase Wallet, or Rainbow. Switch between live markets in one tap.
                  </p>
                  <div className="pt-1">
                    <a
                      href={appHref}
                      data-testid="landing-markets-launch"
                      className="min-h-[48px] px-7 rounded-xl bg-[#38F249] hover:bg-[#55F664] text-[#051408] font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Start playing now</span>
                      <ArrowUpRight className="w-4 h-4 shrink-0" />
                    </a>
                  </div>
                </div>

                <div className="md:col-span-5 flex justify-center">
                  <div className="w-full max-w-[230px] rounded-[28px] border border-white/12 bg-[#0D0E10] p-2 shadow-xl">
                    <div className="rounded-[20px] overflow-hidden bg-white">
                      {!heroImgFailed ? (
                        <img
                          src="/predock-app-screen.jpg"
                          alt="PREDOCK mobile view"
                          referrerPolicy="no-referrer"
                          className="w-full h-auto block object-cover"
                        />
                      ) : (
                        <div className="aspect-[9/16] bg-[#111317] flex items-center justify-center">
                          <PredockLogo size={26} showBeta={false} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* Expanded Common Questions */}
          <section id="faq" className="border-t border-white/[0.06] py-14 sm:py-20 px-4 sm:px-6">
            <div className="max-w-3xl mx-auto space-y-8">
              <div className="text-center space-y-2">
                <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-white">
                  Common <span className="text-[#38F249]">questions</span>
                </h2>
                <p className="text-sm text-slate-400">
                  Clear answers before you enter your first round.
                </p>
              </div>

              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div
                      key={item.question}
                      className="rounded-2xl border border-white/[0.07] bg-[#141517] overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenFaqIdx(open ? null : idx)}
                        className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-white/[0.02] transition-colors"
                      >
                        <span className="font-display font-bold text-sm sm:text-base text-white">
                          {item.question}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#38F249] shrink-0 transition-transform duration-150 ${
                            open ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {open && (
                        <div className="px-5 pb-4 text-sm text-slate-300 leading-relaxed">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Final CTA */}
              <div className="pt-8 text-center space-y-4">
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-white">
                  Ready for the next 60 seconds?
                </h2>
                <p className="text-sm text-slate-400">
                  Start predicting tokenized stock prices with $1 USDC on Base.
                </p>
                <div className="pt-1">
                  <a
                    href={appHref}
                    data-testid="landing-footer-launch"
                    className="min-h-[48px] px-8 rounded-xl bg-[#38F249] hover:bg-[#55F664] text-[#051408] font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Start playing</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* Centered Footer with small Contracts · Terms · Risk at bottom center */}
        <footer className="border-t border-white/[0.06] py-10 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto flex flex-col items-center text-center gap-4">
            <PredockLogo size={22} showBeta={false} />
            <p className="text-xs text-slate-400">
              Base mainnet beta. 18+ only. Stakes carry risk of loss.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-400">
              <button
                type="button"
                onClick={() => setLegalPage('contracts')}
                className="hover:text-white transition-colors cursor-pointer min-h-[40px] px-1"
              >
                Contracts
              </button>
              <button
                type="button"
                onClick={() => setLegalPage('terms')}
                className="hover:text-white transition-colors cursor-pointer min-h-[40px] px-1"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => setLegalPage('risk')}
                className="hover:text-white transition-colors cursor-pointer min-h-[40px] px-1"
              >
                Risk
              </button>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
