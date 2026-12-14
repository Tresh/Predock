import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeFunctionData, parseUnits } from 'viem';
import { PREDICTION_MARKET_ABI } from '../../src/lib/abi.js';
import {
  BASE_CHAIN_ID,
  PREDICTION_MARKET_ADDRESS,
  formatActivityCursor,
  handleActivityGetFeed,
  handleActivityGetWallet,
  handleActivityPost,
  resolveNeonDatabaseUrl,
  verifyBetTransactionDetails,
  type ActivityDbClient,
  type ActivityDbRow,
  type ChainBetVerifier,
  type OnChainBetInfo,
} from './activityService.js';

const WALLET_A = '0x50c400000000000000000000000000000000bf06';
const WALLET_B = '0x9999000000000000000000000000000000001234';
const OTHER_CONTRACT = '0x1111111111111111111111111111111111111111';
const TX_1 = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const TX_2 = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const TX_3 = '0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc';

function encodeBetInput(roundId: number, side: 'UP' | 'DOWN', amountUsdc: string): `0x${string}` {
  return encodeFunctionData({
    abi: PREDICTION_MARKET_ABI,
    functionName: 'bet',
    args: [BigInt(roundId), side === 'UP' ? 1 : 2, parseUnits(amountUsdc, 6)],
  });
}

class InMemoryActivityDb implements ActivityDbClient {
  public rows: ActivityDbRow[] = [];
  public issuedSql: string[] = [];
  private seq = 0;

  async query(sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
    this.issuedSql.push(sql);

    if (/\b(UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/i.test(sql)) {
      const err = new Error('permission denied for table activity (role predock_app)');
      (err as Error & { code: string }).code = '42501';
      throw err;
    }

    if (/SELECT\s+id,\s*chain_id[\s\S]*WHERE\s+lower\(tx_hash\)\s*=\s*lower\(\$1\)/i.test(sql)) {
      const target = String(params[0]).toLowerCase();
      return this.rows.filter((r) => r.tx_hash.toLowerCase() === target) as unknown as Record<string, unknown>[];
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
      if (this.rows.some((r) => r.tx_hash.toLowerCase() === txHash.toLowerCase())) {
        return [];
      }
      this.seq += 1;
      const createdAt = new Date(1_760_000_000_000 + this.seq * 1000).toISOString();
      const row: ActivityDbRow = {
        id: `00000000-0000-4000-8000-${String(this.seq).padStart(12, '0')}`,
        chain_id: Number(chainId),
        wallet: wallet.toLowerCase(),
        asset_id: Number(assetId),
        round_id: Number(roundId),
        side,
        amount: String(amount),
        tx_hash: txHash.toLowerCase(),
        created_at: createdAt,
      };
      this.rows.push(row);
      return [row as unknown as Record<string, unknown>];
    }

    if (/SELECT\s+COUNT\(\*\)::int\s+AS\s+total_count/i.test(sql)) {
      const chainId = Number(params[0]);
      const wallet = String(params[1]).toLowerCase();
      const matching = this.rows.filter(
        (r) => r.chain_id === chainId && r.wallet.toLowerCase() === wallet,
      );
      const sum = matching.reduce((acc, r) => acc + Number(r.amount), 0);
      return [{ total_count: matching.length, total_amount: sum.toFixed(6) }];
    }

    if (/WHERE\s+chain_id\s*=\s*\$1[\s\S]*lower\(wallet\)\s*=\s*lower\(\$2\)/i.test(sql)) {
      const chainId = Number(params[0]);
      const wallet = String(params[1]).toLowerCase();
      let filtered = this.rows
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
      const filtered = this.rows
        .filter((r) => {
          if (r.chain_id !== chainId) return false;
          const rMs = Date.parse(r.created_at);
          return rMs > sinceMs || (rMs === sinceMs && r.id > sinceId);
        })
        .sort((a, b) => {
          const dt = Date.parse(a.created_at) - Date.parse(b.created_at);
          return dt !== 0 ? dt : a.id.localeCompare(b.id);
        })
        .slice(0, limit);
      return filtered as unknown as Record<string, unknown>[];
    }

    if (/WHERE\s+chain_id\s*=\s*\$1[\s\S]*ORDER BY created_at DESC/i.test(sql)) {
      const chainId = Number(params[0]);
      const limit = Number(params[1]);
      return this.rows
        .filter((r) => r.chain_id === chainId)
        .sort((a, b) => {
          const dt = Date.parse(b.created_at) - Date.parse(a.created_at);
          return dt !== 0 ? dt : b.id.localeCompare(a.id);
        })
        .slice(0, limit) as unknown as Record<string, unknown>[];
    }

    throw new Error(`Unexpected SQL in test: ${sql}`);
  }
}

function makeVerifier(txMap: Record<string, OnChainBetInfo | null>): ChainBetVerifier {
  return {
    async getBetTransaction(txHash) {
      return txMap[txHash.toLowerCase()] ?? null;
    },
  };
}

test('1. Valid bet is stored once with chain_id 8453', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(42, 'UP', '1.00'),
    },
  });

  const res = await handleActivityPost(
    {
      wallet: WALLET_A,
      assetId: 1,
      roundId: 42,
      side: 'UP',
      amount: '1',
      txHash: TX_1,
    },
    { db, verifier },
  );

  assert.equal(res.status, 201);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].chain_id, BASE_CHAIN_ID);
  assert.equal(db.rows[0].tx_hash, TX_1);
  assert.equal(db.rows[0].side, 'UP');
});

