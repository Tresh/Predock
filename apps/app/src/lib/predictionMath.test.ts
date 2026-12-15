import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHistorySummary,
  filterActiveActivityRows,
  filterMyBetRounds,
  filterNonZeroHistoryRounds,
  formatContractPrice,
  formatCountdown,
  formatFeePercent,
  formatSignedDollarUsdc,
  formatSignedUsdc,
  formatDollarNumber,
  formatDollarUsdc,
  formatUsdc,
  formatUsdcFixed,
  getCountdownInfo,
  getNextSharedStartTimestamp,
  getOverallMarketStatus,
  getRoundDisplayState,
  getSharedRoundCountdown,
  getTopBarStatus,
  getUserRoundResultLabel,
  isHiddenEmptyRound,
  isPositionClaimable,
  mapContractError,
  parseUsdcInput,
  selectRoundForDuration,
  shortenAddress,
  validateStake,
} from './predictionMath';
import {
  RoundOutcome,
  RoundPhase,
  RoundStatus,
  Side,
  type ActivityRow,
  type RoundData,
} from './constants';

test('parseUsdcInput and formatUsdc handle 6-decimal bigint safely', () => {
  assert.equal(parseUsdcInput('1'), 1_000_000n);
  assert.equal(parseUsdcInput('5.25'), 5_250_000n);
  assert.equal(parseUsdcInput('100'), 100_000_000n);
  assert.equal(parseUsdcInput('0.123456'), 123_456n);
  assert.equal(parseUsdcInput('0.1234567'), null);
  assert.equal(parseUsdcInput('-5'), null);
  assert.equal(parseUsdcInput('abc'), null);
  assert.equal(parseUsdcInput(''), null);

  assert.equal(formatUsdc(5_000_000n), '5');
  assert.equal(formatUsdc(5_250_000n), '5.25');
  assert.equal(formatUsdc(1_200_000n), '1.2');
  assert.equal(formatUsdc(0n), '0');

  assert.equal(formatUsdcFixed(1_000_000n), '1.00');
  assert.equal(formatUsdcFixed(0n), '0.00');
  assert.equal(formatUsdcFixed(970_000n), '0.97');
  assert.equal(formatDollarUsdc(1_000_000n), '$1.00');
  assert.equal(formatDollarUsdc(-2_500_000n), '-$2.50');
  assert.equal(formatDollarNumber(25), '$25.00');
  assert.equal(formatSignedDollarUsdc(1_500_000n), '+$1.50 USDC');
  assert.equal(formatSignedDollarUsdc(-1_500_000n), '-$1.50 USDC');
  assert.equal(formatSignedDollarUsdc(0n), '$0.00 USDC');
});

test('validateStake enforces beta maxStake, dynamic contract maxStake, and roundCap', () => {
  assert.equal(validateStake(null).valid, false);
  assert.equal(validateStake(500_000n).valid, false);
  assert.equal(validateStake(1_000_000n).valid, true);
  assert.equal(
    validateStake(2_000_000n).error,
    'Your stake is outside the allowed range (1 USDC max per bet).',
  );
  assert.equal(validateStake(1_000_000n, 1_000_000n).valid, false);

  // Dynamic higher maxStake from assets(id)
  assert.equal(
    validateStake(10_000_000n, 90_000_000n, { maxStake: 100_000_000n }).valid,
    true,
  );
  assert.equal(
    validateStake(11_000_000n, 90_000_000n, { maxStake: 100_000_000n }).error,
    'Maximum total is 100 USDC per round (10 USDC left).',
  );

  // roundCap enforcement
  assert.equal(
    validateStake(1_000_000n, 0n, { roundCap: 10_000_000n, currentPot: 10_000_000n }).error,
    'This round is full. Try the next round.',
  );
  assert.equal(
    validateStake(1_000_000n, 0n, { roundCap: 0n, currentPot: 50_000_000n }).valid,
    true,
  );
});

