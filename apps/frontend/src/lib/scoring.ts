import type {
  AppSettings,
  CategoryDailySummary,
  CodingLog,
  DayCompletionStatus,
  DaySummary,
  DisciplineLog,
  EnglishLog,
  FitnessLog,
  FocusSession,
  GrowthCategory,
  IeltsMockTest,
  SalesActivity,
  SalesLead,
  TaskItem,
} from '@/types/domain';
import { addDays, daysBetween, getLastNDays, getWeekdayIndex } from '@/lib/dates';
import { ALL_CATEGORIES } from '@/lib/utils';

export interface ActivityDataset {
  settings: AppSettings;
  tasks: TaskItem[];
  focusSessions: FocusSession[];
  fitnessLogs: FitnessLog[];
  englishLogs: EnglishLog[];
  codingLogs: CodingLog[];
  salesActivities: SalesActivity[];
  disciplineLogs: DisciplineLog[];
  salesLeads?: SalesLead[];
  ieltsMocks?: IeltsMockTest[];
}

export function isScheduledRestDay(dateStr: string, settings: AppSettings): boolean {
  const weekday = getWeekdayIndex(dateStr);
  const slot = settings.weeklyWorkoutSchedule.find((d) => d.dayIndex === weekday);
  return Boolean(slot?.isRestDay);
}

