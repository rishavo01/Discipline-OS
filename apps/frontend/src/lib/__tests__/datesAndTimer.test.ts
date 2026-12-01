import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatLocalDate, getChallengeDay, isValidDateStr } from '@/lib/dates';
import {
  getElapsedFocusSeconds,
  getRemainingFocusSeconds,
  isFocusFinished,
} from '@/lib/timer';
import { createDefaultTimerState } from '@/db/database';

describe('Timezone date utilities (Asia/Kathmandu)', () => {
  it('rejects impossible calendar dates and accepts leap days', () => {
    for (const date of ['2026-02-29', '2026-04-31', '2026-00-10', '2026-01-00', '2026-13-01', 'bad']) {
      expect(isValidDateStr(date)).toBe(false);
    }
    expect(isValidDateStr('2028-02-29')).toBe(true);
    expect(isValidDateStr('2026-12-01')).toBe(true);
  });
  it('computes Asia/Kathmandu local date accurately across UTC midnight boundary', () => {
    // 2026-11-29T19:00:00Z is 2026-11-30 00:45:00 in Asia/Kathmandu (+05:45)
    const utcDate = new Date('2026-11-29T19:00:00Z');
    expect(formatLocalDate(utcDate, 'Asia/Kathmandu')).toBe('2026-11-30');
    expect(formatLocalDate(utcDate, 'UTC')).toBe('2026-11-29');
  });

  it('adds days and calculates challenge day accurately', () => {
    expect(addDays('2026-11-29', 2)).toBe('2026-12-01');
    expect(daysBetween('2026-11-01', '2026-11-30')).toBe(29);
    expect(getChallengeDay('2026-11-29', '2026-11-29')).toBe(1);
    expect(getChallengeDay('2026-11-25', '2026-11-29')).toBe(5);
  });
});

describe('Persisted timestamp focus timer', () => {
  it('computes accurate elapsed and remaining time across background suspension', () => {
    const startMs = 1_700_000_000_000;
    const timer = {
      ...createDefaultTimerState(),
      status: 'running' as const,
      plannedSeconds: 25 * 60,
      startedAtMs: startMs,
      accumulatedSeconds: 120,
    };

    // Simulate reopening app 10 minutes (600s) later
    const laterMs = startMs + 600_000;
    expect(getElapsedFocusSeconds(timer, laterMs)).toBe(720);
    expect(getRemainingFocusSeconds(timer, laterMs)).toBe(25 * 60 - 720);
    expect(isFocusFinished(timer, laterMs)).toBe(false);

    // Simulate reopening after full planned time elapsed
    const finishedMs = startMs + 24 * 60_000;
    expect(getRemainingFocusSeconds(timer, finishedMs)).toBe(0);
    expect(isFocusFinished(timer, finishedMs)).toBe(true);
  });
});
