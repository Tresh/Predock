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

export function getCurrentSessionActivityRows(
  rows: ActivityRow[],
  activeRound: RoundData | null,
): ActivityRow[] {
  if (!activeRound) return [];
  const activeRoundIdNum = Number(activeRound.id);
  if (!Number.isFinite(activeRoundIdNum) || activeRoundIdNum <= 0) return [];

  const seenKeys = new Set<string>();
  return rows
    .filter((r) => {
      if (!(Number(r.amount) > 0)) return false;
      if (Number(r.round_id) !== activeRoundIdNum) return false;
      if (r.asset_id != null && Number(r.asset_id) !== activeRound.assetId) return false;
      const dedupeKey = r.tx_hash || r.id || `${r.wallet}-${r.created_at}-${r.amount}`;
      if (seenKeys.has(dedupeKey)) return false;
      seenKeys.add(dedupeKey);
      return true;
    })
    .sort((a, b) => {
      const ta = Date.parse(a.created_at) || 0;
      const tb = Date.parse(b.created_at) || 0;
      return tb - ta;
    });
}

export function buildLiveFeedAccordionSummary(params: {
  rows: ActivityRow[];
  activeRound: RoundData | null;
  activePosition: PositionData | undefined;
  entryMarker: ChartEntryMarker | null;
}): LiveFeedAccordionSummary {
  const { rows, activeRound, activePosition, entryMarker } = params;
  const totalCurrentPool = activeRound ? activeRound.upPool + activeRound.downPool : 0n;
  const potFormatted = formatUsdc(totalCurrentPool);

  const sessionRows = getCurrentSessionActivityRows(rows, activeRound);
  const hasActiveUserBet = Boolean(
    activeRound && (entryMarker || (activePosition && activePosition.amount > 0n)),
  );

  if (sessionRows.length > 0) {
    const latest = sessionRows[0];
    return {
      teaserText: `${shortenAddress(latest.wallet)} · $${latest.amount} ${latest.side}`,
      potFormatted,
      liveCount: sessionRows.length,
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
      liveCount: 1,
      hasActiveUserBet: true,
      latestSide: sideStr,
    };
  }

  if (activeRound && totalCurrentPool > 0n) {
    return {
      teaserText: `▲ $${formatUsdc(activeRound.upPool)} · ▼ $${formatUsdc(activeRound.downPool)}`,
      potFormatted,
      liveCount: 0,
      hasActiveUserBet: false,
      latestSide: null,
    };
  }

  return {
    teaserText: activeRound ? 'No picks in this round yet' : 'Waiting for next round',
    potFormatted,
    liveCount: 0,
    hasActiveUserBet: false,
    latestSide: null,
  };
}
