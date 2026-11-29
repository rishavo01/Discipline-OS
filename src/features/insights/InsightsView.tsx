import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Briefcase,
  Flame,
  Scale,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type {
  AppSettings,
  BodyMetricEntry,
  ChallengeLength,
  CodingLog,
  DisciplineLog,
  EnglishLog,
  FitnessLog,
  FocusSession,
  SalesActivity,
  SalesLead,
} from '@/types/domain';
import { db } from '@/db/database';
import { formatShortDate, getChallengeDay, getLastNDays } from '@/lib/dates';
import {
  computeDaySummary,
  computeMissedHabitAnalysis,
  computePersonalBests,
  computeStreaks,
  type ActivityDataset,
} from '@/lib/scoring';
import { ALL_CATEGORIES, CATEGORY_META, cn, formatMinutes, formatNPR } from '@/lib/utils';
import { BentoCard } from '@/components/premium/BentoCard';
import { MetricCard } from '@/components/premium/MetricCard';
import { WeeklyHeatmap } from '@/components/premium/WeeklyHeatmap';
import { ActivityChart } from '@/components/premium/ActivityChart';
import { ProgressRing } from '@/components/premium/ProgressRing';
import { SegmentedControl } from '@/components/premium/SegmentedControl';
import { EmptyState } from '@/components/premium/EmptyState';

interface InsightsViewProps {
  today: string;
  settings: AppSettings;
  dataset: ActivityDataset;
  fitnessLogs: FitnessLog[];
  bodyMetrics: BodyMetricEntry[];
  englishLogs: EnglishLog[];
  codingLogs: CodingLog[];
  focusSessions: FocusSession[];
  salesLeads: SalesLead[];
  salesActivities: SalesActivity[];
  disciplineLogs: DisciplineLog[];
}

type RangeFilter = 'daily' | 'weekly' | 'monthly';

