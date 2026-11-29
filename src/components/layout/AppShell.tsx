import { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  Timer,
  User,
  WifiOff,
} from 'lucide-react';
import type { ActiveTimerState, NavTab } from '@/types/domain';
import { cn, formatTimerClock } from '@/lib/utils';
import { getRemainingBreakSeconds, getRemainingFocusSeconds } from '@/lib/timer';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeTimer: ActiveTimerState;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof CalendarCheck2 }[] = [
  { id: 'today', label: 'Today', icon: CalendarCheck2 },
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'activity', label: 'Activity', icon: Layers },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
];

export function AppShell({
  activeTab,
  onSelectTab,
  activeTimer,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const timerRunning =
    activeTimer.status === 'running' || activeTimer.status === 'break_running';

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const remainingText =
    activeTimer.status === 'running'
      ? formatTimerClock(getRemainingFocusSeconds(activeTimer, nowMs))
      : activeTimer.status === 'break_running'
        ? formatTimerClock(getRemainingBreakSeconds(activeTimer, nowMs))
        : null;

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-dvh shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-[width] duration-200',
          sidebarCollapsed ? 'w-[76px]' : 'w-[244px]'
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]">
              <Compass className="h-5 w-5" strokeWidth={2.2} />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-semibold tracking-[-0.02em] truncate">
                  Discipline OS
                </p>
                <p className="text-[11px] text-[var(--text-tertiary)] truncate">
                  Personal System
                </p>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                title={sidebarCollapsed ? item.label : undefined}
                className={cn(
                  'w-full flex items-center gap-3 rounded-xl px-3 h-11 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]',
                  sidebarCollapsed && 'justify-center px-0'
                )}
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                {!sidebarCollapsed && item.id === 'focus' && remainingText && (
                  <span className="ml-auto tabular-nums text-xs font-semibold text-[var(--accent-primary)]">
                    {remainingText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-4 border-t border-[var(--border-hairline)]">
            <div className="rounded-xl bg-[var(--bg-surface-elevated)] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
              <p className="font-medium text-[var(--text-primary)]">Local-first storage</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-tertiary)]">
                Saved privately on this device. Works offline.
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {isOffline && (
          <div
            role="status"
            className="safe-top bg-[var(--bg-surface-elevated)] border-b border-[var(--border-hairline)] px-4 py-2 text-xs text-[var(--text-secondary)] flex items-center justify-center gap-2"
          >
            <WifiOff className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Offline mode active — all changes save locally on this device.</span>
          </div>
        )}

        {/* Active focus pill on mobile when away from Focus tab */}
        {timerRunning && activeTab !== 'focus' && remainingText && (
          <div className="lg:hidden sticky top-0 z-30 safe-top bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-hairline)] px-4 py-2">
            <button
              type="button"
              onClick={() => onSelectTab('focus')}
              className="w-full flex items-center justify-between rounded-xl bg-[var(--accent-primary-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary)]"
            >
              <span className="flex items-center gap-2">
                <Timer className="h-4 w-4" />
                {activeTimer.status === 'break_running'
                  ? 'Break timer running'
                  : 'Focus session active'}
              </span>
              <span className="tabular-nums font-semibold">{remainingText}</span>
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-nav-safe lg:pb-10 safe-top">
          {children}
        </main>
      </div>

      {/* Mobile iOS-style bottom tab navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md safe-bottom"
      >
        <div className="mx-auto max-w-lg grid grid-cols-5 px-1.5 pt-1.5 pb-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-xl transition-colors',
                  active
                    ? 'text-[var(--accent-primary)]'
                    : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.8} />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
                {item.id === 'focus' && timerRunning && (
                  <span className="sr-only">Active timer</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
