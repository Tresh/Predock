import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { formatEther } from 'viem';
import { findAssetById, type MarketAsset } from '../lib/assets';
import {
  BASESCAN_ADDRESS_BASE_URL,
  IS_MARKET_CONFIGURED,
  PREDICTION_MARKET_ADDRESS,
  RoundOutcome,
  RoundStatus,
  Side,
  USDC_ADDRESS,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  formatDollarNumber,
  formatDollarUsdc,
  formatRoundPriceCell,
  getUserRoundResultLabel,
  isPositionClaimable,
  shortenAddress,
  sideLabel,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';
import {
  computePositionPayoutUsdc,
  validateWalletHistoryRows,
} from '../lib/walletHistory';

interface WalletPageProps {
  assets: ReadonlyArray<MarketAsset>;
  authenticated: boolean;
  address?: `0x${string}`;
  walletCreating?: boolean;
  isWrongNetwork: boolean;
  isPrivyConfigured: boolean;
  privyError: string | null;
  usdcBalance: bigint;
  ethBalance: bigint;
  allowance: bigint;
  rounds: RoundData[];
  positions: Record<string, PositionData>;
  positionsReady: boolean;
  activityRows: ActivityRow[];
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  claimableRounds: RoundData[];
  onLoadMoreHistory: () => Promise<void>;
  onConnect: () => void;
  onDisconnect: () => Promise<void>;
  onSwitchNetwork: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

export function WalletPage({
  assets,
  authenticated,
  address,
  walletCreating = false,
  isWrongNetwork,
  isPrivyConfigured,
  privyError,
  usdcBalance,
  ethBalance,
  rounds,
  positions,
  positionsReady,
  activityRows,
  hasMoreHistory,
  loadingMoreHistory,
  claimableRounds,
  onLoadMoreHistory,
  onConnect,
  onDisconnect,
  onSwitchNetwork,
  onRefresh,
  onClaim,
}: WalletPageProps) {
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [contractsOpen, setContractsOpen] = useState(false);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  useEffect(() => {
    if (!contractsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContractsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contractsOpen]);

  const handleCopy = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      playTapSound();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRefresh = async () => {
    playTapSound();
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const ethFormatted = Number(formatEther(ethBalance)).toFixed(4);

  const validatedHistory = useMemo(
    () =>
      validateWalletHistoryRows({
        activityRows: activityRows.slice().reverse(),
        walletAddress: address,
        configuredMarketAddress: PREDICTION_MARKET_ADDRESS,
        isMarketConfigured: IS_MARKET_CONFIGURED,
        rounds,
        positions,
        positionsReady,
      }),
    [activityRows, address, rounds, positions, positionsReady],
  );

  const visibleHistory = validatedHistory;

  return (
    <main className="flex-1 min-h-0 h-full w-full overflow-y-auto overflow-x-hidden overscroll-contain chat-scroll md:rounded-2xl bg-[#F4F6F8] dark:bg-[#08090A] px-3 sm:px-4 py-4 md:p-6 flex flex-col gap-5">
      <div className="w-full max-w-3xl mx-auto flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display font-bold text-xl tracking-tight text-slate-900 dark:text-white">
            Wallet
          </h1>
          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/[0.07] text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Base
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setContractsOpen(true);
            }}
            aria-label="Base mainnet contracts"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/75 dark:border-white/[0.06] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            aria-label="Refresh wallet balances"
            className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/75 dark:border-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {!authenticated || !address ? (
        <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-5 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {authenticated ? 'Setting up your Base wallet' : 'Sign in to view wallet'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {authenticated
                  ? walletCreating
                    ? 'Creating your embedded Base wallet...'
                    : 'Finish creating your embedded Base wallet to view balances.'
                  : 'Access your Base wallet balances and claimable payouts.'}
              </p>
            </div>
          </div>

          {!isPrivyConfigured && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#0D0E10] rounded-xl p-3">
              {privyError
                ? privyError
                : 'Set VITE_PRIVY_APP_ID in your environment variables to enable email and wallet login.'}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onConnect();
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            <span>{authenticated ? 'Finish wallet setup' : 'Connect wallet'}</span>
          </button>
        </div>
      ) : (
        <>
          {isWrongNetwork && (
            <div className="rounded-2xl bg-red-500/10 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-red-700 dark:text-red-300 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Switch your wallet to Base.</span>
              </div>
              <button
                type="button"
                onClick={() => void onSwitchNetwork()}
                className="min-h-[44px] px-4 rounded-xl bg-[#EF4444] hover:bg-red-400 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>
          )}

          {/* Address + Two Balances Only */}
          <section
            aria-label="Wallet balances"
            className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-4 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {shortenAddress(address)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  aria-label="Copy wallet address"
                  className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-[#22C55E]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <a
                href={`${BASESCAN_ADDRESS_BASE_URL}${address}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Basescan</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D0E10] p-3.5 flex flex-col justify-between">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  USDC balance
                </div>
                <div className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums text-right mt-1 whitespace-nowrap">
                  {formatDollarUsdc(usdcBalance)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-[#0D0E10] p-3.5 flex flex-col justify-between">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  ETH balance
                </div>
                <div className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums text-right mt-1 whitespace-nowrap">
                  {ethFormatted}{' '}
                  <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                    ETH
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  You need a little ETH to claim.
                </p>
              </div>
            </div>
          </section>

          {/* Claimable Payouts */}
          <section
            aria-label="Claimable payouts"
            className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Claimable payouts
              </h2>
              <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {claimableRounds.length}
              </span>
            </div>

            {claimableRounds.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nothing to claim.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {claimableRounds.map((r) => {
                  const pos = positions[r.id.toString()];
                  const ticker =
                    findAssetById(assets, r.assetId)?.ticker ?? `#${r.assetId}`;
                  const payout = pos ? computePositionPayoutUsdc(r, pos) : null;
                  const isRefund = r.outcome === RoundOutcome.Refund;

                  return (
                    <div
                      key={r.id.toString()}
                      className="rounded-xl bg-slate-50 dark:bg-[#0D0E10] px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex items-center gap-2 flex-wrap">
                        <span className="font-display font-bold text-xs text-slate-900 dark:text-white">
                          {ticker}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          #{r.id.toString()}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isRefund
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-green-600 dark:text-green-400'
                          }`}
                        >
                          {isRefund ? 'Refunded' : 'Won'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {payout !== null && (
                          <span className="font-mono font-bold text-xs text-green-600 dark:text-green-400 tabular-nums text-right whitespace-nowrap">
                            {formatDollarUsdc(payout)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void onClaim(r.id)}
                          className="min-h-[44px] px-4 rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-xs whitespace-nowrap cursor-pointer"
                        >
                          Claim
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Wallet History (Validated + Basescan tx links + 10 per page) */}
          <section
            aria-label="Wallet history"
            className="flex flex-col gap-2.5"
          >
            <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white px-0.5">
              Wallet history
            </h2>

            {validatedHistory.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No verified bets yet.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {visibleHistory.map(({ row, round, position, txUrl }) => {
                  const rowKey = row.id || row.tx_hash;
                  const isExpanded = expandedRowKey === rowKey;
                  const isUp = position
                    ? position.side === Side.Up
                    : row.side === 'UP';
                  const ticker =
                    findAssetById(assets, round?.assetId ?? row.asset_id)?.ticker ??
                    `#${row.asset_id}`;
                  const stakeText = position
                    ? formatDollarUsdc(position.amount)
                    : formatDollarNumber(Number(row.amount));
                  const resultLabel =
                    round && position
                      ? (getUserRoundResultLabel(round, position) ?? 'Open')
                      : 'Open';
                  const claimable = Boolean(
                    round &&
                      position &&
                      isPositionClaimable(round.status, round.outcome, position),
                  );
                  const payout =
                    round && position
                      ? computePositionPayoutUsdc(round, position)
                      : null;

                  return (
                    <div
                      key={rowKey}
                      data-testid="wallet-history-row"
                      className="rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-1 px-2.5 sm:px-3.5 py-2">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => {
                            playTapSound();
                            setExpandedRowKey((prev) =>
                              prev === rowKey ? null : rowKey,
                            );
                          }}
                          className="flex-1 min-w-0 min-h-[44px] flex items-center justify-between gap-1.5 sm:gap-2 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-0.5 rounded-md font-display font-bold text-[10px] sm:text-[11px] shrink-0 whitespace-nowrap ${
                                isUp
                                  ? 'bg-green-500/15 text-green-700 dark:text-green-400'
                                  : 'bg-red-500/15 text-red-700 dark:text-red-400'
                              }`}
                            >
                              {isUp ? (
                                <ArrowUp className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="w-3 h-3" aria-hidden="true" />
                              )}
                              {position ? sideLabel(position.side) : row.side}
                            </span>

                            <span className="font-display font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap truncate">
                              {ticker}
                            </span>

                            <span className="font-mono text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                              #{row.round_id}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                            <span className="font-mono font-semibold text-xs text-slate-900 dark:text-white tabular-nums text-right whitespace-nowrap">
                              {stakeText}
                            </span>

                            <span
                              className={`min-w-[38px] sm:min-w-[54px] text-right text-xs font-semibold whitespace-nowrap ${
                                resultLabel === 'Won'
                                  ? 'text-green-600 dark:text-green-400'
                                  : resultLabel === 'Lost'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {resultLabel}
                            </span>

                            <ChevronDown
                              aria-hidden="true"
                              className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </button>

                        <a
                          href={txUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View round #${row.round_id} transaction on Basescan`}
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      {isExpanded && (
                        <div className="px-3 sm:px-3.5 pb-3.5 pt-1 flex flex-col gap-2.5 bg-slate-50/70 dark:bg-white/[0.02]">
                          {round && (
                            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
                              <div className="rounded-xl bg-white dark:bg-[#0D0E10] px-2 sm:px-2.5 py-2 min-w-0">
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Entry
                                </div>
                                <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right mt-0.5 whitespace-nowrap">
                                  {formatRoundPriceCell(round.openPrice, round)}
                                </div>
                              </div>

                              <div className="rounded-xl bg-white dark:bg-[#0D0E10] px-2.5 py-2">
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Settled
                                </div>
                                <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right mt-0.5 whitespace-nowrap">
                                  {formatRoundPriceCell(round.closePrice, round)}
                                </div>
                              </div>

                              <div className="rounded-xl bg-white dark:bg-[#0D0E10] px-2.5 py-2">
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Payout
                                </div>
                                <div
                                  className={`font-mono font-semibold tabular-nums text-right mt-0.5 whitespace-nowrap ${
                                    round.status === RoundStatus.Settled &&
                                    position &&
                                    round.outcome === position.side
                                      ? 'text-green-600 dark:text-green-400'
                                      : round.status === RoundStatus.Settled &&
                                          round.outcome !== RoundOutcome.Refund
                                        ? 'text-red-600 dark:text-red-400'
                                        : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {payout !== null ? formatDollarUsdc(payout) : 'Pending'}
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 text-xs">
                            <a
                              href={txUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white underline whitespace-nowrap"
                            >
                              <span>View on Basescan</span>
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>

                            {claimable && round ? (
                              <button
                                type="button"
                                onClick={() => void onClaim(round.id)}
                                className="min-h-[44px] px-4 rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-bold text-xs whitespace-nowrap cursor-pointer shrink-0"
                              >
                                Claim
                              </button>
                            ) : position?.claimed ? (
                              <span className="text-xs font-semibold text-green-600 dark:text-green-400 whitespace-nowrap">
                                Claimed
                              </span>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="pt-2 flex justify-center">
                  {hasMoreHistory ? (
                    <button
                      type="button"
                      disabled={loadingMoreHistory}
                      onClick={() => {
                        playTapSound();
                        void onLoadMoreHistory();
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-100 dark:bg-[#141517] dark:hover:bg-[#1B1D20] border border-slate-200/75 dark:border-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {loadingMoreHistory ? 'Loading...' : 'See more'}
                    </button>
                  ) : (
                    <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                      No more bets
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Disconnect as secondary text button at bottom */}
          <div className="pt-2 pb-4 flex justify-center">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                void onDisconnect();
              }}
              className="min-h-[44px] px-4 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              Disconnect
            </button>
          </div>
        </>
      )}

      {/* Base Mainnet Contracts Info Sheet */}
      {contractsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Base Mainnet Contracts"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close contracts sheet"
            onClick={() => setContractsOpen(false)}
            className="fixed inset-0 bg-black/65 cursor-default"
          />

          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Base Mainnet Contracts
              </h2>
              <button
                type="button"
                aria-label="Close contracts modal"
                onClick={() => setContractsOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  PredictionMarket
                </div>
                <div className="font-mono text-[11px] text-slate-900 dark:text-slate-200 break-all mt-0.5">
                  {IS_MARKET_CONFIGURED
                    ? PREDICTION_MARKET_ADDRESS
                    : 'Set VITE_MARKET_ADDRESS in environment variables'}
                </div>
              </div>

              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  USDC (6 decimals)
                </div>
                <div className="font-mono text-[11px] text-slate-900 dark:text-slate-200 break-all mt-0.5">
                  {USDC_ADDRESS}
                </div>
              </div>

              {assets.map((asset) => (
                <div key={asset.id}>
                  <div className="text-slate-500 dark:text-slate-400">
                    Aerodrome {asset.ticker}/USDC Pool
                  </div>
                  <div className="font-mono text-[11px] text-slate-900 dark:text-slate-200 break-all mt-0.5">
                    {asset.pool}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      </div>
    </main>
  );
}
