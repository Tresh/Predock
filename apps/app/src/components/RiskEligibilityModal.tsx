import { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { playTapSound } from '../lib/soundEffects';
import type { LegalPageType } from './LegalPage';

interface RiskEligibilityModalProps {
  open: boolean;
  hidden?: boolean;
  onContinue: () => void;
  onCancel: () => void;
  onOpenLegal: (page: LegalPageType) => void;
}

export function RiskEligibilityModal({
  open,
  hidden = false,
  onContinue,
  onCancel,
  onOpenLegal,
}: RiskEligibilityModalProps) {
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [riskConfirmed, setRiskConfirmed] = useState(false);

  if (!open || hidden) return null;

  const canContinue = ageConfirmed && riskConfirmed;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Risk and eligibility confirmation"
      data-testid="risk-eligibility-modal"
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] rounded-t-3xl sm:rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-slate-700 dark:text-slate-200" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white tracking-tight leading-tight">
                Before your first bet
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Confirm both to continue.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Cancel risk confirmation"
            onClick={() => {
              playTapSound();
              onCancel();
            }}
            className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <label
            htmlFor="confirm-age-checkbox"
            className="min-h-[48px] rounded-xl bg-[#F4F6F8] dark:bg-[#0D0E10] px-3.5 py-3 flex items-center gap-3 cursor-pointer select-none"
          >
            <input
              id="confirm-age-checkbox"
              data-testid="confirm-age-checkbox"
              type="checkbox"
              checked={ageConfirmed}
              onChange={(e) => {
                playTapSound();
                setAgeConfirmed(e.target.checked);
              }}
              className="w-4 h-4 rounded accent-green-500 cursor-pointer shrink-0"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
              I am 18 or older.
            </span>
          </label>

          <label
            htmlFor="confirm-risk-checkbox"
            className="min-h-[48px] rounded-xl bg-[#F4F6F8] dark:bg-[#0D0E10] px-3.5 py-3 flex items-start gap-3 cursor-pointer select-none"
          >
            <input
              id="confirm-risk-checkbox"
              data-testid="confirm-risk-checkbox"
              type="checkbox"
              checked={riskConfirmed}
              onChange={(e) => {
                playTapSound();
                setRiskConfirmed(e.target.checked);
              }}
              className="mt-0.5 w-4 h-4 rounded accent-green-500 cursor-pointer shrink-0"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
              I understand this is a beta, I can lose my USDC, and I accept the terms.
            </span>
          </label>
        </div>

        <div className="flex items-center justify-center gap-5 text-xs">
          <button
            type="button"
            data-testid="open-terms-link"
            onClick={() => {
              playTapSound();
              onOpenLegal('terms');
            }}
            className="min-h-[44px] px-2 font-semibold text-green-700 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 underline cursor-pointer"
          >
            Terms
          </button>
          <button
            type="button"
            data-testid="open-risk-link"
            onClick={() => {
              playTapSound();
              onOpenLegal('risk');
            }}
            className="min-h-[44px] px-2 font-semibold text-green-700 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 underline cursor-pointer"
          >
            Risk
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onCancel();
            }}
            className="min-h-[48px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 font-display font-bold text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="risk-continue-button"
            disabled={!canContinue}
            onClick={() => {
              playTapSound();
              onContinue();
            }}
            className={`flex-1 min-h-[48px] rounded-xl font-display font-bold text-sm transition-colors ${
              canContinue
                ? 'bg-green-600 hover:bg-green-500 dark:bg-[#22C55E] dark:hover:bg-[#36D36F] text-white dark:text-[#04150B] cursor-pointer'
                : 'bg-slate-200 text-slate-400 dark:bg-white/[0.05] dark:text-slate-500 cursor-not-allowed'
            }`}
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
