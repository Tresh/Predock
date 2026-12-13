import { PredockLogo } from '@predock/brand';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
  Menu,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useMemo, useState } from 'react';
import { getAppUrl, type LandingMarketAsset } from '../lib/config';
import { LegalPage, type LegalPageType } from './LegalPage';

interface LandingPageProps {
  assets: LandingMarketAsset[];
  isDark: boolean;
  onToggleTheme: () => void;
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
      'Rounds start on a shared 2-minute clock. During the first 60 seconds you choose Up or Down and enter your USDC amount. For the next 60 seconds entries lock while you watch the live price until settlement. Quiet markets wake automatically when you open them.',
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

const CORE_HIGHLIGHTS = [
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

function LaptopMockup({
  src,
  alt,
  maxWidthClass = 'max-w-[760px]',
}: {
  src: string;
  alt: string;
  maxWidthClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`w-full ${maxWidthClass} mx-auto select-none`}>
      {/* Laptop Lid & Display */}
      <div className="rounded-t-[20px] sm:rounded-t-[26px] bg-[#141517] border border-slate-300/80 dark:border-white/12 p-2 sm:p-3 shadow-[0_24px_64px_rgba(0,0,0,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.75)]">
        <div className="flex justify-center pb-1.5 sm:pb-2">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-600/80 dark:bg-white/20" />
        </div>
        <div className="rounded-xl sm:rounded-2xl overflow-hidden bg-[#F4F6F8] dark:bg-[#08090A] border border-black/10 dark:border-white/[0.06]">
          {!imgFailed ? (
            <img
              src={src}
              alt={alt}
              onError={() => setImgFailed(true)}
              className="w-full h-auto block object-cover"
            />
          ) : (
            <div className="aspect-[16/10] flex flex-col items-center justify-center p-6 text-center gap-3">
              <PredockLogo size={32} showBeta={false} />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PREDOCK 60-second USDC rounds on Base
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Laptop Base Hinge & Lip */}
      <div className="relative mx-auto w-[104%] -ml-[2%] h-3 sm:h-4 rounded-b-xl bg-gradient-to-b from-slate-300 to-slate-400 dark:from-[#26282D] dark:to-[#18191D] border-t border-white/40 dark:border-white/10 shadow-lg flex items-start justify-center">
        <span className="w-16 sm:w-24 h-1 rounded-b-md bg-slate-400/90 dark:bg-[#101114]" />
      </div>
    </div>
  );
}

function PhoneMockup({
  src,
  alt,
  maxWidthClass = 'max-w-[300px]',
}: {
  src: string;
  alt: string;
  maxWidthClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`w-full ${maxWidthClass} mx-auto select-none`}>
      <div className="rounded-[34px] border border-slate-300/90 dark:border-white/12 bg-[#141517] p-2.5 shadow-[0_22px_54px_rgba(0,0,0,0.2)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div className="rounded-[25px] overflow-hidden bg-[#F4F6F8] dark:bg-[#08090A] relative">
          {!imgFailed ? (
            <img
              src={src}
              alt={alt}
              onError={() => setImgFailed(true)}
              className="w-full h-auto block object-cover"
            />
          ) : (
            <div className="aspect-[9/16] flex flex-col items-center justify-center p-6 text-center gap-3">
              <PredockLogo size={28} showBeta={false} />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PREDOCK mobile view
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PredockTokenIllustration() {
  return (
    <div className="w-full max-w-[260px] mx-auto py-2 flex flex-col items-center gap-3" aria-hidden="true">
      <div className="relative w-32 h-32 rounded-3xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-[#1D1F24] dark:to-[#0D0E10] border border-slate-300/80 dark:border-white/10 shadow-lg flex flex-col items-center justify-center gap-1">
        <div className="flex items-center gap-1">
          <ArrowUp className="w-3.5 h-3.5 text-[#22C55E] stroke-[2.75]" />
          <ArrowDown className="w-3.5 h-3.5 text-[#EF4444] stroke-[2.75]" />
        </div>
        <span className="font-mono font-extrabold text-4xl tracking-tight text-slate-900 dark:text-white leading-none tabular-nums">
          $1
        </span>
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-green-600 dark:text-[#22C55E]">
          USDC Min
        </span>
      </div>
      <div className="w-36 h-2 rounded-full bg-slate-200 dark:bg-white/[0.06]" />
    </div>
  );
}

function SplitRoundTimelineIllustration() {
  return (
    <div
      className="w-full max-w-md mx-auto rounded-2xl bg-[#F8FAFC] dark:bg-[#0D0E10] border border-slate-200/80 dark:border-white/[0.06] p-4 sm:p-5 flex flex-col gap-4"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between text-xs font-mono">
        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
          ROUND #418
        </span>
        <span className="font-bold text-green-600 dark:text-[#22C55E] tabular-nums">
          00:42 LEFT
        </span>
      </div>

      {/* Dual-phase 60s open / 60s lock & settle timeline bar */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1.5 h-3">
          <div className="rounded-l-full bg-[#22C55E]" />
          <div className="rounded-r-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden flex">
            <div className="w-1/2 bg-[#EF4444]/85" />
          </div>
        </div>
        <div className="grid grid-cols-2 text-[11px] font-mono">
          <div className="text-left text-green-700 dark:text-[#22C55E] font-semibold">
            00s to 60s · Open
          </div>
          <div className="text-right text-slate-500 dark:text-slate-400 font-semibold">
            60s to 120s · Lock &amp; Settle
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
        <div className="rounded-xl bg-white dark:bg-[#141517] border border-slate-200/70 dark:border-white/[0.05] py-2 px-2">
          <div className="text-[10px] text-slate-400 uppercase">Step 1</div>
          <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">Pick Side</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#141517] border border-slate-200/70 dark:border-white/[0.05] py-2 px-2">
          <div className="text-[10px] text-slate-400 uppercase">Step 2</div>
          <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">Price Locks</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#141517] border border-green-500/30 py-2 px-2">
          <div className="text-[10px] text-green-600 dark:text-[#22C55E] uppercase">120s</div>
          <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">Claim USDC</div>
        </div>
      </div>
    </div>
  );
}

function CappedPayoffIllustration() {
  return (
    <div
      className="w-full max-w-md mx-auto rounded-2xl bg-[#F8FAFC] dark:bg-[#0D0E10] border border-slate-200/80 dark:border-white/[0.06] p-4 sm:p-5 space-y-2.5"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#141517] border border-slate-200/70 dark:border-white/[0.05] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <ArrowUp className="w-4 h-4 text-[#22C55E]" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Correct Direction
          </span>
        </div>
        <span className="font-mono text-xs font-bold text-green-600 dark:text-[#22C55E] tabular-nums">
          Share Win Pool
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#141517] border border-slate-200/70 dark:border-white/[0.05] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Flat Price / Tie
          </span>
        </div>
        <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
          100% Refunded
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#141517] border border-red-500/25 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#EF4444]" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Max Downside
          </span>
        </div>
        <span className="font-mono text-xs font-bold text-[#EF4444] tabular-nums">
          Capped at Stake
        </span>
      </div>
    </div>
  );
}

function BaseSettlementConduitIllustration() {
  return (
    <div className="w-full max-w-[290px] mx-auto py-3 flex items-center justify-between gap-2" aria-hidden="true">
      <div className="rounded-2xl bg-[#F8FAFC] dark:bg-[#0D0E10] border border-slate-200 dark:border-white/[0.08] px-3.5 py-3 text-left shrink-0">
        <div className="text-[10px] font-mono text-slate-400 uppercase">Self-Custody</div>
        <div className="font-display font-bold text-xs text-slate-900 dark:text-white mt-0.5">
          Your Wallet
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center gap-1 min-w-[44px]">
        <div className="w-full h-1 rounded-full bg-gradient-to-r from-slate-300 via-[#22C55E] to-slate-300 dark:from-white/15 dark:via-[#22C55E] dark:to-white/15" />
        <span className="font-mono text-[10px] font-bold text-green-600 dark:text-[#22C55E] whitespace-nowrap">
          8453
        </span>
      </div>

      <div className="rounded-2xl bg-[#F8FAFC] dark:bg-[#0D0E10] border border-green-500/35 px-3.5 py-3 text-left shrink-0">
        <div className="text-[10px] font-mono text-green-600 dark:text-[#22C55E] uppercase">
          Verified
        </div>
        <div className="font-display font-bold text-xs text-slate-900 dark:text-white mt-0.5">
          Base Pool
        </div>
      </div>
    </div>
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
      className="rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-5 sm:p-8 flex flex-col items-center gap-6"
    >
      <div className="relative w-full max-w-xl rounded-2xl bg-[#F8FAFC] dark:bg-[#0D0E10] border border-slate-200/80 dark:border-white/[0.05] p-4 sm:p-5 overflow-hidden">
        <div className="flex items-center justify-between text-xs mb-3">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-slate-900 dark:text-white">
              NVDA
            </span>
            <span className="text-slate-500 font-mono">60s round</span>
          </div>
          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            $128.20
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
                  stopColor={isUp ? '#22C55E' : '#EF4444'}
                  stopOpacity="0.22"
                />
                <stop
                  offset="100%"
                  stopColor={isUp ? '#22C55E' : '#EF4444'}
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>

            <line
              x1="0"
              y1="82"
              x2="420"
              y2="82"
              stroke="currentColor"
              className="text-slate-300 dark:text-white/15"
              strokeDasharray="4 4"
            />
            <line
              x1="286"
              y1="0"
              x2="286"
              y2="150"
              stroke="currentColor"
              className="text-slate-300 dark:text-white/20"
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
              stroke={isUp ? '#22C55E' : '#EF4444'}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="196" cy="82" r="4.5" fill="currentColor" className="text-slate-900 dark:text-white" />
            <circle
              cx="286"
              cy={isUp ? 42 : 118}
              r="5"
              fill={isUp ? '#22C55E' : '#EF4444'}
            />
          </svg>

          <div
            className={`absolute left-[38%] top-[28%] -translate-x-1/2 rounded-full px-3 py-1 text-xs font-mono font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors ${
              isUp ? 'bg-[#22C55E] text-[#04150B]' : 'bg-[#EF4444] text-white'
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
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-[#08090A]'
                    : 'bg-white dark:bg-[#1D1F23] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-transparent hover:bg-slate-100 dark:hover:bg-[#272A30]'
                }`}
              >
                ${preset}.00
              </button>
            );
          })}

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-[#1D1F23]">
            <button
              type="button"
              onClick={() => setSide('up')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                side === 'up'
                  ? 'bg-[#22C55E] text-[#04150B]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Up
            </button>
            <button
              type="button"
              onClick={() => setSide('down')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                side === 'down'
                  ? 'bg-[#EF4444] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Down
            </button>
          </div>
        </div>

        <div className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Example payout: ~${payout} USDC on a 60s round
        </div>
      </div>

      <div className="text-center max-w-lg space-y-2">
        <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
          You choose the{' '}
          <span className="text-green-600 dark:text-[#22C55E]">
            amount and direction
          </span>
        </h3>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          Start with as little as $1 in USDC on clear 60-second rounds. No complex order books or leverage to manage.
        </p>
        <div className="pt-2">
          <a
            href={appHref}
            className="inline-flex items-center gap-1 text-sm font-semibold text-green-600 hover:text-green-500 dark:text-[#22C55E] dark:hover:text-[#4ADE80] transition-colors whitespace-nowrap"
          >
            <span>Try a $1 round</span>
            <ChevronRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    </motion.div>
  );
}

export function LandingPage({
  assets,
  isDark,
  onToggleTheme,
}: LandingPageProps) {
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const appHref = getAppUrl();

  const desktopScreenshot = isDark
    ? '/predock-desktop-dark.jpg'
    : '/predock-desktop-light.jpg';
  const mobileScreenshot = isDark
    ? '/predock-mobile-dark.jpg'
    : '/predock-mobile-light.jpg';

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
      <div className="min-h-screen bg-[#F4F6F8] dark:bg-[#08090A] flex flex-col">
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
        className="min-h-screen w-full bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-white overflow-x-hidden transition-colors duration-200"
      >
        {/* Transparent Header (3 clean zones, no solid bar) */}
        <header className="relative z-40 w-full bg-transparent">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-6">
            <a href="/" className="inline-flex items-center whitespace-nowrap shrink-0">
              <PredockLogo size={26} showBeta={false} />
            </a>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              <a
                href="#features"
                className="hover:text-green-600 dark:hover:text-[#22C55E] transition-colors whitespace-nowrap shrink-0"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="hover:text-green-600 dark:hover:text-[#22C55E] transition-colors whitespace-nowrap shrink-0"
              >
                How it works
              </a>
              <a
                href="#faq"
                className="hover:text-green-600 dark:hover:text-[#22C55E] transition-colors whitespace-nowrap shrink-0"
              >
                FAQ
              </a>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="landing-theme-toggle"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="w-10 h-10 rounded-xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/10 text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <a
                href={appHref}
                data-testid="landing-nav-launch"
                className="min-h-[40px] px-4 sm:px-5 rounded-xl bg-[#22C55E] hover:bg-[#36D36F] text-[#04150B] font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start playing
              </a>

              <button
                type="button"
                aria-label="Open menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="md:hidden w-10 h-10 rounded-xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="md:hidden mx-4 mb-2 rounded-2xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/[0.08] p-4 flex flex-col gap-1 shadow-lg">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                How it works
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                FAQ
              </a>
              <div className="pt-2 mt-1 border-t border-slate-200 dark:border-white/[0.06] flex items-center gap-4 px-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLegalPage('contracts');
                  }}
                  className="min-h-[40px] text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Contracts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLegalPage('terms');
                  }}
                  className="min-h-[40px] text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Terms
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLegalPage('risk');
                  }}
                  className="min-h-[40px] text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Risk
                </button>
              </div>
            </div>
          )}
        </header>

        <main>
          {/* Centered Hero: Laptop Mockup on Desktop, Phone Mockup on Mobile */}
          <section className="pt-6 sm:pt-12 pb-10 sm:pb-14 px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="max-w-5xl mx-auto flex flex-col items-center text-center"
            >
              <h1
                className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.06] max-w-3xl"
                style={{
                  fontSize: 'clamp(2.25rem, 5vw, 3.9rem)',
                  textWrap: 'balance',
                }}
              >
                Predict{' '}
                <span className="text-green-600 dark:text-[#22C55E]">
                  Tokenized Stock Position
                </span>{' '}
                with USDC
              </h1>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Pick Up or Down on stocks like Nvidia and Tesla over 60-second rounds. Start with $1 USDC and collect payouts straight to your Base wallet.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={appHref}
                  data-testid="landing-hero-launch"
                  className="min-h-[48px] px-7 rounded-xl bg-[#22C55E] hover:bg-[#36D36F] text-[#04150B] font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Start for $1</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </a>

                <a
                  href="#features"
                  className="min-h-[48px] px-5 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1E2024] border border-slate-200 dark:border-white/[0.08] text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Learn more</span>
                  <ChevronRight className="w-4 h-4 text-green-600 dark:text-[#22C55E]" />
                </a>
              </div>

              {/* Laptop Mockup on Desktop / Phone Mockup on Mobile — theme-matched real captures */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.12 }}
                className="mt-9 sm:mt-11 w-full"
              >
                <div className="hidden md:block">
                  <LaptopMockup
                    key={desktopScreenshot}
                    src={desktopScreenshot}
                    alt={`Real ${isDark ? 'dark mode' : 'light mode'} desktop screenshot of the PREDOCK app`}
                  />
                </div>
                <div className="md:hidden">
                  <PhoneMockup
                    key={mobileScreenshot}
                    src={mobileScreenshot}
                    alt={`Real ${isDark ? 'dark mode' : 'light mode'} mobile screenshot of the PREDOCK app`}
                    maxWidthClass="max-w-[300px] sm:max-w-[330px]"
                  />
                </div>
              </motion.div>

              <a
                href="#markets-marquee"
                aria-label="Scroll down to explore supported markets and features"
                className="mt-8 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-green-600 dark:text-slate-400 dark:hover:text-[#22C55E] transition-colors min-h-[44px] px-3"
              >
                <span>Scroll to explore</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </a>
            </motion.div>
          </section>

          {/* Under-Hero Marquee */}
          <section
            id="markets-marquee"
            aria-label="Supported assets and network"
            className="border-y border-slate-200/80 dark:border-white/[0.06] bg-white/70 dark:bg-[#0D0E10] py-4 overflow-hidden"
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
                      className="rounded-xl bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] px-4 py-2.5 flex items-center gap-3 shrink-0"
                    >
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white whitespace-nowrap">
                        {item.ticker}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {item.name}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-green-600 dark:text-[#22C55E] whitespace-nowrap">
                        {item.tag}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>

          {/* 2x3 Feature Cards + Value Statement */}
          <section id="features" className="py-12 sm:py-16 px-4 sm:px-6">
            <div className="max-w-4xl mx-auto flex flex-col items-center gap-10">
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CORE_HIGHLIGHTS.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.label}
                      className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] px-5 py-4 flex items-center justify-center gap-2.5"
                    >
                      <Icon className="w-4 h-4 text-green-600 dark:text-[#22C55E] shrink-0" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {feat.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="text-center space-y-3 max-w-2xl">
                <h2
                  className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.1]"
                  style={{ fontSize: 'clamp(1.75rem, 3.8vw, 2.75rem)', textWrap: 'balance' }}
                >
                  Simple predictions,{' '}
                  <span className="text-green-600 dark:text-[#22C55E]">
                    built for speed
                  </span>
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                  No charts to manage, no leverage, and no confusing broker terms. Pick Up or Down in seconds.
                </p>
                <div className="pt-2">
                  <a
                    href={appHref}
                    className="min-h-[46px] px-7 rounded-xl bg-[#22C55E] hover:bg-[#36D36F] text-[#04150B] font-display font-bold text-sm inline-flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open PREDOCK
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Round Preview + Asymmetric Bento Architecture */}
          <section id="how-it-works" className="pb-14 sm:pb-20 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto space-y-5">
              <InteractiveRoundCard appHref={appHref} />

              {/* Fast USDC Payouts Ticket Stack */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45 }}
                className="rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] px-5 py-9 sm:p-10 text-center flex flex-col items-center gap-7"
              >
                <div className="space-y-2 max-w-md">
                  <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white leading-tight">
                    <span className="text-green-600 dark:text-[#22C55E]">
                      Fast USDC payouts
                    </span>
                    <br />
                    straight to your wallet
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    When a 60-second round settles, claim your USDC directly on Base with zero delays.
                  </p>
                </div>

                {/* Stepped Settlement Tickets */}
                <div className="w-full max-w-[340px] flex flex-col items-center -space-y-3">
                  <div className="w-[78%] rounded-2xl bg-slate-100 dark:bg-[#1B1D22] border border-slate-200 dark:border-white/[0.06] py-3 px-4 flex items-center justify-between text-xs opacity-70">
                    <span className="font-display font-bold text-slate-700 dark:text-slate-300">
                      TSLA · DOWN
                    </span>
                    <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      $5.00 USDC
                    </span>
                  </div>
                  <div className="w-[88%] rounded-2xl bg-slate-50 dark:bg-[#1E2127] border border-slate-200 dark:border-white/[0.08] py-3.5 px-4 flex items-center justify-between text-xs opacity-85">
                    <span className="font-display font-bold text-slate-800 dark:text-slate-200">
                      NVDA · 60s Locked
                    </span>
                    <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      $10.00 USDC
                    </span>
                  </div>
                  <div className="w-full rounded-2xl bg-white dark:bg-[#0D0E10] border border-[#22C55E]/40 py-4 px-5 flex items-center justify-between gap-3 shadow-xl">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#22C55E] text-[#04150B] font-display font-black text-sm flex items-center justify-center shrink-0">
                        <ArrowUp className="w-4 h-4 stroke-[2.75]" />
                      </span>
                      <div className="text-left">
                        <div className="font-display font-extrabold text-sm text-slate-900 dark:text-white leading-tight">
                          NVDA Round Won
                        </div>
                        <div className="text-[11px] font-mono text-green-600 dark:text-[#22C55E] mt-0.5">
                          Claimed to Base wallet
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-base text-green-600 dark:text-[#22C55E] tabular-nums shrink-0">
                      +$19.40
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* Asymmetric Bento Row 1: 5 cols ($1 Start) + 7 cols (60s Split Phase) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45 }}
                  className="md:col-span-5 rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-1">
                    <h3 className="font-display font-extrabold text-2xl text-slate-900 dark:text-white">
                      Start with just $1
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      enter your first round in seconds
                    </p>
                  </div>
                  <PredockTokenIllustration />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45, delay: 0.06 }}
                  className="md:col-span-7 rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-1">
                    <h3 className="font-display font-extrabold text-2xl text-slate-900 dark:text-white">
                      2-minute round cycle
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      60s to pick a side, 60s locked to settle
                    </p>
                  </div>
                  <SplitRoundTimelineIllustration />
                </motion.div>
              </div>

              {/* Asymmetric Bento Row 2: 7 cols (Capped Risk Outcomes) + 5 cols (Base Settlement) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45 }}
                  className="md:col-span-7 rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-1.5">
                    <h3 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-white">
                      Capped stake protection
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      you only risk the amount you enter
                    </p>
                  </div>
                  <CappedPayoffIllustration />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45, delay: 0.06 }}
                  className="md:col-span-5 rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-6 sm:p-8 flex flex-col items-center justify-between gap-6 text-center"
                >
                  <div className="space-y-2">
                    <h3 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-white">
                      Settled on Base smart contracts
                    </h3>
                    <button
                      type="button"
                      onClick={() => setLegalPage('contracts')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-green-600 hover:text-green-500 dark:text-[#22C55E] dark:hover:text-[#4ADE80] cursor-pointer"
                    >
                      <span>See contract details</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <BaseSettlementConduitIllustration />
                </motion.div>
              </div>

              {/* Cross-Device Showcase: Complementary Form Factor per Screen */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45 }}
                className="rounded-[28px] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
              >
                <div className="md:col-span-7 text-center md:text-left space-y-4">
                  <h3
                    className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                    style={{ fontSize: 'clamp(1.75rem, 3.4vw, 2.5rem)', textWrap: 'balance' }}
                  >
                    Built for{' '}
                    <span className="text-green-600 dark:text-[#22C55E]">
                      phone and desktop
                    </span>
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg mx-auto md:mx-0">
                    Sign in with your email for an instant Base wallet, or connect MetaMask, Coinbase Wallet, or Rainbow. Switch between live markets in one tap.
                  </p>
                  <div className="pt-1">
                    <a
                      href={appHref}
                      data-testid="landing-markets-launch"
                      className="min-h-[48px] px-7 rounded-xl bg-[#22C55E] hover:bg-[#36D36F] text-[#04150B] font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Start playing now</span>
                      <ArrowUpRight className="w-4 h-4 shrink-0" />
                    </a>
                  </div>
                </div>

                {/* Desktop shows Phone mockup; Mobile shows Laptop mockup */}
                <div className="md:col-span-5 flex justify-center">
                  <div className="hidden md:block w-full">
                    <PhoneMockup
                      key={`card-${mobileScreenshot}`}
                      src={mobileScreenshot}
                      alt={`PREDOCK ${isDark ? 'dark mode' : 'light mode'} phone view`}
                      maxWidthClass="max-w-[235px]"
                    />
                  </div>
                  <div className="md:hidden w-full">
                    <LaptopMockup
                      key={`card-${desktopScreenshot}`}
                      src={desktopScreenshot}
                      alt={`PREDOCK ${isDark ? 'dark mode' : 'light mode'} desktop view`}
                      maxWidthClass="max-w-[360px]"
                    />
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* Expanded Common Questions */}
          <section
            id="faq"
            className="border-t border-slate-200/80 dark:border-white/[0.06] py-14 sm:py-20 px-4 sm:px-6"
          >
            <div className="max-w-3xl mx-auto space-y-8">
              <div className="text-center space-y-2">
                <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
                  Common{' '}
                  <span className="text-green-600 dark:text-[#22C55E]">
                    questions
                  </span>
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Clear answers before you enter your first round.
                </p>
              </div>

              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div
                      key={item.question}
                      className="rounded-2xl border border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#141517] overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenFaqIdx(open ? null : idx)}
                        className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <span className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          {item.question}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-green-600 dark:text-[#22C55E] shrink-0 transition-transform duration-150 ${
                            open ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {open && (
                        <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Final CTA */}
              <div className="pt-8 text-center space-y-4">
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
                  Ready for the next 60 seconds?
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Start predicting tokenized stock prices with $1 USDC on Base.
                </p>
                <div className="pt-1">
                  <a
                    href={appHref}
                    data-testid="landing-footer-launch"
                    className="min-h-[48px] px-8 rounded-xl bg-[#22C55E] hover:bg-[#36D36F] text-[#04150B] font-display font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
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
        <footer className="border-t border-slate-200/80 dark:border-white/[0.06] py-10 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto flex flex-col items-center text-center gap-4">
            <PredockLogo size={22} showBeta={false} />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Base mainnet beta. 18+ only. Stakes carry risk of loss.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setLegalPage('contracts')}
                className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer min-h-[40px] px-1"
              >
                Contracts
              </button>
              <button
                type="button"
                onClick={() => setLegalPage('terms')}
                className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer min-h-[40px] px-1"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => setLegalPage('risk')}
                className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer min-h-[40px] px-1"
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
