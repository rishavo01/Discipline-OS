import type { DaySummary } from '@/types/domain';
import { formatShortDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

interface ConsistencyHeatmapProps {
  days: DaySummary[];
  compact?: boolean;
}

export function ConsistencyHeatmap({ days, compact = false }: ConsistencyHeatmapProps) {
  const getCellStyle = (summary: DaySummary) => {
    if (summary.status === 'standard') {
      return 'bg-[var(--accent-primary)] border-[var(--accent-primary)]';
    }
    if (summary.status === 'minimum') {
      return 'bg-[var(--accent-primary)]/55 border-[var(--accent-primary)]/60';
    }
    if (summary.status === 'partial') {
      return 'bg-[var(--accent-primary)]/25 border-[var(--accent-primary)]/30';
    }
    return 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)]';
  };

  const getStatusLabel = (summary: DaySummary) => {
    if (summary.status === 'standard') return 'Standard day';
    if (summary.status === 'minimum') return 'Minimum day';
    if (summary.status === 'partial') return 'Partial activity';
    return 'No logged activity';
  };

  return (
    <div className="space-y-3">
      <div
        className={cn(
          'grid gap-1.5',
          compact ? 'grid-cols-10 sm:grid-cols-15' : 'grid-cols-7 sm:grid-cols-10 md:grid-cols-15'
        )}
        role="list"
        aria-label="Daily consistency heatmap"
      >
        {days.map((day) => (
          <div
            key={day.date}
            role="listitem"
            title={`${formatShortDate(day.date)}: Score ${day.totalScore}/100 (${getStatusLabel(day)})`}
            aria-label={`${formatShortDate(day.date)}, score ${day.totalScore} of 100, ${getStatusLabel(day)}`}
            className={cn(
              'aspect-square w-full rounded-[6px] border transition-transform duration-150 hover:scale-110',
              getCellStyle(day)
            )}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-tertiary)]">
        <span>
          {days.length > 0 ? `${formatShortDate(days[0].date)} – ${formatShortDate(days[days.length - 1].date)}` : ''}
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)]" />
            None
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--accent-primary)]/25" />
            Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--accent-primary)]/55" />
            Minimum
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--accent-primary)]" />
            Standard
          </span>
        </div>
      </div>
    </div>
  );
}
