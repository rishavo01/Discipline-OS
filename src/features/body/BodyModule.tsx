import { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Droplets,
  Dumbbell,
  Footprints,
  Moon,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import {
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
  FitnessActivityType,
  FitnessLog,
} from '@/types/domain';
import { db } from '@/db/database';
import { formatShortDate, getLastNDays, getWeekdayIndex } from '@/lib/dates';
import { BEGINNER_RUNNING_PLAN, HOME_BODYWEIGHT_WORKOUTS } from '@/lib/presets';
import { cn, createId } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';

interface BodyModuleProps {
  today: string;
  settings: AppSettings;
  fitnessLogs: FitnessLog[];
  bodyMetrics: BodyMetricEntry[];
}

export function BodyModule({
  today,
  settings,
  fitnessLogs,
  bodyMetrics,
}: BodyModuleProps) {
  const [activityType, setActivityType] = useState<FitnessActivityType>('run');
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [distanceKm, setDistanceKm] = useState('3.0');
  const [notes, setNotes] = useState('');

  const todayMetric = useMemo(
    () => bodyMetrics.find((m) => m.date === today),
    [bodyMetrics, today]
  );

  const [weightInput, setWeightInput] = useState(
    todayMetric?.weightKg !== null && todayMetric?.weightKg !== undefined
      ? String(todayMetric.weightKg)
      : ''
  );
  const [sleepInput, setSleepInput] = useState(
    todayMetric?.sleepHours !== null && todayMetric?.sleepHours !== undefined
      ? String(todayMetric.sleepHours)
      : ''
  );
  const [targetWeightInput, setTargetWeightInput] = useState(
    settings.targetWeightKg !== null ? String(settings.targetWeightKg) : ''
  );
  const [activeGuide, setActiveGuide] = useState<'workouts' | 'running' | 'schedule'>('workouts');

  const todayWeekday = getWeekdayIndex(today);
  const todayScheduleSlot = settings.weeklyWorkoutSchedule.find(
    (s) => s.dayIndex === todayWeekday
  );

  const upsertTodayMetric = async (patch: Partial<BodyMetricEntry>) => {
    const existing = await db.bodyMetrics.get(today);
    await db.bodyMetrics.put({
      id: today,
      date: today,
      weightKg: existing?.weightKg ?? null,
      waterMl: existing?.waterMl ?? 0,
      sleepHours: existing?.sleepHours ?? null,
      notes: existing?.notes ?? '',
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddWater = async (deltaMl: number) => {
    const next = Math.max(0, (todayMetric?.waterMl ?? 0) + deltaMl);
    await upsertTodayMetric({ waterMl: next });
  };

  const handleSaveMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = weightInput.trim() ? Number(weightInput) : null;
    const s = sleepInput.trim() ? Number(sleepInput) : null;
    const tw = targetWeightInput.trim() ? Number(targetWeightInput) : null;

    await upsertTodayMetric({
      weightKg: w !== null && Number.isFinite(w) && w > 20 && w < 300 ? w : todayMetric?.weightKg ?? null,
      sleepHours: s !== null && Number.isFinite(s) && s >= 0 && s <= 24 ? s : todayMetric?.sleepHours ?? null,
    });

    if (tw !== null && Number.isFinite(tw) && tw > 20 && tw < 300) {
      await db.settings.update('app-settings', { targetWeightKg: tw });
    }
  };

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    const dur = activityType === 'rest' ? 0 : Math.max(1, Number(durationMinutes) || 0);
    const dist = activityType === 'run' || activityType === 'walk' ? Math.max(0, Number(distanceKm) || 0) : 0;

    const defaultTitles: Record<FitnessActivityType, string> = {
      run: 'Outdoor Run',
      walk: 'Brisk Walk',
      bodyweight: 'Home Bodyweight Session',
      rest: 'Scheduled Rest & Recovery',
    };

    await db.fitnessLogs.put({
      id: createId('fit'),
      date: today,
      type: activityType,
      title: title.trim() || defaultTitles[activityType],
      durationMinutes: dur,
      distanceKm: dist,
      exercisesCompleted: [],
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });

    setTitle('');
    setNotes('');
  };

  const quickLogBodyweight = async (workoutName: string, minutes: number, exercises: string[]) => {
    await db.fitnessLogs.put({
      id: createId('fit'),
      date: today,
      type: 'bodyweight',
      title: workoutName,
      durationMinutes: minutes,
      distanceKm: 0,
      exercisesCompleted: exercises,
      notes: 'Completed from home workout library',
      createdAt: new Date().toISOString(),
    });
  };

  const toggleScheduleRestDay = async (dayIndex: number) => {
    const updated = settings.weeklyWorkoutSchedule.map((slot) =>
      slot.dayIndex === dayIndex
        ? {
            ...slot,
            isRestDay: !slot.isRestDay,
            focus: !slot.isRestDay ? 'Rest & recovery (protected)' : 'Outdoor run or home workout',
          }
        : slot
    );
    await db.settings.update('app-settings', { weeklyWorkoutSchedule: updated });
  };

  const last14Days = useMemo(() => getLastNDays(today, 14), [today]);

  const activityChartData = useMemo(
    () =>
      last14Days.map((d) => {
        const dayLogs = fitnessLogs.filter((l) => l.date === d);
        return {
          date: formatShortDate(d),
          minutes: dayLogs.reduce((acc, l) => acc + l.durationMinutes, 0),
          km: Number(dayLogs.reduce((acc, l) => acc + l.distanceKm, 0).toFixed(2)),
        };
      }),
    [last14Days, fitnessLogs]
  );

  const weightChartData = useMemo(
    () =>
      [...bodyMetrics]
        .filter((m) => m.weightKg !== null)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-20)
        .map((m) => ({
          date: formatShortDate(m.date),
          weight: m.weightKg,
        })),
    [bodyMetrics]
  );

  const latestWeight = useMemo(() => {
    const sorted = [...bodyMetrics]
      .filter((m) => m.weightKg !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0]?.weightKg ?? null;
  }, [bodyMetrics]);

  const weeklyDistanceKm = useMemo(() => {
    const last7 = new Set(getLastNDays(today, 7));
    return fitnessLogs
      .filter((l) => last7.has(l.date))
      .reduce((acc, l) => acc + l.distanceKm, 0);
  }, [fitnessLogs, today]);

  const weeklyMinutes = useMemo(() => {
    const last7 = new Set(getLastNDays(today, 7));
    return fitnessLogs
      .filter((l) => last7.has(l.date))
      .reduce((acc, l) => acc + l.durationMinutes, 0);
  }, [fitnessLogs, today]);

  const recentLogs = useMemo(
    () => [...fitnessLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12),
    [fitnessLogs]
  );

  const waterMl = todayMetric?.waterMl ?? 0;
  const waterPct = Math.min(100, Math.round((waterMl / settings.dailyWaterGoalMl) * 100));

  return (
    <div className="space-y-5">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Footprints className="h-3.5 w-3.5 text-[var(--cat-body)]" />
            <span>7-day distance</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {weeklyDistanceKm.toFixed(1)} <span className="text-xs font-normal text-[var(--text-tertiary)]">km</span>
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Activity className="h-3.5 w-3.5 text-[var(--cat-body)]" />
            <span>7-day movement</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {weeklyMinutes} <span className="text-xs font-normal text-[var(--text-tertiary)]">min</span>
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Scale className="h-3.5 w-3.5 text-[var(--cat-body)]" />
            <span>Weight / Target</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {latestWeight !== null ? `${latestWeight}` : '—'}
            <span className="text-xs font-normal text-[var(--text-tertiary)]">
              {settings.targetWeightKg ? ` / ${settings.targetWeightKg} kg` : ' kg'}
            </span>
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Moon className="h-3.5 w-3.5 text-[var(--cat-body)]" />
            <span>Today&apos;s plan</span>
          </div>
          <p className="mt-1.5 text-sm font-semibold truncate">
            {todayScheduleSlot?.isRestDay ? 'Protected Rest Day' : todayScheduleSlot?.focus ?? 'Active Day'}
          </p>
        </Card>
      </div>

      {/* Log Workout + Daily Vitals (Water, Weight, Sleep) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Log Outdoor or Home Session</CardTitle>
            {todayScheduleSlot?.isRestDay && <Badge tone="body">Rest day protected</Badge>}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogActivity} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'run', label: 'Run' },
                    { id: 'walk', label: 'Walk' },
                    { id: 'bodyweight', label: 'Bodyweight' },
                    { id: 'rest', label: 'Rest Day' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivityType(item.id)}
                    className={cn(
                      'h-10 rounded-xl border text-xs font-medium transition-colors',
                      activityType === item.id
                        ? 'bg-[var(--cat-body-soft)] border-[var(--cat-body)]/40 text-[var(--cat-body)]'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {activityType === 'rest' ? (
                <p className="rounded-xl bg-[var(--bg-surface-elevated)] p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  Rest days are part of sustainable physical fitness and never reduce your streak
                  or discipline score. Log recovery notes below if desired.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1">
                    <Label htmlFor="fit-dur">Duration (min)</Label>
                    <Input
                      id="fit-dur"
                      type="number"
                      min={1}
                      max={300}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                    />
                  </div>
                  {(activityType === 'run' || activityType === 'walk') && (
                    <div className="sm:col-span-1">
                      <Label htmlFor="fit-dist">Distance (km)</Label>
                      <Input
                        id="fit-dist"
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        value={distanceKm}
                        onChange={(e) => setDistanceKm(e.target.value)}
                      />
                    </div>
                  )}
                  <div className={activityType === 'bodyweight' ? 'sm:col-span-2' : 'sm:col-span-1'}>
                    <Label htmlFor="fit-title">Session name</Label>
                    <Input
                      id="fit-title"
                      placeholder={
                        activityType === 'run'
                          ? 'Morning jog'
                          : activityType === 'walk'
                            ? 'Evening walk'
                            : 'Push-ups & squats'
                      }
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div>
                <Label htmlFor="fit-notes">Notes (pace, energy, soreness)</Label>
                <Textarea
                  id="fit-notes"
                  className="min-h-[68px]"
                  placeholder="Optional session notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full sm:w-auto">
                <Plus className="h-4 w-4" />
                {activityType === 'rest' ? 'Log Rest & Recovery' : 'Save Workout'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Water, Weight & Sleep */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Daily Vitals</CardTitle>
            <Badge tone="body">{waterPct}% hydration</Badge>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Water Intake */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <Droplets className="h-3.5 w-3.5 text-[var(--cat-english)]" />
                  Water intake
                </span>
                <span className="tabular-nums text-[var(--text-secondary)]">
                  {waterMl} / {settings.dailyWaterGoalMl} ml
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--cat-english)] transition-[transform] duration-300 origin-left"
                  style={{ transform: `scaleX(${waterPct / 100})` }}
                />
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => handleAddWater(250)}>
                  +250 ml
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleAddWater(500)}>
                  +500 ml
                </Button>
                {waterMl > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => handleAddWater(-250)}>
                    -250
                  </Button>
                )}
              </div>
            </div>

            {/* Weight & Sleep form */}
            <form onSubmit={handleSaveMetrics} className="space-y-3 pt-3 border-t border-[var(--border-hairline)]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="body-weight">Weight (kg)</Label>
                  <Input
                    id="body-weight"
                    type="number"
                    step="0.1"
                    placeholder="e.g. 72.5"
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="target-weight">Target (kg)</Label>
                  <Input
                    id="target-weight"
                    type="number"
                    step="0.1"
                    placeholder="e.g. 68.0"
                    value={targetWeightInput}
                    onChange={(e) => setTargetWeightInput(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="body-sleep">
                  Sleep last night (hours · goal {settings.dailySleepGoalHours}h)
                </Label>
                <Input
                  id="body-sleep"
                  type="number"
                  step="0.5"
                  min={0}
                  max={18}
                  placeholder="e.g. 7.5"
                  value={sleepInput}
                  onChange={(e) => setSleepInput(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full">
                <Check className="h-4 w-4" />
                Save Vitals
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Equipment-Free Workouts, Beginner Running Plan & Weekly Schedule */}
      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>Training Plans &amp; Weekly Schedule</CardTitle>
          <div className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface-elevated)] p-1">
            {(
              [
                { id: 'workouts', label: 'Home Workouts' },
                { id: 'running', label: 'Running Plan' },
                { id: 'schedule', label: 'Weekly Schedule' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveGuide(tab.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  activeGuide === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {activeGuide === 'workouts' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {HOME_BODYWEIGHT_WORKOUTS.map((workout) => (
                <div
                  key={workout.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{workout.name}</p>
                      <Badge tone="body">{workout.durationMinutes}m</Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                      {workout.level} · No equipment required
                    </p>
                    <ul className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                      {workout.exercises.map((ex) => (
                        <li key={ex}>• {ex}</li>
                      ))}
                    </ul>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      quickLogBodyweight(workout.name, workout.durationMinutes, workout.exercises)
                    }
                  >
                    <Dumbbell className="h-3.5 w-3.5" />
                    Log completed ({workout.durationMinutes}m)
                  </Button>
                </div>
              ))}
            </div>
          )}

          {activeGuide === 'running' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {BEGINNER_RUNNING_PLAN.map((wk) => (
                <div
                  key={wk.week}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">
                      Week {wk.week}: {wk.title}
                    </p>
                    <Badge tone="body">3 runs/wk</Badge>
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-primary)] leading-relaxed">
                    {wk.sessions}
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--text-tertiary)]">{wk.goal}</p>
                </div>
              ))}
            </div>
          )}

          {activeGuide === 'schedule' && (
            <div className="space-y-2.5">
              <p className="text-xs text-[var(--text-secondary)]">
                Toggle scheduled rest days anytime. Rest days receive full recovery credit so
                healthy rest never breaks your consistency streak.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
                {settings.weeklyWorkoutSchedule.map((day) => {
                  const isToday = day.dayIndex === todayWeekday;
                  return (
                    <button
                      key={day.dayIndex}
                      type="button"
                      onClick={() => toggleScheduleRestDay(day.dayIndex)}
                      className={cn(
                        'rounded-2xl border p-3 text-left transition-colors',
                        isToday
                          ? 'border-[var(--cat-body)] bg-[var(--cat-body-soft)]/50'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)]'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{day.label}</span>
                        <span
                          className={cn(
                            'text-[10px] font-medium px-1.5 py-0.5 rounded-full',
                            day.isRestDay
                              ? 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                              : 'bg-[var(--cat-body-soft)] text-[var(--cat-body)]'
                          )}
                        >
                          {day.isRestDay ? 'Rest' : 'Train'}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-[var(--text-secondary)] leading-snug">
                        {day.focus}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Fitness Progress Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>14-Day Movement Minutes</CardTitle>
          </CardHeader>
          <CardContent>
            {fitnessLogs.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title="No movement logged yet"
                description="Log a run, walk, or bodyweight session to plot your real fitness momentum."
              />
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="minutes" name="Minutes" fill="var(--cat-body)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Weight Trend (kg)</CardTitle>
          </CardHeader>
          <CardContent>
            {weightChartData.length === 0 ? (
              <EmptyState
                icon={<Scale className="h-5 w-5" />}
                title="No weight entries yet"
                description="Record your morning weight in Daily Vitals to visualize real progress toward your target weight."
              />
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weightChartData}>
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
      </div>

      {/* Recent Logs */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Fitness Sessions</CardTitle>
          <Badge tone="neutral">{fitnessLogs.length} total</Badge>
        </CardHeader>
        <CardContent>
          {recentLogs.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Your logged runs, walks, bodyweight circuits, and rest days will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {recentLogs.map((log) => (
                <li key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{log.title}</p>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {formatShortDate(log.date)}
                      {log.durationMinutes > 0 ? ` · ${log.durationMinutes} min` : ''}
                      {log.distanceKm > 0 ? ` · ${log.distanceKm} km` : ''}
                      {log.notes ? ` · ${log.notes}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${log.title}`}
                    onClick={() => db.fitnessLogs.delete(log.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)] hover:bg-[var(--cat-discipline-soft)] transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
