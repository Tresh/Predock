import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RoundOutcome,
  RoundPhase,
  RoundStatus,
  Side,
  type PositionData,
  type RoundData,
} from './constants';
import {
  CURRENT_MAINNET_MARKET_ADDRESS,
  buildBasescanTxUrl,
  computePositionPayoutUsdc,
  validateWalletHistoryRows,
  type ActivityRowWithContract,
} from './walletHistory';

const USER = '0x50C400000000000000000000000000000000bf06';
const VALID_TX =
  '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const VALID_TX_2 =
  '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function makeRound(id: bigint, lockTime = 1_700_000_000n): RoundData {
  return {
    id,
    assetId: 1,
    duration: 60,
    lockTime,
    endTime: lockTime + 30n,
    feeBps: 300,
    status: RoundStatus.Settled,
    outcome: RoundOutcome.Up,
    upPool: 5_000_000n,
    downPool: 5_000_000n,
    distributable: 9_700_000n,
    unpaid: 0n,
    claimedStake: 0n,
    openPrice: 150_00000000n,
    closePrice: 151_00000000n,
    phase: RoundPhase.Final,
  };
}

test('buildBasescanTxUrl returns null when tx hash is missing or malformed', () => {
  assert.equal(buildBasescanTxUrl(''), null);
  assert.equal(buildBasescanTxUrl(undefined), null);
  assert.equal(buildBasescanTxUrl('0x1234'), null);
  assert.equal(
    buildBasescanTxUrl(VALID_TX),
    `https://basescan.org/tx/${VALID_TX}`,
  );
});

test('validateWalletHistoryRows filters out missing tx links, wrong contracts, and pre-deploy rounds while logging', () => {
  const logs: string[] = [];
  const rounds = [makeRound(10n, 1_700_000_000n), makeRound(11n, 1_700_000_100n)];
  const positions: Record<string, PositionData> = {
    '10': { amount: 1_000_000n, side: Side.Up, claimed: false },
  };

  const rows: ActivityRowWithContract[] = [
    // Valid mainnet row
    {
      id: 'valid-1',
      wallet: USER,
      round_id: 10,
      asset_id: 1,
      side: 'UP',
      amount: 1,
      tx_hash: VALID_TX,
      created_at: new Date(1_700_000_000 * 1000).toISOString(),
    },
    // Missing tx link
    {
      id: 'no-tx',
      wallet: USER,
      round_id: 10,
      asset_id: 1,
      side: 'UP',
      amount: 1,
      tx_hash: '',
      created_at: new Date(1_700_000_000 * 1000).toISOString(),
    },
    // Explicit wrong contract address
    {
      id: 'wrong-contract',
      wallet: USER,
      round_id: 10,
      asset_id: 1,
      side: 'UP',
      amount: 1,
      tx_hash: VALID_TX_2,
      contract_address: '0x1111111111111111111111111111111111111111',
      created_at: new Date(1_700_000_000 * 1000).toISOString(),
    },
    // Round 11 has no user position on current contract -> from old contract before deploy
    {
      id: 'old-deploy-overlap',
      wallet: USER,
      round_id: 11,
      asset_id: 1,
      side: 'DOWN',
      amount: 2,
      tx_hash: VALID_TX_2,
      created_at: new Date(1_700_000_100 * 1000).toISOString(),
    },
    // Round 999 exceeds maxLoadedRoundId -> from another contract
    {
      id: 'exceeds-max',
      wallet: USER,
      round_id: 999,
      asset_id: 1,
      side: 'UP',
      amount: 5,
      tx_hash: VALID_TX_2,
      created_at: new Date(1_700_000_200 * 1000).toISOString(),
    },
  ];

  const valid = validateWalletHistoryRows({
    activityRows: rows,
    walletAddress: USER,
    configuredMarketAddress: CURRENT_MAINNET_MARKET_ADDRESS,
    isMarketConfigured: true,
    rounds,
    positions,
    positionsReady: true,
    logger: (msg) => logs.push(msg),
  });

  assert.equal(valid.length, 1);
  assert.equal(valid[0].row.id, 'valid-1');
  assert.equal(valid[0].txUrl, `https://basescan.org/tx/${VALID_TX}`);
  assert.equal(logs.length, 4);
});

test('validateWalletHistoryRows hides all rows and logs when configured contract differs from mainnet deploy', () => {
  const logs: string[] = [];
  const valid = validateWalletHistoryRows({
    activityRows: [
      {
        id: '1',
        wallet: USER,
        round_id: 10,
        side: 'UP',
        amount: 1,
        tx_hash: VALID_TX,
        created_at: new Date().toISOString(),
      },
    ],
    walletAddress: USER,
    configuredMarketAddress: '0x2222222222222222222222222222222222222222',
    isMarketConfigured: true,
    rounds: [makeRound(10n)],
    positions: { '10': { amount: 1_000_000n, side: Side.Up, claimed: false } },
    positionsReady: true,
    logger: (msg) => logs.push(msg),
  });

  assert.equal(valid.length, 0);
  assert.equal(logs.length, 1);
});

test('computePositionPayoutUsdc computes win, loss, refund, and open payouts accurately', () => {
  const winRound = makeRound(1n);
  assert.equal(
    computePositionPayoutUsdc(winRound, { amount: 5_000_000n, side: Side.Up }),
    9_700_000n,
  );
  assert.equal(
    computePositionPayoutUsdc(winRound, { amount: 5_000_000n, side: Side.Down }),
    0n,
  );
  assert.equal(
    computePositionPayoutUsdc(
      { ...winRound, outcome: RoundOutcome.Refund },
      { amount: 2_000_000n, side: Side.Down },
    ),
    2_000_000n,
  );
  assert.equal(
    computePositionPayoutUsdc(
      { ...winRound, status: RoundStatus.Open, outcome: RoundOutcome.None },
      { amount: 2_000_000n, side: Side.Up },
    ),
    null,
  );
});
