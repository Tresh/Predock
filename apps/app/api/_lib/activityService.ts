import { neon } from '@neondatabase/serverless';
import { createPublicClient, decodeFunctionData, http, parseUnits } from 'viem';
import { base } from 'viem/chains';
import { z } from 'zod';
import { PREDICTION_MARKET_ABI } from '../../src/lib/abi';

export const BASE_CHAIN_ID = 8453 as const;
export const PREDICTION_MARKET_ADDRESS =
  '0x1a7b020d888184Cc46Ae8897084867fF144AEc0A' as const;

export interface ActivityDbRow {
  id: string;
  chain_id: number;
  wallet: string;
  asset_id: number;
  round_id: number;
  side: 'UP' | 'DOWN';
  amount: string;
  tx_hash: string;
  created_at: string;
}

export interface ActivityDbClient {
  query: (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
}

export interface OnChainBetInfo {
  receiptExists: boolean;
  receiptSuccess: boolean;
  to: string | null;
  from: string;
  input: `0x${string}`;
}

export interface ChainBetVerifier {
  getBetTransaction: (txHash: `0x${string}`) => Promise<OnChainBetInfo | null>;
}

export interface ServiceResult<T = Record<string, unknown>> {
  status: number;
  body: T;
}

const addressSchema = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid wallet address');

const txHashSchema = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid txHash');

export const postActivitySchema = z.object({
  wallet: addressSchema,
  assetId: z.coerce.number().int().positive(),
  roundId: z.coerce.number().int().positive(),
  side: z.enum(['UP', 'DOWN']),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,6})?$/, 'Amount must be a valid USDC decimal string'),
  txHash: txHashSchema,
});

export interface ParsedCursor {
  createdAt: string;
  id: string;
}

export function parseActivityCursor(raw: string | null | undefined): ParsedCursor | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 200) return null;
  const sep = trimmed.lastIndexOf('_');
  if (sep <= 0 || sep >= trimmed.length - 1) return null;
  const createdAt = trimmed.slice(0, sep);
  const id = trimmed.slice(sep + 1);
  if (!id || id.length > 128) return null;
  const parsedMs = Date.parse(createdAt);
  if (Number.isNaN(parsedMs)) return null;
  return {
    createdAt: new Date(parsedMs).toISOString(),
    id,
  };
}

export function formatActivityCursor(
  row: Pick<ActivityDbRow, 'created_at' | 'id'> | undefined,
): string | null {
  if (!row) return null;
  const parsedMs = Date.parse(row.created_at);
  const ts = Number.isNaN(parsedMs) ? row.created_at : new Date(parsedMs).toISOString();
  return `${ts}_${String(row.id)}`;
}

function normalizeDbRow(raw: Record<string, unknown>): ActivityDbRow {
  const createdRaw = raw.created_at;
  const createdIso =
    createdRaw instanceof Date
      ? createdRaw.toISOString()
      : typeof createdRaw === 'string' && !Number.isNaN(Date.parse(createdRaw))
        ? new Date(Date.parse(createdRaw)).toISOString()
        : String(createdRaw ?? new Date().toISOString());

  return {
    id: String(raw.id),
    chain_id: Number(raw.chain_id ?? BASE_CHAIN_ID),
    wallet: String(raw.wallet).toLowerCase(),
    asset_id: Number(raw.asset_id),
    round_id: Number(raw.round_id),
    side: String(raw.side).toUpperCase() === 'DOWN' ? 'DOWN' : 'UP',
    amount: String(raw.amount),
    tx_hash: String(raw.tx_hash).toLowerCase(),
    created_at: createdIso,
  };
}

export function createNeonActivityDb(connectionString?: string): ActivityDbClient {
  const url = (connectionString ?? process.env.NEON_APP_URL ?? '').trim();
  if (!url) {
    throw new Error('NEON_APP_URL is not configured');
  }
  const sql = neon(url);
  return {
    async query(text: string, params: unknown[] = []) {
      const rows = await sql.query(text, params);
      return rows as Record<string, unknown>[];
    },
  };
}

