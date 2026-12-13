import {
  BASESCAN_TX_BASE_URL,
  RoundOutcome,
  RoundStatus,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from './constants';

export const CURRENT_MAINNET_MARKET_ADDRESS =
  '0x1a7b020d888184Cc46Ae8897084867fF144AEc0A' as const;

const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

export type ActivityRowWithContract = ActivityRow & {
  contract_address?: string | null;
  market_address?: string | null;
};

export interface ValidatedWalletHistoryEntry {
  row: ActivityRowWithContract;
  round: RoundData | undefined;
  position: PositionData | undefined;
  txUrl: string;
}

export interface WalletHistoryCheckInput {
  activityRows: ReadonlyArray<ActivityRowWithContract>;
  walletAddress?: string;
  configuredMarketAddress: string;
  isMarketConfigured: boolean;
  rounds: ReadonlyArray<RoundData>;
  positions: Record<string, PositionData>;
  positionsReady: boolean;
  expectedContractAddress?: string;
  logger?: (message: string, details?: unknown) => void;
}

export function isValidTxHash(hash: string | null | undefined): hash is string {
  return Boolean(hash && TX_HASH_REGEX.test(hash.trim()));
}

export function buildBasescanTxUrl(txHash: string | null | undefined): string | null {
  if (!isValidTxHash(txHash)) return null;
  return `${BASESCAN_TX_BASE_URL}${txHash.trim()}`;
}

export function validateWalletHistoryRows({
  activityRows,
  walletAddress,
  configuredMarketAddress,
  isMarketConfigured,
  rounds,
  positions,
  positionsReady,
  expectedContractAddress = CURRENT_MAINNET_MARKET_ADDRESS,
  logger = (msg, details) => console.warn(msg, details),
}: WalletHistoryCheckInput): ValidatedWalletHistoryEntry[] {
  if (!walletAddress) return [];

  const normalizedWallet = walletAddress.toLowerCase();
  const normalizedExpected = expectedContractAddress.toLowerCase();

  if (
    isMarketConfigured &&
    configuredMarketAddress.toLowerCase() !== normalizedExpected
  ) {
    logger(
      '[PREDOCK DataCheck] Hiding wallet history: configured PredictionMarket contract does not match current mainnet deploy.',
      { configuredMarketAddress, expectedContractAddress },
    );
    return [];
  }

  const roundById = new Map<number, RoundData>();
  let minLoadedRoundId = Number.POSITIVE_INFINITY;
  let maxLoadedRoundId = 0;

  for (const r of rounds) {
    const idNum = Number(r.id);
    roundById.set(idNum, r);
    if (idNum < minLoadedRoundId) minLoadedRoundId = idNum;
    if (idNum > maxLoadedRoundId) maxLoadedRoundId = idNum;
  }

  const earliestRound =
    Number.isFinite(minLoadedRoundId) ? roundById.get(minLoadedRoundId) : undefined;

  const userRows = activityRows
    .filter((r) => r.wallet.toLowerCase() === normalizedWallet)
    .slice()
    .reverse();

  const valid: ValidatedWalletHistoryEntry[] = [];

  for (const row of userRows) {
    const txUrl = buildBasescanTxUrl(row.tx_hash);
    if (!txUrl) {
      logger(
        '[PREDOCK DataCheck] Hiding wallet history row missing valid Basescan tx link.',
        { roundId: row.round_id, id: row.id },
      );
      continue;
    }

    const rowContract = (row.contract_address ?? row.market_address)?.trim();
    if (rowContract && rowContract.toLowerCase() !== normalizedExpected) {
      logger(
        '[PREDOCK DataCheck] Hiding wallet history row from a different contract.',
        { roundId: row.round_id, contractAddress: rowContract, expectedContractAddress },
      );
      continue;
    }

    const roundIdNum = Number(row.round_id);
    if (!Number.isInteger(roundIdNum) || roundIdNum <= 0) {
      logger(
        '[PREDOCK DataCheck] Hiding wallet history row with invalid round ID.',
        { roundId: row.round_id, txHash: row.tx_hash },
      );
      continue;
    }

    if (rounds.length > 0) {
      if (roundIdNum > maxLoadedRoundId) {
        logger(
          '[PREDOCK DataCheck] Hiding wallet history row from a round outside the current mainnet contract.',
          { roundId: roundIdNum, maxLoadedRoundId, txHash: row.tx_hash },
        );
        continue;
      }

      const matchedRound = roundById.get(roundIdNum);
      const pos = positions[String(roundIdNum)];

      if (matchedRound) {
        if (positionsReady && (!pos || pos.amount <= 0n)) {
          logger(
            '[PREDOCK DataCheck] Hiding wallet history row with no matching position on the current mainnet contract (likely pre-deploy round).',
            { roundId: roundIdNum, txHash: row.tx_hash },
          );
          continue;
        }

        const createdMs = Date.parse(row.created_at);
        if (
          !Number.isNaN(createdMs) &&
          matchedRound.lockTime > 0n &&
          Math.floor(createdMs / 1000) < Number(matchedRound.lockTime) - 86400
        ) {
          logger(
            '[PREDOCK DataCheck] Hiding wallet history row created before the current mainnet round deploy.',
            { roundId: roundIdNum, createdAt: row.created_at, txHash: row.tx_hash },
          );
          continue;
        }

        valid.push({
          row,
          round: matchedRound,
          position: pos,
          txUrl,
        });
        continue;
      }

      // Older than loaded 200-round window: reject if timestamp is after earliest loaded round
      if (earliestRound && earliestRound.lockTime > 0n) {
        const createdMs = Date.parse(row.created_at);
        if (
          !Number.isNaN(createdMs) &&
          Math.floor(createdMs / 1000) > Number(earliestRound.lockTime)
        ) {
          logger(
            '[PREDOCK DataCheck] Hiding wallet history row from a different contract deployment.',
            { roundId: roundIdNum, createdAt: row.created_at, txHash: row.tx_hash },
          );
          continue;
        }
      }

      valid.push({
        row,
        round: undefined,
        position: undefined,
        txUrl,
      });
    } else {
      valid.push({
        row,
        round: undefined,
        position: undefined,
        txUrl,
      });
    }
  }

  return valid;
}

export function computePositionPayoutUsdc(
  round: Pick<
    RoundData,
    'status' | 'outcome' | 'upPool' | 'downPool' | 'distributable' | 'feeBps'
  >,
  pos: Pick<PositionData, 'amount' | 'side'>,
): bigint | null {
  if (pos.amount <= 0n) return null;
  if (round.status !== RoundStatus.Settled) return null;
  if (round.outcome === RoundOutcome.Refund) return pos.amount;
  if (round.outcome !== pos.side) return 0n;

  const winningPool =
    round.outcome === RoundOutcome.Up ? round.upPool : round.downPool;
  const totalPool = round.upPool + round.downPool;
  const effectiveDistributable =
    round.distributable > 0n
      ? round.distributable
      : (totalPool * BigInt(Math.max(0, 10_000 - round.feeBps))) / 10_000n;

  return winningPool > 0n
    ? (pos.amount * effectiveDistributable) / winningPool
    : pos.amount;
}
