import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, X } from 'lucide-react';
import type { TxFeedback } from '../hooks/usePredictionMarket';
import { BASESCAN_TX_BASE_URL } from '../lib/constants';

interface ToastBannerProps {
  txFeedback: TxFeedback;
  isWrongNetwork: boolean;
  loadError: string | null;
  onDismiss: () => void;
  onSwitchNetwork: () => Promise<void>;
}

export function ToastBanner({
  txFeedback,
  isWrongNetwork,
  loadError,
  onDismiss,
  onSwitchNetwork,
}: ToastBannerProps) {
  const showTx = txFeedback.stage !== 'idle';
  const showNetwork = isWrongNetwork;
  const showLoadError = !showTx && !showNetwork && Boolean(loadError);

  if (!showTx && !showNetwork && !showLoadError) {
    return null;
  }

  const tone =
    showNetwork || txFeedback.stage === 'failed' || showLoadError
      ? 'bg-rose-950/95 text-rose-50 border-rose-500/50 dark:bg-rose-950 dark:border-rose-500/60'
      : txFeedback.stage === 'confirmed'
        ? 'bg-emerald-950/95 text-emerald-50 border-emerald-500/50 dark:bg-emerald-950 dark:border-emerald-500/60'
        : 'bg-slate-900/95 text-white border-slate-700 dark:bg-slate-900 dark:border-slate-700';

  const message = showNetwork
    ? 'Wrong network — switch to Base Sepolia'
    : showTx
      ? txFeedback.message
      : loadError;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="floating-toast"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-50 w-max max-w-[calc(100vw-24px)] sm:max-w-md pointer-events-auto animate-chat-in"
    >
      <div
        className={`px-3 py-2 rounded-full border shadow-xl backdrop-blur-md flex items-center gap-2 text-xs font-semibold ${tone}`}
      >
        {showNetwork || txFeedback.stage === 'failed' || showLoadError ? (
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
        ) : txFeedback.stage === 'confirmed' ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        ) : (
          <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
        )}

        <span className="truncate max-w-[220px] sm:max-w-[280px]">{message}</span>

        {showNetwork && (
          <button
            type="button"
            onClick={() => void onSwitchNetwork()}
            className="px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer"
          >
            Switch
          </button>
        )}

        {showTx && txFeedback.txHash && (
          <a
            href={`${BASESCAN_TX_BASE_URL}${txFeedback.txHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300 hover:text-emerald-200 underline shrink-0"
          >
            <span>Receipt</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}

        {showTx && txFeedback.stage !== 'confirm_wallet' && txFeedback.stage !== 'pending' && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-0.5 rounded-full text-white/70 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