export function createInMemoryActivityDb(): ActivityDbClient {
  const rows: ActivityDbRow[] = [];
  let seq = 0;

  return {
    async query(sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
      if (/WHERE\s+lower\(tx_hash\)\s*=\s*lower\(\$1\)/i.test(sql)) {
        const target = String(params[0]).toLowerCase();
        return rows.filter((r) => r.tx_hash.toLowerCase() === target) as unknown as Record<
          string,
          unknown
        >[];
      }

      if (/INSERT INTO activity/i.test(sql)) {
        const [chainId, wallet, assetId, roundId, side, amount, txHash] = params as [
          number,
          string,
          number,
          number,
          'UP' | 'DOWN',
          string,
          string,
        ];
        if (rows.some((r) => r.tx_hash.toLowerCase() === txHash.toLowerCase())) {
          return [];
        }
        seq += 1;
        const row: ActivityDbRow = {
          id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
          chain_id: Number(chainId),
          wallet: wallet.toLowerCase(),
          asset_id: Number(assetId),
          round_id: Number(roundId),
          side,
          amount: String(amount),
          tx_hash: txHash.toLowerCase(),
          created_at: new Date().toISOString(),
        };
        rows.push(row);
        return [row as unknown as Record<string, unknown>];
      }

      if (/SELECT\s+COUNT\(\*\)::int\s+AS\s+total_count/i.test(sql)) {
        const chainId = Number(params[0]);
        const wallet = String(params[1]).toLowerCase();
        const matching = rows.filter(
          (r) => r.chain_id === chainId && r.wallet.toLowerCase() === wallet,
        );
        const sum = matching.reduce((acc, r) => acc + Number(r.amount), 0);
        return [{ total_count: matching.length, total_amount: sum.toFixed(6) }];
      }

      if (/WHERE\s+chain_id\s*=\s*\$1[\s\S]*lower\(wallet\)\s*=\s*lower\(\$2\)/i.test(sql)) {
        const chainId = Number(params[0]);
        const wallet = String(params[1]).toLowerCase();
        let filtered = rows
          .filter((r) => r.chain_id === chainId && r.wallet.toLowerCase() === wallet)
          .sort((a, b) => {
            const dt = Date.parse(b.created_at) - Date.parse(a.created_at);
            return dt !== 0 ? dt : b.id.localeCompare(a.id);
          });

        if (params.length === 5) {
          const beforeMs = Date.parse(String(params[2]));
          const beforeId = String(params[3]);
          const limit = Number(params[4]);
          filtered = filtered.filter((r) => {
            const rMs = Date.parse(r.created_at);
            return rMs < beforeMs || (rMs === beforeMs && r.id < beforeId);
          });
          return filtered.slice(0, limit) as unknown as Record<string, unknown>[];
        }

        const limit = Number(params[2]);
        return filtered.slice(0, limit) as unknown as Record<string, unknown>[];
      }

      if (/WHERE\s+chain_id\s*=\s*\$1[\s\S]*created_at\s*>\s*\$2::timestamptz/i.test(sql)) {
        const chainId = Number(params[0]);
        const sinceMs = Date.parse(String(params[1]));
        const sinceId = String(params[2]);
        const limit = Number(params[3]);
        return rows
          .filter((r) => {
            if (r.chain_id !== chainId) return false;
            const rMs = Date.parse(r.created_at);
            return rMs > sinceMs || (rMs === sinceMs && r.id > sinceId);
          })
          .sort((a, b) => {
            const dt = Date.parse(a.created_at) - Date.parse(b.created_at);
            return dt !== 0 ? dt : a.id.localeCompare(b.id);
          })
          .slice(0, limit) as unknown as Record<string, unknown>[];
      }

      if (/WHERE\s+chain_id\s*=\s*\$1[\s\S]*ORDER BY created_at DESC/i.test(sql)) {
        const chainId = Number(params[0]);
        const limit = Number(params[1]);
        return rows
          .filter((r) => r.chain_id === chainId)
          .sort((a, b) => {
            const dt = Date.parse(b.created_at) - Date.parse(a.created_at);
            return dt !== 0 ? dt : b.id.localeCompare(a.id);
          })
          .slice(0, limit) as unknown as Record<string, unknown>[];
      }

      return [];
    },
  };
}

export function createBaseChainVerifier(rpcUrl?: string): ChainBetVerifier {
  const endpoint = (rpcUrl ?? process.env.BASE_MAINNET_RPC_URL ?? '').trim();
  if (!endpoint) {
    throw new Error('BASE_MAINNET_RPC_URL is not configured');
  }
  const client = createPublicClient({
    chain: base,
    transport: http(endpoint),
  });

  return {
    async getBetTransaction(txHash: `0x${string}`): Promise<OnChainBetInfo | null> {
      try {
        const [receipt, tx] = await Promise.all([
          client.getTransactionReceipt({ hash: txHash }),
          client.getTransaction({ hash: txHash }),
        ]);
        return {
          receiptExists: Boolean(receipt),
          receiptSuccess: receipt?.status === 'success',
          to: (receipt?.to ?? tx?.to ?? null) as string | null,
          from: tx.from,
          input: tx.input,
        };
      } catch {
        return null;
      }
    },
  };
}

