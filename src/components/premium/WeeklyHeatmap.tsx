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
      return 'bg-[#C6FF63] dark:bg-[#C6FF63] border-[#C6FF63] light:bg-[#141414]';
    }
    if (summary.status === 'minimum') {
      return 'bg-[#A8E8B0] border-[#A8E8B0]';
    }
    if (summary.status === 'partial') {
      return 'bg-[var(--accent-primary)]/30 border-[var(--accent-primary)]/35';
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
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[var(--accent-primary)]/30" />
            Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[#A8E8B0]" />
            Minimum
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-[#C6FF63]" />
            Standard
          </span>
        </div>
      </div>
    </div>
  );
}