export function computeDaySummary(dateStr: string, data: ActivityDataset): DaySummary {
  const { settings } = data;
  const std = settings.dailyTargets.standard;
  const min = settings.dailyTargets.minimum;

  const dayTasks = data.tasks.filter((t) => t.date === dateStr);
  const dayFocus = data.focusSessions.filter((f) => f.date === dateStr);
  const dayFitness = data.fitnessLogs.filter((f) => f.date === dateStr);
  const dayEnglish = data.englishLogs.filter((e) => e.date === dateStr);
  const dayCoding = data.codingLogs.filter((c) => c.date === dateStr);
  const daySales = data.salesActivities.filter((s) => s.date === dateStr);
  const dayDiscipline = data.disciplineLogs.find((d) => d.date === dateStr);

  const focusMinutesByCat = (cat: GrowthCategory) =>
    dayFocus
      .filter((f) => f.category === cat)
      .reduce((acc, f) => acc + Math.max(0, f.actualMinutes), 0);

  const totalFocusMinutes = dayFocus.reduce((acc, f) => acc + Math.max(0, f.actualMinutes), 0);

  // 1. Body & Fitness (never punish scheduled rest days or explicitly logged rest days)
  const scheduledRest = isScheduledRestDay(dateStr, settings);
  const loggedRest = dayFitness.some((f) => f.type === 'rest');
  const isRestDay = scheduledRest || loggedRest;
  const fitnessMinutes =
    dayFitness
      .filter((f) => f.type !== 'rest')
      .reduce((acc, f) => acc + Math.max(0, f.durationMinutes), 0) + focusMinutesByCat('body');

  const bodyHasActivity = fitnessMinutes > 0 || loggedRest;
  const bodyMetStandard = isRestDay || fitnessMinutes >= std.fitnessMinutes;
  const bodyMetMinimum = isRestDay || fitnessMinutes >= min.fitnessMinutes;
  // On a scheduled rest day, full body credit applies once the user engages with the day OR logs rest;
  // if zero activity across the entire day, we still mark rest day cleanly without inflating an inactive day to 20.
  const otherActivityExists =
    dayEnglish.length > 0 ||
    dayCoding.length > 0 ||
    daySales.length > 0 ||
    Boolean(dayDiscipline && (dayDiscipline.reelsMinutes !== null || dayDiscipline.urgesResisted > 0)) ||
    dayFocus.length > 0 ||
    dayTasks.some((t) => t.completed);

  const bodyScore = isRestDay
    ? bodyHasActivity || otherActivityExists
      ? 20
      : 0
    : Math.min(20, Math.round((fitnessMinutes / Math.max(1, std.fitnessMinutes)) * 20));

  // 2. English & IELTS
  const englishMinutes =
    dayEnglish.reduce((acc, e) => acc + Math.max(0, e.durationMinutes), 0) +
    focusMinutesByCat('english');
  const englishMetStandard = englishMinutes >= std.englishMinutes;
  const englishMetMinimum = englishMinutes >= min.englishMinutes;
  const englishScore = Math.min(
    20,
    Math.round((englishMinutes / Math.max(1, std.englishMinutes)) * 20)
  );

  // 3. Coding
  const codingMinutes =
    dayCoding.reduce((acc, c) => acc + Math.max(0, c.durationMinutes), 0) +
    focusMinutesByCat('coding');
  const codingMetStandard = codingMinutes >= std.codingMinutes;
  const codingMetMinimum = codingMinutes >= min.codingMinutes;
  const codingScore = Math.min(
    20,
    Math.round((codingMinutes / Math.max(1, std.codingMinutes)) * 20)
  );

  // 4. Sales
  const salesContacts = daySales.length;
  const salesMetStandard = salesContacts >= std.salesContacts;
  const salesMetMinimum = salesContacts >= min.salesContacts;
  const salesScore = Math.min(
    20,
    Math.round((salesContacts / Math.max(1, std.salesContacts)) * 20)
  );

  // 5. Digital Discipline
  const limitMinutes = dayDiscipline?.limitMinutes ?? std.screenTimeLimitMinutes;
  const reelsLogged = dayDiscipline !== undefined && dayDiscipline.reelsMinutes !== null;
  const reelsMinutes = dayDiscipline?.reelsMinutes ?? 0;
  const urgesResisted = dayDiscipline?.urgesResisted ?? 0;
  const distractionFreeSessions = dayFocus.filter((f) => f.distractionFree && f.completed).length;

  let disciplineScore = 0;
  let disciplineMetStandard = false;
  let disciplineMetMinimum = false;

  if (reelsLogged) {
    if (reelsMinutes <= limitMinutes) {
      disciplineScore = 20;
      disciplineMetStandard = true;
      disciplineMetMinimum = true;
    } else {
      const overage = reelsMinutes - limitMinutes;
      const penalty = Math.min(18, Math.round((overage / Math.max(15, limitMinutes)) * 15));
      const urgeBonus = Math.min(4, urgesResisted * 2);
      disciplineScore = Math.max(2, Math.min(18, 20 - penalty + urgeBonus));
      disciplineMetMinimum = reelsMinutes <= Math.max(min.screenTimeLimitMinutes, limitMinutes + 15);
    }
  } else if (urgesResisted > 0 || distractionFreeSessions > 0) {
    disciplineScore = Math.min(14, urgesResisted * 4 + distractionFreeSessions * 5);
    disciplineMetMinimum = disciplineScore >= 10;
  }

  const categories: Record<GrowthCategory, CategoryDailySummary> = {
    body: {
      category: 'body',
      actual: fitnessMinutes,
      standardTarget: std.fitnessMinutes,
      minimumTarget: min.fitnessMinutes,
      unit: 'min',
      score: bodyScore,
      metStandard: bodyMetStandard,
      metMinimum: bodyMetMinimum,
      isRestDay,
      logged: bodyHasActivity,
    },
    english: {
      category: 'english',
      actual: englishMinutes,
      standardTarget: std.englishMinutes,
      minimumTarget: min.englishMinutes,
      unit: 'min',
      score: englishScore,
      metStandard: englishMetStandard,
      metMinimum: englishMetMinimum,
      logged: englishMinutes > 0,
    },
    coding: {
      category: 'coding',
      actual: codingMinutes,
      standardTarget: std.codingMinutes,
      minimumTarget: min.codingMinutes,
      unit: 'min',
      score: codingScore,
      metStandard: codingMetStandard,
      metMinimum: codingMetMinimum,
      logged: codingMinutes > 0,
    },
    sales: {
      category: 'sales',
      actual: salesContacts,
      standardTarget: std.salesContacts,
      minimumTarget: min.salesContacts,
      unit: 'contacts',
      score: salesScore,
      metStandard: salesMetStandard,
      metMinimum: salesMetMinimum,
      logged: salesContacts > 0,
    },
    discipline: {
      category: 'discipline',
      actual: reelsLogged ? reelsMinutes : 0,
      standardTarget: limitMinutes,
      minimumTarget: min.screenTimeLimitMinutes,
      unit: 'min',
      score: disciplineScore,
      metStandard: disciplineMetStandard,
      metMinimum: disciplineMetMinimum,
      logged: reelsLogged || urgesResisted > 0 || distractionFreeSessions > 0,
    },
  };

  const hasAnyActivity =
    bodyHasActivity ||
    englishMinutes > 0 ||
    codingMinutes > 0 ||
    salesContacts > 0 ||
    reelsLogged ||
    urgesResisted > 0 ||
    totalFocusMinutes > 0 ||
    dayTasks.some((t) => t.completed);

  const totalScore = hasAnyActivity
    ? Math.min(
        100,
        bodyScore + englishScore + codingScore + salesScore + disciplineScore
      )
    : 0;

  // Standard day: meets all 5 standard targets
  // Minimum day: meets the 4 minimum output targets (Body, English, Coding, Sales)
  let status: DayCompletionStatus = 'missed';
  if (
    hasAnyActivity &&
    bodyMetStandard &&
    englishMetStandard &&
    codingMetStandard &&
    salesMetStandard &&
    disciplineMetStandard
  ) {
    status = 'standard';
  } else if (
    hasAnyActivity &&
    bodyMetMinimum &&
    englishMetMinimum &&
    codingMetMinimum &&
    salesMetMinimum
  ) {
    status = 'minimum';
  } else if (hasAnyActivity && totalScore > 0) {
    status = 'partial';
  }

  return {
    date: dateStr,
    totalScore,
    status,
    categories,
    focusMinutes: totalFocusMinutes,
    completedTasksCount: dayTasks.filter((t) => t.completed).length,
    totalTasksCount: dayTasks.length,
    hasAnyActivity,
  };
}

