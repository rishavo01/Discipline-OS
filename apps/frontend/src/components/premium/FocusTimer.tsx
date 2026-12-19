import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Shield,
  Square,
  Timer,
} from 'lucide-react';
import { motion } from 'motion/react';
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
  getTimerAfterBreak,
  isBreakFinished,
  isFocusFinished,
} from '@/lib/timer';
import {
  ALL_CATEGORIES,
  CATEGORY_ILLUSTRATION,
  CATEGORY_META,
  cn,
  createId,
  formatMinutes,
  formatTimerClock,
} from '@/lib/utils';
import { formatShortDate } from '@/lib/dates';
import { BentoCard } from '@/components/premium/BentoCard';
import { ProgressRing } from '@/components/premium/ProgressRing';
import { EmptyState } from '@/components/premium/EmptyState';
import { Input, Label } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/primitives';
import { CategoryIcon } from '@/components/visuals/CategoryIcon';

interface FocusTimerProps {
  today: string;
  activeTimer: ActiveTimerState;
  focusSessions: FocusSession[];
  initialCategory?: GrowthCategory;
}

const PRESETS: { mode: FocusPresetMode; label: string; minutes: number; breakMin: number }[] = [
  { mode: 'pomodoro_25', label: '25m', minutes: 25, breakMin: 5 },
  { mode: 'deep_50', label: '50m', minutes: 50, breakMin: 10 },
  { mode: 'ultra_90', label: '90m', minutes: 90, breakMin: 15 },
];