test('isPositionClaimable strictly matches contract claim conditions', () => {
  // Winning UP position on settled round
  assert.equal(
    isPositionClaimable(RoundStatus.Settled, RoundOutcome.Up, {
      amount: 5_000_000n,
      side: Side.Up,
      claimed: false,
    }),
    true,
  );
  // Refund outcome allows claiming either side
  assert.equal(
    isPositionClaimable(RoundStatus.Settled, RoundOutcome.Refund, {
      amount: 5_000_000n,
      side: Side.Down,
      claimed: false,
    }),
    true,
  );
  // Already claimed
  assert.equal(
    isPositionClaimable(RoundStatus.Settled, RoundOutcome.Up, {
      amount: 5_000_000n,
      side: Side.Up,
      claimed: true,
    }),
    false,
  );
  // Losing side
  assert.equal(
    isPositionClaimable(RoundStatus.Settled, RoundOutcome.Down, {
      amount: 5_000_000n,
      side: Side.Up,
      claimed: false,
    }),
    false,
  );
  // Round not yet settled
  assert.equal(
    isPositionClaimable(RoundStatus.Open, RoundOutcome.Up, {
      amount: 5_000_000n,
      side: Side.Up,
      claimed: false,
    }),
    false,
  );
});

test('formatContractPrice formats 8-decimal and 18-decimal prices accurately', async () => {
  const { formatRoundPriceCell, getSettlementDetailNote } = await import('./predictionMath');
  assert.equal(formatContractPrice(0n), '--');
  assert.equal(formatContractPrice(138_45000000n), '$138.45');
  assert.equal(formatContractPrice(140_05000000n), '$140.05');
  assert.equal(formatContractPrice(138_450000000000000000n), '$138.45');

  assert.equal(
    formatRoundPriceCell(0n, { status: RoundStatus.Open, outcome: RoundOutcome.None }),
    'Pending',
  );
  assert.equal(
    formatRoundPriceCell(0n, { status: RoundStatus.Settled, outcome: RoundOutcome.Refund }),
    'No price',
  );
  assert.equal(
    formatRoundPriceCell(150_25000000n, { status: RoundStatus.Settled, outcome: RoundOutcome.Refund }),
    '$150.25',
  );
  assert.equal(
    getSettlementDetailNote({
      status: RoundStatus.Settled,
      outcome: RoundOutcome.Refund,
      upPool: 1_000_000n,
      downPool: 0n,
      openPrice: 0n,
      closePrice: 0n,
    }),
    'Refunded: one-sided round (prices skipped)',
  );
  assert.equal(
    getSettlementDetailNote({
      status: RoundStatus.Settled,
      outcome: RoundOutcome.Refund,
      upPool: 1_000_000n,
      downPool: 1_000_000n,
      openPrice: 0n,
      closePrice: 0n,
    }),
    'Refunded: settled without prices',
  );
});

test('getTopBarStatus and countdown reflect betting, locked, awaiting, and final phases', () => {
  assert.equal(getTopBarStatus(null, false), 'Locked');
  assert.equal(getTopBarStatus(RoundPhase.Betting, true), 'Live');
  assert.equal(getTopBarStatus(RoundPhase.Locked, true), 'Locked');
  assert.equal(getTopBarStatus(RoundPhase.AwaitingSettlement, true), 'Settling');
  assert.equal(getTopBarStatus(RoundPhase.Final, true), 'Locked');

  assert.equal(getOverallMarketStatus([]), 'Locked');
  assert.equal(
    getOverallMarketStatus([{ phase: RoundPhase.Final }, { phase: RoundPhase.Betting }]),
    'Live',
  );
  assert.equal(
    getOverallMarketStatus([{ phase: RoundPhase.AwaitingSettlement }]),
    'Settling',
  );

  assert.equal(formatCountdown(25), '00:25');
  assert.equal(formatCountdown(65), '01:05');

  const bettingInfo = getCountdownInfo(
    { lockTime: 1030n, endTime: 1060n, phase: RoundPhase.Betting, status: RoundStatus.Open },
    1010,
  );
  assert.equal(bettingInfo.label, 'Locks in');
  assert.equal(bettingInfo.secondsLeft, 20);
  assert.equal(bettingInfo.formatted, '00:20');

  const lockedInfo = getCountdownInfo(
    { lockTime: 1030n, endTime: 1060n, phase: RoundPhase.Locked, status: RoundStatus.Open },
    1045,
  );
  assert.equal(lockedInfo.label, 'Round ends in');
  assert.equal(lockedInfo.secondsLeft, 15);
  assert.equal(lockedInfo.formatted, '00:15');
});