export interface StreakMetrics {
  currentStreak: number;
  bestStreak: number;
  standardDaysCount: number;
  minimumDaysCount: number;
  partialDaysCount: number;
  totalActiveDays: number;
  graceUsedRecently: boolean;
}

/**
 * Computes current & longest streaks from real logged history.
 * - Both Standard Days and Minimum Days count as full streak days.
 * - Resilient recovery rule: a single missed day inside an active streak does not
 *   erase the streak (1-day grace bridge between qualifying days), while two
 *   consecutive missed days reset the streak counter (cumulative progress always stays intact).
 */
export function computeStreaks(todayStr: string, data: ActivityDataset): StreakMetrics {
  const allDates = new Set<string>();
  data.fitnessLogs.forEach((l) => allDates.add(l.date));
  data.englishLogs.forEach((l) => allDates.add(l.date));
  data.codingLogs.forEach((l) => allDates.add(l.date));
  data.salesActivities.forEach((l) => allDates.add(l.date));
  data.disciplineLogs.forEach((l) => allDates.add(l.date));
  data.focusSessions.forEach((l) => allDates.add(l.date));
  data.tasks.filter((t) => t.completed).forEach((t) => allDates.add(t.date));

  if (allDates.size === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      standardDaysCount: 0,
      minimumDaysCount: 0,
      partialDaysCount: 0,
      totalActiveDays: 0,
      graceUsedRecently: false,
    };
  }

  const sortedDates = Array.from(allDates).sort();
  const earliest = sortedDates[0] < todayStr ? sortedDates[0] : todayStr;
  const spanDays = Math.min(365, Math.max(0, daysBetween(earliest, todayStr)) + 1);

  const summaries: DaySummary[] = [];
  for (let i = 0; i < spanDays; i++) {
    const d = addDays(earliest, i);
    if (d <= todayStr) {
      summaries.push(computeDaySummary(d, data));
    }
  }

  let standardDaysCount = 0;
  let minimumDaysCount = 0;
  let partialDaysCount = 0;
  let totalActiveDays = 0;

  let bestStreak = 0;
  let runningStreak = 0;
  let consecutiveMisses = 0;

  for (const s of summaries) {
    if (s.status === 'standard') standardDaysCount++;
    else if (s.status === 'minimum') minimumDaysCount++;
    else if (s.status === 'partial') partialDaysCount++;
    if (s.hasAnyActivity) totalActiveDays++;

    const qualifies = s.status === 'standard' || s.status === 'minimum';
    if (qualifies) {
      runningStreak += 1;
      consecutiveMisses = 0;
      if (runningStreak > bestStreak) bestStreak = runningStreak;
    } else {
      // Today still in progress doesn't break yesterday's streak yet
      if (s.date === todayStr) continue;
      consecutiveMisses += 1;
      if (consecutiveMisses >= 2) {
        runningStreak = 0;
      }
    }
  }

  // Compute current streak walking backwards from today with 1-day grace bridge
  let currentStreak = 0;
  let graceUsedRecently = false;
  let missesInRow = 0;

  for (let i = summaries.length - 1; i >= 0; i--) {
    const s = summaries[i];
    const qualifies = s.status === 'standard' || s.status === 'minimum';
    if (qualifies) {
      currentStreak += 1;
      missesInRow = 0;
    } else if (s.date === todayStr) {
      // Today hasn't ended yet — don't break streak, check yesterday
      continue;
    } else {
      missesInRow += 1;
      if (missesInRow === 1) {
        graceUsedRecently = true;
      } else {
        break;
      }
    }
  }

  if (currentStreak === 0) {
    graceUsedRecently = false;
  }

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    standardDaysCount,
    minimumDaysCount,
    partialDaysCount,
    totalActiveDays,
    graceUsedRecently,
  };
}

