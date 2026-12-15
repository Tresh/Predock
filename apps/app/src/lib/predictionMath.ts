import {
  MAX_STAKE_USDC,
  MIN_STAKE_USDC,
  RoundDuration,
  RoundOutcome,
  RoundPhase,
  RoundStatus,
  Side,
  USDC_DECIMALS,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from './constants';

const USDC_SCALE = 10n ** BigInt(USDC_DECIMALS);

export function parseUsdcInput(raw: string): bigint | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d*)?$/.test(trimmed)) return null;

  const [wholePart, fracPart = ''] = trimmed.split('.');
  if (fracPart.length > USDC_DECIMALS) return null;

  const paddedFrac = fracPart.padEnd(USDC_DECIMALS, '0');
  const whole = BigInt(wholePart || '0');
  const frac = BigInt(paddedFrac || '0');
  return whole * USDC_SCALE + frac;
}

export function formatUsdc(amount: bigint, maxDecimals = 2): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const whole = abs / USDC_SCALE;
  const rem = abs % USDC_SCALE;

  if (rem === 0n || maxDecimals <= 0) {
    return `${negative ? '-' : ''}${whole.toString()}`;
  }

  const fracFull = rem.toString().padStart(USDC_DECIMALS, '0');
  const sliced = fracFull.slice(0, maxDecimals).replace(/0+$/, '');
  if (!sliced) {
    return `${negative ? '-' : ''}${whole.toString()}`;
  }
  return `${negative ? '-' : ''}${whole.toString()}.${sliced}`;
}

export function formatSignedUsdc(amount: bigint, maxDecimals = 2): string {
  const formatted = formatUsdc(amount, maxDecimals);
  if (amount > 0n) return `+${formatted} USDC`;
  return `${formatted} USDC`;
}

export function formatUsdcFixed(amount: bigint, decimals = 2): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const whole = abs / USDC_SCALE;
  const rem = abs % USDC_SCALE;
  const wholeStr = whole.toLocaleString('en-US');

  if (decimals <= 0) {
    return `${negative ? '-' : ''}${wholeStr}`;
  }

  const fracFull = rem.toString().padStart(USDC_DECIMALS, '0');
  const sliced = fracFull.slice(0, decimals).padEnd(decimals, '0');
  return `${negative ? '-' : ''}${wholeStr}.${sliced}`;
}

export function formatDollarUsdc(amount: bigint, decimals = 2): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  return `${negative ? '-' : ''}$${formatUsdcFixed(abs, decimals)}`;
}

