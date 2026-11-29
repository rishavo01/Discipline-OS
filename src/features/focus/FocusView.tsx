import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Timer,
} from 'lucide-react';
import type {
  ActiveTimerState,
  FocusPresetMode,
  FocusSession,
  GrowthCategory,
} from '@/types/domain';
import { createDefaultTimerState, db } from '@/db/database';
import {
  getElapsedBreakSeconds,
  getElapsedFocusSeconds,
  getRemainingBreakSeconds,
  getRemainingFocusSeconds,
  isBreakFinished,
  isFocusFinished,
} from '@/lib/timer';
import {
  ALL_CATEGORIES,
  CATEGORY_META,
  cn,
  createId,
  formatMinutes,
  formatTimerClock,
} from '@/lib/utils';
import { formatShortDate } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Badge, EmptyState, Switch } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/visuals/ProgressRing';
import { CategoryIcon } from '@/components/visuals/CategoryIcon';

interface FocusViewProps {
  today: string;
  activeTimer: ActiveTimerState;
  focusSessions: FocusSession[];
  initialCategory?: GrowthCategory;
}

const PRESETS: { mode: FocusPresetMode; label: string; minutes: number; breakMin: number }[] = [
  { mode: 'pomodoro_25', label: '25m Pomodoro', minutes: 25, breakMin: 5 },
  { mode: 'deep_50', label: '50m Deep Work', minutes: 50, breakMin: 10 },
  { mode: 'ultra_90', label: '90m Focus', minutes: 90, breakMin: 15 },
];

