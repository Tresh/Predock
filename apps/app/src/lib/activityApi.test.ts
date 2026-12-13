import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLL_IDLE_STOP_MS,
  POLL_INTERVAL_MS,
  extractApiErrorMessage,
  mergeFeedRows,
  normalizeClientActivityRow,
  prependWalletRows,
} from './activityApi';
import {
  RoundOutcome,
  RoundPhase,
  RoundStatus,
  Side,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from './constants';
import { computeWalletActivityStats } from './walletHistory';

function makeRow(id: string, txHash: string, roundId: number, side: 'UP' | 'DOWN', amount: string): ActivityRow {
  return {
    id,
    wallet: '0x50c400000000000000000000000000000000bf06',
    round_id: roundId,
    asset_id: 1,
    side,
    amount,
    tx_hash: txHash,
    created_at: new Date(1_760_000_000_000 + roundId * 1000).toISOString(),
  };
}

test('polling constants match 4s interval and 10m idle timeout', () => {
  assert.equal(POLL_INTERVAL_MS, 4_000);
  assert.equal(POLL_IDLE_STOP_MS, 600_000);
});

test('mergeFeedRows deduplicates by id and tx_hash and preserves newest up to limit', () => {
  const r1 = makeRow('1', '0x' + 'a'.repeat(64), 10, 'UP', '1');
  const r2 = makeRow('2', '0x' + 'b'.repeat(64), 11, 'DOWN', '1');

  const first = mergeFeedRows([], [r1, r2]);
  assert.equal(first.addedCount, 2);
  assert.equal(first.rows.length, 2);

  // Duplicate tx_hash (e.g. optimistic row replaced or polled again) adds 0
  const dup = mergeFeedRows(first.rows, [{ ...r2, id: 'server-2' }]);
  assert.equal(dup.addedCount, 0);
  assert.equal(dup.rows.length, 2);
});

test('prependWalletRows deduplicates optimistic and confirmed rows cleanly', () => {
  const tx = '0x' + 'c'.repeat(64);
  const optimistic = makeRow(tx, tx, 20, 'UP', '1');
  const confirmed = makeRow('uuid-20', tx, 20, 'UP', '1');

  const list1 = prependWalletRows([], [optimistic]);
  assert.equal(list1.length, 1);

  const list2 = prependWalletRows(list1, [confirmed]);
  assert.equal(list2.length, 1);
  assert.equal(list2[0].id, 'uuid-20');
});

test('computeWalletActivityStats gives matching stats for History and Profile from wallet rows', () => {
  const rows: ActivityRow[] = [
    makeRow('1', '0x' + 'a'.repeat(64), 100, 'UP', '1.00'),
    makeRow('2', '0x' + 'b'.repeat(64), 101, 'DOWN', '2.00'),
    makeRow('3', '0x' + 'c'.repeat(64), 102, 'UP', '1.50'),
  ];

  const rounds: RoundData[] = [
    {
      id: 100n,
      assetId: 1,
      duration: 60,
      lockTime: 1000n,
      endTime: 1060n,
      feeBps: 300,
      status: RoundStatus.Settled,
      outcome: RoundOutcome.Up,
      upPool: 1_000_000n,
      downPool: 1_000_000n,
      distributable: 1_940_000n,
      unpaid: 0n,
      claimedStake: 0n,
      openPrice: 100_00000000n,
      closePrice: 101_00000000n,
      phase: RoundPhase.Final,
    },
    {
      id: 101n,
      assetId: 1,
      duration: 60,
      lockTime: 1100n,
      endTime: 1160n,
      feeBps: 300,
      status: RoundStatus.Settled,
      outcome: RoundOutcome.Up,
      upPool: 2_000_000n,
      downPool: 2_000_000n,
      distributable: 3_880_000n,
      unpaid: 0n,
      claimedStake: 0n,
      openPrice: 100_00000000n,
      closePrice: 102_00000000n,
      phase: RoundPhase.Final,
    },
  ];

  const positions: Record<string, PositionData> = {
    '100': { amount: 1_000_000n, side: Side.Up, claimed: false },
    '101': { amount: 2_000_000n, side: Side.Down, claimed: false },
  };

  const stats = computeWalletActivityStats({ rows, rounds, positions });
  assert.equal(stats.bets, 3);
  assert.equal(stats.wins, 1);
  assert.equal(stats.losses, 1);
  assert.equal(stats.pending, 1);
  assert.equal(stats.totalWagered, 4_500_000n);
  assert.equal(stats.netPnl, 940_000n - 2_000_000n);
});

test('extractApiErrorMessage never turns object errors into [object Object]', () => {
  assert.equal(
    extractApiErrorMessage(
      { error: { code: 'FUNCTION_INVOCATION_FAILED', message: 'Database connection failed' } },
      'Fallback message',
    ),
    'Database connection failed',
  );
  assert.equal(
    extractApiErrorMessage({ error: {} }, 'Unable to load activity feed.'),
    'Unable to load activity feed.',
  );
  assert.equal(
    extractApiErrorMessage({ error: '[object Object]' }, 'Unable to load wallet bets.'),
    'Unable to load wallet bets.',
  );
  assert.equal(
    extractApiErrorMessage({ error: 'Transaction failed' }, 'Fallback'),
    'Transaction failed',
  );
});

test('normalizeClientActivityRow strips unexpected object values cleanly', () => {
  const row = normalizeClientActivityRow({
    id: 'row-1',
    wallet: { bad: true },
    round_id: 99,
    asset_id: 1,
    side: 'DOWN',
    amount: '1.5',
    tx_hash: '0x' + 'd'.repeat(64),
    created_at: { nested: 'object' },
  });

  assert.ok(row);
  assert.equal(row.wallet, '');
  assert.equal(Number.isNaN(Date.parse(row.created_at)), false);
  assert.equal(JSON.stringify(row).includes('[object Object]'), false);
});