export function formatDollarNumber(amount: number, decimals = 2): string {
  if (!Number.isFinite(amount)) return '$0.00';
  const negative = amount < 0;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${negative ? '-' : ''}$${formatted}`;
}

export function formatSignedDollarUsdc(amount: bigint, decimals = 2): string {
  const abs = amount < 0n ? -amount : amount;
  const prefix = amount > 0n ? '+' : amount < 0n ? '-' : '';
  return `${prefix}$${formatUsdcFixed(abs, decimals)} USDC`;
}

export function formatContractPrice(rawPrice: bigint): string {
  if (rawPrice <= 0n) return '--';

  // Tokenized stock / USD feeds are 8 decimals; guard for 18-decimal adapters as well
  const decimals = rawPrice >= 10n ** 15n ? 18 : 8;
  const scale = 10n ** BigInt(decimals);
  const whole = rawPrice / scale;
  const rem = rawPrice % scale;
  const cents = rem / 10n ** BigInt(decimals - 2);
  return `$${whole.toLocaleString('en-US')}.${cents.toString().padStart(2, '0')}`;
}

export function formatRoundPriceCell(
  rawPrice: bigint,
  round: Pick<RoundData, 'status' | 'outcome'>,
): string {
  if (round.status !== RoundStatus.Settled) return 'Pending';
  if (rawPrice > 0n) return formatContractPrice(rawPrice);
  if (round.outcome === RoundOutcome.Refund) return 'No price';
  return '--';
}

export function getSettlementDetailNote(
  round: Pick<RoundData, 'status' | 'outcome' | 'upPool' | 'downPool' | 'openPrice' | 'closePrice'>,
): string {
  if (round.status !== RoundStatus.Settled) {
    return 'Price pending until settlement';
  }
  if (round.outcome === RoundOutcome.Refund) {
    if (round.upPool === 0n || round.downPool === 0n) {
      return 'Refunded: one-sided round (prices skipped)';
    }
    if (round.openPrice === 0n || round.closePrice === 0n) {
      return 'Refunded: settled without prices';
    }
    return 'Refunded: tied open and close price';
  }
  return 'Settled on-chain';
}

export interface StakeValidationOptions {
  minStake?: bigint;
  maxStake?: bigint;
  roundCap?: bigint | null;
  currentPot?: bigint;
}

export function validateStake(
  stake: bigint | null,
  existingUserAmount: bigint = 0n,
  options: StakeValidationOptions = {},
): { valid: boolean; error: string | null } {
  const minStake =
    options.minStake && options.minStake > 0n ? options.minStake : MIN_STAKE_USDC;
  const maxStake =
    options.maxStake && options.maxStake > 0n ? options.maxStake : MAX_STAKE_USDC;

  const minLabel = formatUsdc(minStake);
  const maxLabel = formatUsdc(maxStake);

  if (stake === null || stake <= 0n) {
    return {
      valid: false,
      error:
        minStake === maxStake
          ? `Enter a stake of ${maxLabel} USDC.`
          : `Enter a stake between ${minLabel} and ${maxLabel} USDC.`,
    };
  }
  if (stake < minStake) {
    return { valid: false, error: `Minimum stake is ${minLabel} USDC.` };
  }
  if (existingUserAmount + stake > maxStake) {
    if (existingUserAmount === 0n) {
      return {
        valid: false,
        error: `Your stake is outside the allowed range (${maxLabel} USDC max per bet).`,
      };
    }
    const remaining = maxStake - existingUserAmount;
    if (remaining <= 0n) {
      return {
        valid: false,
        error: `You reached the ${maxLabel} USDC max per bet for this round.`,
      };
    }
    return {
      valid: false,
      error: `Maximum total is ${maxLabel} USDC per round (${formatUsdc(remaining)} USDC left).`,
    };
  }

  const roundCap = options.roundCap ?? 0n;
  const currentPot = options.currentPot ?? 0n;
  if (roundCap > 0n && currentPot + stake > roundCap) {
    const remainingRound = roundCap - currentPot;
    if (remainingRound <= 0n) {
      return {
        valid: false,
        error: 'This round is full. Try the next round.',
      };
    }
    return {
      valid: false,
      error: `Round limit is ${formatUsdc(roundCap)} USDC (${formatUsdc(remainingRound)} USDC left).`,
    };
  }

  return { valid: true, error: null };
}

export function isPositionClaimable(
  roundStatus: number,
  roundOutcome: number,
  position: PositionData | null | undefined,
): boolean {
  if (!position) return false;
  if (roundStatus !== RoundStatus.Settled) return false;
  if (position.amount <= 0n) return false;
  if (position.claimed) return false;
  return roundOutcome === RoundOutcome.Refund || roundOutcome === position.side;
}

export type MarketStatusLabel = 'Live' | 'Locked' | 'Settling';

export function getTopBarStatus(
  phase: number | null,
  hasRound: boolean,
): MarketStatusLabel {
  if (!hasRound || phase === null) return 'Locked';
  if (phase === RoundPhase.Betting) return 'Live';
  if (phase === RoundPhase.AwaitingSettlement) return 'Settling';
  return 'Locked';
}

export const SHARED_ROUND_PERIOD_SECONDS = 120 as const;

export function isHiddenEmptyRound(
  round: Pick<RoundData, 'upPool' | 'downPool' | 'phase'>,
): boolean {
  return (
    round.upPool === 0n &&
    round.downPool === 0n &&
    round.phase !== RoundPhase.Betting
  );
}

export function getOverallMarketStatus(
  rounds: Array<Pick<RoundData, 'phase'> & Partial<Pick<RoundData, 'upPool' | 'downPool'>>>,
): MarketStatusLabel {
  const visible = rounds.filter((r) => {
    if (r.upPool !== undefined && r.downPool !== undefined) {
      return !isHiddenEmptyRound({
        upPool: r.upPool,
        downPool: r.downPool,
        phase: r.phase,
      });
    }
    return true;
  });
  if (visible.some((r) => r.phase === RoundPhase.Betting)) return 'Live';
  if (visible.some((r) => r.phase === RoundPhase.AwaitingSettlement)) return 'Settling';
  return 'Locked';
}

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function getNextSharedStartTimestamp(nowSeconds: number): number {
  const safeNow = Number.isFinite(nowSeconds) ? Math.floor(nowSeconds) : 0;
  return (
    Math.floor(safeNow / SHARED_ROUND_PERIOD_SECONDS) * SHARED_ROUND_PERIOD_SECONDS +
    SHARED_ROUND_PERIOD_SECONDS
  );
}

export function formatNextRoundCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getSharedRoundCountdown(nowSeconds: number): {
  nextStartSec: number;
  secondsLeft: number;
  formatted: string;
  label: string;
} {
  const safeNow = Number.isFinite(nowSeconds) ? Math.floor(nowSeconds) : 0;
  const nextStartSec = getNextSharedStartTimestamp(safeNow);
  const secondsLeft = Math.max(0, nextStartSec - safeNow);
  const formatted = formatNextRoundCountdown(secondsLeft);
  return {
    nextStartSec,
    secondsLeft,
    formatted,
    label: `Next round in ${formatted}`,
  };
}

export function getCountdownInfo(
  round: Pick<RoundData, 'lockTime' | 'endTime' | 'phase' | 'status'> | null,
  nowSeconds: number,
): { label: string; secondsLeft: number; formatted: string } {
  if (!round) {
    return { label: 'Waiting', secondsLeft: 0, formatted: '--:--' };
  }

  const lock = Number(round.lockTime);
  const end = Number(round.endTime);

  if (round.phase === RoundPhase.Betting) {
    const left = Math.max(0, lock - nowSeconds);
    return {
      label: 'Locks in',
      secondsLeft: left,
      formatted: formatCountdown(left),
    };
  }

  if (round.phase === RoundPhase.Locked) {
    const left = Math.max(0, end - nowSeconds);
    return {
      label: 'Round ends in',
      secondsLeft: left,
      formatted: formatCountdown(left),
    };
  }

  if (round.phase === RoundPhase.AwaitingSettlement) {
    return {
      label: 'Awaiting settlement',
      secondsLeft: 0,
      formatted: '00:00',
    };
  }

  return {
    label: 'Final',
    secondsLeft: 0,
    formatted: '00:00',
  };
}

export interface RoundDisplayState {
  hasBets: boolean;
  isBettingActive: boolean;
  isRunningRound: boolean;
  isSettlingWithBets: boolean;
  isWaitingForNextRound: boolean;
  activeSecondsLeft: number;
  activeFormatted: string;
  nextRoundSecondsLeft: number;
  nextRoundFormatted: string;
  nextRoundLabel: string;
}

export function getRoundDisplayState(
  round: Pick<RoundData, 'lockTime' | 'endTime' | 'phase' | 'status' | 'upPool' | 'downPool'> | null,
  nowSeconds: number,
): RoundDisplayState {
  const safeNow = Number.isFinite(nowSeconds) ? Math.floor(nowSeconds) : 0;
  const shared = getSharedRoundCountdown(safeNow);
  const hasBets = Boolean(round && (round.upPool > 0n || round.downPool > 0n));

  if (!round || round.status !== RoundStatus.Open) {
    return {
      hasBets,
      isBettingActive: false,
      isRunningRound: false,
      isSettlingWithBets: false,
      isWaitingForNextRound: true,
      activeSecondsLeft: 0,
      activeFormatted: '00:00',
      nextRoundSecondsLeft: shared.secondsLeft,
      nextRoundFormatted: shared.formatted,
      nextRoundLabel: shared.label,
    };
  }

  const lock = Number(round.lockTime);
  const end = Number(round.endTime);

  const isBettingActive =
    round.phase === RoundPhase.Betting && safeNow < lock;
  const isRunningRound =
    (round.phase === RoundPhase.Locked && safeNow < end) ||
    (round.phase === RoundPhase.Betting && safeNow >= lock && safeNow < end && hasBets);
  const isSettlingWithBets =
    hasBets &&
    (round.phase === RoundPhase.AwaitingSettlement ||
      (round.phase === RoundPhase.Locked && safeNow >= end) ||
      (round.phase === RoundPhase.Betting && safeNow >= end));

  const isWaitingForNextRound =
    !isBettingActive && !isRunningRound && !isSettlingWithBets;

  const activeSecondsLeft = isBettingActive
    ? Math.max(0, lock - safeNow)
    : isRunningRound
      ? Math.max(0, end - safeNow)
      : 0;

  const nextRoundSecondsLeft =
    isRunningRound && end > safeNow
      ? end - safeNow
      : shared.secondsLeft;
  const nextRoundFormatted = formatNextRoundCountdown(nextRoundSecondsLeft);

  return {
    hasBets,
    isBettingActive,
    isRunningRound,
    isSettlingWithBets,
    isWaitingForNextRound,
    activeSecondsLeft,
    activeFormatted: formatCountdown(activeSecondsLeft),
    nextRoundSecondsLeft,
    nextRoundFormatted,
    nextRoundLabel: `Next round in ${nextRoundFormatted}`,
  };
}

export function shortenAddress(address: string): string {
  if (typeof address !== 'string') return '';
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function formatCompactWalletLabel(address: string): string {
  if (typeof address !== 'string') return '';
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 4)}..${address.slice(-3)}`;
}

