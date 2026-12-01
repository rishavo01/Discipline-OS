import { describe, expect, it } from 'vitest';
import { createDefaultSettings } from '@/db/database';
import {
  computeDaySummary,
  computePersonalBests,
  computeStreaks,
  type ActivityDataset,
} from '@/lib/scoring';

function createEmptyDataset(today = '2026-11-29'): ActivityDataset {
  return {
    settings: createDefaultSettings(today),
    tasks: [],
    focusSessions: [],
    fitnessLogs: [],
    englishLogs: [],
    codingLogs: [],
    salesActivities: [],
    disciplineLogs: [],
    salesLeads: [],
    ieltsMocks: [],
  };
}

describe('Discipline OS scoring and streaks', () => {
  it('returns 0 score and 0 streaks when no real data is logged (never fabricates)', () => {
    const today = '2026-11-30'; // Monday
    const data = createEmptyDataset(today);
    const summary = computeDaySummary(today, data);
    const streaks = computeStreaks(today, data);

    expect(summary.totalScore).toBe(0);
    expect(summary.status).toBe('missed');
    expect(streaks.currentStreak).toBe(0);
    expect(streaks.bestStreak).toBe(0);
  });

  it('scores 100 and marks Standard Day when all 5 targets are met', () => {
    const today = '2026-11-30'; // Monday
    const data = createEmptyDataset(today);
    data.fitnessLogs.push({
      id: 'f1',
      date: today,
      type: 'run',
      title: '5K Run',
      durationMinutes: 35,
      distanceKm: 5,
      exercisesCompleted: [],
      notes: '',
      createdAt: today,
    });
    data.englishLogs.push({
      id: 'e1',
      date: today,
      skill: 'speaking',
      durationMinutes: 60,
      topic: 'IELTS Part 2',
      notes: '',
      createdAt: today,
    });
    data.codingLogs.push({
      id: 'c1',
      date: today,
      projectId: 'proj_meropharma',
      durationMinutes: 65,
      objective: 'Inventory alerts',
      featuresCompleted: ['Alerts'],
      bugsResolved: [],
      skillsLearned: [],
      notes: '',
      createdAt: today,
    });
    data.salesActivities.push(
      { id: 's1', date: today, leadId: 'l1', pharmacyName: 'A', type: 'outreach', notes: '', createdAt: today },
      { id: 's2', date: today, leadId: 'l2', pharmacyName: 'B', type: 'outreach', notes: '', createdAt: today },
      { id: 's3', date: today, leadId: 'l3', pharmacyName: 'C', type: 'demo', notes: '', createdAt: today }
    );
    data.disciplineLogs.push({
      id: today,
      date: today,
      reelsMinutes: 15,
      limitMinutes: 30,
      urgesResisted: 2,
      distractions: [],
      notes: '',
      updatedAt: today,
    });

    const summary = computeDaySummary(today, data);
    expect(summary.totalScore).toBe(100);
    expect(summary.status).toBe('standard');
  });

  it('distinguishes Minimum Day from Standard Day and never punishes scheduled Rest Days', () => {
    // 2026-11-29 is Sunday -> default scheduled Rest Day!
    const sunday = '2026-11-29';
    const data = createEmptyDataset(sunday);
    data.englishLogs.push({
      id: 'e1',
      date: sunday,
      skill: 'reading',
      durationMinutes: 15, // meets minimum (10) but not standard (60)
      topic: 'Reading drill',
      notes: '',
      createdAt: sunday,
    });
    data.codingLogs.push({
      id: 'c1',
      date: sunday,
      projectId: 'proj_meropharma',
      durationMinutes: 15, // meets minimum (10)
      objective: 'Bug fix',
      featuresCompleted: [],
      bugsResolved: ['Rounding bug'],
      skillsLearned: [],
      notes: '',
      createdAt: sunday,
    });
    data.salesActivities.push({
      id: 's1',
      date: sunday,
      leadId: 'l1',
      pharmacyName: 'A',
      type: 'follow_up',
      notes: '',
      createdAt: sunday,
    });

    const summary = computeDaySummary(sunday, data);
    expect(summary.categories.body.isRestDay).toBe(true);
    expect(summary.categories.body.score).toBe(20);
    expect(summary.status).toBe('minimum');
  });

  it('preserves streak across a single missed day (grace bridge) and resets on two consecutive misses', () => {
    const today = '2026-11-30';
    const data = createEmptyDataset(today);

    const addMinimumDay = (date: string) => {
      data.fitnessLogs.push({
        id: `f_${date}`,
        date,
        type: 'walk',
        title: 'Walk',
        durationMinutes: 10,
        distanceKm: 1,
        exercisesCompleted: [],
        notes: '',
        createdAt: date,
      });
      data.englishLogs.push({
        id: `e_${date}`,
        date,
        skill: 'speaking',
        durationMinutes: 15,
        topic: 'Drill',
        notes: '',
        createdAt: date,
      });
      data.codingLogs.push({
        id: `c_${date}`,
        date,
        projectId: 'proj_meropharma',
        durationMinutes: 15,
        objective: 'Work',
        featuresCompleted: [],
        bugsResolved: [],
        skillsLearned: [],
        notes: '',
        createdAt: date,
      });
      data.salesActivities.push({
        id: `s_${date}`,
        date,
        leadId: 'l1',
        pharmacyName: 'P',
        type: 'outreach',
        notes: '',
        createdAt: date,
      });
    };

    // Active on Nov 27 and Nov 29 (Nov 28 missed -> 1-day grace)
    addMinimumDay('2026-11-27');
    addMinimumDay('2026-11-29');

    const streaks = computeStreaks(today, data);
    expect(streaks.currentStreak).toBe(2);
    expect(streaks.graceUsedRecently).toBe(true);
    expect(streaks.minimumDaysCount).toBe(2);

    const bests = computePersonalBests(today, data);
    expect(bests.bestStreakDays).toBe(2);

    // A returning user with more than a year of history must still see today's streak.
    addMinimumDay('2028-01-01');
    addMinimumDay('2028-01-02');
    addMinimumDay('2028-01-03');
    const returningStreaks = computeStreaks('2028-01-03', data);
    expect(returningStreaks.currentStreak).toBe(3);
    expect(returningStreaks.bestStreak).toBe(3);
    expect(returningStreaks.minimumDaysCount).toBe(5);
  });
});