test('2. Sending the same txHash again returns 200 and does not create a second row', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(42, 'UP', '1'),
    },
  });

  const payload = {
    wallet: WALLET_A,
    assetId: 1,
    roundId: 42,
    side: 'UP',
    amount: '1',
    txHash: TX_1,
  };

  const first = await handleActivityPost(payload, { db, verifier });
  const second = await handleActivityPost(payload, { db, verifier });

  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(db.rows.length, 1);
  assert.equal(
    (second.body.row as ActivityDbRow).id,
    (first.body.row as ActivityDbRow).id,
  );
});

test('3. Transaction to another contract is rejected with 400 and inserts nothing', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: OTHER_CONTRACT,
      from: WALLET_A,
      input: encodeBetInput(42, 'UP', '1'),
    },
  });

  const res = await handleActivityPost(
    {
      wallet: WALLET_A,
      assetId: 1,
      roundId: 42,
      side: 'UP',
      amount: '1',
      txHash: TX_1,
    },
    { db, verifier },
  );

  assert.equal(res.status, 400);
  assert.equal(db.rows.length, 0);
});

test('4. Transaction from another wallet is rejected with 400 and inserts nothing', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_B,
      input: encodeBetInput(42, 'UP', '1'),
    },
  });

  const res = await handleActivityPost(
    {
      wallet: WALLET_A,
      assetId: 1,
      roundId: 42,
      side: 'UP',
      amount: '1',
      txHash: TX_1,
    },
    { db, verifier },
  );

  assert.equal(res.status, 400);
  assert.equal(db.rows.length, 0);
});

test('5. Wrong side or amount is rejected with 400 and inserts nothing', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(42, 'UP', '1'),
    },
  });

  const wrongSide = await handleActivityPost(
    {
      wallet: WALLET_A,
      assetId: 1,
      roundId: 42,
      side: 'DOWN',
      amount: '1',
      txHash: TX_1,
    },
    { db, verifier },
  );
  assert.equal(wrongSide.status, 400);
  assert.equal(db.rows.length, 0);

  const wrongAmount = await handleActivityPost(
    {
      wallet: WALLET_A,
      assetId: 1,
      roundId: 42,
      side: 'UP',
      amount: '5',
      txHash: TX_1,
    },
    { db, verifier },
  );
  assert.equal(wrongAmount.status, 400);
  assert.equal(db.rows.length, 0);
});

test('6. Chat feed returns only new rows after cursor, oldest first, with no duplicates', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(10, 'UP', '1'),
    },
    [TX_2]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_B,
      input: encodeBetInput(10, 'DOWN', '1'),
    },
    [TX_3]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(11, 'UP', '1'),
    },
  });

  await handleActivityPost(
    { wallet: WALLET_A, assetId: 1, roundId: 10, side: 'UP', amount: '1', txHash: TX_1 },
    { db, verifier },
  );
  await handleActivityPost(
    { wallet: WALLET_B, assetId: 1, roundId: 10, side: 'DOWN', amount: '1', txHash: TX_2 },
    { db, verifier },
  );

  const initialFeed = await handleActivityGetFeed({ limit: '50' }, { db });
  assert.equal(initialFeed.status, 200);
  const initialRows = initialFeed.body.rows as ActivityDbRow[];
  assert.equal(initialRows.length, 2);
  assert.equal(initialRows[0].tx_hash, TX_1);
  assert.equal(initialRows[1].tx_hash, TX_2);

  const cursor = initialFeed.body.cursor as string;
  assert.equal(cursor, formatActivityCursor(initialRows[1]));

  // Poll with no new rows yet -> returns empty, keeps cursor
  const emptyPoll = await handleActivityGetFeed({ since: cursor, limit: '50' }, { db });
  assert.equal(emptyPoll.status, 200);
  assert.equal((emptyPoll.body.rows as ActivityDbRow[]).length, 0);

  // Add a third bet -> poll returns only TX_3
  await handleActivityPost(
    { wallet: WALLET_A, assetId: 1, roundId: 11, side: 'UP', amount: '1', txHash: TX_3 },
    { db, verifier },
  );
  const nextPoll = await handleActivityGetFeed({ since: cursor, limit: '50' }, { db });
  assert.equal(nextPoll.status, 200);
  const nextRows = nextPoll.body.rows as ActivityDbRow[];
  assert.equal(nextRows.length, 1);
  assert.equal(nextRows[0].tx_hash, TX_3);
});

