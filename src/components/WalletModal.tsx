import { useState } from 'react';
import { Check, Copy, LogOut, X } from 'lucide-react';
import { formatUsdc } from '../lib/predictionMath';

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
  address?: `0x${string}`;
  usdcBalance: bigint;
  isPrivyConfigured: boolean;
  onDisconnect: () => Promise<void>;
}

export function WalletModal({
  open,
  onClose,
  address,
  usdcBalance,
  isPrivyConfigured,
  onDisconnect,
}: WalletModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Wallet details"
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col gap-3 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            {isPrivyConfigured ? 'Wallet' : 'Wallet Login Setup'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet dialog"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isPrivyConfigured ? (
          <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-2">
            <p>
              Privy login is waiting for your App ID. Set{' '}
              <code className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                VITE_PRIVY_APP_ID
              </code>{' '}
              in your environment variables to enable email login and embedded wallets on Base Sepolia.
            </p>
          </div>
        ) : (
          <>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Connected address
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-900 dark:text-white break-all">
                  {address}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  aria-label="Copy wallet address"
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="pt-1 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Test USDC balance
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatUsdc(usdcBalance)} USDC
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await onDisconnect();
                onClose();
              }}
              className="w-full min-h-[42px] rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
