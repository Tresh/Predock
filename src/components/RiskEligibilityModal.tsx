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
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-300" />
            </div>
            <div>
              <h2 className="font-display font-black text-lg text-slate-900 dark:text-white tracking-tight leading-tight">
                Before your first bet
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Confirm both items to continue in this session.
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
            className="min-h-[34px] min-w-[34px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <label
            htmlFor="confirm-age-checkbox"
            className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex items-start gap-2.5 cursor-pointer select-none"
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
              className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
              I am 18 or older.
            </span>
          </label>

          <label
            htmlFor="confirm-risk-checkbox"
            className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex items-start gap-2.5 cursor-pointer select-none"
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
              className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
              I understand this is a beta, I can lose my USDC, and I accept the terms.
            </span>
          </label>
        </div>

        <div className="flex items-center justify-center gap-4 text-xs">
          <button
            type="button"
            data-testid="open-terms-link"
            onClick={() => {
              playTapSound();
              onOpenLegal('terms');
            }}
            className="font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline cursor-pointer"
          >
            Terms
          </button>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <button
            type="button"
            data-testid="open-risk-link"
            onClick={() => {
              playTapSound();
              onOpenLegal('risk');
            }}
            className="font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline cursor-pointer"
          >
            Risk
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              onCancel();
            }}
            className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-display font-bold text-sm cursor-pointer"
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
            className={`flex-1 min-h-[44px] rounded-xl font-display font-black text-sm transition-all ${
              canContinue
                ? 'bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 cursor-pointer'
                : 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
            }`}
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