test('7. Wallet query filters to chain_id 8453, paginates with before cursor, and predock_app never issues UPDATE/DELETE', async () => {
  const db = new InMemoryActivityDb();
  const verifier = makeVerifier({
    [TX_1]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(10, 'UP', '1'),
    },
    [TX_2]: {
      receiptExists: true,
      receiptSuccess: true,
      to: PREDICTION_MARKET_ADDRESS,
      from: WALLET_A,
      input: encodeBetInput(11, 'DOWN', '1'),
    },
  });

  // Insert an old non-8453 row directly to verify chain_id 8453 filtering
  db.rows.push({
    id: '00000000-0000-4000-8000-000000000000',
    chain_id: 84532,
    wallet: WALLET_A.toLowerCase(),
    asset_id: 1,
    round_id: 1,
    side: 'UP',
    amount: '1',
    tx_hash: TX_3,
    created_at: new Date(1_750_000_000_000).toISOString(),
  });

  await handleActivityPost(
    { wallet: WALLET_A, assetId: 1, roundId: 10, side: 'UP', amount: '1', txHash: TX_1 },
    { db, verifier },
  );
  await handleActivityPost(
    { wallet: WALLET_A, assetId: 1, roundId: 11, side: 'DOWN', amount: '1', txHash: TX_2 },
    { db, verifier },
  );

  const page1 = await handleActivityGetWallet({ wallet: WALLET_A, limit: '1' }, { db });
  assert.equal(page1.status, 200);
  assert.equal(page1.body.hasMore, true);
  assert.equal(page1.body.totalCount, 2);
  assert.equal((page1.body.rows as ActivityDbRow[])[0].tx_hash, TX_2);

  const page2 = await handleActivityGetWallet(
    { wallet: WALLET_A, limit: '1', before: page1.body.nextCursor as string },
    { db },
  );
  assert.equal(page2.status, 200);
  assert.equal(page2.body.hasMore, false);
  assert.equal((page2.body.rows as ActivityDbRow[])[0].tx_hash, TX_1);

  // Verify service never issues UPDATE/DELETE and predock_app role rejects UPDATE/DELETE
  for (const stmt of db.issuedSql) {
    assert.equal(/\b(UPDATE|DELETE)\b/i.test(stmt), false);
  }
  await assert.rejects(
    () => db.query('UPDATE activity SET amount = 999 WHERE id = $1', ['1']),
    /permission denied/i,
  );
  await assert.rejects(
    () => db.query('DELETE FROM activity WHERE id = $1', ['1']),
    /permission denied/i,
  );
});

test('8. resolveNeonDatabaseUrl falls back cleanly from NEON_APP_URL to NEON_DATABASE_URL / DATABASE_URL', () => {
  const prevApp = process.env.NEON_APP_URL;
  const prevDb = process.env.NEON_DATABASE_URL;
  const prevDatabase = process.env.DATABASE_URL;
  const prevPostgres = process.env.POSTGRES_URL;

  try {
    delete process.env.NEON_APP_URL;
    process.env.NEON_DATABASE_URL = 'postgres://user:pass@ep-db.neon.tech/predock';
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;

    assert.equal(
      resolveNeonDatabaseUrl(),
      'postgres://user:pass@ep-db.neon.tech/predock',
    );

    process.env.NEON_APP_URL = 'postgres://user:pass@ep-app.neon.tech/predock';
    assert.equal(
      resolveNeonDatabaseUrl(),
      'postgres://user:pass@ep-app.neon.tech/predock',
    );
  } finally {
    if (prevApp === undefined) delete process.env.NEON_APP_URL;
    else process.env.NEON_APP_URL = prevApp;
    if (prevDb === undefined) delete process.env.NEON_DATABASE_URL;
    else process.env.NEON_DATABASE_URL = prevDb;
    if (prevDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDatabase;
    if (prevPostgres === undefined) delete process.env.POSTGRES_URL;
    else process.env.POSTGRES_URL = prevPostgres;
  }
});

test('9. verifyBetTransactionDetails respects configured market address and feed sanitizes non-string row values', async () => {
  const customMarket = '0x2222222222222222222222222222222222222222';
  const check = verifyBetTransactionDetails(
    {
      receiptExists: true,
      receiptSuccess: true,
      to: customMarket,
      from: WALLET_A,
      input: encodeBetInput(42, 'UP', '1'),
    },
    {
      wallet: WALLET_A,
      roundId: 42,
      side: 'UP',
      amountUnits: parseUnits('1', 6),
      expectedMarketAddress: customMarket,
    },
  );
  assert.deepEqual(check, { ok: true });

  const mockDb: ActivityDbClient = {
    async query() {
      return [
        {
          id: 'row-1',
          chain_id: 8453,
          wallet: { broken: true },
          asset_id: 1,
          round_id: 42,
          side: 'UP',
          amount: '1.00',
          tx_hash: TX_1,
          created_at: { nested: true },
        },
      ];
    },
  };

  const feed = await handleActivityGetFeed({ limit: '10' }, { db: mockDb });
  assert.equal(feed.status, 200);
  const rows = feed.body.rows as ActivityDbRow[];
  assert.equal(rows[0].wallet, '');
  assert.equal(JSON.stringify(feed.body).includes('[object Object]'), false);
});
