import { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  Plus,
  Timer,
  User,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ActiveTimerState, NavTab } from '@/types/domain';
import { cn, formatTimerClock } from '@/lib/utils';
import { getRemainingBreakSeconds, getRemainingFocusSeconds } from '@/lib/timer';
import { useIosKeyboardOpen } from '@/hooks/useIosKeyboardOpen';

interface FloatingNavigationProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenAddSheet: () => void;
  activeTimer: ActiveTimerState;
  children: React.ReactNode;
}

export function FloatingNavigation({
  activeTab,
  onSelectTab,
  onOpenAddSheet,
  activeTimer,
  children,
}: FloatingNavigationProps) {
  const [railExpanded, setRailExpanded] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const keyboardOpen = useIosKeyboardOpen();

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

  const railItems: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'today', label: 'Home', icon: Home },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'focus', label: 'Focus', icon: Timer },
    { id: 'insights', label: 'Insights', icon: BarChart3 },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const isHomeActive = activeTab === 'today' || activeTab === 'activity';

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Solid opaque top safe-area shield so content never overlaps or blurs behind iOS Dynamic Island / status bar */}
      <div
        aria-hidden="true"
        className="lg:hidden fixed top-0 inset-x-0 z-40 ios-status-shield bg-[var(--bg-canvas)] pointer-events-none"
      />

      {/* Desktop Compact Premium Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-dvh shrink-0 py-5 pl-5 pr-2 transition-[width] duration-200',
          railExpanded ? 'w-[228px]' : 'w-[96px]'
        )}
      >
        <div className="flex-1 flex flex-col justify-between rounded-[32px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 [box-shadow:var(--shadow-card)]">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 px-1 pt-1">
              <button
                type="button"
                onClick={() => onSelectTab('today')}
                className="flex items-center gap-2.5 min-w-0"
                aria-label="Discipline OS Home"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]">
                  <Compass className="h-5 w-5" strokeWidth={2.4} />
                </div>
                {railExpanded && (
                  <span className="font-display text-base font-extrabold tracking-[-0.025em] truncate">
                    Discipline OS
                  </span>
                )}
              </button>
              {railExpanded && (
                <button
                  type="button"
                  onClick={() => setRailExpanded(false)}
                  aria-label="Collapse navigation rail"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
            </div>

            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={onOpenAddSheet}
              aria-label="Add Habit"
              className={cn(
                'w-full flex items-center justify-center gap-2 h-12 rounded-full bg-[#C6FF63] text-[#101010] hover:bg-[#d5ff8a] font-bold text-sm transition-colors',
                railExpanded ? 'px-4' : 'px-0'
              )}
            >
              <Plus className="h-5 w-5" strokeWidth={2.6} />
              {railExpanded && <span>Quick Log</span>}
            </motion.button>

            <nav className="space-y-1.5 pt-1">
              {railItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.id === 'today' ? isHomeActive : activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={!railExpanded ? item.label : undefined}
                    className={cn(
                      'w-full flex items-center gap-3 h-12 rounded-2xl text-sm font-semibold transition-colors',
                      railExpanded ? 'px-3.5' : 'justify-center px-0',
                      active
                        ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2.4 : 1.9} />
                    {railExpanded && <span className="truncate">{item.label}</span>}
                    {railExpanded && item.id === 'focus' && remainingText && (
                      <span className="ml-auto tabular-nums text-xs font-bold text-[var(--accent-primary)]">
                        {remainingText}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-2 pt-3 border-t border-[var(--border-hairline)]">
            {!railExpanded && (
              <button
                type="button"
                onClick={() => setRailExpanded(true)}
                aria-label="Expand navigation rail"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            {railExpanded && (
              <p className="text-[11px] text-[var(--text-tertiary)] px-2 text-center">
                Offline-ready · Local IndexedDB
              </p>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area — single clean safe-top offset, generous bottom clearance above floating dock */}
      <div className="flex-1 min-w-0 flex flex-col">
        {isOffline && (
          <div
            role="status"
            className="safe-top-page lg:pt-2 bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 pb-2 text-xs text-[var(--text-secondary)] flex items-center justify-center gap-2"
          >
            <WifiOff className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
            <span>Offline mode — everything saves locally on your device.</span>
          </div>
        )}

        {/* Active Focus Banner positioned cleanly below the status-bar shield */}
        {timerRunning && activeTab !== 'focus' && remainingText && (
          <div
            className={cn(
              'sticky z-30 px-4 pt-2 lg:px-8',
              isOffline ? 'top-0' : 'top-[env(safe-area-inset-top,0px)]'
            )}
          >
            <button
              type="button"
              onClick={() => onSelectTab('focus')}
              className="mx-auto max-w-6xl w-full flex items-center justify-between rounded-full bg-[var(--bg-surface)] border border-[var(--accent-primary)]/40 px-4 py-2.5 text-xs font-semibold [box-shadow:var(--shadow-card)]"
            >
              <span className="flex items-center gap-2 text-[var(--accent-primary)]">
                <Timer className="h-4 w-4" />
                {activeTimer.status === 'break_running'
                  ? 'Break in progress'
                  : 'Focus session active — tap to return'}
              </span>
              <span className="tabular-nums font-display text-sm font-extrabold text-[var(--text-primary)]">
                {remainingText}
              </span>
            </button>
          </div>
        )}

        <main
          className={cn(
            'flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pb-dock-safe lg:pb-10',
            isOffline ? 'pt-3 lg:pt-6' : 'safe-top-page lg:pt-6'
          )}
        >
          {children}
        </main>
      </div>

      {/* Bottom fade & home-indicator backing on mobile so scrolled cards never visually collide with the dock */}
      <div
        aria-hidden="true"
        className={cn(
          'lg:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none h-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/85 to-transparent transition-opacity duration-150',
          keyboardOpen && 'opacity-0'
        )}
      />

      {/* Mobile Fixed Floating Pill Navigation — GPU-composited to prevent iOS scroll jitter, auto-hides for keyboard */}
      <div
        className={cn(
          'lg:hidden fixed inset-x-0 dock-bottom-anchor z-40 px-3.5 sm:px-4 pointer-events-none transition-[transform,opacity] duration-150 [transform:translate3d(0,0,0)]',
          keyboardOpen && 'opacity-0 translate-y-24'
        )}
      >
        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto mx-auto max-w-[420px] rounded-[28px] bg-[var(--dock-bg)] backdrop-blur-xl border border-[var(--dock-border)] px-1.5 py-1.5 [box-shadow:var(--shadow-dock)] grid grid-cols-5 items-center"
        >
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            aria-current={isHomeActive ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-2xl transition-colors',
              isHomeActive
                ? 'text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)]'
            )}
          >
            <Home className="h-5 w-5" strokeWidth={isHomeActive ? 2.4 : 1.9} />
            <span className="text-[11px] font-semibold leading-none">Home</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('calendar')}
            aria-current={activeTab === 'calendar' ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-2xl transition-colors',
              activeTab === 'calendar'
                ? 'text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)]'
            )}
          >
            <CalendarDays
              className="h-5 w-5"
              strokeWidth={activeTab === 'calendar' ? 2.4 : 1.9}
            />
            <span className="text-[11px] font-semibold leading-none">Calendar</span>
          </button>

          {/* Prominent Circular Neon-Lime Add Habit Button */}
          <div className="flex items-center justify-center">
            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={onOpenAddSheet}
              aria-label="Add Habit"
              className="flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#C6FF63] text-[#101010] shadow-md transition-colors hover:bg-[#d5ff8a]"
            >
              <Plus className="h-6 w-6" strokeWidth={2.75} />
            </motion.button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('insights')}
            aria-current={activeTab === 'insights' ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-2xl transition-colors',
              activeTab === 'insights'
                ? 'text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)]'
            )}
          >
            <BarChart3
              className="h-5 w-5"
              strokeWidth={activeTab === 'insights' ? 2.4 : 1.9}
            />
            <span className="text-[11px] font-semibold leading-none">Insights</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-2xl transition-colors',
              activeTab === 'profile'
                ? 'text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)]'
            )}
          >
            <User className="h-5 w-5" strokeWidth={activeTab === 'profile' ? 2.4 : 1.9} />
            <span className="text-[11px] font-semibold leading-none">Profile</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
