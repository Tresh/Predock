import test from 'node:test';
import assert from 'node:assert/strict';
import { RoundOutcome, RoundPhase, RoundStatus, Side, type ActivityRow, type RoundData } from './constants';
import { buildLiveFeedAccordionSummary } from './liveFeedSummary';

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

test('buildLiveFeedAccordionSummary prioritizes current round latest bet and pot', () => {
  const activeRound = makeRound(10n, 15_000_000n, 25_000_000n);
  const rows: ActivityRow[] = [
    {
      id: '1',
      wallet: '0x1111111111111111111111111111111111111111',
      round_id: 9,
      side: 'DOWN',
      amount: 5,
      tx_hash: '0xaaa',
      created_at: '2026-11-30T10:00:00Z',
    },
    {
      id: '2',
      wallet: '0x2222222222222222222222222222222222222222',
      round_id: 10,
      side: 'UP',
      amount: 20,
      tx_hash: '0xbbb',
      created_at: '2026-11-30T10:01:00Z',
    },
  ];

  const summary = buildLiveFeedAccordionSummary({
    rows,
    activeRound,
    activePosition: undefined,
    entryMarker: null,
    recentVolumeRounds: [],
  });

  assert.equal(summary.potFormatted, '40');
  assert.equal(summary.liveCount, 1);
  assert.equal(summary.latestSide, 'UP');
  assert.match(summary.teaserText, /0x2222.*\$20 UP/);
});

test('buildLiveFeedAccordionSummary falls back to user pick, recent rounds, or empty prompt', () => {
  const activeRound = makeRound(12n, 5_000_000n, 0n);

  const withUserBet = buildLiveFeedAccordionSummary({
    rows: [],
    activeRound,
    activePosition: { amount: 5_000_000n, side: Side.Up, claimed: false },
    entryMarker: null,
    recentVolumeRounds: [],
  });
  assert.equal(withUserBet.hasActiveUserBet, true);
  assert.equal(withUserBet.teaserText, 'Your pick · $5 UP');

  const emptySummary = buildLiveFeedAccordionSummary({
    rows: [],
    activeRound: null,
    activePosition: undefined,
    entryMarker: null,
    recentVolumeRounds: [],
  });
  assert.equal(emptySummary.teaserText, 'Tap to peek live picks');
  assert.equal(emptySummary.potFormatted, '0');
});
