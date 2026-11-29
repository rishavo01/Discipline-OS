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
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
import { CATEGORY_META, cn, formatMinutes, formatNPR } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, EmptyState } from '@/components/ui/primitives';
import { ConsistencyHeatmap } from '@/components/visuals/ConsistencyHeatmap';
import { CategoryIcon } from '@/components/visuals/CategoryIcon';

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
    const days = getLastNDays(today, settings.challengeLength === 7 ? 30 : settings.challengeLength);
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
          weight: m.weightKg,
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
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Insights &amp; Analytics</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Every metric below is calculated strictly from your real logged records.
          </p>
        </div>

        {/* Daily / Weekly / Monthly filter */}
        <div
          role="group"
          aria-label="Analytics timeframe"
          className="inline-flex rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-1"
        >
          {(
            [
              { id: 'daily', label: 'Daily (7d)' },
              { id: 'weekly', label: 'Weekly (30d)' },
              { id: 'monthly', label: 'Monthly (90d)' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRange(f.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                range === f.id
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      {/* Challenge Accountability & Streaks */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>Challenge &amp; Consistency System</CardTitle>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Day {Math.max(1, challengeDay)} of {settings.challengeLength}-day challenge ·{' '}
              {streaks.standardDaysCount} standard · {streaks.minimumDaysCount} minimum days
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {([7, 30, 90] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => setChallengeLength(len)}
                className={cn(
                  'h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors tabular-nums',
                  settings.challengeLength === len
                    ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)]/40 text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                )}
              >
                {len}d
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Flame className="h-3.5 w-3.5 text-[var(--cat-sales)]" />
                <span>Current / Best Streak</span>
              </div>
              <p className="mt-1.5 text-xl font-semibold tabular-nums">
                {streaks.currentStreak}d
                <span className="text-xs font-normal text-[var(--text-tertiary)]">
                  {' '}
                  / {streaks.bestStreak}d best
                </span>
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5">
              <span className="text-xs text-[var(--text-secondary)]">Weekly consistency</span>
              <p className="mt-1.5 text-xl font-semibold tabular-nums">{weeklyConsistencyPct}%</p>
              <p className="text-[11px] text-[var(--text-tertiary)]">Last 7 days qualified</p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5">
              <span className="text-xs text-[var(--text-secondary)]">Monthly completion</span>
              <p className="mt-1.5 text-xl font-semibold tabular-nums">
                {monthlyHabitCompletionPct}%
              </p>
              <p className="text-[11px] text-[var(--text-tertiary)]">Last 30 days qualified</p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5">
              <span className="text-xs text-[var(--text-secondary)]">Active days logged</span>
              <p className="mt-1.5 text-xl font-semibold tabular-nums">
                {streaks.totalActiveDays}
              </p>
              <p className="text-[11px] text-[var(--text-tertiary)]">
                {streaks.graceUsedRecently ? '1-day grace bridge active' : 'Never wiped by 1 miss'}
              </p>
            </div>
          </div>

          <ConsistencyHeatmap days={heatmapDays} />
        </CardContent>
      </Card>

      {/* Daily Discipline Score Trend */}
      <Card>
        <CardHeader>
          <CardTitle>Daily Discipline Score ({dayCount} Days)</CardTitle>
        </CardHeader>
        <CardContent>
          {!hasAnyScoreData ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="No discipline scores recorded yet"
              description="Complete tasks, log a workout, practice English, ship MeroPharma code, or check in screen time to build your real trendline."
            />
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scoreTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Score"
                    stroke="var(--accent-primary)"
                    strokeWidth={2.5}
                    fill="var(--accent-primary)"
                    fillOpacity={0.14}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* English & Coding Hours + Running & Weight */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>English &amp; Coding Hours</CardTitle>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              Eng {totalEnglishHours.toFixed(1)}h · Code {totalCodingHours.toFixed(1)}h
            </span>
          </CardHeader>
          <CardContent>
            {totalEnglishHours === 0 && totalCodingHours === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-5 w-5" />}
                title="No English or Coding hours yet"
                description="Log IELTS sessions, MeroPharma coding sprints, or Focus timer blocks to compare output hours."
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={studyCodingData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="englishHrs" name="English (h)" fill="var(--cat-english)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="codingHrs" name="Coding (h)" fill="var(--cat-coding)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Running Distance (km)</CardTitle>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {totalRunKm.toFixed(1)} km total
            </span>
          </CardHeader>
          <CardContent>
            {totalRunKm === 0 ? (
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title="No runs logged in this period"
                description="Log outdoor runs in the Body module to track mileage growth over time."
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={runningData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="km" name="Distance (km)" fill="var(--cat-body)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales Outreach &amp; Revenue</CardTitle>
            <span className="text-xs text-[var(--accent-primary)] font-medium tabular-nums">
              {formatNPR(closedRevenueNpr)} · {conversionRate}% conv.
            </span>
          </CardHeader>
          <CardContent>
            {totalOutreach === 0 ? (
              <EmptyState
                icon={<Briefcase className="h-5 w-5" />}
                title="No pharmacy outreach logged yet"
                description="Log calls, demos, and conversions in Sales to visualize outreach momentum and NPR revenue."
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={outreachData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="outreach" name="Contacts" fill="var(--cat-sales)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Instagram Reels Usage (min)</CardTitle>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              Limit {settings.dailyTargets.standard.screenTimeLimitMinutes}m/day
            </span>
          </CardHeader>
          <CardContent>
            {!hasSocialData ? (
              <EmptyState
                icon={<ShieldAlert className="h-5 w-5" />}
                title="No screen-time check-ins in this period"
                description="Enter your daily Instagram Reels minutes in Digital Discipline to track reduction."
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={socialData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="reels" name="Reels (min)" fill="var(--cat-discipline)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weight Trend */}
      <Card>
        <CardHeader>
          <CardTitle>Weight Trend</CardTitle>
          {settings.targetWeightKg && (
            <Badge tone="body">Target {settings.targetWeightKg} kg</Badge>
          )}
        </CardHeader>
        <CardContent>
          {weightData.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="No weight entries in this period"
              description="Record weight check-ins in Body & Fitness to chart your long-term trajectory."
            />
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={['auto', 'auto']} tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    name="Weight (kg)"
                    stroke="var(--cat-body)"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: 'var(--cat-body)' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Missed Habit Analysis + Personal Bests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Missed Habit Analysis</CardTitle>
          </CardHeader>
          <CardContent>
            {missedHabits.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Once you log at least one active day, Discipline OS will highlight which of your
                five pillars is missed most frequently.
              </p>
            ) : (
              <ul className="space-y-3">
                {missedHabits.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  return (
                    <li key={item.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium">
                          <CategoryIcon
                            category={item.category}
                            className={cn('h-3.5 w-3.5', meta.textClass)}
                          />
                          {meta.label}
                        </span>
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {item.completionRate}% hit · {item.missedDays} missed
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                        <div
                          className="h-full rounded-full origin-left"
                          style={{
                            backgroundColor: meta.accentVar,
                            transform: `scaleX(${item.completionRate / 100})`,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--accent-primary)]" />
              Personal Best Records
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-tertiary)]">Top Daily Score</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {personalBests.highestDisciplineScore}/100
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-tertiary)]">Best Streak</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {personalBests.bestStreakDays}d
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-tertiary)]">Longest Run</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {personalBests.longestRunKm.toFixed(1)} km
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-tertiary)]">Top Daily Focus</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {formatMinutes(personalBests.longestDailyFocusMinutes)}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-tertiary)]">Top IELTS Mock</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {personalBests.highestIeltsBand !== null
                    ? `Band ${personalBests.highestIeltsBand.toFixed(1)}`
                    : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-tertiary)]">Largest Deal</p>
                <p className="mt-1 text-sm font-semibold tabular-nums truncate">
                  {personalBests.largestDealNpr > 0
                    ? formatNPR(personalBests.largestDealNpr)
                    : '—'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