export function formatRelativeShortTime(
  isoDate: string,
  nowMs: number = Date.now(),
): string {
  if (typeof isoDate !== 'string') return '';
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 10) return 'now';
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

export function assetHasOpenRound(
  rounds: ReadonlyArray<
    Pick<RoundData, 'assetId' | 'status' | 'phase'> &
      Partial<Pick<RoundData, 'upPool' | 'downPool'>>
  >,
  assetId: number | null | undefined,
): boolean {
  if (assetId === null || assetId === undefined) return false;
  return rounds.some((r) => {
    if (r.assetId !== assetId || r.status !== RoundStatus.Open) return false;
    if (r.phase === RoundPhase.Betting) return true;
    if (r.phase === RoundPhase.Locked) {
      if (r.upPool !== undefined && r.downPool !== undefined) {
        return r.upPool > 0n || r.downPool > 0n;
      }
      return true;
    }
    return false;
  });
}

export function selectRoundForDuration(
  rounds: RoundData[],
  duration: RoundDuration,
  assetId?: number | null,
): RoundData | null {
  if (assetId === null || assetId === undefined) return null;
  const matching = rounds
    .filter((r) => r.assetId === assetId && r.duration === duration)
    .filter((r) => !isHiddenEmptyRound(r))
    .sort((a, b) => Number(b.id - a.id));

  if (matching.length === 0) return null;

  const active = matching.find(
    (r) =>
      r.phase === RoundPhase.Betting ||
      r.phase === RoundPhase.Locked ||
      r.phase === RoundPhase.AwaitingSettlement,
  );
  if (active) return active;

  const latest = matching[0];
  if (latest.upPool > 0n || latest.downPool > 0n) {
    return latest;
  }

  return null;
}

