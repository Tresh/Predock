import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  History,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Wallet,
} from 'lucide-react';
import { formatEther } from 'viem';
import { findAssetById, type MarketAsset } from '../lib/assets';
import {
  BASESCAN_ADDRESS_BASE_URL,
  BASESCAN_TX_BASE_URL,
  IS_MARKET_CONFIGURED,
  PREDICTION_MARKET_ADDRESS,
  RoundStatus,
  Side,
  USDC_ADDRESS,
  type ActivityRow,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  describeOutcome,
  formatRelativeShortTime,
  formatRoundPriceCell,
  formatUsdc,
  getSettlementDetailNote,
  isPositionClaimable,
  sideLabel,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';

interface WalletPageProps {
  assets: ReadonlyArray<MarketAsset>;
  authenticated: boolean;
  address?: `0x${string}`;
  isWrongNetwork: boolean;
  isPrivyConfigured: boolean;
  privyError: string | null;
  usdcBalance: bigint;
  ethBalance: bigint;
  allowance: bigint;
  rounds: RoundData[];
  positions: Record<string, PositionData>;
  activityRows: ActivityRow[];
  claimableRounds: RoundData[];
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
  isWrongNetwork,
  isPrivyConfigured,
  privyError,
  usdcBalance,
  ethBalance,
  allowance,
  rounds,
  positions,
  activityRows,
  claimableRounds,
  onConnect,
  onDisconnect,
  onSwitchNetwork,
  onRefresh,
  onClaim,
}: WalletPageProps) {
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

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

  const walletActivity = address
    ? activityRows
        .filter((r) => r.wallet.toLowerCase() === address.toLowerCase())
        .slice()
        .reverse()
    : [];

  const walletRounds = rounds
    .map((round) => ({
      round,
      position: positions[round.id.toString()],
    }))
    .filter((entry) => entry.position && entry.position.amount > 0n);

  return (
    <main className="flex-1 min-h-0 h-full w-full overflow-y-auto overscroll-contain chat-scroll md:rounded-2xl md:border md:border-slate-200 dark:md:border-slate-800 bg-[#F4F6F8] dark:bg-[#0B1117] p-3.5 md:p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-black text-xl tracking-tight text-slate-900 dark:text-white">
            Wallet
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Base · Chain ID 8453
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          aria-label="Refresh wallet balances"
          className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-slate-50 dark:bg-[#111822] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {!authenticated || !address ? (
        <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Sign in to view wallet
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sign in with email via Privy to create or access your Base wallet and bet history.
              </p>
            </div>
          </div>

          {!isPrivyConfigured && (
            <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 rounded-xl p-2.5">
              {privyError
                ? privyError
                : 'Set VITE_PRIVY_APP_ID in your environment variables to enable Privy email login.'}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onConnect();
            }}
            className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.99] text-white dark:text-slate-950 font-display font-black text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-emerald-400 dark:text-slate-950" />
            <span>Connect wallet</span>
          </button>
        </div>
      ) : (
        <>
          {isWrongNetwork && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Switch your wallet to Base.</span>
              </div>
              <button
                type="button"
                onClick={() => void onSwitchNetwork()}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
              >
                Switch
              </button>
            </div>
          )}

          {/* Connected Wallet Address & Balances */}
          <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Connected address
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Base
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="font-mono text-xs text-slate-900 dark:text-white break-all">
                {address}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label="Copy wallet address"
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  USDC balance
                </div>
                <div className="font-display font-black text-lg text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatUsdc(usdcBalance)}{' '}
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    USDC
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gas balance
                </div>
                <div className="font-display font-black text-lg text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ethFormatted}{' '}
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    ETH
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                Ready-to-bet limit
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                {formatUsdc(allowance)} USDC
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={`${BASESCAN_ADDRESS_BASE_URL}${address}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <span>Basescan</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void onDisconnect()}
                className="min-h-[40px] rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </div>
          </div>

          {/* Claimable Payouts */}
          <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <span>Claimable Payouts</span>
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {claimableRounds.length}
              </span>
            </div>

            {claimableRounds.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No unclaimed payouts in the most recent 200 rounds.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {claimableRounds.map((r) => (
                  <div
                    key={r.id.toString()}
                    className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-between gap-2"
                  >
                    <div className="text-xs">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        Round #{r.id.toString()} · {r.duration}s
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        {describeOutcome(r.outcome)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onClaim(r.id)}
                      className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-xs cursor-pointer"
                    >
                      Claim
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Wallet History (Positions + Transactions) */}
          <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2.5 shadow-2xs">
            <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              <span>Wallet History</span>
            </h2>

            {walletActivity.length === 0 && walletRounds.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No wallet bets recorded yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {walletActivity.map((tx) => {
                  const isUp = tx.side === 'UP';
                  return (
                    <div
                      key={tx.id || tx.tx_hash}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-display font-bold text-[10px] shrink-0 ${
                            isUp
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                          }`}
                        >
                          {isUp ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3" />
                          )}
                          {tx.side}
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                            {tx.amount} USDC · Round #{tx.round_id}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {formatRelativeShortTime(tx.created_at) || 'Confirmed'}
                          </div>
                        </div>
                      </div>

                      {tx.tx_hash && (
                        <a
                          href={`${BASESCAN_TX_BASE_URL}${tx.tx_hash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white underline shrink-0"
                        >
                          <span>Tx</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}

                {walletActivity.length === 0 &&
                  walletRounds.map(({ round, position }) => {
                    if (!position) return null;
                    const claimable = isPositionClaimable(
                      round.status,
                      round.outcome,
                      position,
                    );
                    const isUp = position.side === Side.Up;
                    return (
                      <div
                        key={round.id.toString()}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-display font-bold text-[10px] text-slate-800 dark:text-slate-200">
                              {findAssetById(assets, round.assetId)?.ticker ?? `#${round.assetId}`}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              Round #{round.id.toString()}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-display font-bold text-[10px] ${
                                isUp
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                              }`}
                            >
                              {sideLabel(position.side)}
                            </span>
                            <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                              {formatUsdc(position.amount)} USDC
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {round.status === RoundStatus.Settled
                              ? round.openPrice > 0n || round.closePrice > 0n
                                ? `Start ${formatRoundPriceCell(round.openPrice, round)} → End ${formatRoundPriceCell(round.closePrice, round)} · ${describeOutcome(round.outcome)}`
                                : getSettlementDetailNote(round)
                              : 'Price pending until settlement'}
                          </div>
                        </div>

                        {claimable ? (
                          <button
                            type="button"
                            onClick={() => void onClaim(round.id)}
                            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-[11px] shrink-0 cursor-pointer"
                          >
                            Claim
                          </button>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            {position.claimed ? 'Claimed' : describeOutcome(round.outcome)}
                          </span>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Contracts Reference */}
      <div className="rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2 text-xs shadow-2xs">
        <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Base Mainnet Contracts
        </h2>
        <div>
          <div className="text-slate-500 dark:text-slate-400">PredictionMarket</div>
          <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
            {IS_MARKET_CONFIGURED
              ? PREDICTION_MARKET_ADDRESS
              : 'Set VITE_MARKET_ADDRESS in environment variables'}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">
            USDC (6 decimals)
          </div>
          <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
            {USDC_ADDRESS}
          </div>
        </div>
        {assets.map((asset) => (
          <div key={asset.id}>
            <div className="text-slate-500 dark:text-slate-400">
              Aerodrome {asset.ticker}/USDC Pool
            </div>
            <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
              {asset.pool}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
