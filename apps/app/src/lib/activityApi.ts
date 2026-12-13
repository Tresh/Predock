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

export function extractApiErrorMessage(errBody: unknown, fallback: string): string {
  const clean = (val: unknown): string | null => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed && trimmed !== '[object Object]') {
        return trimmed;
      }
      return null;
    }
    if (Array.isArray(val)) {
      for (const item of val) {
        const found = clean(item);
        if (found) return found;
      }
      return null;
    }
    if (val && typeof val === 'object') {
      const rec = val as Record<string, unknown>;
      return (
        clean(rec.message) ??
        clean(rec.error) ??
        clean(rec.detail) ??
        clean(rec.details) ??
        clean(rec.reason) ??
        clean(rec.code)
      );
    }
    return null;
  };

  return clean(errBody) ?? fallback;
}

function toSafeText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '[object Object]' ? fallback : trimmed;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? fallback : value.toISOString();
  }
  return fallback;
}

export function normalizeClientActivityRow(raw: unknown): ActivityRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;

  const txHash = toSafeText(rec.tx_hash).toLowerCase();
  const id = toSafeText(rec.id) || txHash;
  const wallet = toSafeText(rec.wallet).toLowerCase();
  const roundId = Number(rec.round_id);
  const assetIdRaw = rec.asset_id == null ? undefined : Number(rec.asset_id);
  const sideRaw = toSafeText(rec.side).toUpperCase();
  const side: 'UP' | 'DOWN' = sideRaw === 'DOWN' ? 'DOWN' : 'UP';
  const amount =
    typeof rec.amount === 'number'
      ? Number.isFinite(rec.amount)
        ? rec.amount
        : '0'
      : toSafeText(rec.amount, '0') || '0';
  const createdRaw = toSafeText(rec.created_at);
  const createdAt =
    createdRaw && !Number.isNaN(Date.parse(createdRaw))
      ? new Date(Date.parse(createdRaw)).toISOString()
      : new Date().toISOString();

  if (!id && !txHash) return null;

  return {
    id,
    wallet,
    round_id: Number.isFinite(roundId) ? roundId : 0,
    ...(assetIdRaw !== undefined && Number.isFinite(assetIdRaw)
      ? { asset_id: assetIdRaw }
      : {}),
    side,
    amount,
    tx_hash: txHash,
    created_at: createdAt,
  };
}

function normalizeClientActivityRows(rawRows: unknown): ActivityRow[] {
  if (!Array.isArray(rawRows)) return [];
  const normalized: ActivityRow[] = [];
  for (const item of rawRows) {
    const row = normalizeClientActivityRow(item);
    if (row) normalized.push(row);
  }
  return normalized;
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
    if (typeof row.id === 'string' && row.id) seenIds.add(row.id);
    if (typeof row.tx_hash === 'string' && row.tx_hash) {
      seenHashes.add(row.tx_hash.toLowerCase());
    }
  }

  let addedCount = 0;
  for (const rawRow of incoming) {
    const row = normalizeClientActivityRow(rawRow);
    if (!row || !(Number(row.amount) > 0)) continue;
    const idKey = row.id;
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

  for (const rawRow of combined) {
    const row = normalizeClientActivityRow(rawRow);
    if (!row) continue;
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
    const errBody = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(errBody, 'Unable to load activity feed.'));
  }

  const data = (await res.json()) as Partial<FeedPageResponse>;
  return {
    rows: normalizeClientActivityRows(data.rows),
    cursor: typeof data.cursor === 'string' && data.cursor !== '[object Object]' ? data.cursor : null,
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
    const errBody = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(errBody, 'Unable to load wallet bets.'));
  }

  const data = (await res.json()) as Partial<WalletActivityResponse>;
  return {
    rows: normalizeClientActivityRows(data.rows),
    nextCursor:
      typeof data.nextCursor === 'string' && data.nextCursor !== '[object Object]'
        ? data.nextCursor
        : null,
    hasMore: Boolean(data.hasMore),
    totalCount:
      typeof data.totalCount === 'number' && Number.isFinite(data.totalCount)
        ? data.totalCount
        : 0,
    totalAmount:
      typeof data.totalAmount === 'string' && data.totalAmount !== '[object Object]'
        ? data.totalAmount
        : typeof data.totalAmount === 'number' && Number.isFinite(data.totalAmount)
          ? String(data.totalAmount)
          : '0',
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
    const errBody = await res.json().catch(() => null);
    throw new Error(extractApiErrorMessage(errBody, 'Unable to record bet.'));
  }

  const data = (await res.json()) as { row?: unknown };
  return normalizeClientActivityRow(data.row);
}
