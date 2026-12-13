import { RoundPhase, RoundStatus, Side, type PositionData, type RoundData } from './constants';
import type { ChartEntryMarker } from './poolChart';
import { formatUsdc } from './predictionMath';

const ENTRY_STORAGE_PREFIX = 'predock_entry_v1_';

function storageKey(walletAddress: string, roundId: string): string {
  return `${ENTRY_STORAGE_PREFIX}${walletAddress.toLowerCase()}_${roundId}`;
}

export function saveRoundEntryMarker(
  walletAddress: string,
  marker: ChartEntryMarker,
): void {
  if (typeof window === 'undefined' || !walletAddress) return;
  try {
    window.localStorage.setItem(
      storageKey(walletAddress, marker.roundId),
      JSON.stringify(marker),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRoundEntryMarker(
  walletAddress: string | undefined,
  roundId: string,
): ChartEntryMarker | null {
  if (typeof window === 'undefined' || !walletAddress) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(walletAddress, roundId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChartEntryMarker>;
    if (
      typeof parsed.entryPrice === 'number' &&
      parsed.entryPrice > 0 &&
      typeof parsed.entryTimestampSec === 'number' &&
      parsed.entryTimestampSec > 0 &&
      (parsed.side === Side.Up || parsed.side === Side.Down)
    ) {
      return {
        roundId: String(parsed.roundId ?? roundId),
        side: parsed.side,
        stakeUsdc: Number(parsed.stakeUsdc ?? 0),
        estimatedPayoutUsdc: Number(parsed.estimatedPayoutUsdc ?? 0),
        entryTimestampSec: parsed.entryTimestampSec,
        entryPrice: parsed.entryPrice,
        lockTimeSec: parsed.lockTimeSec,
        endTimeSec: parsed.endTimeSec,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseContractPriceNumber(rawPrice: bigint): number | null {
  if (rawPrice <= 0n) return null;
  const decimals = rawPrice >= 10n ** 15n ? 18 : 8;
  const divisor = 10 ** decimals;
  const val = Number(rawPrice) / divisor;
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function computeLivePositionPayoutUsdc(
  round: Pick<RoundData, 'upPool' | 'downPool' | 'distributable' | 'feeBps'>,
  side: number,
  stakeAmount: bigint,
): number {
  const stakeNum = Number(formatUsdc(stakeAmount, 6));
  if (!(stakeNum > 0)) return 0;

  const totalPool = round.upPool + round.downPool;
  const winningPool = side === Side.Up ? round.upPool : round.downPool;
  if (totalPool <= 0n || winningPool <= 0n) return stakeNum;

  const effectiveDistributable =
    round.distributable > 0n
      ? round.distributable
      : (totalPool * BigInt(Math.max(0, 10_000 - round.feeBps))) / 10_000n;

  const estPayout = (stakeAmount * effectiveDistributable) / winningPool;
  const num = Number(formatUsdc(estPayout, 6));
  return Number.isFinite(num) && num > 0 ? num : stakeNum;
}

export function resolveActiveEntryMarker(params: {
  walletAddress?: string;
  round: RoundData | null;
  position: PositionData | undefined;
  livePrice: number | null;
  demoBetEnabled?: boolean;
  nowSec?: number;
}): ChartEntryMarker | null {
  const {
    walletAddress,
    round,
    position,
    livePrice,
    demoBetEnabled = false,
    nowSec = Math.floor(Date.now() / 1000),
  } = params;

  if (round && position && position.amount > 0n && round.status !== RoundStatus.Settled && round.phase !== RoundPhase.Final) {
    const roundIdStr = round.id.toString();
    const stored = loadRoundEntryMarker(walletAddress, roundIdStr);
    const liveEstPayout = computeLivePositionPayoutUsdc(
      round,
      position.side,
      position.amount,
    );

    if (stored) {
      return {
        ...stored,
        estimatedPayoutUsdc: liveEstPayout,
        lockTimeSec: Number(round.lockTime),
        endTimeSec: Number(round.endTime),
      };
    }

    const openPriceNum = parseContractPriceNumber(round.openPrice);
    const fallbackPrice = openPriceNum ?? livePrice;
    if (!fallbackPrice || fallbackPrice <= 0) return null;

    const inferredStart = Math.max(
      1,
      Number(round.lockTime) - Math.max(15, round.duration),
    );
    return {
      roundId: roundIdStr,
      side: position.side,
      stakeUsdc: Number(formatUsdc(position.amount, 6)),
      estimatedPayoutUsdc: liveEstPayout,
      entryTimestampSec: inferredStart,
      entryPrice: fallbackPrice,
      lockTimeSec: Number(round.lockTime),
      endTimeSec: Number(round.endTime),
    };
  }

  // Deterministic preview marker when ?demo_bet=1 is explicitly enabled
  if (demoBetEnabled && livePrice && livePrice > 0) {
    return {
      roundId: 'demo',
      side: Side.Up,
      stakeUsdc: 10,
      estimatedPayoutUsdc: 19.2,
      entryTimestampSec: nowSec - 18,
      entryPrice: Number((livePrice * 0.9992).toFixed(4)),
      lockTimeSec: nowSec + 12,
      endTimeSec: nowSec + 25,
    };
  }

  return null;
}