test('selectRoundForDuration picks active round for selected asset and assetHasOpenRound detects open rounds', async () => {
  const { assetHasOpenRound } = await import('./predictionMath');
  const mkRound = (
    id: bigint,
    duration: number,
    phase: number,
    assetId = 1,
    upPool = 0n,
  ): RoundData => ({
    id,
    assetId,
    duration,
    lockTime: 1000n,
    endTime: 1030n,
    feeBps: 300,
    status: phase === RoundPhase.Final ? RoundStatus.Settled : RoundStatus.Open,
    outcome: RoundOutcome.None,
    upPool,
    downPool: 0n,
    distributable: 0n,
    unpaid: 0n,
    claimedStake: 0n,
    openPrice: 0n,
    closePrice: 0n,
    phase,
  });

  const rounds = [
    mkRound(1n, 30, RoundPhase.Final, 1),
    mkRound(2n, 60, RoundPhase.Betting, 1),
    mkRound(3n, 30, RoundPhase.Betting, 1),
    mkRound(4n, 30, RoundPhase.Betting, 2),
  ];

  assert.equal(selectRoundForDuration(rounds, 30, 1)?.id, 3n);
  assert.equal(selectRoundForDuration(rounds, 60, 1)?.id, 2n);
  assert.equal(selectRoundForDuration(rounds, 30, 2)?.id, 4n);
  assert.equal(selectRoundForDuration(rounds, 60, 2), null);
  assert.equal(selectRoundForDuration(rounds, 60, null), null);
  assert.equal(selectRoundForDuration([mkRound(5n, 30, RoundPhase.Final, 1, 0n)], 30, 1), null);
  assert.equal(selectRoundForDuration([mkRound(6n, 30, RoundPhase.Final, 1, 5_000_000n)], 30, 1)?.id, 6n);
  assert.equal(selectRoundForDuration([], 30, 1), null);

  assert.equal(assetHasOpenRound(rounds, 1), true);
  assert.equal(assetHasOpenRound(rounds, 2), true);
  assert.equal(assetHasOpenRound(rounds, 3), false);
  assert.equal(assetHasOpenRound([mkRound(7n, 60, RoundPhase.Final, 3)], 3), false);
  assert.equal(assetHasOpenRound([mkRound(8n, 60, RoundPhase.AwaitingSettlement, 3)], 3), false);
  // Empty Locked / AwaitingSettlement / Final rounds left open on-chain must be hidden
  assert.equal(assetHasOpenRound([mkRound(9n, 60, RoundPhase.Locked, 3, 0n)], 3), false);
  assert.equal(assetHasOpenRound([mkRound(10n, 60, RoundPhase.Locked, 3, 1_000_000n)], 3), true);
  assert.equal(
    selectRoundForDuration(
      [
        mkRound(11n, 60, RoundPhase.AwaitingSettlement, 3, 0n),
        mkRound(12n, 60, RoundPhase.Locked, 3, 0n),
      ],
      60,
      3,
    ),
    null,
  );
  assert.equal(
    selectRoundForDuration(
      [
        mkRound(11n, 60, RoundPhase.AwaitingSettlement, 3, 0n),
        mkRound(12n, 60, RoundPhase.Final, 3, 5_000_000n),
      ],
      60,
      3,
    )?.id,
    12n,
  );
  assert.equal(
    isHiddenEmptyRound({ upPool: 0n, downPool: 0n, phase: RoundPhase.AwaitingSettlement }),
    true,
  );
  assert.equal(
    isHiddenEmptyRound({ upPool: 0n, downPool: 0n, phase: RoundPhase.Betting }),
    false,
  );
  assert.equal(
    getOverallMarketStatus([
      { phase: RoundPhase.AwaitingSettlement, upPool: 0n, downPool: 0n },
    ]),
    'Locked',
  );
});

