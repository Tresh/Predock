import { RoundOutcome, RoundStatus, type PositionData, type RoundData } from './constants';

const RESULT_POPUP_STORAGE_KEY = 'predock_win_popup_enabled';
const SEEN_RESULTS_STORAGE_PREFIX = 'predock_seen_wins_';

export type SettlementResultKind = 'won' | 'lost' | 'refund';

export function isWinCelebrationEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(RESULT_POPUP_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setWinCelebrationEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RESULT_POPUP_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage error
  }
}

export function loadSeenWinIds(address?: string): Set<string> {
  if (typeof window === 'undefined' || !address) return new Set();
  try {
    const raw = window.localStorage.getItem(
      `${SEEN_RESULTS_STORAGE_PREFIX}${address.toLowerCase()}`,
    );
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveSeenWinIds(address: string | undefined, ids: Set<string>): void {
  if (typeof window === 'undefined' || !address) return;
  try {
    const recent = Array.from(ids).slice(-80);
    window.localStorage.setItem(
      `${SEEN_RESULTS_STORAGE_PREFIX}${address.toLowerCase()}`,
      JSON.stringify(recent),
    );
  } catch {
    // Ignore storage error
  }
}

export function getSettlementResultKind(
  round: Pick<RoundData, 'status' | 'outcome'>,
  position: PositionData | null | undefined,
): SettlementResultKind | null {
  if (!position || position.amount <= 0n) return null;
  if (round.status !== RoundStatus.Settled) return null;
  if (round.outcome === RoundOutcome.Refund) return 'refund';
  if (round.outcome === position.side) return 'won';
  if (round.outcome === RoundOutcome.Up || round.outcome === RoundOutcome.Down) {
    return 'lost';
  }
  return null;
}

export function shouldTriggerResultPopup(
  round: Pick<RoundData, 'id' | 'status' | 'outcome' | 'endTime'>,
  position: PositionData | null | undefined,
  seenRoundIds: Set<string>,
  nowSeconds?: number,
  maxAgeSeconds = 180,
): SettlementResultKind | null {
  const kind = getSettlementResultKind(round, position);
  if (!kind) return null;
  if (seenRoundIds.has(round.id.toString())) return null;
  if (kind === 'won' && position?.claimed) return null;
  if (kind === 'refund' && position?.claimed) return null;

  if (typeof nowSeconds === 'number' && maxAgeSeconds > 0) {
    const age = nowSeconds - Number(round.endTime);
    if (age > maxAgeSeconds) {
      return null;
    }
  }

  return kind;
}

export function shouldTriggerWinPopup(
  round: Pick<RoundData, 'id' | 'status' | 'outcome'>,
  position: PositionData | null | undefined,
  seenRoundIds: Set<string>,
): boolean {
  const kind = getSettlementResultKind(round, position);
  if (kind !== 'won') return false;
  if (position?.claimed) return false;
  return !seenRoundIds.has(round.id.toString());
}