export function filterActiveActivityRows(
  rows: ActivityRow[],
  rounds: ReadonlyArray<Pick<RoundData, 'id' | 'status' | 'phase'>>,
): ActivityRow[] {
  if (rows.length === 0 || rounds.length === 0) return [];

  const roundMap = new Map<number, Pick<RoundData, 'id' | 'status' | 'phase'>>();
  let maxRoundId = 0;
  for (const r of rounds) {
    const idNum = Number(r.id);
    roundMap.set(idNum, r);
    if (idNum > maxRoundId) {
      maxRoundId = idNum;
    }
  }

  return rows.filter((row) => {
    if (!(Number(row.amount) > 0)) return false;
    const roundId = Number(row.round_id);
    if (!Number.isFinite(roundId) || roundId <= 0) return false;

    const round = roundMap.get(roundId);
    if (round) {
      return (
        round.status !== RoundStatus.Settled &&
        round.phase !== RoundPhase.Final
      );
    }

    // Any round older than or within the loaded window that wasn't active has already run
    return roundId > maxRoundId;
  });
}

export function filterNonZeroHistoryRounds(
  rounds: RoundData[],
  positions: Record<string, PositionData>,
): RoundData[] {
  return rounds.filter((r) => {
    const pos = positions[r.id.toString()];
    const hasVolume = r.upPool > 0n || r.downPool > 0n;
    const hasUserBet = Boolean(pos && pos.amount > 0n);
    return hasVolume || hasUserBet;
  });
}