export function FocusView({
  today,
  activeTimer,
  focusSessions,
  initialCategory,
}: FocusViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState('40');
  const [sessionNotes, setSessionNotes] = useState('');
  const [zenMode, setZenMode] = useState(false);
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);
  const finalizingRef = useRef(false);

  // If user clicked quick-start from another tab with a preferred category while idle
  useEffect(() => {
    if (initialCategory && activeTimer.status === 'idle' && activeTimer.category !== initialCategory) {
      void db.activeTimer.update('current-timer', { category: initialCategory });
    }
  }, [initialCategory, activeTimer.status, activeTimer.category]);

  const completeFocusSession = useCallback(
    async (timerState: ActiveTimerState, completedFully: boolean) => {
      if (finalizingRef.current) return;
      finalizingRef.current = true;
      try {
        const elapsedSec = getElapsedFocusSeconds(timerState, Date.now());
        const actualMinutes = completedFully
          ? Math.round(timerState.plannedSeconds / 60)
          : Math.max(1, Math.round(elapsedSec / 60));

        const nowIso = new Date().toISOString();
        const session: FocusSession = {
          id: createId('focus'),
          date: today,
          category: timerState.category,
          mode: timerState.mode,
          plannedMinutes: Math.round(timerState.plannedSeconds / 60),
          actualMinutes,
          startedAt: timerState.sessionStartedIso ?? nowIso,
          endedAt: nowIso,
          completed: completedFully,
          distractionFree: timerState.distractionFree,
          notes: sessionNotes.trim(),
        };

        await db.focusSessions.put(session);
        await db.activeTimer.put({
          ...createDefaultTimerState(),
          category: timerState.category,
          mode: timerState.mode,
          plannedSeconds: timerState.plannedSeconds,
          breakPlannedSeconds: timerState.breakPlannedSeconds,
          distractionFree: timerState.distractionFree,
        });

        setSessionNotes('');
        setCompletionNotice(
          `Logged ${actualMinutes}m of ${CATEGORY_META[timerState.category].shortLabel} focus.`
        );
      } finally {
        finalizingRef.current = false;
      }
    },
    [today, sessionNotes]
  );

  // Recalculate timer clock on mount, visibility change, and 1s interval
  useEffect(() => {
    const sync = () => {
      const current = Date.now();
      setNowMs(current);
      if (isFocusFinished(activeTimer, current)) {
        void completeFocusSession(activeTimer, true);
      } else if (isBreakFinished(activeTimer, current)) {
        void db.activeTimer.put({
          ...createDefaultTimerState(),
          category: activeTimer.category,
          mode: activeTimer.mode,
          plannedSeconds: activeTimer.plannedSeconds,
          breakPlannedSeconds: activeTimer.breakPlannedSeconds,
          distractionFree: activeTimer.distractionFree,
        });
        setCompletionNotice('Break complete. Ready for your next focus block.');
      }
    };

    sync();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (activeTimer.status === 'running' || activeTimer.status === 'break_running') {
      const id = window.setInterval(sync, 500);
      return () => {
        window.clearInterval(id);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeTimer, completeFocusSession]);

  const isBreakMode =
    activeTimer.status === 'break_running' || activeTimer.status === 'break_paused';
  const isRunning =
    activeTimer.status === 'running' || activeTimer.status === 'break_running';
  const isIdle = activeTimer.status === 'idle';

  const remainingSeconds = isBreakMode
    ? getRemainingBreakSeconds(activeTimer, nowMs)
    : getRemainingFocusSeconds(activeTimer, nowMs);

  const totalSeconds = isBreakMode
    ? activeTimer.breakPlannedSeconds
    : activeTimer.plannedSeconds;

  const progressPct =
    totalSeconds > 0
      ? Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100))
      : 0;

  const selectPreset = async (mode: FocusPresetMode, minutes: number, breakMin: number) => {
    if (!isIdle) return;
    await db.activeTimer.update('current-timer', {
      mode,
      plannedSeconds: minutes * 60,
      breakPlannedSeconds: breakMin * 60,
      accumulatedSeconds: 0,
      startedAtMs: null,
    });
  };

  const applyCustomMinutes = async () => {
    if (!isIdle) return;
    const parsed = Math.max(1, Math.min(180, Number(customMinutes) || 25));
    setCustomMinutes(String(parsed));
    await db.activeTimer.update('current-timer', {
      mode: 'custom',
      plannedSeconds: parsed * 60,
      breakPlannedSeconds: parsed >= 50 ? 10 * 60 : 5 * 60,
      accumulatedSeconds: 0,
      startedAtMs: null,
    });
  };

  const handleStartOrResume = async () => {
    setCompletionNotice(null);
    const now = Date.now();
    if (activeTimer.status === 'idle') {
      await db.activeTimer.update('current-timer', {
        status: 'running',
        startedAtMs: now,
        accumulatedSeconds: 0,
        sessionStartedIso: new Date(now).toISOString(),
      });
    } else if (activeTimer.status === 'paused') {
      await db.activeTimer.update('current-timer', {
        status: 'running',
        startedAtMs: now,
      });
    } else if (activeTimer.status === 'break_paused') {
      await db.activeTimer.update('current-timer', {
        status: 'break_running',
        breakStartedAtMs: now,
      });
    }
  };

  const handlePause = async () => {
    const now = Date.now();
    if (activeTimer.status === 'running') {
      const elapsed = getElapsedFocusSeconds(activeTimer, now);
      await db.activeTimer.update('current-timer', {
        status: 'paused',
        startedAtMs: null,
        accumulatedSeconds: elapsed,
      });
    } else if (activeTimer.status === 'break_running') {
      const elapsed = getElapsedBreakSeconds(activeTimer, now);
      await db.activeTimer.update('current-timer', {
        status: 'break_paused',
        breakStartedAtMs: null,
        breakAccumulatedSeconds: elapsed,
      });
    }
  };

  const handleCancel = async () => {
    await db.activeTimer.put({
      ...createDefaultTimerState(),
      category: activeTimer.category,
      mode: activeTimer.mode,
      plannedSeconds: activeTimer.plannedSeconds,
      breakPlannedSeconds: activeTimer.breakPlannedSeconds,
      distractionFree: activeTimer.distractionFree,
    });
  };

  const handleStartBreak = async (minutes: number) => {
    setCompletionNotice(null);
    await db.activeTimer.update('current-timer', {
      status: 'break_running',
      breakPlannedSeconds: minutes * 60,
      breakStartedAtMs: Date.now(),
      breakAccumulatedSeconds: 0,
    });
  };

  const sortedHistory = useMemo(
    () => [...focusSessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 20),
    [focusSessions]
  );

  const todayTotalFocus = useMemo(
    () =>
      focusSessions
        .filter((s) => s.date === today)
        .reduce((acc, s) => acc + s.actualMinutes, 0),
    [focusSessions, today]
  );

  const activeMeta = CATEGORY_META[activeTimer.category];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Focus Mode</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Timestamp-synced timer — stays accurate across refreshes and iOS lock screen.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="emerald">Today: {formatMinutes(todayTotalFocus)}</Badge>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setZenMode((z) => !z)}
            aria-label={zenMode ? 'Exit distraction-free view' : 'Enter distraction-free view'}
          >
            {zenMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {zenMode ? 'Show controls' : 'Zen view'}
          </Button>
        </div>
      </header>

      {completionNotice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)]/25 px-4 py-3 text-sm text-[var(--accent-primary)] flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {completionNotice}
          </span>
          <button
            type="button"
            onClick={() => setCompletionNotice(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Timer Surface */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col items-center text-center max-w-md mx-auto space-y-6">
          <div className="flex items-center gap-2">
            {isBreakMode ? (
              <Badge tone="emerald">
                <Coffee className="h-3.5 w-3.5" />
                Break timer
              </Badge>
            ) : (
              <Badge tone={activeTimer.category}>
                <CategoryIcon category={activeTimer.category} className="h-3.5 w-3.5" />
                {activeMeta.label}
              </Badge>
            )}
            {activeTimer.distractionFree && !isBreakMode && (
              <Badge tone="neutral">
                <Shield className="h-3.5 w-3.5" />
                Distraction-free
              </Badge>
            )}
          </div>

          <ProgressRing
            value={progressPct}
            size={240}
            strokeWidth={14}
            color={isBreakMode ? 'var(--accent-primary)' : activeMeta.accentVar}
            ariaLabel={`Focus timer remaining ${formatTimerClock(remainingSeconds)}`}
          >
            <span className="text-5xl font-bold tracking-[-0.04em] tabular-nums">
              {formatTimerClock(remainingSeconds)}
            </span>
            <span className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
              {activeTimer.status === 'running'
                ? 'Stay locked in'
                : activeTimer.status === 'paused'
                  ? 'Paused'
                  : activeTimer.status === 'break_running'
                    ? 'Recharge away from screens'
                    : activeTimer.status === 'break_paused'
                      ? 'Break paused'
                      : `${Math.round(activeTimer.plannedSeconds / 60)} min planned`}
            </span>
          </ProgressRing>

          {/* Primary Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 w-full">
            {isRunning ? (
              <Button size="lg" variant="secondary" onClick={handlePause} className="min-w-[140px]">
                <Pause className="h-4 w-4" />
                Pause
              </Button>
            ) : (
              <Button size="lg" onClick={handleStartOrResume} className="min-w-[160px]">
                <Play className="h-4 w-4 fill-current" />
                {isIdle ? 'Start focus' : 'Resume'}
              </Button>
            )}

            {!isIdle && !isBreakMode && getElapsedFocusSeconds(activeTimer, nowMs) >= 60 && (
              <Button
                size="lg"
                variant="outline"
                onClick={() => completeFocusSession(activeTimer, false)}
              >
                <CheckCircle2 className="h-4 w-4" />
                Finish &amp; Log
              </Button>
            )}

            {!isIdle && (
              <Button size="lg" variant="ghost" onClick={handleCancel}>
                <RotateCcw className="h-4 w-4" />
                Cancel
              </Button>
            )}
          </div>

          {!zenMode && isIdle && (
            <div className="w-full pt-4 border-t border-[var(--border-hairline)] space-y-5 text-left">
              {/* Session Presets */}
              <div>
                <Label>Session length</Label>
                <div className="grid grid-cols-3 gap-2">
                  {PRESETS.map((preset) => {
                    const selected = activeTimer.mode === preset.mode;
                    return (
                      <button
                        key={preset.mode}
                        type="button"
                        onClick={() => selectPreset(preset.mode, preset.minutes, preset.breakMin)}
                        className={cn(
                          'h-11 rounded-xl border text-xs sm:text-sm font-medium transition-colors px-2',
                          selected
                            ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                            : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    aria-label="Custom session minutes"
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="w-28 tabular-nums"
                  />
                  <Button variant="secondary" onClick={applyCustomMinutes}>
                    Set custom (min)
                  </Button>
                </div>
              </div>

              {/* Category selector */}
              <div>
                <Label>Focus category</Label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {ALL_CATEGORIES.map((cat) => {
                    const meta = CATEGORY_META[cat];
                    const selected = activeTimer.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => db.activeTimer.update('current-timer', { category: cat })}
                        className={cn(
                          'flex items-center justify-center gap-1.5 h-10 rounded-xl border text-xs font-medium transition-colors px-2',
                          selected
                            ? cn(meta.softBgClass, meta.textClass, meta.borderClass)
                            : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        )}
                      >
                        <CategoryIcon category={cat} className="h-3.5 w-3.5" />
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Distraction-free & Break quick buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3">
                  <Switch
                    id="df-switch"
                    checked={activeTimer.distractionFree}
                    onCheckedChange={(checked) =>
                      db.activeTimer.update('current-timer', { distractionFree: checked })
                    }
                  />
                  <label htmlFor="df-switch" className="text-xs text-[var(--text-secondary)]">
                    Count as distraction-free session
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-tertiary)]">Break:</span>
                  {[5, 10, 15].map((m) => (
                    <Button
                      key={m}
                      size="sm"
                      variant="secondary"
                      onClick={() => handleStartBreak(m)}
                    >
                      {m}m
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="focus-note">Session intention (optional)</Label>
                <Input
                  id="focus-note"
                  placeholder="What specific output will exist when this timer ends?"
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Focus History */}
      {!zenMode && (
        <Card>
          <CardHeader>
            <CardTitle>Focus Session History</CardTitle>
            <Badge tone="neutral">{focusSessions.length} logged</Badge>
          </CardHeader>
          <CardContent>
            {sortedHistory.length === 0 ? (
              <EmptyState
                icon={<Timer className="h-5 w-5" />}
                title="No completed focus sessions yet"
                description="Start a 25, 50, or 90 minute block above. Completed minutes automatically count toward your daily discipline score."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {sortedHistory.map((session) => {
                  const meta = CATEGORY_META[session.category];
                  return (
                    <li
                      key={session.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                            meta.softBgClass,
                            meta.textClass
                          )}
                        >
                          <CategoryIcon category={session.category} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {meta.shortLabel} · {session.actualMinutes}m
                            {!session.completed && (
                              <span className="text-xs text-[var(--text-tertiary)]">
                                {' '}
                                (of {session.plannedMinutes}m)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            {session.notes ||
                              (session.distractionFree ? 'Distraction-free block' : 'Focus session')}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-[var(--text-tertiary)] tabular-nums shrink-0">
                        {formatShortDate(session.date)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
