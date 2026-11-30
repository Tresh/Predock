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
    { id: 'profile', label: 'Profile', icon: User, requiresAuth: true },
  ];

  return (
    <nav
      aria-label="Main navigation"
      data-tour="nav"
      className="lg:hidden shrink-0 w-full bg-white dark:bg-[#111822] border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4 h-[56px]">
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
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-slate-950 dark:text-white'
                  : locked
                    ? 'text-slate-400/80 hover:text-slate-600 dark:text-slate-500/80 dark:hover:text-slate-300'
                    : 'text-slate-400 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <div
                className={`relative px-3 py-1 rounded-full transition-colors ${
                  active ? 'bg-slate-900/8 dark:bg-white/12' : ''
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] ${
                    active ? 'stroke-[2.5]' : 'stroke-[2]'
                  }`}
                />
                {locked ? (
                  <Lock
                    aria-hidden="true"
                    className="w-2.5 h-2.5 text-slate-400 dark:text-slate-500 absolute -top-0.5 right-1"
                  />
                ) : tab.badge && tab.badge > 0 ? (
                  <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold flex items-center justify-center">
                    {tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={`text-[11px] leading-none tracking-tight ${
                  active ? 'font-bold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