test('shared 120s start countdown formats Next round in m:ss for display only', () => {
  assert.equal(getNextSharedStartTimestamp(120), 240);
  assert.equal(getNextSharedStartTimestamp(121), 240);
  assert.equal(getNextSharedStartTimestamp(239), 240);

  const c1 = getSharedRoundCountdown(125);
  assert.equal(c1.nextStartSec, 240);
  assert.equal(c1.secondsLeft, 115);
  assert.equal(c1.formatted, '1:55');
  assert.equal(c1.label, 'Next round in 1:55');

  const c2 = getSharedRoundCountdown(232);
  assert.equal(c2.secondsLeft, 8);
  assert.equal(c2.formatted, '0:08');
  assert.equal(c2.label, 'Next round in 0:08');
});

test('filterActiveActivityRows keeps only live/upcoming non-zero bets and hides already-run rounds', () => {
  const rounds = [
    { id: 20n, status: RoundStatus.Settled, phase: RoundPhase.Final },
    { id: 21n, status: RoundStatus.Open, phase: RoundPhase.Betting },
    { id: 22n, status: RoundStatus.Open, phase: RoundPhase.Locked },
  ];

  const rows: ActivityRow[] = [
    { id: '1', wallet: '0x1111111111111111111111111111111111111111', round_id: 3, side: 'UP', amount: 1, tx_hash: '0xa', created_at: '' },
    { id: '2', wallet: '0x1111111111111111111111111111111111111111', round_id: 20, side: 'DOWN', amount: 5, tx_hash: '0xb', created_at: '' },
    { id: '3', wallet: '0x1111111111111111111111111111111111111111', round_id: 21, side: 'UP', amount: 10, tx_hash: '0xc', created_at: '' },
    { id: '4', wallet: '0x1111111111111111111111111111111111111111', round_id: 22, side: 'DOWN', amount: 0, tx_hash: '0xd', created_at: '' },
    { id: '5', wallet: '0x1111111111111111111111111111111111111111', round_id: 23, side: 'UP', amount: 2, tx_hash: '0xe', created_at: '' },
  ];

  const filtered = filterActiveActivityRows(rows, rounds);
  assert.deepEqual(
    filtered.map((r) => r.round_id),
    [21, 23],
  );
  assert.deepEqual(filterActiveActivityRows(rows, []), []);
});

test('filterNonZeroHistoryRounds excludes all $0 rounds unconditionally', () => {
  const mkRound = (id: bigint, upPool: bigint, downPool: bigint, status = RoundStatus.Settled): RoundData => ({
    id,
    assetId: 1,
    duration: 30,
    lockTime: 1000n,
    endTime: 1030n,
    feeBps: 300,
    status,
    outcome: RoundOutcome.Refund,
    upPool,
    downPool,
    distributable: 0n,
    unpaid: 0n,
    claimedStake: 0n,
    openPrice: 0n,
    closePrice: 0n,
    phase: status === RoundStatus.Settled ? RoundPhase.Final : RoundPhase.Betting,
  });

  const rounds = [
    mkRound(81n, 0n, 0n, RoundStatus.Settled),
    mkRound(82n, 0n, 0n, RoundStatus.Open),
    mkRound(21n, 0n, 5_000_000n, RoundStatus.Settled),
    mkRound(3n, 1_000_000n, 0n, RoundStatus.Settled),
  ];

  const filtered = filterNonZeroHistoryRounds(rounds, {});
  assert.deepEqual(
    filtered.map((r) => r.id),
    [21n, 3n],
  );
});