export interface MissedHabitItem {
  category: GrowthCategory;
  missedDays: number;
  evaluatedDays: number;
  completionRate: number;
}

export function computeMissedHabitAnalysis(
  todayStr: string,
  lookbackDays: number,
  data: ActivityDataset
): MissedHabitItem[] {
  const days = getLastNDays(todayStr, lookbackDays);
  const summaries = days.map((d) => computeDaySummary(d, data));
  const activeSummaries = summaries.filter((s) => s.hasAnyActivity);

  if (activeSummaries.length === 0) {
    return [];
  }

  return ALL_CATEGORIES.map((category) => {
    const metCount = activeSummaries.filter(
      (s) => s.categories[category].metMinimum || s.categories[category].metStandard
    ).length;
    const missedDays = activeSummaries.length - metCount;
    const completionRate = Math.round((metCount / activeSummaries.length) * 100);
    return {
      category,
      missedDays,
      evaluatedDays: activeSummaries.length,
      completionRate,
    };
  }).sort((a, b) => b.missedDays - a.missedDays);
}

export interface PersonalBestRecords {
  highestDisciplineScore: number;
  longestRunKm: number;
  longestDailyFocusMinutes: number;
  bestStreakDays: number;
  highestIeltsBand: number | null;
  largestDealNpr: number;
}

export function computePersonalBests(todayStr: string, data: ActivityDataset): PersonalBestRecords {
  const streaks = computeStreaks(todayStr, data);

  const activeDates = new Set<string>();
  data.fitnessLogs.forEach((l) => activeDates.add(l.date));
  data.englishLogs.forEach((l) => activeDates.add(l.date));
  data.codingLogs.forEach((l) => activeDates.add(l.date));
  data.salesActivities.forEach((l) => activeDates.add(l.date));
  data.disciplineLogs.forEach((l) => activeDates.add(l.date));
  data.focusSessions.forEach((l) => activeDates.add(l.date));

  let highestDisciplineScore = 0;
  let longestDailyFocusMinutes = 0;

  activeDates.forEach((d) => {
    const summary = computeDaySummary(d, data);
    if (summary.totalScore > highestDisciplineScore) highestDisciplineScore = summary.totalScore;
    if (summary.focusMinutes > longestDailyFocusMinutes)
      longestDailyFocusMinutes = summary.focusMinutes;
  });

  const longestRunKm = data.fitnessLogs
    .filter((f) => f.type === 'run')
    .reduce((max, f) => Math.max(max, f.distanceKm), 0);

  const highestIeltsBand =
    data.ieltsMocks && data.ieltsMocks.length > 0
      ? data.ieltsMocks.reduce((max, m) => Math.max(max, m.overall), 0)
      : null;

  const largestDealNpr = (data.salesLeads ?? [])
    .filter((l) => l.stage === 'paying_customer')
    .reduce((max, l) => Math.max(max, l.estimatedValueNpr), 0);

  return {
    highestDisciplineScore,
    longestRunKm,
    longestDailyFocusMinutes,
    bestStreakDays: streaks.bestStreak,
    highestIeltsBand,
    largestDealNpr,
  };
}
