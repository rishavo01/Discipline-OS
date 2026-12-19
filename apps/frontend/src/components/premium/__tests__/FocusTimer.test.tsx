import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FocusTimer } from '@/components/premium/FocusTimer';
import { createDefaultTimerState, db, initializeDatabase, resetAllData } from '@/db/database';
import { getElapsedFocusSeconds } from '@/lib/timer';

afterEach(async () => {
  cleanup();
  await resetAllData(db);
});

describe('Focus timer breaks', () => {
  it('preserves focus progress across a break, reload, and resume', async () => {
    await initializeDatabase(db);
    const running = {
      ...createDefaultTimerState(), status: 'running' as const,
      startedAtMs: Date.now() - 600_000,
      sessionStartedIso: new Date(Date.now() - 600_000).toISOString(),
    };
    await db.activeTimer.put(running);
    const view = render(<FocusTimer today="2026-12-01" activeTimer={running} focusSessions={[]} />);
    fireEvent.click(screen.getByRole('button', { name: '5m' }));
    await waitFor(async () => {
      const timer = await db.activeTimer.get('current-timer');
      expect(timer?.status).toBe('break_running');
      expect(timer?.accumulatedSeconds).toBeGreaterThanOrEqual(600);
      expect(timer?.startedAtMs).toBeNull();
    });
    view.unmount();

    const onBreak = (await db.activeTimer.get('current-timer'))!;
    const expiredBreak = { ...onBreak, breakStartedAtMs: Date.now() - 360_000 };
    await db.activeTimer.put(expiredBreak);
    const reopened = render(<FocusTimer today="2026-12-01" activeTimer={expiredBreak} focusSessions={[]} />);
    await waitFor(async () => expect((await db.activeTimer.get('current-timer'))?.status).toBe('paused'));
    reopened.unmount();
    const paused = (await db.activeTimer.get('current-timer'))!;
    expect(paused.accumulatedSeconds).toBe(onBreak.accumulatedSeconds);
    expect(paused.sessionStartedIso).toBe(running.sessionStartedIso);
    expect(await db.focusSessions.count()).toBe(0);

    render(<FocusTimer today="2026-12-01" activeTimer={paused} focusSessions={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await waitFor(async () => expect((await db.activeTimer.get('current-timer'))?.status).toBe('running'));
    const resumed = (await db.activeTimer.get('current-timer'))!;
    expect(getElapsedFocusSeconds(resumed, resumed.startedAtMs! + 60_000)).toBe(onBreak.accumulatedSeconds + 60);
  });

  it('keeps a paused focus session when its break is stopped early', async () => {
    await initializeDatabase(db);
    const paused = {
      ...createDefaultTimerState(), status: 'paused' as const,
      accumulatedSeconds: 240, sessionStartedIso: new Date().toISOString(),
    };
    await db.activeTimer.put(paused);
    const view = render(<FocusTimer today="2026-12-01" activeTimer={paused} focusSessions={[]} />);
    fireEvent.click(screen.getByRole('button', { name: '5m' }));
    await waitFor(async () => expect((await db.activeTimer.get('current-timer'))?.status).toBe('break_running'));
    view.unmount();
    render(<FocusTimer today="2026-12-01" activeTimer={(await db.activeTimer.get('current-timer'))!} focusSessions={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop and reset timer' }));
    await waitFor(async () => expect((await db.activeTimer.get('current-timer'))?.status).toBe('paused'));
    expect((await db.activeTimer.get('current-timer'))?.accumulatedSeconds).toBe(240);
  });

  it('returns to idle after a standalone break', async () => {
    await initializeDatabase(db);
    const timer = {
      ...createDefaultTimerState(), status: 'break_running' as const,
      breakStartedAtMs: Date.now() - 660_000,
    };
    await db.activeTimer.put(timer);
    render(<FocusTimer today="2026-12-01" activeTimer={timer} focusSessions={[]} />);
    await waitFor(async () => expect((await db.activeTimer.get('current-timer'))?.status).toBe('idle'));
    expect(await db.focusSessions.count()).toBe(0);
  });
});
