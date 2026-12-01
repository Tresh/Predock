import test from 'node:test';
import assert from 'node:assert/strict';
import { RoundOutcome, RoundPhase, RoundStatus, Side, type ActivityRow, type RoundData } from './constants';
import { buildLiveFeedAccordionSummary, getCurrentSessionActivityRows } from './liveFeedSummary';

function makeRound(id: bigint, upPool: bigint, downPool: bigint): RoundData {
  return {
    id,
    assetId: 1,
    duration: 60,
    status: RoundStatus.Open,
    outcome: RoundOutcome.None,
    phase: RoundPhase.Betting,
    lockTime: 1045n,
    endTime: 1060n,
    openPrice: 0n,
    closePrice: 0n,
    upPool,
    downPool,
    feeBps: 300,
    distributable: 0n,
    unpaid: 0n,
    claimedStake: 0n,
  };
}

test('getCurrentSessionActivityRows includes all players in the current round and excludes past history', () => {
  const activeRound = makeRound(10n, 15_000_000n, 25_000_000n);
  const rows: ActivityRow[] = [
    {
      id: '1',
      wallet: '0x1111111111111111111111111111111111111111',
      round_id: 9,
      side: 'DOWN',
      amount: 5,
      tx_hash: '0xold',
      created_at: '2026-11-30T10:05:00Z',
    },
    {
      id: '2',
      wallet: '0x2222222222222222222222222222222222222222',
      round_id: 10,
      side: 'UP',
      amount: 20,
      tx_hash: '0xcurr1',
      created_at: '2026-11-30T10:01:00Z',
    },
    {
      id: '3',
      wallet: '0x3333333333333333333333333333333333333333',
      round_id: 10,
      side: 'DOWN',
      amount: 10,
      tx_hash: '0xcurr2',
      created_at: '2026-11-30T10:02:00Z',
    },
  ];

  const sessionRows = getCurrentSessionActivityRows(rows, activeRound);
  assert.equal(sessionRows.length, 2);
  assert.equal(sessionRows[0].tx_hash, '0xcurr2');
  assert.equal(sessionRows[1].tx_hash, '0xcurr1');

  const summary = buildLiveFeedAccordionSummary({
    rows,
    activeRound,
    activePosition: undefined,
    entryMarker: null,
  });

  assert.equal(summary.potFormatted, '40');
  assert.equal(summary.liveCount, 2);
  assert.equal(summary.latestSide, 'DOWN');
  assert.match(summary.teaserText, /0x3333.*\$10 DOWN/);
});

test('buildLiveFeedAccordionSummary never falls back to past round rows when current round has none', () => {
  const activeRound = makeRound(12n, 0n, 0n);
  const oldRows: ActivityRow[] = [
    {
      id: '1',
      wallet: '0x1111111111111111111111111111111111111111',
      round_id: 11,
      side: 'UP',
      amount: 50,
      tx_hash: '0xold11',
      created_at: '2026-11-30T10:00:00Z',
    },
  ];

  const emptyCurrent = buildLiveFeedAccordionSummary({
    rows: oldRows,
    activeRound,
    activePosition: undefined,
    entryMarker: null,
  });
  assert.equal(emptyCurrent.liveCount, 0);
  assert.equal(emptyCurrent.teaserText, 'No picks in this round yet');
  assert.equal(emptyCurrent.potFormatted, '0');

  const withPoolVolumeOnly = buildLiveFeedAccordionSummary({
    rows: oldRows,
    activeRound: makeRound(12n, 10_000_000n, 5_000_000n),
    activePosition: undefined,
    entryMarker: null,
  });
  assert.equal(withPoolVolumeOnly.teaserText, '▲ $10 · ▼ $5');
  assert.equal(withPoolVolumeOnly.potFormatted, '15');

  const withUserBet = buildLiveFeedAccordionSummary({
    rows: oldRows,
    activeRound: makeRound(12n, 5_000_000n, 0n),
    activePosition: { amount: 5_000_000n, side: Side.Up, claimed: false },
    entryMarker: null,
  });
  assert.equal(withUserBet.hasActiveUserBet, true);
  assert.equal(withUserBet.teaserText, 'Your pick · $5 UP');
});