test('filterMyBetRounds includes only rounds where user amount > 0 and labels Won/Lost/Refunded', () => {
  const mkRound = (
    id: bigint,
    outcome: number,
    upPool: bigint,
    status = RoundStatus.Settled,
  ): RoundData => ({
    id,
    assetId: 1,
    duration: 30,
    lockTime: 1000n,
    endTime: 1030n,
    feeBps: 300,
    status,
    outcome,
    upPool,
    downPool: 0n,
    distributable: 0n,
    unpaid: 0n,
    claimedStake: 0n,
    openPrice: 140_00000000n,
    closePrice: 141_00000000n,
    phase: status === RoundStatus.Settled ? RoundPhase.Final : RoundPhase.Betting,
  });

  const rounds = [
    mkRound(10n, RoundOutcome.Up, 10_000_000n), // other user bet, current user did not
    mkRound(11n, RoundOutcome.Up, 5_000_000n), // user won
    mkRound(12n, RoundOutcome.Down, 5_000_000n), // user lost
    mkRound(13n, RoundOutcome.Refund, 5_000_000n), // user refunded
    mkRound(14n, RoundOutcome.Up, 0n), // $0 position
  ];

  const positions = {
    '11': { amount: 5_000_000n, side: Side.Up, claimed: false },
    '12': { amount: 2_000_000n, side: Side.Up, claimed: false },
    '13': { amount: 1_000_000n, side: Side.Down, claimed: true },
    '14': { amount: 0n, side: Side.Up, claimed: false },
  };

  const myRounds = filterMyBetRounds(rounds, positions);
  assert.deepEqual(
    myRounds.map((r) => r.id),
    [11n, 12n, 13n],
  );

  assert.equal(getUserRoundResultLabel(rounds[1], positions['11']), 'Won');
  assert.equal(getUserRoundResultLabel(rounds[2], positions['12']), 'Lost');
  assert.equal(getUserRoundResultLabel(rounds[3], positions['13']), 'Refunded');
  assert.equal(
    getUserRoundResultLabel(mkRound(15n, RoundOutcome.None, 5_000_000n, RoundStatus.Open), positions['11']),
    null,
  );
});

test('calculateHistorySummary computes wins, losses, and cumulative net P&L from filtered rounds', () => {
  const mkRound = (
    id: bigint,
    duration: number,
    outcome: number,
    upPool: bigint,
    downPool: bigint,
    distributable: bigint,
    status = RoundStatus.Settled,
  ): RoundData => ({
    id,
    assetId: 1,
    duration,
    lockTime: 1000n,
    endTime: 1030n,
    feeBps: 300,
    status,
    outcome,
    upPool,
    downPool,
    distributable,
    unpaid: 0n,
    claimedStake: 0n,
    openPrice: 140_00000000n,
    closePrice: 141_00000000n,
    phase: status === RoundStatus.Settled ? RoundPhase.Final : RoundPhase.Betting,
  });

  const rounds = [
    // 30s win: staked 5 USDC on UP against 5 USDC DOWN -> 9.7 USDC payout (+4.7 USDC)
    mkRound(1n, 30, RoundOutcome.Up, 5_000_000n, 5_000_000n, 9_700_000n),
    // 60s win: staked 10 USDC on DOWN in a 20 USDC DOWN / 20 USDC UP pool -> 19.4 USDC payout (+9.4 USDC)
    mkRound(2n, 60, RoundOutcome.Down, 20_000_000n, 20_000_000n, 38_800_000n),
    // 30s loss: staked 3 USDC on UP -> -3 USDC
    mkRound(3n, 30, RoundOutcome.Down, 3_000_000n, 5_000_000n, 7_760_000n),
    // 30s refund: staked 2 USDC -> 0 net P&L, not counted as win/loss
    mkRound(4n, 30, RoundOutcome.Refund, 2_000_000n, 0n, 0n),
    // 60s open round: pending, not counted toward settled wins/losses/P&L
    mkRound(5n, 60, RoundOutcome.None, 4_000_000n, 0n, 0n, RoundStatus.Open),
  ];

  const positions = {
    '1': { amount: 5_000_000n, side: Side.Up, claimed: false },
    '2': { amount: 10_000_000n, side: Side.Down, claimed: true },
    '3': { amount: 3_000_000n, side: Side.Up, claimed: false },
    '4': { amount: 2_000_000n, side: Side.Up, claimed: false },
    '5': { amount: 4_000_000n, side: Side.Up, claimed: false },
  };

  const allSummary = calculateHistorySummary(rounds, positions);
  assert.equal(allSummary.wins, 2);
  assert.equal(allSummary.losses, 1);
  assert.equal(allSummary.refunds, 1);
  assert.equal(allSummary.pending, 1);
  // +4.7 + 9.4 - 3.0 = +11.1 USDC
  assert.equal(allSummary.netPnl, 11_100_000n);
  assert.equal(formatSignedUsdc(allSummary.netPnl), '+11.1 USDC');

  const only30s = calculateHistorySummary(
    rounds.filter((r) => r.duration === 30),
    positions,
  );
  assert.equal(only30s.wins, 1);
  assert.equal(only30s.losses, 1);
  // +4.7 - 3.0 = +1.7 USDC
  assert.equal(only30s.netPnl, 1_700_000n);
  assert.equal(formatSignedUsdc(only30s.netPnl), '+1.7 USDC');

  assert.equal(formatSignedUsdc(-2_500_000n), '-2.5 USDC');
  assert.equal(formatSignedUsdc(0n), '0 USDC');
});

