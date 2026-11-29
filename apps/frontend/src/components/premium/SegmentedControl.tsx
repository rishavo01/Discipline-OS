import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full py-0.5',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              'shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full text-[13px] font-semibold transition-colors',
              active
                ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
            )}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  'tabular-nums text-[11px] font-bold px-1.5 py-0.5 rounded-full',
                  active
                    ? 'bg-black/15 text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
