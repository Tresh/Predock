import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import {
  ASSET_TICKER,
  BASESCAN_TX_BASE_URL,
  QUICK_STAKES,
  ROUND_DURATIONS,
  RoundPhase,
  RoundStatus,
  Side,
  type PositionData,
  type RoundData,
  type RoundDuration,
} from '../lib/constants';
import {
  describeOutcome,
  formatContractPrice,
  formatFeePercent,
  formatUsdc,
  getCountdownInfo,
  getTopBarStatus,
  isPositionClaimable,
  parseUsdcInput,
  sideLabel,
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
  duration: RoundDuration;
  onDurationChange: (d: RoundDuration) => void;
  round: RoundData | null;
  position: PositionData | undefined;
  loading: boolean;
  loadError: string | null;
  authenticated: boolean;
  isWrongNetwork: boolean;
  allowance: bigint;
  txFeedback: TxFeedback;
  onResetTxFeedback: () => void;
  onQuotePayout: (roundId: bigint, side: number, amount: bigint) => Promise<bigint | null>;
  onConnectWallet: () => void;
  onSwitchNetwork: () => Promise<void>;
  onPlaceBet: (round: RoundData, side: number, amount: bigint) => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

export function RoundPanel({
  duration,
  onDurationChange,
  round,
  position,
  loading,
  loadError,
  authenticated,
  isWrongNetwork,
  allowance,
  txFeedback,
  onResetTxFeedback,
  onQuotePayout,
  onConnectWallet,
  onSwitchNetwork,
  onPlaceBet,
  onClaim,
}: RoundPanelProps) {
  const [selectedSide, setSelectedSide] = useState<number>(Side.Up);
  const [stakeInput, setStakeInput] = useState<string>('5');
  const [estimatedPayout, setEstimatedPayout] = useState<bigint | null>(null);
  const [quoting, setQuoting] = useState<boolean>(false);
  const [nowSeconds, setNowSeconds] = useState<number>(() =>
    Math.floor(Date.now() / 1000),
  );

  const prevRoundStateRef = useRef<{
    id: string;
    phase: number;
    status: number;
  } | null>(null);
  const lastTickSecondRef = useRef<number | null>(null);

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

  const parsedStake = useMemo(() => parseUsdcInput(stakeInput), [stakeInput]);
  const existingAmount = position?.amount ?? 0n;
  const stakeValidation = useMemo(
    () => validateStake(parsedStake, existingAmount),
    [parsedStake, existingAmount],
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

  useEffect(() => {
    if (!round || !userHasBet) {
      lastTickSecondRef.current = null;
      return;
    }
    const isCountingPhase =
      round.phase === RoundPhase.Betting || round.phase === RoundPhase.Locked;
    if (
      isCountingPhase &&
      countdown.secondsLeft >= 1 &&
      countdown.secondsLeft <= 5 &&
      lastTickSecondRef.current !== countdown.secondsLeft
    ) {
      lastTickSecondRef.current = countdown.secondsLeft;
      playCountdownTickSound(countdown.secondsLeft);
    }
  }, [round?.id, round?.phase, countdown.secondsLeft, userHasBet]);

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
      setEstimatedPayout(null);
      setQuoting(false);
      return;
    }

    setQuoting(true);
    const timer = window.setTimeout(() => {
      void onQuotePayout(round.id, selectedSide, parsedStake).then((payout) => {
        if (!active) return;
        setEstimatedPayout(payout);
        setQuoting(false);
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

  const needsApproval = Boolean(
    authenticated &&
      !isWrongNetwork &&
      isBettingOpen &&
      parsedStake &&
      allowance < parsedStake,
  );

  let actionLabel = 'Place bet';
  let actionDisabled = false;
  let actionTone: 'primary' | 'claim' | 'warn' = 'primary';

  if (!authenticated) {
    actionLabel = 'Connect wallet';
    actionDisabled = false;
  } else if (isWrongNetwork) {
    actionLabel = 'Switch to Base Sepolia';
    actionDisabled = false;
    actionTone = 'warn';
  } else if (currentRoundClaimable) {
    actionLabel = 'Claim';
    actionDisabled = isBusy;
    actionTone = 'claim';
  } else if (!round || !isBettingOpen) {
    actionLabel = 'Place bet';
    actionDisabled = true;
  } else if (needsApproval) {
    actionLabel = 'Approve and bet';
    actionDisabled = isBusy || !stakeValidation.valid;
  } else {
    actionLabel = 'Place bet';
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

  const upDisabled =
    !round || !isBettingOpen || userAlreadySide === Side.Down || isBusy;
  const downDisabled =
    !round || !isBettingOpen || userAlreadySide === Side.Up || isBusy;

  return (
    <section
      aria-label="Prediction round panel"
      className="shrink-0 w-full bg-white dark:bg-[#111822] border-t border-slate-200 dark:border-slate-800 px-3 pt-2.5 pb-2 shadow-[0_-4px_18px_rgba(15,23,42,0.04)] dark:shadow-[0_-4px_18px_rgba(0,0,0,0.3)]"
    >
      <div
        key={`${duration}-${round?.id?.toString() ?? 'empty'}`}
        className="max-w-2xl mx-auto flex flex-col gap-2 animate-round-swap"
      >
        {/* Top Row: Asset + Round Switch + Countdown */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <div
                role="tablist"
                aria-label="Round length"
                className="inline-flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5"
              >
                {ROUND_DURATIONS.map((d) => {
                  const active = duration === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        playTapSound();
                        onResetTxFeedback();
                        onDurationChange(d);
                      }}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {d}s
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                {ASSET_TICKER}
              </span>

              <span
                data-testid="round-status-pill"
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  roundStatusLabel === 'Live'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : roundStatusLabel === 'Settling'
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                · {roundStatusLabel}
              </span>

              {round && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  · #{round.id.toString()} · {formatFeePercent(round.feeBps)}
                </span>
              )}
            </div>

            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate">
              {!round ? (
                <span className="text-slate-500 dark:text-slate-400">
                  Price pending until settlement
                </span>
              ) : round.status === RoundStatus.Settled ? (
                <span>
                  Settled price:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatContractPrice(round.openPrice)}
                  </strong>
                  {' → '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatContractPrice(round.closePrice)}
                  </strong>
                  <span className="text-slate-500 dark:text-slate-400">
                    {' · '}
                    {describeOutcome(round.outcome)}
                  </span>
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  Price pending until settlement
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-end shrink-0">
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-none mb-0.5">
              {round ? countdown.label : 'Waiting'}
            </span>
            <span
              data-testid="round-countdown"
              className={`font-display font-black text-3xl sm:text-4xl leading-none tracking-tight tabular-nums ${
                !round
                  ? 'text-slate-400 dark:text-slate-500'
                  : round.phase === RoundPhase.Betting && countdown.secondsLeft <= 5
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {round ? countdown.formatted : '--:--'}
            </span>
          </div>
        </div>

        {/* Loading or Empty state banner */}
        {loading && !round ? (
          <div className="flex items-center justify-center gap-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Loading Base Sepolia rounds...</span>
          </div>
        ) : !round ? (
          <div
            data-testid="waiting-round-banner"
            className="flex items-center justify-center py-1.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 text-center"
          >
            {loadError ? loadError : 'No open rounds yet. The next round opens automatically.'}
          </div>
        ) : null}

        {/* BIG UP & DOWN BUTTONS */}
        <div data-tour="directions" className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={upDisabled}
            aria-pressed={selectedSide === Side.Up}
            onClick={() => {
              playSideSelectSound(Side.Up);
              onResetTxFeedback();
              setSelectedSide(Side.Up);
            }}
            className={`min-h-[68px] sm:min-h-[82px] rounded-2xl p-2 flex flex-col items-center justify-center gap-0.5 border-2 transition-all duration-150 ${
              upDisabled
                ? 'opacity-50 cursor-not-allowed bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800/60 dark:text-emerald-300'
                : selectedSide === Side.Up
                  ? 'cursor-pointer bg-emerald-600 border-emerald-700 text-white shadow-md shadow-emerald-600/20 scale-[1.01]'
                  : 'cursor-pointer bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:border-emerald-700 dark:text-emerald-300 active:scale-[0.98]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <ArrowUp className="w-6 h-6 stroke-[3]" />
              <span className="font-display font-black text-2xl tracking-tight">
                UP
              </span>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums opacity-95">
              {round ? `${formatUsdc(round.upPool)} USDC` : '0 USDC'}
            </span>
          </button>

          <button
            type="button"
            disabled={downDisabled}
            aria-pressed={selectedSide === Side.Down}
            onClick={() => {
              playSideSelectSound(Side.Down);
              onResetTxFeedback();
              setSelectedSide(Side.Down);
            }}
            className={`min-h-[68px] sm:min-h-[82px] rounded-2xl p-2 flex flex-col items-center justify-center gap-0.5 border-2 transition-all duration-150 ${
              downDisabled
                ? 'opacity-50 cursor-not-allowed bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800/60 dark:text-rose-300'
                : selectedSide === Side.Down
                  ? 'cursor-pointer bg-rose-600 border-rose-700 text-white shadow-md shadow-rose-600/20 scale-[1.01]'
                  : 'cursor-pointer bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-800 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:border-rose-700 dark:text-rose-300 active:scale-[0.98]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <ArrowDown className="w-6 h-6 stroke-[3]" />
              <span className="font-display font-black text-2xl tracking-tight">
                DOWN
              </span>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums opacity-95">
              {round ? `${formatUsdc(round.downPool)} USDC` : '0 USDC'}
            </span>
          </button>
        </div>

        {/* One-side-per-round indicator */}
        {userAlreadySide !== Side.None && (
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 text-center">
            You already bet {sideLabel(userAlreadySide)} in this round.
          </p>
        )}

        {/* Stake row + payout + action */}
        <div data-tour="stake-cta" className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="stake-amount-input" className="sr-only">
                Stake amount in USDC
              </label>
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400 dark:text-slate-500 pointer-events-none">
                $
              </span>
              <input
                id="stake-amount-input"
                type="text"
                inputMode="decimal"
                value={stakeInput}
                onChange={(e) => {
                  onResetTxFeedback();
                  setStakeInput(e.target.value);
                }}
                placeholder="1 - 100"
                disabled={isBusy}
                className="w-full h-9 pl-6 pr-12 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-slate-900 dark:focus:border-emerald-400 focus:bg-white dark:focus:bg-slate-950 focus:outline-none font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
                USDC
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {QUICK_STAKES.map((preset) => {
                const isSelected = stakeInput.trim() === String(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      playTapSound();
                      onResetTxFeedback();
                      setStakeInput(String(preset));
                    }}
                    className={`h-9 min-w-[40px] px-2 rounded-xl font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700'
                    }`}
                  >
                    ${preset}
                  </button>
                );
              })}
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

          {/* Estimated payout line */}
          <div className="flex items-center justify-between text-xs px-0.5">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Estimated payout
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {quoting ? (
                'Calculating...'
              ) : estimatedPayout !== null ? (
                `${formatUsdc(estimatedPayout)} USDC`
              ) : (
                '—'
              )}
            </span>
          </div>

          {/* Transaction status feedback */}
          {(txFeedback.stage !== 'idle' || isWrongNetwork) && (
            <div
              role="status"
              className={`px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
                isWrongNetwork || txFeedback.stage === 'failed'
                  ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/15 dark:border-rose-500/35 dark:text-rose-200'
                  : txFeedback.stage === 'confirmed'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/35 dark:text-emerald-200'
                    : 'bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-500/15 dark:border-blue-500/35 dark:text-blue-200'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                {(txFeedback.stage === 'confirm_wallet' ||
                  txFeedback.stage === 'pending') && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                )}
                <span className="truncate">
                  {isWrongNetwork
                    ? 'Switch your wallet to Base Sepolia.'
                    : txFeedback.message}
                </span>
              </span>

              {txFeedback.txHash && (
                <a
                  href={`${BASESCAN_TX_BASE_URL}${txFeedback.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] underline shrink-0"
                >
                  <span>Basescan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Main Action Button */}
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
        </div>
      </div>
    </section>
  );
}