test('mapContractError maps all custom contract errors to exact plain-language copy', () => {
  assert.equal(
    mapContractError(new Error('Execution reverted: OppositeSideBet()')),
    'You already bet the other side in this round.',
  );
  assert.equal(
    mapContractError({ shortMessage: 'BettingClosed' }),
    'Betting is closed for this round.',
  );
  assert.equal(
    mapContractError({ data: { errorName: 'RoundCapExceeded' } }),
    'This round is full. Try the next round.',
  );
  assert.equal(
    mapContractError({ data: { errorName: 'StakeOutOfRange' } }),
    'Your stake is outside the allowed range (1 USDC max per bet).',
  );
  assert.equal(
    mapContractError(new Error('RoundNotOpen')),
    'This round is no longer open.',
  );
  assert.equal(
    mapContractError(new Error('AlreadyClaimed')),
    'You already claimed this round.',
  );
  assert.equal(
    mapContractError(new Error('NotAWinner')),
    'Your side did not win this round.',
  );
  assert.equal(
    mapContractError(new Error('NothingToClaim')),
    'There is nothing to claim here.',
  );
  assert.equal(
    mapContractError(new Error('AssetDisabled')),
    'Rounds for this market are paused right now.',
  );
  assert.equal(
    mapContractError(new Error('InvalidDuration')),
    'That round length is not available.',
  );
  assert.equal(
    mapContractError(new Error('Wrong network: expected chain 8453')),
    'Switch your wallet to Base.',
  );
});

test('shortenAddress, formatCompactWalletLabel, and formatFeePercent format cleanly', async () => {
  const { formatCompactWalletLabel } = await import('./predictionMath');
  assert.equal(
    shortenAddress('0x9266501763D23FF19d8Fe3975D0340097eCC6D7D'),
    '0x9266...6D7D',
  );
  assert.equal(
    formatCompactWalletLabel('0x9266501763D23FF19d8Fe3975D0340097eCC6D7D'),
    '0x92..D7D',
  );
  assert.equal(formatFeePercent(300), '3%');
  assert.equal(formatFeePercent(250), '2.5%');
});

