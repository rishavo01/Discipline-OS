import { useMemo, useState } from 'react';
import {
  Check,
  Info,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Timer,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppSettings, DisciplineLog, FocusSession } from '@/types/domain';
import { db } from '@/db/database';
import { formatShortDate, getCurrentTimeHHMM, getLastNDays } from '@/lib/dates';
import { COMMON_SCROLLING_TRIGGERS, REELS_REPLACEMENT_ACTIVITIES } from '@/lib/presets';
import { cn, createId } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';

interface DisciplineModuleProps {
  today: string;
  settings: AppSettings;
  disciplineLogs: DisciplineLog[];
  focusSessions: FocusSession[];
  onStartFocus: () => void;
}

export function DisciplineModule({
  today,
  settings,
  disciplineLogs,
  focusSessions,
  onStartFocus,
}: DisciplineModuleProps) {
  const todayLog = useMemo(
    () => disciplineLogs.find((d) => d.date === today),
    [disciplineLogs, today]
  );

  const defaultLimit = settings.dailyTargets.standard.screenTimeLimitMinutes;
  const [reelsDraft, setReelsDraft] = useState<string | null>(null);
  const [limitDraft, setLimitDraft] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const reelsInput =
    reelsDraft ??
    (todayLog && todayLog.reelsMinutes !== null ? String(todayLog.reelsMinutes) : '');
  const limitInput = limitDraft ?? String(todayLog?.limitMinutes ?? defaultLimit);

  // Distraction trigger form
  const [trigger, setTrigger] = useState('');
  const [minutesLost, setMinutesLost] = useState('10');
  const [replacementUsed, setReplacementUsed] = useState('');

  const upsertTodayDiscipline = async (patch: Partial<DisciplineLog>) => {
    const existing = await db.disciplineLogs.get(today);
    await db.disciplineLogs.put({
      id: today,
      date: today,
      reelsMinutes: existing?.reelsMinutes ?? null,
      limitMinutes: existing?.limitMinutes ?? defaultLimit,
      urgesResisted: existing?.urgesResisted ?? 0,
      distractions: existing?.distractions ?? [],
      notes: existing?.notes ?? '',
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveScreenTime = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(0, Number(reelsInput) || 0);
    const lim = Math.max(0, Number(limitInput) || defaultLimit);
    await upsertTodayDiscipline({ reelsMinutes: mins, limitMinutes: lim });
    if (lim !== defaultLimit) {
      await db.settings.update('app-settings', {
        dailyTargets: {
          ...settings.dailyTargets,
          standard: {
            ...settings.dailyTargets.standard,
            screenTimeLimitMinutes: lim,
          },
        },
      });
    }
    setSavedFlag(true);
    setReelsDraft(null);
    setLimitDraft(null);
    window.setTimeout(() => setSavedFlag(false), 2000);
  };

  const handleResistUrge = async () => {
    const next = (todayLog?.urgesResisted ?? 0) + 1;
    await upsertTodayDiscipline({ urgesResisted: next });
  };

  const handleLogDistraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trigger.trim()) return;
    const event = {
      id: createId('dist'),
      time: getCurrentTimeHHMM(settings.timezone),
      trigger: trigger.trim(),
      minutesLost: Math.max(0, Number(minutesLost) || 0),
      replacementUsed: replacementUsed.trim(),
    };
    await upsertTodayDiscipline({
      distractions: [event, ...(todayLog?.distractions ?? [])],
    });
    setTrigger('');
    setReplacementUsed('');
  };

  const removeDistraction = async (id: string) => {
    if (!todayLog) return;
    await upsertTodayDiscipline({
      distractions: todayLog.distractions.filter((d) => d.id !== id),
    });
  };

  const last7Days = useMemo(() => getLastNDays(today, 7), [today]);

  const weeklyChartData = useMemo(
    () =>
      last7Days.map((d) => {
        const log = disciplineLogs.find((l) => l.date === d);
        return {
          date: formatShortDate(d),
          reels: log?.reelsMinutes ?? 0,
          limit: log?.limitMinutes ?? defaultLimit,
        };
      }),
    [last7Days, disciplineLogs, defaultLimit]
  );

  const challengeStats = useMemo(() => {
    const checkedIn = disciplineLogs.filter((l) => l.reelsMinutes !== null);
    const withinLimit = checkedIn.filter(
      (l) => (l.reelsMinutes ?? 0) <= l.limitMinutes
    ).length;
    const totalUrges = disciplineLogs.reduce((acc, l) => acc + l.urgesResisted, 0);
    return { checkedInCount: checkedIn.length, withinLimit, totalUrges };
  }, [disciplineLogs]);

  const distractionFreeFocusCount = useMemo(
    () => focusSessions.filter((s) => s.distractionFree && s.completed).length,
    [focusSessions]
  );

  const todayWithinLimit =
    todayLog &&
    todayLog.reelsMinutes !== null &&
    todayLog.reelsMinutes <= todayLog.limitMinutes;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Smartphone className="h-3.5 w-3.5 text-[var(--cat-discipline)]" />
            <span>Today&apos;s Reels</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {todayLog && todayLog.reelsMinutes !== null ? `${todayLog.reelsMinutes}m` : 'Not logged'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-tertiary)] tabular-nums">
            Daily limit: {todayLog?.limitMinutes ?? defaultLimit}m
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Urges resisted</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {todayLog?.urgesResisted ?? 0}
            <span className="text-xs font-normal text-[var(--text-tertiary)]">
              {' '}
              today ({challengeStats.totalUrges} total)
            </span>
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Zap className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Reduction challenge</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {challengeStats.withinLimit}
            <span className="text-xs font-normal text-[var(--text-tertiary)]">
              /{challengeStats.checkedInCount} days on target
            </span>
          </p>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Timer className="h-3.5 w-3.5 text-[var(--cat-coding)]" />
            <span>Clean focus blocks</span>
          </div>
          <div className="flex items-end justify-between gap-2 mt-1.5">
            <p className="text-2xl font-semibold tabular-nums">{distractionFreeFocusCount}</p>
            <Button size="sm" variant="secondary" onClick={onStartFocus}>
              Focus now
            </Button>
          </div>
        </Card>
      </div>

      {/* Manual Reels Logger + Urge Resistance Counter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Instagram Reels Daily Check-in</CardTitle>
            {todayLog && todayLog.reelsMinutes !== null && (
              <Badge tone={todayWithinLimit ? 'emerald' : 'discipline'}>
                {todayWithinLimit ? 'Within daily limit' : 'Over limit today'}
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveScreenTime} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="reels-min">Instagram Reels used today (min)</Label>
                  <Input
                    id="reels-min"
                    type="number"
                    min={0}
                    max={600}
                    required
                    placeholder="Check iOS Screen Time & enter"
                    value={reelsInput}
                    onChange={(e) => setReelsDraft(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="reels-limit">Daily limit (min)</Label>
                  <Input
                    id="reels-limit"
                    type="number"
                    min={0}
                    max={240}
                    value={limitInput}
                    onChange={(e) => setLimitDraft(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit">
                  <Check className="h-4 w-4" />
                  Save check-in
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setReelsDraft('0');
                    void upsertTodayDiscipline({
                      reelsMinutes: 0,
                      limitMinutes: Number(limitInput) || defaultLimit,
                    });
                  }}
                >
                  Zero Reels today (0m)
                </Button>
                {savedFlag && (
                  <span className="text-xs font-medium text-[var(--accent-primary)]">
                    Saved
                  </span>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Urge-Resistance Button */}
        <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold">Urge-Resistance Counter</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
              Every time you catch yourself reaching for Instagram Reels and close it instead,
              record the win. Rewiring happens in that 5-second pause.
            </p>
          </div>
          <Button size="lg" onClick={handleResistUrge} className="w-full h-14 text-base">
            <ShieldCheck className="h-5 w-5" />
            I Resisted an Urge ({todayLog?.urgesResisted ?? 0})
          </Button>
        </Card>
      </div>

      {/* Distraction Trigger Log + Weekly Comparison Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Distraction &amp; Trigger Log</CardTitle>
            <Badge tone="neutral">{todayLog?.distractions.length ?? 0} today</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SCROLLING_TRIGGERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTrigger(t)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors',
                    trigger === t
                      ? 'bg-[var(--cat-discipline-soft)] border-[var(--cat-discipline)]/40 text-[var(--cat-discipline)]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <form onSubmit={handleLogDistraction} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <Label htmlFor="dist-trigger">Trigger</Label>
                  <Input
                    id="dist-trigger"
                    required
                    placeholder="What triggered the urge to scroll?"
                    value={trigger}
                    onChange={(e) => setTrigger(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="dist-min">Min lost</Label>
                  <Input
                    id="dist-min"
                    type="number"
                    min={0}
                    max={240}
                    value={minutesLost}
                    onChange={(e) => setMinutesLost(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Replacement action used (optional)"
                  value={replacementUsed}
                  onChange={(e) => setReplacementUsed(e.target.value)}
                />
                <Button type="submit" variant="secondary">
                  <Plus className="h-4 w-4" />
                  Log
                </Button>
              </div>
            </form>

            {(todayLog?.distractions.length ?? 0) > 0 && (
              <ul className="divide-y divide-[var(--border-hairline)] pt-1">
                {todayLog!.distractions.map((d) => (
                  <li key={d.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)]">
                        {d.trigger}
                        <span className="text-[var(--text-tertiary)] tabular-nums">
                          {' '}
                          · {d.time} · {d.minutesLost}m
                        </span>
                      </p>
                      {d.replacementUsed && (
                        <p className="text-[var(--accent-primary)] mt-0.5">
                          Switched to: {d.replacementUsed}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove distraction ${d.trigger}`}
                      onClick={() => removeDistraction(d.id)}
                      className="text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)] p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>7-Day Reels Usage vs Limit</CardTitle>
          </CardHeader>
          <CardContent>
            {challengeStats.checkedInCount === 0 ? (
              <EmptyState
                icon={<ShieldAlert className="h-5 w-5" />}
                title="No screen-time check-ins yet"
                description="Log your daily Instagram Reels minutes from iOS Screen Time to see your real weekly reduction trend."
              />
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyChartData}>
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
                    <ReferenceLine
                      y={defaultLimit}
                      stroke="var(--accent-primary)"
                      strokeDasharray="4 4"
                    />
                    <Bar
                      dataKey="reels"
                      name="Reels (min)"
                      fill="var(--cat-discipline)"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Replacement Activities */}
      <Card>
        <CardHeader>
          <CardTitle>Productive Replacement Activities</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {REELS_REPLACEMENT_ACTIVITIES.map((act) => (
              <div
                key={act.id}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {act.title}
                  </span>
                  <span className="text-[10px] font-medium text-[var(--accent-primary)] shrink-0">
                    {act.duration}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {act.action}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Honest Apple iOS Screen Time Setup Guide */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[var(--accent-primary)]" />
            How to Enforce Limits with Apple Screen Time
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <p>
            <strong className="text-[var(--text-primary)]">Platform honesty:</strong> Browser-based
            Progressive Web Apps cannot automatically block Instagram or read iOS Screen Time
            telemetry. Use Apple&apos;s native iOS Screen Time for hard enforcement, and log your
            daily minutes here for honest accountability.
          </p>
          <ol className="list-decimal pl-4 space-y-1.5 text-[var(--text-primary)]">
            <li>
              Open iPhone <strong>Settings → Screen Time</strong> and enable{' '}
              <strong>App &amp; Website Activity</strong>.
            </li>
            <li>
              Tap <strong>App Limits → Add Limit → Social → Instagram</strong> and set your daily
              cap (e.g., <strong>{defaultLimit} minutes</strong>).
            </li>
            <li>
              Turn on <strong>Block at End of Limit</strong> and enable{' '}
              <strong>Downtime</strong> from 22:00 to 07:00 so Reels stay locked at night.
            </li>
            <li>
              Optional friction boost: remove Instagram from your Home Screen so it is only
              accessible via Spotlight search, and enable Grayscale via Accessibility Shortcut.
            </li>
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
