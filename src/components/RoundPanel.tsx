import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Info,
  Loader2,
  Timer,
  X,
} from 'lucide-react';
import {
  APPROVAL_AMOUNT_USDC,
  BASESCAN_ADDRESS_BASE_URL,
  BASESCAN_BASE_URL,
  IS_MARKET_CONFIGURED,
  MAX_STAKE_USDC,
  MIN_STAKE_USDC,
  PREDICTION_MARKET_ADDRESS,
  RoundPhase,
  RoundStatus,
  Side,
  type AssetConfig,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  describeOutcome,
  estimateSideMultiplier,
  estimateSidePayoutUsdc,
  formatContractPrice,
  formatFeePercent,
  formatUsdc,
  getCountdownInfo,
  getTopBarStatus,
  isPositionClaimable,
  parseUsdcInput,
  validateStake,
} from '../lib/predictionMath';
import {
  playCountdownTickSound,
  playPhaseTransitionSound,
  playSideSelectSound,
  playTapSound,
} from '../lib/soundEffects';
import type { TxFeedback } from '../hooks/usePredictionMarket';

interface RoundPanelProps {
  assetTicker?: string;
  round: RoundData | null;
  position: PositionData | undefined;
  roundCap: bigint | null;
  assetConfig?: AssetConfig;
  loading: boolean;
  authenticated: boolean;
  isWrongNetwork: boolean;
  txFeedback: TxFeedback;
  onResetTxFeedback: () => void;
  onQuotePayout: (roundId: bigint, side: number, amount: bigint) => Promise<bigint | null>;
  onConnectWallet: () => void;
  onSwitchNetwork: () => Promise<void>;
  onPlaceBet: (round: RoundData, side: number, amount: bigint) => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

export function RoundPanel({
  assetTicker = '',
  round,
  position,
  roundCap,
  assetConfig,
  loading,
  authenticated,
  isWrongNetwork,
  txFeedback,
  onResetTxFeedback,
  onQuotePayout,
  onConnectWallet,
  onSwitchNetwork,
  onPlaceBet,
  onClaim,
}: RoundPanelProps) {
  const [selectedSide, setSelectedSide] = useState<number>(Side.Up);
  const [stakeInput, setStakeInput] = useState<string>('1');
  const [quotedPayout, setQuotedPayout] = useState<bigint | null>(null);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [nowSeconds, setNowSeconds] = useState<number>(() =>
    Math.floor(Date.now() / 1000),
  );

  const prevRoundStateRef = useRef<{
    id: string;
    phase: number;
    status: number;
  } | null>(null);
  const lastTickKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowSeconds(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const userAlreadySide =
    position && position.amount > 0n ? position.side : Side.None;

  useEffect(() => {
    if (userAlreadySide === Side.Up || userAlreadySide === Side.Down) {
      setSelectedSide(userAlreadySide);
    }
  }, [userAlreadySide, round?.id]);

  const effectiveMinStake =
    assetConfig && assetConfig.minStake > 0n ? assetConfig.minStake : MIN_STAKE_USDC;
  const effectiveMaxStake =
    assetConfig && assetConfig.maxStake > 0n ? assetConfig.maxStake : MAX_STAKE_USDC;
  const currentPot = round ? round.upPool + round.downPool : 0n;

  const quickPresets = useMemo(() => {
    const candidates = [1, 5, 10, 25].filter((n) => {
      const scaled = BigInt(n) * 1_000_000n;
      return scaled >= effectiveMinStake && scaled <= effectiveMaxStake;
    });
    if (candidates.length > 0) return candidates;
    const maxAsText = formatUsdc(effectiveMaxStake);
    return [maxAsText];
  }, [effectiveMinStake, effectiveMaxStake]);

  const parsedStake = useMemo(() => parseUsdcInput(stakeInput), [stakeInput]);
  const existingAmount = position?.amount ?? 0n;
  const stakeValidation = useMemo(
    () =>
      validateStake(parsedStake, existingAmount, {
        minStake: effectiveMinStake,
        maxStake: effectiveMaxStake,
        roundCap,
        currentPot,
      }),
    [parsedStake, existingAmount, effectiveMinStake, effectiveMaxStake, roundCap, currentPot],
  );

  const isBettingOpen = Boolean(round && round.phase === RoundPhase.Betting);
  const currentRoundClaimable = Boolean(
    round && isPositionClaimable(round.status, round.outcome, position),
  );

  const countdown = getCountdownInfo(round, nowSeconds);
  const roundStatusLabel = getTopBarStatus(
    round ? round.phase : null,
    Boolean(round),
  );

  const userHasBet = Boolean(position && position.amount > 0n);

  // Tick every second while round timer is actively counting down
  useEffect(() => {
    if (!round) {
      lastTickKeyRef.current = null;
      return;
    }
    const isCountingPhase =
      round.phase === RoundPhase.Betting || round.phase === RoundPhase.Locked;
    if (!isCountingPhase || countdown.secondsLeft < 1) return;

    const tickKey = `${round.id.toString()}-${round.phase}-${countdown.secondsLeft}`;
    if (lastTickKeyRef.current !== tickKey) {
      lastTickKeyRef.current = tickKey;
      playCountdownTickSound(countdown.secondsLeft);
    }
  }, [round?.id, round?.phase, countdown.secondsLeft]);

  useEffect(() => {
    if (!round) {
      prevRoundStateRef.current = null;
      return;
    }
    const roundKey = round.id.toString();
    const prev = prevRoundStateRef.current;

    if (prev && prev.id === roundKey) {
      if (prev.phase !== round.phase && round.status !== RoundStatus.Settled && userHasBet) {
        playPhaseTransitionSound(round.phase);
      }
    }

    prevRoundStateRef.current = {
      id: roundKey,
      phase: round.phase,
      status: round.status,
    };
  }, [round?.id, round?.phase, round?.status, userHasBet]);

  useEffect(() => {
    let active = true;
    if (!round || !isBettingOpen || !stakeValidation.valid || !parsedStake) {
      setQuotedPayout(null);
      return;
    }

    const timer = window.setTimeout(() => {
      void onQuotePayout(round.id, selectedSide, parsedStake).then((payout) => {
        if (!active) return;
        setQuotedPayout(payout);
      });
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    round?.id,
    round?.upPool,
    round?.downPool,
    isBettingOpen,
    selectedSide,
    parsedStake,
    stakeValidation.valid,
    onQuotePayout,
  ]);

  const isBusy =
    txFeedback.stage === 'confirm_wallet' || txFeedback.stage === 'pending';

  const upDisabled =
    !round || !isBettingOpen || userAlreadySide === Side.Down || isBusy;
  const downDisabled =
    !round || !isBettingOpen || userAlreadySide === Side.Up || isBusy;

  const effectiveFeeBps = round?.feeBps ?? 300;
  const effectiveUpPool = round?.upPool ?? 0n;
  const effectiveDownPool = round?.downPool ?? 0n;

  const upMult = round
    ? estimateSideMultiplier(effectiveUpPool, effectiveDownPool, effectiveFeeBps, Side.Up)
    : null;
  const downMult = round
    ? estimateSideMultiplier(effectiveUpPool, effectiveDownPool, effectiveFeeBps, Side.Down)
    : null;

  const stakeForEstimate = parsedStake && parsedStake > 0n ? parsedStake : null;
  const computedUpPayout = estimateSidePayoutUsdc(
    effectiveUpPool,
    effectiveDownPool,
    effectiveFeeBps,
    Side.Up,
    stakeForEstimate,
  );
  const computedDownPayout = estimateSidePayoutUsdc(
    effectiveUpPool,
    effectiveDownPool,
    effectiveFeeBps,
    Side.Down,
    stakeForEstimate,
  );

  const upPayoutDisplay =
    selectedSide === Side.Up && quotedPayout !== null ? quotedPayout : computedUpPayout;
  const downPayoutDisplay =
    selectedSide === Side.Down && quotedPayout !== null ? quotedPayout : computedDownPayout;

  const selectedPayoutDisplay =
    selectedSide === Side.Up ? upPayoutDisplay : downPayoutDisplay;

  let actionLabel = 'Sign in to play';
  let actionDisabled = false;
  let actionTone: 'primary' | 'claim' | 'warn' = 'primary';

  if (!authenticated) {
    actionLabel = 'Sign in to play';
    actionDisabled = false;
  } else if (isWrongNetwork) {
    actionLabel = 'Switch your wallet to Base';
    actionDisabled = false;
    actionTone = 'warn';
  } else if (currentRoundClaimable) {
    actionLabel = 'Claim winnings';
    actionDisabled = isBusy;
    actionTone = 'claim';
  } else if (!round || !isBettingOpen) {
    actionLabel = 'Round locked. Wait for next';
    actionDisabled = true;
  } else {
    const winHint =
      selectedPayoutDisplay !== null ? ` · Win ~$${formatUsdc(selectedPayoutDisplay)}` : '';
    actionLabel = `Pick ${selectedSide === Side.Up ? 'UP' : 'DOWN'}${winHint}`;
    actionDisabled = isBusy || !stakeValidation.valid;
  }

  const handleMainAction = async () => {
    onResetTxFeedback();
    playTapSound();
    if (!authenticated) {
      onConnectWallet();
      return;
    }
    if (isWrongNetwork) {
      await onSwitchNetwork();
      return;
    }
    if (currentRoundClaimable && round) {
      await onClaim(round.id);
      return;
    }
    if (!round || !isBettingOpen || !stakeValidation.valid || !parsedStake) {
      return;
    }
    await onPlaceBet(round, selectedSide, parsedStake);
  };

  const totalRoundSpan = round ? Math.max(15, round.duration) : 60;
  const timerProgressPct = round
    ? Math.max(0, Math.min(100, (countdown.secondsLeft / totalRoundSpan) * 100))
    : 0;
  const isUrgent =
    Boolean(round) &&
    (round!.phase === RoundPhase.Betting || round!.phase === RoundPhase.Locked) &&
    countdown.secondsLeft > 0 &&
    countdown.secondsLeft <= 10;
  const isFinalFive =
    Boolean(round) &&
    (round!.phase === RoundPhase.Betting || round!.phase === RoundPhase.Locked) &&
    countdown.secondsLeft > 0 &&
    countdown.secondsLeft <= 5;

  return (
    <section
      aria-label="Prediction round panel"
      className="shrink-0 w-full bg-white dark:bg-[#111822] border-b md:border md:rounded-2xl border-slate-200 dark:border-slate-800 px-3 pt-2 pb-2.5 md:p-4"
    >
      <div
        key={`60-${round?.id?.toString() ?? 'empty'}`}
        className="w-full flex flex-col gap-2 md:gap-2.5 animate-round-swap"
      >
        {/* Gamified Header: Round Status + Info | Ticking Countdown */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-display font-extrabold text-xs whitespace-nowrap">
                60s
              </span>
              <span
                data-testid="round-status-pill"
                className={`inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap ${
                  roundStatusLabel === 'Live'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : roundStatusLabel === 'Settling'
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    roundStatusLabel === 'Live'
                      ? 'bg-emerald-500 animate-pulse'
                      : roundStatusLabel === 'Settling'
                        ? 'bg-blue-500'
                        : 'bg-amber-500'
                  }`}
                />
                <span>
                  {!round && loading
                    ? 'Loading...'
                    : !round
                      ? 'Opening soon'
                      : roundStatusLabel === 'Live'
                        ? 'Pick now'
                        : roundStatusLabel}
                </span>
              </span>

              <button
                type="button"
                data-testid="round-info-button"
                onClick={() => {
                  playTapSound();
                  setInfoOpen(true);
                }}
                aria-label="Round details and rules"
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-none mb-0.5 flex items-center gap-1">
                  <Timer
                    className={`w-3 h-3 ${
                      isFinalFive
                        ? 'text-rose-500 animate-pulse'
                        : isUrgent
                          ? 'text-amber-500'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                  <span>{round ? countdown.label : 'Waiting'}</span>
                </span>
                <span
                  data-testid="round-countdown"
                  className={`font-display font-black text-3xl sm:text-4xl leading-none tracking-tight tabular-nums ${
                    !round
                      ? 'text-slate-400 dark:text-slate-500'
                      : isFinalFive
                        ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                        : isUrgent
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {round ? countdown.formatted : '--:--'}
                </span>
              </div>
            </div>
          </div>

          {/* Animated Game Clock Progress Bar */}
          {round && (
            <div
              aria-hidden="true"
              className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            >
              <div
                style={{ width: `${timerProgressPct}%` }}
                className={`h-full rounded-full transition-all duration-700 ease-linear ${
                  isFinalFive
                    ? 'bg-rose-500'
                    : isUrgent
                      ? 'bg-amber-500'
                      : round.phase === RoundPhase.Betting
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                }`}
              />
            </div>
          )}
        </div>

        {/* BIG UP & DOWN BUTTONS: pool & potential win INSIDE the buttons */}
        <div data-tour="directions" className="grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="bet-up-button"
            disabled={upDisabled}
            aria-pressed={selectedSide === Side.Up}
            onClick={() => {
              playSideSelectSound(Side.Up);
              onResetTxFeedback();
              setSelectedSide(Side.Up);
            }}
            className={`min-h-[68px] sm:min-h-[82px] rounded-2xl px-2.5 py-2 flex flex-col items-center justify-center gap-1 border-2 transition-all duration-150 ${
              upDisabled
                ? 'opacity-55 cursor-not-allowed bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/60 dark:text-emerald-300'
                : selectedSide === Side.Up
                  ? 'cursor-pointer bg-emerald-600 border-emerald-700 text-white shadow-md shadow-emerald-600/25 scale-[1.01]'
                  : 'cursor-pointer bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:border-emerald-700 dark:text-emerald-300 active:scale-[0.98]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <ArrowUp className="w-6 h-6 stroke-[3]" />
              <span className="font-display font-black text-2xl tracking-tight">
                UP
              </span>
              {upMult && (
                <span className="font-mono text-xs font-extrabold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/15 tabular-nums">
                  {upMult}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums opacity-95">
              <span data-testid="up-pool-amount" className="font-bold">
                ${round ? formatUsdc(round.upPool) : '0'}
              </span>
              <span aria-hidden="true" className="opacity-55">·</span>
              <span data-testid="up-payout-amount" className="font-extrabold">
                {upPayoutDisplay !== null ? `Win ~$${formatUsdc(upPayoutDisplay)}` : '--'}
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="bet-down-button"
            disabled={downDisabled}
            aria-pressed={selectedSide === Side.Down}
            onClick={() => {
              playSideSelectSound(Side.Down);
              onResetTxFeedback();
              setSelectedSide(Side.Down);
            }}
            className={`min-h-[68px] sm:min-h-[82px] rounded-2xl px-2.5 py-2 flex flex-col items-center justify-center gap-1 border-2 transition-all duration-150 ${
              downDisabled
                ? 'opacity-55 cursor-not-allowed bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800/60 dark:text-rose-300'
                : selectedSide === Side.Down
                  ? 'cursor-pointer bg-rose-600 border-rose-700 text-white shadow-md shadow-rose-600/25 scale-[1.01]'
                  : 'cursor-pointer bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-800 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:border-rose-700 dark:text-rose-300 active:scale-[0.98]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <ArrowDown className="w-6 h-6 stroke-[3]" />
              <span className="font-display font-black text-2xl tracking-tight">
                DOWN
              </span>
              {downMult && (
                <span className="font-mono text-xs font-extrabold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/15 tabular-nums">
                  {downMult}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums opacity-95">
              <span data-testid="down-pool-amount" className="font-bold">
                ${round ? formatUsdc(round.downPool) : '0'}
              </span>
              <span aria-hidden="true" className="opacity-55">·</span>
              <span data-testid="down-payout-amount" className="font-extrabold">
                {downPayoutDisplay !== null ? `Win ~$${formatUsdc(downPayoutDisplay)}` : '--'}
              </span>
            </div>
          </button>
        </div>

        {/* Stake row + action */}
        <div data-tour="stake-cta" className="flex flex-col gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="relative w-24 sm:w-28 shrink-0">
              <label htmlFor="stake-amount-input" className="sr-only">
                Play amount in USDC
              </label>
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400 dark:text-slate-500 pointer-events-none">
                $
              </span>
              <input
                id="stake-amount-input"
                type="text"
                inputMode="decimal"
                value={stakeInput}
                onFocus={(e) => {
                  const target = e.currentTarget;
                  window.setTimeout(() => {
                    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
                  }, 150);
                }}
                onChange={(e) => {
                  onResetTxFeedback();
                  setStakeInput(e.target.value);
                }}
                placeholder={
                  effectiveMinStake === effectiveMaxStake
                    ? formatUsdc(effectiveMaxStake)
                    : `${formatUsdc(effectiveMinStake)} - ${formatUsdc(effectiveMaxStake)}`
                }
                disabled={isBusy}
                className="w-full h-9 pl-7 pr-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-slate-900 dark:focus:border-emerald-400 focus:bg-white dark:focus:bg-slate-950 focus:outline-none font-mono text-base sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {quickPresets.map((preset) => {
                const presetStr = String(preset);
                const isSelected = stakeInput.trim() === presetStr;
                return (
                  <button
                    key={presetStr}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      playTapSound();
                      onResetTxFeedback();
                      setStakeInput(presetStr);
                    }}
                    className={`h-9 min-w-[36px] sm:min-w-[40px] px-1.5 sm:px-2 rounded-xl font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ${presetStr}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-w-0 flex flex-col items-end justify-center text-right leading-tight">
              <span
                data-testid="max-per-bet-label"
                className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums truncate max-w-full"
              >
                Max per bet: {formatUsdc(effectiveMaxStake)} USDC
              </span>
              {roundCap !== null && (
                <span
                  data-testid="round-cap-label"
                  className="text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full"
                >
                  {roundCap === 0n
                    ? 'No round limit.'
                    : `Round limit: ${formatUsdc(roundCap)} USDC`}
                </span>
              )}
            </div>
          </div>

          {/* Stake validation message */}
          {!stakeValidation.valid && stakeValidation.error && (
            <p
              data-testid="stake-error"
              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 leading-tight"
            >
              {stakeValidation.error}
            </p>
          )}

          <button
            type="button"
            data-testid="main-action-button"
            disabled={actionDisabled}
            onClick={() => void handleMainAction()}
            className={`w-full min-h-[44px] rounded-xl font-display font-black text-base tracking-tight flex items-center justify-center gap-2 transition-all ${
              actionDisabled
                ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
                : actionTone === 'claim'
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer active:scale-[0.99]'
                  : actionTone === 'warn'
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer active:scale-[0.99]'
                    : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 cursor-pointer active:scale-[0.99]'
            }`}
          >
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{actionLabel}</span>
          </button>

          <p
            data-testid="fee-footer-note"
            className="text-[10px] text-center text-slate-400 dark:text-slate-500 leading-tight"
          >
            3% fee on total pool · Ties refund in full
          </p>
        </div>
      </div>

      {/* Round Details & Rules Modal */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Round details and rules"
          data-testid="round-info-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm max-h-[88dvh] overflow-y-auto chat-scroll rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Info className="w-4 h-4" />
                </span>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                    How It Works
                  </h2>
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 font-mono text-[10px] font-extrabold uppercase leading-none">
                    BETA
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close round details"
                onClick={() => {
                  playTapSound();
                  setInfoOpen(false);
                }}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/60 px-3 py-2 text-[11px] font-semibold text-amber-950 dark:text-amber-100 leading-snug">
              BETA. Real money. Stakes are capped. You can lose what you put in.
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">Active Round</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {round ? `#${round.id.toString()}` : 'Waiting'}
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">Market & Length</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {assetTicker ? `${assetTicker} · 60s` : '60s'}
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">Network & Asset</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  Base · Real USDC
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">Platform Fee</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatFeePercent(effectiveFeeBps)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">Current Pot</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  ${round ? formatUsdc(round.upPool + round.downPool) : '0'} USDC
                </span>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">Per-bet Limit</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {effectiveMinStake === effectiveMaxStake
                    ? `${formatUsdc(effectiveMaxStake)} USDC`
                    : `${formatUsdc(effectiveMinStake)} - ${formatUsdc(effectiveMaxStake)} USDC`}
                </span>
              </div>
              {roundCap !== null && (
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">Round Limit</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {roundCap === 0n ? 'No round limit.' : `${formatUsdc(roundCap)} USDC`}
                  </span>
                </div>
              )}
              {round && round.status === RoundStatus.Settled && (
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">Settlement</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 text-right">
                    {formatContractPrice(round.openPrice)} → {formatContractPrice(round.closePrice)} ({describeOutcome(round.outcome)})
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3 flex flex-col gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="font-display font-bold text-xs text-slate-900 dark:text-white">
                Beta Rules &amp; Details
              </div>
              <ul className="space-y-1">
                <li>
                  · <strong>Pick a side:</strong> Choose UP or DOWN before the 60s lock timer runs out. You can only play one side per round.
                </li>
                <li>
                  · <strong>Real USDC &amp; caps:</strong> Bets settle on Base mainnet (Chain ID 8453) with real USDC and a small amount of Base ETH for gas. Limits are read directly from the contract.
                </li>
                <li>
                  · <strong>First-bet setup:</strong> Your first bet includes a one-time wallet setup capped at {formatUsdc(APPROVAL_AMOUNT_USDC)} USDC (never unlimited).
                </li>
                <li>
                  · <strong>Payouts &amp; refunds:</strong> Signed pool prices decide the winning side. Winners split the pot minus the 3% fee; ties or one-sided rounds refund in full.
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-between pt-1">
              <a
                href={
                  IS_MARKET_CONFIGURED
                    ? `${BASESCAN_ADDRESS_BASE_URL}${PREDICTION_MARKET_ADDRESS}`
                    : BASESCAN_BASE_URL
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <span>Base Contract</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setInfoOpen(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-xs cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