test('estimateSideMultiplier, estimateSidePayoutUsdc, hasOppositePoolMoney, and computePoolSplit compute live pool odds and payouts', async () => {
  const {
    estimateSideMultiplier,
    estimateSidePayoutUsdc,
    hasOppositePoolMoney,
    computePoolSplit,
  } = await import('./predictionMath');
  assert.equal(estimateSideMultiplier(0n, 0n, 300, Side.Up), null);
  assert.equal(estimateSideMultiplier(10_000_000n, 0n, 300, Side.Down), null);
  assert.equal(estimateSideMultiplier(10_000_000n, 10_000_000n, 300, Side.Up), '1.94x');
  assert.equal(estimateSideMultiplier(5_000_000n, 15_000_000n, 300, Side.Up), '3.88x');

  // Opposite pool check for one-sided vs two-sided estimate visibility
  assert.equal(hasOppositePoolMoney(0n, 0n, Side.Up), false);
  assert.equal(hasOppositePoolMoney(0n, 0n, Side.Down), false);
  assert.equal(hasOppositePoolMoney(5_000_000n, 0n, Side.Up), false);
  assert.equal(hasOppositePoolMoney(5_000_000n, 0n, Side.Down), true);
  assert.equal(hasOppositePoolMoney(0n, 5_000_000n, Side.Up), true);
  assert.equal(hasOppositePoolMoney(0n, 5_000_000n, Side.Down), false);
  assert.equal(hasOppositePoolMoney(5_000_000n, 5_000_000n, Side.Up), true);
  assert.equal(hasOppositePoolMoney(5_000_000n, 5_000_000n, Side.Down), true);

  // 10 UP / 10 DOWN, user stakes 5 on UP: newUp=15, newTotal=25, net=24.25 -> 5*24.25/15 = 8.083333 USDC
  assert.equal(
    estimateSidePayoutUsdc(10_000_000n, 10_000_000n, 300, Side.Up, 5_000_000n),
    8_083_333n,
  );
  // 0 UP / 10 DOWN, user stakes 5 on UP: newUp=5, newTotal=15, net=14.55 -> 14.55 USDC
  assert.equal(
    estimateSidePayoutUsdc(0n, 10_000_000n, 300, Side.Up, 5_000_000n),
    14_550_000n,
  );
  assert.equal(estimateSidePayoutUsdc(0n, 0n, 300, Side.Up, null), null);
  assert.equal(estimateSidePayoutUsdc(0n, 0n, 300, Side.None, 5_000_000n), null);

  const split = computePoolSplit(15_000_000n, 5_000_000n);
  assert.equal(split.upPct, 75);
  assert.equal(split.downPct, 25);
  assert.equal(split.hasVolume, true);
});

test('getRoundDisplayState keeps running rounds visible with Next round countdown even before contract poll updates phase', () => {
  const mkRound = (
    phase: number,
    upPool: bigint,
    downPool: bigint,
    lockTime = 180n,
    endTime = 240n,
    status = RoundStatus.Open,
  ) => ({
    lockTime,
    endTime,
    phase,
    status,
    upPool,
    downPool,
  });

  // During active betting window
  const betting = getRoundDisplayState(mkRound(RoundPhase.Betting, 1_000_000n, 0n), 150);
  assert.equal(betting.isBettingActive, true);
  assert.equal(betting.isRunningRound, false);
  assert.equal(betting.activeSecondsLeft, 30);
  assert.equal(betting.activeFormatted, '00:30');

  // Spectator arrives while round is Locked and running with bets
  const running = getRoundDisplayState(mkRound(RoundPhase.Locked, 2_000_000n, 1_000_000n), 198);
  assert.equal(running.isRunningRound, true);
  assert.equal(running.isWaitingForNextRound, false);
  assert.equal(running.activeSecondsLeft, 42);
  assert.equal(running.activeFormatted, '00:42');
  assert.equal(running.nextRoundLabel, 'Next round in 0:42');

  // Even right after lockTime passes while local phase is still Betting (pre-poll), round with bets switches smoothly into running
  const staleBettingWithBets = getRoundDisplayState(
    mkRound(RoundPhase.Betting, 1_000_000n, 0n),
    182,
  );
  assert.equal(staleBettingWithBets.isRunningRound, true);
  assert.equal(staleBettingWithBets.activeSecondsLeft, 58);
  assert.equal(staleBettingWithBets.nextRoundLabel, 'Next round in 0:58');

  // Empty round past lockTime falls straight back to waiting for next round
  const emptyPastLock = getRoundDisplayState(mkRound(RoundPhase.Betting, 0n, 0n), 182);
  assert.equal(emptyPastLock.isRunningRound, false);
  assert.equal(emptyPastLock.isWaitingForNextRound, true);
  assert.equal(emptyPastLock.nextRoundLabel, 'Next round in 0:58');

  // Settling round with bets stays visible until settled / next round opens
  const settling = getRoundDisplayState(
    mkRound(RoundPhase.AwaitingSettlement, 2_000_000n, 1_000_000n),
    243,
  );
  assert.equal(settling.isSettlingWithBets, true);
  assert.equal(settling.isWaitingForNextRound, false);
  assert.equal(settling.nextRoundLabel, 'Next round in 1:57');
});

