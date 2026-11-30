import { Side, type ActivityRow, type PositionData, type RoundData } from './constants';
import type { ChartEntryMarker } from './poolChart';
import { formatUsdc, shortenAddress } from './predictionMath';

export interface LiveFeedAccordionSummary {
  teaserText: string;
  potFormatted: string;
  liveCount: number;
  hasActiveUserBet: boolean;
  latestSide: 'UP' | 'DOWN' | null;
}

export function buildLiveFeedAccordionSummary(params: {
  rows: ActivityRow[];
  activeRound: RoundData | null;
  activePosition: PositionData | undefined;
  entryMarker: ChartEntryMarker | null;
  recentVolumeRounds: RoundData[];
}): LiveFeedAccordionSummary {
  const { rows, activeRound, activePosition, entryMarker, recentVolumeRounds } = params;
  const totalCurrentPool = activeRound ? activeRound.upPool + activeRound.downPool : 0n;
  const potFormatted = formatUsdc(totalCurrentPool);

  const activeRoundIdNum = activeRound ? Number(activeRound.id) : null;
  const nonZeroRows = rows.filter((r) => Number(r.amount) > 0);
  const sortedRows = [...nonZeroRows].sort((a, b) => {
    const aLive = activeRoundIdNum !== null && Number(a.round_id) === activeRoundIdNum ? 1 : 0;
    const bLive = activeRoundIdNum !== null && Number(b.round_id) === activeRoundIdNum ? 1 : 0;
    if (aLive !== bLive) return bLive - aLive;
    const ta = Date.parse(a.created_at) || 0;
    const tb = Date.parse(b.created_at) || 0;
    return tb - ta;
  });

  const liveRowsCount =
    activeRoundIdNum !== null
      ? nonZeroRows.filter((r) => Number(r.round_id) === activeRoundIdNum).length
      : nonZeroRows.length;

  const hasActiveUserBet = Boolean(
    entryMarker || (activePosition && activePosition.amount > 0n),
  );

  if (sortedRows.length > 0) {
    const latest = sortedRows[0];
    return {
      teaserText: `${shortenAddress(latest.wallet)} · $${latest.amount} ${latest.side}`,
      potFormatted,
      liveCount: liveRowsCount > 0 ? liveRowsCount : sortedRows.length,
      hasActiveUserBet,
      latestSide: latest.side,
    };
  }

  if (hasActiveUserBet) {
    const side = entryMarker
      ? entryMarker.side
      : activePosition?.side ?? Side.None;
    const sideStr = side === Side.Up ? 'UP' : side === Side.Down ? 'DOWN' : null;
    const stake = entryMarker
      ? `$${entryMarker.stakeUsdc}`
      : activePosition
        ? `$${formatUsdc(activePosition.amount)}`
        : '$0';
    return {
      teaserText: sideStr ? `Your pick · ${stake} ${sideStr}` : `Your pick · ${stake}`,
      potFormatted,
      liveCount: Math.max(1, liveRowsCount),
      hasActiveUserBet: true,
      latestSide: sideStr,
    };
  }

  if (recentVolumeRounds.length > 0) {
    const latestRound = recentVolumeRounds[0];
    const totalRoundPot = formatUsdc(latestRound.upPool + latestRound.downPool);
    return {
      teaserText: `Last round pot $${totalRoundPot}`,
      potFormatted,
      liveCount: 0,
      hasActiveUserBet: false,
      latestSide: null,
    };
  }

  return {
    teaserText: 'Tap to peek live picks',
    potFormatted,
    liveCount: 0,
    hasActiveUserBet: false,
    latestSide: null,
  };
}
