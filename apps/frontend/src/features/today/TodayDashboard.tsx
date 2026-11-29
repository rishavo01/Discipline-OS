import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  Calendar,
  Check,
  Circle,
  Clock,
  Pencil,
  Phone,
  Play,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  ActivitySubTab,
  AppSettings,
  BodyMetricEntry,
  GrowthCategory,
  JournalEntry,
  SalesLead,
  TaskItem,
} from '@/types/domain';
import { db } from '@/db/database';
import {
  addDays,
  formatDisplayDate,
  formatShortDate,
  getChallengeDay,
  getGreeting,
  getLastNDays,
} from '@/lib/dates';
import { computeDaySummary, computeStreaks, type ActivityDataset } from '@/lib/scoring';
import {
  ALL_CATEGORIES,
  CATEGORY_ILLUSTRATION,
  CATEGORY_META,
  cn,
  createId,
  formatMinutes,
  formatNPR,
} from '@/lib/utils';
import { BentoCard } from '@/components/premium/BentoCard';
import { DisciplineHero } from '@/components/premium/DisciplineHero';
import { HabitCard } from '@/components/premium/HabitCard';
import { SegmentedControl } from '@/components/premium/SegmentedControl';
import { WeeklyHeatmap } from '@/components/premium/WeeklyHeatmap';
import { BottomSheet } from '@/components/premium/BottomSheet';
import { EmptyState } from '@/components/premium/EmptyState';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

interface TodayDashboardProps {
  today: string;
  settings: AppSettings;
  tasks: TaskItem[];
  bodyMetrics: BodyMetricEntry[];
  salesLeads: SalesLead[];
  journalEntries: JournalEntry[];
  dataset: ActivityDataset;
  displayName?: string;
  avatarUrl?: string;
  onQuickFocus: (category?: GrowthCategory) => void;
  onOpenModule: (subTab: ActivitySubTab) => void;
  onOpenProfile: () => void;
}

type HabitFilter = 'all' | 'in_progress' | 'completed' | 'remaining';

