import { History, Lock, User, Wallet, Zap } from 'lucide-react';
import { playTapSound } from '../lib/soundEffects';

export type AppTab = 'play' | 'history' | 'wallet' | 'profile';

interface BottomNavProps {
  activeTab: AppTab;
  authenticated: boolean;
  onTabChange: (tab: AppTab) => void;
  claimableCount: number;
}

export function BottomNav({
  activeTab,
  authenticated,
  onTabChange,
  claimableCount,
}: BottomNavProps) {
  const tabs: Array<{
    id: AppTab;
    label: string;
    icon: typeof Zap;
    badge?: number;
    requiresAuth?: boolean;
  }> = [
    { id: 'play', label: 'Play', icon: Zap },
    { id: 'history', label: 'History', icon: History, requiresAuth: true },
    { id: 'wallet', label: 'Wallet', icon: Wallet, badge: claimableCount, requiresAuth: true },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <nav
      aria-label="Main navigation"
      data-tour="nav"
      className="md:hidden shrink-0 w-full bg-white dark:bg-[#141517] border-t border-slate-200/75 dark:border-white/[0.06] pb-[min(env(safe-area-inset-bottom,0px),24px)]"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4 h-[58px] px-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const locked = Boolean(tab.requiresAuth && !authenticated);
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                if (activeTab !== tab.id) {
                  playTapSound();
                }
                onTabChange(tab.id);
              }}
              className="min-h-[44px] flex items-center justify-center cursor-pointer"
            >
              <span
                className={`relative inline-flex flex-col items-center justify-center gap-0.5 min-w-[68px] min-h-[44px] px-3 py-1 rounded-xl transition-colors ${
                  active
                    ? 'bg-slate-900/8 dark:bg-white/10 text-slate-950 dark:text-white'
                    : locked
                      ? 'text-slate-400/80 hover:text-slate-600 dark:text-slate-500/80 dark:hover:text-slate-300'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] ${
                    active ? 'stroke-[2.4]' : 'stroke-[1.9]'
                  }`}
                />
                <span
                  className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {tab.label}
                </span>

                {locked ? (
                  <Lock
                    aria-hidden="true"
                    className="w-2.5 h-2.5 text-slate-400 dark:text-slate-500 absolute top-1 right-2"
                  />
                ) : tab.badge && tab.badge > 0 ? (
                  <span className="absolute top-0.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#22C55E] text-[#04150B] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {tab.badge}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
