import type { ActivityRow } from './constants';

export const POLL_INTERVAL_MS = 4_000;
export const POLL_IDLE_STOP_MS = 10 * 60 * 1_000;

export interface FeedPageResponse {
  rows: ActivityRow[];
  cursor: string | null;
}

export interface WalletActivityResponse {
  rows: ActivityRow[];
  nextCursor: string | null;
  hasMore: boolean;
  totalCount: number;
  totalAmount: string;
}

export function mergeFeedRows(
  existing: ReadonlyArray<ActivityRow>,
  incoming: ReadonlyArray<ActivityRow>,
  maxRows = 50,
): { rows: ActivityRow[]; addedCount: number } {
  if (incoming.length === 0) {
    return { rows: existing.slice(-maxRows), addedCount: 0 };
  }

  const next = existing.slice();
  const seenIds = new Set<string>();
  const seenHashes = new Set<string>();

  for (const row of next) {
    if (row.id) seenIds.add(String(row.id));
    if (row.tx_hash) seenHashes.add(row.tx_hash.toLowerCase());
  }

  let addedCount = 0;
  for (const row of incoming) {
    if (!(Number(row.amount) > 0)) continue;
    const idKey = row.id ? String(row.id) : '';
    const hashKey = row.tx_hash ? row.tx_hash.toLowerCase() : '';
    if ((idKey && seenIds.has(idKey)) || (hashKey && seenHashes.has(hashKey))) {
      continue;
    }
    if (idKey) seenIds.add(idKey);
    if (hashKey) seenHashes.add(hashKey);
    next.push(row);
    addedCount += 1;
  }

  return {
    rows: next.slice(-maxRows),
    addedCount,
  };
}

export function prependWalletRows(
  existing: ReadonlyArray<ActivityRow>,
  incoming: ReadonlyArray<ActivityRow>,
): ActivityRow[] {
  const combined = [...incoming, ...existing];
  const seen = new Set<string>();
  const deduped: ActivityRow[] = [];

  for (const row of combined) {
    const key = (row.tx_hash || row.id).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(row);
  }

  return deduped;
}

export async function fetchActivityFeed(
  since?: string | null,
  limit = 50,
): Promise<FeedPageResponse> {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  if (since) {
    params.set('since', since);
  }

  const res = await fetch(`/api/activity?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Unable to load activity feed.');
  }

  const data = (await res.json()) as Partial<FeedPageResponse>;
  return {
    rows: Array.isArray(data.rows) ? data.rows : [],
    cursor: typeof data.cursor === 'string' ? data.cursor : null,
  };
}

export async function fetchWalletActivity(params: {
  wallet: string;
  limit?: number;
  before?: string | null;
}): Promise<WalletActivityResponse> {
  const qs = new URLSearchParams();
  qs.set('wallet', params.wallet);
  qs.set('limit', String(params.limit ?? 20));
  if (params.before) {
    qs.set('before', params.before);
  }

  const res = await fetch(`/api/activity?${qs.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Unable to load wallet bets.');
  }

  const data = (await res.json()) as Partial<WalletActivityResponse>;
  return {
    rows: Array.isArray(data.rows) ? data.rows : [],
    nextCursor: typeof data.nextCursor === 'string' ? data.nextCursor : null,
    hasMore: Boolean(data.hasMore),
    totalCount: typeof data.totalCount === 'number' ? data.totalCount : 0,
    totalAmount: typeof data.totalAmount === 'string' ? data.totalAmount : '0',
  };
}

export async function postConfirmedBet(input: {
  wallet: string;
  assetId: number;
  roundId: number;
  side: 'UP' | 'DOWN';
  amount: string;
  txHash: string;
}): Promise<ActivityRow | null> {
  const res = await fetch('/api/activity', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Unable to record bet.');
  }

  const data = (await res.json()) as { row?: ActivityRow };
  return data.row ?? null;
}