export function verifyBetTransactionDetails(
  txInfo: OnChainBetInfo | null,
  expected: {
    wallet: string;
    roundId: number;
    side: 'UP' | 'DOWN';
    amountUnits: bigint;
  },
): { ok: true } | { ok: false; reason: string } {
  if (!txInfo || !txInfo.receiptExists) {
    return { ok: false, reason: 'Transaction receipt not found on Base mainnet' };
  }
  if (!txInfo.receiptSuccess) {
    return { ok: false, reason: 'Transaction failed on Base mainnet' };
  }
  if (
    !txInfo.to ||
    txInfo.to.toLowerCase() !== PREDICTION_MARKET_ADDRESS.toLowerCase()
  ) {
    return { ok: false, reason: 'Transaction was not sent to PredictionMarket' };
  }
  if (txInfo.from.toLowerCase() !== expected.wallet.toLowerCase()) {
    return { ok: false, reason: 'Transaction sender does not match wallet' };
  }

  let decoded: ReturnType<typeof decodeFunctionData>;
  try {
    decoded = decodeFunctionData({
      abi: PREDICTION_MARKET_ABI,
      data: txInfo.input,
    });
  } catch {
    return { ok: false, reason: 'Transaction calldata is not a PredictionMarket call' };
  }

  if (decoded.functionName !== 'bet' || !decoded.args || decoded.args.length < 3) {
    return { ok: false, reason: 'Transaction is not a bet call' };
  }

  const [txRoundId, txSide, txAmount] = decoded.args as readonly [
    bigint,
    number | bigint,
    bigint,
  ];
  const expectedSideNum = expected.side === 'UP' ? 1 : 2;

  if (txRoundId !== BigInt(expected.roundId)) {
    return { ok: false, reason: 'Transaction roundId does not match' };
  }
  if (Number(txSide) !== expectedSideNum) {
    return { ok: false, reason: 'Transaction side does not match' };
  }
  if (txAmount !== expected.amountUnits) {
    return { ok: false, reason: 'Transaction amount does not match' };
  }

  return { ok: true };
}

export async function handleActivityPost(
  body: unknown,
  deps: { db: ActivityDbClient; verifier: ChainBetVerifier },
): Promise<ServiceResult> {
  const parsed = postActivitySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Malformed request body';
    return { status: 400, body: { error: firstIssue } };
  }

  const { wallet, assetId, roundId, side, amount, txHash } = parsed.data;
  const amountUnits = parseUnits(amount, 6);
  if (amountUnits <= 0n) {
    return { status: 400, body: { error: 'Amount must be greater than zero' } };
  }

  const txInfo = await deps.verifier.getBetTransaction(txHash as `0x${string}`);
  const check = verifyBetTransactionDetails(txInfo, {
    wallet,
    roundId,
    side,
    amountUnits,
  });

  if (!check.ok) {
    return { status: 400, body: { error: check.reason } };
  }

  const normalizedWallet = wallet.toLowerCase();
  const normalizedTxHash = txHash.toLowerCase();

  // Check first so duplicate txHash never triggers unnecessary insert or duplicates
  const existingRows = await deps.db.query(
    `SELECT id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at
     FROM activity
     WHERE lower(tx_hash) = lower($1)
     LIMIT 1`,
    [normalizedTxHash],
  );

  if (existingRows.length > 0) {
    return { status: 200, body: { row: normalizeDbRow(existingRows[0]) } };
  }

  try {
    const inserted = await deps.db.query(
      `INSERT INTO activity (chain_id, wallet, asset_id, round_id, side, amount, tx_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (tx_hash) DO NOTHING
       RETURNING id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at`,
      [BASE_CHAIN_ID, normalizedWallet, assetId, roundId, side, amount, normalizedTxHash],
    );

    if (inserted.length > 0) {
      return { status: 201, body: { row: normalizeDbRow(inserted[0]) } };
    }
  } catch (err) {
    const pgCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (pgCode !== '23505') {
      throw err;
    }
  }

  const fallbackRows = await deps.db.query(
    `SELECT id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at
     FROM activity
     WHERE lower(tx_hash) = lower($1)
     LIMIT 1`,
    [normalizedTxHash],
  );

  if (fallbackRows.length > 0) {
    return { status: 200, body: { row: normalizeDbRow(fallbackRows[0]) } };
  }

  return { status: 500, body: { error: 'Unable to store bet activity' } };
}