export function filterMyBetRounds(
  rounds: RoundData[],
  positions: Record<string, PositionData>,
): RoundData[] {
  return rounds.filter((r) => {
    const pos = positions[r.id.toString()];
    return Boolean(pos && pos.amount > 0n);
  });
}

export type UserRoundResultLabel = 'Won' | 'Lost' | 'Refunded';

export function getUserRoundResultLabel(
  round: Pick<RoundData, 'status' | 'outcome'>,
  position: PositionData,
): UserRoundResultLabel | null {
  if (round.status !== RoundStatus.Settled || position.amount <= 0n) {
    return null;
  }
  if (round.outcome === RoundOutcome.Refund) return 'Refunded';
  if (round.outcome === position.side) return 'Won';
  return 'Lost';
}

export interface HistorySummary {
  wins: number;
  losses: number;
  refunds: number;
  pending: number;
  netPnl: bigint;
}

export function calculateHistorySummary(
  rounds: ReadonlyArray<
    Pick<
      RoundData,
      'id' | 'status' | 'outcome' | 'upPool' | 'downPool' | 'distributable' | 'feeBps'
    >
  >,
  positions: Record<string, PositionData>,
): HistorySummary {
  let wins = 0;
  let losses = 0;
  let refunds = 0;
  let pending = 0;
  let netPnl = 0n;

  for (const round of rounds) {
    const pos = positions[round.id.toString()];
    if (!pos || pos.amount <= 0n) continue;

    if (round.status !== RoundStatus.Settled) {
      pending += 1;
      continue;
    }

    if (round.outcome === RoundOutcome.Refund) {
      refunds += 1;
      continue;
    }

    if (round.outcome === pos.side) {
      wins += 1;
      const winningPool =
        round.outcome === RoundOutcome.Up ? round.upPool : round.downPool;
      const totalPool = round.upPool + round.downPool;
      const effectiveDistributable =
        round.distributable > 0n
          ? round.distributable
          : (totalPool * BigInt(Math.max(0, 10_000 - round.feeBps))) / 10_000n;
      const payout =
        winningPool > 0n
          ? (pos.amount * effectiveDistributable) / winningPool
          : pos.amount;
      netPnl += payout - pos.amount;
    } else if (
      round.outcome === RoundOutcome.Up ||
      round.outcome === RoundOutcome.Down
    ) {
      losses += 1;
      netPnl -= pos.amount;
    }
  }

  return { wins, losses, refunds, pending, netPnl };
}

