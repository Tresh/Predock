import test from 'node:test';
import assert from 'node:assert/strict';
import { RoundOutcome, RoundStatus, Side } from './constants';
import { shouldTriggerResultPopup, shouldTriggerWinPopup } from './winCelebration';

test('shouldTriggerWinPopup triggers only for unseen settled winning bets with amount > 0', () => {
  const seen = new Set<string>(['4']);

  // Winning unseen bet
  assert.equal(
    shouldTriggerWinPopup(
      { id: 5n, status: RoundStatus.Settled, outcome: RoundOutcome.Up },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
    ),
    true,
  );

  // Zero-dollar / no bet never triggers
  assert.equal(
    shouldTriggerWinPopup(
      { id: 6n, status: RoundStatus.Settled, outcome: RoundOutcome.Up },
      { amount: 0n, side: Side.Up, claimed: false },
      seen,
    ),
    false,
  );
  assert.equal(
    shouldTriggerWinPopup(
      { id: 6n, status: RoundStatus.Settled, outcome: RoundOutcome.Up },
      undefined,
      seen,
    ),
    false,
  );

  // Already seen, already claimed, refund, or losing side do not trigger
  assert.equal(
    shouldTriggerWinPopup(
      { id: 4n, status: RoundStatus.Settled, outcome: RoundOutcome.Up },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
    ),
    false,
  );
  assert.equal(
    shouldTriggerWinPopup(
      { id: 7n, status: RoundStatus.Settled, outcome: RoundOutcome.Refund },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
    ),
    false,
  );
  assert.equal(
    shouldTriggerWinPopup(
      { id: 8n, status: RoundStatus.Settled, outcome: RoundOutcome.Down },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
    ),
    false,
  );
});

test('shouldTriggerResultPopup handles won, lost, and refund while skipping old rounds', () => {
  const seen = new Set<string>(['4']);
  const now = 2000;

  assert.equal(
    shouldTriggerResultPopup(
      { id: 10n, status: RoundStatus.Settled, outcome: RoundOutcome.Up, endTime: 1950n },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
      now,
    ),
    'won',
  );

  assert.equal(
    shouldTriggerResultPopup(
      { id: 11n, status: RoundStatus.Settled, outcome: RoundOutcome.Down, endTime: 1950n },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
      now,
    ),
    'lost',
  );

  assert.equal(
    shouldTriggerResultPopup(
      { id: 12n, status: RoundStatus.Settled, outcome: RoundOutcome.Refund, endTime: 1950n },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
      now,
    ),
    'refund',
  );

  // Stale round from hours ago does not trigger surprise popup on refresh
  assert.equal(
    shouldTriggerResultPopup(
      { id: 13n, status: RoundStatus.Settled, outcome: RoundOutcome.Down, endTime: 1000n },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
      now,
    ),
    null,
  );

  // Already seen or $0 does not trigger
  assert.equal(
    shouldTriggerResultPopup(
      { id: 4n, status: RoundStatus.Settled, outcome: RoundOutcome.Down, endTime: 1950n },
      { amount: 5_000_000n, side: Side.Up, claimed: false },
      seen,
      now,
    ),
    null,
  );
  assert.equal(
    shouldTriggerResultPopup(
      { id: 14n, status: RoundStatus.Settled, outcome: RoundOutcome.Down, endTime: 1950n },
      { amount: 0n, side: Side.Up, claimed: false },
      seen,
      now,
    ),
    null,
  );
});

