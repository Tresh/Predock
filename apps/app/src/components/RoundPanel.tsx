import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Info,
  Loader2,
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
  computePoolSplit,
  describeOutcome,
  estimateSidePayoutUsdc,
  formatContractPrice,
  formatDollarNumber,
  formatDollarUsdc,
  formatFeePercent,
  getRoundDisplayState,
  hasOppositePoolMoney,
  isPositionClaimable,
  parseUsdcInput,
  validateStake,
} from '../lib/predictionMath';
import {
  formatShortSignedUsd,
  formatUsdPrice,
  type RoundLockReference,
} from '../lib/poolChart';
import {
  playCountdownTickSound,
  playPhaseTransitionSound,
  playSideSelectSound,
  playTapSound,
} from '../lib/soundEffects';
import type { TxFeedback } from '../hooks/usePredictionMarket';
import {
  WAKE_ERROR_MESSAGE,
  WAKE_TIMEOUT_MESSAGE,
  type WakeAssetStatus,
} from '../lib/workerWake';

interface RoundPanelProps {
  assetTicker?: string;
  round: RoundData | null;
  position: PositionData | undefined;
  roundCap: bigint | null;
  assetConfig?: AssetConfig;
  roundWatch?: RoundLockReference | null;
  livePrice?: number | null;
  wakeStatus?: WakeAssetStatus | null;
  waitingTimedOut?: boolean;
  loading: boolean;
  authenticated: boolean;
  isWrongNetwork: boolean;
  txFeedback: TxFeedback;
  infoOpen?: boolean;
  onInfoOpenChange?: (open: boolean) => void;
  onRetryWake?: () => void;
  onResetTxFeedback: () => void;
  onQuotePayout: (roundId: bigint, side: number, amount: bigint) => Promise<bigint | null>;
  onConnectWallet: () => void;
  onSwitchNetwork: () => Promise<void>;
  onPlaceBet: (round: RoundData, side: number, amount: bigint) => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

const PRESET_AMOUNTS = [1, 5, 10, 25] as const;

export function RoundPanel({
  assetTicker = '',
  round,
  position,
  roundCap,
  assetConfig,
  roundWatch = null,
  livePrice = null,
  wakeStatus = null,
  waitingTimedOut = false,
  loading,
  authenticated,
  isWrongNetwork,
  txFeedback,
  infoOpen: controlledInfoOpen,
  onInfoOpenChange,
  onRetryWake,
  onResetTxFeedback,
  onQuotePayout,
  onConnectWallet,
  onSwitchNetwork,
  onPlaceBet,
  onClaim,
}: RoundPanelProps) {
  const [selectedSide, setSelectedSide] = useState<number>(Side.Up);
  const [stakeInput, setStakeInput] = useState<string>('1');
  const [customOpen, setCustomOpen] = useState<boolean>(false);
  const [quotedPayout, setQuotedPayout] = useState<bigint | null>(null);
  const [internalInfoOpen, setInternalInfoOpen] = useState<boolean>(false);
  const [nowSeconds, setNowSeconds] = useState<number>(() =>
    Math.floor(Date.now() / 1000),
  );

  const infoOpen = controlledInfoOpen ?? internalInfoOpen;
  const setInfoOpen = (next: boolean) => {
    if (onInfoOpenChange) {
      onInfoOpenChange(next);
    } else {
      setInternalInfoOpen(next);
    }
  };

  const customInputRef = useRef<HTMLInputElement | null>(null);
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

  useEffect(() => {
    if (customOpen) {
      customInputRef.current?.focus();
    }
  }, [customOpen]);

  const effectiveMinStake =
    assetConfig && assetConfig.minStake > 0n ? assetConfig.minStake : MIN_STAKE_USDC;
  const effectiveMaxStake =
    assetConfig && assetConfig.maxStake > 0n ? assetConfig.maxStake : MAX_STAKE_USDC;
  const currentPot = round ? round.upPool + round.downPool : 0n;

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

  const displayState = getRoundDisplayState(round, nowSeconds);
  const {
    hasBets,
    isBettingActive,
    isRunningRound,
    isSettlingWithBets,
    isWaitingForNextRound,
    activeSecondsLeft,
    activeFormatted,
    nextRoundFormatted,
    nextRoundLabel,
  } = displayState;
  const isBettingOpen = Boolean(round && round.phase === RoundPhase.Betting && isBettingActive);
  const currentRoundClaimable = Boolean(
    round && isPositionClaimable(round.status, round.outcome, position),
  );
  const userHasBet = Boolean(position && position.amount > 0n);

  useEffect(() => {
    if (!round) {
      lastTickKeyRef.current = null;
      return;
    }
    const isCountingPhase = isBettingActive || isRunningRound;
    if (!isCountingPhase || activeSecondsLeft < 1) return;

    const tickKey = `${round.id.toString()}-${isRunningRound ? 'run' : 'bet'}-${activeSecondsLeft}`;
    if (lastTickKeyRef.current !== tickKey) {
      lastTickKeyRef.current = tickKey;
      playCountdownTickSound(activeSecondsLeft);
    }
  }, [round?.id, isBettingActive, isRunningRound, activeSecondsLeft]);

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
  const upHasOppositeMoney = round
    ? hasOppositePoolMoney(round.upPool, round.downPool, Side.Up)
    : false;
  const downHasOppositeMoney = round
    ? hasOppositePoolMoney(round.upPool, round.downPool, Side.Down)
    : false;

  const stakeForEstimate = parsedStake && parsedStake > 0n ? parsedStake : 1_000_000n;
  const computedUpPayout = upHasOppositeMoney
    ? estimateSidePayoutUsdc(
        effectiveUpPool,
        effectiveDownPool,
        effectiveFeeBps,
        Side.Up,
        stakeForEstimate,
      )
    : null;
  const computedDownPayout = downHasOppositeMoney
    ? estimateSidePayoutUsdc(
        effectiveUpPool,
        effectiveDownPool,
        effectiveFeeBps,
        Side.Down,
        stakeForEstimate,
      )
    : null;

  const upPayoutDisplay = !upHasOppositeMoney
    ? null
    : selectedSide === Side.Up && quotedPayout !== null
      ? quotedPayout
      : computedUpPayout;
  const downPayoutDisplay = !downHasOppositeMoney
    ? null
    : selectedSide === Side.Down && quotedPayout !== null
      ? quotedPayout
      : computedDownPayout;

  const poolSplit = computePoolSplit(effectiveUpPool, effectiveDownPool);
  const effectiveLivePrice =
    livePrice && livePrice > 0
      ? livePrice
      : roundWatch?.lockPrice
        ? roundWatch.lockPrice + roundWatch.priceDiffUsd
        : null;
  const watchDiffUsd =
    roundWatch && effectiveLivePrice && effectiveLivePrice > 0
      ? effectiveLivePrice - roundWatch.lockPrice
      : roundWatch?.priceDiffUsd ?? 0;
  const watchLeadingSide =
    roundWatch === null
      ? Side.None
      : watchDiffUsd > 1e-6
        ? Side.Up
        : watchDiffUsd < -1e-6
          ? Side.Down
          : Side.None;

  const wakeFailed = Boolean(wakeStatus?.failed);
  const wakeInFlight = Boolean(wakeStatus?.inFlight);
  const isWakeTimedOut = Boolean(waitingTimedOut && !wakeFailed && !wakeInFlight);
  const stopWaitingSpinner = Boolean(
    isWaitingForNextRound && (wakeFailed || isWakeTimedOut),
  );

  let actionLabel = 'Sign in to play';
  let actionDisabled = false;
  let actionTone: 'up' | 'down' | 'claim' | 'warn' | 'neutral' =
    selectedSide === Side.Down ? 'down' : 'up';
  let actionLoading = isBusy;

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
  } else if (isWaitingForNextRound) {
    if (wakeFailed) {
      actionLabel = 'Market unavailable';
      actionDisabled = true;
      actionTone = 'neutral';
      actionLoading = false;
    } else if (isWakeTimedOut) {
      actionLabel = 'Waiting for round';
      actionDisabled = true;
      actionTone = 'neutral';
      actionLoading = false;
    } else {
      actionLabel = 'Loading next round...';
      actionDisabled = true;
      actionTone = 'neutral';
      actionLoading = true;
    }
  } else if (isSettlingWithBets) {
    actionLabel = `Settling · ${nextRoundLabel}`;
    actionDisabled = true;
    actionTone = 'neutral';
    actionLoading = true;
  } else if (isRunningRound || !round || !isBettingOpen) {
    actionLabel = userHasBet
      ? `In play (${userAlreadySide === Side.Up ? 'UP' : 'DOWN'}) · ${nextRoundLabel}`
      : nextRoundLabel;
    actionDisabled = true;
    actionTone = 'neutral';
    actionLoading = false;
  } else {
    actionLabel = selectedSide === Side.Up ? 'Pick UP' : 'Pick DOWN';
    actionDisabled = isBusy || !stakeValidation.valid;
    actionTone = selectedSide === Side.Down ? 'down' : 'up';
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
    ? Math.max(0, Math.min(100, (activeSecondsLeft / totalRoundSpan) * 100))
    : 0;
  const isUrgent =
    (isBettingActive || isRunningRound) &&
    activeSecondsLeft > 0 &&
    activeSecondsLeft <= 10;
  const isFinalFive =
    (isBettingActive || isRunningRound) &&
    activeSecondsLeft > 0 &&
    activeSecondsLeft <= 5;

  const isMovingState = (isWaitingForNextRound && !stopWaitingSpinner) || isSettlingWithBets;

  const statusText = stopWaitingSpinner
    ? wakeFailed
      ? 'Market unreachable'
      : 'Market starting'
    : !round && loading
      ? 'Loading...'
      : isBettingActive
        ? 'Betting open'
        : isRunningRound
          ? userHasBet
            ? 'Bet running'
            : 'Bet in play'
          : isSettlingWithBets
            ? 'Settling round'
            : 'Next round';

  return (
    <section
      aria-label="Prediction round panel"
      className="shrink-0 w-full rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] px-3 py-2.5 sm:p-4"
    >
      <div
        key={`60-${round?.id?.toString() ?? 'empty'}`}
        className="w-full flex flex-col gap-2.5 sm:gap-3 animate-round-swap"
      >
        {/* 1. One line: round length and Betting open / Bet in play / Next round. */}
        <div className="flex items-center justify-center flex-wrap gap-x-2 gap-y-0.5 text-xs font-medium">
          <span className="font-mono text-slate-500 dark:text-slate-400">60s</span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
            ·
          </span>
          <span
            data-testid="round-status-pill"
            className={
              isBettingActive || isRunningRound
                ? 'text-green-600 dark:text-green-400 font-semibold'
                : isMovingState
                  ? 'text-green-600 dark:text-green-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
            }
          >
            {statusText}
          </span>
          {(isRunningRound || isSettlingWithBets) && (
            <>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
              <span
                data-testid="round-next-countdown-note"
                className="font-mono text-slate-600 dark:text-slate-300 tabular-nums"
              >
                {nextRoundLabel}
              </span>
            </>
          )}
        </div>

        {/* 2. Large centered countdown (focal point) + 3. Thin progress bar */}
        <div className="flex flex-col items-center gap-1.5 sm:gap-2">
          {stopWaitingSpinner ? (
            <div
              data-testid="round-countdown"
              aria-live="polite"
              className="min-h-[42px] min-[390px]:min-h-[48px] lg:min-h-[60px] flex flex-col items-center justify-center gap-2 text-center px-2"
            >
              <p
                data-testid={wakeFailed ? 'wake-error-message' : 'wake-timeout-message'}
                className={`text-sm sm:text-base font-display font-bold leading-snug ${
                  wakeFailed
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {wakeFailed ? WAKE_ERROR_MESSAGE : WAKE_TIMEOUT_MESSAGE}
              </p>

              {onRetryWake && (
                <button
                  type="button"
                  data-testid="wake-retry-button"
                  onClick={() => {
                    playTapSound();
                    onRetryWake();
                  }}
                  className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-xs cursor-pointer transition-colors"
                >
                  Retry
                </button>
              )}
            </div>
          ) : isMovingState ? (
            <div
              data-testid="round-countdown"
              aria-live="polite"
              className="min-h-[42px] min-[390px]:min-h-[48px] lg:min-h-[60px] flex flex-col items-center justify-center gap-1 text-slate-700 dark:text-slate-200 text-center"
            >
              <div className="flex items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 animate-spin text-[#22C55E] shrink-0" />
                <span className="font-display font-bold text-lg sm:text-xl tracking-tight tabular-nums">
                  {isSettlingWithBets ? 'Settling round...' : nextRoundLabel}
                </span>
              </div>
              {isSettlingWithBets && (
                <p className="text-[11px] sm:text-xs font-mono font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {nextRoundLabel}
                </p>
              )}
              {!isSettlingWithBets && wakeStatus?.notAwakeYet && (
                <p
                  data-testid="round-not-awake-message"
                  className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 leading-tight"
                >
                  Round starts at the next shared start
                </p>
              )}
            </div>
          ) : (
            <span
              data-testid="round-countdown"
              className={`font-display font-black text-[42px] min-[390px]:text-5xl lg:text-6xl leading-none tracking-tight tabular-nums text-center ${
                isFinalFive
                  ? 'text-red-500 dark:text-red-400'
                  : isUrgent
                    ? 'text-amber-500 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {activeFormatted}
            </span>
          )}

          <div
            aria-hidden="true"
            className="w-full h-1 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden"
          >
            {stopWaitingSpinner ? null : isMovingState ? (
              <div
                data-testid="round-loading-bar"
                className="h-full rounded-full bg-[#22C55E] animate-progress-sweep"
              />
            ) : (
              <div
                style={{ width: `${timerProgressPct}%` }}
                className={`h-full rounded-full transition-all duration-700 ease-linear ${
                  isFinalFive
                    ? 'bg-[#EF4444]'
                    : isUrgent
                      ? 'bg-amber-500'
                      : 'bg-[#22C55E]'
                }`}
              />
            )}
          </div>

          {/* Live running round readout so spectators and players can watch how the bet is going */}
          {(isRunningRound || isSettlingWithBets) && (hasBets || roundWatch) && (
            <div
              data-testid="round-live-progress"
              className="w-full pt-1 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                <span className="font-semibold text-green-700 dark:text-green-400 whitespace-nowrap">
                  UP {poolSplit.upPct}%
                </span>
                <span
                  className={`font-semibold truncate text-center ${
                    watchLeadingSide === Side.Up
                      ? 'text-green-700 dark:text-green-400'
                      : watchLeadingSide === Side.Down
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {roundWatch
                    ? watchLeadingSide === Side.Up
                      ? `UP leading (${formatShortSignedUsd(watchDiffUsd)})`
                      : watchLeadingSide === Side.Down
                        ? `DOWN leading (${formatShortSignedUsd(watchDiffUsd)})`
                        : 'Even at lock'
                    : `Pot ${formatDollarUsdc(currentPot)}`}
                </span>
                <span className="font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
                  DOWN {poolSplit.downPct}%
                </span>
              </div>

              {poolSplit.hasVolume && (
                <div
                  aria-hidden="true"
                  className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden flex"
                >
                  <div
                    style={{ width: `${poolSplit.upPct}%` }}
                    className="h-full bg-[#22C55E] transition-all duration-300"
                  />
                  <div
                    style={{ width: `${poolSplit.downPct}%` }}
                    className="h-full bg-[#EF4444] transition-all duration-300"
                  />
                </div>
              )}

              {roundWatch && effectiveLivePrice && !userHasBet && (
                <p className="text-center font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Lock {formatUsdPrice(roundWatch.lockPrice)} → Now {formatUsdPrice(effectiveLivePrice)} · {nextRoundFormatted} to next turn
                </p>
              )}
            </div>
          )}
        </div>

        {/* 4. Side-by-side UP & DOWN buttons (tints + thin outlines only, no solid fills) */}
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
            className={`min-h-[68px] sm:min-h-[82px] rounded-2xl px-2.5 sm:px-3 py-2 sm:py-2.5 flex flex-col items-center justify-center gap-1 border transition-colors ${
              upDisabled
                ? 'opacity-45 cursor-not-allowed bg-green-500/[0.04] border-green-500/20 text-green-700 dark:text-green-400'
                : selectedSide === Side.Up
                  ? 'cursor-pointer bg-green-500/15 border-green-500/70 text-green-700 dark:text-green-400'
                  : 'cursor-pointer bg-green-500/[0.04] hover:bg-green-500/10 border-green-500/25 text-green-700 dark:text-green-400'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              <span className="font-display font-black text-lg sm:text-xl tracking-tight">
                UP
              </span>
            </div>

            {!round ? (
              <span
                data-testid="up-payout-amount"
                className="text-[11px] sm:text-xs font-mono font-semibold tabular-nums text-green-700 dark:text-green-300 text-center"
              >
                --
              </span>
            ) : upHasOppositeMoney && upPayoutDisplay !== null ? (
              <span
                data-testid="up-payout-amount"
                className="text-[11px] sm:text-xs font-mono font-semibold tabular-nums text-green-700 dark:text-green-300 text-center"
              >
                {`Win ~${formatDollarUsdc(upPayoutDisplay)} USDC`}
              </span>
            ) : (
              <span
                data-testid="up-refund-notice"
                className="text-[11px] font-medium leading-tight text-green-700/90 dark:text-green-300/90 text-center"
              >
                Refund if no one bets the other side
              </span>
            )}

            {round && round.upPool > 0n && (
              <span
                data-testid="up-pool-amount"
                className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
              >
                {formatDollarUsdc(round.upPool)}
              </span>
            )}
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
            className={`min-h-[68px] sm:min-h-[82px] rounded-2xl px-2.5 sm:px-3 py-2 sm:py-2.5 flex flex-col items-center justify-center gap-1 border transition-colors ${
              downDisabled
                ? 'opacity-45 cursor-not-allowed bg-red-500/[0.04] border-red-500/20 text-red-700 dark:text-red-400'
                : selectedSide === Side.Down
                  ? 'cursor-pointer bg-red-500/15 border-red-500/70 text-red-700 dark:text-red-400'
                  : 'cursor-pointer bg-red-500/[0.04] hover:bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-400'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              <span className="font-display font-black text-lg sm:text-xl tracking-tight">
                DOWN
              </span>
            </div>

            {!round ? (
              <span
                data-testid="down-payout-amount"
                className="text-[11px] sm:text-xs font-mono font-semibold tabular-nums text-red-700 dark:text-red-300 text-center"
              >
                --
              </span>
            ) : downHasOppositeMoney && downPayoutDisplay !== null ? (
              <span
                data-testid="down-payout-amount"
                className="text-[11px] sm:text-xs font-mono font-semibold tabular-nums text-red-700 dark:text-red-300 text-center"
              >
                {`Win ~${formatDollarUsdc(downPayoutDisplay)} USDC`}
              </span>
            ) : (
              <span
                data-testid="down-refund-notice"
                className="text-[11px] font-medium leading-tight text-red-700/90 dark:text-red-300/90 text-center"
              >
                Refund if no one bets the other side
              </span>
            )}

            {round && round.downPool > 0n && (
              <span
                data-testid="down-pool-amount"
                className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
              >
                {formatDollarUsdc(round.downPool)}
              </span>
            )}
          </button>
        </div>

        {/* 5. Amount row: 1, 5, 10, 25 in one line + Custom link (no text box by default) */}
        <div data-tour="stake-cta" className="flex flex-col gap-2 sm:gap-2.5 shrink-0">
          {!customOpen ? (
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0 grid grid-cols-4 gap-1 sm:gap-1.5">
                {PRESET_AMOUNTS.map((preset) => {
                  const presetStr = String(preset);
                  const numericInput = Number(stakeInput.trim());
                  const isSelected =
                    Number.isFinite(numericInput) && numericInput === preset;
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
                      className={`h-9 sm:h-10 px-1 rounded-xl font-mono text-[10px] min-[360px]:text-[11px] sm:text-xs font-semibold tabular-nums border transition-colors cursor-pointer whitespace-nowrap overflow-hidden ${
                        isSelected
                          ? 'bg-green-500/15 border-green-500/60 text-green-700 dark:text-green-300'
                          : 'bg-slate-100/80 hover:bg-slate-100 border-slate-200/80 text-slate-700 dark:bg-[#0D0E10] dark:hover:bg-white/[0.07] dark:border-white/[0.08] dark:text-slate-300'
                      }`}
                    >
                      {formatDollarNumber(preset)}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="custom-amount-toggle"
                disabled={isBusy}
                onClick={() => {
                  playTapSound();
                  setCustomOpen(true);
                }}
                className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                Custom
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <label htmlFor="stake-amount-input" className="sr-only">
                  Play amount in USDC
                </label>
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
                  $
                </span>
                <input
                  ref={customInputRef}
                  id="stake-amount-input"
                  type="text"
                  inputMode="decimal"
                  value={stakeInput}
                  onChange={(e) => {
                    onResetTxFeedback();
                    setStakeInput(e.target.value);
                  }}
                  placeholder={formatDollarUsdc(effectiveMaxStake).slice(1)}
                  disabled={isBusy}
                  className="w-full h-9 pl-7 pr-3 rounded-xl bg-slate-50 dark:bg-[#0D0E10] border border-slate-300 dark:border-white/15 focus:border-green-500 focus:outline-none font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums text-right"
                />
              </div>

              <button
                type="button"
                data-testid="custom-amount-close"
                onClick={() => {
                  playTapSound();
                  setCustomOpen(false);
                }}
                className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-slate-100 dark:bg-white/[0.06] cursor-pointer shrink-0 whitespace-nowrap"
              >
                Presets
              </button>
            </div>
          )}

          {!stakeValidation.valid && stakeValidation.error && (
            <p
              data-testid="stake-error"
              className="text-[11px] font-medium text-red-500 dark:text-red-400 leading-tight"
            >
              {stakeValidation.error}
            </p>
          )}

          {/* 6. One primary button, solid, full width: Pick UP / Pick DOWN */}
          <button
            type="button"
            data-testid="main-action-button"
            disabled={actionDisabled}
            onClick={() => void handleMainAction()}
            className={`w-full min-h-[46px] rounded-xl font-display font-black text-base tracking-tight flex items-center justify-center gap-2 transition-colors ${
              actionDisabled
                ? 'bg-slate-200 text-slate-400 dark:bg-white/[0.07] dark:text-slate-500 cursor-not-allowed'
                : actionTone === 'claim'
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                  : actionTone === 'warn'
                    ? 'bg-[#EF4444] hover:bg-red-400 text-white cursor-pointer'
                    : actionTone === 'down'
                      ? 'bg-[#EF4444] hover:bg-red-400 text-white cursor-pointer'
                      : 'bg-[#22C55E] hover:bg-green-400 text-[#04150B] cursor-pointer'
            }`}
          >
            {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{actionLabel}</span>
          </button>
        </div>
      </div>

      {/* Info Sheet: fee, round limit, max per bet, tie/refund rules, beta notice */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Round details and rules"
          data-testid="round-info-modal"
          className="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-sm max-h-[88dvh] overflow-y-auto chat-scroll rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#22C55E] shrink-0" />
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Round Rules &amp; Limits
                </h2>
                <span className="font-mono text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  BETA
                </span>
              </div>
              <button
                type="button"
                aria-label="Close round details"
                onClick={() => {
                  playTapSound();
                  setInfoOpen(false);
                }}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-100 dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
              BETA. Real money on Base mainnet. Stakes are capped. You can lose what you put in.
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] px-3.5 py-2.5 flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Market</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                  {assetTicker ? `${assetTicker} · 60s` : '60s'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Fee</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                  {formatFeePercent(effectiveFeeBps)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Max per bet</span>
                <span
                  data-testid="max-per-bet-label"
                  className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums"
                >
                  {formatDollarUsdc(effectiveMaxStake)} USDC
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Round limit</span>
                <span
                  data-testid="round-cap-label"
                  className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums"
                >
                  {roundCap === null || roundCap === 0n
                    ? 'No round limit.'
                    : `${formatDollarUsdc(roundCap)} USDC`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Current pot</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                  {formatDollarUsdc(currentPot)} USDC
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Active round</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                  {round ? `#${round.id.toString()}` : 'Waiting'}
                </span>
              </div>
              {round && round.status === RoundStatus.Settled && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">Settlement</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white text-right tabular-nums">
                    {formatContractPrice(round.openPrice)} → {formatContractPrice(round.closePrice)} ({describeOutcome(round.outcome)})
                  </span>
                </div>
              )}
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
              <p>
                Price: NVDAc pool on Base (Aerodrome), settled by the platform worker.
              </p>
              <p>
                Rounds run on a shared 2-minute clock: 60s open to pick UP or DOWN, then 60s locked until settlement.
              </p>
              <p>
                Winners split the round pot minus the 3% fee. One-sided or tied rounds refund in full with no fee.
              </p>
              <p>
                Your first bet includes a one-time wallet setup capped at {formatDollarUsdc(APPROVAL_AMOUNT_USDC)} USDC.
              </p>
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
                className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-green-600 dark:text-green-400 hover:underline"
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
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-xs cursor-pointer"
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