export async function handleActivityGetFeed(
  params: { since?: string | null; limit?: string | null },
  deps: { db: ActivityDbClient },
): Promise<ServiceResult> {
  let limit = 50;
  if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
    const parsedLimit = Number(params.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return { status: 400, body: { error: 'limit must be an integer between 1 and 50' } };
    }
    limit = parsedLimit;
  }

  if (params.since) {
    const cursor = parseActivityCursor(params.since);
    if (!cursor) {
      return { status: 400, body: { error: 'Invalid since cursor' } };
    }

    const rawRows = await deps.db.query(
      `SELECT id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at
       FROM activity
       WHERE chain_id = $1
         AND (
           created_at > $2::timestamptz
           OR (created_at = $2::timestamptz AND id::text > $3)
         )
       ORDER BY created_at ASC, id ASC
       LIMIT $4`,
      [BASE_CHAIN_ID, cursor.createdAt, cursor.id, limit],
    );

    const rows = rawRows.map(normalizeDbRow);
    const nextCursor =
      rows.length > 0 ? formatActivityCursor(rows[rows.length - 1]) : params.since;

    return {
      status: 200,
      body: { rows, cursor: nextCursor },
    };
  }

  const rawRows = await deps.db.query(
    `SELECT id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at
     FROM activity
     WHERE chain_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [BASE_CHAIN_ID, limit],
  );

  // Oldest first for chat feed rendering
  const rows = rawRows.map(normalizeDbRow).reverse();
  const nextCursor = rows.length > 0 ? formatActivityCursor(rows[rows.length - 1]) : null;

  return {
    status: 200,
    body: { rows, cursor: nextCursor },
  };
}

export async function handleActivityGetWallet(
  params: { wallet: string; limit?: string | null; before?: string | null },
  deps: { db: ActivityDbClient },
): Promise<ServiceResult> {
  const walletCheck = addressSchema.safeParse(params.wallet);
  if (!walletCheck.success) {
    return { status: 400, body: { error: 'Invalid wallet address' } };
  }
  const normalizedWallet = walletCheck.data.toLowerCase();

  let limit = 20;
  if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
    const parsedLimit = Number(params.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      return { status: 400, body: { error: 'limit must be an integer between 1 and 50' } };
    }
    limit = parsedLimit;
  }

  let beforeCursor: ParsedCursor | null = null;
  if (params.before) {
    beforeCursor = parseActivityCursor(params.before);
    if (!beforeCursor) {
      return { status: 400, body: { error: 'Invalid before cursor' } };
    }
  }

  const rawRows = beforeCursor
    ? await deps.db.query(
        `SELECT id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at
         FROM activity
         WHERE chain_id = $1
           AND lower(wallet) = lower($2)
           AND (
             created_at < $3::timestamptz
             OR (created_at = $3::timestamptz AND id::text < $4)
           )
         ORDER BY created_at DESC, id DESC
         LIMIT $5`,
        [BASE_CHAIN_ID, normalizedWallet, beforeCursor.createdAt, beforeCursor.id, limit + 1],
      )
    : await deps.db.query(
        `SELECT id, chain_id, wallet, asset_id, round_id, side, amount, tx_hash, created_at
         FROM activity
         WHERE chain_id = $1
           AND lower(wallet) = lower($2)
         ORDER BY created_at DESC, id DESC
         LIMIT $3`,
        [BASE_CHAIN_ID, normalizedWallet, limit + 1],
      );

  const summaryRows = await deps.db.query(
    `SELECT COUNT(*)::int AS total_count, COALESCE(SUM(amount), 0)::text AS total_amount
     FROM activity
     WHERE chain_id = $1 AND lower(wallet) = lower($2)`,
    [BASE_CHAIN_ID, normalizedWallet],
  );

  const hasMore = rawRows.length > limit;
  const pageRows = rawRows.slice(0, limit).map(normalizeDbRow);
  const nextCursor =
    hasMore && pageRows.length > 0
      ? formatActivityCursor(pageRows[pageRows.length - 1])
      : null;

  const summary = summaryRows[0] ?? {};

  return {
    status: 200,
    body: {
      rows: pageRows,
      nextCursor,
      hasMore,
      totalCount: Number(summary.total_count ?? pageRows.length),
      totalAmount: String(summary.total_amount ?? '0'),
    },
  };
}
