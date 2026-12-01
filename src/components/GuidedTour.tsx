import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { playTapSound } from '../lib/soundEffects';
import { calculateTooltipPosition, type TargetRect } from '../lib/tourPosition';

interface TourStep {
  selector: string;
  title: string;
  body: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="directions"]',
    title: 'Pick UP or DOWN',
    body: 'Predict whether the selected asset closes higher or lower in fast 60s rounds before the lock timer hits zero.',
  },
  {
    selector: '[data-tour="stake-cta"]',
    title: 'Stake & Claim Winnings',
    body: 'Choose $1 to $100 test USDC, check live UP and DOWN payouts, and tap here to bet or claim.',
  },
  {
    selector: '[data-tour="feed"]',
    title: 'Live Volume & Bets',
    body: 'Track your active position and watch other players enter UP or DOWN in real time right below.',
  },
  {
    selector: '[data-tour="nav"]',
    title: 'History, Wallet & Profile',
    body: 'Browse past rounds, inspect your Base Sepolia balances and transactions, or adjust audio anytime.',
  },
];

interface GuidedTourProps {
  open: boolean;
  onFinish: () => void;
}

export function GuidedTour({ open, onFinish }: GuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      return;
    }

    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ width: vw, height: vh });

      const step = TOUR_STEPS[stepIndex];
      const candidates = Array.from(document.querySelectorAll(step.selector));
      const el =
        candidates.find((node) => {
          const r = node.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }) ?? candidates[0];
      if (el) {
        const b = el.getBoundingClientRect();
        setRect({
          top: b.top,
          left: b.left,
          width: b.width,
          height: b.height,
        });
      } else {
        setRect({
          top: vh * 0.35,
          left: vw * 0.1,
          width: vw * 0.8,
          height: 80,
        });
      }
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, stepIndex]);

  if (!open || !rect) return null;

  const step = TOUR_STEPS[stepIndex];
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const layout = calculateTooltipPosition(rect, viewport.width, viewport.height, 152);
  const pad = 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`App walkthrough step ${stepIndex + 1} of ${TOUR_STEPS.length}`}
      className="fixed inset-0 z-50 pointer-events-auto"
    >
      {/* Spotlight cutout highlight around target */}
      <div
        aria-hidden="true"
        className="fixed rounded-2xl pointer-events-none transition-all duration-200 border-2 border-emerald-500"
        style={{
          top: Math.max(0, rect.top - pad),
          left: Math.max(0, rect.left - pad),
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
          boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58)',
        }}
      />

      {/* Click-blocker outside card */}
      <div
        aria-hidden="true"
        className="fixed inset-0"
        onClick={() => {
          playTapSound();
          if (isLast) {
            onFinish();
          } else {
            setStepIndex((i) => i + 1);
          }
        }}
      />

      {/* Rectangular callout box with directional arrow */}
      <div
        className="fixed z-10 transition-all duration-200"
        style={{
          top: layout.boxTop,
          left: layout.boxLeft,
          width: layout.boxWidth,
        }}
      >
        {layout.arrowPlacement === 'top' && (
          <div
            aria-hidden="true"
            className="absolute -top-3.5 pointer-events-none"
            style={{ left: layout.arrowLeftOffset - 12 }}
          >
            <svg width="24" height="16" viewBox="0 0 24 16" fill="none">
              <path
                d="M12 1L22 15H2L12 1Z"
                className="fill-white dark:fill-[#111822] stroke-slate-900 dark:stroke-emerald-400"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect
                x="2"
                y="13"
                width="20"
                height="3"
                className="fill-white dark:fill-[#111822]"
              />
            </svg>
          </div>
        )}

        <div className="rounded-xl bg-white dark:bg-[#111822] border-2 border-slate-900 dark:border-emerald-400 shadow-2xl p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              Step {stepIndex + 1} of {TOUR_STEPS.length}
            </span>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onFinish();
              }}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              Skip tour
            </button>
          </div>

          <div>
            <h2 className="font-display font-black text-base text-slate-900 dark:text-white leading-tight">
              {step.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
              {step.body}
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-5 bg-slate-900 dark:bg-emerald-400'
                      : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                if (isLast) {
                  onFinish();
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
              className="min-h-[34px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-display font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <span>{isLast ? 'Got it' : 'Next'}</span>
              {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {layout.arrowPlacement === 'bottom' && (
          <div
            aria-hidden="true"
            className="absolute -bottom-3.5 pointer-events-none"
            style={{ left: layout.arrowLeftOffset - 12 }}
          >
            <svg width="24" height="16" viewBox="0 0 24 16" fill="none">
              <path
                d="M12 15L2 1H22L12 15Z"
                className="fill-white dark:fill-[#111822] stroke-slate-900 dark:stroke-emerald-400"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect
                x="2"
                y="0"
                width="20"
                height="3"
                className="fill-white dark:fill-[#111822]"
              />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