export function formatFeePercent(feeBps: number): string {
  const pct = feeBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/0+$/, '')}%`;
}

export function describeOutcome(outcome: number): string {
  switch (outcome) {
    case RoundOutcome.Up:
      return 'UP won';
    case RoundOutcome.Down:
      return 'DOWN won';
    case RoundOutcome.Refund:
      return 'Refund';
    default:
      return 'Pending';
  }
}

export function sideLabel(side: number): 'UP' | 'DOWN' | 'NONE' {
  if (side === Side.Up) return 'UP';
  if (side === Side.Down) return 'DOWN';
  return 'NONE';
}

export function estimateSideMultiplier(
  upPool: bigint,
  downPool: bigint,
  feeBps: number,
  side: number,
): string | null {
  const total = upPool + downPool;
  const sidePool = side === Side.Up ? upPool : side === Side.Down ? downPool : 0n;
  if (total <= 0n || sidePool <= 0n) return null;

  const netTotal = (Number(total) * Math.max(0, 10_000 - feeBps)) / 10_000;
  const mult = netTotal / Number(sidePool);
  if (!Number.isFinite(mult) || mult <= 0) return null;
  return `${mult.toFixed(2)}x`;
}

export function estimateSidePayoutUsdc(
  upPool: bigint,
  downPool: bigint,
  feeBps: number,
  side: number,
  stakeAmount: bigint | null,
): bigint | null {
  if (!stakeAmount || stakeAmount <= 0n) return null;
  if (side !== Side.Up && side !== Side.Down) return null;

  const sidePool = (side === Side.Up ? upPool : downPool) + stakeAmount;
  const totalPool = upPool + downPool + stakeAmount;
  if (sidePool <= 0n || totalPool <= 0n) return null;

  const netBps = BigInt(Math.max(0, 10_000 - feeBps));
  const distributable = (totalPool * netBps) / 10_000n;
  return (stakeAmount * distributable) / sidePool;
}

export function hasOppositePoolMoney(
  upPool: bigint,
  downPool: bigint,
  side: number,
): boolean {
  if (side === Side.Up) return downPool > 0n;
  if (side === Side.Down) return upPool > 0n;
  return false;
}

export function computePoolSplit(
  upPool: bigint,
  downPool: bigint,
): { upPct: number; downPct: number; hasVolume: boolean } {
  const total = upPool + downPool;
  if (total <= 0n) {
    return { upPct: 50, downPct: 50, hasVolume: false };
  }
  const upPct = Math.round((Number(upPool) / Number(total)) * 100);
  const clampedUp = Math.max(0, Math.min(100, upPct));
  return {
    upPct: clampedUp,
    downPct: 100 - clampedUp,
    hasVolume: true,
  };
}

const CONTRACT_ERROR_MAP: Array<[string, string]> = [
  ['OppositeSideBet', 'You already bet the other side in this round.'],
  ['BettingClosed', 'Betting is closed for this round.'],
  ['RoundCapExceeded', 'This round is full. Try the next round.'],
  ['StakeOutOfRange', 'Your stake is outside the allowed range (1 USDC max per bet).'],
  ['RoundNotOpen', 'This round is no longer open.'],
  ['AlreadyClaimed', 'You already claimed this round.'],
  ['NotAWinner', 'Your side did not win this round.'],
  ['NothingToClaim', 'There is nothing to claim here.'],
  ['AssetDisabled', 'Rounds for this market are paused right now.'],
  ['InvalidDuration', 'That round length is not available.'],
];

export function mapContractError(err: unknown): string {
  if (!err) return 'Transaction failed. Please try again.';

  const parts: string[] = [];
  if (typeof err === 'string') {
    parts.push(err);
  } else if (typeof err === 'object') {
    const anyErr = err as {
      shortMessage?: unknown;
      message?: unknown;
      reason?: unknown;
      data?: { errorName?: unknown };
      cause?: unknown;
    };
    if (typeof anyErr.data?.errorName === 'string') parts.push(anyErr.data.errorName);
    if (typeof anyErr.reason === 'string') parts.push(anyErr.reason);
    if (typeof anyErr.shortMessage === 'string') parts.push(anyErr.shortMessage);
    if (typeof anyErr.message === 'string') parts.push(anyErr.message);
    if (anyErr.cause && typeof anyErr.cause === 'object') {
      const c = anyErr.cause as { shortMessage?: unknown; message?: unknown; reason?: unknown };
      if (typeof c.reason === 'string') parts.push(c.reason);
      if (typeof c.shortMessage === 'string') parts.push(c.shortMessage);
      if (typeof c.message === 'string') parts.push(c.message);
    }
  }

  const combined = parts.join(' ');

  for (const [key, friendly] of CONTRACT_ERROR_MAP) {
    if (combined.includes(key)) {
      return friendly;
    }
  }

  if (
    /chain|network|8453|wrong network|switch.*chain/i.test(combined) &&
    !/execution reverted/i.test(combined)
  ) {
    return 'Switch your wallet to Base.';
  }

  if (/user rejected|user denied|rejected the request|cancelled/i.test(combined)) {
    return 'Transaction cancelled in wallet.';
  }

  if (/insufficient funds|transfer amount exceeds balance/i.test(combined)) {
    return 'Insufficient USDC or Base ETH for gas.';
  }

  const rawShortMsg =
    typeof err === 'object' && err !== null && 'shortMessage' in err
      ? (err as { shortMessage?: unknown }).shortMessage
      : undefined;
  const shortMsg = typeof rawShortMsg === 'string' ? rawShortMsg.trim() : '';
  if (shortMsg && shortMsg !== '[object Object]' && shortMsg.length <= 110) {
    return shortMsg;
  }

  return 'Transaction failed. Please try again.';
}
