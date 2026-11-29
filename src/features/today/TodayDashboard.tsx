import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Pencil,
  Play,
  Plus,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import type {
  ActivitySubTab,
  AppSettings,
  GrowthCategory,
  JournalEntry,
  TaskItem,
} from '@/types/domain';
import { db } from '@/db/database';
import {
  addDays,
  formatDisplayDate,
  formatShortDate,
  getChallengeDay,
  getGreeting,
} from '@/lib/dates';
import { computeDaySummary, computeStreaks, type ActivityDataset } from '@/lib/scoring';
import {
  ALL_CATEGORIES,
  CATEGORY_META,
  cn,
  createId,
  formatMinutes,
} from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/visuals/ProgressRing';
import { CategoryIcon } from '@/components/visuals/CategoryIcon';

interface TodayDashboardProps {
  today: string;
  settings: AppSettings;
  tasks: TaskItem[];
  journalEntries: JournalEntry[];
  dataset: ActivityDataset;
  onQuickFocus: (category?: GrowthCategory) => void;
  onOpenModule: (subTab: ActivitySubTab) => void;
}

export function TodayDashboard({
  today,
  settings,
  tasks,
  journalEntries,
  dataset,
  onQuickFocus,
  onOpenModule,
}: TodayDashboardProps) {
  const [taskModalOpen, setTaskModalOpen] = useState(false);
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

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.date === today)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || Number(b.important) - Number(a.important)),
    [tasks, today]
  );

  const upcomingImportantTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.completed && t.important && t.date > today)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5),
    [tasks, today]
  );

  const todayJournal = useMemo(
    () => journalEntries.find((j) => j.date === today),
    [journalEntries, today]
  );

  const openAddTask = () => {
    setEditingTask(null);
    setTaskTitle('');
    setTaskCategory('coding');
    setTaskDate(today);
    setTaskImportant(false);
    setTaskNotes('');
    setTaskModalOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskCategory(task.category);
    setTaskDate(task.date);
    setTaskImportant(task.important);
    setTaskNotes(task.notes);
    setTaskModalOpen(true);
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
    setTaskModalOpen(false);
  };

  const toggleTaskComplete = async (task: TaskItem) => {
    const next = !task.completed;
    await db.tasks.update(task.id, {
      completed: next,
      completedAt: next ? new Date().toISOString() : null,
    });
  };

  const rescheduleTomorrow = async (task: TaskItem) => {
    await db.tasks.update(task.id, { date: addDays(task.date, 1) });
  };

  const deleteTask = async (id: string) => {
    await db.tasks.delete(id);
  };

  const statusBadge = () => {
    if (daySummary.status === 'standard') {
      return <Badge tone="emerald">Standard day complete</Badge>;
    }
    if (daySummary.status === 'minimum') {
      return <Badge tone="body">Minimum day complete</Badge>;
    }
    if (daySummary.status === 'partial') {
      return <Badge tone="neutral">In progress</Badge>;
    }
    return <Badge tone="neutral">Ready to start</Badge>;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {formatDisplayDate(today)}
          </p>
          <h1 className="mt-1 text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[var(--text-primary)] leading-tight">
            {greeting}
            {settings.userName ? `, ${settings.userName}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="emerald" className="h-8 px-3 text-xs">
            {challengeDay > 0
              ? `Day ${challengeDay} of ${settings.challengeLength}`
              : 'Challenge starts soon'}
          </Badge>
          <Button size="sm" onClick={() => onQuickFocus('coding')}>
            <Play className="h-3.5 w-3.5 fill-current" />
            Focus
          </Button>
        </div>
      </header>

      {/* Hero Score + Key Metrics */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <Card className="md:col-span-7 p-5">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <ProgressRing
              value={daySummary.totalScore}
              size={156}
              strokeWidth={13}
              ariaLabel={`Daily discipline score ${daySummary.totalScore} out of 100`}
            >
              <span className="text-4xl font-bold tracking-[-0.03em] tabular-nums">
                {daySummary.totalScore}
              </span>
              <span className="text-xs font-medium text-[var(--text-secondary)] mt-0.5">
                of 100
              </span>
            </ProgressRing>

            <div className="flex-1 min-w-0 w-full space-y-3 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-base font-semibold tracking-[-0.015em]">
                  Daily Discipline Score
                </h2>
                {statusBadge()}
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Each of your five pillars contributes up to 20 points. Hit Minimum targets on
                low-energy days to preserve momentum.
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="rounded-2xl bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-left">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Flame className="h-3.5 w-3.5 text-[var(--cat-sales)]" />
                    <span>Current streak</span>
                  </div>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {streaks.currentStreak} {streaks.currentStreak === 1 ? 'day' : 'days'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-left">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Trophy className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>Best streak</span>
                  </div>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {streaks.bestStreak} {streaks.bestStreak === 1 ? 'day' : 'days'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Quick stats + Quick Start Focus */}
        <Card className="md:col-span-5 p-5 flex flex-col justify-between gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Tasks done</span>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">
                {daySummary.completedTasksCount}
                <span className="text-sm font-normal text-[var(--text-tertiary)]">
                  /{daySummary.totalTasksCount}
                </span>
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--cat-coding)]" />
                <span>Focus time</span>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">
                {formatMinutes(daySummary.focusMinutes)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Button
              size="lg"
              className="w-full justify-between"
              onClick={() => onQuickFocus('coding')}
            >
              <span className="flex items-center gap-2">
                <Play className="h-4 w-4 fill-current" />
                Quick-start Focus Session
              </span>
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="text-[11px] text-[var(--text-tertiary)] text-center">
              Persisted timer stays accurate even if iOS suspends Safari.
            </p>
          </div>
        </Card>
      </section>

      {/* Five Growth Categories */}
      <section aria-label="Five growth categories" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Five Pillars</h2>
          <span className="text-xs text-[var(--text-tertiary)]">Tap any pillar to log</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {ALL_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const stat = daySummary.categories[cat];
            const pct = Math.min(100, Math.round((stat.score / 20) * 100));

            const progressText =
              cat === 'discipline'
                ? stat.logged
                  ? `${stat.actual}m / ${stat.standardTarget}m max`
                  : `Limit ${stat.standardTarget}m`
                : cat === 'body' && stat.isRestDay
                  ? stat.actual > 0
                    ? `${stat.actual}m · Rest day`
                    : 'Scheduled rest day'
                  : cat === 'sales'
                    ? `${stat.actual} / ${stat.standardTarget} leads`
                    : `${stat.actual} / ${stat.standardTarget} min`;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => onOpenModule(cat)}
                className="group text-left rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 transition-colors hover:border-[var(--border-strong)] [box-shadow:var(--shadow-card)] flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-xl',
                      meta.softBgClass,
                      meta.textClass
                    )}
                  >
                    <CategoryIcon category={cat} className="h-4 w-4" />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                    {stat.score}/20
                  </span>
                </div>

                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {meta.shortLabel}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                    {progressText}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[transform] duration-500 origin-left"
                      style={{
                        backgroundColor: meta.accentVar,
                        transform: `scaleX(${pct / 100})`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-tertiary)]">
                    {stat.metStandard
                      ? 'Standard met'
                      : stat.metMinimum
                        ? 'Minimum met'
                        : cat === 'discipline'
                          ? 'Log daily check-in'
                          : `Min: ${stat.minimumTarget} ${stat.unit}`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tasks + Reflection + Upcoming */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Today's Tasks */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Today&apos;s Tasks</CardTitle>
            <Button size="sm" variant="secondary" onClick={openAddTask}>
              <Plus className="h-4 w-4" />
              Add task
            </Button>
          </CardHeader>
          <CardContent>
            {todayTasks.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No tasks scheduled for today"
                description="Add your highest-leverage actions across fitness, IELTS, MeroPharma coding, or pharmacy sales."
                action={
                  <Button size="sm" onClick={openAddTask}>
                    <Plus className="h-4 w-4" />
                    Add first task
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {todayTasks.map((task) => {
                  const meta = CATEGORY_META[task.category];
                  return (
                    <li
                      key={task.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTaskComplete(task)}
                        aria-label={
                          task.completed
                            ? `Mark "${task.title}" incomplete`
                            : `Mark "${task.title}" complete`
                        }
                        className="mt-0.5 shrink-0 text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] transition-colors"
                      >
                        {task.completed ? (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          </span>
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={cn(
                              'text-sm font-medium break-words',
                              task.completed && 'line-through text-[var(--text-tertiary)]'
                            )}
                          >
                            {task.title}
                          </span>
                          {task.important && (
                            <Star className="h-3.5 w-3.5 text-[var(--cat-sales)] fill-[var(--cat-sales)] shrink-0" />
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 flex-wrap">
                          <span
                            className={cn(
                              'text-[11px] font-medium px-2 py-0.5 rounded-full',
                              meta.softBgClass,
                              meta.textClass
                            )}
                          >
                            {meta.shortLabel}
                          </span>
                          {task.notes && (
                            <span className="text-xs text-[var(--text-tertiary)] truncate max-w-[220px]">
                              {task.notes}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => rescheduleTomorrow(task)}
                            title="Move to tomorrow"
                            aria-label={`Reschedule "${task.title}" to tomorrow`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditTask(task)}
                          title="Edit task"
                          aria-label={`Edit "${task.title}"`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTask(task.id)}
                          title="Delete task"
                          aria-label={`Delete "${task.title}"`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)] hover:bg-[var(--cat-discipline-soft)] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Right column: Daily Reflection + Upcoming Important Tasks */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Daily Reflection</CardTitle>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onOpenModule('journal')}
              >
                {todayJournal ? 'Edit' : 'Write'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent>
              {todayJournal ? (
                <div className="space-y-2.5 text-xs">
                  {todayJournal.accomplished && (
                    <div>
                      <p className="text-[var(--text-tertiary)] font-medium">Accomplished</p>
                      <p className="mt-0.5 text-[var(--text-primary)] line-clamp-2">
                        {todayJournal.accomplished}
                      </p>
                    </div>
                  )}
                  {todayJournal.tomorrowPriority && (
                    <div>
                      <p className="text-[var(--text-tertiary)] font-medium">
                        Tomorrow&apos;s priority
                      </p>
                      <p className="mt-0.5 text-[var(--accent-primary)] font-medium line-clamp-2">
                        {todayJournal.tomorrowPriority}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                    <BookMarked className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Evening check-in open
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                      Capture wins, distractions, lessons learned, and tomorrow&apos;s #1 task.
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-3"
                      onClick={() => onOpenModule('journal')}
                    >
                      Open evening journal
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming Important</CardTitle>
              <Badge tone="neutral">{upcomingImportantTasks.length}</Badge>
            </CardHeader>
            <CardContent>
              {upcomingImportantTasks.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Star future tasks to surface upcoming priorities here.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {upcomingImportantTasks.map((task) => {
                    const meta = CATEGORY_META[task.category];
                    return (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <button
                          type="button"
                          onClick={() => openEditTask(task)}
                          className="min-w-0 text-left flex items-center gap-2 hover:text-[var(--accent-primary)] transition-colors"
                        >
                          <Star className="h-3.5 w-3.5 text-[var(--cat-sales)] fill-[var(--cat-sales)] shrink-0" />
                          <span className="truncate font-medium">{task.title}</span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={cn('text-[11px] font-medium', meta.textClass)}>
                            {meta.shortLabel}
                          </span>
                          <span className="text-xs text-[var(--text-tertiary)] tabular-nums">
                            {formatShortDate(task.date)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Add / Edit Task Modal */}
      <Dialog open={taskModalOpen} onOpenChange={setTaskModalOpen}>
        <DialogContent
          title={editingTask ? 'Edit task' : 'New task'}
          description="Keep daily tasks specific and measurable."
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
                <Label htmlFor="task-date">Scheduled date</Label>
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
                placeholder="Context or definition of done..."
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
              <span>Mark as important priority</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setTaskModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingTask ? 'Save changes' : 'Add task'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
