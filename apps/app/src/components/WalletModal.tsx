import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { formatDollarUsdc, shortenAddress } from '../lib/predictionMath';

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
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
              {isPrivyConfigured ? 'Wallet' : 'Wallet Setup'}
            </h2>
            {isPrivyConfigured && (
              <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/[0.07] text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Base
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isPrivyConfigured ? (
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Set <code className="font-mono font-semibold">VITE_PRIVY_APP_ID</code> in your environment variables to enable email login and Base wallets.
          </p>
        ) : (
          <>
            <div className="rounded-xl bg-[#F4F6F8] dark:bg-[#0D0E10] p-3.5 flex flex-col gap-3">
              {address && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {shortenAddress(address)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    aria-label="Copy wallet address"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-[#22C55E]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  USDC balance
                </span>
                <span className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums text-right">
                  {formatDollarUsdc(usdcBalance)}
                </span>
              </div>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={async () => {
                  await onDisconnect();
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