export function TodayDashboard({
  today,
  settings,
  tasks,
  bodyMetrics,
  salesLeads,
  journalEntries,
  dataset,
  displayName,
  avatarUrl,
  onQuickFocus,
  onOpenModule,
  onOpenProfile,
}: TodayDashboardProps) {
  const [habitFilter, setHabitFilter] = useState<HabitFilter>('all');
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCategory, setTaskCategory] = useState<GrowthCategory>('coding');
  const [taskDate, setTaskDate] = useState(today);
  const [taskImportant, setTaskImportant] = useState(false);
  const [taskNotes, setTaskNotes] = useState('');

  const greeting = getGreeting(settings.timezone);
  const challengeDay = getChallengeDay(settings.challengeStartDate, today);

  const daySummary = useMemo(() => computeDaySummary(today, dataset), [today, dataset]);
  const streaks = useMemo(() => computeStreaks(today, dataset), [today, dataset]);

  const weeklySummaries = useMemo(
    () => getLastNDays(today, 7).map((d) => computeDaySummary(d, dataset)),
    [today, dataset]
  );

  const todayMetric = useMemo(
    () => bodyMetrics.find((m) => m.date === today),
    [bodyMetrics, today]
  );

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.date === today)
        .sort(
          (a, b) =>
            Number(a.completed) - Number(b.completed) ||
            Number(b.important) - Number(a.important)
        ),
    [tasks, today]
  );

  const upcomingFollowUps = useMemo(
    () =>
      salesLeads
        .filter(
          (l) =>
            l.followUpDate &&
            l.stage !== 'paying_customer' &&
            l.stage !== 'lost'
        )
        .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
        .slice(0, 4),
    [salesLeads]
  );

  const todayJournal = useMemo(
    () => journalEntries.find((j) => j.date === today),
    [journalEntries, today]
  );

  // Build expressive Habit Cards from real stored data (5 core pillars + Sleep)
  const habitCards = useMemo(() => {
    const sleepHrs = todayMetric?.sleepHours ?? 0;
    const sleepGoal = settings.dailySleepGoalHours;
    const sleepPct = Math.min(100, Math.round((sleepHrs / Math.max(1, sleepGoal)) * 100));
    const sleepDone = sleepHrs >= sleepGoal;
    const sleepStarted = sleepHrs > 0;

    const coreCards = ALL_CATEGORIES.map((cat) => {
      const stat = daySummary.categories[cat];
      const pct = Math.min(100, Math.round((stat.score / 20) * 100));
      const completed = stat.metStandard;
      const inProgress = !completed && (stat.logged || stat.score > 0);

      const titleMap: Record<GrowthCategory, string> = {
        body: 'Body',
        english: 'English',
        coding: 'Coding',
        sales: 'Sales',
        discipline: 'Discipline',
      };

      const targetLabel =
        cat === 'body'
          ? stat.isRestDay
            ? 'Scheduled rest day'
            : `Goal ${stat.standardTarget} min`
          : cat === 'sales'
            ? `Goal ${stat.standardTarget} leads`
            : cat === 'discipline'
              ? `Max ${stat.standardTarget}m Reels`
              : `Goal ${stat.standardTarget} min`;

      const progressLabel =
        cat === 'discipline'
          ? stat.logged
            ? `${stat.actual}m Reels`
            : 'Check-in open'
          : cat === 'body' && stat.isRestDay
            ? stat.actual > 0
              ? `${stat.actual}m active`
              : 'Rest protected'
            : cat === 'sales'
              ? `${stat.actual}/${stat.standardTarget} outreach`
              : `${stat.actual}/${stat.standardTarget}m`;

      const actionLabel =
        cat === 'coding' || cat === 'english' ? 'Focus' : 'Log';

      return {
        id: cat,
        tone: cat,
        title: titleMap[cat],
        targetLabel,
        progressLabel,
        percent: pct,
        illustrationSrc: CATEGORY_ILLUSTRATION[cat],
        illustrationAlt: `${titleMap[cat]} 3D character illustration`,
        completed,
        inProgress,
        actionLabel,
        onOpen: () => onOpenModule(cat),
        onQuickAction: () =>
          cat === 'coding' || cat === 'english' ? onQuickFocus(cat) : onOpenModule(cat),
      };
    });

    const sleepCard = {
      id: 'sleep',
      tone: 'sleep' as const,
      title: 'Sleep',
      targetLabel: `Goal ${sleepGoal} hrs`,
      progressLabel: sleepStarted ? `${sleepHrs}h logged` : 'Log last night',
      percent: sleepPct,
      illustrationSrc: CATEGORY_ILLUSTRATION.sleep,
      illustrationAlt: 'Sleep rest 3D character illustration',
      completed: sleepDone,
      inProgress: !sleepDone && sleepStarted,
      actionLabel: 'Log',
      onOpen: () => onOpenModule('body'),
      onQuickAction: () => onOpenModule('body'),
    };

    return [...coreCards, sleepCard];
  }, [daySummary, todayMetric, settings.dailySleepGoalHours, onOpenModule, onQuickFocus]);

  const completedCoreCount = ALL_CATEGORIES.filter(
    (c) => daySummary.categories[c].metStandard
  ).length;

  const filterCounts = useMemo(
    () => ({
      all: habitCards.length,
      in_progress: habitCards.filter((h) => h.inProgress).length,
      completed: habitCards.filter((h) => h.completed).length,
      remaining: habitCards.filter((h) => !h.completed).length,
    }),
    [habitCards]
  );

  const visibleHabits = useMemo(() => {
    if (habitFilter === 'completed') return habitCards.filter((h) => h.completed);
    if (habitFilter === 'in_progress') return habitCards.filter((h) => h.inProgress);
    if (habitFilter === 'remaining') return habitCards.filter((h) => !h.completed);
    return habitCards;
  }, [habitCards, habitFilter]);

  const heroStatusLabel =
    daySummary.status === 'standard'
      ? 'Standard day complete'
      : daySummary.status === 'minimum'
        ? 'Minimum day locked'
        : daySummary.status === 'partial'
          ? 'Momentum building'
          : `Day ${Math.max(1, challengeDay)} ready`;

  const motivationLine =
    daySummary.totalScore >= 85
      ? 'Elite consistency today. Finish strong and protect your sleep.'
      : daySummary.totalScore >= 40
        ? 'Strong rhythm underway — close the remaining rings one block at a time.'
        : 'Start with one focused 25-minute block. Momentum follows action.';

  const openAddTask = () => {
    setEditingTask(null);
    setTaskTitle('');
    setTaskCategory('coding');
    setTaskDate(today);
    setTaskImportant(false);
    setTaskNotes('');
    setTaskSheetOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskCategory(task.category);
    setTaskDate(task.date);
    setTaskImportant(task.important);
    setTaskNotes(task.notes);
    setTaskSheetOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskTitle.trim();
    if (!trimmed) return;

    if (editingTask) {
      await db.tasks.update(editingTask.id, {
        title: trimmed,
        category: taskCategory,
        date: taskDate,
        important: taskImportant,
        notes: taskNotes.trim(),
      });
    } else {
      await db.tasks.put({
        id: createId('task'),
        title: trimmed,
        category: taskCategory,
        date: taskDate,
        completed: false,
        completedAt: null,
        important: taskImportant,
        notes: taskNotes.trim(),
        createdAt: new Date().toISOString(),
      });
    }
    setTaskSheetOpen(false);
  };

  const toggleTaskComplete = async (task: TaskItem) => {
    const next = !task.completed;
    await db.tasks.update(task.id, {
      completed: next,
      completedAt: next ? new Date().toISOString() : null,
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Crisp Editorial Greeting Header (never overlaps iOS status bar / Dynamic Island) */}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] font-semibold text-[var(--text-secondary)]">
            <span>{formatDisplayDate(today)}</span>
            <span className="inline-flex items-center rounded-full bg-[var(--accent-primary-soft)] px-2.5 py-0.5 text-[11px] sm:text-xs font-bold text-[var(--accent-primary)] tabular-nums">
              Day {Math.max(1, challengeDay)} of {settings.challengeLength}
            </span>
          </div>
          <h1 className="font-display text-[26px] sm:text-[34px] lg:text-[38px] font-extrabold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)] truncate">
            {greeting}
            {displayName || settings.userName ? `, ${displayName || settings.userName}` : ''}
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open profile settings"
          className="shrink-0 h-11 w-11 sm:h-13 sm:w-13 rounded-full overflow-hidden ring-2 ring-[var(--border-strong)] hover:ring-[var(--accent-primary)] transition-colors bg-[#1B1B1B]"
        >
          <img
            src={avatarUrl || '/illustrations/profile-avatar.jpg'}
            alt="Profile avatar"
            className="h-full w-full object-cover"
          />
        </button>
      </header>

      {/* Main Adaptive Bento Layout (Desktop: Main 8 cols + Contextual Right Rail 4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left Primary Column */}
        <div className="xl:col-span-8 space-y-4 sm:space-y-6">
          {/* Centerpiece Hero Discipline Card */}
          <DisciplineHero
            score={daySummary.totalScore}
            completedCount={completedCoreCount}
            totalCount={5}
            currentStreak={streaks.currentStreak}
            bestStreak={streaks.bestStreak}
            motivationLine={motivationLine}
            statusLabel={heroStatusLabel}
            onStartFocus={() => onQuickFocus('coding')}
          />

          {/* Habit Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="font-display text-[19px] sm:text-[22px] font-extrabold tracking-[-0.02em]">
              Daily Habits
            </h2>
            <SegmentedControl<HabitFilter>
              ariaLabel="Filter daily habits"
              value={habitFilter}
              onChange={setHabitFilter}
              options={[
                { id: 'all', label: 'All', count: filterCounts.all },
                { id: 'in_progress', label: 'In Progress', count: filterCounts.in_progress },
                { id: 'completed', label: 'Completed', count: filterCounts.completed },
                { id: 'remaining', label: 'Remaining', count: filterCounts.remaining },
              ]}
            />
          </div>

          {/* Expressive Bento Habit Grid (2-col on mobile >= 360px, 3-col on md/desktop) */}
          {visibleHabits.length === 0 ? (
            <EmptyState
              icon={<Check className="h-5 w-5" />}
              title={
                habitFilter === 'completed'
                  ? 'No habits completed yet today'
                  : habitFilter === 'in_progress'
                    ? 'Nothing partially started yet'
                    : 'All habits completed!'
              }
              description={
                habitFilter === 'remaining'
                  ? 'Every single pillar is complete for today. Rest well.'
                  : 'Switch back to All or start a quick block to light up your rings.'
              }
              action={
                <Button size="sm" onClick={() => setHabitFilter('all')}>
                  Show all habits
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4">
              {visibleHabits.map((card, idx) => (
                <HabitCard
                  key={card.id}
                  tone={card.tone}
                  title={card.title}
                  targetLabel={card.targetLabel}
                  progressLabel={card.progressLabel}
                  percent={card.percent}
                  illustrationSrc={card.illustrationSrc}
                  illustrationAlt={card.illustrationAlt}
                  completed={card.completed}
                  actionLabel={card.actionLabel}
                  onOpen={card.onOpen}
                  onQuickAction={card.onQuickAction}
                  delay={idx * 0.04}
                />
              ))}
            </div>
          )}

          {/* Today's Priorities */}
          <BentoCard tone="neutral" className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[19px] font-bold tracking-[-0.02em]">
                  Today&apos;s Priorities
                </h2>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {daySummary.completedTasksCount} of {daySummary.totalTasksCount} completed
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={openAddTask}>
                <Plus className="h-4 w-4" />
                Add task
              </Button>
            </div>

            {todayTasks.length === 0 ? (
              <EmptyState
                icon={<Plus className="h-5 w-5" />}
                title="Clear deck for today"
                description="Add 1–3 decisive tasks to lock in your day."
                action={
                  <Button size="sm" onClick={openAddTask}>
                    Add priority
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-2">
                {todayTasks.map((task) => {
                  const meta = CATEGORY_META[task.category];
                  return (
                    <li
                      key={task.id}
                      className="rounded-2xl bg-[var(--bg-surface-elevated)] px-3.5 py-3 flex items-center gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTaskComplete(task)}
                        aria-label={
                          task.completed
                            ? `Mark "${task.title}" incomplete`
                            : `Mark "${task.title}" complete`
                        }
                        className="shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                      >
                        {task.completed ? (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          </span>
                        ) : (
                          <Circle className="h-6 w-6" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'text-sm font-semibold truncate',
                              task.completed && 'line-through text-[var(--text-secondary)]'
                            )}
                          >
                            {task.title}
                          </span>
                          {task.important && (
                            <Star className="h-3.5 w-3.5 text-[var(--cat-sales)] fill-[var(--cat-sales)] shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          {meta.shortLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() =>
                              db.tasks.update(task.id, { date: addDays(task.date, 1) })
                            }
                            aria-label={`Reschedule "${task.title}" to tomorrow`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditTask(task)}
                          aria-label={`Edit "${task.title}"`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => db.tasks.delete(task.id)}
                          aria-label={`Delete "${task.title}"`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--cat-discipline)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </BentoCard>
        </div>

        {/* Right Contextual Bento Panel */}
        <div className="xl:col-span-4 space-y-5">
          {/* Quick Focus Sessions */}
          <BentoCard tone="neutral" className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[18px] font-bold">Quick Focus</h2>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                {formatMinutes(daySummary.focusMinutes)} today
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { min: 25, label: '25m', cat: 'english' as GrowthCategory },
                { min: 50, label: '50m', cat: 'coding' as GrowthCategory },
                { min: 90, label: '90m', cat: 'coding' as GrowthCategory },
              ].map((b) => (
                <button
                  key={b.min}
                  type="button"
                  onClick={async () => {
                    await db.activeTimer.update('current-timer', {
                      status: 'idle',
                      category: b.cat,
                      mode:
                        b.min === 25
                          ? 'pomodoro_25'
                          : b.min === 50
                            ? 'deep_50'
                            : 'ultra_90',
                      plannedSeconds: b.min * 60,
                      accumulatedSeconds: 0,
                      startedAtMs: null,
                    });
                    onQuickFocus(b.cat);
                  }}
                  className="flex flex-col items-center justify-center gap-1 h-16 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] transition-colors"
                >
                  <span className="font-display text-base font-extrabold tabular-nums">
                    {b.label}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                    <Play className="h-2.5 w-2.5 fill-current text-[var(--accent-primary)]" />
                    Start
                  </span>
                </button>
              ))}
            </div>
          </BentoCard>

          {/* Weekly Consistency */}
          <BentoCard tone="neutral" className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[18px] font-bold">Weekly Rhythm</h2>
              <span className="text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
                {streaks.currentStreak}d streak
              </span>
            </div>
            <WeeklyHeatmap days={weeklySummaries} compact />
          </BentoCard>

          {/* Upcoming Sales Follow-ups */}
          <BentoCard tone="sales" className="p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[18px] font-bold">Sales Follow-ups</h2>
              <button
                type="button"
                onClick={() => onOpenModule('sales')}
                className="inline-flex items-center gap-1 text-xs font-bold opacity-80 hover:opacity-100"
              >
                CRM
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {upcomingFollowUps.length === 0 ? (
              <p className="text-xs opacity-75 leading-relaxed">
                No pharmacy follow-ups queued. Add MeroPharma leads in Sales to track calls and
                deals in NPR.
              </p>
            ) : (
              <ul className="space-y-2">
                {upcomingFollowUps.map((lead) => (
                  <li
                    key={lead.id}
                    className="rounded-2xl bg-black/5 dark:bg-white/5 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{lead.pharmacyName}</p>
                      <p className="text-[11px] opacity-75 tabular-nums">
                        {formatShortDate(lead.followUpDate)} · {formatNPR(lead.estimatedValueNpr)}
                      </p>
                    </div>
                    {lead.phone ? (
                      <a
                        href={`tel:${lead.phone}`}
                        aria-label={`Call ${lead.pharmacyName}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/10 dark:bg-white/10"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>

          {/* Evening Reflection */}
          <BentoCard tone="neutral" className="p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[18px] font-bold flex items-center gap-2">
                <BookMarked className="h-4 w-4 text-[var(--accent-primary)]" />
                Evening Reflection
              </h2>
              <button
                type="button"
                onClick={() => onOpenModule('journal')}
                className="text-xs font-bold text-[var(--accent-primary)]"
              >
                {todayJournal ? 'Edit' : 'Write'}
              </button>
            </div>
            {todayJournal ? (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-3">
                {todayJournal.accomplished || todayJournal.tomorrowPriority || 'Reflection logged.'}
              </p>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Close your day intentionally: wins, distractions, lessons, and tomorrow&apos;s #1
                task.
              </p>
            )}
          </BentoCard>
        </div>
      </div>

      {/* Add / Edit Task Bottom Sheet */}
      <BottomSheet
        open={taskSheetOpen}
        onOpenChange={setTaskSheetOpen}
        title={editingTask ? 'Edit priority' : 'New daily priority'}
        description="Keep it concrete and finishable today."
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <Label htmlFor="task-title">Task title</Label>
            <Input
              id="task-title"
              required
              placeholder="e.g., Call 3 pharmacies in Baneshwor"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="task-cat">Category</Label>
              <Select
                id="task-cat"
                value={taskCategory}
                onChange={(e) => setTaskCategory(e.target.value as GrowthCategory)}
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="task-date">Date</Label>
              <Input
                id="task-date"
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="task-notes">Notes (optional)</Label>
            <Textarea
              id="task-notes"
              placeholder="Definition of done..."
              value={taskNotes}
              onChange={(e) => setTaskNotes(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={taskImportant}
              onChange={(e) => setTaskImportant(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)] rounded"
            />
            <span>Highlight as important</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTaskSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingTask ? 'Save' : 'Add task'}</Button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