export function FocusTimer({
  today,
  activeTimer,
  focusSessions,
  initialCategory,
}: FocusTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState('40');
  const [sessionNotes, setSessionNotes] = useState('');
  const [zenMode, setZenMode] = useState(false);
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);
  const finalizingRef = useRef(false);

  useEffect(() => {
    if (
      initialCategory &&
      activeTimer.status === 'idle' &&
      activeTimer.category !== initialCategory
    ) {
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
        await db.focusSessions.put({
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
        });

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

  useEffect(() => {
    const sync = () => {
      const current = Date.now();
      setNowMs(current);
      if (isFocusFinished(activeTimer, current)) {
        void completeFocusSession(activeTimer, true);
      } else if (isBreakFinished(activeTimer, current)) {
        void db.activeTimer.put(getTimerAfterBreak(activeTimer));
        setCompletionNotice(activeTimer.sessionStartedIso
          ? 'Break complete. Resume your focus session.'
          : 'Break complete. Ready for your next block.');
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

  const handleStop = async () => {
    if (isBreakMode) {
      await db.activeTimer.put(getTimerAfterBreak(activeTimer));
      return;
    }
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
    const now = Date.now();
    await db.activeTimer.update('current-timer', {
      status: 'break_running',
      startedAtMs: null,
      accumulatedSeconds: getElapsedFocusSeconds(activeTimer, now),
      breakPlannedSeconds: minutes * 60,
      breakStartedAtMs: now,
      breakAccumulatedSeconds: 0,
    });
  };

  const sortedHistory = useMemo(
    () => [...focusSessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 12),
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
  const plannedMin = Math.round(totalSeconds / 60);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] leading-tight">
            Focus Mode
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Today logged: <strong className="text-[var(--text-primary)] tabular-nums">{formatMinutes(todayTotalFocus)}</strong>
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setZenMode((z) => !z)}
          aria-label={zenMode ? 'Exit distraction-free view' : 'Enter distraction-free view'}
        >
          {zenMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          {zenMode ? 'Show controls' : 'Distraction-free'}
        </Button>
      </header>

      {completionNotice && (
        <div
          role="status"
          className="rounded-[24px] bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)]/30 px-5 py-3.5 text-sm font-semibold text-[var(--accent-primary)] flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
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

      {/* Main Immersive Focus Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <BentoCard
          tone="neutral"
          className={cn(
            'p-6 sm:p-10 rounded-[32px] flex flex-col items-center text-center space-y-7',
            zenMode ? 'lg:col-span-12' : 'lg:col-span-7'
          )}
        >
          {/* Activity Badge with 3D Character Mini Avatar */}
          <div className="flex items-center gap-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] pl-2 pr-4 py-1.5">
            <img
              src={CATEGORY_ILLUSTRATION[isBreakMode ? 'sleep' : activeTimer.category]}
              alt={isBreakMode ? 'Break rest' : activeMeta.label}
              className="h-9 w-9 rounded-full object-cover bg-[#1B1B1B]"
            />
            <div className="text-left">
              <p className="font-display text-sm font-bold leading-none">
                {isBreakMode ? 'Recovery Break' : activeMeta.label}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
                {plannedMin} min session
                {activeTimer.distractionFree && !isBreakMode ? ' · Distraction-free' : ''}
              </p>
            </div>
          </div>

          {/* Giant Lime-to-Mint Countdown Ring */}
          <ProgressRing
            value={progressPct}
            size={272}
            strokeWidth={16}
            gradient
            ariaLabel={`Focus timer remaining ${formatTimerClock(remainingSeconds)}`}
          >
            <span className="font-display text-[54px] sm:text-[60px] font-extrabold tracking-[-0.04em] tabular-nums leading-none">
              {formatTimerClock(remainingSeconds)}
            </span>
            <span className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              {activeTimer.status === 'running'
                ? 'In Flow'
                : activeTimer.status === 'paused'
                  ? 'Paused'
                  : activeTimer.status === 'break_running'
                    ? 'Resting'
                    : activeTimer.status === 'break_paused'
                      ? 'Break Paused'
                      : 'Ready'}
            </span>
          </ProgressRing>

          {/* Circular Tactile Controls: Stop, Play/Pause, Complete */}
          <div className="flex items-center justify-center gap-5 pt-1">
            {!isIdle && (
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={handleStop}
                aria-label="Stop and reset timer"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <Square className="h-5 w-5 fill-current" />
              </motion.button>
            )}

            {isRunning ? (
              <motion.button
                whileTap={{ scale: 0.93 }}
                type="button"
                onClick={handlePause}
                aria-label="Pause"
                className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] shadow-lg hover:bg-[var(--accent-primary-hover)] transition-colors"
              >
                <Pause className="h-8 w-8 fill-current" />
              </motion.button>
            ) : (
              <motion.button
                whileTap={{ scale: 0.93 }}
                type="button"
                onClick={handleStartOrResume}
                aria-label={isIdle ? 'Start focus' : 'Resume'}
                className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] shadow-lg hover:bg-[var(--accent-primary-hover)] transition-colors"
              >
                <Play className="h-8 w-8 fill-current ml-1" />
              </motion.button>
            )}

            {!isIdle && !isBreakMode && (
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={() => completeFocusSession(activeTimer, false)}
                aria-label="Complete and log session"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)]/35 text-[var(--accent-primary)] transition-colors"
              >
                <Check className="h-6 w-6" strokeWidth={2.75} />
              </motion.button>
            )}
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            {isIdle
              ? 'Tap play to begin. Timestamps persist safely across refreshes.'
              : isRunning
                ? 'Tap pause, stop, or check to finish early and save elapsed minutes.'
                : 'Timer paused — tap play to continue.'}
          </p>
        </BentoCard>

        {/* Right Panel: Quick Session Config & Recent Sessions */}
        {!zenMode && (
          <div className="lg:col-span-5 space-y-5">
            <BentoCard tone="neutral" className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Session Setup</h2>
                <span className="text-xs text-[var(--text-secondary)]">
                  {isIdle ? 'Editable' : 'Locked while active'}
                </span>
              </div>

              {/* Quick Duration Pills */}
              <div>
                <Label>Duration</Label>
                <div className="grid grid-cols-3 gap-2">
                  {PRESETS.map((preset) => {
                    const selected = activeTimer.mode === preset.mode;
                    return (
                      <button
                        key={preset.mode}
                        type="button"
                        disabled={!isIdle}
                        onClick={() => selectPreset(preset.mode, preset.minutes, preset.breakMin)}
                        className={cn(
                          'h-12 rounded-2xl border font-display text-base font-bold transition-colors disabled:opacity-50',
                          selected
                            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                            : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-primary)]'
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
                    disabled={!isIdle}
                    aria-label="Custom session minutes"
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="w-24 tabular-nums"
                  />
                  <Button
                    variant="secondary"
                    disabled={!isIdle}
                    onClick={applyCustomMinutes}
                    className="flex-1"
                  >
                    Set custom (min)
                  </Button>
                </div>
              </div>

              {/* Category Selector */}
              <div>
                <Label>Focus Pillar</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_CATEGORIES.map((cat) => {
                    const meta = CATEGORY_META[cat];
                    const selected = activeTimer.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        disabled={!isIdle}
                        onClick={() => db.activeTimer.update('current-timer', { category: cat })}
                        className={cn(
                          'flex items-center justify-center gap-1.5 h-11 rounded-2xl border text-xs font-semibold transition-colors px-3 disabled:opacity-50',
                          selected
                            ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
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

              <div>
                <Label htmlFor="focus-note">Session goal (optional)</Label>
                <Input
                  id="focus-note"
                  placeholder="Specific deliverable for this block..."
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="df-switch"
                    checked={activeTimer.distractionFree}
                    onCheckedChange={(checked) =>
                      db.activeTimer.update('current-timer', { distractionFree: checked })
                    }
                  />
                  <label htmlFor="df-switch" className="text-xs text-[var(--text-secondary)] flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5" />
                    Distraction-free
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <Coffee className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  {[5, 10, 15].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleStartBreak(m)}
                      className="h-8 px-2.5 rounded-full bg-[var(--bg-surface-elevated)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </BentoCard>

            {/* Recent Focus Sessions */}
            <BentoCard tone="neutral" className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Recent Sessions</h2>
                <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  {focusSessions.length} total
                </span>
              </div>

              {sortedHistory.length === 0 ? (
                <EmptyState
                  icon={<Timer className="h-5 w-5" />}
                  title="No sessions completed yet"
                  description="Start a focus block above to build your deep work history."
                />
              ) : (
                <ul className="space-y-3">
                  {sortedHistory.slice(0, 6).map((session) => {
                    const meta = CATEGORY_META[session.category];
                    return (
                      <li
                        key={session.id}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-surface-elevated)] px-3.5 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={CATEGORY_ILLUSTRATION[session.category]}
                            alt={meta.shortLabel}
                            className="h-9 w-9 rounded-xl object-cover shrink-0 bg-[#1B1B1B]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">
                              {meta.shortLabel} · {session.actualMinutes}m
                            </p>
                            <p className="text-xs text-[var(--text-secondary)] truncate">
                              {session.notes || 'Focused deep work'}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs text-[var(--text-secondary)] tabular-nums shrink-0">
                          {formatShortDate(session.date)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </BentoCard>
          </div>
        )}
      </div>
    </div>
  );
}
