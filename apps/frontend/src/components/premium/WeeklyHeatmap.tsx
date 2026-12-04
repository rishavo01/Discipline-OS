import type { DaySummary } from '@/types/domain';
import { formatShortDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

interface WeeklyHeatmapProps {
  days: DaySummary[];
  compact?: boolean;
}

export function WeeklyHeatmap({ days, compact = false }: WeeklyHeatmapProps) {
  const getCellStyle = (summary: DaySummary) => {
    if (summary.status === 'standard') {
      return 'bg-[var(--status-standard)] border-[var(--status-standard)]';
    }
    if (summary.status === 'minimum') {
      return 'bg-[var(--status-minimum)] border-[var(--status-minimum)]';
    }
    if (summary.status === 'partial') {
      return 'bg-[var(--status-partial)] border-[var(--status-standard)]/35';
    }
    return 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)]';
  };

  const getStatusLabel = (summary: DaySummary) => {
    if (summary.status === 'standard') return 'Standard day';
    if (summary.status === 'minimum') return 'Minimum day';
    if (summary.status === 'partial') return 'Partial progress';
    return 'No activity';
  };

  return (
    <div className="space-y-3">
      <div
        className={cn(
          'grid gap-1.5',
          compact ? 'grid-cols-7' : 'grid-cols-7 sm:grid-cols-10 md:grid-cols-15'
        )}
        role="list"
        aria-label="Consistency heatmap"
      >
        {days.map((day) => (
          <div
            key={day.date}
            role="listitem"
            title={`${formatShortDate(day.date)}: ${day.totalScore}/100 (${getStatusLabel(day)})`}
            aria-label={`${formatShortDate(day.date)}, score ${day.totalScore} of 100, ${getStatusLabel(day)}`}
            className={cn(
              'aspect-square w-full rounded-[8px] border transition-transform duration-150 hover:scale-110',
              getCellStyle(day)
            )}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="tabular-nums">
          {days.length > 0
            ? `${formatShortDate(days[0].date)} – ${formatShortDate(days[days.length - 1].date)}`
            : ''}
        </span>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)]" />
            Rest/None
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[var(--status-partial)]" />
            Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[var(--status-minimum)]" />
            Minimum
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[var(--status-standard)]" />
            Standard
          </span>
        </div>
      </div>
    </div>
  );
}
