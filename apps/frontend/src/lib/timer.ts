import type { ActiveTimerState } from '@/types/domain';

export function getElapsedFocusSeconds(timer: ActiveTimerState, nowMs = Date.now()): number {
  if (timer.status === 'running' && timer.startedAtMs !== null) {
    const runningDelta = Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000));
    return timer.accumulatedSeconds + runningDelta;
  }
  return timer.accumulatedSeconds;
}

export function getRemainingFocusSeconds(timer: ActiveTimerState, nowMs = Date.now()): number {
  return Math.max(0, timer.plannedSeconds - getElapsedFocusSeconds(timer, nowMs));
}

export function getElapsedBreakSeconds(timer: ActiveTimerState, nowMs = Date.now()): number {
  if (timer.status === 'break_running' && timer.breakStartedAtMs !== null) {
    const runningDelta = Math.max(0, Math.floor((nowMs - timer.breakStartedAtMs) / 1000));
    return timer.breakAccumulatedSeconds + runningDelta;
  }
  return timer.breakAccumulatedSeconds;
}

export function getRemainingBreakSeconds(timer: ActiveTimerState, nowMs = Date.now()): number {
  return Math.max(0, timer.breakPlannedSeconds - getElapsedBreakSeconds(timer, nowMs));
}

export function getTimerAfterBreak(timer: ActiveTimerState): ActiveTimerState {
  return {
    ...timer,
    status: timer.sessionStartedIso ? 'paused' : 'idle',
    startedAtMs: null,
    breakStartedAtMs: null,
    breakAccumulatedSeconds: 0,
  };
}

export function isFocusFinished(timer: ActiveTimerState, nowMs = Date.now()): boolean {
  return (
    timer.status === 'running' &&
    timer.plannedSeconds > 0 &&
    getRemainingFocusSeconds(timer, nowMs) === 0
  );
}

export function isBreakFinished(timer: ActiveTimerState, nowMs = Date.now()): boolean {
  return (
    timer.status === 'break_running' &&
    timer.breakPlannedSeconds > 0 &&
    getRemainingBreakSeconds(timer, nowMs) === 0
  );
}