export function InsightsView({
  today,
  settings,
  dataset,
  fitnessLogs,
  bodyMetrics,
  englishLogs,
  codingLogs,
  focusSessions,
  salesLeads,
  salesActivities,
  disciplineLogs,
}: InsightsViewProps) {
  const [range, setRange] = useState<RangeFilter>('weekly');

  const dayCount = range === 'daily' ? 7 : range === 'weekly' ? 30 : 90;
  const dateRange = useMemo(() => getLastNDays(today, dayCount), [today, dayCount]);

  const summaries = useMemo(
    () => dateRange.map((d) => computeDaySummary(d, dataset)),
    [dateRange, dataset]
  );

  const heatmapDays = useMemo(() => {
    const days = getLastNDays(
      today,
      settings.challengeLength === 7 ? 30 : settings.challengeLength
    );
    return days.map((d) => computeDaySummary(d, dataset));
  }, [today, settings.challengeLength, dataset]);

  const streaks = useMemo(() => computeStreaks(today, dataset), [today, dataset]);
  const missedHabits = useMemo(
    () => computeMissedHabitAnalysis(today, dayCount, dataset),
    [today, dayCount, dataset]
  );
  const personalBests = useMemo(
    () => computePersonalBests(today, dataset),
    [today, dataset]
  );

  const challengeDay = getChallengeDay(settings.challengeStartDate, today);

  const last7Summaries = useMemo(
    () => getLastNDays(today, 7).map((d) => computeDaySummary(d, dataset)),
    [today, dataset]
  );
  const weeklyConsistencyPct = Math.round(
    (last7Summaries.filter((s) => s.status === 'standard' || s.status === 'minimum').length /
      7) *
      100
  );

  const last30Summaries = useMemo(
    () => getLastNDays(today, 30).map((d) => computeDaySummary(d, dataset)),
    [today, dataset]
  );
  const monthlyHabitCompletionPct = Math.round(
    (last30Summaries.filter((s) => s.status === 'standard' || s.status === 'minimum').length /
      30) *
      100
  );

  const rangeDateSet = useMemo(() => new Set(dateRange), [dateRange]);

  const scoreTrendData = useMemo(
    () =>
      summaries.map((s) => ({
        date: formatShortDate(s.date),
        score: s.totalScore,
      })),
    [summaries]
  );
  const hasAnyScoreData = summaries.some((s) => s.hasAnyActivity);

  const categoryCompletionRates = useMemo(() => {
    const activeDays = summaries.filter((s) => s.hasAnyActivity);
    return ALL_CATEGORIES.map((cat) => {
      const hit = activeDays.filter(
        (s) => s.categories[cat].metStandard || s.categories[cat].metMinimum
      ).length;
      const pct = activeDays.length > 0 ? Math.round((hit / activeDays.length) * 100) : 0;
      return { cat, pct, hit, total: activeDays.length };
    });
  }, [summaries]);

  const studyCodingData = useMemo(
    () =>
      dateRange.map((d) => {
        const engMin =
          englishLogs.filter((l) => l.date === d).reduce((a, b) => a + b.durationMinutes, 0) +
          focusSessions
            .filter((f) => f.date === d && f.category === 'english')
            .reduce((a, b) => a + b.actualMinutes, 0);
        const codMin =
          codingLogs.filter((l) => l.date === d).reduce((a, b) => a + b.durationMinutes, 0) +
          focusSessions
            .filter((f) => f.date === d && f.category === 'coding')
            .reduce((a, b) => a + b.actualMinutes, 0);
        return {
          date: formatShortDate(d),
          englishHrs: Number((engMin / 60).toFixed(2)),
          codingHrs: Number((codMin / 60).toFixed(2)),
        };
      }),
    [dateRange, englishLogs, codingLogs, focusSessions]
  );

  const totalEnglishHours = studyCodingData.reduce((a, b) => a + b.englishHrs, 0);
  const totalCodingHours = studyCodingData.reduce((a, b) => a + b.codingHrs, 0);

  const runningData = useMemo(
    () =>
      dateRange.map((d) => ({
        date: formatShortDate(d),
        km: Number(
          fitnessLogs
            .filter((f) => f.date === d && f.type === 'run')
            .reduce((a, b) => a + b.distanceKm, 0)
            .toFixed(2)
        ),
      })),
    [dateRange, fitnessLogs]
  );
  const totalRunKm = runningData.reduce((a, b) => a + b.km, 0);

  const weightData = useMemo(
    () =>
      [...bodyMetrics]
        .filter((m) => m.weightKg !== null && rangeDateSet.has(m.date))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => ({
          date: formatShortDate(m.date),
          weight: m.weightKg as number,
        })),
    [bodyMetrics, rangeDateSet]
  );

  const outreachData = useMemo(
    () =>
      dateRange.map((d) => ({
        date: formatShortDate(d),
        outreach: salesActivities.filter((a) => a.date === d).length,
      })),
    [dateRange, salesActivities]
  );
  const totalOutreach = outreachData.reduce((a, b) => a + b.outreach, 0);

  const payingCustomers = salesLeads.filter((l) => l.stage === 'paying_customer');
  const closedRevenueNpr = payingCustomers.reduce((a, l) => a + l.estimatedValueNpr, 0);
  const conversionRate =
    salesLeads.length > 0 ? Math.round((payingCustomers.length / salesLeads.length) * 100) : 0;

  const socialData = useMemo(
    () =>
      dateRange.map((d) => {
        const log = disciplineLogs.find((l) => l.date === d);
        return {
          date: formatShortDate(d),
          reels: log?.reelsMinutes ?? 0,
        };
      }),
    [dateRange, disciplineLogs]
  );
  const hasSocialData = disciplineLogs.some(
    (l) => rangeDateSet.has(l.date) && l.reelsMinutes !== null
  );

  const setChallengeLength = async (len: ChallengeLength) => {
    await db.settings.update('app-settings', { challengeLength: len });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] leading-tight">
            Insights &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Real performance metrics calculated directly from your logged history.
          </p>
        </div>

        <SegmentedControl<RangeFilter>
          ariaLabel="Analytics timeframe"
          value={range}
          onChange={setRange}
          options={[
            { id: 'daily', label: '7 Days' },
            { id: 'weekly', label: '30 Days' },
            { id: 'monthly', label: '90 Days' },
          ]}
        />
      </header>

      {/* Top Editorial Bento Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard
          tone="body"
          label="Current Streak"
          value={`${streaks.currentStreak}d`}
          sublabel={`Best ${streaks.bestStreak}d · ${streaks.standardDaysCount} standard`}
          icon={<Flame className="h-4 w-4" />}
        />
        <MetricCard
          tone="english"
          label="Weekly Consistency"
          value={`${weeklyConsistencyPct}%`}
          sublabel="Last 7 days qualified"
        />
        <MetricCard
          tone="coding"
          label="30-Day Completion"
          value={`${monthlyHabitCompletionPct}%`}
          sublabel={`${streaks.totalActiveDays} active days`}
        />
        <MetricCard
          tone="sales"
          label="Closed Revenue"
          value={formatNPR(closedRevenueNpr)}
          sublabel={`${payingCustomers.length} paying · ${conversionRate}% conv.`}
        />
      </div>

      {/* Consistency Heatmap + Challenge Mode */}
      <BentoCard tone="neutral" className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
              Consistency Heatmap
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Day {Math.max(1, challengeDay)} of {settings.challengeLength}-day challenge ·{' '}
              {streaks.minimumDaysCount} minimum days protected
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {([7, 30, 90] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => setChallengeLength(len)}
                className={cn(
                  'h-9 px-3.5 rounded-full text-xs font-bold border transition-colors tabular-nums',
                  settings.challengeLength === len
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                )}
              >
                {len}d
              </button>
            ))}
          </div>
        </div>

        <WeeklyHeatmap days={heatmapDays} />
      </BentoCard>

      {/* Category-Specific Circular Progress Rings */}
      <BentoCard tone="neutral" className="p-6 space-y-4">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
          Pillar Reliability ({dayCount}d)
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {categoryCompletionRates.map(({ cat, pct, hit, total }) => (
            <div
              key={cat}
              className="rounded-3xl bg-[var(--bg-surface-elevated)] p-4 flex flex-col items-center text-center gap-2.5"
            >
              <ProgressRing value={pct} size={74} strokeWidth={7} gradient>
                <span className="font-display text-sm font-extrabold tabular-nums">{pct}%</span>
              </ProgressRing>
              <div>
                <p className="font-display text-sm font-bold">{CATEGORY_META[cat].shortLabel}</p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {hit}/{total} active days
                </p>
              </div>
            </div>
          ))}
        </div>
      </BentoCard>

      {/* Discipline Score Trend */}
      <BentoCard tone="neutral" className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
            Discipline Score Trend
          </h2>
          <span className="text-xs font-semibold text-[var(--text-secondary)]">0–100 scale</span>
        </div>
        {!hasAnyScoreData ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Start logging to unlock your score curve"
            description="Complete a focus session, workout, English drill, or pharmacy call to plot real daily scores."
          />
        ) : (
          <ActivityChart
            data={scoreTrendData}
            xKey="date"
            variant="area"
            yDomain={[0, 100]}
            series={[{ dataKey: 'score', name: 'Discipline Score', color: 'var(--accent-primary)' }]}
          />
        )}
      </BentoCard>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <BentoCard tone="neutral" className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">English &amp; Coding Hours</h2>
            <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {totalEnglishHours.toFixed(1)}h · {totalCodingHours.toFixed(1)}h
            </span>
          </div>
          {totalEnglishHours === 0 && totalCodingHours === 0 ? (
            <EmptyState
              icon={<TrendingUp className="h-5 w-5" />}
              title="No English or Coding hours yet"
              description="Log IELTS practice or MeroPharma coding sprints to compare deep work."
            />
          ) : (
            <ActivityChart
              data={studyCodingData}
              xKey="date"
              variant="bar"
              series={[
                { dataKey: 'englishHrs', name: 'English (h)', color: 'var(--cat-english)' },
                { dataKey: 'codingHrs', name: 'Coding (h)', color: 'var(--cat-coding)' },
              ]}
            />
          )}
        </BentoCard>

        <BentoCard tone="neutral" className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">Running Distance</h2>
            <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {totalRunKm.toFixed(1)} km
            </span>
          </div>
          {totalRunKm === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No runs logged yet"
              description="Record outdoor runs in Body to visualize your distance progression."
            />
          ) : (
            <ActivityChart
              data={runningData}
              xKey="date"
              variant="bar"
              series={[{ dataKey: 'km', name: 'Distance (km)', color: 'var(--cat-body)' }]}
            />
          )}
        </BentoCard>

        <BentoCard tone="neutral" className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">Pharmacy Outreach</h2>
            <span className="text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
              {totalOutreach} touches
            </span>
          </div>
          {totalOutreach === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-5 w-5" />}
              title="No outreach logged yet"
              description="Contact pharmacy owners in Sales CRM to track pipeline momentum."
            />
          ) : (
            <ActivityChart
              data={outreachData}
              xKey="date"
              variant="bar"
              series={[{ dataKey: 'outreach', name: 'Contacts', color: 'var(--cat-sales)' }]}
            />
          )}
        </BentoCard>

        <BentoCard tone="neutral" className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">Instagram Reels Usage</h2>
            <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              Limit {settings.dailyTargets.standard.screenTimeLimitMinutes}m/day
            </span>
          </div>
          {!hasSocialData ? (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="No Reels check-ins logged"
              description="Log daily screen-time minutes in Digital Discipline to track reduction."
            />
          ) : (
            <ActivityChart
              data={socialData}
              xKey="date"
              variant="bar"
              series={[{ dataKey: 'reels', name: 'Reels (min)', color: 'var(--cat-discipline)' }]}
            />
          )}
        </BentoCard>
      </div>

      {/* Weight Trend + Personal Bests + Missed Habits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <BentoCard tone="neutral" className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold">Weight Trajectory</h2>
            {settings.targetWeightKg && (
              <span className="text-xs font-bold text-[var(--accent-primary)]">
                Target {settings.targetWeightKg} kg
              </span>
            )}
          </div>
          {weightData.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="No weight entries yet"
              description="Record weight check-ins in Body to track long-term progress."
            />
          ) : (
            <ActivityChart
              data={weightData}
              xKey="date"
              variant="line"
              series={[{ dataKey: 'weight', name: 'Weight (kg)', color: 'var(--cat-body)' }]}
            />
          )}
        </BentoCard>

        <BentoCard tone="neutral" className="lg:col-span-6 p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[var(--accent-primary)]" />
            <h2 className="font-display text-lg font-extrabold">Personal Bests</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Top Score', val: `${personalBests.highestDisciplineScore}/100` },
              { label: 'Best Streak', val: `${personalBests.bestStreakDays}d` },
              { label: 'Longest Run', val: `${personalBests.longestRunKm.toFixed(1)} km` },
              { label: 'Top Focus', val: formatMinutes(personalBests.longestDailyFocusMinutes) },
              {
                label: 'Top IELTS',
                val:
                  personalBests.highestIeltsBand !== null
                    ? `Band ${personalBests.highestIeltsBand.toFixed(1)}`
                    : '—',
              },
              {
                label: 'Top Deal',
                val:
                  personalBests.largestDealNpr > 0
                    ? formatNPR(personalBests.largestDealNpr)
                    : '—',
              },
            ].map((rec) => (
              <div
                key={rec.label}
                className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5"
              >
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">{rec.label}</p>
                <p className="mt-1 font-display text-base font-extrabold tabular-nums truncate">
                  {rec.val}
                </p>
              </div>
            ))}
          </div>

          {missedHabits.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
              <p className="text-xs font-bold text-[var(--text-secondary)]">
                Most Missed Pillars ({dayCount}d)
              </p>
              {missedHabits.slice(0, 3).map((item) => (
                <div key={item.category} className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{CATEGORY_META[item.category].label}</span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {item.completionRate}% hit · {item.missedDays} missed
                  </span>
                </div>
              ))}
            </div>
          )}
        </BentoCard>
      </div>
    </div>
  );
}
