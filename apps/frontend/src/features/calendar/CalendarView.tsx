import { useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Timer,
} from 'lucide-react';
import type { ActivitySubTab, AppSettings, JournalEntry, TaskItem } from '@/types/domain';
import { formatDisplayDate, parseDateStr } from '@/lib/dates';
import { computeDaySummary, computeStreaks, type ActivityDataset } from '@/lib/scoring';
import { ALL_CATEGORIES, CATEGORY_META, cn, formatMinutes } from '@/lib/utils';
import { BentoCard } from '@/components/premium/BentoCard';
import { ProgressRing } from '@/components/premium/ProgressRing';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/primitives';

interface CalendarViewProps {
  today: string;
  settings: AppSettings;
  tasks: TaskItem[];
  journalEntries: JournalEntry[];
  dataset: ActivityDataset;
  onOpenFocus: () => void;
  onOpenModule: (subTab: ActivitySubTab) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  today,
  tasks,
  journalEntries,
  dataset,
  onOpenFocus,
  onOpenModule,
}: CalendarViewProps) {
  const initialDate = parseDateStr(today);
  const [viewYear, setViewYear] = useState(initialDate.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getUTCMonth()); // 0-11
  const [selectedDate, setSelectedDate] = useState(today);

  const monthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(viewYear, viewMonth, 1));
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }, [viewYear, viewMonth]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewYear, viewMonth, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const cells: ({ date: string; day: number } | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ date: dateStr, day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedSummary = useMemo(
    () => computeDaySummary(selectedDate, dataset),
    [selectedDate, dataset]
  );
  const streaks = useMemo(() => computeStreaks(today, dataset), [today, dataset]);

  const selectedTasks = useMemo(
    () => tasks.filter((t) => t.date === selectedDate),
    [tasks, selectedDate]
  );

  const selectedJournal = useMemo(
    () => journalEntries.find((j) => j.date === selectedDate),
    [journalEntries, selectedDate]
  );

  const statusMeta = useMemo(() => {
    if (selectedSummary.status === 'standard') {
      return { label: 'Standard Day', tone: 'emerald' as const };
    }
    if (selectedSummary.status === 'minimum') {
      return { label: 'Minimum Day', tone: 'body' as const };
    }
    if (selectedSummary.status === 'partial') {
      return { label: 'In Progress', tone: 'sales' as const };
    }
    return { label: 'No Activity', tone: 'neutral' as const };
  }, [selectedSummary.status]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] leading-tight">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Every logged day, streak, and reflection in one timeline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => onOpenModule('journal')}>
            <BookMarked className="h-4 w-4" />
            Journal
          </Button>
          <Button size="sm" onClick={onOpenFocus}>
            <Timer className="h-4 w-4" />
            Focus Timer
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar Grid */}
        <BentoCard tone="neutral" className="lg:col-span-7 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const dt = parseDateStr(today);
                  setViewYear(dt.getUTCFullYear());
                  setViewMonth(dt.getUTCMonth());
                  setSelectedDate(today);
                }}
                className="h-10 px-3.5 rounded-full bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-surface-subtle)] text-xs font-bold text-[var(--text-primary)] transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="text-[11px] font-semibold text-[var(--text-secondary)] py-1"
              >
                {w}
              </div>
            ))}

            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="aspect-square" />;
              }
              const summary = computeDaySummary(cell.date, dataset);
              const isSelected = cell.date === selectedDate;
              const isToday = cell.date === today;

              const dotColor =
                summary.status === 'standard'
                  ? 'bg-[var(--status-standard)]'
                  : summary.status === 'minimum'
                    ? 'bg-[var(--status-minimum)]'
                    : summary.status === 'partial'
                      ? 'bg-[var(--text-secondary)]'
                      : 'bg-transparent';

              const cellSurface = isSelected
                ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] border-[var(--accent-primary)] font-extrabold shadow-sm'
                : summary.status === 'standard'
                  ? 'bg-[var(--status-standard-soft)] border-[var(--status-standard)]/30 text-[var(--text-primary)] font-bold hover:border-[var(--status-standard)]'
                  : summary.status === 'minimum'
                    ? 'bg-[var(--status-minimum-soft)] border-[var(--status-minimum)]/30 text-[var(--text-primary)] font-semibold hover:border-[var(--status-minimum)]'
                    : isToday
                      ? 'bg-[var(--bg-surface-elevated)] border-[var(--accent-primary)]/50 text-[var(--text-primary)] font-bold'
                      : 'bg-[var(--bg-surface-elevated)]/55 border-transparent text-[var(--text-primary)] hover:border-[var(--border-strong)]';

              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDate(cell.date)}
                  className={cn(
                    'aspect-square rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border active:scale-95',
                    cellSurface
                  )}
                >
                  <span className="text-xs sm:text-sm tabular-nums leading-none">
                    {cell.day}
                  </span>
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      isSelected && summary.hasAnyActivity
                        ? 'bg-[var(--accent-primary-fg)]'
                        : dotColor
                    )}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Flame className="h-4 w-4 text-[var(--cat-sales)]" />
              {streaks.currentStreak}d current · {streaks.bestStreak}d best streak
            </span>
            <div className="flex items-center gap-3 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--status-standard)]" /> Standard
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--status-minimum)]" /> Minimum
              </span>
            </div>
          </div>
        </BentoCard>

        {/* Selected Day Breakdown */}
        <BentoCard tone="neutral" className="lg:col-span-5 p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Selected Day</p>
                <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
              </div>
              <h2 className="font-display text-xl font-extrabold leading-tight">
                {formatDisplayDate(selectedDate)}
              </h2>
            </div>
            <ProgressRing value={selectedSummary.totalScore} size={66} strokeWidth={7} gradient>
              <span className="font-display text-base font-extrabold tabular-nums">
                {selectedSummary.totalScore}
              </span>
            </ProgressRing>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[var(--bento-coding-bg)] text-[var(--bento-coding-fg)] p-3.5 border border-[var(--border-hairline)]">
              <p className="text-xs text-[var(--bento-coding-muted)] inline-flex items-center gap-1.5 font-medium">
                <Clock className="h-3.5 w-3.5 text-[var(--cat-coding)]" />
                Focus time
              </p>
              <p className="font-display text-lg font-extrabold tabular-nums mt-1">
                {formatMinutes(selectedSummary.focusMinutes)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bento-body-bg)] text-[var(--bento-body-fg)] p-3.5 border border-[var(--border-hairline)]">
              <p className="text-xs text-[var(--bento-body-muted)] inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--cat-body)]" />
                Tasks done
              </p>
              <p className="font-display text-lg font-extrabold tabular-nums mt-1">
                {selectedSummary.completedTasksCount}/{selectedSummary.totalTasksCount}
              </p>
            </div>
          </div>

          <ul className="space-y-2">
            {ALL_CATEGORIES.map((cat) => {
              const stat = selectedSummary.categories[cat];
              const meta = CATEGORY_META[cat];
              const pct = Math.min(100, Math.round((stat.score / 20) * 100));
              return (
                <li
                  key={cat}
                  className="rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenModule(cat)}
                      className="inline-flex items-center gap-2 font-semibold hover:text-[var(--accent-primary)] transition-colors"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: `var(--cat-${cat})` }}
                      />
                      {meta.shortLabel}
                    </button>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums">
                      {stat.metStandard && (
                        <Check
                          className="h-3.5 w-3.5 text-[var(--status-standard)]"
                          strokeWidth={3}
                        />
                      )}
                      {stat.score}/20
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: `var(--cat-${cat})`,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          {selectedTasks.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--border-hairline)]">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">Tasks</p>
              <ul className="space-y-1 text-xs">
                {selectedTasks.map((t) => (
                  <li
                    key={t.id}
                    className={cn(t.completed && 'line-through text-[var(--text-secondary)]')}
                  >
                    • {t.title}
                  </li>
                ))}
              </ul>
            </div>
          )}


          {selectedJournal && (
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] p-3.5 space-y-1">
              <p className="text-xs font-semibold text-[var(--accent-primary)]">
                Evening Reflection
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {selectedJournal.accomplished || selectedJournal.learned || 'Entry saved.'}
              </p>
            </div>
          )}
        </BentoCard>
      </div>
    </div>
  );
}
